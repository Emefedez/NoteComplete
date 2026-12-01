import init, { EditorSession, markdown_html, markdown_export, jpeg_pages_pdf, attach_pdf_source, md5_hex, notecomplete_audio, compose_preview, handwriting_dialect, compose_note_file, create_pdf_note_with_tapes, is_project_archive, project_archive_from_json, extract_note_summary, extract_note_pdf } from "./pkg/noteful_wasm.js";
const ready = init();
let importer = null;
async function importModule() {
  importer ||= import("./pkg/import/noteful_import_wasm.js").then(async (m) => { await m.default(); return m; });
  return importer.catch((e) => { importer = null; throw e; });
}
async function convertNotebook(name, bytes) {
  const m = await importModule();
  const format = m.notebook_format(bytes);
  if (!format) throw Error("This is not a Goodnotes, Notability or Rnote notebook.");
  const noteful = m.convert_notebook(name, bytes);
  return { noteful, format, warnings: JSON.parse(m.notebook_warnings()), canvas: m.notebook_is_canvas() };
}
let session;
function forgetPdf() {
  importer?.then((m) => m.pdf_edit_close()).catch(() => {   });
}
async function pdfEditing(resource) {
  const m = await importModule();
  if (!m.pdf_edit_has(resource)) m.pdf_edit_open(resource, session.pdf_bytes(resource));
  return m;
}
ready
  .then(() => postMessage({ ready: true }))
  .catch((e) => postMessage({ fatal: String(e) }));

let state = Math.floor(Math.random() * 2 ** 40);
const READS = new Set(["view", "copyItems", "save", "projectBreakdown", "exportFilteredProject", "pick", "pickLock", "pickTimed", "selection", "getMarkdown", "exportMarkdown", "exportNotecomplete", "export", "contentDigest", "audio", "pdf", "pdfResources", "digest", "historyMark", "prefixDigest", "compactPreview", "markdownHtml", "dialect", "composePreview", "md5", "jpegPagesPdf", "attachPdfSource", "composeNoteFile", "createPdfNoteWithTapes", "extractNoteSummary", "extractNotePdf", "getExam", "setExam", "getChinese", "setChinese", "saveFile", "pdfBlocks", "pdfWithout", "pdfIsolate", "pdfFont", "pdfFontMissing", "pdfEditClose"]);

const view = (page) => Object.assign(JSON.parse(session.view(page)), { engine_state: state });
const edit = (change) => (args, page) => { change(args, page); return view(page); };
const lastPageLeft = (step) => (args, page) => {
  step();
  for (;;) {
    try { return view(page); }
    catch (e) { if (page <= 0) throw e; page--; }
  }
};

const composedFile = (composed) => ({ ...composed, project: project_archive_from_json(composed.project) });

const standalone = {
  async open(args) {
    const bytes = new Uint8Array(args.bytes);
    if (args.notebook) args = { ...args, notebook: await convertNotebook(args.name || "Notebook", bytes) };
    let candidate;
    if (args.notecomplete && is_project_archive(bytes)) { args = { ...args, notecomplete: false, project: true }; }
    try {
      candidate = args.notecomplete
        ? EditorSession.open_notecomplete(bytes)
        : args.markdown != null
        ? EditorSession.create_handwritten(args.title, args.markdown, JSON.stringify(args.options || {}))
        : args.sizes
        ? EditorSession.create_document(
            args.title,
            JSON.stringify(args.sizes),
            bytes,
          )
        : args.notebook
          ? EditorSession.open_imported(args.notebook.noteful, args.notebook.format, args.name || "Notebook", bytes)
        : args.project
          ? EditorSession.load_project_bytes(bytes)
          : new EditorSession(bytes);
      if (args.canvas || args.notebook?.canvas) candidate.set_canvas(true);
      if (args.image) candidate.add_image(0, JSON.stringify(args.image));
      const result = Object.assign(JSON.parse(candidate.view(0)), { engine_state: state });
      if (args.notebook) result.import_warnings = args.notebook.warnings;
      const origin = JSON.parse(candidate.origin_json());
      if (origin) result.origin = origin;
      if (args.notecomplete)
        result.added_audio = JSON.parse(notecomplete_audio(bytes)).map(({ offset, length, ...audio }) => ({ ...audio, bytes: bytes.slice(offset, offset + length) }));
      if (args.project) {
        const study = JSON.parse(candidate.study());
        if (study.decks?.length || study.quizzes?.length || study.scratch?.length) result.study = study;
        const exam = JSON.parse(candidate.exam());
        if (exam?.html || exam?.source) result.has_exam = true;
        const addedMeta = JSON.parse(candidate.project_added_audio_meta());
        if (addedMeta.length) {
          result.added_audio = addedMeta.map((meta, i) => ({ ...meta, bytes: candidate.project_added_audio_bytes(i) }));
        }
      }
      session?.free();
      session = candidate;
      forgetPdf();
      candidate = undefined;
      return result;
    } finally {
      candidate?.free();
    }
  },
  markdownHtml: (args) => markdown_html(args.text),
  dialect: () => handwriting_dialect(),
  close() {
    session?.free();
    session = undefined;
    forgetPdf();
    return true;
  },
  composePreview: (args) => JSON.parse(compose_preview(args.markdown, JSON.stringify(args.options || {}), args.max || 3)),
  composeNoteFile: (args) => composedFile(JSON.parse(compose_note_file(args.title || "Untitled note", args.markdown || "", JSON.stringify(args.options || {}), args.exam ? JSON.stringify(args.exam) : undefined))),
  createPdfNoteWithTapes: (args) => project_archive_from_json(create_pdf_note_with_tapes(args.title || "Exam", JSON.stringify(args.sizes || []), new Uint8Array(args.pdf || []), JSON.stringify(args.tapes || []), args.exam ? JSON.stringify(args.exam) : undefined)),
  extractNoteSummary: (args) => JSON.parse(extract_note_summary(new Uint8Array(args.bytes || []), args.maxPages || 0)),
  extractNotePdf: (args) => extract_note_pdf(new Uint8Array(args.bytes || []), args.pdfId || ""),
  md5: (args) => md5_hex(new Uint8Array(args.bytes)),
  jpegPagesPdf: (args) => jpeg_pages_pdf(args.data, args.layout, args.title),
  attachPdfSource: (args) => attach_pdf_source(args.pdf, args.source, args.name),
};

