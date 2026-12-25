# Modern TypeScript idioms (version-gated)

Features and syntax changes by TypeScript version. Everything here is fair game
on the current stable release; check `tsc --version` before assuming a feature
exists. Legacy constructs to replace are in the last section.

## TypeScript 7.1 (Dec 2026)

- **New compiler API** — entry points `typescript/sync`, `typescript/async`,
  `typescript/fs`, `typescript/ast`, `typescript/ast/is`,
  `typescript/ast/factory` (plus experimental
  `@typescript/typescript-wasip1-wasm`). `API`, `Program` and snapshots are
  `Disposable` — bind them with `using` or they leak Go-side memory:

  ```ts
  import { API, type Diagnostic } from "typescript/sync";

  using api = new API();
  using program = api.createProgram(["main.ts"], { strict: true, noEmit: true });
  ```

- **Content mappers** for embedded-language files (Vue, Astro, Svelte, MDX,
  CSS modules): register in tsconfig under `contentMappers`, run with
  `tsc --runExternalCode`. Replaces the old "stay on TS 6 for Volar" workaround.
- **Ambient modules with import attributes** —
  `declare module "*" with { type: "text" } { const content: string; export default content; }`.
  Must live in a declaration or script file with **no top-level `import`/`export`**
  (inside a module it becomes an augmentation and fails with TS1551/TS2664).
- **Source phase imports** (proposal): `import source X from "./m.wasm"`,
  `await import.source(...)`. Needs `module: esnext|nodenext|preserve` and
  `lib: esnext`; default imports only.
- **`--target es2026` / `lib: es2026`**: `Error.isError`, `JSON.rawJSON`,
  `Array.fromAsync`, `Iterator.concat`, `Math.sumPrecise`,
  `Uint8Array` base64/hex methods, `Map`/`WeakMap` `getOrInsert`.
- **`lib: esnext`** additions: `Promise.allKeyed`/`allSettledKeyed`,
  `Iterator.zip`/`zipKeyed`/`chunks`/`join`/`includes`.
- `--disableDynamicImportExtensionRewriting` to opt out of the dynamic-import
  extension-rewriting runtime helper.
- **Breaking:** distributive conditional types are stricter — a type parameter
  distributed over a union no longer satisfies constraints tied to the
  non-distributed parameter.

## TypeScript 7.0 (Aug 2026) — the native compiler

- `npm install -D typescript` now installs the **native Go compiler** (tsgo
  port): ~8–12x faster full builds, lower memory. Same CLI, same diagnostics.
- **No JavaScript API in 7.0** (returns in 7.1). Tools that import the TS API
  as a peer dependency — typescript-eslint, Volar-based tooling — need the
  compatibility package via npm alias:

  ```json
  { "devDependencies": { "typescript": "npm:@typescript/typescript6@^6.0" } }
  ```

  That yields `tsc6` + the 6.0 API; install TS 7 separately if you want its
  `tsc` too (`"@typescript/native": "npm:typescript@^7"`).
- **Parallelism flags:** `--checkers N` (type-checker workers, default 4),
  `--builders N` (project-reference builders, with `--build`),
  `--singleThreaded` (debug/CI-constrained runs).
- **Rebuilt `--watch`** (Parcel-based cross-platform file watcher).
- LSP-based language server; VS Code uses a dedicated TypeScript 7 extension.
- **Breaking:** template-literal-type inference now splits on Unicode code
  points, not UTF-16 code units (`"😀abc"` → `["😀", "abc"]`). Code that
  modeled UTF-16 indices in types must change.
- Reworked JSDoc/JS support: no `@enum` tag, `typeof someValue` for values in
  type position, no standalone `?` type, `@typedef {T} Name` form only.

## TypeScript 6.0 (Mar 2026) — the transition release

Last release on the JavaScript codebase; its deprecations become hard errors
in 7.0. Adopt 6.0 first when migrating older projects (`ts5to6` codemod
adjusts `baseUrl`/`rootDir`).

- **New defaults** (see `tsconfig-tooling.md`): `strict: true`,
  `module: esnext`, floating `target` (es2025 at release),
  `noUncheckedSideEffectImports: true`, `libReplacement: false`,
  `rootDir` = tsconfig directory, `types: []`.
- **Library:** Temporal types (`lib: esnext`), `Map`/`WeakMap`
  `getOrInsert`/`getOrInsertComputed`, `RegExp.escape` (es2025),
  `dom.iterable`/`dom.asynciterable` folded into `dom`.
