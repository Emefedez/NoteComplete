use base64::{engine::general_purpose::STANDARD, Engine};
use flate2::read::GzDecoder;
use oblyx::doc::{Background, Document, ImageEl, Item, Page, PdfBgEl, Stroke, TextBox};
use serde_json::Value;
use std::collections::HashMap;
use std::io::{Cursor, Read};

const DEFAULT_PAGE_W: f32 = 595.28;
const DEFAULT_PAGE_H: f32 = 841.89;
const MAX_XML_BYTES: usize = 32 * 1024 * 1024;
const MAX_ZIP_ENTRIES: usize = 1024;
const MAX_ATTACHMENT_BYTES: usize = 32 * 1024 * 1024;
const MAX_XML_DEPTH: usize = 64;
const MAX_PAGES: usize = 2000;

/// Parsed metadata and document structure from a Xournal++ `.xopp` file.
#[derive(Debug, Clone)]
pub struct XoppMeta {
    pub title: Option<String>,
    pub mobix_meta: Option<Value>,
    pub page_count: usize,
    pub stroke_count: usize,
    pub text_count: usize,
}

pub fn is_xopp(bytes: &[u8]) -> bool {
    if bytes.starts_with(&[0x1f, 0x8b]) {
        let mut head = vec![0u8; 1024];
        let mut gz = GzDecoder::new(bytes);
        let mut n = 0;
        while n < head.len() {
            match gz.read(&mut head[n..]) {
                Ok(0) | Err(_) => break,
                Ok(k) => n += k,
            }
        }
        return looks_like_xournal_xml(&head[..n]);
    }
    if bytes.starts_with(b"PK\x03\x04") {
        return zip_has_xournal_xml(bytes);
    }
    looks_like_xournal_xml(&bytes[..bytes.len().min(1024)])
}

fn looks_like_xournal_xml(head: &[u8]) -> bool {
    let head = head.strip_prefix(b"\xef\xbb\xbf").unwrap_or(head);
    let s = String::from_utf8_lossy(head);
    let trimmed = s.trim_start();
    (trimmed.starts_with("<?xml") || trimmed.starts_with("<xournal"))
        && trimmed.contains("<xournal")
}

fn zip_has_xournal_xml(bytes: &[u8]) -> bool {
    let Ok(mut zip) = zip::ZipArchive::new(Cursor::new(bytes)) else {
        return false;
    };
    if zip.len() > MAX_ZIP_ENTRIES {
        return false;
    }
    for i in 0..zip.len() {
        let Ok(mut entry) = zip.by_index(i) else {
            continue;
        };
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().to_ascii_lowercase();
        if !(name.ends_with(".xml") || name.ends_with(".xopp")) {
            continue;
        }
        let mut head = vec![0u8; 1024];
        let mut n = 0;
        while n < head.len() {
            match entry.read(&mut head[n..]) {
                Ok(0) | Err(_) => break,
                Ok(k) => n += k,
            }
        }
        if looks_like_xournal_xml(&head[..n]) {
            return true;
        }
    }
    false
}

fn read_capped(mut reader: impl Read, max_bytes: usize, label: &str) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let n = reader
            .read(&mut chunk)
            .map_err(|e| format!("Xournal++: failed reading {label}: {e}"))?;
        if n == 0 {
            break;
        }
        if buf.len().saturating_add(n) > max_bytes {
            return Err(format!(
                "Xournal++: {label} exceeds safety limit of {max_bytes} bytes"
            ));
        }
        buf.extend_from_slice(&chunk[..n]);
    }
    Ok(buf)
}

