import { recognizeRegion } from './zh-picture.js';
import { annotate, noteChinese, rubyChars, rubySettings, toneOf } from './ruby.js';
import { zhSettings } from './settings.js';
import { actionIcon } from './controls.js';
import { HAN } from './vocab.js';

export function chineseLines(text) {
  return text.split(/\r?\n/).map(line => line.replace(/\s+/gu, ''))
    .filter(line => HAN.test(line)).join('\n');
}

// Only rasterize the selected PDF rectangle. Keep note ink, view zoom and display
// quality out of the OCR pass, and leave the reader's render cache untouched.
export async function pdfCrop(backgrounds, bg, place, [x, y, w, h]) {
  const pdf = await backgrounds.document(bg.resource_id);
  const page = await pdf.getPage(bg.page_index + 1);
  const original = page.getViewport({ scale: 1 });
  const scale = Math.min(300 / 72 * original.width / place.width, 4000 / Math.max(w, h));
  const pad = 24;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale) + pad * 2;
  canvas.height = Math.ceil(h * scale) + pad * 2;
  const ctx = canvas.getContext('2d');
  const viewport = page.getViewport({ scale: scale * place.width / original.width });
  const transform = [1, 0, 0, scale * place.height / viewport.height,
    pad + (place.x - x) * scale, pad + (place.y - y) * scale];
  await page.render({ canvasContext: ctx, viewport, transform }).promise;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, pad);
  ctx.fillRect(0, canvas.height - pad, canvas.width, pad);
  ctx.fillRect(0, 0, pad, canvas.height);
  ctx.fillRect(canvas.width - pad, 0, pad, canvas.height);
  return canvas;
}

export async function readHighlight(backgrounds, bg, place, rect, alive) {
  const script = noteChinese().script || zhSettings().script;
  const text = await recognizeRegion(() => pdfCrop(backgrounds, bg, place, rect), script, '6', alive);
  return chineseLines(text);
}

