// A small spinner for work that quietly reads a document (Find's first indexing pass, a big
// Markdown render). It stays out of the way for quick parses: only after `delay` ms of active
// work does a spinning mark appear in the command bar, and it goes away when the last parse
// ends. One spinner is shared by every parse in the window.

export function parseSpinner({ doc = globalThis.document, delay = 3000 } = {}) {
  const active = new Set();
  let element = null, timer = 0;

  function show() {
    if (!doc?.getElementById || !doc?.createElement) return;
    if (!element?.isConnected) {
      const host = doc.getElementById('jobArea') || doc.body;
      if (!host) return;
      element = doc.createElement('span');
      element.className = 'parse-spinner';
      element.setAttribute('role', 'status');
      element.setAttribute('aria-label', 'Reading the document…');
      element.title = 'Reading and indexing this document…';
      element.hidden = true;
      element.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/></svg>';
      host.append(element);
    }
    element.hidden = false;
  }

  function begin() {
    const token = {};
    active.add(token);
    if (!timer && active.size) timer = setTimeout(() => { timer = 0; if (active.size) show(); }, delay);
    return token;
  }

  function end(token) {
    active.delete(token);
    if (!active.size) {
      clearTimeout(timer);
      timer = 0;
      if (element) element.hidden = true;
    }
  }

  async function whileParsing(promise) {
    const token = begin();
    try { return await promise; } finally { end(token); }
  }

  return { begin, end, whileParsing, get active() { return active.size; } };
}

export const parse = parseSpinner();
