import { drawLine } from './text';
import type { CounterProps } from './types';

/** How many of a job's Pods are placed: the job's chip, then "placed/needed". y is the baseline of the count. */
export function drawCounter(context: CanvasRenderingContext2D, { x, y, job, placed, needed }: CounterProps): void {
  context.fillStyle = job.color;
  context.beginPath();
  context.roundRect(x, y - 44, 140, 58, 8);
  context.fill();
  drawLine(context, { text: job.name, role: 'mono', size: 36, x: x + 70, y: y - 2, color: job.onColor, align: 'center' });
  drawLine(context, { text: `${placed}/${needed}`, role: 'display', size: 60, x: x + 158, y: y + 4 });
}
