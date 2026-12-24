import { editorShell, field, textInput, selectInput, make, button } from '../kit/index.js';
import { normalize, render, simulateCircuit, GATE_TYPES, PRESETS } from './render.js';

const TABS = [
  ['circuit', 'Circuit'],
  ['edit', 'Inputs & Gates'],
  ['presets', 'Presets'],
];

export function open(root, { spec, editing, host }) {
  let model = normalize(spec);
  let activeTab = 'circuit';
  const past = [], future = [];

  const shell = editorShell(root, {
    id: 'digital-circuit',
    title: 'Digital circuit',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    help: [{
      title: 'Digital circuit',
      icon: 'share',
      rows: [
        { icon: 'draw', does: 'Click any input switch on the canvas (or in the Circuit tab) to toggle 0 ↔ 1 live' },
        { icon: 'settings', does: 'Use Inputs & Gates to wire AND, OR, NOT, NAND, NOR, XOR and XNOR gates' },
        { keys: 'Ctrl Z / Ctrl Shift Z', does: 'Undo · redo' },
        { keys: 'Ctrl Enter', does: editing ? 'Apply' : 'Insert' },
        { keys: 'Esc', does: 'Cancel' },
      ],
    }],
  });

  // Fixed-footprint tabbed layout inside shell.panel (no parent resizing on tab switch)
  shell.panel.style.padding = '0';
  shell.panel.style.overflow = 'hidden';
  shell.panel.style.gap = '0';

  const tabBar = make('div', {
    role: 'tablist',
    style: 'flex:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding:6px 8px;border-bottom:1px solid var(--k-line);background:var(--k-chrome)',
  });
  tabBar.setAttribute('aria-label', 'Digital circuit sections');

  const tabBody = make('div', {
    role: 'tabpanel',
    style: 'flex:1 1 auto;min-height:0;overflow:auto;padding:8px 10px 14px;display:flex;flex-direction:column;gap:8px',
  });

  const tabButtons = TABS.map(([id, label], idx) => {
    const btn = make('button', {
      type: 'button',
      role: 'tab',
      id: `dc-tab-${id}`,
      textContent: label,
      className: 'pk-button',
      style: 'justify-content:center;font-size:12px;padding:3px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',
    });
    btn.dataset.tab = id;
    btn.setAttribute('aria-controls', 'dc-tabpanel');
    btn.onclick = () => selectTab(id);
    btn.onkeydown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = TABS[(idx + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0];
        selectTab(next);
        tabBar.querySelector(`[data-tab="${next}"]`)?.focus();
      }
    };
    tabBar.append(btn);
    return btn;
  });
  tabBody.id = 'dc-tabpanel';
  shell.panel.replaceChildren(tabBar, tabBody);

  function selectTab(id) {
    activeTab = id;
    syncTabBar();
    renderPanel();
  }

  function syncTabBar() {
    for (const b of tabButtons) {
      const on = b.dataset.tab === activeTab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.style.background = on ? 'var(--k-soft)' : 'var(--k-surface)';
      b.style.borderColor = on ? 'var(--k-accent)' : 'var(--k-line)';
      b.style.fontWeight = on ? '600' : '400';
    }
    tabBody.setAttribute('aria-labelledby', `dc-tab-${activeTab}`);
  }

  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(model));
    model = JSON.parse(from.pop());
    draw(true);
  }

  function change(next, rebuild = false) {
    past.push(JSON.stringify(model));
    future.length = 0;
    model = normalize({ ...model, ...next });
    draw(rebuild);
  }

  function toggleInput(id) {
    const inputs = model.inputs.map((inp) => (inp.id === id ? { ...inp, value: inp.value ? 0 : 1 } : inp));
    change({ inputs }, activeTab === 'circuit' || activeTab === 'edit');
  }

  // Interactive switch toggling directly on the live SVG canvas
  shell.canvas.addEventListener('click', (event) => {
    const sw = event.target.closest?.('[data-dc-input]');
    if (!sw) return;
    const id = sw.getAttribute('data-dc-input');
    if (id) toggleInput(id);
  });

  let lastSim = null;

  function draw(rebuild) {
    const out = render(model);
    const sim = out.sim;
    lastSim = sim;
    shell.canvas.innerHTML = out.svg;
    shell.history(past.length > 0, future.length > 0);
    if (sim.hasCycle) {
      shell.say(sim.error, true);
    } else {
      const outSummary = model.outputs.map((o) => `${o.label}=${sim.outputs[o.id] ?? 'X'}`).join(' · ');
      shell.say(outSummary ? `Live: ${outSummary} (click input switches on diagram to toggle)` : 'Click input switches on the diagram to toggle 0 ↔ 1');
    }
    if (rebuild) renderPanel(sim);
  }

  function renderCircuitTab(simArg) {
    const sim = simArg || lastSim || simulateCircuit(model);
    const swList = make('div', { style: 'display:grid;gap:4px' });
    for (const inp of model.inputs) {
      const high = inp.value === 1;
      const toggleBtn = make('button', {
        type: 'button',
        className: 'pk-button',
        textContent: high ? '1 (HIGH)' : '0 (LOW)',
        style: `min-width:78px;justify-content:center;font-weight:600;border-color:${high ? '#15803d' : 'var(--k-line)'};background:${high ? '#dcfce7' : 'var(--k-surface)'};color:${high ? '#14532d' : 'inherit'}`,
        onclick: () => toggleInput(inp.id),
      });
      swList.append(
        make('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 6px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface)' },
          make('span', { textContent: `${inp.label} (${inp.id})`, style: 'font-weight:600;font-size:12.5px' }),
          toggleBtn,
        ),
      );
    }

    const outList = make('div', { style: 'display:grid;gap:4px' });
    for (const out of model.outputs) {
      const v = sim.outputs[out.id] ?? 'X';
      const bg = v === 1 ? '#dcfce7' : v === 0 ? 'var(--k-chrome)' : '#fef3c7';
      const fg = v === 1 ? '#14532d' : v === 0 ? 'var(--k-ink)' : '#92400e';
      outList.append(
        make('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface)' },
          make('span', { textContent: `${out.label} ← ${out.from || '—'}`, style: 'font-size:12.5px' }),
          make('span', { textContent: String(v), style: `padding:1px 9px;border-radius:10px;font-weight:700;font-size:12px;background:${bg};color:${fg}` }),
        ),
      );
    }

    const items = [
      field('Title', textInput(model.title, (title) => change({ title }, false), { placeholder: 'Circuit title' })),
      make('h4', { textContent: 'Interactive Input Switches' }),
      model.inputs.length ? swList : make('small', { textContent: 'No inputs yet — add them in Inputs & Gates.' }),
      make('h4', { textContent: 'Live Output Probes' }),
      model.outputs.length ? outList : make('small', { textContent: 'No outputs yet.' }),
    ];

    if (sim.diagnostics.length) {
      items.push(
        make('h4', { textContent: 'Diagnostics' }),
        ...sim.diagnostics.map((msg) => make('div', { className: 'pk-fielderr', textContent: msg })),
      );
    }
    return items;
  }

  function renderEditTab() {
    const sourceOptions = [
      ['', '— source —'],
      ...model.inputs.map((i) => [i.id, `${i.id} (input)`]),
      ...model.gates.map((g) => [g.id, `${g.id} (${g.type})`]),
    ];

    // Inputs section
    const inBox = make('div', { className: 'pk-list' });
    model.inputs.forEach((inp, idx) => {
      const idEl = textInput(inp.id, (val) => {
        const next = structuredClone(model.inputs);
        next[idx].id = val;
        change({ inputs: next }, false);
      }, { placeholder: 'ID' });
      idEl.style.maxWidth = '54px';
      const labelEl = textInput(inp.label, (val) => {
        const next = structuredClone(model.inputs);
        next[idx].label = val;
        change({ inputs: next }, false);
      }, { placeholder: 'Label' });
      const valBtn = make('button', {
        type: 'button',
        className: 'pk-button',
        textContent: inp.value ? '1' : '0',
        title: 'Toggle 0/1',
        style: 'min-width:28px;justify-content:center;font-weight:700',
        onclick: () => toggleInput(inp.id),
      });
      const delBtn = button('backspace', 'Remove input', { iconOnly: true });
      delBtn.onclick = () => change({ inputs: model.inputs.filter((_, i) => i !== idx) }, true);
      inBox.append(make('div', { className: 'pk-row' }, idEl, labelEl, valBtn, delBtn));
    });
    const addIn = button('plus', 'Add input');
    addIn.onclick = () => {
      const n = model.inputs.length + 1;
      const id = `I${n}`;
      change({ inputs: [...model.inputs, { id, label: id, value: 0 }] }, true);
    };
    inBox.append(addIn);

    // Gates section
    const gateBox = make('div', { className: 'pk-list' });
    model.gates.forEach((g, idx) => {
      const idEl = textInput(g.id, (val) => {
        const next = structuredClone(model.gates);
        next[idx].id = val;
        change({ gates: next }, false);
      }, { placeholder: 'ID' });
      idEl.style.maxWidth = '50px';
      const typeEl = selectInput(GATE_TYPES.map((t) => [t, t]), g.type, (val) => {
        const next = structuredClone(model.gates);
        next[idx].type = val;
        change({ gates: next }, false);
      });
      const insEl = textInput(g.inputs.join(', '), (val) => {
        const next = structuredClone(model.gates);
        next[idx].inputs = val.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
        change({ gates: next }, false);
      }, { placeholder: 'A, B' });
      const delBtn = button('backspace', 'Remove gate', { iconOnly: true });
      delBtn.onclick = () => change({ gates: model.gates.filter((_, i) => i !== idx) }, true);
      gateBox.append(make('div', { className: 'pk-row' }, idEl, typeEl, insEl, delBtn));
    });
    const addGate = button('plus', 'Add gate');
    addGate.onclick = () => {
      const n = model.gates.length + 1;
      const defaultIns = model.inputs.slice(0, 2).map((i) => i.id);
      change({ gates: [...model.gates, { id: `G${n}`, type: 'AND', inputs: defaultIns }] }, true);
    };
    gateBox.append(addGate);

    // Outputs section
    const outBox = make('div', { className: 'pk-list' });
    model.outputs.forEach((out, idx) => {
      const labelEl = textInput(out.label, (val) => {
        const next = structuredClone(model.outputs);
        next[idx].label = val;
        change({ outputs: next }, false);
      }, { placeholder: 'Label' });
      const fromEl = selectInput(sourceOptions, out.from, (val) => {
        const next = structuredClone(model.outputs);
        next[idx].from = val;
        change({ outputs: next }, false);
      });
      const delBtn = button('backspace', 'Remove output', { iconOnly: true });
      delBtn.onclick = () => change({ outputs: model.outputs.filter((_, i) => i !== idx) }, true);
      outBox.append(make('div', { className: 'pk-row' }, labelEl, fromEl, delBtn));
    });
    const addOut = button('plus', 'Add output');
    addOut.onclick = () => {
      const n = model.outputs.length + 1;
      const from = model.gates[model.gates.length - 1]?.id || model.inputs[0]?.id || '';
      change({ outputs: [...model.outputs, { id: `Y${n}`, label: `Y${n}`, from }] }, true);
    };
    outBox.append(addOut);

    return [
      make('h4', { textContent: 'Inputs (ID · Label · Value)' }),
      inBox,
      make('h4', { textContent: 'Gates (ID · Type · Inputs)' }),
      gateBox,
      make('h4', { textContent: 'Outputs (Label · Driven by)' }),
      outBox,
    ];
  }

  function renderPresetsTab() {
    const list = make('div', { style: 'display:grid;gap:6px' });
    for (const preset of Object.values(PRESETS)) {
      const card = make('button', {
        type: 'button',
        className: 'pk-button',
        style: 'display:grid;gap:2px;text-align:left;padding:7px 9px;height:auto;align-items:start',
        onclick: () => {
          change(structuredClone(preset.spec), true);
          selectTab('circuit');
        },
      },
        make('strong', { textContent: preset.label, style: 'font-size:12.5px' }),
        make('small', { textContent: preset.summary, style: 'color:var(--k-muted);font-size:11.5px;white-space:normal' }),
      );
      list.append(card);
    }
    return [
      make('h4', { textContent: 'Circuit Presets' }),
      list,
    ];
  }

  function renderPanel(sim) {
    if (activeTab === 'circuit') tabBody.replaceChildren(...renderCircuitTab(sim));
    else if (activeTab === 'edit') tabBody.replaceChildren(...renderEditTab());
    else tabBody.replaceChildren(...renderPresetsTab());
  }

  syncTabBar();
  draw(true);
  return { destroy: () => shell.destroy() };
}