fn extract_xml_and_assets(bytes: &[u8]) -> Result<(String, HashMap<String, Vec<u8>>), String> {
    let mut assets = HashMap::new();
    if bytes.starts_with(&[0x1f, 0x8b]) {
        let raw = read_capped(GzDecoder::new(bytes), MAX_XML_BYTES, "gzip stream")?;
        let xml = String::from_utf8(raw)
            .map_err(|_| "Xournal++: decompressed XML is not valid UTF-8".to_string())?;
        return Ok((xml, assets));
    }
    if bytes.starts_with(b"PK\x03\x04") {
        let mut zip =
            zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| format!("Xournal++: {e}"))?;
        if zip.len() > MAX_ZIP_ENTRIES {
            return Err(format!(
                "Xournal++: archive exceeds maximum of {MAX_ZIP_ENTRIES} entries"
            ));
        }
        let mut xml_content: Option<String> = None;
        for i in 0..zip.len() {
            let entry = zip.by_index(i).map_err(|e| format!("Xournal++: {e}"))?;
            if entry.is_dir() {
                continue;
            }
            let name = entry.name().to_string();
            if name.contains("..") || name.starts_with('/') {
                continue;
            }
            let lower = name.to_ascii_lowercase();
            if xml_content.is_none() && (lower.ends_with(".xml") || lower.ends_with(".xopp")) {
                let raw = read_capped(entry, MAX_XML_BYTES, &name)?;
                if looks_like_xournal_xml(&raw[..raw.len().min(1024)]) {
                    let s = String::from_utf8(raw)
                        .map_err(|_| "Xournal++: XML entry is not valid UTF-8".to_string())?;
                    xml_content = Some(s);
                    continue;
                }
            } else if lower.ends_with(".pdf") {
                if let Ok(data) = read_capped(entry, MAX_ATTACHMENT_BYTES, &name) {
                    if data.starts_with(b"%PDF-") {
                        let base = name.rsplit('/').next().unwrap_or(&name).to_string();
                        assets.insert(name, data.clone());
                        assets.insert(base, data);
                    }
                }
            }
        }
        let xml = xml_content
            .ok_or_else(|| "Xournal++: ZIP archive contains no Xournal XML".to_string())?;
        return Ok((xml, assets));
    }
    if bytes.len() > MAX_XML_BYTES {
        return Err(format!(
            "Xournal++: XML exceeds safety limit of {MAX_XML_BYTES} bytes"
        ));
    }
    let raw = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    let xml = String::from_utf8(raw.to_vec())
        .map_err(|_| "Xournal++: XML is not valid UTF-8".to_string())?;
    Ok((xml, assets))
}

#[derive(Debug)]
enum XmlEvent {
    Start {
        name: String,
        attrs: Vec<(String, String)>,
        self_closing: bool,
    },
    End(String),
    Text(String),
    Comment(String),
}

fn unescape_xml(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        rest = &rest[amp + 1..];
        if let Some(semi) = rest.find(';') {
            let entity = &rest[..semi];
            let decoded = match entity {
                "amp" => Some('&'),
                "lt" => Some('<'),
                "gt" => Some('>'),
                "quot" => Some('"'),
                "apos" => Some('\''),
                _ if entity.starts_with("#x") || entity.starts_with("#X") => {
                    u32::from_str_radix(&entity[2..], 16)
                        .ok()
                        .and_then(char::from_u32)
                }
                _ if entity.starts_with('#') => {
                    entity[1..].parse::<u32>().ok().and_then(char::from_u32)
                }
                _ => None,
            };
            if let Some(ch) = decoded {
                out.push(ch);
                rest = &rest[semi + 1..];
            } else {
                out.push('&');
            }
        } else {
            out.push('&');
            break;
        }
    }
    out.push_str(rest);
    out
}

fn parse_attrs(mut s: &str) -> Vec<(String, String)> {
    let mut attrs = Vec::new();
    loop {
        s = s.trim_start();
        if s.is_empty() {
            break;
        }
        let Some(eq) = s.find('=') else {
            break;
        };
        let key = s[..eq].trim();
        s = s[eq + 1..].trim_start();
        let Some(quote) = s.chars().next().filter(|&c| c == '"' || c == '\'') else {
            break;
        };
        s = &s[quote.len_utf8()..];
        let Some(end) = s.find(quote) else {
            break;
        };
        let val = unescape_xml(&s[..end]);
        attrs.push((key.to_string(), val));
        s = &s[end + quote.len_utf8()..];
    }
    attrs
}

