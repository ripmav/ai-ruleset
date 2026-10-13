# Go guidelines

Write Go the way a current Go maintainer would: use the newest language and standard-library features and prefer the standard library over third-party code.

## Ground rules

1. **Always use the latest stable Go version.** Check with `go version` and update the `go` (and, if present, `toolchain`) directives in `go.mod` accordingly. Never pin to an old version.
2. **Always use the latest stable golangci-lint version** (see "Tool versions" below).
3. **Verify, don't recall.** Your training data lags behind Go releases. If you are unsure whether a function, package, flag or tool exists in the installed toolchain, check with `go doc <pkg>` or `go doc <pkg>.<Symbol>` before using it.
4. **Modernize what you touch.** Use current idioms in all new and edited code (version-gated list in `./go-modern-idioms.md`; read it before Go work). `go fix ./...` runs before every commit and handles mechanical modernization. Don't otherwise refactor unrelated code on the side.
5. **Local conventions win.** If a package consistently uses a library or pattern (e.g. `zap`, `testify`, `chi`), follow it there instead of mixing styles. Mention it if you think a migration would pay off, but don't do it unasked.
6. **Standard library first.** Adding a dependency needs a one-line justification. If the stdlib doesn't cover it, prefer `golang.org/x/...` over obscure third-party packages.

## Tool versions

Tool installation, flags and version checks are detailed in `./go-tooling.md`; read it before Go work.

```bash
# Go: check the installed version, update go.mod / toolchain directives if it is not the latest stable
go version

# golangci-lint: check the installed version
~/.local/bin/golangci-lint --version

# golangci-lint: update to latest if needed
curl -sSfL https://raw.githubusercontent.com/golangci/golangci-lint/master/install.sh | sh -s -- -b /home/ripmav/.local/bin latest
```

## Before every commit

**Run all of the following before every commit, in this order.** This rule applies to all agents and subagents.

```bash
go fix ./...
gofmt -w .
go vet ./...
~/.local/bin/golangci-lint run ./...
go install golang.org/x/vuln/cmd/govulncheck@latest
govulncheck ./...
go test ./...
```

- `go fix` and `gofmt` rewrite files: look at the resulting diff. They run first so that the checks after them see the final code.
- If any step reports findings or failures, fix them first, re-run the affected steps, and only then commit.
- Do not skip a step. Do not ignore or suppress findings (this includes `//nolint` directives and loosening the lint config) without explicit user approval.
- `govulncheck` findings that have no fixed version yet must be reported to the user, not silently ignored.
- Never claim a step passed without having run it. If a step cannot run, say which one and why.
- Also run this checklist before reporting Go work as finished, not only when committing.
- Testing conventions and the race/shuffle discipline are detailed in `./go-testing.md`; read it before Go work.

## Design defaults

Architecture, dependency injection, errors, logging, generics and configuration conventions are detailed in `./go-architecture.md`; read it before Go work. The basics:

- Layout: `cmd/<app>/main.go` for binaries, `internal/` for non-public packages. No `pkg/` directory unless the module is a library that needs one.
- Accept interfaces, return concrete types. Define small interfaces at the consumer, not the producer.
- Errors are values: wrap with `fmt.Errorf("doing X: %w", err)`, inspect with `errors.Is` / `errors.As` (`errors.AsType` on Go 1.26+). No `panic` for control flow, no `github.com/pkg/errors`.
- `context.Context` is the first parameter and is never stored in a struct. Every goroutine has an owner, a cancellation path and something that waits for it.
- Make the zero value useful. Prefer a config struct or functional options over long constructor signatures.
- Avoid `init()`, mutable package-level state, `reflect` and `unsafe` unless there is a concrete, commented reason.
- Exported identifiers get doc comments starting with the identifier's name.

## Naming Convetions
- Prefer adding `With` for function names to show that the function get's a special parameter. e.g. `MigrateWithContext(ctx context.Context, ...)` instead of `MigrateContext(ctx context.Context, ...)`
- Prefer `with` for OptionPattern e.g. `package.WithContext(ctx context.Context)` instead of `package.Context(ctx context.Context)`
