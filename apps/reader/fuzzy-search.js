import { normalize, withinOneEdit } from './search-index.js';

const key = 'notecomplete-fuzzy-search';
let enabled = true;
try { enabled = localStorage.getItem(key) !== 'false'; } catch {}
export const fuzzyEnabled = () => enabled;

// Compile once per query. Only tokenize a candidate when simple substring
// matching failed, and keep short terms and numbers precise.
export function nameMatcher(query, fuzzy = enabled) {
  const fold = fuzzy ? normalize : text => text.toLowerCase();
  const terms = fold(query).split(/\s+/).filter(Boolean);
  return text => {
    const hay = fold(text);
    let words;
    return terms.every(term => {
      if (hay.includes(term)) return true;
      if (!fuzzy || !/^\p{L}{5,}$/u.test(term)) return false;
      words ??= hay.match(/\p{L}+/gu) || [];
      return words.some(word => withinOneEdit(term, word));
    });
  };
}

export function bindFuzzySearch(doc) {
  const buttons = [...doc.querySelectorAll('[data-fuzzy-for]')];
  const show = () => {
    for (const button of buttons) button.setAttribute('aria-pressed', String(enabled));
  };
  function update(value) {
    if (enabled === value) return;
    enabled = value;
    show();
    doc.dispatchEvent(new Event('notecomplete:fuzzy'));
  }
  for (const button of buttons) {
    button.onclick = () => {
      update(!enabled);
      try { localStorage.setItem(key, String(enabled)); } catch {}
      doc.getElementById(button.dataset.fuzzyFor)?.focus();
    };
  }
  show();
  doc.defaultView?.addEventListener('storage', e => {
    if (e.key === key) update(e.newValue !== 'false');
  });
}