export function pickChinese(root, host) {
  root.dataset.noZhBar = '';
  const message = document.createElement('span'), grid = document.createElement('div');
  message.setAttribute('role', 'status');
  grid.className = 'zh-pick-grid';
  const actions = document.createElement('div');
  actions.className = 'zh-pick-actions';
  const input = document.createElement('textarea');
  input.setAttribute('aria-label', 'Correct recognized Chinese');
  input.rows = 2;
  input.hidden = true;
  root.append(message, grid, input, actions);
  function button(name, label, run) {
    const b = document.createElement('button');
    actionIcon(b, name, label);
    b.onclick = run;
    actions.append(b);
    return b;
  }
  let chars = [], start = -1, end = -1, version = 0, timer;
  const selected = () => start < 0 ? chars : chars.slice(Math.min(start, end), Math.max(start, end) + 1);
  function select(a, b) {
    start = a;
    end = b;
    chars.forEach(({ node }, i) => node.setAttribute('aria-pressed', String(i >= Math.min(a,b) && i <= Math.max(a,b))));
  }
  function question() {
    if (start < 0) return input.value.trim();
    const picked = selected();
    const lines = chineseLines(input.value).split('\n');
    return lines.slice(picked[0].line, picked.at(-1).line + 1).join('\n');
  }
  function choose(i, extend) {
    select(extend && start >= 0 ? start : i, i);
    host.show(selected().map(c => c.char).join(''), chars[i].node, question());
  }
  grid.oncontextmenu = e => {
    const node = e.target.closest('[data-index]');
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    if (node.getAttribute('aria-pressed') !== 'true') select(+node.dataset.index, +node.dataset.index);
    host.show(selected().map(c => c.char).join(''), node, question());
  };
  let drag = null;
  grid.onpointerdown = e => {
    const hit = e.target.closest('[data-index]');
    if (!hit || e.button !== 0 || drag) return;
    drag = { id: e.pointerId, first: e.shiftKey && start >= 0 ? start : +hit.dataset.index };
    grid.setPointerCapture(e.pointerId);
    select(drag.first, +hit.dataset.index);
  };
  grid.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-index]');
    if (hit && grid.contains(hit) && end !== +hit.dataset.index) select(drag.first, +hit.dataset.index);
  };
  grid.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    if (chars[end]) choose(end, true);
  };
  grid.onlostpointercapture = () => { drag = null; };
  const value = () => start < 0 ? input.value.trim() : selected().map(c => c.char).join('');
  const translate = button('translate', 'Translate', () => host.translate(value()));
  const answer = button('chat', 'Cómo responder', () => host.answer(question()));
  const all = button('select', 'Use all recognized text', () => select(-1, -1));
  const add = button('text', 'Add pinyin', () => {
    const picked = selected();
    const lines = [];
    for (const c of picked) {
      if (lines.at(-1)?.line !== c.line) lines.push({ line: c.line, words: [] });
      lines.at(-1).words.push(c.pinyin || c.char);
    }
    host.add(lines.map(l => l.words.join(' ')).join('\n'));
  });
  const copy = button('copy', 'Copy', async () => {
    try {
      await navigator.clipboard.writeText(value());
      message.textContent = 'Copied Chinese text';
    } catch { message.textContent = 'Clipboard unavailable. Use Edit to copy.'; }
  });
  const edit = button('draw', 'Edit', () => {
    input.hidden = !input.hidden;
    actionIcon(edit, input.hidden ? 'draw' : 'check', input.hidden ? 'Edit' : 'Done');
    if (!input.hidden) input.focus();
  });
  const retry = button('restart', 'Scan again', scan);
  button('hanBrush', 'Draw a character', host.draw);
  button('table', 'Compose from radicals', host.compose);
  if (host.whole) button('close', 'Close', host.close);
  async function render() {
    if (!host.alive()) return;
    const mine = ++version;
    const text = chineseLines(input.value);
    host.detected(text);
    chars = [];
    start = end = -1;
    grid.replaceChildren();
    answer.disabled = all.disabled = translate.disabled = copy.disabled = !text;
    add.disabled = true;
    message.textContent = text ? 'Tap a character or drag across a phrase' : 'No Chinese found. Try a tighter grab or edit the text.';
    let index = 0, line = 0;
    for (const char of text) {
      if (char === '\n') { grid.append(document.createElement('br')); line++; }
      else if (HAN.test(char)) {
        const node = document.createElement('button'), label = document.createElement('small');
        node.type = 'button';
        node.dataset.index = chars.length;
        node.setAttribute('aria-pressed', 'false');
        node.append(label, char);
        node.onclick = e => { if (!e.detail) choose(+node.dataset.index, e.shiftKey); };
        grid.append(node);
        chars.push({ node, label, char, index, line });
      }
      index += char.length;
    }
    if (!text) return;
    const readings = rubyChars(text, await annotate(text));
    if (!host.alive() || version !== mine) return;
    const byIndex = new Map(readings.map(c => [c.index, c.pinyin]));
    const colours = rubySettings().toneColours;
    for (const c of chars) {
      c.label.textContent = c.pinyin = byIndex.get(c.index) || '';
      if (colours && c.pinyin) c.label.className = 'zh-t' + toneOf(c.pinyin);
    }
    add.disabled = !readings.length;
    if (!readings.length) message.textContent = 'Pinyin unavailable. Tap a character for Chinese tools.';
  }
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(render, 160); };
  let sparse = !!host.whole;
  async function scan() {
    retry.disabled = input.disabled = edit.disabled = true;
    message.textContent = 'Recognizing Chinese…';
    const script = noteChinese().script || zhSettings().script;
    try {
      const result = await recognizeRegion(host.capture, script, sparse ? '11' : '6', host.alive);
      if (!host.alive()) return;
      sparse = !sparse;
      input.value = chineseLines(result);
      void render();
    } catch (error) {
      message.textContent = 'Chinese OCR unavailable. Check the language download or use Edit.';
      console.warn('Chinese OCR', error);
    } finally { retry.disabled = input.disabled = edit.disabled = false; }
  }
  add.disabled = answer.disabled = all.disabled = translate.disabled = copy.disabled = true;
  if (host.text) { input.value = chineseLines(host.text); render(); }
  else scan();
}
