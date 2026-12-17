---
name: stacked-prs
description: Policy for stacked GitHub PRs - break large tasks into smaller PRs, check for an existing stack first, register every new PR in the GitHub stack object via the REST API, keep one stack per phase/feature, start the stack with spec/ADR (`docs`) PRs, and work on the existing PR's branch when fixing a named PR. Use when about to open a PR that builds on another PR, when checking whether a stack already exists, before registering a PR in a GitHub stack, when ordering spec/ADR `docs` PRs first, or when asked to fix something on an existing named PR (CI failed, Renovate/Dependabot PR). For gh-stack CLI mechanics use `gh stack --help` (the gh-stack gh extension, optional).
---

# Stacked PRs

Exception — questions about an existing PR: if a question about a named PR (e.g. "check PR #59, the CI failed")
leads to a fix, ALWAYS work on that PR's branch and push the fix there. Do NOT create a new branch or a new PR for it.
This applies to bot PRs (Renovate, Dependabot) too; afterwards, comment on the PR what was wrong and what the fix changed.

- Always break large tasks down into smaller PRs and use GitHub’s “stack” feature for PRs that build on each other. ALWAYS — also when the previous stack was created in another session or by an earlier project phase:
  - Check for an existing stack first (REST `GET /repos/{owner}/{repo}/stacks`, GraphQL `PullRequest.stack`) and continue the phase/feature’s stack.
  - Creating a PR with `--base <head of the previous PR>` only builds the branch chain; it does NOT register the PR in the stack object. Register every new PR explicitly: `POST /repos/{owner}/{repo}/stacks/{stack_number}/add` with JSON body `{"pull_requests": [PR numbers, ordered from the current top of the stack upward]}`.
  - If no suitable stack exists, create one for the current phase/feature: `POST /repos/{owner}/{repo}/stacks` with JSON body `{"pull_requests": [PR numbers, ordered root-first — the PR whose base is the default branch, then each PR upward to the top]}`. The response carries the new stack's `number`; that is the `{stack_number}` for later `add` calls. Keep different phases in separate stacks.
  - **A stack must exist at the end.** Registering may be batched — you may open all the PRs first and create/register the stack once at the end of the phase — but a multi-PR phase is not finished until its PRs live in a GitHub stack object. Never leave a stacked phase with only `--base`-linked PRs and no stack. PRs that hang off the default branch in parallel (not part of the chain) stay outside the stack.
- If there are spec or ADR PRs (commits and PRs mostly prefixed with `docs`), start the stack with them.

For the mechanics of the gh-stack CLI use `gh stack --help` (the `gh-stack` gh extension, `gh extension install github/gh-stack`). It is a CLI extension, not a skill: if it is not installed, register the stack with the REST calls above — the policy in this file does not depend on it.
