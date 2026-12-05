import { INK, PAPER, STALL } from '../look';
import { DECK } from './ship';
import type { GangwayProps, Point } from './types';

/** How far along the deck the plank lands, from the ship's x. */
const DECK_OFFSET = 254;
/** The plank's foot is this far towards the stern from its head. */
const LEAN = 34;
const HALF_WIDTH = 30;
const RUNG_GAP = 26;

/** The middle of the plank's two ends: `foot` on the quay, `head` on the deck. */
export function gangwayPath(ship: Point, quay: number): { foot: Point; head: Point } {
  const head = { x: ship.x + DECK_OFFSET, y: ship.y + DECK };
  return { foot: { x: head.x - LEAN, y: quay }, head };
}

/** The plank from the quay up to a ship's deck. A closed gangway has a red bar across its foot. */
export function drawGangway(context: CanvasRenderingContext2D, { ship, quay, closed }: GangwayProps): void {
  const { foot, head } = gangwayPath(ship, quay);
  context.save();
  context.fillStyle = PAPER;
  context.strokeStyle = INK;
  context.lineWidth = 6;
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(head.x - HALF_WIDTH, head.y);
  context.lineTo(head.x + HALF_WIDTH, head.y);
  context.lineTo(foot.x + HALF_WIDTH, foot.y);
  context.lineTo(foot.x - HALF_WIDTH, foot.y);
  context.closePath();
  context.fill();
  context.stroke();

  context.lineWidth = 5;
  context.beginPath();
  for (let y = head.y + RUNG_GAP; y < quay - 10; y += RUNG_GAP) {
    const left = head.x - HALF_WIDTH - (LEAN * (y - head.y)) / (quay - head.y) + 8;
    context.moveTo(left, y);
    context.lineTo(left + 2 * HALF_WIDTH - 16, y);
  }
  context.stroke();

  if (closed) {
    context.fillStyle = STALL;
    context.beginPath();
    context.roundRect(foot.x - 62, quay - 34, 124, 16, 4);
    context.fill();
    context.fillStyle = INK;
    context.fillRect(foot.x - 62, quay - 44, 12, 44);
    context.fillRect(foot.x + 50, quay - 44, 12, 44);
  }
  context.restore();
}
