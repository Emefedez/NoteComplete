import test from 'node:test';
import assert from 'node:assert/strict';
import { isHtmlName, prepareHtml, htmlViewer } from './html-view.js';
import { fileKind, prepareDocument } from './media-import.js';

test('isHtmlName identifies html and htm extensions', () => {
  assert.equal(isHtmlName('exercise.html'), true);
  assert.equal(isHtmlName('exam.htm'), true);
  assert.equal(isHtmlName('EXAM.HTML'), true);
  assert.equal(isHtmlName('notes.noteful'), false);
  assert.equal(isHtmlName('document.pdf'), false);
  assert.equal(isHtmlName(''), false);
});

test('fileKind identifies html files and keeps pdf detection strict', () => {
  const enc = (s) => new TextEncoder().encode(s);
  assert.equal(fileKind('exam.html', enc('<!doctype html><html><body>Test</body></html>')), 'html');
  assert.equal(fileKind('exam.htm', enc('<html><body>Test</body></html>')), 'html');
  assert.equal(fileKind('opaque', enc('<!doctype html><html><body>Test</body></html>')), 'html');
  assert.equal(fileKind('opaque', enc('<html><body>Test</body></html>')), 'html');
  // Strict non-html extension should throw if content is html
  assert.throws(() => fileKind('looks-like-a.pdf', enc('<html>not a PDF')));
});

test('prepareDocument prepares html document with text content', async () => {
  const htmlContent = '<!doctype html><html><head><title>ACII</title></head><body>Examen</body></html>';
  const file = new File([htmlContent], 'Examen_Extenso_Temario_1_ACII.html', { type: 'text/html' });
  const doc = await prepareDocument(file);
  assert.equal(doc.kind, 'html');
  assert.equal(doc.title, 'Examen_Extenso_Temario_1_ACII');
  assert.equal(doc.text, htmlContent);
  assert.ok(doc.bytes instanceof ArrayBuffer);
});

