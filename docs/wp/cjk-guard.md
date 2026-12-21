# WP: `cjk-guard` — Pi extension enforcing East Asian script correction

- **Tier:** L (new feature, multi-file, acceptance criteria below)
- **Branch:** `feat/cjk-guard` (from `main` @ `39e39fa`)
- **Goal:** A Pi extension that enforces searching for East Asian script characters
  (Han, kana, Hangul, fullwidth/compatibility forms) in the conversation and
  correcting them according to the user's language.
- **Request (verbatim, German):** "schreibe eine Extension für den Pi-Harness
  (pi.dev) diese soll erzwingen nach asiatischen Schriftzeichen zu suchen und
  diese mit zu korrigieren nach der Sprache des Users"

## Interpretation (binding)

The user's language is detected from their messages by dominant script family.
When the user's script is **not** East Asian (e.g. Latin for German/English),
East Asian characters are anomalies:

1. **Mechanically safe** cases (fullwidth ASCII forms, ideographic space, CJK
   punctuation with one unambiguous Latin equivalent) are corrected
   automatically.
2. **Real CJK characters** (Han/kana/Hangul) that the user never introduced are
   flagged with their exact occurrences and the model is forced to correct them
   into the user's language (bounded continuation — never an endless loop).
3. A standing system-prompt rule makes the model scan **everything it writes**
   (messages, files, code comments) for stray CJK and correct it — this covers
   file work, which the extension cannot inspect generically.

When the user's dominant script **is** East Asian (zh/ja/ko), the guard is
inactive for that session turn — those characters are the user's language.

## Scope (deliver exactly this)

1. `extensions/cjk-guard/scan.ts` — pure detection/normalization module, **no**
   pi imports (unit-testable with `node --test`).
2. `extensions/cjk-guard/index.ts` — pi wiring (default-exported factory).
3. `tests/cjk-guard/scan-test.ts` — `node:test` unit tests for `scan.ts`.
4. `docs/tests/cjk-guard-test.md` — short doc: what is tested, how to run, how to extend.
5. `README.md` — new **Extensions** section: purpose, behavior, configuration,
   installation (pi package / copy to `~/.pi/agent/extensions/`), test command.
6. `package.json` — add `extensions` to `files` (npm packaging); adjust
   `description` to mention the extension.
7. `docs/wp/cjk-guard.md` — this WP + task log (process artifact).

## Binding behavior spec

### Detection (`scan.ts`)

- `dominantScriptFamily(text)`: majority family among letter characters —
  `latin`, `cyrillic`, `greek`, `arabic`, `devanagari`, `thai`, `han`,
  `hiragana`, `katakana`, `hangul`; `"other"` when letters exist but none of
  these; `undefined` when the text has no letters. Fullwidth Latin letters
  (U+FF21…) count as `latin` (their Unicode script).
- Env override `CJK_GUARD_SCRIPT`: `auto` (default) or any family name above,
  case-insensitive. Read in `index.ts` at factory time.
- `isEastAsianFamily(f)`: `han | hiragana | katakana | hangul`.
- Guard active ⇔ expected family is known and **not** East Asian.

### Search set (East Asian characters)

Regex (with `u` flag) covering: `\p{Script=Han}`, `\p{Script=Hiragana}`,
`\p{Script=Katakana}`, `\p{Script=Hangul}`, `\p{Script=Bopomofo}`, and blocks
U+2E80–U+2FDF, U+3000–U+31FF, U+FE30–U+FE6F, U+FF00–U+FFEF,
U+1F200–U+1F2FF, U+1B000–U+1B0FF.

### Mechanical normalization (only while guard active)

| Input | Output |
|-------|--------|
| U+FF01–U+FF5E (fullwidth forms) | ASCII: code − 0xFEE0 |
| U+3000 | space |
| U+3001 、 | `,` |
| U+3002 。 | `.` |
| U+300C 「 / U+300D 」 | `"` |
| U+300E 『 / U+300F 』 | `'` |
| U+301C ～ | `~` |

Applied to: user input via `input` transform; assistant text blocks via
`message_end` message replacement (role and all other fields preserved).

### Allowed-character set

