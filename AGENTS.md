# Global Instructions

## General

- If you are unsure about something, ask for clarification.

## Working with git

Important: NEVER work on main or master branch.
Always create a new branch before working in a new session.
Every Session has it's own branch.

Exception — questions about an existing PR (e.g. "check PR #59, the CI failed"): ALWAYS work on that PR's branch (bot PRs like Renovate and Dependabot too), do NOT create a new branch or a new PR. Details in the `stacked-prs` skill.

- Large tasks and PRs that build on each other: ALWAYS use the `stacked-prs` skill (break work into smaller PRs, GitHub stack feature, registering PRs in the stack).
- Prevent windows testing errors by using `.gitattributes` file and adding `*.text -text` and `*.golden -text` to it. Decide for yourself where this behavior is also necessary.

## Git Branch Naming

Format: `<prefix>/<short-description>`

- Prefix follows Conventional Commits: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `perf`, `build`
- Short description: lowercase, hyphen-separated, derived from the task
- With Issues: `<prefix>/<issue-number>-<short-description>`
- Examples: `feat/add-user-auth`, `fix/login-redirect`, `chore/update-deps`, `refactor/extract-service-layer`

Always create branches following this convention before committing changes.

## Attribution Requirements
AI agents must disclose what tool and model they are using in the "Assisted-by" commit footer and PR footer:

Assisted-by: [Model Name] ([Effort]) via [Tool Name]

Example:
Assisted-by: GLM 4.6 (xHigh) via Claude Code

IFF the model doesn't support/offer effort do not print empty brackets

## Documentation

**Always update documentation when making changes.** This includes:

1. Updating the README.md file
2. Adding or updating comments in the code
3. Updating any relevant documentation files

- Keep documentation up-to-date with code changes
- This applies to all agents and subagents

When running with a plan from a file ALWAYS mark tasks as done after finishing them.
If a task from a file is done, mark it as done.

# Skills themselves

- Before creating a new skill, editing an existing one, or verifying a skill works before deployment: use the `writing-skills` skill. It covers the TDD cycle for process documentation (baseline scenario → write skill → close loopholes), the `skills/<name>/` layout and the supporting reference files.
- A skill must work on every harness that loads it. Never require a skill, extension or tool that is not guaranteed to be installed: inline what the skill actually needs, and for anything optional name it, mark it optional, and give the install pointer plus the fallback. A missing optional dependency is mentioned once and worked around — it never blocks the task.

## Dependencies

- Always use the latest version of a library: when adding or updating a dependency, use the latest stable release — check the current version before pinning, and do not keep an older one without a reason.
- After a dependency update, run the tests and check whether the new version requires code changes (API changes, renamed symbols, changed behavior). If code changes are required, document them in writing (PR body, plan or roadmap history) and make the changes.

# Coding tasks

- For any programming task (feature, fix, refactor) use the `dev-cycle` skill — before writing implementation code and before declaring the work done or ready for review. It decides the task tier, the review cycle, and the subagent mechanics.

# Subagent runs

- For launching, monitoring, resuming or cleaning up subagents — and for a subagent that
  died, hung or lost its connection — use the `subagent-resilience` skill. For detached
  runs a drop must cost a resume, never the task; in-session runs (native `subagent` tool,
  optional extension) die with the session, so durable state is the recovery. `dev-cycle`
  holds the pi recipes on top of it.

# Go Projects

Use these skills (they are the single source of the Go rules):

- Before any Go work: `go-guidelines`.
- When writing, changing or running Go tests: `go-testing`.
- **Before every commit and before reporting Go work as finished: `go-precommit`** (checklist, Go version bumps). Also for Go version bumps, dependency/import changes and performance work. This applies to all agents and subagents.

# TypeScript Projects

Use these skills (they are the single source of the TypeScript rules):

- Before any TypeScript work — writing, editing, reviewing or designing code, tsconfig/package.json setup, or a TypeScript version upgrade: `typescript-guidelines`.
- When writing, changing or running TypeScript tests: `typescript-testing`.

This applies to all agents and subagents.

# Dockerfiles

Before creating, changing, building or committing a Dockerfile / container image: use the `docker-images` skill. This applies to all agents and subagents. **Always build and test Docker images before committing.**

