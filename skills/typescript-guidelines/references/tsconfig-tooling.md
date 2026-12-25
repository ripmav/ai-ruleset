# tsconfig, runtime and tooling

Verified against TypeScript 7.1.x and Node 26. Re-check `tsc --version` /
`node --version` before relying on defaults — 6.0 changed several of them.

## Recommended tsconfig

This is exactly what `tsc --init` generates on TypeScript 7.1 — start from it
and deviate only with a reason:

```jsonc
{
  "compilerOptions": {
    // File Layout
    // "rootDir": "./src",     // required when sources sit below the tsconfig dir (6.0+ default: tsconfig dir)
    // "outDir": "./dist",

    // Environment Settings — see https://aka.ms/tsconfig/module
    "module": "nodenext",      // Node targets; use "preserve"/"esnext" + "moduleResolution": "bundler" for bundled apps
    "target": "esnext",
    "types": [],               // explicit list beats auto-including every @types package
    // For Node.js: "lib": ["esnext"], "types": ["node"] + npm i -D @types/node

    // Other Outputs
    "sourceMap": true,
    "declaration": true,
    "declarationMap": true,

    // Stricter Typechecking Options
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,

    // Style Options (enable per taste/codebase)
    // "noImplicitReturns": true,
    // "noImplicitOverride": true,
    // "noUnusedLocals": true,
    // "noUnusedParameters": true,
    // "noFallthroughCasesInSwitch": true,
    // "noPropertyAccessFromIndexSignature": true,

    // Recommended Options
    "strict": true,
    "jsx": "react-jsx",
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "noUncheckedSideEffectImports": true,
    "moduleDetection": "force",
    "skipLibCheck": true
  }
}
```

Notes:

- **Scripts/tests that Node runs directly don't need a tsconfig at all** —
  type-check them with `tsc --noEmit` against one, or keep the check config
  separate from the runtime (Node ignores tsconfig anyway).
- `verbatimModuleSyntax` + `isolatedModules` matter for any tool that
  transpiles per-file (esbuild, swc, Node's type stripping): type-only imports
  must use `import type`.
- `erasableSyntaxOnly: true` for any code Node runs directly — it rejects
  `enum`/`namespace`/parameter properties at compile time instead of letting
  them fail at runtime with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`.
- `rewriteRelativeImportExtensions: true` when you import `./foo.ts` in source
  but must emit `.js` (published libraries); Node-native execution wants the
  `.ts` extensions as written.
- `ignoreDeprecations: "6.0"` only as a temporary migration shim — those
  options are hard errors in 7.x.

## Default changes in 6.0/7.0 (migration checklist)

| Option | Old default (≤ 5.9) | New default (6.0+) |
|---|---|---|
| `strict` | `false` | `true` |
| `module` | target-dependent (`es6` for ES2015+ targets, verified on 5.9) | `esnext` |
| `target` | fixed per release | floating current ES version (es2025 at 6.0, later releases float up) |
| `noUncheckedSideEffectImports` | `false` | `true` |
| `libReplacement` | `true` | `false` |
| `rootDir` | inferred common dir | tsconfig directory — set `"rootDir": "./src"` if sources are nested |
| `types` | all `node_modules/@types` | `[]` — list what you need, e.g. `["node"]` |

Hard errors in 7.0 (deprecations from 6.0): `target: es5`, `downlevelIteration`,
`moduleResolution: node/node10/classic`, `module: amd/umd/systemjs/none`,
`baseUrl`, `esModuleInterop/allowSyntheticDefaultImports/alwaysStrict: false`,
`outFile`, `module Foo {}` syntax, `assert` import keyword, and passing file
arguments to `tsc` while a tsconfig exists (`--ignoreConfig` to bypass).
Run the `ts5to6` codemod for `baseUrl`/`rootDir` migration.

Symptom → fix cheat sheet:

- `Cannot find name 'process'` / missing module types → add `"types": ["node"]`.
- Output lands in `dist/src/...` instead of `dist/...` → set `"rootDir": "./src"`.
- `Import attributes are not allowed on statements that compile to CommonJS`
  (TS2856) → package.json lacks `"type": "module"` and `module: nodenext`
  resolved the file as CJS.
- `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` when running a `.ts` file → the source
  uses `enum`/`namespace`/parameter properties; rewrite as erasable syntax and
  set `erasableSyntaxOnly` so the compiler catches it next time.
- TS1551/TS2664 on `declare module "*" with { ... }` → ambient declarations
  with import attributes must live in a file with no top-level `import`/`export`
  (a `.d.ts`); inside a module they count as augmentations.
- TS18060 on `import defer` → only `module: esnext` or `preserve` supports it,
  not `nodenext`.

## Running TypeScript

**Node ≥ 23.6 runs `.ts` files natively** (type stripping, no flag, no build
step): `node script.ts`, `node --test dir/`. On Node 26 this is the default
path for scripts and tests. Limits of type stripping (verified on Node 26):

- No TS-only runtime syntax: `enum`, `namespace`, constructor parameter
  properties, decorators-with-transform fail with
  `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`. There is no transform flag — use string
  unions and plain classes instead (see `modern-idioms.md`).
- Type-only imports must be marked `import type` (or `inline` in the import
  specifier list) so stripping can remove them.
- Node does not read tsconfig — `paths` aliases, `jsx`, etc. do not apply at
  runtime; a bundler or `rewriteRelativeImportExtensions` handles those.

Other runtimes: Bun and Deno run TypeScript natively too. tsx/ts-node exist
only for codebases that need the transform (enums/namespaces) — don't add them
to greenfield projects.

**`tsc` is for type-checking and emitting**, not for running scripts:
`tsc --noEmit` as the check gate, `tsc -p .` (or `tsc -b` for project
references) when you must emit `.js` + `.d.ts`. TS 7's `tsc` is the native
binary — ~10x faster; tune with `--checkers`/`--builders` on big repos,
`--singleThreaded` on constrained CI runners.

## Testing

- Prefer the runner the repo already uses. For greenfield Node projects:
  `node --test` with `.ts` test files works out of the box —
  `node --test test/**/*.test.ts` (Node ≥ 23.6; shell glob may need
  `--test` + explicit paths or a glob-capable shell).
- Vitest/Jest only when the project needs their features (coverage UI,
  browser mode, snapshot culture); justify the dependency.
- Test files are TypeScript like everything else — no separate
  "test tsconfig" unless the main one excludes them.

## Linting

- typescript-eslint (v8+) is the standard type-aware linter — but it imports
  the TypeScript API, so on TS 7 it needs the `@typescript/typescript6` alias
  from `modern-idioms.md` until it supports the 7.1 API.
- oxlint is the fast alternative for rule-based linting without type info.
- The compiler with strict flags already catches a large class of issues
  (`noUnusedLocals`, `noUncheckedIndexedAccess`, ...); don't duplicate what
  `tsc --noEmit` enforces in lint rules.

## Version upkeep

- Check the current release before advising or pinning:
  `npm view typescript version` (dist-tags show `latest`, `next`, `beta`).
- Editor matters: TS 7 ships an LSP server; VS Code needs its TypeScript 7
  extension (soon built in). A stale editor TS version shows old diagnostics.
- Vue/MDX/Astro/Svelte projects: content mappers (7.1) or stay on TS 6.0 for
  editor support until the mappers are published for your framework.