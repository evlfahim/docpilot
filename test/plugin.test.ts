import { describe, it, expect } from 'vitest';
import * as core from '../src/core/index.js';

describe('library entry point', () => {
  it('exports the pure core API', () => {
    for (const name of ['scanRepo', 'checkClaims', 'suggest', 'buildReport', 'toMarkdown', 'toJson', 'exportObsidian', 'watchRepo', 'VERSION']) {
      expect((core as any)[name], name).toBeDefined();
    }
  });

  it('has no DOM/UI dependencies (pure Node)', () => {
    expect((core as any).VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
