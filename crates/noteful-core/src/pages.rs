use crate::{
    editor::Edit,
    scene::{color, Page},
    Editor, Error, PdfBackground, Result,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NewPage {
    pub size: [f64; 2],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pdf: Option<PdfPlacement>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub words: Vec<InkWord>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InkWord {
    pub text: String,
    pub bounds: [f64; 4],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link: Option<String>,
}
pub(crate) fn link_valid(link: &str) -> bool {
    link.len() <= 500
        && (link.starts_with("https://")
            || link.starts_with("http://")
            || link.starts_with("file://")
            || link.starts_with("notecomplete:"))
        && !link.chars().any(|c| c.is_whitespace() || c.is_control())
}
pub(crate) const PAGE_WORDS: usize = 5000;
pub(crate) fn words_valid(words: &[InkWord]) -> bool {
    words.len() <= PAGE_WORDS
        && words.iter().all(|w| {
            !w.text.is_empty()
                && w.text.len() <= 200
                && w.bounds.iter().all(|v| v.is_finite() && v.abs() <= 1e6)
                && w.link.as_deref().is_none_or(link_valid)
        })
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PdfPlacement {
    pub resource: String,
    pub page_index: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<[f64; 4]>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NewPdf {
    pub id: String,
    pub base64: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PageBackground {
    pub page: usize,
    pub size: [f64; 2],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pdf: Option<PdfPlacement>,
}

fn finite(values: &[f64]) -> bool {
    values.iter().all(|v| v.is_finite() && v.abs() <= 1e6)
}

// Keep the fixed-width ordering keys seen in native notes whenever a
// representable key is available. Mixed and adjacent keys use the general
// lexicographic algorithm below.
fn native_order_between(a: &str, b: Option<&str>) -> Option<String> {
    const DIGITS: &[u8] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let decode = |key: &str| {
        let tail = key.strip_prefix('+')?;
        if tail.len() != 6 {
            return None;
        }
        tail.bytes().try_fold(0u64, |n, c| {
            Some(n * 62 + DIGITS.iter().position(|&d| d == c)? as u64)
        })
    };
    if a.is_empty() && b.is_none() {
        return None;
    }
    let low = if a.is_empty() { 0 } else { decode(a)? };
    let high = match b {
        Some(key) => decode(key)?,
        None => (low + 2).min(62u64.pow(6)),
    };
    if high <= low + 1 {
        return None;
    }
    let mut rank = (low + high) / 2;
    let mut key = *b"+000000";
    for byte in key[1..].iter_mut().rev() {
        *byte = DIGITS[(rank % 62) as usize];
        rank /= 62;
    }
    String::from_utf8(key.to_vec()).ok()
}

pub(crate) fn order_between(a: &str, b: Option<&str>) -> Option<String> {
    if let Some(key) = native_order_between(a, b) {
        return Some(key);
    }
    const LO: u8 = b'!';
    const HI: u8 = b'~';
    let (a, b) = (a.as_bytes(), b.map(str::as_bytes));
    if b.is_some_and(|b| b <= a) {
        return None;
    }
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(&y) = b.and_then(|b| b.get(i)) {
        let x = a.get(i).copied();
        if x == Some(y) {
            out.push(y);
            i += 1;
            continue;
        }
        let low = x.map_or(LO as u16, |x| x as u16 + 1);
        if (y as u16) > low && low <= HI as u16 {
            out.push(((low + y as u16) / 2).max(low) as u8);
            return String::from_utf8(out).ok();
        }
        out.push(x?);
        i += 1;
        break;
    }
    loop {
        match a.get(i).copied() {
            Some(x) if x < HI => {
                out.push((x + 1).max(LO));
                return String::from_utf8(out).ok();
            }
            Some(x) => {
                out.push(x);
                i += 1;
            }
            None => {
                out.push((LO + HI) / 2);
                return String::from_utf8(out).ok();
            }
        }
    }
}

pub type PageResize = (usize, [f64; 2], Option<[f64; 4]>);

impl Editor {
    fn original_pages(&self) -> usize {
        self.scene.pages.len()
    }
    pub fn page_order(&self) -> Vec<usize> {
        self.cached_page_order().clone()
    }
    fn cached_page_order(&self) -> std::cell::Ref<'_, Vec<usize>> {
        let valid = self
            .page_order_at
            .borrow()
            .as_ref()
            .is_some_and(|(at, _)| *at == self.cursor);
        if !valid {
            let order = self.compute_page_order();
            *self.page_order_at.borrow_mut() = Some((self.cursor, order));
        }
        std::cell::Ref::map(self.page_order_at.borrow(), |kept| {
            &kept.as_ref().unwrap().1
        })
    }
    fn compute_page_order(&self) -> Vec<usize> {
        let mut order: Vec<usize> = (0..self.original_pages()).collect();
        let mut next = self.original_pages();
        for edit in &self.history[..self.cursor] {
            match edit {
                Edit::InsertPages { at, pages, .. } => {
                    let at = (*at).min(order.len());
                    let slots: Vec<usize> = (next..next + pages.len()).collect();
                    order.splice(at..at, slots);
                    next += pages.len();
                }
                Edit::DeletePage { index } => {
                    order.remove(*index);
                }
                Edit::MovePage { from, to }
                    if *from < order.len() && *to < order.len() && from != to =>
                {
                    let slot = order.remove(*from);
                    order.insert(*to, slot);
                }
                _ => {}
            }
        }
        order
    }
    pub fn delete_page(&mut self, index: usize) -> Result<()> {
        let count = self.page_order().len();
        if index >= count || count <= 1 {
            return Err(Error::new(0, "A notebook must keep at least one page"));
        }
        self.commit(Edit::DeletePage { index })
    }
    pub fn move_page(&mut self, from: usize, to: usize) -> Result<()> {
        let count = self.page_order().len();
        if from >= count || to >= count {
            return Err(Error::new(0, "Page outside document"));
        }
        if from == to {
            return Ok(());
        }
        self.commit(Edit::MovePage { from, to })
    }
    pub fn slot(&self, display: usize) -> Result<usize> {
        self.cached_page_order()
            .get(display)
            .copied()
            .ok_or_else(|| Error::new(0, "Page outside document"))
    }
    pub fn display_index(&self, slot: usize) -> Option<usize> {
        self.cached_page_order().iter().position(|s| *s == slot)
    }
    pub(crate) fn sync_inserted(&mut self) -> Result<()> {
        let mut pages = Vec::new();
        let mut words = Vec::new();
        let mut pdfs = Vec::new();
        let mut slot = self.original_pages();
        for edit in &self.history {
            match edit {
                Edit::InsertPages {
                    pages: added, pdf, ..
                } => {
                    if let Some(pdf) = pdf {
                        let bytes = STANDARD
                            .decode(&pdf.base64)
                            .map_err(|e| Error::new(0, e.to_string()))?;
                        pdfs.push((pdf.id.clone(), bytes));
                    }
                    for page in added {
                        pages.push(blank_page(slot, self.source.len(), page));
                        words.push(page.words.clone());
                        slot += 1;
                    }
                }
                Edit::SetPageBackground { pdf: Some(pdf), .. } => {
                    let bytes = STANDARD
                        .decode(&pdf.base64)
                        .map_err(|e| Error::new(0, e.to_string()))?;
                    pdfs.push((pdf.id.clone(), bytes));
                }
                _ => {}
            }
        }
        self.inserted = pages;
        self.inserted_words = words;
        self.added_pdfs = pdfs;
        Ok(())
    }
    pub(crate) fn has_pdf(&self, id: &str) -> bool {
        self.scene.pdf_assets.iter().any(|a| a.id == id)
            || self.added_pdfs.iter().any(|(key, _)| key == id)
    }
    pub fn insert_pages(
        &mut self,
        at: usize,
        pages: Vec<NewPage>,
        pdf: Option<NewPdf>,
    ) -> Result<()> {
        if pages.is_empty()
            || pages.len() > 2000
            || at > self.page_order().len()
            || pages.iter().any(|p| !words_valid(&p.words))
        {
            return Err(Error::new(0, "Invalid page insertion"));
        }
        if let Some(pdf) = &pdf {
            let bytes = STANDARD
                .decode(&pdf.base64)
                .map_err(|e| Error::new(0, e.to_string()))?;
            if !bytes.starts_with(b"%PDF-")
                || pdf.id.is_empty()
                || pdf.id.len() > 64
                || !pdf
                    .id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
                || self.has_pdf(&pdf.id)
            {
                return Err(Error::new(0, "Invalid inserted PDF"));
            }
        }
        for page in &pages {
            if !finite(&page.size) || page.size.iter().any(|v| *v < 10.) {
                return Err(Error::new(0, "Invalid page size"));
            }
            if let Some(p) = &page.pdf {
                let known =
                    self.has_pdf(&p.resource) || pdf.as_ref().is_some_and(|n| n.id == p.resource);
                let rect_ok = p.rect.is_none_or(|r| finite(&r) && r[2] > 0. && r[3] > 0.);
                if !known || !rect_ok || p.page_index > 100_000 {
                    return Err(Error::new(0, "Invalid PDF placement"));
                }
            }
        }
        self.commit(Edit::InsertPages { at, pages, pdf })
    }
    fn find_matching_pdf(&self, bytes: &[u8]) -> Option<String> {
        for a in &self.scene.pdf_assets {
            if self.source.get(a.offset..a.offset + a.bytes) == Some(bytes) {
                return Some(a.id.clone());
            }
        }
        for (id, existing) in &self.added_pdfs {
            if existing.as_slice() == bytes {
                return Some(id.clone());
            }
        }
        None
    }
    pub fn pdf_resources(&self) -> Vec<(String, usize)> {
        let mut seen = std::collections::HashSet::new();
        let mut out = Vec::new();
        for a in &self.scene.pdf_assets {
            if seen.insert(a.id.clone()) {
                out.push((a.id.clone(), a.bytes));
            }
        }
        for edit in &self.history[..self.cursor] {
            let pdf = match edit {
                Edit::InsertPages { pdf: Some(p), .. }
                | Edit::SetPageBackground { pdf: Some(p), .. } => p,
                _ => continue,
            };
            if let Some(bytes) = self.added_pdf(&pdf.id) {
                if seen.insert(pdf.id.clone()) {
                    out.push((pdf.id.clone(), bytes.len()));
                }
            }
        }
        out
    }
    pub fn set_page_backgrounds(
        &mut self,
        mut pages: Vec<PageBackground>,
        mut pdf: Option<NewPdf>,
    ) -> Result<()> {
        if pages.is_empty() || pages.len() > 2000 {
            return Err(Error::new(0, "Invalid background change"));
        }
        let mut seen_slots = std::collections::HashSet::new();
        for change in &pages {
            self.page(change.page)?;
            if !seen_slots.insert(change.page) {
                return Err(Error::new(0, "Duplicate page in background change"));
            }
        }
        if let Some(incoming) = &pdf {
            let bytes = STANDARD
                .decode(&incoming.base64)
                .map_err(|e| Error::new(0, e.to_string()))?;
            if !bytes.starts_with(b"%PDF-")
                || incoming.id.is_empty()
                || incoming.id.len() > 64
                || !incoming
                    .id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
            {
                return Err(Error::new(0, "Invalid PDF background"));
            }
            if let Some(existing_id) = self.find_matching_pdf(&bytes) {
                for change in &mut pages {
                    if let Some(p) = &mut change.pdf {
                        if p.resource == incoming.id {
                            p.resource = existing_id.clone();
                        }
                    }
                }
                pdf = None;
            } else if self.has_pdf(&incoming.id) {
                return Err(Error::new(0, "Invalid PDF background"));
            }
        }
        for change in &pages {
            if !finite(&change.size) || change.size.iter().any(|v| *v < 10.) {
                return Err(Error::new(0, "Invalid page size"));
            }
            if let Some(p) = &change.pdf {
                let known =
                    self.has_pdf(&p.resource) || pdf.as_ref().is_some_and(|n| n.id == p.resource);
                let rect_ok = p.rect.is_none_or(|r| finite(&r) && r[2] > 0. && r[3] > 0.);
                if !known || !rect_ok || p.page_index > 100_000 {
                    return Err(Error::new(0, "Invalid PDF placement"));
                }
            }
        }
        self.commit(Edit::SetPageBackground { pages, pdf })
    }
    pub(crate) fn page_geometry(&self, slot: usize) -> Result<([f64; 2], Option<PdfBackground>)> {
        let p = self.page(slot)?;
        let (mut size, mut background) = (p.size, p.pdf_background.clone());
        for edit in &self.history[..self.cursor] {
            match edit {
                Edit::ResizePage {
                    page,
                    size: s,
                    pdf_rect,
                    ..
                } if *page == slot => {
                    size = *s;
                    if let (Some(b), Some(r)) = (background.as_mut(), pdf_rect) {
                        b.rect = *r;
                    }
                }
                Edit::SetPageBackground { pages, .. } => {
                    if let Some(change) = pages.iter().find(|c| c.page == slot) {
                        size = change.size;
                        background = change.pdf.as_ref().map(|p| PdfBackground {
                            resource_id: p.resource.clone(),
                            page_index: p.page_index,
                            rect: p.rect.unwrap_or([0., 0., size[0], size[1]]),
                        });
                    }
                }
                _ => {}
            }
        }
        Ok((size, background))
    }
    pub fn resize_page(
        &mut self,
        slot: usize,
        size: [f64; 2],
        pdf_rect: Option<[f64; 4]>,
    ) -> Result<()> {
        let (current, background) = self.page_geometry(slot)?;
        if !finite(&size)
            || size.iter().any(|v| *v < 10.)
            || pdf_rect
                .is_some_and(|r| !finite(&r) || r[2] <= 0. || r[3] <= 0. || background.is_none())
        {
            return Err(Error::new(0, "Invalid page size"));
        }
        if size == current && pdf_rect.is_none_or(|r| background.is_some_and(|b| b.rect == r)) {
            return Ok(());
        }
        self.commit(Edit::ResizePage {
            page: slot,
            size,
            pdf_rect,
            joined: false,
        })
    }
    pub fn resize_pages(&mut self, pages: &[PageResize]) -> Result<usize> {
        for (slot, size, pdf_rect) in pages {
            let (_, background) = self.page_geometry(*slot)?;
            if !finite(size)
                || size.iter().any(|v| *v < 10.)
                || pdf_rect.is_some_and(|r| {
                    !finite(&r) || r[2] <= 0. || r[3] <= 0. || background.is_none()
                })
            {
                return Err(Error::new(0, "Invalid page size"));
            }
        }
        let mut changed = 0;
        for (slot, size, pdf_rect) in pages {
            let before = self.cursor;
            self.resize_page(*slot, *size, *pdf_rect)?;
            if self.cursor > before {
                if changed > 0 {
                    if let Some(Edit::ResizePage { joined, .. }) = self.history.last_mut() {
                        *joined = true;
                    }
                }
                changed += 1;
            }
        }
        Ok(changed)
    }
    pub(crate) fn added_pdf(&self, id: &str) -> Option<&[u8]> {
        self.added_pdfs
            .iter()
            .find(|(key, _)| key == id)
            .map(|(_, bytes)| bytes.as_slice())
    }
    pub(crate) fn inserted_background(page: &NewPage) -> Vec<crate::Field> {
        match &page.pdf {
            Some(p) => {
                crate::native::pdf_background_fields(page.size, &p.resource, p.page_index, p.rect)
            }
            None => crate::native::blank_background_fields(page.size),
        }
    }
    pub(crate) fn inserted_spec(&self, slot: usize) -> Option<&NewPage> {
        let mut next = self.original_pages();
        for edit in &self.history {
            if let Edit::InsertPages { pages, .. } = edit {
                if slot < next + pages.len() {
                    return pages.get(slot - next);
                }
                next += pages.len();
            }
        }
        None
    }
    /// Words of handwriting written from Markdown on `slot`, if any.
    fn slot_words(&self, slot: usize) -> Vec<InkWord> {
        if slot < self.original_pages() {
            self.base_words.get(&slot).cloned().unwrap_or_default()
        } else {
            self.inserted_words
                .get(slot - self.original_pages())
                .cloned()
                .unwrap_or_default()
        }
    }
    /// Insert pages (and their PDFs, ink, images, text boxes and layers) from `other`
    /// at display position `at`. Returns the number of pages inserted.
    pub fn insert_note_pages(
        &mut self,
        at: usize,
        other: &Editor,
        from: Option<usize>,
        to: Option<usize>,
    ) -> Result<usize> {
        let order = other.page_order();
        if order.is_empty() {
            return Err(Error::new(0, "Imported note has no pages"));
        }
        if at > self.page_order().len() {
            return Err(Error::new(0, "Invalid page insertion"));
        }
        let start = from.unwrap_or(0).min(order.len() - 1);
        let end = to
            .unwrap_or(order.len() - 1)
            .min(order.len() - 1)
            .max(start);
        let slice = &order[start..=end];

        // Map source PDF resource IDs to either an existing matching PDF in `self` or a fresh ID.
        let mut pdf_map: std::collections::HashMap<String, String> =
            std::collections::HashMap::new();
        let mut new_pdfs: Vec<NewPdf> = Vec::new();
        let mut next_pdf_n = 1usize;
        let mut pages: Vec<NewPage> = Vec::with_capacity(slice.len());
        let mut extra_bgs: Vec<(usize, [f64; 2], PdfPlacement)> = Vec::new();

        for (idx, &src_slot) in slice.iter().enumerate() {
            let (size, bg) = other.page_geometry(src_slot)?;
            let mut placement = None;
            if let Some(b) = bg {
                let target_id = if let Some(mapped) = pdf_map.get(&b.resource_id) {
                    mapped.clone()
                } else {
                    let bytes = other.pdf_bytes(&b.resource_id)?;
                    let id = if let Some(existing) = self.find_matching_pdf(bytes) {
                        existing
                    } else {
                        let mut cand = format!("ext-pdf-{next_pdf_n}");
                        while self.has_pdf(&cand) || new_pdfs.iter().any(|p| p.id == cand) {
                            next_pdf_n += 1;
                            cand = format!("ext-pdf-{next_pdf_n}");
                        }
                        next_pdf_n += 1;
                        new_pdfs.push(NewPdf {
                            id: cand.clone(),
                            base64: STANDARD.encode(bytes),
                        });
                        cand
                    };
                    pdf_map.insert(b.resource_id.clone(), id.clone());
                    id
                };
                let p = PdfPlacement {
                    resource: target_id.clone(),
                    page_index: b.page_index,
                    rect: Some(b.rect),
                };
                // Edit::InsertPages carries at most one NewPdf; any additional PDFs are attached
                // right after via SetPageBackground.
                if new_pdfs.len() <= 1 || new_pdfs[0].id == target_id || self.has_pdf(&target_id) {
                    placement = Some(p);
                } else {
                    extra_bgs.push((idx, size, p));
                }
            }
            pages.push(NewPage {
                size,
                pdf: placement,
                words: other.slot_words(src_slot),
            });
        }

        let first_pdf = if new_pdfs.is_empty() {
            None
        } else {
            Some(new_pdfs.remove(0))
        };
        self.insert_pages(at, pages, first_pdf)?;

        // Attach any additional PDF resources (2nd+ distinct new PDF in `other`).
        for extra_pdf in new_pdfs {
            let bg_pages: Vec<PageBackground> = extra_bgs
                .iter()
                .filter(|(_, _, p)| p.resource == extra_pdf.id)
                .map(|(idx, size, p)| PageBackground {
                    page: self.slot(at + *idx).unwrap_or(0),
                    size: *size,
                    pdf: Some(p.clone()),
                })
                .collect();
            if !bg_pages.is_empty() {
                self.commit(Edit::SetPageBackground {
                    pages: bg_pages,
                    pdf: Some(extra_pdf),
                })?;
            }
        }

        // Copy missing visible, unlocked layers from `other` so items keep their layer structure.
        let other_layers = other.layers();
        for layer in &other_layers {
            if layer.visible && !layer.locked && !self.layers().iter().any(|l| l.id == layer.id) {
                let _ = self.set_layer(layer.clone());
            }
        }
        let fallback_layer = self
            .layers()
            .iter()
            .find(|l| l.visible && !l.locked)
            .map(|l| l.id)
            .unwrap_or(0);
        let resolve_layer = |editor: &Editor, id: u32| -> u32 {
            if editor
                .layers()
                .iter()
                .any(|l| l.id == id && l.visible && !l.locked)
            {
                id
            } else {
                fallback_layer
            }
        };

        // Copy ink, images and text boxes for each inserted page.
        for (idx, &src_slot) in slice.iter().enumerate() {
            let dst_slot = self.slot(at + idx)?;
            let deleted = other.deleted(src_slot);
            let mut adjustments = std::collections::HashMap::new();
            for edit in &other.history[..other.cursor] {
                if let Edit::Adjust {
                    page,
                    id,
                    adjustment,
                    ..
                } = edit
                {
                    if *page == src_slot {
                        adjustments.insert(id.as_str(), adjustment.clone());
                    }
                }
            }

            let src_page = other.page(src_slot)?;
            let mut lines_to_add: Vec<crate::editor::Line> = Vec::new();
            let mut images_to_add: Vec<crate::Image> = Vec::new();

            for item in &src_page.items {
                if deleted.contains(item.id.as_str()) {
                    continue;
                }
                let layer = resolve_layer(self, item.layer);
                let adj = adjustments.get(item.id.as_str());
                if let Some(stroke) = &item.stroke {
                    let width = (stroke.radius * 2.).clamp(0.25, 200.);
                    for (pts, _) in stroke.visible_runs() {
                        if pts.is_empty() {
                            continue;
                        }
                        for chunk in pts.chunks(8192) {
                            let mut line = crate::editor::Line {
                                points: chunk.to_vec(),
                                width,
                                rgba: stroke.style.rgba,
                                tool: stroke.style.tool,
                                layer,
                                square: false,
                                shape: None,
                                pressure: None,
                                under: stroke.style.tool == 1,
                                joined: false,
                                part: None,
                            };
                            if let Some(a) = adj {
                                line = crate::manipulation::adjusted_line(&line, a);
                            }
                            lines_to_add.push(line);
                        }
                    }
                } else if let Some(rt) = &item.text {
                    let text: String = rt
                        .runs
                        .iter()
                        .map(|r| r.text.as_str())
                        .collect::<String>()
                        .replace('\u{200b}', "");
                    if !text.trim().is_empty() {
                        let first = rt.runs.iter().find(|r| !r.text.is_empty());
                        let mut bounds = item.bounds;
                        if let Some(a) = adj {
                            bounds = adjusted_bounds(bounds, a);
                        }
                        if bounds[2] > 0. && bounds[3] > 0. {
                            let tb = crate::TextBox {
                                text,
                                font: first
                                    .map(|r| r.font_family.clone())
                                    .filter(|f| !f.is_empty())
                                    .unwrap_or_else(|| "Helvetica".to_owned()),
                                font_size: first.map_or(16., |r| r.font_size.clamp(0.5, 4000.)),
                                rgba: first.map_or([0., 0., 0., 1.], |r| r.rgba),
                                bold: first.is_some_and(|r| r.bold),
                                italic: first.is_some_and(|r| r.italic),
                                underline: first.is_some_and(|r| r.underline > 0),
                                strikethrough: first.is_some_and(|r| r.strikethrough > 0),
                                align: first.map_or(0, |r| r.alignment.min(2)),
                                math: false,
                                layout: None,
                                line_height: first
                                    .and_then(|r| (r.line_height > 0.).then_some(r.line_height)),
                                spans: Vec::new(),
                            };
                            images_to_add.push(crate::Image {
                                base64: String::new(),
                                mime: String::new(),
                                bounds,
                                layer,
                                joined: false,
                                under: false,
                                text: Some(tb),
                                part: None,
                            });
                        }
                    }
                } else if let Some((mime, base64)) = extract_data_image(&item.svg) {
                    let mut bounds = item.bounds;
                    if let Some(a) = adj {
                        bounds = adjusted_bounds(bounds, a);
                    }
                    if bounds[2] > 0. && bounds[3] > 0. {
                        images_to_add.push(crate::Image {
                            base64,
                            mime,
                            bounds,
                            layer,
                            joined: false,
                            under: false,
                            text: None,
                            part: None,
                        });
                    }
                }
            }

            for (id, line) in other.additions(src_slot) {
                if deleted.contains(id.as_str()) {
                    continue;
                }
                let mut cloned = line.clone();
                cloned.layer = resolve_layer(self, cloned.layer);
                if let Some(a) = adjustments.get(id.as_str()) {
                    cloned = crate::manipulation::adjusted_line(&cloned, a);
                }
                lines_to_add.push(cloned);
            }
            if !lines_to_add.is_empty() {
                self.add_lines(dst_slot, lines_to_add)?;
            }

            for (id, img) in other.images(src_slot) {
                if deleted.contains(id.as_str()) {
                    continue;
                }
                let mut cloned = img.clone();
                cloned.layer = resolve_layer(self, cloned.layer);
                if let Some(a) = adjustments.get(id.as_str()) {
                    cloned.bounds = adjusted_bounds(cloned.bounds, a);
                }
                images_to_add.push(cloned);
            }
            for img in images_to_add {
                let _ = self.add_image(dst_slot, img);
            }
        }

        Ok(slice.len())
    }
}

fn adjusted_bounds(bounds: [f64; 4], adj: &crate::Adjustment) -> [f64; 4] {
    let [x, y, w, h] = bounds;
    let nw = (w * adj.scale[0].abs()).max(1.);
    let nh = (h * adj.scale[1].abs()).max(1.);
    let cx = x + w / 2. + adj.translation[0];
    let cy = y + h / 2. + adj.translation[1];
    [cx - nw / 2., cy - nh / 2., nw, nh]
}

fn extract_data_image(svg: &str) -> Option<(String, String)> {
    let marker = "href=\"data:";
    let start = svg.find(marker)? + marker.len();
    let rest = &svg[start..];
    let end = rest.find('"')?;
    let data_url = &rest[..end];
    let (mime, b64) = data_url.split_once(";base64,")?;
    if matches!(
        mime,
        "image/png" | "image/jpeg" | "image/gif" | "image/webp"
    ) {
        Some((mime.to_owned(), b64.to_owned()))
    } else {
        None
    }
}

pub(crate) fn inserted_page_id(slot: usize, source_len: usize) -> String {
    format!("{:016X}{:016X}", source_len as u64, slot as u64 | 1 << 62)
}

fn blank_page(slot: usize, source_len: usize, page: &NewPage) -> Page {
    let [w, h] = page.size;
    let pdf_background = page.pdf.as_ref().map(|p| PdfBackground {
        resource_id: p.resource.clone(),
        page_index: p.page_index,
        rect: p.rect.unwrap_or([0., 0., w, h]),
    });
    Page {
        id: inserted_page_id(slot, source_len),
        size: page.size,
        warnings: Vec::new(),
        pdf_background,
        timings: Vec::new(),
        background: format!(
            "<g data-background=\"true\"><rect width=\"100%\" height=\"100%\" fill=\"{}\"/></g>",
            color(&[1., 1., 1., 1.])
        ),
        editable_id: String::new(),
        items: Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::order_between;
    #[test]
    fn order_keys_fall_strictly_between_neighbours() {
        assert_eq!(order_between("+E6h8MR", None).as_deref(), Some("+E6h8MS"));
        assert_eq!(order_between("+E6h8Mz", None).as_deref(), Some("+E6h8N0"));
        let cases = [
            ("+E1dL4a", Some("+E54oc9")),
            ("", Some("+FP1Upg")),
            ("+FP1Upg", Some("+FP1Uph")),
            ("+FP1Upg", None),
            ("00000000000000000001", Some("00000000000000000002")),
            ("a", Some("b")),
            ("a~", Some("b")),
            ("ab", Some("abc")),
            ("~~", None),
        ];
        for (a, b) in cases {
            let k = order_between(a, b).unwrap();
            assert!(k.as_str() > a, "{k} > {a}");
            if let Some(b) = b {
                assert!(k.as_str() < b, "{k} < {b}");
            }
            assert!(k.bytes().all(|c| (b'!'..=b'~').contains(&c)));
        }
        assert_eq!(order_between("b", Some("a")), None);
        assert_eq!(order_between("ab", Some("ab!")), None);
    }
    #[test]
    fn insert_note_pages_at_start_and_end_preserves_content_and_pdfs() {
        let mut base = crate::Editor::create_document("Base", &[[600., 800.]], b"").unwrap();
        let pdf = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF";
        let mut ext =
            crate::Editor::create_document("Ext", &[[500., 700.], [500., 700.]], pdf).unwrap();
        ext.add_line(
            0,
            crate::editor::Line {
                points: vec![[10., 10.], [50., 50.]],
                width: 2.,
                rgba: [0., 0., 0., 1.],
                tool: 0,
                layer: 0,
                square: false,
                shape: None,
                pressure: None,
                under: false,
                joined: false,
                part: None,
            },
        )
        .unwrap();
        let archived = ext.save_project_archive().unwrap();
        let reopened = crate::Editor::open_project_bytes(&archived).unwrap();

        let added_end = base.insert_note_pages(1, &reopened, None, None).unwrap();
        assert_eq!(added_end, 2);
        assert_eq!(base.page_order().len(), 3);

        let added_start = base
            .insert_note_pages(0, &reopened, Some(0), Some(0))
            .unwrap();
        assert_eq!(added_start, 1);
        assert_eq!(base.page_order().len(), 4);
        assert_eq!(
            base.page_geometry(base.slot(0).unwrap()).unwrap().0,
            [500., 700.]
        );
        assert_eq!(
            base.page_geometry(base.slot(1).unwrap()).unwrap().0,
            [600., 800.]
        );
        assert!(base
            .page_geometry(base.slot(0).unwrap())
            .unwrap()
            .1
            .is_some());
    }
}
