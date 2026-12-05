import { INK } from '../look';
import { SAFE_MARGIN, SIZE } from '../stage';
import { fontFor } from '../text/fonts';
import type { TextLine } from './types';

export const SAFE_LEFT = SAFE_MARGIN;
export const SAFE_RIGHT = SIZE - SAFE_MARGIN;
export const CENTRE = SIZE / 2;

const HEADER_BASELINE = 122;
const HEADER_RULE = 148;

function applyFont(context: CanvasRenderingContext2D, { role, size, align = 'left' }: TextLine): void {
  const { family, weight, fallback } = fontFor(role);
  context.font = `${weight} ${size}px "${family}", ${fallback}`;
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  // Without this the browser fits small text to the pixel grid, which changes line widths with size.
  context.textRendering = 'geometricPrecision';
}

export function drawLine(context: CanvasRenderingContext2D, line: TextLine): void {
  context.save();
  applyFont(context, line);
  context.fillStyle = line.color ?? INK;
  context.fillText(line.text, line.x, line.y);
  context.restore();
}

export function lineWidth(context: CanvasRenderingContext2D, line: TextLine): number {
  context.save();
  applyFont(context, line);
  const { width } = context.measureText(line.text);
  context.restore();
  return width;
}

export function drawRule(context: CanvasRenderingContext2D, y: number): void {
  context.fillStyle = INK;
  context.fillRect(SAFE_LEFT, y, SAFE_RIGHT - SAFE_LEFT, 6);
}

export function drawHeader(context: CanvasRenderingContext2D, title: string, size: number): void {
  drawLine(context, { text: title, role: 'display', size, x: SAFE_LEFT, y: HEADER_BASELINE });
  drawRule(context, HEADER_RULE);
}