test('prepareHtml injects localStorage shim into head or html without breaking markup', () => {
  const src = '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Exam</title></head><body><h1>ACII</h1></body></html>';
  const prepared = prepareHtml(src, { acii_chuleta_theme: 'dark' });
  assert.match(prepared, /<script>\(function\(\)\{var seed=\{"acii_chuleta_theme":"dark"\},zoom=1;/);
  assert.match(prepareHtml(src, {}, null, 1.5), /zoom=1\.5;/);
  assert.match(prepared, /Object\.defineProperty\(window,'localStorage'/);
  assert.ok(prepared.includes('<h1>ACII</h1>'));
  assert.ok(prepared.indexOf('seed=') > prepared.indexOf('<head>'));
});

test('prepareHtml inlines a vendored Tailwind in place of the CDN script', () => {
  const src = '<html><head><script src="https://cdn.tailwindcss.com"></script><script>tailwind.config={darkMode:"class"}</script></head><body class="dark"></body></html>';
  const plain = prepareHtml(src, {});
  assert.match(plain, /src="https:\/\/cdn\.tailwindcss\.com"/);
  const script = 'var tailwind={};';
  const prepared = prepareHtml(src, {}, null, 1, { script });
  assert.ok(!prepared.includes('cdn.tailwindcss.com'));
  assert.ok(prepared.includes(`<script>${script}</script>`));
  assert.ok(prepared.indexOf(script) < prepared.indexOf('tailwind.config'));
  assert.ok(prepared.indexOf('seed=') > prepared.indexOf('<head>'));
});

test('htmlViewer configures sandbox and manages document lifecycle', () => {
  const events = [];
  const root = { hidden: true };
  const frame = {
    attributes: {},
    setAttribute(k, v) { this.attributes[k] = v; },
    srcdoc: '',
    contentWindow: {},
  };
  const title = { textContent: '' };
  const reload = { onclick: null };
  const clear = { onclick: null };

  const viewer = htmlViewer({
    root,
    frame,
    title,
    reload,
    clear,
    status: (msg) => events.push(msg),
  });

  assert.equal(frame.attributes.sandbox, 'allow-scripts allow-modals allow-forms');
  assert.ok(frame.attributes.csp.includes("default-src 'none'"));
  assert.equal(viewer.hasDocument, false);
  assert.equal(viewer.visible, false);

  viewer.open({
    text: '<html><head></head><body>ACII Exam</body></html>',
    fingerprint: 'test-doc-123',
    name: 'Examen ACII',
  });

  assert.equal(viewer.hasDocument, true);
  assert.equal(viewer.visible, true);
  assert.equal(root.hidden, false);
  assert.equal(title.textContent, 'Examen ACII');
  assert.equal(viewer.name, 'Examen ACII');
  assert.ok(frame.srcdoc.includes('ACII Exam'));

  viewer.hide();
  assert.equal(viewer.visible, false);
  assert.equal(root.hidden, true);
  assert.equal(viewer.hasDocument, true);

  viewer.show();
  assert.equal(viewer.visible, true);
  assert.equal(root.hidden, false);

  viewer.close();
  assert.equal(viewer.visible, false);
  assert.equal(viewer.hasDocument, false);
  assert.equal(frame.srcdoc, '');
});

test('htmlViewer renders each document into a new iframe', () => {
  const made = [];
  const element = () => {
    const el = {
      attrs: {}, srcdoc: '', contentWindow: {}, replacedBy: null,
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      replaceWith(next) { this.replacedBy = next; },
    };
    el.ownerDocument = { createElement: () => { const next = element(); made.push(next); return next; } };
    return el;
  };
  const first = element();
  first.setAttribute('id', 'htmlFrame');
  first.setAttribute('title', 'HTML document');
  const viewer = htmlViewer({ root: { hidden: true }, frame: first });
  viewer.open({ text: '<html><head></head><body>One</body></html>', fingerprint: 'a', name: 'One' });
  assert.equal(made.length, 1);
  assert.equal(first.replacedBy, made[0]);
  assert.equal(first.srcdoc, '');
  assert.equal(made[0].attrs.id, 'htmlFrame');
  assert.equal(made[0].attrs.sandbox, 'allow-scripts allow-modals allow-forms');
  assert.ok(made[0].attrs.csp.includes("default-src 'none'"));
  assert.ok(made[0].srcdoc.includes('One'));
  viewer.open({ text: '<html><head></head><body>Two</body></html>', fingerprint: 'b', name: 'Two' });
  assert.equal(made[0].replacedBy, made[1]);
  assert.ok(made[1].srcdoc.includes('Two'));
  viewer.close();
  assert.equal(made[2].srcdoc, '');
});

test('prepareHtml adds Dark Reader and its switch only when asked', () => {
  const src = '<html><head></head><body>Page</body></html>';
  assert.ok(!prepareHtml(src, {}).includes('noteCompleteDark'));
  const dark = prepareHtml(src, {}, { script: 'window.DarkReader={x:"</script>"}', on: true, colors: { darkSchemeBackgroundColor: '#15171b' } });
  assert.ok(dark.includes('window.DarkReader={x:"<\\/script>"}'));
  assert.match(dark, /var want=true,colors=\{"darkSchemeBackgroundColor":"#15171b"\}/);
  assert.ok(dark.indexOf('DarkReader') < dark.indexOf('<body>'));
});

test('htmlViewer loads Dark Reader for dark pages and switches it in place', async () => {
  const sent = [];
  const frame = { attributes: {}, setAttribute(k, v) { this.attributes[k] = v; }, srcdoc: '', contentWindow: { postMessage: (m) => sent.push(m) } };
  let loads = 0;
  const viewer = htmlViewer({ root: { hidden: true }, frame, darkScript: async () => { loads++; return 'window.DarkReader={}'; } });
  viewer.open({ text: '<html><head></head><body>Light</body></html>', fingerprint: 'l', name: 'Light' });
  assert.ok(!frame.srcdoc.includes('DarkReader'));
  viewer.setDark(true);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(loads, 1);
  assert.ok(frame.srcdoc.includes('var want=true'));
  viewer.setDark(false);
  assert.deepEqual(sent, [{ noteCompleteDark: false }]);
  viewer.setDark(true);
  assert.deepEqual(sent.at(-1), { noteCompleteDark: true });
  assert.equal(loads, 1);
});

test('htmlViewer sends page zoom to the open frame', () => {
  const sent = [];
  const frame = { attributes: {}, setAttribute(k, v) { this.attributes[k] = v; }, srcdoc: '', contentWindow: { postMessage: (m) => sent.push(m) } };
  const viewer = htmlViewer({ root: { hidden: true }, frame });
  viewer.setZoom(1.25);
  assert.deepEqual(sent, [], 'nothing open yet');
  viewer.open({ text: '<html><head></head><body>x</body></html>', fingerprint: 'z', name: 'Z' });
  assert.match(frame.srcdoc, /zoom=1\.25;/);
  viewer.setZoom(2);
  assert.deepEqual(sent, [{ noteCompleteZoom: 2 }]);
});
