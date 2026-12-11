import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { chromium, openReader, startReader, READER_ROOT } from './e2e_common.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at < 0 ? fallback : args.splice(at, 2)[1];
};
const cpu = Number(flag('--cpu', '4'));
const before = flag('--baseline', '');
const runs = Number(flag('--runs', '1'));
const stall = args.includes('--stall-worker');
if (stall) args.splice(args.indexOf('--stall-worker'), 1);
const file = args[0];
if (!file || args.length !== 1 || !Number.isInteger(runs) || runs < 1) {
  throw Error('Usage: node tools/page_loading_bench.mjs note.nfedit [--baseline dir] [--cpu 4] [--runs 1] [--stall-worker]');
}
const builds = before ? [['before', before], ['after', READER_ROOT]] : [['after', READER_ROOT]];
const source = (root, path) => readFileSync(join(root, path), 'utf8');
const server = await startReader({ port: 0 });
let browser;
try {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  for (const [label, root] of Array.from({ length: runs }, (_, i) => i % 2 ? [...builds].reverse() : builds).flat()) {
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    try {
      await ctx.addInitScript(() => {
        if (window !== window.top) return;
        localStorage.setItem('notecomplete-quality-v1', JSON.stringify({ scale: 2, megapixels: 10, preloadPages: 2, keptPages: 2, rasterCachePages: 3 }));
      });
      const p = await ctx.newPage();
      p.on('pageerror', (error) => console.error(error));
      for (const path of ['app.js', 'pdf-background.js', 'pdf-render-worker.js', 'view-cache.js', 'quality.js']) {
        let body = source(root, path);
        if (path === 'app.js') body += `
          const rasterWorkerFailures = [];
          const failPdfWorker = PdfBackgrounds.prototype._failWorker;
          PdfBackgrounds.prototype._failWorker = function (slot, reason) {
            rasterWorkerFailures.push(reason);
            return failPdfWorker.call(this, slot, reason);
          };
          let heldPage = null, resumeView;
          const workerCall = engine.call.bind(engine);
          engine.call = (msg, transfer) => {
            const result = workerCall(msg, transfer);
            return msg.op === "view" && msg.page === heldPage
              ? Promise.all([result, new Promise(resolve => { resumeView = resolve; })]).then(([view]) => view)
              : result;
          };
          window.measure = {
            jump, get panels() { return panels }, rasterWorkerFailures,
            evictInk(index) {
              const panel = panels[index];
              const paper = panel.cachedPaper;
              if (!paper || paper.generation !== viewCache.pageGeneration(index)) throw Error('The viewed page has no current cache key');
              // Keep the actual paper in the raster cache while simulating eviction of the ink.
              const el = panel.render.querySelector(':scope > .pdf-raster');
              backgrounds.keepRaster(paper.key, shownRaster(panel.render), {
                width: el.naturalWidth || el.width, height: el.naturalHeight || el.height,
              }, index);
              viewCache.drop(index);
              unmountPage(panel);
            },
            refresh(index) { return renderPage(panels[index]); },
            holdView(index) { heldPage = index; },
            resumeView() { heldPage = null; resumeView?.(); },
          };
        `;
        if (stall && label === 'after' && path === 'pdf-render-worker.js') body += `
          const receive = self.onmessage;
          self.onmessage = event => {
            if (event.data.type === 'render' && event.data.pageIndex === 6) return;
            receive(event);
          };
        `;
        await ctx.route(`**/${path}`, (route) => route.fulfill({
          body, contentType: 'text/javascript', headers: { 'Cross-Origin-Embedder-Policy': 'credentialless' },
        }));
      }
      await openReader(p, server.origin);
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await p.evaluate(() => {
        const { jump } = window.measure;
        const frame = () => new Promise(requestAnimationFrame);
        const svg = (p) => p?.render?.querySelector(':scope > svg');
        const paper = (p) => {
          const el = (p?.render || p?.paperPreview)?.querySelector(':scope > .pdf-raster');
          return el && (el.localName === 'canvas' ? el.width > 0 : el.naturalWidth > 0);
        };
        async function wait(index, start) {
          const target = window.measure.panels[index];
          let inkAt;
          for (;;) {
            const now = await frame();
            if (svg(target)) inkAt ??= now;
            if (inkAt !== undefined && (!target.view?.pdf_background || (paper(target) && target.pdfReady))) {
              return { ink: Math.max(0, inkAt - start), ready: Math.max(0, now - start) };
            }
            if (now - start > 10000) throw Error(`Page ${index + 1} stalled: ${target.el.querySelector('.page-error')?.textContent || 'no page error'}`);
          }
        }
        window.bench = {
          async go(index) {
            await frame();
            const start = performance.now();
            jump(index);
            return wait(index, start);
          },
          async fling(from, end) {
            await this.go(from);
            const viewport = document.getElementById('viewport');
            const start = performance.now();
            let worstFrame = 0, last = start, blankFrames = 0;
            const y = window.measure.panels;
            for (let i = from; i <= end; i++) {
              viewport.scrollTop = y[i].el.offsetTop - 12;
              const now = await frame();
              worstFrame = Math.max(worstFrame, now - last);
              if (!svg(y[i]) || (y[i].view?.pdf_background && !paper(y[i]))) blankFrames++;
              last = now;
            }
            return { ...await wait(end, last), worstFrame, blankFrames };
          },
          async scroll() {
            const viewport = document.getElementById('viewport');
            const y = window.measure.panels.slice(0, 4);
            const tops = y.map(p => p.el.offsetTop);
            const duration = 4800, start = await frame();
            const initial = viewport.scrollTop, distance = tops.at(-1) - initial;
            let last = start, blankMs = 0, longestBlankMs = 0, blankRun = 0;
            while (last - start < duration) {
              const now = await frame();
              const center = viewport.scrollTop + viewport.clientHeight / 2;
              const target = y[tops.findLastIndex(top => top <= center)];
              if (!svg(target) || !paper(target)) {
                blankRun += now - last;
                blankMs += now - last;
                longestBlankMs = Math.max(longestBlankMs, blankRun);
              } else blankRun = 0;
              viewport.scrollTop = initial + distance * Math.min(1, (now - start) / duration);
              last = now;
            }
            await wait(3, last);
            return { blankMs, longestBlankMs };
          },
          async revisit() {
            await this.go(2);
            const node = svg(window.measure.panels[2]);
            await this.go(5);
            await new Promise(resolve => setTimeout(resolve, 750));
            const time = await this.go(2);
            return { ...time, sameNode: node === svg(window.measure.panels[2]) };
          },
          async cachedPaper() {
            await this.go(2);
            const measure = window.measure;
            const target = measure.panels[2];
            measure.evictInk(2);
            measure.holdView(2);
            await frame();
            const start = performance.now();
            const loading = measure.refresh(2);
            let firstPaper;
            try {
              while (performance.now() - start < 2000) {
                const now = await frame();
                if (svg(target)) throw Error('The held view mounted before its response');
                if (paper(target)) { firstPaper = Math.max(0, now - start); break; }
              }
            } finally {
              measure.resumeView();
            }
            await loading;
            await wait(2, start);
            return firstPaper;
          },
        };
      });
      const start = Date.now();
      await p.setInputFiles('#file', file);
      await p.waitForFunction(() => window.measure.panels[0]?.pdfReady, null, { timeout: 15000 });
      const open = Date.now() - start;
      const ran = await p.evaluate(async (optimized) => {
        const { bench } = window;
        const scroll = await bench.scroll();
        const jumps = [];
        for (const i of [6, 8, 10, 4, 7]) jumps.push(await bench.go(i));
        const recent = await bench.revisit();
        const fling = await bench.fling(1, 15);
        const readyCount = window.measure.panels.filter(p => p.pdfReady).length;
        const cachedPaper = optimized ? await bench.cachedPaper() : null;
        const floorStart = await new Promise(requestAnimationFrame);
        const frameFloor = await new Promise(requestAnimationFrame) - floorStart;
        return { scroll, jumps, recent, fling, readyCount, cachedPaper, frameFloor, workerFailures: window.measure.rasterWorkerFailures };
      }, label === 'after');
      assert(ran.readyCount > 0);
      if (label === 'after') assert(Number.isFinite(ran.cachedPaper), 'cached paper should appear before the held ink view');
      if (stall && label === 'after') assert(ran.workerFailures.includes('Visible PDF page timed out'), 'the stalled worker should fall back');
      console.log(`${label} | ${basename(file)} | CPU ${cpu}× | open ${open} ms`);
      console.log(JSON.stringify(ran));
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser?.close();
  await server.stop();
}
