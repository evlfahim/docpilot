export type ClaimType = 'command' | 'symbol' | 'version' | 'snippet';

export interface Claim {
  id: string;
  type: ClaimType;
  text: string;
  file: string; // repo-relative path
  line: number; // 1-based line in file
  context: string; // surrounding line text
}

export interface ScanResult {
  root: string;
  docs: string[];
  claims: Claim[];
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);
const COMMAND_RE = /^(?:npm|npx|yarn|pnpm|bun|node|git|deno|cargo|pip|python3?|docker|make|tsc)\b/;
const VERSION_RE = /\b(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)\b/;
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

async function walk(dir: string, root: string, out: string[]): Promise<void> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      await walk(full, root, out);
    } else if (e.isFile() && /\.(md|mdx|markdown)$/i.test(e.name)) {
      out.push(path.relative(root, full));
    }
  }
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text[i] === '\n') line++;
  return line;
}

export async function scanRepo(root: string): Promise<ScanResult> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const absRoot = path.resolve(root);
  const docs: string[] = [];
  await walk(absRoot, absRoot, docs);
  // Prefer README at root first
  docs.sort((a, b) => (a === 'README.md' ? -1 : b === 'README.md' ? 1 : a.localeCompare(b)));

  const claims: Claim[] = [];
  let n = 0;
  const push = (type: ClaimType, text: string, file: string, line: number, context: string) => {
    claims.push({ id: `c${++n}`, type, text, file, line, context: context.trim().slice(0, 200) });
  };

  for (const rel of docs) {
    const full = path.join(absRoot, rel);
    let content: string;
    try { content = await fs.readFile(full, 'utf8'); } catch { continue; }
    const lines = content.split('\n');

    // fenced code blocks
    let inFence = false;
    let fenceLang = '';
    let fenceStart = 0;
    let fenceBuf: string[] = [];
    const flushFence = () => {
      if (!inFence) return;
      const body = fenceBuf.join('\n').trim();
      if (body) {
        const firstLine = fenceBuf.find(l => l.trim()) ?? '';
        const isCmd = /^(bash|sh|shell|zsh|console|terminal)$/i.test(fenceLang) || COMMAND_RE.test(firstLine.trim());
        if (isCmd) {
          for (const l of fenceBuf) {
            const t = l.trim();
            if (t && !t.startsWith('#')) push('command', t, rel, fenceStart + 1, t);
          }
        } else {
          push('snippet', body, rel, fenceStart + 1, `\`\`\`${fenceLang}`);
        }
      }
      inFence = false; fenceBuf = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fenceMatch = line.match(/^\s*```(\w*)/);
      if (fenceMatch) {
        if (inFence) flushFence();
        else { inFence = true; fenceLang = fenceMatch[1]; fenceStart = i + 1; fenceBuf = []; }
        continue;
      }
      if (inFence) { fenceBuf.push(line); continue; }

      // inline code spans
      const inlineRe = /`([^`\n]+)`/g;
      let m: RegExpExecArray | null;
      while ((m = inlineRe.exec(line)) !== null) {
        const code = m[1].trim();
        const lineNo = i + 1;
        const ver = code.match(VERSION_RE);
        if (COMMAND_RE.test(code)) {
          push('command', code, rel, lineNo, line);
        } else if (ver && ver[0] === code) {
          push('version', ver[1], rel, lineNo, line);
        } else if (IDENT_RE.test(code)) {
          push('symbol', code, rel, lineNo, line);
        } else if (ver) {
          push('version', ver[1], rel, lineNo, line);
        }
      }

      // bare versions in prose (not inside inline code)
      const bareRe = /(?<!`)\b(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/g;
      let bm: RegExpExecArray | null;
      while ((bm = bareRe.exec(line)) !== null) {
        // skip if inside an inline-code span
        const before = line.slice(0, bm.index);
        if ((before.match(/`/g) || []).length % 2 === 1) continue;
        push('version', bm[1], rel, i + 1, line);
      }
    }
    if (inFence) flushFence();
  }

  // dedupe identical claims
  const seen = new Set<string>();
  const deduped: Claim[] = [];
  for (const c of claims) {
    const key = `${c.type}|${c.text}|${c.file}|${c.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }

  return { root: absRoot, docs, claims: deduped };
}
