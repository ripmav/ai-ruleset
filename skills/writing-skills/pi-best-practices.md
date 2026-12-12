# Pi harness skill authoring best practices

> Learn how to write effective Skills for the [pi coding agent](https://pi.dev) — the harness this skill was written for.

Companion to [anthropic-best-practices.md](anthropic-best-practices.md): that document covers Anthropic's official Skill guidance (Claude Code / Claude API). This document covers pi-specific loading behavior, limits, idioms, and distribution. Where the two agree, Anthropic's doc is the more detailed reference; where they differ, pi's behavior wins for skills that run in pi.

Pi implements the [Agent Skills specification](https://agentskills.io/specification). Most invalid frontmatter fields produce warnings rather than stopping startup.

## Core principles

### Context engineering is the point

Pi's design philosophy is that "context engineering is paramount": a minimal system prompt (under 1000 tokens with the four built-in tools), full observability of what enters the context window, and no features you didn't ask for. Skills are one of the main context-engineering instruments:

* At startup, only each skill's **name, description, and path** are added to the system prompt. The full instructions are **not** loaded.
* When a task matches, the model reads `SKILL.md` and follows it.
* Bundled files (references, scripts, assets) cost **zero context tokens** until actually read or executed.

Pi's landing page calls this "progressive disclosure without busting the prompt cache" — skill loading is prompt-cache-friendly, so keep instructions out of SKILL.md that only some tasks need.

**Practical consequence:** the same conciseness rules as [anthropic-best-practices.md](anthropic-best-practices.md) apply, plus one pi-specific twist: because pi's system prompt is so small, a bloated SKILL.md is *more* visible there than in a harness with a 10k-token system prompt. Budget every token you spend.

### Minimalism

"If I don't need it, it won't be built" is pi's house rule. A skill is a directory with a `SKILL.md` and — only if needed — supporting files. Don't bundle reference files, scripts, or assets you don't use; don't add frontmatter fields you don't need.

### Trust is on you (YOLO by default)

Pi has no permission prompts by default: it runs with full filesystem access and can execute any command. **Project skills can instruct the model to run scripts or modify files.** Review unfamiliar skills and their supporting files before granting project trust — a malicious or careless skill is an unattended instruction injection into every session in that project.

## Skill structure

```text
pdf-tools/
├── SKILL.md
├── scripts/
│   └── extract.sh
├── references/
│   └── formats.md
└── assets/
    └── template.json
```

Start `SKILL.md` with frontmatter followed by direct instructions. Use **relative paths from the skill directory** when referring to bundled files — pi tells the model where the skill lives so it can resolve them.

### Frontmatter fields (Agent Skills spec)

| Field | Purpose |
|---|---|
| `name` | Command and display name |
| `description` | Routing description shown to the model |
| `license` | License name or bundled license file |
| `compatibility` | Environment requirements |
| `metadata` | Additional key-value metadata |
| `allowed-tools` | Experimental pre-approved tool list |
| `disable-model-invocation` | Hide the skill from automatic model selection (only `/skill:name` works) |

### Naming and validation rules

* `name`: lowercase letters, numbers, and hyphens. No leading, trailing, or consecutive hyphens. Max 64 characters.
* `description`: max 1024 characters.
* Malformed `SKILL.md` files and skills without descriptions are **not loaded**.
* Name collisions keep the **first discovered** skill and produce a warning.
* Pi neither requires nor warns when the declared `name` differs from the parent directory — but other Agent Skills implementations may enforce it, so **matching names remain the portable choice**.

## Discovery: writing descriptions

The `description` field determines when the model considers loading the skill. State **both what the skill does and when it applies**. Avoid routing descriptions such as "Helps with PDFs," which don't provide enough information.

```yaml
# Good: what + when
description: Google Drive CLI for listing, searching, uploading, downloading, and sharing files and folders. Use when the user mentions Drive files.

# Bad: no routing information
description: Helps with Drive
```

Note the tension with this skill's SDO section, which argues for "Use when..."-only descriptions (no workflow summary). That stance is tested behavior for discipline skills; pi's official guidance asks for what + when. Either way: never summarize a multi-step workflow in the description, and test triggering in real sessions (see Testing below).

### Forcing and explicit invocation

A model might fail to load a relevant skill. In workflows where a skill must run, use the explicit command:

```text
/skill:pdf-tools extract report.pdf
```

* Arguments after `/skill:name` are appended to the loaded instructions as a user request.
* `disable-model-invocation: true` makes a skill available **only** through its explicit command (useful for expensive or side-effectful operations, e.g. sub-agent launches).
* The `enableSkillCommands` setting (default `true`) controls whether skill commands appear in interactive command discovery; manually entered `/skill:name` commands still work.

## Progressive disclosure in pi

* **Metadata pre-loaded**: name, description, path of every discovered skill go into the system prompt.
* **SKILL.md on demand**: the model reads it only when a task matches.
* **Bundled files on demand**: reference docs, data, and large examples cost nothing until read; scripts are executed, not loaded.
* **Reference depth**: keep references one level deep from SKILL.md (same as the Anthropic guidance) — agents preview nested files with partial reads and miss information.
* **Long reference files**: add a table of contents above 100 lines.
* Pi accepts some standalone Markdown skills, but a directory containing `SKILL.md` is the **portable form** and should be preferred.

## Placement, loading, and distribution

**Discovery locations** (directories containing `SKILL.md` are discovered recursively):

* User skills directory (`~/.pi/agent/skills/`)
* Project skills directory (`.pi/skills/`)
* Agent Skills locations: `~/.agents/skills/` and `.agents/skills/`. Project `.agents/skills/` is discovered from the working directory through its ancestors, stopping at the repository root.

**Extra locations via settings**: the `skills` array in user or project settings accepts additional skill files/directories, with glob exclusions (`!pattern`), exact inclusion (`+path`), and exact exclusion (`-path`). Resource paths in user settings resolve from the agent directory; project settings resolve from the project `.pi` directory; absolute paths and `~` are supported. Pi loads resources listed in both user-level and project settings.

**Distribution**: bundle one or more skills as a [Pi package](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/docs/packages.md) and share via npm or git (`pi install npm:@foo/pi-tools`, `pi install git:github.com/user/pi-tools`). Keep environment setup inside the skill; declare required runtime dependencies in the package.

**Portability**: pi skills are compatible with Claude Code, Codex CLI, Amp, and Droid (see the [pi-skills collection](https://github.com/badlogic/pi-skills)). Keep skills portable: matching name/directory, standard frontmatter fields only, no pi-specific assumptions about tools that other harnesses lack.

## Pi-specific idioms

### CLI tools with READMEs instead of MCP servers

Pi's author argues that MCP servers dump all their tool descriptions into context on every session (7–9% of the context window before any work starts). The token-efficient alternative: **build a CLI tool with a README**, and let the skill point at it. The agent reads the README on demand, pays the token cost only when necessary, and can compose commands via bash (pipes, chains).

This pattern is what the official [pi-skills collection](https://github.com/badlogic/pi-skills) is built on (e.g. `gdcli` for Google Drive): install command, one-time setup, common operations, and "Run `gdcli --help` for full command reference." (MCP itself is supported in pi via the built-in `builtin:mcp` extension and Codemode — this idiom is about defaulting to the cheaper option.)

```markdown
# Google Drive CLI

## Installation
npm install -g @mariozechner/gdcli

## Usage
Run `gdcli --help` for full command reference.
Common operations:
- `gdcli <email> ls [folderId]` - List files/folders
- `gdcli <email> search "<text>"` - Full-text content search
```

### Sub-agents by spawning pi

Pi has no built-in sub-agent tool — and that is intentional (observability, context control). The supported pattern is: **have pi run itself via bash** with `pi --print` (or inside tmux for a full sub-session). A skill can bundle this as a prompt template, e.g. a code-review skill that says: spawn `pi --print` with a review prompt, report the sub-agent's findings, don't read the code yourself.

Two rules of thumb from pi's author:

* **Context gathering belongs in its own session**, not in a mid-session sub-agent. Produce an artifact (notes, summary file) that a fresh session can consume without polluting the current context window.
* Spawning many sub-agents in parallel to implement features is an anti-pattern; serial, focused sub-sessions (review, research) are the valid use case.

### Long-running processes go to tmux

Pi's bash tool is synchronous and has no background bash by design. If your skill needs dev servers, watchers, or interactive debuggers, instruct **tmux** — full observability, queryable sessions, and the user can hop into the pane to co-debug.

### File-based state

Pi has no built-in to-dos or plan mode. Skills that manage multi-step work should keep state in files the agent reads and updates (`TODO.md` with checkboxes, `PLAN.md` with a "Current Step" section). File-based state is visible to the user, survives sessions, and can be versioned.

### Validate and reload

* After editing a skill during an active session, run `/reload`.
* Run pi from a location where the skill is discoverable and inspect the **startup diagnostics** and the `/skill:name` command to verify it loaded.
* Skills that build or modify pi itself follow the same loop: change, `/reload`, keep going.

## Testing and iteration

The TDD-for-skills approach in [SKILL.md](SKILL.md) (RED baseline → GREEN minimal skill → REFACTOR loopholes, wording micro-tests, pressure scenarios) is harness-agnostic and remains the primary methodology. pi-specific additions:

1. **Verify loading**: the model decides whether to load a skill; it can miss one. Test triggering with real tasks, not just the description text, and force with `/skill:name` when the workflow requires it.
2. **Watch navigation**: observe which files the agent reads once SKILL.md is loaded. Repeated reads of one reference file → move it into SKILL.md. Never-read bundled files → cut them or signal them better.
3. **Test in pi, not just in your head**: run the skill in a real pi session with the model(s) you plan to use; pi makes mid-session model switching (`/model`) trivial, so you can A/B the same skill across models cheaply.
4. **Distribution test**: install the skill from a package into a clean project and confirm discovery (catches path, naming, and trust issues).

## Anti-patterns

* **Vague descriptions** — "Helps with PDFs" provides no routing information.
* **Workflow summaries in descriptions** — agents follow the description instead of reading the skill (see SDO section in SKILL.md).
* **Trusting project skills without review** — pi has no permission layer; a skill's scripts run with your user privileges.
* **Name/directory mismatch** — pi tolerates it, other harnesses don't. Stay portable.
* **Deeply nested references** — agents partial-read nested files and lose information.
* **Assuming auto-load** — a required step that depends on the model remembering to load the skill will flake; use `/skill:name` or `disable-model-invocation` + explicit command for critical paths.
* **Background bash** — pi has none by design; use tmux.
* **MCP for a few commands** — a CLI + README skill costs less context and is composable.
* **Windows-style paths** — always forward slashes (applies to all harnesses).

## Differences from Anthropic's guidance

| Topic | Anthropic | Pi |
|---|---|---|
| Frontmatter | `name` + `description` required | Agent Skills spec: 7 optional/required fields, incl. `disable-model-invocation` |
| Name rules | 64 chars max | 64 chars max **and** lowercase/numbers/hyphens enforced |
| Description | What + when | What + when (this skill's SDO section argues when-only) |
| Force-load | n/a | `/skill:name` with appended arguments |
| Execution environment | Code execution tool; package availability differs per platform | Full local machine, bash, no permission layer — trust and review skills accordingly |
| Scripts | Bundled in skill | Bundled in skill; run relative to skill directory; CLI+README idiom preferred over MCP |
| Sub-agents | Native Task tool | Spawn pi via `pi --print` / tmux |
| Distribution | Skills collections, API upload | Pi packages (npm or git); cross-harness compatible |
| SKILL.md size | Keep under 500 lines | No hard limit stated; same conciseness pressure, stronger (minimal system prompt) |

## Checklist

Before sharing a skill that runs in pi, verify:

* [ ] `name` matches the parent directory; lowercase, numbers, hyphens only; ≤64 chars
* [ ] `description` ≤1024 chars; states what the skill does and when it applies; no workflow summary
* [ ] `disable-model-invocation: true` set for skills that must only run explicitly
* [ ] SKILL.md body is concise; heavy content in reference files with a TOC (>100 lines)
* [ ] File references are one level deep, relative to the skill directory, forward slashes
* [ ] Scripts are run (not read) where deterministic; "run" vs "see as reference" intent is explicit
* [ ] Long-running steps use tmux; multi-step state lives in files
* [ ] Skill reviewed for safety before being placed in a project (it runs with full privileges)
* [ ] Verified via startup diagnostics and `/skill:name`; `/reload` run after edits
* [ ] Tested in a real pi session; triggering and file navigation observed
* [ ] Portable: standard frontmatter only, works in Claude Code/Codex/Amp where intended
* [ ] Distributed as a Pi package (if shared) with runtime dependencies declared

## Sources

* [Add Skills — pi-coding-agent docs](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/docs/skills.md) (primary source for loading, frontmatter, placement)
* [Pi settings (Resources)](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/docs/settings.md) — `skills` arrays, `enableSkillCommands`
* [How Pi Works](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/docs/how-pi-works.md) — context assembly, skill descriptions in the request, trust resolution
* [pi.dev](https://pi.dev) — context engineering, "progressive disclosure without busting the prompt cache"
* [What I learned building an opinionated and minimal coding agent](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/) (Mario Zechner, 2025-11-30) — minimalism, CLI+README over MCP, sub-agent and tmux patterns
* [Agent Skills specification](https://agentskills.io/specification)
* [pi-skills collection](https://github.com/badlogic/pi-skills) — real-world portable skills (CLI tool pattern)
* [anthropic-best-practices.md](anthropic-best-practices.md) — the general (harness-agnostic) guidance this document complements
