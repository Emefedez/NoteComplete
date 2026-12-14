use oblyx::doc::{
    Background, Document, ImageEl, Item, Page, PathEl, PdfBgEl, ShapeEl, ShapeKind, Stroke, TextBox,
};
use sdocx::{
    ArchiveResourceResolver, BoundingBox, Color, Document as SdocxDocument, NativeLine,
    NativeShape, ObjectRenderLayer, PageElement, PageMode, PageObject, PageObjectContent,
    PdfPaperRectangle, PlacedImage, RichTextBox, RichTextObjectContent, ShapePaint,
    ShapePaintSource,
};
use std::collections::HashMap;
use std::io::Cursor;

const A4_WIDTH_PT: f64 = 595.28;

pub fn is_sdocx(bytes: &[u8]) -> bool {
    if !bytes.starts_with(b"PK\x03\x04") {
        return false;
    }
    let slice = match sdocx::archive_zip_length(bytes) {
        Ok(len) if (len as usize) <= bytes.len() => &bytes[..len as usize],
        _ => bytes,
    };
    let Ok(zip) = zip::ZipArchive::new(Cursor::new(slice)) else {
        return false;
    };
    let mut has_note = false;
    let mut has_page = false;
    for name in zip.file_names() {
        if name == "note.note" || name == "pageIdInfo.dat" {
            has_note = true;
        } else if name.ends_with(".page") {
            has_page = true;
        }
        if has_note && has_page {
            return true;
        }
    }
    has_note || has_page
}

fn argb_to_rgba(argb: u32) -> [f32; 4] {
    let a = ((argb >> 24) & 0xff) as f32 / 255.0;
    let r = ((argb >> 16) & 0xff) as f32 / 255.0;
    let g = ((argb >> 8) & 0xff) as f32 / 255.0;
    let b = (argb & 0xff) as f32 / 255.0;
    [r, g, b, a]
}

fn color_rgb(c: Color) -> [f32; 3] {
    [c.r as f32 / 255.0, c.g as f32 / 255.0, c.b as f32 / 255.0]
}

fn paint_rgba(paint: &ShapePaint, source: Option<&ShapePaintSource>) -> [f32; 4] {
    match paint {
        ShapePaint::None => [0.0, 0.0, 0.0, 0.0],
        ShapePaint::Solid(argb) => argb_to_rgba(*argb),
        ShapePaint::Gradient => {
            if let Some(ShapePaintSource::Color(c)) = source {
                if let Some(stop) = c.stops.first() {
                    return argb_to_rgba(stop.argb);
                }
            }
            [0.5, 0.5, 0.5, 0.35]
        }
        ShapePaint::Unsupported { .. } => [0.0, 0.0, 0.0, 0.0],
        _ => [0.0, 0.0, 0.0, 0.0],
    }
}

fn is_valid_bbox(b: &BoundingBox) -> bool {
    b.x_min.is_finite()
        && b.y_min.is_finite()
        && b.x_max.is_finite()
        && b.y_max.is_finite()
        && b.x_max > b.x_min
        && b.y_max > b.y_min
}

fn pdf_rect(r: PdfPaperRectangle) -> Option<[f64; 4]> {
    let [l, t, ri, b] = match r {
        PdfPaperRectangle::Integer([l, t, ri, b]) => [l as f64, t as f64, ri as f64, b as f64],
        PdfPaperRectangle::LegacyFloatBits([l, t, ri, b]) => [
            f32::from_bits(l) as f64,
            f32::from_bits(t) as f64,
            f32::from_bits(ri) as f64,
            f32::from_bits(b) as f64,
        ],
        _ => return None,
    };
    if [l, t, ri, b].iter().all(|v| v.is_finite()) && ri > l && b > t {
        Some([l, t, ri - l, b - t])
    } else {
        None
    }
}

fn is_highlighter_pen(pen_name: Option<&str>) -> bool {
    pen_name.is_some_and(|name| {
        let lower = name.to_ascii_lowercase();
        lower.contains("marker") || lower.contains("highlighter")
    })
}

