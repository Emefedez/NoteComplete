import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, startReader, openReader, samplePath } from './e2e_common.mjs';

const DIR = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : '';
if (DIR) mkdirSync(DIR, { recursive: true });
const server = await startReader({ port: 0 });
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await openReader(p, server.origin);
  await p.setInputFiles('#file', samplePath('nota_vacia.noteful'));
  await p.waitForSelector('.sheet[data-page="0"] .render');
  await sleep(600);
  const sheet = await p.locator('.sheet').first().boundingBox();
  const scale = await p.evaluate(() => { const s = document.querySelector('.sheet'); return s.getBoundingClientRect().width / Number(s.style.aspectRatio.split('/')[0]); });
  const at = ([x, y]) => [sheet.x + x * scale, sheet.y + y * scale];
  const added = () => p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').count();
  async function stroke(points, { hold = 0, after = null } = {}) {
    const [x0, y0] = at(points[0]);
    await p.mouse.move(x0, y0);
    await p.mouse.down();
    let n = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], c = points[i], steps = Math.max(2, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 12));
      for (let j = 1; j <= steps; j++) {
        const wob = Math.sin(++n * 1.7) * 1.2;
        const [x, y] = at([a[0] + (c[0] - a[0]) * j / steps + wob, a[1] + (c[1] - a[1]) * j / steps - wob]);
        await p.mouse.move(x, y);
      }
    }
    if (hold) await sleep(hold);
    if (after) for (const q of after) { const [x, y] = at(q); await p.mouse.move(x, y, { steps: 4 }); }
    await p.mouse.up();
    await sleep(500);
  }
  await p.evaluate(() => document.querySelector('[data-tool=draw]').click());
  assert.equal(await p.inputValue('#shapeSnap'), 'hold', 'hold to snap by default');

  await stroke([[150, 150], [450, 152], [448, 330], [152, 328], [150, 150], [170, 151]], { hold: 800 });
  assert.equal(await added(), 1);
  assert.equal(await p.getAttribute('[data-tool=draw]', 'aria-pressed'), 'true', 'the pen stays the tool');
  const rect = await p.locator('.sheet[data-page="0"] .render [data-item^="new:"] polyline').first().getAttribute('points');
  assert.equal(rect.trim().split(/\s+/).length, 5, `a clean rectangle: ${rect}`);
  if (DIR) await p.screenshot({ path: DIR + 'rectangle.png' });

  const tri = [[600, 140], [760, 330], [520, 380]];
  await stroke([...tri, tri[0], [610, 152]], { hold: 800 });
  assert.equal(await added(), 2);
  const transform = await p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').nth(1).innerHTML();
  assert.equal(transform.match(/<polyline[^>]*points="([^"]+)"/)[1].trim().split(/\s+/).length, 4, 'a clean triangle');
  if (DIR) await p.screenshot({ path: DIR + 'triangle.png' });
  await p.keyboard.press('Control+z');
  await sleep(500);
  assert.equal(await added(), 1, 'one undo removes the turned triangle');

  const circle = Array.from({ length: 34 }, (_, i) => { const t = i / 32 * 2 * Math.PI; return [300 + 80 * Math.cos(t), 600 + 80 * Math.sin(t)]; });
  await stroke(circle, { hold: 800, after: [[480, 640]] });
  assert.equal(await added(), 2);
  const box = await p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').nth(1).boundingBox();
  assert.ok(box.width / scale > 200, `resized after the snap: ${box.width / scale}`);

  await stroke([[600, 600], [630, 660], [660, 600], [690, 660], [720, 600]], { hold: 800 });
  assert.equal(await added(), 3);
  const ink = await p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').nth(2).innerHTML();
  assert.ok((ink.match(/<polyline[^>]*points="([^"]+)"/)?.[1] || ink).length > 200, 'the scribble keeps its points');

  await stroke([[150, 800], [400, 802], [398, 900], [152, 898], [150, 800]]);
  assert.equal(await added(), 4);

  await p.evaluate(() => document.querySelector('[data-tool=shape]').click());
  await p.evaluate(() => document.querySelector('#shapePicker [data-shape=star]').click());
  const [sx, sy] = at([700, 780]), [ex, ey] = at([900, 980]);
  await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(ex, ey, { steps: 8 }); await p.mouse.up();
  await sleep(700);
  assert.equal(await added(), 5);
  assert.equal(await p.textContent('#selectionKind'), 'Shape');
  assert.equal(await p.locator('.selection-overlay circle[data-selection-handle]').count(), 9, 'four corners, four edges and the rotation handle');
  const dimensions = () => p.evaluate(() => [
    Number(document.getElementById('selectedW').value),
    Number(document.getElementById('selectedH').value),
  ]);
  const resizeCorner = async (before, shift = false) => {
    const corner = await p.locator('.selection-overlay [data-selection-handle="0"]').boundingBox();
    const [x,y] = [corner.x + corner.width / 2, corner.y + corner.height / 2];
    if (shift) await p.keyboard.down('Shift');
    await p.mouse.move(x, y); await p.mouse.down();
    await p.mouse.move(x - 60, y - 5, { steps: 8 }); await p.mouse.up();
    if (shift) await p.keyboard.up('Shift');
    await p.waitForFunction(w => Number(document.getElementById('selectedW').value) > w + 1, before[0]);
    return dimensions();
  };
  const initial = await dimensions();
  const proportional = await resizeCorner(initial);
  assert.ok(Math.abs(proportional[0] / proportional[1] - initial[0] / initial[1]) < 0.001, 'the corner preserves aspect ratio');
  const free = await resizeCorner(proportional, true);
  assert.ok(free[0] / free[1] > proportional[0] / proportional[1] + 0.05, 'Shift lets the corner change aspect ratio');
  if (DIR) await p.screenshot({ path: DIR + 'star.png' });
  assert.deepEqual(errors, []);
  console.log('shapes e2e: ok');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await b.close();
  await server.close?.();
  process.exit(process.exitCode || 0);
}