East Asian characters seen in **user messages** and **tool results** on the
active branch are legitimate context (quotes, translations, reading tasks) and
are never flagged in assistant replies. Rebuilt from
`ctx.sessionManager.getBranch()` on `session_start` and `session_tree`;
updated incrementally from `message_end` (roles `user`, `toolResult`).

### Enforcement wiring (`index.ts`)

- `input`: update profile (skip `source: "extension"` for profile updates),
  build allowed set, mechanically normalize → `{ action: "transform", text }`
  when changed.
- `before_agent_start`: reset the per-turn continuation counter; while guard
  active, set `event.systemPromptOptions.sections.cjk_guard` to a standing
  rule: scan every text you write (messages, files, comments) for East Asian
  characters; correct strays into the user's language unless intentional.
  Delete the section when the guard is inactive.
- `message_end`: assistant text → mechanical fix (replace message when
  changed); remaining East Asian characters not in the allowed set are
  collected as findings for the current run.
- `agent_start`: reset current-run findings.
- `agent_before_settle`: while guard active, if findings remain and the
  per-turn forced-continuation count is < 2 → append a `custom_message` entry
  (`customType: "cjk-guard"`, `display: true`) listing up to 20 distinct stray
  characters with counts and instructing the model to correct them into the
  user's language; return `{ entries, continue: true }` and increment the
  counter. When the cap is reached and findings remain → one
  `ctx.ui.notify(..., "warning")` (giving up), then stop enforcing for the turn.
- `session_start` / `session_tree`: rebuild profile + allowed set from branch
  entries; reset run state.

### Out of scope

- No commands, tools, flags, shortcuts, widgets, or custom UI beyond `notify`.
- No new dependencies. No version bump. No changes to skills, catalog, hooks.
- No scanning of tool-call inputs or file contents by the extension itself
  (the standing prompt rule covers what the model writes).
- No language-name detection beyond script family.

## Acceptance criteria

1. `node --test tests/cjk-guard/scan-test.ts` passes. Tests cover: family
   detection (German→latin, Russian→cyrillic, Japanese text→East Asian family,
   no letters→`undefined`, letters outside tracked families→`other`), stray
   detection against an allowed set, the full mechanical normalization table,
   text extraction from user/assistant/toolResult message shapes, and that
   normalization removes every mechanical case from the search set.
2. German user → assistant reply containing CJK absent from the user input →
   correction instruction injected and at most 2 forced continuations, then a
   warning; assistant reply containing only fullwidth forms → normalized
   silently, no continuation.
3. Japanese/Korean/Chinese user (dominant East Asian script) → guard inactive:
   no transforms, no injected messages, no notify.
4. User quotes CJK in their prompt (or a tool result contains CJK) → those
   characters are allowed in replies, no enforcement.
5. The extension loads in real pi without errors — evidence: smoke command +
   observed output, or an explicit statement that it could not be verified and why.
6. README Extensions section + `docs/tests/cjk-guard-test.md` exist and match
   shipped behavior; `package.json` `files` includes `extensions`.
7. Diff contains nothing outside the scope above (no scope creep).

## Task log

- L-1 (orchestrator): branch `feat/cjk-guard` created from `main` @ `39e39fa`;
  WP written; git identity verified as `ripmav-bot[bot]`.
- L-2 (implementer): implemented the extension per the WP. Added
  `extensions/cjk-guard/scan.ts` (pure module, no pi imports: search regex from
  script properties + block ranges, `dominantScriptFamily`, `isEastAsianFamily`,
  mechanical normalization, `findEastAsianChars`, stray finder, structural text
  extraction) and `extensions/cjk-guard/index.ts` (default factory wiring
  `input`, `before_agent_start`, `message_end`, `agent_start`,
  `agent_before_settle`, `session_start`, `session_tree`; `CJK_GUARD_SCRIPT`
  override read at factory time). Added `tests/cjk-guard/scan-test.ts`
  (25 tests), `docs/tests/cjk-guard-test.md`, README Extensions section,
  `extensions` in `package.json` `files` + description. Verification:
  `node --test tests/cjk-guard/scan-test.ts` → 25 pass / 0 fail; smoke load
  `pi -e ./extensions/cjk-guard/index.ts --print "Antworte nur mit OK"` → exit 0,
  empty stderr. End-to-end in real pi: German prompt quoting 林檎 made the model
  emit stray 相应 — 林檎 was allowed (user-quoted), 相应 was flagged and the
  enforcement entry injected, final answer corrected to German; a Japanese prompt
  left the guard inactive (0 prompt sections, 0 injected entries). Smoke session
  files and temp logs removed.
