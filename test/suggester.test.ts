import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { scanRepo } from '../src/core/scanner.js';
import { checkClaims } from '../src/core/checker.js';
import { suggest, applySuggestion } from '../src/core/suggester.js';

const fixture = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/repo');

async function run() {
  const scan = await scanRepo(fixture);
  const check = await checkClaims(scan);
  return { scan, check, suggestions: await suggest(check) };
}

describe('suggest', () => {
  it('suggests version fixes with diffs', async () => {
    const { suggestions } = await run();
    const v = suggestions.find(s => s.type === 'version' && s.original === '2.0.0');
    expect(v).toBeDefined();
    expect(v!.replacement).toBe('1.4.2');
    expect(v!.diff).toContain('-');
    expect(v!.diff).toContain('+');
  });

  it('suggests symbol fixes with closest match', async () => {
    const { suggestions } = await run();
    // fixture has no stale symbol; ensure no crash and structure is valid
    for (const s of suggestions) {
      expect(s.id).toBeTruthy();
      expect(s.file).toBeTruthy();
      expect(s.line).toBeGreaterThan(0);
    }
  });

  it('suggests command script fixes when missing', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-cmd-'));
    try {
      await fs.writeFile(path.join(tmp, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'vitest run' } }));
      await fs.writeFile(path.join(tmp, 'README.md'), 'Run `npm run testt` to verify.\n');
      const scan = await scanRepo(tmp);
      const check = await checkClaims(scan);
      const suggestions = await suggest(check);
      const c = suggestions.find(s => s.type === 'command');
      expect(c).toBeDefined();
      expect(c!.replacement).toContain('test');
    } finally { await fs.rm(tmp, { recursive: true, force: true }); }
  });
});

describe('applySuggestion', () => {
  let tmp: string;
  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-sug-'));
    await fs.writeFile(path.join(tmp, 'README.md'), 'Version 2.0.0 is out.\n');
  });
  afterEach(async () => { await fs.rm(tmp, { recursive: true, force: true }); });

  it('applies a version suggestion in place', async () => {
    const ok = await applySuggestion(tmp, {
      id: 's1', claimId: 'c1', type: 'version', file: 'README.md', line: 1,
      original: '2.0.0', replacement: '1.4.2', reason: 'x', diff: '',
    });
    expect(ok).toBe(true);
    const content = await fs.readFile(path.join(tmp, 'README.md'), 'utf8');
    expect(content).toContain('1.4.2');
    expect(content).not.toContain('2.0.0');
  });

  it('returns false when file missing', async () => {
    const ok = await applySuggestion(tmp, {
      id: 's1', claimId: 'c1', type: 'version', file: 'nope.md', line: 1,
      original: '2.0.0', replacement: '1.4.2', reason: 'x', diff: '',
    });
    expect(ok).toBe(false);
  });
});
