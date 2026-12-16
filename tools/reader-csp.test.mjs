import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { HTML_DOCUMENTS_INHERIT_POLICY, policy, header, strictPolicy, strictHeader, reasons, frameAncestors, metaTag, inventory, allows } from './reader-csp.mjs';

const reader = new URL('../apps/reader/', import.meta.url);
const read = (name) => readFileSync(new URL(name, reader), 'utf8');
const PAGES = ['index.html', 'tabs.html', 'uml.html', 'charts.html'];
const ORIGINS = ['https://example.github.io', 'http://localhost:8767', 'notecomplete://reader', 'http://127.0.0.1:8768', 'http://192.168.1.20:41237', 'https://example.trycloudflare.com'];
const tags = (html) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)].map(([whole, name, attrs]) => ({ whole, name: name.toLowerCase(), attrs }));

test('index.html, tabs.html, uml.html and charts.html carry the policy of reader-csp.mjs, before anything loads', () => {
  for (const page of PAGES) {
    const html = read(page);
    const found = html.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/g) || [];
    assert.equal(found.length, 1, `${page}: one policy meta tag`);
    assert.equal(found[0], metaTag, `${page}: the meta tag is not the one \`node tools/reader-csp.mjs\` prints`);
    const first = html.search(/<(script|link|style|img|iframe)\b/i);
    assert.ok(html.indexOf(found[0]) < first, `${page}: the policy comes before the first script, style or link`);
  }
  assert.doesNotMatch(header, /["<>\n,]/);
});

test('the pages have no inline script, no on…= handlers and no javascript: addresses', () => {
  for (const page of PAGES) {
    const html = read(page);
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(m[1], /\ssrc="\.\/[\w./-]+"/, `${page}: a script without a file of the app as src`);
      assert.equal(m[2].trim(), '', `${page}: a script with code written in the page`);
    }
    for (const tag of tags(html)) {
      assert.doesNotMatch(tag.attrs, /\son[a-z]+\s*=/i, `${page}: an event handler attribute in ${tag.whole.slice(0, 80)}`);
      assert.doesNotMatch(tag.attrs, /javascript:/i, `${page}: a javascript: address in ${tag.whole.slice(0, 80)}`);
      assert.ok(!['base', 'object', 'embed'].includes(tag.name), `${page}: <${tag.name}>`);
      if (tag.name === 'script' || tag.name === 'link' || tag.name === 'iframe') {
        const address = /\s(?:src|href)="([^"]*)"/.exec(tag.attrs)?.[1];
        if (address !== undefined) assert.match(address, /^\.\//, `${page}: ${tag.whole.slice(0, 80)} loads from outside the app`);
      }
    }
  }
});

test('script comes from the app and the hosts listed, and plugins and <base> are refused', () => {
  for (const [name, list] of [['in force', policy], ['aimed at', strictPolicy]]) {
    assert.deepEqual(list['object-src'], ["'none'"], name);
    assert.deepEqual(list['base-uri'], ["'none'"], name);
    assert.deepEqual(list['default-src'], ["'self'"], name);
    const script = list['script-src'];
    for (const source of script) assert.ok(source.startsWith("'") || source === 'blob:' || source === 'http://127.0.0.1:*' || /^https:\/\/[a-z.]+\/[\w/]+$/.test(source), `${name}: script-src ${source}`);
    assert.ok(script.includes("'wasm-unsafe-eval'"), name);
    for (const origin of ORIGINS) {
      assert.ok(allows(script, './app.js', origin), `${name}: ${origin} runs its own app.js`);
      assert.ok(!allows(script, 'https://evil.example/x.js', origin), `${name}: ${origin} refuses script from elsewhere`);
      assert.ok(!allows(script, 'https://accounts.google.com/other.js', origin), `${name}: only the sign-in script from accounts.google.com`);
      assert.ok(!allows(list['frame-src'], 'https://evil.example/', origin), `${name}: ${origin} refuses frames from elsewhere`);
      assert.ok(allows(list['frame-src'], './index.html?tab=1', origin), `${name}: tabs.html frames the reader`);
      assert.ok(allows(list['worker-src'], './worker.js', origin) && !allows(list['worker-src'], 'https://evil.example/w.js', origin), name);
    }
  }
  for (const [name, list] of Object.entries(policy)) assert.ok(!list.includes('http:') && !list.includes('*'), name);
  assert.equal(frameAncestors, "frame-ancestors 'self'");
  assert.ok(!header.includes('frame-ancestors') && !header.includes('report-uri') && !header.includes('sandbox'), 'a meta tag ignores these');
});

