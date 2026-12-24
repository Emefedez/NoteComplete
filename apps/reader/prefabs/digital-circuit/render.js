import { escapeHtml } from '../kit/svg.js';

export const GATE_TYPES = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR'];
const GATE_SET = new Set(GATE_TYPES);
const GATE_OP_MAP = {
  AND: 0,
  OR: 1,
  NOT: 2,
  NAND: 3,
  NOR: 4,
  XOR: 5,
  XNOR: 6,
};

function fastEscape(value) {
  const s = String(value ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62 || c === 34) return escapeHtml(s);
  }
  return s;
}

export const PRESETS = {
  halfAdder: {
    label: 'Half Adder',
    summary: '2 inputs (A, B) → XOR Sum + AND Carry',
    spec: {
      type: 'digital-circuit',
      title: 'Half Adder',
      inputs: [
        { id: 'A', label: 'A', value: 1 },
        { id: 'B', label: 'B', value: 0 },
      ],
      gates: [
        { id: 'G1', type: 'XOR', inputs: ['A', 'B'] },
        { id: 'G2', type: 'AND', inputs: ['A', 'B'] },
      ],
      outputs: [
        { id: 'S', label: 'Sum', from: 'G1' },
        { id: 'C', label: 'Carry', from: 'G2' },
      ],
    },
  },
  mux2: {
    label: '2:1 Multiplexer',
    summary: 'Selects D0 or D1 based on selector S',
    spec: {
      type: 'digital-circuit',
      title: '2:1 Multiplexer',
      inputs: [
        { id: 'D0', label: 'D0', value: 1 },
        { id: 'D1', label: 'D1', value: 0 },
        { id: 'S', label: 'S', value: 0 },
      ],
      gates: [
        { id: 'N1', type: 'NOT', inputs: ['S'] },
        { id: 'A1', type: 'AND', inputs: ['D0', 'N1'] },
        { id: 'A2', type: 'AND', inputs: ['D1', 'S'] },
        { id: 'O1', type: 'OR', inputs: ['A1', 'A2'] },
      ],
      outputs: [
        { id: 'Y', label: 'Y', from: 'O1' },
      ],
    },
  },
  comparator2: {
    label: '2-bit Comparator',
    summary: 'Checks if 2-bit numbers A1A0 and B1B0 are equal',
    spec: {
      type: 'digital-circuit',
      title: '2-bit Equality Comparator',
      inputs: [
        { id: 'A1', label: 'A1', value: 1 },
        { id: 'B1', label: 'B1', value: 1 },
        { id: 'A0', label: 'A0', value: 0 },
        { id: 'B0', label: 'B0', value: 0 },
      ],
      gates: [
        { id: 'E1', type: 'XNOR', inputs: ['A1', 'B1'] },
        { id: 'E0', type: 'XNOR', inputs: ['A0', 'B0'] },
        { id: 'EQ', type: 'AND', inputs: ['E1', 'E0'] },
      ],
      outputs: [
        { id: 'OUT', label: 'A = B', from: 'EQ' },
      ],
    },
  },
  srLatch: {
    label: 'SR Latch (NAND feedback)',
    summary: 'Cross-coupled NAND gates — demonstrates cycle detection',
    spec: {
      type: 'digital-circuit',
      title: 'SR Latch (Active-Low NAND)',
      inputs: [
        { id: 'S', label: 'S#', value: 0 },
        { id: 'R', label: 'R#', value: 1 },
      ],
      gates: [
        { id: 'G1', type: 'NAND', inputs: ['S', 'G2'] },
        { id: 'G2', type: 'NAND', inputs: ['R', 'G1'] },
      ],
      outputs: [
        { id: 'Q', label: 'Q', from: 'G1' },
        { id: 'QN', label: 'Q#', from: 'G2' },
      ],
    },
  },
};

function cleanId(raw, fallback) {
  const s = String(raw ?? '').trim();
  return s || fallback;
}

export function normalize(raw = {}) {
  const isBlank = !raw || (raw.inputs === undefined && raw.gates === undefined && raw.outputs === undefined);
  const src = isBlank ? PRESETS.halfAdder.spec : raw;

  const seenIds = new Set();
  const uniqueId = (candidate, fallback) => {
    const base = cleanId(candidate, fallback);
    let id = base;
    let n = 2;
    while (seenIds.has(id)) {
      id = `${base}_${n++}`;
    }
    seenIds.add(id);
    return id;
  };

  const inputs = Array.isArray(src.inputs)
    ? src.inputs.map((inp, i) => {
        const id = uniqueId(inp?.id, `IN${i + 1}`);
        const entry = {
          id,
          label: String(inp?.label ?? id),
          value: inp?.value ? 1 : 0,
        };
        if (Number.isFinite(Number(inp?.x)) && inp?.x !== '' && inp?.x != null) entry.x = Number(inp.x);
        if (Number.isFinite(Number(inp?.y)) && inp?.y !== '' && inp?.y != null) entry.y = Number(inp.y);
        return entry;
      })
    : [];

  const gates = Array.isArray(src.gates)
    ? src.gates.map((g, i) => {
        const id = uniqueId(g?.id, `G${i + 1}`);
        const rawType = String(g?.type ?? 'AND').trim().toUpperCase();
        const type = GATE_SET.has(rawType) ? rawType : 'AND';
        const gInputs = Array.isArray(g?.inputs)
          ? g.inputs.map((x) => String(x ?? '').trim()).filter(Boolean)
          : [];
        const entry = { id, type, inputs: gInputs };
        if (Number.isFinite(Number(g?.x)) && g?.x !== '' && g?.x != null) entry.x = Number(g.x);
        if (Number.isFinite(Number(g?.y)) && g?.y !== '' && g?.y != null) entry.y = Number(g.y);
        return entry;
      })
    : [];

  const outputs = Array.isArray(src.outputs)
    ? src.outputs.map((out, i) => {
        const id = uniqueId(out?.id, `OUT${i + 1}`);
        const entry = {
          id,
          label: String(out?.label ?? id),
          from: String(out?.from ?? '').trim(),
        };
        if (Number.isFinite(Number(out?.x)) && out?.x !== '' && out?.x != null) entry.x = Number(out.x);
        if (Number.isFinite(Number(out?.y)) && out?.y !== '' && out?.y != null) entry.y = Number(out.y);
        return entry;
      })
    : [];

  return {
    type: 'digital-circuit',
    title: String(src.title ?? ''),
    inputs,
    gates,
    outputs,
  };
}

