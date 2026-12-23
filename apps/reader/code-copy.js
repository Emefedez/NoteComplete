export const COPY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
export const DONE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

export async function copyText(text, doc = globalThis.document) {
  try { await navigator.clipboard.writeText(text); return true; } catch {   }
  const ta = doc.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  doc.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = doc.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

// Build the SVG once per document, including each isolated preview iframe.
const templates = new WeakMap();

export function codeCopyTab(doc, source, shown = '') {
  let template = templates.get(doc);
  if (!template) {
    template = doc.createElement('button');
    template.type = 'button';
    template.className = 'code-copy';
    template.title = 'Copy code';
    template.innerHTML = COPY_ICON;
    templates.set(doc, template);
  }
  const copy = template.cloneNode(true);
  copy.setAttribute('aria-label', shown ? `Copy ${shown} code` : 'Copy code');
  let timer;
  copy.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const ok = await copyText(source.replace(/\n$/, ''), doc);
    copy.innerHTML = ok ? DONE_ICON : COPY_ICON;
    copy.classList.toggle('copied', ok);
    copy.title = ok ? 'Copied' : 'Could not copy: select the code and copy it';
    clearTimeout(timer);
    timer = setTimeout(() => { copy.innerHTML = COPY_ICON; copy.classList.remove('copied'); copy.title = 'Copy code'; }, 1400);
  });
  return copy;
}

// Standalone sheets and print previews don't load the reader stylesheet.
export const PAPER_COPY_CSS = `
  pre > .code-copy {
    position: absolute; top: 0; left: 100%; display: grid; place-items: center;
    box-sizing: border-box; margin: 0; padding: 0; width: 24px; height: 24px;
    background: #f4f5f7; border: 1px solid #cbd5e1; border-left: none;
    border-radius: 0 5px 5px 0; color: #475569; cursor: pointer;
  }
  pre > .code-copy:hover, pre > .code-copy:focus-visible { background: #dbeafe; color: #1e40af; }
  pre > .code-copy:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  pre > .code-copy.copied { background: #dcfce7; color: #166534; }
  @media print { pre > .code-copy { display: none; } }
`;
