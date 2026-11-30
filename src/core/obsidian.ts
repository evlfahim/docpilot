import type { ReportData } from './report.js';

export interface ObsidianExportResult {
  notePath: string;
  noteName: string;
}

function statusIcon(s: string): string {
  return s === 'ok' ? '✅' : s === 'stale' ? '❌' : '❓';
}

export function toObsidianNote(report: ReportData, repoLabel?: string): string {
  const { summary, claims, suggestions, root } = report;
  const date = new Date().toISOString().slice(0, 10);
  const lines: string[] = [];
  lines.push('---');
  lines.push('type: docpilot-freshness');
  lines.push(`repo: "${root}"`);
  lines.push(`date: ${date}`);
  lines.push('tags: [docpilot, freshness]');
  lines.push('---');
  lines.push('');
  lines.push('# DocPilot Freshness');
  lines.push('');
  lines.push(`**Repo:** \`${repoLabel ?? root}\``);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Total claims: **${summary.total}**`);
  lines.push(`- ✅ ok: **${summary.ok}**`);
  lines.push(`- ❌ stale: **${summary.stale}**`);
  lines.push(`- ❓ unknown: **${summary.unknown}**`);
  lines.push('');
  lines.push('## Stale Claims');
  lines.push('');
  const stale = claims.filter(c => c.status === 'stale');
  if (stale.length === 0) {
    lines.push('_No stale claims. 🎉_');
  } else {
    for (const c of stale) {
      lines.push(`- ❌ \`${c.text}\` (${c.type}) — ${c.file}:${c.line}${c.reason ? ` — ${c.reason}` : ''}`);
    }
  }
  lines.push('');
  lines.push('## Suggested Fixes');
  lines.push('');
  if (suggestions.length === 0) {
    lines.push('_No suggestions._');
  } else {
    for (const s of suggestions) {
      lines.push(`- **${s.id}** (${s.type}): ${s.reason} — \`${s.file}:${s.line}\``);
    }
  }
  lines.push('');
  lines.push('## All Claims');
  lines.push('');
  lines.push('| Status | Type | Claim | File | Line |');
  lines.push('|--------|------|-------|------|------|');
  for (const c of claims) {
    const text = c.text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
    lines.push(`| ${statusIcon(c.status)} ${c.status} | ${c.type} | \`${text}\` | ${c.file} | ${c.line} |`);
  }
  lines.push('');
  return lines.join('\n');
}

export async function exportObsidian(vaultPath: string, report: ReportData, noteName = 'DocPilot Freshness.md'): Promise<ObsidianExportResult> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const absVault = path.resolve(vaultPath);
  const stat = await fs.stat(absVault).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(`Vault not found or not a directory: ${vaultPath}`);
  const notePath = path.join(absVault, noteName);
  await fs.writeFile(notePath, toObsidianNote(report), 'utf8');
  return { notePath, noteName };
}
