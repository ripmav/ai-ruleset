# ai-ruleset

Rules for AI coding agents.

- `AGENTS.md` is the always-on core: git workflow, branch naming, attribution, documentation, dependencies. It also tells the agent which skill to use for which task.
- `skills/<name>/SKILL.md` holds the task-specific rules. A skill is loaded only when its task comes up. The skills follow the [Agent Skills specification](https://agentskills.io), so harnesses with skills support can consume `skills/` directly (see Install below). The old `rules/` directory no longer exists: remove it, and any `rules/...` reference, from an already installed copy of `AGENTS.md`.

## Install

### Claude Code — plugin marketplace

This repo is a Claude Code plugin marketplace: one plugin (`ai-ruleset`) bundling
every skill from `skills/`. In Claude Code:

```text
/plugin marketplace add ripmav/ai-ruleset
/plugin install ai-ruleset@ai-ruleset
```

### Pi — package (npm or git)

Pi can also install the skills as a package instead of the symlink sync —
use **one** of the two mechanisms per machine (both load every skill twice
otherwise):

```bash
pi install git:github.com/ripmav/ai-ruleset   # works today
pi install npm:@ripmav/ai-ruleset             # after publishing to npm
```

The root `package.json` (keyword `pi-package`) makes the repo a Pi package;
`skills/` is discovered by convention, no `pi` manifest needed. The package now
also ships an extension: `extensions/` is discovered by convention too, so
`pi install git:github.com/ripmav/ai-ruleset` installs `cjk-guard` as well (see
[Extensions](#extensions)). The version
is kept in sync with `.claude-plugin/plugin.json`. Publishing to npm needs
the `@ripmav` scope — the unscoped name `ai-ruleset` is taken on npm.

### Pi, OpenCode — skills directory (symlinks, automatic)

One time per clone: `git config core.hooksPath scripts/hooks`. The `post-clone`,
`post-merge` and `post-checkout` hooks then sync `skills/*` into
`~/.agents/skills/` as symlinks — the Agent Skills directory that pi and
opencode both read globally. New skills appear automatically.

- A drifted local copy is **never** clobbered: it is kept and a warning is printed.
- Removing a skill from the repo removes the link after merge/pull (cleanup mode).
- Branch switching never removes links (`no-cleanup` mode) — the skill may live on
  another branch; pi skips broken links without error.
- A rebase pull (`pull.rebase=true`) fires no sync hook — additions self-heal on the
  next checkout, removals need a merge or a manual run. On Windows (default
  `core.fileMode=false`) the hooks are not executable and are silently skipped.
- A fresh clone's own `post-clone` runs before `core.hooksPath` can be set, so
  after `git config core.hooksPath scripts/hooks` do one manual run (or any
  checkout/merge) to install the links.
- Run it manually any time: `scripts/sync-skills.sh` (arg `no-cleanup` skips
  removals). Target other harness directories with `SYNC_SKILLS_TARGETS`
  (space-separated paths), e.g. `SYNC_SKILLS_TARGETS="$HOME/.claude/skills"`
  for Claude Code personal skills or
  `SYNC_SKILLS_TARGETS="$HOME/.config/opencode/skills"` for OpenCode.
- Older versions synced into `~/.pi/agent/skills/`; a cleanup run removes those
  legacy links — pi reads both directories, so leftovers would load every
  skill twice.

### Pi — subagent skill grants (per profile)

`@howarewoo/pi-subagents` inherits skills automatically for the `general`
profile only. Every other role (`implementation`, `review`, `scout`, custom
profiles) needs explicit grants — absolute `SKILL.md` paths in
`~/.pi/agent/delegation.json` — and a granted file that does not exist fails
the spawn. After adding or removing a skill (once synced), regenerate the
lists with:

```
scripts/grant-skills.sh            # implementation + review (default)
scripts/grant-skills.sh scout      # more profiles as arguments
```

It rewrites the `skills` lists from `skills/` (skipping skills not deployed to
`~/.agents/skills` yet, with a warning), keeps every other config key, and is
idempotent. `general` is never granted: an explicit list would override its
automatic inheritance.

### OpenCode — HTTP catalog (central, no install)

An OpenCode project can also load the skills straight from GitHub — no clone,
updates with every push to `main`. Add to `opencode.json`:

```json
{
  "skills": ["https://raw.githubusercontent.com/ripmav/ai-ruleset/main/skills/"]
}
```

`skills/index.json` is the catalog index — generated, keep it committed.
After changing a skill run `scripts/build-catalog.sh` and commit: the
per-skill `version` is a content hash, so OpenCode refreshes its cache
automatically.

### Other harnesses

Any harness reading Agent Skills directories can be pointed at `skills/`
(copy or symlink the directories). In an OpenCode project you can also add
the source in `opencode.json`: `"skills": ["path/to/ai-ruleset/skills"]`.
Harnesses without skills support only get the `AGENTS.md` core rules.

## Skills

| Skill           | Use for                                                                                              |
|-----------------|------------------------------------------------------------------------------------------------------|
| `dev-cycle`     | All programming tasks (features, fixes, refactors): task sizing, implementer/review cycle with fresh subagents, done-gate. |
| `subagent-resilience` | Subagent runs that must survive drops (detached and in-session): failure classes, death detection, resume-vs-restart, budgets, durable state, kill hygiene. |
| `go-guidelines` | Writing, editing and designing Go code: ground rules, design defaults, naming, architecture, idioms. |
| `go-testing`    | Writing, changing and running Go tests.                                                              |
| `go-precommit`  | Mandatory Go checklist before every commit, Go version bumps, module and tooling upkeep.             |
| `typescript-guidelines` | Writing, editing and designing TypeScript code: latest-compiler defaults, Node-native execution, tsconfig/migration pitfalls, type-modelling defaults and version-gated idioms (5.x – 7.1). |
| `typescript-testing`  | Writing, changing and running TypeScript tests: node --test with native .ts execution, fake timers, fakes vs mocks, snapshots, coverage thresholds, flake detection. |
| `docker-images` | Creating, changing, building and testing Dockerfiles and container images.                           |
| `stacked-prs`   | Stacked GitHub PRs and fixes on an existing PR. CLI mechanics come from the external `gh-stack` gh extension. |
| `writing-skills` | Creating, editing or verifying skills: TDD for process documentation, subagent pressure tests, layout and reference files. |
| `compact-comments` | Writing or editing code with comments and tidying comments: keep only reason, constraint or reference; delete comments that restate code or contradict it. |

**External dependencies of a skill.** A skill may reference something outside `skills/` — another skill, a CLI extension, a tool. Never assume it is installed: name it, mark whether it is `REQUIRED`, and give the install pointer plus what to do without it. `writing-skills` inlines the TDD cycle it needs and points at [superpowers](https://github.com/obra/superpowers#installation) only as an optional deep dive; `stacked-prs` works through the REST API when the `gh-stack` extension is missing.

## Extensions

`extensions/cjk-guard/` is a Pi extension that enforces searching for East Asian script characters (Han, kana, Hangul, Bopomofo, fullwidth/compatibility forms, CJK punctuation) in the conversation and correcting them into the user's language. The user's language is detected from the dominant script family of their messages; when it is not East Asian (e.g. German or English), East Asian characters are anomalies, handled in three layers:

1. **Mechanical fix** — fullwidth ASCII forms, the ideographic space, and CJK punctuation with one unambiguous Latin equivalent are silently normalized in user input and assistant replies.
2. **Bounded continuation** — Han/kana/Hangul characters the user never introduced are listed with counts and the model is forced to correct them into the user's language: at most 2 forced continuations per turn, then one warning and no further enforcement for the turn. Characters the user quoted or that appear in tool results form an allowed set and are never flagged.
3. **Standing prompt rule** — a system-prompt section tells the model to scan everything it writes — messages, files, code comments — for stray East Asian characters and correct them, covering the file work the extension cannot inspect itself.

### Commands and runtime controls

The `/cjk-guard` command toggles the guard and overrides the detected language (case-insensitive, strict — anything else shows usage):

- `/cjk-guard` or `/cjk-guard status` — report the current state (on/off, effective language, how it was determined).
- `/cjk-guard on` / `/cjk-guard off` — enable/disable enforcement. Disabled ⇒ no prompt rule, no normalization, no findings, no forced continuations; the allowed set keeps accumulating so re-enabling stays consistent.
- `/cjk-guard lang <family>` — set a language override (validated against the families above); `/cjk-guard lang auto` — clear it (back to auto-detect).

State is **session-level**: every change is persisted with `pi.appendEntry("cjk-guard-state", …)` and restored on session start/resume (last entry wins); every **new** session starts at the defaults (on, language auto). No config file, no `settings.json` integration.

The footer shows the state permanently via `setStatus("cjk-guard", …)`, e.g. `cjk-guard: on · lang auto → latin`, `cjk-guard: on · lang han (override)`, or `cjk-guard: off`. The standing rule names the effective family and whether it was auto-detected or overridden; the enforcement message names the effective family.

Language precedence: **`/cjk-guard lang` override > `CJK_GUARD_SCRIPT` env > auto-detection** from the dominant script family of the user's messages.

The `CJK_GUARD_SCRIPT` env var overrides detection: `auto` (default) or a script family name (`latin`, `cyrillic`, `greek`, `arabic`, `devanagari`, `thai`, `han`, `hiragana`, `katakana`, `hangul`), case-insensitive; invalid values fall back to `auto`. Specs and task logs: `docs/wp/cjk-guard.md`, `docs/wp/cjk-guard-controls.md`.

Installation: as part of this Pi package (`pi install git:github.com/ripmav/ai-ruleset` discovers `extensions/`), or copy `extensions/cjk-guard/` to `~/.pi/agent/extensions/`. Test the detection module (Node ≥ 23.6, no dependencies):

```bash
node --test tests/cjk-guard/scan-test.ts
```
