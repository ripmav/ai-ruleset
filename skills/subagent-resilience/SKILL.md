---
name: subagent-resilience
description: Use when launching, monitoring, resuming or cleaning up subagents, when a subagent died, hung or the connection to it dropped mid-run, or when a new orchestrator has to take over running subagent work.
---

# Subagent Resilience

## Overview

**A connection drop must cost a resume, never the task** — for detached runs. Subagent
runs outlive the shell that launched them: the run keeps going, and a dead run is
recoverable as long as the state is on disk and the exit code is recorded. Everything
here is agent-neutral — for the pi recipe (launch line, session id, state dir, script)
see the `dev-cycle` skill.

## Runtime paths

Two launch paths exist (see `dev-cycle`): **detached runs** (`run-subagent.sh`; state on
disk; the run outlives the launcher) and **in-session runs** (a native `subagent` tool,
e.g. `@howarewoo/pi-subagents`; the run lives inside the parent session). The failure
classes below describe detached runs unless marked otherwise. An in-session run dies with
its parent: no resume exists after parent death — durable work state is the only recovery,
and class 5 adoption applies from branch/commits/task log.

## Failure classes

| # | What happened | Response |
|---|---------------|----------|
| 1 | Transient blip — the harness already retried and the run is still alive | **Verify it retried** (log/retry evidence), then leave it alone. Never rebuild a live run. |
| 2 | Run dead, session resumable | Resume the same session with the canonical resume prompt. *(Detached runs; in-session: the tool's own resume — only while the parent lives.)* |
| 3 | Run dead, session unusable (corrupt, no state, resumed run made it worse) | **Fresh restart under a new slug or role name** — `start <slug> <role>` reuses session `<slug>-<role>`, so reusing the name would resume the broken session; the brief carries an explicit "take over the dirty working tree" note. |
| 4 | The orchestrator died while its detached children kept running | *(Detached runs only — an in-session run dies with its parent; nothing to adopt.)* Do not launch anything new: `status` the recorded runs, adopt the ones that finished, kill what is orphaned (kill hygiene). |
| 5 | Adoption by a new orchestrator | Read the durable state (branch, commits, task log — plus the run state dir for detached runs and the dev-cycle orchestrator brief, if one exists), re-establish the round you are in, then continue — never restart from zero out of ignorance. |

## Detecting death

- The recorded exit code / harness exit status is the signal — nothing else is needed.
  A short built-in retry (a few attempts over ~15 s) means a real outage fails fast and
  loudly; no watchdog.
- **"Process gone and no final report" = dead.** No report is the report.
- A live run whose log is silent is normal buffering, not death — check the process.
- In-session runs: the tool's completion/failure notice is the signal — a missing notice
  past the expected duration means check status (hub for in-session runs) before
  rebuilding anything.

## Resume vs restart

- **Implementer and fixer roles may resume** (same session, same round; detached: canonical
  prompt via the script, in-session: the tool's resume action — same cap either way).
- **Max 2 resumes per role per round.** After the second resume without progress: escalate.
- **Reviewers are always fresh** — a resumed reviewer carries the context that failed.
- A resume is **not** a new round: it continues the round it belongs to and consumes no
  round budget beyond the resume cap.
- A **fresh round** means a **new run** — detached: a new slug or role name; in-session:
  a new task. Run identity is per round, and a session is never reused across rounds.

## Budget and escalation

- ~**15 minutes total patience** per run, with backoff between attempts — then **escalate
  to the user** with what you know (last log lines, exit code, what was committed).
- No silent infinite retry, and no retry that hides a broken task definition: a run that
  will not converge is a definition problem, not a patience problem.

## Durable work state

- **Commit and push early and often.** WIP commits are fine and expected — they are cleaned
  up at the end. A run that is not pushed cannot be resumed or taken over.
- Briefs and logs live **outside tmpfs** (disk-backed state dir), so a reboot or a dropped
  connection does not destroy the evidence.
- The log is **appended, never rotated**: it grows across attempts — earlier attempts are
  evidence for the escalation rules.
- Record what you launched (pid, session id, exit code). Unrecorded runs are unrecoverable.

## Kill hygiene (detached runs)

In-session runs are stopped through the tool's own stop command — never by killing
processes. For detached runs, four rules (a wrapped bullet is still one rule):

- Kill only PIDs you launched and recorded: the run's pid file **and its children**
  (`pkill -P $(cat <role>.pid)` first, so no worker is orphaned) or their descendants.
- A subagent run whose brief matches yours is you or your orchestrator — never a duplicate.
- Check lineage (`ps -o pid,ppid,args -p <pid>`) before acting on anything.
- A "duplicate" that is not your child: do not kill it — stop and report to the user.

## Red flags — STOP

- Relaunching a run that is still alive ("it looks stuck" — check the process first).
- Resuming a reviewer, or a third resume in the same round.
- Working in a tmpfs brief/log, or on an unpushed branch nobody can take over.
- Killing a process you did not launch and cannot trace to a child of your own.
- Assuming an in-session run survived its parent's crash — it did not; adopt from durable
  state (class 5) before any relaunch.
- Escalating nothing: burning an hour of silent retries instead of reporting after ~15 min.