# Modern Go idioms

Projects should be on the latest stable Go (see the `go-precommit` skill), so all sections normally apply. The headings tell you when a feature arrived: if a module still declares an older `go` directive, bump it as described in the `go-precommit` skill before using newer features. Latest release at the time of writing: Go 1.27.4 (November 2026); only the two newest major releases (1.26, 1.27) get security fixes. Confirm anything you are unsure about with `go doc` (Go 1.27+: `go doc pkg@version`, `go doc -ex` for examples). The classic style rules from Effective Go are in `effective-go.md`; where they disagree, this file wins.

## Go 1.18 – 1.20
- `atomic.Int64`, `atomic.Bool`, `atomic.Pointer[T]` instead of `atomic.AddInt64(&x, 1)` on plain fields.
- `strings.Cut`, `CutPrefix`, `CutSuffix` (and the `bytes` versions) instead of `Index` plus slicing.
- `errors.Join`, multiple `%w` in one `fmt.Errorf`, `context.WithCancelCause`.

## Go 1.21
- `slices`, `maps`, `cmp` instead of `sort.*` and hand-written loops: `slices.Sort`, `slices.SortFunc(s, func(a, b T) int { return cmp.Compare(a.X, b.X) })`, `slices.Contains`, `slices.Index`, `slices.Reverse`, `slices.Clone`, `maps.Clone`, `maps.Copy`.
- Builtins `min`, `max`, `clear` instead of helper functions.
- `log/slog` for structured logging in new code.
- `sync.OnceFunc`, `OnceValue`, `OnceValues` instead of `sync.Once` plus captured variables.
- `context.AfterFunc`, `context.WithoutCancel`.

## Go 1.22
- `for i := range n` instead of `for i := 0; i < n; i++`.
- Loop variables are per-iteration: delete `i := i` copies.
- `cmp.Or(a, b, "default")` for first-non-zero defaults.
- `reflect.TypeFor[T]()` instead of `reflect.TypeOf((*T)(nil)).Elem()`.
- `http.ServeMux` supports methods and wildcards: `mux.HandleFunc("GET /items/{id}", h)` with `r.PathValue("id")`. Prefer it over a router dependency for straightforward routing.
- `math/rand/v2` instead of `math/rand` (no `rand.Seed`).

## Go 1.23
- Iterators: `iter.Seq[V]` / `iter.Seq2[K, V]` and range-over-func. Return an iterator when results are lazy, large or streamed; keep a plain slice when that is simpler.
- `slices.Collect`, `slices.Sorted(maps.Keys(m))`, `slices.Values`, `maps.All`, `slices.Chunk`, `slices.Backward` (instead of a backward index loop).
- Timer and ticker channels are unbuffered: no drain dance before `Reset`/`Stop`.

## Go 1.24
- Generic type aliases.
- `omitzero` JSON tag option (works for `time.Time` and structs) instead of `omitempty` when zero-value semantics is what you mean.
- `os.Root` (`os.OpenRoot`) for file access confined to a directory (path-traversal safe).
- `strings.SplitSeq`, `FieldsSeq`, `Lines` (and `bytes` versions) instead of `Split`/`Fields` when you only iterate.
- `runtime.AddCleanup` instead of `runtime.SetFinalizer`; `weak.Pointer[T]` for weak references.
- Tool dependencies via the `tool` directive in `go.mod` (`go get -tool <pkg>`, `go tool <name>`), not a `tools.go` blank-import file.

## Go 1.25
- `wg.Go(func() { ... })` instead of `wg.Add(1)` plus `go func() { defer wg.Done(); ... }()`.
- `testing/synctest` for deterministic tests of time and concurrency.
- GOMAXPROCS respects container CPU limits: no `automaxprocs` dependency.
- `http.CrossOriginProtection` for CSRF protection of browser-facing handlers.
- `os.Root` covers whole-file and tree operations (`ReadFile`, `WriteFile`, `MkdirAll`, `RemoveAll`, `Rename`, ...): keep confined file access entirely on the root.
- `net.JoinHostPort(host, port)` instead of `fmt.Sprintf("%s:%d", ...)` for dial addresses (vet `hostport` reports it).
- `reflect.TypeAssert[T](v)` instead of `v.Interface().(T)`; `slog.GroupAttrs` to build a group from `[]slog.Attr`.
- `runtime/trace.FlightRecorder` to capture the last seconds of trace on demand (e.g. after a slow request).
- `go.mod` `ignore` directive to exclude directories (e.g. `node_modules`) from `./...`.
- Always check `err` before using the other results: a compiler bug that delayed nil-pointer panics is fixed, so code that used a result first now panics.

