import { icon } from './icons.js';
import { jsonFrom } from './ai-context.js';
import { modelPicker } from './model-picker.js';
import { createDocOrchestrator } from './ai-failover.js';
import { createSourcePicker } from './source-picker.js';
import { resolveSources, formatSourceBundle } from './source-extract.js';
import { safeFileBase } from './exam.js';
import { ensureExamMathRenderer } from './exam-html.js';
import {
  CHEATSHEET_FOCUS_MODES,
  cheatsheetPrompt,
  cleanCheatsheetData,
  starterCheatsheetData,
  buildCheatsheetHtml,
} from './cheatsheet-html.js';

const STORE = 'notecomplete-cheatsheet-prefs';

export function cheatsheetController({
  call,
  openPdf,
  library,
  groups,
  hasOpenDoc = () => false,
  openDocTitle = () => 'Current note',
  openDocPages = () => 0,
  openDocResource = () => null,
  pageText,
  pageCanvas,
  notesText,
  jobs,
  ai,
  status,
  download,
  openGeneratedFile,
  refreshHome,
  store = globalThis.localStorage,
}) {
  let dialog = null;
  let picker = null;
  let model = null;
  let running = null;
  let lastHtml = '';
  let lastTitle = '';
  let lastFile = null;
  let lastEntry = null;

  const el = (id) => dialog.querySelector(`#${id}`);
  const loadPrefs = () => { try { return JSON.parse(store?.getItem(STORE) || '{}'); } catch { return {}; } };
  const savePrefs = (p) => { try { store?.setItem(STORE, JSON.stringify(p)); } catch {   } };

  function build() {
    dialog = document.createElement('dialog');
    dialog.id = 'cheatsheetDialog';
    dialog.className = 'ocr-dialog exam-dialog';
    dialog.setAttribute('aria-labelledby', 'csTitleHeading');

    const focusOptions = CHEATSHEET_FOCUS_MODES.map((m) =>
      `<option value="${m.id}">${m.label}</option>`,
    ).join('');

    dialog.innerHTML = `
      <div class="exam-head">
        <div class="exam-head-title">
          <span class="exam-badge" id="csBadgeIcon"></span>
          <div>
            <h2 id="csTitleHeading">Create cheatsheet (chuleta)</h2>
            <p class="muted exam-sub">Ultra-compact A4 study sheet with live 1/2-column toggle, low-ink print patterns, page budget, and editable blocks.</p>
          </div>
        </div>
        <button id="csCloseX" type="button" class="icon-button" aria-label="Close" title="Close (Esc)">×</button>
      </div>

      <div class="exam-body">
        <section class="exam-section">
          <h3>1. Sources</h3>
          <div id="csSourcesHost"></div>
        </section>

        <section class="exam-section">
          <h3>2. Page limit &amp; priorities</h3>
          <div class="exam-grid">
            <label>Title
              <input id="csTitle" type="text" placeholder="e.g. ACII — Parcial 2 Cheatsheet" />
            </label>
            <label>Max A4 pages
              <select id="csMaxPages" data-native>
                <option value="1">1 page (ultra-dense)</option>
                <option value="2" selected>2 pages (1 sheet duplex)</option>
                <option value="3">3 pages</option>
                <option value="4">4 pages (2 sheets duplex)</option>
                <option value="5">5 pages</option>
                <option value="6">6 pages</option>
                <option value="0">Auto (no fixed cap)</option>
              </select>
            </label>
            <label>Default layout (toggleable in HTML)
              <select id="csColumns" data-native>
                <option value="2" selected>Dual column (compact A4)</option>
                <option value="1">Single column</option>
              </select>
            </label>
            <label>Focus
              <select id="csFocus" data-native>${focusOptions}</select>
            </label>
            <label>Language
              <select id="csLang" data-native>
                <option value="auto" selected>Match sources</option>
                <option value="Spanish">Español</option>
                <option value="English">English</option>
                <option value="French">Français</option>
                <option value="German">Deutsch</option>
                <option value="Italian">Italiano</option>
                <option value="Portuguese">Português</option>
                <option value="Chinese">中文</option>
              </select>
            </label>
            <label>AI provider
              <select id="csProvider" data-native></select>
            </label>
            <label>Model
              <select id="csModel" data-native></select>
              <input id="csModelOther" type="text" placeholder="Custom model id…" hidden />
            </label>
          </div>
          <label style="display:grid;gap:4px;margin-top:8px;">
            <span>Priority topics / emphasis (optional)</span>
            <textarea id="csPriorities" rows="3" placeholder="e.g. Prioritize interrupts, DMA buffers and TIM2 formulas from P4; keep CubeMX setup brief; include key C templates and common exam traps…"></textarea>
          </label>
          <div class="exam-checks" style="display:flex;flex-wrap:wrap;gap:14px;margin-top:8px;">
            <label><input id="csPrintFriendly" type="checkbox" /> Start in print-friendly pattern mode (low ink)</label>
            <label><input id="csAutoPf" type="checkbox" checked /> Automatically use print-friendly patterns when printing</label>
          </div>
        </section>

        <section id="csProgressBox" class="exam-section" hidden>
          <p id="csProgress" class="muted" aria-live="polite"></p>
          <div id="csDoneActions" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;" hidden>
            <button id="csOpenResult" type="button" class="primary">Open in viewer</button>
            <button id="csDownloadResult" type="button">Download .html</button>
          </div>
        </section>
      </div>

      <div class="ocr-actions">
        <button id="csStarter" type="button" title="Create an editable starter cheatsheet immediately without calling AI">Blank template</button>
        <span class="spacer"></span>
        <button id="csCancel" type="button">Close</button>
        <button id="csGenerate" type="button" class="primary">Generate cheatsheet</button>
      </div>
    `;

    document.body.append(dialog);
    const badge = el('csBadgeIcon');
    const ic = icon('batchNotes');
    if (badge && ic) badge.append(ic);

    picker = createSourcePicker(el('csSourcesHost'), {
      library,
      groups,
      hasOpenDoc,
      openDocTitle,
      openDocPages,
      allowTopics: true,
    });
    model = modelPicker(el('csModel'), el('csModelOther'), ai);

    const prefs = loadPrefs();
    if (prefs.maxPages != null) el('csMaxPages').value = String(prefs.maxPages);
    if (prefs.columns != null) el('csColumns').value = String(prefs.columns);
    if (prefs.focus) el('csFocus').value = prefs.focus;
    if (prefs.language) el('csLang').value = prefs.language;
    if (typeof prefs.printFriendly === 'boolean') el('csPrintFriendly').checked = prefs.printFriendly;
    if (typeof prefs.autoPrintFriendly === 'boolean') el('csAutoPf').checked = prefs.autoPrintFriendly;

    el('csCloseX').onclick = () => close();
    el('csCancel').onclick = () => close();
    el('csStarter').onclick = () => createStarter();
    el('csGenerate').onclick = () => generate();
    el('csOpenResult').onclick = async () => {
      if (!lastFile) return;
      dialog.close();
      await openGeneratedFile?.(lastFile, lastEntry);
    };
    el('csDownloadResult').onclick = async () => {
      if (!lastHtml) return;
      await download?.(lastHtml, `${safeFileBase(lastTitle || 'Cheatsheet')}.html`, 'text/html');
    };
    dialog.addEventListener('cancel', () => { running?.abort?.(); });
  }

  function close() {
    if (running) { running.abort(); running = null; }
    dialog?.close();
  }

  async function loadProviders() {
    const sel = el('csProvider');
    if (!sel || !ai?.providers) return;
    const list = (await ai.providers().catch(() => [])) || [];
    const saved = (() => { try { return store?.getItem('notecomplete-ai-provider') || ''; } catch { return ''; } })();
    sel.innerHTML = '';
    for (const p of list) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label || p.id;
      sel.append(opt);
    }
    if (saved && list.some((p) => p.id === saved)) sel.value = saved;
    sel.onchange = () => {
      try { store?.setItem('notecomplete-ai-provider', sel.value); } catch {   }
      model?.refresh?.(sel.value);
    };
    await model?.refresh?.(sel.value);
  }

  async function finalizeHtml(data, opts) {
    await ensureExamMathRenderer().catch(() => null);
    const html = buildCheatsheetHtml(data, opts);
    const title = data.title || opts.title || 'Cheatsheet';
    const fileName = `${safeFileBase(title)} - Cheatsheet.html`;
    const outFile = new File([html], fileName, { type: 'text/html' });
    let entry = null;
    if (library?.rememberImported) {
      entry = await library.rememberImported(outFile, { origin: 'AI Cheatsheet' }).catch(() => null);
    }
    refreshHome?.();
    lastHtml = html;
    lastTitle = title;
    lastFile = outFile;
    lastEntry = entry;
    el('csProgressBox').hidden = false;
    el('csDoneActions').hidden = false;
    el('csProgress').textContent = `Cheatsheet “${title}” ready (${data.sections.length} sections).`;
    dialog.close();
    await openGeneratedFile?.(outFile, entry);
  }

  async function createStarter() {
    const title = el('csTitle').value.trim() || (hasOpenDoc() ? `${openDocTitle()} — Cheatsheet` : 'Study Cheatsheet');
    const maxPages = Number(el('csMaxPages').value) || 0;
    const columns = Number(el('csColumns').value) === 1 ? 1 : 2;
    const printFriendly = el('csPrintFriendly').checked;
    const autoPrintFriendly = el('csAutoPf').checked;
    savePrefs({ maxPages, columns, focus: el('csFocus').value, language: el('csLang').value, printFriendly, autoPrintFriendly });
    await finalizeHtml(starterCheatsheetData(title), { title, maxPages, columns, printFriendly, autoPrintFriendly });
  }

  async function generate() {
    if (running) return;
    const sources = picker.list();
    const priorities = el('csPriorities').value.trim();
    const titleInput = el('csTitle').value.trim();
    if (!sources.length && !priorities && !titleInput) {
      status?.('Pick at least one source, or enter a title / priority topics.', true);
      return;
    }
    const maxPages = Number(el('csMaxPages').value) || 0;
    const columns = Number(el('csColumns').value) === 1 ? 1 : 2;
    const focus = el('csFocus').value || 'balanced';
    const language = el('csLang').value || 'auto';
    const printFriendly = el('csPrintFriendly').checked;
    const autoPrintFriendly = el('csAutoPf').checked;
    savePrefs({ maxPages, columns, focus, language, printFriendly, autoPrintFriendly });

    const ac = new AbortController();
    running = ac;
    el('csGenerate').disabled = true;
    el('csProgressBox').hidden = false;
    el('csDoneActions').hidden = true;
    el('csProgress').textContent = 'Reading sources…';
    const job = jobs?.start?.('Generating cheatsheet…', { onCancel: () => ac.abort() });

    try {
      let promptText = '';
      let images = [];
      if (sources.length) {
        const docs = await resolveSources(sources, {
          call,
          openPdf,
          library,
          groups,
          pageText,
          pageCanvas,
          notesText,
          documentInfo: () => ({ pages: openDocPages(), title: openDocTitle() }),
          openDocResource,
          onProgress: (msg) => { el('csProgress').textContent = msg; job?.progress?.(msg); },
        });
        if (ac.signal.aborted) throw Error('Cancelled.');
        const bundle = formatSourceBundle(docs, { maxChars: 72000 });
        promptText = bundle.promptText;
        images = bundle.images || [];
      }
      const fallbackTitle = titleInput || (sources[0]?.title || (hasOpenDoc() ? `${openDocTitle()} — Cheatsheet` : 'Cheatsheet'));
      const prompt = cheatsheetPrompt({
        title: fallbackTitle,
        maxPages,
        columns,
        focus,
        priorities,
        language,
        sourceBundle: promptText,
      });

      el('csProgress').textContent = 'Generating compact cheatsheet with AI…';
      job?.progress?.('Generating cheatsheet with AI…');
      const orch = await createDocOrchestrator({
        ai,
        primaryProvider: el('csProvider').value,
        primaryModel: model?.value?.() || '',
        store,
        signal: ac.signal,
        onStatus: (msg) => { el('csProgress').textContent = msg; job?.progress?.(msg); },
      });
      const reply = await orch.runStage({
        prompt,
        images,
        tag: 'cheatsheet',
        label: 'Cheatsheet',
        kind: 'json',
        onDelta: () => {},
      });
      if (ac.signal.aborted) throw Error('Cancelled.');
      const parsed = jsonFrom(reply.text);
      const data = cleanCheatsheetData(parsed, fallbackTitle);
      if (!data.sections.length) throw Error('The AI returned no cheatsheet sections. Try again or add more source content.');
      job?.done?.(`Cheatsheet “${data.title}” created.`);
      status?.(`Cheatsheet “${data.title}” ready.`);
      await finalizeHtml(data, { title: data.title, maxPages, columns, printFriendly, autoPrintFriendly });
    } catch (err) {
      const msg = err?.message || String(err);
      el('csProgress').textContent = msg;
      job?.fail?.(msg);
      if (!ac.signal.aborted) status?.(msg, true);
    } finally {
      running = null;
      el('csGenerate').disabled = false;
    }
  }

  return {
    async open({ preselectOpen = false } = {}) {
      if (!dialog) build();
      el('csProgressBox').hidden = !lastFile;
      el('csDoneActions').hidden = !lastFile;
      if (!el('csTitle').value && hasOpenDoc()) {
        el('csTitle').placeholder = `${openDocTitle()} — Cheatsheet`;
      }
      picker.refresh({ preselectOpen });
      dialog.showModal();
      await loadProviders();
    },
  };
}
