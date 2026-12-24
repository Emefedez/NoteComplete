import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, evaluateGate, simulateCircuit, render, name, GATE_TYPES, PRESETS } from '../render.js';

test('exhaustive 2-input truth tables for all 7 gate types', () => {
  const pairs = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  const expected = {
    AND: [0, 0, 0, 1],
    OR: [0, 1, 1, 1],
    NAND: [1, 1, 1, 0],
    NOR: [1, 0, 0, 0],
    XOR: [0, 1, 1, 0],
    XNOR: [1, 0, 0, 1],
  };

  for (const [type, exp] of Object.entries(expected)) {
    assert.deepEqual(
      pairs.map((p) => evaluateGate(type, p)),
      exp,
      `${type} 2-input truth table`,
    );
  }

  // NOT truth table (including unknown X)
  assert.equal(evaluateGate('NOT', [0]), 1);
  assert.equal(evaluateGate('NOT', [1]), 0);
  assert.equal(evaluateGate('NOT', ['X']), 'X');
  assert.equal(evaluateGate('NOT', []), 'X');

  // 3-valued logic controlling values (0 dominates AND/NAND, 1 dominates OR/NOR)
  assert.equal(evaluateGate('AND', [0, 'X']), 0);
  assert.equal(evaluateGate('AND', [1, 'X']), 'X');
  assert.equal(evaluateGate('NAND', [0, 'X']), 1);
  assert.equal(evaluateGate('OR', [1, 'X']), 1);
  assert.equal(evaluateGate('OR', [0, 'X']), 'X');
  assert.equal(evaluateGate('NOR', [1, 'X']), 0);
  assert.equal(evaluateGate('XOR', [1, 'X']), 'X');
  assert.equal(evaluateGate('XNOR', [0, 'X']), 'X');

  // Verify all 7 gate types are listed
  assert.deepEqual(GATE_TYPES, ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR']);
});

test('Half Adder simulation produces exact Sum and Carry for all 4 input combinations', () => {
  const cases = [
    { A: 0, B: 0, S: 0, C: 0 },
    { A: 0, B: 1, S: 1, C: 0 },
    { A: 1, B: 0, S: 1, C: 0 },
    { A: 1, B: 1, S: 0, C: 1 },
  ];

  for (const tc of cases) {
    const spec = {
      ...PRESETS.halfAdder.spec,
      inputs: [
        { id: 'A', label: 'A', value: tc.A },
        { id: 'B', label: 'B', value: tc.B },
      ],
    };
    const sim = simulateCircuit(spec);
    assert.equal(sim.hasCycle, false);
    assert.equal(sim.error, '');
    assert.equal(sim.outputs.S, tc.S, `Sum for A=${tc.A}, B=${tc.B}`);
    assert.equal(sim.outputs.C, tc.C, `Carry for A=${tc.A}, B=${tc.B}`);
    assert.equal(sim.depths.A, 0);
    assert.equal(sim.depths.G1, 1);
    assert.equal(sim.depths.G2, 1);
  }
});

test('multi-level presets (2:1 MUX and 2-bit Comparator) propagate deterministically regardless of gate order', () => {
  // Reverse gate order in MUX to verify topological sorting
  const muxReversed = structuredClone(PRESETS.mux2.spec);
  muxReversed.gates.reverse();

  // S=0 selects D0=1
  let sim = simulateCircuit(muxReversed);
  assert.equal(sim.hasCycle, false);
  assert.equal(sim.outputs.Y, 1);
  assert.equal(sim.depths.N1, 1);
  assert.equal(sim.depths.A1, 2);
  assert.equal(sim.depths.O1, 3);

  // S=1 selects D1=0
  muxReversed.inputs[2].value = 1;
  sim = simulateCircuit(muxReversed);
  assert.equal(sim.outputs.Y, 0);

  // 2-bit Comparator: 10 == 10 -> 1, 10 == 11 -> 0
  const cmp = structuredClone(PRESETS.comparator2.spec);
  assert.equal(simulateCircuit(cmp).outputs.OUT, 1);
  cmp.inputs[3].value = 1; // B0 = 1
  assert.equal(simulateCircuit(cmp).outputs.OUT, 0);
});

test('cycle detection returns clean diagnostic and X outputs without infinite loop', () => {
  const sim = simulateCircuit(PRESETS.srLatch.spec);
  assert.equal(sim.hasCycle, true);
  assert.deepEqual(sim.cycleIds, ['G1', 'G2']);
  assert.equal(sim.values.G1, 'X');
  assert.equal(sim.values.G2, 'X');
  assert.equal(sim.outputs.Q, 'X');
  assert.equal(sim.outputs.QN, 'X');
  assert.match(sim.error, /cycle/i);

  // Self-loop cycle
  const selfLoop = simulateCircuit({
    inputs: [],
    gates: [{ id: 'G1', type: 'NOT', inputs: ['G1'] }],
    outputs: [{ id: 'Y', label: 'Y', from: 'G1' }],
  });
  assert.equal(selfLoop.hasCycle, true);
  assert.deepEqual(selfLoop.cycleIds, ['G1']);
  assert.equal(selfLoop.outputs.Y, 'X');
});

test('SVG output validation, escaping, custom coordinates, and empty safety', () => {
  const out = render({
    title: 'A < B & C',
    inputs: [{ id: 'A', label: 'A', value: 1 }, { id: 'B', label: 'B', value: 0 }],
    gates: [{ id: 'G1', type: 'XOR', inputs: ['A', 'B'] }],
    outputs: [{ id: 'S', label: 'Sum', from: 'G1' }],
  });
  assert.ok(out.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(out.svg.endsWith('</svg>'));
  assert.ok(out.width >= 300 && out.height >= 140);
  assert.match(out.svg, /A &lt; B &amp; C/, 'title is XML-escaped');
  assert.match(out.svg, /data-dc-input="A"/, 'interactive switch attribute present');
  assert.match(out.svg, /#15803d/, 'HIGH wire color present');
  assert.match(out.svg, /#64748b/, 'LOW wire color present');
  assert.equal(name(), 'Digital circuit');

  // Cycle diagram renders diagnostic banner cleanly
  const cycOut = render(PRESETS.srLatch.spec);
  assert.match(cycOut.svg, /Combinational cycle detected/);
  assert.match(cycOut.svg, /stroke-dasharray="4 3"/);

  // Explicit gate x/y coordinates respected
  const customPos = render({
    inputs: [{ id: 'A', label: 'A', value: 1 }],
    gates: [{ id: 'G1', type: 'NOT', inputs: ['A'], x: 240, y: 90 }],
    outputs: [{ id: 'Y', label: 'Y', from: 'G1' }],
  });
  assert.match(customPos.svg, /translate\(240 90\)/);

  // Empty / malformed spec safety
  const emptyOut = render({ inputs: [], gates: [], outputs: [] });
  assert.ok(emptyOut.svg.startsWith('<svg') && emptyOut.width >= 300);
  assert.equal(normalize({}).inputs.length, 2, 'default empty normalize yields Half Adder');
});
