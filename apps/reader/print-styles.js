// A v1 style is a selection of Cheat Sheet groups over the unchanged Default.
// Persist only the group mask and a label. Never load arbitrary CSS from storage.
const STORAGE = 'notecomplete-print-styles-v1';
export const STYLE_GROUPS = ['Typography', 'Spacing', 'Headings & tables', 'Two columns'];
export const CHEAT_SHEET = (1 << STYLE_GROUPS.length) - 1;
const valid = n => Number.isInteger(n) && n >= 0 && n <= CHEAT_SHEET;
const reserved = name => ['default', 'cheat sheet', 'custom'].includes(name.toLowerCase());

export function savedPrintStyles(value) {
  try {
    const list = JSON.parse(value);
    if (!Array.isArray(list)) return [];
    return list.filter(item => valid(item?.mask) && typeof item.name === 'string'
      && item.name.length <= 48 && item.name.trim() && !reserved(item.name));
  } catch { return []; }
}

export function printStyleCss(mask, reduced = false) {
  if (!valid(mask) || !mask) return '';
  const css = [];
  if (mask & 1) css.push(`
    .md-doc { font-size: 9pt; line-height: 1.28; }
    .md-doc h1 { font-size: 13pt; } .md-doc h2 { font-size: 10.5pt; }
    .md-doc h3, .md-doc h4 { font-size: 9.5pt; }
    .md-doc :is(pre, code, td, th) { font-size: 8pt; }`);
  if (mask & 2) css.push(`
    .md-doc { margin-bottom: 1.8mm; }
    .md-doc :is(h1,h2,h3,h4) { margin: 1.5mm 0 .7mm; }
    .md-doc :is(p,ul,ol,table,.math-display) { margin: .35mm 0; }
    .md-doc :is(ul,ol) { padding-left: 4mm; }
    .md-doc :is(th,td) { padding: .35mm .75mm; }
    .md-doc pre { margin: .55mm 0 .8mm; padding: .8mm 1.1mm; }`);
  if (mask & 4) {
    css.push(`
      .md-doc :is(h1,h2) { padding: .55mm 1.2mm !important; border-radius: .6mm !important;
        border-left: 3pt solid currentColor; print-color-adjust: exact; }
      .md-doc :is(h3,h4) { text-decoration: underline; }
      .md-doc table { table-layout: fixed; }`);
    if (!reduced) css.push(`
      .md-doc { --sheet-accent: #1f4e79; }
      .md-doc :is(h1,h2) { color: white !important; background: var(--sheet-accent) !important; border-color: var(--sheet-accent); }
      .md-doc :is(h3,h4,th) { color: var(--sheet-accent) !important; }
      .md-doc th { background: color-mix(in srgb, var(--sheet-accent) 10%, white); print-color-adjust: exact; }
      .md-doc pre { border-left: 1.3pt solid var(--sheet-accent); }`);
  }
  // Flow each section independently so exclusions and the raster fallback keep
  // their original boundaries. The gap also accommodates a 24px copy tab.
  if (mask & 8) css.push(`
    .md-doc { column-count: 2; column-gap: 8mm; column-rule: .4pt solid #cbd5e1; overflow-wrap: anywhere; }
    .md-doc > :is(h1,h2,figure,.math-display,.md-prefab,table) { column-span: all; }
    .md-doc :is(pre,code,td,th) { white-space: pre-wrap; overflow-wrap: anywhere; }
`);
  return css.join('\n');
}

