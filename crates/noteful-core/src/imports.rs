use crate::{
    editor::Edit,
    export::{collection, f},
    Editor, Error, Result, WireValue as V,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Image {
    pub base64: String,
    pub mime: String,
    pub bounds: [f64; 4],
    pub layer: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<TextBox>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub joined: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<crate::Part>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub under: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct TextLayout {
    pub wrap: bool,
    pub width: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct TextBox {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layout: Option<TextLayout>,
    pub text: String,
    pub font_size: f64,
    pub rgba: [f64; 4],
    #[serde(default)]
    pub bold: bool,
    #[serde(default)]
    pub italic: bool,
    #[serde(default = "default_font")]
    pub font: String,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub align: u64,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub underline: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub strikethrough: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub math: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line_height: Option<f64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub spans: Vec<Span>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Span {
    pub len: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bold: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub italic: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rgba: Option<[f64; 4]>,
}
fn font_ok(font: &str) -> bool {
    !font.is_empty()
        && font.len() <= 64
        && font
            .chars()
            .all(|c| c.is_alphanumeric() || " -_.".contains(c))
}
fn rgba_ok(rgba: &[f64; 4]) -> bool {
    rgba.iter().all(|n| n.is_finite() && (0.0..=1.).contains(n))
}
struct Part<'a> {
    text: String,
    font: &'a str,
    bold: bool,
    italic: bool,
    rgba: [f64; 4],
}
fn default_font() -> String {
    "Helvetica".into()
}
fn is_zero(n: &u64) -> bool {
    *n == 0
}
impl TextBox {
    fn valid(&self) -> bool {
        !self.text.trim().is_empty()
            && self.layout.as_ref().is_none_or(|l| {
                l.width.is_finite()
                    && l.width > 0.
                    && l.source.as_ref().is_none_or(|s| s.len() <= 200_000)
            })
            && font_ok(&self.font)
            && self.text.len() <= 200_000
            && (self.spans.is_empty()
                || self.spans.len() <= 20_000
                    && self.spans.iter().all(|s| {
                        s.len > 0
                            && s.font.as_deref().is_none_or(font_ok)
                            && s.rgba.as_ref().is_none_or(rgba_ok)
                    })
                    && self.spans.iter().map(|s| s.len).sum::<usize>() == self.text.chars().count())
            && self.align <= 2
            && self.font_size.is_finite()
            && (0.5..=4000.).contains(&self.font_size)
            && self.line_height.is_none_or(|h| {
                h.is_finite() && h >= self.font_size * 0.5 && h <= self.font_size * 6.
            })
            && rgba_ok(&self.rgba)
    }
    fn parts(&self) -> Vec<Part<'_>> {
        let base = |text: String| Part {
            text,
            font: &self.font,
            bold: self.bold,
            italic: self.italic,
            rgba: self.rgba,
        };
        if self.spans.is_empty() {
            return vec![base(self.text.clone())];
        }
        let mut chars = self.text.chars();
        self.spans
            .iter()
            .map(|s| Part {
                text: chars.by_ref().take(s.len).collect(),
                font: s.font.as_deref().unwrap_or(&self.font),
                bold: s.bold.unwrap_or(self.bold),
                italic: s.italic.unwrap_or(self.italic),
                rgba: s.rgba.unwrap_or(self.rgba),
            })
            .collect()
    }
    fn rich_text(&self, clock: u64) -> Vec<crate::Field> {
        let floats = |v: &[f64]| V::Array(v.iter().map(|n| V::Float(*n)).collect());
        let mut run_keys = vec![13, 10, 6, 2, 3];
        let mut decoration = vec![];
        for (key, value) in [
            (4, u64::from(self.underline)),
            (5, u64::from(self.strikethrough)),
            (8, self.align),
        ] {
            if value != 0 {
                run_keys.push(key);
                decoration.push(V::UInt(value));
            }
        }
        if self.line_height.is_some() {
            run_keys.push(11);
        }
        run_keys.push(9);
        let parts = self.parts();
        let (mut strings, mut counts, mut keys) = (vec![], vec![], vec![]);
        let (mut fonts, mut flags, mut colors, mut decorations, mut paragraphs, mut numbers) =
            (vec![], vec![], vec![], vec![], vec![], vec![]);
        for part in &parts {
            strings.push(V::Text(part.text.clone()));
            counts.push(V::UInt(run_keys.len() as u64));
            keys.extend(run_keys.iter().map(|k| V::UInt(*k)));
            fonts.push(V::Text(part.font.to_owned()));
            flags.extend([
                V::UInt(u64::from(part.bold)),
                V::UInt(u64::from(part.italic)),
            ]);
            colors.push(V::Fields(vec![f(0, 0x420, floats(&part.rgba))]));
            decorations.extend(decoration.iter().cloned());
            paragraphs.push(V::Fields(vec![f(1, 0x407, V::Array(vec![]))]));
            numbers.push(self.font_size);
            if let Some(h) = self.line_height {
                numbers.push(h);
            }
        }
        strings.push(V::Text("\u{200b}".into()));
        counts.push(V::UInt(1));
        keys.push(V::UInt(10));
        numbers.push(self.font_size);
        vec![
            f(1, 2, V::UInt(clock)),
            f(2, 0x405, V::Array(strings)),
            f(3, 0x402, V::Array(counts)),
            f(4, 0x414, V::Array(keys)),
            f(5, 0x405, V::Array(fonts)),
            f(6, 0x401, V::Array(flags)),
            f(7, 0x407, V::Array(colors)),
            f(8, 0x402, V::Array(decorations)),
            f(9, 0x407, V::Array(paragraphs)),
            f(10, 0x420, floats(&numbers)),
        ]
    }
}
impl Image {
    pub(crate) fn bytes(&self) -> Result<Vec<u8>> {
        let bytes = STANDARD
            .decode(&self.base64)
            .map_err(|e| Error::new(0, e.to_string()))?;
        let valid = match self.mime.as_str() {
            "image/png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
            "image/jpeg" => bytes.starts_with(b"\xff\xd8\xff"),
            "image/gif" => bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a"),
            "image/webp" => {
                bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP"
            }
            _ => false,
        };
        if !valid {
            return Err(Error::new(
                0,
                "Unsupported image data; use PNG, JPEG, GIF or WebP",
            ));
        }
        Ok(bytes)
    }
    fn text_json(&self, text: &TextBox) -> serde_json::Value {
        let [x, y, w, h] = self.bounds;
        let rich: Vec<_> = text.rich_text(0);
        json!({"2":{"1":[x+w/2.,y+h/2.,w,h,0.]},"4":self.layer,"6":{"1":2,"2":[w,h],"4":crate::scene::fields_json(&rich)}})
    }
    pub(crate) fn item(&self, id: String) -> crate::scene::Item {
        let [x, y, w, h] = self.bounds;
        if let Some(text) = &self.text {
            let object = self.text_json(text);
            if let Ok(mut item) = crate::scene::object(&object, None, 0) {
                item.id = id;
                item.layer = self.layer;
                return item;
            }
        }
        crate::scene::Item {
            id: id.clone(), stroke: None,
            object: Some(json!({"1":id,"2":{"1":[x+w/2.,y+h/2.,w,h,0.]},"4":self.layer,"6":{"1":1,"2":[w,h]}})),
            bounds:self.bounds, hit:vec![], radius:0., z:0, layer:self.layer, text:None,
            svg:format!("<image x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" preserveAspectRatio=\"none\" href=\"data:{};base64,{}\"/>",self.mime,self.base64),
        }
    }
    pub(crate) fn native_object(
        &self,
        id: &str,
        resource: &str,
        z: u64,
        adjustment: Option<&crate::Adjustment>,
        time: u64,
    ) -> Vec<crate::Field> {
        let a = adjustment.cloned().unwrap_or_default();
        let [x, y, w, h] = self.bounds;
        if let Some(text) = &self.text {
            let clocked = |tag, ty, value| {
                let mut field = f(tag, ty, value);
                field.clock = Some(time);
                field
            };
            let rect = [
                x + w / 2. + a.translation[0],
                y + h / 2. + a.translation[1],
                w * a.scale[0],
                h * a.scale[1],
                a.rotation.to_radians(),
            ];
            return vec![
                f(1, 5, V::Text(id.into())),
                clocked(
                    2,
                    0x807,
                    V::Fields(vec![f(
                        1,
                        0x420,
                        V::Array(rect.into_iter().map(V::Float).collect()),
                    )]),
                ),
                clocked(4, 0x812, V::UInt(self.layer as u64)),
                clocked(5, 0x802, V::UInt(z)),
                f(
                    6,
                    7,
                    V::Fields(vec![
                        f(22, 2, V::UInt(288)),
                        f(1, 2, V::UInt(2)),
                        clocked(2, 0x821, V::Pair([w, h])),
                        f(4, 7, V::Fields(text.rich_text(time))),
                        clocked(9, 0x807, V::Fields(vec![f(0, 2, V::UInt(0))])),
                        clocked(19, 0x807, V::Fields(vec![f(0, 2, V::UInt(1))])),
                        clocked(20, 0x820, V::Float(0.)),
                        clocked(21, 0x820, V::Float(0.)),
                    ]),
                ),
                clocked(7, 0x805, V::Text(String::new())),
                clocked(8, 0x820, V::Float(1.)),
                clocked(9, 0x811, V::UInt(0)),
                f(10, 2, V::UInt(time)),
            ];
        }
        vec![
            f(1, 5, V::Text(id.into())),
            f(
                2,
                7,
                V::Fields(vec![f(
                    1,
                    0x404,
                    V::Array(
                        [
                            x + w / 2. + a.translation[0],
                            y + h / 2. + a.translation[1],
                            w * a.scale[0],
                            h * a.scale[1],
                            a.rotation.to_radians(),
                        ]
                        .into_iter()
                        .map(V::Float)
                        .collect(),
                    ),
                )]),
            ),
            f(4, 0x12, V::UInt(self.layer as u64)),
            f(5, 2, V::UInt(z)),
            f(
                6,
                7,
                V::Fields(
                    vec![
                        f(1, 1, V::UInt(1)),
                        f(2, 0x21, V::Pair([w, h])),
                        f(10, 5, V::Text(resource.into())),
                    ]
                    .into_iter()
                    .chain(a.locked.filter(|l| *l).map(|_| f(21, 0x801, V::UInt(1))))
                    .chain(a.crop.map(|c| f(12, 7, crate::export::crop_outline(c))))
                    .collect(),
                ),
            ),
            f(8, 4, V::Float(1.)),
            f(9, 1, V::UInt(0)),
        ]
    }
}
impl Editor {
    pub fn add_image(&mut self, page: usize, image: Image) -> Result<()> {
        self.page(page)?;
        if image.part.as_ref().is_some_and(|p| !p.valid()) {
            return Err(Error::new(0, "Invalid graph, table or prefab part"));
        }
        match &image.text {
            Some(text) if text.valid() && image.base64.is_empty() && image.mime.is_empty() => {}
            Some(_) => return Err(Error::new(0, "Invalid text box")),
            None => {
                image.bytes()?;
            }
        }
        if image.bounds.iter().any(|v| !v.is_finite() || v.abs() > 1e6)
            || image.bounds[2] <= 0.
            || image.bounds[3] <= 0.
            || !self
                .layers()
                .iter()
                .any(|l| l.id == image.layer && l.visible && !l.locked)
        {
            return Err(Error::new(0, "Invalid image geometry or locked layer"));
        }
        self.commit(Edit::Image { page, image })
    }
    pub(crate) fn images(&self, page: usize) -> impl Iterator<Item = (String, &Image)> {
        let mut edited = std::collections::HashMap::new();
        for edit in &self.history[..self.cursor] {
            if let Edit::Retext { page: p, id, image } = edit {
                if *p == page {
                    edited.insert(id.as_str(), image);
                }
            }
        }
        self.history[..self.cursor]
            .iter()
            .enumerate()
            .filter_map(move |(i, edit)| match edit {
                Edit::Image { page: p, image } if *p == page => {
                    let id = format!("image:{i}");
                    let image = edited.get(id.as_str()).copied().unwrap_or(image);
                    Some((id, image))
                }
                _ => None,
            })
    }
    pub fn edit_text(
        &mut self,
        page: usize,
        id: &str,
        text: TextBox,
        size: [f64; 2],
    ) -> Result<()> {
        self.editable_layer(page, id)?;
        if !text.valid() || size.iter().any(|v| !v.is_finite() || *v <= 0. || *v > 1e6) {
            return Err(Error::new(0, "Invalid text box"));
        }
        let existing = self
            .images(page)
            .find(|(key, _)| key == id)
            .map(|(_, image)| image.clone())
            .filter(|image| image.text.is_some());
        if let Some(mut image) = existing {
            if image.text.as_ref() == Some(&text) && [image.bounds[2], image.bounds[3]] == size {
                return Ok(());
            }
            image.text = Some(text);
            image.bounds[2] = size[0];
            image.bounds[3] = size[1];
            return self.commit(Edit::Retext {
                page,
                id: id.to_owned(),
                image,
            });
        }
        let imported_layer = self
            .page(page)?
            .items
            .iter()
            .find(|i| i.id == id && i.text.is_some())
            .map(|i| i.layer)
            .ok_or_else(|| Error::new(0, "Not a text box"))?;
        let [bx, by, _, _] = self.current_bounds(page, id)?;
        let image = Image {
            base64: String::new(),
            mime: String::new(),
            bounds: [bx, by, size[0], size[1]],
            layer: imported_layer,
            joined: true,
            part: None,
            under: false,
            text: Some(text),
        };
        self.commit(Edit::Erase {
            page,
            ids: vec![id.to_owned()],
            joined: false,
        })?;
        self.commit(Edit::Image { page, image })
    }
    pub fn create_document(title: &str, sizes: &[[f64; 2]], pdf: &[u8]) -> Result<Self> {
        let pages: Vec<([f64; 2], Option<u64>)> = sizes
            .iter()
            .enumerate()
            .map(|(i, s)| (*s, (!pdf.is_empty()).then_some(i as u64)))
            .collect();
        Self::create_document_with(
            title,
            &pages,
            pdf,
            "imported-pdf",
            crate::native::NATIVE_VERSION,
        )
    }
    pub fn create_document_with(
        title: &str,
        pages: &[([f64; 2], Option<u64>)],
        pdf: &[u8],
        pdf_id: &str,
        version: f64,
    ) -> Result<Self> {
        let sizes: Vec<[f64; 2]> = pages.iter().map(|p| p.0).collect();
        let sizes = &sizes[..];
        if sizes.is_empty()
            || sizes.len() > 2000
            || title.len() > 512
            || !(1.0..=9.).contains(&version)
            || pdf_id.is_empty()
            || !pdf_id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-')
            || pages.iter().any(|p| p.1.is_some()) && pdf.is_empty()
            || sizes
                .iter()
                .flatten()
                .any(|v| !v.is_finite() || *v <= 0. || *v > 1e6)
        {
            return Err(Error::new(0, "Invalid document page sizes"));
        }
        if !pdf.is_empty() && !pdf.starts_with(b"%PDF-") {
            return Err(Error::new(0, "Invalid PDF header"));
        }
        let clock = crate::native::APPLE_CLOCK_US;
        let mut note_seed = Vec::from(title.as_bytes());
        note_seed.extend_from_slice(&(pages.len() as u64).to_be_bytes());
        for s in sizes {
            note_seed.extend_from_slice(&s[0].to_be_bytes());
            note_seed.extend_from_slice(&s[1].to_be_bytes());
        }
        note_seed.extend_from_slice(&(pdf.len() as u64).to_be_bytes());
        let note_id = crate::native::deterministic_uuid(&note_seed);
        let cover_id = crate::native::deterministic_uuid(format!("cover:{note_id}").as_bytes());

        let mut blank_sizes: Vec<[f64; 2]> = Vec::new();
        for (size, pdf_page) in pages {
            if pdf_page.is_none() && !blank_sizes.contains(size) {
                blank_sizes.push(*size);
            }
        }
        let blank_pdf =
            (!blank_sizes.is_empty()).then(|| crate::ink::paper::blank_pdf(&blank_sizes));
        let blank_pdf_id = if pdf_id == "blank-paper" {
            "blank-paper-0"
        } else {
            "blank-paper"
        };

        let mut records = collection(5);
        let mut page_records: Vec<V> = Vec::with_capacity(pages.len());
        let mut page_ids: Vec<V> = Vec::with_capacity(pages.len());
        for (i, (size, pdf_page)) in pages.iter().enumerate() {
            let (bg_res, bg_index) = match pdf_page {
                Some(index) => (pdf_id, *index),
                None => {
                    let b_idx = blank_sizes.iter().position(|s| s == size).unwrap_or(0) as u64;
                    (blank_pdf_id, b_idx)
                }
            };
            let background = crate::native::pdf_background_fields(*size, bg_res, bg_index, None);
            let page_id =
                crate::native::deterministic_uuid(format!("page:{note_id}:{i}").as_bytes());
            let link_uuid =
                crate::native::deterministic_uuid(format!("page-link:{note_id}:{i}").as_bytes());
            page_ids.push(V::Text(page_id.clone()));
            page_records.push(V::Fields(crate::native::page_record_fields(
                page_id,
                String::new(),
                background,
                format!("{i:020}"),
                link_uuid,
                clock,
            )));
        }
        for field in &mut records {
            field.value = match field.tag {
                0 => V::Array(page_records.clone()),
                1 => V::Array(page_ids.clone()),
                2 => V::Array(vec![V::UInt(clock); sizes.len()]),
                _ => V::Array(vec![V::UInt(1); sizes.len()]),
            };
        }
        let doc_uuid6 = crate::native::deterministic_uuid(format!("doc6:{note_id}").as_bytes());
        let drawing_bytes = crate::encode_fields(&crate::native::build_drawing_metadata(
            &note_id,
            records,
            crate::native::default_layers_collection(clock),
            &doc_uuid6,
            clock,
        ))?;

        let mut resource_ids = vec![cover_id.clone()];
        let mut tail_blocks: Vec<(String, Vec<u8>)> = vec![(format!("d:{note_id}"), drawing_bytes)];
        if !pdf.is_empty() {
            resource_ids.push(pdf_id.into());
            tail_blocks.push((pdf_id.into(), pdf.to_vec()));
        }
        if let Some(bpdf) = blank_pdf {
            resource_ids.push(blank_pdf_id.into());
            tail_blocks.push((blank_pdf_id.into(), bpdf));
        }

        let content_size = crate::native::note_content_size(
            sizes.len(),
            &cover_id,
            tail_blocks
                .iter()
                .map(|(id, bytes)| (id.as_str(), bytes.len())),
        );
        let note_bytes = crate::encode_fields(&crate::native::build_note_metadata(
            &note_id,
            title,
            &cover_id,
            crate::native::APPLE_EPOCH_SECS,
            clock,
            content_size,
        ))?;

        let mut blocks = Vec::with_capacity(2 + tail_blocks.len());
        blocks.push((format!("n:{note_id}"), note_bytes));
        blocks.push((cover_id, crate::native::BLANK_COVER_JPEG.to_vec()));
        blocks.extend(tail_blocks);

        let mut out = crate::MAGIC.to_vec();
        let mut keys = vec![];
        let mut offsets = vec![];
        let mut lengths = vec![];
        for (id, bytes) in blocks {
            keys.push(V::Text(id));
            offsets.push(V::UInt(out.len() as u64));
            lengths.push(V::UInt(bytes.len() as u64));
            out.extend(bytes);
        }
        let index = crate::encode_fields(&crate::native::build_index_fields(
            version,
            &note_id,
            resource_ids,
            vec![],
            keys,
            offsets,
            lengths,
        ))?;
        let at = out.len();
        let length = u32::try_from(index.len()).map_err(|_| Error::new(0, "Index too large"))?;
        out.extend(index);
        out.extend(crate::MAGIC);
        out.extend((at as u64).to_be_bytes());
        out.extend(length.to_be_bytes());
        Self::open_owned(out)
    }
}

#[cfg(test)]
mod apple_notes_nfedit_tests {
    use super::*;
    use crate::Line;

    #[test]
    fn apple_notes_pdf_and_vector_nfedit_round_trip() {
        // 1. Tall Apple Notes PDF-backed .nfedit (like 418x3082 drawing -> 190mm x 1401mm)
        let pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n";
        let ed = Editor::create_document("Ejericios(Tipos)", &[[986.8, 7280.0]], pdf).unwrap();
        let archive = ed.save_project_archive().unwrap();
        let reopened = Editor::open_project_bytes(&archive).unwrap();
        let v = reopened.view(0).unwrap();
        assert!(v
            .get("pdf_background")
            .and_then(|b| b.as_object())
            .is_some());

        // 2. Vector-stroke .nfedit matching normalizeStrokeLine JSON output (deny_unknown_fields)
        let mut vec_ed =
            Editor::create_document("Apple Vector", &[[1100.0, 1466.6667]], &[]).unwrap();
        vec_ed.set_markdown("# Apple Vector\n").unwrap();
        let pen_json = r#"{"points":[[18.33,36.66],[91.66,110.0]],"width":4.58,"rgba":[0.08,0.08,0.1,1.0],"tool":0,"layer":0,"pressure":[0.5,0.8]}"#;
        let hl_json = r#"{"points":[[20.0,40.0],[100.0,40.0]],"width":18.0,"rgba":[1.0,0.9,0.2,0.5],"tool":1,"layer":0}"#;
        let pen: Line = serde_json::from_str(pen_json).unwrap();
        let hl: Line = serde_json::from_str(hl_json).unwrap();
        vec_ed.add_line(0, pen).unwrap();
        vec_ed.add_line(0, hl).unwrap();
        let vec_archive = vec_ed.save_project_archive().unwrap();
        let vec_reopened = Editor::open_project_bytes(&vec_archive).unwrap();
        let v2 = vec_reopened.view(0).unwrap();
        let svg = v2.get("svg").and_then(|s| s.as_str()).unwrap_or("");
        assert!(
            svg.contains("<path"),
            "expected rendered vector strokes in SVG"
        );
        assert_eq!(vec_reopened.markdown(), "# Apple Vector\n");
    }
}
