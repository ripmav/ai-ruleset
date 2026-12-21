/**
 * Unit tests for extensions/cjk-guard/scan.ts — run with:
 *   node --test tests/cjk-guard/scan-test.ts
 * (Node ≥ 23.6 strips the types natively; no dependencies, no tsconfig.)
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  dominantScriptFamily,
  isEastAsianFamily,
  EAST_ASIAN_SEARCH_RE,
  normalizeEastAsianMechanical,
  findEastAsianChars,
  findStrayEastAsianChars,
  extractMessageText,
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