use oblyx::doc::{Background, Document, Item, Page, Stroke, TextBox};
use serde_json::Value;
use std::io::{Cursor, Read};

const DEFAULT_PAGE_W: f32 = 595.28;
const DEFAULT_PAGE_H: f32 = 841.89;

pub const MAX_ZIP_ENTRIES: usize = 2_048;
pub const MAX_ENTRY_BYTES: usize = 16 * 1024 * 1024;
pub const MAX_TOTAL_BYTES: usize = 64 * 1024 * 1024;
pub const MAX_JSON_DEPTH: usize = 64;
pub const MAX_PAGES: usize = 1_000;

#[derive(Debug, Clone)]
pub struct MobixStrokeInfo {
    pub page_index: usize,
    pub point_count: usize,
    pub pressures: Vec<f32>,
    pub width: f32,
}

#[derive(Debug, Clone)]
pub struct MobixMeta {
    pub title: Option<String>,
    pub version: Option<String>,
    pub page_count: usize,
    pub strokes: Vec<MobixStrokeInfo>,
    pub text_count: usize,
}

#[derive(Clone, Copy)]
struct Caps {
    max_entries: usize,
    max_entry_bytes: usize,
    max_total_bytes: usize,
    max_json_depth: usize,
    max_pages: usize,
}

impl Default for Caps {
    fn default() -> Self {
        Self {
            max_entries: MAX_ZIP_ENTRIES,
            max_entry_bytes: MAX_ENTRY_BYTES,
            max_total_bytes: MAX_TOTAL_BYTES,
            max_json_depth: MAX_JSON_DEPTH,
            max_pages: MAX_PAGES,
        }
    }
}

pub fn is_mobix(bytes: &[u8]) -> bool {
    if !bytes.starts_with(b"PK\x03\x04") {
        return false;
    }
    let Ok(mut zip) = zip::ZipArchive::new(Cursor::new(bytes)) else {
        return false;
    };
    if zip.len() > MAX_ZIP_ENTRIES {
        return false;
    }
    let mut has_manifest = false;
    let mut has_page_json = false;
    for name in zip.file_names() {
        if name == "manifest.json" {
            has_manifest = true;
        } else if is_page_json_path(name) {
            has_page_json = true;
        }
    }
    if !has_manifest {
        return false;
    }
    if has_page_json {
        return true;
    }
    // Also accept a manifest.json that explicitly identifies mobix/pmobix format.
    if let Ok(entry) = zip.by_name("manifest.json") {
        if let Ok(raw) = read_entry_capped(entry, 256 * 1024, "manifest.json") {
            if check_json_depth(&raw, MAX_JSON_DEPTH).is_ok() {
                if let Ok(v) = serde_json::from_slice::<Value>(&raw) {
                    let fmt = v
                        .get("format")
                        .or_else(|| v.get("app"))
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_ascii_lowercase();
                    if fmt.contains("mobix") {
                        return true;
                    }
                }
            }
        }
    }
    false
}

fn is_safe_archive_path(path: &str) -> bool {
    !path.is_empty()
        && !path.starts_with('/')
        && !path.starts_with('\\')
        && !path.contains("..")
        && !path.contains('\0')
}

fn page_number_from_path(path: &str) -> Option<usize> {
    let rest = path.strip_prefix("pages/")?;
    let stem = rest.strip_suffix(".json")?;
    let num_str = stem
        .strip_prefix("page-")
        .or_else(|| stem.strip_prefix("page_"))?;
    num_str.parse::<usize>().ok()
}

fn is_page_json_path(path: &str) -> bool {
    page_number_from_path(path).is_some()
}

fn check_json_depth(bytes: &[u8], max_depth: usize) -> Result<(), String> {
    let mut depth = 0usize;
    let mut in_string = false;
    let mut escape = false;
    for &b in bytes {
        if in_string {
            if escape {
                escape = false;
            } else if b == b'\\' {
                escape = true;
            } else if b == b'"' {
                in_string = false;
            }
            continue;
        }
        match b {
            b'"' => in_string = true,
            b'{' | b'[' => {
                depth += 1;
                if depth > max_depth {
                    return Err(format!(
                        "MobiXournal: JSON nesting depth exceeds safety limit of {max_depth}"
                    ));
                }
            }
            b'}' | b']' => {
                depth = depth.saturating_sub(1);
            }
            _ => {}
        }
    }
    Ok(())
}

