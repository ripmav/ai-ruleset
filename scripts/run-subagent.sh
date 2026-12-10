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
# names become paths: stay under NAME_MAX (255) even with the .md/.pid suffixes
[ ${#slug} -le 200 ] && [ ${#role} -le 200 ] || usage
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

# Process state from /proc (Linux); '?' when unreadable, so callers fall back
# to the mtime rule instead of guessing.
proc_state() { # proc_state <pid>
  s=$(cat "/proc/$1/stat" 2>/dev/null) || { echo '?'; return 0; }
  s=${s##*) } # comm may contain spaces/parens: the state follows the last ") "
  echo "${s%% *}"
}

# True when the recorded run has not finished. Process first: a zombie wrapper
# already exited — dead whatever the clocks say, because an instant run writes
# the rc in the same tick as (or even before) the pidfile, so an mtime compare
# alone cannot tell "finished" from "stale". Only a live process needs the
# mtime tie-break: an rc older than the pidfile is stale from a previous
# attempt (launch keeps it until the new run overwrites it).
run_alive() { # run_alive <pidfile> <rc>
  [ -f "$1" ] || return 1
  pid=$(cat "$1")
  kill -0 "$pid" 2>/dev/null || return 1
  [ "$(proc_state "$pid")" = Z ] && return 1
  if [ -f "$2" ] && [ "$2" -nt "$1" ]; then return 1; fi
  return 0
}

# start/resume refuse to launch over a live run: two writers on one session id
# would double-launch pi, truncate the log and clobber the running attempt's
# brief and pidfile. Checked here, before start copies the brief.
if [ "$verb" != status ] && run_alive "$pidfile" "$rc"; then
  echo "run-subagent: $slug/$role still alive (pid $(cat "$pidfile")) — launch refused (runs are sequential: one slug/role at a time)" >&2
  exit 1
fi

launch() { # launch <prompt>
  # sh -c with positional args: the prompt never touches the quoting of the
  # outer shell. The trap escalates before it gives up: dash's wait returns as
  # soon as the trapped signal is handled, so the handler kills the worker,
  # waits out a 5 s grace, KILLs it if it ignores TERM, reaps it, and only then
  # writes the rc — killing the recorded pid can never orphan the worker, and
  # the rc exists only once the worker is gone. The log is appended, never
  # truncated: earlier attempts are evidence for the escalation rules.
  nohup sh -c 'pi -p --session-id "$1" --name "$1" "$2" & worker=$!
    trap "trap - TERM INT; kill $worker 2>/dev/null; i=0; while kill -0 $worker 2>/dev/null && [ \$i -lt 50 ]; do sleep 0.1; i=\$((i+1)); done; kill -9 $worker 2>/dev/null; wait $worker 2>/dev/null; echo 143 > \"$3\"; exit 143" TERM INT
    wait "$worker"
    echo $? > "$3"' \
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
    # A live process is alive; a zombie wrapper already exited, and a gone
    # process is dead — report the rc whenever the file holds one.
    if kill -0 "$pid" 2>/dev/null && [ "$(proc_state "$pid")" != Z ]; then
      state="alive (pid $pid)"
    elif [ -f "$rc" ]; then
      state="dead, rc=$(cat "$rc")"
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