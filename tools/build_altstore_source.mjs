#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'apps/mobile/package.json'), 'utf8'));
const version = process.env.NOTECOMPLETE_VERSION || pkg.version || '2.1.22';
const tag = version.startsWith('v') ? version : `v${version}`;
const verClean = version.replace(/^v/, '');
const outPath = process.argv[2] || path.join(root, 'apps/reader/altstore-source.json');

const source = {
  name: 'NoteComplete',
  identifier: 'com.notecomplete.altstore',
  subtitle: 'Offline Noteful / PDF / Markdown reader & editor with native Apple Pencil Pro support',
  description: 'Official AltStore / SideStore feed for NoteComplete iPad & iOS builds. In the EU, install AltStore Classic via AltStore PAL (or use SideStore) to sideload without booting macOS.',
  iconURL: 'https://emefedez.github.io/NoteComplete/icon-512.png?logo=3',
  website: 'https://emefedez.github.io/NoteComplete/',
  tintColor: '#087BFF',
  apps: [
    {
      name: 'NoteComplete',
      bundleIdentifier: 'com.notecomplete.viewer',
      developerName: 'Emefedez',
      subtitle: 'Handwriting, PDF, Markdown & Study Reader',
      localizedDescription: 'Full offline NoteComplete reader bundled locally with native Apple Pencil Pro squeeze & double-tap quick menu (UIPencilInteraction), multi-core PDF rendering, audio-synced notes, and AI Companion bridge.',
      iconURL: 'https://emefedez.github.io/NoteComplete/icon-512.png?logo=3',
      tintColor: '#087BFF',
      category: 'productivity',
      versions: [
        {
          version: verClean,
          date: new Date().toISOString().slice(0, 10),
          localizedDescription: `NoteComplete ${tag} with native Apple Pencil Pro squeeze/double-tap support and bundled offline reader.`,
          downloadURL: `https://github.com/Emefedez/NoteComplete/releases/download/${tag}/NoteComplete-iPad-${tag}.ipa`,
          size: 45000000,
          minOSVersion: '15.1',
        },
      ],
      appPermissions: {
        entitlements: [],
        privacy: {
          NSLocalNetworkUsageDescription: 'Connects to local NoteComplete Desktop and Companion servers on your Wi-Fi network.',
          NSCameraUsageDescription: 'Scans pairing QR codes and captures note images.',
          NSMicrophoneUsageDescription: 'Records audio synced with handwritten notes.',
        },
      },
    },
  ],
  news: [],
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(source, null, 2) + '\n', 'utf8');
console.log(`Wrote AltStore source feed (${tag}) to ${outPath}`);
