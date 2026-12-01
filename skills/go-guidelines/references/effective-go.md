# Go style: Effective Go and its successors

[Effective Go](https://go.dev/doc/effective_go) dates from 2009 and is frozen ([golang/go#28782](https://go.dev/issue/28782)): it does not cover generics, modules or newer libraries. This file condenses it together with the guides that took its place:

- Official Go sources: [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) (the supplement to Effective Go) and [Go Doc Comments](https://go.dev/doc/comment).
- Widely used style guides: the [Google Go Style Guide](https://google.github.io/styleguide/go/) (guide, decisions, best practices), the [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) and Dave Cheney's [Practical Go](https://dave.cheney.net/practical-go/presentations/qcon-china.html).

**Precedence:**
1. Local project conventions.
2. `modern-idioms.md` and `architecture.md`.
3. This file.

Rules that only make sense inside Google or Uber are left out: Google's `log`/`flag` packages, Bazel, the `_` prefix for globals, `go.uber.org/atomic`. The last section lists what is outdated.

**Principles, in priority order** (Google): clarity, simplicity, concision, maintainability, consistency. Code is read far more often than written; optimize for the reader.

## Formatting
- `gofmt` (or `goimports`) decides the layout. If its output looks wrong, restructure the code; don't fight the formatter.
- There is no fixed line length. Break lines by meaning, not by column. Never break a function signature or an `if`/`for`/`switch` header. Extract local variables instead.
- Don't split long string literals such as URLs.
- Put the variable on the left of a comparison: `if result == "foo"`.

## Names
- Use MixedCaps / mixedCaps, never underscores. An unexported constant is `maxLength`, not `MAX_LENGTH` or `kMaxLength`.
- Underscores are fine only in `Test`/`Benchmark`/`Example` function names, in generated code and in file names.
- Initialisms keep one case: `URL`/`url`, `ID`, `HTTPServer`, `appID`, `xmlHTTPRequest`. Never `Url` or `Id`.
- **Packages:** short, lowercase, one word, no underscores, matching the directory.
  - Name a package for what it *provides*. Avoid `util`, `common`, `helpers`, `base`, `misc`, `model`, `types`, `interfaces`. Move a helper into the package that uses it instead.
  - Avoid package names that clash with common local variables (`count`, `url`).
- **No stutter:** the package name is part of every reference. Write `widget.New`, not `widget.NewWidget`; `chubby.File`, not `chubby.ChubbyFile`; `db.Load`, not `db.LoadFromDatabase`.
- **Getters** have no `Get` prefix: `Owner()` and `SetOwner()`. Use `Compute`/`Fetch` when the call is expensive or remote.
- **Functions:** a function that returns something gets a noun name; a function that does something gets a verb. Don't repeat parameter, result or receiver types in the name. Add a type suffix only to tell variants apart (`ParseInt64`).
- **Interfaces:** one-method interfaces are named after the method with `-er` added (`Reader`, `Notifier`). Use the canonical names `Read`, `Write`, `Close`, `String` only with the canonical signature and meaning: `String()`, not `ToString()`.
- **Receivers:** one or two letters abbreviating the type (`c` for `Client`), the same in every method of the type. Never `this`, `self` or `me`.
- **Variables:** name length grows with scope.
  - Use `i`, `r`, `w`, `n`, `k`, `v` for a few lines.
  - Use descriptive names for package-level and long-lived values.
  - Don't put the type in the name: `users`, not `userSlice` or `usersMap`; `count`, not `numUsers`. A type suffix is fine only when two forms of the same value coexist (`ageStr` and `age`).
  - Don't shadow packages (`url`, `context`) or builtins (`error`, `string`, `len`, `new`) in anything but tiny scopes.
- **Constants** are named for their role, not their value.
- **Test doubles** go in a `<pkg>test` package (`creditcardtest`) and are named for their behavior (`AlwaysCharges`), not `StubCreditCardService`.

## Comments and documentation
- Every exported name has a doc comment, and so do non-trivial unexported types and functions.
  - Write full sentences that start with the declared name and end with a period: `// Encode writes the JSON encoding of req to w.`
  - Exception: methods that only implement an interface need none. Don't write `// Read implements io.Reader.`
- **Package comment:** exactly one per package, directly above the `package` clause, starting with `// Package foo ...`. Put a long one in `doc.go`.
- **Commands:** the package comment starts with the program name and describes the program's behavior (`// Gofmt formats Go programs.`).
- **What a doc comment says:**
  - Functions: what the function returns or does, not how. Boolean functions use "reports whether" (without "or not").
  - Document special cases, cleanup obligations (`Close`, `Stop`, reading `resp.Body`), non-obvious `context` behavior, and the errors and sentinels callers can match on.
  - Types: say what an instance represents and whether its zero value is usable ("The zero value for Buffer is an empty buffer ready to use."). Document every exported field, including optional fields and their defaults.
- **Concurrency:** top-level functions are assumed safe for concurrent use. A type's methods are assumed to be for one goroutine at a time; state stronger guarantees explicitly.
- **Doc comment syntax** (gofmt normalizes it):
  - Blank line between paragraphs.
  - `# Heading` lines.
  - `[Name]`, `[pkg.Name]` and `[*bytes.Buffer]` doc links; `[Text]: URL` link definitions.
  - Lists with `-` and `1.`; nested lists are not supported.
  - An indented span is a code block, so never indent wrapped prose.
- **Deprecation:** a paragraph starting with `Deprecated:` gives the reason and the replacement. Tools and pkg.go.dev act on it. Combine it with `//go:fix inline` (see `modern-idioms.md`).
- **Notes:** `// TODO(username): ...`. Use an issue for real debt.
- Body comments explain *why*, not *what*. If a variable needs a comment to explain its purpose, rename it. If a block needs one, extract a function.
- Runnable `Example` functions go in `_test.go` files. Add at least one for every new package.

## Imports
- Group imports with blank lines between the groups: standard library first, then everything else (`goimports` does this).
- Rename an import only on a collision, renaming the most local or project-specific one. Keep the same alias across the project.
- No `import .` (the only exception is a test that cannot live in the package because of an import cycle).
- Blank imports (`import _ "pkg"`) only in `main` or tests, with a comment explaining why. Exception: `embed` with `//go:embed`.

## Control flow
- **Indent error flow:** handle the error or special case first and return; the normal path continues unindented. No `else` after a `return`, `break`, `continue` or `goto`.
- Use the `if` init statement (`if err := f(); err != nil`) only when the variable isn't needed afterwards. Otherwise declare it on its own line.
- A tagless `switch` replaces an `if`/`else if` chain. Write no redundant `break` in a case. A plain `break` inside a `for` only leaves the `switch`; use a labeled `break` to leave the loop.
- Type switch: `switch v := v.(type)`. Type assertions use comma-ok (`t, ok := i.(T)`), because a failed single-value assertion panics.
- `range` over a string yields runes; invalid UTF-8 yields `U+FFFD`.
- Instead of an `if`/`else` that assigns in both branches, assign the default and override it in one `if`.

## Functions and APIs
- Return multiple values with `error` last. When `err != nil`, every other result is unspecified: check `err` before using them.
- Exported functions return the `error` interface, never a concrete error type, because a nil `*MyErr` is a non-nil `error`.
- **No in-band errors:** don't signal failure with `-1`, `""` or `nil`. Add an `ok bool` or an `error` as the last result: `func Lookup(key string) (value string, ok bool)`.
- **Named results:** use them only when the types alone are unclear (two results of the same type, a `cancel` func) or a deferred closure must modify them. Don't name results just to save a `var` or to use naked returns. Use naked returns only in functions a few lines long.
- **Pass values:** don't pass pointers to save bytes. Never use `*string` or `*io.Reader` (a pointer to an interface) for that.
- **Keep argument lists short:**
  - Several adjacent parameters of the same type invite mistakes; group them in a struct.
  - Use an option struct as the last argument, or functional options when most callers pass none. Never put a `context.Context` in an option struct.
  - Options take values (`FailFast(enabled bool)`), not presence (`EnableFailFast()`), and are applied in order, so the last one wins.
- **Bool parameters:** avoid naked `true`/`false` arguments. Use a named type or constants, or at least `/* name */` comments.
- Accept the narrowest interface the function needs (`io.Writer`, not `*os.File`).
- Don't add public API parameters that exist only for tests.
- **Prefer synchronous functions:** callers can add concurrency, but they can hardly remove it.
- **Must functions:** a `MustXxx` helper (like `regexp.MustCompile`) is only for package-level variables and startup.
- **defer:** put it right after acquiring the resource (`f.Close()`, `mu.Unlock()`). Deferred calls run in LIFO order, and their arguments (including the receiver) are evaluated when `defer` runs.

## Data and declarations
- `x := value` for explicit initialization. `var x T` for a zero value that is ready to use or an unmarshal target. `&T{...}` rather than `new(T)` for structs.
- Design types so their zero value is usable (`bytes.Buffer`, `sync.Mutex`). Declare a mutex as `var mu sync.Mutex` or a plain struct field. Never embed it: embedding exports `Lock` and `Unlock`.
- **Composite literals:**
  - Use field names for types from other packages, and whenever there are many fields.
  - Leave out zero fields unless the zero value is the point (common in test tables).
  - Use `var u User` rather than `User{}`.
- **Slices:**
  - Use `var s []T` (nil) rather than `s := []T{}`. Check emptiness with `len(s) == 0`, not `s == nil`.
  - APIs must not make callers distinguish nil from empty. The exception is JSON, where a nil slice encodes as `null` and an empty one as `[]`.
- **Maps:** initialize with `make` (with a size hint only when the size is known) or with a literal for fixed entries. Writing to a nil map panics; reading from one is fine.
- **Copy at boundaries:** clone a slice or map you receive and store, and one you return from internal state (`slices.Clone`, `maps.Clone`). Otherwise callers can mutate it or race on it.
- **Copying values:** don't copy a value whose methods are on `*T`. Don't copy structs that contain a `sync.Mutex`, a `bytes.Buffer` or similar; use pointer receivers and pass pointers.
- **Enums:**
  - Use a named type plus `iota`.
  - Start at `iota + 1` when the zero value must mean "unset"; start at `iota` when zero is the sensible default.
  - Give the type a `String()` method.
- **String building:**
  - `+` for a few strings.
  - `fmt.Sprintf` for formatting, `fmt.Fprintf` when writing to an `io.Writer`.
  - `strings.Builder` in loops.
  - `strconv` over `fmt` on hot paths.
  - Raw strings (`` ` ``) instead of escaped quotes.
- **Format strings:** use `%q` for strings in human-readable output, instead of `"%s"` wrapped in quotes. A format string defined outside the `Printf` call is a `const`, so `go vet` can check it. Printf-style wrappers end in `f`.
- **Time:** `time.Time` for instants and `time.Duration` for periods (`10*time.Second`, not a bare `10`). Where a boundary needs plain numbers, put the unit in the name (`timeoutMillis`). Use RFC 3339 for timestamp strings.
- **String methods:** `String()` must not format its own receiver with `%v`, because that recurses forever. Convert first: `fmt.Sprint(int(t))`.
- Always assign the result of `append`.
- Add explicit field tags to every struct that is marshaled (`json:"name"`), so that renaming a field doesn't break the wire format.
- Type definitions (`type T1 T2`) are the default. Use aliases (`type T1 = T2`) only for migrations.

## Methods, interfaces and embedding
- **Receiver type:**
  - Use a pointer receiver when the method mutates the receiver, when the struct holds uncopyable fields (mutex) or pointers to mutable data, or when it is large. If in doubt, use a pointer.
  - Value receivers suit maps, funcs, chans, slices that the method doesn't reslice, and small immutable value types (like `time.Time`).
  - Don't mix pointer and value receivers on one type.
- **Interfaces:**
  - The consumer defines the interface, with only the methods it calls. Producers return concrete types.
  - Don't define an interface before there is a real second use. Never define one on the producer side "for mocking", and don't wrap RPC clients in hand-made interfaces.
  - Keep interfaces small and document their contract.
- Compile-time check that a type implements an interface: `var _ http.Handler = (*Handler)(nil)`.
- Never use a pointer to an interface.
- Adapt a function to a one-method interface with a function type that has a method, like `http.HandlerFunc`.
- **Embedding:**
  - Embedding promotes methods, but the receiver stays the inner type.
  - Don't embed types in exported structs: it leaks the API and makes later changes breaking. Write delegating methods instead.
  - Where you do embed, embedded fields go first, followed by a blank line.
- **Generics:** use them only when there are real type parameters with more than one instantiation. Prefer generics over `any` plus type switches, and prefer a plain interface when the types already share methods. Don't build DSLs or error frameworks with them.

## Errors
- **Choosing a form:**

  | Caller must match? | Static message                                     | Dynamic message                              |
  |--------------------|----------------------------------------------------|----------------------------------------------|
  | No                 | `errors.New`                                       | `fmt.Errorf`                                 |
  | Yes                | exported `var ErrX = errors.New(...)`, `errors.Is` | custom `XxxError` type, `errors.As`/`AsType` |

- Name sentinels `ErrX` (exported) or `errX` (unexported), and error types `XxxError`. Exported error values and types are API: document and test them.
- **Error strings:** lowercase (unless they start with a name or acronym), no trailing punctuation. Prefix them with the origin when the error stands alone (`"image: unknown format"`).
- **Wrapping:**
  - Add context that the cause doesn't already contain: `fmt.Errorf("load config %q: %w", path, err)`.
  - No "failed to", "unable to" or "couldn't"; describe the action.
  - Put `%w` at the end. Exception: a sentinel that categorizes the error goes first: `fmt.Errorf("%w: bad header", ErrInvalid)`.
- `%w` vs `%v`: use `%w` when callers may match the cause and that is part of the contract. Use `%v` to hide implementation details, and at system boundaries (RPC, storage), where you translate the error into your own domain or status error.
- Match with `errors.Is` / `errors.As` / `errors.AsType`. Never match on `err.Error()` strings, and don't compare error strings in tests.
- **Never discard errors with `_`.** Handle each error once: either handle it (branch, degrade, translate) or return it, but don't log it and return it as well.
  - If ignoring one is truly safe (`bytes.Buffer.Write`), say why in a comment.
  - Error-level logs are for actionable events; never log secrets or PII.
- **Panics:**
  - Don't use `panic` for normal error handling. It is acceptable for programmer errors and API misuse (as `reflect` does), and in `Must*` helpers during initialization.
  - `recover` works only in a deferred function. Keep it inside the package: convert internal panics to errors at the API boundary (as `regexp.Compile` does), and re-panic on values you don't expect.
  - Don't recover just to avoid crashing.
- Call `os.Exit` / `log.Fatal` only in `main`, and only once. Put the program in `run() error` and let `main` exit on error. Elsewhere, return errors.

## Concurrency
- "Do not communicate by sharing memory; instead, share memory by communicating." Use a mutex when that is simpler, for example to guard a cache.
- **Goroutine lifetimes:**
  - Every goroutine has a clear exit and an owner that can stop it (`context`) and wait for it (`sync.WaitGroup.Go`, `errgroup`).
  - No fire-and-forget goroutines, and none started from `init()`. A type that starts goroutines offers `Close`/`Stop`/`Shutdown`, which stops them and waits.
  - Blocked goroutines are never garbage-collected, and a send on a closed channel panics.
- Only the test goroutine may call `t.Fatal`/`t.FailNow`. Other goroutines use `t.Error` and return.
- **Channels:**
  - A channel is unbuffered or has size one. Any other size needs a reason: who chooses it, and what happens when the channel is full.
  - Declare channel direction in parameters (`<-chan T`, `chan<- T`).
- A buffered channel works as a semaphore, a fixed pool of workers bounds concurrency, and a channel of reply channels gives each request its own response path.
- **Context:**
  - `ctx context.Context` is the first parameter. It is never stored in a struct, and there are no custom context types.
  - `context.Background()` only in `main`, in `init` and at the top of tests (prefer `t.Context()`).
  - HTTP handlers use `r.Context()`.
  - A function that takes a `ctx` usually returns an `error`.
- **Randomness for keys and tokens:** always `crypto/rand` (`rand.Text()`, `rand.Read`), never `math/rand`.
- Concurrency is a way to structure a program; parallelism is a property of how it runs. Measure before adding goroutines for speed.

## Global state
- **No mutable package-level state:** inject dependencies, including `now func() time.Time` for clocks. Libraries don't expose registries or variables that change behavior for all clients.
- Acceptable package-level values: constants, sentinel errors, compiled regexps, `//go:embed` data, and logically constant tables.
- **Avoid `init()`:** use a variable initializer (`var defaultFoo = newDefaultFoo()`). If `init()` is unavoidable, it is deterministic, does no I/O, and doesn't read the environment or depend on other `init`s.

## Tests (style; mechanics are in the `go-testing` skill)
- A failure message names the function, its input, what it got and what it wanted, in that order: `t.Errorf("Foo(%q) = %d, want %d", in, got, want)`. Use "got"/"want", not "actual"/"expected". For diffs, state the direction: `(-want +got)`.
- Use `t.Error` to keep going, and `t.Fatal` only when the following checks would be meaningless. Setup helpers call `t.Helper()` and `t.Fatal`.
- Don't build assertion helpers or assertion libraries; keep the comparison in the `Test` function. Compare whole structs, not field by field. Compare semantically, not on serialized output from packages you don't own (e.g. JSON bytes).
- **Table tests:**
  - Name each row (subtest names without `/`) and never identify rows by index.
  - Keep the loop body free of conditional logic and of behavior-switch fields like `shouldCallX`; split complex cases into separate tests.
- Test as a user would, through the public API and with real implementations where possible. Use `package foo_test` for black-box tests and examples.

## Outdated parts of the source guides
- **Effective Go:** `interface{}` → `any`. Generics and the `slices`/`maps`/`cmp` packages replace hand-written `Append`/`Compare`/`sort.Interface` helpers. Manual min/max → the `min`/`max` builtins. Three-clause counting loops → `for i := range n`.
- **Loop variables** are per-iteration since Go 1.22: drop `tt := tt` and loop-variable copies before goroutines (the Uber guide and Effective Go still show them).
- **Errors:** `err == io.EOF` and `err.(*os.PathError)` → `errors.Is` / `errors.AsType`. `github.com/pkg/errors` (Practical Go) → `fmt.Errorf` with `%w`.
- **Atomics:** `go.uber.org/atomic` (Uber) → the `sync/atomic` types `atomic.Bool`, `atomic.Int64` and `atomic.Pointer[T]`.
- **Hand-written copy loops** → `slices.Clone` / `maps.Clone`.
- **Goroutine helpers:** `heptio/workgroup` (Practical Go) → `sync.WaitGroup.Go` or `errgroup`. `ioutil` → `os` / `io`.
- **`init()`** that panics on a bad environment (Effective Go) → read config in `main` and fail with an error (see `architecture.md`).
- **Goroutine leaks:** Uber recommends `go.uber.org/goleak`. Prefer `testing/synctest` and the `goroutineleak` profile first (see `modern-idioms.md`).
