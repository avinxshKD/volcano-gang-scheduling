import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { limit } from './dsp.mjs';
import { writeWav } from './wav.mjs';

export function ffmpeg(args) {
  const run = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(run.stderr);
  return run.stderr;
}

/** Integrated loudness and true peak by ffmpeg's EBU R128 meter. */
export function measure(file) {
  const log = ffmpeg(['-i', file, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const tail = log.slice(log.lastIndexOf('Summary:'));
  return {
    lufs: Number(tail.match(/I:\s+(-?[\d.]+) LUFS/)[1]),
    truePeak: Number(tail.match(/True peak:\s+Peak:\s+(-?[\d.]+) dBFS/)[1]),
  };
}

/**
 * Runs a stateful stereo process on a loop as if it had been playing forever: the loop is fed
 * `copies` times and pass `keep` is returned.
 */
function loopProcess([L, R], fn, copies, keep) {
  const n = L.length;
  const a = new Float32Array(n * copies);
  const b = new Float32Array(n * copies);
  for (let k = 0; k < copies; k++) {
    a.set(L, k * n);
    b.set(R, k * n);
  }
  const [x, y] = fn([a, b]);
  return [x.slice(keep * n, (keep + 1) * n), y.slice(keep * n, (keep + 1) * n)];
}

/**
 * Brings a loop to `target` LUFS with its true peak at or below `ceilingDbtp`, adjusting gain and
 * limiter ceiling against ffmpeg's measurement.
 */
export function master([L, R], scratchDir, { target, ceilingDbtp }) {
  const tmp = join(scratchDir, 'master.wav');
  let gainDb = 0;
  let limitDb = ceilingDbtp - 0.3;
  let out, m;
  for (let pass = 0; pass < 12; pass++) {
    const g = 10 ** (gainDb / 20);
    const a = L.map((v) => v * g);
    const b = R.map((v) => v * g);
    // The middle of three copies: the limiter sees the loop's start ahead of its end, so the gain
    // is continuous across the seam.
    out = loopProcess([a, b], ([x, y]) => {
      limit(x, y, 10 ** (limitDb / 20), { lookaheadMs: 3, releaseMs: 180 });
      return [x, y];
    }, 3, 1);
    writeWav(tmp, out, { float: true });
    m = measure(tmp);
    const dl = target - m.lufs;
    const tpOver = m.truePeak - ceilingDbtp;
    if (Math.abs(dl) <= 0.1 && tpOver <= 0) break;
    gainDb += dl;
    if (tpOver > 0) limitDb -= tpOver + 0.05;
  }
  return { out, gainDb, ...m };
}
