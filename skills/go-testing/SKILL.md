---
name: go-testing
description: Go testing conventions covering table-driven tests, test helpers, t.Context(), testing/synctest, b.Loop() benchmarks, fuzz tests, comparisons, hand-written fakes, testdata fixtures, regression tests, and how to run tests (go test, -race, -shuffle, -count=1). Use when writing, editing, running or debugging Go tests (`_test.go`), benchmarks, fuzz tests, table-driven tests, fakes or mocks, testdata/golden fixtures, flaky tests, `-race` failures, or time/concurrency tests with synctest.
---

# Go testing

Follow the project's existing test style and assertion library first. Where the project has no strong convention, use the following.

- **Table-driven tests** with `t.Run(tc.name, ...)`. Call `t.Parallel()` in subtests when they share no mutable state. Loop variables are per-iteration since Go 1.22: no `tc := tc`.
- **Test helpers** call `t.Helper()`. Use `t.TempDir()`, `t.Setenv()` and `t.Cleanup()` instead of manual setup/teardown.
- **Context:** use `t.Context()` (Go 1.24+) instead of `context.Background()`.
- **Time and concurrency:** use `testing/synctest` (Go 1.25+) instead of real `time.Sleep` calls or flaky timeouts. From Go 1.27 there is `synctest.Sleep`, and `httptest.NewTestServer` gives an in-memory network that works with synctest.
- **Test output and files:** `t.Output()` (Go 1.25+) is an `io.Writer` into the test log; `t.ArtifactDir()` (Go 1.26+) is where tests write output files that should be kept with `go test -artifacts`.
- **Crypto randomness:** crypto APIs ignore passed-in random readers since Go 1.26; use `testing/cryptotest.SetGlobalRandom(t, seed)` for deterministic crypto tests.
- **Benchmarks:** `for b.Loop() { ... }` (Go 1.24+) instead of `for i := 0; i < b.N; i++`.
- **Fuzzing:** add `FuzzXxx(f *testing.F)` for parsers, decoders and anything that takes untrusted input.
- **Comparisons:** `slices.Equal`, `maps.Equal`, `errors.Is`, `errors.As` before reaching for `reflect.DeepEqual`. Use `cmp.Diff` only if `go-cmp` is already a dependency.
- **Fakes:** small hand-written fakes against consumer-side interfaces beat mock frameworks, unless the project already uses one.
- **Fixtures:** golden and fixture files live in `testdata/`.
- **Behavior over implementation:** assert observable behavior and error cases, not internal state. Every bug fix gets a regression test that fails without the fix.
- **Running tests:** `go test ./...` is the required baseline and the required pre-commit command (see the `go-precommit` skill). For code that touches goroutines, channels or shared state, also run `go test -race ./...`; if `-race` is unavailable (e.g. no cgo), say so instead of silently dropping it. `-shuffle=on` helps surface order dependencies; `-count=1` bypasses the test cache; both are useful while debugging flaky tests.

For per-testfile/per-issue test matrix documents in `docs/tests/` use the `test-matrix` skill; for the mandatory pre-commit command sequence use the `go-precommit` skill.
