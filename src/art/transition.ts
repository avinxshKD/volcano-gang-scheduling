/** Draws at `amount` of full strength; nothing at 0. */
export function faded(context: CanvasRenderingContext2D, amount: number, draw: () => void): void {
  if (amount <= 0) return;
  context.save();
  context.globalAlpha *= Math.min(1, amount);
  draw();
  context.restore();
}

/**
 * Draws a mark coming down onto the page like a rubber stamp: oversized at 0, in place at 1.
 * It turns solid early, because a see-through stamp over a coloured tag reads as a muddy smear.
 */
export function pressed(context: CanvasRenderingContext2D, x: number, y: number, amount: number, draw: () => void): void {
  faded(context, amount / 0.3, () => {
    const scale = 1 + 0.25 * (1 - amount);
    context.translate(x, y);
    context.scale(scale, scale);
    context.translate(-x, -y);
    draw();
  });
}
