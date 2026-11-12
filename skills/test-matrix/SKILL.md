---
name: test-matrix
description: Documents tests in markdown test matrix files under docs/tests/ - one matrix file per test file, and one own matrix file per issue named after the issue including the issue number (e.g. I-10-dependency-dashboard.md). Use when creating, updating or renaming a test matrix file in docs/tests/, when a test file is added or changed and its matrix must be created or updated, or when an issue needs its own test matrix.
---

# Test Matrix

## Rules

- Write test matrices as markdown files in `docs/tests/`.
- Create one matrix file for every test file.
- Give every issue its OWN matrix file, named like the issue and including the issue number, e.g. `I-10-dependency-dashboard.md`.

## Template (derived)

Put the test file path(s) and the issue reference (if any) in lines above the table, then one row per test case. An issue matrix lists every test file it covers. Pad cells so all pipes line up and keep the separator row the same width as the header.

```markdown
# <Test file or issue title>

Test files: `<path/to/test-file>`, ...
Issue: <issue number or link>

| ID   | Scenario            | Input / setup   | Expected result            | Test name      |
| ---- | ------------------- | --------------- | -------------------------- | -------------- |
| T-01 | Valid input         | `name = "demo"` | Returns the item           | `create_valid` |
| T-02 | Empty name rejected | `name = ""`     | Returns a validation error | `create_empty` |
```

> Note: the template above and the file naming for per-test-file matrices are derived, not part of the original rule (the source only specifies naming for issues): name the file after the test file, e.g. `docs/tests/<test-file-name>.md`, with a path prefix if two test files share a name. Adjust to the project's convention if one exists.
