#!/bin/sh
# Smoke tests for scripts/sync-skills.sh. Run: sh tests/sync-skills-test.sh
# Uses a fake HOME and temp targets; the real repo is only read.
set -eu

REPO="$(git rev-parse --show-toplevel)"
SCRIPT="$REPO/scripts/sync-skills.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $1" >&2; exit 1; }
ok() { echo "ok - $1"; }

export HOME="$TMP/home"
mkdir -p "$HOME/.pi/agent/skills"
TARGET="$TMP/targets"
export SYNC_SKILLS_TARGETS="$TARGET"

# T-01: every skill dir with a SKILL.md gets a correct symlink.
"$SCRIPT"
for dir in "$REPO"/skills/*/; do
  [ -f "$dir/SKILL.md" ] || continue
  name="$(basename "$dir")"
  [ -L "$TARGET/$name" ] || fail "T-01: no symlink for $name"
  [ "$(readlink "$TARGET/$name")" = "$REPO/skills/$name" ] || fail "T-01: wrong target for $name"
done
ok "T-01 skills linked"

# T-02: re-run is a no-op, no warnings.
snapshot() {
  for f in "$TARGET"/*; do printf '%s=%s\n' "$(basename "$f")" "$(readlink "$f" 2>/dev/null)"; done
}
before="$(snapshot)"
"$SCRIPT" 2>"$TMP/err"
[ -s "$TMP/err" ] && fail "T-02: re-run printed: $(cat "$TMP/err")"
[ "$(snapshot)" = "$before" ] || fail "T-02: re-run changed the target"
ok "T-02 idempotent"

# T-03: drifted real copy is kept, with a warning.
rm "$TARGET/go-testing"
mkdir -p "$TARGET/go-testing"
echo local > "$TARGET/go-testing/local.txt"
"$SCRIPT" 2>"$TMP/err"
grep -q "differs from the repo copy" "$TMP/err" || fail "T-03: no drift warning"
[ -f "$TARGET/go-testing/local.txt" ] || fail "T-03: drifted copy was clobbered"
ok "T-03 drifted copy kept"

# T-04: identical real copy is replaced by a symlink.
rm -rf "$TARGET/go-testing"
cp -r "$REPO/skills/go-testing" "$TARGET/go-testing"
"$SCRIPT"
[ -L "$TARGET/go-testing" ] || fail "T-04: identical copy not replaced by symlink"
ok "T-04 identical copy symlinked"

# T-05: stale link removed in cleanup mode, kept in no-cleanup mode.
ln -s "$REPO/skills/ghost" "$TARGET/ghost"
"$SCRIPT" no-cleanup
[ -L "$TARGET/ghost" ] || fail "T-05: no-cleanup removed the stale link"
"$SCRIPT"
[ ! -e "$TARGET/ghost" ] || fail "T-05: cleanup did not remove the stale link"
ok "T-05 stale link cleanup"

# T-06: legacy pi links are migrated in cleanup mode ...
ln -s "$REPO/skills/dev-cycle" "$HOME/.pi/agent/skills/dev-cycle"
"$SCRIPT"
[ ! -L "$HOME/.pi/agent/skills/dev-cycle" ] || fail "T-06: legacy pi link not migrated"
# ... but never when the pi dir is itself a target.
ln -s "$REPO/skills/dev-cycle" "$HOME/.pi/agent/skills/dev-cycle"
SYNC_SKILLS_TARGETS="$TARGET $HOME/.pi/agent/skills"
export SYNC_SKILLS_TARGETS
"$SCRIPT"
[ -L "$HOME/.pi/agent/skills/dev-cycle" ] || fail "T-06: legacy link removed although pi dir is a target"
ok "T-06 legacy pi migration"

# T-08: a trailing slash in a target does not break it (no sync-then-purge).
PI_T="$TMP/pi-slash"
SYNC_SKILLS_TARGETS="$PI_T/"
export SYNC_SKILLS_TARGETS
"$SCRIPT"
[ -L "$PI_T/dev-cycle" ] || fail "T-08: trailing-slash target lost its links"
ok "T-08 trailing slash tolerated"

# T-07: a directory without SKILL.md is skipped (fake repo, so the real
# skills/ is never touched).
FAKE="$TMP/fake-repo"
mkdir -p "$FAKE/skills/noskill" "$FAKE/skills/real"
echo x > "$FAKE/skills/real/SKILL.md"
git -C "$FAKE" init -q
TARGET2="$TMP/targets2"
( cd "$FAKE" && SYNC_SKILLS_TARGETS="$TARGET2" "$SCRIPT" )
[ -L "$TARGET2/real" ] || fail "T-07: real skill not linked"
[ ! -e "$TARGET2/noskill" ] || fail "T-07: dir without SKILL.md was linked"
ok "T-07 SKILL.md required"

echo "all tests passed"