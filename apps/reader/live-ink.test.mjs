import test from "node:test";
import assert from "node:assert/strict";
import {
  LIVE_CANVAS_MAX_SIDE,
  LIVE_CANVAS_MAX_PIXELS,
  liveCanvasLayout,
  liveCanvasCovers,
  liveCanvasContainsPoint,
  drawPressureInkOnCanvas,
} from "./live-ink.js";

test("liveCanvasLayout covers whole page when page fits inside viewport", () => {
  const layout = liveCanvasLayout(
    [1000, 1400],
    { left: 50, top: 50, right: 850, bottom: 1170, width: 800, height: 1120 },
    { left: 0, top: 0, right: 1200, bottom: 1200, width: 1200, height: 1200 },
    2,
  );
  assert.ok(layout);
  assert.equal(layout.ox, 0);
  assert.equal(layout.oy, 0);
  assert.equal(layout.ow, 1000);
  assert.equal(layout.oh, 1400);
  assert.equal(layout.leftPct, 0);
  assert.equal(layout.topPct, 0);
  assert.equal(layout.widthPct, 100);
  assert.equal(layout.heightPct, 100);
  assert.equal(layout.width, 1600);
  assert.equal(layout.height, 2240);
  assert.ok(layout.width * layout.height <= LIVE_CANVAS_MAX_PIXELS);
});

test("liveCanvasLayout clips to viewport when deeply zoomed in and caps GPU memory", () => {
  // 6x zoom on A4 page: 6000x8400 CSS px on 2x display (would be 12000x16800 = 201 MP without clipping!)
  const pageRect = { left: -2000, top: -3000, right: 4000, bottom: 5400, width: 6000, height: 8400 };
  const viewport = { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 };
  const layout = liveCanvasLayout([1000, 1400], pageRect, viewport, 2);
  assert.ok(layout);
  assert.ok(layout.width <= LIVE_CANVAS_MAX_SIDE, `width ${layout.width} exceeds max side`);
  assert.ok(layout.height <= LIVE_CANVAS_MAX_SIDE, `height ${layout.height} exceeds max side`);
  assert.ok(layout.width * layout.height <= LIVE_CANVAS_MAX_PIXELS, `pixels ${layout.width * layout.height} exceeds cap`);
  // Should cover the visible region [2000/6000*1000 .. 3000/6000*1000] = [333.3 .. 500]
  assert.ok(layout.ox < 333.3);
  assert.ok(layout.ox + layout.ow > 500);
  // Crispness: should preserve ~2x Retina density on the clipped region (not downsampled across full page)
  const expectedCssPxPerPageUnit = pageRect.width / 1000;
  assert.ok(layout.sx >= expectedCssPxPerPageUnit * 1.5, `expected crisp sx, got ${layout.sx}`);
});

test("liveCanvasLayout hard-caps extreme viewport sizes below max side and pixel budget", () => {
  const layout = liveCanvasLayout(
    [10000, 10000],
    { left: 0, top: 0, right: 10000, bottom: 10000, width: 10000, height: 10000 },
    { left: 0, top: 0, right: 5000, bottom: 5000, width: 5000, height: 5000 },
    2,
  );
  assert.ok(layout);
  assert.ok(layout.width <= LIVE_CANVAS_MAX_SIDE);
  assert.ok(layout.height <= LIVE_CANVAS_MAX_SIDE);
  assert.ok(layout.width * layout.height <= LIVE_CANVAS_MAX_PIXELS);
});

test("liveCanvasCovers reuses canvas within margin and invalidates on large pan or zoom", () => {
  const viewport = { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 };
  const pageRect1 = { left: -2000, top: -3000, right: 4000, bottom: 5400, width: 6000, height: 8400 };
  const layout = liveCanvasLayout([1000, 1400], pageRect1, viewport, 2);

  // Small pan (50px) stays inside 25% margin -> reuse!
  const pageRectSmallPan = { left: -2050, top: -3050, right: 3950, bottom: 5350, width: 6000, height: 8400 };
  assert.equal(liveCanvasCovers(layout, [1000, 1400], pageRectSmallPan, viewport, 2), true);

  // Large pan (500px) exceeds margin -> reallocate!
  const pageRectBigPan = { left: -2500, top: -3000, right: 3500, bottom: 5400, width: 6000, height: 8400 };
  assert.equal(liveCanvasCovers(layout, [1000, 1400], pageRectBigPan, viewport, 2), false);

  // Zoom change -> reallocate!
  const pageRectZoomed = { left: -2000, top: -3000, right: 6000, bottom: 8200, width: 8000, height: 11200 };
  assert.equal(liveCanvasCovers(layout, [1000, 1400], pageRectZoomed, viewport, 2), false);
});

test("liveCanvasContainsPoint checks page-space bounds with padding", () => {
  const layout = { ox: 100, oy: 200, ow: 300, oh: 400 };
  assert.equal(liveCanvasContainsPoint(layout, 250, 350, 5), true);
  assert.equal(liveCanvasContainsPoint(layout, 102, 350, 5), false);
  assert.equal(liveCanvasContainsPoint(layout, 405, 350, 0), false);
});

test("drawPressureInkOnCanvas draws circles and quads onto 2D context", () => {
  const ops = [];
  const ctx = {
    save: () => ops.push("save"),
    restore: () => ops.push("restore"),
    beginPath: () => ops.push("beginPath"),
    moveTo: (x, y) => ops.push(["moveTo", Math.round(x), Math.round(y)]),
    lineTo: (x, y) => ops.push(["lineTo", Math.round(x), Math.round(y)]),
    arc: (x, y, r) => ops.push(["arc", Math.round(x), Math.round(y), Math.round(r)]),
    closePath: () => ops.push("closePath"),
    fill: () => ops.push("fill"),
    fillStyle: "",
    globalAlpha: 1,
  };
  const ok = drawPressureInkOnCanvas(
    ctx,
    [[110, 210], [130, 220], [150, 240]],
    [2, 4, 3],
    { ox: 100, oy: 200, sx: 2, sy: 2 },
    "#112233",
  );
  assert.equal(ok, true);
  assert.equal(ctx.fillStyle, "#112233");
  assert.ok(ops.includes("fill"));
  assert.equal(ops.filter((o) => Array.isArray(o) && o[0] === "arc").length, 3);
  assert.equal(ops.filter((o) => o === "closePath").length, 2);
});