fn read_entry_capped(
    mut reader: impl Read,
    max_bytes: usize,
    label: &str,
) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let n = reader
            .read(&mut chunk)
            .map_err(|e| format!("MobiXournal: failed reading {label}: {e}"))?;
        if n == 0 {
            break;
        }
        if buf.len().saturating_add(n) > max_bytes {
            return Err(format!(
                "MobiXournal: entry '{label}' exceeds safety limit of {max_bytes} bytes"
            ));
        }
        buf.extend_from_slice(&chunk[..n]);
    }
    Ok(buf)
}

fn parse_json_capped(raw: &[u8], max_depth: usize, label: &str) -> Result<Value, String> {
    check_json_depth(raw, max_depth)?;
    serde_json::from_slice(raw).map_err(|e| format!("MobiXournal: invalid JSON in {label}: {e}"))
}

fn parse_color_value(v: &Value) -> Option<[f32; 4]> {
    match v {
        Value::String(s) => parse_color_str(s),
        Value::Array(arr) if arr.len() >= 3 => {
            let mut r = arr[0].as_f64()? as f32;
            let mut g = arr[1].as_f64()? as f32;
            let mut b = arr[2].as_f64()? as f32;
            let mut a = arr.get(3).and_then(Value::as_f64).unwrap_or(1.0) as f32;
            if r > 1.0 || g > 1.0 || b > 1.0 {
                r /= 255.0;
                g /= 255.0;
                b /= 255.0;
                if a > 1.0 {
                    a /= 255.0;
                }
            }
            Some([
                r.clamp(0.0, 1.0),
                g.clamp(0.0, 1.0),
                b.clamp(0.0, 1.0),
                a.clamp(0.0, 1.0),
            ])
        }
        Value::Object(map) => {
            let mut r = map.get("r")?.as_f64()? as f32;
            let mut g = map.get("g")?.as_f64()? as f32;
            let mut b = map.get("b")?.as_f64()? as f32;
            let mut a = map.get("a").and_then(Value::as_f64).unwrap_or(1.0) as f32;
            if r > 1.0 || g > 1.0 || b > 1.0 {
                r /= 255.0;
                g /= 255.0;
                b /= 255.0;
                if a > 1.0 {
                    a /= 255.0;
                }
            }
            Some([
                r.clamp(0.0, 1.0),
                g.clamp(0.0, 1.0),
                b.clamp(0.0, 1.0),
                a.clamp(0.0, 1.0),
            ])
        }
        _ => None,
    }
}

