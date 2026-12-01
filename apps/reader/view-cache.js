
export const READS = new Set(["view", "copyItems", "save", "projectBreakdown", "exportFilteredProject", "pick", "pickLock", "pickTimed", "selection", "getMarkdown", "exportMarkdown", "exportNotecomplete", "export", "contentDigest", "audio", "pdf", "pdfResources", "digest", "historyMark", "prefixDigest", "compactPreview", "markdownHtml", "dialect", "composePreview", "md5", "jpegPagesPdf", "attachPdfSource", "composeNoteFile", "createPdfNoteWithTapes", "extractNoteSummary", "extractNotePdf", "getExam", "setExam", "getChinese", "setChinese", "saveFile", "pdfBlocks", "pdfWithout", "pdfIsolate", "pdfFont", "pdfFontMissing", "pdfEditClose"]);

export class ViewCache {
  constructor({ maxEntries = 24, maxChars = 12_000_000 } = {}) {
    this.maxEntries = maxEntries;
    this.maxChars = maxChars;
    this.views = new Map();
    this.chars = 0;
    this.generation = 0;
  }
  sending(op) {
    if (!READS.has(op)) this.clear();
  }
  clear() {
    this.generation++;
    this.views.clear();
    this.chars = 0;
  }
  get(page) {
    const view = this.views.get(page);
    if (!view) return null;
    this.views.delete(page);
    this.views.set(page, view);
    return view;
  }
  put(page, view, generation) {
    if (generation !== this.generation || !view || typeof view.svg !== "string") return;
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
