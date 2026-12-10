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

# Stub pi: records its argv, optionally stalls, exits with $STUB_RC.
mkdir -p "$TMP/bin"
cat >"$TMP/bin/pi" <<'STUB'
#!/bin/sh
echo "$@" >>"${PI_CALLS:-/dev/null}"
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

wait_for_rc() { # wait_for_rc <role> <timeout-s>  (polls every 0.2s)
  i=0
  while [ ! -f "$state/$1.rc" ] && [ "$i" -lt $((5 * $2)) ]; do
    sleep 0.2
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
grep -q -- "--session-id demo-ok" "$PI_CALLS" || fail "T-03: resume did not reuse session demo-ok"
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
sleep 0.5
out="$("$SCRIPT" status demo slow)"
echo "$out" | grep -q "dead, rc=0" || fail "T-05: finished run not reported dead with rc: $out"
ok "T-05 status: alive vs dead"

# Usage errors exit 2.
if "$SCRIPT" start demo 2>/dev/null; then fail "usage: missing args accepted"; fi
ok "usage errors exit 2"

echo "all tests passed"