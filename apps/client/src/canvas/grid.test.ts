import { describe, expect, it } from 'vitest';
import { getAdaptiveGridScale } from './grid';

describe('adaptive grid scale', () => {
  it('uses readable 1-2-5 coordinate intervals while zooming out', () => {
    expect(getAdaptiveGridScale(1).majorStep).toBe(1);
    expect(getAdaptiveGridScale(0.5).majorStep).toBe(2);
    expect(getAdaptiveGridScale(0.25).majorStep).toBe(5);
  });

  it('uses finer coordinate intervals while zooming in', () => {
    expect(getAdaptiveGridScale(2).majorStep).toBe(0.5);
    expect(getAdaptiveGridScale(4).majorStep).toBe(0.2);
  });

  it('keeps major grid spacing near a readable screen distance', () => {
    for (const zoom of [0.25, 0.5, 1, 2, 4, 8]) {
      const { majorSpacing } = getAdaptiveGridScale(zoom);
      expect(majorSpacing).toBeGreaterThanOrEqual(38);
      expect(majorSpacing).toBeLessThanOrEqual(100);
    }
  });
});
