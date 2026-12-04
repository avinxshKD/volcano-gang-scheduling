import { SAFE_MARGIN, SIZE } from './stage';

/** Outlines the area text has to stay inside, for checking a layout. */
export function drawGuides(context: CanvasRenderingContext2D): void {
  context.lineWidth = 3;
  context.setLineDash([14, 10]);
  context.strokeStyle = '#1d8a4a';
  context.strokeRect(SAFE_MARGIN, SAFE_MARGIN, SIZE - 2 * SAFE_MARGIN, SIZE - 2 * SAFE_MARGIN);
}
