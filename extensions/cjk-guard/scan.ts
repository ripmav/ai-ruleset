/**
 * cjk-guard scan module — pure detection and mechanical normalization.
 *
 * No imports from pi packages: this module must stay unit-testable with
 * `node --test tests/cjk-guard/scan-test.ts`. See docs/wp/cjk-guard.md for
 * the binding behavior spec.
 */

/** Tracked script families for user-language detection. */
export type ScriptFamily =
  | "latin"
  | "cyrillic"
  | "greek"
  | "arabic"
  | "devanagari"
  | "thai"
  | "han"
  | "hiragana"
  | "katakana"
  | "hangul";

export const SCRIPT_FAMILIES: readonly ScriptFamily[] = [
  "latin",
  "cyrillic",
  "greek",
  "arabic",
  "devanagari",
  "thai",
  "han",
  "hiragana",
  "katakana",
  "hangul",
];

/** Result of dominant-script detection: a family, "other", or undefined (no letters). */
export type DominantScriptFamily = ScriptFamily | "other" | undefined;

// ---------------------------------------------------------------------------
// Search set: East Asian characters
// ---------------------------------------------------------------------------

const SEARCH_SCRIPTS = ["Han", "Hiragana", "Katakana", "Hangul", "Bopomofo"];

const SEARCH_BLOCKS: readonly (readonly [number, number])[] = [
  [0x2e80, 0x2fdf], // CJK Radicals Supplement .. Kangxi Radicals Supplement
  [0x3000, 0x31ff], // CJK Symbols and Punctuation .. Bopomofo
  [0xfe30, 0xfe6f], // CJK Compatibility Forms .. Small Form Variants
  [0xff00, 0xffef], // Halfwidth and Fullwidth Forms
  [0x1f200, 0x1f2ff], // Enclosed Ideographic Supplement
  [0x1b000, 0x1b0ff], // Kana Supplement
];

const escapeBlockBound = (code: number): string =>
  code > 0xffff ? `\\u{${code.toString(16)}}` : `\\u${code.toString(16).padStart(4, "0")}`;

/**
 * The East Asian search regex (with `u` flag), built from the WP's script
 * properties plus block ranges. Not global: safe to reuse `.test()` freely.
 */
export const EAST_ASIAN_SEARCH_RE = new RegExp(
  `[${SEARCH_SCRIPTS.map((script) => `\\p{Script=${script}}`).join("")}` +
    SEARCH_BLOCKS.map(([lo, hi]) => `${escapeBlockBound(lo)}-${escapeBlockBound(hi)}`).join("") +
    "]",
  "u",
);

const EAST_ASIAN_FAMILIES: ReadonlySet<ScriptFamily> = new Set([
  "han",
  "hiragana",
  "katakana",
  "hangul",
]);

/** True for the East Asian script families (han, hiragana, katakana, hangul). */
export function isEastAsianFamily(family: DominantScriptFamily): boolean {
  return family !== undefined && EAST_ASIAN_FAMILIES.has(family as ScriptFamily);
}

// ---------------------------------------------------------------------------
// Dominant script family detection
// ---------------------------------------------------------------------------

const FAMILY_TESTS: readonly (readonly [ScriptFamily, RegExp])[] = [
  ["latin", /\p{Script=Latin}/u],
  ["cyrillic", /\p{Script=Cyrillic}/u],
  ["greek", /\p{Script=Greek}/u],
  ["arabic", /\p{Script=Arabic}/u],
  ["devanagari", /\p{Script=Devanagari}/u],
  ["thai", /\p{Script=Thai}/u],
  ["han", /\p{Script=Han}/u],
  ["hiragana", /\p{Script=Hiragana}/u],
  ["katakana", /\p{Script=Katakana}/u],
  ["hangul", /\p{Script=Hangul}/u],
];

const LETTER_RE = /\p{L}/u;

/**
 * Majority script family among the letter characters of `text`. Fullwidth
 * Latin letters (U+FF21…) count as `latin` — that is their Unicode script.
 * Returns `undefined` when the text has no letters, `"other"` when letters
 * exist but none belong to a tracked family. Ties resolve to the family
 * listed first in SCRIPT_FAMILIES (deterministic).
 */
