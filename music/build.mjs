// Builds music/track.wav from a CC0 recording (see SOURCES.md): one 16-bar phrase, time-stretched
// to last exactly as long as the film and closed into a loop with a short crossfade just before
// its first downbeat, then mastered to -16 LUFS.
//
//   npm run music
//
// Needs ffmpeg built with the rubberband filter.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onsets, tempo } from './lib/analysis.mjs';
import { SR, sec } from './lib/dsp.mjs';
import { ffmpeg, master } from './lib/master.mjs';
import { readWav, writeWav } from './lib/wav.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, '.cache');
const OUTPUT = join(HERE, 'track.wav');
const SOURCE_URL = 'https://opengameart.org/sites/default/files/Komiku_-_03_-_Champ_de_tournesol_0.mp3';
const SOURCE_SHA256 = '1cd0a1029eadfa6d1bb0b200019e8c4ad761582b78176a2c7750afa5ed5c694e';

const SECONDS = 22;
const N = SECONDS * SR;
const BEATS = 64;
// The phrase that starts on bar 35 of the track. The bar before it and the bar before the next
// phrase sound most alike, and its level at the end matches its level at the start.
const PHRASE_START_GUESS = 52.71;
const XFADE = 0.25;
// The loop starts this far before the downbeat, so the first attack is whole.
const LEAD = 0.015;

async function fetchSource() {
  const file = join(CACHE, 'champ-de-tournesol.mp3');
  if (!existsSync(file)) {
    const response = await fetch(SOURCE_URL);
    if (!response.ok) throw new Error(`Downloading ${SOURCE_URL} failed with status ${response.status}.`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
  if (hash !== SOURCE_SHA256) throw new Error(`${file} has SHA-256 ${hash}, expected ${SOURCE_SHA256}.`);
  return file;
}

mkdirSync(CACHE, { recursive: true });
const source = await fetchSource();
const decoded = join(CACHE, 'champ-48k.wav');
if (!existsSync(decoded)) ffmpeg(['-y', '-i', source, '-af', 'aresample=48000:resampler=soxr:precision=28', '-c:a', 'pcm_f32le', decoded]);
const src = readWav(decoded).channels;
const monoOf = ([a, b]) => a.map((v, i) => 0.5 * (v + b[i]));

const srcF = onsets(monoOf(src));
const bpm = tempo(srcF.flux, srcF.hopSeconds, 140, 180)[0].bpm;
const hop = srcF.hopSeconds;

/** The strongest onset within `reach` seconds of `centre`. */
function strongest(F, centre, reach) {
  let best = Math.round(centre / F.hopSeconds);
  for (let f = Math.round((centre - reach) / F.hopSeconds); f <= Math.round((centre + reach) / F.hopSeconds); f++) if (F.flux[f] > F.flux[best]) best = f;
  // Flux frame f compares windows centred near f * hop + N / 2.
  return best * F.hopSeconds + 1024 / SR;
}

/** The lag, in seconds, that best lines up the onsets around `centreA` in A with those around `centreB` in B. */
function align(envA, envB, centreA, centreB, span, reach) {
  const a0 = Math.round((centreA - span) / hop), n = Math.round((2 * span) / hop);
  const scores = [];
  for (let lag = -reach; lag <= reach; lag++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += envA[a0 + i] * (envB[Math.round(centreB / hop) - Math.round(span / hop) + lag + i] ?? 0);
    scores.push(s);
  }
  const k = scores.indexOf(Math.max(...scores));
  const [l, c, r] = [scores[k - 1] ?? scores[k], scores[k], scores[k + 1] ?? scores[k]];
  const frac = (0.5 * (l - r)) / (l - 2 * c + r || 1);
  return (k - reach + frac) * hop;
}

const s0 = strongest(srcF, PHRASE_START_GUESS, 0.04);
const L0 = (BEATS * 60) / bpm;
let Lsrc = L0 + align(srcF.flux, srcF.flux, s0, s0 + L0, 3, 8);

/**
 * Stretches the phrase with 2 s either side, finds where its start landed (the stretcher has
 * latency), and measures how far the next phrase's downbeat is from exactly N samples later.
 */
function stretch(Ls) {
  const ratio = Ls / SECONDS;
  const from = sec(s0 - 2), to = sec(s0 + Ls + 2);
  const region = join(CACHE, 'region.wav');
  const out = join(CACHE, 'stretched.wav');
  writeWav(region, src.map((c) => c.slice(from, to)), { float: true });
  ffmpeg(['-y', '-i', region, '-af', `rubberband=tempo=${ratio.toFixed(8)}:transients=mixed:pitchq=quality:channels=together:window=standard`, '-c:a', 'pcm_f32le', out]);
  const y = readWav(out).channels;
  const yF = onsets(monoOf(y));
  const mapped = new Float32Array(yF.frames);
  for (let f = 0; f < yF.frames; f++) mapped[f] = srcF.flux[Math.round((from / SR + f * hop * ratio) / hop)] ?? 0;
  const latency = align(mapped, yF.flux, 11, 11, 10, 12);
  const start = 2 / ratio + latency;
  const mismatch = align(yF.flux, yF.flux, start, start + SECONDS, 1.5, 6);
  return { y, ratio, start, mismatch };
}

let st = stretch(Lsrc);
for (let pass = 0; pass < 3 && Math.abs(st.mismatch) > 0.0015; pass++) {
  Lsrc += st.mismatch * st.ratio;
  st = stretch(Lsrc);
}

const a = sec(st.start - LEAD);
const X = sec(XFADE);
const loop = [new Float32Array(N), new Float32Array(N)];
for (let c = 0; c < 2; c++) {
  for (let i = 0; i < N; i++) {
    if (i < N - X) loop[c][i] = st.y[c][a + i];
    else {
      // The end of the phrase hands over to the bar before its start, so the last sample runs
      // straight into the first.
      const u = (i - (N - X)) / X;
      loop[c][i] = st.y[c][a + i] * Math.cos((u * Math.PI) / 2) + st.y[c][a + i - N] * Math.sin((u * Math.PI) / 2);
    }
  }
}

const result = master(loop, CACHE, { target: -16, ceilingDbtp: -1.5 });
const { clipped } = writeWav(OUTPUT, result.out, { seed: 303 });
if (clipped > 0) throw new Error(`${clipped} samples clipped.`);
console.log(`${OUTPUT}: ${bpm.toFixed(2)} BPM in the source, stretched by ${st.ratio.toFixed(5)}, ${result.lufs} LUFS, true peak ${result.truePeak} dBTP`);
