// Checks every frame of the film without a browser. The shots draw onto a stand-in canvas that
// records each token, PodGroup tag and line of text with its place on screen. It fails if
//   - two tokens overlap, or a moving chip passes over a word or over another job's tag;
//   - a token's word fades out or in over fewer than 5 frames as it folds or unfolds;
//   - a new token shows its Pending word in full for fewer than 3 frames before it folds.
// It also lists every stretch of frames in which a line of text (not on a token) moves.
//
//   npm run check

import { createServer } from 'vite';
import { root, runScript } from './lib/capture.mjs';

// The fold at which a token's word has faded out (WORD_FOLD in src/scenes/staging.ts).
const WORD_FOLD = 0.12;
const MIN_FADE_FRAMES = 5;
const MIN_SET_FRAMES = 3;

const record = {
  name: 'record-drawing',
  enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0].replace(/\\/g, '/');
    const wrap = (name, before = '', after = '') =>
      code.replace(`export function ${name}(`, `function ${name}Unrecorded(`) +
      `\nexport function ${name}(context, props) { ${before} ${name}Unrecorded(context, props); ${after} }\n`;
    if (file.endsWith('/src/art/token.ts')) {
      return wrap('drawToken', 'globalThis.drawn.tokens.push({ ...props, alpha: context.globalAlpha }); globalThis.drawn.inToken++;', 'globalThis.drawn.inToken--;');
    }
    if (file.endsWith('/src/art/podGroup.ts')) {
      return wrap('drawPodGroup', 'globalThis.drawn.groups.push({ ...props, alpha: context.globalAlpha });');
    }
    if (file.endsWith('/src/art/text.ts')) {
      return wrap(
        'drawLine',
        'if (!globalThis.drawn.inToken) { const m = context.getTransform(); globalThis.drawn.texts.push({ text: props.text, alpha: context.globalAlpha, x: m.a * props.x + m.c * props.y + m.e, y: m.b * props.x + m.d * props.y + m.f, scale: Math.hypot(m.a, m.b) }); }',
      );
    }
    if (file.endsWith('/src/text/fonts.ts')) {
      return code.replace(/export function fontFor\(role: FontRole\): LoadedRole \{/, '$& return { family: "", weight: 400, fallback: "", file: "" };');
    }
    return null;
  },
};

const multiply = (m, n) => ({
  a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d,
  e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f,
});

/** A canvas that keeps only the transform and alpha; every drawing call does nothing. */
function standInCanvas() {
  let state = { globalAlpha: 1, m: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } };
  const stack = [];
  const methods = {
    save: () => stack.push({ ...state }),
    restore: () => (state = stack.pop()),
    translate: (x, y) => (state.m = multiply(state.m, { a: 1, b: 0, c: 0, d: 1, e: x, f: y })),
    scale: (x, y) => (state.m = multiply(state.m, { a: x, b: 0, c: 0, d: y, e: 0, f: 0 })),
    rotate: (r) => (state.m = multiply(state.m, { a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 })),
    setTransform: (a, b, c, d, e, f) => (state.m = { a, b, c, d, e, f }),
    getTransform: () => state.m,
    measureText: (text) => ({ width: text.length * 20 }),
  };
  return new Proxy(methods, {
    get: (target, key) => (key in target ? target[key] : key === 'globalAlpha' ? state.globalAlpha : () => {}),
    set: (_, key, value) => {
      if (key === 'globalAlpha') state.globalAlpha = value;
      return true;
    },
  });
}

const overlaps = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
const mix = (from, to, amount) => from + (to - from) * amount;

