#!/usr/bin/env node
import { Command } from 'commander';
import fs from 'node:fs';
import { VERSION, scanRepo, checkClaims, suggest, buildReport, toJson, toMarkdown, applySuggestion } from './core/index.js';

const program = new Command();
program
  .name('docpilot')
  .description('Local-first docs freshness checker')
  .version(VERSION);

program
  .command('scan')
  .description('Scan a repo and print a freshness report')
  .argument('<path>', 'repo path to scan')
  .option('--json', 'output JSON instead of Markdown')
  .option('--fix', 'apply suggested fixes in place')
  .option('--fail-on-stale', 'exit with code 1 if any claims are stale (CI mode)')
  .action(async (path: string, opts: { json?: boolean; fix?: boolean; failOnStale?: boolean }) => {
    if (!fs.existsSync(path)) {
      console.error(`Error: path does not exist: ${path}`);
      process.exit(2);
    }
    const scan = await scanRepo(path);
    const result = await checkClaims(scan);
    const suggestions = await suggest(result);
    if (opts.fix) {
      for (const s of suggestions) await applySuggestion(scan.root, s);
    }
    const report = buildReport(result, suggestions);
    if (opts.json) {
      console.log(toJson(report));
    } else {
      console.log(toMarkdown(report));
      if (opts.fix) {
        console.log(`\nApplied ${suggestions.length} suggestion(s).`);
      }
    }
    if (opts.failOnStale && report.summary.stale > 0) {
      process.exitCode = 1;
    }
  });

program
  .command('web')
  .description('Serve a local web UI for a repo')
  .argument('<path>', 'repo path to scan')
  .option('--port <n>', 'port to listen on', '4173')
  .action(async (path: string, opts: { port?: string }) => {
    const { startWebServer } = await import('./web.js');
    const { port } = await startWebServer(path, Number(opts.port ?? 4173));
    console.log(`DocPilot web UI → http://127.0.0.1:${port}/?path=${encodeURIComponent(path)}`);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});