fn parse_color_str(raw: &str) -> Option<[f32; 4]> {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix('#') {
        return match hex.len() {
            8 => Some([
                u8::from_str_radix(&hex[0..2], 16).ok()? as f32 / 255.0,
                u8::from_str_radix(&hex[2..4], 16).ok()? as f32 / 255.0,
                u8::from_str_radix(&hex[4..6], 16).ok()? as f32 / 255.0,
                u8::from_str_radix(&hex[6..8], 16).ok()? as f32 / 255.0,
            ]),
            6 => Some([
                u8::from_str_radix(&hex[0..2], 16).ok()? as f32 / 255.0,
                u8::from_str_radix(&hex[2..4], 16).ok()? as f32 / 255.0,
                u8::from_str_radix(&hex[4..6], 16).ok()? as f32 / 255.0,
                1.0,
            ]),
            3 => Some([
                u8::from_str_radix(&hex[0..1], 16).ok()? as f32 / 15.0,
                u8::from_str_radix(&hex[1..2], 16).ok()? as f32 / 15.0,
                u8::from_str_radix(&hex[2..3], 16).ok()? as f32 / 15.0,
                1.0,
            ]),
            _ => None,
        };
    }
    let lower = s.to_ascii_lowercase();
    if let Some(inner) = lower
        .strip_prefix("rgba(")
        .or_else(|| lower.strip_prefix("rgb("))
        .and_then(|rest| rest.strip_suffix(')'))
    {
        let parts: Vec<f32> = inner
            .split(',')
            .filter_map(|p| p.trim().parse::<f32>().ok())
            .collect();
        if parts.len() >= 3 {
            let r = (parts[0] / 255.0).clamp(0.0, 1.0);
            let g = (parts[1] / 255.0).clamp(0.0, 1.0);
            let b = (parts[2] / 255.0).clamp(0.0, 1.0);
            let a = parts.get(3).copied().unwrap_or(1.0).clamp(0.0, 1.0);
            return Some([r, g, b, a]);
        }
    }
    match lower.as_str() {
        "black" => Some([0.0, 0.0, 0.0, 1.0]),
        "white" => Some([1.0, 1.0, 1.0, 1.0]),
        "red" => Some([1.0, 0.0, 0.0, 1.0]),
        "green" => Some([0.0, 0.5, 0.0, 1.0]),
        "blue" => Some([0.0, 0.0, 1.0, 1.0]),
        "yellow" => Some([1.0, 1.0, 0.0, 1.0]),
        "orange" => Some([1.0, 0.5, 0.0, 1.0]),
        "gray" | "grey" => Some([0.5, 0.5, 0.5, 1.0]),
        _ => None,
    }
}

fn parse_stroke_points(st: &Value) -> (Vec<[f32; 2]>, Vec<f32>) {
    let mut points = Vec::new();
    let mut pressures = Vec::new();
    let Some(arr) = st.get("points").and_then(Value::as_array) else {
        return (points, pressures);
    };
    let sep_pressures = st.get("pressures").and_then(Value::as_array);

    for (idx, pt) in arr.iter().enumerate() {
        if let Some(obj) = pt.as_object() {
            let Some(x) = obj.get("x").and_then(Value::as_f64).map(|v| v as f32) else {
                continue;
            };
            let Some(y) = obj.get("y").and_then(Value::as_f64).map(|v| v as f32) else {
                continue;
            };
            if !x.is_finite() || !y.is_finite() {
                continue;
            }
            points.push([x, y]);
            let p = obj
                .get("pressure")
                .or_else(|| obj.get("p"))
                .and_then(Value::as_f64)
                .or_else(|| {
                    sep_pressures
                        .and_then(|ps| ps.get(idx))
                        .and_then(Value::as_f64)
                })
                .map(|v| v as f32)
                .filter(|v| v.is_finite() && *v > 0.0);
            if let Some(p) = p {
                pressures.push(p.clamp(0.05, 2.0));
            }
        } else if let Some(pair) = pt.as_array() {
            if pair.len() < 2 {
                continue;
            }
            let Some(x) = pair[0].as_f64().map(|v| v as f32) else {
                continue;
            };
            let Some(y) = pair[1].as_f64().map(|v| v as f32) else {
                continue;
            };
            if !x.is_finite() || !y.is_finite() {
                continue;
            }
            points.push([x, y]);
            let p = pair
                .get(2)
                .and_then(Value::as_f64)
                .or_else(|| {
                    sep_pressures
                        .and_then(|ps| ps.get(idx))
                        .and_then(Value::as_f64)
                })
                .map(|v| v as f32)
                .filter(|v| v.is_finite() && *v > 0.0);
            if let Some(p) = p {
                pressures.push(p.clamp(0.05, 2.0));
            }
        }
    }
    (points, pressures)
}

