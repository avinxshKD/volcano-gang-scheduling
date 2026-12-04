import type { Moment } from '../timeline/timeline';

export interface SceneFrame {
  context: CanvasRenderingContext2D;
  at: Moment;
}

/** Draws flat artwork onto a cleared, transparent layer. The paper pass adds paper, grain and rough edges. */
export type DrawScene = (frame: SceneFrame) => void;