export function evaluateGate(type, values) {
  const t = String(type || 'AND').toUpperCase();
  if (!Array.isArray(values) || values.length === 0) return 'X';

  if (t === 'NOT') {
    const v = values[0];
    return v === 0 ? 1 : v === 1 ? 0 : 'X';
  }

  if (t === 'AND' || t === 'NAND') {
    let hasX = false;
    for (let i = 0; i < values.length; i++) {
      if (values[i] === 0) return t === 'AND' ? 0 : 1;
      if (values[i] !== 1) hasX = true;
    }
    if (hasX) return 'X';
    return t === 'AND' ? 1 : 0;
  }

  if (t === 'OR' || t === 'NOR') {
    let hasX = false;
    for (let i = 0; i < values.length; i++) {
      if (values[i] === 1) return t === 'OR' ? 1 : 0;
      if (values[i] !== 0) hasX = true;
    }
    if (hasX) return 'X';
    return t === 'OR' ? 0 : 1;
  }

  if (t === 'XOR' || t === 'XNOR') {
    let parity = 0;
    for (let i = 0; i < values.length; i++) {
      if (values[i] !== 0 && values[i] !== 1) return 'X';
      parity ^= values[i];
    }
    return t === 'XOR' ? parity : (parity ^ 1);
  }

  return 'X';
}

// WeakMap cache from raw.gates array -> compiled integer-indexed topology
const topologyCache = new WeakMap();

function isTopologyValid(raw, c) {
  const rawInputs = raw.inputs;
  const rawGates = raw.gates;
  const rawOutputs = raw.outputs;
  if (!Array.isArray(rawInputs) || !Array.isArray(rawGates) || !Array.isArray(rawOutputs)) return false;
  if (rawInputs.length !== c.nIn || rawGates.length !== c.nGates || rawOutputs.length !== c.nOut) return false;

  for (let i = 0; i < c.nIn; i++) {
    const inp = rawInputs[i];
    if (!inp || inp.id !== c.rawInIds[i] || inp.x !== c.rawInX[i] || inp.y !== c.rawInY[i]) return false;
  }
  for (let i = 0; i < c.nGates; i++) {
    const g = rawGates[i];
    if (
      !g ||
      g.id !== c.rawGateIds[i] ||
      g.type !== c.rawGateTypes[i] ||
      g.x !== c.rawGateX[i] ||
      g.y !== c.rawGateY[i]
    ) {
      return false;
    }
    const gi = g.inputs;
    const ci = c.rawGateInRefs[i];
    if (gi !== ci) {
      if (!Array.isArray(gi) || gi.length !== ci.length) return false;
      for (let k = 0; k < gi.length; k++) {
        if (gi[k] !== ci[k]) return false;
      }
    }
  }
  for (let i = 0; i < c.nOut; i++) {
    const o = rawOutputs[i];
    if (!o || o.id !== c.rawOutIds[i] || o.from !== c.rawOutFrom[i] || o.x !== c.rawOutX[i] || o.y !== c.rawOutY[i]) return false;
  }
  return true;
}

