#!/bin/sh
# Sync this repo's skills into the pi agent's skills directory as symlinks.
#
# Idempotent — safe to run any time (installed via core.hooksPath as
# post-clone / post-merge / post-checkout). Rules:
#   - new skill in repo            -> create symlink
#   - existing correct symlink     -> leave
#   - symlink pointing elsewhere   -> repoint (e.g. after the repo moved)
#   - existing real copy, identical-> replace with symlink
#   - existing real copy, drifted  -> keep + warn (never clobber local work)
#   - stale symlink into this repo -> remove, but only in cleanup mode
#
# Cleanup mode is the default (post-clone / post-merge: a merge is the
# authoritative "skill was removed" signal). Branch switching (post-checkout)
# runs with `no-cleanup`: a skill missing on the checked-out branch may just
# live on another branch, so the link stays (broken until the branch that
# has it is checked out again).
#
# Override the target directory with PI_SKILLS_DIR (used by tests).
set -eu

CLEANUP=1
[ "${1:-}" = "no-cleanup" ] && CLEANUP=0

REPO_SKILLS="$(git rev-parse --show-toplevel)/skills"
PI_SKILLS="${PI_SKILLS_DIR:-$HOME/.pi/agent/skills}"

[ -d "$REPO_SKILLS" ] || exit 0
mkdir -p "$PI_SKILLS"

# 1) Link every skill present in the repo.
for dir in "$REPO_SKILLS"/*/; do
  [ -d "$dir" ] || continue
  name="$(basename "$dir")"
  [ -f "$dir/SKILL.md" ] || continue
  target="$REPO_SKILLS/$name"
  link="$PI_SKILLS/$name"
  if [ -L "$link" ]; then
    # -n so a broken symlink-to-dir is repointed, not followed.
    [ "$(readlink "$link")" = "$target" ] || ln -sfn "$target" "$link"
  elif [ -e "$link" ]; then
    # A "copy" must be a directory; for a regular file, diff -rq (file first,
    # dir second) compares only against $target/<name> and could match —
    # never run rm -rf on it.
    if [ -d "$link" ] && diff -rq "$link" "$target" >/dev/null 2>&1; then
      rm -rf "$link" && ln -s "$target" "$link"
    else
      echo "sync-pi-skills: '$name' differs from the repo copy — kept as copy, review manually" >&2
    fi
  else
    # -n: a racing second run must repoint an existing symlink, not follow
    # a symlink-to-dir and write inside the repo worktree.
    ln -sfn "$target" "$link"
  fi
done

# 2) Remove stale symlinks into this repo whose skill no longer exists.
#    Only in cleanup mode (see header); iterate bare names (a `*/` glob would
#    skip broken symlinks).
if [ "$CLEANUP" = 1 ]; then
  for link in "$PI_SKILLS"/*; do
  [ -L "$link" ] || continue
  target="$(readlink "$link")" || continue
    case "$target" in
      "$REPO_SKILLS"/*)
        if [ ! -d "$target" ]; then
          rm "$link"
          echo "sync-pi-skills: removed stale link $link"
        fi
        ;;
    esac
  done
fi
