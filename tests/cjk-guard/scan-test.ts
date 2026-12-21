/**
 * Unit tests for extensions/cjk-guard/scan.ts — run with:
 *   node --test tests/cjk-guard/scan-test.ts
 * (Node ≥ 23.6 strips the types natively; no dependencies, no tsconfig.)
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  correctionTarget,
  decideInputNormalization,
  DEFAULT_GUARD_STATE,
  dominantScriptFamily,
  formatGuardStatusDetail,
  formatGuardStatusLine,
  isEastAsianFamily,
  EAST_ASIAN_SEARCH_RE,
  languageClause,
  latestGuardState,
  normalizeEastAsianMechanical,
  parseGuardCommand,
  SCRIPT_FAMILIES,
  findEastAsianChars,
  findStrayEastAsianChars,
  extractMessageText,
  type GuardState,
  type ScanMessage,
} from "../../extensions/cjk-guard/scan.ts";

// --- family detection -------------------------------------------------------

test("dominantScriptFamily: German text is latin", () => {
  assert.equal(dominantScriptFamily("Ich habe eine Frage zur Konfiguration"), "latin");
});

test("dominantScriptFamily: Russian text is cyrillic", () => {
  assert.equal(dominantScriptFamily("Привет, как дела?"), "cyrillic");
});

test("dominantScriptFamily: Greek and Thai texts", () => {
  assert.equal(dominantScriptFamily("Καλημέρα κόσμε"), "greek");
  assert.equal(dominantScriptFamily("สวัสดีชาวโลก"), "thai");
});

test("dominantScriptFamily: Japanese text is an East Asian family", () => {
  const hiragana = dominantScriptFamily("ひらがなのみ");
  const katakana = dominantScriptFamily("カタカナのみ");
  const mixed = dominantScriptFamily("日本語のテキストです");
  assert.ok(isEastAsianFamily(hiragana));
  assert.equal(hiragana, "hiragana");
  assert.equal(katakana, "katakana");
  assert.ok(isEastAsianFamily(mixed));
});

test("dominantScriptFamily: Han and Hangul texts", () => {
  assert.equal(dominantScriptFamily("汉字测试文本"), "han");
  assert.equal(dominantScriptFamily("한글 테스트입니다"), "hangul");
});

test("dominantScriptFamily: no letters is undefined", () => {
  assert.equal(dominantScriptFamily(""), undefined);
  assert.equal(dominantScriptFamily("123 456 !!! …"), undefined);
  assert.equal(dominantScriptFamily("   \n\t  "), undefined);
});

test("dominantScriptFamily: letters outside tracked families is other", () => {
  assert.equal(dominantScriptFamily("שלום עולם"), "other"); // Hebrew
  assert.equal(dominantScriptFamily("আসসালামু আলাইকুম"), "other"); // Bengali
});

test("dominantScriptFamily: fullwidth Latin letters count as latin", () => {
  assert.equal(dominantScriptFamily("ｆｕｌｌｗｉｄｔｈ ＡＢＣ"), "latin");
});

test("isEastAsianFamily: only han/hiragana/katakana/hangul", () => {
  assert.ok(isEastAsianFamily("han"));
  assert.ok(isEastAsianFamily("hiragana"));
  assert.ok(isEastAsianFamily("katakana"));
  assert.ok(isEastAsianFamily("hangul"));
  assert.equal(isEastAsianFamily("latin"), false);
  assert.equal(isEastAsianFamily("cyrillic"), false);
  assert.equal(isEastAsianFamily("other"), false);
  assert.equal(isEastAsianFamily(undefined), false);
});

// --- search regex ------------------------------------------------------------

test("EAST_ASIAN_SEARCH_RE: matches scripts and block characters", () => {
  const matching = [
    "漢", // Han
    "あ", // Hiragana
    "ア", // Katakana
    "한", // Hangul
    "ㄅ", // Bopomofo
    "⺀", // U+2E80, first char of radicals supplement block
    "〟", // U+301F, within 3000–31FF
    "︰", // U+FE30, first char of CJK compatibility forms
    "Ａ", // U+FF01 fullwidth exclamation
    "ｚ", // U+FF5A fullwidth z
    "\u{1F200}", // enclosed ideographic supplement
    "\u{1B000}", // kana supplement
  ];
  for (const ch of matching) {
    assert.ok(EAST_ASIAN_SEARCH_RE.test(ch), `expected match for U+${ch.codePointAt(0)!.toString(16)}`);
  }
});

test("EAST_ASIAN_SEARCH_RE: does not match Latin/Cyrillic/Greek or chars outside the blocks", () => {
  for (const ch of ["a", "Б", "α", "\u00ff", "\u2dff", "\ufe2f", "\u0250"]) {
    // Plain Latin, Cyrillic, Greek, IPA, and chars just below the tracked
    // blocks are outside the search set.
    assert.equal(EAST_ASIAN_SEARCH_RE.test(ch), false, `unexpected match for U+${ch.codePointAt(0)!.toString(16)}`);
  }
  // U+3000 ideographic space is inside 3000–31FF, so it matches; verify.
  assert.ok(EAST_ASIAN_SEARCH_RE.test("\u3000"));
});

// --- mechanical normalization (full WP table) --------------------------------

test("normalizeEastAsianMechanical: fullwidth ASCII forms U+FF01–U+FF5E shift by −0xFEE0", () => {
  assert.equal(normalizeEastAsianMechanical("Ａ"), "A");
  assert.equal(normalizeEastAsianMechanical("ｚ"), "z");
  assert.equal(normalizeEastAsianMechanical("０１２３"), "0123");
  assert.equal(normalizeEastAsianMechanical("！＂＃"), '!"#');
  assert.equal(normalizeEastAsianMechanical("\uff5e"), "~"); // U+FF5E fullwidth tilde
  // Boundaries: every code point in the range maps to its ASCII counterpart.
  for (let code = 0xff01; code <= 0xff5e; code++) {
    const input = String.fromCodePoint(code);
    assert.equal(normalizeEastAsianMechanical(input), String.fromCodePoint(code - 0xfee0));
  }
});

test("normalizeEastAsianMechanical: punctuation table", () => {
  assert.equal(normalizeEastAsianMechanical("\u3000"), " "); // ideographic space
  assert.equal(normalizeEastAsianMechanical("、"), ",");
  assert.equal(normalizeEastAsianMechanical("。"), ".");
  assert.equal(normalizeEastAsianMechanical("「"), '"');
  assert.equal(normalizeEastAsianMechanical("」"), '"');
  assert.equal(normalizeEastAsianMechanical("『"), "'");
  assert.equal(normalizeEastAsianMechanical("』"), "'");
  assert.equal(normalizeEastAsianMechanical("\u301c"), "~"); // U+301C wave dash
});

test("normalizeEastAsianMechanical: real CJK characters are untouched", () => {
  const text = "漢字ひらがなカタカナ한글";
  assert.equal(normalizeEastAsianMechanical(text), text);
});

test("normalizeEastAsianMechanical: mixed text, only mechanical cases change", () => {
  assert.equal(normalizeEastAsianMechanical("ｈｅｌｌｏ、世界"), "hello,世界");
  assert.equal(normalizeEastAsianMechanical("Plain ASCII stays."), "Plain ASCII stays.");
});

test("normalization removes every mechanical case from the search set", () => {
  // Fullwidth forms: none survive in the search set after normalization.
  for (let code = 0xff01; code <= 0xff5e; code++) {
    const normalized = normalizeEastAsianMechanical(String.fromCodePoint(code));
    assert.equal(EAST_ASIAN_SEARCH_RE.test(normalized), false);
  }
  // Punctuation table: same.
  for (const ch of ["\u3000", "、", "。", "「", "」", "『", "』", "\u301c"]) {
    const normalized = normalizeEastAsianMechanical(ch);
    assert.equal(EAST_ASIAN_SEARCH_RE.test(normalized), false, `stray after normalizing ${ch}`);
  }
  // And a whole sentence of mechanical cases normalizes clean.
  const sentence = "ｔｅｓｔ、＂ｑｕｏｔｅ＂。『ｉｎｎｅｒ』\u301c";
  assert.equal(EAST_ASIAN_SEARCH_RE.test(normalizeEastAsianMechanical(sentence)), false);
  // Real CJK still matches after normalization (nothing else was removed).
  assert.ok(EAST_ASIAN_SEARCH_RE.test(normalizeEastAsianMechanical("漢字")));
});

// --- input normalization gate (decideInputNormalization) ---------------------

test("decideInputNormalization: Japanese text is never normalized (AC3)", () => {
  // "これは、林檎です" contains the mechanical case 、 — an East Asian user's
  // input must not be transformed, even as the first message of a session.
  const text = "これは、林檎です";
  // The normalizer WOULD change this text; the gate is what prevents it.
  assert.notEqual(normalizeEastAsianMechanical(text), text);
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily(text),
    storedFamily: undefined,
  });
  assert.equal(decision.effectiveFamily, "hiragana");
  assert.equal(decision.normalize, false);
});

test("decideInputNormalization: Latin text with mechanical cases is normalized", () => {
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: "latin",
  });
  assert.equal(decision.effectiveFamily, "latin");
  assert.equal(decision.normalize, true);
});

test("decideInputNormalization: first message, no stored profile, Latin text → normalize", () => {
  // Profile still empty (first message of the session): the current text
  // alone must trigger normalization for a Latin user (AC2).
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: undefined,
  });
  assert.equal(decision.effectiveFamily, "latin");
  assert.equal(decision.normalize, true);
});

test("decideInputNormalization: no letters and no stored profile → no normalization", () => {
  // Language unknown → guard stays inactive, input untouched.
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily("１２３ ４５６"),
    storedFamily: undefined,
  });
  assert.equal(decision.effectiveFamily, undefined);
  assert.equal(decision.normalize, false);
});

test("decideInputNormalization: override wins over the text family", () => {
  const forcedLatin = decideInputNormalization({
    textFamily: dominantScriptFamily("これは、林檎です"),
    storedFamily: "han",
    overrideFamily: "latin",
  });
  assert.equal(forcedLatin.effectiveFamily, "latin");
  assert.equal(forcedLatin.normalize, true);
  const forcedHan = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: undefined,
    overrideFamily: "han",
  });
  assert.equal(forcedHan.effectiveFamily, "han");
  assert.equal(forcedHan.normalize, false);
});

test("decideInputNormalization: text without letters falls back to the stored profile", () => {
  const storedEastAsian = decideInputNormalization({
    textFamily: undefined,
    storedFamily: "hiragana",
  });
  assert.equal(storedEastAsian.effectiveFamily, "hiragana");
  assert.equal(storedEastAsian.normalize, false);
  const storedLatin = decideInputNormalization({
    textFamily: undefined,
    storedFamily: "latin",
  });
  assert.equal(storedLatin.effectiveFamily, "latin");
  assert.equal(storedLatin.normalize, true);
});

// --- stray finder -------------------------------------------------------------

test("findEastAsianChars: distinct chars with counts and first-occurrence context", () => {
  const found = findEastAsianChars("a 漢 と 漢字");
  assert.deepEqual(
    found.map((info) => [info.char, info.count]),
    [
      ["漢", 2],
      ["と", 1],
      ["字", 1],
    ],
  );
  assert.ok(found[0].context.includes("漢"));
  assert.equal(found[0].context.includes("\n"), false);
});

test("findEastAsianChars: empty for text without East Asian characters", () => {
  assert.deepEqual(findEastAsianChars("hello world 123"), []);
});

test("findStrayEastAsianChars: allowed characters are not strays", () => {
  // "漢字" is allowed context (e.g. quoted by the user); everything else in
  // the text is a stray. Note "、" (U+3001) is in the search set too.
  const text = "漢字 plus ストレイ and 、 mark";
  const allowed = new Set(["漢", "字"]);
  const strays = findStrayEastAsianChars(text, allowed).map((info) => info.char);
  assert.deepEqual(strays, ["ス", "ト", "レ", "イ", "、"]);
});

test("findStrayEastAsianChars: empty allowed set flags everything", () => {
  const strays = findStrayEastAsianChars("漢字ab", new Set()).map((info) => info.char);
  assert.deepEqual(strays, ["漢", "字"]);
});

// --- context snippets: code-point safety (surrogate pairs) -------------------

/** True when `s` contains at least one unpaired (lone) surrogate code unit. */
function hasLoneSurrogate(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = s.charCodeAt(i + 1); // NaN past the end → unpaired
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      const prev = s.charCodeAt(i - 1); // NaN before the start → unpaired
      if (!(prev >= 0xd800 && prev <= 0xdbff)) return true;
    }
  }
  return false;
}

