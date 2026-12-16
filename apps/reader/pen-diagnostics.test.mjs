import test from 'node:test';
import assert from 'node:assert/strict';
import { createPenDiagnostics } from './pen-diagnostics.js';

test('createPenDiagnostics tracks pointer telemetry and frame p95 stats', () => {
  const diag = createPenDiagnostics({ maxFrames: 10 });
  diag.recordEvent({
    type: 'pointermove',
    pointerType: 'pen',
    pointerId: 7,
    buttons: 1,
    pressure: 0.625,
    tiltX: 12,
    tiltY: -8,
    width: 1,
    height: 1,
    getCoalescedEvents: () => [{}, {}, {}],
  });
  diag.recordFrame(100);
  diag.recordFrame(108.3);
  diag.recordFrame(116.6);
  diag.recordFrame(136.6);

  const s = diag.summary();
  assert.equal(s.event.pointerType, 'pen');
  assert.equal(s.event.coalesced, 3);
  assert.equal(s.samples, 3);
  assert.ok(s.p95FrameMs >= 19.9);
  assert.match(diag.formatText(), /PEN pen#7 btn=1 p=0\.625/);
});