function compileTopology(raw) {
  const spec = normalize(raw);
  const nIn = spec.inputs.length;
  const nGates = spec.gates.length;
  const nOut = spec.outputs.length;
  const nNodes = nIn + nGates;

  // Node indices: 0..nIn-1 = inputs, nIn..nIn+nGates-1 = gates
  const idToIdx = new Map();
  const nodeIds = new Array(nNodes);
  const depthsArr = new Int32Array(nNodes);

  for (let i = 0; i < nIn; i++) {
    const id = spec.inputs[i].id;
    idToIdx.set(id, i);
    nodeIds[i] = id;
    depthsArr[i] = 0;
  }
  for (let i = 0; i < nGates; i++) {
    const id = spec.gates[i].id;
    const idx = nIn + i;
    idToIdx.set(id, idx);
    nodeIds[idx] = id;
    depthsArr[idx] = -1;
  }

  // Build flat input index lists and dependency graph
  const gateOps = new Int8Array(nGates);
  const gateInOffset = new Int32Array(nGates + 1);
  let totalGateIns = 0;
  for (let i = 0; i < nGates; i++) {
    gateOps[i] = GATE_OP_MAP[spec.gates[i].type] ?? 0;
    gateInOffset[i] = totalGateIns;
    totalGateIns += spec.gates[i].inputs.length;
  }
  gateInOffset[nGates] = totalGateIns;

  const gateInIdx = new Int32Array(totalGateIns);
  const inDegree = new Int32Array(nGates);
  const depLists = new Array(nGates);
  for (let i = 0; i < nGates; i++) depLists[i] = [];

  const diagnostics = [];
  const seenDep = new Int32Array(nGates);
  seenDep.fill(-1);

  for (let gi = 0; gi < nGates; gi++) {
    const g = spec.gates[gi];
    const base = gateInOffset[gi];
    const gIns = g.inputs;
    for (let k = 0; k < gIns.length; k++) {
      const srcId = gIns[k];
      const srcIdx = idToIdx.get(srcId);
      if (srcIdx === undefined) {
        gateInIdx[base + k] = -1;
        diagnostics.push(`Gate ${g.id} references unknown source "${srcId}"`);
      } else {
        gateInIdx[base + k] = srcIdx;
        if (srcIdx >= nIn) {
          const srcGate = srcIdx - nIn;
          if (seenDep[srcGate] !== gi) {
            seenDep[srcGate] = gi;
            inDegree[gi]++;
            depLists[srcGate].push(gi);
          }
        }
      }
    }
  }

  // Kahn's topological sort using flat Int32Array queue
  const queue = new Int32Array(nGates);
  let qHead = 0;
  let qTail = 0;
  for (let gi = 0; gi < nGates; gi++) {
    if (inDegree[gi] === 0) queue[qTail++] = gi;
  }

  const evalOrder = new Int32Array(nGates);
  const order = [];
  let evalCount = 0;

  while (qHead < qTail) {
    const gi = queue[qHead++];
    evalOrder[evalCount++] = gi;
    order.push(spec.gates[gi].id);

    let maxInDepth = 0;
    const start = gateInOffset[gi];
    const end = gateInOffset[gi + 1];
    for (let p = start; p < end; p++) {
      const srcIdx = gateInIdx[p];
      if (srcIdx >= 0) {
        const d = depthsArr[srcIdx];
        if (d > maxInDepth) maxInDepth = d;
      }
    }
    depthsArr[nIn + gi] = maxInDepth + 1;

    const deps = depLists[gi];
    for (let j = 0; j < deps.length; j++) {
      const depGi = deps[j];
      if (--inDegree[depGi] === 0) {
        queue[qTail++] = depGi;
      }
    }
  }

  // Detect cycles
  let maxDepth = 0;
  for (let i = 0; i < nNodes; i++) {
    if (depthsArr[i] > maxDepth) maxDepth = depthsArr[i];
  }

  const cycleIds = [];
  const inCycle = new Uint8Array(nGates);
  for (let gi = 0; gi < nGates; gi++) {
    if (depthsArr[nIn + gi] === -1) {
      cycleIds.push(spec.gates[gi].id);
      inCycle[gi] = 1;
      depthsArr[nIn + gi] = maxDepth + 1;
    }
  }

  const hasCycle = cycleIds.length > 0;
  if (hasCycle) {
    diagnostics.unshift(`Combinational cycle detected involving: ${cycleIds.join(', ')}`);
  }

  // Output mapping
  const outFromIdx = new Int32Array(nOut);
  const outIds = new Array(nOut);
  const knownAfterNodes = new Set(idToIdx.keys());
  for (let i = 0; i < nOut; i++) {
    const out = spec.outputs[i];
    outIds[i] = out.id;
    const srcIdx = idToIdx.get(out.from);
    if (srcIdx !== undefined) {
      outFromIdx[i] = srcIdx;
    } else {
      // Check if referencing an earlier output
      let earlierOut = -1;
      for (let j = 0; j < i; j++) {
        if (outIds[j] === out.from) {
          earlierOut = nNodes + j;
          break;
        }
      }
      outFromIdx[i] = earlierOut;
    }
    knownAfterNodes.add(out.id);
    if (out.from && !knownAfterNodes.has(out.from)) {
      diagnostics.push(`Output ${out.id} references unknown source "${out.from}"`);
    }
  }

  // Precompute depths object
  const depths = {};
  for (let i = 0; i < nNodes; i++) {
    depths[nodeIds[i]] = depthsArr[i];
  }

  // Store raw validation fingerprints if raw has arrays
  const canCache = raw && Array.isArray(raw.inputs) && Array.isArray(raw.gates) && Array.isArray(raw.outputs);
  const compiled = {
    nIn,
    nGates,
    nOut,
    nNodes,
    nodeIds,
    outIds,
    outFromIdx,
    gateOps,
    gateInOffset,
    gateInIdx,
    evalOrder,
    evalCount,
    inCycle,
    depthsArr,
    depths,
    order,
    hasCycle,
    cycleIds,
    diagnostics,
    error: hasCycle ? diagnostics[0] : '',
    normGates: spec.gates,
    normOutputs: spec.outputs,
    normInputs: spec.inputs,
    layoutWithTitle: null,
    layoutNoTitle: null,
    // Validation fingerprints
    rawInIds: canCache ? raw.inputs.map((x) => x?.id) : null,
    rawInX: canCache ? raw.inputs.map((x) => x?.x) : null,
    rawInY: canCache ? raw.inputs.map((x) => x?.y) : null,
    rawGateIds: canCache ? raw.gates.map((x) => x?.id) : null,
    rawGateTypes: canCache ? raw.gates.map((x) => x?.type) : null,
    rawGateX: canCache ? raw.gates.map((x) => x?.x) : null,
    rawGateY: canCache ? raw.gates.map((x) => x?.y) : null,
    rawGateInRefs: canCache ? raw.gates.map((x) => (Array.isArray(x?.inputs) ? x.inputs.slice() : null)) : null,
    rawOutIds: canCache ? raw.outputs.map((x) => x?.id) : null,
    rawOutFrom: canCache ? raw.outputs.map((x) => x?.from) : null,
    rawOutX: canCache ? raw.outputs.map((x) => x?.x) : null,
    rawOutY: canCache ? raw.outputs.map((x) => x?.y) : null,
    canCache,
  };

  if (canCache) {
    topologyCache.set(raw.gates, compiled);
  }
  return { compiled, spec };
}

