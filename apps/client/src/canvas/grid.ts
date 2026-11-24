/**
 * Returns a readable 1-2-5 grid scale for the current viewport zoom.
 * Coordinates are visual canvas units; this never changes stored stroke data.
 */
export function getAdaptiveGridScale(zoom: number) {
  const baseSpacing = 48 * Math.max(zoom, 0.001);
  const targetStep = 56 / baseSpacing;
  const magnitude = Math.pow(10, Math.floor(Math.log10(targetStep)));
  const candidates = [1, 2, 5, 10].map((value) => value * magnitude);
  const majorStep = candidates.reduce((best, value) =>
    Math.abs(Math.log((value * baseSpacing) / 56)) <
    Math.abs(Math.log((best * baseSpacing) / 56))
      ? value
      : best,
  candidates[0]);
  const minorStep = baseSpacing >= 12 ? Math.min(1, majorStep) : majorStep;
  return {
    baseSpacing,
    majorStep,
    minorStep,
    lineSpacing: baseSpacing * minorStep,
    majorSpacing: baseSpacing * majorStep,
  };
}
