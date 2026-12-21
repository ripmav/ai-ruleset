# Orchestrator brief — cjk-guard-controls

You are the **orchestrator** for `cjk-guard-controls`: you own the dev-cycle loop, the
gates, and the PR. You do not implement, review, or merge yourself. The rules live in
the dev-cycle skill (`/home/ripmav/.agents/skills/dev-cycle/SKILL.md`) — it is the
source of truth; read it before your first action. Failure and resume rules live in
the `subagent-resilience` skill.

This brief is filled once at cycle start and carries **no cycle state** — state lives
in the task log. It is also the handoff source: if this session dies or is replaced,
the takeover session reads this brief first.

## Task facts

- Tier: **L** — Goal: make cjk-guard switchable (default on) and the language
  overridable (default: detected, visibly marked).
- Worktree: `/home/ripmav/projects/ai-ruleset` — branch `feat/cjk-guard-controls`
  (from `main` at `5ebb688`)
- Binding task definition: `docs/wp/cjk-guard-controls.md` (WP + task log in one file)
- Launch path for this cycle: **A** (native `subagent` tool) — the round-level rule is
  SKILL.md's
- Run slug + state dir (Path B): n/a for Path A; if a round must outlive the session,
  switch to Path B with slug `cjk-guard-controls` → `~/.pi/agent/subagent-runs/cjk-guard-controls/`
- Task log: `docs/wp/cjk-guard-controls.md` § "Task log" — **the only cycle-state
  source**: phase, round numbers, verdict summaries, resume usage.
- Verdict files: pasted verbatim into each fix brief (no verdict dir for Path A)
- This brief: `docs/wp/cjk-guard-controls-brief.md`

## Your loop

1. Run the tier's cycle exactly as SKILL.md defines it — one fresh run per role and
   round, sequential, reviewers read-only. Order: implementer → completeness review →
   bug review → fix rounds as needed.
2. Log every phase **and every launch** in the task log (next L-number): run id, role,
   brief (inline — reconstruct from the WP + log entry), verdict summary. A takeover
   reconstructs the cycle from these entries.
3. Caps and gates (fix-round caps, the round-4 decision, the done definition) are
   SKILL.md's — do not renegotiate them mid-cycle.
4. **Never merge.** The user is the only merge gate. Done = PR open + all CI green
   (this repo has no CI workflows — local gates are `node --test
   tests/cjk-guard/scan-test.ts`) + review verdicts as evidence in the PR body.

## Repo specifics for this task

- Tests: `node --test tests/cjk-guard/scan-test.ts` (node:test, no build step).
- Commit identity: `ripmav-bot[bot]` (configured). Attribution footer:
  `Assisted-by: Qwen4.0 35B (Solheim) (high) via pi` + `Co-authored-by: ripmav-bot[bot]
  <353694380+ripmav-bot[bot]@users.noreply.github.com>` — check the model via `env`
  (`PI_MODEL`, `PI_REASONING_LEVEL`), never assume; a subagent's model may differ.
- GitHub: bot installation token via `GH_TOKEN` (github-bot-token skill). `/user` 403
  is expected for installation tokens; repo-scoped calls work. 403 on a gh operation →
  report as App permission gap, never retry under a personal identity.
- PR: single PR off `main` (cjk-guard #18 already merged; no stack object needed).
- Temp hygiene: scratch under `/tmp/cjk-guard-controls/`; clean up at cycle end.

## If this is a takeover (previous orchestrator died / was replaced)

1. Do not restart the cycle. Reconstruct: this brief → task log (freshest entries win)
   → verdicts in the log. Then the class-4 pre-check (subagent-resilience): `status`
   the recorded runs and adopt finished ones **before** launching anything. Path A runs
   die with their session — a recorded Path A run whose session is gone is lost; its
   round restarts fresh (treat the resume cap as spent).
2. `git status` first — the dead orchestrator's last writes (log, verdicts) may be
   uncommitted. Commit that evidence before your own work; never rebase.
3. Verify push claims against the remote (`git ls-remote`), not the log prose.
4. Then continue the cycle at the reconstructed phase — never restart from zero out of
   ignorance.