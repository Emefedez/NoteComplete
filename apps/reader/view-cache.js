
export const READS = new Set(["view", "copyItems", "save", "projectBreakdown", "exportFilteredProject", "pick", "pickLock", "pickTimed", "selection", "getMarkdown", "exportMarkdown", "exportNotecomplete", "export", "contentDigest", "audio", "pdf", "pdfResources", "digest", "historyMark", "prefixDigest", "compactPreview", "markdownHtml", "dialect", "composePreview", "md5", "jpegPagesPdf", "attachPdfSource", "composeNoteFile", "createPdfNoteWithTapes", "createVectorNote", "extractNoteSummary", "extractNotePdf", "getExam", "setExam", "getChinese", "setChinese", "getTypst", "setTypst", "saveFile", "pdfBlocks", "pdfWithout", "pdfIsolate", "pdfFont", "pdfFontMissing", "pdfEditClose"]);

export const SINGLE_PAGE_OPS = new Set(["draw", "erase", "remove", "lock", "restack", "image", "editText", "adjust", "crop", "resize"]);

export class ViewCache {
  constructor({ maxEntries = 24, maxChars = 12_000_000 } = {}) {
    this.maxEntries = maxEntries;
    this.maxChars = maxChars;
    this.views = new Map();
    this.pending = new Map();
    this.chars = 0;
    this.generation = 0;
    this.pageGenerations = new Map();
  }
  sending(op, page = null) {
    if (READS.has(op)) return;
    if (SINGLE_PAGE_OPS.has(op) && Number.isInteger(page)) {
      this.pageGenerations.set(page, (this.pageGenerations.get(page) || 0) + 1);
      this.pending.delete(page);
      this.drop(page);
      return;
    }
    this.clear();
  }
  pageGeneration(page) {
    return `${this.generation}:${this.pageGenerations.get(page) || 0}`;
  }
  invalidate(page) {
    if (!Number.isInteger(page)) return;
    this.pageGenerations.set(page, (this.pageGenerations.get(page) || 0) + 1);
    this.pending.delete(page);
    this.drop(page);
  }
  clear() {
    this.generation++;
    this.pageGenerations.clear();
    this.views.clear();
    this.pending.clear();
    this.chars = 0;
  }
  get(page) {
    const view = this.views.get(page);
    if (!view) return null;
    this.views.delete(page);
    this.views.set(page, view);
    return view;
  }
  async load(page, read) {
    const kept = this.get(page);
    if (kept) return kept;
    const pending = this.pending.get(page);
    if (pending) return pending;
    const generation = this.pageGeneration(page);
    const task = read(page);
    this.pending.set(page, task);
    try {
      const view = await task;
      this.put(page, view, generation);
      return view;
    } finally {
      if (this.pending.get(page) === task) this.pending.delete(page);
    }
  }
  put(page, view, generation) {
    const expected = typeof generation === "string" ? this.pageGeneration(page) : this.generation;
    if (generation !== expected || !view || typeof view.svg !== "string") return;
    const size = view.svg.length;
    if (size > this.maxChars) return;
    this.drop(page);
    this.views.set(page, view);
    this.chars += size;
    for (const [oldest, old] of this.views) {
      if (this.views.size <= this.maxEntries && this.chars <= this.maxChars) break;
      this.views.delete(oldest);
      this.chars -= old.svg.length;
    }
  }
  drop(page) {
    const old = this.views.get(page);
    if (!old) return;
    this.views.delete(page);
    this.chars -= old.svg.length;
  }
  setMaxEntries(count) {
    this.maxEntries = count;
    for (const [oldest, old] of this.views) {
      if (this.views.size <= this.maxEntries) break;
      this.views.delete(oldest);
      this.chars -= old.svg.length;
    }
  }
}
