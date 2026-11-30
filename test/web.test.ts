import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWebServer, type WebServer } from '../src/web.js';

const FIXTURE = path.resolve(__dirname, 'fixtures/repo');
let server: WebServer | null = null;

afterEach(async () => { if (server) { await server.close(); server = null; } });

describe('web UI', () => {
  it('serves the page and report API', async () => {
    server = await startWebServer(FIXTURE, 0);
    const base = `http://127.0.0.1:${server.port}`;
    const page = await fetch(`${base}/?path=${encodeURIComponent(FIXTURE)}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('DocPilot');
    const res = await fetch(`${base}/api/report?path=${encodeURIComponent(FIXTURE)}`);
    expect(res.status).toBe(200);
    const data = await res.json() as any;
    expect(data.summary.total).toBeGreaterThan(0);
    expect(Array.isArray(data.claims)).toBe(true);
  });

  it('applies and dismisses suggestions via API', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docpilot-web-'));
    fs.cpSync(FIXTURE, tmp, { recursive: true });
    server = await startWebServer(tmp, 0);
    const base = `http://127.0.0.1:${server.port}`;
    const report = await (await fetch(`${base}/api/report?path=${encodeURIComponent(tmp)}`)).json() as any;
    const sg = report.suggestions[0];
    expect(sg).toBeDefined();
    const applyRes = await fetch(`${base}/api/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: tmp, id: sg.id }) });
    expect(applyRes.status).toBe(200);
    expect(((await applyRes.json()) as any).ok).toBe(true);
    // after apply, the stale claim may no longer appear; dismiss a remaining suggestion
    const after = await (await fetch(`${base}/api/report?path=${encodeURIComponent(tmp)}`)).json() as any;
    const remaining = after.suggestions[0];
    if (remaining) {
      const dismissRes = await fetch(`${base}/api/dismiss`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: tmp, id: remaining.id }) });
      expect(dismissRes.status).toBe(200);
      const after2 = await (await fetch(`${base}/api/report?path=${encodeURIComponent(tmp)}`)).json() as any;
      expect(after2.suggestions.find((s: any) => s.id === remaining.id).dismissed).toBe(true);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('returns 404 for missing path', async () => {
    server = await startWebServer(FIXTURE, 0);
    const res = await fetch(`http://127.0.0.1:${server.port}/api/report?path=/nonexistent-xyz`);
    expect(res.status).toBe(404);
  });
});
