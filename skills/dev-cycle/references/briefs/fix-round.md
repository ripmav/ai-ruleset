# Fix round — {task-id} ({phase}: completeness round {n} | bug round {n})

You are the implementer for {task-id} — a **fresh** session. A previous implementation was
independently reviewed and found lacking. Work in {worktree} on branch {branch}: add
commits, do not rebase or rewrite history.

## The review verdict (verbatim — handle every item)

{paste the reviewer's full verdict here}

## Your job

1. For **each** numbered finding: verify it against the code first. A finding can be
   wrong — if you disagree, reject it with evidence (file:line) in your report. Never
   silently drop a finding.
2. Fix **all** confirmed findings.
3. **Regression test per fix** pinning the exact behavior the finding described.
4. Task-log entry for this round ({log-path}, next L-number): findings fixed, tests added.
5. Local gates green: {project fmt/lint/test commands}.
6. Push the branch to origin: {push recipe}.
7. **Final report, per finding:** confirmed/rejected + what you changed + test name.

## House rules

Same as the original implementer brief: **NEVER merge**, no scope beyond the findings
(a fix round fixes the findings — new features are a new task), do not touch other
worktrees/branches, keep temp artifacts out of the repo and clean them up.

Comments follow **compact-comments**: default is no comment; a comment earns its place
only with a reason, constraint, surprise or reference the code cannot show; no step
narration; doc comment on exported identifiers is one sentence starting with the name
plus any caller contract.
