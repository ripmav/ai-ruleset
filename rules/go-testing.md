---
paths:
  - "**/*_test.go"
---
# Go testing

Follow the project's existing test style and assertion library first. Where the project has no strong convention, use the following.

- **Table-driven tests** with `t.Run(tc.name, ...)`. Call `t.Parallel()` in subtests when they share no mutable state. Loop variables are per-iteration since Go 1.22: no `tc := tc`.
- **Test helpers** call `t.Helper()`. Use `t.TempDir()`, `t.Setenv()` and `t.Cleanup()` instead of manual setup/teardown.
- **Context:** use `t.Context()` (Go 1.24+) instead of `context.Background()`.
- **Time and concurrency:** use `testing/synctest` (Go 1.25+) instead of real `time.Sleep` calls or flaky timeouts. From Go 1.27 there is `synctest.Sleep`, and `httptest.NewTestServer` gives an in-memory network that works with synctest.
- **Benchmarks:** `for b.Loop() { ... }` (Go 1.24+) instead of `for i := 0; i < b.N; i++`.
- **Fuzzing:** add `FuzzXxx(f *testing.F)` for parsers, decoders and anything that takes untrusted input.
- **Comparisons:** `slices.Equal`, `maps.Equal`, `errors.Is`, `errors.As` before reaching for `reflect.DeepEqual`. Use `cmp.Diff` only if `go-cmp` is already a dependency.
- **Fakes:** small hand-written fakes against consumer-side interfaces beat mock frameworks, unless the project already uses one.
- **Fixtures:** golden and fixture files live in `testdata/`.
- **Behavior over implementation:** assert observable behavior and error cases, not internal state. Every bug fix gets a regression test that fails without the fix.
- The required pre-commit command is `go test ./...` (see `go-project-guidelines.md`). For concurrent code also run with `-race`; `-shuffle=on` and `-count=1` are useful while debugging flaky tests.
