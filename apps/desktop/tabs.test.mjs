import test from 'node:test';
import assert from 'node:assert/strict';
import { tabStore, resolveDropPoints, findDropTarget } from './tabs.js';

test('tabs open next to the active one, close to a neighbour and reorder', () => {
  const s = tabStore();
  s.add(1, 'a'); s.add(1, 'b'); s.activate('a'); s.add(1, 'c');
  assert.deepEqual(s.list(1).map(t => t.id), ['a', 'c', 'b']);
  assert.equal(s.active(1), 'c');
  s.update('c', { title: '  Memoria 1 ', dirty: true });
  assert.deepEqual(s.list(1)[1], { id: 'c', title: 'Memoria 1', dirty: true, active: true });
  assert.equal(s.neighbour(1, 1), 'b');
  assert.equal(s.neighbour(1, -2), 'b');
  s.move('b', 0);
  assert.deepEqual(s.list(1).map(t => t.id), ['b', 'a', 'c']);
  assert.deepEqual(s.remove('c'), { window: 1, active: 'a', left: 2 });
  s.activate('b');
  assert.deepEqual(s.remove('b'), { window: 1, active: 'a', left: 1 });
  assert.deepEqual(s.remove('a'), { window: 1, active: null, left: 0 });
  assert.deepEqual(s.list(1), []);
  assert.equal(s.remove('a'), null);
});

test('windows keep their own tabs', () => {
  const s = tabStore();
  s.add(1, 'a'); s.add(2, 'b'); s.add(2, 'c', { activate: false });
  assert.equal(s.windowOf('c'), 2);
  assert.equal(s.active(2), 'b');
  assert.deepEqual(s.all().map(t => [t.window, t.id]), [[1, 'a'], [2, 'b'], [2, 'c']]);
  assert.equal(s.move('a', 'x'), false);
});

test('a tab moved to another window keeps its title and becomes active there', () => {
  const s = tabStore();
  s.add(1, 'a'); s.add(1, 'b');
  s.update('b', { title: 'Memoria 1', dirty: true });
  assert.deepEqual(s.transfer('b', 2), { window: 1, active: 'a', left: 1 });
  assert.deepEqual(s.list(2), [{ id: 'b', title: 'Memoria 1', dirty: true, active: true }]);
  assert.deepEqual(s.list(1).map(t => t.id), ['a']);
  assert.equal(s.windowOf('b'), 2);
  assert.equal(s.transfer('b', 2), null);
  assert.equal(s.transfer('x', 3), null);
});

test('transferring the last tab of a window leaves left: 0 so the source window can close', () => {
  const s = tabStore();
  s.add(1, 'only');
  s.add(2, 'existing');
  s.update('only', { title: 'Detached', dirty: true });
  assert.deepEqual(s.transfer('only', 2), { window: 1, active: null, left: 0 });
  assert.deepEqual(s.list(1), []);
  assert.deepEqual(s.list(2).map(t => [t.id, t.active, t.title, t.dirty]), [
    ['existing', false, 'Home', false],
    ['only', true, 'Detached', true],
  ]);
});

test('findDropTarget picks the topmost visible non-source window covering the drop point', () => {
  const source = { id: 1, bounds: { x: 0, y: 0, width: 800, height: 600 }, visible: true, minimized: false, destroyed: false };
  const back = { id: 2, bounds: { x: 700, y: 0, width: 800, height: 600 }, visible: true, minimized: false, destroyed: false };
  const front = { id: 3, bounds: { x: 750, y: 20, width: 800, height: 600 }, visible: true, minimized: false, destroyed: false };
  const minimized = { id: 4, bounds: { x: 800, y: 0, width: 800, height: 600 }, visible: true, minimized: true, destroyed: false };
  const hidden = { id: 5, bounds: { x: 800, y: 0, width: 800, height: 600 }, visible: false, minimized: false, destroyed: false };
  const candidates = [source, back, front, minimized, hidden];

  // Overlapping point over both back and front: focusOrder [1, 3, 2] picks front (3).
  assert.equal(
    findDropTarget(candidates, { sourceId: 1, sourceBounds: source.bounds, cursor: { x: 900, y: 100 }, focusOrder: [1, 3, 2] })?.id,
    3,
  );
  // Flipping focusOrder [1, 2, 3] picks back (2).
  assert.equal(
    findDropTarget(candidates, { sourceId: 1, sourceBounds: source.bounds, cursor: { x: 900, y: 100 }, focusOrder: [1, 2, 3] })?.id,
    2,
  );
  // Point still inside sourceBounds does not merge into a window occluded behind source.
  assert.equal(
    findDropTarget(candidates, { sourceId: 1, sourceBounds: source.bounds, cursor: { x: 760, y: 100 }, focusOrder: [1, 3, 2] }),
    null,
  );
  // Empty desktop space returns null.
  assert.equal(
    findDropTarget(candidates, { sourceId: 1, sourceBounds: source.bounds, cursor: { x: 2000, y: 900 }, focusOrder: [1, 3, 2] }),
    null,
  );
});

test('resolveDropPoints and findDropTarget fall back to pointer coordinates when Wayland reports cursor (0, 0)', () => {
  const pts = resolveDropPoints({
    cursor: { x: 0, y: 0 },
    eventPoint: { screenX: 1100, screenY: 120, clientX: 1100, clientY: 90 },
    sourceContentBounds: { x: 0, y: 30, width: 800, height: 570 },
  });
  assert.deepEqual(pts[0], { x: 1100, y: 120 });

  const target = { id: 2, bounds: { x: 900, y: 0, width: 800, height: 600 }, visible: true, minimized: false, destroyed: false };
  const cornerWindow = { id: 3, bounds: { x: 0, y: 0, width: 500, height: 500 }, visible: true, minimized: false, destroyed: false };
  assert.equal(
    findDropTarget([target, cornerWindow], {
      sourceId: 1,
      sourceBounds: { x: 100, y: 100, width: 700, height: 500 },
      sourceContentBounds: { x: 100, y: 130, width: 700, height: 470 },
      cursor: { x: 0, y: 0 },
      eventPoint: { screenX: NaN, screenY: NaN, clientX: 900, clientY: 50 },
      focusOrder: [1, 3, 2],
    })?.id,
    2,
  );
});
