import { describe, it, expect } from 'vitest';
import { VERSION } from '../src/core/index.js';

describe('smoke', () => {
  it('core exports a version', () => {
    expect(VERSION).toBe('0.1.0');
  });
});
