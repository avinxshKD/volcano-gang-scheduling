import { INK } from '../look';
import { SIZE } from '../stage';
import type { HarbourProps } from './types';

const WATER = '#e2d9c1';
const WAVE = 80;
/** How far the curve's control points sit above and below the waterline. */
const SWELL = 12;
/** Where a wave starts when nothing has drifted. */
const WAVE_START = 60;
const BOLLARD_GAP = 280;
const FIRST_BOLLARD = 120;

/** The strip of water the ships sit in, and the quay edge the crews stand behind. */
export function drawHarbour(context: CanvasRenderingContext2D, { seaTop, quay, drift = 0 }: HarbourProps): void {
  const start = ((((WAVE_START + drift) % WAVE) + WAVE) % WAVE) - WAVE;
  context.fillStyle = WATER;
  context.beginPath();
  context.moveTo(start, seaTop);
  for (let x = start; x < SIZE; x += WAVE) {
    context.quadraticCurveTo(x + WAVE / 4, seaTop - SWELL, x + WAVE / 2, seaTop);
    context.quadraticCurveTo(x + (3 * WAVE) / 4, seaTop + SWELL, x + WAVE, seaTop);
  }
  context.lineTo(SIZE, quay);
  context.lineTo(start, quay);
  context.closePath();
  context.fill();

  context.fillStyle = INK;
  context.fillRect(0, quay, SIZE, 12);
  for (let x = FIRST_BOLLARD; x < SIZE; x += BOLLARD_GAP) {
    context.fillRect(x - 25, quay - 36, 50, 14);
    context.fillRect(x - 18, quay - 22, 36, 22);
  }
}
