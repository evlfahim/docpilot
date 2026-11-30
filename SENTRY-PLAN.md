# DocPilot

> DocPilot scans a repo's README/docs/code, flags stale claims (outdated commands, removed symbols, drifted versions), and proposes one-click edits you can apply or dismiss.

Task: DocPilot: local-first docs freshness app that turns README/docs/code into a stale-claim report with one-click fix suggestions; better than linters by proposing edits #devtools #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- linters that only flag syntax/style, not factual drift in prose
- Surface (freshness check but no proposed edits)
- repo-heart (broad AI triage, not docs-specific)
- golds (code reader, not a freshness checker)

## Features
- Static scan of README/docs/code: extracts commands, API references, version numbers, and code snippets
- Stale-claim detection: symbol removed/renamed, command output mismatch, version drift vs package.json/lockfile
- One-click fix suggestions with diff preview (apply, edit, or dismiss per claim)
- Local-first: everything runs offline, no telemetry, no paid services
- Markdown report + JSON output, CI-friendly exit codes
- Obsidian-friendly: export a freshness note/dashboard into a vault
- Watch mode + git-hook integration to re-check on commit
- Plugin-ready core: pure TypeScript library with no UI dependencies

## Stack
TypeScript on Node (commander CLI + tiny local web UI via node:http, zero required services), vitest for tests, esbuild for bundling

## Becoming a plugin
Core logic lives in src/core (scanner, checker, suggester) with no DOM/UI imports; wrap as an Obsidian plugin by importing the core and rendering a sidebar panel, or as a VS Code extension by calling the same API from a command

## Steps
- [x] 1. Scaffold npm project: package.json, tsconfig, vitest, esbuild; `npm test` runs green with a smoke test
- [x] 2. Implement src/core/scanner.ts: walk repo, extract claims (commands, symbols, versions, snippets) from README/docs; add unit tests with fixture repo
- [x] 3. Implement src/core/checker.ts: verify symbols exist in code, commands parse, versions match package.json; unit tests
- [x] 4. Implement src/core/suggester.ts: generate one-click fix suggestions with diffs; unit tests
- [x] 5. Implement src/core/report.ts: render Markdown + JSON report; unit tests
- [x] 6. Build CLI (src/cli.ts): `docpilot scan <path>` prints report, `--json`, `--fix` applies suggestions; integration test on fixture repo
- [x] 7. Add exit codes and CI mode (`--fail-on-stale`); test with fixture repo
- [x] 8. Build local web UI (src/web.ts): node:http server serving a single-page report with apply/dismiss buttons; smoke test with fetch
- [x] 9. Add Obsidian export: `docpilot export-obsidian <vault>` writes a freshness note; test with temp vault
- [x] 10. Add watch mode and git pre-commit hook script; test hook runs scan
- [ ] 11. Add plugin entry point: export core as a library (package.json exports), add example Obsidian plugin skeleton
- [ ] 12. Write README: install, run CLI/web, how to apply fixes, how to wrap as plugin, CI usage