fn is_non_persistent_pen(pen_name: Option<&str>) -> bool {
    pen_name.is_some_and(|name| {
        let lower = name.to_ascii_lowercase();
        lower.contains("eraser") || lower.contains("selectpen") || lower.contains("laserpen")
    })
}

struct ConvertCtx<'a> {
    sdoc: &'a SdocxDocument,
    resolver: ArchiveResourceResolver<'a>,
    out_doc: Document,
    pt_per_px: f64,
    density: f64,
    next_att: usize,
    pdf_keys: HashMap<u32, String>,
    img_keys: HashMap<u32, String>,
}

impl<'a> ConvertCtx<'a> {
    fn new(sdoc: &'a SdocxDocument, pt_per_px: f64) -> Self {
        Self {
            sdoc,
            resolver: sdoc.metadata.archive_resource_resolver(),
            out_doc: Document::empty(),
            pt_per_px,
            density: f64::from(sdoc.metadata.document_density()).max(0.25),
            next_att: 0,
            pdf_keys: HashMap::new(),
            img_keys: HashMap::new(),
        }
    }

    fn pt(&self, v: f64) -> f32 {
        (v * self.pt_per_px) as f32
    }

    fn attach_pdf(&mut self, media_id: u32) -> Option<String> {
        if let Some(key) = self.pdf_keys.get(&media_id) {
            return Some(key.clone());
        }
        let resolved = self.resolver.resolve(media_id).ok()?;
        if !resolved.data.starts_with(b"%PDF-") {
            return None;
        }
        let key = format!("sdocx-pdf-{media_id}.pdf");
        self.out_doc
            .insert_attachment(key.clone(), resolved.data.to_vec());
        self.pdf_keys.insert(media_id, key.clone());
        Some(key)
    }