fn tokenize_xml(xml: &str) -> Result<Vec<XmlEvent>, String> {
    let mut events = Vec::new();
    let bytes = xml.as_bytes();
    let mut i = 0;
    let mut depth = 0usize;

    while i < bytes.len() {
        if bytes[i] == b'<' {
            let rest = &xml[i..];
            if let Some(after) = rest.strip_prefix("<!--") {
                let end = after
                    .find("-->")
                    .ok_or_else(|| "Xournal++: unterminated XML comment".to_string())?;
                events.push(XmlEvent::Comment(after[..end].to_string()));
                i += 4 + end + 3;
            } else if let Some(after) = rest.strip_prefix("<![CDATA[") {
                let end = after
                    .find("]]>")
                    .ok_or_else(|| "Xournal++: unterminated CDATA".to_string())?;
                events.push(XmlEvent::Text(after[..end].to_string()));
                i += 9 + end + 3;
            } else if let Some(after) = rest.strip_prefix("<?") {
                let end = after
                    .find("?>")
                    .ok_or_else(|| "Xournal++: unterminated XML declaration".to_string())?;
                i += 2 + end + 2;
            } else if let Some(after) = rest.strip_prefix("<!") {
                let end = after
                    .find('>')
                    .ok_or_else(|| "Xournal++: unterminated DOCTYPE".to_string())?;
                i += 2 + end + 1;
            } else if let Some(after) = rest.strip_prefix("</") {
                let end = after
                    .find('>')
                    .ok_or_else(|| "Xournal++: unterminated end tag".to_string())?;
                let name = after[..end].trim().to_string();
                depth = depth.saturating_sub(1);
                events.push(XmlEvent::End(name));
                i += 2 + end + 1;
            } else {
                // Find closing '>' outside quoted attribute values
                let mut quote: Option<u8> = None;
                let mut end = None;
                for (offset, &b) in bytes[i + 1..].iter().enumerate() {
                    match quote {
                        Some(q) if b == q => quote = None,
                        Some(_) => {}
                        None if b == b'"' || b == b'\'' => quote = Some(b),
                        None if b == b'>' => {
                            end = Some(i + 1 + offset);
                            break;
                        }
                        None => {}
                    }
                }
                let end = end.ok_or_else(|| "Xournal++: unterminated start tag".to_string())?;
                let inner = xml[i + 1..end].trim();
                let (inner, self_closing) = match inner.strip_suffix('/') {
                    Some(stripped) => (stripped.trim_end(), true),
                    None => (inner, false),
                };
                let split = inner
                    .find(|c: char| c.is_ascii_whitespace())
                    .unwrap_or(inner.len());
                let name = inner[..split].to_string();
                let attrs = parse_attrs(&inner[split..]);
                if !self_closing {
                    depth += 1;
                    if depth > MAX_XML_DEPTH {
                        return Err(format!(
                            "Xournal++: XML nesting depth exceeds limit of {MAX_XML_DEPTH}"
                        ));
                    }
                }
                events.push(XmlEvent::Start {
                    name,
                    attrs,
                    self_closing,
                });
                i = end + 1;
            }
        } else {
            let next = xml[i..].find('<').map_or(bytes.len(), |off| i + off);
            let text = unescape_xml(&xml[i..next]);
            if !text.is_empty() {
                events.push(XmlEvent::Text(text));
            }
            i = next;
        }
    }
    Ok(events)
}

fn attr<'a>(attrs: &'a [(String, String)], key: &str) -> Option<&'a str> {
    attrs
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(key))
        .map(|(_, v)| v.as_str())
}

