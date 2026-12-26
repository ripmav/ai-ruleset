#!/bin/sh
# Grant every repo skill to the given subagent profiles in the delegation config.
#
# pi-subagents hardcodes skill inheritance to the "general" profile only
# (profiles.ts: `if (name === "general") skills = availableSkills`). Every other
# role — implementation, review, scout, custom profiles — needs explicit grants:
# absolute SKILL.md paths in delegation.json. A granted file that does not exist
# fails the spawn, so stale grants are worse than none: regenerate the list from
# the repo instead of hand-editing.
#
# Usage:   scripts/grant-skills.sh [profile ...]    (default: implementation review)
# Env:
#   GRANT_SKILLS_DELEGATION   config path      (default $HOME/.pi/agent/delegation.json)
#   GRANT_SKILLS_DIR          source skills    (default <repo>/skills)
#   GRANT_SKILLS_PREFIX       deployed skills dir the granted paths point into
#                             (default $HOME/.agents/skills — managed by sync-skills.sh)
#
# Idempotent: rewrites the config only when a grant list actually changes.
# Never grants to "general": its inheritance is automatic, and an explicit list
# would override it.
set -eu

if [ -n "${GRANT_SKILLS_DIR:-}" ]; then
  SKILLS_DIR="$GRANT_SKILLS_DIR"
else
  SKILLS_DIR="$(git rev-parse --show-toplevel)/skills"
fi
DELEGATION="${GRANT_SKILLS_DELEGATION:-$HOME/.pi/agent/delegation.json}"
PREFIX="${GRANT_SKILLS_PREFIX:-$HOME/.agents/skills}"

profiles="$*"
[ -n "$profiles" ] || profiles="implementation review"

for p in $profiles; do
  if [ "$p" = "general" ]; then
    echo "error: general inherits all available skills by code; an explicit grant would override that inheritance" >&2
    exit 1
  fi
done

if [ ! -f "$DELEGATION" ]; then
  echo '{}' > "$DELEGATION"
  echo "created $DELEGATION"
fi
jq -e . "$DELEGATION" > /dev/null || { echo "error: $DELEGATION is not valid JSON" >&2; exit 1; }

skills_json=$(
  for dir in "$SKILLS_DIR"/*/; do
    [ -f "${dir}SKILL.md" ] || continue
    name="$(basename "$dir")"
    if [ -f "$PREFIX/$name/SKILL.md" ]; then
      printf '%s\n' "$PREFIX/$name/SKILL.md"
    else
      echo "warning: $name has no deployed copy under $PREFIX — run scripts/sync-skills.sh; skipping $name" >&2
    fi
  done | jq -R . | jq -s .
)

if [ "$skills_json" = "[]" ]; then
  echo "error: no skills found under $SKILLS_DIR (or none deployed under $PREFIX) — refusing to wipe grants" >&2
  exit 1
fi

profiles_json="$(printf '%s\n' $profiles | jq -R . | jq -s .)"
new_file="$(jq --argjson skills "$skills_json" --argjson profiles "$profiles_json" \
  'reduce $profiles[] as $p (.; .[$p].skills = $skills)' "$DELEGATION")"

for p in $profiles; do
  old="$(jq -c --arg p "$p" '.[$p].skills // []' "$DELEGATION")"
  new="$(printf '%s' "$new_file" | jq -c --arg p "$p" '.[$p].skills')"
  n="$(printf '%s' "$new" | jq 'length')"
  if [ "$old" = "$new" ]; then
    echo "$p: in sync ($n skills)"
  else
    echo "$p: updated ($n skills)"
  fi
done

if [ "$(printf '%s' "$new_file" | jq -cS .)" != "$(jq -cS . "$DELEGATION")" ]; then
  tmp="$(mktemp "$DELEGATION.XXXXXX")"
  printf '%s\n' "$new_file" > "$tmp"
  chmod "$(stat -c '%a' "$DELEGATION" 2>/dev/null || echo 644)" "$tmp"
  mv "$tmp" "$DELEGATION"
  echo "wrote $DELEGATION"
fi
