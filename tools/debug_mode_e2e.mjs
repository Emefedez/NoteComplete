import assert from 'node:assert/strict';
import { chromium, startReader, openReader } from './e2e_common.mjs';

const server = await startReader({ port: 0 });
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const errors = [];
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 850 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await openReader(p, server.origin);

  // Debug mode starts off and button sits right alongside Lag log in Help menu
  assert.equal(await p.getAttribute('#debugModeToggle', 'aria-checked'), 'false');
  assert.equal(await p.locator('#debugOverlay').count(), 0);

  // Toggle Debug mode on via Help menu button
  await p.evaluate(() => document.getElementById('debugModeToggle').click());
  await p.waitForSelector('#debugOverlay:not([hidden])');
  assert.equal(await p.getAttribute('#debugModeToggle', 'aria-checked'), 'true');

  // Wait for live FPS & frame times to populate
  await p.waitForFunction(() => {
    const fps = document.querySelector('#debugOverlay [data-field="fps"]')?.textContent?.trim();
    return fps && /^\d+$/.test(fps) && Number(fps) > 0;
  }, { timeout: 5000 });

  const avgText = await p.textContent('#debugOverlay [data-field="avg"]');
  const pressureText = await p.textContent('#debugOverlay [data-field="pressureText"]');
  assert.match(avgText, /\d+\.\d ms/, `unexpected avg frame time: ${avgText}`);
  assert.match(pressureText, /^(Low|Moderate|High|Critical) · \d+%$/, `unexpected pressure: ${pressureText}`);

  // Persists across reload
  await p.reload();
  await p.waitForSelector('#debugOverlay:not([hidden])');
  assert.equal(await p.getAttribute('#debugModeToggle', 'aria-checked'), 'true');

  // Closing via overlay close button turns it off and syncs menu state
  await p.click('#debugOverlay .debug-overlay-close');
  await p.waitForSelector('#debugOverlay[hidden]', { state: 'attached' });
  assert.equal(await p.getAttribute('#debugModeToggle', 'aria-checked'), 'false');

  assert.deepEqual(errors, []);
  console.log('Debug mode end to end: passed.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await b.close();
  await server.close?.();
  process.exit(process.exitCode || 0);
}
