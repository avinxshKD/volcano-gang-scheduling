import { drawLine } from './text';
import { pressed } from './transition';
import type { PodGroupProps } from './types';

const TAG_WIDTH = 356;
const ROPE_CORNER = 14;
const ROPE_DROP = 44;

const stampWidth = (word: string) => 34 + word.length * 22;

/** The phase word in a tilted box, centred on (x, y). */
function phaseStamp(context: CanvasRenderingContext2D, x: number, y: number, word: string, fill: string, ink: string): void {
  const width = stampWidth(word);
  context.save();
  context.translate(x, y);
  context.rotate((-4 * Math.PI) / 180);
  context.fillStyle = fill;
  context.beginPath();
  context.roundRect(-width / 2, -32, width, 64, 8);
  context.fill();
  drawLine(context, { text: word, role: 'display', size: 48, x: 0, y: 17, color: ink, align: 'center' });
  context.restore();
}

/**
 * A PodGroup: a rope over its Pods with a tag naming the group and its minMember.
 * The tag grows to the right to make room as a phase stamp is pressed on.
 */
export function drawPodGroup(context: CanvasRenderingContext2D, { left, right, y, job, minMember, phase, stamp = 1 }: PodGroupProps): void {
  context.save();
  context.strokeStyle = job.color;
  context.lineWidth = 8;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(left, y + ROPE_DROP);
  context.arcTo(left, y, left + ROPE_CORNER, y, ROPE_CORNER);
  context.arcTo(right, y, right, y + ROPE_CORNER, ROPE_CORNER);
  context.lineTo(right, y + ROPE_DROP);
  context.stroke();

  const room = phase ? (stampWidth(phase) + 4) * Math.min(1, Math.max(0, stamp)) : 0;
  const tagLeft = (left + right) / 2 - (TAG_WIDTH + room) / 2;
  context.fillStyle = job.color;
  context.beginPath();
  context.roundRect(tagLeft, y - 52, TAG_WIDTH + room + 12, 104, 12);
  context.fill();
  drawLine(context, { text: `PodGroup ${job.name}`, role: 'mono', size: 36, x: tagLeft + 24, y: y - 8, color: job.onColor });
  drawLine(context, { text: `minMember: ${minMember}`, role: 'mono', size: 36, x: tagLeft + 24, y: y + 36, color: job.onColor });
  if (phase) {
    const x = tagLeft + TAG_WIDTH + stampWidth(phase) / 2;
    pressed(context, x, y, stamp, () => phaseStamp(context, x, y, phase, job.onColor, job.color));
  }
  context.restore();
}
