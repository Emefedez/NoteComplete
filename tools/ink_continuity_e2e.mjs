import assert from 'node:assert/strict';
import { chromium, startReader, openReader, samplePath as sample } from './e2e_common.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (text) => console.log('·', text);
const errors = [];
const STROKES = 15;
const slowEngine = () => {
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (...args) {
    if (window.slowEngine) setTimeout(() => post.apply(this, args), window.slowEngine);
    else post.apply(this, args);
  };
};
const cells = (row) => Array.from({ length: STROKES }, (_, i) => [0.08 + (i % 8) * 0.1, row + Math.floor(i / 8) * 0.07]);
function watch(cells) {
  const sheet = () => document.querySelector('.sheet[data-page="0"]');
  const w = window.inkWatch = { frames: 0, seen: new Set(), gaps: [], done: false };
  const frame = () => {
    w.frames++;
    const s = sheet(), box = s.getBoundingClientRect();
    const shown = [...s.querySelectorAll('.overlay polyline, .render [data-item^="new:"]')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0);
    const rendered = [...s.querySelectorAll('.render [data-item^="new:"]')].map((el) => el.getBoundingClientRect());
    const inside = (r, x, y) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2;
    let done = true;
    cells.forEach(([fx, fy], i) => {
      const x = box.left + fx * box.width, y = box.top + fy * box.height;
      const now = shown.some((r) => inside(r, x, y));
      if (now) w.seen.add(i);
      else if (w.seen.has(i)) w.gaps.push(`frame ${w.frames}: stroke ${i + 1} gone`);
      if (!rendered.some((r) => inside(r, x, y))) done = false;
    });
    if (done && !s.querySelector('.pending-ink, .remote-ink')) { w.done = true; w.seen = [...w.seen]; return; }
    requestAnimationFrame(frame);
  };
  frame();
}
async function write(p, cellList) {
  const box = await p.locator('.sheet[data-page="0"]').boundingBox();
  const pauses = [40, 40, 40, 40, 330, 30, 30, 260, 380, 30, 30, 300, 30, 420, 30];
  for (let i = 0; i < cellList.length; i++) {
    const [fx, fy] = cellList[i];
    const x = box.x + fx * box.width, y = box.y + fy * box.height;
    await p.mouse.move(x - 12, y - 10);
    await p.mouse.down();
    for (let j = 1; j <= 6; j++) await p.mouse.move(x - 12 + j * 4, y + (j % 2 ? 10 : -10));
    await p.mouse.up();
    await sleep(pauses[i % pauses.length]);
  }
}
async function settle(p, what) {
  await p.waitForFunction(() => window.inkWatch.done, null, { timeout: 20000 });
  const w = await p.evaluate(() => window.inkWatch);
  assert.deepEqual(w.gaps.slice(0, 5), [], `${what}: no stroke leaves the screen before it is rendered (${w.gaps.length} gaps)`);
  assert.ok(w.frames > 10, `${what}: watched over many frames (${w.frames})`);
  return w;
}
const pen = (p) => p.evaluate(() => { document.querySelector('#toolbar [data-tool="draw"], [data-tool="draw"]').click(); const o = document.getElementById('toolOptions'); if (!o.hidden && !o.classList.contains('inline')) document.getElementById('toolbarToggle').click(); });

const server = await startReader({ notes: 'edit', port: 0 });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  for (const file of ['Examen wuolah.noteful', 'nota_vacia.noteful']) {
    const p = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(slowEngine);
    await openReader(p, server.origin);
    await p.setInputFiles('#file', sample(file));
    await p.waitForSelector('.sheet[data-page="0"] .render');
    await sleep(800);
    await pen(p);
    const mine = cells(0.2);
    await p.evaluate((c) => { window.slowEngine = 150; (new Function(`return (${c.watch})`)())(c.cells); }, { watch: watch.toString(), cells: mine });
    await write(p, mine);
    await settle(p, file);
    await p.evaluate(() => { window.slowEngine = 0; });
    assert.equal(await p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').count(), STROKES, `${file}: every stroke saved`);
    step(`${file}: ${STROKES} quick strokes stay on screen until rendered`);
    await p.close();
  }

  const info = { hostUrl: server.hostUrl, hostToken: server.hostToken, guestLink: server.guestLink, tabletLink: server.tabletLink(), address: server.address, port: server.port, ...server.code() };
  const hostContext = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await hostContext.addInitScript((info) => {
    window.notecompleteCollab = { start: async () => info, info: async () => info, stop: async () => {}, minimize: async () => {}, onEnded() {} };
  }, info);
  await hostContext.addInitScript(slowEngine);
  const host = await hostContext.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await openReader(host, server.origin);
  await host.setInputFiles('#file', sample('Examen wuolah.noteful'));
  await host.waitForFunction(() => document.querySelectorAll('.sheet').length === 3);
  await host.evaluate(() => document.getElementById('shareSession').click());
  await host.click('#collabDialog button.primary');
  await host.waitForSelector('#collabTablet svg');
  await host.click('#collabDialog .dialog-actions button.primary');
  const guestContext = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  await guestContext.addInitScript(slowEngine);
  const guest = await guestContext.newPage();
  guest.on('pageerror', (e) => errors.push('guest: ' + e.message));
  await guest.goto(server.guestLink);
  await guest.waitForSelector('.collab-name input');
  await guest.press('.collab-name input', 'Enter');
  await guest.waitForFunction(() => document.querySelectorAll('.sheet').length === 3 && document.querySelector('.sheet [data-item]') && !document.body.classList.contains('guest-mode'), null, { timeout: 20000 });
  await guest.evaluate(() => document.querySelector('.sheet[data-page="0"]').scrollIntoView());
  await host.evaluate(() => document.querySelector('.sheet[data-page="0"]').scrollIntoView());
  await sleep(1000);
  await pen(host);
  await pen(guest);
  step('a guest joined the host’s note');

  const start = async (p, all) => p.evaluate((c) => { window.slowEngine = 150; (new Function(`return (${c.watch})`)())(c.cells); }, { watch: watch.toString(), cells: all });
  const rows = [[0.12, 0.3], [0.45, 0.6]];
  for (const [writer, watcher, name, row] of [[guest, host, 'guest', rows[0][0]], [host, guest, 'host', rows[0][1]]]) {
    const list = cells(row);
    await start(watcher, list);
    await start(writer, list);
    await write(writer, list);
    await settle(writer, `${name}, writing`);
    await settle(watcher, `${name === 'guest' ? 'host' : 'guest'}, watching the ${name} write`);
    step(`the ${name} writes quickly: no stroke blinks out on either side`);
  }
  const hostCells = cells(rows[1][0]), guestCells = cells(rows[1][1]), both = [...hostCells, ...guestCells];
  await start(host, both);
  await start(guest, both);
  await Promise.all([write(host, hostCells), write(guest, guestCells)]);
  await settle(host, 'host, both writing');
  await settle(guest, 'guest, both writing');
  for (const p of [host, guest]) await p.evaluate(() => { window.slowEngine = 0; });
  const counts = await Promise.all([host, guest].map((p) => p.locator('.sheet[data-page="0"] .render [data-item^="new:"]').count()));
  assert.deepEqual(counts, [STROKES * 4, STROKES * 4], 'both copies have every stroke');
  step('host and guest write at once: every stroke stays on both screens until rendered');
  assert.deepEqual(errors, []);
  console.log('Ink continuity end to end: passed.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close?.();
  process.exit(process.exitCode || 0);
}