fn push_stroke_json(
    st: &Value,
    page_index: usize,
    items: &mut Vec<Item>,
    stroke_infos: &mut Vec<MobixStrokeInfo>,
) {
    let tool = st
        .get("tool")
        .or_else(|| st.get("brush"))
        .and_then(Value::as_str)
        .unwrap_or("pen")
        .to_ascii_lowercase();
    if tool == "eraser" {
        return;
    }
    let (points, pressures) = parse_stroke_points(st);
    if points.is_empty() {
        return;
    }
    let base_width = st
        .get("width")
        .or_else(|| st.get("strokeWidth"))
        .or_else(|| st.get("size"))
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(2.0);
    let effective_width = if pressures.is_empty() {
        base_width
    } else {
        let avg_p = pressures.iter().sum::<f32>() / pressures.len() as f32;
        (base_width * avg_p.clamp(0.25, 2.0)).clamp(0.1, 100.0)
    };
    let mut rgba = st
        .get("color")
        .or_else(|| st.get("strokeColor"))
        .and_then(parse_color_value)
        .unwrap_or([0.0, 0.0, 0.0, 1.0]);
    if let Some(opacity) = st.get("opacity").and_then(Value::as_f64) {
        rgba[3] = (rgba[3] * opacity.clamp(0.0, 1.0) as f32).clamp(0.0, 1.0);
    }
    if (tool.contains("highlighter") || tool.contains("marker")) && rgba[3] >= 0.95 {
        rgba[3] = 0.45;
    }

    stroke_infos.push(MobixStrokeInfo {
        page_index,
        point_count: points.len(),
        pressures,
        width: effective_width,
    });
    items.push(Item::Stroke(Stroke {
        points,
        width: effective_width,
        rgba,
        dash: None,
        parented: false,
    }));
}

