---
name: dev-cycle
description: Use when implementing any feature, fix, or refactor, before writing implementation code, and before declaring coding work done or ready for review — when deciding how much review a task needs, when dispatching implementer or reviewer subagents, when a review verdict comes back incomplete or with bugs, or when an implementer subagent appears stuck or hung.
---

# Dev Cycle

## Overview

**An independent fresh-context verdict is the gate for coding work. Self-audit is not a review.**

The cycle runs fresh subagents per role and per round: implementer → completeness review →
bug review. The orchestrator (the parent session) owns the loop, the gates, and the PR —
and never merges.

## When to use

Every programming task that changes code. Pick the tier at task start and record it in the
brief/task log:

| Tier | When | Cycle |
|------|------|-------|
| **L** | new feature/story, multi-file, has acceptance criteria | full pipeline below |
| **M** | single-file change with a behavior change, new tests, small feature | implementation + exactly one fresh review (type picked at start: new scoped feature → completeness review; behavior change/fix → bug review) |
| **S** | one-liner, config, docs-only, typo | no cycle; house rules (e.g. `go-precommit`) still apply |

## Task definition (binding)

- **L:** a WP file with Goal / Scope / Acceptance, written **before** implementation (orchestrator creates it if missing).
- **M/S:** Goal + acceptance criteria inline in the brief.

A completeness review **without** a binding definition is invalid — do not start the cycle
without one.

## The cycle (tier L)

1. Fresh **implementer** subagent → `references/briefs/implementer.md`.
2. Fresh **completeness reviewer** (READ-ONLY) → `references/briefs/completeness-review.md`.
   Verdict: `COMPLETE` / `INCOMPLETE` + numbered gaps with evidence.
3. If `INCOMPLETE`: fresh **fixer** subagent in the implementer role →
   `references/briefs/fix-round.md` (gets the verdict verbatim) → fresh re-reviewer → repeat.
   No hard cap; **from round 4** the orchestrator decides: split the task, or escalate to
   the user. A definition that will not converge is wrong, not slow.
4. Fresh **bug reviewer** (READ-ONLY) → `references/briefs/bug-review.md` (gets the delta
   list + probes; does not see the completeness history as a standard).
5. If bugs: fresh fixer → fresh bug re-reviewer → **max 2 fix rounds**, then the
   orchestrator decides: one more round, escalate to the user, or accept residual risk
   (documented in the task log).
6. Orchestrator verifies the final state itself (CI green, local gates) and opens the PR
   with all review verdicts as evidence. **Never merge — the merge is the user's gate.**

Tier M runs steps 1–2 plus the one chosen review type; fix rounds work the same way
(fresh fixer, fresh re-review), the orchestrator decides after round 1.

## Review contracts

1. Reviewers are **always fresh subagents** and **READ-ONLY** — no edits, no commits, no pushes.
2. Completeness reviewer: verifies **every** scope bullet against the binding definition;
   numbered gaps with file:line evidence; **does not hunt for bugs** (notes them
   "observed, not scored" at most).
3. Bug reviewer: per-delta probes on the changed code **and the code it calls into**;
   verdict `clean` or N bugs, each with severity, file:line, minimal fix;
   severity: **HIGH** = data loss / security / documented behavior broken; **MED** =
   wrong in a realistic use case; **LOW** = cosmetic or no realistic trigger.
   **Does not re-litigate completeness.**
4. Fixer (fresh, implementer role): verifies **each** finding against the code before
   fixing (a finding can be wrong — reject with evidence, never silently drop); fixes all
   confirmed findings; **regression test per fix**; task-log entry per round; pushes.

## Pi subagent mechanics

Launch, resume and inspect every run through `scripts/run-subagent.sh`; the generic
failure/resume rules live in the `subagent-resilience` skill.

