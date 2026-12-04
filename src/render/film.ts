import { GRAIN_FPS } from '../look';
import type { DrawScene } from '../scenes/scene';
import { SIZE } from '../stage';
import type { Timeline } from '../timeline/timeline';
import { Paper } from './paper';

export type Overlay = (context: CanvasRenderingContext2D) => void;

/** Turns a frame number into pixels. Every frame depends on nothing but its number. */
export class Film {
  readonly canvas: HTMLCanvasElement;
  private readonly artwork: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly paper: Paper;

  constructor(
    readonly timeline: Timeline,
    private readonly scenes: Record<string, DrawScene>,
    private readonly overlay?: Overlay,
  ) {
    for (const name of timeline.sceneNames) {
      if (!scenes[name]) throw new Error(`Scene "${name}" has no drawing.`);
    }
    this.canvas = document.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.paper = new Paper(this.canvas);
    this.artwork = document.createElement('canvas');
    this.artwork.width = SIZE;
    this.artwork.height = SIZE;
    this.context = this.artwork.getContext('2d')!;
  }

  draw(frame: number): void {
    const at = this.timeline.at(this.timeline.timeOf(frame));
    const context = this.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    context.save();
    this.scenes[at.scene]({ context, at });
    context.restore();
    if (this.overlay) {
      context.save();
      this.overlay(context);
      context.restore();
    }
    // Counted in whole frames: seconds in floating point would re-roll at an uneven cadence.
    this.paper.draw(this.artwork, Math.floor((frame * GRAIN_FPS) / this.timeline.fps));
  }

  read(into: Uint8Array): void {
    this.paper.read(into);
  }
}
