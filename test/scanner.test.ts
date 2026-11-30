import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRepo } from '../src/core/scanner.js';

const fixture = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/repo');

describe('scanRepo', () => {
  it('finds docs and extracts claims', async () => {
    const res = await scanRepo(fixture);
    expect(res.docs).toContain('README.md');
    expect(res.docs).toContain('docs/guide.md');
    const types = new Set(res.claims.map(c => c.type));
    expect(types.has('command')).toBe(true);
    expect(types.has('version')).toBe(true);
    expect(types.has('symbol')).toBe(true);
    expect(types.has('snippet')).toBe(true);
  });

  it('extracts commands from inline code and fences', async () => {
    const res = await scanRepo(fixture);
    const cmds = res.claims.filter(c => c.type === 'command').map(c => c.text);
    expect(cmds).toContain('npm install');
    expect(cmds).toContain('npm test');
    expect(cmds).toContain('npm run build');
    expect(cmds).toContain('npx fixture-app --help');
  });

  it('extracts versions from prose and inline code', async () => {
    const res = await scanRepo(fixture);
    const versions = res.claims.filter(c => c.type === 'version').map(c => c.text);
    expect(versions).toContain('1.4.2');
    expect(versions).toContain('2.0.0');
  });

  it('extracts symbol identifiers', async () => {
    const res = await scanRepo(fixture);
    const syms = res.claims.filter(c => c.type === 'symbol').map(c => c.text);
    expect(syms).toContain('createApp');
    expect(syms).toContain('FixtureClient');
  });

  it('records file and line for each claim', async () => {
    const res = await scanRepo(fixture);
    for (const c of res.claims) {
      expect(c.file).toBeTruthy();
      expect(c.line).toBeGreaterThan(0);
      expect(c.id).toBeTruthy();
    }
  });
});