fn parse_color(raw: &str) -> [f32; 4] {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix('#') {
        if let Some(rgba) = parse_hex_color(hex) {
            return rgba;
        }
    }
    match s.to_ascii_lowercase().as_str() {
        "black" => [0.0, 0.0, 0.0, 1.0],
        "white" => [1.0, 1.0, 1.0, 1.0],
        "blue" => [0.2, 0.2, 0.8, 1.0],
        "red" => [1.0, 0.0, 0.0, 1.0],
        "green" => [0.0, 0.5, 0.0, 1.0],
        "gray" | "grey" => [0.5, 0.5, 0.5, 1.0],
        "lightblue" => [0.0, 0.75, 1.0, 1.0],
        "lightgreen" => [0.0, 1.0, 0.0, 1.0],
        "magenta" => [1.0, 0.0, 1.0, 1.0],
        "orange" => [1.0, 0.5, 0.0, 1.0],
        "yellow" => [1.0, 1.0, 0.0, 1.0],
        _ => [0.0, 0.0, 0.0, 1.0],
    }
}

fn parse_hex_color(hex: &str) -> Option<[f32; 4]> {
    match hex.len() {
        8 => {
            let r = u8::from_str_radix(&hex[0..2], 16).ok()? as f32 / 255.0;
            let g = u8::from_str_radix(&hex[2..4], 16).ok()? as f32 / 255.0;
            let b = u8::from_str_radix(&hex[4..6], 16).ok()? as f32 / 255.0;
            let a = u8::from_str_radix(&hex[6..8], 16).ok()? as f32 / 255.0;
            Some([r, g, b, a])
        }
        6 => {
            let r = u8::from_str_radix(&hex[0..2], 16).ok()? as f32 / 255.0;
            let g = u8::from_str_radix(&hex[2..4], 16).ok()? as f32 / 255.0;
            let b = u8::from_str_radix(&hex[4..6], 16).ok()? as f32 / 255.0;
            Some([r, g, b, 1.0])
        }
        3 => {
            let r = u8::from_str_radix(&hex[0..1], 16).ok()? as f32 / 15.0;
            let g = u8::from_str_radix(&hex[1..2], 16).ok()? as f32 / 15.0;
            let b = u8::from_str_radix(&hex[2..3], 16).ok()? as f32 / 15.0;
            Some([r, g, b, 1.0])
        }
        _ => None,
    }
}

fn parse_stroke_width(raw: Option<&str>) -> f32 {
    let Some(raw) = raw else {
        return 1.41;
    };
    let mut vals = raw
        .split_whitespace()
        .filter_map(|t| t.parse::<f32>().ok())
        .filter(|v| v.is_finite() && *v > 0.0);
    let Some(first) = vals.next() else {
        return 1.41;
    };
    // Xournal++ stores variable pressure widths as: nominal_width w1 w2 ...
    // If pressure widths follow, average them for a representative thickness.
    let (sum, count) = vals.fold((0.0f32, 0usize), |(s, c), v| (s + v, c + 1));
    if count > 0 {
        (sum / count as f32).clamp(0.1, 100.0)
    } else {
        first.clamp(0.1, 100.0)
    }
}

fn parse_points(raw: &str) -> Vec<[f32; 2]> {
    let nums: Vec<f32> = raw
        .split_whitespace()
        .filter_map(|t| t.parse::<f32>().ok())
        .filter(|v| v.is_finite())
        .collect();
    nums.as_chunks::<2>().0.to_vec()
}

/// Extract `<!-- mobix:meta {...} -->` JSON comment if present in a `.xopp` file.
pub fn extract_mobix_meta(bytes: &[u8]) -> Result<Option<Value>, String> {
    let (xml, _) = extract_xml_and_assets(bytes)?;
    let events = tokenize_xml(&xml)?;
    for ev in events {
        if let XmlEvent::Comment(comment) = ev {
            if let Some(meta) = parse_mobix_meta_comment(&comment) {
                return Ok(Some(meta));
            }
        }
    }
    Ok(None)
}

fn parse_mobix_meta_comment(comment: &str) -> Option<Value> {
    let trimmed = comment.trim();
    let payload = trimmed.strip_prefix("mobix:meta")?.trim();
    serde_json::from_str::<Value>(payload).ok()
}

struct PendingStroke {
    tool: String,
    rgba: [f32; 4],
    width: f32,
    body: String,
}

