# DocPilot

**DocPilot scans a repo's README/docs/code, flags stale claims (outdated commands, removed symbols, drifted versions), and proposes one-click edits you can apply or dismiss — locally, offline, with no telemetry.**

![DocPilot web UI — desktop](docs/screenshots/desktop.png)

![DocPilot web UI — mobile](docs/screenshots/mobile.png)

## Why DocPilot?

Linters flag style and syntax; DocPilot flags *factual drift in prose*.

| Tool | What it does | What it misses |
| --- | --- | --- |
| Linters (markdownlint, etc.) | Syntax/style of docs | Whether the claims are still true |
| Surface | Freshness check | No proposed edits |
| repo-heart | Broad AI triage | Not docs-specific |
| golds | Code reader | Not a freshness checker |
| **DocPilot** | Stale-claim detection **+ one-click fix suggestions** | — |

## Features

- **Static scan** of README/docs/code: extracts commands, API references, version numbers, and code snippets
- **Stale-claim detection**: symbol removed/renamed, command parse errors, version drift vs `package.json`/lockfile
- **One-click fixes**: each stale claim gets a suggested edit with a diff preview — apply, edit, or dismiss
- **Local-first**: everything runs offline; no telemetry, no paid services
- **Markdown + JSON reports**, CI-friendly exit codes
- **Obsidian-friendly**: export a freshness note/dashboard into your vault
- **Watch mode + git pre-commit hook** to re-check on commit
- **Plugin-ready core**: pure TypeScript library with no UI dependencies

## Install

Requires Node.js 18+.

```sh
npm install
npm run build   # produces dist/cli.js (the `docpilot` binary)
npm link        # optional: put `docpilot` on your PATH
```

## Run

```sh
docpilot scan .                 # print a Markdown freshness report
docpilot scan . --json          # machine-readable JSON
docpilot scan . --fix           # apply suggested fixes in place
docpilot scan . --fail-on-stale # exit 1 if any claims are stale (CI mode)
```

Exit codes: `0` = no stale claims, `1` = stale claims found (with `--fail-on-stale`), `2` = usage/IO error.

### Web UI

```sh
docpilot web <path> [--port 4173]
```

Serves a local single-page report (summary cards, claims table, suggestion cards with diff previews and Apply/Dismiss buttons) at `http://127.0.0.1:<port>/`. Localhost only.

### Obsidian export

```sh
docpilot export-obsidian <vault> [--repo <path>] [--note "DocPilot Freshness.md"]
```

Writes a freshness note (frontmatter + summary + stale claims + fixes) into your vault.

### Watch mode & git hook

```sh
docpilot watch <path> [--interval 500]
```

Re-scans on file changes. For a pre-commit check:

```sh
cp scripts/pre-commit.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
```

The hook runs `docpilot scan --fail-on-stale` and blocks the commit on stale claims.

### CI

```sh
docpilot scan . --fail-on-stale
```

Exits `1` when stale claims exist — drops straight into GitHub Actions, GitLab CI, etc. Use `--json` for machine-readable output.

## Tests

```sh
npm test          # vitest
npm run typecheck # tsc --noEmit
npm run build     # dist/cli.js + dist/core/*.js + .d.ts
```

## Becoming a plugin

The core lives in `src/core` (scanner, checker, suggester, report) with no DOM/UI imports — a pure TypeScript library:

```ts
import {
  scanRepo, checkClaims, suggest, buildReport,
  toMarkdown, toJson, applySuggestion,
  exportObsidian, watchRepo, VERSION,
} from 'docpilot';
```

Wrap it as an **Obsidian plugin** (sidebar panel) or a **VS Code extension** (command). See `examples/obsidian-plugin/` for a skeleton Obsidian plugin using the core API.

## License

MIT