- **Subpath imports** may start with `#/` (Node 20+, `nodenext`/`bundler`).
- `--stableTypeOrdering` — diagnostic flag only, matches 7.0's type ordering;
  up to 25% slower, do not keep it as a permanent setting.

## TypeScript 5.x (baseline — all safe on any current version)

- **5.8:** `--erasableSyntaxOnly` — the compiler rejects TS-only runtime
  syntax (`enum`, `namespace`, constructor parameter properties), which is
  exactly the syntax Node's type stripping cannot execute. Turn it on for any
  codebase whose files Node runs directly: it makes "runs natively" a
  compile-time guarantee instead of a runtime surprise.
- **5.9:** minimal `tsc --init` output; `import defer * as ns from "..."`
  (namespace imports only; `module: esnext|preserve` — rejected under
  `nodenext` with TS18060); stable `--module node20`.
- **5.7:** `--rewriteRelativeImportExtensions` — write
  `import x from "./foo.ts"`, and emitted `.js` files get `.js` imports.
  The bridge between Node-native `.ts` execution and published libraries.
- **5.5:** inferred type predicates —
  `const isString = (x: unknown) => typeof x === "string"` infers
  `x is string`; no hand-written predicate signatures for simple checks.
- **5.4:** `NoInfer<T>` — exclude a type argument from inference:
  `function f<T>(defaults: T, override?: NoInfer<T>)`.
- **5.2:** `using` / `await using` declarations with `Symbol.dispose` /
  `Symbol.asyncDispose` — prefer over manual `try/finally` cleanup.
- **5.1:** `accessor` keyword (auto-accessors).
- **5.0:** `satisfies` (check an object against a type without widening it),
  `const` type parameters (`function f<const T extends readonly string[]>(...)`).

## Legacy constructs to replace

| Instead of | Write | Why |
|---|---|---|
| `enum Color { Red, Green }` | `type Color = "red" \| "green"` + `as const` object when runtime values are needed | TS-only syntax; Node's native type stripping rejects it (`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`, and Node 26 has no transform flag); string unions narrow, serialize and interop better |
| `namespace Foo {}`, `module Foo {}` | ES modules (`import`/`export`) | `module` syntax is a hard error since 6.0; namespaces are pre-ES-module legacy |
| `import x from "./f.json" assert { type: "json" }` | `... with { type: "json" }` | import attributes replaced assertions; `assert` is a hard error in 7.0 |
| `baseUrl` + `paths` prefix | `paths` with entries relative to the project root | `baseUrl` also acted as a resolution root (surprising hits); removed in 7.0 |
| `var` | `const` (default) / `let` | hoisting and accidental reassignment |
| `any` | `unknown` + narrowing at the boundary | `any` switches off checking exactly where data is untrusted |
| ts-node / tsx / compile-then-run for scripts and tests | `node file.ts` directly (Node ≥ 23.6) | zero dependencies, zero config; only needed when the code uses enums/namespaces/parameter properties |
| `tsc foo.ts` next to a tsconfig | `tsc -p .` or `tsc --ignoreConfig foo.ts` | 6.0+: file args with a tsconfig present is error TS5112 |
| `--outFile` | an external bundler (esbuild, Rollup, Vite) | `outFile` removed in 6.0 |
| `target: "es5"`, `downlevelIteration` | evergreen target (default floats with the release) | ES5 deprecated; runtimes are evergreen |
| `moduleResolution: "node"/"node10"/"classic"` | `"nodenext"` (Node targets) or `"bundler"` (bundled apps) | node10/classic removed in 7.0 |
| `module: "amd"/"umd"/"systemjs"/"none"` | `"esnext"` / `"preserve"` + bundler | removed in 7.0 |
| `esModuleInterop: false`, `allowSyntheticDefaultImports: false`, `alwaysStrict: false` | (omit — always on since 6.0) | cannot be disabled anymore |
| implicit `@types/*` auto-inclusion | explicit `"types": ["node"]` (or `[]`) | `types` defaults to `[]` since 6.0; listing them is faster and predictable |
| `/// <reference no-default-lib="true"/>` | `--noLib` / `libReplacement` | directive no longer respected |
| `require()` / CJS in new code | ESM `import` + `"type": "module"` | ESM is the default module format since 6.0 |
| `interface` for everything | `type` for unions, intersections, mapped types; `interface` for extendable object contracts | no compiler preference — pick one convention per codebase and stay consistent |