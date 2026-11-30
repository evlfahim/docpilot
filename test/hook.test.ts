import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const hook = path.join(here, '..', 'scripts', 'pre-commit.sh');
const fixture = path.join(here, 'fixtures', 'repo');

describe('pre-commit hook', () => {
  it('runs scan and exits 1 on stale claims', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-hook-'));
    try {
      await fs.cp(fixture, tmp, { recursive: true });
      await fs.mkdir(path.join(tmp, 'dist'), { recursive: true });
      await fs.copyFile(path.join(here, '..', 'dist', 'cli.js'), path.join(tmp, 'dist', 'cli.js'));
      await run('git', ['init', '-q'], { cwd: tmp });
      await run('git', ['add', '-A'], { cwd: tmp });
      await run('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init'], { cwd: tmp });
      // copy hook into repo and run it
      await fs.mkdir(path.join(tmp, '.git', 'hooks'), { recursive: true });
      await fs.copyFile(hook, path.join(tmp, '.git', 'hooks', 'pre-commit'));
      await fs.chmod(path.join(tmp, '.git', 'hooks', 'pre-commit'), 0o755);
      // fixture has stale claims → hook should exit 1
      await expect(run('sh', [path.join(tmp, '.git', 'hooks', 'pre-commit')], { cwd: tmp })).rejects.toMatchObject({ code: 1 });
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('exits 0 when no stale claims', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-hook-clean-'));
    try {
      await fs.mkdir(path.join(tmp, 'docs'), { recursive: true });
      await fs.writeFile(path.join(tmp, 'package.json'), JSON.stringify({ name: 'ok', version: '1.0.0', scripts: { test: 'true' } }));
      await fs.writeFile(path.join(tmp, 'README.md'), '# OK\n\nRun `npm test`.\n');
      await fs.writeFile(path.join(tmp, 'src.ts'), 'export const x = 1;\n');
      await fs.mkdir(path.join(tmp, 'dist'), { recursive: true });
      await fs.copyFile(path.join(here, '..', 'dist', 'cli.js'), path.join(tmp, 'dist', 'cli.js'));
      await run('git', ['init', '-q'], { cwd: tmp });
      await fs.mkdir(path.join(tmp, '.git', 'hooks'), { recursive: true });
      await fs.copyFile(hook, path.join(tmp, '.git', 'hooks', 'pre-commit'));
      await fs.chmod(path.join(tmp, '.git', 'hooks', 'pre-commit'), 0o755);
      const { stdout } = await run('sh', [path.join(tmp, '.git', 'hooks', 'pre-commit')], { cwd: tmp });
      expect(stdout).toContain('DocPilot');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
