#!/bin/sh
# Generate skills/index.json — the OpenCode HTTP skill-catalog index.
#
# OpenCode loads an HTTP catalog as a base URL with an index.json listing
# {"skills": [{name, version, files}]}; it downloads each file from
# <base-url>/<name>/<file> (https://opencode.ai/docs/skills/#catalogs).
# Users point opencode.json at the raw repo path:
#   "skills": ["https://raw.githubusercontent.com/ripmav/ai-ruleset/main/skills/"]
#
# version is a content hash of the skill directory, so it changes whenever a
# skill file changes and OpenCode refreshes its cache (the docs require the
# version to increment on change). Rebuild and commit after changing any
# skill:
#   scripts/build-catalog.sh
set -eu

REPO_SKILLS="$(git rev-parse --show-toplevel)/skills"
OUT="$REPO_SKILLS/index.json"

{
  printf '{\n  "skills": [\n'
  first=1
  for dir in "$REPO_SKILLS"/*/; do
    [ -d "$dir" ] || continue
    name="$(basename "$dir")"
    [ -f "${dir}SKILL.md" ] || continue
    version="$(
      cd "$dir" &&
        find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum |
        sha256sum | cut -c1-12
    )"
    if [ "$first" = 1 ]; then first=0; else printf ',\n'; fi
    printf '    {\n      "name": "%s",\n      "version": "%s",\n      "files": [\n' "$name" "$version"
    (cd "$dir" && find . -type f | LC_ALL=C sort | sed 's|^\./||') | awk '
      {
        gsub(/\\/, "\\\\")
        gsub(/"/, "\\\"")
        printf "%s        \"%s\"", (NR > 1 ? ",\n" : ""), $0
      }
    '
    printf '\n      ]\n    }'
  done
  if [ "$first" = 0 ]; then printf '\n'; fi
  printf '  ]\n}\n'
} > "$OUT"

echo "wrote $OUT"