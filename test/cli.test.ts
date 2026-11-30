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
