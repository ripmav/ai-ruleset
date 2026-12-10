#!/bin/sh
# Smoke tests for scripts/build-catalog.sh. Run: sh tests/build-catalog-test.sh
# T-01..T-03 run against the real repo and must leave skills/index.json
# byte-identical to the committed file.
set -eu

REPO="$(git rev-parse --show-toplevel)"
SCRIPT="$REPO/scripts/build-catalog.sh"
INDEX="$REPO/skills/index.json"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $1" >&2; exit 1; }
ok() { echo "ok - $1"; }

# T-01: valid JSON, one entry per skill, files match the directory contents.
"$SCRIPT" >/dev/null
python3 -m json.tool "$INDEX" >/dev/null || fail "T-01: index.json is not valid JSON"
python3 - "$REPO/skills" "$INDEX" <<'PY' || fail "T-01: catalog does not match skills/"
import json, os, sys
skills_dir, index = sys.argv[1], sys.argv[2]
cat = json.load(open(index))
expected = sorted(
    d for d in os.listdir(skills_dir)
    if os.path.isfile(os.path.join(skills_dir, d, "SKILL.md"))
)
names = sorted(s["name"] for s in cat["skills"])
assert names == expected, f"names {names} != {expected}"
for entry in cat["skills"]:
    base = os.path.join(skills_dir, entry["name"])
    actual = sorted(
        os.path.relpath(os.path.join(r, f), base)
        for r, _, fs in os.walk(base) for f in fs
    )
    assert sorted(entry["files"]) == actual, f"{entry['name']}: files mismatch"
    assert "SKILL.md" in entry["files"], f"{entry['name']}: no SKILL.md"
    assert entry["version"], f"{entry['name']}: empty version"
PY
ok "T-01 catalog matches skills/"

# T-02: re-run is deterministic and leaves no diff (idempotent + committed
# index.json stays correct).
before="$(sha256sum "$INDEX" | cut -d' ' -f1)"
"$SCRIPT" >/dev/null
after="$(sha256sum "$INDEX" | cut -d' ' -f1)"
[ "$before" = "$after" ] || fail "T-02: re-run changed index.json"
git -C "$REPO" diff --quiet -- skills/index.json || fail "T-02: index.json drifted from the repo"
ok "T-02 deterministic"

# T-03 + T-06: fake repo — version bumps on file change, new files appear,
# dirs without SKILL.md are skipped.
FAKE="$TMP/fake-repo"
mkdir -p "$FAKE/skills/noskill" "$FAKE/skills/real/references"
echo a > "$FAKE/skills/real/SKILL.md"
git -C "$FAKE" init -q
( cd "$FAKE" && "$SCRIPT" ) >/dev/null
v1="$(python3 -c 'import json;print(json.load(open("'"$FAKE"'/skills/index.json"))["skills"][0]["version"])')"
echo b >> "$FAKE/skills/real/SKILL.md"
( cd "$FAKE" && "$SCRIPT" ) >/dev/null
v2="$(python3 -c 'import json;print(json.load(open("'"$FAKE"'/skills/index.json"))["skills"][0]["version"])')"
[ "$v1" != "$v2" ] || fail "T-03: version did not change after editing a skill file"
mkdir "$FAKE/skills/real/extra" && echo c > "$FAKE/skills/real/extra/x.md"
( cd "$FAKE" && "$SCRIPT" ) >/dev/null
python3 - "$FAKE/skills/index.json" <<'PY' || fail "T-03: new file not listed / noskill linked"
import json, sys
cat = json.load(open(sys.argv[1]))
names = [s["name"] for s in cat["skills"]]
assert names == ["real"], f"expected only 'real', got {names}"
assert "extra/x.md" in cat["skills"][0]["files"]
PY
ok "T-03 version bumps on change, new files listed"
ok "T-06 dirs without SKILL.md skipped"

# T-04: HTTP layout — index.json at the base URL, files at <base>/<name>/<file>,
# exactly the paths OpenCode downloads.
PORT=8749
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$REPO/skills" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -rf "$TMP"' EXIT
sleep 1
curl -fsS "http://127.0.0.1:$PORT/index.json" >/dev/null || fail "T-04: index.json not served"
curl -fsS "http://127.0.0.1:$PORT/dev-cycle/SKILL.md" >/dev/null || fail "T-04: skill file not served at <base>/<name>/<file>"
curl -fsS "http://127.0.0.1:$PORT/dev-cycle/references/briefs/implementer.md" >/dev/null || fail "T-04: nested file not served"
kill $SERVER 2>/dev/null
ok "T-04 HTTP catalog layout"

echo "all tests passed"