- L-3 (orchestrator): verified implementer run 6674bdc9 — commit `4e3c49d` pushed to
  origin/feat/cjk-guard, identity ripmav-bot[bot]; re-ran
  `node --test tests/cjk-guard/scan-test.ts` → 25 pass / 0 fail; remote ref equals
  local head; clean tree. Not checked (per implementer report): fullwidth-only live
  run, cap/warning path in real pi, session_tree rebuild, tsc type-check. Launching
  completeness review (round 1, fresh read-only run).
- L-4 (implementer, fix round): completeness review verdict INCOMPLETE with one
  numbered gap. Gap 1 CONFIRMED and fixed: the `input` handler applied mechanical
  normalization unconditionally (old index.ts:126–134, normalize at :130,
  transform at :132, no `guardActive()` gate), so e.g. a Japanese "これは、林檎です"
  became "これは,林檎です" — violating AC3 and the spec section "Mechanical
  normalization (only while guard active)"; the assistant path did gate (:149).
  Fix: new pure `decideInputNormalization` in scan.ts — effective family = env
  override → dominant family of the CURRENT text (if it has letters) → stored
  profile; normalize ⇔ effective family known and not East Asian — consumed by
  the `input` handler, so a Japanese first message is never transformed while a
  Latin user's first message (empty profile) IS normalized when it contains
  mechanical cases. Profile-update semantics unchanged (every non-extension
  input still pushes its text). 6 unit tests added (T-26–T-31 in
  docs/tests/cjk-guard-test.md): Japanese→no normalize; Latin with mechanical
  cases→normalize; first message without stored profile Latin→normalize; no
  letters + no profile→no normalize; override wins over text (both directions);
  letterless text falls back to the stored profile. Orchestrator decisions
  implemented: `input` handler now also adds the input's East Asian chars to
  the allowed set (same set `message_end` fills from the recorded user message,
  behaviorally a no-op, letter matches); README script parenthetical now
  includes Bopomofo. Kept as-is per orchestrator: context snippet in
  enforcement messages, family tie-break order, no live fullwidth-only run,
  `custom_message` boundary (no change). No finding rejected. Verification:
  `node --test tests/cjk-guard/scan-test.ts` → 31 pass / 0 fail; smoke load
  `pi -e ./extensions/cjk-guard/index.ts --no-session --print "Antworte nur mit
  OK"` → exit 0, stdout `OK`, empty stderr. Not checked: live Japanese-input run
  in real pi (the gate is pinned by unit tests; the L-2 smoke already showed 0
  prompt sections / 0 injected entries for Japanese).
- L-4 (fixer, run 5ca45994): Gap 1 confirmed + fixed — new pure
  `decideInputNormalization` in scan.ts (override → text family → stored
  profile; normalize ⇔ known ∧ not East Asian), consumed by the input handler;
  6 regression tests added (31 total). Orchestrator decisions implemented:
  input allowed-set line, README Bopomofo. Kept as-is: context snippet,
  tie-break, no live fullwidth run, custom_message boundary. Commit `c98b78a`,
  pushed; smoke load re-run clean.
- L-5 (orchestrator): re-ran tests at `c98b78a` → 31 pass / 0 fail; remote =
  local head; clean tree. Launching completeness re-review (round 2, fresh
  read-only run).
