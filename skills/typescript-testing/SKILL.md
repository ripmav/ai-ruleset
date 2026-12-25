---
name: typescript-testing
description: TypeScript testing conventions for the Node.js built-in runner - node --test with natively stripped .ts files, node:assert/strict, describe/it structure, fake timers for time-dependent code, hand-written fakes versus t.mock, snapshots, coverage thresholds, async error assertions, flake detection with --test-randomize, and TypeScript-specific pitfalls (type stripping, import type, type-checking tests in CI). Use when writing, editing, running or debugging TypeScript tests, choosing a test runner or framework, testing async or timing-dependent code, or when tests are flaky, slow, or need coverage.
---

# TypeScript testing

Follow the project's existing test style and runner first. Where the project
has no strong convention, use Node's built-in runner. General TypeScript
conventions (running `.ts` directly, ESM, tsconfig) live in the
`typescript-guidelines` skill.

- **Runner:** `node --test` on `.ts` test files — Node ≥ 23.6 strips types
  natively, so no build step, no tsx/ts-node, no framework. Vitest/Jest only
  when the project needs their features (browser mode, coverage UI, snapshot
  culture); justify the dependency.
- **Layout:** follow the repo. Greenfield: `test/<name>.test.ts` or colocated
  `<name>.test.ts`. Node runs tests **without type-checking** — include the
  test dir in the `tsc --noEmit` gate so type errors in tests fail CI.
- **Structure:** `describe`/`it` nesting; `before`/`after`/`beforeEach`/
  `afterEach` for suites; `t.before`/`t.after` for per-test setup/teardown.
  Per-test `{ timeout }` option; global `--test-timeout`. Filtering:
  `--test-name-pattern` / `--test-skip-pattern`; focusing: `--test-only`.
- **Assertions:** `node:assert/strict` (`deepEqual`, `match`, ...). Async
  failures: `assert.rejects` with checks on error type, message and `cause` —
  a rejecting promise that fails for the wrong reason must not pass.
- **Time-dependent code:** `t.mock.timers.enable({ apis: ["setTimeout"] })`
  plus `t.mock.timers.tick(ms)` — virtual time, no real waits. Timer mocks do
  not cover `Date.now` or real I/O: for those paths keep a few real-time tests
  with small injected delays (e.g. `baseDelayMs: 1`) instead of mocking
  everything.
- **Randomness:** mock the source of randomness
  (`t.mock.method(Math, "random", ...)`) or assert bounds — never assert one
  concrete random value.
- **Mocks versus fakes:** small hand-written fakes against your own seams
  (injectable dependencies) beat mock frameworks, unless the project already
  uses one. `t.mock.method` / `t.mock.fn` for spies and stubs (auto-restored
  per test). Module-level mocking (`--experimental-test-module-mocks`) is
  experimental — keep it out of stable suites.
- **Snapshots:** `t.assert.snapshot(value)` (Node ≥ 22.3) and
  `t.assert.fileSnapshot(value, path)` (≥ 22.14); create the baseline with
  `--test-update-snapshots`, review the generated file like any fixture. Use
  for golden output, not as a substitute for assertions.
- **Fixtures:** hermetic — `fs.mkdtemp(path.join(os.tmpdir(), ...))` with
  cleanup in `t.after` for file tests; `testdata/` for golden and fixture
  files.
- **Behavior over implementation:** assert observable behavior and error
  cases, not internal state. Every bug fix gets a regression test that fails
  without the fix.
- **Coverage:** `--experimental-test-coverage`; enforce quality with the
  `--test-coverage-lines` / `-functions` / `-branches` thresholds and scope
  with `--test-coverage-include` / `-exclude`.
- **Flakes:** `--test-randomize` (+ `--test-random-seed` to reproduce an
  order) surfaces order dependencies; `--test-rerun-failures` triages a run.
  Fix the cause — time, order, shared state — never just re-run.
- **CI:** `--test-concurrency` for parallel test files, `--test-shard` to
  split large suites, `--test-reporter` (with `--test-reporter-destination`)
  for machine-readable output.