import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [baselineDir, ...flags] = process.argv.slice(2);
const openFlag = flags.indexOf('--open');
const openFile = openFlag < 0 ? null : flags.splice(openFlag, 2)[1];
if (!baselineDir || (openFlag >= 0 && !openFile) || flags.some((flag) => flag !== '--browser')) {
  throw Error('Usage: node tools/reader_hotpaths_bench.mjs BASELINE_DIR [--browser] [--open LARGE_NOTEFUL_FILE]');
}
const current = new URL('../apps/reader/', import.meta.url);
const baseline = pathToFileURL(resolve(baselineDir) + '/');
const builds = [
  { label: 'Before', reader: baseline, pkg: baseline },
  { label: 'After', reader: current, pkg: new URL('pkg/', current) },
];

for (const build of builds) {
  const wasm = await import(new URL('noteful_wasm.js', build.pkg));
  await wasm.default({ module_or_path: readFileSync(new URL('noteful_wasm_bg.wasm', build.pkg)) });
  build.Session = wasm.EditorSession;
}

function project(sizes, history) {
  const empty = builds[0].Session.create_document('Reader performance', JSON.stringify(sizes), new Uint8Array());
  const base = JSON.parse(empty.save_project());
  empty.free();
  return JSON.stringify({ ...base, history, cursor: history.length });
}

let seed = 1;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const size = [595, 842];
const line = (points) => ({ points, width: 2, rgba: [0, 0, 0, 1] });
const stroke = (page, points) => ({ kind: 'Add', page, line: line(points) });
const strokes = Array.from({ length: 1400 }, () => {
  const x = 25 + random() * 515, y = 30 + random() * 740;
  return stroke(0, Array.from({ length: 30 }, (_, i) => [x + i, y + Math.sin(i / 3) * 3]));
});
const target = strokes.length;
strokes.push(stroke(0, [[300, 796], [305, 796]]));
const inkProject = project([size], strokes);
const miss = Array.from({ length: 600 }, (_, i) => [20 + i * 0.9, 820 + Math.sin(i / 15)]);
const hit = miss.map(([x, y]) => [x, y - 24]);
const diagonal = miss.map(([x], i) => [x, 20 + i * 1.3]);
const tap = [[300, 796]];

const textBoxes = Array.from({ length: 3000 }, (_, i) => ({
  kind: 'Image', page: 0, image: {
    base64: '', mime: '', layer: 0,
    bounds: [20 + i % 16 * 34, 20 + Math.floor(i / 16) * 19, 32, 18],
    text: { text: String(i), font_size: 12, rgba: [0, 0, 0, 1] },
  },
}));
const textProject = project([[595, 3700]], textBoxes);
const longProject = project(Array.from({ length: 30 }, () => size),
  Array.from({ length: 120000 }, (_, i) => stroke(i % 30, [[10, 10], [20, 20]])));
const newLine = JSON.stringify(line(tap));

function clock(fn) {
  const start = performance.now();
  const result = fn();
  return [performance.now() - start, result];
}
function report(label, before, after) {
  const median = (data) => data.slice().sort((a, b) => a - b)[Math.floor(data.length / 2)];
  const a = median(before), b = median(after);
  console.log(`${label.padEnd(27)} ${a.toFixed(3).padStart(9)} ms → ${b.toFixed(3).padStart(9)} ms  ${(a / b).toFixed(2)}×`);
}

// Alternate the two builds after warmup and require the complete results to agree.
function measure(label, fixture, run, { reset = () => {}, samples = 15, warmup = 4 } = {}) {
  const sessions = builds.map(({ Session }) => Session.load_project(fixture));
  const times = [[], []];
  try {
    for (let i = -warmup; i < samples; i++) {
      const results = [];
      for (const index of i % 2 ? [1, 0] : [0, 1]) {
        const session = sessions[index];
        const [elapsed, result] = clock(() => run(session));
        if (i >= 0) times[index].push(elapsed);
        results[index] = result;
        reset(session, result);
      }
      assert.equal(results[0], results[1], label);
    }
    report(label, ...times);
    return sessions[0].save_project_archive();
  } finally {
    sessions.forEach((session) => session.free());
  }
}
function erase(points) {
  const path = JSON.stringify(points);
  return (session) => session.erase(0, path, 4);
}
const inkArchive = measure('WASM erase miss, 600 pts', inkProject, erase(miss));
measure('WASM erase hit, 600 pts', inkProject, erase(hit), { reset: (s, n) => { assert.equal(n, 1); s.undo(); } });
measure('WASM erase diagonal, 600 pts', inkProject, erase(diagonal), { reset: (s, n) => { assert(n > 0); s.undo(); } });
measure('WASM erase tap', inkProject, erase(tap), { reset: (s, n) => { assert.equal(n, 1); s.undo(); } });
measure('WASM 3000 text boxes', textProject, (s) => s.view(0), { samples: 9, warmup: 2 });
measure('WASM draw, 120k edits', longProject, (s) => s.draw(0, newLine), { samples: 101 });
measure('WASM draw, short history', project([size], []), (s) => s.draw(0, newLine), { samples: 101 });