test("findEastAsianChars: context snippet is code-point safe when an astral pair precedes the flagged char (start boundary)", () => {
  // Regression (bug round): 𠮷 (U+20BB7) ends 12 code units before 漢, so a
  // code-unit slice started on the LOW surrogate of the pair.
  const text = "aaaaaaaaaa\u{20BB7}bbbbbbbbbbb漢字";
  const infos = findEastAsianChars(text);
  const han = infos.find((info) => info.char === "漢");
  assert.ok(han, "漢 must be found");
  assert.ok(han!.context.includes("\u{20BB7}"), "the astral pair stays intact");
  assert.ok(han!.context.includes("漢"));
  for (const info of infos) {
    assert.equal(
      hasLoneSurrogate(info.context),
      false,
      `lone surrogate in snippet for ${info.char}`,
    );
  }
});

test("findEastAsianChars: context snippet is code-point safe when an astral pair straddles the end boundary", () => {
  // 漢 at index 0: end = 0 + 1 + CONTEXT_RADIUS(12) = 13 lands on the LOW
  // surrogate of 𠮷, so a code-unit slice ended with an orphaned HIGH half.
  const text = "漢" + "x".repeat(11) + "\u{20BB7}" + "yyyyy";
  const infos = findEastAsianChars(text);
  const han = infos.find((info) => info.char === "漢");
  assert.ok(han, "漢 must be found");
  // The snippet stops before the astral pair instead of cutting it in half.
  assert.equal(han!.context, "漢" + "x".repeat(11));
  for (const info of infos) {
    assert.equal(
      hasLoneSurrogate(info.context),
      false,
      `lone surrogate in snippet for ${info.char}`,
    );
  }
});

