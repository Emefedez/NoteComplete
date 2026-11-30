// The Select mode of Recent: tick notes (the circle on each card), then act on all of them at
// once: Export…, Transcribe… or Recognize… (OCR). Transcribe and Recognize hand the ticked notes
// to their own selection (batch-transcribe.js, batch-ocr.js), which checks what each note can
// give (recordings, pages) and opens its dialog. Export takes notes, PDFs, Markdown and other
// files in the same run: each gets the formats that fit its type, and the rest are said.
import { batchSelection, plural } from './batch-select.js';
import { download as save } from './download.js';

const NOTE = /\.(noteful|nfedit|notecomp|notecomplete|notepart)$/i;
const PDF = /\.pdf$/i;
const TEXT = /\.(md|markdown|txt|rst|adoc|asciidoc|org|html?)$/i;

// What kind of document a Recent entry is, for choosing the exports that fit it.
export function kindOf(entry) {
  const name = entry?.name || '';
  if (!entry || entry.source === 'web' || entry.source === 'archive') return 'none';
  if (NOTE.test(name)) return 'note';
  if (PDF.test(name)) return 'pdf';
  if (TEXT.test(name)) return 'text';
  return 'file';
}

export const FORMATS = [
  { id: 'pdf', label: 'PDF', hint: 'every page of a note or PDF; styled for Markdown and text', kinds: ['note', 'pdf', 'text'] },
  { id: 'project', label: 'NoteComplete project (.nfedit)', hint: 'notes', kinds: ['note'] },
  { id: 'noteful', label: 'Noteful (.noteful)', hint: 'notes', kinds: ['note'] },
  { id: 'markdown', label: 'Noteful + Markdown', hint: 'notes', kinds: ['note'] },
  { id: 'original', label: 'The file as kept', hint: 'any file: Markdown, PDF, notes, pictures…', kinds: ['note', 'pdf', 'text', 'file'] },
];

// Which formats each chosen entry gets: { jobs: [{ entry, formats }], skipped: [entry] }.
export function exportPlan(entries, formatIds) {
  const wanted = FORMATS.filter((f) => formatIds.includes(f.id));
  const jobs = [], skipped = [];
  for (const entry of entries) {
    const kind = kindOf(entry);
    const formats = wanted.filter((f) => f.kinds.includes(kind)).map((f) => f.id);
    if (formats.length) jobs.push({ entry, formats }); else skipped.push(entry);
  }
  return { jobs, skipped };
}

const label = (entry) => ({ note: 'Note', pdf: 'PDF', text: 'Text', file: 'File' })[kindOf(entry)] || '';

