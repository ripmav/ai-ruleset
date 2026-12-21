# WP: `cjk-guard-controls` — toggle + language override for the cjk-guard extension

- **Tier:** L (new feature, multi-file, acceptance criteria below)
- **Branch:** `feat/cjk-guard-controls` (from `main` @ `5ebb688` = PR #18 merge)
- **Goal:** Make the `cjk-guard` extension switchable (default **on**) and make the
  user's language overridable (default: detected, visibly marked as such).
- **Request (verbatim, German):** "Erweitere die neue extension `cjk-guard`. Sie soll
  ein- und ausschaltbar sein (default eingeschaltet) und die Sprache soll überschrieben
  werden können. (Default ist die erkannte Sprache und wird so markiert)"

## Interpretation (binding — user-confirmed 2026-12-21)

Two open decisions were asked and answered ("Q1: a, Q2: passt"):

- **Q1 = a — session-level state.** The toggle/override apply to the current session,
  survive resume/reload via `pi.appendEntry()`; every **new** session starts with the
  defaults (on, language auto). No global config file, no `settings.json` integration.
- **Q2 = the proposed interface:**
  - `/cjk-guard` (no arg) or `/cjk-guard status` → status notify
  - `/cjk-guard on` / `off` → toggle (default **on**)
  - `/cjk-guard lang <family>` / `lang auto` → set/clear the language override
    (validated against the known families; invalid → usage notify, state unchanged)
  - **Marking:** the footer status (`ctx.ui.setStatus`) shows the state permanently;
    the standing rule and the enforcement message name the effective family explicitly.
  - Precedence: **command override > `CJK_GUARD_SCRIPT` env > auto-detect.**
  - User-facing strings stay **English** (consistent with the shipped extension);
    the German examples from the design discussion map 1:1.

## Binding behavior spec

### State

```ts
type GuardState = { enabled: boolean; langOverride: ScriptFamily | null };
const DEFAULT_GUARD_STATE: GuardState = { enabled: true, langOverride: null };
```

- In-memory state in the factory; every change persists via
  `pi.appendEntry("cjk-guard-state", { enabled, langOverride })`.
- Restore on `session_start` and `session_tree`: scan `ctx.sessionManager.getBranch()`
  entries, **last** `customType === "cjk-guard-state"` entry wins; malformed data →
  default. Restoration runs together with `rebuildFromBranch`.
- `session_tree`/fork: state is re-restored from the new branch like the profile.

### Command (`/cjk-guard`)

- Registered via `pi.registerCommand("cjk-guard", { description, getArgumentCompletions, handler })`.
  Completions: `status`, `on`, `off`, `lang`, plus the family names.
- Handler parses args case-insensitively (trim, single whitespace split; strict:
  unknown subcommand, `lang` without family, or extra tokens → usage notify, `"warning"`).
- Confirmation notifies (`"info"`):
  - on: `cjk-guard: enabled`
  - off: `cjk-guard: disabled`
  - lang set: `cjk-guard: language override set to {family}`
  - lang auto: `cjk-guard: language override cleared (auto-detect)`
  - usage: `cjk-guard: usage: /cjk-guard [status|on|off|lang <family>|lang auto] — families: {SCRIPT_FAMILIES.join(", ")}`
- Status notify (long form, `"info"`) for no-arg/`status`:
  - on + auto + known family: `cjk-guard: on · language: auto → {family} (detected)`
  - on + auto + no letters yet: `cjk-guard: on · language: auto → unknown (no letters yet)`
  - on + override: `cjk-guard: on · language: {family} (user override)`
  - off: `cjk-guard: off · turn the guard on with /cjk-guard on`

### Footer marking (`ctx.ui.setStatus("cjk-guard", …)`)

Short forms, pinned (unit-tested via a pure formatter):

- on + auto + known: `cjk-guard: on · lang auto → {family}`
- on + auto + unknown: `cjk-guard: on · lang auto → none`
- on + override: `cjk-guard: on · lang {family} (override)`
- off: `cjk-guard: off`

Refreshed at: factory init, every command change, `before_agent_start` (family may
have become known), `session_start`, `session_tree`. Must not throw when no TUI is
present (print mode) — guard if needed; the smoke run proves it.

### Enforcement gating

- `guardActive()` becomes `state.enabled && family known && family not East Asian`.
  Disabled ⇒ every existing enforcement path stops: standing-rule section deleted
  (`before_agent_start`), no input normalization, no assistant message processing,
  no findings, no forced continuations, no notify-give-up.
- Allowed-set accumulation (`addToAllowed`) stays **unconditional** (input handler +
  `message_end` user/toolResult branches) so re-enabling mid-session keeps a consistent
  allowed set.
- `message_end` assistant branch: `if (!state.enabled) return;` before the fast path.
- Toggling on mid-turn takes effect from the next `before_agent_start` (section
  rebuild); toggling off takes effect immediately (all gates check live).

### Language precedence

- Effective family (guard gating + status): `state.langOverride ?? envOverride ??
  dominantScriptFamily(userTexts)` — unchanged fallbacks, command override on top.
- `decideInputNormalization` gains an optional `commandFamily` parameter; effective
  order becomes `commandFamily ?? overrideFamily(env) ?? textFamily (if letters) ??
  storedFamily`. Existing callers/tests stay valid (parameter optional).
- Consequence (binding, user-initiated): with `lang latin` active, East Asian user
  input IS mechanically normalized (fullwidth forms → ASCII). That is the override's
  purpose; real CJK chars in user text remain allowed (allowed set).
- Standing rule sentence "The user's language is not East Asian in this session."
  becomes: "The user's language is {family} in this session ({auto-detected|user
  override})." Rest of `STANDING_RULE` unchanged.
