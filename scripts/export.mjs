// Renders the film frame by frame, encodes it with ffmpeg and lays the music under it.
//
//   npm run export                     the whole film
//   npm run export -- --frames 120     first 120 frames only, for a quick look
//   npm run export -- --picture <mp4>  no rendering: new music under an earlier encode's picture
//
// The encode is not bit-reproducible: with -maxrate set, libx264's frame threads share rate
// control by timing, so the same frames give slightly different packets on every run. To change
// the sound of a published clip without touching its picture, use --picture.
//
// Needs ffmpeg and ffprobe on PATH, music/track.wav (npm run music), and Microsoft Edge unless
// --picture is given.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { finished, option, root, runScript, toolVersion, track, unfinishedFile, withStudio } from './lib/capture.mjs';

const outDir = join(root, 'export');

const FILE = 'volcano-gang-scheduling.mp4';
const MUSIC = join(root, 'music', 'track.wav');
/** The two streams may end this far apart, in seconds: under one AAC frame at 48 kHz. */
const END_TOLERANCE = 0.021;
const SIZE = 1080;
// The grain needs bitrate: at higher values it turns to mush.
const CRF = 16;
// X accepts at most 25 Mb/s. With these two the picture cannot exceed their sum (24 Mb) in any
// one second, which leaves room for the 192 kb/s music.
const MAX_RATE_MEGABITS = 16;
const BUFFER_MEGABITS = 8;
const PEAK_LIMIT_MEGABITS = 25;
const WRITE_TIMEOUT_SECONDS = 30;

const frameLimit = Number(option('frames')) || 0;

const digest = (buffer) => createHash('sha1').update(buffer).digest('hex');

const ffmpeg = (args, what) => {
  const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.error || result.status !== 0) throw new Error(`ffmpeg could not ${what}.`);
};

const probe = (args, file) => {
  const result = spawnSync('ffprobe', ['-v', 'error', ...args, file], { encoding: 'utf8', maxBuffer: 64 * 1048576 });
  if (result.error || result.status !== 0) throw new Error(`ffprobe could not read ${file}.`);
  return result.stdout;
};

