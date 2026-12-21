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
gate (effective family = command override → env override → current text →
stored profile; AC2/AC3), context-snippet code-point safety (surrogate pairs at
snippet boundaries), and the `message_end` fast-path prerequisites (text without
East Asian characters → identity normalization, empty search and stray results).
The `cjk-guard-controls` WP adds T-35+ for the runtime controls: command
parsing (every action, case-insensitivity, every strict-usage case), state
restore (default, last-wins, malformed skipped, foreign customTypes ignored),
both pinned status formatters (all four states each), the normalization
precedence chain including backward compatibility of `decideInputNormalization`
and the current-text-over-stored leg pinned in both directions, and the
prompt-phrasing helpers (`languageClause` / `correctionTarget`: tracked
families named verbatim, family-agnostic fallback for the untracked `other`
family). 50 tests in total.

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
| T-35 | Command: empty args + case-insensitivity      | `""`, `"   "`, `STATUS`, `ON`, `Off`                     | `status` / `enable` / `disable`                             | parseGuardCommand: no args or only whitespace → status …         |
| T-36 | Command: trimming and whitespace runs         | `"  on  "`, `"lang\than  "`, `"lang   auto"`             | enable / setLanguage han / autoLanguage                     | parseGuardCommand: trims and splits on whitespace runs           |
| T-37 | Command: extra tokens after status/on/off     | `"status now"`, `"on please"`, `"off now please"`        | `usage`                                                     | parseGuardCommand: extra tokens after status/on/off → usage      |
| T-38 | Command: lang family + auto                   | `lang latin` / `lang HAN` / `lang Hangul` / `lang AUTO`  | setLanguage (family) / autoLanguage                         | parseGuardCommand: lang <family> case-insensitive …              |
| T-39 | Command: strict usage cases                   | unknown subcommand, `lang` alone, unknown family, extra tokens | `usage` (empty args stays `status`)                    | parseGuardCommand: strict — unknown subcommand … → usage         |
| T-40 | State: absent → defaults                      | `[]`, message + foreign customType entries               | `{ enabled: true, langOverride: null }`                     | latestGuardState: no entries → defaults (on + auto)              |
| T-41 | State: last valid entry wins                  | three cjk-guard-state entries (first ≠ middle ≠ last) interleaved with a message | the last entry's state — a first-/middle-wins impl fails | latestGuardState: last valid entry wins |
| T-42 | State: malformed data skipped                 | missing/unknown/invalid fields, malformed-then-valid, valid-then-malformed | default; the valid entry wins in both orderings | latestGuardState: malformed data is skipped …                    |
| T-43 | Footer: the four pinned short forms           | on+auto known/`other`/undefined, on+override, off        | pinned `cjk-guard: …` strings                               | formatGuardStatusLine: the four pinned short forms               |
| T-44 | Notify: the four pinned long forms            | on+auto known/no letters, on+override, off               | pinned `cjk-guard: …` strings                               | formatGuardStatusDetail: the four pinned long forms              |
| T-45 | Gate: command override wins over everything   | command `latin` + East Asian text + stored han (and reverse) | effective = command family, both directions              | decideInputNormalization: command override wins over env …       |
| T-46 | Gate: env override without command override   | East Asian text, stored han, env `latin`                 | `latin`, `normalize: true`                                  | decideInputNormalization: env override wins over text …          |
| T-47 | Gate: backward compatibility                  | pre-controls call shapes, no `commandFamily`             | identical results to the shipped decision                   | decideInputNormalization: backward compatible …                  |
| T-48 | Gate: current text beats stored profile       | text `hiragana` + stored `latin` / text `latin` + stored `hiragana`, no override | follows the text family, both directions             | decideInputNormalization: current text wins over the stored profile |
| T-49 | Phrasing: standing-rule clause                | every tracked family + `other`                           | `is {family}` verbatim; `other` → `is not East Asian`       | languageClause: every tracked family is named verbatim …         |
| T-50 | Phrasing: correction-target clause            | every tracked family + `other`                           | `into {family} (the user's language)`; `other` → `into the user's language` | correctionTarget: every tracked family is named verbatim … |

## Extending

Add a `test(...)` block to `tests/cjk-guard/scan-test.ts` and re-run the command
above. Keep `scan.ts` free of pi imports so the tests stay dependency-free; pi
wiring lives in `extensions/cjk-guard/index.ts` and is exercised by hand (load
the extension in pi, per the README Extensions section), not by these unit tests.