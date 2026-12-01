import { renameSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, writeFile, rm } from 'node:fs/promises';

export const FRESH_MS = 30 * 60_000;
const MAX_TABS = 60;

export function cleanState(state) {
  if (!state || typeof state !== 'object') return null;
  const text = (v, max = 512) => (typeof v === 'string' && v.length <= max ? v : '');
  const out = {
    entryKey: text(state.entryKey),
    slot: text(state.slot, 128),
    title: text(state.title, 300),
    page: Number.isInteger(state.page) && state.page >= 0 && state.page < 100_000 ? state.page : 0,
  };
  return out.entryKey || out.slot ? out : null;
}

export function sessionOf(windows, now = Date.now()) {
  let count = 0;
  return {
    reason: 'update',
    at: now,
    windows: windows.map((w) => {
      const tabs = [];
      let active = 0;
      for (const tab of w.tabs || []) {
        const state = cleanState(tab.state);
        if (!state || count >= MAX_TABS) continue;
        if (tab.active) active = tabs.length;
        tabs.push(state);
        count++;
      }
      return { tabs, active };
    }),
  };
}

export async function saveSession(file, windows, now = Date.now()) {
  await writeFile(file, JSON.stringify(sessionOf(windows, now)));
}

export async function takeSession(file, now = Date.now()) {
  let data;
  try { data = JSON.parse(await readFile(file, 'utf8')); } catch { return null; }
  await rm(file, { force: true }).catch(() => {});
  if (data?.reason !== 'update' || !Number.isFinite(data.at) || now - data.at > FRESH_MS || now < data.at - 60_000) return null;
  return readWindows(data);
}

function readWindows(data) {
  if (!Array.isArray(data.windows) || !data.windows.length) return null;
  let remaining = MAX_TABS;
  const windows = data.windows.slice(0, 20).map((w) => {
    const tabs = (Array.isArray(w?.tabs) ? w.tabs : []).slice(0, remaining).map(cleanState).filter(Boolean);
    remaining -= tabs.length;
    const active = Number.isInteger(w?.active) && w.active >= 0 && w.active < tabs.length ? w.active : 0;
    return { tabs, active };
  });
  return windows.some((w) => w.tabs.length) ? { windows } : null;
}

export async function readLastDocuments(file) {
  try { return readWindows(JSON.parse(await readFile(file, 'utf8'))); }
  catch { return null; }
}

export function writeLastDocuments(file, session) {
  if (!session) { rmSync(file, { force: true }); return; }
  const tmp = file + '.tmp';
  writeFileSync(tmp, JSON.stringify(session));
  renameSync(tmp, file);
}