function startEncoder(fps) {
  const picture = join(outDir, FILE.replace(/\.mp4$/, '.picture.mp4'));
  unfinishedFile(picture);

  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${SIZE}x${SIZE}`,
    '-framerate', String(fps), '-i', '-',
    '-an',
    // WebGL hands pixels over bottom row first. The primaries and transfer are stamped in the
    // filter chain because the output options alone do not reach the stream.
    '-vf', 'vflip,scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-profile:v', 'high',
    '-maxrate', `${MAX_RATE_MEGABITS}M`, '-bufsize', `${BUFFER_MEGABITS}M`,
    '-colorspace', 'bt709', '-color_range', 'tv',
    '-r', String(fps),
    picture,
  ];
  const child = track(spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] }));

  let failure = null;
  const closed = new Promise((done, fail) => {
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(`ffmpeg exited with code ${code}`))));
  });
  closed.catch((error) => (failure = error));
  child.stdin.on('error', (error) => (failure ??= error));

  // Resolves once ffmpeg has taken the frame, so frames never pile up in memory.
  const write = (pixels) =>
    new Promise((done, fail) => {
      if (failure) return fail(failure);
      const timer = setTimeout(
        () => fail(new Error(`ffmpeg did not take a frame within ${WRITE_TIMEOUT_SECONDS} s.`)),
        WRITE_TIMEOUT_SECONDS * 1000,
      );
      child.stdin.write(pixels, (error) => {
        clearTimeout(timer);
        if (error) fail(error);
        else done();
      });
    });

  const end = async () => {
    child.stdin.end();
    await closed;
    return picture;
  };

  return { write, end };
}

/**
 * Lays the music under the picture, which is copied untouched. The music is encoded as it is,
 * with no resampling or change of level, and cut to the picture's length on a quick look.
 */
function addMusic(picture, seconds) {
  const output = join(outDir, FILE);
  // Written under another name and renamed when complete, so a failed run leaves no broken clip.
  const partial = join(outDir, FILE.replace(/\.mp4$/, '.partial.mp4'));
  unfinishedFile(partial);
  ffmpeg(
    [
      '-i', picture, '-t', String(seconds), '-i', MUSIC,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
      '-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', '192k', '-ar', '48000', '-ac', '2',
      '-movflags', '+faststart', partial,
    ],
    'add the music',
  );
  renameSync(partial, output);
  finished(partial);
  return output;
}

/** Both streams start together and last as long as the film. */
function checkStreams(file, seconds) {
  const streams = probe(['-show_entries', 'stream=codec_type,start_time,duration', '-of', 'csv=p=0'], file)
    .trim()
    .split('\n')
    .map((line) => line.trim().split(','));
  for (const kind of ['video', 'audio']) {
    const stream = streams.find(([type]) => type === kind);
    if (!stream) throw new Error(`${FILE} has no ${kind} stream.`);
    const [, start, duration] = stream.map(Number);
    if (start !== 0) throw new Error(`The ${kind} in ${FILE} starts at ${start} s, not 0.`);
    if (Math.abs(duration - seconds) > END_TOLERANCE) throw new Error(`The ${kind} in ${FILE} lasts ${duration} s, not ${seconds} s.`);
  }
}

/** The average bitrate and the heaviest stretch of one second anywhere in the clip, all streams together, in megabits. */
function measureBitrate(file, seconds) {
  const packets = probe(['-show_entries', 'packet=pts_time,size', '-of', 'csv=p=0'], file)
    .split('\n')
    .map((line) => line.trim().split(',').map(Number))
    .filter(([time, size]) => Number.isFinite(time) && size > 0)
    .sort((a, b) => a[0] - b[0]);
  const megabits = (bytes) => (bytes * 8) / 1e6;
  const total = packets.reduce((sum, [, size]) => sum + size, 0);
  let window = 0;
  let first = 0;
  let peak = 0;
  let peakStart = 0;
  for (const [time, size] of packets) {
    window += size;
    while (packets[first][0] <= time - 1) window -= packets[first++][1];
    if (window > peak) {
      peak = window;
      peakStart = packets[first][0];
    }
  }
  return { average: megabits(total) / seconds, peak: megabits(peak), peakStart };
}

// Frames are drawn once and only once each, so any state carried from one frame to the next
// would go unnoticed in the clip. Drawing frame 0 again after another frame catches it.
async function checkDeterminism(studio, frames) {
  const firstDigest = digest(await studio.pixels(0));
  await studio.pixels(Math.floor(frames / 2));
  const again = await studio.pixels(0);
  if (digest(again) !== firstDigest) {
    throw new Error('Frame 0 came out differently the second time: a frame depends on more than its number.');
  }
  return again;
}

async function record(studio) {
  const { frames, fps, size } = await studio.open();
  if (size !== SIZE) throw new Error(`The film is ${size} pixels a side, expected ${SIZE}.`);
  const first = await checkDeterminism(studio, frames);

  const count = frameLimit > 0 ? Math.min(frameLimit, frames) : frames;
  const encoder = startEncoder(fps);
  const started = Date.now();
  const elapsed = () => ((Date.now() - started) / 1000).toFixed(0);

  for (let i = 0; i < count; i++) {
    const pixels = i === 0 ? first : await studio.pixels(i);
    try {
      await encoder.write(pixels);
    } catch (error) {
      throw new Error(`Frame ${i} could not be encoded: ${error.message}`);
    }
    if (i % 60 === 59 || i === count - 1) console.log(`  frame ${i + 1} of ${count} (${elapsed()} s)`);
  }

  const picture = await encoder.end();
  finish(picture, count / fps, `${count} frames at ${fps} fps, took ${elapsed()} s`);
  rmSync(picture);
  finished(picture);
}

function finish(picture, seconds, about) {
  const output = addMusic(picture, seconds);
  checkStreams(output, seconds);
  const megabytes = (statSync(output).size / 1048576).toFixed(1);
  console.log(`  ${output}  ${SIZE}x${SIZE}, ${about}, with music, ${megabytes} MB`);
  const rate = measureBitrate(output, seconds);
  console.log(
    `  bitrate: ${rate.average.toFixed(1)} Mb/s average, ${rate.peak.toFixed(1)} Mb in the heaviest second (from ${rate.peakStart.toFixed(2)} s)`,
  );
  if (rate.peak > PEAK_LIMIT_MEGABITS) {
    throw new Error(`${FILE} peaks at ${rate.peak.toFixed(1)} Mb/s, over the ${PEAK_LIMIT_MEGABITS} Mb/s that X accepts.`);
  }
}

async function main() {
  console.log(toolVersion('ffmpeg'));
  toolVersion('ffprobe');
  if (!existsSync(MUSIC)) throw new Error(`${MUSIC} is missing. Build it with npm run music.`);
  mkdirSync(outDir, { recursive: true });
  const picture = option('picture');
  if (picture) finish(resolve(picture), pictureSeconds(resolve(picture)), `picture copied from ${picture}`);
  else await withStudio(record);
}

/** How long an earlier encode's picture lasts, counted in whole frames. */
function pictureSeconds(file) {
  if (!existsSync(file)) throw new Error(`There is no picture at ${file}.`);
  const [rate, frames] = probe(['-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=r_frame_rate,nb_read_packets', '-of', 'csv=p=0'], file).trim().split(',');
  const [num, den] = rate.split('/').map(Number);
  return Number(frames) / (num / den);
}

runScript(main, 'Export');