struct PendingText {
    x: f32,
    y: f32,
    size: f32,
    font: Option<String>,
    rgb: [f32; 3],
    bold: bool,
    body: String,
}

struct PendingImage {
    left: f32,
    top: f32,
    right: f32,
    bottom: f32,
    body: String,
}

/// Parse a `.xopp` notebook and return `(Document, Vec<Page>, is_canvas, XoppMeta)`.
pub fn parse_xopp(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool, XoppMeta), String> {
    let (xml, assets) = extract_xml_and_assets(bytes)?;
    let events = tokenize_xml(&xml)?;

    let mut doc = Document::empty();
    let mut attached_pdfs: HashMap<String, String> = HashMap::new();
    let mut next_img = 0usize;

    let mut pages_out: Vec<Page> = Vec::new();
    let mut current_page: Option<(f32, f32, Vec<Item>)> = None;
    let mut layer_visible = true;
    let mut in_title = false;
    let mut title_buf = String::new();
    let mut mobix_meta: Option<Value> = None;
    let mut pending_stroke: Option<PendingStroke> = None;
    let mut pending_text: Option<PendingText> = None;
    let mut pending_image: Option<PendingImage> = None;
    let mut stroke_count = 0usize;
    let mut text_count = 0usize;

    for ev in events {
        match ev {
            XmlEvent::Comment(comment) => {
                if mobix_meta.is_none() {
                    mobix_meta = parse_mobix_meta_comment(&comment);
                }
            }
            XmlEvent::Start {
                name,
                attrs,
                self_closing,
            } => match name.as_str() {
                "title" if !self_closing => {
                    in_title = true;
                    title_buf.clear();
                }
                "page" => {
                    if pages_out.len() >= MAX_PAGES {
                        return Err(format!(
                            "Xournal++: page count exceeds safety limit of {MAX_PAGES}"
                        ));
                    }
                    let w = attr(&attrs, "width")
                        .and_then(|v| v.parse::<f32>().ok())
                        .filter(|v| v.is_finite() && *v > 1.0)
                        .unwrap_or(DEFAULT_PAGE_W);
                    let h = attr(&attrs, "height")
                        .and_then(|v| v.parse::<f32>().ok())
                        .filter(|v| v.is_finite() && *v > 1.0)
                        .unwrap_or(DEFAULT_PAGE_H);
                    if self_closing {
                        let mut page = Page::new(format!("xopp-{}", pages_out.len()), Vec::new());
                        page.width = w;
                        page.height = h;
                        pages_out.push(page);
                    } else {
                        current_page = Some((w, h, Vec::new()));
                    }
                }
                "background" => {
                    if let Some((page_w, page_h, ref mut items)) = current_page {
                        let bg_type = attr(&attrs, "type").unwrap_or("solid");
                        if bg_type.eq_ignore_ascii_case("solid") {
                            if let Some(color_str) = attr(&attrs, "color") {
                                let rgba = parse_color(color_str);
                                if rgba[0] < 0.98 || rgba[1] < 0.98 || rgba[2] < 0.98 {
                                    items.push(Item::Background(Background {
                                        rects: vec![(
                                            0.0,
                                            0.0,
                                            page_w,
                                            page_h,
                                            [rgba[0], rgba[1], rgba[2]],
                                        )],
                                    }));
                                }
                            }
                        } else if bg_type.eq_ignore_ascii_case("pdf") {
                            let pageno = attr(&attrs, "pageno")
                                .and_then(|v| v.parse::<u64>().ok())
                                .unwrap_or(1)
                                .max(1);
                            if let Some(filename) = attr(&attrs, "filename") {
                                let base = filename.rsplit(['/', '\\']).next().unwrap_or(filename);
                                let resolved_key = if let Some(key) = attached_pdfs.get(base) {
                                    Some(key.clone())
                                } else if let Some(pdf_bytes) =
                                    assets.get(filename).or_else(|| assets.get(base))
                                {
                                    let key = format!("xopp-pdf-{}.pdf", attached_pdfs.len());
                                    doc.insert_attachment(key.clone(), pdf_bytes.clone());
                                    attached_pdfs.insert(base.to_string(), key.clone());
                                    Some(key)
                                } else {
                                    None
                                };
                                if let Some(key) = resolved_key {
                                    items.push(Item::PdfBackground(PdfBgEl {
                                        attachment: key,
                                        pdf_page: pageno,
                                        x: 0.0,
                                        y: 0.0,
                                        w: page_w,
                                        h: page_h,
                                        src_w: page_w,
                                        src_h: page_h,
                                    }));
                                } else {
                                    warn("External Xournal++ PDF background not bundled");
                                }
                            }
                        }
                    }
                }
                "layer" => {
                    layer_visible = attr(&attrs, "visible")
                        .map(|v| !v.eq_ignore_ascii_case("false") && v != "0")
                        .unwrap_or(true);
                }
                "stroke" if !self_closing && layer_visible => {
                    let tool = attr(&attrs, "tool").unwrap_or("pen").to_ascii_lowercase();
                    let mut rgba = attr(&attrs, "color")
                        .map(parse_color)
                        .unwrap_or([0.0, 0.0, 0.0, 1.0]);
                    if tool == "highlighter" && rgba[3] >= 0.95 {
                        rgba[3] = 0.45;
                    }
                    let width = parse_stroke_width(attr(&attrs, "width"));
                    pending_stroke = Some(PendingStroke {
                        tool,
                        rgba,
                        width,
                        body: String::new(),
                    });
                }
                "text" if !self_closing && layer_visible => {
                    let x = attr(&attrs, "x")
                        .and_then(|v| v.parse::<f32>().ok())
                        .filter(|v| v.is_finite())
                        .unwrap_or(0.0);
                    let y = attr(&attrs, "y")
                        .and_then(|v| v.parse::<f32>().ok())
                        .filter(|v| v.is_finite())
                        .unwrap_or(0.0);
                    let size = attr(&attrs, "size")
                        .and_then(|v| v.parse::<f32>().ok())
                        .filter(|v| v.is_finite() && *v > 0.0)
                        .unwrap_or(12.0);
                    let font = attr(&attrs, "font").map(|s| s.to_string());
                    let bold = font
                        .as_deref()
                        .is_some_and(|f| f.to_ascii_lowercase().contains("bold"));
                    let rgba = attr(&attrs, "color")
                        .map(parse_color)
                        .unwrap_or([0.0, 0.0, 0.0, 1.0]);
                    pending_text = Some(PendingText {
                        x,
                        y,
                        size,
                        font,
                        rgb: [rgba[0], rgba[1], rgba[2]],
                        bold,
                        body: String::new(),
                    });
                }
                "image" if !self_closing && layer_visible => {
                    let left = attr(&attrs, "left")
                        .and_then(|v| v.parse::<f32>().ok())
                        .unwrap_or(0.0);
                    let top = attr(&attrs, "top")
                        .and_then(|v| v.parse::<f32>().ok())
                        .unwrap_or(0.0);
                    let right = attr(&attrs, "right")
                        .and_then(|v| v.parse::<f32>().ok())
                        .unwrap_or(left);
                    let bottom = attr(&attrs, "bottom")
                        .and_then(|v| v.parse::<f32>().ok())
                        .unwrap_or(top);
                    pending_image = Some(PendingImage {
                        left,
                        top,
                        right,
                        bottom,
                        body: String::new(),
                    });
                }
                _ => {}
            },
            XmlEvent::Text(text) => {
                if in_title {
                    title_buf.push_str(&text);
                } else if let Some(ref mut st) = pending_stroke {
                    st.body.push_str(&text);
                } else if let Some(ref mut tx) = pending_text {
                    tx.body.push_str(&text);
                } else if let Some(ref mut im) = pending_image {
                    im.body.push_str(&text);
                }
            }
            XmlEvent::End(name) => match name.as_str() {
                "title" => {
                    in_title = false;
                }
                "layer" => {
                    layer_visible = true;
                }
                "stroke" => {
                    if let Some(st) = pending_stroke.take() {
                        if st.tool != "eraser" {
                            let points = parse_points(&st.body);
                            if !points.is_empty() {
                                if let Some((_, _, ref mut items)) = current_page {
                                    items.push(Item::Stroke(Stroke {
                                        points,
                                        width: st.width,
                                        rgba: st.rgba,
                                        dash: None,
                                        parented: false,
                                    }));
                                    stroke_count += 1;
                                }
                            }
                        }
                    }
                }
                "text" => {
                    if let Some(tx) = pending_text.take() {
                        if !tx.body.trim().is_empty() {
                            if let Some((_, _, ref mut items)) = current_page {
                                items.push(Item::Text(TextBox {
                                    x: tx.x,
                                    y: tx.y + tx.size,
                                    size: tx.size,
                                    text: tx.body,
                                    font: tx.font,
                                    rgb: tx.rgb,
                                    bold: tx.bold,
                                }));
                                text_count += 1;
                            }
                        }
                    }
                }
                "image" => {
                    if let Some(im) = pending_image.take() {
                        let cleaned: String = im
                            .body
                            .chars()
                            .filter(|c| !c.is_ascii_whitespace())
                            .collect();
                        if let Ok(raw) = STANDARD.decode(&cleaned) {
                            if raw.starts_with(b"\x89PNG\r\n\x1a\n")
                                || raw.starts_with(b"\xff\xd8\xff")
                            {
                                let w = (im.right - im.left).abs().max(1.0);
                                let h = (im.bottom - im.top).abs().max(1.0);
                                let key = format!("xopp-img-{next_img}");
                                next_img += 1;
                                doc.insert_attachment(key.clone(), raw);
                                if let Some((_, _, ref mut items)) = current_page {
                                    items.push(Item::Image(ImageEl {
                                        attachment: key,
                                        x: im.left.min(im.right),
                                        y: im.top.min(im.bottom),
                                        w,
                                        h,
                                        from_frame: false,
                                        bytes: None,
                                    }));
                                }
                            } else {
                                warn("Xournal++ images in an unsupported format left out");
                            }
                        } else {
                            warn("Xournal++ images that could not be decoded left out");
                        }
                    }
                }
                "page" => {
                    if let Some((w, h, items)) = current_page.take() {
                        let mut page = Page::new(format!("xopp-{}", pages_out.len()), items);
                        page.width = w;
                        page.height = h;
                        pages_out.push(page);
                    }
                }
                _ => {}
            },
        }
    }

    if pages_out.is_empty() {
        return Err("Xournal++: the notebook has no pages".into());
    }

    let is_canvas = mobix_meta
        .as_ref()
        .and_then(|m| m.get("canvas").and_then(Value::as_bool))
        .unwrap_or(false);

    let meta = XoppMeta {
        title: (!title_buf.trim().is_empty()).then(|| title_buf.trim().to_string()),
        mobix_meta,
        page_count: pages_out.len(),
        stroke_count,
        text_count,
    };

    Ok((doc, pages_out, is_canvas, meta))
}