- Enforcement content: "Correct these characters into the user's language" becomes
  "Correct these characters into {family} (the user's language)".

### Pure helpers in `scan.ts` (no pi imports — unit-testable)

1. `GuardState` type + `DEFAULT_GUARD_STATE`.
2. `parseGuardCommand(args: string)` →
   `{action:"status"} | {action:"enable"} | {action:"disable"} |`
   `{action:"setLanguage"; family} | {action:"autoLanguage"} | {action:"usage"}`.
3. `latestGuardState(entries)` — entries structurally typed
   (`{type: string; customType?: string; data?: unknown}`); last valid match wins,
   malformed/absent → default.
4. `formatGuardStatusLine(state, family)` — the four short forms above.
5. `formatGuardStatusDetail(state, family)` — the four long forms above.
6. `decideInputNormalization` — extended per above (backward compatible).

### Out of scope

- No global/persistent config file, no `settings.json` integration (Q1=a).
- No entry renderer for the state entries (they stay invisible; the status line is
  the marking).
- No new dependencies. No changes to detection families, the search set, or the
  mechanical normalization table.
- No changes to other extensions, skills, catalog, hooks, `package.json`.

## Acceptance criteria

1. `node --test tests/cjk-guard/scan-test.ts` passes. New tests (T-35+) cover:
   `parseGuardCommand` (every action, case-insensitivity, every usage case),
   `latestGuardState` (default, last-wins, malformed, foreign customTypes ignored),
   both formatters (all four states each), `decideInputNormalization` precedence
   (command > env > text > stored; command=latin with East Asian text → normalize;
   backward compatibility). The existing 34 tests stay unchanged and green.
2. Default behavior (no state entries, no env, no command) is byte-identical to the
   shipped cjk-guard: on + auto-detect.
3. Behavior matrix (pinned by unit tests where pure; live checks where wiring):
   - `off` → no prompt section, no transforms, no findings, no continuations;
     footer `cjk-guard: off`.
   - `on` after `off` → enforcement resumes.
   - `lang han` for a Latin user → guard inactive (East Asian family wins);
     footer shows `han (override)`.
   - `lang auto` → detection resumes.
   - invalid family / bad subcommand → usage notify (warning), state unchanged.
   - state survives session resume (appendEntry + restore); a new session starts
     at defaults.
4. The extension loads in real pi without errors and the command registers: smoke
   `pi -e ./extensions/cjk-guard/index.ts --no-session --print "Antworte nur mit OK"`
   → exit 0, stdout `OK`, empty stderr (this also proves no crash without TUI).
   Command handlers cannot run in print mode: attempt an interactive/RPC check; if
   not feasible, state explicitly what could not be verified and why.
5. README Extensions section + `docs/tests/cjk-guard-test.md` match shipped
   behavior, including commands, state scope, marking, and the precedence chain.
6. Diff contains nothing outside the scope above (no scope creep).

## Task log

