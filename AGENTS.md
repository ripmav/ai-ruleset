# Global Instructions

## General

- If you are unsure about something, ask for clarification.

## Working with git

Important: NEVER work on main or master branch.
Always create a new branch before working in a new session.
Every Session has it's own branch.


Exception — questions about an existing PR: if a question about a named PR (e.g. "check PR #59, the CI failed")
leads to a fix, ALWAYS work on that PR's branch and push the fix there. Do NOT create a new branch or a new PR for it.
This applies to bot PRs (Renovate, Dependabot) too; afterwards, comment on the PR what was wrong and what the fix changed.

- Always break large tasks down into smaller PRs and use GitHub’s “stack” feature for PRs that build on each other. ALWAYS — also when the previous stack was created in another session or by an earlier project phase:
  - Check for an existing stack first (REST `GET /repos/{owner}/{repo}/stacks`, GraphQL `PullRequest.stack`) and continue the phase/feature’s stack.
  - Creating a PR with `--base <head of the previous PR>` only builds the branch chain; it does NOT register the PR in the stack object. Register every new PR explicitly: `POST /repos/{owner}/{repo}/stacks/{stack_number}/add` with JSON body `{"pull_requests": [PR numbers, ordered from the current top of the stack upward]}`.
  - If no suitable stack exists, create one for the current phase/feature; keep different phases in separate stacks.
- If there are spec or ADR PRs (commits and PRs mostly prefixed with `docs`), start the stack with them.
- Prevent windows testing errors by using `.gitattributes` file and adding `*.text -text` and `*.golden -text` to it. Decide for yourself where this behavior is also necessary.

## Git Branch Naming

Format: `<prefix>/<short-description>`

- Prefix follows Conventional Commits: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `perf`, `build`
- Short description: lowercase, hyphen-separated, derived from the task
- With Issues: `<prefix>/<issue-number>-<short-description>`
- Examples: `feat/add-user-auth`, `fix/login-redirect`, `chore/update-deps`, `refactor/extract-service-layer`

Always create branches following this convention before committing changes.

## Attribution Requirements
AI agents must disclose what tool and model they are using in the "Assisted-by" commit footer and PR footer:

Assisted-by: [Model Name] ([Effort]) via [Tool Name]

Example:
Assisted-by: GLM 4.6 (xHigh) via Claude Code

IFF the model doesn't support/offer effort do not print empty brackets

## Documentation

**Always update documentation when making changes.** This includes:

1. Updating the README.md file
2. Adding or updating comments in the code
3. Updating any relevant documentation files

- Keep documentation up-to-date with code changes
- This applies to all agents and subagents

When running with a plan from a file ALWAYS mark tasks as done after finishing them.
If a task from a file is done, mark it as done.

Create Test-Matrix files (markdown format) in `docs/tests/` for every testfile one matrix file. Every Issue get's an OWN test-matrix file named like the issue including the issue number (e.g. `I-10-dependency-dashboard.md`).

## Dependencies

- Always use the latest version of a library: when adding or updating a dependency, use the latest stable release — check the current version before pinning, and do not keep an older one without a reason.
- After a dependency update, run the tests and check whether the new version requires code changes (API changes, renamed symbols, changed behavior). If code changes are required, document them in writing (PR body, plan or roadmap history) and make the changes.

# Go Projects

 Before any Go work in this environment, read `rules/go-project-guidelines.md` and the files it links, and follow them.

# Dockerfiles

**Always build and test Docker images before committing.** Use the following commands:

```bash
# Build the Docker image
docker build -t your-image-name .

# Run the Docker container
docker run -it your-image-name
```

- Always check bumped versions in Dockerfiles and update them to the latest version
- When the Go version in `go.mod` is bumped, bump all other involved parts with it in the same change — most importantly the `golang:X` build image in the Dockerfile (including its digest pin): the official golang images set `GOTOOLCHAIN=local`, so they never auto-download a newer toolchain. CI runs and local builds via `go-version-file` / `GOTOOLCHAIN=auto` pick up the version from `go.mod` automatically and need no change.
- Build and test Docker images before committing
- This applies to all agents and subagents
- Always use use build step(s) to build the image and (if possible) copy and run into scratch image
- Use Alpine Linux as base image if possible

