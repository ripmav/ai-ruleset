---
paths:
  - "**/*.go"
---
# Go architecture and code quality

Extends the design defaults in `go-project-guidelines.md`. Existing project conventions win over anything here.

## Architecture
- Prefer Clean / Hexagonal Architecture: business logic in its own package(s), separated from HTTP handlers, database access and external services. The domain does not import transport or storage packages; adapters depend on the domain, never the reverse.
- Package by domain or feature (`internal/orders`, `internal/billing`), not by technical layer (`models`, `controllers`, `utils`).
- Ports are small interfaces defined by the consumer (the domain); adapters (`internal/postgres`, `internal/httpapi`, `internal/mailer`) implement them.
- Scale to the size of the problem. A small service or CLI can be a flat set of a few packages. Do not add layers, interfaces or abstractions speculatively: an interface is justified at a boundary you need to fake or swap, not for every struct.
- Use Option-Pattern for constructors of structs with many optional fields or more then 3 dependencies.

## Dependency injection
- Constructor injection: dependencies are parameters of `NewX(...)` and stored in struct fields. Wire everything by hand in one composition root (`main` or `internal/app`).
- No package-level singletons or `sync.Once` "get instance" helpers. Acceptable package-level values: constants, sentinel errors, compiled regexps, `//go:embed` data.
- Do not introduce `google/wire` (archived and unmaintained since August 2025). If a project already uses it, keep it consistent and don't extend its use without asking.

## Errors
- Use the standard `errors` package and `fmt.Errorf("...: %w", err)`. Do not add `github.com/pkg/errors` (archived).
- Translate errors at layer boundaries: driver error (`sql.ErrNoRows`) → domain error (`ErrNotFound`) → transport status (HTTP 404). Callers match with `errors.Is` / `errors.As`.
- Handle an error or return it, not both; log it once, at the boundary that handles it.
- No `panic()` in production paths. The only exceptions are programmer errors at startup (`Must*` helpers) and a recover middleware at process/handler boundaries.

## Context
- `context.Context` is the first parameter of anything that does I/O, blocks or spawns work, and is never stored in a struct.
- Set timeouts at the edges (`context.WithTimeout` for outbound calls, explicit server and client timeouts) and always `defer cancel()`.

## Logging
- Use `log/slog` (structured, leveled). Create the logger in the composition root and inject it, or accept a `*slog.Logger` in constructors; prefer the `...Context` methods so request-scoped attributes survive.
- JSON handler in production, text handler for local development.
- Do not add `zap` / `zerolog` / `logrus` to new code; if the project already uses one, stay consistent.
- Never log secrets, tokens or full request bodies.

## Generics
- Use generics where they remove real duplication or add type safety: typed sets, caches, LRUs, pipelines, small helpers.
- Do not wrap the built-ins in custom `Slice[T]` / `Map[K, V]` types. Use `[]T`, `map[K]V` with the `slices` and `maps` packages.
- Prefer a concrete type or a small interface when there is only one use case.

## Configuration
- Read configuration from environment variables once, in `main`, into a typed `Config` struct; validate it there (fail fast with a clear error) and pass it down explicitly. No scattered `os.Getenv` calls.
- Prefer to use `github.com/alecthomas/kong` for configuration and CLI flags.
- `.env` files are for local development only: git-ignored, with a committed `.env.example` that has no real values.
- Production secrets come from a secret manager or the orchestrator (environment/mounted files), never from the repo, the image or logs.