- L-1 (orchestrator): branch `feat/cjk-guard-controls` created from `main` @ `5ebb688`;
  WP + orchestrator brief written; design confirmed by user (Q1=a session-level,
  Q2 interface as proposed, English strings). Env verified: model
  Qwen4.0 35B (Solheim), reasoning high, tool pi; git identity `ripmav-bot[bot]`.
  Launch path: **A** (native `subagent` tool; the session is interactive, matching
  the cjk-guard cycle). Next: fresh implementer run.
- L-2 (orchestrator): launched implementer run `9c57dc9e-cbe0-460e-a0b1-5bfe2db753d2@1`
  (profile implementation, brief inline, model solheim/qwen4-35b-a3b high); settled
  after 85 tool calls. Orchestrator verification at `90052d5`: commits `76a07a3`
  (feat) + `90052d5` (docs) pushed, remote = local, clean tree, identity
  ripmav-bot[bot] + Assisted-by footers correct; `node --test
  tests/cjk-guard/scan-test.ts` → **47 pass / 0 fail** (re-run); smoke
  `pi -e ./extensions/cjk-guard/index.ts --no-session --print "Antworte nur mit OK"`
  → exit 0, stdout `OK`, empty stderr; `git diff --stat 17257b2..HEAD` = exactly the
  six in-scope files (README, test doc, WP log, index.ts, scan.ts, scan-test.ts).
  Implementer reported 4 interpretation notes (factory-init refresh → session_start;
  env override reports as "auto-detected" in the standing-rule source token; AC2
  "byte-identical" = gating behavior, standing-rule text changes per spec; completions
  without `auto`) and an unverified list (real-TUI footer rendering, session_tree/fork
  restore live-drive, give-up path re-trigger, autocomplete UX, no tsc type-check).
  Launching completeness review round 1 (fresh read-only run).
- L-3 (orchestrator): completeness review r1 run `2c9c5bdd-c29e-4021-b88d-359febd37ab6@1`
  (review profile, read-only) settled: **VERDICT: COMPLETE**, zero gaps — every scope
  bullet, binding-spec item and AC delivered; all four implementer interpretation notes
  judged FAITHFUL (factory-init → session_start; env override → "auto-detected" token;
  AC2 = gating identity; completions without `auto`). Five "observed, not scored"
  items recorded as bug-review seeds: (1) README marking sentence overclaims the source
  token for the enforcement message (prose, not spec); (2) no single test for the
  text>stored precedence leg (pinned jointly T-28/T-31 + ?? chain); (3) mid-turn
  re-enable corner — off→on before settle continues on stale findings (unbound);
  (4) pre-existing stale comment at index.ts:216-217 ("sendUserMessage elsewhere",
  comment-only, from PR #18); (5) reviewer could not byte-diff old tests (no git in
  profile) — converging evidence accepted. Launching bug review (fresh read-only run).
- L-2 (implementer, fresh run): scope implemented as specified.
  `scan.ts`: GuardState + DEFAULT_GUARD_STATE, GUARD_STATE_CUSTOM_TYPE,
  parseGuardCommand (strict, case-insensitive), latestGuardState (last valid
  wins; foreign customTypes and malformed data skipped), formatGuardStatusLine /
  formatGuardStatusDetail (pinned strings), decideInputNormalization gains the
  optional `commandFamily` (precedence command > env > text > stored,
  backward compatible). `index.ts`: session state persisted via
  `pi.appendEntry("cjk-guard-state", …)`, restored in rebuildFromBranch
  (session_start + session_tree); `/cjk-guard` registered with description +
  getArgumentCompletions (status/on/off/lang + families, per the pinned list);
  `setStatus("cjk-guard", …)` refreshed in rebuildFromBranch, every command
  change, and before_agent_start; guardActive includes `state.enabled`; disabled
  early-returns in input (after the unconditional addToAllowed) and in the
  message_end assistant branch (before the fast path); standing rule and
  enforcement content name the effective family + source.
  Interpretation notes (no silent deviation): (1) the extension factory
  receives only `pi` — no ctx — so the "factory init" status refresh is covered
  by session_start, which fires immediately after load; (2) the standing-rule
  source token "user override" counts the command override only; the env
  override reports as "auto-detected" (the spec's binary choice and the status
  strings define "user override" as the command-level one); (3) AC2
  "byte-identical" read as identical gating/decision behavior — the standing-
  rule sentence itself changes by explicit spec; (4) completions follow the
  pinned list exactly (`auto` is not a completion token).
  Verification: `node --test tests/cjk-guard/scan-test.ts` → 47 pass / 0 fail
  (34 old unchanged + 13 new, T-35..T-47); smoke
  `pi -e ./extensions/cjk-guard/index.ts --no-session --print "Antworte nur mit
  OK"` → exit 0, stdout `OK`, empty stderr. Command handlers WERE exercised
  live (AC4 asked for an attempt): drove pi RPC mode via a scratch script —
  get_commands shows the registration; every pinned notify string observed
  (status/on/off/lang set/lang auto/usage warnings incl. `lang auto auto`);
  setStatus events observed (`on · lang auto → latin`, `off`, `on · lang han
  (override)`); persistence verified across processes: session file carries the
  `cjk-guard-state` entries, a resumed session restores off+han and shows the
  off long form, `on`/`lang auto` then behave per spec; a fresh session starts
  at defaults. Enforcement matrix live: guard off → ありがとう reply stays,
  no enforcement entries, system message patches `cjk_guard: null` (section
  removed); `on` after `off` → two forced continuations with
  "Correct these characters into latin (the user's language)"; `lang han` for
  the Latin user → guard inactive again (section removed, no enforcement).
  NOT verified: real-TUI footer rendering (setStatus verified via RPC events,
  not visually in a terminal); session_tree/fork restore specifically (same
  rebuildFromBranch path as the verified session_start restore); the give-up
  warning path (untouched shipped code); autocomplete UX in the TUI editor.
  Next: completeness review.
