# DocPilot

Local-first docs freshness app. DocPilot scans a repo's README/docs/code, flags
stale claims (outdated commands, removed symbols, drifted versions), and
proposes one-click edits you can apply or dismiss. Everything runs offline —
no telemetry, no paid services.

## Install

```sh
npm install
npm run build   # produces dist/cli.js (the `docpilot` binary)
```

Or link it globally for the `docpilot` command:

```sh
npm link
```

Requires Node.js 18+.

## Quick start

```sh
docpilot scan .                 # print a Markdown freshness report
docpilot scan . --json          # machine-readable JSON
docpilot scan . --fix           # apply suggested fixes in place
docpilot scan . --fail-on-stale # exit 1 if any claims are stale (CI mode)
```

Exit codes: `0` = no stale claims, `1` = stale claims found (with
`--fail-on-stale`), `2` = usage/IO error (e.g. missing path).

## What it checks

- **Commands** — inline/fenced commands in docs are parsed and validated.
- **Symbols** — API references in prose are checked against the codebase.
- **Versions** — version numbers in docs are compared against `package.json`.
- **Snippets** — code snippets are extracted and checked for drift.

Each claim is reported as `ok`, `stale`, or `unknown`, with a suggested fix
(including a diff preview) when one can be generated.

## Applying fixes

`docpilot scan <path> --fix` applies every suggestion in place. You can also
review suggestions in the web UI (Apply / Dismiss per claim) or via the JSON
report, and apply them programmatically through the core API:

```ts
import { scanRepo, checkClaims, suggest, applySuggestion } from 'docpilot';

const scan = await scanRepo('.');
const result = await checkClaims(scan);
const suggestions = await suggest(result);
for (const s of suggestions) await applySuggestion(scan.root, s);
```

## Web UI

```sh
docpilot web <path> [--port 4173]
```

Serves a local single-page report (summary cards, claims table, suggestion
cards with diff previews and Apply/Dismiss buttons) at
`http://127.0.0.1:<port>/`. No external services; binds to localhost only.

## Obsidian export

```sh
docpilot export-obsidian <vault> [--repo <path>] [--note "DocPilot Freshness.md"]
```

Writes a freshness note (frontmatter + summary + stale claims + fixes) into
your vault.

## Watch mode & git hook

```sh
docpilot watch <path> [--interval 500]
```

Re-scans on file changes and prints a freshness summary. For a pre-commit
check, install the hook:

```sh
cp scripts/pre-commit.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
```

The hook runs `docpilot scan --fail-on-stale` and blocks the commit on stale
claims (exits 0 gracefully if the CLI is unavailable).

## CI usage

```sh
docpilot scan . --fail-on-stale
```

Exits `1` when stale claims exist, so it drops straight into GitHub Actions,
GitLab CI, etc. Use `--json` for machine-readable output.

## Plugin / library usage

The core is a pure TypeScript library with no DOM/UI dependencies:

```ts
import {
  scanRepo, checkClaims, suggest, buildReport,
  toMarkdown, toJson, applySuggestion,
  exportObsidian, watchRepo, VERSION,
} from 'docpilot';
```

See `examples/obsidian-plugin/` for a skeleton Obsidian plugin that wraps the
core in a sidebar panel. The same API works from a VS Code extension or any
Node tool.

## Development

```sh
npm test          # vitest
npm run typecheck # tsc --noEmit
npm run build     # dist/cli.js + dist/core/*.js + .d.ts
```

## License

MIT
