import { describe, expect, it } from 'vitest';
import { getScreenStrokeWidth, getStoredStrokeWidth } from './stroke-scale';

describe('brush width is fixed on screen when a stroke is created, then scales with the canvas', () => {
  it('drawn at 5x looks like the selected size at 5x and becomes thinner when zoomed out', () => {
    const storedWidth = getStoredStrokeWidth(32, 5);
    expect(storedWidth).toBe(6.4);
    expect(getScreenStrokeWidth(storedWidth, 5)).toBeCloseTo(32);
    expect(getScreenStrokeWidth(storedWidth, 1)).toBeCloseTo(6.4);
  });

  it('drawn at 1x looks like the selected size at 1x and becomes thicker when zoomed in', () => {
    const storedWidth = getStoredStrokeWidth(32, 1);
    expect(storedWidth).toBe(32);
    expect(getScreenStrokeWidth(storedWidth, 1)).toBe(32);
    expect(getScreenStrokeWidth(storedWidth, 5)).toBe(160);
  });

  it('keeps the selected on-screen width at the zoom level where a stroke begins', () => {
    for (const zoom of [0.25, 0.5, 1, 2, 5, 8]) {
      const storedWidth = getStoredStrokeWidth(24, zoom);
      expect(getScreenStrokeWidth(storedWidth, zoom)).toBeCloseTo(24);
    }
  });
});
