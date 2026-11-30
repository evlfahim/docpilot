#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import { scanRepo, checkClaims, suggest, buildReport, applySuggestion } from './core/index.js';
import type { ReportData } from './core/report.js';

export interface WebServer {
  server: http.Server;
  port: number;
  close: () => Promise<void>;
}

interface Session {
  dismissed: Set<string>;
  applied: Set<string>;
}

const sessions = new Map<string, Session>();

function sessionFor(root: string): Session {
  let s = sessions.get(root);
  if (!s) { s = { dismissed: new Set(), applied: new Set() }; sessions.set(root, s); }
  return s;
}

async function buildReportFor(root: string): Promise<ReportData> {
  const scan = await scanRepo(root);
  const result = await checkClaims(scan);
  const suggestions = await suggest(result);
  return buildReport(result, suggestions);
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(data);
}

function html(res: http.ServerResponse, body: string) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

function page(root: string): string {
  const safeRoot = root.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]!));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DocPilot — ${safeRoot}</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; max-width: 1100px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
  h1 { font-size: 1.6rem; }
  .summary { display: flex; gap: 1rem; margin: 1rem 0; }
  .card { border: 1px solid #8884; border-radius: 8px; padding: 0.75rem 1rem; flex: 1; text-align: center; }
  .card b { font-size: 1.5rem; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { border-bottom: 1px solid #8883; padding: 0.4rem 0.5rem; text-align: left; vertical-align: top; }
  .ok { color: #1a7f37; } .stale { color: #cf222e; } .unknown { color: #9a6700; }
  .suggestion { border: 1px solid #8884; border-radius: 8px; padding: 0.75rem 1rem; margin: 0.75rem 0; }
  .suggestion.dismissed { opacity: 0.45; }
  .suggestion.applied { border-color: #1a7f37; }
  pre { background: #0001; padding: 0.5rem; border-radius: 6px; overflow-x: auto; font-size: 0.8rem; }
  button { cursor: pointer; border: 1px solid #8886; background: transparent; border-radius: 6px; padding: 0.3rem 0.7rem; margin-right: 0.4rem; }
  button.apply { background: #1a7f37; color: #fff; border-color: #1a7f37; }
  button.dismiss { background: transparent; }
  code { background: #0001; padding: 0.1em 0.3em; border-radius: 4px; }
  .muted { color: #888; font-size: 0.85rem; }
</style>
</head>
<body>
<h1>DocPilot <span class="muted">— ${safeRoot}</span></h1>
<div id="app">Loading…</div>
<script>
const ROOT = ${JSON.stringify(root)};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function load() {
  const res = await fetch('/api/report?path=' + encodeURIComponent(ROOT));
  const data = await res.json();
  render(data);
}

function render(data) {
  const s = data.summary;
  let html = '<div class="summary">'
    + '<div class="card"><b>' + s.total + '</b>total</div>'
    + '<div class="card"><b class="ok">' + s.ok + '</b>ok</div>'
    + '<div class="card"><b class="stale">' + s.stale + '</b>stale</div>'
    + '<div class="card"><b class="unknown">' + s.unknown + '</b>unknown</div>'
    + '</div>';
  html += '<h2>Claims</h2><table><thead><tr><th>Status</th><th>Type</th><th>Claim</th><th>File</th><th>Line</th><th>Reason</th></tr></thead><tbody>';
  for (const c of data.claims) {
    html += '<tr><td class="' + c.status + '">' + esc(c.status) + '</td><td>' + esc(c.type) + '</td><td><code>' + esc(c.text) + '</code></td><td>' + esc(c.file) + '</td><td>' + c.line + '</td><td>' + esc(c.reason || '') + '</td></tr>';
  }
  html += '</tbody></table>';
  html += '<h2>Suggested Fixes</h2>';
  if (!data.suggestions.length) html += '<p class="muted">No suggestions.</p>';
  for (const sg of data.suggestions) {
    const cls = sg.applied ? 'applied' : sg.dismissed ? 'dismissed' : '';
    html += '<div class="suggestion ' + cls + '" id="sg-' + esc(sg.id) + '">'
      + '<div><b>' + esc(sg.id) + '</b> <span class="muted">' + esc(sg.type) + ' · ' + esc(sg.file) + ':' + sg.line + '</span></div>'
      + '<p>' + esc(sg.reason) + '</p>'
      + '<pre>' + esc(sg.diff) + '</pre>'
      + (sg.applied ? '<span class="ok">✓ applied</span>' : sg.dismissed ? '<span class="muted">dismissed</span>' :
        '<button class="apply" onclick="apply(\'' + esc(sg.id) + '\')">Apply</button><button class="dismiss" onclick="dismiss(\'' + esc(sg.id) + '\')">Dismiss</button>')
      + '</div>';
  }
  document.getElementById('app').innerHTML = html;
}

async function apply(id) {
  await fetch('/api/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: ROOT, id }) });
  load();
}
async function dismiss(id) {
  await fetch('/api/dismiss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: ROOT, id }) });
  load();
}
load();
</script>
</body>
</html>`;
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => resolve(data));
    req.on('error', () => resolve(data));
  });
}

export function startWebServer(root: string, port = 0): Promise<WebServer> {
  const absRoot = fs.realpathSync(root);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/') {
        const p = url.searchParams.get('path') ?? absRoot;
        html(res, page(p));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/report') {
        const p = url.searchParams.get('path') ?? absRoot;
        if (!fs.existsSync(p)) { json(res, 404, { error: 'path not found' }); return; }
        const report = await buildReportFor(p);
        const session = sessionFor(p);
        const suggestions = report.suggestions.map((s) => ({ ...s, applied: session.applied.has(s.id), dismissed: session.dismissed.has(s.id) }));
        json(res, 200, { ...report, suggestions });
        return;
      }
      if (req.method === 'POST' && (url.pathname === '/api/apply' || url.pathname === '/api/dismiss')) {
        const body = JSON.parse(await readBody(req) || '{}');
        const p = body.path ?? absRoot;
        if (!fs.existsSync(p)) { json(res, 404, { error: 'path not found' }); return; }
        const report = await buildReportFor(p);
        const session = sessionFor(p);
        const sg = report.suggestions.find((s) => s.id === body.id);
        if (!sg) { json(res, 404, { error: 'suggestion not found' }); return; }
        if (url.pathname === '/api/apply') {
          const ok = await applySuggestion(p, sg);
          if (ok) session.applied.add(sg.id);
          json(res, ok ? 200 : 500, { ok, id: sg.id });
        } else {
          session.dismissed.add(sg.id);
          json(res, 200, { ok: true, id: sg.id });
        }
        return;
      }
      json(res, 404, { error: 'not found' });
    } catch (err) {
      json(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, port: actualPort, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

// Run directly: `node dist/web.js <path> [--port N]`
import { pathToFileURL } from 'node:url';
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--')) ?? '.';
  const portIdx = args.indexOf('--port');
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) : 4173;
  startWebServer(root, port).then(({ port }) => {
    console.log(`DocPilot web UI → http://127.0.0.1:${port}/?path=${encodeURIComponent(root)}`);
  });
}