function evalCompiled(c, rawInputs) {
  // Encoded in Int8Array: 0 = 0, 1 = 1, -1 = 'X'
  const nIn = c.nIn;
  const nNodes = c.nNodes;
  const nOut = c.nOut;
  const v = new Int8Array(nNodes + nOut);

  for (let i = 0; i < nIn; i++) {
    v[i] = rawInputs[i]?.value ? 1 : 0;
  }

  // Initialize gates to -1 ('X')
  v.fill(-1, nIn, nNodes);

  const evalOrder = c.evalOrder;
  const evalCount = c.evalCount;
  const gateOps = c.gateOps;
  const gateInOffset = c.gateInOffset;
  const gateInIdx = c.gateInIdx;

  for (let step = 0; step < evalCount; step++) {
    const gi = evalOrder[step];
    const start = gateInOffset[gi];
    const end = gateInOffset[gi + 1];
    let res = -1;

    if (end > start) {
      const op = gateOps[gi];
      if (op === 2) {
        // NOT
        const s0 = gateInIdx[start];
        const x0 = s0 >= 0 ? v[s0] : -1;
        res = x0 === 0 ? 1 : x0 === 1 ? 0 : -1;
      } else if (op === 0 || op === 3) {
        // AND (0) / NAND (3)
        let hasX = false;
        let zero = false;
        for (let p = start; p < end; p++) {
          const s = gateInIdx[p];
          const val = s >= 0 ? v[s] : -1;
          if (val === 0) { zero = true; break; }
          if (val !== 1) hasX = true;
        }
        if (zero) res = op === 0 ? 0 : 1;
        else if (hasX) res = -1;
        else res = op === 0 ? 1 : 0;
      } else if (op === 1 || op === 4) {
        // OR (1) / NOR (4)
        let hasX = false;
        let one = false;
        for (let p = start; p < end; p++) {
          const s = gateInIdx[p];
          const val = s >= 0 ? v[s] : -1;
          if (val === 1) { one = true; break; }
          if (val !== 0) hasX = true;
        }
        if (one) res = op === 1 ? 1 : 0;
        else if (hasX) res = -1;
        else res = op === 1 ? 0 : 1;
      } else if (op === 5 || op === 6) {
        // XOR (5) / XNOR (6)
        let parity = 0;
        let hasX = false;
        for (let p = start; p < end; p++) {
          const s = gateInIdx[p];
          const val = s >= 0 ? v[s] : -1;
          if (val < 0) { hasX = true; break; }
          parity ^= val;
        }
        res = hasX ? -1 : (op === 5 ? parity : (parity ^ 1));
      }
    }

    v[nIn + gi] = res;
  }

  // Outputs
  const outFromIdx = c.outFromIdx;
  for (let i = 0; i < nOut; i++) {
    const src = outFromIdx[i];
    v[nNodes + i] = src >= 0 ? v[src] : -1;
  }

  return v;
}

export function simulateCircuit(raw) {
  let compiled = null;
  let spec = null;

  if (raw && Array.isArray(raw.gates)) {
    const cached = topologyCache.get(raw.gates);
    if (cached && isTopologyValid(raw, cached)) {
      compiled = cached;
      // Refresh lightweight spec inputs/title/output labels without rebuilding gates
      const rawInputs = raw.inputs;
      const normInputs = cached.normInputs;
      const inputs = new Array(cached.nIn);
      for (let i = 0; i < cached.nIn; i++) {
        const ri = rawInputs[i];
        const ni = normInputs[i];
        const val = ri.value ? 1 : 0;
        const lbl = ri.label !== undefined ? String(ri.label) : ni.id;
        inputs[i] = (val === ni.value && lbl === ni.label) ? ni : { id: ni.id, label: lbl, value: val };
      }
      const rawOutputs = raw.outputs;
      const normOutputs = cached.normOutputs;
      let outputsSpec = normOutputs;
      for (let i = 0; i < cached.nOut; i++) {
        const ro = rawOutputs[i];
        const no = normOutputs[i];
        const lbl = ro.label !== undefined ? String(ro.label) : no.id;
        if (lbl !== no.label) {
          if (outputsSpec === normOutputs) outputsSpec = normOutputs.slice();
          outputsSpec[i] = { id: no.id, label: lbl, from: no.from };
        }
      }
      spec = {
        type: 'digital-circuit',
        title: String(raw.title ?? ''),
        inputs,
        gates: cached.normGates,
        outputs: outputsSpec,
      };
    }
  }

  if (!compiled) {
    const res = compileTopology(raw);
    compiled = res.compiled;
    spec = res.spec;
  }

  const v = evalCompiled(compiled, spec.inputs);
  const values = {};
  const nodeIds = compiled.nodeIds;
  const nNodes = compiled.nNodes;
  for (let i = 0; i < nNodes; i++) {
    const x = v[i];
    values[nodeIds[i]] = x < 0 ? 'X' : x;
  }

  const outputs = {};
  const outIds = compiled.outIds;
  const nOut = compiled.nOut;
  for (let i = 0; i < nOut; i++) {
    const x = v[nNodes + i];
    const decoded = x < 0 ? 'X' : x;
    outputs[outIds[i]] = decoded;
    values[outIds[i]] = decoded;
  }

  return {
    spec,
    values,
    outputs,
    depths: compiled.depths,
    order: compiled.order,
    hasCycle: compiled.hasCycle,
    cycleIds: compiled.cycleIds,
    diagnostics: compiled.diagnostics,
    error: compiled.error,
    _compiled: compiled,
    _valBuf: v,
  };
}

