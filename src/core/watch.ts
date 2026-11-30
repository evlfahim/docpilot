import fs from 'node:fs/promises';
import path from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);

async function snapshot(root: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  async function walk(dir: string): Promise<void> {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        await walk(full);
      } else if (e.isFile()) {
        try {
          const st = await fs.stat(full);
          out.set(path.relative(root, full), st.mtimeMs);
        } catch { /* ignore */ }
      }
    }
  }
  await walk(root);
  return out;
}

export interface WatchOptions {
  intervalMs?: number;
  onChange: (changed: string[]) => void | Promise<void>;
}

/**
 * Poll a repo for changes to files (docs/code). Calls onChange with the list of
 * changed/added/removed relative paths whenever the snapshot differs.
 * Returns a stop function.
 */
export async function watchRepo(root: string, opts: WatchOptions): Promise<() => void> {
  const interval = opts.intervalMs ?? 500;
  let stopped = false;
  let prev = await snapshot(root);
  const timer = setInterval(async () => {
    if (stopped) return;
    try {
      const next = await snapshot(root);
      const changed: string[] = [];
      for (const [file, mtime] of next) {
        if (prev.get(file) !== mtime) changed.push(file);
      }
      for (const file of prev.keys()) {
        if (!next.has(file)) changed.push(file);
      }
      if (changed.length > 0) {
        prev = next;
        await opts.onChange(changed);
      }
    } catch { /* ignore transient errors */ }
  }, interval);
  timer.unref?.();
  return () => { stopped = true; clearInterval(timer); };
}