test('inline script and eval are allowed only while HTML documents are shown with srcdoc', () => {
  const inherits = /\.srcdoc\s*=/.test(read('html-view.js'));
  assert.equal(HTML_DOCUMENTS_INHERIT_POLICY, inherits, inherits
    ? 'html-view.js shows documents in a srcdoc frame, which inherits the page policy: HTML_DOCUMENTS_INHERIT_POLICY must be true'
    : 'html-view.js no longer uses srcdoc: set HTML_DOCUMENTS_INHERIT_POLICY to false in tools/reader-csp.mjs and paste the new meta tag');
  const extra = policy['script-src'].filter((source) => !strictPolicy['script-src'].includes(source));
  assert.deepEqual(extra, HTML_DOCUMENTS_INHERIT_POLICY ? ["'unsafe-inline'", "'unsafe-eval'"] : []);
  for (const name of Object.keys(policy)) if (name !== 'script-src') assert.deepEqual(policy[name], strictPolicy[name], name);
  assert.doesNotMatch(strictHeader, /script-src[^;]*'unsafe-(inline|eval)'/);
  const own = /const CSP = "([^"]+)"/.exec(read('html-view.js'))?.[1];
  assert.ok(own, 'the document policy in html-view.js');
  if (HTML_DOCUMENTS_INHERIT_POLICY) for (const part of own.split(';').map((p) => p.trim()).filter(Boolean)) {
    const [name, ...list] = part.split(/\s+/);
    if (name === 'default-src') continue;
    for (const source of list) if (source !== "'none'") assert.ok(policy[name]?.includes(source), `HTML documents use ${name} ${source}; the page policy would take it away`);
  }
});