// --- message_end fast path prerequisites --------------------------------------

test("message_end fast path prerequisites: text without East Asian chars yields identity normalization and empty results", () => {
  // index.ts skips message_end entirely (before guardActive) when the message
  // has no East Asian character; these scan-level guarantees make that safe:
  // nothing to normalize, nothing to report.
  const text = "Plain ASCII, digits 42, umlauts äöü — nothing East Asian here.";
  assert.equal(EAST_ASIAN_SEARCH_RE.test(text), false);
  assert.equal(normalizeEastAsianMechanical(text), text); // identity
  assert.deepEqual(findEastAsianChars(text), []);
  assert.deepEqual(findStrayEastAsianChars(text, new Set()), []);
});

// --- structural text extraction ----------------------------------------------

test("extractMessageText: user message with plain string content", () => {
  const message = { role: "user", content: "Hallo zusammen" } as ScanMessage;
  assert.equal(extractMessageText(message), "Hallo zusammen");
});

test("extractMessageText: user message with block content (images skipped)", () => {
  const message = {
    role: "user",
    content: [
      { type: "text", text: "Was ist das?" },
      { type: "image", data: "base64", mimeType: "image/png" },
    ],
  } as ScanMessage;
  assert.equal(extractMessageText(message), "Was ist das?");
});

