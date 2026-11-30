export type CheckStatus = 'ok' | 'stale' | 'unknown';

export interface CheckedClaim {
  id: string;
  type: string;
  text: string;
  file: string;
  line: number;
  context: string;
  status: CheckStatus;
  reason?: string;
  expected?: string;
  actual?: string;
}

export interface CheckSummary { total: number; ok: number; stale: number; unknown: number; }

export interface CheckResult {
  root: string;
  claims: CheckedClaim[];
  summary: CheckSummary;
}

const CODE_EXTS = new Set(['.ts','.tsx','.js','.jsx','.mjs','.cjs','.py','.rs','.go','.java','.c','.h','.cpp','.hpp','.rb','.php','.cs','.swift','.kt','.vue','.svelte','.sh','.bash','.zsh']);
const KNOWN_CMDS = new Set(['npm','npx','yarn','pnpm','bun','node','git','deno','cargo','pip','pip3','python','python3','docker','make','tsc']);
const SKIP_DIRS = new Set(['node_modules','.git','dist','build','out','.next','coverage']);

async function walkFiles(dir: string, root: string, out: string[]): Promise<void> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      await walkFiles(full, root, out);
    } else if (e.isFile()) {
      out.push(path.relative(root, full));
    }
  }
}

async function readPackageJson(root: string): Promise<{ version?: string; scripts?: Record<string, string> } | null> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  try {
    const raw = await fs.readFile(path.join(root, 'package.json'), 'utf8');
    return JSON.parse(raw);
  } catch { return null; }
}

function splitCommand(cmd: string): string[] | null {
  const tokens: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let hasToken = false;
  for (const ch of cmd) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch)) {
      if (cur) { tokens.push(cur); cur = ''; hasToken = true; }
    } else cur += ch;
  }
  if (quote) return null; // unbalanced quotes
  if (cur) tokens.push(cur);
  return hasToken || tokens.length ? tokens : null;
}

export async function checkClaims(scan: { root: string; claims: Array<{ id: string; type: string; text: string; file: string; line: number; context: string }> }): Promise<CheckResult> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const root = scan.root;

  const files: string[] = [];
  await walkFiles(root, root, files);
  const codeFiles = files.filter(f => CODE_EXTS.has(path.extname(f).toLowerCase()));
  const codeTexts: string[] = [];
  for (const f of codeFiles) {
    try { codeTexts.push(await fs.readFile(path.join(root, f), 'utf8')); } catch { /* skip */ }
  }
  const codeBlob = codeTexts.join('\n');

  const pkg = await readPackageJson(root);

  const claims: CheckedClaim[] = [];
  for (const c of scan.claims) {
    const base = { id: c.id, type: c.type, text: c.text, file: c.file, line: c.line, context: c.context };
    if (c.type === 'symbol') {
      const re = new RegExp(`\\b${c.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      const found = re.test(codeBlob);
      claims.push({ ...base, status: found ? 'ok' : 'stale', reason: found ? undefined : `symbol '${c.text}' not found in code`, actual: found ? 'found' : 'missing' });
    } else if (c.type === 'command') {
      const tokens = splitCommand(c.text);
      if (!tokens || tokens.length === 0) {
        claims.push({ ...base, status: 'stale', reason: 'command could not be parsed' });
        continue;
      }
      const head = tokens[0];
      if (!KNOWN_CMDS.has(head)) {
        claims.push({ ...base, status: 'stale', reason: `unknown command '${head}'` });
        continue;
      }
      // npm run <script> check
      if ((head === 'npm' || head === 'yarn' || head === 'pnpm') && tokens[1] === 'run' && tokens[2]) {
        const script = tokens[2];
        if (pkg && pkg.scripts) {
          if (!(script in pkg.scripts)) {
            claims.push({ ...base, status: 'stale', reason: `script '${script}' not in package.json`, expected: Object.keys(pkg.scripts).join(', ') || '(none)', actual: script });
            continue;
          }
        }
      }
      claims.push({ ...base, status: 'ok' });
    } else if (c.type === 'version') {
      if (pkg && pkg.version) {
        const match = c.text === pkg.version;
        claims.push({ ...base, status: match ? 'ok' : 'stale', reason: match ? undefined : `version drift: doc says ${c.text}, package.json says ${pkg.version}`, expected: pkg.version, actual: c.text });
      } else {
        claims.push({ ...base, status: 'unknown', reason: 'no package.json version to compare against' });
      }
    } else {
      claims.push({ ...base, status: 'unknown', reason: 'snippet not verified' });
    }
  }

  const summary: CheckSummary = { total: claims.length, ok: 0, stale: 0, unknown: 0 };
  for (const c of claims) summary[c.status]++;
  return { root, claims, summary };
}
