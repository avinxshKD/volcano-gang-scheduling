import { INK, PAPER } from '../look';
import { drawLine } from './text';
import { TOKEN } from './token';
import type { Point, ShipProps } from './types';

const STERN = 22;
const BOW = 46;
const HULL = 122;
/** The deck sits this far below the top of the berths. */
export const DECK = TOKEN.height + 8;
export const SLOT_STEP = TOKEN.width + TOKEN.gap;

const slotX = (slot: number) => STERN + slot * SLOT_STEP;

/** The top left corner of a berth, which is where a token in it is drawn. `ship` is the ship's (x, y). */
export function slotPosition(ship: Point, slot: number): Point {
  return { x: ship.x + slotX(slot), y: ship.y };
}

/** The y of the water a ship at `shipY` floats in. */
export function waterline(shipY: number): number {
  return shipY + DECK + 88;
}

function fillPath(context: CanvasRenderingContext2D, points: [number, number][]): void {
  context.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.closePath();
  context.fill();
}

function berth(context: CanvasRenderingContext2D, x: number, lit: ShipProps['berths'][number]): void {
  context.save();
  if (lit) {
    context.strokeStyle = lit.color;
    context.lineWidth = 8;
  } else {
    context.strokeStyle = INK;
    context.lineWidth = 4;
    context.setLineDash([4, 11]);
  }
  context.beginPath();
  context.roundRect(x + 2.5, 2.5, TOKEN.width - 5, TOKEN.height - 5, 10);
  context.stroke();
  context.restore();
  drawLine(context, { text: 'GPU', role: 'mono', size: 36, x: x + TOKEN.width / 2, y: TOKEN.height / 2 + 13, align: 'center' });
}

/** A node: a ship with one berth per GPU. (x, y) is the stern end of the deck at the top of the berths. */
export function drawShip(context: CanvasRenderingContext2D, { x, y, name, berths }: ShipProps): void {
  const deckEnd = slotX(berths.length) - TOKEN.gap;
  const bow = deckEnd + BOW;
  context.save();
  context.translate(x, y);
  context.fillStyle = INK;
  context.fillRect(4, -6, 10, DECK + 6);
  fillPath(context, [[4, -6], [-14, -6], [-7, 4], [-14, 14], [4, 14]]);
  fillPath(context, [[0, DECK], [bow, DECK], [bow - 42, DECK + HULL], [18, DECK + HULL]]);
  drawLine(context, { text: name, role: 'display', size: 60, x: 28, y: DECK + 72, color: PAPER });
  drawLine(context, { text: `${berths.length} GPUs`, role: 'mono', size: 36, x: deckEnd - 2, y: DECK + 68, color: PAPER, align: 'right' });
  berths.forEach((lit, slot) => berth(context, slotX(slot), lit));
  context.restore();
}
