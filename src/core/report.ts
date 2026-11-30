import type { CheckResult, CheckedClaim } from './checker.js';
import type { Suggestion } from './suggester.js';

export interface ReportData {
  root: string;
  summary: { total: number; ok: number; stale: number; unknown: number };
  claims: CheckedClaim[];
  suggestions: Suggestion[];
}

export function buildReport(result: CheckResult, suggestions: Suggestion[] = []): ReportData {
  return { root: result.root, summary: result.summary, claims: result.claims, suggestions };
}

export function toJson(report: ReportData): string {
  return JSON.stringify(report, null, 2);
}

function statusIcon(s: string): string {
  return s === 'ok' ? '✅' : s === 'stale' ? '❌' : '❓';
}

function escapeCell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function toMarkdown(report: ReportData): string {
  const { summary, claims, suggestions, root } = report;
  const lines: string[] = [];
  lines.push('# DocPilot Freshness Report');
  lines.push('');
  lines.push(`**Root:** \`${root}\``);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Total claims: **${summary.total}**`);
  lines.push(`- ✅ ok: **${summary.ok}**`);
  lines.push(`- ❌ stale: **${summary.stale}**`);
  lines.push(`- ❓ unknown: **${summary.unknown}**`);
  lines.push('');

  lines.push('## Claims');
  lines.push('');
  if (claims.length === 0) {
    lines.push('_No claims found._');
  } else {
    lines.push('| Status | Type | Claim | File | Line | Reason |');
    lines.push('|--------|------|-------|------|------|--------|');
    for (const c of claims) {
      lines.push(`| ${statusIcon(c.status)} ${c.status} | ${c.type} | \`${escapeCell(c.text)}\` | ${escapeCell(c.file)} | ${c.line} | ${escapeCell(c.reason ?? '')} |`);
    }
  }
  lines.push('');

  lines.push('## Suggested Fixes');
  lines.push('');
  if (suggestions.length === 0) {
    lines.push('_No suggestions._');
  } else {
    for (const s of suggestions) {
      lines.push(`### ${s.id} — ${s.type} (${s.file}:${s.line})`);
      lines.push('');
      lines.push(`**${s.reason}**`);
      lines.push('');
      lines.push('```diff');
      lines.push(s.diff);
      lines.push('```');
      lines.push('');
    }
  }

  return lines.join('\n');
}
