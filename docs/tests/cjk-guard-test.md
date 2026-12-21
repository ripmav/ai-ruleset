# scan-test.ts

Test files: `tests/cjk-guard/scan-test.ts`
Issue: none

Unit tests for the pure detection/normalization module `extensions/cjk-guard/scan.ts`
(no pi imports). Run with:

```bash
node --test tests/cjk-guard/scan-test.ts
```

Node ≥ 23.6 strips the TypeScript types natively, so there is no build step, no
tsconfig, and no dependencies. The tests cover the WP acceptance criterion 1:
script-family detection, the East Asian search regex, the full mechanical
normalization table, stray-vs-allowed detection, and structural text extraction
for the user/assistant/toolResult message shapes — plus the input-normalization
gate (effective family = env override → current text → stored profile; AC2/AC3),
context-snippet code-point safety (surrogate pairs at snippet boundaries), and
the `message_end` fast-path prerequisites (text without East Asian characters →
identity normalization, empty search and stray results). 34 tests in total.

| ID   | Scenario                                          | Input / setup                                             | Expected result                                             | Test name                                                       |
| ---- | ------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------- |
| T-01 | Latin/German dominant                              | German sentence                                           | `latin`                                                     | dominantScriptFamily: German text is latin                       |
| T-02 | Cyrillic dominant                                  | Russian sentence                                           | `cyrillic`                                                  | dominantScriptFamily: Russian text is cyrillic                   |
| T-03 | Greek and Thai dominant                            | Greek / Thai sentences                                     | `greek` / `thai`                                            | dominantScriptFamily: Greek and Thai texts                       |
| T-04 | Japanese is an East Asian family                   | hiragana / katakana / mixed Japanese                       | East Asian family (`hiragana`/`katakana`)                    | dominantScriptFamily: Japanese text is an East Asian family      |
| T-05 | Han and Hangul dominant                            | Chinese / Korean text                                      | `han` / `hangul`                                            | dominantScriptFamily: Han and Hangul texts                       |
| T-06 | No letters                                         | empty, digits+punctuation, whitespace                      | `undefined`                                                 | dominantScriptFamily: no letters is undefined                    |
| T-07 | Letters outside tracked families                   | Hebrew / Bengali                                           | `other`                                                     | dominantScriptFamily: letters outside tracked families is other  |
| T-08 | Fullwidth Latin is Latin                           | `ｆｕｌｌｗｉｄｔｈ ＡＢＣ`                              | `latin`                                                     | dominantScriptFamily: fullwidth Latin letters count as latin     |
| T-09 | isEastAsianFamily membership                       | each family + `other` + `undefined`                        | true only for han/hiragana/katakana/hangul                   | isEastAsianFamily: only han/hiragana/katakana/hangul             |
| T-10 | Search regex matches scripts + block chars         | Han/kana/Hangul/Bopomofo, block boundaries, U+1F200/U+1B000 | every sample matches                                        | EAST_ASIAN_SEARCH_RE: matches scripts and block characters       |
| T-11 | Search regex rejects non-East-Asian                 | Latin/Cyrillic/Greek/IPA, chars just below tracked blocks  | no match                                                    | EAST_ASIAN_SEARCH_RE: does not match Latin/Cyrillic/Greek …      |
| T-12 | Fullwidth ASCII shift                              | every code point U+FF01–U+FF5E                             | code − 0xFEE0 (ASCII)                                       | normalizeEastAsianMechanical: fullwidth ASCII forms …            |
| T-13 | Punctuation table                                  | 、 。 「 」 『 』 ～ U+3000                              | `,` `.` `"` `"` `'` `'` `~` space                           | normalizeEastAsianMechanical: punctuation table                  |
| T-14 | Real CJK untouched                                 | 漢字ひらがなカタカナ한글                              | unchanged                                                   | normalizeEastAsianMechanical: real CJK characters are untouched  |
| T-15 | Mixed text, only mechanical cases change           | `ｈｅｌｌｏ、世界`                                    | `hello,世界`                                                | normalizeEastAsianMechanical: mixed text …                       |
| T-16 | Normalization clears the search set                | each mechanical case + a full mechanical sentence          | normalized result no longer matches the search regex         | normalization removes every mechanical case from the search set  |
| T-17 | Char search: counts + context                      | `a 漢 と 漢字`                                         | distinct chars, counts, first-occurrence context             | findEastAsianChars: distinct chars with counts …                 |
| T-18 | Char search: no East Asian chars                   | `hello world 123`                                      | empty list                                                  | findEastAsianChars: empty for text without East Asian characters |
| T-19 | Stray vs allowed                                   | text with an allowed subset                                | only non-allowed chars are strays                           | findStrayEastAsianChars: allowed characters are not strays       |
| T-20 | Stray with empty allowed set                       | `漢字ab` with empty set                                    | every East Asian char is a stray                             | findStrayEastAsianChars: empty allowed set flags everything      |
| T-21 | Extract: user string                               | `{ role: "user", content: "…" }`                           | the string                                                   | extractMessageText: user message with plain string content       |
| T-22 | Extract: user blocks, images skipped               | text + image blocks                                        | only the text block                                         | extractMessageText: user message with block content …            |
| T-23 | Extract: assistant text blocks only                | thinking + text + toolCall + text                          | text blocks joined, thinking/toolCall skipped                | extractMessageText: assistant message extracts text blocks only  |
| T-24 | Extract: toolResult                                | toolResult text block                                      | the text                                                    | extractMessageText: toolResult message extracts text blocks      |
| T-25 | Extract: other roles / malformed                   | system, custom, missing content                            | empty string                                                | extractMessageText: other roles and malformed content …          |
| T-26 | Gate: Japanese text never normalized          | `これは、林檎です`, no stored profile                     | `hiragana`, `normalize: false`                              | decideInputNormalization: Japanese text is never normalized (AC3) |
| T-27 | Gate: Latin text with mechanical cases        | `Hallo、Welt`, stored `latin`                             | `normalize: true`                                           | decideInputNormalization: Latin text with mechanical cases …     |
| T-28 | Gate: first message, empty profile            | `Hallo、Welt`, no stored profile                          | `normalize: true`                                           | decideInputNormalization: first message, no stored profile …     |
| T-29 | Gate: no letters, no profile                  | `１２３ ４５６`, no stored profile                        | `undefined`, `normalize: false`                             | decideInputNormalization: no letters and no stored profile …     |
| T-30 | Gate: override wins over text                 | override `latin` + Japanese / override `han` + Latin      | override direction wins both ways                          | decideInputNormalization: override wins over the text family     |
| T-31 | Gate: letterless text → stored profile        | textFamily `undefined`, stored `hiragana` / `latin`       | follows the stored profile                                  | decideInputNormalization: text without letters falls back …      |
| T-32 | Context: astral pair before flagged char      | `aaaaaaaaaa𠮷bbbbbbbbbbb漢字`                      | snippet for 漢 free of lone surrogates, pair intact         | findEastAsianChars: context snippet is code-point safe when an astral pair precedes … |
| T-33 | Context: astral pair straddling the end       | `漢` + 11×`x` + `𠮷` + `yyyyy`                   | snippet for 漢 = `漢xxxxxxxxxxx`; no lone surrogates        | findEastAsianChars: context snippet is code-point safe when an astral pair straddles … |
| T-34 | Fast path: no East Asian characters           | ASCII/Latin-1 text without East Asian chars              | regex no-match ⇒ identity normalization, empty results      | message_end fast path prerequisites: …                           |

## Extending

Add a `test(...)` block to `tests/cjk-guard/scan-test.ts` and re-run the command
above. Keep `scan.ts` free of pi imports so the tests stay dependency-free; pi
wiring lives in `extensions/cjk-guard/index.ts` and is exercised by hand (load
the extension in pi, per the README Extensions section), not by these unit tests.