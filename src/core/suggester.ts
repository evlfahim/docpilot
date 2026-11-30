import type { CheckResult, CheckedClaim } from './checker.js';

export interface Suggestion {
  id: string;
  claimId: string;
  type: 'symbol' | 'version' | 'command';
  file: string;
  line: number;
  original: string;      // text to replace in the file
  replacement: string;   // proposed replacement
  reason: string;
  diff: string;          // unified-ish diff preview
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function closest(target: string, candidates: string[]): { value: string; distance: number } | null {
  let best: { value: string; distance: number } | null = null;
  for (const c of candidates) {
    const d = levenshtein(target, c);
    if (!best || d < best.distance) best = { value: c, distance: d };
  }
  return best;
}

function diffFor(file: string, line: number, originalLine: string, newLine: string): string {
  return [
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ line ${line} @@`,
    `-${originalLine}`,
    `+${newLine}`,
  ].join('\n');
}

async function readCodeIdentifiers(root: string): Promise<string[]> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);
  const CODE_EXTS = new Set(['.ts','.tsx','.js','.jsx','.mjs','.cjs','.py','.rs','.go','.java','.c','.h','.cpp','.hpp','.rb','.php','.cs','.swift','.kt','.vue','.svelte','.sh','.bash','.zsh']);
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name)) await walk(full); }
      else if (e.isFile() && CODE_EXTS.has(path.extname(e.name).toLowerCase())) {
        try { out.push(await fs.readFile(full, 'utf8')); } catch { /* skip */ }
      }
    }
  }
  await walk(root);
  const blob = out.join('\n');
  const ids = new Set<string>();
  const re = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(blob)) !== null) ids.add(m[0]);
  return [...ids];
}

async function readPackageScripts(root: string): Promise<Record<string, string> | null> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  try {
    const raw = await fs.readFile(path.join(root, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw);
    return pkg.scripts ?? null;
  } catch { return null; }
}

export async function suggest(result: CheckResult): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  let identifiers: string[] | null = null;
  let scripts: Record<string, string> | null | undefined;
  let n = 0;

  for (const claim of result.claims) {
    if (claim.status !== 'stale') continue;
    const originalLine = claim.context || '';
    if (claim.type === 'version' && claim.expected) {
      const newLine = originalLine.replace(claim.text, claim.expected);
      suggestions.push({
        id: `s${++n}`, claimId: claim.id, type: 'version', file: claim.file, line: claim.line,
        original: claim.text, replacement: claim.expected,
        reason: `update version ${claim.text} → ${claim.expected}`,
        diff: diffFor(claim.file, claim.line, originalLine, newLine),
      });
      continue;
    }
    if (claim.type === 'symbol') {
      if (identifiers === null) identifiers = await readCodeIdentifiers(result.root);
      const best = closest(claim.text, identifiers);
      if (best && best.distance <= Math.max(2, Math.floor(claim.text.length / 2))) {
        const newLine = originalLine.replace(new RegExp(`\\b${escapeRegExp(claim.text)}\\b`), best.value);
        suggestions.push({
          id: `s${++n}`, claimId: claim.id, type: 'symbol', file: claim.file, line: claim.line,
          original: claim.text, replacement: best.value,
          reason: `symbol '${claim.text}' not found; did you mean '${best.value}'?`,
          diff: diffFor(claim.file, claim.line, originalLine, newLine),
        });
      }
      continue;
    }
    if (claim.type === 'command') {
      // missing npm script?
      const m = claim.reason?.match(/script '([^']+)' not in package\.json/);
      if (m) {
        if (scripts === undefined) scripts = await readPackageScripts(result.root);
        const missing = m[1];
        const keys = scripts ? Object.keys(scripts) : [];
        const best = closest(missing, keys);
        if (best && best.distance <= Math.max(2, Math.floor(missing.length / 2))) {
          const newCmd = claim.text.replace(new RegExp(`\\b${escapeRegExp(missing)}\\b`), best.value);
          const newLine = originalLine.replace(claim.text, newCmd);
          suggestions.push({
            id: `s${++n}`, claimId: claim.id, type: 'command', file: claim.file, line: claim.line,
            original: claim.text, replacement: newCmd,
            reason: `script '${missing}' missing; did you mean '${best.value}'?`,
            diff: diffFor(claim.file, claim.line, originalLine, newLine),
          });
        }
      }
      continue;
    }
  }
  return suggestions;
}

export async function applySuggestion(root: string, suggestion: Suggestion): Promise<boolean> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const full = path.join(root, suggestion.file);
  let content: string;
  try { content = await fs.readFile(full, 'utf8'); } catch { return false; }
  const lines = content.split('\n');
  const idx = suggestion.line - 1;
  if (idx < 0 || idx >= lines.length) return false;
  const line = lines[idx];
  if (!line.includes(suggestion.original)) {
    // fall back: replace first occurrence anywhere
    if (!content.includes(suggestion.original)) return false;
    const replaced = content.replace(suggestion.original, suggestion.replacement);
    await fs.writeFile(full, replaced, 'utf8');
    return true;
  }
  lines[idx] = line.replace(suggestion.original, suggestion.replacement);
  await fs.writeFile(full, lines.join('\n'), 'utf8');
  return true;
}