fn push_text_json(tx: &Value, items: &mut Vec<Item>, text_count: &mut usize) {
    let text = tx
        .get("text")
        .or_else(|| tx.get("content"))
        .and_then(Value::as_str)
        .unwrap_or("");
    if text.trim().is_empty() {
        return;
    }
    let x = tx
        .get("x")
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite())
        .unwrap_or(0.0);
    let y = tx
        .get("y")
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite())
        .unwrap_or(0.0);
    let size = tx
        .get("fontSize")
        .or_else(|| tx.get("size"))
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(14.0);
    let font = tx
        .get("font")
        .or_else(|| tx.get("fontFamily"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let bold = tx.get("bold").and_then(Value::as_bool).unwrap_or_else(|| {
        tx.get("fontWeight")
            .and_then(|w| {
                w.as_str()
                    .map(|s| s.eq_ignore_ascii_case("bold"))
                    .or_else(|| w.as_u64().map(|n| n >= 600))
            })
            .unwrap_or(false)
    });
    let rgba = tx
        .get("color")
        .and_then(parse_color_value)
        .unwrap_or([0.0, 0.0, 0.0, 1.0]);

    items.push(Item::Text(TextBox {
        x,
        y: y + size,
        size,
        text: text.to_string(),
        font,
        rgb: [rgba[0], rgba[1], rgba[2]],
        bold,
    }));
    *text_count += 1;
}

fn parse_with_caps(
    bytes: &[u8],
    caps: Caps,
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool, MobixMeta), String> {
    let mut zip =
        zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| format!("MobiXournal: {e}"))?;
    if zip.len() > caps.max_entries {
        return Err(format!(
            "MobiXournal: archive has {} entries, exceeding safety cap of {}",
            zip.len(),
            caps.max_entries
        ));
    }

    let mut total_read = 0usize;
    let mut read_named =
        |zip: &mut zip::ZipArchive<Cursor<&[u8]>>, name: &str| -> Result<Vec<u8>, String> {
            if !is_safe_archive_path(name) {
                return Err(format!("MobiXournal: unsafe archive path '{name}'"));
            }
            let entry = zip
                .by_name(name)
                .map_err(|e| format!("MobiXournal: missing '{name}': {e}"))?;
            let remaining = caps.max_total_bytes.saturating_sub(total_read);
            let limit = caps.max_entry_bytes.min(remaining);
            let data = read_entry_capped(entry, limit, name)?;
            total_read = total_read.saturating_add(data.len());
            Ok(data)
        };

    let manifest_raw = read_named(&mut zip, "manifest.json")?;
    let manifest = parse_json_capped(&manifest_raw, caps.max_json_depth, "manifest.json")?;

    let default_w = manifest
        .get("defaultWidth")
        .or_else(|| manifest.get("width"))
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite() && *v > 1.0)
        .unwrap_or(DEFAULT_PAGE_W);
    let default_h = manifest
        .get("defaultHeight")
        .or_else(|| manifest.get("height"))
        .and_then(Value::as_f64)
        .map(|v| v as f32)
        .filter(|v| v.is_finite() && *v > 1.0)
        .unwrap_or(DEFAULT_PAGE_H);
    let is_canvas = manifest
        .get("canvas")
        .and_then(Value::as_bool)
        .unwrap_or(false);

    // Determine page file paths from manifest.pages or by discovering pages/page-N.json.
    let mut page_paths: Vec<String> = Vec::new();
    if let Some(arr) = manifest.get("pages").and_then(Value::as_array) {
        for (idx, entry) in arr.iter().enumerate() {
            if let Some(s) = entry.as_str() {
                let path = if s.starts_with("pages/") {
                    s.to_string()
                } else {
                    format!("pages/{s}")
                };
                if !is_safe_archive_path(&path) {
                    return Err(format!("MobiXournal: unsafe page path '{path}'"));
                }
                page_paths.push(path);
            } else if let Some(obj) = entry.as_object() {
                if let Some(file) = obj
                    .get("file")
                    .or_else(|| obj.get("path"))
                    .and_then(Value::as_str)
                {
                    let path = if file.starts_with("pages/") {
                        file.to_string()
                    } else {
                        format!("pages/{file}")
                    };
                    if !is_safe_archive_path(&path) {
                        return Err(format!("MobiXournal: unsafe page path '{path}'"));
                    }
                    page_paths.push(path);
                } else {
                    page_paths.push(format!("pages/page-{}.json", idx + 1));
                }
            }
        }
    }

    if page_paths.is_empty() {
        let mut discovered: Vec<(usize, String)> = zip
            .file_names()
            .filter_map(|name| Some((page_number_from_path(name)?, name.to_string())))
            .collect();
        discovered.sort_by_key(|(n, _)| *n);
        page_paths = discovered.into_iter().map(|(_, p)| p).collect();
    }

    if page_paths.len() > caps.max_pages {
        return Err(format!(
            "MobiXournal: page count {} exceeds safety cap of {}",
            page_paths.len(),
            caps.max_pages
        ));
    }

    let mut out_pages = Vec::with_capacity(page_paths.len());
    let mut stroke_infos = Vec::new();
    let mut text_count = 0usize;

    for (page_idx, path) in page_paths.iter().enumerate() {
        let raw = read_named(&mut zip, path)?;
        let pj = parse_json_capped(&raw, caps.max_json_depth, path)?;

        let page_w = pj
            .get("width")
            .and_then(Value::as_f64)
            .map(|v| v as f32)
            .filter(|v| v.is_finite() && *v > 1.0)
            .unwrap_or(default_w);
        let page_h = pj
            .get("height")
            .and_then(Value::as_f64)
            .map(|v| v as f32)
            .filter(|v| v.is_finite() && *v > 1.0)
            .unwrap_or(default_h);

        let mut items = Vec::new();

        // Background color if non-white
        if let Some(bg) = pj
            .get("backgroundColor")
            .or_else(|| pj.get("background").and_then(|b| b.get("color")))
            .and_then(parse_color_value)
        {
            if bg[0] < 0.98 || bg[1] < 0.98 || bg[2] < 0.98 {
                items.push(Item::Background(Background {
                    rects: vec![(0.0, 0.0, page_w, page_h, [bg[0], bg[1], bg[2]])],
                }));
            }
        }

        // Top-level strokes & texts
        if let Some(strokes) = pj.get("strokes").and_then(Value::as_array) {
            for st in strokes {
                push_stroke_json(st, page_idx, &mut items, &mut stroke_infos);
            }
        }
        if let Some(texts) = pj
            .get("texts")
            .or_else(|| pj.get("textElements"))
            .and_then(Value::as_array)
        {
            for tx in texts {
                push_text_json(tx, &mut items, &mut text_count);
            }
        }

        // Unified elements array
        if let Some(elements) = pj.get("elements").and_then(Value::as_array) {
            for el in elements {
                match el.get("type").and_then(Value::as_str).unwrap_or("") {
                    "stroke" | "path" => {
                        push_stroke_json(el, page_idx, &mut items, &mut stroke_infos);
                    }
                    "text" => push_text_json(el, &mut items, &mut text_count),
                    "" => {}
                    _ => warn("MobiXournal elements of an unsupported kind left out"),
                }
            }
        }

        // Layers array
        if let Some(layers) = pj.get("layers").and_then(Value::as_array) {
            for layer in layers {
                if layer.get("visible").and_then(Value::as_bool) == Some(false) {
                    continue;
                }
                if let Some(strokes) = layer.get("strokes").and_then(Value::as_array) {
                    for st in strokes {
                        push_stroke_json(st, page_idx, &mut items, &mut stroke_infos);
                    }
                }
                if let Some(texts) = layer
                    .get("texts")
                    .or_else(|| layer.get("textElements"))
                    .and_then(Value::as_array)
                {
                    for tx in texts {
                        push_text_json(tx, &mut items, &mut text_count);
                    }
                }
            }
        }

        let id = pj
            .get("id")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("mobix-{page_idx}"));
        let mut page = Page::new(id, items);
        page.width = page_w;
        page.height = page_h;
        out_pages.push(page);
    }

    if out_pages.is_empty() {
        return Err("MobiXournal: the notebook has no pages".into());
    }

    let meta = MobixMeta {
        title: manifest
            .get("title")
            .and_then(Value::as_str)
            .map(str::to_string),
        version: manifest.get("version").and_then(|v| {
            v.as_str()
                .map(str::to_string)
                .or_else(|| v.as_u64().map(|n| n.to_string()))
        }),
        page_count: out_pages.len(),
        strokes: stroke_infos,
        text_count,
    };

    Ok((Document::empty(), out_pages, is_canvas, meta))
}