    fn attach_image_bytes(&mut self, bytes: &[u8]) -> Option<String> {
        if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") && !bytes.starts_with(b"\xff\xd8\xff") {
            return None;
        }
        let key = format!("sdocx-img-{}", self.next_att);
        self.next_att += 1;
        self.out_doc.insert_attachment(key.clone(), bytes.to_vec());
        Some(key)
    }

    fn attach_media_image(
        &mut self,
        media_index: Option<usize>,
        media_id: Option<u32>,
    ) -> Option<String> {
        if let Some(id) = media_id {
            if let Some(key) = self.img_keys.get(&id) {
                return Some(key.clone());
            }
        }
        let bytes: Option<&[u8]> = media_index
            .and_then(|idx| self.sdoc.metadata.media_assets.get(idx))
            .map(|asset| asset.data.as_slice())
            .or_else(|| {
                media_id
                    .and_then(|id| self.resolver.resolve(id).ok())
                    .map(|res| res.data)
            });
        let key = self.attach_image_bytes(bytes?)?;
        if let Some(id) = media_id {
            self.img_keys.insert(id, key.clone());
        }
        Some(key)
    }

    fn push_object(
        &mut self,
        obj: &PageObject,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        self.push_content(&obj.content, items, warn);
    }

    fn push_content(
        &mut self,
        content: &PageObjectContent,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        match content {
            PageObjectContent::Stroke(st) => self.push_stroke(st, items),
            PageObjectContent::Element(el) => self.push_element(el, items, warn),
            PageObjectContent::Container(children) => {
                for child in children {
                    self.push_object(child, items, warn);
                }
            }
            PageObjectContent::Descendant(inner) => self.push_content(inner, items, warn),
            _ => warn("Samsung Notes objects of an unsupported kind left out"),
        }
    }

    fn push_stroke(&self, st: &sdocx::Stroke, items: &mut Vec<Item>) {
        if let Some(rendering) = &st.rendering {
            if rendering.metadata.as_ref().is_some_and(|m| !m.visible) {
                return;
            }
            if rendering.properties.eraser || is_non_persistent_pen(rendering.pen_name.as_deref()) {
                return;
            }
        }
        if st.points.is_empty() {
            return;
        }
        let points: Vec<[f32; 2]> = st
            .points
            .iter()
            .filter(|p| p.x.is_finite() && p.y.is_finite())
            .map(|p| [self.pt(p.x), self.pt(p.y)])
            .collect();
        if points.is_empty() {
            return;
        }

        let mut rgba = st
            .rendering
            .as_ref()
            .and_then(|r| r.style.color_argb)
            .map(argb_to_rgba)
            .or_else(|| {
                st.color.map(|c| {
                    let [r, g, b] = color_rgb(c);
                    [r, g, b, 1.0]
                })
            })
            .unwrap_or([0.0, 0.0, 0.0, 1.0]);

        let pen_name = st.rendering.as_ref().and_then(|r| r.pen_name.as_deref());
        if is_highlighter_pen(pen_name) && rgba[3] >= 0.95 {
            rgba[3] = 0.45;
        }
        if rgba[3] < 0.004 {
            return;
        }

        let raw_width = if st.pen_width.is_finite() && st.pen_width > 0.0 {
            f64::from(st.pen_width)
        } else {
            st.rendering
                .as_ref()
                .and_then(|r| r.style.pen_size)
                .filter(|w| w.is_finite() && *w > 0.0)
                .map_or(2.0, f64::from)
        };
        let fixed = st
            .rendering
            .as_ref()
            .is_some_and(|r| r.properties.fixed_width);
        let width_px = if !fixed && !st.pressures.is_empty() {
            let mut ps: Vec<f64> = st
                .pressures
                .iter()
                .copied()
                .filter(|p| p.is_finite() && *p > 0.0)
                .collect();
            if ps.is_empty() {
                raw_width
            } else {
                ps.sort_by(|a, b| a.total_cmp(b));
                let median = ps[ps.len() / 2].clamp(0.35, 1.0);
                raw_width * median
            }
        } else {
            raw_width
        };

        items.push(Item::Stroke(Stroke {
            points,
            width: self.pt(width_px).max(0.2),
            rgba,
            dash: None,
            parented: false,
        }));
    }

    fn push_element(
        &mut self,
        el: &PageElement,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        match el {
            PageElement::Image { bbox, media_index } => {
                self.push_image_box(*bbox, Some(*media_index), None, items, warn);
            }
            PageElement::PlacedImage(im) | PageElement::FormulaImage(im) => {
                self.push_placed_image(im, items, warn);
            }
            PageElement::TextBox(rtb) => {
                self.push_text_box(rtb, items, warn);
            }
            PageElement::Shape(sh) => {
                self.push_shape(sh, items, warn);
            }
            PageElement::Line(ln) => {
                self.push_line(ln, items);
            }
            _ => warn("Samsung Notes elements of an unsupported kind left out"),
        }
    }

    fn push_placed_image(
        &mut self,
        im: &PlacedImage,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        self.push_image_box(im.bbox, im.media_index, im.media_id, items, warn);
    }

    fn push_image_box(
        &mut self,
        bbox: BoundingBox,
        media_index: Option<usize>,
        media_id: Option<u32>,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        if !is_valid_bbox(&bbox) {
            return;
        }
        let Some(key) = self.attach_media_image(media_index, media_id) else {
            warn("Samsung Notes pictures in an unsupported or missing format left out");
            return;
        };
        items.push(Item::Image(ImageEl {
            attachment: key,
            x: self.pt(bbox.x_min),
            y: self.pt(bbox.y_min),
            w: self.pt(bbox.x_max - bbox.x_min).max(1.0),
            h: self.pt(bbox.y_max - bbox.y_min).max(1.0),
            from_frame: false,
            bytes: None,
        }));
    }

    fn push_shape(
        &mut self,
        sh: &NativeShape,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        if !sh.metadata.visible {
            return;
        }
        let bbox = if is_valid_bbox(&sh.geometry_bbox) {
            sh.geometry_bbox
        } else if is_valid_bbox(&sh.drawn_bbox) {
            sh.drawn_bbox
        } else {
            return;
        };
        let x = self.pt(bbox.x_min);
        let y = self.pt(bbox.y_min);
        let w = self.pt(bbox.x_max - bbox.x_min);
        let h = self.pt(bbox.y_max - bbox.y_min);
        let fill = paint_rgba(&sh.fill, sh.fill_source.as_ref());
        let stroke = paint_rgba(&sh.style.paint, sh.style.paint_source.as_ref());
        let width = self.pt(f64::from(sh.style.width).max(0.5));
        let rotation = if sh.rotation_degrees.is_finite() {
            sh.rotation_degrees.to_radians()
        } else {
            0.0
        };

        let (kind, sx, sy, sw, sh_h, points) = match sh.shape_type {
            1 => (
                ShapeKind::Ellipse,
                x + w * 0.5,
                y + h * 0.5,
                w * 0.5,
                h * 0.5,
                Vec::new(),
            ),
            2 => (ShapeKind::Triangle, x, y, w, h, Vec::new()),
            3 => (
                ShapeKind::Polygon,
                x,
                y,
                w,
                h,
                vec![[x, y], [x + w, y + h], [x, y + h]],
            ),
            4 => (ShapeKind::Rect, x, y, w, h, Vec::new()),
            8 => (ShapeKind::Diamond, x, y, w, h, Vec::new()),
            _ => {
                warn("Samsung Notes shapes of an unsupported template approximated as rectangles");
                (ShapeKind::Rect, x, y, w, h, Vec::new())
            }
        };

        items.push(Item::Shape(ShapeEl {
            kind,
            x: sx,
            y: sy,
            w: sw,
            h: sh_h,
            points,
            rotation,
            fill,
            stroke,
            width,
            dash: None,
            radius: 0.0,
            uuid: None,
            from_f9: false,
        }));

        if let Some(rtb) = &sh.text {
            let mut inner = (**rtb).clone();
            if !is_valid_bbox(&inner.bbox) {
                inner.bbox = bbox;
            }
            self.push_text_box(&inner, items, warn);
        }
    }

    fn push_line(&self, ln: &NativeLine, items: &mut Vec<Item>) {
        if !ln.metadata.visible {
            return;
        }
        let rgba = paint_rgba(&ln.style.paint, ln.style.paint_source.as_ref());
        if rgba[3] < 0.004 {
            return;
        }
        let mut pts = Vec::with_capacity(ln.control_points.len() + 2);
        if ln.begin[0].is_finite() && ln.begin[1].is_finite() {
            pts.push([self.pt(ln.begin[0]), self.pt(ln.begin[1])]);
        }
        for cp in &ln.control_points {
            if cp[0].is_finite() && cp[1].is_finite() {
                pts.push([self.pt(cp[0]), self.pt(cp[1])]);
            }
        }
        if ln.end[0].is_finite() && ln.end[1].is_finite() {
            pts.push([self.pt(ln.end[0]), self.pt(ln.end[1])]);
        }
        if pts.len() < 2 {
            return;
        }
        let width = self.pt(f64::from(ln.style.width).max(0.5));
        let head = if ln.style.end_arrow[0] != 0 {
            let a = pts[pts.len() - 2];
            let t = pts[pts.len() - 1];
            let (dx, dy) = (t[0] - a[0], t[1] - a[1]);
            let len = dx.hypot(dy).max(1e-6);
            let (ux, uy, k) = (dx / len, dy / len, (width * 4.0).max(8.0));
            Some([
                t,
                [t[0] - k * ux + k * 0.5 * uy, t[1] - k * uy - k * 0.5 * ux],
                [t[0] - k * ux - k * 0.5 * uy, t[1] - k * uy + k * 0.5 * ux],
            ])
        } else {
            None
        };
        items.push(Item::Path(PathEl {
            points: pts,
            head,
            width,
            rgba,
        }));
    }

    fn push_text_box(
        &mut self,
        rtb: &RichTextBox,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        for span in &rtb.object_spans {
            let Some(content) = &span.content else {
                continue;
            };
            match content {
                RichTextObjectContent::Image(im) => self.push_placed_image(im, items, warn),
                RichTextObjectContent::Table(table) => {
                    self.push_table(table, rtb.bbox, items, warn)
                }
                RichTextObjectContent::CodeBlock(code) => {
                    let fallback_bbox = if is_valid_bbox(&code.bbox) {
                        code.bbox
                    } else {
                        rtb.bbox
                    };
                    if let Some(title) = &code.title {
                        let mut t = title.clone();
                        if !is_valid_bbox(&t.bbox) {
                            t.bbox = fallback_bbox;
                        }
                        self.push_text_box(&t, items, warn);
                    }
                    if let Some(body) = &code.body {
                        let mut b = body.clone();
                        if !is_valid_bbox(&b.bbox) {
                            b.bbox = fallback_bbox;
                        }
                        self.push_text_box(&b, items, warn);
                    }
                }
                _ => warn("Samsung Notes embedded text objects left out"),
            }
        }

        let cleaned: String = rtb.text.chars().filter(|&c| c != '\u{FFFC}').collect();
        if cleaned.trim().is_empty() {
            return;
        }

        let font_size_px = f64::from(
            rtb.font_size
                .filter(|s| s.is_finite() && *s > 0.0)
                .unwrap_or(14.0),
        ) * self.density;
        let size = self.pt(font_size_px).clamp(6.0, 200.0);

        let (ml, mt) = rtb.margins.map_or((0.0, 0.0), |m| {
            (f64::from(m[0]).max(0.0), f64::from(m[1]).max(0.0))
        });
        let x = if rtb.bbox.x_min.is_finite() {
            self.pt(rtb.bbox.x_min + ml)
        } else {
            24.0
        };
        let y = if rtb.bbox.y_min.is_finite() {
            self.pt(rtb.bbox.y_min + mt) + size
        } else {
            24.0 + size
        };

        let rgb = rtb.color.map(color_rgb).unwrap_or([0.0, 0.0, 0.0]);
        let bold = rtb.runs.iter().any(|r| r.bold && r.end > r.start);

        items.push(Item::Text(TextBox {
            x,
            y,
            size,
            text: cleaned,
            font: None,
            rgb,
            bold,
        }));
    }

    fn push_table(
        &mut self,
        table: &sdocx::RichTextTable,
        fallback_bbox: BoundingBox,
        items: &mut Vec<Item>,
        warn: &mut dyn FnMut(&'static str),
    ) {
        let origin = if is_valid_bbox(&table.bbox) {
            table.bbox
        } else {
            fallback_bbox
        };
        let mut row_y = origin.y_min;
        let border_rgba = [0.65, 0.65, 0.65, 1.0];
        for row in &table.rows {
            let row_h = if row.height.is_finite() && row.height > 0.0 {
                f64::from(row.height)
            } else {
                32.0 * self.density
            };
            for cell in &row.cells {
                let cell_bbox = if is_valid_bbox(&cell.bbox) {
                    cell.bbox
                } else {
                    let col_x: f64 = table
                        .column_widths
                        .iter()
                        .take(cell.column_index as usize)
                        .map(|w| f64::from(*w).max(20.0))
                        .sum();
                    let span = cell.column_span.max(1) as usize;
                    let col_w: f64 = table
                        .column_widths
                        .iter()
                        .skip(cell.column_index as usize)
                        .take(span)
                        .map(|w| f64::from(*w).max(20.0))
                        .sum();
                    let col_w = if col_w > 0.0 {
                        col_w
                    } else {
                        80.0 * self.density
                    };
                    BoundingBox {
                        x_min: origin.x_min + col_x,
                        y_min: row_y,
                        x_max: origin.x_min + col_x + col_w,
                        y_max: row_y + row_h,
                    }
                };

                let x0 = self.pt(cell_bbox.x_min);
                let y0 = self.pt(cell_bbox.y_min);
                let x1 = self.pt(cell_bbox.x_max);
                let y1 = self.pt(cell_bbox.y_max);
                items.push(Item::Path(PathEl {
                    points: vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]],
                    head: None,
                    width: 0.75,
                    rgba: border_rgba,
                }));

                let mut cell_text = cell.content.clone();
                if !is_valid_bbox(&cell_text.bbox) {
                    cell_text.bbox = BoundingBox {
                        x_min: cell_bbox.x_min + 4.0 * self.density,
                        y_min: cell_bbox.y_min + 4.0 * self.density,
                        x_max: cell_bbox.x_max,
                        y_max: cell_bbox.y_max,
                    };
                }
                self.push_text_box(&cell_text, items, warn);
            }
            row_y += row_h;
        }
    }
}

