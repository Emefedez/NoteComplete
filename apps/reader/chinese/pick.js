import { recognizeRegion } from './zh-picture.js';
import { annotate, noteChinese, rubyChars, rubySettings, toneOf } from './ruby.js';
import { zhSettings } from './settings.js';
import { actionIcon } from './controls.js';
import { HAN } from './vocab.js';
import {
  parseGrabbedChinese,
  resolvePinyinToHanzi,
  formatStyledCopy,
} from './pinyin-grab.js';

export function chineseLines(result) {
  const text = typeof result === 'string' ? result : String(result?.text ?? '');
  return text.split(/\r?\n/).map(line => line.replace(/\s+/gu, ''))
    .filter(line => HAN.test(line)).join('\n');
}

export function analyzeGrabResult(result) {
  return parseGrabbedChinese(result);
}

export async function copyStyledToClipboard(
  han,
  pinyin,
  format = 'han',
  clipboard = globalThis.navigator?.clipboard,
) {
  if (!clipboard) throw new Error('Clipboard unavailable');
  if (format === 'ruby') {
    const plain = formatStyledCopy(han, pinyin, 'bracket');
    const html = formatStyledCopy(han, pinyin, 'html');
    if (typeof globalThis.ClipboardItem === 'function' && typeof clipboard.write === 'function') {
      try {
        await clipboard.write([
          new globalThis.ClipboardItem({
            'text/plain': new Blob([plain], { type: 'text/plain' }),
            'text/html': new Blob([html], { type: 'text/html' }),
          }),
        ]);
        return { plain, html, rich: true };
      } catch {
        // Fall through to plain-text write when rich clipboard is restricted.
      }
    }
    await clipboard.writeText(plain);
    return { plain, html, rich: false };
  }
  const plain = formatStyledCopy(han, pinyin, format);
  await clipboard.writeText(plain);
  return { plain, html: '', rich: false };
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
  const result = await recognizeRegion(() => pdfCrop(backgrounds, bg, place, rect), script, '6', alive);
  return chineseLines(result) || analyzeGrabResult(result).pinyinText;
}

async function defaultCandidates(query, opts) {
  const { chinese } = await import('./client.js');
  return chinese().candidates(query, opts);
}

function pairReadingsFor(hanText, pairs) {
  if (!pairs?.length || !hanText) return null;
  const map = new Map();
  const lines = hanText.split('\n');
  let offset = 0;
  for (const line of lines) {
    const pair = pairs.find((p) => p.han === line);
    if (pair?.pinyin) {
      const hanIndices = [];
      let pos = offset;
      for (const ch of line) {
        if (HAN.test(ch)) hanIndices.push(pos);
        pos += ch.length;
      }
      const syls = pair.pinyin.trim().split(/\s+/).filter(Boolean);
      if (hanIndices.length && syls.length === hanIndices.length) {
        hanIndices.forEach((idx, k) => map.set(idx, syls[k]));
      }
    }
    offset += line.length + 1;
  }
  return map.size ? map : null;
}