export const GATE_W = 54;
export const GATE_H = 36;
export const INPUT_W = 66;
export const INPUT_H = 30;
export const OUTPUT_W = 76;
export const OUTPUT_H = 30;
const COL_GAP = 128;
const ROW_GAP = 64;
const PAD_X = 26;

export const GATE_SHAPES = {
  AND: {
    body: 'M 2,2 L 26,2 A 16,16 0 0,1 26,34 L 2,34 Z',
    bubble: null,
    outX: 42,
    inX: 2,
  },
  NAND: {
    body: 'M 2,2 L 26,2 A 16,16 0 0,1 26,34 L 2,34 Z',
    bubble: { cx: 46, cy: 18, r: 4 },
    outX: 50,
    inX: 2,
  },
  OR: {
    body: 'M 2,2 Q 13,18 2,34 L 20,34 Q 38,34 45,18 Q 38,2 20,2 Z',
    bubble: null,
    outX: 45,
    inX: 7,
  },
  NOR: {
    body: 'M 2,2 Q 13,18 2,34 L 20,34 Q 38,34 45,18 Q 38,2 20,2 Z',
    bubble: { cx: 49, cy: 18, r: 4 },
    outX: 53,
    inX: 7,
  },
  XOR: {
    extra: 'M 0,2 Q 11,18 0,34',
    body: 'M 6,2 Q 17,18 6,34 L 22,34 Q 39,34 46,18 Q 39,2 22,2 Z',
    bubble: null,
    outX: 46,
    inX: 9,
  },
  XNOR: {
    extra: 'M 0,2 Q 11,18 0,34',
    body: 'M 6,2 Q 17,18 6,34 L 22,34 Q 39,34 46,18 Q 39,2 22,2 Z',
    bubble: { cx: 50, cy: 18, r: 4 },
    outX: 54,
    inX: 9,
  },
  NOT: {
    body: 'M 4,3 L 40,18 L 4,33 Z',
    bubble: { cx: 45, cy: 18, r: 4 },
    outX: 49,
    inX: 4,
  },
  DEFAULT: {
    body: 'M 2,2 L 42,2 L 42,34 L 2,34 Z',
    bubble: null,
    outX: 42,
    inX: 2,
  },
};

function gateShapePath(type) {
  return GATE_SHAPES[type] || GATE_SHAPES.DEFAULT;
}

const PIN_Y_CACHE = [
  [GATE_H / 2],
  [GATE_H / 2],
  [7, GATE_H - 7],
  [7, GATE_H / 2, GATE_H - 7],
  [7, 7 + (GATE_H - 14) / 3, 7 + (2 * (GATE_H - 14)) / 3, GATE_H - 7],
];

export function pinYOffsets(count) {
  if (count < PIN_Y_CACHE.length) return PIN_Y_CACHE[count];
  const pad = 7;
  const span = GATE_H - 2 * pad;
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = pad + (span * i) / (count - 1);
  }
  return out;
}