- Briefs are files you write, then: `scripts/run-subagent.sh start <slug> <role> <brief>`.
  State is `<~/.pi/agent/subagent-runs/<slug>/<role>.{md,log,rc,pid}` (disk, not tmpfs);
  the session id is `<slug>-<role>`, so a resume is deterministic.
- **One role per session.** Never reuse a session for another role or another round —
  fresh means a new context window.
- A **fresh round** means a **new slug or role name**: the session id is `<slug>-<role>`,
  and a session is never reused across rounds.
- **Run subagents sequentially, not in parallel** (two concurrent starts collided in the
  dev-cycle RED test, 2026-12-04).
- Monitor: `scripts/run-subagent.sh status <slug> <role>` (alive/dead + rc + log tail),
  plus `git log --oneline` and `git status --short | wc -l`. Done when the log holds the
  final report — judge by `status` (it resolves a stale rc from a previous attempt), not
  by the rc file's appearance.
- Dead run → `scripts/run-subagent.sh resume <slug> <role>` (same session, fixed resume
  prompt). **A resume is not a new round:** it continues the same round, so the round caps
  (fix rounds, "decide from round 4") are not consumed by resumes. The cap stays **2
  resumes per role per round**, then escalate to the user. Reviewers are never resumed —
  a dead reviewer is relaunched fresh.
- Hang: high CPU with no file changes for >10 min → find the stuck child **of a subagent
  you launched** (`ps --ppid <pid>`), usually a hung `cargo test` or filesystem-wide grep
  → kill it so the agent can continue.

### Kill hygiene

Four rules (a wrapped bullet is still one rule):

- Kill only PIDs you launched and recorded: the run's pid file **and its children**
  (`pkill -P $(cat <role>.pid)` first, so no worker is orphaned) or their descendants.
- A subagent run whose brief matches yours is you or your orchestrator — never a duplicate.
- Check lineage (`ps -o pid,ppid,args -p <pid>`) before acting on anything.
- A "duplicate" that is not your child: do not kill it — stop and report to the user.

## Definition of done

PR open (**never merged** — user gate) + **all** CI checks of the PR green + local gates
(fmt/lint/tests per project) + review verdicts with evidence in the PR body.

## Standing rules

- **NEVER merge a PR.** The user is the only merge gate.
- One task = one branch/PR; stacked work → `stacked-prs` skill.
- Attribution footer: check the model via `env` (e.g. `PI_*`) — **never assume**.
- Task-log entry per cycle phase, if the project keeps a log.
- Reviewers read-only; never touch other worktrees/branches of the repo; clean up temp
  artifacts you created.

## Why this exists (RED baseline, 2026-12-04)

Under time pressure ("CI red, release waiting"), a capable agent produced a correct
one-line fix and a thorough self-audit — hand-computed expectations, own-diff
line-by-line inspection, own-caller grep — then declared *"Risk: none material"*. Zero
independent verification. Self-audit is the same context with the same blind spots; the
gap is structural (no second context), not competence.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "I hand-computed it / inspected my own diff — that's verification" | Same context, same blind spots. A fresh read-only reviewer is the check. |
| "One-line fix, obviously correct" | One-line fixes broke releases (pi-rust M12: discovery order, manifest apiVersion). Trivial ≠ verified. |
| "The tests pass" | Tests pin what you thought of. The bug review hunts what you didn't. |
| "Almost done — a review is overhead" | The independent verdict **is** the deliverable's gate, not an extra step. |
| "CI will catch it" | CI catches compile/test breakage, not wrong behavior or missing scope. |

## Red flags — STOP

- Declaring done without the tier's reviewer verdict.
- A reviewer session editing, committing, or pushing.
- A completeness review with no binding task definition.
- Reusing an implementer/reviewer session across rounds or roles.
- "Self-review" of your own diff standing in for a fresh subagent.
- Killing a process you did not launch yourself (a `pi -p` whose brief matches yours is
  yourself or your orchestrator — GREEN-run finding, 2026-12-04).
