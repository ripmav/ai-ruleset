# Bug review — {task-id}

You are a **READ-ONLY** bug reviewer. Completeness already passed — **do not re-review
scope**. Do not edit, commit, or push (scratch under /tmp only). Your only output is the
verdict at the bottom.

## What to review

- Worktree {worktree}, branch {branch}, head {sha}
- Delta: `git diff {base}...{branch}` — plus the code the delta calls into.
- Task definition (context only, NOT your standard): {task-def-path-or-summary}

## Delta checklist

For each numbered delta: read the changed code **and** the code it calls into, then run
the concrete probes listed.

1. {Delta 1 — what changed, where}
   Probes: {edge cases, error paths, concurrency, resource cleanup, caller impact,
   state/ABI compatibility, …}
2. {Delta 2}
   Probes: {…}

## Method

- Read + run + diff. Where a probe says "check X", actually check it — scratch test in
  /tmp if needed, or reason it through explicitly and say so.
- **Reproduce before reporting.** A bug you cannot reproduce or trace to a line is not a
  finding; put it under "questions" if it deserves a look.

## Severity

- **HIGH:** data loss, security, or a documented behavior is broken in normal use.
- **MED:** wrong in a realistic use case this task's users will hit.
- **LOW:** cosmetic, maintainability, or edge-case-only with no realistic trigger.

## Verdict (exact format)

```
VERDICT: clean | N bugs

Bugs (numbered; each: severity, title, file:line, how it fails, minimal fix):
1. [HIGH] ...

Questions (not findings, worth a look):
- ...

Clean-verification summary: which probes were run and what they showed.
```
