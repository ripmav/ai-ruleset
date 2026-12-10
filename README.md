# ai-ruleset

Rules for AI coding agents.

- `AGENTS.md` is the always-on core: git workflow, branch naming, attribution, documentation, dependencies. It also tells the agent which skill to use for which task.
- `skills/<name>/SKILL.md` holds the task-specific rules. A skill is loaded only when its task comes up. For pi, `skills/*` is installed as symlinks into `~/.pi/agent/skills/` via the hooks (see below); for other agents, copy or symlink `skills/*` into their skills directory (e.g. Claude Code: `~/.claude/skills/`). The old `rules/` directory no longer exists: remove it, and any `rules/...` reference, from an already installed copy of `AGENTS.md`.

## Pi skills install (symlinks, automatic)

One time per clone: `git config core.hooksPath scripts/hooks`. The `post-clone`,
`post-merge` and `post-checkout` hooks then sync `skills/*` into
`~/.pi/agent/skills/` as symlinks — new skills appear automatically.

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
- Run it manually any time: `scripts/sync-pi-skills.sh` (arg `no-cleanup` skips
  removals; `PI_SKILLS_DIR=…` targets a different directory).

## Skills

| Skill           | Use for                                                                                              |
|-----------------|------------------------------------------------------------------------------------------------------|
| `dev-cycle`     | All programming tasks (features, fixes, refactors): task sizing, implementer/review cycle with fresh subagents, done-gate. |
| `subagent-resilience` | Subagent runs that must survive drops: failure classes, death detection, resume-vs-restart, budgets, durable state, kill hygiene. |
| `go-guidelines` | Writing, editing and designing Go code: ground rules, design defaults, naming, architecture, idioms. |
| `go-testing`    | Writing, changing and running Go tests.                                                              |
| `go-precommit`  | Mandatory Go checklist before every commit, Go version bumps, module and tooling upkeep.             |
| `docker-images` | Creating, changing, building and testing Dockerfiles and container images.                           |
| `stacked-prs`   | Stacked GitHub PRs and fixes on an existing PR. Uses external `gh-stack` skill for CLI mechanics.    |
| `test-matrix`   | Test matrix files in `docs/tests/`, one per test file and one per issue.                             |
