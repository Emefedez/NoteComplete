import { names, radicalSearch } from "./radical-names.js";
import { annotate, rubyChars, rubySettings, toneOf } from "./ruby.js";
import { ensureChineseFont } from "./fonts.js";
import { actionIcon } from './controls.js';
import { decodeChars } from './engine.js';
import { HAN } from './vocab.js';
import { floatingWindow, trayDrop } from '../floating.js';
import { icon } from '../icons.js';

const forms = new Map([...('亻氵扌忄讠纟钅饣礻衤犭灬艹辶刂阝氺⺮罒王月')].map((c,i) =>
  [c, [...'人水手心言糸金食示衣犬火艸辵刀阜水竹网玉肉'][i]]));
const canonical = c => forms.get(c) || c;
const radicals = Array.from({length:214}, (_, i) => String.fromCodePoint(0x2f00+i).normalize('NFKC'));

function parseReadings(raw) {
  const seen = new Set(), out = [];
  for (const part of String(raw || '').split(/\s+/)) {
    const pinyin = part.split(':')[0]?.trim();
    if (!pinyin || seen.has(pinyin)) continue;
    seen.add(pinyin);
    out.push(pinyin);
    if (out.length >= 3) break;
  }
  return out;
}

export function formatCharHover(char, info) {
  if (!info) return '';
  const pinyin = Array.isArray(info.readings) ? info.readings.join(' / ') : String(info.pinyin || '');
  const def = String(info.definition || '').trim();
  const parts = [pinyin, def].filter(Boolean);
  return parts.length ? `${char} · ${parts.join(' — ')}` : '';
}

export function componentIndex(pack) {
  const entries = [];
  for (let i = 0; i < pack.cps.length; i++) {
    const char = String.fromCodePoint(pack.cps[i]);
    const radical = radicals[parseInt(pack.fields.radical.get(i))-1];
    const parts = [...pack.fields.decomposition.get(i)].filter(c => HAN.test(c));
    const readings = parseReadings(pack.fields.readings?.get(i));
    const definition = String(pack.fields.definition?.get(i) || '').trim();
    if (parts.length || radical) entries.push({char, radical, parts, strokes: pack.strokes[i], readings, definition});
  }
  return entries;
}

export function compose(entries, query) {
  const chosen = [...query].filter(c => HAN.test(c));
  if (!chosen.length) return [];
  const found = [];
  for (const {char, radical, parts, strokes} of entries) {
    if (chosen.length > parts.length && chosen.length > 1) continue;
    const remaining = parts.slice();
    let cost = 0;
    for (const c of chosen) {
      let i = remaining.indexOf(c);
      if (i < 0) {
        i = remaining.findIndex(p => canonical(p) === canonical(c));
        cost += 2;
      }
      if (i < 0) {
        if (chosen.length === 1 && radical === canonical(c)) cost += 4;
        else cost = Infinity;
        break;
      }
      if (i) cost++;
      remaining.splice(i, 1);
    }
    if (Number.isFinite(cost)) found.push({char, score: cost + remaining.length * 3, strokes});
  }
  return found.sort((a,b) => a.score-b.score || a.strokes-b.strokes).map(x => x.char);
}