if (openFile) {
  // Give each open fresh WebAssembly memory. The file read is outside the timing.
  const script = `
    import { readFileSync } from 'node:fs';
    import { createHash } from 'node:crypto';
    const [file, pkg, mode] = process.argv.slice(1);
    const bytes = readFileSync(file);
    const wasm = await import(new URL('noteful_wasm.js', pkg));
    const { memory, __wbindgen_malloc } = await wasm.default({ module_or_path: readFileSync(new URL('noteful_wasm_bg.wasm', pkg)) });
    const initial = memory.buffer.byteLength;
    const start = performance.now();
    if (mode === 'copy') {
      const pointer = __wbindgen_malloc(bytes.length, 1);
      new Uint8Array(memory.buffer, pointer, bytes.length).set(bytes);
      console.log(performance.now() - start);
      process.exit(0);
    }
    const session = new wasm.EditorSession(bytes);
    const ms = performance.now() - start;
    const mib = (memory.buffer.byteLength - initial) / 2 ** 20;
    const hash = createHash('sha256').update(session.view(0)).digest('hex');
    console.log(JSON.stringify({ ms, mib, hash, input: bytes.length }));
  `;
  const times = [[], []], heaps = [[], []], copy = [];
  for (let i = 0; i < 5; i++) {
    const results = [];
    for (const index of i % 2 ? [1, 0] : [0, 1]) {
      const { pkg } = builds[index];
      results[index] = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '--eval', script, openFile, pkg.href], { encoding: 'utf8' }));
      times[index].push(results[index].ms);
      heaps[index].push(results[index].mib);
    }
    assert.equal(results[0].hash, results[1].hash);
    if (i === 0) console.log(`Native notebook: ${(results[0].input / 2 ** 20).toFixed(1)} MiB`);
    copy.push(Number(execFileSync(process.execPath, ['--input-type=module', '--eval', script, openFile, builds[1].pkg.href, 'copy'], { encoding: 'utf8' })));
  }
  report('WASM open, native notebook', ...times);
  console.log(`WASM memory growth           ${Math.min(...heaps[0]).toFixed(1)} MiB → ${Math.min(...heaps[1]).toFixed(1)} MiB (minimum of 5)`);
  console.log(`Copy alone into fresh WASM   ${copy.sort((a, b) => a - b)[2].toFixed(3)} ms`);
}

if (flags.includes('--browser')) {
  const { chromium, startReader, openReader } = await import('./e2e_common.mjs');
  const server = await startReader({ port: 0 });
  let browser;
  try {
    browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const cases = [];
    for (const { reader, pkg } of builds) {
      const context = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: 'block' });
      const p = await context.newPage();
      p.on('pageerror', (error) => console.error(error));
      p.on('requestfailed', (request) => console.error(request.url(), request.failure()));
      const routes = [
        ['app.js', reader, 'text/javascript'],
        ['worker.js', reader, 'text/javascript'],
        ['pkg/noteful_wasm.js', pkg, 'text/javascript'],
        ['pkg/noteful_wasm_bg.wasm', pkg, 'application/wasm'],
      ];
      for (const [path, dir, contentType] of routes) {
        let body = readFileSync(new URL(path.split('/').at(-1), dir));
        if (path === 'app.js') {
          body += '\nwindow.measure = { action, call, get panel() { return panels[0] } };';
        }
        await context.route(`**/${path}`, (route) => route.fulfill({
          contentType, body, headers: { 'Cross-Origin-Embedder-Policy': 'credentialless' },
        }));
      }
      await openReader(p, server.origin);
      await p.locator('#file').setInputFiles({ name: 'ink.nfedit', mimeType: 'application/octet-stream', buffer: Buffer.from(inkArchive) });
      await p.waitForFunction(() => window.measure.panel?.shown?.visible_added === 1401 && !window.measure.panel.loading);
      cases.push(p);
    }
    const rows = new Map();
    for (let i = -2; i < 15; i++) {
      for (const index of i % 2 ? [1, 0] : [0, 1]) {
        const metrics = await cases[index].evaluate(async ({ miss, hit, target, optimized }) => {
          const { action, call, panel } = window.measure;
          const frame = () => new Promise(requestAnimationFrame);
          const waitFor = async (condition) => {
            const deadline = performance.now() + 5000;
            while (!condition()) {
              if (performance.now() > deadline) throw Error('Timed out waiting for the edit to render');
              await frame();
            }
          };
          const paint = async () => { await frame(); await frame(); };
          const selector = `[data-item="new:${target}"]`;
          const act = (points) => action('erase', { page: 0, points, radius: 4 });
          await paint();
          let start = performance.now();
          await call('getMarkdown');
          const rpc = performance.now() - start;
          const beforeSvg = panel.render.querySelector(':scope > svg'), beforeEdit = panel.view.edit_count;
          start = performance.now();
          await act(miss);
          const missed = performance.now() - start;
          await waitFor(() => !panel.loading);
          if (!panel.render.querySelector(selector)) throw Error('A miss erased ink');
          if (optimized && (panel.render.querySelector(':scope > svg') !== beforeSvg || panel.view.edit_count !== beforeEdit)) {
            throw Error('A miss changed the visible view or history');
          }
          await paint();
          start = performance.now();
          await act(hit);
          await waitFor(() => !panel.render.querySelector(selector));
          await frame();
          const hitFrame = performance.now() - start;
          await waitFor(() => !panel.loading);
          await action('undo');
          await waitFor(() => panel.render.querySelector(selector) && !panel.loading);
          await paint();
          const node = panel.render.querySelector(selector), parent = node.parentNode, next = node.nextSibling;
          start = performance.now();
          node.remove();
          await frame();
          const domFrame = performance.now() - start;
          parent.insertBefore(node, next);
          return {
            'Reader erase miss reply': missed, 'Reader erase hit to frame': hitFrame,
            'Floor: empty worker RPC': rpc, 'Floor: remove SVG to frame': domFrame,
          };
        }, { miss, hit, target, optimized: index === 1 });
        if (i < 0) continue;
        for (const [key, elapsed] of Object.entries(metrics)) {
          if (!rows.has(key)) rows.set(key, [[], []]);
          rows.get(key)[index].push(elapsed);
        }
      }
    }
    for (const [name, times] of rows) report(name, ...times);
  } finally {
    await browser?.close();
    await server.stop();
  }
}
