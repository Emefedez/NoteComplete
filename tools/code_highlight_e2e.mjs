import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, startReader, openReader } from './e2e_common.mjs';

const MD = `# Sorting notes

Quicksort in Java:

\`\`\`java
public class Sort {
    // Sorts a[lo..hi] in place.
    static void quick(int[] a, int lo, int hi) {
        if (lo >= hi || hi < 0) return;
        String s = "pivot <b>";
    }
}
\`\`\`

And a shell line:

\`\`\`bash
for f in *.java; do javac "$f"; done # compile
\`\`\`

\`\`\`
no language here
\`\`\`
`;

const JAVA = `import java.util.List;

/** A small class. */
public class Hello {
    @Override
    public String toString() {
        return "Hello, " + 42;
    }
}
`;

const DIR = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : '';
if (DIR) mkdirSync(DIR, { recursive: true });
const server = await startReader();
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, colorScheme: 'dark' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: server.origin });
  const p = await ctx.newPage();
  const errors = [], requests = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => { if (!r.url().startsWith(server.origin) && !/^(data|blob):/.test(r.url())) requests.push(r.url()); });
  p.on('dialog', (d) => d.accept());
  await openReader(p, server.origin);

  const open = async (name, text) => {
    await p.setInputFiles('#file', { name, mimeType: 'text/plain', buffer: Buffer.from(text) });
    await p.waitForFunction((title) => !document.getElementById('textView').hidden && document.getElementById('textTitle').textContent.startsWith(title)
      && document.querySelector('#textBody')?.childNodes.length > 0, name.replace(/\.[^.]+$/, ''), { timeout: 20000 });
  };
  const color = (selector) => p.$eval(selector, (el) => getComputedStyle(el).color);

  await open('Sorting.md', MD);
  await p.waitForSelector('#textBody pre.code-block code.code-highlighted');
  const blocks = await p.$$eval('#textBody pre.code-block', (pres) => pres.map((pre) => ({
    lang: pre.dataset.lang || '', label: getComputedStyle(pre, '::before').content, copy: !!pre.querySelector(':scope > .code-copy'),
    kinds: [...new Set([...pre.querySelectorAll('[class^="tk-"]')].map((s) => s.className))].sort(),
  })));
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].lang, 'Java');
  assert.equal(blocks[0].label, '"Java"');
  for (const k of ['tk-com', 'tk-fn', 'tk-kw', 'tk-num', 'tk-op', 'tk-str', 'tk-type']) assert.ok(blocks[0].kinds.includes(k), `java block has ${k}: ${blocks[0].kinds}`);
  assert.equal(blocks[1].lang, 'Shell');
  for (const k of ['tk-com', 'tk-fn', 'tk-kw', 'tk-str']) assert.ok(blocks[1].kinds.includes(k), `bash block has ${k}`);
  assert.equal(blocks[2].lang, '', 'a block without a language has no label');
  assert.deepEqual(blocks[2].kinds, []);
  assert.ok(blocks.every((x) => x.copy), 'every block has a copy button');
  assert.equal(await p.$$eval('#textBody pre b', (x) => x.length), 0);
  assert.match(await p.textContent('#textBody pre.code-block code'), /"pivot <b>"/);
  const kw = await color('#textBody pre.code-block .tk-kw'), str = await color('#textBody pre.code-block .tk-str'), com = await color('#textBody pre.code-block .tk-com');
  assert.notEqual(kw, str);
  assert.notEqual(str, com);
  assert.equal(kw, 'rgb(209, 151, 232)', 'dark keyword colour');
  assert.ok(!(await p.textContent('#textBody')).includes('Java\npublic'));
  if (DIR) await p.screenshot({ path: DIR + 'markdown-code.png' });
  await p.hover('#textBody pre.code-block');
  await p.click('#textBody pre.code-block > .code-copy');
  await p.waitForSelector('#textBody pre.code-block > .code-copy.copied');
  const copied = await p.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied.startsWith('public class Sort {\n    // Sorts a[lo..hi] in place.'), copied);
  assert.ok(copied.endsWith('}') && !copied.endsWith('\n'));
  console.log('· Markdown: java and bash fences coloured, labelled, copy works; no label for plain fences');

  const tabOutside = (tab) => tab.evaluate((btn) => {
    const pre = btn.parentElement;
    const rect = btn.getBoundingClientRect();
    const before = pre.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (!btn.contains(hit)) return false;
    btn.style.display = 'none';
    const after = pre.getBoundingClientRect();
    btn.style.removeProperty('display');
    return rect.left >= before.right - 1 && rect.right <= innerWidth && before.height === after.height;
  });
  assert.ok(await tabOutside(p.locator('#textBody .code-copy').first()));
  await p.setViewportSize({ width: 390, height: 820 });
  assert.ok(await tabOutside(p.locator('#textBody .code-copy').last()));
  assert.ok(await p.$eval('#textBody', (el) => el.scrollWidth <= el.clientWidth));
  await p.setViewportSize({ width: 1180, height: 820 });
  await p.evaluate(() => document.getElementById('printDoc').click());
  const frame = p.frameLocator('#printFrame');
  const tab = frame.locator('pre > .code-copy').nth(1);
  await tab.waitFor({ timeout: 5000 });
  assert.ok(await tabOutside(tab));
  await p.setViewportSize({ width: 390, height: 820 });
  const firstTab = frame.locator('pre > .code-copy').first();
  await firstTab.scrollIntoViewIfNeeded();
  assert.ok(await tabOutside(firstTab), 'narrow print preview tab is reachable');
  await p.setViewportSize({ width: 1180, height: 820 });
  await tab.press('Enter');
  await frame.locator('pre > .code-copy.copied').waitFor({ timeout: 3000 });
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'for f in *.java; do javac "$f"; done # compile');
  assert.equal(await frame.locator('[data-excluded="true"]').count(), 0);
  if (DIR) await p.screenshot({ path: DIR + 'code-preview.png' });
  await p.emulateMedia({ media: 'print' });
  assert.equal(await tab.isVisible(), false);
  await p.emulateMedia({ media: 'screen' });
  await p.evaluate(() => { window.notecompleteFiles = { printHtml: (html) => { window.printed = html; } }; });
  await p.click('#printDialogGo');
  await p.waitForFunction(() => window.printed, null, { timeout: 5000 });
  assert.equal(await p.evaluate(() => {
    delete window.notecompleteFiles;
    const doc = new DOMParser().parseFromString(window.printed, 'text/html');
    return doc.querySelectorAll('pre > code').length === 3 && !doc.querySelector('pre button, pre svg');
  }), true);
  const pdfHtml = await p.evaluate(async () => {
    const { markdownPdfHtml } = await import('./markdown-pdf.js');
    window.notecompleteCode = {};
    try {
      const html = await markdownPdfHtml({ documentText: 'x', keepSource: false,
        toHtml: () => '<pre><code class="language-java">int x;</code></pre>' });
      return new DOMParser().parseFromString(html, 'text/html').querySelector('pre').innerHTML;
    } finally { delete window.notecompleteCode; }
  });
  assert.match(pdfHtml, /code-highlighted/);
  assert.doesNotMatch(pdfHtml, /button|svg|code-result/);
  const sheet = await ctx.newPage();
  await sheet.goto(server.origin + '/code-highlight.css');
  const html = await p.evaluate(async () => {
    const { buildCheatsheetHtml, starterCheatsheetData } = await import('./cheatsheet-html.js');
    const data = starterCheatsheetData();
    data.sections[0].blocks.unshift(data.sections[2].blocks[0]);
    return buildCheatsheetHtml(data);
  });
  await sheet.setContent(html);
  const sheetTab = sheet.locator('.cs-copy-btn').first();
  assert.ok(await tabOutside(sheetTab));
  await sheetTab.click();
  await sheet.locator('.cs-copy-btn.copied').waitFor({ timeout: 3000 });
  assert.match(await sheet.evaluate(() => navigator.clipboard.readText()), /\nint solve\(int n\)/);
  if (DIR) await sheet.screenshot({ path: DIR + 'code-sheet.png' });
  await sheet.emulateMedia({ media: 'print' });
  assert.equal(await sheetTab.isVisible(), false);
  await sheet.close();
  console.log('· external tabs copy without shifting code or excluding sections, and print cleanly');

  await open('Hello.java', JAVA);
  await p.waitForSelector('#textBody.text-code .tk-kw');
  assert.equal(await p.getAttribute('#textBody', 'data-lang'), 'java');
  const kinds = await p.$$eval('#textBody [class^="tk-"]', (s) => [...new Set(s.map((x) => x.className))].sort());
  for (const k of ['tk-anno', 'tk-com', 'tk-fn', 'tk-kw', 'tk-num', 'tk-str', 'tk-type']) assert.ok(kinds.includes(k), `java doc has ${k}`);
  assert.equal(await p.textContent('#textBody'), JAVA);
  await p.click('#textBody');
  await p.keyboard.press('Control+f');
  await p.waitForSelector('#textFindBar:not([hidden])');
  await p.fill('#textFindInput', 'String toString');
  await p.waitForFunction(() => /1 of 1/.test(document.getElementById('textFindCount').textContent));
  await p.keyboard.press('Escape');
  if (DIR) await p.screenshot({ path: DIR + 'java-document.png' });
  console.log('· a .java text document is coloured, and Find works across its tokens');

  await p.click('#textEdit');
  await p.waitForSelector('#textEditor .code-editor textarea.doc-editor-plain');
  const area = '#textEditor .code-editor textarea';
  await p.$eval(area, (ta) => { const at = ta.value.indexOf('toString() {') + 'toString() {'.length; ta.focus(); ta.setSelectionRange(at, at); });
  await p.keyboard.press('Enter');
  await p.keyboard.type('int x = 1;');
  let value = await p.inputValue(area);
  assert.match(value, /toString\(\) \{\n {8}int x = 1;\n {8}return/, 'Enter after { indents one level more');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  await p.keyboard.type('y();');
  value = await p.inputValue(area);
  assert.match(value, /int x = 1;\n {12}y\(\);\n/, 'Enter keeps 8 spaces, Tab adds 4');
  await p.keyboard.press('Shift+Tab');
  value = await p.inputValue(area);
  assert.match(value, /int x = 1;\n {8}y\(\);\n/, 'Shift+Tab outdents');
  await p.keyboard.press('End');
  await p.keyboard.press('Enter');
  await p.keyboard.type('f(');
  assert.match(await p.inputValue(area), /\n {8}f\(\)\n/);
  await p.keyboard.type('2)');
  assert.match(await p.inputValue(area), /\n {8}f\(2\)\n/);
  await p.keyboard.press('Control+z');
  await p.waitForFunction(() => [...document.querySelectorAll('#textEditor .code-editor-back .tk-fn')].some((s) => s.textContent === 'y'));
  const sameText = await p.$eval('#textEditor .code-editor', (w) => w.querySelector('.code-editor-back').textContent.replace(/ $/, '') === w.querySelector('textarea').value);
  assert.ok(sameText, 'the coloured copy matches the text');
  const offsets = await p.$eval('#textEditor .code-editor', (w) => {
    const ta = w.querySelector('textarea'), code = w.querySelector('.code-editor-text');
    const a = getComputedStyle(ta), c = getComputedStyle(w.querySelector('.code-editor-back'));
    return [a.paddingLeft, c.paddingLeft, a.paddingTop, c.paddingTop, a.fontSize, c.fontSize, a.lineHeight, c.lineHeight, code.getBoundingClientRect().left - w.getBoundingClientRect().left];
  });
  assert.equal(offsets[0], offsets[1]); assert.equal(offsets[2], offsets[3]); assert.equal(offsets[4], offsets[5]); assert.equal(offsets[6], offsets[7]);
  await p.$eval(area, (ta) => { ta.value += '\n'.repeat(200) + '// end'; ta.dispatchEvent(new Event('input')); ta.scrollTop = 300; ta.dispatchEvent(new Event('scroll')); });
  assert.match(await p.$eval('#textEditor .code-editor-text', (c) => c.style.transform), /translate\(.*-300px\)/);
  await p.$eval(area, (ta) => { ta.scrollTop = 0; ta.dispatchEvent(new Event('scroll')); });
  if (DIR) await p.screenshot({ path: DIR + 'java-editor.png' });
  await p.click('#textEdit');
  await p.waitForSelector('#textBody.text-code .tk-kw');
  assert.match(await p.textContent('#textBody'), /int x = 1;/);
  assert.equal(await p.$$eval('#textEditor .code-editor', (x) => x.length), 0, 'the editor is gone');
  console.log('· the code editor: Enter keeps/adds indentation, Tab/Shift+Tab, auto-closing brackets, colours follow typing and scrolling');

  assert.deepEqual(requests.filter((u) => !u.startsWith('https://accounts.google.com/')), [], 'nothing is fetched from the network');
  assert.deepEqual(errors, []);
  console.log('code highlight e2e: ok');
} finally {
  await b.close();
  await server.stop();
}
