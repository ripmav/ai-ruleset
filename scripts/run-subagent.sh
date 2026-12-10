#!/bin/sh
# Launch, resume and inspect a detached subagent run (pi print mode).
#
# Usage:
#   run-subagent.sh start  <slug> <role> <brief>
#   run-subagent.sh resume <slug> <role>
#   run-subagent.sh status <slug> <role>
#
# State lives in $HOME/.pi/agent/subagent-runs/<slug>/: <role>.md (brief),
# <role>.log, <role>.rc, <role>.pid. Override HOME to redirect it (tests).
#
# Why an rc file: the launcher shell dies with the connection, so the exit code
# has to be written by the wrapper itself — it is the only death signal.
# Why a session id: <slug>-<role> makes `resume` deterministic instead of
# hunting for the newest session file.
set -eu

# The one resume prompt — single source of truth, deliberately not overridable.
RESUME_PROMPT='Your previous run was interrupted (the connection dropped). Check the working state (git status, git log, the task log) and continue where you left off.'

STATE_ROOT="${HOME:-}/.pi/agent/subagent-runs"

usage() {
  echo "usage: run-subagent.sh start <slug> <role> <brief>" >&2
  echo "       run-subagent.sh resume <slug> <role>" >&2
  echo "       run-subagent.sh status <slug> <role>" >&2
  echo "exit codes: 2 = usage error, 1 = unknown run or launch refused" >&2
  exit 2
}

[ $# -ge 3 ] || usage
verb="$1" slug="$2" role="$3" brief="${4:-}"
case "$verb" in start|resume|status) ;; *) usage ;; esac
# slug/role become paths and session ids — keep them boring: non-empty, no dots
# ("."/".." would escape the state dir), no shell metacharacters.
[ -n "$slug" ] && [ -n "$role" ] || usage
case "$slug$role" in *[!A-Za-z0-9_-]*) usage ;; esac
case "$verb" in
  start)          [ $# -eq 4 ] && [ -f "$brief" ] || usage ;;
  resume|status)  [ $# -eq 3 ] || usage ;;
esac

dir="$STATE_ROOT/$slug"
brief_copy="$dir/$role.md"
log="$dir/$role.log"
rc="$dir/$role.rc"
pidfile="$dir/$role.pid"
session_id="$slug-$role"

# True when the recorded run has not finished. An rc older than the pidfile is
# stale (launch keeps it until the new run overwrites it), so only an rc newer
# than the pidfile means "this run finished" — which also covers a zombie
# wrapper in a non-reaping PID 1, where kill -0 keeps succeeding.
run_alive() { # run_alive <pidfile> <rc>
  [ -f "$1" ] || return 1
  if [ -f "$2" ] && [ "$2" -nt "$1" ]; then return 1; fi
  kill -0 "$(cat "$1")" 2>/dev/null
}

# start/resume refuse to launch over a live run: two writers on one session id
# would double-launch pi, truncate the log and clobber the running attempt's
# brief and pidfile. Checked here, before start copies the brief.
if [ "$verb" != status ] && run_alive "$pidfile" "$rc"; then
  echo "run-subagent: $slug/$role still alive (pid $(cat "$pidfile")) — launch refused" >&2
  exit 1
fi

launch() { # launch <prompt>
  # sh -c with positional args: the prompt never touches the quoting of the
  # outer shell. The wrapper traps TERM/INT and kills its pi worker, so killing
  # the recorded pid can never orphan the worker. rc is written last, so an rc
  # newer than the pidfile == the run finished. The log is appended, never
  # truncated: earlier attempts are evidence for the escalation rules.
  nohup sh -c 'pi -p --session-id "$1" --name "$1" "$2" & worker=$!; trap "kill $worker 2>/dev/null" TERM INT; wait "$worker"; echo $? > "$3"' \
    _ "$session_id" "$1" "$rc" >>"$log" 2>&1 &
  echo $! >"$pidfile"
}

case "$verb" in
  start)
    mkdir -p "$dir"
    cp "$brief" "$brief_copy"
    launch "$(cat "$brief_copy")"
    echo "started $slug/$role (session $session_id, pid $(cat "$pidfile"))"
    ;;
  resume)
    # A resume continues the same round with the same session; a fresh restart
    # is a different action (new role/session) and not this verb.
    [ -f "$brief_copy" ] || { echo "run-subagent: no such run: $slug/$role" >&2; exit 1; }
    launch "$RESUME_PROMPT"
    echo "resumed $slug/$role (session $session_id, pid $(cat "$pidfile"))"
    ;;
  status)
    [ -f "$pidfile" ] || { echo "run-subagent: no such run: $slug/$role" >&2; exit 1; }
    pid="$(cat "$pidfile")"
    if [ -f "$rc" ] && [ "$rc" -nt "$pidfile" ]; then
      state="dead, rc=$(cat "$rc")"
    elif kill -0 "$pid" 2>/dev/null; then
      state="alive (pid $pid)"
    else
      state="dead, no rc recorded (killed?)"
    fi
    echo "$slug/$role  session=$session_id  $state"
    if [ -s "$log" ]; then
      echo "--- last 10 log lines ---"
      tail -n 10 "$log"
    fi
    ;;
esac