import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { watchRepo } from '../src/core/watch.js';

let stop: (() => void) | null = null;
afterEach(() => { if (stop) { stop(); stop = null; } });

describe('watchRepo', () => {
  it('detects file changes', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'docpilot-watch-'));
    try {
      await fs.writeFile(path.join(tmp, 'a.md'), 'hello\n');
      const events: string[][] = [];
      stop = await watchRepo(tmp, { intervalMs: 50, onChange: async (changed) => { events.push(changed); } });
      await new Promise(r => setTimeout(r, 150));
      await fs.writeFile(path.join(tmp, 'a.md'), 'hello world\n');
      await new Promise(r => setTimeout(r, 300));
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].some(f => f.endsWith('a.md'))).toBe(true);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
