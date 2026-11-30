import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownMathForOffice, stripHighlightsForOffice } from './reader/markdown-prefab.js';

const fake = (tex) => `data:image/png;base64,${Buffer.from(tex).toString('hex')}`;

test('formulas starting with a digit keep the $ pairing', async () => {
  const md = '| $t_{p}$ | $1\\;bit$. Si es $1$ la página, si es $0$ no. |';
  const out = await markdownMathForOffice(md, fake);
  assert.equal((out.match(/!\[/g) || []).length, 4);
  assert.ok(out.includes('. Si es ![1]'));
  assert.ok(!out.includes('$'));
});

test('prices are not formulas', async () => {
  const md = 'Cuesta $5 y luego $6 más.';
  assert.equal(await markdownMathForOffice(md, fake), md);
});

test('highlights around formulas leave no == behind', async () => {
  const md = 'Si es =={green}$1$== ok, =={red}$0$== no, ==amarillo==.';
  const out = await markdownMathForOffice(stripHighlightsForOffice(md), fake);
  assert.ok(!out.includes('=='));
  assert.ok(out.includes('amarillo.'));
});

test('base64 == padding inside pictures is not a highlight', () => {
  const md = 'a ![x](data:image/png;base64,AAAA==) b ![y](data:image/png;base64,BBBB==) c';
  assert.equal(stripHighlightsForOffice(md), md);
});