export function setupPrintStyles($, onChange) {
  const panel = $('printStyles');
  if (!panel?.querySelector) return null;
  const preset = $('printStylePreset'), name = $('printStyleName'), message = $('printStyleMessage');
  const boxes = [...panel.querySelectorAll('input[type=checkbox]')];
  let styles = [], mask = 0, selected = '', history = [];
  function tab(show) {
    panel.hidden = !show;
    $('printSectionList').hidden = show;
    $('printSectionCount').hidden = show;
    for (const [id, active] of [['printStylesTab', show], ['printSectionsTab', !show]]) {
      const button = $(id);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    }
  }
  const pdfPreset = $('pdfStylePreset');
  function syncPdfStyles() {
    if (!pdfPreset) return;
    const prior = pdfPreset.selectedOptions[0]?.textContent;
    pdfPreset.replaceChildren(new Option('Default', '0'), new Option('Cheat Sheet', String(CHEAT_SHEET)),
      ...styles.map(item => new Option(item.name, String(item.mask))));
    const match = [...pdfPreset.options].find(option => option.textContent === prior);
    if (match) match.selected = true;
  }
  function readStyles() {
    try { return savedPrintStyles(localStorage.getItem(STORAGE)); } catch { return styles; }
  }
  function load() {
    styles = readStyles();
    syncPdfStyles();
  }
  load();
  function options() {
    preset.replaceChildren(new Option('Default', 'default'), new Option('Cheat Sheet', 'sheet'),
      ...styles.map((item, i) => new Option(item.name, String(i))), new Option('Custom', 'custom'));
    preset.lastElementChild.disabled = true;
  }
  function sync() {
    boxes.forEach((box, i) => { box.checked = Boolean(mask & (1 << i)); });
    preset.value = selected;
    $('printStyleRemove').disabled = !styles[selected];
    $('printStyleUndo').disabled = !history.length;
  }
  function apply(next, choice, record = true) {
    if (record && mask !== next) history.push({ mask, name: styles[selected]?.name });
    mask = next;
    selected = choice ?? (next === 0 ? 'default' : next === CHEAT_SHEET ? 'sheet' : 'custom');
    message.textContent = '';
    sync();
    onChange(mask);
  }
  function save(list) {
    try { localStorage.setItem(STORAGE, JSON.stringify(list)); }
    catch { message.textContent = 'Could not save styles on this device.'; return false; }
    styles = list;
    syncPdfStyles();
    options();
    return true;
  }
  $('printStyleTabs').onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const show = event.key === 'End' || (event.key !== 'Home' && panel.hidden);
    tab(show);
    $(show ? 'printStylesTab' : 'printSectionsTab').focus();
  };
  $('printStylesTab').onclick = () => tab(true);
  $('printSectionsTab').onclick = () => tab(false);
  preset.onchange = () => {
    name.value = '';
    apply(styles[preset.value]?.mask ?? (preset.value === 'sheet' ? CHEAT_SHEET : 0), preset.value);
  };
  boxes.forEach((box, i) => { box.onchange = () => apply(mask ^ (1 << i)); });
  $('printStyleUndo').onclick = () => {
    const prior = history.pop();
    if (!prior) return;
    const index = styles.findIndex(item => item.name === prior.name && item.mask === prior.mask);
    apply(prior.mask, index < 0 ? null : String(index), false);
  };
  $('printStyleSave').onclick = () => {
    const label = name.value.trim();
    const latest = readStyles();
    if (!label || reserved(label) || latest.some(item => item.name.toLowerCase() === label.toLowerCase())) {
      message.textContent = 'Choose a new style name.';
      name.focus();
      return;
    }
    if (!save([...latest, { name: label, mask }])) return;
    selected = String(styles.length - 1);
    name.value = '';
    sync();
    message.textContent = 'Saved on this device.';
  };
  name.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); $('printStyleSave').click(); }
  };
  $('printStyleRemove').onclick = () => {
    const old = styles[selected];
    if (!old || !save(readStyles().filter(item => item.name !== old.name || item.mask !== old.mask))) return;
    name.value = old.name;
    apply(mask);
    message.textContent = 'Removed. Save to restore.';
  };
  return {
    open(markdown, current = 0) {
      $('printStyleTabs').hidden = !markdown;
      $('printSectionsTitle').hidden = markdown;
      const list = $('printSectionList');
      if (markdown) {
        list.setAttribute('role', 'tabpanel');
        list.setAttribute('aria-labelledby', 'printSectionsTab');
      } else {
        list.removeAttribute('role');
        list.removeAttribute('aria-labelledby');
      }
      tab(false);
      if (!markdown) return;
      load();
      options();
      history = [];
      name.value = '';
      mask = current;
      const title = pdfPreset?.selectedOptions[0]?.textContent;
      const idx = styles.findIndex(item => item.name === title && item.mask === current);
      selected = idx >= 0 ? String(idx) : current === 0 ? 'default' : current === CHEAT_SHEET ? 'sheet' : 'custom';
      message.textContent = '';
      sync();
    },
  };
}
