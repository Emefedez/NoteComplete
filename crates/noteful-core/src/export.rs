use crate::{
    editor::Edit, wire::field, Editor, Error, Field, Line, Package, Result, Style, WireValue as V,
    MAGIC,
};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
fn hash_block(hasher: &mut md5::Md5, bytes: &[u8]) {
    use md5::Digest;
    const SAMPLE: usize = 32 * 1024;
    let is_media = bytes.starts_with(b"%PDF-")
        || bytes.starts_with(b"\xff\xd8\xff")
        || bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        || crate::audio_kind(bytes).is_some();
    if is_media && bytes.len() > SAMPLE * 2 {
        hasher.update(&bytes[..SAMPLE]);
        hasher.update(&bytes[bytes.len() - SAMPLE..]);
    } else {
        hasher.update(bytes);
    }
}
pub(crate) fn f(tag: u16, wire_type: u16, value: V) -> Field {
    Field {
        tag,
        wire_type,
        value,
        offset: 0,
        size: 0,
        clock: if wire_type & 0x800 != 0 {
            Some(0)
        } else {
            None
        },
    }
}
fn set(fs: &mut Vec<Field>, tag: u16, ty: u16, value: V, clock: u64) {
    if let Some(old) = fs.iter_mut().find(|f| f.tag == tag) {
        old.value = value;
        if old.clock.is_some() {
            old.clock = Some(clock);
        }
    } else {
        let mut item = f(tag, ty, value);
        if item.clock.is_some() {
            item.clock = Some(clock);
        }
        fs.push(item);
    }
}
pub(crate) fn crop_outline([x0, y0, x1, y1]: [f64; 4]) -> V {
    V::Fields(vec![
        f(
            1,
            0x420,
            V::Array([x0, y0, x1, y0, x1, y1, x0, y1].map(V::Float).to_vec()),
        ),
        f(2, 0x414, V::Array([0, 1, 1, 1, 4].map(V::UInt).to_vec())),
    ])
}
fn nested(fs: &mut [Field], tag: u16) -> Result<&mut Vec<Field>> {
    match fs.iter_mut().find(|f| f.tag == tag).map(|f| &mut f.value) {
        Some(V::Fields(v)) => Ok(v),
        _ => Err(Error::new(0, format!("Missing nested tag {tag}"))),
    }
}
fn array(fs: &mut [Field], tag: u16) -> Result<&mut Vec<V>> {
    match fs.iter_mut().find(|f| f.tag == tag).map(|f| &mut f.value) {
        Some(V::Array(v)) => Ok(v),
        _ => Err(Error::new(0, format!("Missing array tag {tag}"))),
    }
}
pub(crate) fn collection(id_type: u16) -> Vec<Field> {
    vec![
        f(1, 0x400 | id_type, V::Array(vec![])),
        f(2, 0x402, V::Array(vec![])),
        f(3, 0x401, V::Array(vec![])),
        f(0, 0x407, V::Array(vec![])),
    ]
}
fn clocks(fs: &[Field]) -> u64 {
    fs.iter()
        .map(|f| {
            let inner = match &f.value {
                V::Fields(v) => clocks(v),
                V::Array(v) => v
                    .iter()
                    .filter_map(|v| v.as_fields())
                    .map(clocks)
                    .max()
                    .unwrap_or(0),
                _ => 0,
            };
            inner.max(f.clock.unwrap_or(0))
        })
        .max()
        .unwrap_or(0)
}
fn style(out: &mut Vec<u8>, s: &Style) {
    out.extend([0xf1, 2]);
    for c in s.rgba {
        out.extend(c.to_be_bytes());
    }
    out.extend(s.tool.to_be_bytes());
    out.extend(s.extra);
}
fn new_stroke(out: &mut Vec<u8>, line: &Line, id: u64, time: u64, z: u64) {
    style(
        out,
        &Style {
            rgba: line.rgba,
            tool: line.tool,
            extra: [0; 8],
        },
    );
    let pressure = line
        .pressure
        .as_deref()
        .filter(|p| line.tool == 0 && p.len() == line.points.len());
    out.extend([0xf1, 1]);
    out.extend(id.to_be_bytes());
    out.extend(u16::from(pressure.is_some()).to_be_bytes());
    out.extend(time.to_be_bytes());
    out.extend(time.to_be_bytes());
    out.extend(z.to_be_bytes());
    out.extend(line.layer.to_be_bytes());
    out.extend((line.width / 2.).to_be_bytes());
    out.extend(0u32.to_be_bytes());
    out.extend((line.points.len() as u32).to_be_bytes());
    let dims = if pressure.is_some() { 3 } else { 2 };
    let value = |i: usize, axis: usize| match (axis, pressure) {
        (2, Some(p)) => p[i],
        _ => line.points[i][axis],
    };
    let n = line.points.len();
    if n <= 4 {
        for i in 0..n {
            for axis in 0..dims {
                out.extend((value(i, axis) as f32).to_be_bytes());
            }
        }
        return;
    }
    let mut bounds = [[0f32; 2]; 3];
    for (axis, b) in bounds.iter_mut().enumerate().take(dims) {
        b[0] = (0..n).map(|i| value(i, axis)).fold(f64::INFINITY, f64::min) as f32;
        b[1] = ((0..n)
            .map(|i| value(i, axis))
            .fold(f64::NEG_INFINITY, f64::max)
            - f64::from(b[0]))
        .max(0.) as f32;
        out.extend(b[0].to_be_bytes());
        out.extend(b[1].to_be_bytes());
    }
    for i in 0..n {
        for (axis, b) in bounds.iter().enumerate().take(dims) {
            let q = if b[1] == 0. {
                0
            } else {
                ((value(i, axis) - f64::from(b[0])) / f64::from(b[1]) * 65535.)
                    .round()
                    .clamp(0., 65535.) as u16
            };
            out.extend(q.to_be_bytes());
        }
    }
}
fn edited_stroke(out: &mut Vec<u8>, s: &crate::Stroke) {
    style(out, &s.style);
    out.extend([0xf1, 1]);
    out.extend(s.header);
    if let Some((opaque, id)) = &s.link {
        out.extend(opaque.to_be_bytes());
        out.extend((id.len() as u32).to_be_bytes());
        out.extend(id.as_bytes());
    }
    out.extend(s.radius.to_be_bytes());
    out.extend(s.unknown.to_be_bytes());
    out.extend((s.points.len() as u32).to_be_bytes());
    out.extend(&s.auxiliary);
    let dim = if s.flags & 1 != 0 { 3 } else { 2 };
    let component = |i: usize, axis: usize| {
        if axis < 2 {
            s.points[i][axis]
        } else {
            s.radii[i]
        }
    };
    let mut bounds = vec![(0f32, 0f32); dim];
    if s.points.len() > 4 {
        for (axis, bound) in bounds.iter_mut().enumerate() {
            let min = (0..s.points.len())
                .map(|i| component(i, axis))
                .fold(f64::INFINITY, f64::min) as f32;
            let span = ((0..s.points.len())
                .map(|i| component(i, axis))
                .fold(f64::NEG_INFINITY, f64::max)
                - f64::from(min))
            .max(0.) as f32;
            out.extend(min.to_be_bytes());
            out.extend(span.to_be_bytes());
            *bound = (min, span);
        }
    }
    for i in 0..s.points.len() {
        for (axis, &(min, span)) in bounds.iter().enumerate() {
            let v = component(i, axis);
            if s.points.len() <= 4 {
                out.extend((v as f32).to_be_bytes());
            } else {
                let q = if span == 0. {
                    0
                } else {
                    ((v - f64::from(min)) / f64::from(span) * 65535.)
                        .round()
                        .clamp(0., 65535.) as u16
                };
                out.extend(q.to_be_bytes());
            }
        }
    }
    s.encode_outline(out);
}
fn edit_object(
    fs: &mut [Field],
    item: &crate::scene::Item,
    a: &crate::Adjustment,
    time: u64,
) -> Result<()> {
    let edited = crate::manipulation::adjusted_object(item, a);
    let values = edited["2"]["1"]
        .as_array()
        .unwrap()
        .iter()
        .map(|n| V::Float(n.as_f64().unwrap()))
        .collect();
    set(nested(fs, 2)?, 1, 0x403, V::Array(values), time);
    if let Some(locked) = a.locked {
        let payload = nested(fs, 6)?;
        let lockable = match field(payload, 21) {
            Some(_) => payload.iter().any(|f| f.tag == 21 && f.wire_type == 0x801),
            None => crate::manipulation::item_geometry(item).kind == "image",
        };
        if lockable {
            set(payload, 21, 0x801, V::UInt(u64::from(locked)), time);
        }
    }
    if let Some([x0, y0, x1, y1]) = a.crop {
        set(
            nested(fs, 6)?,
            12,
            0x807,
            crop_outline([x0, y0, x1, y1]),
            time,
        );
    }
    if crate::manipulation::item_geometry(item).styled {
        let st = nested(nested(fs, 6)?, 7)?;
        set(
            st,
            2,
            0x803,
            V::Float(edited["6"]["7"]["2"].as_f64().unwrap()),
            time,
        );
        if let Some(rgba) = a.rgba {
            if field(st, 7).is_none() {
                set(st, 7, 7, V::Fields(vec![]), time);
            }
            set(
                nested(st, 7)?,
                0,
                0x403,
                V::Array(rgba.iter().map(|n| V::Float(*n)).collect()),
                time,
            );
        }
    }
    Ok(())
}
fn square_band(line: &Line) -> Line {
    let mut l = line.clone();
    if line.square && line.tool == 1 && line.points.len() == 2 {
        let [a, b] = [l.points[0], l.points[1]];
        let len = (b[0] - a[0]).hypot(b[1] - a[1]);
        let t = (l.width / 2. / len.max(1e-9)).min(0.5);
        l.points = vec![
            [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
            [b[0] - (b[0] - a[0]) * t, b[1] - (b[1] - a[1]) * t],
        ];
    }
    l
}
// Recognize only the synthetic white paper emitted by NoteComplete. Keep
// native templates and any unfamiliar background fields intact.
fn synthetic_paper(record: &V) -> Option<[f64; 2]> {
    let page = record.as_fields()?;
    // Only inserted_page_id uses the reserved slot bit. A cleared background
    // on an original page must remain empty.
    let id = field(page, 1)?.as_text()?;
    if !crate::native::is_uuid32(id) || !id[16..].starts_with("40000000") {
        return None;
    }
    let bg = field(page, 4)?.as_fields()?;
    let V::Pair(size) = field(bg, 1)? else {
        return None;
    };
    if bg.len() == 4
        && field(bg, 0)?.as_uint()? == 0
        && field(bg, 2)?.as_uint()? == 0
        && field(bg, 6)?.as_text()? == r#"{"pc":16777215}"#
    {
        Some(*size)
    } else {
        None
    }
}

fn has_synthetic_paper(package: &Package) -> bool {
    package
        .blocks
        .iter()
        .filter(|b| b.kind == "drawing_metadata")
        .any(|b| {
            b.fields
                .as_deref()
                .and_then(|fs| field(fs, 2))
                .and_then(V::as_fields)
                .and_then(|fs| field(fs, 0))
                .and_then(V::as_array)
                .is_some_and(|pages| pages.iter().any(|page| synthetic_paper(page).is_some()))
        })
}

fn embed_blank_paper(
    records: &mut [V],
    blocks: &mut Vec<(String, Cow<'_, [u8]>)>,
    index: &mut [Field],
    time: u64,
) -> Result<()> {
    if !records.iter().any(|r| synthetic_paper(r).is_some()) {
        return Ok(());
    }
    // Official blank pages of the same size share a type-2 template,
    // including its PDF reference, provider, fingerprint and paper JSON.
    let mut templates = HashMap::new();
    for record in records.iter() {
        let Some(bg) = record
            .as_fields()
            .and_then(|fs| field(fs, 4))
            .and_then(V::as_fields)
        else {
            continue;
        };
        if field(bg, 0).and_then(V::as_uint) != Some(2)
            || field(bg, 5).and_then(V::as_text) != Some("cb.simpleline")
            || field(bg, 9).is_some()
            || field(bg, 10).is_some()
        {
            continue;
        }
        let Some(V::Pair(size)) = field(bg, 1) else {
            continue;
        };
        let key = size.map(f64::to_bits);
        if templates.contains_key(&key) {
            continue;
        }
        let Some(resource) = field(bg, 3).and_then(V::as_text) else {
            continue;
        };
        let Some(paper) = field(bg, 6)
            .and_then(V::as_text)
            .and_then(|text| serde_json::from_str::<serde_json::Value>(text).ok())
        else {
            continue;
        };
        if paper["pi"] == "cb.simpleline-blank"
            && paper["pc"] == 16777215
            && field(bg, 7).and_then(V::as_uint).is_some()
            && blocks
                .iter()
                .any(|(id, data)| id == resource && data.starts_with(b"%PDF-"))
        {
            templates.insert(key, bg.to_vec());
        }
    }
    let mut sizes = Vec::new();
    let mut id = "blank-paper".to_owned();
    for suffix in 0.. {
        if !blocks.iter().any(|(key, _)| key == &id) {
            break;
        }
        id = format!("blank-paper-{suffix}");
    }
    for record in records {
        let Some(size) = synthetic_paper(record) else {
            continue;
        };
        if let (Some(bg), V::Fields(fs)) = (templates.get(&size.map(f64::to_bits)), &mut *record) {
            set(fs, 4, 0x807, V::Fields(bg.clone()), time);
            continue;
        }
        let page = sizes.iter().position(|s| *s == size).unwrap_or_else(|| {
            sizes.push(size);
            sizes.len() - 1
        });
        if let V::Fields(fs) = record {
            let bg = crate::native::pdf_background_fields(size, &id, page as u64, None);
            set(fs, 4, 0x807, V::Fields(bg), time);
        }
    }
    if !sizes.is_empty() {
        array(index, 3)?.push(V::Text(id.clone()));
        blocks.push((id, Cow::Owned(crate::ink::paper::blank_pdf(&sizes))));
    }
    Ok(())
}

impl Editor {
    fn insert_page_records(
        &self,
        collection: &mut [Field],
        order: &[usize],
        page_assets: &HashMap<String, String>,
        reordered: bool,
        strip_pdfs: bool,
        time: u64,
    ) -> Result<()> {
        let originals = self.scene.pages.len();
        let key_of = |records: &[V], id: &str| {
            records
                .iter()
                .filter_map(V::as_fields)
                .find(|fs| field(fs, 1).and_then(V::as_text) == Some(id))
                .and_then(|fs| field(fs, 5).and_then(V::as_text))
                .unwrap_or("")
                .to_owned()
        };
        let records = array(collection, 0)?.clone();
        let mut previous = String::new();
        let mut added = Vec::new();
        for (i, &slot) in order.iter().enumerate() {
            let page = self.page(slot)?;
            if slot < originals {
                previous = key_of(&records, &page.id);
                continue;
            }
            let key = if reordered {
                format!("{i:020}")
            } else {
                let next = order[i + 1..]
                    .iter()
                    .find(|&&s| s < originals)
                    .map(|&s| self.page(s).map(|p| key_of(&records, &p.id)))
                    .transpose()?;
                crate::pages::order_between(&previous, next.as_deref())
                    .ok_or_else(|| Error::new(0, "No order key between neighbouring pages"))?
            };
            let mut spec = self
                .inserted_spec(slot)
                .ok_or_else(|| Error::new(0, "Inserted page missing"))?
                .clone();
            let (size, background) = self.page_geometry(slot)?;
            spec.size = size;
            spec.pdf = if strip_pdfs {
                None
            } else {
                background.map(|b| crate::PdfPlacement {
                    resource: b.resource_id,
                    page_index: b.page_index,
                    rect: (b.rect != [0., 0., size[0], size[1]]
                        || spec.pdf.as_ref().and_then(|p| p.rect).is_some())
                    .then_some(b.rect),
                })
            };
            let spec = &spec;
            let set = page_assets.get(&page.id).cloned().unwrap_or_default();
            let link_uuid = crate::native::deterministic_uuid(page.id.as_bytes());
            added.push((
                page.id.clone(),
                V::Fields(crate::native::page_record_fields(
                    page.id.clone(),
                    set,
                    Self::inserted_background(spec),
                    key.clone(),
                    link_uuid,
                    time,
                )),
            ));
            previous = key;
        }
        for (id, record) in added {
            array(collection, 0)?.push(record);
            array(collection, 1)?.push(V::Text(id));
            array(collection, 2)?.push(V::UInt(time));
            array(collection, 3)?.push(V::UInt(1));
        }
        Ok(())
    }
    pub fn export_noteful(&self) -> Result<Vec<u8>> {
        if self.canvas {
            return Err(Error::new(
                0,
                "An infinite canvas cannot be a .noteful file; save it as .nfedit",
            ));
        }
        self.noteful_bytes()
    }
    pub fn content_digest(&self) -> Result<String> {
        if self.canvas {
            return Err(Error::new(
                0,
                "An infinite canvas cannot be a .noteful file; save it as .nfedit",
            ));
        }
        use md5::{Digest, Md5};
        let mut hasher = Md5::new();
        hasher.update(MAGIC);
        if self.cursor == 0 {
            let data = &self.source;
            if data.len() < 20 {
                return Err(Error::new(0, "Noteful start/end magic missing"));
            }
            let index_offset = usize::try_from(u64::from_be_bytes(
                data[data.len() - 12..data.len() - 4].try_into().unwrap(),
            ))
            .map_err(|_| Error::new(0, "Offset exceeds target address space"))?;
            let index = crate::decode_fields(&data[index_offset..data.len() - 16], index_offset)?;
            let keys = field(&index, 10)
                .and_then(V::as_array)
                .ok_or_else(|| Error::new(index_offset, "Missing keys"))?;
            let offsets = field(&index, 11)
                .and_then(V::as_array)
                .ok_or_else(|| Error::new(index_offset, "Missing offsets"))?;
            let sizes = field(&index, 12)
                .and_then(V::as_array)
                .ok_or_else(|| Error::new(index_offset, "Missing sizes"))?;
            let mut entries = Vec::with_capacity(keys.len());
            for ((key, offset), size) in keys.iter().zip(offsets).zip(sizes) {
                let id = key
                    .as_text()
                    .ok_or_else(|| Error::new(index_offset, "Invalid block ID"))?
                    .to_owned();
                let offset = offset.as_uint().unwrap_or(0) as usize;
                let size = size.as_uint().unwrap_or(0) as usize;
                hash_block(&mut hasher, &data[offset..offset + size]);
                entries.push((id, size));
            }
            let trailer = canonical_trailer(index, entries.into_iter())?;
            hasher.update(&trailer);
        } else {
            let (blocks, trailer) = self.noteful_parts()?;
            for (_, bytes) in &blocks {
                hash_block(&mut hasher, bytes.as_ref());
            }
            hasher.update(&trailer);
        }
        Ok(hasher
            .finalize()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect())
    }
    pub(crate) fn noteful_bytes(&self) -> Result<Vec<u8>> {
        self.noteful_bytes_with(false, false)
    }
    pub(crate) fn noteful_bytes_with(
        &self,
        strip_pdfs: bool,
        strip_native_audio: bool,
    ) -> Result<Vec<u8>> {
        if self.cursor == 0 && !strip_pdfs && !strip_native_audio {
            let pkg = Package::parse(&self.source)?;
            let stale_size = single_note_fields(&pkg).is_some_and(|(_, fields)| {
                crate::native::updated_note_size(
                    fields,
                    self.scene.pages.len(),
                    pkg.blocks.iter().map(|b| (b.id.as_str(), b.size)),
                )
                .is_some()
            });
            if !stale_size
                && !crate::native::is_legacy_notecomplete_package(&pkg)
                && !has_synthetic_paper(&pkg)
            {
                return Ok(self.source.clone());
            }
        }
        let (blocks, trailer) = self.noteful_parts_with(strip_pdfs, strip_native_audio)?;
        let body: usize = blocks.iter().map(|(_, b)| b.len()).sum();
        let mut out = Vec::with_capacity(MAGIC.len() + body + trailer.len());
        out.extend_from_slice(&MAGIC);
        for (_, bytes) in blocks {
            out.extend_from_slice(&bytes);
        }
        out.extend_from_slice(&trailer);
        Package::parse(&out)?;
        Ok(out)
    }
    #[allow(clippy::type_complexity)]
    fn noteful_parts(&self) -> Result<(Vec<(String, Cow<'_, [u8]>)>, Vec<u8>)> {
        self.noteful_parts_with(false, false)
    }
    #[allow(clippy::type_complexity)]
    fn noteful_parts_with(
        &self,
        strip_pdfs: bool,
        strip_native_audio: bool,
    ) -> Result<(Vec<(String, Cow<'_, [u8]>)>, Vec<u8>)> {
        let package = Package::parse(&self.source)?;
        let mut blocks: Vec<(String, Cow<'_, [u8]>)> = package
            .blocks
            .iter()
            .map(|b| {
                (
                    b.id.clone(),
                    Cow::Borrowed(package.resource(&b.id).unwrap()),
                )
            })
            .collect();
        let mut index = package.index.clone();
        let max_clock = package
            .blocks
            .iter()
            .filter_map(|b| b.fields.as_deref())
            .map(clocks)
            .max()
            .unwrap_or(0);
        let max_time = package
            .blocks
            .iter()
            .flat_map(|b| b.strokes.iter().flatten())
            .map(|s| u64::from_be_bytes(s.header[10..18].try_into().unwrap()))
            .max()
            .unwrap_or(0);
        let after_audio = self
            .scene
            .recordings
            .iter()
            .filter_map(|r| {
                r.start_us
                    .parse::<u64>()
                    .ok()
                    .and_then(|n| n.checked_add((r.duration * 1e6).ceil() as u64))
            })
            .max()
            .unwrap_or(0);
        let time = max_clock
            .max(max_time)
            .max(after_audio)
            .checked_add(1)
            .ok_or_else(|| Error::new(0, "Clock overflow"))?;
        let mut ids: HashSet<u64> = package
            .blocks
            .iter()
            .flat_map(|b| b.strokes.iter().flatten())
            .map(|s| s.id)
            .collect();
        let mut next_id = 1u64;
        let mut page_assets = HashMap::new();
        let order = self.page_order();
        let originals = self.scene.pages.len();
        for &page_no in &order {
            let page = self.page(page_no)?;
            let deleted = self.deleted(page_no);
            let adjustments = self.adjustments(page_no);
            let added: Vec<_> = self
                .additions(page_no)
                .filter(|(id, _)| !deleted.contains(id.as_str()))
                .map(|(id, line)| {
                    let line = adjustments
                        .get(id.as_str())
                        .map(|a| crate::manipulation::adjusted_line(line, a))
                        .unwrap_or_else(|| line.clone());
                    (id, line)
                })
                .collect();
            if deleted.is_empty()
                && added.is_empty()
                && adjustments.is_empty()
                && self.images(page_no).next().is_none()
            {
                continue;
            }
            let existing = package.blocks.iter().find(|b| b.id == page.editable_id);
            if existing.is_some_and(|b| b.stroke_error.is_some()) {
                return Err(Error::new(0, "Cannot rewrite undecoded ink"));
            }
            let mut fields = existing.and_then(|b| b.fields.clone()).unwrap_or_else(|| {
                vec![
                    f(1, 2, V::UInt(288)),
                    f(
                        2,
                        6,
                        V::Blob {
                            offset: 0,
                            bytes: vec![],
                        },
                    ),
                    f(3, 0x402, V::Array(vec![])),
                    f(4, 0x402, V::Array(vec![])),
                    f(5, 7, V::Fields(collection(5))),
                ]
            });
            let raw = field(&fields, 2)
                .and_then(|v| {
                    if let V::Blob { bytes, .. } = v {
                        Some(bytes.clone())
                    } else {
                        None
                    }
                })
                .unwrap_or_default();
            let mut ink = Vec::new();
            let mut z = page.items.iter().map(|i| i.z).max().unwrap_or(0);
            use crate::manipulation::{sort_stack, stack_place, OVER, UNDER};
            let place = |id: &str, under: bool| {
                let made = [
                    if under { UNDER } else { OVER },
                    crate::editor::edit_index(id) as f64,
                ];
                (stack_place(made, adjustments.get(id).copied()), made)
            };
            let mut added: Vec<_> = added
                .into_iter()
                .map(|(id, line)| {
                    let (p, made) = place(&id, line.under);
                    (p, made, (id, line))
                })
                .collect();
            sort_stack(&mut added);
            let (under, added): (Vec<_>, Vec<_>) = added
                .into_iter()
                .map(|(p, _, entry)| (p, entry))
                .partition(|(p, _)| p[0] < OVER);
            let under: Vec<_> = under.into_iter().map(|(_, e)| e).collect();
            let mut new_id = |ids: &mut HashSet<u64>| -> Result<u64> {
                while ids.contains(&next_id) {
                    next_id = next_id
                        .checked_add(1)
                        .ok_or_else(|| Error::new(0, "Stroke ID overflow"))?;
                }
                ids.insert(next_id);
                Ok(next_id)
            };
            for (_, line) in &under {
                z = z
                    .checked_add(1)
                    .ok_or_else(|| Error::new(0, "Z-order overflow"))?;
                new_stroke(&mut ink, &square_band(line), new_id(&mut ids)?, time, z);
            }
            if let Some(b) = existing {
                for (i, s) in b.strokes.iter().flatten().enumerate() {
                    z = z.max(s.z_order);
                    if deleted.contains(format!("stroke:{i}").as_str()) {
                        array(&mut fields, 3)?.push(V::UInt(s.id));
                        array(&mut fields, 4)?.push(V::UInt(time));
                    } else if let Some(a) = adjustments.get(format!("stroke:{i}").as_str()) {
                        let edited = crate::manipulation::adjusted_stroke(s, a);
                        if a.translation == [0., 0.]
                            && a.scale == [1., 1.]
                            && a.rotation == 0.
                            && a.width.is_none()
                        {
                            style(&mut ink, &edited.style);
                            ink.extend(&raw[s.offset..s.offset + s.size]);
                        } else {
                            edited_stroke(&mut ink, &edited);
                        }
                    } else {
                        style(&mut ink, &s.style);
                        ink.extend(&raw[s.offset..s.offset + s.size]);
                    }
                }
            }
            let mut image_objects = Vec::new();
            let mut images: Vec<_> = self
                .images(page_no)
                .filter(|(id, _)| !deleted.contains(id.as_str()))
                .map(|(id, image)| {
                    let (p, made) = place(&id, false);
                    (p, made, (id, image))
                })
                .collect();
            sort_stack(&mut images);
            let below = |a: [f64; 2], b: [f64; 2]| {
                a[0].total_cmp(&b[0]).then(a[1].total_cmp(&b[1])).is_lt()
            };
            let images: Vec<_> = images.into_iter().map(|(p, _, e)| (p, e)).collect();
            let mut next_image = 0;
            let mut added = added.into_iter().peekable();
            while next_image < images.len() || added.peek().is_some() {
                let image_first = match added.peek() {
                    None => true,
                    Some((line_place, _)) => {
                        next_image < images.len() && below(images[next_image].0, *line_place)
                    }
                };
                if image_first {
                    let (_, (id, image)) = &images[next_image];
                    next_image += 1;
                    let mut suffix = 0;
                    let resource = loop {
                        let key = format!("image-{time}-{page_no}-{id}-{suffix}");
                        if !blocks.iter().any(|(existing, _)| existing == &key) {
                            break key;
                        }
                        suffix += 1;
                    };
                    z = z
                        .checked_add(1)
                        .ok_or_else(|| Error::new(0, "Z-order overflow"))?;
                    let object_id = format!("object-{resource}");
                    image_objects.push((
                        object_id.clone(),
                        V::Fields(image.native_object(
                            &object_id,
                            &resource,
                            z,
                            adjustments.get(id.as_str()).copied(),
                            time,
                        )),
                    ));
                    if image.text.is_none() {
                        array(&mut index, 3)?.push(V::Text(resource.clone()));
                        blocks.push((resource, Cow::Owned(image.bytes()?)));
                    }
                } else {
                    let (_, (_, line)) = added.next().unwrap();
                    if let Some(fill) = line
                        .shape
                        .as_ref()
                        .filter(|s| s.closed())
                        .and_then(|s| s.fill)
                    {
                        for band in crate::ink::shape_fill(&line, fill) {
                            z = z
                                .checked_add(1)
                                .ok_or_else(|| Error::new(0, "Z-order overflow"))?;
                            new_stroke(&mut ink, &band, new_id(&mut ids)?, time, z);
                        }
                    }
                    z = z
                        .checked_add(1)
                        .ok_or_else(|| Error::new(0, "Z-order overflow"))?;
                    new_stroke(&mut ink, &square_band(&line), new_id(&mut ids)?, time, z);
                }
            }
            set(
                &mut fields,
                2,
                6,
                V::Blob {
                    offset: 0,
                    bytes: ink,
                },
                time,
            );
            let objects = nested(&mut fields, 5)?;
            let mut removed = HashSet::new();
            let values = array(objects, 0)?;
            for (i, value) in values.iter_mut().enumerate() {
                let id = format!("object:{i}");
                if let Some(a) = adjustments.get(id.as_str()) {
                    if !deleted.contains(id.as_str()) {
                        let item = page
                            .items
                            .iter()
                            .find(|item| item.id == id)
                            .ok_or_else(|| Error::new(0, "Adjusted object missing"))?;
                        if let V::Fields(fs) = value {
                            edit_object(fs, item, a, time)?;
                        }
                    }
                }
            }
            let mut i = 0;
            values.retain(|v| {
                let remove = deleted.contains(format!("object:{i}").as_str());
                i += 1;
                if remove {
                    if let Some(id) = v
                        .as_fields()
                        .and_then(|fs| field(fs, 1))
                        .and_then(V::as_text)
                    {
                        removed.insert(id.to_owned());
                    }
                }
                !remove
            });
            let keys = array(objects, 1)?.clone();
            for (i, id) in keys.iter().enumerate() {
                if id.as_text().is_some_and(|id| removed.contains(id)) {
                    if let Some(v) = array(objects, 3)?.get_mut(i) {
                        *v = V::UInt(0);
                    }
                    if let Some(v) = array(objects, 2)?.get_mut(i) {
                        *v = V::UInt(time);
                    }
                }
            }
            for (id, value) in image_objects {
                array(objects, 0)?.push(value);
                array(objects, 1)?.push(V::Text(id));
                array(objects, 2)?.push(V::UInt(time));
                array(objects, 3)?.push(V::UInt(1));
            }
            let encoded = crate::encode_fields(&fields)?;
            if let Some(b) = existing {
                blocks.iter_mut().find(|(id, _)| id == &b.id).unwrap().1 = Cow::Owned(encoded);
            } else {
                let mut suffix = 0;
                let id = loop {
                    let id = format!(
                        "{:016X}{:016X}",
                        time,
                        (page_no as u64).wrapping_add(suffix)
                    );
                    if !blocks.iter().any(|(key, _)| key == &id) {
                        break id;
                    }
                    suffix += 1;
                };
                if field(&index, 4).is_none() {
                    let position = index
                        .iter()
                        .position(|f| f.tag == 10)
                        .unwrap_or(index.len());
                    index.insert(position, f(4, 0x405, V::Array(vec![])));
                }
                array(&mut index, 4)?.push(V::Text(id.clone()));
                page_assets.insert(page.id.clone(), id.clone());
                blocks.push((id, Cow::Owned(encoded)));
            }
        }
        let layers_changed = self.history[..self.cursor]
            .iter()
            .any(|e| matches!(e, Edit::Layer { .. }));
        let pages_inserted = order.iter().any(|&s| s >= originals);
        let pages_reordered = self.history[..self.cursor]
            .iter()
            .any(|e| matches!(e, Edit::MovePage { .. }));
        let visible: HashSet<_> = order.iter().copied().collect();
        let removed_pages: HashSet<_> = self
            .scene
            .pages
            .iter()
            .enumerate()
            .filter(|(index, _)| !visible.contains(index))
            .map(|(_, page)| page.id.as_str())
            .collect();
        let bg_changed: HashSet<usize> = order
            .iter()
            .copied()
            .filter(|&s| {
                s < originals
                    && (self.history[..self.cursor].iter().any(|e| {
                        matches!(e, Edit::SetPageBackground { pages, .. } if pages.iter().any(|p| p.page == s))
                    }) || (strip_pdfs && self.page_geometry(s).ok().is_some_and(|(_, b)| b.is_some())))
            })
            .collect();
        let resized: Vec<usize> = order
            .iter()
            .copied()
            .filter(|&s| {
                s < originals
                    && !bg_changed.contains(&s)
                    && self.history[..self.cursor]
                        .iter()
                        .any(|e| matches!(e, Edit::ResizePage { page, .. } if *page == s))
            })
            .collect();
        let mut used_pdfs = HashSet::new();
        if !strip_pdfs {
            for &slot in &order {
                if let (_, Some(b)) = self.page_geometry(slot)? {
                    used_pdfs.insert(b.resource_id);
                }
            }
        }
        let dead_pdfs: HashSet<String> = package
            .blocks
            .iter()
            .filter(|b| {
                b.kind == "pdf"
                    && !used_pdfs.contains(&b.id)
                    && (strip_pdfs || !bg_changed.is_empty() || !removed_pages.is_empty())
            })
            .map(|b| b.id.clone())
            .collect();
        if !dead_pdfs.is_empty() {
            blocks.retain(|(id, _)| !dead_pdfs.contains(id));
            array(&mut index, 3)?.retain(|v| v.as_text().is_none_or(|id| !dead_pdfs.contains(id)));
        }
        let deleted_audio = self.deleted_audio();
        let stripped_audio = self.stripped_audio_media();
        let removed_audio: HashSet<String> = self
            .scene
            .audio
            .iter()
            .filter(|a| {
                strip_native_audio
                    || deleted_audio.contains(a.id.as_str())
                    || stripped_audio.contains(a.id.as_str())
            })
            .map(|a| a.id.clone())
            .collect();
        if !removed_audio.is_empty() {
            blocks.retain(|(id, _)| !removed_audio.contains(id));
            array(&mut index, 3)?
                .retain(|v| v.as_text().is_none_or(|id| !removed_audio.contains(id)));
        }
        let removed_rec_ids: HashSet<String> = self
            .scene
            .recordings
            .iter()
            .filter(|r| strip_native_audio || deleted_audio.contains(r.asset_id.as_str()))
            .map(|r| r.id.clone())
            .collect();
        if !strip_pdfs {
            let mut seen_added = HashSet::new();
            for edit in &self.history[..self.cursor] {
                let pdf = match edit {
                    Edit::InsertPages { pdf: Some(pdf), .. }
                    | Edit::SetPageBackground { pdf: Some(pdf), .. } => pdf,
                    _ => continue,
                };
                if !used_pdfs.contains(&pdf.id) || !seen_added.insert(pdf.id.clone()) {
                    continue;
                }
                let bytes = self
                    .added_pdf(&pdf.id)
                    .ok_or_else(|| Error::new(0, "Inserted PDF missing"))?;
                array(&mut index, 3)?.push(V::Text(pdf.id.clone()));
                blocks.push((pdf.id.clone(), Cow::Borrowed(bytes)));
            }
        }
        if !page_assets.is_empty()
            || layers_changed
            || pages_inserted
            || has_synthetic_paper(&package)
            || !removed_pages.is_empty()
            || pages_reordered
            || !resized.is_empty()
            || !bg_changed.is_empty()
            || !removed_audio.is_empty()
            || strip_pdfs
        {
            for b in package
                .blocks
                .iter()
                .filter(|b| b.kind == "drawing_metadata")
            {
                let mut fields = b.fields.clone().unwrap();
                if !page_assets.is_empty() {
                    for v in array(nested(&mut fields, 2)?, 0)? {
                        if let V::Fields(fs) = v {
                            if let Some(new) = field(fs, 1)
                                .and_then(V::as_text)
                                .and_then(|id| page_assets.get(id))
                            {
                                set(nested(fs, 2)?, 0, 5, V::Text(new.clone()), time);
                            }
                        }
                    }
                }
                for &slot in &resized {
                    let id = self.page(slot)?.id.clone();
                    let (size, background) = self.page_geometry(slot)?;
                    for v in array(nested(&mut fields, 2)?, 0)? {
                        if let V::Fields(fs) = v {
                            if field(fs, 1).and_then(V::as_text) == Some(id.as_str()) {
                                let bg = nested(fs, 4)?;
                                set(bg, 1, 0x21, V::Pair(size), time);
                                if let Some(b) = &background {
                                    set(bg, 9, 0x23, V::Rect(b.rect), time);
                                }
                            }
                        }
                    }
                }
                for &slot in &bg_changed {
                    let id = self.page(slot)?.id.clone();
                    let (size, background) = self.page_geometry(slot)?;
                    let spec = crate::NewPage {
                        size,
                        pdf: if strip_pdfs {
                            None
                        } else {
                            background.map(|b| crate::PdfPlacement {
                                resource: b.resource_id,
                                page_index: b.page_index,
                                rect: Some(b.rect),
                            })
                        },
                        words: Vec::new(),
                    };
                    let bg_fields = Self::inserted_background(&spec);
                    for v in array(nested(&mut fields, 2)?, 0)? {
                        if let V::Fields(fs) = v {
                            if field(fs, 1).and_then(V::as_text) == Some(id.as_str()) {
                                set(fs, 4, 0x807, V::Fields(bg_fields.clone()), time);
                            }
                        }
                    }
                }
                if !removed_pages.is_empty() {
                    let collection = nested(&mut fields, 2)?;
                    array(collection, 0)?.retain(|record| {
                        record
                            .as_fields()
                            .and_then(|fs| field(fs, 1))
                            .and_then(V::as_text)
                            .is_none_or(|id| !removed_pages.contains(id))
                    });
                    let keys = array(collection, 1)?.clone();
                    for (i, key) in keys.iter().enumerate() {
                        if key.as_text().is_some_and(|id| removed_pages.contains(id)) {
                            if let Some(flag) = array(collection, 3)?.get_mut(i) {
                                *flag = V::UInt(0);
                            }
                            if let Some(clock) = array(collection, 2)?.get_mut(i) {
                                *clock = V::UInt(time);
                            }
                        }
                    }
                }
                if pages_inserted {
                    self.insert_page_records(
                        nested(&mut fields, 2)?,
                        &order,
                        &page_assets,
                        pages_reordered,
                        strip_pdfs,
                        time,
                    )?;
                }
                if !strip_pdfs && !crate::native::is_legacy_notecomplete_package(&package) {
                    embed_blank_paper(
                        array(nested(&mut fields, 2)?, 0)?,
                        &mut blocks,
                        &mut index,
                        time,
                    )?;
                }
                if pages_reordered {
                    let page_collection = nested(&mut fields, 2)?;
                    let mut rank_by_id = HashMap::new();
                    for (i, &slot) in order.iter().enumerate() {
                        rank_by_id.insert(self.page(slot)?.id.clone(), format!("{i:020}"));
                    }
                    for v in array(page_collection, 0)? {
                        if let V::Fields(fs) = v {
                            if let Some(rank) = field(fs, 1)
                                .and_then(V::as_text)
                                .and_then(|id| rank_by_id.get(id))
                            {
                                set(fs, 5, 0x805, V::Text(rank.clone()), time);
                            }
                        }
                    }
                    let keys = array(page_collection, 1)?.clone();
                    let clocks = array(page_collection, 2)?;
                    for (idx, key) in keys.iter().enumerate() {
                        if key.as_text().is_some_and(|id| rank_by_id.contains_key(id)) {
                            if let Some(c) = clocks.get_mut(idx) {
                                *c = V::UInt(time);
                            }
                        }
                    }
                }
                if layers_changed {
                    let collection = nested(&mut fields, 3)?;
                    let old = array(collection, 0)?.clone();
                    let mut records = Vec::new();
                    let layers = self.layers();
                    for (order, l) in layers.iter().enumerate() {
                        let mut fs = old
                            .iter()
                            .filter_map(V::as_fields)
                            .find(|fs| field(fs, 2).and_then(V::as_uint) == Some(l.id as u64))
                            .map(|v| v.to_vec())
                            .unwrap_or_default();
                        for (tag, ty, value) in [
                            (1, 0x805, V::Text(l.name.clone())),
                            (2, 0x12, V::UInt(l.id as u64)),
                            (3, 0x805, V::Text(format!("{order:08}"))),
                            (4, 0x801, V::UInt(u64::from(!l.visible))),
                            (5, 0x801, V::UInt(u64::from(l.locked))),
                            (6, 0x803, V::Float(l.opacity)),
                            (7, 0x801, V::UInt(0)),
                        ] {
                            set(&mut fs, tag, ty, value, time);
                        }
                        records.push(V::Fields(fs));
                    }
                    set(collection, 0, 0x407, V::Array(records), time);
                    set(
                        collection,
                        1,
                        0x412,
                        V::Array(layers.iter().map(|l| V::UInt(l.id as u64)).collect()),
                        time,
                    );
                    set(
                        collection,
                        2,
                        0x402,
                        V::Array(vec![V::UInt(time); layers.len()]),
                        time,
                    );
                    set(
                        collection,
                        3,
                        0x401,
                        V::Array(vec![V::UInt(1); layers.len()]),
                        time,
                    );
                }
                if !removed_rec_ids.is_empty() {
                    if let Some(rec_col) =
                        fields
                            .iter_mut()
                            .find(|f| f.tag == 7)
                            .and_then(|f| match &mut f.value {
                                V::Fields(fs) => Some(fs),
                                _ => None,
                            })
                    {
                        if let Ok(records) = array(rec_col, 0) {
                            records.retain(|v| {
                                v.as_fields()
                                    .and_then(|fs| field(fs, 1))
                                    .and_then(V::as_text)
                                    .is_none_or(|id| !removed_rec_ids.contains(id))
                            });
                        }
                        if let Ok(keys) = array(rec_col, 1).map(|k| k.clone()) {
                            for (idx, key) in keys.iter().enumerate() {
                                if key.as_text().is_some_and(|id| removed_rec_ids.contains(id)) {
                                    if let Ok(flags) = array(rec_col, 3) {
                                        if let Some(v) = flags.get_mut(idx) {
                                            *v = V::UInt(0);
                                        }
                                    }
                                    if let Ok(clocks) = array(rec_col, 2) {
                                        if let Some(v) = clocks.get_mut(idx) {
                                            *v = V::UInt(time);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                blocks.iter_mut().find(|(id, _)| id == &b.id).unwrap().1 =
                    Cow::Owned(crate::encode_fields(&fields)?);
            }
        }
        if !strip_pdfs
            && !strip_native_audio
            && crate::native::is_legacy_notecomplete_package(&package)
        {
            crate::native::upgrade_package_parts(&mut blocks, &mut index, time, false)?;
        } else if let Some((id, old_fields)) = single_note_fields(&package) {
            if let Some(size) = crate::native::updated_note_size(
                old_fields,
                order.len(),
                blocks
                    .iter()
                    .map(|(key, bytes)| (key.as_str(), bytes.len())),
            ) {
                let mut fields = old_fields.to_vec();
                set(&mut fields, 13, 0x13, V::UInt(size), time);
                blocks.iter_mut().find(|(key, _)| key == id).unwrap().1 =
                    Cow::Owned(crate::encode_fields(&fields)?);
            }
        }
        let trailer = canonical_trailer(
            index,
            blocks.iter().map(|(id, bytes)| (id.clone(), bytes.len())),
        )?;
        Ok((blocks, trailer))
    }
}
fn single_note_fields<'a>(package: &'a Package<'_>) -> Option<(&'a str, &'a [Field])> {
    let notes = field(&package.index, 2)?.as_array()?;
    let [id] = notes else { return None };
    let id = id.as_text()?;
    let block = package
        .blocks
        .iter()
        .find(|b| b.id.strip_prefix("n:") == Some(id))?;
    Some((&block.id, block.fields.as_deref()?))
}

pub(crate) fn build_canonical_trailer(
    index: Vec<Field>,
    blocks: impl Iterator<Item = (String, usize)>,
) -> Result<Vec<u8>> {
    canonical_trailer(index, blocks)
}
fn canonical_trailer(
    mut index: Vec<Field>,
    blocks: impl Iterator<Item = (String, usize)>,
) -> Result<Vec<u8>> {
    let mut at = MAGIC.len();
    let mut keys = Vec::new();
    let mut offsets = Vec::new();
    let mut sizes = Vec::new();
    for (id, len) in blocks {
        keys.push(V::Text(id));
        offsets.push(V::UInt(at as u64));
        sizes.push(V::UInt(len as u64));
        at += len;
    }
    for (tag, values) in [(10, keys), (11, offsets), (12, sizes)] {
        array(&mut index, tag)?.clone_from(&values);
    }
    let encoded = crate::encode_fields(&index)?;
    let size =
        u32::try_from(encoded.len()).map_err(|_| Error::new(0, "Index exceeds wire length"))?;
    let mut trailer = Vec::with_capacity(encoded.len() + MAGIC.len() + 12);
    trailer.extend_from_slice(&encoded);
    trailer.extend_from_slice(&MAGIC);
    trailer.extend_from_slice(&(at as u64).to_be_bytes());
    trailer.extend_from_slice(&size.to_be_bytes());
    Ok(trailer)
}
