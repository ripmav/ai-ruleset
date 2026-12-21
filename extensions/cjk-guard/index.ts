/**
 * cjk-guard — pi extension enforcing East Asian script correction.
 *
 * Detects the user's dominant script family; when it is not East Asian,
 * mechanically normalizes safe fullwidth/punctuation forms, flags real CJK
 * characters the user never introduced, and forces bounded corrections.
 * Binding spec: docs/wp/cjk-guard.md.
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  decideInputNormalization,
  dominantScriptFamily,
  EAST_ASIAN_SEARCH_RE,
  extractMessageText,
  findEastAsianChars,
  findStrayEastAsianChars,
  isEastAsianFamily,
  normalizeEastAsianMechanical,
  SCRIPT_FAMILIES,
  type EastAsianCharInfo,
  type ScanMessage,
  type ScriptFamily,
} from "./scan.ts";

const MAX_FORCED_CONTINUATIONS = 2;
const MAX_LISTED_CHARS = 20;

const STANDING_RULE =
  "Scan every text you write — chat messages, files, code and comments — for " +
  "East Asian characters (Han, kana, Hangul, Bopomofo, fullwidth or compatibility " +
  "forms, CJK punctuation). The user's language is not East Asian in this session. " +
  "Correct stray East Asian characters into the user's language unless they are " +
  "intentional (a quotation, a translation, a language example). Never copy East " +
  "Asian characters into code, identifiers, comments or file content unless the " +
  "user asked for them.";

export default function cjkGuard(pi: ExtensionAPI) {
  // Env override, read once at factory time: "auto" (default) or a family
  // name, case-insensitive; anything else falls back to auto.
  const envValue = (process.env.CJK_GUARD_SCRIPT ?? "").trim().toLowerCase();
  const overrideFamily: ScriptFamily | undefined =
    envValue === "" || envValue === "auto"
      ? undefined
      : SCRIPT_FAMILIES.find((family) => family === envValue);

  // User language profile: texts of all user messages on the active branch.
  let userTexts: string[] = [];
  // East Asian characters introduced by the user or tool results: never stray.
  const allowedChars = new Set<string>();
  // Per-run findings (assistant text, current run).
  let runFindings: EastAsianCharInfo[] = [];
  // Per-turn enforcement state.
  let forcedContinuations = 0;
  let gaveUp = false;

  // No memoization by decision: avoids stale-cache bugs; KB-scale user text keeps the recompute sub-ms.
  const expectedFamily = () =>
    overrideFamily ?? dominantScriptFamily(userTexts.join("\n"));

  // Guard active ⇔ expected family known AND not East Asian. Unknown profile
  // (no letters yet) → do nothing.
  const guardActive = () => {
    const family = expectedFamily();
    return family !== undefined && !isEastAsianFamily(family);
  };

  const addToAllowed = (text: string) => {
    for (const info of findEastAsianChars(text)) allowedChars.add(info.char);
  };

  const rebuildFromBranch = (ctx: ExtensionContext) => {
    userTexts = [];
    allowedChars.clear();
    runFindings = [];
    forcedContinuations = 0;
    gaveUp = false;
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "message") continue;
      const message = entry.message;
      if (message.role === "user") {
        const text = extractMessageText(message as ScanMessage);
        userTexts.push(text);
        addToAllowed(text);
      } else if (message.role === "toolResult") {
        addToAllowed(extractMessageText(message as ScanMessage));
      }
    }
  };

  const mergeFindings = (findings: EastAsianCharInfo[]): EastAsianCharInfo[] => {
    const merged = new Map<string, EastAsianCharInfo>();
    for (const finding of findings) {
      const existing = merged.get(finding.char);
      if (existing) existing.count += finding.count;
      else merged.set(finding.char, { ...finding });
    }
    return [...merged.values()];
  };

  const describeChars = (findings: EastAsianCharInfo[], limit: number): string =>
    mergeFindings(findings)
      .slice(0, limit)
      .map((info) => `${info.char} (x${info.count})`)
      .join(", ");

  const buildEnforcementContent = (findings: EastAsianCharInfo[]): string => {
    const listed = mergeFindings(findings).slice(0, MAX_LISTED_CHARS);
    const lines = listed.map(
      (info) => `- "${info.char}" x${info.count} — first seen in: "${info.context}"`,
    );
    return [
      "cjk-guard: your reply contains East Asian characters the user did not introduce:",
      ...lines,
      "Correct these characters into the user's language, or drop them, unless they are",
      "intentional (quotes, translation). Do not repeat this message; output only the",
      "corrected reply.",
    ].join("\n");
  };

  pi.on("session_start", (_event, ctx) => {
    rebuildFromBranch(ctx);
  });

  pi.on("session_tree", (_event, ctx) => {
    rebuildFromBranch(ctx);
  });

  pi.on("input", (event) => {
    // Extension-injected messages (e.g. our own enforcement messages routed
    // through sendUserMessage elsewhere) never update the profile.
    if (event.source === "extension") return { action: "continue" };
    // WP input bullet: user input also fills the allowed set. message_end
    // fills the same set from the recorded user message, so this matches it
    // character-for-character (behaviorally a no-op, letter matches).
    addToAllowed(event.text);
    // Mechanical normalization only while the guard would be active — and
    // the decision accounts for the current text, so a Latin user's first
    // message (empty profile) IS normalized while an East Asian user's input
    // is never transformed (AC2/AC3).
    const { normalize } = decideInputNormalization({
      textFamily: dominantScriptFamily(event.text),
      storedFamily: dominantScriptFamily(userTexts.join("\n")),
      overrideFamily,
    });
    if (!normalize) {
      userTexts.push(event.text);
      return { action: "continue" };
    }
    const normalized = normalizeEastAsianMechanical(event.text);
    userTexts.push(normalized);
    if (normalized !== event.text) return { action: "transform", text: normalized };
    return { action: "continue" };
  });

  pi.on("before_agent_start", (event) => {
    forcedContinuations = 0;
    gaveUp = false;
    if (!guardActive()) {
      delete event.systemPromptOptions.sections.cjk_guard;
      return;
    }
    event.systemPromptOptions.sections.cjk_guard = STANDING_RULE;
  });

  pi.on("message_end", (event) => {
    const message = event.message;
    if (message.role === "assistant") {
      // Fast path: no East Asian character at all → nothing to normalize and
      // no possible findings; skip the profile recompute entirely.
      if (!EAST_ASIAN_SEARCH_RE.test(extractMessageText(message as ScanMessage))) return;
      if (!guardActive()) return;
      // Mechanical fix on text blocks only; thinking/toolCall blocks untouched.
      const blocks = Array.isArray(message.content) ? message.content : [];
      let changed = false;
      const content = blocks.map((block) => {
        if (
          block !== null &&
          typeof block === "object" &&
          (block as { type?: unknown }).type === "text" &&
          typeof (block as { text?: unknown }).text === "string"
        ) {
          const original = (block as { text: string }).text;
          const fixed = normalizeEastAsianMechanical(original);
          if (fixed !== original) {
            changed = true;
            return { ...block, text: fixed };
          }
        }
        return block;
      });
      const finalMessage = changed ? { ...message, content } : message;
      // Remaining East Asian chars outside the allowed set are findings.
      for (const stray of findStrayEastAsianChars(
        extractMessageText(finalMessage as ScanMessage),
        allowedChars,
      )) {
        runFindings.push(stray);
      }
      if (changed) return { message: finalMessage };
      return;
    }
    if (message.role === "user" || message.role === "toolResult") {
      addToAllowed(extractMessageText(message as ScanMessage));
    }
  });

  pi.on("agent_start", () => {
    runFindings = [];
  });

  pi.on("agent_before_settle", (event, ctx) => {
    if (!guardActive() || gaveUp || runFindings.length === 0) return;
    if (forcedContinuations >= MAX_FORCED_CONTINUATIONS) {
      // Cap reached: warn once, then stop enforcing for this turn.
      gaveUp = true;
      ctx.ui.notify(
        `cjk-guard: East Asian characters remain in the reply (${describeChars(
          runFindings,
          5,
        )}) — enforcement stopped for this turn.`,
        "warning",
      );
      return;
    }
    forcedContinuations += 1;
    return {
      entries: [
        ...event.entries,
        {
          type: "custom_message" as const,
          customType: "cjk-guard",
          content: buildEnforcementContent(runFindings),
          display: true,
        },
      ],
      continue: true,
    };
  });
}