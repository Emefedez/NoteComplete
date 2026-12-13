import test from 'node:test';
import assert from 'node:assert/strict';
import { pageThumbnails } from './page-thumbnails.js';

test('closing a document clears thumbnail work and ignores a view arriving after close', async () => {
  const pending = Promise.withResolvers();
  let requests = 0;
  const thumbnails = pageThumbnails({
    app: { doc: {}, panels: [] },
    call() { requests++; return pending.promise; },
  });
  const panel = { index: 0 };
  thumbnails.queueThumbnail(panel);
  thumbnails.queueThumbnail({ index: 1 });
  thumbnails.updatePagePreview(panel, true);
  assert.equal(thumbnails.thumbQueue.size, 1);
  assert.equal(thumbnails.thumbsDue.size, 1);
  thumbnails.resetThumbnails();
  pending.resolve({ svg: '<svg/>' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 1);
  assert.equal(thumbnails.thumbQueue.size, 0);
  assert.equal(thumbnails.thumbsDue.size, 0);
  assert.equal(panel.thumbnailLoading, false);
  assert.equal(panel.thumbnailReady, undefined);
});
