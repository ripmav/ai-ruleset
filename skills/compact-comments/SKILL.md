---
name: compact-comments
description: Use when writing or editing code that contains comments, or when asked to compact, shorten, tidy or clean up comments, remove redundant or obvious comments, or when comments restate the code.
---

# Compact comments

A comment holds only what the code cannot show: a reason, a constraint, a surprise, a reference.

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