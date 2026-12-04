// Drives the film frame by frame in headless Edge and hands back raw pixels.
// Needs Microsoft Edge (or BROWSER_PATH set to a Chromium-based browser).

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
// The browser profile lives inside the project rather than in the system temp folder.
const scratchDir = join(root, 'export', '.tmp');

const CALL_TIMEOUT_SECONDS = 30;
const FRAME_ATTEMPTS = 3;
const FRAME_PATH = '/__frame';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function option(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export function flag(name) {
  return process.argv.includes(`--${name}`);
}

// Child processes and half-written files are tracked so that none outlives the script, however it ends.
const children = new Set();
const unfinished = new Set();

export function track(child) {
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}

/** Marks a file as incomplete: it is deleted on exit unless `finished` is called for it first. */
export function unfinishedFile(file) {
  unfinished.add(file);
}

export function finished(file) {
  unfinished.delete(file);
}

process.on('exit', () => {
  for (const child of children) {
    // On Windows a killed child keeps its files open for a moment, so the files below could not
    // be removed yet; taskkill returns only once the child has gone.
    if (process.platform === 'win32' && child.pid) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    else child.kill();
  }
  for (const file of unfinished) {
    try {
      rmSync(file, { force: true });
    } catch (error) {
      console.error(`Could not remove the unfinished file ${file}: ${error.message}`);
    }
  }
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(signal, () => process.exit(1));
}

/** Runs a script's main function, reports a failure in one line, and never leaves the process hanging. */
export function runScript(main, label) {
  main()
    .catch((error) => {
      console.error(`\n${label} failed. ${error.message}`);
      process.exitCode = 1;
    })
    // Open handles (the dev server, timers) must not keep the process alive.
    .finally(() => process.exit());
}

export function toolVersion(tool) {
  const probe = spawnSync(tool, ['-version'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) throw new Error(`${tool} was not found on PATH.`);
  return probe.stdout.split('\n')[0].trim();
}

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/microsoft-edge',
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (!found) throw new Error('Microsoft Edge was not found. Set BROWSER_PATH to a Chromium-based browser.');
  return found;
}

/** A DevTools protocol client for one page. */
class Page {
  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((done, fail) => {
      socket.addEventListener('open', done, { once: true });
      socket.addEventListener('error', () => fail(new Error('Could not connect to the browser.')), { once: true });
    });
    return new Page(socket);
  }

  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.waiting = new Map();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      const waiter = this.waiting.get(message.id);
      if (!waiter) return;
      this.waiting.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) waiter.fail(new Error(message.error.message));
      else waiter.done(message.result);
    });
    const dropped = () => {
      for (const waiter of this.waiting.values()) {
        clearTimeout(waiter.timer);
        waiter.fail(new Error('The connection to the browser closed.'));
      }
      this.waiting.clear();
    };
    socket.addEventListener('close', dropped);
    socket.addEventListener('error', dropped);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        fail(new Error(`The browser did not answer ${method} within ${CALL_TIMEOUT_SECONDS} s.`));
      }, CALL_TIMEOUT_SECONDS * 1000);
      this.waiting.set(id, { done, fail, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails;
      throw new Error(`Page error: ${detail.exception?.description ?? detail.text}`);
    }
    return result.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function launchBrowser(profile) {
  const args = [
    '--headless=new',
    '--guest',
    '--disable-sync',
    '--disable-extensions',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    // A headless page counts as hidden at times; none of that may slow or pause it.
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ];
  const child = track(spawn(findBrowser(), args, { stdio: 'ignore' }));

  // The browser writes the port it picked into its profile directory.
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) throw new Error('The browser did not start.');
  const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);

  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return { child, page: await Page.connect(page.webSocketDebuggerUrl) };
    } catch {
      // Not listening yet.
    }
    await sleep(100);
  }
  throw new Error('The browser exposed no page to drive.');
}