function formatInputSvg(x, y, idEsc, labelEsc, high) {
  const fill = high ? '#dcfce7' : '#f1f5f9';
  const stroke = high ? '#15803d' : '#64748b';
  const badgeFill = high ? '#15803d' : '#475569';
  return (
    `<g data-dc-input="${idEsc}" style="cursor:pointer">` +
      `<rect x="${x}" y="${y}" width="${INPUT_W}" height="${INPUT_H}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
      `<text x="${x + 10}" y="${y + 19.5}" font-size="12.5" font-weight="600" fill="#1e293b">${labelEsc}</text>` +
      `<rect x="${x + INPUT_W - 22}" y="${y + 5}" width="17" height="20" rx="4" fill="${badgeFill}"/>` +
      `<text x="${x + INPUT_W - 13.5}" y="${y + 19}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#ffffff">${high ? '1' : '0'}</text>` +
    `</g>`
  );
}

function formatGateSvg(x, y, type, idEsc, sh, fill, stroke) {
  let s = `<g transform="translate(${x} ${y})">`;
  if (sh.extra) {
    s += `<path d="${sh.extra}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  s += `<path d="${sh.body}" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
  if (sh.bubble) {
    s += `<circle cx="${sh.bubble.cx}" cy="${sh.bubble.cy}" r="${sh.bubble.r}" fill="#ffffff" stroke="${stroke}" stroke-width="1.8"/>`;
  }
  const labelX = type === 'NOT' ? 17 : 22;
  s += `<text x="${labelX}" y="21.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">${type}</text>`;
  s += `<text x="${GATE_W / 2 - 2}" y="${GATE_H + 12}" text-anchor="middle" font-size="9.5" fill="#64748b">${idEsc}</text></g>`;
  return s;
}

function formatOutputSvg(x, y, labelEsc, valStr, fill, stroke, badgeFill) {
  return (
    `<g>` +
      `<rect x="${x}" y="${y}" width="${OUTPUT_W}" height="${OUTPUT_H}" rx="15" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
      `<circle cx="${x + 15}" cy="${y + OUTPUT_H / 2}" r="8.5" fill="${badgeFill}"/>` +
      `<text x="${x + 15}" y="${y + 19}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">${valStr}</text>` +
      `<text x="${x + 29}" y="${y + 19.5}" font-size="12" font-weight="600" fill="#1e293b">${labelEsc}</text>` +
    `</g>`
  );
}

function buildCompiledLayout(c, hasTitle) {
  const titleH = hasTitle ? 30 : 0;
  const topY = titleH + 22;
  const nIn = c.nIn;
  const nGates = c.nGates;
  const nOut = c.nOut;
  const nNodes = c.nNodes;

  let maxGateDepth = 0;
  const gateDepths = new Int32Array(nGates);
  for (let i = 0; i < nGates; i++) {
    const d = Math.max(1, c.depthsArr[nIn + i]);
    gateDepths[i] = d;
    if (d > maxGateDepth) maxGateDepth = d;
  }

  const colCounts = new Int32Array(maxGateDepth + 1);
  for (let i = 0; i < nGates; i++) colCounts[gateDepths[i]]++;

  let maxRows = Math.max(1, nIn, nOut);
  for (let d = 1; d <= maxGateDepth; d++) {
    if (colCounts[d] > maxRows) maxRows = colCounts[d];
  }
  const contentH = maxRows * ROW_GAP;

  const nodeX = new Float64Array(nNodes);
  const nodeY = new Float64Array(nNodes);
  const nodeOutX = new Float64Array(nNodes);
  const nodeOutY = new Float64Array(nNodes);
  const gateInX = new Float64Array(nGates);
  const gateShapes = new Array(nGates);

  const inStartY = topY + (contentH - nIn * ROW_GAP) / 2;
  for (let idx = 0; idx < nIn; idx++) {
    const inp = c.normInputs[idx];
    const autoX = PAD_X;
    const autoY = inStartY + idx * ROW_GAP + (ROW_GAP - INPUT_H) / 2;
    const x = Number.isFinite(inp.x) ? inp.x : autoX;
    const y = Number.isFinite(inp.y) ? inp.y : autoY;
    nodeX[idx] = x;
    nodeY[idx] = y;
    nodeOutX[idx] = x + INPUT_W;
    nodeOutY[idx] = y + INPUT_H / 2;
  }

  const colIdx = new Int32Array(maxGateDepth + 1);
  for (let gi = 0; gi < nGates; gi++) {
    const g = c.normGates[gi];
    const d = gateDepths[gi];
    const row = colIdx[d]++;
    const colStartY = topY + (contentH - colCounts[d] * ROW_GAP) / 2;
    const shape = gateShapePath(g.type);
    const autoX = PAD_X + INPUT_W + 46 + (d - 1) * COL_GAP;
    const autoY = colStartY + row * ROW_GAP + (ROW_GAP - GATE_H) / 2;
    const x = Number.isFinite(g.x) ? g.x : autoX;
    const y = Number.isFinite(g.y) ? g.y : autoY;
    const ni = nIn + gi;
    nodeX[ni] = x;
    nodeY[ni] = y;
    nodeOutX[ni] = x + shape.outX;
    nodeOutY[ni] = y + GATE_H / 2;
    gateInX[gi] = x + shape.inX;
    gateShapes[gi] = shape;
  }

  const outColX = PAD_X + INPUT_W + 46 + maxGateDepth * COL_GAP + (maxGateDepth > 0 ? 12 : 30);
  const outStartY = topY + (contentH - nOut * ROW_GAP) / 2;
  const outX = new Float64Array(nOut);
  const outY = new Float64Array(nOut);
  for (let idx = 0; idx < nOut; idx++) {
    const out = c.normOutputs[idx];
    const autoY = outStartY + idx * ROW_GAP + (ROW_GAP - OUTPUT_H) / 2;
    outX[idx] = Number.isFinite(out.x) ? out.x : outColX;
    outY[idx] = Number.isFinite(out.y) ? out.y : autoY;
  }

  let maxX = outColX + OUTPUT_W + PAD_X;
  let maxY = topY + contentH + 14;
  for (let i = 0; i < nNodes; i++) {
    if (nodeX[i] + 90 > maxX) maxX = nodeX[i] + 90;
    if (nodeY[i] + 60 > maxY) maxY = nodeY[i] + 60;
  }
  for (let i = 0; i < nOut; i++) {
    if (outX[i] + OUTPUT_W + PAD_X > maxX) maxX = outX[i] + OUTPUT_W + PAD_X;
    if (outY[i] + 60 > maxY) maxY = outY[i] + 60;
  }
  const bannerH = c.hasCycle ? 30 : 0;
  const width = Math.max(300, Math.round(maxX));
  const height = Math.max(140, Math.round(maxY + bannerH));

  // Preformat wire segments
  const wireSrcList = [];
  const wireSegs = [];
  const wireMeta = [];
  const fanOut = new Int32Array(nNodes);
  let laneCounter = 0;

  const pushWire = (srcIdx, toX, toY, meta) => {
    fanOut[srcIdx]++;
    const x1 = nodeOutX[srcIdx];
    const y1 = nodeOutY[srcIdx];
    const laneIdx = laneCounter++;
    let seg;
    if (toX >= x1 + 14) {
      const span = toX - x1;
      const offset = ((laneIdx % 5) - 2) * 5;
      const midX = Math.max(x1 + 10, Math.min(toX - 10, x1 + span * 0.5 + offset));
      seg = `M${x1},${y1}H${midX}V${toY}H${toX}`;
    } else {
      const loopY = Math.min(y1, toY) - 24 - (laneIdx % 3) * 8;
      seg = `M${x1},${y1}H${x1 + 14}V${loopY}H${toX - 16}V${toY}H${toX}`;
    }
    wireSrcList.push(srcIdx);
    wireSegs.push(seg);
    wireMeta.push({ ...meta, srcId: c.nodeIds[srcIdx], x1, y1, x2: toX, y2: toY, d: seg });
  };

  const gateInOffset = c.gateInOffset;
  const gateInIdx = c.gateInIdx;
  for (let gi = 0; gi < nGates; gi++) {
    const start = gateInOffset[gi];
    const end = gateInOffset[gi + 1];
    const pinOffsets = pinYOffsets(Math.max(1, end - start));
    const gy = nodeY[nIn + gi];
    const gx = gateInX[gi];
    for (let p = start, k = 0; p < end; p++, k++) {
      const srcIdx = gateInIdx[p];
      if (srcIdx >= 0) pushWire(srcIdx, gx, gy + pinOffsets[k], { dstKind: 'gate', dstId: c.normGates[gi].id, dstIndex: gi, pinIndex: k });
    }
  }
  const outFromIdx = c.outFromIdx;
  for (let i = 0; i < nOut; i++) {
    const srcIdx = outFromIdx[i];
    if (srcIdx >= 0 && srcIdx < nNodes) {
      pushWire(srcIdx, outX[i], outY[i] + OUTPUT_H / 2, { dstKind: 'output', dstId: c.normOutputs[i].id, dstIndex: i, pinIndex: 0 });
    }
  }

  // Preformat junction dot prefixes
  const junctionNodeIdx = [];
  const junctionPrefix = [];
  for (let i = 0; i < nNodes; i++) {
    if (fanOut[i] > 1) {
      junctionNodeIdx.push(i);
      junctionPrefix.push(`<circle cx="${nodeOutX[i] + 2}" cy="${nodeOutY[i]}" r="3" fill="`);
    }
  }

  // Preformat input switches (0 and 1)
  const inLabels = new Array(nIn);
  const inIdEsc = new Array(nIn);
  const inLowSvg = new Array(nIn);
  const inHighSvg = new Array(nIn);
  for (let i = 0; i < nIn; i++) {
    const inp = c.normInputs[i];
    const idEsc = fastEscape(inp.id);
    const lblEsc = fastEscape(inp.label);
    inLabels[i] = inp.label;
    inIdEsc[i] = idEsc;
    inLowSvg[i] = formatInputSvg(nodeX[i], nodeY[i], idEsc, lblEsc, false);
    inHighSvg[i] = formatInputSvg(nodeX[i], nodeY[i], idEsc, lblEsc, true);
  }

  // Preformat gates (low/cycle and high)
  const gateLowSvg = new Array(nGates);
  const gateHighSvg = new Array(nGates);
  for (let gi = 0; gi < nGates; gi++) {
    const g = c.normGates[gi];
    const ni = nIn + gi;
    const idEsc = fastEscape(g.id);
    if (c.inCycle[gi] === 1) {
      const cycSvg = formatGateSvg(nodeX[ni], nodeY[ni], g.type, idEsc, gateShapes[gi], '#fef3c7', '#d97706');
      gateLowSvg[gi] = cycSvg;
      gateHighSvg[gi] = cycSvg;
    } else {
      gateLowSvg[gi] = formatGateSvg(nodeX[ni], nodeY[ni], g.type, idEsc, gateShapes[gi], '#f8fafc', '#334155');
      gateHighSvg[gi] = formatGateSvg(nodeX[ni], nodeY[ni], g.type, idEsc, gateShapes[gi], '#f0fdf4', '#15803d');
    }
  }

  // Preformat output probes (0, 1, X)
  const outLabels = new Array(nOut);
  const outLowSvg = new Array(nOut);
  const outHighSvg = new Array(nOut);
  const outUnkSvg = new Array(nOut);
  for (let i = 0; i < nOut; i++) {
    const out = c.normOutputs[i];
    const lblEsc = fastEscape(out.label);
    outLabels[i] = out.label;
    outLowSvg[i] = formatOutputSvg(outX[i], outY[i], lblEsc, '0', '#f1f5f9', '#64748b', '#475569');
    outHighSvg[i] = formatOutputSvg(outX[i], outY[i], lblEsc, '1', '#dcfce7', '#15803d', '#15803d');
    outUnkSvg[i] = formatOutputSvg(outX[i], outY[i], lblEsc, 'X', '#fef3c7', '#d97706', '#d97706');
  }

  const bgRect = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect x="0" y="0" width="${width}" height="${height}" rx="6" fill="#ffffff"/>`;
  let bannerSvg = '';
  if (c.hasCycle) {
    const by = height - 26;
    bannerSvg =
      `<rect x="12" y="${by}" width="${width - 24}" height="20" rx="4" fill="#fef3c7" stroke="#d97706" stroke-width="1"/>` +
      `<text x="20" y="${by + 13.5}" font-size="10.5" font-weight="600" fill="#92400e">${fastEscape(c.error)}</text>`;
  }

  return {
    width,
    height,
    bgRect,
    bannerSvg,
    nodeX,
    nodeY,
    nodeOutX,
    nodeOutY,
    gateInX,
    outColX,
    outX,
    outY,
    wireSrcIdx: Int32Array.from(wireSrcList),
    wireSegs,
    wireMeta,
    junctionNodeIdx: Int32Array.from(junctionNodeIdx),
    junctionPrefix,
    inLabels,
    inIdEsc,
    inLowSvg,
    inHighSvg,
    gateLowSvg,
    gateHighSvg,
    outLabels,
    outLowSvg,
    outHighSvg,
    outUnkSvg,
  };
}

export function render(raw, precomputedSim) {
  const sim = precomputedSim || simulateCircuit(raw);
  const { spec, values, hasCycle } = sim;
  const c = sim._compiled;

  if (c && sim._valBuf) {
    const hasTitle = Boolean(spec.title);
    let L = hasTitle ? c.layoutWithTitle : c.layoutNoTitle;
    if (!L) {
      L = buildCompiledLayout(c, hasTitle);
      if (hasTitle) c.layoutWithTitle = L;
      else c.layoutNoTitle = L;
    }

    const v = sim._valBuf;
    let svg = L.bgRect;
    if (hasTitle) {
      svg += `<text x="${L.width / 2}" y="22" text-anchor="middle" font-size="14.5" font-weight="600" fill="#1e293b">${fastEscape(spec.title)}</text>`;
    }

    // Batch wires into at most 3 <path> elements
    let dHigh = '';
    let dLow = '';
    let dUnk = '';
    const wireSrc = L.wireSrcIdx;
    const wireSegs = L.wireSegs;
    for (let i = 0; i < wireSrc.length; i++) {
      const sv = v[wireSrc[i]];
      if (sv === 1) dHigh += wireSegs[i];
      else if (sv === 0) dLow += wireSegs[i];
      else dUnk += wireSegs[i];
    }
    if (dLow) svg += `<path d="${dLow}" fill="none" stroke="#64748b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (dHigh) svg += `<path d="${dHigh}" fill="none" stroke="#15803d" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (dUnk) svg += `<path d="${dUnk}" fill="none" stroke="#d97706" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="4 3"/>`;

    // Junction dots
    const jIdx = L.junctionNodeIdx;
    const jPref = L.junctionPrefix;
    for (let i = 0; i < jIdx.length; i++) {
      const jv = v[jIdx[i]];
      svg += jPref[i] + (jv === 1 ? '#15803d"/>' : jv === 0 ? '#64748b"/>' : '#d97706"/>');
    }

    // Input switches
    const nIn = c.nIn;
    for (let i = 0; i < nIn; i++) {
      const inp = spec.inputs[i];
      const high = inp.value === 1;
      if (inp.label === L.inLabels[i]) {
        svg += high ? L.inHighSvg[i] : L.inLowSvg[i];
      } else {
        svg += formatInputSvg(L.nodeX[i], L.nodeY[i], L.inIdEsc[i], fastEscape(inp.label), high);
      }
    }

    // Gates
    const nGates = c.nGates;
    for (let gi = 0; gi < nGates; gi++) {
      svg += v[nIn + gi] === 1 ? L.gateHighSvg[gi] : L.gateLowSvg[gi];
    }

    // Output probes
    const nOut = c.nOut;
    const nNodes = c.nNodes;
    for (let i = 0; i < nOut; i++) {
      const out = spec.outputs[i];
      const ov = v[nNodes + i];
      if (out.label === L.outLabels[i]) {
        svg += ov === 1 ? L.outHighSvg[i] : ov === 0 ? L.outLowSvg[i] : L.outUnkSvg[i];
      } else {
        const valStr = ov === 1 ? '1' : ov === 0 ? '0' : 'X';
        const fill = ov === 1 ? '#dcfce7' : ov === 0 ? '#f1f5f9' : '#fef3c7';
        const stroke = ov === 1 ? '#15803d' : ov === 0 ? '#64748b' : '#d97706';
        const badgeFill = ov === 1 ? '#15803d' : ov === 0 ? '#475569' : '#d97706';
        svg += formatOutputSvg(L.outX[i], L.outY[i], fastEscape(out.label), valStr, fill, stroke, badgeFill);
      }
    }

    if (hasCycle) svg += L.bannerSvg;
    svg += '</svg>';
    return { svg, width: L.width, height: L.height, sim, layout: L };
  }

  // Fallback for custom precomputedSim without _compiled
  const compiledRes = compileTopology(spec);
  const fallbackSim = {
    ...sim,
    _compiled: compiledRes.compiled,
    _valBuf: evalCompiled(compiledRes.compiled, spec.inputs),
  };
  return render(spec, fallbackSim);
}

export const name = () => 'Digital circuit';
