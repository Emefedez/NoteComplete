import { scratchButton, newId, parseConversation, normalizeMessageImages, renderMessageImages, openImagePreview } from './scratchpad.js';
import { canvasImage, textBlock, notesBlock, hasClipboardImage, clipboardImages } from './ai-context.js';
import { modelPicker } from './model-picker.js';
import { notebookInstructions } from './notebook-instructions.js';
import { runAI } from './small-model.js';
import { renderMarkdown, plainText, rememberAiFile } from './rich-text.js';
import { windowOf } from './floating.js';
import { parseHtmlTable } from './table-paste.js';
import { icon } from './icons.js';
import { makeDragScrollStrip } from './drag-strip.js';

export function extractTableSpecFromElement(tableEl) {
  if (!tableEl) return null;
  const clone = tableEl.cloneNode(true);
  if (typeof clone.querySelectorAll === 'function') {
    for (const k of clone.querySelectorAll('.katex')) {
      const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
      if (tex) k.replaceWith(document.createTextNode(`$${tex}$`));
    }
  }
  const parsed = parseHtmlTable(clone.outerHTML || '');
  if (!parsed || !parsed.cells?.length) return null;
  return {
    cells: parsed.cells,
    merges: parsed.merges || [],
    header: true,
    background: 'header',
    tint: 'blue',
    fit: true,
  };
}

export function tableSpecToMarkdown(spec) {
  const rows = spec?.cells || [];
  if (!rows.length) return '';
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, '<br>');
  const head = rows[0].map(esc);
  const sep = head.map(() => '---');
  const body = rows.slice(1).map((r) => `| ${r.map(esc).join(' | ')} |`);
  return [`| ${head.join(' | ')} |`, `| ${sep.join(' | ')} |`, ...body].join('\n');
}

const $ = id => document.getElementById(id);

export function renderAnswer(text) {
  const fragment = document.createDocumentFragment();
  for (const paragraph of text.trim().split(/\n{2,}/)) {
    const p = document.createElement('p');
    for (const [i, line] of paragraph.split('\n').entries()) {
      if (i) p.append(document.createElement('br'));
      for (const part of line.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
        if (!part) continue;
        if (part.startsWith('**') && part.endsWith('**')) { const b = document.createElement('strong'); b.textContent = part.slice(2, -2); p.append(b); }
        else if (part.startsWith('`') && part.endsWith('`')) { const c = document.createElement('code'); c.textContent = part.slice(1, -1); p.append(c); }
        else p.append(part);
      }
    }
    fragment.append(p);
  }
  return fragment;
}

export function normalizeThreadMessages(messages = [], fallbackText = '') {
  const source = Array.isArray(messages) && messages.length
    ? messages
    : (fallbackText ? parseConversation(fallbackText) : []);
  const out = [];
  for (const m of source) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    if (m.content === undefined || m.content === null) continue;
    const content = String(m.content);
    const images = normalizeMessageImages(m.images);
    if (!content.trim() && !images.length) continue;
    out.push(images.length ? { role: m.role, content, images } : { role: m.role, content });
  }
  return out;
}