const onDocument = {
  view: (args, page) => view(page),
  save(args) {
    if (args.audioData !== undefined || args.audioLayout !== undefined) {
      session.set_added_audio(new Uint8Array(args.audioData || []), args.audioLayout || "");
    }
    return session.save_project();
  },
  saveFile(args) {
    if (args.audioData !== undefined || args.audioLayout !== undefined) {
      session.set_added_audio(new Uint8Array(args.audioData || []), args.audioLayout || "");
    }
    return session.save_project_archive();
  },
  projectBreakdown(args) {
    if (args.audioData !== undefined || args.audioLayout !== undefined) {
      session.set_added_audio(new Uint8Array(args.audioData || []), args.audioLayout || "");
    }
    return JSON.parse(session.project_breakdown());
  },
  exportFilteredProject(args) {
    if (args.audioData !== undefined || args.audioLayout !== undefined) {
      session.set_added_audio(new Uint8Array(args.audioData || []), args.audioLayout || "");
    }
    return session.export_filtered_project_archive(JSON.stringify(args.options || {}));
  },
  pick: (args, page) => JSON.parse(session.pick_item(page, args.x, args.y, args.tolerance)),
  pickLock: (args, page) => JSON.parse(session.pick_lockable(page, args.x, args.y, args.tolerance)),
  pickTimed: (args, page) => JSON.parse(session.pick_timed(page, args.x, args.y, args.tolerance)),
  selection: (args, page) => JSON.parse(session.selection(page, args.itemId)),
  copyItems: (args, page) => JSON.parse(session.copy_items(page, JSON.stringify(args.ids))),
  crop: (args, page) => JSON.parse(session.crop_item(page, args.itemId, JSON.stringify(args.rect))),
  adjust: (args, page) => JSON.parse(session.adjust_item(page, args.itemId, JSON.stringify(args.adjustment))),
  getMarkdown: () => session.markdown(),
  setMarkdown(args) {
    session.set_markdown(args.text);
    return session.markdown();
  },
  exportMarkdown: (args) => markdown_export(session.markdown(), args.title || ""),
  exportNotecomplete: (args) => session.export_notecomplete(new Uint8Array(args.audioData || []), args.audioLayout || ""),
  export: () => session.export_noteful(),
  contentDigest: () => session.content_digest(),
  audio: (args) => session.audio_bytes(args.resource),
  pdf: (args) => session.pdf_bytes(args.resource),
  pdfResources: () => JSON.parse(session.pdf_resources()),
  async pdfBlocks(args) {
    const m = await pdfEditing(args.resource);
    return JSON.parse(m.pdf_edit_blocks(args.resource, args.pageIndex));
  },
  async pdfWithout(args) {
    const m = await pdfEditing(args.resource);
    return m.pdf_edit_without(args.resource, args.pageIndex, JSON.stringify(args.ops || []), JSON.stringify(args.annots || []));
  },
  async pdfIsolate(args) {
    const m = await pdfEditing(args.resource);
    return m.pdf_edit_isolate(args.resource, args.pageIndex, JSON.stringify(args.ops || []), JSON.stringify(args.annots || []));
  },
  async pdfFont(args) {
    const m = await pdfEditing(args.resource);
    return m.pdf_edit_font(args.resource, args.pageIndex ?? 0, args.hash);
  },
  async pdfFontMissing(args) {
    const m = await pdfEditing(args.resource);
    return m.pdf_edit_font_missing(args.resource, args.hash, args.text);
  },
  async pdfEditClose() {
    if (importer) (await importModule()).pdf_edit_close();
    return true;
  },
  recognized(args) {
    session.set_recognized_text(JSON.stringify(args.pages || {}));
    return true;
  },
  getStudy: () => JSON.parse(session.study()),
  study(args) {
    session.set_study(JSON.stringify(args.study || {}));
    return true;
  },
  getChinese: () => JSON.parse(session.chinese()),
  setChinese(args) {
    session.set_chinese(JSON.stringify(args.chinese || {}));
    return true;
  },
  getExam: () => JSON.parse(session.exam()),
  setExam(args) {
    session.set_exam(JSON.stringify(args.exam || {}));
    return true;
  },
  digest: () => session.history_digest(),
  historyMark: () => JSON.parse(session.history_mark()),
  prefixDigest: (args) => session.prefix_digest(args.edits),
  compactPreview: (args) => JSON.parse(session.compact_preview(args.upto)),
  compactHistory(args, page) {
    const report = JSON.parse(session.compact_history(args.upto));
    return { report, view: view(page) };
  },

  remove: edit((args, page) => session.remove_item(page, args.itemId)),
  lock: edit((args, page) => session.set_locked(page, args.itemId, args.locked)),
  restack: edit((args, page) => session.restack_items(page, JSON.stringify(args.ids), args.to)),
  resizePage: edit((args, page) => session.resize_page(page, args.size[0], args.size[1], args.pdfRect ? JSON.stringify(args.pdfRect) : undefined)),
  resizePages: edit((args) => session.resize_pages(JSON.stringify(args.pages.map((p) => ({ page: p.page, size: p.size, pdf_rect: p.pdfRect || null }))))),
  editText: edit((args, page) => session.edit_text(page, args.itemId, JSON.stringify(args.text), args.width, args.height)),
  resize: edit((args, page) => session.resize_shape(page, args.shapeId, JSON.stringify(args.shape))),
  layer: edit((args) => session.set_layer(JSON.stringify(args.layer))),
  reorderLayers: edit((args) => session.reorder_layers(JSON.stringify(args.order))),
  draw(args, page) {
    const drawn = JSON.parse(session.draw(page, JSON.stringify(args.line)));
    if (Number.isFinite(args.turn) && args.turn) {
      session.adjust_item(page, drawn.id, JSON.stringify({ translation: [0, 0], scale: [1, 1], rotation: args.turn, joined: true }));
      return view(page);
    }
    return drawn.item ? { drawn: { ...drawn, base_state: state - 1, engine_state: state } } : view(page);
  },
  image: edit((args, page) => session.add_image(page, JSON.stringify(args.image))),
  drawMany: edit((args, page) => {
    let first = true;
    if (Array.isArray(args.replace) && args.replace.length) { session.remove_items(page, JSON.stringify(args.replace), false); first = false; }
    if (args.cut && Array.isArray(args.cut.ids) && args.cut.ids.length) { session.remove_items(args.cut.page, JSON.stringify(args.cut.ids), !first); first = false; }
    for (const line of args.lines || []) { session.draw(page, JSON.stringify({ ...line, joined: !first })); first = false; }
    for (const image of args.images || []) { session.add_image(page, JSON.stringify({ ...image, joined: !first })); first = false; }
  }),
  erase: edit((args, page) => session.erase(page, JSON.stringify(args.points), args.radius)),
  insertHandwritten: edit((args) => session.insert_handwritten(args.at, args.markdown, JSON.stringify(args.options || {}))),
  insertPages: edit((args) => session.insert_pages(args.at, JSON.stringify(args.pages), args.pdf ? JSON.stringify(args.pdf) : undefined)),
  setPageBackgrounds: edit((args) => session.set_page_backgrounds(JSON.stringify(args.pages), args.pdf ? JSON.stringify(args.pdf) : undefined)),
  replacePdfText: edit((args, page) => {
    session.set_page_backgrounds(JSON.stringify(args.pages), JSON.stringify(args.pdf));
    for (const image of args.images || []) session.add_image(page, JSON.stringify({ ...image, joined: true }));
  }),
  movePage: edit((args) => session.move_page(args.from, args.to)),
  deleteAudio: edit((args) => session.delete_audio(args.assetId)),
  stripAudioMedia: edit((args) => session.strip_audio_media(args.assetId)),
  undo: lastPageLeft(() => session.undo()),
  redo: lastPageLeft(() => session.redo()),
};

const TRANSFERRED = new Set(["jpegPagesPdf", "attachPdfSource", "attachPdfSource", "exportNotecomplete", "export", "audio", "pdf", "pdfWithout", "pdfIsolate", "pdfFont"]);

self.onmessage = async ({ data: { id, op, page = 0, ...args } }) => {
  try {
    await ready;
    const needsDocument = !Object.hasOwn(standalone, op);
    if (needsDocument && !Object.hasOwn(onDocument, op)) throw Error(`Unknown engine operation: ${op}`);
    if (needsDocument && !session) throw Error("Open a document first.");
    if (!READS.has(op)) state++;
    const result = await (needsDocument ? onDocument : standalone)[op](args, page);
    postMessage({ id, result }, TRANSFERRED.has(op) ? [result.buffer] : []);
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