export function dominantScriptFamily(text: string): DominantScriptFamily {
  const counts = new Map<ScriptFamily, number>();
  let letters = 0;
  for (const ch of text) {
    if (!LETTER_RE.test(ch)) continue;
    letters++;
    for (const [family, re] of FAMILY_TESTS) {
      if (re.test(ch)) {
        counts.set(family, (counts.get(family) ?? 0) + 1);
        break;
      }
    }
  }
  if (letters === 0) return undefined;
  let best: ScriptFamily | undefined;
  let bestCount = 0;
  for (const family of SCRIPT_FAMILIES) {
    const count = counts.get(family) ?? 0;
    if (count > bestCount) {
      best = family;
      bestCount = count;
    }
  }
  return best ?? "other";
}

// ---------------------------------------------------------------------------
// Guard controls: session state, command parsing, status + prompt phrasing
// ---------------------------------------------------------------------------

/** Session-level runtime state, persisted via appendEntry (see index.ts). */
export interface GuardState {
  enabled: boolean;
  langOverride: ScriptFamily | null;
}

export const DEFAULT_GUARD_STATE: GuardState = { enabled: true, langOverride: null };

/** customType of the persisted state entries; also the appendEntry key. */
export const GUARD_STATE_CUSTOM_TYPE = "cjk-guard-state";

/** Parsed result of the `/cjk-guard` command arguments. */
export type GuardCommand =
  | { action: "status" }
  | { action: "enable" }
  | { action: "disable" }
  | { action: "setLanguage"; family: ScriptFamily }
  | { action: "autoLanguage" }
  | { action: "usage" };

/**
 * Parses `/cjk-guard` arguments case-insensitively (trim, whitespace split).
 * Strict: unknown subcommand, `lang` without a family, or extra tokens all
 * yield `{ action: "usage" }` — the caller must leave the state unchanged.
 */
export function parseGuardCommand(args: string): GuardCommand {
  const trimmed = args.trim();
  if (trimmed === "") return { action: "status" };
  const [head, ...rest] = trimmed.split(/\s+/);
  switch (head.toLowerCase()) {
    case "status":
      return rest.length === 0 ? { action: "status" } : { action: "usage" };
    case "on":
      return rest.length === 0 ? { action: "enable" } : { action: "usage" };
    case "off":
      return rest.length === 0 ? { action: "disable" } : { action: "usage" };
    case "lang": {
      if (rest.length !== 1) return { action: "usage" };
      const token = rest[0].toLowerCase();
      if (token === "auto") return { action: "autoLanguage" };
      const family = SCRIPT_FAMILIES.find((candidate) => candidate === token);
      return family !== undefined ? { action: "setLanguage", family } : { action: "usage" };
    }
    default:
      return { action: "usage" };
  }
}

/** Structural view of a session entry, as far as the state restore cares. */
export interface GuardStateEntry {
  type: string;
  customType?: string;
  data?: unknown;
}

/** Validates appended data back into a GuardState; malformed → undefined. */
function asGuardState(data: unknown): GuardState | undefined {
  if (data === null || typeof data !== "object") return undefined;
  const candidate = data as Partial<GuardState>;
  if (typeof candidate.enabled !== "boolean") return undefined;
  if (
    candidate.langOverride !== null &&
    !SCRIPT_FAMILIES.includes(candidate.langOverride as ScriptFamily)
  ) {
    return undefined;
  }
  return { enabled: candidate.enabled, langOverride: candidate.langOverride as ScriptFamily | null };
}

/**
 * Last valid `cjk-guard-state` entry on the branch wins; foreign customTypes
 * and malformed data are skipped, absent/invalid → the default state.
 */
export function latestGuardState(entries: readonly GuardStateEntry[]): GuardState {
  let state: GuardState | undefined;
  for (const entry of entries) {
    if (entry.type !== "custom" || entry.customType !== GUARD_STATE_CUSTOM_TYPE) continue;
    const candidate = asGuardState(entry.data);
    if (candidate !== undefined) state = candidate;
  }
  return state ?? { ...DEFAULT_GUARD_STATE };
}

/** Short footer form (`ctx.ui.setStatus`), pinned by the WP. */
export function formatGuardStatusLine(state: GuardState, family: DominantScriptFamily): string {
  if (!state.enabled) return "cjk-guard: off";
  if (state.langOverride !== null) return `cjk-guard: on · lang ${state.langOverride} (override)`;
  return `cjk-guard: on · lang auto → ${family ?? "none"}`;
}

