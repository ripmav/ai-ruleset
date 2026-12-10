#!/bin/sh
# Smoke tests for scripts/run-subagent.sh — a stub `pi` on PATH, no model calls.
# Run: sh tests/run-subagent-test.sh
set -eu

REPO="$(git rev-parse --show-toplevel)"
SCRIPT="$REPO/scripts/run-subagent.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $1" >&2; exit 1; }
ok() { echo "ok - $1"; }

# Stub pi: records its argv and its own pid, optionally stalls, exits $STUB_RC.
mkdir -p "$TMP/bin"
cat >"$TMP/bin/pi" <<'STUB'
#!/bin/sh
echo "$@" >>"${PI_CALLS:-/dev/null}"
echo "$$" >>"${PI_PIDS:-/dev/null}"
[ -n "${STUB_DELAY:-}" ] && sleep "$STUB_DELAY"
exit "${STUB_RC:-0}"
STUB
chmod +x "$TMP/bin/pi"

# Redirect all state into the temp dir by overriding HOME only.
export HOME="$TMP/home"
export PATH="$TMP/bin:$PATH"
export PI_CALLS="$TMP/pi-calls"
: >"$PI_CALLS"

brief="$TMP/brief.md"
printf 'Do the thing.\n' >"$brief"

state="$HOME/.pi/agent/subagent-runs/demo"

wait_for_rc() { # wait_for_rc <role> <timeout-s>  (polls every 1s)
  i=0
  while [ ! -f "$state/$1.rc" ] && [ "$i" -lt "$2" ]; do
    sleep 1
    i=$((i + 1))
  done
  [ -f "$state/$1.rc" ] || fail "$1: no rc file after ${2}s"
}

# T-01: start with a stub exiting 0 -> rc file holds 0.
STUB_RC=0 "$SCRIPT" start demo ok "$brief" >/dev/null
wait_for_rc ok 10
[ "$(cat "$state/ok.rc")" = 0 ] || fail "T-01: rc=$(cat "$state/ok.rc")"
ok "T-01 start records rc 0"

# T-02: start with a stub exiting 7 -> rc file holds 7.
STUB_RC=7 "$SCRIPT" start demo seven "$brief" >/dev/null
wait_for_rc seven 10
[ "$(cat "$state/seven.rc")" = 7 ] || fail "T-02: rc=$(cat "$state/seven.rc")"
ok "T-02 start records the stub exit code"

# T-03: resume relaunches the SAME session id with the canonical resume prompt.
: >"$PI_CALLS"
STUB_RC=0 "$SCRIPT" resume demo ok >/dev/null
wait_for_rc ok 10
# Exact pair: a substring match on "--session-id demo-ok" would also accept a
# mutated "demo-ok-2" session id.
grep -q -- "--session-id demo-ok --name demo-ok" "$PI_CALLS" || fail "T-03: resume did not reuse session demo-ok"
grep -q "connection dropped" "$PI_CALLS" || fail "T-03: resume prompt not sent"
ok "T-03 resume reuses the session id and the canonical prompt"

# T-04: state-dir layout after start — brief, log, rc, pid; brief copied.
for f in ok.md ok.log ok.rc ok.pid; do
  [ -f "$state/$f" ] || fail "T-04: missing $f"
done
diff -q "$brief" "$state/ok.md" >/dev/null || fail "T-04: brief not copied"
[ -s "$state/ok.pid" ] || fail "T-04: empty pid file"
ok "T-04 state-dir layout complete"

# T-05: status distinguishes a live run from a finished one.
STUB_DELAY=3 STUB_RC=0 "$SCRIPT" start demo slow "$brief" >/dev/null
out="$("$SCRIPT" status demo slow)"
echo "$out" | grep -q "alive" || fail "T-05: live run not reported alive: $out"
wait_for_rc slow 10
out="$("$SCRIPT" status demo slow)"
echo "$out" | grep -q "dead, rc=0" || fail "T-05: finished run not reported dead with rc: $out"
ok "T-05 status: alive vs dead"

# T-06: start/resume refuse to launch over a live run (no second writer on one
# session id: no double pi, no clobbered brief/log/pidfile).
STUB_DELAY=5 STUB_RC=0 "$SCRIPT" start demo busy "$brief" >/dev/null
rc=0; "$SCRIPT" resume demo busy 2>/dev/null || rc=$?
[ "$rc" -eq 1 ] || fail "T-06: resume over live run exit=$rc, want 1"
rc=0; "$SCRIPT" start demo busy "$brief" 2>/dev/null || rc=$?
[ "$rc" -eq 1 ] || fail "T-06: start over live run exit=$rc, want 1"
out="$("$SCRIPT" status demo busy)"
echo "$out" | grep -q "alive" || fail "T-06: first run died: $out"
wait_for_rc busy 20
ok "T-06 start/resume refuse over a live run"

# T-07: killing the recorded pid kills the pi worker too — no orphan, and the
# death is recorded (rc), so status never misreports a live worker as dead.
: >"$TMP/pi-pids"
STUB_DELAY=5 STUB_RC=0 PI_PIDS="$TMP/pi-pids" "$SCRIPT" start demo killme "$brief" >/dev/null
i=0
while [ ! -s "$TMP/pi-pids" ] && [ "$i" -lt 10 ]; do sleep 1; i=$((i + 1)); done
[ -s "$TMP/pi-pids" ] || fail "T-07: worker never started"
wpid="$(cat "$state/killme.pid")"
pipid="$(head -n1 "$TMP/pi-pids")"
kill "$wpid"
wait_for_rc killme 10
i=0
while kill -0 "$pipid" 2>/dev/null && [ "$i" -lt 10 ]; do sleep 1; i=$((i + 1)); done
if kill -0 "$pipid" 2>/dev/null; then fail "T-07: worker orphaned after killing the recorded pid"; fi
out="$("$SCRIPT" status demo killme)"
echo "$out" | grep -q "dead, rc=" || fail "T-07: killed run not recorded: $out"
ok "T-07 killing the recorded pid kills the worker"

# T-08: slug/role validation rejects empty and dot-only names (they would write
# state outside the state dir).
for bad in "" "." ".."; do
  rc=0; "$SCRIPT" start "$bad" impl "$brief" 2>/dev/null || rc=$?
  [ "$rc" -eq 2 ] || fail "T-08: accepted slug '$bad' (exit $rc, want 2)"
done
rc=0; "$SCRIPT" start demo "" "$brief" 2>/dev/null || rc=$?
[ "$rc" -eq 2 ] || fail "T-08: accepted empty role (exit $rc, want 2)"
leftovers="$(cd "$HOME/.pi/agent" && ls -A | grep -v '^subagent-runs$' || true)"
[ -z "$leftovers" ] || fail "T-08: stray files outside the state dir: $leftovers"
ok "T-08 slug/role validation rejects empty/dots"

# Usage errors exit 2; an unknown run exits 1 (the contract in the usage text).
rc=0; "$SCRIPT" start demo 2>/dev/null || rc=$?
[ "$rc" -eq 2 ] || fail "usage errors exit $rc, want 2"
rc=0; "$SCRIPT" status demo nosuch 2>/dev/null || rc=$?
[ "$rc" -eq 1 ] || fail "unknown run exit $rc, want 1"
ok "usage errors exit 2, unknown run exit 1"

echo "all tests passed"