# build-catalog-test.sh

Test files: `tests/build-catalog-test.sh`
Issue: none

| ID   | Scenario                                   | Input / setup                                        | Expected result                                       | Test name                          |
| ---- | ------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------- | ---------------------------------- |
| T-01 | Catalog matches the skills directory       | Run builder on the real repo                         | Valid JSON, one entry per skill, files == dir contents | T-01 catalog matches skills/       |
| T-02 | Re-run is deterministic                    | Run builder twice, compare + `git diff`              | Identical bytes, no drift from the committed index    | T-02 deterministic                 |
| T-03 | Version bumps when a skill file changes    | Fake repo: edit a skill file, add a file, re-run     | Version changes; new file listed; only valid skills   | T-03 version bumps on change, new files listed |
| T-06 | Dirs without SKILL.md are not cataloged    | Fake repo with `noskill/`                            | Entry list contains only skills with SKILL.md         | T-06 dirs without SKILL.md skipped |
| T-04 | HTTP layout matches the OpenCode contract  | Serve `skills/` via http.server, curl the URLs       | index.json at base, files at `<base>/<name>/<file>`   | T-04 HTTP catalog layout           |