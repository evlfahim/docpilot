import { describe, it, expect } from 'vitest';
import { buildReport, toJson, toMarkdown } from '../src/core/report.js';
import type { CheckResult } from '../src/core/checker.js';

const result: CheckResult = {
  root: '/tmp/repo',
  summary: { total: 2, ok: 1, stale: 1, unknown: 0 },
  claims: [
    { id: 'c1', type: 'version', text: '1.0.0', file: 'README.md', line: 3, context: 'v1.0.0', status: 'stale', reason: 'version drift' },
    { id: 'c2', type: 'symbol', text: 'foo', file: 'README.md', line: 5, context: 'foo', status: 'ok' },
  ],
};

const suggestions = [{
  id: 's1', claimId: 'c1', type: 'version' as const, file: 'README.md', line: 3,
  original: '1.0.0', replacement: '2.0.0', reason: 'update version',
  diff: '--- a/README.md\n+++ b/README.md\n@@ line 3 @@\n-v1.0.0\n+v2.0.0',
}];

describe('report', () => {
  it('buildReport wraps result and suggestions', () => {
    const r = buildReport(result, suggestions);
    expect(r.summary.total).toBe(2);
    expect(r.suggestions).toHaveLength(1);
  });

  it('toJson round-trips', () => {
    const r = buildReport(result, suggestions);
    const parsed = JSON.parse(toJson(r));
    expect(parsed.summary.stale).toBe(1);
    expect(parsed.claims[0].text).toBe('1.0.0');
  });

  it('toMarkdown renders summary, claims table and suggestions', () => {
    const md = toMarkdown(buildReport(result, suggestions));
    expect(md).toContain('# DocPilot Freshness Report');
    expect(md).toContain('**2**');
    expect(md).toContain('version');
    expect(md).toContain('s1');
    expect(md).toContain('```diff');
  });

  it('toMarkdown handles empty claims and suggestions', () => {
    const empty: CheckResult = { root: '/x', summary: { total: 0, ok: 0, stale: 0, unknown: 0 }, claims: [] };
    const md = toMarkdown(buildReport(empty, []));
    expect(md).toContain('_No claims found._');
    expect(md).toContain('_No suggestions._');
  });
});
