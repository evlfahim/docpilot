import { Command } from 'commander';
import fs from 'node:fs';
import { VERSION, scanRepo, checkClaims, suggest, buildReport, toJson, toMarkdown, applySuggestion, exportObsidian } from './core/index.js';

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
  .command('export-obsidian')
  .description('Export a freshness note into an Obsidian vault')
  .argument('<vault>', 'path to Obsidian vault')
  .option('--repo <path>', 'repo to scan (defaults to current directory)', '.')
  .option('--note <name>', 'note filename', 'DocPilot Freshness.md')
  .action(async (vault: string, opts: { repo?: string; note?: string }) => {
    const repo = opts.repo ?? '.';
    if (!fs.existsSync(repo)) {
      console.error(`Error: repo path does not exist: ${repo}`);
      process.exit(2);
    }
    if (!fs.existsSync(vault)) {
      console.error(`Error: vault path does not exist: ${vault}`);
      process.exit(2);
    }
    const scan = await scanRepo(repo);
    const result = await checkClaims(scan);
    const suggestions = await suggest(result);
    const report = buildReport(result, suggestions);
    const { notePath } = await exportObsidian(vault, report, opts.note);
    console.log(`Wrote freshness note: ${notePath}`);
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

program
  .command('watch')
  .description('Watch a repo and re-scan on changes')
  .argument('<path>', 'repo path to watch')
  .option('--interval <ms>', 'poll interval in ms', '500')
  .action(async (path: string, opts: { interval?: string }) => {
    if (!fs.existsSync(path)) {
      console.error(`Error: path does not exist: ${path}`);
      process.exit(2);
    }
    const { watchRepo, scanRepo, checkClaims, suggest, buildReport, toMarkdown } = await import('./core/index.js');
    const run = async (changed: string[]) => {
      const scan = await scanRepo(path);
      const result = await checkClaims(scan);
      const suggestions = await suggest(result);
      const report = buildReport(result, suggestions);
      console.log(`\n[${new Date().toISOString()}] changed: ${changed.join(', ')}`);
      console.log(`  claims: ${report.summary.total}  ok: ${report.summary.ok}  stale: ${report.summary.stale}  unknown: ${report.summary.unknown}`);
    };
    console.log(`Watching ${path} (Ctrl+C to stop)...`);
    await run(['initial']);
    await watchRepo(path, { intervalMs: Number(opts.interval ?? 500), onChange: run });
    // keep process alive
    await new Promise(() => {});
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});
