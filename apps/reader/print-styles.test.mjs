import { lineLimitTexts } from './page-export.js';
import { markdownAssetResolver, filterMarkdownSections } from './print-reduced-color.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printStyleCss, savedPrintStyles, CHEAT_SHEET } from './print-styles.js';

test('style masks are bounded, default adds no CSS and groups combine independently', () => {
  for (const value of [0, -1, 16, 1.5, '1', null, NaN]) assert.equal(printStyleCss(value), '');
  const patterns = [/font-size: 9pt/, /margin-bottom: 1.8mm/, /--sheet-accent/, /column-count: 2/];
  for (let mask = 1; mask <= CHEAT_SHEET; mask++) {
    const css = printStyleCss(mask);
    patterns.forEach((pattern, i) => assert.equal(pattern.test(css), Boolean(mask & (1 << i))));
  }
});

test('reduced ink keeps layout groups without injecting colored headings', () => {
  const css = printStyleCss(CHEAT_SHEET, true);
  assert.match(css, /column-count: 2/);
  assert.match(css, /font-size: 9pt/);
  assert.doesNotMatch(css, /sheet-accent|color: white/);
});

test('only valid non-reserved local preset names and masks load', () => {
  assert.deepEqual(savedPrintStyles('invalid'), []);
  assert.deepEqual(savedPrintStyles('{}'), []);
  const valid = { name: 'Exam week', mask: 10 };
  assert.deepEqual(savedPrintStyles(JSON.stringify([null, {}, { name: 'DEFAULT', mask: 1 },
    { name: ' ', mask: 2 }, { name: 'Too many groups', mask: 16 }, valid])), [valid]);
});


test('MCP images survive separate rendering, section exclusion and line limits without duplicate definitions', () => {
  const hash = 'nc-' + 'a'.repeat(64);
  const ref = '![clock][' + hash + ']';
  const definition = '[' + hash + ']: data:image/jpeg;base64,YQ==';
  const body = '# One\n' + ref + '\n' + ref;
  const source = body + '\n# Two\n\n' + definition + '\n[nc-' + 'b'.repeat(64) + ']: data:image/png;base64,Yg==';
  const resolve = markdownAssetResolver(source);
  assert.equal(resolve(source), source);
  assert.equal(resolve(body), body + '\n\n' + definition);
  assert.equal(resolve('plain'), 'plain');
  assert.equal(filterMarkdownSections(source, [1]), resolve(body));
  assert.equal(lineLimitTexts({ documentText: source }, 3).documentText, resolve(body));
});
