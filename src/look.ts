export const PAPER = '#f5f1e6';
export const INK = '#2a1f1b';
/** Used for a stalled Pod and nothing else. */
export const STALL = '#d13a1b';

export interface Job {
  name: string;
  color: string;
  /** The colour of text set on top of color. */
  onColor: string;
}

export const JOBS: Job[] = [
  { name: 'job-a', color: '#1f5fa6', onColor: PAPER },
  { name: 'job-b', color: '#e2a21e', onColor: INK },
];

/** How often the grain and the ink edges are re-rolled. Below the frame rate it reads as printed, not as noise. */
export const GRAIN_FPS = 10;
/** Strength of the per-pixel grain, as a fraction of full brightness. */
export const GRAIN_AMOUNT = 0.045;
/**
 * How much the paper's tooth thins solid ink, from 0 (flat fill) upward. A filled area comes out
 * lighter than the colour it was drawn in by about half this fraction of the way to paper.
 */
export const INK_BREAKUP = 0.14;
/** How far ink edges wander, in pixels. */
export const EDGE_ROUGHNESS = 1.3;