test("extractMessageText: assistant message extracts text blocks only", () => {
  const message = {
    role: "assistant",
    content: [
      { type: "thinking", thinking: "internal reasoning 漢字" },
      { type: "text", text: "Erste Antwort" },
      { type: "toolCall", id: "c1", name: "bash", arguments: { command: "ls" } },
      { type: "text", text: "Zweite Antwort" },
    ],
  } as ScanMessage;
  assert.equal(extractMessageText(message), "Erste Antwort\nZweite Antwort");
});

test("extractMessageText: toolResult message extracts text blocks", () => {
  const message = {
    role: "toolResult",
    toolCallId: "c1",
    toolName: "bash",
    content: [{ type: "text", text: "output 漢字 hier" }],
    isError: false,
  } as ScanMessage;
  assert.equal(extractMessageText(message), "output 漢字 hier");
});

test("extractMessageText: other roles and malformed content yield empty string", () => {
  assert.equal(extractMessageText({ role: "system", content: "prompt" } as ScanMessage), "");
  assert.equal(extractMessageText({ role: "custom", content: "x" } as ScanMessage), "");
  assert.equal(extractMessageText({ role: "assistant", content: undefined } as ScanMessage), "");
});

// --- guard controls: command parsing (parseGuardCommand) ----------------------