export async function composeCharacter({ lookup, insert, find, onClose }) {
  ensureChineseFont();
  const dialog = document.createElement('dialog');
  dialog.className = 'ocr-dialog zh-components float-dialog floating';
  dialog.dataset.window = '';
  dialog.setAttribute('aria-label', 'Compose Chinese words');
  dialog.dataset.noZhBar = '';
  dialog.innerHTML = `<div class="float-head"><h2>Compose Chinese words</h2><button type="button" class="icon-button zh-float-close" aria-label="Close" title="Close"></button></div>
    <div class="zh-part-row">
      <input type="text" aria-label="Chinese term" placeholder="Build a word or phrase" autocomplete="off">
      <button title="Draw a character">Draw</button>
    </div>
    <div class="muted zh-term-reading"></div>
    <div class="zh-part-row">
      <input type="text" aria-label="Character parts" placeholder="女 + 子 → 好" autocomplete="off">
      <button>Undo</button><button>Clear</button><button>Draw a part</button>
    </div>
    <p role="status">Loading components…</p>
    <div class="zh-pick-actions" aria-label="Matching characters"></div>
    <div class="muted zh-match-info" aria-live="polite"></div>
    <input type="search" aria-label="Search radicals in Spanish or English" placeholder="Buscar radical · water, agua, 氵" autocomplete="off">
    <div class="zh-part-grid" aria-label="Radicals"></div>
    <div class="ocr-actions"><button>Close</button><span class="spacer"></span><button>Copy</button><button>Find in note</button><button>Look up</button><button class="primary">Insert</button></div>`;
  const head = dialog.querySelector('.float-head');
  const floatClose = head.querySelector('.zh-float-close');
  floatClose.append(icon('close'));
  floatClose.onclick = () => dialog.close();
  const [term, field, search] = dialog.querySelectorAll('input');
  const message = dialog.querySelector('[role=status]'), reading = dialog.querySelector('.zh-term-reading');
  const results = dialog.querySelector('.zh-pick-actions'), matchInfo = dialog.querySelector('.zh-match-info'), choices = dialog.querySelector('.zh-part-grid');
  const [drawChar, undo, clear, draw, close, copy, locate, dictionary, commit] = [...dialog.querySelectorAll('button')].filter((b) => !head.contains(b));
  document.body.append(dialog);
  floatingWindow(dialog, { key: 'notecomplete-zh-compose-window', head, close: floatClose, label: 'Compose Chinese', compact: { cls: 'minimized' }, minWidth: 340, minHeight: 240, scroll: true });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); dialog.close(); }
  });
  dialog.showModal();
  dialog.onclose = () => { trayDrop(dialog); dialog.remove(); onClose?.(); };
  actionIcon(drawChar, 'hanBrush', 'Draw a character');
  actionIcon(undo, 'undo', 'Undo last component');
  actionIcon(clear, 'trash', 'Clear components');
  actionIcon(draw, 'hanBrush');
  actionIcon(copy, 'copy');
  actionIcon(locate, 'searchText');
  actionIcon(close, 'close');
  commit.hidden = !insert;
  locate.hidden = !find;
  if (!insert) dictionary.classList.add('primary');
  let entries, infoByChar = new Map(), timer;
  const showMatchInfo = (c) => {
    const info = infoByChar.get(c);
    if (!info || (!info.readings?.length && !info.definition)) { matchInfo.replaceChildren(); return; }
    const colours = rubySettings().toneColours;
    const nodes = [Object.assign(document.createElement('strong'), { className: 'zh-cjk', textContent: c })];
    if (info.readings?.length) {
      const py = document.createElement('span');
      py.className = 'zh-match-pinyin';
      info.readings.forEach((r, idx) => {
        if (idx) py.append(' / ');
        const s = document.createElement('span');
        if (colours) s.className = 'zh-t' + toneOf(r);
        s.textContent = r;
        py.append(s);
      });
      nodes.push(py);
    }
    if (info.definition) {
      nodes.push(Object.assign(document.createElement('span'), { className: 'zh-match-gloss', textContent: info.definition }));
    }
    matchInfo.replaceChildren(...nodes);
  };
  const matchButton = (c) => {
    const b = button(c, add);
    const tip = formatCharHover(c, infoByChar.get(c));
    if (tip) b.title = tip;
    b.addEventListener('pointerenter', () => showMatchInfo(c));
    b.addEventListener('focus', () => showMatchInfo(c));
    b.addEventListener('pointerleave', () => matchInfo.replaceChildren());
    b.addEventListener('blur', () => matchInfo.replaceChildren());
    return b;
  };
  const button = (c, run) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c;
    b.onclick = () => run(c);
    return b;
  };
  function termChanged() {
    const text = term.value.trim();
    for (const b of [copy, locate, dictionary, commit]) b.disabled = !text;
    reading.textContent = '';
    clearTimeout(timer);
    if (text) timer = setTimeout(async () => {
      const chars = rubyChars(text, await annotate(text));
      if (text !== term.value.trim()) return;
      const colours = rubySettings().toneColours;
      reading.replaceChildren(...chars.map(({ pinyin }) => {
        const span = document.createElement('span');
        if (colours) span.className = 'zh-t' + toneOf(pinyin);
        span.textContent = pinyin + ' ';
        return span;
      }));
    }, 120);
  }
  function add(char) {
    term.setRangeText(char, term.selectionStart, term.selectionEnd, 'end');
    termChanged();
    field.value = search.value = '';
    list();
    update();
  }
  function update() {
    if (!entries) return;
    const query = [...field.value].filter(c => HAN.test(c)).join('');
    const hits = compose(entries, query);
    message.textContent = !query ? 'Pick parts in order, then choose a character to add.' : hits.length ? [...query].join(' + ') + ' → ' + hits.length + ' matches' : 'No recorded match. Try another form.';
    results.replaceChildren();
    matchInfo.replaceChildren();
    results.scrollTop = 0;
    if ([...query].length === 1) results.append(matchButton(query));
    let offset = 0;
    function more() {
      for (const c of hits.slice(offset, offset+60)) results.append(matchButton(c));
      offset += 60;
      if (offset < hits.length) {
        const next = button('More', () => { next.remove(); more(); });
        results.append(next);
      }
    }
    more();
  }
  const append = c => { field.value += c; update(); };
  function list() {
    const keys = search.value.trim() ? radicalSearch(search.value) : new Set([...names.keys(), ...radicals]);
    choices.replaceChildren();
    for (const c of keys) {
      const b = button(c, append);
      const rows = names.get(c);
      if (rows) {
        const label = document.createElement('small');
        b.title = rows.map(r => r.es + ' · ' + r.en).join(' / ');
        label.textContent = rows[0].es.split(' ').slice(0,2).join(' ');
        label.append(document.createElement('br'), rows[0].en.split(' ').slice(0,2).join(' '));
        b.append(label);
      }
      choices.append(b);
    }
    if (!choices.childElementCount) choices.textContent = 'No matching radicals';
    choices.scrollTop = 0;
  }
  search.oninput = list;
  field.oninput = update;
  term.oninput = termChanged;
  undo.onclick = () => { field.value = [...field.value].slice(0,-1).join(''); update(); };
  clear.onclick = () => { field.value = ''; update(); };
  draw.onclick = async () => (await import('./handwrite.js')).drawCharacter(append);
  drawChar.onclick = async () => (await import('./handwrite.js')).drawCharacter(add);
  close.onclick = () => dialog.close();
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(term.value.trim()); reading.textContent = 'Copied'; }
    catch { term.select(); }
  };
  const finish = run => () => { dialog.close(); run(term.value.trim()); };
  dictionary.onclick = finish(lookup);
  locate.onclick = finish(find);
  commit.onclick = finish(insert);
  term.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) (insert ? commit : dictionary).click(); };
  list();
  termChanged();
  search.focus();
  try {
    const response = await fetch(new URL('../vendor/chinese/chars.bin', import.meta.url));
    if (!response.ok) throw Error(response.statusText);
    const bytes = await response.arrayBuffer();
    if (!dialog.open) return;
    entries = componentIndex(decodeChars(bytes));
    infoByChar = new Map(entries.map(e => [e.char, e]));
    update();
  } catch { message.textContent = 'Could not load the Chinese character dictionary.'; }
}