- L-4 (orchestrator): bug review r1 run `39529b63-a5e8-4ed4-940f-afe80a40028b@1`
  (review profile, read-only, hand-derived probes) settled: **VERDICT: 4 bugs**, all
  LOW. Orchestrator confirmed ALL FOUR against the code (own reads at `009d40b`):
  1. T-41 vacuous for last-wins (first == last state entry `{false,null}`; a
     first-wins impl passes all 47 tests); `[valid, malformed]` ordering untested.
  2. text>stored precedence leg unpinned (scan.ts:274 chain; no test with
     text≠stored and no override; a swap passes everything and would mangle a
     Latin user's pasted translation source).
  3. README marking sentence overclaims: enforcement message (index.ts:152) names
     the family but no source token (AC5 doc-match).
  4. "other" family → broken prose ("The user's language is other in this session",
     "into other (the user's language)"); SCRIPT_FAMILIES excludes "other" so it
     only arises from detection, and guardActive treats it as active (accepted
     residual since PR #18) — pre-delta phrasing was family-agnostic and correct;
     delta-introduced prose regression.
  Decisions: 1–3 fix as proposed (test discriminator + `[valid,malformed]`
  assertion; precedence test both directions; README sentence split). 4 FIX with
  orchestrator design: family-agnostic fallback for "other" in BOTH builders
  (standing rule: pre-delta "not East Asian" clause + source token; enforcement:
  pre-delta "the user's language" clause); extract the phrasing decision into pure
  scan.ts helpers so both branches are unit-testable; named-family strings stay
  byte-identical; footer formatters unchanged ("other" is factual there). Type
  question (commandFamily?: ScriptFamily receives ScriptFamily|null — runtime ok,
  latent strict-tsc break): FIX, widen to `ScriptFamily | null`.
  Residuals recorded, no action: env-forced family labeled "auto-detected"
  (completeness + bug review concur); mid-turn off→on stale-findings continuation
  (bounded by the unchanged 2-per-turn cap, findings still real); stale comment
  index.ts:216-217 (pre-existing from PR #18, comment-only, outside this delta);
  docs T-36 row abbreviation. Launching fixer round (fresh implementation run,
  verdict verbatim + decisions; max 2 fix rounds, this is 1).
- L-4 (fixer, run 72a14a23-48ad-4d19-aeaf-9b7aa02148c8@1): all four findings
  re-verified at `93080a0` (all confirmed) and fixed. (1) T-41 last state
  entry changed to `{enabled: true, langOverride: null}` so first ≠ middle ≠
  last — a first-/middle-wins impl now fails it (mutation-checked); T-42 gains
  the `[valid, malformed]` ordering assertion (valid entry survives a trailing
  malformed one). (2) New test pins the text>stored precedence leg both
  directions (text hiragana/stored latin → no normalize; text latin/stored
  hiragana → normalize); the stored>text swap mutation fails it. (3) README
  marking sentence split: the standing rule names family + source, the
  enforcement message names the family only. (4) New pure scan.ts helpers
  `languageClause` / `correctionTarget` carry the family-agnostic "other"
  fallback (pre-controls phrasing, source token kept in the standing rule);
  index.ts builders consume them — named-family prose verified byte-identical
  for all ten families, footer formatters untouched; both helpers' branches
  unit-tested (T-49/T-50, mutation-checked). Type question: `commandFamily`
  widened to `ScriptFamily | null` in InputNormalizationInput (runtime
  unchanged — `??` already treated null as nullish; type-only, not
  runtime-testable). Gates: `node --test tests/cjk-guard/scan-test.ts` → 50
  pass / 0 fail (47 old green, T-41/T-42 strengthened, T-48..T-50 new);
  smoke → exit 0, stdout OK, empty stderr. NOT checked: no tsc type-check
  exists in the repo (no tsconfig); the "other" prose is verified at helper
  level only (index.ts builders are not unit-importable — pi imports); no
  live run with an untracked-script user profile.
- L-5 (orchestrator): fixer round 1 verified at `2ddc3c4` — commits `c33300f`
  (fix) + `2ddc3c4` (docs) pushed, remote = local, clean tree, bot identity +
  footers correct. Own re-runs: `node --test tests/cjk-guard/scan-test.ts` →
  **50 pass / 0 fail**; smoke → exit 0, stdout `OK`, stderr 0 bytes. Diff
  `93080a0..2ddc3c4` spot-checked against the L-4 decisions: `languageClause`
  /`correctionTarget` pure+exported in scan.ts (named-family output
  byte-identical to the WP pins, "other" → pre-controls phrasing), builders
  consume them, footer formatters untouched, `commandFamily?: ScriptFamily |
  null` widened with doc comment, T-41 discriminator ({false,null}/{true,han}/
  {true,null}), T-42 [valid,malformed] assertion, T-48 both precedence
  directions, T-49/T-50 helper branches. Fixer's L-4 task-log entry present.
  Fixer-not-checked list noted (no tsc; "other" prose helper-level only; no
  live untracked-script run). Launching bug re-review r2 (fresh read-only run,
  hand-derived probes; fix rounds used: 1 of max 2).
- L-6 (orchestrator): bug re-review r2 run `4e8d31be-1cef-44a3-b376-53f523f27c1f@1`
  (review profile, read-only, hand-derived probes) settled: **VERDICT: clean**.
  Bug-1 closure: closed — T-41 now first≠middle≠last (first-wins and middle-wins
  each fail a distinct assertion), T-42 pins [valid, malformed]; latestGuardState
  body unchanged (test-only fix, no drift). Bug-2 closure: closed — T-48 derives
  both directions from the ?? chain (incl. dominantScriptFamily hand-derivation of
  「これは、林檎です」→ hiragana), swap fails exactly T-48; every other normalization
  test audited, none pins or contradicts text>stored. Bug-3 closure: closed —
  README sentence now matches what each message actually carries. Bug-4 closure:
  closed — named-family sentences derived byte-for-byte against the WP pins (no
  whitespace drift in the template splices), "other" yields exactly the
  pre-controls phrasing with the source token kept, footer formatters untouched,
  T-49/T-50 non-vacuous (all 10 families + both fallback branches). No new bugs.
  Questions accepted (not findings, no action): `undefined` is in
  DominantScriptFamily but unreachable at both helper call sites (synchronous
  guardActive gate, pure expectedFamily, no mutation between gate and use) —
  type hardening optional; README/Q2 marking phrasing family-agnostic for "other"
  per the L-4 fallback (cosmetic); WP spec body describes the literal {family}
  substitution with the fallback recorded in the L-4 task-log entry of the same
  doc (historical spec kept as-is; noted for a future docs pass).
  Final verification at `f6c4fb2`: `node --test tests/cjk-guard/scan-test.ts` →
  **50 pass / 0 fail**; smoke → exit 0, stdout `OK`, stderr 0 bytes; clean tree;
  remote = local. All 6 acceptance criteria met. **WP complete** — dev cycle
  finished (implementer → completeness r1 COMPLETE → bug r1 4×LOW → fixer r1 →
  bug re-review r2 CLEAN; fix rounds used 1 of max 2). PR opened against `main`,
  merge stays with the user.
