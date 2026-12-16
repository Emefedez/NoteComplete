/**
 * Deterministic Force-Directed Local Knowledge Graph layout (inspired by InkStead).
 * Uses a seeded PRNG so node coordinates are identical across sessions and platforms.
 */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Extract a local k-hop subgraph centered on `centerId` (default depth = 2, maxNodes = 300)
 * and compute deterministic 2D positions.
 *
 * nodes: [{ id, title, kind?, tags?, unresolved? }]
 * edges: [{ source, target }]
 */
export function buildLocalGraph(nodes, edges, centerId, { depth = 2, maxNodes = 300, iterations = 60, width = 600, height = 400 } = {}) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source).add(e.target);
    adj.get(e.target).add(e.source);
  }

  // BFS up to `depth` hops from centerId
  const visited = new Map(); // id -> hop
  if (centerId && nodeMap.has(centerId)) {
    const queue = [[centerId, 0]];
    visited.set(centerId, 0);
    while (queue.length && visited.size < maxNodes) {
      const [id, d] = queue.shift();
      if (d >= depth) continue;
      for (const next of adj.get(id) || []) {
        if (!visited.has(next) && nodeMap.has(next) && visited.size < maxNodes) {
          visited.set(next, d + 1);
          queue.push([next, d + 1]);
        }
      }
    }
  } else {
    for (const n of nodes.slice(0, maxNodes)) visited.set(n.id, 0);
  }

  const subNodes = [...visited.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, hop]) => ({ ...nodeMap.get(id), hop }));

  const subSet = new Set(subNodes.map((n) => n.id));
  const subEdges = edges.filter((e) => subSet.has(e.source) && subSet.has(e.target) && e.source !== e.target);

  // Deterministic initial placement
  const rand = mulberry32(hashSeed(String(centerId || 'graph')));
  const cx = width / 2;
  const cy = height / 2;
  const pos = new Map();
  for (const n of subNodes) {
    if (n.id === centerId) {
      pos.set(n.id, { x: cx, y: cy, dx: 0, dy: 0 });
    } else {
      const angle = rand() * Math.PI * 2;
      const r = 40 + rand() * Math.min(width, height) * 0.32;
      pos.set(n.id, { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r, dx: 0, dy: 0 });
    }
  }

  const area = width * height;
  const k = Math.sqrt(area / Math.max(1, subNodes.length));
  let temp = Math.min(width, height) * 0.12;

  for (let it = 0; it < iterations; it++) {
    for (const p of pos.values()) { p.dx = 0; p.dy = 0; }

    // Pairwise repulsion
    for (let i = 0; i < subNodes.length; i++) {
      const pi = pos.get(subNodes[i].id);
      for (let j = i + 1; j < subNodes.length; j++) {
        const pj = pos.get(subNodes[j].id);
        let vx = pi.x - pj.x;
        let vy = pi.y - pj.y;
        const d = Math.hypot(vx, vy) || 0.01;
        const force = (k * k) / d;
        vx = (vx / d) * force;
        vy = (vy / d) * force;
        pi.dx += vx; pi.dy += vy;
        pj.dx -= vx; pj.dy -= vy;
      }
    }

    // Edge attraction
    for (const e of subEdges) {
      const ps = pos.get(e.source);
      const pt = pos.get(e.target);
      const vx = ps.x - pt.x;
      const vy = ps.y - pt.y;
      const d = Math.hypot(vx, vy) || 0.01;
      const force = (d * d) / k;
      const fx = (vx / d) * force;
      const fy = (vy / d) * force;
      ps.dx -= fx; ps.dy -= fy;
      pt.dx += fx; pt.dy += fy;
    }

    // Gentle center gravity + temperature-clamped step
    for (const n of subNodes) {
      const p = pos.get(n.id);
      p.dx += (cx - p.x) * 0.04;
      p.dy += (cy - p.y) * 0.04;
      const d = Math.hypot(p.dx, p.dy) || 0.01;
      const step = Math.min(d, temp);
      p.x = Math.max(20, Math.min(width - 20, p.x + (p.dx / d) * step));
      p.y = Math.max(20, Math.min(height - 20, p.y + (p.dy / d) * step));
    }
    temp *= 0.94;
  }

  return {
    nodes: subNodes.map((n) => {
      const p = pos.get(n.id);
      return { ...n, x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) };
    }),
    edges: subEdges,
  };
}
