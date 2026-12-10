# run-subagent-test.sh

Test files: `tests/run-subagent-test.sh`
Issue: none

| ID   | Scenario                                     | Input / setup                                        | Expected result                                          | Test name                              |
| ---- | -------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | -------------------------------------- |
| T-01 | `start` records a successful run             | Stub `pi` exiting 0, `start demo ok <brief>`         | `<role>.rc` holds `0`                                    | T-01 start records rc 0                |
| T-02 | `start` records a failing run                | Stub `pi` exiting 7, `start demo seven <brief>`      | `<role>.rc` holds `7`                                    | T-02 start records the stub exit code  |
| T-03 | `resume` reuses the session and the prompt   | `resume demo ok` after a finished run                | Same `--session-id demo-ok`, canonical resume prompt sent | T-03 resume reuses the session id and the canonical prompt |
| T-04 | State-dir layout after `start`               | `start demo ok <brief>`                              | `ok.md` (brief copy), `ok.log`, `ok.rc`, `ok.pid` present | T-04 state-dir layout complete         |
| T-05 | `status` tells live from finished            | Stub `pi` sleeping 3 s, `status` before and after    | Alive while running, `dead, rc=0` after                  | T-05 status: alive vs dead             |
| —    | Usage errors                                 | `start demo` without a brief                         | Exit code 2                                              | usage errors exit 2                    |