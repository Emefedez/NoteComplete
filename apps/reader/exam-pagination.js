export const A4_PT = [595.2756, 841.8898];
const UNITS_PER_POINT = 11 / 6;
export const A4_UNITS = [A4_PT[0] * UNITS_PER_POINT, A4_PT[1] * UNITS_PER_POINT];

export function tapeLinesFromNormalized(tapes, pageSizesUnits = [], fallbackSize = A4_UNITS) {
  const palette = {
    theory: [0.46, 0.73, 0.94, 1],
    solution: [0.95, 0.77, 0.28, 1],
  };
  return (Array.isArray(tapes) ? tapes : [])
    .filter((t) => Number.isInteger(t?.page) && t.page >= 0 && t.rw > 0 && t.rh > 0)
    .map((t) => {
      const [pw, ph] = pageSizesUnits[t.page] || fallbackSize;
      const padX = 2;
      const padY = 2;
      const x = Math.max(0, t.rx * pw - padX);
      const y = Math.max(0, t.ry * ph - padY);
      return {
        page: t.page,
        x,
        y,
        w: Math.min(pw - x, t.rw * pw + padX * 2),
        h: Math.min(ph - y, t.rh * ph + padY * 2),
        rgba: palette[t.kind] || palette.solution,
      };
    });
}

export function paginateAndMeasureDom(hostRoot = document) {
  const ownerDoc = hostRoot.ownerDocument || hostRoot;
  const root = hostRoot.querySelector('.exam-flow');
  const host = hostRoot.querySelector('.exam-pages') || (hostRoot === ownerDoc ? ownerDoc.body : hostRoot);
  if (root && host) {
    const createPage = () => {
      const p = ownerDoc.createElement('section');
      p.className = 'exam-page';
      host.appendChild(p);
      return p;
    };
    const blocks = Array.from(root.children);
    root.remove();
    let page = createPage();
    const maxH = () => page.clientHeight || 1122;
    const over = () => page.scrollHeight > maxH() + 1;
    const limit = () => {
      const r = page.getBoundingClientRect();
      const pad = parseFloat(ownerDoc.defaultView.getComputedStyle(page).paddingBottom) || 0;
      return r.top + maxH() - pad;
    };
    const SPLITTABLE = '.prob-card, .key, .key-sum, .key-steps, p.sp, .writing-lines, .solve-steps-box, .solve-part-ans, .theory-box, .md-doc, p, li, blockquote, pre, table, tbody, tr, ul, ol, h1, h2, h3, h4, figure, .md-prefab, .math-display';
    const splitToFit = (el, bottom) => {
      if (!el.matches?.(SPLITTABLE)) return null;
      const kids = Array.from(el.children);
      let i = kids.findIndex((k) => k.getBoundingClientRect().bottom > bottom + 0.5);
      if (i < 0) return null;
      const rest = el.cloneNode(false);
      rest.classList.add('split-cont');
      rest.removeAttribute('id');
      const top = kids[i].getBoundingClientRect().top;
      const inner = (i === 0 || bottom - top > 48) ? splitToFit(kids[i], bottom) : null;
      if (inner) { rest.appendChild(inner); i += 1; }
      else if (i === 0) return null;
      for (const k of kids.slice(i)) rest.appendChild(k);
      return rest;
    };
    for (let b = 0; b < blocks.length; b++) {
      const block = blocks[b];
      if (block.classList?.contains('page-break')) {
        if (page.children.length > 0) page = createPage();
        continue;
      }
      page.appendChild(block);
      if (!over()) continue;
      const alone = page.children.length === 1;
      const room = limit() - block.getBoundingClientRect().top;
      if (!alone && (block.getBoundingClientRect().height <= maxH() * 0.9 || room < maxH() * 0.2)) {
        block.remove();
        page = createPage();
        page.appendChild(block);
        if (!over()) continue;
      }
      const rest = splitToFit(block, limit());
      if (rest && block.children.length) blocks.splice(b + 1, 0, rest);
      else if (rest) { block.remove(); blocks.splice(b + 1, 0, rest); }
      page = createPage();
    }
    const pages = Array.from(host.querySelectorAll('.exam-page'));
    if (pages.length > 1 && pages[pages.length - 1].children.length === 0) pages[pages.length - 1].remove();
  }
  const pages = Array.from(hostRoot.querySelectorAll('.exam-page'));
  const tapes = [];
  pages.forEach((pageEl, pageIndex) => {
    const pr = pageEl.getBoundingClientRect();
    if (pr.width <= 0 || pr.height <= 0) return;
    pageEl.querySelectorAll('[data-tape-answer]').forEach((box) => {
      const r = box.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return;
      const left = Math.max(0, r.left - pr.left);
      const top = Math.max(0, r.top - pr.top);
      const right = Math.min(pr.width, r.right - pr.left);
      const bottom = Math.min(pr.height, r.bottom - pr.top);
      if (right - left <= 1 || bottom - top <= 1) return;
      tapes.push({
        page: pageIndex,
        rx: left / pr.width,
        ry: top / pr.height,
        rw: (right - left) / pr.width,
        rh: (bottom - top) / pr.height,
        kind: box.getAttribute('data-tape-answer') || 'solution',
      });
    });
  });
  return { pages, tapes };
}
