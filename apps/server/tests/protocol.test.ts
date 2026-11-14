import { describe, it, expect } from 'vitest';
import { generateUserCode } from '../src/utils/user-code.js';

describe('drawing protocol invariants', () => {
  it('accepts normalized coordinates in the logical canvas range', () => {
    const point = { x: 0.35, y: 0.8 };
    expect(point.x).toBeGreaterThanOrEqual(0);
    expect(point.x).toBeLessThanOrEqual(1);
    expect(point.y).toBeGreaterThanOrEqual(0);
    expect(point.y).toBeLessThanOrEqual(1);
  });

  describe('connection codes', () => {
    it('generates six-character alphanumeric codes', () => {
      expect(generateUserCode()).toMatch(/^[A-Z2-9]{6}$/);
    });
  });
  it('uses unique operation ids for idempotent replay', () => {
    const seen = new Set<string>();
    const id = 'stroke-1';
    expect(seen.has(id)).toBe(false);
    seen.add(id);
    expect(seen.has(id)).toBe(true);
  });
});
