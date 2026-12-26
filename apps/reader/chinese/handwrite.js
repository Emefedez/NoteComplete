import { actionIcon } from './controls.js';
import { floatingWindow, trayDrop } from '../floating.js';
import { icon } from '../icons.js';

// Sample each pen path at equal distances, independent of writing speed.
function sample(path) {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i-1] + Math.hypot(path[i][0]-path[i-1][0], path[i][1]-path[i-1][1]));
  }
  let i = 0;
  return Array.from({ length: 5 }, (_, k) => {
    const d = lengths.at(-1) * k / 4;
    while (lengths[i+1] < d) i++;
    if (!d) return path[0];
    const t = (d - lengths[i]) / (lengths[i+1] - lengths[i]);
    return path[i].map((x, j) => x + (path[i+1][j] - x) * t);
  });
}

export function signature(paths) {
  const strokes = paths.map(sample);
  const points = strokes.flat();
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  const scale = Math.max(1, w, h);
  return strokes.map(s => s.flatMap(([a,b]) => [(a-x-w/2)/scale, (b-y-h/2)/scale]));
}

export function templates(entries) {
  return entries.map(([char, lines]) => {
    const paths = lines.map(line => {
      const points = [];
      for (let i = 0; i < line.length; i += 2) points.push([line[i], -line[i+1]]);
      return points;
    });
    return [char, signature(paths)];
  });
}

// Compare spatially close strokes even if the writer used a different order.
function distance(a, b) {
  let total = 0;
  for (const stroke of a) {
    let best = Infinity;
    for (const other of b) {
      let forward = 0, reverse = 0;
      for (let i = 0; i < 10; i++) {
        forward += (stroke[i] - other[i]) ** 2;
        reverse += (stroke[i] - other[8 - i + 2 * (i % 2)]) ** 2;
      }
      best = Math.min(best, forward, reverse + 0.12);
    }
    total += best;
  }
  return total / a.length;
}

export function matches(paths, index) {
  if (!paths.length) return [];
  const query = signature(paths);
  const scores = [];
  for (const [char, strokes] of index) {
    const delta = Math.abs(strokes.length - query.length);
    if (delta > Math.max(2, query.length * 0.3)) continue;
    scores.push([char, distance(query, strokes) + distance(strokes, query) + 0.18 * delta]);
  }
  return scores.sort((a,b) => a[1]-b[1]).slice(0, 12).map(([char]) => char);
}

export function drawCharacter(lookup) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ocr-dialog zh-handwrite float-dialog floating';
  dialog.dataset.window = '';
  dialog.setAttribute('aria-label', 'Draw a Chinese character');
  dialog.innerHTML = `<div class="float-head"><h2>Draw a Chinese character</h2><button type="button" class="icon-button zh-float-close" aria-label="Close" title="Close"></button></div>
    <canvas width="600" height="600" aria-label="Handwriting pad"></canvas>
    <div class="ocr-actions"><button>Undo stroke</button><button>Clear</button><button>Close</button></div>
    <p role="status">Loading stroke shapes…</p><div class="zh-pick-actions"></div>`;
  const head = dialog.querySelector('.float-head');
  const floatClose = head.querySelector('.zh-float-close');
  floatClose.append(icon('close'));
  floatClose.onclick = () => dialog.close();
  const canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
  const results = dialog.querySelector('.zh-pick-actions'), message = dialog.querySelector('p');
  const [undo, clear, close] = [...dialog.querySelectorAll('button')].filter((b) => !head.contains(b));
  document.body.append(dialog);
  floatingWindow(dialog, { key: 'notecomplete-zh-draw-window', head, close: floatClose, label: 'Draw Chinese', compact: { cls: 'minimized' }, minWidth: 300, minHeight: 260, scroll: true });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); dialog.close(); }
  });
  dialog.showModal();
  actionIcon(undo, "undo");
  actionIcon(clear, "trash");
  actionIcon(close, "close");
  const paths = [];
  let active = null, version = 0;
  const worker = new Worker(new URL('./handwrite-worker.js', import.meta.url), { type: 'module' });
  dialog.onclose = () => { worker.terminate(); trayDrop(dialog); dialog.remove(); };
  worker.onerror = () => { message.textContent = 'Could not load stroke shapes.'; };
  worker.onmessage = ({ data }) => {
    if (data.version !== version) return;
    message.textContent = data.chars.length ? 'Choose a match for meanings and stroke order' : 'Draw one character, stroke by stroke';
    results.replaceChildren(...data.chars.map(char => {
      const b = document.createElement('button');
      b.textContent = char;
      b.onclick = () => { dialog.close(); lookup(char); };
      return b;
    }));
  };
  function paint() {
    ctx.clearRect(0,0,600,600);
    ctx.strokeStyle = '#202632';
    ctx.lineWidth = 13;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const path of paths) {
      ctx.beginPath();
      ctx.moveTo(...path[0]);
      for (const point of path) ctx.lineTo(...point);
      ctx.stroke();
    }
  }
  function update() {
    paint();
    worker.postMessage({ version: ++version, paths });
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX-r.left)*600/r.width, (e.clientY-r.top)*600/r.height];
  }
  canvas.onpointerdown = e => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    canvas.setPointerCapture(active);
    paths.push([point(e)]);
    paint();
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== active) return;
    paths.at(-1).push(point(e));
    paint();
  };
  canvas.onpointerup = e => {
    if (e.pointerId !== active) return;
    paths.at(-1).push(point(e));
    active = null;
    update();
  };
  canvas.onlostpointercapture = e => {
    if (e.pointerId !== active) return;
    active = null;
    paths.pop();
    update();
  };
  undo.onclick = () => { if (active === null) { paths.pop(); update(); } };
  clear.onclick = () => { active = null; paths.length = 0; update(); };
  close.onclick = () => dialog.close();
  update();
}