pub fn pages(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool), String> {
    let sdoc = sdocx::parse_bytes(bytes).map_err(|e| match e {
        sdocx::Error::ProtectedDocument => {
            "Samsung Notes: password-protected notes are not supported".to_owned()
        }
        other => format!("Samsung Notes: {other}"),
    })?;
    let layout = sdocx::layout_document(&sdoc);
    if layout.pages.is_empty() {
        return Err("Samsung Notes: the notebook has no pages".into());
    }

    let ref_width = sdoc
        .metadata
        .default_page_dimensions
        .map(|(w, h)| match sdoc.metadata.orientation() {
            Some(sdocx::DocumentOrientation::Landscape) => h,
            _ => w,
        })
        .filter(|&w| w > 0)
        .unwrap_or_else(|| layout.pages[0].page.width.max(100));
    let pt_per_px = A4_WIDTH_PT / f64::from(ref_width);
    let is_canvas = sdoc.metadata.page_mode() == Some(PageMode::ContinuousCanvas);

    let mut ctx = ConvertCtx::new(&sdoc, pt_per_px);
    let mut out_pages = Vec::with_capacity(layout.pages.len());

    for (page_idx, lp) in layout.pages.iter().enumerate() {
        let sp = &lp.page;
        let page_w = ctx.pt(f64::from(sp.width.max(100)));
        let page_h = ctx.pt(f64::from(sp.height.max(100)));
        let mut items = Vec::new();

        // 1. Page background: PDF paper > background image > solid page color
        let mut has_pdf = false;
        if let Some(pdf_records) = &sp.background.pdf_paper {
            if let Some(rec) = pdf_records
                .iter()
                .find(|r| r.media_id >= 0 && r.page_index >= 0)
            {
                if let Some(key) = ctx.attach_pdf(rec.media_id as u32) {
                    let (x, y, w, h) = match pdf_rect(rec.rectangle) {
                        Some([rx, ry, rw, rh]) => (ctx.pt(rx), ctx.pt(ry), ctx.pt(rw), ctx.pt(rh)),
                        None => (0.0, 0.0, page_w, page_h),
                    };
                    items.push(Item::PdfBackground(PdfBgEl {
                        attachment: key,
                        pdf_page: (rec.page_index as u64) + 1,
                        x,
                        y,
                        w,
                        h,
                        src_w: w,
                        src_h: h,
                    }));
                    has_pdf = true;
                }
            }
        }

        if !has_pdf {
            if let Some(bg_color) = sp.background_color.or(sdoc.metadata.background_color) {
                if bg_color.r < 250 || bg_color.g < 250 || bg_color.b < 250 {
                    items.push(Item::Background(Background {
                        rects: vec![(0.0, 0.0, page_w, page_h, color_rgb(bg_color))],
                    }));
                }
            }
            if let Some(img_id) = sp.background.image_id {
                if let Some(key) = ctx.attach_media_image(None, Some(img_id)) {
                    items.push(Item::Image(ImageEl {
                        attachment: key,
                        x: 0.0,
                        y: 0.0,
                        w: page_w,
                        h: page_h,
                        from_frame: false,
                        bytes: None,
                    }));
                }
            }
        }

        // 2. Note title on the first page, if present and non-empty
        if page_idx == 0 {
            if let Some(title) = &sdoc.metadata.note_title {
                if !title.text.trim().is_empty() {
                    ctx.push_text_box(title, &mut items, warn);
                }
            }
        }

        // 3. Page objects in render-layer pass order: Base -> Top -> Masking
        for pass in 0..3u8 {
            for obj in &sp.objects {
                let obj_pass = match obj.render_layer {
                    ObjectRenderLayer::Top => 1,
                    ObjectRenderLayer::Masking => 2,
                    _ => 0,
                };
                if obj_pass == pass {
                    ctx.push_object(obj, &mut items, warn);
                }
            }
        }

        let mut page = Page::new(
            if sp.uuid.is_empty() {
                format!("sdocx-{page_idx}")
            } else {
                sp.uuid.clone()
            },
            items,
        );
        page.width = page_w;
        page.height = page_h;
        out_pages.push(page);
    }

    Ok((ctx.out_doc, out_pages, is_canvas))
}
