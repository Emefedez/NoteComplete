import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cheatsheetPrompt,
  cleanCheatsheetData,
  starterCheatsheetData,
  buildCheatsheetHtml,
} from './cheatsheet-html.js';

test('cheatsheetPrompt enforces page limit, priorities, focus mode, and source bundle', () => {
  const prompt = cheatsheetPrompt({
    title: 'ACII Parcial 2',
    maxPages: 3,
    columns: 2,
    focus: 'traps',
    priorities: 'Prioritize DMA buffers and TIM2 formulas from P4',
    language: 'Spanish',
    sourceBundle: '=== P4.pdf ===\nTIM2 runs at 84 MHz.',
  });
  assert.match(prompt, /AT MOST 3 A4 pages/);
  assert.match(prompt, /dual-column/);
  assert.match(prompt, /Prioritize DMA buffers and TIM2 formulas/);
  assert.match(prompt, /strictly in Spanish/);
  assert.match(prompt, /TIM2 runs at 84 MHz/);
  assert.match(prompt, /Exam traps & formulas/);
});

test('cleanCheatsheetData sanitizes sections, blocks, priorities, and defaults', () => {
  const clean = cleanCheatsheetData({
    title: '  STM32 Guide ',
    subtitle: 'Rule #1: volatile in ISR',
    sections: [
      {
        id: 'sec 1',
        title: '1 · Interrupts',
        source: 'P4 p.5',
        priority: 'high',
        blocks: [
          { type: 'list', items: ['One', '', 'Two'] },
          { type: 'table', headers: ['Pin', 'Mode'], rows: [['PA5', 'Output']] },
          { type: 'code', lang: 'C', code: '@@k volatile bool flag = false;' },
          { type: 'key', title: 'Rule', text: 'Never call HAL_Delay in ISR' },
          { type: 'bad', title: 'Trap', text: 'Forgetting volatile' },
          { type: 'list', items: [] },
        ],
      },
    ],
  });
  assert.equal(clean.title, 'STM32 Guide');
  assert.equal(clean.sections.length, 1);
  assert.equal(clean.sections[0].id, 'sec-1');
  assert.equal(clean.sections[0].priority, 'high');
  assert.equal(clean.sections[0].blocks.length, 5);
  assert.deepEqual(clean.sections[0].blocks[0].items, ['One', 'Two']);
});

test('buildCheatsheetHtml outputs A4 print CSS, dual-col toggle, print-friendly patterns, and editable block controls', () => {
  const html = buildCheatsheetHtml(starterCheatsheetData('Test Chuleta'), {
    maxPages: 2,
    columns: 2,
    printFriendly: true,
    autoPrintFriendly: true,
  });
  assert.match(html, /@page\s*\{\s*size:\s*A4;/);
  assert.match(html, /class="dual-col print-friendly print-auto-pf"/);
  assert.match(html, /id="csColToggle"/);
  assert.match(html, /id="csPfToggle"/);
  assert.match(html, /id="csEditToggle"/);
  assert.match(html, /id="csFitBtn"/);
  assert.match(html, /repeating-linear-gradient/);
  assert.match(html, /radial-gradient/);
  assert.match(html, /\.cs-dot/);
  assert.match(html, /@@k int solve/);
  assert.match(html, /Test Chuleta/);
});
