---
name: compact-comments
description: Use when writing, editing or reviewing any code — every comment you write or keep must comply — or when asked to compact, shorten, tidy or clean up comments, when comments restate the code, or when comments contradict it.
---

# Compact comments

A comment holds only what the code cannot show: a reason, a constraint, a surprise, a reference.

## Writing a new comment

Default: write no comment. A comment earns its place only with a reason, a
constraint, a surprise or a reference the code cannot show — then write the
shortest wording that keeps every ticket ID and link.

Step narration (`// collapse the runs`, `// trim hyphens`) restates the code:
write no comment. If a step is hard to follow, rename a variable or extract a
named function instead. Doc comments follow the table below.

```typescript
// Restatement — the regex shows it; write no comment:
.replace(/[^a-z0-9]+/g, '-') // collapse runs into hyphens

// Earns its place — a constraint the code cannot show:
.replace(/[^a-z0-9]+/g, '-') // feeds #142: slug must stay ASCII for the legacy CDN
```

## Scope

- Writing code: the comments you write.
- Cleanup with a target (path, function, "whole repo"): all comments in that target.
- Cleanup without a target: comments on lines this branch added or changed, including uncommitted and
  untracked files. Take them from the `+` lines of `git diff $(git merge-base HEAD <default branch>)`.
  An older comment in a changed file is out of scope.

Generated and vendored files are out of scope.

## What to do with each comment

The first matching row wins.

| Comment                                                                   | Action                                                        |
|---------------------------------------------------------------------------|---------------------------------------------------------------|
| Directive (`//go:generate`, `//nolint`, `# syntax=`, shebang), license    | Leave unchanged                                               |
| Has a marker (`TODO`, `FIXME`, `NOTE`, `HACK`, `XXX`, `BUG`, `shortcut:`) | Leave unchanged                                               |
| Doc comment on an exported/public identifier                              | One sentence starting with the name, plus any caller contract |
| Contradicts the code                                                      | Delete                                                        |
| Restates the code                                                         | Delete                                                        |
| Gives a reason, constraint or reference                                   | Shortest wording that keeps every reason, ticket ID and link  |

Caller contract: errors, side effects, units, concurrency, nil handling.

## Report after a cleanup

List each comment that contradicted the code with `file:line`, its old text and what the code does:
the code may be the wrong side.