async function main() {
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', plugins: [record] });
  try {
    const { SCENES, FPS } = await server.ssrLoadModule('/src/timing.ts');
    const { Timeline } = await server.ssrLoadModule('/src/timeline/timeline.ts');
    const { SCENE_DRAWINGS } = await server.ssrLoadModule('/src/scenes/index.ts');
    const { TOKEN, CHIP } = await server.ssrLoadModule('/src/art/token.ts');
    const timeline = new Timeline(SCENES, FPS);

    const face = (t) => {
      const c = t.compact ?? 0;
      const s = 1 - (t.leave ?? 0);
      const w = mix(TOKEN.width, CHIP.width, c) * s;
      const h = mix(TOKEN.height, CHIP.height, c) * s;
      const x = t.x + TOKEN.width / 2;
      const y = t.y + TOKEN.height / 2;
      return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
    };
    const showsWord = (t) => t.state !== 'finished' && (t.compact ?? 0) < WORD_FOLD && (t.materialize ?? 1) > 0;
    // The word sits on the body, right of the stub; 150 by 42 px covers the longest, "Completed".
    const wordBox = (t) => {
      const c = t.compact ?? 0;
      const w = mix(TOKEN.width, CHIP.width, c);
      const stub = mix(TOKEN.stub, CHIP.width, c);
      const x = t.x + TOKEN.width / 2 - w / 2 + (stub + w) / 2;
      const base = t.y + 80;
      return { l: x - 75, r: x + 75, t: base - 32, b: base + 10 };
    };
    // The tag and its rope, as drawn by src/art/podGroup.ts.
    const tagBoxes = (g) => {
      const room = g.phase ? (34 + g.phase.length * 22 + 4) * Math.min(1, Math.max(0, g.stamp ?? 1)) : 0;
      const tagLeft = (g.left + g.right) / 2 - (356 + room) / 2;
      return [
        { l: tagLeft, r: tagLeft + 356 + room + 12, t: g.y - 52, b: g.y + 52 },
        { l: g.left - 4, r: g.left + 4, t: g.y - 4, b: g.y + 48 },
        { l: g.left, r: g.right, t: g.y - 4, b: g.y + 4 },
        { l: g.right - 4, r: g.right + 4, t: g.y - 4, b: g.y + 48 },
      ];
    };

    const failures = new Map();
    const fail = (what, time) => {
      const seen = failures.get(what);
      if (seen) seen.last = time;
      else failures.set(what, { first: time, last: time });
    };
    const fades = new Map();
    const shown = new Map();
    const textRuns = [];
    const moving = new Map();
    let previousTexts = new Map();
    let nextTextId = 0;
    let fadeCount = 0;

    for (let frame = 0; frame < timeline.frames; frame++) {
      const at = timeline.at(timeline.timeOf(frame));
      globalThis.drawn = { tokens: [], groups: [], texts: [], inToken: 0 };
      SCENE_DRAWINGS[at.scene]({ context: standInCanvas(), at });
      const { tokens, groups, texts } = globalThis.drawn;
      const time = at.time.toFixed(2);

      // A token is known by its job and its place in drawing order, which the shots keep steady.
      const ordinal = new Map();
      for (const t of tokens) {
        const n = ordinal.get(t.job.name) ?? 0;
        ordinal.set(t.job.name, n + 1);
        const key = `${at.scene} ${t.job.name} #${n + 1}`;
        const compact = (t.leave ?? 0) >= 1 ? 1 : (t.compact ?? 0);

        const set = shown.get(key) ?? { created: false, frames: 0 };
        if (t.state === 'pending' && (t.materialize ?? 1) < 1) shown.set(key, { created: true, frames: 0 });
        else if (t.state === 'pending' && compact <= 0) shown.set(key, { ...set, frames: set.frames + 1 });
        else if (set.created && compact > 0) {
          if (set.frames < MIN_SET_FRAMES) fail(`${key} shows Pending in full for ${set.frames} frames before it folds`, time);
          shown.set(key, { created: false, frames: 0 });
        }

        const fade = fades.get(key) ?? { from: 'flat', frames: 0 };
        if (compact <= 0) {
          if (fade.from === 'folded') fadeCount++;
          if (fade.from === 'folded' && fade.frames < MIN_FADE_FRAMES) fail(`${key}'s word comes back over ${fade.frames} frames`, time);
          fades.set(key, { from: 'flat', frames: 0 });
        } else if (compact >= WORD_FOLD - 1e-9) {
          if (fade.from === 'flat') fadeCount++;
          if (fade.from === 'flat' && fade.frames < MIN_FADE_FRAMES) fail(`${key}'s word goes over ${fade.frames} frames`, time);
          fades.set(key, { from: 'folded', frames: 0 });
        } else {
          fades.set(key, { ...fade, frames: fade.frames + 1 });
        }
      }

      const visible = tokens.filter((t) => t.alpha > 0.02 && (t.leave ?? 0) < 1);
      const visibleGroups = groups.filter((g) => g.alpha > 0.05);
      visible.forEach((t, i) => {
        const isChip = (t.compact ?? 0) > 0;
        visible.forEach((o, j) => {
          if (j <= i) return;
          if (overlaps(face(t), face(o))) fail(`a ${t.job.name} token and a ${o.job.name} token overlap`, time);
        });
        if (!isChip) return;
        for (const o of visible) {
          if (o !== t && showsWord(o) && overlaps(face(t), wordBox(o))) fail(`a ${t.job.name} chip passes over the word on a ${o.job.name} token`, time);
        }
        for (const g of visibleGroups) {
          if (g.job !== t.job && tagBoxes(g).some((box) => overlaps(face(t), box))) fail(`a ${t.job.name} chip passes over the ${g.job.name} tag`, time);
        }
      });

      // A line of text is known as the nearest line with the same words in the frame before.
      const lines = texts.filter((t) => t.alpha > 0.02);
      const pairs = [];
      lines.forEach((t, i) => {
        for (const [id, p] of previousTexts) if (p.text === t.text && p.scene === at.scene) pairs.push({ i, id, d: Math.hypot(t.x - p.x, t.y - p.y) });
      });
      pairs.sort((p, q) => p.d - q.d);
      const now = new Map();
      const matched = new Set();
      for (const { i, id } of pairs) {
        if (matched.has(i) || now.has(id)) continue;
        matched.add(i);
        now.set(id, { ...lines[i], scene: at.scene });
      }
      lines.forEach((t, i) => matched.has(i) || now.set(nextTextId++, { ...t, scene: at.scene }));
      for (const [id, t] of now) {
        const p = previousTexts.get(id);
        const moved = p && (Math.hypot(t.x - p.x, t.y - p.y) > 0.05 || Math.abs(t.scale - p.scale) > 1e-4);
        const run = moving.get(id);
        if (moved && run) Object.assign(run, { last: time, to: t });
        else if (moved) moving.set(id, { text: t.text, first: (at.time - 1 / FPS).toFixed(2), last: time, from: p, to: t });
        else if (run) (textRuns.push(run), moving.delete(id));
      }
      for (const [id, run] of moving) if (!now.has(id)) (textRuns.push(run), moving.delete(id));
      previousTexts = now;
    }
    textRuns.push(...moving.values());

    console.log('Text that moves:');
    const listed = new Map();
    for (const { text, first, last, from, to } of textRuns) {
      const key = `  ${first}-${last}  "${text}"`;
      const shift = `${Math.round(to.x - from.x)}, ${Math.round(to.y - from.y)} px${Math.abs(to.scale - from.scale) > 1e-4 ? ', changes size' : ''}`;
      listed.set(key, `${key}: ${shift}`);
    }
    for (const line of [...listed.values()].sort()) console.log(line);
    console.log(`\n${fadeCount} word fades checked.`);

    if (failures.size > 0) {
      console.log('');
      for (const [what, { first, last }] of failures) console.log(`  ${first}-${last}  ${what}`);
      throw new Error(`${failures.size} problems.`);
    }
    console.log('No problems.');
  } finally {
    await server.close();
  }
}

runScript(main, 'Check');