/** Long notify form of `/cjk-guard [status]`, pinned by the WP. */
export function formatGuardStatusDetail(state: GuardState, family: DominantScriptFamily): string {
  if (!state.enabled) return "cjk-guard: off · turn the guard on with /cjk-guard on";
  if (state.langOverride !== null) {
    return `cjk-guard: on · language: ${state.langOverride} (user override)`;
  }
  return family === undefined
    ? "cjk-guard: on · language: auto → unknown (no letters yet)"
    : `cjk-guard: on · language: auto → ${family} (detected)`;
}

/**
 * Standing-rule clause for the user's language: a tracked family is named
 * explicitly ("is latin"), but "other" (dominant script outside the tracked
 * families) cannot be — "is other" would be nonsense — so it falls back to
 * the family-agnostic pre-controls phrasing. Both prompt builders run only
 * while the guard is active, so the family is known.
 */
export function languageClause(family: DominantScriptFamily): string {
  return family === "other" ? "is not East Asian" : `is ${family}`;
}

/**
 * Enforcement-message clause for the correction target: a tracked family is
 * named with the "(the user's language)" gloss, "other" falls back to the
 * family-agnostic phrasing (same rationale as languageClause).
 */
export function correctionTarget(family: DominantScriptFamily): string {
  return family === "other"
    ? "into the user's language"
    : `into ${family} (the user's language)`;
}

// ---------------------------------------------------------------------------
// Mechanical normalization (only applied while the guard is active)
// ---------------------------------------------------------------------------

/** Inputs of the input-handler normalization decision. */
export interface InputNormalizationInput {
  /** Dominant family of the current input text; undefined when it has no letters. */
  textFamily: DominantScriptFamily;
  /** Dominant family of the stored user profile; undefined when unknown. */
  storedFamily: DominantScriptFamily;
  /** Env override family (`CJK_GUARD_SCRIPT`), if set. */
  overrideFamily?: ScriptFamily;
  /**
   * Command override family (`/cjk-guard lang …`), if set; wins over
   * everything. `null` is accepted because the persisted state carries
   * `ScriptFamily | null`; `??` treats it as unset.
   */
  commandFamily?: ScriptFamily | null;
}

/** Result of the input-handler normalization decision. */
export interface InputNormalizationDecision {
  /** Whether to mechanically normalize the current input text. */
  normalize: boolean;
  /** The effective family the decision is based on (may be undefined). */
  effectiveFamily: DominantScriptFamily;
}

/**
 * Pure gate for the `input` handler: mechanical normalization runs only
 * while the guard would be active, and the decision must account for the
 * CURRENT input text, not just the stored profile — otherwise the first
 * message of a session (profile still empty) would never be normalized even
 * for a Latin user. Effective family precedence: command override → env
 * override → dominant family of the current text (if it has letters) →
 * stored profile. Normalize ⇔ the effective family is known and not East
 * Asian.
 */
export function decideInputNormalization(
  input: InputNormalizationInput,
): InputNormalizationDecision {
  const { textFamily, storedFamily, overrideFamily, commandFamily } = input;
  const effectiveFamily = commandFamily ?? overrideFamily ?? textFamily ?? storedFamily;
  return {
    normalize: effectiveFamily !== undefined && !isEastAsianFamily(effectiveFamily),
    effectiveFamily,
  };
}

const MECHANICAL_PUNCTUATION: ReadonlyMap<number, string> = new Map([
  [0x3000, " "], // ideographic space
  [0x3001, ","], // 、
  [0x3002, "."], // 。
  [0x300c, '"'], // 「
  [0x300d, '"'], // 」
  [0x300e, "'"], // 『
  [0x300f, "'"], // 』
  [0x301c, "~"], // ～
]);

/**
 * Mechanically safe normalization per the WP table: fullwidth ASCII forms
 * (U+FF01–U+FF5E) shift to ASCII by −0xFEE0, ideographic space becomes a
 * space, and CJK punctuation with one unambiguous Latin equivalent is mapped
 * to it. Everything else — real Han/kana/Hangul included — is untouched.
 * Returns the input unchanged (same string) when there is nothing to fix.
 */
