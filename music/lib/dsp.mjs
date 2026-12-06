export const SR = 48000;

export const sec = (s) => Math.round(s * SR);

/** mulberry32: a small seeded PRNG, uniform in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sliding minimum of `values` over [i - radius, i + radius]. */
function slidingMin(values, radius) {
  const n = values.length;
  const out = new Float32Array(n);
  const q = new Int32Array(n);
  let head = 0, tail = 0, next = 0;
  for (let i = 0; i < n; i++) {
    for (; next < n && next <= i + radius; next++) {
      while (tail > head && values[q[tail - 1]] >= values[next]) tail--;
      q[tail++] = next;
    }
    while (q[head] < i - radius) head++;
    out[i] = values[q[head]];
  }
  return out;
}

/**
 * Stereo-linked look-ahead peak limiter, in place. The gain is a sliding minimum, released
 * upwards, then averaged over a window no wider than the minimum's, so no sample can pass the
 * ceiling. Returns the lowest gain.
 */
export function limit(L, R, ceiling, { lookaheadMs = 4, releaseMs = 150 } = {}) {
  const n = L.length;
  const radius = Math.max(1, sec(lookaheadMs / 1000));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) need[i] = Math.min(1, ceiling / Math.max(Math.abs(L[i]), Math.abs(R[i]), 1e-12));
  const m = slidingMin(need, radius);
  const rc = 1 - Math.exp(-1 / ((releaseMs / 1000) * SR));
  let g = m[0];
  for (let i = 0; i < n; i++) {
    g = m[i] < g ? m[i] : g + (m[i] - g) * rc;
    m[i] = g;
  }
  const at = (j) => m[Math.min(n - 1, Math.max(0, j))];
  const width = 2 * radius + 1;
  let sum = 0;
  for (let j = -radius; j <= radius; j++) sum += at(j);
  let lowest = 1;
  for (let i = 0; i < n; i++) {
    const h = sum / width;
    lowest = Math.min(lowest, h);
    L[i] *= h;
    R[i] *= h;
    sum += at(i + radius + 1) - at(i - radius);
  }
  return lowest;
}