- L-6 (implementer, bug round): bug-review verdict "2 bugs" — both findings
  CONFIRMED against the code, both fixed per the orchestrator decisions.
  Bug 1 [MED] confirmed by reproduction: `contextAround` slices at UTF-16
  code-unit offsets, so astral pairs can be cut in half — the reviewer trace
  `"aaaaaaaaaa𠮷bbbbbbbbbbb漢字"` yielded `"\udfb7bbbbbbbbbbb漢字"` for 漢
  (lone low surrogate; 漢 at code-unit index 23, slice start 11), and an
  astral pair straddling `end` left an orphaned high half
  (`"漢xxxxxxxxxxx\ud842"`). Fixed inside `contextAround` per the reviewer's
  minimal fix: both slice boundaries snap to code-point edges (pull the high
  surrogate in when `start` lands on a low half; drop it when `end` does).
  Tests T-32/T-33 pin the exact trace and the end-boundary case, checking
  every code unit of every snippet for lone surrogates. Bug 2 [LOW,
  efficiency] confirmed at the cited lines (whole-session profile recomputed
  per call; call sites `before_agent_start`/`message_end`/`agent_before_settle`,
  repeated `join` in `input`). Implemented ONLY the orchestrator-approved
  `message_end` fast path: an assistant message whose text contains no East
  Asian character returns before `guardActive()` (nothing to normalize, no
  possible findings); behavior identical for messages that do contain them.
  Profile memoization NOT implemented (rejected: stale-cache bug class);
  accepted residual risk recorded as a one-line comment at `expectedFamily`.
  Test T-34 pins the scan-level prerequisites (no East Asian chars → identity
  normalization, empty char and stray results); the index.ts fast-path wiring
  itself stays covered by the smoke runs, not by unit tests. Reviewer
  questions (session-wide vs per-message profile, "other"→active,
  dirty-earlier-message continuation, 20-char truncation, latin tie-break,
  upper-boundary test gap, /reload env staleness, doc table ordering):
  acknowledged as accepted/spec-conformant per orchestrator — no action.
  Verification: `node --test tests/cjk-guard/scan-test.ts` → 34 pass / 0 fail;
  smoke `pi -e ./extensions/cjk-guard/index.ts --no-session --print "Antworte
  nur mit OK"` → exit 0, stdout `OK`, empty stderr.
- L-6 (bug reviewer, run 86125f3b): verdict 2 bugs — [MED] lone surrogates in
  context snippets (contextAround slices at code units); [LOW] guardActive()
  per-call profile recompute (fast path or documented residual). Questions
  (session-wide profile, "other"→active, dirty-earlier-message, truncation at
  20, latin tie-break, upper-boundary test gap, /reload env, doc ordering):
  accepted as spec-conformant / residual, no action.
- L-7 (fixer, run 0063f06b + orchestrator verification): Bug 1 fixed
  (code-point-safe contextAround, tests T-32/T-33); Bug 2 fixed via message_end
  fast path only, memoization rejected by orchestrator decision (residual
  recorded as one-line comment), test T-34. Commit `fee00b5`, pushed; 34/34
  tests pass (orchestrator re-run); P1 probe re-run: lone surrogates gone.
  Launching bug re-review (round 2, fresh read-only run).
- L-8 (orchestrator): bug re-review round 2 verdict **CLEAN** (fresh read-only
  run 01a298d9, head `153e2d2`). Bug-1 closure: closed — `contextAround` snaps
  both slice boundaries to code-point edges, no well-formed input yields a lone
  surrogate, T-32/T-33 non-vacuous (fail against the old code-unit slice),
  `hasLoneSurrogate` correct. Bug-2 closure: closed — fast path is the first
  statement of the assistant branch before `guardActive()`, skipping is
  behavior-identical in both directions, residual comment present at
  `expectedFamily`, no memoization per the binding decision. No new bugs.
  One awareness question (not a finding): T-34 pins the scan-level
  prerequisites but not the index.ts fast-path wiring itself — unit tests
  cannot import pi; consistent with the established architecture, no action.
  Final verification at `153e2d2`: `node --test tests/cjk-guard/scan-test.ts`
  → 34 pass / 0 fail; smoke load `pi -e ./extensions/cjk-guard/index.ts
  --no-session --print "Antworte nur mit OK"` → exit 0, stdout `OK`, empty
  stderr; remote = local head; clean tree. All 7 acceptance criteria met.
  **WP complete** — dev cycle finished (implementer → completeness r1/r2 →
  bug r1/fix/r2); PR opened against `main`, merge stays with the user.
