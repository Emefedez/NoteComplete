import { execFile } from 'node:child_process';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { OTHER_TYPES, OWN_TYPES, VPP_TYPE } from './open-with.js';

const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function mimeXml() {
  const types = [...OWN_TYPES, VPP_TYPE].map(t => `  <mime-type type="${t.mimeType}">
    <comment>${xml(t.name)}</comment>
${t.ext.map(e => `    <glob pattern="*.${e}"/>`).join('\n')}
    <icon name="notecomplete"/>
  </mime-type>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">\n${types}\n</mime-info>\n`;
}

const execQuote = p => `"${p.replace(/(["`$\\])/g, '\\$1').replace(/%/g, '%%')}"`;

export function desktopEntry(appImage, icon = 'notecomplete') {
  const mimes = [...OWN_TYPES, ...OTHER_TYPES].map(t => t.mimeType);
  return `[Desktop Entry]
Version=1.0
Name=NoteComplete
GenericName=Noteful reader
Comment=Local-first reader and editor for Noteful notes
Exec=env ELECTRON_OZONE_PLATFORM_HINT=auto ${execQuote(appImage)} %U
StartupNotify=true
StartupWMClass=NoteComplete
Terminal=false
Icon=${icon}
Type=Application
Categories=Office;
MimeType=${[...new Set(mimes)].join(';')};
`;
}

export function euroOfficeDesktopEntry(appImage, icon = 'notecomplete') {
  const mimes = [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.oasis.opendocument.text',
    'application/rtf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.oasis.opendocument.presentation',
  ];
  return `[Desktop Entry]
Version=1.0
Name=Euro-Office (NoteComplete)
GenericName=Office Suite
Comment=Edit Word, Excel and PowerPoint files locally in NoteComplete
Exec=env ELECTRON_OZONE_PLATFORM_HINT=auto ${execQuote(appImage)} --euro-office %U
StartupNotify=true
StartupWMClass=NoteComplete
Terminal=false
Icon=${icon}
Type=Application
Categories=Office;WordProcessor;Spreadsheet;Presentation;
MimeType=${mimes.join(';')};
`;
}

export async function setEuroOfficeMenuEntry(enabled, { appImage = process.env.APPIMAGE, platform = process.platform, home = os.homedir(), exec = run } = {}) {
  if (platform !== 'linux' || !appImage || !path.isAbsolute(appImage)) return false;
  const data = process.env.XDG_DATA_HOME || path.join(home, '.local/share');
  const appsDir = path.join(data, 'applications');
  const file = path.join(appsDir, 'notecomplete-euro-office.desktop');
  if (enabled) {
    const changed = await writeIfChanged(file, euroOfficeDesktopEntry(appImage));
    if (changed) await exec('update-desktop-database', [appsDir]);
    return true;
  }
  await unlink(file).catch(() => {});
  await exec('update-desktop-database', [appsDir]);
  return false;
}

const run = (file, args) => new Promise(resolve => execFile(file, args, { timeout: 15000 }, (error, stdout) => resolve(error ? null : String(stdout))));
async function writeIfChanged(file, content) {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content);
  try { if ((await readFile(file)).equals(bytes)) return false; } catch {   }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return true;
}

export async function integrateLinux({ appImage = process.env.APPIMAGE, iconPath, platform = process.platform, home = os.homedir(), exec = run } = {}) {
  if (platform !== 'linux' || !appImage || !path.isAbsolute(appImage)) return false;
  const data = process.env.XDG_DATA_HOME || path.join(home, '.local/share');
  const theme = path.join(data, 'icons/hicolor');
  const icon = iconPath && await readFile(iconPath).catch(() => null);
  const iconChanged = icon ? await writeIfChanged(path.join(theme, '512x512/apps/notecomplete.png'), icon) : false;
  if (iconChanged) await exec('gtk-update-icon-cache', ['-f', '-t', theme]);
  const mimeChanged = await writeIfChanged(path.join(data, 'mime/packages/notecomplete.xml'), mimeXml());
  const entryChanged = await writeIfChanged(path.join(data, 'applications/notecomplete.desktop'), desktopEntry(appImage));
  if (mimeChanged) await exec('update-mime-database', [path.join(data, 'mime')]);
  if (entryChanged) await exec('update-desktop-database', [path.join(data, 'applications')]);
  if (mimeChanged || entryChanged) {
    await exec('xdg-mime', ['default', 'notecomplete.desktop', ...OWN_TYPES.map(t => t.mimeType)]);
  }
  return iconChanged || mimeChanged || entryChanged;
}