export function normalizeEastAsianMechanical(text: string): string {
  if (!EAST_ASIAN_SEARCH_RE.test(text)) return text;
  let out = "";
  let changed = false;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    let replacement: string | undefined;
    if (code >= 0xff01 && code <= 0xff5e) {
      replacement = String.fromCodePoint(code - 0xfee0);
    } else {
      replacement = MECHANICAL_PUNCTUATION.get(code);
    }
    if (replacement === undefined) {
      out += ch;
    } else {
      out += replacement;
      changed = true;
    }
  }
  return changed ? out : text;
}

// ---------------------------------------------------------------------------
// East Asian character search
// ---------------------------------------------------------------------------

export interface EastAsianCharInfo {
  /** The distinct East Asian character. */
  char: string;
  /** How often it occurs in the text. */
  count: number;
  /** Single-line context snippet around the first occurrence. */
  context: string;
}

const CONTEXT_RADIUS = 12;

function contextAround(text: string, index: number, char: string): string {
  // `index` and the radius are UTF-16 code-unit offsets, but the slice must
  // not cut a surrogate pair in half: snap both boundaries to code-point
  // edges so snippets never carry a lone surrogate.
  const isLowSurrogate = (s: string, i: number): boolean =>
    i > 0 && s.charCodeAt(i) >= 0xdc00 && s.charCodeAt(i) <= 0xdfff;
  let start = Math.max(0, index - CONTEXT_RADIUS);
  if (isLowSurrogate(text, start)) start -= 1; // pull the pair's high surrogate in
  let end = Math.min(text.length, index + char.length + CONTEXT_RADIUS);
  if (isLowSurrogate(text, end)) end -= 1; // drop the orphaned high surrogate
  return text
    .slice(start, end)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Distinct East Asian characters in `text`, ordered by first occurrence,
 * each with its total count and a context snippet of the first occurrence.
 */
export function findEastAsianChars(text: string): EastAsianCharInfo[] {
  const infos = new Map<string, EastAsianCharInfo>();
  for (let i = 0; i < text.length; ) {
    const code = text.codePointAt(i)!;
    const ch = String.fromCodePoint(code);
    if (EAST_ASIAN_SEARCH_RE.test(ch)) {
      const existing = infos.get(ch);
      if (existing) {
        existing.count++;
      } else {
        infos.set(ch, { char: ch, count: 1, context: contextAround(text, i, ch) });
      }
    }
    i += code > 0xffff ? 2 : 1;
  }
  return [...infos.values()];
}

/**
 * Stray finder: East Asian characters in `text` that are NOT in `allowed`
 * (the allowed set collects East Asian characters the user or tool results
 * introduced, which are legitimate context).
 */
export function findStrayEastAsianChars(
  text: string,
  allowed: ReadonlySet<string>,
): EastAsianCharInfo[] {
  return findEastAsianChars(text).filter((info) => !allowed.has(info.char));
}

// ---------------------------------------------------------------------------
// Structural text extraction (no pi imports — structural types only)
// ---------------------------------------------------------------------------

/** A text content block; other block types (thinking, toolCall, image, …) are opaque. */
export interface ScanTextBlock {
  type: "text";
  text: string;
}

export interface ScanOpaqueBlock {
  type: string;
}

export type ScanContentBlock = ScanTextBlock | ScanOpaqueBlock;

/** Structural view of the message shapes the guard inspects. */
export type ScanMessage =
  | { role: "user"; content: string | ScanContentBlock[] }
  | { role: "assistant" | "toolResult"; content: ScanContentBlock[] }
  | { role: string; content: unknown };

/**
 * Concatenated text of a user, assistant or toolResult message: plain user
 * strings as-is, otherwise the `type: "text"` blocks only. Thinking and
 * toolCall blocks are never extracted. Other roles yield "".
 */
export function extractMessageText(message: ScanMessage): string {
  const role = message.role;
  if (role !== "user" && role !== "assistant" && role !== "toolResult") return "";
  const content: unknown = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const block of content) {
    if (
      block !== null &&
      typeof block === "object" &&
      (block as ScanContentBlock).type === "text" &&
      typeof (block as ScanTextBlock).text === "string"
    ) {
      parts.push((block as ScanTextBlock).text);
    }
  }
  return parts.join("\n");
}