test("parseGuardCommand: no args or only whitespace → status; case-insensitive subcommands", () => {
  assert.deepEqual(parseGuardCommand(""), { action: "status" });
  assert.deepEqual(parseGuardCommand("   "), { action: "status" });
  assert.deepEqual(parseGuardCommand("status"), { action: "status" });
  assert.deepEqual(parseGuardCommand("STATUS"), { action: "status" });
  assert.deepEqual(parseGuardCommand("on"), { action: "enable" });
  assert.deepEqual(parseGuardCommand("ON"), { action: "enable" });
  assert.deepEqual(parseGuardCommand("off"), { action: "disable" });
  assert.deepEqual(parseGuardCommand("Off"), { action: "disable" });
});

test("parseGuardCommand: trims and splits on whitespace runs", () => {
  assert.deepEqual(parseGuardCommand("  on  "), { action: "enable" });
  assert.deepEqual(parseGuardCommand("lang\t  han  "), { action: "setLanguage", family: "han" });
  assert.deepEqual(parseGuardCommand("lang   auto"), { action: "autoLanguage" });
});

test("parseGuardCommand: extra tokens after status/on/off → usage", () => {
  assert.deepEqual(parseGuardCommand("status now"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("on please"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("off now please"), { action: "usage" });
});

test("parseGuardCommand: lang <family> case-insensitive; lang auto clears the override", () => {
  assert.deepEqual(parseGuardCommand("lang latin"), { action: "setLanguage", family: "latin" });
  assert.deepEqual(parseGuardCommand("lang HAN"), { action: "setLanguage", family: "han" });
  assert.deepEqual(parseGuardCommand("lang Hangul"), { action: "setLanguage", family: "hangul" });
  assert.deepEqual(parseGuardCommand("lang auto"), { action: "autoLanguage" });
  assert.deepEqual(parseGuardCommand("lang AUTO"), { action: "autoLanguage" });
});

test("parseGuardCommand: strict — unknown subcommand, lang without family, unknown family, extra tokens → usage", () => {
  assert.deepEqual(parseGuardCommand("toggle"), { action: "usage" });
  assert.deepEqual(parseGuardCommand(""), { action: "status" }); // sanity: empty is NOT usage
  assert.deepEqual(parseGuardCommand("lang"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("lang klingon"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("lang latin han"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("lang auto extra"), { action: "usage" });
  assert.deepEqual(parseGuardCommand("on off"), { action: "usage" });
});

// --- guard controls: state restore (latestGuardState) -------------------------

test("latestGuardState: no entries → defaults (on + auto)", () => {
  assert.deepEqual(latestGuardState([]), { enabled: true, langOverride: null });
  assert.deepEqual(latestGuardState([]), DEFAULT_GUARD_STATE);
  // Foreign customTypes and non-custom entries are ignored entirely.
  assert.deepEqual(
    latestGuardState([
      { type: "message", message: { role: "user", content: "hi" } },
      { type: "custom", customType: "other-ext-state", data: { enabled: false } },
    ]),
    { enabled: true, langOverride: null },
  );
});

test("latestGuardState: last valid entry wins", () => {
  // First and last state entries deliberately differ (and the middle one
  // again): a first-wins or middle-wins implementation fails here.
  const entries = [
    { type: "custom", customType: "cjk-guard-state", data: { enabled: false, langOverride: null } },
    { type: "message", message: { role: "user", content: "hi" } },
    { type: "custom", customType: "cjk-guard-state", data: { enabled: true, langOverride: "han" } },
    { type: "custom", customType: "cjk-guard-state", data: { enabled: true, langOverride: null } },
  ];
  assert.deepEqual(latestGuardState(entries), { enabled: true, langOverride: null });
});

test("latestGuardState: malformed data is skipped; only-malformed falls back to default", () => {
  const malformed = [
    { type: "custom", customType: "cjk-guard-state", data: undefined },
    { type: "custom", customType: "cjk-guard-state", data: null },
    { type: "custom", customType: "cjk-guard-state", data: "off" },
    { type: "custom", customType: "cjk-guard-state", data: { enabled: "yes", langOverride: null } },
    { type: "custom", customType: "cjk-guard-state", data: { enabled: true } }, // langOverride missing
    { type: "custom", customType: "cjk-guard-state", data: { enabled: true, langOverride: "klingon" } },
  ];
  for (const entry of malformed) {
    assert.deepEqual(latestGuardState([entry]), { enabled: true, langOverride: null });
  }
  // A valid entry after malformed data still wins.
  const entries = [
    ...malformed,
    { type: "custom", customType: "cjk-guard-state", data: { enabled: false, langOverride: "latin" } },
  ];
  assert.deepEqual(latestGuardState(entries), { enabled: false, langOverride: "latin" });
  // Malformed data after a valid entry never overwrites it (last-wins
  // applies to valid entries only).
  assert.deepEqual(
    latestGuardState([
      { type: "custom", customType: "cjk-guard-state", data: { enabled: false, langOverride: "latin" } },
      { type: "custom", customType: "cjk-guard-state", data: { enabled: "yes", langOverride: null } },
    ]),
    { enabled: false, langOverride: "latin" },
  );
});

// --- guard controls: status formatters (pinned strings) -----------------------

test("formatGuardStatusLine: the four pinned short forms", () => {
  const on: GuardState = { enabled: true, langOverride: null };
  const onLatin: GuardState = { enabled: true, langOverride: "latin" };
  const off: GuardState = { enabled: false, langOverride: null };
  // on + auto + known family / on + auto + no letters yet / on + override / off
  assert.equal(formatGuardStatusLine(on, "latin"), "cjk-guard: on · lang auto → latin");
  assert.equal(formatGuardStatusLine(on, "other"), "cjk-guard: on · lang auto → other");
  assert.equal(formatGuardStatusLine(on, undefined), "cjk-guard: on · lang auto → none");
  assert.equal(formatGuardStatusLine(onLatin, "han"), "cjk-guard: on · lang latin (override)");
  // off wins over any language state.
  assert.equal(formatGuardStatusLine(off, "latin"), "cjk-guard: off");
  assert.equal(formatGuardStatusLine({ enabled: false, langOverride: "latin" }, undefined), "cjk-guard: off");
});

test("formatGuardStatusDetail: the four pinned long forms", () => {
  const on: GuardState = { enabled: true, langOverride: null };
  const onLatin: GuardState = { enabled: true, langOverride: "latin" };
  const off: GuardState = { enabled: false, langOverride: null };
  assert.equal(
    formatGuardStatusDetail(on, "latin"),
    "cjk-guard: on · language: auto → latin (detected)",
  );
  assert.equal(
    formatGuardStatusDetail(on, undefined),
    "cjk-guard: on · language: auto → unknown (no letters yet)",
  );
  assert.equal(
    formatGuardStatusDetail(onLatin, "han"),
    "cjk-guard: on · language: latin (user override)",
  );
  assert.equal(
    formatGuardStatusDetail(off, undefined),
    "cjk-guard: off · turn the guard on with /cjk-guard on",
  );
});

// --- guard controls: normalization precedence (command > env > text > stored) --

test("decideInputNormalization: command override wins over env, text and stored", () => {
  // User switched to latin although the text and stored profile are East Asian.
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily("これは、林檎です"),
    storedFamily: "han",
    overrideFamily: "han",
    commandFamily: "latin",
  });
  assert.equal(decision.effectiveFamily, "latin");
  assert.equal(decision.normalize, true);
  // Other direction: command override forces a non-normalizing family.
  const forcedHan = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: undefined,
    overrideFamily: "latin",
    commandFamily: "han",
  });
  assert.equal(forcedHan.effectiveFamily, "han");
  assert.equal(forcedHan.normalize, false);
});

test("decideInputNormalization: env override wins over text without command override", () => {
  const decision = decideInputNormalization({
    textFamily: dominantScriptFamily("漢字テスト"),
    storedFamily: "han",
    overrideFamily: "latin",
  });
  assert.equal(decision.effectiveFamily, "latin");
  assert.equal(decision.normalize, true);
});

test("decideInputNormalization: backward compatible — commandFamily optional, old call shapes unchanged", () => {
  // The exact shapes the pre-controls tests use still behave identically.
  const plain = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: undefined,
  });
  assert.equal(plain.effectiveFamily, "latin");
  assert.equal(plain.normalize, true);
  const withEnvOnly = decideInputNormalization({
    textFamily: dominantScriptFamily("これは、林檎です"),
    storedFamily: "hiragana",
    overrideFamily: undefined,
  });
  assert.equal(withEnvOnly.effectiveFamily, "hiragana");
  assert.equal(withEnvOnly.normalize, false);
});

