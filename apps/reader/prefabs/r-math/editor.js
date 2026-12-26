import { editorShell, field, textInput, numberInput, selectInput, checkInput, button, make } from '../kit/index.js';
import {
  PRESET_LABELS,
  COLOR_PALETTES,
  safeColor,
  resolveBoxplotGroups,
  normalize,
  buildPresetRCode,
  render,
} from './render.js';
import {
  extractSpecParams,
  applyParamValuesToSpec,
  createParamRunner,
  mountPrefabParamControls,
  buildParamEditorSection,
} from '../../prefab-params.js';
import { codeEditor } from '../../code-highlight.js';

const STYLE_ID = 'nc-r-editor-styles';

function ensureEditorStyles(doc = globalThis.document) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.nc-r-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.nc-r-actions .pk-button { flex: 1 1 auto; justify-content: center; }
.nc-r-tabs {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px;
  padding: 3px; border-radius: 8px; background: var(--k-line, #dce0e5);
}
.nc-r-tab {
  border: 0; border-radius: 6px; padding: 4px 6px; font-size: 11.5px; font-weight: 500;
  background: transparent; color: var(--k-muted, #626b76); cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  transition: background .12s, color .12s;
}
.nc-r-tab:hover { color: var(--k-ink, #242830); }
.nc-r-tab.active {
  background: var(--k-surface, #fff); color: var(--k-ink, #242830); font-weight: 600;
  box-shadow: 0 1px 2px #00000014;
}
.nc-r-badge {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px;
  font-size: 10px; font-weight: 600; background: var(--k-soft, #eaf0fc); color: var(--k-accent, #245dc4);
}
.nc-r-card {
  display: grid; gap: 8px; padding: 9px 10px; border-radius: 8px;
  border: 1px solid var(--k-line, #dce0e5); background: var(--k-surface, #fff);
}
.nc-r-card-head {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
}
.nc-r-card-title {
  font-size: 10.5px; font-weight: 700; text-transform: uppercase;
  letter-spacing: .04em; color: var(--k-muted, #626b76);
}
.nc-r-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.nc-r-toggle-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 8px; }
.nc-r-group-list { display: grid; gap: 6px; }
.nc-r-group-row {
  display: grid; gap: 5px; padding: 7px 8px; border-radius: 7px;
  border: 1px solid var(--k-line, #dce0e5); background: var(--k-chrome, #f7f8fa);
}
.nc-r-group-top { display: flex; align-items: center; gap: 6px; }
.nc-r-swatch {
  width: 24px; height: 24px; padding: 0; border: 1px solid var(--k-line, #dce0e5);
  border-radius: 5px; background: none; cursor: pointer; flex: none;
}
.nc-r-swatch::-webkit-color-swatch-wrapper { padding: 1px; }
.nc-r-swatch::-webkit-color-swatch { border: 0; border-radius: 3px; }
.nc-r-group-name { flex: 1 1 0; min-width: 0; font-weight: 500; }
.nc-r-group-count {
  font-size: 10.5px; color: var(--k-muted, #626b76); white-space: nowrap;
  padding: 1px 5px; border-radius: 4px; background: var(--k-surface, #fff);
  border: 1px solid var(--k-line, #dce0e5);
}
.nc-r-group-del {
  width: 24px; height: 24px; padding: 0; border-radius: 5px; border: 1px solid transparent;
  background: transparent; color: var(--k-muted, #626b76); cursor: pointer;
  display: inline-grid; place-items: center; font-size: 15px; line-height: 1; flex: none;
}
.nc-r-group-del:hover:not(:disabled) { color: #b83228; background: #b8322814; border-color: #b8322833; }
.nc-r-group-del:disabled { opacity: .32; cursor: default; }
.nc-r-group-vals { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }
.nc-r-add-btn {
  padding: 2px 8px; min-height: 24px; font-size: 11.5px; font-weight: 600;
  border-radius: 6px; border: 1px solid var(--k-accent, #245dc4);
  background: var(--k-soft, #eaf0fc); color: var(--k-accent, #245dc4); cursor: pointer;
}
.nc-r-add-btn:hover { filter: brightness(0.97); }
.nc-r-palette-row { display: flex; flex-wrap: wrap; gap: 5px; }
.nc-r-palette-btn {
  display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px;
  border-radius: 6px; border: 1px solid var(--k-line, #dce0e5);
  background: var(--k-chrome, #f7f8fa); color: var(--k-ink, #242830);
  font-size: 11px; cursor: pointer;
}
.nc-r-palette-btn.active {
  border-color: var(--k-accent, #245dc4); background: var(--k-soft, #eaf0fc); font-weight: 600;
}
.nc-r-dots { display: inline-flex; gap: 2px; align-items: center; }
.nc-r-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
.nc-r-quick-colors { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.nc-r-color-chip {
  width: 20px; height: 20px; border-radius: 50%; border: 2px solid transparent;
  padding: 0; cursor: pointer; flex: none; box-shadow: inset 0 0 0 1px #00000022;
}
.nc-r-color-chip.active { border-color: var(--k-ink, #242830); transform: scale(1.08); }
.nc-r-code-wrap {
  border: 1px solid var(--k-line, #dce0e5); border-radius: 7px; overflow: auto;
  background: var(--k-surface, #fff); height: 210px; min-height: 120px; max-height: 70vh;
  resize: vertical;
}
.nc-r-code-wrap .code-editor {
  height: 100%; min-height: 118px; max-height: none; font-size: 12px; line-height: 1.45;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.nc-r-code-wrap .code-editor-input, .nc-r-code-wrap .code-editor-back {
  padding: 8px 10px;
}
.nc-r-code-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.nc-r-code-hint { font-size: 11px; color: var(--k-muted, #626b76); }
.nc-r-stdout {
  margin: 0; padding: 7px 9px; font-size: 11px; border-radius: 6px;
  background: var(--k-chrome, #f7f8fa); border: 1px solid var(--k-line, #dce0e5);
  overflow: auto; max-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
`;
  doc.head.append(style);
}

const DEFAULT_AXIS_PLACEHOLDERS = {
  normal: { xlab: 'x', ylab: 'Density' },
  t: { xlab: 't', ylab: 'Density' },
  chisq: { xlab: 'χ²', ylab: 'Density' },
  binomial: { xlab: 'k (Successes)', ylab: 'P(X = k)' },
  histogram: { xlab: 'Value', ylab: 'Density / Frequency' },
  boxplot: { xlab: 'Group (optional)', ylab: 'Score' },
  scatter: { xlab: 'x', ylab: 'y' },
};

function countNums(raw) {
  return String(raw ?? '').split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite).length;
}

export function open(root, { spec, editing, host }) {
  ensureEditorStyles(root?.ownerDocument || globalThis.document);
  let model = normalize(spec);
  let trustedCustom = !editing || model.preset !== 'custom';
  let running = false;
  let activeTab = 'setup';
  let rCodeEditor = null;
  const past = [], future = [];

  const shell = editorShell(root, {
    id: 'r-math',
    title: 'R Math & Statistics',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    help: [{
      title: 'R Math & Statistics',
      icon: 'graph',
      rows: [
        { icon: 'play', does: 'Click Run in R to render a crisp vector SVG via R Commander Studio or local Rscript' },
        { icon: 'settings', does: 'Cached SVGs stay inside the note and work offline on Web and Mobile' },
        { keys: 'Ctrl Z / Ctrl Shift Z', does: 'Undo · redo' },
        { keys: 'Ctrl Enter', does: editing ? 'Apply' : 'Insert' },
        { keys: 'Esc', does: 'Cancel' },
      ],
    }],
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
    model = normalize({ ...model, ...next });
    draw(rebuild);
  }

  function setParam(key, val, rebuild = false) {
    change({ params: { ...model.params, [key]: val } }, rebuild);
  }

  function effectiveCode(target = model) {
    return buildPresetRCode(target);
  }

  let paramStrip = null;
  const liveRunner = createParamRunner({
    delayMs: 140,
    render: async (values, { signal }) => {
      const nextModel = normalize(applyParamValuesToSpec(model, values));
      if (window.notecompleteRBridge && (nextModel.preset !== 'custom' || trustedCustom)) {
        const rCode = effectiveCode(nextModel);
        const res = await window.notecompleteRBridge.evalFigure({
          rCode,
          width: nextModel.width,
          height: nextModel.height,
          bg: '#ffffff',
        });
        if (signal?.aborted) return null;
        if (res?.ok && res.svg) {
          model = normalize({
            ...nextModel,
            cache: {
              svg: res.svg,
              stdout: res.stdout || '',
              generatedAt: new Date().toISOString(),
              rVersion: res.rVersion || '',
            },
          });
          renderSvgOnly();
          shell.say(`Updated via ${res.backend || 'R'} in ${res.elapsedMs ?? 0} ms`);
          return model;
        }
      }
      if (signal?.aborted) return null;
      model = normalize({ ...nextModel, cache: null });
      renderSvgOnly();
      return model;
    },
  });

  function renderSvgOnly() {
    const svgHost = shell.canvas.querySelector('.nc-r-svg-host') || shell.canvas;
    svgHost.innerHTML = render(model).svg;
  }

  function mountControls() {
    if (paramStrip) { paramStrip.destroy(); paramStrip = null; }
    const controlsHost = shell.canvas.querySelector('.nc-r-params-host');
    if (!controlsHost) return;
    controlsHost.replaceChildren();
    if (!extractSpecParams(model).length) return;
    paramStrip = mountPrefabParamControls(controlsHost, model, {
      onChange: (values) => {
        const previewModel = normalize({ ...applyParamValuesToSpec(model, values), cache: null });
        const svgHost = shell.canvas.querySelector('.nc-r-svg-host');
        if (svgHost && !model.cache?.svg) svgHost.innerHTML = render(previewModel).svg;
        liveRunner.schedule(values);
      },
      onKeep: (values) => {
        liveRunner.cancel();
        change(applyParamValuesToSpec(model, values), true);
        shell.say('Saved current parameter values.');
      },
      onReset: (values) => {
        liveRunner.schedule(values);
      },
    });
  }

  async function runInR() {
    if (running) return;
    const hasNativeBridge = Boolean(window.notecompleteRBridge);
    if (model.preset === 'custom' && !trustedCustom) {
      const target = hasNativeBridge ? 'locally on your machine' : 'in-browser via WebR (WebAssembly backup)';
      const ok = window.confirm(`Run this imported custom R snippet ${target}?\n\nReview the R code in the panel before continuing.`);
      if (!ok) return;
      trustedCustom = true;
    }
    running = true;
    shell.say(hasNativeBridge ? 'Running R…' : 'Loading WebR (in-browser R backup)…');
    try {
      const rCode = effectiveCode();
      const t0 = performance.now();
      let res;
      if (hasNativeBridge) {
        res = await window.notecompleteRBridge.evalFigure({
          rCode,
          width: model.width,
          height: model.height,
          bg: '#ffffff',
        });
      } else {
        const { evalFigureWithWebR } = await import('./webr-fallback.js');
        res = await evalFigureWithWebR({
          rCode,
          width: model.width,
          height: model.height,
          bg: '#ffffff',
          onStatus: (msg) => shell.say(msg),
        });
        if (res) {
          res.backend = 'WebR (in-browser)';
          res.elapsedMs = Math.round(performance.now() - t0);
        }
      }
      if (!res?.ok || !res.svg) throw new Error(res?.error || 'R returned no SVG.');
      change({
        rCode,
        cache: {
          svg: res.svg,
          stdout: res.stdout || '',
          generatedAt: new Date().toISOString(),
          rVersion: res.rVersion || (hasNativeBridge ? '' : 'WebR'),
        },
      }, true);
      shell.say(`Rendered via ${res.backend || 'R'} in ${res.elapsedMs ?? 0} ms${res.stdout ? ` · ${res.stdout.split('\n')[0]}` : ''}`);
    } catch (e) {
      shell.say(e.message, true);
    } finally {
      running = false;
    }
  }

  async function openInStudio() {
    if (!window.notecompleteRBridge) {
      shell.say('Open in R Commander Studio requires NoteComplete Desktop.', true);
      return;
    }
    const res = await window.notecompleteRBridge.openInStudio({
      title: `${(model.title || model.preset || 'figure').replace(/[^A-Za-z0-9_-]+/g, '_')}.R`,
      code: effectiveCode(),
      kind: 'r',
    });
    if (res?.ok) shell.say(res.connected ? 'Opened in R Commander Studio.' : 'Launching R Commander Studio…');
    else shell.say(res?.error || 'R Commander Studio not found.', true);
  }

  function draw(rebuild) {
    let svgHost = shell.canvas.querySelector('.nc-r-svg-host');
    let paramsHost = shell.canvas.querySelector('.nc-r-params-host');
    if (!svgHost || !paramsHost) {
      svgHost = make('div', { className: 'nc-r-svg-host' });
      paramsHost = make('div', { className: 'nc-r-params-host', style: 'width:100%;max-width:560px;' });
      shell.canvas.replaceChildren(svgHost, paramsHost);
    }
    svgHost.innerHTML = render(model).svg;
    shell.history(past.length > 0, future.length > 0);
    if (rebuild || !paramStrip) mountControls();
    if (rebuild) panel();
  }

  function sectionCard(title, rightEl, ...children) {
    const head = make('div', { className: 'nc-r-card-head' },
      make('span', { className: 'nc-r-card-title', textContent: title }),
      rightEl || null,
    );
    return make('section', { className: 'nc-r-card' }, head, ...children);
  }

  function updateBoxplotGroups(nextGroups, rebuild = false) {
    const nextParams = { ...model.params };
    delete nextParams.groupA;
    delete nextParams.groupB;
    delete nextParams.labelA;
    delete nextParams.labelB;
    nextParams.groups = nextGroups.map((g) => ({
      name: g.name,
      values: g.rawValues ?? g.values.join(', '),
      color: safeColor(g.color, '#245dc4'),
    }));
    nextParams.colors = nextParams.groups.map((g) => g.color);
    nextParams.color = nextParams.groups[0]?.color || '#245dc4';
    change({ params: nextParams }, rebuild);
  }

  function buildBoxplotGroupsCard() {
    const groups = resolveBoxplotGroups(model.params);
    const paletteKey = COLOR_PALETTES[model.params.palette] ? model.params.palette : 'classic';
    const palette = COLOR_PALETTES[paletteKey].colors;

    const addBtn = make('button', {
      type: 'button',
      className: 'nc-r-add-btn',
      textContent: '+ Add group',
      title: 'Add another comparison group',
    });
    addBtn.onclick = () => {
      if (groups.length >= 20) {
        shell.say('Maximum of 20 groups reached.', true);
        return;
      }
      const used = new Set(groups.map((g) => g.color.toLowerCase()));
      const nextColor = palette.find((c) => !used.has(c.toLowerCase())) || palette[groups.length % palette.length];
      const letter = groups.length < 26 ? String.fromCharCode(65 + groups.length) : String(groups.length + 1);
      const base = 15 + (groups.length % 5) * 3;
      const sample = [base, base + 2, base + 4, base + 1, base + 5, base + 3, base + 6].join(', ');
      const nextGroups = [
        ...groups,
        { name: `Group ${letter}`, rawValues: sample, values: [], color: nextColor },
      ];
      updateBoxplotGroups(nextGroups, true);
      requestAnimationFrame(() => {
        const inputs = shell.panel.querySelectorAll('.nc-r-group-name');
        inputs[inputs.length - 1]?.focus();
      });
    };

    const list = make('div', { className: 'nc-r-group-list' });
    groups.forEach((group, idx) => {
      const colorInput = make('input', {
        type: 'color',
        className: 'nc-r-swatch',
        value: safeColor(group.color, palette[idx % palette.length]),
        title: `Color for ${group.name}`,
      });
      colorInput.setAttribute('aria-label', `Color for ${group.name}`);
      colorInput.oninput = () => {
        const next = resolveBoxplotGroups(model.params);
        if (!next[idx]) return;
        next[idx] = { ...next[idx], color: colorInput.value };
        updateBoxplotGroups(next, false);
      };

      const nameInput = make('input', {
        type: 'text',
        className: 'nc-r-group-name',
        value: group.name,
        placeholder: `Group ${idx + 1}`,
        spellcheck: false,
      });
      nameInput.setAttribute('aria-label', `Group ${idx + 1} name`);
      nameInput.oninput = () => {
        const next = resolveBoxplotGroups(model.params);
        if (!next[idx]) return;
        next[idx] = { ...next[idx], name: nameInput.value };
        updateBoxplotGroups(next, false);
      };

      const countPill = make('span', {
        className: 'nc-r-group-count',
        textContent: `n=${countNums(group.rawValues)}`,
        title: 'Valid numeric observations',
      });

      const delBtn = make('button', {
        type: 'button',
        className: 'nc-r-group-del',
        textContent: '×',
        disabled: groups.length <= 1,
        title: groups.length <= 1 ? 'At least one group is required' : `Remove ${group.name}`,
      });
      delBtn.setAttribute('aria-label', `Remove ${group.name}`);
      delBtn.onclick = () => {
        if (groups.length <= 1) return;
        const next = resolveBoxplotGroups(model.params).filter((_, i) => i !== idx);
        updateBoxplotGroups(next, true);
      };

      const valInput = make('input', {
        type: 'text',
        className: 'nc-r-group-vals',
        value: group.rawValues,
        placeholder: 'Comma-separated numbers, e.g. 14, 16, 18, 21',
        spellcheck: false,
      });
      valInput.setAttribute('aria-label', `Values for ${group.name}`);
      valInput.oninput = () => {
        countPill.textContent = `n=${countNums(valInput.value)}`;
        const next = resolveBoxplotGroups(model.params);
        if (!next[idx]) return;
        next[idx] = { ...next[idx], rawValues: valInput.value };
        updateBoxplotGroups(next, false);
      };

      list.append(
        make('div', { className: 'nc-r-group-row' },
          make('div', { className: 'nc-r-group-top' }, colorInput, nameInput, countPill, delBtn),
          valInput,
        ),
      );
    });

    return sectionCard(`Groups (${groups.length})`, addBtn, list);
  }

  function buildSingleColorRow() {
    const current = safeColor(model.params.color, '#245dc4');
    const quick = COLOR_PALETTES.classic.colors.slice(0, 6);
    const picker = make('input', {
      type: 'color',
      className: 'nc-r-swatch',
      value: current,
      title: 'Pick custom color',
    });
    picker.setAttribute('aria-label', 'Plot color');
    picker.oninput = () => setParam('color', picker.value, false);

    const chips = quick.map((hex) => {
      const chip = make('button', {
        type: 'button',
        className: `nc-r-color-chip${hex.toLowerCase() === current.toLowerCase() ? ' active' : ''}`,
        style: `background:${hex};`,
        title: hex,
      });
      chip.setAttribute('aria-label', `Color ${hex}`);
      chip.onclick = () => setParam('color', hex, true);
      return chip;
    });
    return field('Plot color', make('div', { className: 'nc-r-quick-colors' }, ...chips, picker));
  }

  function buildDataCard() {
    const p = model.params;
    switch (model.preset) {
      case 'normal': {
        const region = p.region || 'between';
        return sectionCard('Distribution & Shading', null,
          make('div', { className: 'nc-r-grid-2' },
            field('Mean (μ)', numberInput(p.mean ?? 0, (v) => setParam('mean', v))),
            field('Std Dev (σ)', numberInput(p.sd ?? 1, (v) => setParam('sd', v), { min: 0.0001 })),
          ),
          field('Shaded region', selectInput([
            ['between', 'Between (From → To)'],
            ['lower', 'Lower tail (≤ To)'],
            ['upper', 'Upper tail (≥ From)'],
            ['none', 'No shading'],
          ], region, (v) => setParam('region', v, true))),
          region !== 'none'
            ? make('div', { className: 'nc-r-grid-2' },
                region !== 'lower' ? field('From', numberInput(p.from ?? -1.96, (v) => setParam('from', v))) : null,
                region !== 'upper' ? field('To', numberInput(p.to ?? 1.96, (v) => setParam('to', v))) : null,
              )
            : null,
        );
      }
      case 't': {
        const region = p.region || 'upper';
        return sectionCard('Distribution & Shading', null,
          field('Degrees of freedom (df)', numberInput(p.df ?? 12, (v) => setParam('df', v), { min: 1 })),
          field('Shaded region', selectInput([
            ['upper', 'Upper tail (≥ From)'],
            ['lower', 'Lower tail (≤ To)'],
            ['between', 'Between (From → To)'],
            ['none', 'No shading'],
          ], region, (v) => setParam('region', v, true))),
          region !== 'none'
            ? make('div', { className: 'nc-r-grid-2' },
                region !== 'lower' ? field('From', numberInput(p.from ?? 2.179, (v) => setParam('from', v))) : null,
                region !== 'upper' ? field('To', numberInput(p.to ?? 5, (v) => setParam('to', v))) : null,
              )
            : null,
        );
      }
      case 'chisq': {
        const region = p.region || 'upper';
        return sectionCard('Distribution & Shading', null,
          make('div', { className: 'nc-r-grid-2' },
            field('Degrees of freedom', numberInput(p.df ?? 5, (v) => setParam('df', v), { min: 1 })),
            field('Shaded region', selectInput([
              ['upper', 'Upper tail'],
              ['lower', 'Lower tail'],
              ['none', 'No shading'],
            ], region, (v) => setParam('region', v, true))),
          ),
          region !== 'none'
            ? field('Critical value', numberInput(p.from ?? 11.07, (v) => setParam('from', v), { min: 0 }))
            : null,
        );
      }
      case 'binomial':
        return sectionCard('Parameters', null,
          make('div', { className: 'nc-r-grid-2' },
            field('Trials (n)', numberInput(p.size ?? 15, (v) => setParam('size', v), { min: 1, max: 200, step: 1 })),
            field('Success prob (p)', numberInput(p.prob ?? 0.4, (v) => setParam('prob', v), { min: 0, max: 1, step: 0.05 })),
          ),
        );
      case 'histogram':
        return sectionCard('Sample Data', null,
          field('Values (comma-separated)', textInput(p.values ?? '12, 15, 14, 18, 19, 21, 17, 16, 22, 24', (v) => setParam('values', v))),
          make('div', { className: 'nc-r-grid-2' },
            field('Bins', numberInput(p.bins ?? 7, (v) => setParam('bins', v), { min: 2, max: 50, step: 1 })),
            make('div', { style: 'display:flex;align-items:end;padding-bottom:4px;' },
              checkInput('Density curve', p.density !== false, (v) => setParam('density', v)),
            ),
          ),
        );
      case 'boxplot':
        return buildBoxplotGroupsCard();
      case 'scatter':
        return sectionCard('XY Data', null,
          field('X values', textInput(p.x ?? '1, 2, 3, 4, 5, 6, 7, 8', (v) => setParam('x', v))),
          field('Y values', textInput(p.y ?? '2.1, 3.8, 6.2, 7.9, 10.4, 11.7, 14.2, 15.8', (v) => setParam('y', v))),
          checkInput('Show linear regression line & R²', p.fit !== false, (v) => setParam('fit', v)),
        );
      default:
        return buildCodeCard();
    }
  }

  function buildAppearanceCard() {
    const p = model.params;
    const isBoxplot = model.preset === 'boxplot';
    const isCustom = model.preset === 'custom';
    const activePalette = COLOR_PALETTES[p.palette] ? p.palette : 'classic';

    const palettePicker = isBoxplot
      ? field('Color palette', make('div', { className: 'nc-r-palette-row' },
          ...Object.entries(COLOR_PALETTES).map(([key, pal]) => {
            const btn = make('button', {
              type: 'button',
              className: `nc-r-palette-btn${activePalette === key ? ' active' : ''}`,
              title: `Apply ${pal.label} palette to all groups`,
            },
            make('span', { className: 'nc-r-dots' },
              ...pal.colors.slice(0, 4).map((hex) => make('span', { className: 'nc-r-dot', style: `background:${hex};` })),
            ),
            make('span', { textContent: pal.label }));
            btn.onclick = () => {
              const groups = resolveBoxplotGroups(model.params).map((g, i) => ({
                ...g,
                color: pal.colors[i % pal.colors.length],
              }));
              const nextParams = { ...model.params, palette: key };
              delete nextParams.groupA;
              delete nextParams.groupB;
              delete nextParams.labelA;
              delete nextParams.labelB;
              nextParams.groups = groups.map((g) => ({ name: g.name, values: g.rawValues, color: g.color }));
              nextParams.colors = groups.map((g) => g.color);
              nextParams.color = groups[0]?.color || '#245dc4';
              change({ params: nextParams }, true);
            };
            return btn;
          }),
        ))
      : null;

    const toggles = isBoxplot
      ? make('div', { className: 'nc-r-toggle-grid' },
          checkInput('Horizontal boxes', Boolean(p.horizontal), (v) => setParam('horizontal', v)),
          checkInput('Show notches', Boolean(p.notch), (v) => setParam('notch', v)),
          checkInput('Mark group means', Boolean(p.showMean), (v) => setParam('showMean', v)),
          checkInput('Show grid lines', p.grid !== false, (v) => setParam('grid', v)),
        )
      : !isCustom
        ? checkInput('Show grid lines', p.grid !== false, (v) => setParam('grid', v))
        : null;

    const sizeRow = make('div', { className: 'nc-r-grid-2' },
      field('Width (px)', numberInput(model.width, (width) => change({ width }, false), { min: 200, max: 1200, step: 20 })),
      field('Height (px)', numberInput(model.height, (height) => change({ height }, false), { min: 140, max: 900, step: 20 })),
    );

    return sectionCard('Appearance & Size', null,
      isBoxplot ? palettePicker : (!isCustom ? buildSingleColorRow() : null),
      toggles,
      sizeRow,
    );
  }

  function mountCodeEditor(hostEl) {
    if (rCodeEditor) { rCodeEditor.destroy(); rCodeEditor = null; }
    const isCustom = model.preset === 'custom';
    const code = effectiveCode();
    try {
      rCodeEditor = codeEditor(hostEl, {
        value: code,
        lang: 'r',
        readOnly: !isCustom,
        label: isCustom ? 'Custom R code' : 'Generated R code',
        onChange: isCustom
          ? (val) => {
              trustedCustom = true;
              change({ rCode: val }, false);
            }
          : null,
      });
    } catch {
      const area = make('textarea', {
        rows: isCustom ? 10 : 7,
        value: code,
        readOnly: !isCustom,
        spellcheck: false,
        style: 'width:100%;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;padding:8px;border:0;background:transparent;color:inherit;box-sizing:border-box;resize:vertical;',
      });
      if (isCustom) {
        area.oninput = () => { trustedCustom = true; change({ rCode: area.value }, false); };
      }
      hostEl.replaceChildren(area);
    }
  }

  function buildCodeCard() {
    const isCustom = model.preset === 'custom';
    const hostEl = make('div', { className: 'nc-r-code-wrap' });
    const toolbarItems = [];
    if (!isCustom) {
      const forkBtn = make('button', {
        type: 'button',
        className: 'nc-r-add-btn',
        textContent: 'Edit as custom R',
        title: 'Convert this preset to editable custom R code',
      });
      forkBtn.onclick = () => {
        trustedCustom = true;
        change({ preset: 'custom', rCode: effectiveCode() }, true);
      };
      toolbarItems.push(forkBtn);
    }

    const card = sectionCard(
      isCustom ? 'R Script (syntax highlighted)' : 'Generated R Code (read-only)',
      toolbarItems[0] || null,
      hostEl,
      make('div', { className: 'nc-r-code-hint', textContent: isCustom ? 'Edit R code directly and click Run in R to render.' : 'Switch to "Edit as custom R" to customize the generated script.' }),
    );
    mountCodeEditor(hostEl);
    return card;
  }

  function panel() {
    if (rCodeEditor) { rCodeEditor.destroy(); rCodeEditor = null; }

    const runBtn = button('play', 'Run in R', { primary: true });
    runBtn.onclick = runInR;
    const studioBtn = button('code', 'R Studio');
    studioBtn.onclick = openInStudio;
    const actionsRow = make('div', { className: 'nc-r-actions' }, runBtn, studioBtn);

    const paramCount = extractSpecParams(model).length;
    const makeTab = (id, label, badge = 0) => {
      const btn = make('button', {
        type: 'button',
        className: `nc-r-tab${activeTab === id ? ' active' : ''}`,
      }, label, badge > 0 ? make('span', { className: 'nc-r-badge', textContent: String(badge) }) : null);
      btn.setAttribute('aria-pressed', String(activeTab === id));
      btn.onclick = () => {
        if (activeTab === id) return;
        activeTab = id;
        panel();
      };
      return btn;
    };
    const tabsRow = make('div', { className: 'nc-r-tabs', role: 'tablist' },
      makeTab('setup', 'Setup'),
      makeTab('params', 'Sliders', paramCount),
      makeTab('code', 'R Code'),
    );

    const bodyNodes = [];
    if (activeTab === 'setup') {
      const axisDefaults = DEFAULT_AXIS_PLACEHOLDERS[model.preset];
      const plotAndLabelsCard = sectionCard('Plot & Labels', null,
        field('Plot type', selectInput(Object.entries(PRESET_LABELS), model.preset, (preset) => {
          if (preset === 'custom' && !model.rCode) change({ preset, rCode: buildPresetRCode(model) }, true);
          else change({ preset }, true);
        })),
        field('Title', textInput(model.title, (title) => change({ title }, false), { placeholder: PRESET_LABELS[model.preset] || 'Figure title' })),
        axisDefaults
          ? make('div', { className: 'nc-r-grid-2' },
              field('X-axis label', textInput(model.params.xlab ?? '', (v) => setParam('xlab', v), { placeholder: axisDefaults.xlab })),
              field('Y-axis label', textInput(model.params.ylab ?? '', (v) => setParam('ylab', v), { placeholder: axisDefaults.ylab })),
            )
          : null,
      );
      bodyNodes.push(plotAndLabelsCard, buildDataCard(), buildAppearanceCard());
    } else if (activeTab === 'params') {
      const suggestSource = () => {
        const lines = [];
        if (model.preset !== 'custom' && model.params) {
          for (const [k, v] of Object.entries(model.params)) {
            if (typeof v === 'number' && Number.isFinite(v)) lines.push(`${k} <- ${v}`);
          }
        }
        lines.push(effectiveCode());
        return lines.join('\n');
      };
      const paramEditor = buildParamEditorSection(document, {
        params: extractSpecParams(model),
        getSource: suggestSource,
        lang: 'r',
        onChange: (nextParamDefs) => {
          change({ paramDefs: nextParamDefs }, false);
          mountControls();
        },
      });
      bodyNodes.push(
        sectionCard('Interactive Sliders & Fields', null,
          make('div', { className: 'nc-r-code-hint', textContent: 'Expose numeric or text parameters as interactive controls right under the figure.' }),
          paramEditor?.el || '',
        ),
      );
    } else {
      bodyNodes.push(buildCodeCard());
    }

    if (model.cache?.stdout) {
      bodyNodes.push(
        sectionCard('R Console Output', null,
          make('pre', { className: 'nc-r-stdout', textContent: model.cache.stdout }),
        ),
      );
    }

    shell.panel.replaceChildren(actionsRow, tabsRow, ...bodyNodes);
  }

  panel();
  draw(false);
  return {
    destroy: () => {
      liveRunner.cancel();
      paramStrip?.destroy();
      rCodeEditor?.destroy();
      shell.destroy();
    },
  };
}
