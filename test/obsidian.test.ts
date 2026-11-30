import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { scanRepo, checkClaims, suggest, buildReport, toObsidianNote, exportObsidian } from '../src/core/index.js';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, '..', 'dist', 'cli.js');
const fixture = path.join(here, 'fixtures', 'repo');

describe('obsidian export', () => {
  it('toObsidianNote renders frontmatter and stale claims', async () => {
    const scan = await scanRepo(fixture);
    const result = await checkClaims(scan);
    const suggestions = await suggest(result);
    const report = buildReport(result, suggestions);
    const note = toObsidianNote(report);
    expect(note).toContain('type: docpilot-freshness');
    expect(note).toContain('## Summary');
    expect(note).toContain('## Stale Claims');
  });

  it('exportObsidian writes a note into a temp vault', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-vault-'));
    try {
      const scan = await scanRepo(fixture);
      const result = await checkClaims(scan);
      const suggestions = await suggest(result);
      const report = buildReport(result, suggestions);
      const { notePath } = await exportObsidian(tmp, report);
      expect(notePath.startsWith(tmp)).toBe(true);
      const content = await fs.readFile(notePath, 'utf8');
      expect(content).toContain('# DocPilot Freshness');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('CLI export-obsidian writes note and exits 0', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-vault-'));
    try {
      const { stdout } = await run('node', [cli, 'export-obsidian', tmp, '--repo', fixture]);
      expect(stdout).toContain('Wrote freshness note');
      const files = await fs.readdir(tmp);
      expect(files.some(f => f.endsWith('.md'))).toBe(true);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('CLI export-obsidian exits 2 for missing vault', async () => {
    await expect(run('node', [cli, 'export-obsidian', '/nonexistent-vault-xyz', '--repo', fixture])).rejects.toMatchObject({ code: 2 });
  });
});