async function closeBrowser({ child, page }) {
  await page.send('Browser.close').catch(() => {});
  page.close();
  if (child.exitCode !== null) return;
  await new Promise((done) => {
    child.once('exit', done);
    setTimeout(() => {
      child.kill();
      done();
    }, 5000);
  });
}

async function removeProfile(profile) {
  // The browser can hold files in its profile for a moment after it exits.
  for (let i = 0; i < 10; i++) {
    try {
      rmSync(profile, { recursive: true, force: true });
      return;
    } catch {
      await sleep(300);
    }
  }
}

// The page reads each frame into one reused buffer and uploads the raw pixels to this script's
// server. Encoding frames in the page instead (data URLs or PNG blobs) stalls the browser a
// few hundred frames in.
let deliverFrame = null;

function receiveFrame(request, response) {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    response.end('ok');
    deliverFrame?.(Buffer.concat(chunks));
    deliverFrame = null;
  });
}

async function requestFrame(page, index, byteLength) {
  const delivered = new Promise((done) => (deliverFrame = done));
  try {
    await page.evaluate(`(async () => {
      const reply = await fetch('${FRAME_PATH}', { method: 'POST', body: window.__capture.read(${index}) });
      if (!reply.ok) throw new Error('upload failed with status ' + reply.status);
    })()`);
  } catch (error) {
    deliverFrame = null;
    throw new Error(`Frame ${index} failed: ${error.message}`);
  }
  const pixels = await delivered;
  if (pixels.length !== byteLength) {
    throw new Error(`Frame ${index} came back with ${pixels.length} bytes, expected ${byteLength}.`);
  }
  return pixels;
}

async function openFilm(page, origin, guides) {
  await page.send('Page.navigate', { url: `${origin}?capture${guides ? '&guides' : ''}` });
  for (let i = 0; ; i++) {
    const state = await page
      .evaluate(`window.__capture ? 'ready' : document.querySelector('.failure')?.textContent ?? 'loading'`)
      .catch(() => 'loading');
    if (state === 'ready') break;
    if (state !== 'loading') throw new Error(`The page failed: ${state}`);
    if (i > 300) throw new Error('The page did not enter capture mode within 30 s.');
    await sleep(100);
  }
  return page.evaluate(`({ frames: window.__capture.frames, fps: window.__capture.fps, size: window.__capture.size })`);
}

/**
 * Starts the dev server and the browser, hands `run` a studio, and shuts both down afterwards.
 * `studio.open({ guides })` loads the film and returns { frames, fps, size }, size being the side of the square frame;
 * `studio.pixels(frame)` returns that frame as RGBA, bottom row first.
 */
export async function withStudio(run) {
  mkdirSync(scratchDir, { recursive: true });
  // No file watching: an edit during the run must not reload the page being recorded.
  const server = await createServer({
    root,
    logLevel: 'warn',
    plugins: [{ name: 'frame-upload', configureServer: (dev) => void dev.middlewares.use(FRAME_PATH, receiveFrame) }],
    server: { host: '127.0.0.1', port: 5199, hmr: false, watch: null },
  });
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  const profile = mkdtempSync(join(scratchDir, 'browser-'));
  let browser;
  try {
    browser = await launchBrowser(profile);
    const { page } = browser;
    let byteLength = 0;
    await run({
      async open({ guides = false } = {}) {
        const info = await openFilm(page, origin, guides);
        byteLength = info.size * info.size * 4;
        return info;
      },
      // A frame is a pure function of its index, so a failed one can be drawn again.
      async pixels(index) {
        for (let attempt = 1; ; attempt++) {
          try {
            return await requestFrame(page, index, byteLength);
          } catch (error) {
            if (attempt === FRAME_ATTEMPTS) throw error;
            console.log(`  ${error.message} Trying again.`);
            await sleep(500);
          }
        }
      },
    });
  } finally {
    if (browser) await closeBrowser(browser);
    await server.close();
    await removeProfile(profile);
  }
}
