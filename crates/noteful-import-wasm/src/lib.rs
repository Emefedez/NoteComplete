use wasm_bindgen::prelude::*;

thread_local! {
    static WARNINGS: std::cell::RefCell<Vec<String>> = const { std::cell::RefCell::new(Vec::new()) };
    static CANVAS: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

#[wasm_bindgen]
pub fn notebook_format(data: &[u8]) -> Option<String> {
    noteful_import::format_of(data).map(str::to_owned)
}

#[wasm_bindgen]
pub fn convert_notebook(name: &str, data: &[u8]) -> Result<Vec<u8>, String> {
    let converted = noteful_import::convert(name, data)?;
    WARNINGS.with(|w| *w.borrow_mut() = converted.warnings);
    CANVAS.with(|c| c.set(converted.canvas));
    Ok(converted.noteful)
}

#[wasm_bindgen]
pub fn notebook_is_canvas() -> bool {
    CANVAS.with(|c| c.get())
}

#[wasm_bindgen]
pub fn notebook_warnings() -> String {
    WARNINGS.with(|w| serde_json::to_string(&*w.borrow()).unwrap_or_default())
}

thread_local! {
    static PDF: std::cell::RefCell<Option<(String, noteful_import::pdf_edit::PdfEdit)>> = const { std::cell::RefCell::new(None) };
}
fn with_pdf<T>(
    key: &str,
    f: impl FnOnce(&mut noteful_import::pdf_edit::PdfEdit) -> Result<T, String>,
) -> Result<T, String> {
    PDF.with(|p| match &mut *p.borrow_mut() {
        Some((k, pdf)) if k == key => f(pdf),
        _ => Err("PDF not open".into()),
    })
}

#[wasm_bindgen]
pub fn pdf_edit_has(key: &str) -> bool {
    PDF.with(|p| p.borrow().as_ref().is_some_and(|(k, _)| k == key))
}

#[wasm_bindgen]
pub fn pdf_edit_open(key: &str, data: &[u8]) -> Result<(), String> {
    PDF.with(|p| *p.borrow_mut() = None);
    let pdf = noteful_import::pdf_edit::PdfEdit::load(data)?;
    PDF.with(|p| *p.borrow_mut() = Some((key.to_owned(), pdf)));
    Ok(())
}

#[wasm_bindgen]
pub fn pdf_edit_blocks(key: &str, page: u32) -> Result<String, String> {
    with_pdf(key, |pdf| pdf.blocks(page).map(|v| v.to_string()))
}

#[wasm_bindgen]
pub fn pdf_edit_without(key: &str, page: u32, ops: &str, annots: &str) -> Result<Vec<u8>, String> {
    let ops: Vec<usize> = serde_json::from_str(ops).map_err(|e| e.to_string())?;
    let annots: Vec<usize> = if annots.is_empty() {
        vec![]
    } else {
        serde_json::from_str(annots).map_err(|e| e.to_string())?
    };
    with_pdf(key, |pdf| pdf.without(page, &ops, &annots))
}

#[wasm_bindgen]
pub fn pdf_edit_isolate(key: &str, page: u32, ops: &str, annots: &str) -> Result<Vec<u8>, String> {
    let ops: Vec<usize> = serde_json::from_str(ops).map_err(|e| e.to_string())?;
    let annots: Vec<usize> = if annots.is_empty() {
        vec![]
    } else {
        serde_json::from_str(annots).map_err(|e| e.to_string())?
    };
    with_pdf(key, |pdf| pdf.isolate(page, &ops, &annots))
}

#[wasm_bindgen]
pub fn pdf_edit_font(key: &str, page: u32, hash: &str) -> Result<Vec<u8>, String> {
    with_pdf(key, |pdf| {
        pdf.font_on_page(page, hash)
            .ok_or_else(|| "No such font".to_owned())
    })
}

#[wasm_bindgen]
pub fn pdf_edit_font_missing(key: &str, hash: &str, text: &str) -> Result<String, String> {
    with_pdf(key, |pdf| Ok(pdf.font_missing(hash, text)))
}

#[wasm_bindgen]
pub fn pdf_edit_close() {
    PDF.with(|p| *p.borrow_mut() = None);
}