## Go 1.26
- `new(expr)`: `new(42)`, `new("x")`, `new(time.Now())` instead of a `ptr[T]` helper or a temporary variable.
- `errors.AsType[*MyErr](err)` instead of `var e *MyErr; errors.As(err, &e)`.
- Generic types may refer to themselves in their own type constraints.
- `slog.NewMultiHandler(h1, h2)` instead of a hand-written tee handler.
- `bytes.Buffer.Peek(n)`; `netip.Prefix.Compare` for sorting prefixes; `net.Dialer.DialTCP` / `DialUDP` / `DialIP` / `DialUnix` with a context and `netip.AddrPort`.
- `reflect` iterators: `Type.Fields()`, `Type.Methods()`, `Value.Fields()`, `Value.Methods()` instead of `NumField`/`Field(i)` loops.
- `signal.NotifyContext` cancels with a cause: `context.Cause(ctx)` names the signal.
- `//go:fix inline` on a deprecated wrapper so that `go fix` inlines its callers to the replacement.
- Crypto functions ignore their `rand io.Reader` parameter and always use a secure source. Do not build a custom reader for them; for deterministic tests use `testing/cryptotest.SetGlobalRandom(t, seed)`.

## Go 1.27
- Generic methods: a method may declare its own type parameters, e.g. `func (s *Store) Get[T any](key string) (T, error)`. Not allowed on interface methods, and they cannot satisfy interfaces. Use them for type-bound helpers instead of package-level generic functions that take the receiver as first argument.
- Struct literal keys may be any valid field selector, so promoted fields can be set directly in composite literals.
- Function type inference now applies whenever a generic function is assigned to or converted to a matching function type; drop redundant explicit instantiations.
- `encoding/json/v2` and `encoding/json/jsontext` (stricter defaults: invalid UTF-8 and duplicate object names are rejected). Prefer v2 for new packages; stay consistent within a package instead of mixing v1 and v2. `encoding/json` v1 stays supported.
- Standard-library `uuid` package (`uuid.New()`, `uuid.NewV7()` for time-ordered IDs) instead of a third-party UUID package in new code.
- `(*rand.Rand).N` generic method (`math/rand/v2`), matching the top-level `rand.N`.
- `crypto/mldsa` for post-quantum signatures (FIPS 204).
- `database/sql.ConvertAssign` in custom scanners/drivers instead of copying the conversion logic.
- `strings.CutLast` / `bytes.CutLast` instead of `LastIndex` plus slicing; `url.URL.Clone` / `url.Values.Clone` instead of manual copies.
- `goroutineleak` pprof profile (`/debug/pprof/goroutineleak`) for hunting leaked goroutines.
- `httptest.NewTestServer` for an in-memory fake network, the intended way to test HTTP clients under `testing/synctest`.

## Legacy: replace when you touch the line
- `interface{}` → `any`
- `io/ioutil` → `os.ReadFile`, `os.WriteFile`, `os.MkdirTemp`, `io.ReadAll`, `io.Discard`
- `sort.Slice`, `sort.Ints`, `sort.Strings` → `slices.SortFunc`, `slices.Sort`
- `time.Now().Sub(t)` → `time.Since(t)`; `t.Sub(time.Now())` → `time.Until(t)`
- Manual copy or append-clone loops → `copy`, `slices.Clone`, `maps.Clone`
- `strings.Title` (deprecated) → `golang.org/x/text/cases`
- `http.ListenAndServe` / `http.DefaultClient` without timeouts → explicit `http.Server{ReadHeaderTimeout: ...}` and `http.Client{Timeout: ...}`
- `log.Fatal` / `os.Exit` outside `main`
- `err == io.EOF`, `err.(*os.PathError)` → `errors.Is(err, io.EOF)`, `errors.AsType[*os.PathError](err)`
- `reflect.TypeOf((*T)(nil)).Elem()` → `reflect.TypeFor[T]()`
- `httputil.ReverseProxy.Director` (deprecated 1.26) → `Rewrite`
- `rsa.EncryptPKCS1v15` / `DecryptPKCS1v15` (deprecated 1.26) → `rsa.EncryptOAEP` / `DecryptOAEP`
- `tls.Config.Rand` (deprecated 1.27) → `testing/cryptotest.SetGlobalRandom` in tests
- `go/parser.ParseDir` (deprecated 1.25) → `golang.org/x/tools/go/packages`
