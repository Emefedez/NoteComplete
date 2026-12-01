import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../apps/desktop/collab-server.js';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');

export const READER_ROOT = fileURLToPath(new URL('../apps/reader/', import.meta.url));
export const samplePath = (name) => fileURLToPath(new URL(`../samples/${name}`, import.meta.url));

export const startReader = (options = {}) =>
  startServer({ root: READER_ROOT, host: '127.0.0.1', address: '127.0.0.1', notes: null, ...options });

export async function openReader(page, origin) {
  await page.goto(origin + '/');
  await page.waitForFunction(() => !document.getElementById('open').disabled);
}