test('every source has a reason, and no nonce or hash switches unsafe-inline off', () => {
  for (const [name, list] of Object.entries(policy)) for (const source of list) {
    assert.ok((reasons[name][source] || '').length > 10, `${name} ${source} has no reason`);
    assert.doesNotMatch(source, /^'(nonce|sha\d+)-|strict-dynamic/, `${name} ${source}`);
  }
});

const NOT_REQUESTED = [
  ['https://ko-fi.com/emefedez', 'Optional donation link opened externally from Help or setup', ['setup-wizard.js']],
  ['http://www.w3.org/2000/svg', 'XML namespace of createElementNS'],
  ['http://www.w3.org/1999/xhtml', 'XML namespace (math-boxes.js)'],
  ['https://www.googleapis.com/auth/drive', 'OAuth scope names (drive-client.js), not addresses that are fetched'],
  ['https://www.dropbox.com/oauth2/authorize', 'Dropbox OAuth authorization page opened in a sign-in popup (dropbox-auth.js)'],
  ['http://127.0.0.1:53691/dropbox-callback', 'desktop loopback redirect URI shown in Connection setup (dropbox-browser.js)'],
  ['https://archive.org/details/', 'example text and placeholders: the address a person pastes (archive-client.js, index.html)'],
  ['https://drive.google.com/drive/folders/', 'placeholder text in index.html'],
  ['http://host', 'a comment in sync.js describing an invite link'],
  ['https://…', 'example text shown to the person (index.html, collab.js)'],
  ['http://${text}', 'sync.js parses a typed invite; the connection it makes is ws: or wss:'],
  ['https://${value}', 'web-view.js completes a typed link, opened in <webview> or the browser, never fetched by the page'],
  ['http://schema.omg.org/spec/', 'XMI and UML namespaces and type references written into exported files (uml-xml.js)'],
  ['https://notecomplete.app/xmi/layout', 'the XML namespace of the layout NoteComplete keeps in XMI files (uml-xml.js)'],
  ['https://cloud.example.com/s/', 'example Nextcloud share link placeholder (index.html, cloud-collab.js)'],
  ['https://cloud.example.edu/s/', 'example Nextcloud share link placeholder (cloud-collab.js)'],
  ['https://www.yellowbridge.com/chinese/character-stroke-order.php', 'external link to YellowBridge stroke order dictionary opened in a new tab (prefabs/hanzi/editor.js, chinese/lookup-panel.js)'],
  ['https://cloud.university.edu/s/', 'example Nextcloud share link placeholder (cloud-collab.js)'],
  ['https://host/[index.php/]s/', 'comment describing Nextcloud share link pattern (chunked-note.js)'],
  ['http://127.0.0.1:53691/callback', 'desktop loopback OAuth callback shown in guided setup (cloud-collab.js)'],
  ['https://console.cloud.google.com/', 'external link to Google Cloud Console opened in a new tab (cloud-collab.js)'],
  ['https://www.dropbox.com/developers/apps', 'external link to Dropbox App Console opened in a new tab (cloud-collab.js)'],
  ['https://archive.org/upload', 'external link to Internet Archive uploader opened in a new tab (cloud-collab.js)'],
  ['http://192.168.1.x:41239', 'example Companion LAN address', ['agent-connect-ui.js']],
  ['http://127.0.0.1:41239…', 'Companion status text', ['agent-connect-ui.js']],
  ['https://emefedez.github.io/NoteComplete/altstore-source.json', 'AltStore source copied to the clipboard for another app', ['app.js', 'setup-wizard.js']],
  ['https://drive.google.com/drive/u/0/my-drive', 'Drive opens in the browser or desktop web view', ['app.js', 'cloud-save.js']],
  ['https://nextcloud.com', 'Nextcloud opens in the browser or desktop web view', ['app.js']],
  ['https://www.dropbox.com/home', 'Dropbox opens in the browser or desktop web view', ['app.js']],
  ['https://www.dropbox.com/install', 'Dropbox installer page opened in the browser', ['cloud-collab.js']],
  ['https://www.dropbox.com/download?plat=lnx.x86_64', 'Dropbox installer link opened in the browser', ['cloud-collab.js']],
  ['https://www.icloud.com/notes/', 'Apple Notes links opened by the desktop bridge', ['app.js', 'apple-notes-import.js', 'index.html']],
  ['https://${m[0]}', 'Adds a scheme before parsing a pasted Apple Notes link', ['apple-notes-import.js']],
  ['https://${input}', 'Adds a scheme before parsing a pasted Google Docs link', ['google-doc-link.js']],
  ['https://docs.google.com/document/d/…', 'Example Google Docs link', ['index.html']],
  ['https://docs.google.com/document/d/', 'Public export fetched by the desktop process', ['google-doc-link.js']],
  ['https://docs.google.com/spreadsheets/d/', 'Public export fetched by the desktop process', ['google-doc-link.js']],
  ['https://docs.google.com/presentation/d/', 'Public export fetched by the desktop process', ['google-doc-link.js']],
  ['https://docs.google.com/drawings/d/', 'Public export fetched by the desktop process', ['google-doc-link.js']],
  ['https://drive.usercontent.google.com/download?', 'Public download fetched by the desktop process', ['google-doc-link.js']],
  ['http://www.w3.org/1999/xlink', 'XML namespace written into ODT exports', ['markdown-odt-package.js', 'odt-export.js']],
  ['http://purl.org/dc/elements/1.1/', 'Dublin Core XML namespace written into ODT exports', ['markdown-odt-package.js', 'odt-export.js']],
  ['https://moovi.uvigo.gal', 'Moodle instance handled by the desktop bridge and examples in the setup UI', ['moodle-browser.js', 'setup-modules.js', 'index.html']],
  ['https://moodle.example.edu', 'Example Moodle instance', ['setup-wizard.js']],
  ['https://cloud.example.com/remote.php/dav/files/user/', 'Example WebDAV address', ['setup-modules.js']],
  ['https://example.com/page', 'Example document link', ['index.html']],
  ['https://notecomplete-pencil-relay.your-subdomain.workers.dev', 'Example relay address', ['index.html', 'setup-wizard.js']],
];

test('every address named in the reader\'s code is in the inventory and allowed', () => {
  for (const entry of inventory) {
    assert.ok(policy[entry.directive], `${entry.url}: no directive ${entry.directive}`);
    for (const origin of ORIGINS) assert.ok(allows(policy[entry.directive], entry.url, origin), `${entry.directive} does not allow ${entry.url} (${entry.feature}) at ${origin}`);
    assert.ok(allows(strictPolicy[entry.directive], entry.url), `the strict policy does not allow ${entry.url}`);
  }
  const files = [...readdirSync(reader).filter((name) => name.endsWith('.js') && !name.includes('.test.')), ...readdirSync(new URL('chinese/', reader)).filter((name) => name.endsWith('.js')).map((name) => `chinese/${name}`), ...PAGES];
  const literal = inventory.filter((entry) => entry.literal !== false);
  const unknown = [], seen = new Set();
  for (const name of files) {
    for (const [address] of read(name).replace(metaTag, '').matchAll(/\b(?:https?|wss?):\/\/[^\s'"`<>)]+/g)) {
      if (NOT_REQUESTED.some(([prefix, , files]) => (!files || files.includes(name)) && address.startsWith(prefix))) continue;
      const entry = literal.find((e) => address.startsWith(e.url));
      if (entry) seen.add(entry.url); else unknown.push(`${name}: ${address}`);
    }
  }
  assert.deepEqual(unknown, [], 'addresses that are neither in the inventory of tools/reader-csp.mjs (with the directive that must allow them) nor in NOT_REQUESTED');
  assert.deepEqual(literal.map((e) => e.url).filter((url) => !seen.has(url)), [], 'inventory entries no longer found in the source: remove them or mark them literal: false');
});

test('the matcher used above follows the rules it claims', () => {
  assert.ok(allows(['https:'], 'https://a.example/x'));
  assert.ok(!allows(['https:'], 'http://a.example/x'));
  assert.ok(allows(["'self'"], 'ws://192.168.1.20:41237/', 'http://192.168.1.20:41237'));
  assert.ok(!allows(["'self'"], 'ws://192.168.1.21:41237/', 'http://192.168.1.20:41237'));
  assert.ok(allows(['https://*.archive.org'], 'https://ia800100.us.archive.org/1/items/x.pdf'));
  assert.ok(!allows(['https://*.archive.org'], 'https://archive.org.evil.example/'));
  assert.ok(allows(['https://accounts.google.com/gsi/'], 'https://accounts.google.com/gsi/button'));
  assert.ok(!allows(['https://accounts.google.com/gsi/client'], 'https://accounts.google.com/gsi/client2'));
  assert.ok(!allows(["'none'"], './app.js'));
  assert.ok(!allows(["'unsafe-inline'", "'wasm-unsafe-eval'"], './app.js'));
});

test('the sharing server limits framing with a header', () => {
  const source = readFileSync(new URL('../apps/desktop/collab-server.js', import.meta.url), 'utf8');
  assert.ok(source.includes(`'Content-Security-Policy': "${frameAncestors}"`));
});
