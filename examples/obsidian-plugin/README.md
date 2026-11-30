# DocPilot — example Obsidian plugin skeleton

A minimal Obsidian plugin that wraps the DocPilot core (`docpilot` npm package)
in a sidebar panel showing the freshness report for the current vault.

## How it works

- `main.ts` imports the pure core (`scanRepo`, `checkClaims`, `suggestFixes`,
  `buildReport`, `toMarkdown`) — no DOM/UI dependencies in the core.
- The plugin registers a ribbon icon + command that opens a right-sidebar
  `ItemView` rendering the Markdown report.
- The core is Node-oriented (uses `node:fs`); bundle with esbuild/rollup for
  Obsidian's desktop environment (`isDesktopOnly: true`).

## Build

```sh
npm install
npx esbuild main.ts --bundle --platform=browser --format=cjs --external:obsidian --outfile=main.js
```

Then copy `main.js`, `manifest.json` and `styles.css` into your vault's
`.obsidian/plugins/docpilot/` folder and enable the plugin.
