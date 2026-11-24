/** Convert a stored canvas/world-space brush width into rendered screen pixels.
 * New strokes store sliderWidth / zoomAtCreation, so the slider controls the
 * visible width at the moment the stroke is drawn and the stroke then scales
 * naturally with subsequent viewport zoom changes.
 */
export function getScreenStrokeWidth(worldWidth: number, zoom: number): number {
  return Math.max(0.1, worldWidth * zoom);
}

/** Convert the toolbar's screen-pixel brush setting into canvas/world units. */
export function getStoredStrokeWidth(screenWidth: number, zoomAtCreation: number): number {
  const safeZoom = Math.max(0.25, Math.min(8, zoomAtCreation));
  return screenWidth / safeZoom;
}
