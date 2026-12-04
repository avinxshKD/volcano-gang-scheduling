// Saves single frames of the film as PNGs in stills/, each with a 390 px wide copy
// that shows how it reads on a phone.
//
//   npm run still -- --t 8.0             the frame at 8.0 s
//   npm run still -- --t 2,5.5,8         several moments
//   npm run still -- --t 8.0 --guides    with the text-safe outline drawn in
//
// Needs ffmpeg on PATH and Microsoft Edge.

import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { flag, option, root, runScript, toolVersion, withStudio } from './lib/capture.mjs';

const outDir = join(root, 'stills');
const PHONE_WIDTH = 390;

function writeStill(pixels, size, name) {
  const full = join(outDir, `${name}.png`);
  const phone = join(outDir, `${name}-${PHONE_WIDTH}.png`);
  const result = spawnSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${size}x${size}`, '-i', '-',
      // WebGL hands pixels over bottom row first.
      '-filter_complex', `[0:v]vflip,format=rgb24,split[full][copy];[copy]scale=${PHONE_WIDTH}:-1:flags=lanczos[phone]`,
      '-map', '[full]', '-frames:v', '1', full,
      '-map', '[phone]', '-frames:v', '1', phone,
    ],
    { input: pixels, stdio: ['pipe', 'inherit', 'inherit'] },
  );
  if (result.error || result.status !== 0) throw new Error(`ffmpeg could not write ${full}.`);
  console.log(`  ${full}`);
}

async function main() {
  const times = (option('t') ?? '').split(',').filter(Boolean).map(Number);
  if (times.length === 0 || times.some((time) => !(time >= 0))) {
    throw new Error('Give the moment in seconds, for example: npm run still -- --t 8.0');
  }

  const guides = flag('guides');
  toolVersion('ffmpeg');
  mkdirSync(outDir, { recursive: true });

  await withStudio(async (studio) => {
    const { frames, fps, size } = await studio.open({ guides });
    for (const time of times) {
      const frame = Math.min(Math.round(time * fps), frames - 1);
      const seconds = (frame / fps).toFixed(2).padStart(5, '0');
      writeStill(await studio.pixels(frame), size, `t${seconds}${guides ? '-guides' : ''}`);
    }
  });
}

runScript(main, 'Still');
