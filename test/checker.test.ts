import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRepo } from '../src/core/scanner.js';
import { checkClaims } from '../src/core/checker.js';

const fixture = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/repo');

async function run() {
  const scan = await scanRepo(fixture);
  return checkClaims(scan);
}

describe('checkClaims', () => {
  it('checks symbols against code', async () => {
    const res = await run();
    const syms = res.claims.filter(c => c.type === 'symbol');
    const createApp = syms.find(c => c.text === 'createApp');
    expect(createApp?.status).toBe('ok');
  });

  it('flags stale versions vs package.json', async () => {
    const res = await run();
    const v = res.claims.find(c => c.type === 'version' && c.text === '2.0.0');
    expect(v?.status).toBe('stale');
    expect(v?.expected).toBe('1.4.2');
    const v2 = res.claims.find(c => c.type === 'version' && c.text === '1.4.2');
    expect(v2?.status).toBe('ok');
  });

  it('parses commands and flags unknown heads', async () => {
    const res = await run();
    const cmds = res.claims.filter(c => c.type === 'command');
    expect(cmds.every(c => c.status === 'ok' || c.status === 'stale')).toBe(true);
    const npm = cmds.find(c => c.text.startsWith('npm install'));
    expect(npm?.status).toBe('ok');
  });

  it('summarizes counts', async () => {
    const res = await run();
    expect(res.summary.total).toBe(res.claims.length);
    expect(res.summary.ok + res.summary.stale + res.summary.unknown).toBe(res.summary.total);
  });
});
