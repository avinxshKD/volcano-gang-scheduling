import { readFileSync, writeFileSync } from 'node:fs';
import { SR, rng } from './dsp.mjs';

/**
 * Writes interleaved stereo. `float` writes IEEE float32 (for measuring); otherwise 24-bit PCM
 * with TPDF dither at the 24-bit LSB.
 */
export function writeWav(path, [L, R], { float = false, seed = 24 } = {}) {
  const n = L.length;
  const bytes = float ? 4 : 3;
  const data = Buffer.alloc(n * 2 * bytes);
  const r = rng(seed);
  const full = 8388607;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) {
      const v = (c === 0 ? L : R)[i];
      const at = (i * 2 + c) * bytes;
      if (float) {
        data.writeFloatLE(v, at);
      } else {
        let s = Math.round(v * full + (r() - r()));
        if (s > full || s < -full - 1) clipped++;
        s = Math.max(-full - 1, Math.min(full, s));
        data.writeIntLE(s, at, 3);
      }
    }
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(float ? 3 : 1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 2 * bytes, 28);
  header.writeUInt16LE(2 * bytes, 32);
  header.writeUInt16LE(bytes * 8, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([header, data]));
  return { clipped };
}

/** Reads a 16/24-bit PCM or float32 WAV into per-channel Float32Arrays. */
export function readWav(path) {
  const buf = readFileSync(path);
  let pos = 12;
  let fmt;
  while (pos < buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      fmt = { format: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    } else if (id === 'data') {
      const bytes = fmt.bits / 8;
      const frames = Math.floor(size / (bytes * fmt.channels));
      const ch = Array.from({ length: fmt.channels }, () => new Float32Array(frames));
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < fmt.channels; c++) {
          const at = body + (i * fmt.channels + c) * bytes;
          ch[c][i] = fmt.format === 3 ? buf.readFloatLE(at) : buf.readIntLE(at, bytes) / 2 ** (fmt.bits - 1);
        }
      }
      return { ...fmt, frames, channels: ch };
    }
    pos = body + size + (size % 2);
  }
  throw new Error(`${path}: no data chunk`);
}
