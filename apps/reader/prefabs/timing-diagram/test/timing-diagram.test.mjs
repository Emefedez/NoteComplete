import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseWave, render, name, PRESETS } from '../render.js';

test('parseWave handles all wave alphabet tokens: 0, 1, p, P, n, N, x, z, =, .', () => {
  const res = parseWave('01pPnNxz=.');
  assert.equal(res.cycles, 10);
  assert.deepEqual(
    res.cells.map((c) => c.kind),
    ['0', '1', 'p', 'p', 'n', 'n', 'x', 'z', '=', '='],
  );
  assert.equal(res.cells[2].arrow, false, 'p has no arrow');
  assert.equal(res.cells[3].arrow, true, 'P has rising edge arrow');
  assert.equal(res.cells[4].arrow, false, 'n has no arrow');
  assert.equal(res.cells[5].arrow, true, 'N has falling edge arrow');
  assert.equal(res.cells[9].extend, true, '. extends bus segment');
  assert.equal(res.dataConsumed, 1, '. does not consume extra data');
});

test('parseWave bus data consumption and extension spans', () => {
  const res = parseWave('x.==.=x', ['ADDR', 'D0', 'D1']);
  assert.equal(res.cycles, 7);
  assert.equal(res.dataConsumed, 3);
  assert.deepEqual(
    res.spans.map((s) => ({ start: s.start, length: s.length, kind: s.kind, label: s.label })),
    [
      { start: 0, length: 2, kind: 'x', label: '' },
      { start: 2, length: 1, kind: '=', label: 'ADDR' },
      { start: 3, length: 2, kind: '=', label: 'D0' },
      { start: 5, length: 1, kind: '=', label: 'D1' },
      { start: 6, length: 1, kind: 'x', label: '' },
    ],
  );

  // Clock repeats each cycle with '.'
  const clk = parseWave('P...');
  assert.equal(clk.spans.length, 4);
  assert.ok(clk.spans.every((s) => s.kind === 'p' && s.length === 1 && s.arrow === true));

  // Missing data entries degrade gracefully to empty string
  const shortData = parseWave('===', ['ONLY_ONE']);
  assert.equal(shortData.spans[0].label, 'ONLY_ONE');
  assert.equal(shortData.spans[1].label, '');
  assert.equal(shortData.spans[2].label, '');
});

test('markers, presets, and SVG output validation', () => {
  const spi = render(PRESETS.spi.spec);
  assert.ok(spi.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(spi.svg.endsWith('</svg>'));
  assert.ok(spi.width > 300 && spi.height > 150);
  assert.match(spi.svg, /SPI Transfer/);
  assert.match(spi.svg, /10 ns \/ cycle/);
  assert.match(spi.svg, /MOSI/);
  assert.match(spi.svg, /CMD/);
  assert.match(spi.svg, /Start/);
  assert.match(spi.svg, /End/);
  assert.match(spi.svg, /<polygon/, 'bus hexagons rendered');
  assert.equal(name(), 'Timing diagram');

  // DFF preset with rising clock arrows
  const dff = render(PRESETS.dff.spec);
  assert.match(dff.svg, /D Flip-Flop/);
  assert.match(dff.svg, /fill="#0f766e"/, 'clock edge arrow rendered');

  // PWM preset
  const pwm = render(PRESETS.pwm.spec);
  assert.match(pwm.svg, /Reload/);
});

test('empty, malformed, and escaped inputs are handled safely', () => {
  // Leading dot and whitespace / unknown chars
  const weird = parseWave(' . ? 0 1 ');
  assert.equal(weird.cycles, 4);
  assert.equal(weird.cells[0].kind, 'z');
  assert.equal(weird.cells[1].kind, 'x');

  // Escaping special XML characters
  const esc = render({
    title: 'Bus <A&B>',
    timescale: '1 < 2',
    signals: [{ name: 'D<0>', wave: '=', data: ['X&Y'] }],
    markers: [{ cycle: 0.5, label: 'T<0>' }],
  });
  assert.match(esc.svg, /Bus &lt;A&amp;B&gt;/);
  assert.match(esc.svg, /D&lt;0&gt;/);
  assert.match(esc.svg, /X&amp;Y/);
  assert.match(esc.svg, /T&lt;0&gt;/);

  // Empty signals & malformed markers
  const empty = render({
    title: '',
    signals: [],
    markers: [{ cycle: 'bad', label: 'ignored' }, null],
    cycleWidth: 999,
  });
  assert.ok(empty.svg.startsWith('<svg') && empty.svg.endsWith('</svg>'));
  assert.match(empty.svg, /No signals defined/);
  assert.equal(normalize({ cycleWidth: 999 }).cycleWidth, 84, 'cycleWidth clamped');
  assert.equal(normalize({}).signals.length, 4, 'default normalize yields SPI preset');
});
