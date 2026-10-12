---
paths:
  - "**/*.go"
  - "**/go.mod"
  - "**/go.work"
---
# Go tooling

The mandatory pre-commit checklist (`go fix`, `gofmt`, `go vet`, `golangci-lint`, `govulncheck`, `go test`) and the "always latest Go / golangci-lint" rules live in `go-project-guidelines.md`. This file covers the rest.

## Testing extras
- `go test ./...` is the required baseline. For code that touches goroutines, channels or shared state, also run `go test -race ./...`; if `-race` is unavailable (e.g. no cgo), say so instead of silently dropping it.
- `-shuffle=on` helps surface order dependencies; `-count=1` bypasses the test cache.

## Modernizing
- `go fix ./...` runs before every commit, so mechanical modernization is continuous. Preview with `go fix -diff ./...` if you want to inspect the changes first. The modernizers respect the `go` directive, but always review the resulting diff.
- After bumping the Go version: `go mod tidy`, run the full pre-commit checklist, and mention the bump in your summary.

## Modules and dependencies
- After changing imports or dependencies: `go mod tidy`. Never hand-edit `go.sum`.
- Check updates with `go list -m -u all`; upgrade deliberately (`go get pkg@version`), not blanket `-u ./...` without being asked.
- Developer tools (linters, generators) go in `tool` directives: `go get -tool <pkg>`, run with `go tool <name>`. No `tools.go` files.

## Performance work
- Measure first: benchmark with `for b.Loop() { ... }`, compare runs with `benchstat`, profile with `go tool pprof`. No micro-optimizations without a benchmark that shows the problem.
- Use PGO (`default.pgo`) only with a profile from a representative production workload.
- Suspected goroutine leaks: use the `goroutineleak` pprof profile.

## Builds
- Static binaries: `CGO_ENABLED=0 go build -trimpath`. Only enable cgo when a dependency really needs it.
