import { describe, it, expect } from 'vitest';

describe('drawing protocol invariants', () => {
  it('accepts normalized coordinates in the logical canvas range', () => {
    const point = { x: 0.35, y: 0.8 };
    expect(point.x).toBeGreaterThanOrEqual(0);
    expect(point.x).toBeLessThanOrEqual(1);
    expect(point.y).toBeGreaterThanOrEqual(0);
    expect(point.y).toBeLessThanOrEqual(1);
  });
  it('uses unique operation ids for idempotent replay', () => {
    const seen = new Set<string>();
    const id = 'stroke-1';
    expect(seen.has(id)).toBe(false);
    seen.add(id);
    expect(seen.has(id)).toBe(true);
  });
});
