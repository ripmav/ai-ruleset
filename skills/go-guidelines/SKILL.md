---
name: go-guidelines
description: Core Go coding conventions - the newest language and standard-library features, standard library first, verify with go doc, local conventions win, design defaults (layout, interfaces, errors, context, zero values), naming conventions, plus references for architecture, dependency injection, logging, generics, configuration, version-gated modern Go idioms and the Go style rules from Effective Go, Go Code Review Comments and the Google/Uber style guides (naming, doc comments, imports, error wrapping, receivers, interfaces, goroutine lifetimes, panics). Use when writing, editing, reviewing or designing Go code, choosing a library versus the standard library for a Go dependency, or deciding on error handling, logging, config, package layout, dependency injection or modern Go idioms by version. Test-specific conventions are in go-testing, the commit gate, tooling and Go version bumps in go-precommit.
---

# Go guidelines

Write Go the way a current Go maintainer would: use the newest language and standard-library features and prefer the standard library over third-party code.

## Ground rules

1. **Always use the latest stable Go version.** Check with `go version` and update the `go` (and, if present, `toolchain`) directives in `go.mod` accordingly. Never pin to an old version.
2. **Always use the latest stable golangci-lint version** (see the `go-precommit` skill).
3. **Verify, don't recall.** Your training data lags behind Go releases. If you are unsure whether a function, package, flag or tool exists in the installed toolchain, check with `go doc <pkg>` or `go doc <pkg>.<Symbol>` before using it (Go 1.27+: `go doc <pkg>@<version>` for a dependency version, `go doc -ex` for runnable examples).
4. **Modernize what you touch.** Use current idioms in all new and edited code (version-gated list in `references/modern-idioms.md`; read it before Go work). `go fix ./...` runs before every commit (see the `go-precommit` skill) and handles mechanical modernization. Don't otherwise refactor unrelated code on the side.
5. **Local conventions win.** If a package consistently uses a library or pattern (e.g. `zap`, `testify`, `chi`), follow it there instead of mixing styles. Mention it if you think a migration would pay off, but don't do it unasked.
6. **Standard library first.** Adding a dependency needs a one-line justification. If the stdlib doesn't cover it, prefer `golang.org/x/...` over obscure third-party packages.

## Design defaults

Architecture, dependency injection, errors, logging, generics and configuration conventions are detailed in `references/architecture.md`; read it before Go work. The basics:

- Layout: `cmd/<app>/main.go` for binaries, `internal/` for non-public packages. No `pkg/` directory unless the module is a library that needs one.
- Accept interfaces, return concrete types. Define small interfaces at the consumer, not the producer.
- Errors are values: wrap with `fmt.Errorf("doing X: %w", err)`, inspect with `errors.Is` / `errors.As` (`errors.AsType` on Go 1.26+). No `panic` for control flow, no `github.com/pkg/errors`.
- `context.Context` is the first parameter and is never stored in a struct. Every goroutine has an owner, a cancellation path and something that waits for it.
- Make the zero value useful. Prefer a config struct or functional options over long constructor signatures.
- Avoid `init()`, mutable package-level state, `reflect` and `unsafe` unless there is a concrete, commented reason.
- Exported identifiers get doc comments starting with the identifier's name.

## Naming Conventions

- Prefer adding `With` for function names to show that the function gets a special parameter. e.g. `MigrateWithContext(ctx context.Context, ...)` instead of `MigrateContext(ctx context.Context, ...)`
- Prefer `with` for OptionPattern e.g. `package.WithContext(ctx context.Context)` instead of `package.Context(ctx context.Context)`

## References

Read all of them before Go work.

- `references/architecture.md` - architecture and package layout, dependency injection, errors, context, logging, generics and configuration.
- `references/modern-idioms.md` - version-gated modern idioms (Go 1.18 - 1.27) and legacy constructs to replace.
- `references/effective-go.md` - style rules from Effective Go and its successors (Go Code Review Comments, Go Doc Comments, Google and Uber style guides, Practical Go): names, doc comments, imports, control flow, APIs, data, interfaces, errors, concurrency, global state, test failure messages, and which parts of those guides are outdated.
