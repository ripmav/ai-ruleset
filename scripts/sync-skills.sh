#!/bin/sh
# Sync this repo's skills into agent skills directories as symlinks.
#
# Idempotent — safe to run any time (installed via core.hooksPath as
# post-clone / post-merge / post-checkout). Rules per target directory:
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
# Targets: $SYNC_SKILLS_TARGETS (space-separated paths), default
# ~/.agents/skills — the portable Agent Skills directory that pi and opencode
# both read globally. Point it at other harnesses as needed, e.g.
#   SYNC_SKILLS_TARGETS="$HOME/.claude/skills" scripts/sync-skills.sh
#
# Legacy: older versions synced into ~/.pi/agent/skills. Pi reads that
# directory AND ~/.agents/skills, so leftover links there would load every
# skill twice — in cleanup mode they are removed (real copies are kept).
set -eu

CLEANUP=1
[ "${1:-}" = "no-cleanup" ] && CLEANUP=0

REPO_SKILLS="$(git rev-parse --show-toplevel)/skills"
# Normalize: strip trailing slashes so the legacy-skip match below compares
# exact paths (a "/"-suffixed target would otherwise be synced and purged).
NORM_TARGETS=""
for t in ${SYNC_SKILLS_TARGETS:-$HOME/.agents/skills}; do
  t="${t%/}"
  if [ -n "$t" ]; then NORM_TARGETS="$NORM_TARGETS $t"; fi
done
TARGETS="$NORM_TARGETS"
LEGACY_PI_SKILLS="$HOME/.pi/agent/skills"

[ -d "$REPO_SKILLS" ] || exit 0

sync_target() {
  target_dir="$1"
  mkdir -p "$target_dir"

  # Link every skill present in the repo.
  for dir in "$REPO_SKILLS"/*/; do
    [ -d "$dir" ] || continue
    name="$(basename "$dir")"
    [ -f "$dir/SKILL.md" ] || continue
    target="$REPO_SKILLS/$name"
    link="$target_dir/$name"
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
        echo "sync-skills: '$name' in $target_dir differs from the repo copy — kept as copy, review manually" >&2
      fi
    else
      # -n: a racing second run must repoint an existing symlink, not follow
      # a symlink-to-dir and write inside the repo worktree.
      ln -sfn "$target" "$link"
    fi
  done

  # Remove stale symlinks into this repo whose skill no longer exists.
  # Only in cleanup mode (see header); iterate bare names (a `*/` glob would
  # skip broken symlinks).
  if [ "$CLEANUP" = 1 ]; then
    for link in "$target_dir"/*; do
      [ -L "$link" ] || continue
      target="$(readlink "$link")" || continue
      case "$target" in
        "$REPO_SKILLS"/*)
          if [ ! -d "$target" ]; then
            rm "$link"
            echo "sync-skills: removed stale link $link"
          fi
          ;;
      esac
    done
  fi
}

for target_dir in $TARGETS; do
  sync_target "$target_dir"
done

# Migrate legacy pi links (see header). Never touch them when the pi
# directory is itself a target — then it is managed like any other target.
case " $TARGETS " in
  *" $LEGACY_PI_SKILLS "*) ;;
  *)
    if [ "$CLEANUP" = 1 ] && [ -d "$LEGACY_PI_SKILLS" ]; then
      for link in "$LEGACY_PI_SKILLS"/*; do
        [ -L "$link" ] || continue
        target="$(readlink "$link")" || continue
        case "$target" in
          "$REPO_SKILLS"/*)
            rm "$link"
            echo "sync-skills: removed legacy link $link (skills now live in \$HOME/.agents/skills)"
            ;;
        esac
      done
    fi
    ;;
esac