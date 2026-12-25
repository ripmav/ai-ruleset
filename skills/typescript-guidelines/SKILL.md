---
name: typescript-guidelines
description: Core TypeScript coding conventions - latest stable compiler (7.x native), run TypeScript directly with Node instead of building, strict-by-default config, type modelling defaults (string-literal unions instead of enums, unknown instead of any, satisfies, discriminated unions), ESM module and import style, plus references for version-gated idioms (5.x through 7.1) and tsconfig/runtime/tooling including the 6.0/7.0 default changes and deprecations. Use when writing, editing, reviewing or designing TypeScript code, setting up or migrating tsconfig.json and package.json (module, target, types, strict), choosing between enum/union, any/unknown or CJS/ESM, wiring up Node-based type-checking, tests or linting, or when a TypeScript upgrade (5.x to 6.0 to 7.x) produces new errors, deprecations or changed defaults.
---

# TypeScript guidelines

Write TypeScript the way a current TypeScript maintainer would: the latest
stable compiler, strict by default, and code that runs on the runtime directly
whenever possible instead of through a build step.

## Ground rules

1. **Always use the latest stable TypeScript.** Check with `tsc --version` or
   `npm view typescript version`; never pin an old version without a reason.
   Since 7.0 the compiler is a native Go binary (`npm install -D typescript`)
   — roughly 10x faster builds, same CLI and diagnostics.
2. **Verify, don't recall.** Your training data lags behind releases: 6.0
   changed compiler defaults and deprecated whole option classes, 7.0 removed
   them, 7.1 replaced the compiler API. When unsure whether a flag, option or
   language feature exists in the installed version, check `tsc --help`,
   `node_modules/typescript/schemas/tsconfig.schema.json`, or the release
   notes before using it.
3. **Run TypeScript directly with Node.** Node ≥ 23.6 strips types natively —
   `node script.ts`, `node --test` — with no build step, no ts-node/tsx. Use
   `tsc` for type-checking (`--noEmit`) and for emitting `.js` + `.d.ts` when
   publishing a library.
4. **Modernize what you touch.** Use current idioms in all new and edited code
   (version-gated list in `references/modern-idioms.md`; read it before TS
   work). Don't otherwise refactor unrelated code on the side.
5. **Local conventions win.** If the codebase consistently uses a pattern or
   library (a schema validator, vitest, a particular tsconfig), follow it there
   instead of mixing styles. Mention a migration if it would pay off, but
   don't do it unasked.
6. **Runtime built-ins first.** `node:fs`, `node:path`, `node:test`,
   `node:assert`, `node:url` cover most needs; adding a dependency needs a
   one-line justification.

## Design defaults

- **`strict: true` always** (a compiler default since 6.0), plus
  `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `verbatimModuleSyntax`, and `erasableSyntaxOnly` for code Node runs directly
  (recommended config in `references/tsconfig-tooling.md`).
- **Model state as string-literal unions, never `enum`** —
  `type Status = "draft" | "active" | "archived"`. Enums are TS-only syntax
  that Node's type stripping rejects at runtime. When the same values are also
  needed at runtime, derive the union from an `as const` tuple so type and
  runtime list can never drift:
  `const STATUSES = ["draft", "active", "archived"] as const;`
  `type Status = (typeof STATUSES)[number];`
- **`unknown` at trust boundaries, not `any`** — parse and narrow untrusted
  data (JSON, CLI args, API responses) with type guards; since 5.5 simple
  predicates are inferred, no hand-written guard signatures needed.
- **`satisfies` for config-like objects** — validate the shape without
  widening the type.
- **Discriminated unions for variants** (`{ kind: "a" } | { kind: "b" }`)
  with exhaustive checks.
- **`using` / `await using` for cleanup** — disposables, including the TS 7.1
  compiler API objects.
- **Errors carry context.** Wrap at rethrow sites so the message names the
  file/field that failed; never swallow parse or validation errors silently.
- **ESM everywhere.** `"type": "module"`, `module: "nodenext"` for Node
  targets, `"preserve"`/`"esnext"` + `moduleResolution: "bundler"` for bundled
  apps. Relative imports keep their real extension: `.ts` when Node runs the
  source, `rewriteRelativeImportExtensions` bridges to `.js` on emit.
- **`interface` vs `type`:** no compiler preference — one convention per
  codebase; `type` for unions, intersections and mapped types.

## Quick reference

| Situation | Do this |
|---|---|
| New project config | Start from `tsc --init` (7.1 output: strict, nodenext, esnext, `types: []`) |
| Run a script or test | `node file.ts` / `node --test` — no build step |
| Type-check gate | `tsc --noEmit -p .` |
| Publish a library | `tsc -p .` — emits `.js`, `.d.ts`, declaration maps |
| Fixed set of states | String-literal union (+ `as const` object if runtime values are needed) |
| Untrusted JSON / input | `unknown` → validate → typed result; error messages name the failing field |
| Importing non-JS files | `with { type: "json" }` import attributes — never `assert` |
| Upgrading 5.x → 6.0 → 7.x | Read the default changes and deprecation list in `references/tsconfig-tooling.md` first |
| Tooling imports the TS API (typescript-eslint, Volar) on TS 7 | Needs the `@typescript/typescript6` alias — see `references/modern-idioms.md` |

## References

Read before TypeScript work:

- `references/modern-idioms.md` — version-gated features (5.0 → 7.1) and the
  legacy constructs to replace, with reasons.
- `references/tsconfig-tooling.md` — recommended tsconfig, 6.0/7.0 default
  changes and migration checklist, Node-native execution limits, testing and
  linting, version upkeep.