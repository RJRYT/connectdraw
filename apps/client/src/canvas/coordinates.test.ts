import { describe, it, expect } from 'vitest';
function normalize(x: number, y: number, left: number, top: number, width: number, height: number) {
  return { x: (x - left) / width, y: (y - top) / height };
}
describe('normalized pointer coordinates', () => {
  it('maps the canvas center to 0.5, 0.5', () =>
    expect(normalize(150, 100, 50, 0, 200, 200)).toEqual({ x: 0.5, y: 0.5 }));
});
