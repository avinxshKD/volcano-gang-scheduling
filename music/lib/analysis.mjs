// Onset strength and tempo, for finding a phrase in a recording.

import { SR } from './dsp.mjs';

const HOP = 512;
const N = 2048;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/** Spectral flux per hop: the summed rise in 40 log-spaced band energies, 60 Hz to 12 kHz. */
export function onsets(mono) {
  const frames = Math.floor((mono.length - N) / HOP);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const binHz = SR / N;
  const flux = new Float32Array(frames);
  let prev = null;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) {
      re[i] = mono[f * HOP + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    const b = new Float32Array(40);
    for (let k = 1; k < N / 2; k++) {
      const hz = k * binHz;
      if (hz >= 60 && hz < 12000) {
        const band = Math.min(39, Math.floor((40 * Math.log(hz / 60)) / Math.log(200)));
        const mag = Math.fround(Math.hypot(re[k], im[k]));
        b[band] += mag * mag;
      }
    }
    for (let i = 0; i < 40; i++) b[i] = Math.log10(b[i] + 1e-9);
    if (prev) {
      let s = 0;
      for (let i = 0; i < 40; i++) s += Math.max(0, b[i] - prev[i]);
      flux[f] = s;
    }
    prev = b;
  }
  return { frames, flux, hopSeconds: HOP / SR };
}

/** Tempo candidates by autocorrelation of the onset strength between lo and hi BPM, best first. */
export function tempo(flux, hopSeconds, lo, hi) {
  const mean = flux.reduce((a, v) => a + v, 0) / flux.length;
  const x = flux.map((v) => v - mean);
  const results = [];
  for (let bpm = lo; bpm <= hi; bpm += 0.05) {
    const lag = 60 / bpm / hopSeconds;
    let s = 0;
    // Summed over several multiples of the lag, so the beat grid wins rather than one lag.
    for (const m of [1, 2, 4]) {
      const L = lag * m;
      const l0 = Math.floor(L), fr = L - l0;
      for (let i = 0; i + l0 + 1 < x.length; i++) s += x[i] * ((1 - fr) * x[i + l0] + fr * x[i + l0 + 1]);
    }
    results.push({ bpm, s });
  }
  results.sort((a, b) => b.s - a.s);
  return results;
}