test("decideInputNormalization: current text wins over the stored profile", () => {
  // No command/env override: the text family must decide. A Latin user
  // (stored latin) pastes Japanese for translation — the quoted CJK must
  // NOT be normalized; a stored>text swap would mangle it.
  const pastedTranslation = decideInputNormalization({
    textFamily: dominantScriptFamily("これは、林檎です"),
    storedFamily: "latin",
  });
  assert.equal(pastedTranslation.effectiveFamily, "hiragana");
  assert.equal(pastedTranslation.normalize, false);
  // Reverse direction: a Japanese user (stored hiragana) writes Latin.
  const latinAside = decideInputNormalization({
    textFamily: dominantScriptFamily("Hallo、Welt"),
    storedFamily: "hiragana",
  });
  assert.equal(latinAside.effectiveFamily, "latin");
  assert.equal(latinAside.normalize, true);
});

// --- guard controls: prompt phrasing (languageClause / correctionTarget) ------

test("languageClause: every tracked family is named verbatim; other falls back", () => {
  for (const family of SCRIPT_FAMILIES) {
    assert.equal(languageClause(family), `is ${family}`);
  }
  // "other" cannot be named ("is other") — family-agnostic pre-controls phrasing.
  assert.equal(languageClause("other"), "is not East Asian");
});

test("correctionTarget: every tracked family is named verbatim; other falls back", () => {
  for (const family of SCRIPT_FAMILIES) {
    assert.equal(correctionTarget(family), `into ${family} (the user's language)`);
  }
  // Same fallback rationale as languageClause.
  assert.equal(correctionTarget("other"), "into the user's language");
});