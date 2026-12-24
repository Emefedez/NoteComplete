import { editorShell, field, textInput, numberInput, checkInput, make, button } from '../kit/index.js';
import { normalize, render, PRESETS } from './render.js';

const TABS = [
  ['signals', 'Signals'],
  ['style', 'Markers & Style'],
  ['presets', 'Presets'],
];

export function open(root, { spec, editing, host }) {
  let model = normalize(spec);
  let activeTab = 'signals';
  const past = [], future = [];

  const shell = editorShell(root, {
    id: 'timing-diagram',
    title: 'Timing diagram',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    help: [{
      title: 'Timing diagram',
      icon: 'activity',
      rows: [
        { icon: 'code', does: 'Wave tokens: 0 (low), 1 (high), p/P (rising clk), n/N (falling clk), x (unknown), z (high-Z), = (bus data), . (repeat)' },
        { icon: 'settings', does: 'Comma-separated bus values in Data fill each = segment in order' },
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
  tabBar.setAttribute('aria-label', 'Timing diagram sections');

  const tabBody = make('div', {
    role: 'tabpanel',
    id: 'td-tabpanel',
    style: 'flex:1 1 auto;min-height:0;overflow:auto;padding:8px 10px 14px;display:flex;flex-direction:column;gap:8px',
  });

  const tabButtons = TABS.map(([id, label], idx) => {
    const btn = make('button', {
      type: 'button',
      role: 'tab',
      id: `td-tab-${id}`,
      textContent: label,
      className: 'pk-button',
      style: 'justify-content:center;font-size:12px;padding:3px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',
    });
    btn.dataset.tab = id;
    btn.setAttribute('aria-controls', 'td-tabpanel');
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
    tabBody.setAttribute('aria-labelledby', `td-tab-${activeTab}`);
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

  function draw(rebuild) {
    shell.canvas.innerHTML = render(model).svg;
    shell.history(past.length > 0, future.length > 0);
    shell.say(`${model.signals.length} signal${model.signals.length === 1 ? '' : 's'} · ${model.markers.length} marker${model.markers.length === 1 ? '' : 's'}`);
    if (rebuild) renderPanel();
  }

  function renderSignalsTab() {
    const legend = make('div', {
      style: 'padding:5px 8px;border-radius:6px;background:var(--k-soft);font-size:11px;color:var(--k-muted);line-height:1.45',
      textContent: 'Tokens: 0 low · 1 high · p/P rising clk · n/N falling clk · x unknown · z high-Z · = bus · . repeat',
    });

    const sigList = make('div', { style: 'display:grid;gap:8px' });
    model.signals.forEach((sig, idx) => {
      const nameEl = textInput(sig.name, (val) => {
        const next = structuredClone(model.signals);
        next[idx].name = val;
        change({ signals: next }, false);
      }, { placeholder: 'Name' });
      nameEl.style.maxWidth = '82px';
      nameEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';

      const waveEl = textInput(sig.wave, (val) => {
        const next = structuredClone(model.signals);
        next[idx].wave = val;
        change({ signals: next }, false);
      }, { placeholder: 'p.......' });
      waveEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';

      const dataEl = textInput((sig.data || []).join(', '), (val) => {
        const next = structuredClone(model.signals);
        next[idx].data = val.trim() ? val.split(',').map((s) => s.trim()) : [];
        change({ signals: next }, false);
      }, { placeholder: 'Bus data (comma-separated, for =)' });

      const upBtn = button('collapse', 'Move up', { iconOnly: true });
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => {
        const next = structuredClone(model.signals);
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        change({ signals: next }, true);
      };
      const delBtn = button('backspace', 'Remove signal', { iconOnly: true });
      delBtn.onclick = () => change({ signals: model.signals.filter((_, i) => i !== idx) }, true);

      sigList.append(
        make('div', { style: 'display:grid;gap:4px;padding:6px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface)' },
          make('div', { className: 'pk-row' }, nameEl, waveEl, upBtn, delBtn),
          dataEl,
        ),
      );
    });

    const addSig = button('plus', 'Add signal');
    addSig.onclick = () => {
      const n = model.signals.length + 1;
      change({ signals: [...model.signals, { name: `SIG${n}`, wave: '0.1.0.1.', data: [] }] }, true);
    };

    return [legend, sigList, addSig];
  }

  function renderStyleTab() {
    const markerBox = make('div', { className: 'pk-list' });
    model.markers.forEach((m, idx) => {
      const cycEl = numberInput(m.cycle, (val) => {
        const next = structuredClone(model.markers);
        next[idx].cycle = val;
        change({ markers: next }, false);
      }, { min: 0, step: 0.5 });
      cycEl.style.maxWidth = '64px';

      const lblEl = textInput(m.label, (val) => {
        const next = structuredClone(model.markers);
        next[idx].label = val;
        change({ markers: next }, false);
      }, { placeholder: 'Marker label' });

      const delBtn = button('backspace', 'Remove marker', { iconOnly: true });
      delBtn.onclick = () => change({ markers: model.markers.filter((_, i) => i !== idx) }, true);

      markerBox.append(make('div', { className: 'pk-row' }, cycEl, lblEl, delBtn));
    });

    const addMarker = button('plus', 'Add marker');
    addMarker.onclick = () => {
      change({ markers: [...model.markers, { cycle: model.markers.length + 1, label: `T${model.markers.length + 1}` }] }, true);
    };
    markerBox.append(addMarker);

    return [
      field('Title', textInput(model.title, (title) => change({ title }, false), { placeholder: 'Diagram title' })),
      field('Timescale', textInput(model.timescale, (timescale) => change({ timescale }, false), { placeholder: '10 ns / cycle' })),
      field('Cycle width (px)', numberInput(model.cycleWidth, (cycleWidth) => change({ cycleWidth }, false), { min: 28, max: 84, step: 2 })),
      checkInput('Show vertical cycle gridlines', model.showGrid, (showGrid) => change({ showGrid }, false)),
      make('h4', { textContent: 'Cycle Markers (Cycle · Label)' }),
      markerBox,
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
          selectTab('signals');
        },
      },
        make('strong', { textContent: preset.label, style: 'font-size:12.5px' }),
        make('small', { textContent: preset.summary, style: 'color:var(--k-muted);font-size:11.5px;white-space:normal' }),
      );
      list.append(card);
    }
    return [
      make('h4', { textContent: 'Timing Presets' }),
      list,
    ];
  }

  function renderPanel() {
    if (activeTab === 'signals') tabBody.replaceChildren(...renderSignalsTab());
    else if (activeTab === 'style') tabBody.replaceChildren(...renderStyleTab());
    else tabBody.replaceChildren(...renderPresetsTab());
  }

  syncTabBar();
  renderPanel();
  draw(false);
  return { destroy: () => shell.destroy() };
}