export function chatController({ instructionScope = () => '', ai, pageCanvas, pageText, documentInfo, currentPage, selection, notePath, status, providers, markdown, toTextBox, toTablePrefab = null, notesText = async () => '', keep = null, scratchList = null, scratchRemove = null, selectedText = () => '', win = null, onNoteChanged = null }) {
  const sectioned = () => documentInfo().unit === 'section';
  let revision = 0, useInstructions = true;
  let history = [], busy = false, attachments = [], attachedDocs = [], topic = '', conversation = newId(), chatTitle = '', follow = null;
  {
    const panel = $('chatPanel');
    const head = panel?.querySelector?.('.chat-head');
    if (head && !head.nextElementSibling?.classList.contains('chat-tools')) {
      const tools = document.createElement('div');
      tools.className = 'chat-tools';
      tools.append($('chatProvider'), $('chatModel'));
      head.after(tools);
    }
    const context = panel?.querySelector?.('.chat-context');
    if (context) makeDragScrollStrip(context);
  }
  const model = ai ? modelPicker($('chatModel'), $('chatModelOther'), ai) : null;
  let editing = null;
  function editBanner() {
    let bar = $('chatEditBar');
    if (!bar) {
      bar = Object.assign(document.createElement('div'), { id: 'chatEditBar', className: 'chat-edit-bar', hidden: true });
      const text = Object.assign(document.createElement('span'), { textContent: 'Editing a question: Send asks again from there (you can change the tool or model first).' });
      const cancel = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cancel', title: 'Keep the conversation as it is (Esc)' });
      cancel.onclick = () => stopEditing(true);
      bar.append(icon('draw'), text, cancel);
      $('chatForm').before(bar);
    }
    return bar;
  }
  function stopEditing(clear = false) {
    editing?.item.classList.remove('chat-editing');
    editing = null;
    if ($('chatEditBar')) $('chatEditBar').hidden = true;
    if (clear) { $('chatInput').value = ''; attachments = []; renderAttachments(); }
  }
  function startEditing(item, at, content, images = []) {
    if (busy) return status('Wait for the answer, or stop it, before editing a question.', true);
    editing?.item.classList.remove('chat-editing');
    editing = { item, at };
    item.classList.add('chat-editing');
    attachments = normalizeMessageImages(images).map((img) => ({ url: img.url, label: img.label }));
    renderAttachments();
    $('chatInput').value = content;
    editBanner().hidden = false;
    $('chatInput').focus();
    $('chatInput').setSelectionRange?.(content.length, content.length);
  }
  function editable(item, at, content, images = []) {
    const pen = document.createElement('button');
    pen.type = 'button';
    pen.className = 'chat-edit';
    pen.title = 'Edit this question, or send it again (with another model too)';
    pen.setAttribute('aria-label', 'Edit or resend this question');
    pen.append(icon('draw'));
    pen.onclick = () => startEditing(item, at, content, images);
    item.prepend(pen);
  }
  function cutAtEdit() {
    if (!editing) return;
    const { item, at } = editing;
    stopEditing();
    if (!item.isConnected) return;
    while (item.nextSibling) item.nextSibling.remove();
    item.remove();
    history = history.slice(0, at);
  }
  function attachTablePasteButtons(body) {
    if (!toTablePrefab || !body || typeof body.querySelectorAll !== 'function') return;
    for (const old of body.querySelectorAll('.chat-table-actions')) old.remove();
    const tables = [...body.querySelectorAll('table')];
    for (const tbl of tables) {
      const bar = document.createElement('div');
      bar.className = 'chat-table-actions';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chat-paste-table';
      btn.title = sectioned()
        ? 'Paste this table into your Markdown document'
        : 'Paste this table directly as an editable Table prefab on the current page';
      btn.append(icon('table'), Object.assign(document.createElement('span'), { textContent: sectioned() ? 'Paste table' : 'Paste as table prefab' }));
      btn.onclick = async () => {
        const spec = extractTableSpecFromElement(tbl);
        if (!spec) return status('Could not read table cells.', true);
        btn.disabled = true;
        try {
          await toTablePrefab(spec, tableSpecToMarkdown(spec));
        } finally {
          btn.disabled = false;
        }
      };
      bar.append(btn);
      tbl.after(bar);
    }
  }
  function answer(item, content, { withTableButtons = false } = {}) {
    const body = item.querySelector('.chat-body') || item.appendChild(Object.assign(document.createElement('div'), { className: 'chat-body' }));
    return renderMarkdown(body, content, markdown)
      .then(() => { if (withTableButtons) attachTablePasteButtons(body); })
      .catch(() => { body.replaceChildren(renderAnswer(content)); });
  }
  function actions(item, content, upto = history.slice()) {
    const row = document.createElement('div');
    row.className = 'chat-actions';
    const box = document.createElement('button');
    box.type = 'button';
    box.className = 'chat-to-text';
    box.textContent = 'T';
    box.title = 'Put this answer in a text box on the current page';
    box.onclick = () => toTextBox?.(plainText(content));
    box.hidden = sectioned();
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '⧉';
    copy.title = 'Copy this answer';
    copy.onclick = () => navigator.clipboard.writeText(plainText(content)).then(() => status('Answer copied.'), () => status('The clipboard is not available here.', true));
    const snap = upto.slice(), id = conversation, title = chatTitle || snap.find(m => m.role === 'user')?.content || 'Ask AI';
    const bodyTables = typeof item.querySelectorAll === 'function' ? [...item.querySelectorAll('.chat-body table')] : [];
    let tableBtn = null;
    if (toTablePrefab && bodyTables.length) {
      tableBtn = document.createElement('button');
      tableBtn.type = 'button';
      tableBtn.className = 'chat-to-table';
      tableBtn.title = sectioned()
        ? 'Paste table(s) from this answer into your Markdown document'
        : 'Paste table(s) from this answer directly as editable Table prefab(s) on this page';
      tableBtn.append(icon('table'), Object.assign(document.createElement('span'), { textContent: bodyTables.length > 1 ? `Tables (${bodyTables.length})` : 'Table prefab' }));
      tableBtn.onclick = async () => {
        tableBtn.disabled = true;
        try {
          for (const tbl of bodyTables) {
            const spec = extractTableSpecFromElement(tbl);
            if (spec) await toTablePrefab(spec, tableSpecToMarkdown(spec));
          }
        } finally {
          tableBtn.disabled = false;
        }
      };
    }
    row.append(...[box, tableBtn, copy, scratchButton(keep, () => ({ id, title, messages: snap }))].filter(Boolean));
    item.append(row);
  }
  function bubble(role, content, note = '', images = []) {
    const item = document.createElement('li');
    item.className = `chat-${role}`;
    const rendered = role === 'assistant' ? answer(item, content) : null;
    if (role !== 'assistant') {
      const gallery = renderMessageImages(images);
      if (gallery) {
        item.append(gallery);
        if (content) {
          const text = document.createElement('div');
          text.className = 'chat-user-text';
          text.textContent = content;
          item.append(text);
        }
      } else {
        item.textContent = content;
      }
    }
    if (note) { const small = document.createElement('small'); small.textContent = note; item.append(small); }
    $('chatMessages').append(item);
    item.scrollIntoView?.({ block: 'end' });
    return { item, rendered };
  }
  function add(role, content, note = '', images = []) {
    return bubble(role, content, note, images).item;
  }
  function setHeading(title = '') {
    const head = $('chatPanel')?.querySelector?.('.chat-head strong');
    if (!head) return;
    const clean = String(title || '').replace(/\s+/g, ' ').trim();
    const label = clean ? `Ask AI · ${clean}` : 'Ask AI';
    const svg = head.querySelector?.('svg');
    if (svg) head.replaceChildren(svg, document.createTextNode(label));
    else head.textContent = label;
    head.title = clean || 'Ask AI';
  }
  async function open() {
    if (!ai) {
      status('Ask AI needs the desktop app with an AI tool (Claude Code, Antigravity, Codex, OpenCode or Muse Code), or a browser with WebGPU (recent Chrome, Edge or Safari) to run a model in this app.', true);
      return;
    }
    const select = $('chatProvider');
    if (!select.options.length) {
      for (const p of await providers()) {
        const option = new Option(p.available ? p.label : `${p.label} (not installed)`, p.id);
        option.disabled = !p.available;
        select.add(option);
      }
    }
    try {
      const saved = localStorage.getItem('notecomplete-ai-provider');
      if (saved && select.querySelector(`option[value="${saved}"]:not([disabled])`)) select.value = saved;
      else if (!select.value) select.value = select.querySelector('option:not([disabled])')?.value || '';
    } catch {   }
    await model.load(select.value);
    $('chatNoteLabel').hidden = !notePath();
    notesText().then(text => { if (!$('chatNotes').dataset.touched) $('chatNotes').checked = !!String(text || '').trim(); }).catch(() => {   });
    $('chatPanel').hidden = false;
    $('chatPageLabel').textContent = sectioned() ? 'This part' : 'This page';
    $('chatPage').parentElement.title = sectioned() ? 'The part of the document you are reading' : '';
    $('chatInput').placeholder = sectioned() ? 'Ask about what you are reading, or select a passage first' : 'Ask about this page, or select something first with Select';
    if (!history.length && !$('chatMessages').children.length)
      add('assistant', sectioned()
        ? 'Ask about what you are reading, or select a passage first: a definition, a formula, a sentence. I get the part of the document in view and the text you select.'
        : 'Ask about this page or select something with **Select** first: a formula, a diagram, a sentence. I can see the page, its text and recognized handwriting, and lift the tape.');
    $('chatInput').focus();
  }
  function close() { $('chatPanel').hidden = true; }
  async function selectionImage(page) {
    const item = selection.item;
    if (sectioned() || !item || item.page !== page) return null;
    const drawn = await pageCanvas(page, 2200, { liftTape: true });
    if (!drawn) return null;
    const { canvas, scale } = drawn;
    const [x, y, w, h] = item.bounds, m = 40;
    const sx = Math.max(0, (x - m) * scale), sy = Math.max(0, (y - m) * scale);
    const crop = document.createElement('canvas');
    crop.width = Math.max(1, Math.min(canvas.width - sx, (w + 2 * m) * scale));
    crop.height = Math.max(1, Math.min(canvas.height - sy, (h + 2 * m) * scale));
    crop.getContext('2d').drawImage(canvas, sx, sy, crop.width, crop.height, 0, 0, crop.width, crop.height);
    canvas.width = canvas.height = 0;
    return { image: await canvasImage(crop, 'selection', 1200), kind: item.kind };
  }
  function attach(url, label) {
    attachments.push({ url, label });
    renderAttachments();
  }
  function attachFile(doc) {
    if (!doc?.name) return;
    if (doc.kind === 'image' && doc.url) { attach(doc.url, doc.name); return; }
    if (!attachedDocs.some(d => (d.path && d.path === doc.path) || (!d.path && d.name === doc.name))) {
      attachedDocs.push(doc);
      renderAttachments();
    }
  }
  function renderAttachments() {
    const box = $('chatAttachments');
    if (!box) return;
    box.hidden = !attachments.length && !attachedDocs.length;
    const nodes = [
      ...attachments.map((a, i) => {
        const item = document.createElement('figure'), img = document.createElement('img'), remove = document.createElement('button');
        img.src = a.url; img.alt = a.label; img.title = a.label ? `${a.label} — click to enlarge` : 'Click to enlarge';
        img.onclick = () => openImagePreview(a.url, a.label);
        remove.type = 'button'; remove.textContent = '×'; remove.title = 'Remove'; remove.onclick = () => { attachments.splice(i, 1); renderAttachments(); };
        item.append(img, remove);
        return item;
      }),
      ...attachedDocs.map((d, i) => {
        const chip = document.createElement('span');
        chip.className = 'chat-file-chip';
        chip.title = d.path || d.name;
        const name = document.createElement('span');
        name.textContent = d.name;
        const remove = document.createElement('button');
        remove.type = 'button'; remove.textContent = '×'; remove.title = 'Remove file';
        remove.onclick = () => { attachedDocs.splice(i, 1); renderAttachments(); };
        chip.append(icon('note'), name, remove);
        return chip;
      }),
    ];
    box.replaceChildren(...nodes);
  }
  async function dataUrlImage(url, label) {
    rememberAiFile(label, { url, label });
    const blob = await (await fetch(url)).blob();
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type === 'image/png' ? 'image/png' : 'image/jpeg', label };
  }
  async function ask(question) {
    if (busy || !question.trim()) return;
    const scope = instructionScope(), requestRevision = revision;
    const current = () => revision === requestRevision && scope === instructionScope();
    busy = true;
    $('chatSend').hidden = true; $('chatStop').hidden = false;
    const pendingAttachments = attachments.splice(0);
    const pendingDocs = attachedDocs.splice(0);
    renderAttachments();
    const sentImages = normalizeMessageImages(pendingAttachments);
    const userDisplay = pendingDocs.length
      ? `${question}${question ? '\n' : ''}${pendingDocs.map(d => `[Attached: ${d.name}]`).join(' ')}`
      : question;
    editable(add('user', userDisplay, '', sentImages), history.length, question, sentImages);
    const waiting = add('assistant', '', 'Thinking');
    const dots = document.createElement('span');
    dots.className = 'typing-dots'; dots.setAttribute('aria-hidden', 'true');
    dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    waiting.prepend(dots);
    try {
      const page = currentPage(), { title, unit } = documentInfo(), sections = unit === 'section';
      const images = [], context = [];
      if (topic) context.push(topic);
      if ($('chatPage').checked) {
        const drawn = await pageCanvas(page, 2200, { liftTape: true });
        if (drawn) {
          images.push(await canvasImage(drawn.canvas, `page-${page + 1}`));
          drawn.canvas.width = drawn.canvas.height = 0;
        }
        context.push(textBlock(page, await pageText(page, { recognize: !!model?.small }), sections ? 12000 : 6000, unit));
      }
      if ($('chatNotes').checked) {
        const block = notesBlock(await notesText().catch(() => ''), model?.small ? 2000 : 20000);
        if (block) context.push(block);
      }
      for (const [i, a] of pendingAttachments.entries()) {
        images.push(await dataUrlImage(a.url, `region-${i + 1}`));
        context.push(`The student attached ${a.label} as the image "region-${i + 1}". Focus on it.`);
      }
      const diskAttached = pendingDocs.filter(d => d.path);
      if (diskAttached.length) {
        context.push(
          `The student attached these files for this request (you can read, compare, expand, or create notes/Markdown/prefabs from them using the notecomplete MCP tools and file read tools):\n` +
          diskAttached.map(d => `- ${d.name} (path: ${d.path})`).join('\n'),
        );
      }
      for (const d of pendingDocs.filter(d => !d.path && d.text)) {
        context.push(`Attached file "${d.name}":\n"""\n${String(d.text).slice(0, 40000)}\n"""`);
      }
      const passage = $('chatSelection').checked && sections ? selectedText() : '';
      if (passage) context.push(`The student selected this passage; focus on it:\n"""\n${passage}\n"""`);
      if ($('chatSelection').checked) {
        const picked = await selectionImage(page);
        if (picked) { images.push(picked.image); context.push(`The student selected a ${picked.kind} on page ${page + 1}; its crop is the image labelled "selection". Focus on it.`); }
      }
      const useNote = $('chatNote').checked && !$('chatNoteLabel').hidden;
      const targetNotePath = useNote ? notePath() : '';
      const totalPages = documentInfo().pages;
      const nearStart = Math.max(1, page);
      const nearEnd = Math.min(totalPages, page + 2);
      const lookupGuidance = targetNotePath
        ? (sections
          ? `Start by focusing on section ${page + 1}. If the answer, definition, or context is not fully there, proactively check nearby sections (sections ${nearStart}–${nearEnd}) first, then search or read the rest of the document, and if still needed consult related files or outside/web knowledge — briefly noting which section or source you used.`
          : `Start by focusing on the content on page ${page + 1}. If the answer, definition, formula, or context is not fully on this page, proactively inspect nearby pages (pages ${nearStart}–${nearEnd}) first, then search or read the rest of the note using the notecomplete MCP tools, and if still needed consult related files or outside/web knowledge — briefly noting which page or source you used.`)
        : (sections
          ? 'Focus on this section first; if something is not in the text, say so briefly and still help using general knowledge when useful.'
          : 'Focus on the content on this page first; if something is not on this page, say so briefly and still help using general knowledge when useful.');
      const transcript = history.slice(model?.small ? -4 : -10).map(m => `${m.role === 'user' ? 'Student' : 'You'}: ${m.content}`).join('\n\n');
      const prompt = [
        sections
          ? `You are a patient tutor helping a student understand their own text document, "${title}" (split into ${totalPages} sections; they are reading section ${page + 1}). Answer in the student's language, clearly and briefly; use short examples or steps when they help. ${lookupGuidance}`
          : `You are a patient tutor helping a student understand their own notes, "${title}" (currently on page ${page + 1} of ${totalPages}). Handwriting, highlights and text under tape are the student's own. Answer in the student's language, clearly and briefly; use short examples or steps when they help. ${lookupGuidance}`,
        useInstructions && notebookInstructions(scope),
        context.join('\n\n'),
        transcript && `Conversation so far:\n${transcript}`,
        `Student: ${question}`,
      ].filter(Boolean).join('\n\n');
      const openNotePath = notePath();
      const beforeStat = openNotePath ? await globalThis.notecompleteFiles?.statLocalNote?.(openNotePath).catch(() => null) : null;
      let streamed = '', timer = 0, rendering = Promise.resolve();
      const show = () => { timer = 0; rendering = rendering.then(() => answer(waiting, streamed)).then(() => waiting.scrollIntoView({ block: 'end' })); };
      if (!current()) throw Error('Document changed. Ask again from the intended document.');
      const { text } = await runAI(ai, { provider: $('chatProvider').value, model: model.value, prompt, images, attachedFiles: diskAttached.map(d => ({ path: d.path, name: d.name })), notePath: targetNotePath, tag: 'chat', label: 'Ask AI', peek: () => streamed }, delta => {
        if (revision !== requestRevision) return;
        if (!streamed) { waiting.querySelector('small')?.remove(); dots.remove(); }
        streamed += delta;
        timer ||= setTimeout(show, 120);
      }, { small: model?.small, vision: model?.vision });
      clearTimeout(timer);
      await rendering;
      if (!current()) return;
      history.push(
        sentImages.length ? { role: 'user', content: question, images: sentImages } : { role: 'user', content: question },
        { role: 'assistant', content: text.trim() },
      );
      saveCurrentConversation();
      waiting.querySelector('small')?.remove();
      dots.remove();
      await answer(waiting, text, { withTableButtons: true });
      if (!current()) return;
      actions(waiting, text.trim());
      follow?.(question, text.trim());
      if (openNotePath && onNoteChanged) {
        const afterStat = await globalThis.notecompleteFiles?.statLocalNote?.(openNotePath).catch(() => null);
        if (afterStat && (!beforeStat || afterStat.mtimeMs > beforeStat.mtimeMs || afterStat.size !== beforeStat.size)) {
          await onNoteChanged(openNotePath);
        }
      }
      return text.trim();
    } catch (error) {
      waiting.replaceChildren(error.message);
      waiting.classList.add('chat-error');
    } finally {
      if (revision === requestRevision) {
        busy = false;
        $('chatSend').hidden = false; $('chatStop').hidden = true;
      }
    }
  }
  $('chatForm').onsubmit = event => {
    event.preventDefault();
    const q = $('chatInput').value.trim() || (attachments.length ? 'Explain this image.' : (attachedDocs.length ? 'Summarize the attached file(s).' : ''));
    if (busy || !q) return;
    $('chatInput').value = '';
    cutAtEdit();
    ask(q);
  };
  if ($('chatAttachFile')) {
    $('chatAttachFile').onclick = async () => {
      const start = revision;
      if (globalThis.notecompleteFiles?.pickAiFiles) {
        const picked = await globalThis.notecompleteFiles.pickAiFiles().catch(() => []);
        if (revision !== start) return;
        for (const f of picked || []) attachFile(f);
        $('chatInput')?.focus();
      } else {
        $('chatFileInput')?.click();
      }
    };
  }
  if ($('chatFileInput')) {
    $('chatFileInput').onchange = async () => {
      const start = revision;
      const files = [...($('chatFileInput').files || [])];
      $('chatFileInput').value = '';
      for (const f of files.slice(0, 12)) {
        if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif)$/i.test(f.name)) {
          const url = await new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result || ''));
            fr.onerror = () => resolve('');
            fr.readAsDataURL(f);
          });
          if (revision !== start) return;
          if (url) attach(url, f.name);
        } else {
          const text = f.size <= 2_000_000 ? await f.text().catch(() => '') : '';
          if (revision !== start) return;
          attachFile({ name: f.name, kind: 'file', text });
        }
      }
      $('chatInput')?.focus();
    };
  }
  $('chatInput').onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('chatForm').requestSubmit(); }
    else if (event.key === 'Escape' && editing) { event.preventDefault(); event.stopPropagation(); stopEditing(true); }
  };
  $('chatPanel').addEventListener('paste', async event => {
    if (!hasClipboardImage(event.clipboardData)) return;
    event.preventDefault();
    const start = revision;
    const images = await clipboardImages(event.clipboardData).catch(() => []);
    if (revision === start) for (const img of images) attach(img.url, img.label);
  });
  $('chatStop').onclick = () => ai?.cancel('chat');
  $('chatNotes').onchange = () => { $('chatNotes').dataset.touched = '1'; };
  $('chatClose').onclick = close;
  const CHAT_HISTORY_KEY = 'notecomplete-ai-conversations-v1';
  const MAX_SAVED_CONVERSATIONS = 40;
  function loadSavedConversations() {
    try {
      const raw = localStorage.getItem(CHAT_HISTORY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(c => c && typeof c.id === 'string' && Array.isArray(c.messages) && c.messages.length) : [];
    } catch { return []; }
  }
  function writeSavedConversations(list) {
    try { localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(list.slice(0, MAX_SAVED_CONVERSATIONS))); } catch {}
  }
  function compactMessagesForStorage(msgs) {
    return msgs.map(m => {
      const out = { role: m.role, content: String(m.content || '') };
      if (Array.isArray(m.images) && m.images.length) {
        const small = m.images.filter(u => typeof u === 'string' && u.length <= 32768);
        if (small.length) out.images = small;
      }
      return out;
    });
  }
  function saveCurrentConversation() {
    if (!history.length || !conversation) return;
    const firstUser = history.find(m => m.role === 'user')?.content || '';
    const title = String(chatTitle || firstUser || 'Conversation').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Conversation';
    const docLabel = typeof notePath === 'function' ? String(notePath() || '').split(/[\\/]/).pop() || '' : '';
    const list = loadSavedConversations().filter(c => c.id !== conversation);
    list.unshift({
      id: conversation,
      title,
      doc: docLabel,
      updatedAt: Date.now(),
      messages: compactMessagesForStorage(history),
    });
    writeSavedConversations(list);
    if ($('chatHistoryPanel') && !$('chatHistoryPanel').hidden) renderHistoryPanel();
  }
  async function deleteSavedConversation(id, fromScratch = false) {
    const list = loadSavedConversations().filter(c => c.id !== id);
    writeSavedConversations(list);
    if (fromScratch && typeof scratchRemove === 'function') {
      await scratchRemove(id).catch(() => {});
    }
    await renderHistoryPanel();
  }
  function formatHistoryTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      const now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      return sameDay
        ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch { return ''; }
  }
  function closeHistoryPanel() {
    const p = $('chatHistoryPanel');
    const b = $('chatHistory');
    if (p) p.hidden = true;
    if (b) b.setAttribute('aria-expanded', 'false');
  }
  async function loadMergedHistory() {
    const localList = loadSavedConversations();
    const scratchRaw = typeof scratchList === 'function' ? await scratchList().catch(() => []) : [];
    const byId = new Map();
    for (const s of (Array.isArray(scratchRaw) ? scratchRaw : [])) {
      if (!s || !s.id) continue;
      const msgs = normalizeThreadMessages(s.messages, s.text);
      if (!msgs.length) continue;
      byId.set(s.id, {
        id: s.id,
        title: String(s.title || msgs.find(m => m.role === 'user')?.content || 'Scratchpad').replace(/\s+/g, ' ').trim().slice(0, 90),
        doc: '',
        updatedAt: Number(s.at || 0),
        messages: msgs,
        text: s.text || '',
        fromScratch: true,
      });
    }
    for (const c of localList) {
      if (byId.has(c.id)) {
        const existing = byId.get(c.id);
        if ((c.updatedAt || 0) > (existing.updatedAt || 0)) existing.updatedAt = c.updatedAt;
        if (!existing.doc && c.doc) existing.doc = c.doc;
      } else {
        byId.set(c.id, { ...c, fromScratch: false });
      }
    }
    return [...byId.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  async function renderHistoryPanel() {
    const panel = $('chatHistoryPanel');
    if (!panel) return;
    const list = await loadMergedHistory();
    panel.replaceChildren();
    const head = document.createElement('div');
    head.className = 'chat-history-head';
    const heading = document.createElement('span');
    heading.textContent = list.length ? `Previous conversations (${list.length})` : 'Previous conversations';
    head.append(heading);
    if (loadSavedConversations().length) {
      const clearAll = document.createElement('button');
      clearAll.type = 'button';
      clearAll.className = 'chat-history-clear-all';
      clearAll.textContent = 'Clear recent';
      clearAll.onclick = () => { writeSavedConversations([]); void renderHistoryPanel(); };
      head.append(clearAll);
    }
    panel.append(head);
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-history-empty';
      empty.textContent = 'No saved conversations yet.';
      panel.append(empty);
      return;
    }
    const ul = document.createElement('ul');
    ul.className = 'chat-history-list';
    for (const item of list) {
      const li = document.createElement('li');
      li.className = 'chat-history-item' + (item.id === conversation ? ' is-current' : '');
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'chat-history-open';
      const titleRow = document.createElement('span');
      titleRow.className = 'chat-history-title-row';
      const titleEl = document.createElement('span');
      titleEl.className = 'chat-history-title';
      titleEl.textContent = item.title;
      titleRow.append(titleEl);
      if (item.fromScratch) {
        const badge = document.createElement('span');
        badge.className = 'chat-history-badge';
        badge.textContent = 'Scratchpad';
        titleRow.append(badge);
      }
      const metaEl = document.createElement('span');
      metaEl.className = 'chat-history-meta';
      const turns = Math.max(1, Math.ceil((item.messages?.length || 0) / 2));
      metaEl.textContent = [formatHistoryTime(item.updatedAt), `${turns} ${turns === 1 ? 'turn' : 'turns'}`, item.doc].filter(Boolean).join(' · ');
      openBtn.append(titleRow, metaEl);
      openBtn.onclick = () => {
        closeHistoryPanel();
        void openThread({ id: item.id, title: item.title, messages: item.messages, text: item.text || '' });
      };
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chat-history-del';
      delBtn.title = item.fromScratch ? 'Delete from scratchpad & history' : 'Delete conversation';
      delBtn.setAttribute('aria-label', `Delete conversation ${item.title}`);
      delBtn.textContent = '×';
      delBtn.onclick = (e) => { e.stopPropagation(); void deleteSavedConversation(item.id, item.fromScratch); };
      li.append(openBtn, delBtn);
      ul.append(li);
    }
    panel.append(ul);
  }
  if ($('chatHistory')) {
    $('chatHistory').onclick = async () => {
      const panel = $('chatHistoryPanel');
      if (!panel) return;
      const willOpen = panel.hidden;
      if (willOpen) {
        saveCurrentConversation();
        await renderHistoryPanel();
      }
      panel.hidden = !willOpen;
      $('chatHistory').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    };
  }
  function resetDocument() {
    saveCurrentConversation();
    closeHistoryPanel();
    revision++;
    if (busy) ai?.cancel?.('chat');
    busy = false;
    useInstructions = true;
    $('chatSend').hidden = false;
    $('chatStop').hidden = true;
    stopEditing(true);
    history = [];
    topic = '';
    conversation = newId();
    chatTitle = '';
    follow = null;
    attachedDocs = [];
    renderAttachments();
    $('chatMessages').replaceChildren();
    setHeading('');
  }
  $('chatClear').onclick = () => { resetDocument(); open(); };
  $('chatProvider').onchange = () => {
    $('chatNoteLabel').hidden = !notePath();
    try { localStorage.setItem('notecomplete-ai-provider', $('chatProvider').value); } catch {   }
    model.load($('chatProvider').value);
  };
  async function openThread({ useInstructions: allowed = true, id = null, title = '', messages = [], text = '', big = false } = {}) {
    resetDocument();
    useInstructions = allowed;
    const normalized = normalizeThreadMessages(messages, text);
    const firstUser = normalized.find(m => m.role === 'user')?.content || '';
    const resolvedTitle = String(title || firstUser || 'Ask AI').replace(/\s+/g, ' ').trim() || 'Ask AI';
    stopEditing();
    history = normalized;
    conversation = id || newId();
    chatTitle = resolvedTitle;
    topic = '';
    follow = null;
    attachments = [];
    renderAttachments();

    const list = $('chatMessages');
    list?.replaceChildren?.();
    const renders = [];
    for (const [i, m] of normalized.entries()) {
      const { item, rendered } = bubble(m.role, m.content, '', m.images);
      if (m.role === 'user') editable(item, i, m.content, m.images);
      if (m.role === 'assistant') {
        const done = (rendered || Promise.resolve()).then(() => {
          attachTablePasteButtons(item.querySelector('.chat-body'));
          actions(item, m.content, normalized.slice(0, i + 1));
        });
        renders.push(done);
      }
    }
    setHeading(title || firstUser || '');

    const w = win || windowOf($('chatPanel'));
    if (big) w?.setLarge?.(true);
    else w?.setLarge?.(false);

    if (ai) {
      await open();
    } else if ($('chatPanel')) {
      $('chatPanel').hidden = false;
      if ($('chatPageLabel')) $('chatPageLabel').textContent = sectioned() ? 'This part' : 'This page';
      if ($('chatPage')?.parentElement) $('chatPage').parentElement.title = sectioned() ? 'The part of the document you are reading' : '';
      if ($('chatInput')) $('chatInput').placeholder = sectioned() ? 'Ask about what you are reading, or select a passage first' : 'Ask about this page, or select something first with Select';
    }

    if (big) w?.openLarge?.();
    await Promise.all(renders);
    list?.lastElementChild?.scrollIntoView?.({ block: 'end' });
    $('chatInput')?.focus?.();
  }
  return {
    attach,
    resetDocument,
    openThread,
    async continueThread({ title, about, messages = [], image = null, label = 'the part of the notes it is about', extraImages = [], useNote = false, question, onAnswer = null }) {
      resetDocument();
      const start = revision;
      await open();
      if (revision !== start) return;
      history = messages.slice(-10);
      topic = about;
      conversation = newId(); chatTitle = title; follow = onAnswer;
      $('chatMessages').replaceChildren();
      const from = add('user', title);
      from.classList.add('chat-from');
      stopEditing();
      for (const [i, m] of history.entries()) {
        const item = add(m.role, m.content, '', m.images);
        if (m.role === 'user') editable(item, i, m.content, m.images);
      }
      if (image) attach(image, label);
      for (const a of extraImages) if (a?.url) attach(a.url, a.label || 'a pasted image from the clipboard');
      $('chatSelection').checked = false;
      $('chatPage').checked = false;
      $('chatNote').checked = !!useNote;
      return ask(question);
    },
    async askAbout({ question, image, label = 'a region of the notes' }) {
      const start = revision;
      await open();
      if (revision !== start) return;
      follow = null;
      if (image) attach(image, label);
      $('chatSelection').checked = false;
      return ask(question);
    },
    open, close, toggle: () => ($('chatPanel').hidden ? open() : close()), get visible() { return !$('chatPanel').hidden; } };
}
