# Effective Go: rules that still hold

Condensed from [Effective Go](https://go.dev/doc/effective_go). That document was written for Go's release in 2009 and does not cover generics, modules or newer libraries. Where it disagrees with `modern-idioms.md` or `architecture.md`, those files win. The last section lists the parts that are outdated.

## Formatting and comments
- `gofmt` decides the layout. If its output looks wrong, restructure the code; don't fight the formatter.
- Use `//` comments. A comment directly above a top-level declaration is its doc comment and starts with the declared name.

## Names
- Package names are short, lowercase, one word, no underscores or mixedCaps, and match the directory's base name.
- Don't stutter: `bufio.Reader`, not `bufio.BufReader`. Use `ring.New`, not `ring.NewRing`, when the package exports only one type.
- No `import .`.
- Getters have no `Get` prefix: field `owner`, getter `Owner()`, setter `SetOwner()`.
- One-method interfaces are named after the method with `-er` added: `Reader`, `Formatter`, `Notifier`.
- Use canonical method names (`Read`, `Write`, `Close`, `String`) only with the canonical signature and meaning. Write `String()`, not `ToString()`.
- Use MixedCaps / mixedCaps, never underscores. Prefer short names plus a good doc comment over long names.

## Control flow
- Use the `if` init statement: `if err := f(); err != nil { ... }`.
- Leave out `else` after a body that ends in `return`, `break`, `continue` or `goto`. The success path runs down the page; error cases return early.
- A tagless `switch` replaces an `if`/`else if` chain. Cases can be comma-separated lists. There is no implicit fallthrough.
- Leave an outer loop from inside a `switch`/`select` with a labeled `break`.
- Type switch: `switch v := v.(type)`. Reusing the name is idiomatic.
- `range` over a string yields runes. Invalid UTF-8 yields `U+FFFD`.

## Functions
- Return multiple values instead of in-band error codes or out-pointers, with `error` last.
- Named results document what is returned. Use bare `return` only in short functions.
- Put `defer` right after acquiring a resource (`f.Close()`, `mu.Unlock()`). Deferred calls run in LIFO order, and their arguments (including the receiver) are evaluated when `defer` runs, not when the function returns.

## Data
- Design types so their zero value is usable (`bytes.Buffer`, `sync.Mutex`). This carries over to structs that embed them.
- Use composite literals with field names: `&File{fd: fd, name: name}`. Returning the address of a local is fine.
- `make` is only for slices, maps and channels. It returns an initialized value, not a pointer. `new(T)` returns a zeroed `*T`. Since Go 1.26 it also accepts a value: `new(42)`.
- Prefer slices to arrays and to array pointers. `append` may reallocate, so always assign its result: `s = append(s, x...)`.
- Use comma-ok for maps, type assertions and channel receives: `v, ok := m[k]`. `delete` on a missing key is a no-op. Model a set as `map[T]struct{}` (or `map[T]bool` if that reads better).
- A `String()` method must not call `fmt.Sprint(t)` on its own receiver, because that recurses forever. Convert to the underlying type first: `fmt.Sprint(int(t))`.
- Forward variadic arguments with `args...`.
- Use `iota` for enumerated constants.

## Methods and interfaces
- Use a pointer receiver when the method mutates the receiver or the type is large. Keep one receiver kind per type.
- Return an interface from a constructor only when the implementation must stay hidden. The default is a concrete type (see `SKILL.md`).
- Compile-time interface check: `var _ io.Writer = (*MyWriter)(nil)`.
- Adapt a function to a one-method interface with a function type that has a method, like `http.HandlerFunc`.
- Embedding promotes the inner type's methods, but the receiver stays the inner type. Embed for "is-a" composition, not to save typing.

## Blank identifier
- Use `_` to discard unwanted values, never errors.
- Side-effect imports (`import _ "net/http/pprof"`) belong in `main` or tests, with a comment explaining why.

## Concurrency
- "Do not communicate by sharing memory; instead, share memory by communicating." Use a mutex when it is simpler, for example to guard a cache.
- A buffered channel works as a semaphore. A fixed pool of workers reading from one channel bounds concurrency.
- A channel of reply channels gives each request its own response path.
- Concurrency is a way to structure a program. Parallelism is a property of how it runs. Don't add goroutines only to go faster without measuring.

## Errors and panics
- Error strings identify their origin and are lowercase, with no trailing punctuation: `"image: unknown format"`.
- Return errors. `panic` is for truly unrecoverable states and programmer errors.
- `recover` works only inside a deferred function. Keep panics inside a package: convert them to errors at the API boundary (as `regexp.Compile` does), and re-panic on values you don't expect.

## Outdated parts of Effective Go
- `interface{}` → `any`. Generics and the `slices`/`maps`/`cmp` packages replace hand-written `Append`, `Compare` and `sort.Interface` helpers.
- Loop variables are per-iteration since Go 1.22. The "copy the loop variable or pass it as an argument" advice no longer applies.
- `err == io.EOF` and `err.(*os.PathError)` → `errors.Is` / `errors.AsType` (wrapped errors).
- Manual `if a < b` min/max → the `min` / `max` builtins. Three-clause counting loops → `for i := range n`.
- `init()` that panics on a bad environment → read config in `main` and fail with an error (see `architecture.md`).
- The page does not mention `context`, `log/slog`, `errors.Join` or iterators. Use `modern-idioms.md` for those.
