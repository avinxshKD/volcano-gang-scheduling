import type { Film } from './render/film';
import { SIZE } from './stage';

interface Capture {
  fps: number;
  frames: number;
  size: number;
  /** Draws one frame and returns its RGBA pixels, bottom row first, in a buffer reused between calls. */
  read(frame: number): Uint8Array;
}

declare global {
  interface Window {
    __capture?: Capture;
  }
}

/** Hands the film to the scripts that drive it frame by frame. */
export function exposeCapture(film: Film): void {
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  window.__capture = {
    fps: film.timeline.fps,
    frames: film.timeline.frames,
    size: SIZE,
    read(frame) {
      film.draw(frame);
      film.read(pixels);
      return pixels;
    },
  };
}