pub fn pages(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool), String> {
    let (doc, pages, is_canvas, _meta) = parse_xopp(bytes, warn)?;
    Ok((doc, pages, is_canvas))
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::{write::GzEncoder, Compression};
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    fn gzip(data: &[u8]) -> Vec<u8> {
        let mut enc = GzEncoder::new(Vec::new(), Compression::fast());
        enc.write_all(data).unwrap();
        enc.finish().unwrap()
    }

    fn zip_single(name: &str, data: &[u8]) -> Vec<u8> {
        let mut cursor = Cursor::new(Vec::new());
        {
            let mut zw = zip::ZipWriter::new(&mut cursor);
            zw.start_file(name, SimpleFileOptions::default()).unwrap();
            zw.write_all(data).unwrap();
            zw.finish().unwrap();
        }
        cursor.into_inner()
    }

    const SAMPLE_XOPP_XML: &str = r##"<?xml version="1.0" standalone="no"?>
<!-- mobix:meta {"version":2,"author":"Ada","canvas":false,"tags":["math","lecture"]} -->
<xournal creator="Xournal++ 1.2.3" fileversion="4">
  <title>Linear Algebra Notes</title>
  <page width="612.0" height="792.0">
    <background type="solid" color="#fef9e7ff" style="lined"/>
    <layer>
      <stroke tool="pen" color="black" width="1.41 0.90 1.20 1.50">10.0 20.0 50.0 40.0 90.0 30.0</stroke>
      <stroke tool="highlighter" color="yellow" width="12.0">15.0 60.0 120.0 60.0</stroke>
      <stroke tool="eraser" color="white" width="8.0">20.0 20.0 30.0 30.0</stroke>
      <text font="Sans Bold" size="16.0" x="40.0" y="100.0" color="#112233ff">Eigenvalues &amp; Vectors</text>
    </layer>
    <layer visible="false">
      <stroke tool="pen" color="red" width="2.0">0.0 0.0 100.0 100.0</stroke>
    </layer>
  </page>
  <page width="595.28" height="841.89">
    <background type="solid" color="white" style="plain"/>
    <layer>
      <stroke tool="pen" color="#0055aaff" width="2.5">25.0 25.0 75.0 75.0</stroke>
    </layer>
  </page>
</xournal>"##;

    #[test]
    fn gzipped_xopp_parses_pages_layers_strokes_text_and_mobix_meta() {
        let bytes = gzip(SAMPLE_XOPP_XML.as_bytes());
        assert!(is_xopp(&bytes));
        assert!(!is_xopp(b"\x1f\x8b not gzip"));
        assert!(!is_xopp(b"plain text"));

        let mut warnings = Vec::new();
        let (_doc, pages, canvas, meta) = parse_xopp(&bytes, &mut |w| warnings.push(w)).unwrap();
        assert!(warnings.is_empty(), "{warnings:?}");
        assert!(!canvas);
        assert_eq!(meta.title.as_deref(), Some("Linear Algebra Notes"));
        assert_eq!(meta.page_count, 2);
        assert_eq!(
            meta.stroke_count, 3,
            "2 visible strokes on p1 + 1 on p2 (eraser & hidden layer skipped)"
        );
        assert_eq!(meta.text_count, 1);

        let mobix = meta.mobix_meta.expect("mobix:meta comment detected");
        assert_eq!(mobix["version"], 2);
        assert_eq!(mobix["author"], "Ada");

        assert_eq!(pages.len(), 2);
        assert_eq!(pages[0].width, 612.0);
        assert_eq!(pages[0].height, 792.0);
        assert!(matches!(pages[0].items[0], Item::Background(_)));

        let strokes: Vec<&Stroke> = pages[0]
            .items
            .iter()
            .filter_map(|it| match it {
                Item::Stroke(s) => Some(s),
                _ => None,
            })
            .collect();
        assert_eq!(strokes.len(), 2);
        assert_eq!(strokes[0].points.len(), 3);
        assert!((strokes[0].width - 1.2).abs() < 0.01);
        assert!(
            strokes[1].rgba[3] < 0.95,
            "highlighter should be translucent"
        );

        let texts: Vec<&TextBox> = pages[0]
            .items
            .iter()
            .filter_map(|it| match it {
                Item::Text(t) => Some(t),
                _ => None,
            })
            .collect();
        assert_eq!(texts.len(), 1);
        assert_eq!(texts[0].text, "Eigenvalues & Vectors");
        assert!(texts[0].bold);
    }

    #[test]
    fn zip_packaged_xopp_is_detected_and_parsed() {
        let bytes = zip_single("content.xml", SAMPLE_XOPP_XML.as_bytes());
        assert!(is_xopp(&bytes));
        let meta = extract_mobix_meta(&bytes)
            .unwrap()
            .expect("mobix:meta in zip");
        assert_eq!(meta["tags"][0], "math");

        let mut warnings = Vec::new();
        let (_doc, pages, _canvas) = pages(&bytes, &mut |w| warnings.push(w)).unwrap();
        assert_eq!(pages.len(), 2);
    }
}
