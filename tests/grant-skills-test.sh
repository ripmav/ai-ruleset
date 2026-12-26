#!/bin/sh
# Smoke tests for scripts/grant-skills.sh. Run: sh tests/grant-skills-test.sh
# Fake HOME, fake delegation config, fake source and deployed skill dirs; the
# real config is never touched.
set -eu

REPO="$(git rev-parse --show-toplevel)"
SCRIPT="$REPO/scripts/grant-skills.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $1" >&2; exit 1; }
ok() { echo "ok - $1"; }

export HOME="$TMP/home"
mkdir -p "$HOME/.pi/agent"
DELEGATION="$HOME/.pi/agent/delegation.json"

# Fake source repo skills and their deployed copies (like sync-skills.sh makes).
SRC="$TMP/src-repo/skills"
PREFIXD="$TMP/agents-skills"
mkdir -p "$SRC/skill-a" "$SRC/skill-b" "$PREFIXD"
echo x > "$SRC/skill-a/SKILL.md"
echo x > "$SRC/skill-b/SKILL.md"
ln -s "$SRC/skill-a" "$PREFIXD/skill-a"
ln -s "$SRC/skill-b" "$PREFIXD/skill-b"

export GRANT_SKILLS_DIR="$SRC"
export GRANT_SKILLS_PREFIX="$PREFIXD"

cat > "$DELEGATION" <<'EOF'
{
  "general": { "models": [{ "provider": "p", "id": "m", "effort": "high" }] },
  "implementation": {
    "skills": ["/stale/old-skill/SKILL.md"],
    "models": [{ "provider": "p", "id": "m", "effort": "high" }]
  },
  "review": { "models": [{ "provider": "p", "id": "m", "effort": "high" }] }
}
EOF

EXPECTED="$(jq -n --arg a "$PREFIXD/skill-a/SKILL.md" --arg b "$PREFIXD/skill-b/SKILL.md" '[$a, $b]')"

# T-01: default run grants every deployed repo skill to implementation+review,
# replaces stale grants, keeps models and other profiles.
"$SCRIPT"
[ "$(jq -cS ".implementation.skills" "$DELEGATION")" = "$(printf '%s' "$EXPECTED" | jq -cS .)" ] \
  || fail "T-01: implementation grants wrong: $(jq -c '.implementation.skills' "$DELEGATION")"
[ "$(jq -cS ".review.skills" "$DELEGATION")" = "$(printf '%s' "$EXPECTED" | jq -cS .)" ] \
  || fail "T-01: review grants wrong"
[ "$(jq -c '.implementation.models' "$DELEGATION")" = '[{"provider":"p","id":"m","effort":"high"}]' ] \
  || fail "T-01: models were clobbered"
jq -e '.general | has("skills") | not' "$DELEGATION" > /dev/null || fail "T-01: general was granted"
ok "T-01 grants written, stale removed, models and general kept"

# T-02: re-run is a no-op.
before="$(cat "$DELEGATION")"
"$SCRIPT" > /dev/null
[ "$(cat "$DELEGATION")" = "$before" ] || fail "T-02: re-run rewrote the file"
ok "T-02 idempotent"

# T-03: a skill removed from the source drops out of the grants (no stale grant).
rm -rf "$SRC/skill-b"
"$SCRIPT" > /dev/null
EXPECTED_A="$(jq -n --arg a "$PREFIXD/skill-a/SKILL.md" '[$a]')"
[ "$(jq -cS '.implementation.skills' "$DELEGATION")" = "$(printf '%s' "$EXPECTED_A" | jq -cS .)" ] \
  || fail "T-03: stale grant survived: $(jq -c '.implementation.skills' "$DELEGATION")"
ok "T-03 removed skill ungranted"

# T-04: a source skill without a deployed copy is skipped with a warning.
mkdir -p "$SRC/skill-c"
echo x > "$SRC/skill-c/SKILL.md"
"$SCRIPT" 2> "$TMP/err" > /dev/null
grep -q "skill-c" "$TMP/err" || fail "T-04: no warning for unsynced skill"
jq -e '.implementation.skills | index("'"$PREFIXD"'/skill-c/SKILL.md") | not' "$DELEGATION" > /dev/null \
  || fail "T-04: unsynced skill was granted"
rm -rf "$SRC/skill-c"
ok "T-04 unsynced skill skipped with warning"

# T-05: explicit profile list — scout gets the same generated list, others untouched.
"$SCRIPT" scout > /dev/null
[ "$(jq -cS '.scout.skills' "$DELEGATION")" = "$(jq -cS '.implementation.skills' "$DELEGATION")" ] \
  || fail "T-05: scout not granted"
[ "$(jq -c '.review.models' "$DELEGATION")" = '[{"provider":"p","id":"m","effort":"high"}]' ] \
  || fail "T-05: other profiles clobbered"
ok "T-05 custom profile list"

# T-06: general is refused — an explicit grant would override its inheritance.
rc=0
"$SCRIPT" general 2> "$TMP/err" || rc=1
[ "$rc" -ne 0 ] || fail "T-06: general was not refused"
grep -q "general" "$TMP/err" || fail "T-06: no explanatory error"
ok "T-06 general refused"

# T-07: a missing config file is created with the grants.
NEWCONF="$TMP/fresh.json"
GRANT_SKILLS_DELEGATION="$NEWCONF" "$SCRIPT" > /dev/null
[ "$(jq -cS '.implementation.skills' "$NEWCONF")" = "$(jq -cS '.implementation.skills' "$DELEGATION")" ] \
  || fail "T-07: fresh config not populated"
ok "T-07 missing config created"

# T-08: an empty source dir refuses instead of wiping existing grants.
EMPTY="$TMP/empty-repo"
mkdir -p "$EMPTY"
before8="$(cat "$DELEGATION")"
rc=0
GRANT_SKILLS_DIR="$EMPTY" "$SCRIPT" 2> "$TMP/err" || rc=1
[ "$rc" -ne 0 ] || fail "T-08: empty source did not abort"
[ "$(cat "$DELEGATION")" = "$before8" ] || fail "T-08: config was touched despite abort"
grep -q "refusing to wipe" "$TMP/err" || fail "T-08: no refusal message"
ok "T-08 empty source refuses"

echo "all tests passed"
