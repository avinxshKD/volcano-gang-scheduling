import { exposeCapture } from './capture';
import { drawGuides } from './guides';
import { startPreview } from './preview';
import { Film } from './render/film';
import { SCENE_DRAWINGS } from './scenes';
import { loadFonts } from './text/fonts';
import { Timeline } from './timeline/timeline';
import { FPS, SCENES } from './timing';

// ?capture          frame-by-frame mode for the scripts
// ?guides           outline the text-safe area
// ?t=2.5 or ?frame=150, with ?paused, to hold one moment
async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  await loadFonts();
  const timeline = new Timeline(SCENES, FPS);
  const film = new Film(timeline, SCENE_DRAWINGS, params.has('guides') ? drawGuides : undefined);
  const app = document.getElementById('app')!;
  app.append(film.canvas);

  if (params.has('capture')) {
    document.body.classList.add('capture');
    exposeCapture(film);
    return;
  }
  const readout = document.createElement('p');
  readout.className = 'readout';
  app.append(readout);
  const seconds = params.get('t');
  startPreview(film, readout, {
    startFrame: seconds !== null ? Math.round(Number(seconds) * FPS) : Number(params.get('frame') ?? 0),
    paused: params.has('paused'),
  });
}

main().catch((error: unknown) => {
  const message = document.createElement('pre');
  message.className = 'failure';
  message.textContent = error instanceof Error ? error.message : String(error);
  document.body.append(message);
  throw error;
});
