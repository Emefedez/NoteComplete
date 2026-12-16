export const slideDistance = (scrollWidth, clientWidth) => Math.max(0, Math.ceil(scrollWidth - clientWidth));
export const slideSeconds = (distance) => Math.max(0.6, distance / 70);

export function clippedFileTitle(el) {
  return el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 1;
}

export function installMarquee(doc = globalThis.document) {
  const win = doc?.defaultView;
  if (!win || doc.documentElement.dataset.marquee) return;
  doc.documentElement.dataset.marquee = '1';
  const reduced = () => win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const nameOf = (target) => {
    const card = target?.closest?.('button.note-card');
    if (card) return card.querySelector('.note-meta > strong');
    const host = target?.closest?.('.marquee-host, .marquee');
    if (host) return host.classList.contains('marquee') ? host : host.querySelector('.marquee');
    return target?.closest?.('.marquee-auto') || truncated(target, win);
  };
  const inner = (el) => {
    let span = el.firstElementChild;
    if (!span || !span.classList.contains('marquee-text') || el.childNodes.length !== 1) {
      span = doc.createElement('span');
      span.className = 'marquee-text';
      if (el.classList.contains('marquee')) span.textContent = el.textContent;
      else span.append(...el.childNodes);
      el.replaceChildren(span);
    }
    return span;
  };
  const unwrap = (el) => {
    const s = el.querySelector(':scope > .marquee-text');
    if (!s || el.childNodes.length !== 1) return;
    if (el.classList.contains('marquee')) el.textContent = s.textContent;
    else el.replaceChildren(...s.childNodes);
  };
  let active = null;
  const stop = (el) => {
    const span = el.querySelector(':scope > .marquee-text');
    if (el.classList.contains('file-sliding')) {
      el.classList.remove('file-sliding');
      el.style.removeProperty('--file-title-height');
      unwrap(el);
      return;
    }
    if (span) span.style.transform = '';
    const done = () => { el.classList.remove('sliding', 'marquee-auto'); unwrap(el); };
    if (!span || reduced()) done(); else setTimeout(() => { if (active !== el) done(); }, slideSeconds(slideDistance(el.scrollWidth, el.clientWidth)) * 1000);
  };
  doc.addEventListener('pointerover', (e) => {
    const el = nameOf(e.target);
    if (el === active) return;
    if (active) stop(active);
    active = el;
    if (!el || reduced() || e.pointerType === 'touch') return;
    win.requestAnimationFrame(() => {
      if (active !== el) return;
      if (el.matches('button.note-card .note-meta > strong')) {
        // Cards clamp to two lines, list rows to one. Keep the original height
        // while measuring the unwrapped name so the metadata stays in place.
        if (!clippedFileTitle(el)) return;
        el.style.setProperty('--file-title-height', el.offsetHeight + 'px');
        const span = inner(el);
        el.classList.add('file-sliding');
        const shift = slideDistance(span.scrollWidth, el.clientWidth);
        if (!shift) return stop(el);
        span.style.setProperty('--marquee-shift', `-${shift}px`);
        span.style.setProperty('--marquee-dur', `${Math.max(1.4, shift / 46)}s`);
        return;
      }
      const distance = slideDistance(el.scrollWidth, el.clientWidth);
      if (!distance) return;
      if (!el.classList.contains('marquee')) el.classList.add('marquee-auto');
      const span = inner(el);
      el.classList.add('sliding');
      const shift = slideDistance(span.getBoundingClientRect().width, el.clientWidth) || distance;
      el.style.setProperty('--slide', `${slideSeconds(shift)}s`);
      span.style.transform = `translateX(${-shift}px)`;
    });
  });
  doc.addEventListener('pointerout', (e) => {
    if (!active || (e.relatedTarget && nameOf(e.relatedTarget) === active)) return;
    stop(active);
    active = null;
  });
}

export function truncated(target, win = globalThis) {
  let el = target?.nodeType === 1 ? target : target?.parentElement;
  for (let depth = 0; el && depth < 4; depth++, el = el.parentElement) {
    if (el.matches?.('input, textarea, select, [contenteditable], [contenteditable] *, svg, svg *, canvas, .TinyMDE, .TinyMDE *')) return null;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      const css = win.getComputedStyle?.(el);
      if (css && css.textOverflow === 'ellipsis' && css.whiteSpace.startsWith('nowrap') && css.overflowX !== 'visible' && !/flex|grid/.test(css.display)) return el;
    }
  }
  return null;
}
