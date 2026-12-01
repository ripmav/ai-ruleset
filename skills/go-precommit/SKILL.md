---
name: go-precommit
description: Mandatory Go pre-commit checklist and toolchain upkeep. Use before every commit of Go work and before reporting Go work as finished; when bumping the Go version (go.mod `go`/`toolchain` directive, golang Docker image), updating golangci-lint, running govulncheck, go vet, gofmt or go fix, `go mod tidy`, or updating Go module dependencies; also for performance profiling (benchstat, pprof, PGO, goroutine leaks) and static `go build` flags.
---

# Go pre-commit

## Tool versions

Tool installation and version checks are the commands below; the remaining Go tooling is detailed in `references/tooling.md`, read it before Go work.

```bash
# Go: check the installed version, update go.mod / toolchain directives if it is not the latest stable
go version

# golangci-lint: check the installed version
~/.local/bin/golangci-lint --version

# golangci-lint: update to latest if needed
curl -sSfL https://raw.githubusercontent.com/golangci/golangci-lint/master/install.sh | sh -s -- -b ~/.local/bin latest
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
- Testing conventions and the race/shuffle discipline are detailed in the `go-testing` skill; read it before Go work.

## Bumping the Go version

- When the Go version in `go.mod` is bumped, bump all other involved parts with it in the same change — most importantly the `golang:X` build image in the Dockerfile (including its digest pin): the official golang images set `GOTOOLCHAIN=local`, so they never auto-download a newer toolchain. CI runs and local builds via `go-version-file` / `GOTOOLCHAIN=auto` pick up the version from `go.mod` automatically and need no change.
- After bumping the Go version: `go mod tidy`, run the full pre-commit checklist, and mention the bump in your summary.
- For building and testing the Docker image, use the `docker-images` skill.

## References

Read `references/tooling.md` before Go work; it covers:

- modernizing code (`go fix -diff`, the modernizer list, `//go:fix inline`, the `stdversion` check and the `go` directive)
- `go mod init`, the `ignore` directive, changing imports or dependencies, `go mod tidy`, checking or upgrading module versions, developer tools (`tool` directives)
- performance work (benchmarks, `benchstat`, `pprof`, PGO, goroutine leaks, flight recorder)
- builds (static binaries, cgo)