export function pickChinese(root, host) {
  root.dataset.noZhBar = '';
  const message = document.createElement('span');
  message.setAttribute('role', 'status');
  const pinyinBar = document.createElement('div');
  pinyinBar.className = 'zh-pick-pinyin';
  pinyinBar.hidden = true;
  const pinyinTextEl = document.createElement('span');
  pinyinTextEl.className = 'zh-pick-pinyin-text';
  const candRow = document.createElement('div');
  candRow.className = 'zh-pick-candidates';
  pinyinBar.append(pinyinTextEl, candRow);

  const grid = document.createElement('div');
  grid.className = 'zh-pick-grid';
  const actions = document.createElement('div');
  actions.className = 'zh-pick-actions';
  const input = document.createElement('textarea');
  input.setAttribute('aria-label', 'Correct recognized Chinese');
  input.rows = 2;
  input.hidden = true;
  root.append(message, pinyinBar, grid, input, actions);

  function button(name, label, run) {
    const b = document.createElement('button');
    actionIcon(b, name, label);
    b.onclick = run;
    actions.append(b);
    return b;
  }

  let chars = [], start = -1, end = -1, version = 0, timer;
  let activeHan = '', activePinyin = '', currentAnalysis = { mode: 'none', hanLines: [], pinyinLines: [], pairs: [], hanText: '', pinyinText: '' };

  const selected = () => start < 0 ? chars : chars.slice(Math.min(start, end), Math.max(start, end) + 1);
  function select(a, b) {
    start = a;
    end = b;
    chars.forEach(({ node }, i) => node.setAttribute('aria-pressed', String(i >= Math.min(a, b) && i <= Math.max(a, b))));
  }
  function question() {
    if (start < 0) return activeHan || input.value.trim();
    const picked = selected();
    const lines = (activeHan || chineseLines(input.value)).split('\n');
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

  const value = () => start < 0 ? (activeHan || input.value.trim()) : selected().map(c => c.char).join('');
  const selectedPinyin = () => {
    const picked = selected();
    if (!picked.length) return activePinyin;
    const lines = [];
    for (const c of picked) {
      if (lines.at(-1)?.line !== c.line) lines.push({ line: c.line, words: [] });
      lines.at(-1).words.push(c.pinyin || '');
    }
    const joined = lines.map(l => l.words.filter(Boolean).join(' ')).filter(Boolean).join('\n');
    return joined || activePinyin;
  };

  const translate = button('translate', 'Translate', () => host.translate(value()));
  const answer = button('chat', 'Cómo responder', () => host.answer(question()));
  const all = button('select', 'Use all recognized text', () => select(-1, -1));
  const add = button('text', 'Add pinyin', () => {
    const picked = selected();
    if (!picked.length && activePinyin) {
      host.add(activePinyin);
      return;
    }
    const lines = [];
    for (const c of picked) {
      if (lines.at(-1)?.line !== c.line) lines.push({ line: c.line, words: [] });
      lines.at(-1).words.push(c.pinyin || c.char);
    }
    host.add(lines.map(l => l.words.join(' ')).join('\n'));
  });
  const copy = button('copy', 'Copy', async () => {
    try {
      const han = value();
      await copyStyledToClipboard(han, selectedPinyin(), han ? 'han' : 'pinyin');
      message.textContent = han ? 'Copied Chinese text' : 'Copied Pinyin';
    } catch { message.textContent = 'Clipboard unavailable. Use Edit to copy.'; }
  });
  const copyRuby = button('cards', 'Copy Ruby (Hanzi + Pinyin)', async () => {
    try {
      await copyStyledToClipboard(value(), selectedPinyin(), 'ruby');
      message.textContent = 'Copied Hanzi with Pinyin ruby';
    } catch { message.textContent = 'Clipboard unavailable. Use Edit to copy.'; }
  });
  const copyPinyin = button('note', 'Copy Pinyin', async () => {
    try {
      await copyStyledToClipboard(value(), selectedPinyin(), 'pinyin');
      message.textContent = 'Copied Pinyin';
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

  function renderCandidatePills(alternatives, selectedText, onPick) {
    candRow.replaceChildren();
    if (!alternatives.length) return;
    for (const alt of alternatives) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'zh-pick-cand';
      pill.dataset.hanzi = alt.text;
      pill.setAttribute('aria-pressed', String(alt.text === selectedText));
      pill.textContent = alt.text;
      if (alt.gloss) pill.title = `${alt.pinyin ? `${alt.pinyin} — ` : ''}${alt.gloss}`;
      pill.onclick = () => {
        for (const el of candRow.querySelectorAll('.zh-pick-cand')) {
          el.setAttribute('aria-pressed', String(el === pill));
        }
        onPick(alt);
      };
      candRow.append(pill);
    }
  }

  async function renderGrid(text, mine, { overrideMap = null, statusText = '' } = {}) {
    activeHan = text;
    host.detected(text || activePinyin);
    chars = [];
    start = end = -1;
    grid.replaceChildren();
    const hasAny = !!(text || activePinyin);
    answer.disabled = all.disabled = translate.disabled = !text;
    copy.disabled = !hasAny;
    copyRuby.disabled = !(text && (activePinyin || true));
    copyPinyin.disabled = !hasAny;
    add.disabled = !activePinyin;
    if (!text) {
      copyRuby.disabled = true;
      message.textContent = statusText || 'No Chinese found. Try a tighter grab or edit the text.';
      return;
    }
    message.textContent = statusText || 'Tap a character or drag across a phrase';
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
        chars.push({ node, label, char, index, line, pinyin: '' });
      }
      index += char.length;
    }
    const readings = rubyChars(text, await annotate(text));
    if (!host.alive() || version !== mine) return;
    const byIndex = new Map(readings.map(c => [c.index, c.pinyin]));
    if (overrideMap) {
      for (const [idx, py] of overrideMap) byIndex.set(idx, py);
    }
    const colours = rubySettings().toneColours;
    let hasReadings = false;
    for (const c of chars) {
      c.label.textContent = c.pinyin = byIndex.get(c.index) || '';
      if (c.pinyin) {
        hasReadings = true;
        if (colours) c.label.className = 'zh-t' + toneOf(c.pinyin);
      }
    }
    add.disabled = !(hasReadings || activePinyin);
    copyRuby.disabled = !(text && (hasReadings || activePinyin));
    copyPinyin.disabled = !(hasReadings || activePinyin);
    if (!hasReadings && !activePinyin) {
      message.textContent = 'Pinyin unavailable. Tap a character for Chinese tools.';
    }
  }

  async function render(rawSource = null) {
    if (!host.alive()) return;
    const mine = ++version;
    const analysis = analyzeGrabResult(rawSource ?? input.value);
    currentAnalysis = analysis;
    activePinyin = analysis.pinyinText;

    if (analysis.mode === 'han' || analysis.mode === 'none') {
      pinyinBar.hidden = true;
      candRow.replaceChildren();
      await renderGrid(analysis.hanText, mine);
      return;
    }

    const script = noteChinese().script || zhSettings().script;
    const candidatesFn = host.candidates || defaultCandidates;

    if (analysis.mode === 'pinyin') {
      pinyinBar.hidden = false;
      pinyinTextEl.textContent = `Pinyin: ${analysis.pinyinText}`;
      candRow.replaceChildren();
      message.textContent = 'Pinyin detected — resolving Hanzi…';
      activeHan = '';
      copy.disabled = copyPinyin.disabled = add.disabled = false;
      copyRuby.disabled = answer.disabled = all.disabled = translate.disabled = true;

      let resolved = { best: '', alternatives: [], query: '' };
      try {
        resolved = await resolvePinyinToHanzi(analysis.pinyinText, candidatesFn, { script, limit: 8 });
      } catch {
        resolved = { best: '', alternatives: [], query: '' };
      }
      if (!host.alive() || version !== mine) return;

      if (resolved.best) {
        const pairOverride = pairReadingsFor(resolved.best, [{ han: resolved.best, pinyin: analysis.pinyinText }]);
        renderCandidatePills(resolved.alternatives, resolved.best, (alt) => {
          const clickVersion = ++version;
          const altOverride = pairReadingsFor(alt.text, [{ han: alt.text, pinyin: alt.pinyin || analysis.pinyinText }]);
          void renderGrid(alt.text, clickVersion, {
            overrideMap: altOverride,
            statusText: 'Pinyin detected — tap a character or switch Hanzi candidate',
          });
        });
        await renderGrid(resolved.best, mine, {
          overrideMap: pairOverride,
          statusText: 'Pinyin detected — tap a character or switch Hanzi candidate',
        });
      } else {
        await renderGrid('', mine, {
          statusText: 'Pinyin detected. No Hanzi match found — use Edit to adjust.',
        });
      }
      return;
    }

    // mode === 'paired': both Hanzi and Pinyin detected
    pinyinBar.hidden = false;
    pinyinTextEl.textContent = `Pinyin: ${analysis.pinyinText}`;
    candRow.replaceChildren();
    const overrideMap = pairReadingsFor(analysis.hanText, analysis.pairs);
    await renderGrid(analysis.hanText, mine, {
      overrideMap,
      statusText: 'Hanzi + Pinyin detected — tap a character or drag across a phrase',
    });

    // Offer Pinyin-resolved candidates as one-click corrections if they differ from OCR Hanzi.
    try {
      const resolved = await resolvePinyinToHanzi(analysis.pinyinText, candidatesFn, { script, limit: 6 });
      if (!host.alive() || version !== mine) return;
      const extras = resolved.alternatives.filter((a) => a.text && a.text !== analysis.hanText);
      if (extras.length) {
        const allOptions = [
          { text: analysis.hanText, pinyin: analysis.pinyinText, gloss: 'OCR' },
          ...extras,
        ];
        renderCandidatePills(allOptions, analysis.hanText, (alt) => {
          const clickVersion = ++version;
          const altOverride = pairReadingsFor(alt.text, [{ han: alt.text, pinyin: alt.pinyin || analysis.pinyinText }]);
          void renderGrid(alt.text, clickVersion, {
            overrideMap: altOverride,
            statusText: 'Hanzi + Pinyin detected — tap a character or switch candidate',
          });
        });
      }
    } catch {
      // Ignore candidate lookup failures in paired mode; OCR Hanzi is already rendered.
    }
  }

  input.oninput = () => { clearTimeout(timer); timer = setTimeout(() => void render(), 160); };
  let sparse = !!host.whole;
  async function scan() {
    retry.disabled = input.disabled = edit.disabled = true;
    message.textContent = 'Recognizing Chinese…';
    const script = noteChinese().script || zhSettings().script;
    try {
      const result = await recognizeRegion(host.capture, script, sparse ? '11' : '6', host.alive);
      if (!host.alive()) return;
      sparse = !sparse;
      const analysis = analyzeGrabResult(result);
      input.value = analysis.mode === 'han'
        ? analysis.hanText
        : analysis.mode === 'pinyin'
          ? analysis.pinyinText
          : analysis.mode === 'paired'
            ? analysis.pairs.map((p) => `${p.han} (${p.pinyin})`).join('\n') || `${analysis.pinyinText}\n${analysis.hanText}`
            : chineseLines(result);
      void render(result);
    } catch (error) {
      message.textContent = 'Chinese OCR unavailable. Check the language download or use Edit.';
      console.warn('Chinese OCR', error);
    } finally { retry.disabled = input.disabled = edit.disabled = false; }
  }

  add.disabled = answer.disabled = all.disabled = translate.disabled = copy.disabled = copyRuby.disabled = copyPinyin.disabled = true;
  if (host.text) {
    const initial = analyzeGrabResult(host.text);
    input.value = initial.mode === 'han'
      ? initial.hanText
      : initial.mode === 'pinyin'
        ? initial.pinyinText
        : typeof host.text === 'string'
          ? host.text
          : String(host.text?.text ?? '');
    void render(host.text);
  } else {
    scan();
  }
}
