# sync-skills-test.sh

Test files: `tests/sync-skills-test.sh`
Issue: none

| ID   | Scenario                                  | Input / setup                                  | Expected result                                  | Test name                |
| ---- | ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------ | ------------------------ |
| T-01 | Skills are linked into the target         | Fresh empty target dir, run script             | One correct symlink per `skills/*/SKILL.md`      | T-01 skills linked       |
| T-02 | Re-run changes nothing                    | Run script twice                               | Identical links, no output                       | T-02 idempotent          |
| T-03 | Drifted local copy survives               | Real copy with an extra file in target         | Copy kept, warning on stderr                     | T-03 drifted copy kept   |
| T-04 | Identical local copy becomes a symlink    | Byte-identical copy in target                  | Copy replaced by symlink                         | T-04 identical copy symlinked |
| T-05 | Stale link handling                       | Symlink to a removed skill, both modes         | `no-cleanup` keeps it, cleanup removes it        | T-05 stale link cleanup  |
| T-06 | Legacy pi links are migrated              | Link in `~/.pi/agent/skills` (fake HOME)       | Removed on cleanup; kept when pi dir is a target | T-06 legacy pi migration |
| T-08 | Trailing slash in a target is tolerated   | `SYNC_SKILLS_TARGETS="<dir>/"`                 | Links created and kept (no sync-then-purge)      | T-08 trailing slash tolerated |
| T-07 | Only directories with SKILL.md are skills | Fake repo with `noskill/` and `real/`          | Only `real` linked                               | T-07 SKILL.md required   |