pub fn parse_mobix(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool, MobixMeta), String> {
    parse_with_caps(bytes, Caps::default(), warn)
}

pub fn pages(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool), String> {
    let (doc, pages, is_canvas, _meta) = parse_mobix(bytes, warn)?;
    Ok((doc, pages, is_canvas))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    fn build_zip(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut cursor = Cursor::new(Vec::new());
        {
            let mut zw = zip::ZipWriter::new(&mut cursor);
            for (name, data) in files {
                zw.start_file(*name, SimpleFileOptions::default()).unwrap();
                zw.write_all(data).unwrap();
            }
            zw.finish().unwrap();
        }
        cursor.into_inner()
    }

    fn sample_mobix() -> Vec<u8> {
        let manifest = serde_json::json!({
            "format": "mobix",
            "version": "1.0",
            "title": "Physics Lab",
            "defaultWidth": 600.0,
            "defaultHeight": 800.0,
            "pages": ["pages/page-1.json", "pages/page-2.json"]
        });
        let page1 = serde_json::json!({
            "id": "p1",
            "width": 600.0,
            "height": 800.0,
            "backgroundColor": "#fafafa",
            "strokes": [
                {
                    "tool": "pen",
                    "color": "#112233",
                    "width": 4.0,
                    "points": [
                        {"x": 10.0, "y": 20.0, "pressure": 0.4},
                        {"x": 40.0, "y": 50.0, "pressure": 0.8},
                        {"x": 80.0, "y": 60.0, "pressure": 0.6}
                    ]
                },
                {
                    "tool": "highlighter",
                    "color": "#ffee00",
                    "width": 14.0,
                    "points": [[20.0, 100.0, 1.0], [180.0, 100.0, 1.0]]
                }
            ],
            "texts": [
                {
                    "text": "Ohm's Law: V = IR",
                    "x": 30.0,
                    "y": 140.0,
                    "fontSize": 18.0,
                    "color": "#000000",
                    "bold": true
                }
            ]
        });
        let page2 = serde_json::json!({
            "id": "p2",
            "layers": [
                {
                    "visible": true,
                    "strokes": [
                        {
                            "tool": "pen",
                            "color": "blue",
                            "width": 2.0,
                            "points": [[10.0, 10.0], [50.0, 50.0]]
                        }
                    ],
                    "texts": [
                        {
                            "content": "Page 2 Notes",
                            "x": 20.0,
                            "y": 80.0,
                            "size": 14.0
                        }
                    ]
                }
            ]
        });
        build_zip(&[
            ("manifest.json", manifest.to_string().as_bytes()),
            ("pages/page-1.json", page1.to_string().as_bytes()),
            ("pages/page-2.json", page2.to_string().as_bytes()),
        ])
    }

    #[test]
    fn mobix_parses_manifest_pages_pressure_strokes_and_texts() {
        let bytes = sample_mobix();
        assert!(is_mobix(&bytes));
        assert!(!is_mobix(b"not a zip"));

        let mut warnings = Vec::new();
        let (_doc, pages, canvas, meta) = parse_mobix(&bytes, &mut |w| warnings.push(w)).unwrap();
        assert!(warnings.is_empty(), "{warnings:?}");
        assert!(!canvas);
        assert_eq!(meta.title.as_deref(), Some("Physics Lab"));
        assert_eq!(meta.page_count, 2);
        assert_eq!(meta.text_count, 2);
        assert_eq!(meta.strokes.len(), 3);
        assert_eq!(meta.strokes[0].pressures, vec![0.4, 0.8, 0.6]);
        assert!(
            (meta.strokes[0].width - 2.4).abs() < 0.01,
            "base width 4.0 * avg pressure 0.6 = 2.4, got {}",
            meta.strokes[0].width
        );

        assert_eq!(pages.len(), 2);
        assert_eq!(pages[0].width, 600.0);
        assert_eq!(pages[0].height, 800.0);
        assert!(pages[0]
            .items
            .iter()
            .any(|it| matches!(it, Item::Text(t) if t.text == "Ohm's Law: V = IR" && t.bold)));
        assert!(pages[1]
            .items
            .iter()
            .any(|it| matches!(it, Item::Text(t) if t.text == "Page 2 Notes")));
    }

    #[test]
    fn mobix_enforces_entry_count_depth_size_and_path_caps() {
        // 1. Entry count cap
        let bytes = sample_mobix();
        let tiny_entries = Caps {
            max_entries: 2,
            ..Caps::default()
        };
        let err = parse_with_caps(&bytes, tiny_entries, &mut |_| {})
            .err()
            .expect("expected entry count error");
        assert!(err.contains("entries"), "{err}");

        // 2. Entry size cap
        let tiny_size = Caps {
            max_entry_bytes: 32,
            ..Caps::default()
        };
        let err = parse_with_caps(&bytes, tiny_size, &mut |_| {})
            .err()
            .expect("expected entry size error");
        assert!(err.contains("safety limit"), "{err}");

        // 3. JSON nesting depth cap
        let deep = format!(
            "{}1{}",
            "[".repeat(MAX_JSON_DEPTH + 5),
            "]".repeat(MAX_JSON_DEPTH + 5)
        );
        let deep_zip = build_zip(&[("manifest.json", deep.as_bytes())]);
        let err = parse_mobix(&deep_zip, &mut |_| {})
            .err()
            .expect("expected depth error");
        assert!(err.contains("nesting depth"), "{err}");

        // 4. Path traversal rejected
        let evil_manifest = serde_json::json!({
            "format": "mobix",
            "pages": ["../secret.json"]
        });
        let evil_zip = build_zip(&[("manifest.json", evil_manifest.to_string().as_bytes())]);
        let err = parse_mobix(&evil_zip, &mut |_| {})
            .err()
            .expect("expected unsafe path error");
        assert!(err.contains("unsafe"), "{err}");
    }
}
