# Go tooling

The mandatory pre-commit checklist (`go fix`, `gofmt`, `go vet`, `golangci-lint`, `govulncheck`, `go test`), the tool version commands and the Go version bump procedure live in SKILL.md; the "always latest Go / golangci-lint" rules live in the `go-guidelines` skill. This file covers the rest.

## Modernizing
- `go fix ./...` runs before every commit, so mechanical modernization is continuous. Preview with `go fix -diff ./...` if you want to inspect the changes first. The modernizers respect the `go` directive, but always review the resulting diff.
- `go tool fix help` lists the modernizers (e.g. `any`, `rangeint`, `minmax`, `newexpr`, `errorsastype`, `waitgroupgo`, `stringscut`, `slicesbackward`, `atomictypes`, `embedlit`, `testingcontext`). All run by default; `-NAME` selects one, `-NAME=false` disables one.
- To retire an API in your own code, mark the old function with a `//go:fix inline` directive (its body calls the replacement); `go fix` then inlines all callers.
- `go test` also runs the vet `stdversion` check (Go 1.27): it reports standard-library symbols newer than the file's `go` version. Bump the `go` directive instead of avoiding the symbol.

## Modules and dependencies
- `go mod init` writes the previous major (`go 1.(N-1).0`) since Go 1.26: bump the `go` directive to the latest stable right after `init`.
- After changing imports or dependencies: `go mod tidy`. Never hand-edit `go.sum`.
- Exclude non-Go directories (e.g. `node_modules`) from `./...` with the `go.mod` `ignore` directive (Go 1.25).
- Check updates with `go list -m -u all`; upgrade deliberately (`go get pkg@version`), not blanket `-u ./...` without being asked.
- Developer tools (linters, generators) go in `tool` directives: `go get -tool <pkg>`, run with `go tool <name>`. No `tools.go` files.

## Performance work
- Measure first: benchmark with `for b.Loop() { ... }`, compare runs with `benchstat`, profile with `go tool pprof`. No micro-optimizations without a benchmark that shows the problem.
- Use PGO (`default.pgo`) only with a profile from a representative production workload.
- Suspected goroutine leaks: use the `goroutineleak` pprof profile.
- Rare latency spikes: keep a `runtime/trace.FlightRecorder` running and write it out when the spike happens. `go tool trace -http=:port` listens on localhost only since Go 1.27.

## Builds
- Static binaries: `CGO_ENABLED=0 go build -trimpath`. Only enable cgo when a dependency really needs it.
