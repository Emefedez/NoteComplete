// Mermaid editor: the app's standard prefab window — source on the right, live figure in the
// middle, Undo/Redo, help, Cancel and Apply/Insert, with Ctrl Enter and Escape.
import { editorShell, field, make } from '../kit/index.js';
import { normalize, render, hash } from './render.js';
import { renderSource } from './browser-render.js';

export function open(root, { spec, editing, host }) {
  let model = normalize(spec);
  const past = [], future = [];
  let area = null, timer = 0;
  const shell = editorShell(root, {
    id: 'mermaid',
    title: 'Mermaid diagram',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    help: [{ title: 'Mermaid', icon: 'graph', rows: [
      { does: 'Write Mermaid code. The diagram is rendered and cached inside the note.' },
      { keys: 'Ctrl Z / Ctrl Shift Z', does: 'Undo · redo' },
      { keys: 'Ctrl Enter', does: editing ? 'Apply' : 'Insert' },
      { keys: 'Esc', does: 'Cancel' },
    ] }],
  });
  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(model));
    model = JSON.parse(from.pop());
    draw(true);
  }
  function change(next, rebuild = false) {
    past.push(JSON.stringify(model));
    future.length = 0;
    model = normalize(next);
    draw(rebuild);
  }
  function draw(rebuild) {
    const out = render(model);
    shell.canvas.innerHTML = out?.svg || '<p class="muted">No rendered diagram yet.</p>';
    shell.history(past.length > 0, future.length > 0);
    shell.applyBtn.disabled = !out;
    if (rebuild) panel();
  }
  function panel() {
    area = make('textarea', { rows: 18, spellcheck: false, wrap: 'off', 'aria-label': 'Mermaid source' });
    area.value = model.source;
    area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => renderCode(area.value), 300); });
    shell.panel.replaceChildren(field('Mermaid code', area, 'flowchart TD, sequenceDiagram, classDiagram…'));
  }
  async function renderCode(source) {
    try {
      const cache = await renderSource(source, { width: model.width });
      change({ ...model, source, cache: { ...cache, sourceHash: hash(source) } });
      shell.say('Rendered');
    } catch (error) {
      shell.say(String(error?.message || error), true);
    }
  }
  panel();
  draw(false);
  if (!model.cache?.svg && model.source.trim()) void renderCode(model.source);
  return { destroy() { clearTimeout(timer); shell.destroy(); } };
}
