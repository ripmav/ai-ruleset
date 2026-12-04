# ai-ruleset

Rules for AI coding agents.

- `AGENTS.md` is the always-on core: git workflow, branch naming, attribution, documentation, dependencies. It also tells the agent which skill to use for which task.
- `skills/<name>/SKILL.md` holds the task-specific rules. A skill is loaded only when its task comes up. To use them, copy or symlink `skills/*` into the skills directory of your agent (for Claude Code: `~/.claude/skills/`). The old `rules/` directory no longer exists: remove it, and any `rules/...` reference, from an already installed copy of `AGENTS.md`.

## Skills

| Skill           | Use for                                                                                              |
|-----------------|------------------------------------------------------------------------------------------------------|
| `dev-cycle`     | All programming tasks (features, fixes, refactors): task sizing, implementer/review cycle with fresh subagents, done-gate. |
| `go-guidelines` | Writing, editing and designing Go code: ground rules, design defaults, naming, architecture, idioms. |
| `go-testing`    | Writing, changing and running Go tests.                                                              |
| `go-precommit`  | Mandatory Go checklist before every commit, Go version bumps, module and tooling upkeep.             |
| `docker-images` | Creating, changing, building and testing Dockerfiles and container images.                           |
| `stacked-prs`   | Stacked GitHub PRs and fixes on an existing PR. Uses external `gh-stack` skill for CLI mechanics.    |
| `test-matrix`   | Test matrix files in `docs/tests/`, one per test file and one per issue.                             |