export function setupBatchRecent({ library, status = () => {}, exportNote = null, onEnter = () => {}, transcribe = null, ocr = null, doc = document }) {
  const $ = (id) => doc.getElementById(id);
  let dialog = null;
  const selection = batchSelection({
    doc, status, onEnter,
    ids: { mode: 'recentSelectMode', selectAll: 'recentSelectAll', start: 'recentExportStart', cancel: 'recentSelectCancel' },
    // One item per note; web links and archive members cannot be exported from here.
    discover: async (entry) => (kindOf(entry) === 'none' ? [] : [{ id: 'note', name: entry.name, detail: '' }]),
    noun: ['file', 'files'],
    startLabel: (notes) => (notes > 0 ? `Export (${notes})…` : 'Export (0)…'),
    pill: (info) => ({ text: label(info.entry), title: 'This file is part of the selection' }),
    noItems: 'Web links and archive members cannot be selected here.',
    open: () => openDialog(),
    onToolbar: ({ selecting, notes }) => {
      for (const id of ['recentTranscribe', 'recentOcr']) {
        const b = $(id);
        if (!b) continue;
        b.hidden = !selecting;
        b.disabled = notes === 0;
      }
    },
  });
  const chosen = () => selection.selectedKeys().map((key) => doc.querySelector(`#recentList .note-card[data-entry-key="${CSS.escape(key)}"]`)?.noteEntry).filter(Boolean);
  const hand = (batch) => () => {
    const keys = selection.selectedKeys();
    if (!keys.length || !batch) return;
    batch.enter({ keys, autoStart: true });
  };
  if ($('recentTranscribe')) $('recentTranscribe').onclick = hand(transcribe);
  if ($('recentOcr')) $('recentOcr').onclick = hand(ocr);

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = doc.createElement('dialog');
    dialog.id = 'batchExportDialog';
    dialog.className = 'ocr-dialog';
    dialog.innerHTML = `
      <div class="exam-dlg-head"><h2>Export selected</h2><button type="button" class="dlg-close" data-close aria-label="Close"></button></div>
      <p id="beSummary" class="muted"></p>
      <div id="beFormats" class="wizard-provider-list" style="margin: 8px 0;"></div>
      <p id="beStatus" class="muted" role="status"></p>
      <div class="ocr-actions"><button type="button" data-close>Cancel</button><button id="beGo" type="button" class="primary">Export</button></div>`;
    for (const b of dialog.querySelectorAll('[data-close]')) b.onclick = () => dialog.close();
    doc.body.append(dialog);
    return dialog;
  }

  function openDialog() {
    const entries = chosen();
    const dlg = ensureDialog();
    const counts = new Map(FORMATS.map((f) => [f.id, entries.filter((e) => f.kinds.includes(kindOf(e))).length]));
    const kinds = entries.reduce((m, e) => m.set(label(e), (m.get(label(e)) || 0) + 1), new Map());
    dlg.querySelector('#beSummary').textContent = `${plural(entries.length, ['file', 'files'])} (${[...kinds].map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ')}). Each one gets the formats that fit its type.`;
    const box = dlg.querySelector('#beFormats');
    box.replaceChildren();
    for (const f of FORMATS) {
      const n = counts.get(f.id);
      const row = doc.createElement('label');
      row.className = 'wizard-check';
      row.style.margin = '0 0 6px';
      row.innerHTML = '<input type="checkbox" /><span><strong></strong><span class="wizard-check-hint"></span></span>';
      const input = row.querySelector('input');
      input.value = f.id;
      input.disabled = n === 0;
      input.checked = n > 0 && (f.id === 'pdf' || f.id === 'original');
      row.querySelector('strong').textContent = f.label;
      row.querySelector('.wizard-check-hint').textContent = `${n ? plural(n, ['file', 'files']) : 'none of the selected'} · ${f.hint}`;
      box.append(row);
    }
    dlg.querySelector('#beStatus').textContent = '';
    const go = dlg.querySelector('#beGo');
    go.disabled = false;
    go.onclick = () => run(entries, [...box.querySelectorAll('input:checked')].map((i) => i.value));
    dlg.showModal();
  }

  async function run(entries, formatIds) {
    const note = dialog.querySelector('#beStatus'), go = dialog.querySelector('#beGo');
    if (!formatIds.length) { note.textContent = 'Choose at least one format.'; return; }
    const { jobs, skipped } = exportPlan(entries, formatIds);
    if (!jobs.length) { note.textContent = 'None of the selected files can be exported in those formats.'; return; }
    go.disabled = true;
    let done = 0;
    const failed = [];
    for (const [n, { entry, formats }] of jobs.entries()) {
      for (const format of formats) {
        note.textContent = `Exporting ${n + 1} of ${jobs.length}: ${entry.name} (${format})…`;
        try {
          if (format === 'original') {
            const file = await library.open(entry);
            if (!file) throw Error('not kept on this device');
            await save(new Uint8Array(await file.arrayBuffer()), file.name, file.type || 'application/octet-stream');
          } else {
            await exportNote?.(entry, format);
          }
          done++;
        } catch (error) {
          failed.push(`${entry.name} (${format}): ${error?.message || error}`);
        }
      }
    }
    dialog.close();
    selection.exit();
    const parts = [`Exported ${plural(done, ['file', 'files'])}`];
    if (skipped.length) parts.push(`${plural(skipped.length, ['file', 'files'])} had no matching format`);
    if (failed.length) parts.push(`failed: ${failed.join('; ')}`);
    status(`${parts.join('; ')}.`, failed.length > 0);
  }

  return selection;
}
