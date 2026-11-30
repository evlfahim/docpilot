# Changelog

## 0.1.0

Initial release.

- Static scan of README/docs/code: extracts commands, API references, version numbers, and code snippets
- Stale-claim detection: symbol removed/renamed, command parse errors, version drift vs `package.json`/lockfile
- One-click fix suggestions with diff preview (apply, edit, or dismiss per claim)
- Markdown + JSON reports with CI-friendly exit codes (`--fail-on-stale`)
- Local web UI (`docpilot web`) with Apply/Dismiss buttons
- Obsidian export (`docpilot export-obsidian`)
- Watch mode and git pre-commit hook
- Plugin-ready pure TypeScript core (`src/core`) with example Obsidian plugin skeleton
