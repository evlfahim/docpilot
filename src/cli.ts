#!/usr/bin/env node
import { Command } from 'commander';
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
  .action(async (path: string, opts: { json?: boolean; fix?: boolean }) => {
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
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
