import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, '..', 'dist', 'cli.js');
const fixture = path.join(here, 'fixtures', 'repo');

describe('cli', () => {
  it('scan prints markdown report', async () => {
    const { stdout } = await run('node', [cli, 'scan', fixture]);
    expect(stdout).toContain('# DocPilot Freshness Report');
    expect(stdout).toContain('Summary');
  });

  it('scan --json emits valid JSON', async () => {
    const { stdout } = await run('node', [cli, 'scan', fixture, '--json']);
    const report = JSON.parse(stdout);
    expect(report.summary.total).toBeGreaterThan(0);
    expect(Array.isArray(report.claims)).toBe(true);
  });

  it('scan --fix applies suggestions in a temp copy', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-cli-'));
    try {
      await fs.cp(fixture, tmp, { recursive: true });
      const { stdout } = await run('node', [cli, 'scan', tmp, '--fix']);
      expect(stdout).toContain('Applied');
      const guide = await fs.readFile(path.join(tmp, 'docs', 'guide.md'), 'utf8');
      expect(guide).toContain('1.4.2');
      expect(guide).not.toContain('2.0.0');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('cli exit codes', () => {
  it('--fail-on-stale exits 1 when stale claims exist', async () => {
    await expect(run('node', [cli, 'scan', fixture, '--fail-on-stale'])).rejects.toMatchObject({ code: 1 });
  });

  it('--fail-on-stale exits 0 when no stale claims', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-clean-'));
    try {
      await fs.mkdir(path.join(tmp, 'docs'), { recursive: true });
      await fs.writeFile(path.join(tmp, 'package.json'), JSON.stringify({ name: 'ok', version: '1.0.0', scripts: { test: 'true' } }));
      await fs.writeFile(path.join(tmp, 'README.md'), '# OK\n\nRun `npm test`.\n');
      await fs.writeFile(path.join(tmp, 'src.ts'), 'export const x = 1;\n');
      const { stdout } = await run('node', [cli, 'scan', tmp, '--fail-on-stale']);
      expect(stdout).toContain('# DocPilot');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('exits 2 on error (missing path)', async () => {
    await expect(run('node', [cli, 'scan', '/nonexistent-path-xyz'])).rejects.toMatchObject({ code: 2 });
  });
});
