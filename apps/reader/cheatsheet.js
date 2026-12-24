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
      <div class="exam-dlg-head">
        <h2 id="csTitleHeading"></h2>
        <button id="csCloseX" type="button" class="dlg-close" aria-label="Close" title="Close (Esc)"></button>
      </div>

      <div class="exam-dlg-grid">
        <section class="exam-col">
          <h3 class="exam-sub">1. Study sources</h3>
          <div id="csSourcesHost"></div>
        </section>

        <section class="exam-col exam-opts">
          <h3 class="exam-sub">2. Page limit &amp; layout</h3>
          <label class="exam-field">Title
            <input id="csTitle" type="text" placeholder="e.g. ACII — Parcial 2 Cheatsheet" spellcheck="false" />
          </label>
          <div class="exam-row-2">
            <label class="exam-field">Max A4 pages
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
            <label class="exam-field">Default layout (toggleable)
              <select id="csColumns" data-native>
                <option value="2" selected>Dual column (compact A4)</option>
                <option value="1">Single column</option>
              </select>
            </label>
          </div>
          <div class="exam-row-2">
            <label class="exam-field">Focus
              <select id="csFocus" data-native>${focusOptions}</select>
            </label>
            <label class="exam-field">Language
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
          </div>
          <label class="exam-field">Priority topics / emphasis (optional)
            <textarea id="csPriorities" rows="2" placeholder="e.g. Prioritize interrupts, DMA buffers and TIM2 formulas; keep setup brief; include key templates and exam traps…"></textarea>
          </label>
          <label class="sp-check exam-theory-toggle">
            <input id="csPrintFriendly" type="checkbox" />
            <span>Start in print-friendly pattern mode (low ink)</span>
          </label>
          <label class="sp-check exam-theory-toggle">
            <input id="csAutoPf" type="checkbox" checked />
            <span>Automatically use print-friendly patterns when printing</span>
          </label>
          <div class="hw-ai-row hw-tools">
            <select id="csProvider" data-native aria-label="AI provider"></select>
            <select id="csModel" data-native aria-label="Model"></select>
            <input id="csModelOther" type="text" placeholder="Custom model id…" aria-label="Custom model id" hidden />
          </div>
          <div id="csProgressBox" class="exam-ready" hidden>
            <p id="csProgress" class="muted" style="margin:0" aria-live="polite"></p>
            <div id="csDoneActions" class="exam-ready-btns" hidden>
              <button id="csOpenResult" type="button" class="primary">Open in viewer</button>
              <button id="csDownloadResult" type="button">Download .html</button>
            </div>
          </div>
        </section>
      </div>

      <div class="ocr-actions">
        <button id="csStarter" type="button" style="margin-right:auto" title="Create an editable starter cheatsheet immediately without calling AI">Blank template</button>
        <button id="csCancel" type="button">Cancel</button>
        <button id="csGenerate" type="button" class="primary"></button>
      </div>
    `;

    document.body.append(dialog);
    el('csTitleHeading').replaceChildren(icon('batchNotes'), document.createTextNode(' Create cheatsheet (chuleta)'));
    el('csCloseX').replaceChildren(icon('close'));
    el('csGenerate').replaceChildren(icon('spark'), document.createTextNode(' Generate cheatsheet'));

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
