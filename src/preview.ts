import type { Film } from './render/film';

interface PreviewOptions {
  startFrame: number;
  paused: boolean;
}

/**
 * Plays the film in real time, looping. Space pauses, the arrow keys step a frame
 * (a second with Shift), Home and End jump to either end.
 */
export function startPreview(film: Film, readout: HTMLElement, options: PreviewOptions): void {
  const { fps, frames } = film.timeline;
  const last = frames - 1;
  let frame = Math.min(Math.max(options.startFrame, 0), last);
  let paused = options.paused;
  let playStarted = performance.now() - (frame / fps) * 1000;
  let shown = -1;

  const show = (next: number) => {
    frame = next;
    if (frame === shown) return;
    shown = frame;
    film.draw(frame);
    const at = film.timeline.at(film.timeline.timeOf(frame));
    readout.textContent =
      `${at.time.toFixed(2)} s  frame ${frame} of ${last}  ${at.scene} +${at.local.toFixed(2)} s` + (paused ? '  paused' : '');
  };

  const seek = (next: number) => {
    paused = true;
    shown = -1;
    show(Math.min(Math.max(next, 0), last));
  };

  window.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? fps : 1;
    if (event.key === ' ') {
      paused = !paused;
      playStarted = performance.now() - (frame / fps) * 1000;
      shown = -1;
      show(frame);
    } else if (event.key === 'ArrowRight') seek(frame + step);
    else if (event.key === 'ArrowLeft') seek(frame - step);
    else if (event.key === 'Home') seek(0);
    else if (event.key === 'End') seek(last);
    else return;
    event.preventDefault();
  });

  const tick = (now: number) => {
    if (!paused) show(Math.floor(((now - playStarted) / 1000) * fps) % frames);
    requestAnimationFrame(tick);
  };
  show(frame);
  requestAnimationFrame(tick);
}
