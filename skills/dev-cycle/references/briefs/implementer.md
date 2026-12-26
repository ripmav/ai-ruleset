# Implementer brief — {task-id}

You are the implementer for {task-id} in {repo}.

## Context

- Worktree: {worktree} — branch {branch} (checked out / create it from {base-branch} at {base-sha})
- **Binding task definition:** {task-def-path-or-inline-block}
- Read first (binding): {list — roadmap/WP file, ADRs, module/protocol docs, the code you will touch}

## Task

{goal — one paragraph}

Scope (deliver exactly this, nothing more):
- {scope bullet 1}
- {scope bullet 2}

Acceptance criteria:
- {acceptance 1}
- {acceptance 2}

## Design notes

{decisions already made by the orchestrator — do not re-decide these}

## Deliverables

1. Implement the scope. No extra features, no unasked refactors, no new dependencies
   without flagging them in the report.
2. Tests cover the acceptance criteria; regression tests for any existing behavior you touch.
3. Local gates green before you push: {project fmt/lint/test commands}.
4. Update the docs the change touches — docs must match shipped code.
5. Commit on {branch} with identity + attribution footer (check the model via `env`, never assume).
6. Push the branch to origin: {push recipe}.
7. {Open the PR against {base-branch}. PR body: what/why, scope→acceptance mapping, test
   results, "Review: pending dev-cycle completeness review".}
8. **Final report:** what changed (per file), how you verified (commands + output),
   what you did **not** check, remaining risks.

## House rules

- **NEVER merge.** Never push to {base-branch} directly.
- Do not touch other worktrees/branches of this repo.
- {project rules, e.g. standard-library first, no new deps}
- **Comments — compact-comments:** default is no comment. A comment earns its place only
  with a reason, constraint, surprise or reference the code cannot show — shortest wording,
  keeping every ticket ID and link. Step narration (`// collapse runs`) restates the code:
  do not write it; rename a variable or extract a named function instead. Doc comment on
  exported identifiers: one sentence starting with the name, plus any caller contract.
  If the `compact-comments` skill file is available, read and apply it.
- Keep temp artifacts out of the repo; clean up what you created.
