use oblyx::doc::{Background, Document, Item, Page, PathEl, ShapeEl, ShapeKind, Stroke, TextBox};
use serde_json::Value;

const DEFAULT_PAGE_W: f32 = 595.28;
const DEFAULT_PAGE_H: f32 = 841.89;
const MAX_JSON_BYTES: usize = 32 * 1024 * 1024;
const MAX_JSON_DEPTH: usize = 64;
const MAX_PAGES: usize = 1_000;

#[derive(Debug, Clone, PartialEq)]
pub struct InksteadLink {
    pub page_index: usize,
    pub object_id: Option<String>,
    pub object_type: String,
    pub target: String,
    pub label: Option<String>,
}

#[derive(Debug, Clone)]
pub struct InksteadGraph {
    pub page_index: usize,
    pub bounds: [f32; 4],
    pub title: Option<String>,
    pub expression: Option<String>,
    pub series_count: usize,
    pub link: Option<String>,
}

#[derive(Debug, Clone)]
pub struct InksteadMeta {
    pub title: Option<String>,
    pub page_count: usize,
    pub stroke_count: usize,
    pub shape_count: usize,
    pub text_count: usize,
    pub graphs: Vec<InksteadGraph>,
    pub links: Vec<InksteadLink>,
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
                        "InkStead: JSON nesting depth exceeds safety limit of {max_depth}"
                    ));
                }
            }
            b'}' | b']' => depth = depth.saturating_sub(1),
            _ => {}
        }
    }
    Ok(())
}

fn trim_bom_ws(bytes: &[u8]) -> &[u8] {
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    let start = bytes
        .iter()
        .position(|b| !b.is_ascii_whitespace())
        .unwrap_or(bytes.len());
    &bytes[start..]
}

fn is_inkstead_object_type(t: &str) -> bool {
    matches!(
        t.to_ascii_lowercase().as_str(),
        "stroke"
            | "path"
            | "freehand"
            | "shape"
            | "rect"
            | "rectangle"
            | "ellipse"
            | "circle"
            | "triangle"
            | "diamond"
            | "polygon"
            | "line"
            | "text"
            | "graph"
    )
}

fn has_inkstead_objects(page: &Value) -> bool {
    if let Some(objs) = page
        .get("objects")
        .or_else(|| page.get("elements"))
        .and_then(Value::as_array)
    {
        if objs.iter().any(|o| {
            o.get("type")
                .and_then(Value::as_str)
                .is_some_and(is_inkstead_object_type)
        }) {
            return true;
        }
    }
    if page
        .get("graphs")
        .and_then(Value::as_array)
        .is_some_and(|a| !a.is_empty())
    {
        return true;
    }
    false
}

pub fn is_inkstead(bytes: &[u8]) -> bool {
    if bytes.is_empty() || bytes.len() > MAX_JSON_BYTES {
        return false;
    }
    let trimmed = trim_bom_ws(bytes);
    if !trimmed.starts_with(b"{") {
        return false;
    }
    if check_json_depth(trimmed, MAX_JSON_DEPTH).is_err() {
        return false;
    }
    let Ok(v) = serde_json::from_slice::<Value>(trimmed) else {
        return false;
    };
    let Some(obj) = v.as_object() else {
        return false;
    };
    if let Some(marker) = obj
        .get("format")
        .or_else(|| obj.get("app"))
        .or_else(|| obj.get("schema"))
        .and_then(Value::as_str)
    {
        let lower = marker.to_ascii_lowercase();
        if lower.contains("inkstead") || lower.contains("inkj") {
            return true;
        }
    }
    if has_inkstead_objects(&v) {
        return true;
    }
    if let Some(pages) = obj.get("pages").and_then(Value::as_array) {
        if pages.iter().any(has_inkstead_objects) {
            return true;
        }
    }
    false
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
    if s.eq_ignore_ascii_case("none") || s.eq_ignore_ascii_case("transparent") {
        return Some([0.0, 0.0, 0.0, 0.0]);
    }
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

fn f32_field(v: &Value, keys: &[&str]) -> Option<f32> {
    keys.iter()
        .find_map(|k| v.get(*k).and_then(Value::as_f64))
        .map(|n| n as f32)
        .filter(|n| n.is_finite())
}

fn parse_points_array(arr: &[Value]) -> (Vec<[f32; 2]>, Vec<f32>) {
    let mut points = Vec::new();
    let mut pressures = Vec::new();
    for pt in arr {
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
            if let Some(p) = obj
                .get("pressure")
                .or_else(|| obj.get("p"))
                .and_then(Value::as_f64)
                .map(|v| v as f32)
                .filter(|v| v.is_finite() && *v > 0.0)
            {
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
            if let Some(p) = pair
                .get(2)
                .and_then(Value::as_f64)
                .map(|v| v as f32)
                .filter(|v| v.is_finite() && *v > 0.0)
            {
                pressures.push(p.clamp(0.05, 2.0));
            }
        }
    }
    (points, pressures)
}

fn extract_link(obj: &Value, page_index: usize, object_type: &str) -> Option<InksteadLink> {
    let link_val = obj.get("link")?;
    let (target, label) = match link_val {
        Value::String(s) if !s.trim().is_empty() => (s.trim().to_string(), None),
        Value::Object(map) => {
            let target = map
                .get("url")
                .or_else(|| map.get("href"))
                .or_else(|| map.get("target"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())?
                .to_string();
            let label = map
                .get("label")
                .or_else(|| map.get("title"))
                .and_then(Value::as_str)
                .map(str::to_string);
            (target, label)
        }
        _ => return None,
    };
    let object_id = obj.get("id").and_then(Value::as_str).map(str::to_string);
    Some(InksteadLink {
        page_index,
        object_id,
        object_type: object_type.to_string(),
        target,
        label,
    })
}

fn push_stroke(obj: &Value, items: &mut Vec<Item>, stroke_count: &mut usize) {
    let tool = obj
        .get("tool")
        .or_else(|| obj.get("brush"))
        .and_then(Value::as_str)
        .unwrap_or("pen")
        .to_ascii_lowercase();
    if tool == "eraser" {
        return;
    }
    let Some(arr) = obj.get("points").and_then(Value::as_array) else {
        return;
    };
    let (points, pressures) = parse_points_array(arr);
    if points.is_empty() {
        return;
    }
    let base_width = f32_field(obj, &["width", "strokeWidth", "size"])
        .filter(|v| *v > 0.0)
        .unwrap_or(2.0);
    let width = if pressures.is_empty() {
        base_width
    } else {
        let avg = pressures.iter().sum::<f32>() / pressures.len() as f32;
        (base_width * avg.clamp(0.25, 2.0)).clamp(0.1, 100.0)
    };
    let mut rgba = obj
        .get("color")
        .or_else(|| obj.get("strokeColor"))
        .or_else(|| obj.get("stroke"))
        .and_then(parse_color_value)
        .unwrap_or([0.0, 0.0, 0.0, 1.0]);
    if let Some(op) = f32_field(obj, &["opacity"]) {
        rgba[3] = (rgba[3] * op.clamp(0.0, 1.0)).clamp(0.0, 1.0);
    }
    if (tool.contains("highlighter") || tool.contains("marker")) && rgba[3] >= 0.95 {
        rgba[3] = 0.45;
    }
    items.push(Item::Stroke(Stroke {
        points,
        width,
        rgba,
        dash: None,
        parented: false,
    }));
    *stroke_count += 1;
}

fn push_shape(obj: &Value, kind_hint: &str, items: &mut Vec<Item>, shape_count: &mut usize) {
    let kind_str = if kind_hint.eq_ignore_ascii_case("shape") {
        obj.get("shape")
            .or_else(|| obj.get("kind"))
            .or_else(|| obj.get("shapeType"))
            .and_then(Value::as_str)
            .unwrap_or("rect")
    } else {
        kind_hint
    }
    .to_ascii_lowercase();

    let stroke = obj
        .get("strokeColor")
        .or_else(|| obj.get("stroke"))
        .or_else(|| obj.get("color"))
        .and_then(parse_color_value)
        .unwrap_or([0.0, 0.0, 0.0, 1.0]);
    let fill = obj
        .get("fillColor")
        .or_else(|| obj.get("fill"))
        .and_then(parse_color_value)
        .unwrap_or([0.0, 0.0, 0.0, 0.0]);
    let width = f32_field(obj, &["strokeWidth", "lineWidth", "width"])
        .filter(|v| *v > 0.0)
        .unwrap_or(1.5);
    let rotation = f32_field(obj, &["rotation"])
        .or_else(|| f32_field(obj, &["rotationDeg"]).map(f32::to_radians))
        .unwrap_or(0.0);

    if kind_str == "line" || kind_str == "arrow" {
        let x1 = f32_field(obj, &["x1", "x"]).unwrap_or(0.0);
        let y1 = f32_field(obj, &["y1", "y"]).unwrap_or(0.0);
        let x2 =
            f32_field(obj, &["x2"]).unwrap_or(x1 + f32_field(obj, &["w", "width"]).unwrap_or(0.0));
        let y2 =
            f32_field(obj, &["y2"]).unwrap_or(y1 + f32_field(obj, &["h", "height"]).unwrap_or(0.0));
        items.push(Item::Path(PathEl {
            points: vec![[x1, y1], [x2, y2]],
            head: None,
            width,
            rgba: stroke,
        }));
        *shape_count += 1;
        return;
    }

    let (kind, x, y, w, h, points) = match kind_str.as_str() {
        "ellipse" | "circle" => {
            if let (Some(cx), Some(cy)) = (f32_field(obj, &["cx"]), f32_field(obj, &["cy"])) {
                let rx = f32_field(obj, &["rx", "r", "radius"]).unwrap_or(20.0);
                let ry = f32_field(obj, &["ry", "r", "radius"]).unwrap_or(rx);
                (ShapeKind::Ellipse, cx, cy, rx.abs(), ry.abs(), Vec::new())
            } else {
                let x = f32_field(obj, &["x"]).unwrap_or(0.0);
                let y = f32_field(obj, &["y"]).unwrap_or(0.0);
                let bw = f32_field(obj, &["width", "w"]).unwrap_or(40.0).abs();
                let bh = f32_field(obj, &["height", "h"]).unwrap_or(bw).abs();
                (
                    ShapeKind::Ellipse,
                    x + bw * 0.5,
                    y + bh * 0.5,
                    bw * 0.5,
                    bh * 0.5,
                    Vec::new(),
                )
            }
        }
        "triangle" => {
            let x = f32_field(obj, &["x"]).unwrap_or(0.0);
            let y = f32_field(obj, &["y"]).unwrap_or(0.0);
            let w = f32_field(obj, &["width", "w"]).unwrap_or(40.0).abs();
            let h = f32_field(obj, &["height", "h"]).unwrap_or(40.0).abs();
            (ShapeKind::Triangle, x, y, w, h, Vec::new())
        }
        "diamond" => {
            let x = f32_field(obj, &["x"]).unwrap_or(0.0);
            let y = f32_field(obj, &["y"]).unwrap_or(0.0);
            let w = f32_field(obj, &["width", "w"]).unwrap_or(40.0).abs();
            let h = f32_field(obj, &["height", "h"]).unwrap_or(40.0).abs();
            (ShapeKind::Diamond, x, y, w, h, Vec::new())
        }
        "polygon" => {
            let pts = obj
                .get("points")
                .and_then(Value::as_array)
                .map(|a| parse_points_array(a).0)
                .unwrap_or_default();
            if pts.len() < 3 {
                return;
            }
            let min_x = pts.iter().map(|p| p[0]).fold(f32::INFINITY, f32::min);
            let min_y = pts.iter().map(|p| p[1]).fold(f32::INFINITY, f32::min);
            let max_x = pts.iter().map(|p| p[0]).fold(f32::NEG_INFINITY, f32::max);
            let max_y = pts.iter().map(|p| p[1]).fold(f32::NEG_INFINITY, f32::max);
            (
                ShapeKind::Polygon,
                min_x,
                min_y,
                (max_x - min_x).max(1.0),
                (max_y - min_y).max(1.0),
                pts,
            )
        }
        _ => {
            let x = f32_field(obj, &["x"]).unwrap_or(0.0);
            let y = f32_field(obj, &["y"]).unwrap_or(0.0);
            let w = f32_field(obj, &["width", "w"]).unwrap_or(40.0).abs();
            let h = f32_field(obj, &["height", "h"]).unwrap_or(40.0).abs();
            (ShapeKind::Rect, x, y, w, h, Vec::new())
        }
    };

    let radius = f32_field(obj, &["cornerRadius", "rx", "borderRadius"]).unwrap_or(0.0);
    items.push(Item::Shape(ShapeEl {
        kind,
        x,
        y,
        w,
        h,
        points,
        rotation,
        fill,
        stroke,
        width,
        dash: None,
        radius: if matches!(kind, ShapeKind::Rect) {
            radius
        } else {
            0.0
        },
        uuid: obj.get("id").and_then(Value::as_str).map(str::to_string),
        from_f9: false,
    }));
    *shape_count += 1;
}

fn push_text(obj: &Value, items: &mut Vec<Item>, text_count: &mut usize) {
    let text = obj
        .get("text")
        .or_else(|| obj.get("content"))
        .and_then(Value::as_str)
        .unwrap_or("");
    if text.trim().is_empty() {
        return;
    }
    let x = f32_field(obj, &["x"]).unwrap_or(0.0);
    let y = f32_field(obj, &["y"]).unwrap_or(0.0);
    let size = f32_field(obj, &["fontSize", "size"])
        .filter(|v| *v > 0.0)
        .unwrap_or(14.0);
    let font = obj
        .get("font")
        .or_else(|| obj.get("fontFamily"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let bold = obj.get("bold").and_then(Value::as_bool).unwrap_or_else(|| {
        obj.get("fontWeight")
            .and_then(|w| {
                w.as_str()
                    .map(|s| s.eq_ignore_ascii_case("bold"))
                    .or_else(|| w.as_u64().map(|n| n >= 600))
            })
            .unwrap_or(false)
    });
    let rgba = obj
        .get("color")
        .or_else(|| obj.get("fill"))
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

fn push_graph(
    obj: &Value,
    page_index: usize,
    link: Option<String>,
    items: &mut Vec<Item>,
    graphs: &mut Vec<InksteadGraph>,
) {
    let x = f32_field(obj, &["x"]).unwrap_or(40.0);
    let y = f32_field(obj, &["y"]).unwrap_or(40.0);
    let w = f32_field(obj, &["width", "w"])
        .unwrap_or(240.0)
        .abs()
        .max(20.0);
    let h = f32_field(obj, &["height", "h"])
        .unwrap_or(180.0)
        .abs()
        .max(20.0);

    let x_min = f32_field(obj, &["xMin", "xmin"]).unwrap_or(-10.0);
    let x_max = f32_field(obj, &["xMax", "xmax"]).unwrap_or(10.0);
    let y_min = f32_field(obj, &["yMin", "ymin"]).unwrap_or(-10.0);
    let y_max = f32_field(obj, &["yMax", "ymax"]).unwrap_or(10.0);

    let x_span = if (x_max - x_min).abs() > 1e-6 {
        x_max - x_min
    } else {
        20.0
    };
    let y_span = if (y_max - y_min).abs() > 1e-6 {
        y_max - y_min
    } else {
        20.0
    };

    let map_pt = |dx: f32, dy: f32| -> [f32; 2] {
        let px = x + ((dx - x_min) / x_span) * w;
        let py = y + h - ((dy - y_min) / y_span) * h;
        [px.clamp(x, x + w), py.clamp(y, y + h)]
    };

    // Graph frame
    items.push(Item::Shape(ShapeEl {
        kind: ShapeKind::Rect,
        x,
        y,
        w,
        h,
        points: Vec::new(),
        rotation: 0.0,
        fill: [0.97, 0.98, 1.0, 0.6],
        stroke: [0.35, 0.4, 0.5, 1.0],
        width: 1.0,
        dash: None,
        radius: 0.0,
        uuid: obj.get("id").and_then(Value::as_str).map(str::to_string),
        from_f9: false,
    }));

    // X and Y axes if origin falls within domain, otherwise centered
    let axis_y = if y_min <= 0.0 && y_max >= 0.0 {
        map_pt(x_min, 0.0)[1]
    } else {
        y + h * 0.5
    };
    let axis_x = if x_min <= 0.0 && x_max >= 0.0 {
        map_pt(0.0, y_min)[0]
    } else {
        x + w * 0.5
    };
    let axis_color = [0.25, 0.25, 0.3, 1.0];
    items.push(Item::Path(PathEl {
        points: vec![[x, axis_y], [x + w, axis_y]],
        head: None,
        width: 0.9,
        rgba: axis_color,
    }));
    items.push(Item::Path(PathEl {
        points: vec![[axis_x, y], [axis_x, y + h]],
        head: None,
        width: 0.9,
        rgba: axis_color,
    }));

    // Plot series / curves / points
    let mut series_count = 0usize;
    let default_curve_color = obj
        .get("color")
        .or_else(|| obj.get("strokeColor"))
        .and_then(parse_color_value)
        .unwrap_or([0.1, 0.4, 0.85, 1.0]);

    let has_domain = obj.get("xMin").is_some()
        || obj.get("xMax").is_some()
        || obj.get("xmin").is_some()
        || obj.get("xmax").is_some();

    let mut plot_points = |raw_pts: &[Value], color: [f32; 4]| {
        let (pts, _) = parse_points_array(raw_pts);
        if pts.len() >= 2 {
            let mapped: Vec<[f32; 2]> = pts
                .into_iter()
                .map(|[px, py]| {
                    if has_domain {
                        map_pt(px, py)
                    } else {
                        [x + px, y + py]
                    }
                })
                .collect();
            items.push(Item::Path(PathEl {
                points: mapped,
                head: None,
                width: 1.6,
                rgba: color,
            }));
            series_count += 1;
        }
    };

    if let Some(series) = obj
        .get("series")
        .or_else(|| obj.get("curves"))
        .or_else(|| obj.get("functions"))
        .and_then(Value::as_array)
    {
        for s in series {
            let color = s
                .get("color")
                .or_else(|| s.get("strokeColor"))
                .and_then(parse_color_value)
                .unwrap_or(default_curve_color);
            if let Some(pts) = s.get("points").and_then(Value::as_array) {
                plot_points(pts, color);
            }
        }
    } else if let Some(pts) = obj.get("points").and_then(Value::as_array) {
        plot_points(pts, default_curve_color);
    }

    let title = obj
        .get("title")
        .or_else(|| obj.get("label"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let expression = obj
        .get("expression")
        .or_else(|| obj.get("formula"))
        .and_then(Value::as_str)
        .map(str::to_string);

    let caption = match (&title, &expression) {
        (Some(t), Some(e)) => Some(format!("{t}: {e}")),
        (Some(t), None) => Some(t.clone()),
        (None, Some(e)) => Some(e.clone()),
        (None, None) => None,
    };
    if let Some(label) = caption {
        if !label.trim().is_empty() {
            items.push(Item::Text(TextBox {
                x: x + 6.0,
                y: y + 14.0,
                size: 11.0,
                text: label,
                font: None,
                rgb: [0.15, 0.2, 0.3],
                bold: false,
            }));
        }
    }

    graphs.push(InksteadGraph {
        page_index,
        bounds: [x, y, w, h],
        title,
        expression,
        series_count,
        link,
    });
}

fn parse_page(
    pj: &Value,
    page_index: usize,
    default_w: f32,
    default_h: f32,
    meta: &mut InksteadMeta,
    warn: &mut dyn FnMut(&'static str),
) -> Page {
    let page_w = f32_field(pj, &["width", "pageWidth"])
        .filter(|v| *v > 1.0)
        .unwrap_or(default_w);
    let page_h = f32_field(pj, &["height", "pageHeight"])
        .filter(|v| *v > 1.0)
        .unwrap_or(default_h);

    let mut items = Vec::new();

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

    if let Some(objects) = pj
        .get("objects")
        .or_else(|| pj.get("elements"))
        .and_then(Value::as_array)
    {
        for obj in objects {
            let obj_type = obj
                .get("type")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_ascii_lowercase();
            let link_info = extract_link(obj, page_index, &obj_type);
            let link_target = link_info.as_ref().map(|l| l.target.clone());
            if let Some(link) = link_info {
                meta.links.push(link);
            }
            match obj_type.as_str() {
                "stroke" | "path" | "freehand" => {
                    push_stroke(obj, &mut items, &mut meta.stroke_count);
                }
                "shape" | "rect" | "rectangle" | "ellipse" | "circle" | "triangle" | "diamond"
                | "polygon" | "line" | "arrow" => {
                    push_shape(obj, &obj_type, &mut items, &mut meta.shape_count);
                }
                "text" => {
                    push_text(obj, &mut items, &mut meta.text_count);
                }
                "graph" => {
                    push_graph(obj, page_index, link_target, &mut items, &mut meta.graphs);
                }
                "" => {}
                _ => warn("InkStead objects of an unsupported kind left out"),
            }
        }
    }

    // Also support typed arrays if present alongside or instead of `objects`
    if let Some(strokes) = pj.get("strokes").and_then(Value::as_array) {
        for obj in strokes {
            if let Some(link) = extract_link(obj, page_index, "stroke") {
                meta.links.push(link);
            }
            push_stroke(obj, &mut items, &mut meta.stroke_count);
        }
    }
    if let Some(shapes) = pj.get("shapes").and_then(Value::as_array) {
        for obj in shapes {
            if let Some(link) = extract_link(obj, page_index, "shape") {
                meta.links.push(link);
            }
            push_shape(obj, "shape", &mut items, &mut meta.shape_count);
        }
    }
    if let Some(texts) = pj.get("texts").and_then(Value::as_array) {
        for obj in texts {
            if let Some(link) = extract_link(obj, page_index, "text") {
                meta.links.push(link);
            }
            push_text(obj, &mut items, &mut meta.text_count);
        }
    }
    if let Some(graphs) = pj.get("graphs").and_then(Value::as_array) {
        for obj in graphs {
            let link_info = extract_link(obj, page_index, "graph");
            let link_target = link_info.as_ref().map(|l| l.target.clone());
            if let Some(link) = link_info {
                meta.links.push(link);
            }
            push_graph(obj, page_index, link_target, &mut items, &mut meta.graphs);
        }
    }

    let id = pj
        .get("id")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| format!("inkstead-{page_index}"));
    let mut page = Page::new(id, items);
    page.width = page_w;
    page.height = page_h;
    page
}

pub fn parse_inkstead(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool, InksteadMeta), String> {
    if bytes.len() > MAX_JSON_BYTES {
        return Err(format!(
            "InkStead: file exceeds safety limit of {MAX_JSON_BYTES} bytes"
        ));
    }
    let trimmed = trim_bom_ws(bytes);
    check_json_depth(trimmed, MAX_JSON_DEPTH)?;
    let root: Value =
        serde_json::from_slice(trimmed).map_err(|e| format!("InkStead: invalid JSON: {e}"))?;

    let default_w = f32_field(&root, &["pageWidth", "width"])
        .filter(|v| *v > 1.0)
        .unwrap_or(DEFAULT_PAGE_W);
    let default_h = f32_field(&root, &["pageHeight", "height"])
        .filter(|v| *v > 1.0)
        .unwrap_or(DEFAULT_PAGE_H);
    let is_canvas = root.get("canvas").and_then(Value::as_bool).unwrap_or(false);

    let mut meta = InksteadMeta {
        title: root
            .get("title")
            .and_then(Value::as_str)
            .map(str::to_string),
        page_count: 0,
        stroke_count: 0,
        shape_count: 0,
        text_count: 0,
        graphs: Vec::new(),
        links: Vec::new(),
    };

    let mut pages_out = Vec::new();
    if let Some(pages_arr) = root.get("pages").and_then(Value::as_array) {
        if pages_arr.len() > MAX_PAGES {
            return Err(format!(
                "InkStead: page count {} exceeds safety cap of {MAX_PAGES}",
                pages_arr.len()
            ));
        }
        for (idx, pj) in pages_arr.iter().enumerate() {
            pages_out.push(parse_page(pj, idx, default_w, default_h, &mut meta, warn));
        }
    } else {
        pages_out.push(parse_page(&root, 0, default_w, default_h, &mut meta, warn));
    }

    if pages_out.is_empty() {
        return Err("InkStead: the notebook has no pages".into());
    }
    meta.page_count = pages_out.len();

    Ok((Document::empty(), pages_out, is_canvas, meta))
}

pub fn pages(
    bytes: &[u8],
    warn: &mut dyn FnMut(&'static str),
) -> Result<(Document, Vec<Page>, bool), String> {
    let (doc, pages, is_canvas, _meta) = parse_inkstead(bytes, warn)?;
    Ok((doc, pages, is_canvas))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_inkj() -> Vec<u8> {
        serde_json::json!({
            "format": "inkstead",
            "version": 1,
            "title": "Calculus Graph Sheet",
            "width": 600.0,
            "height": 800.0,
            "objects": [
                {
                    "id": "s1",
                    "type": "stroke",
                    "tool": "pen",
                    "color": "#1a1a1a",
                    "width": 2.5,
                    "points": [
                        {"x": 20.0, "y": 30.0, "pressure": 0.8},
                        {"x": 60.0, "y": 50.0, "pressure": 1.0},
                        {"x": 100.0, "y": 35.0, "pressure": 0.9}
                    ]
                },
                {
                    "id": "sh1",
                    "type": "shape",
                    "shape": "rect",
                    "x": 40.0,
                    "y": 90.0,
                    "width": 160.0,
                    "height": 60.0,
                    "strokeColor": "#2255aa",
                    "fillColor": "#2255aa33",
                    "strokeWidth": 2.0,
                    "link": "https://example.com/theorem"
                },
                {
                    "id": "sh2",
                    "type": "circle",
                    "cx": 300.0,
                    "cy": 120.0,
                    "r": 30.0,
                    "strokeColor": "#cc3300"
                },
                {
                    "id": "t1",
                    "type": "text",
                    "x": 45.0,
                    "y": 110.0,
                    "fontSize": 16.0,
                    "text": "See reference proof",
                    "color": "#111111",
                    "bold": true,
                    "link": {
                        "url": "page:2",
                        "label": "Proof page"
                    }
                },
                {
                    "id": "g1",
                    "type": "graph",
                    "x": 50.0,
                    "y": 220.0,
                    "width": 300.0,
                    "height": 200.0,
                    "title": "Parabola",
                    "expression": "y = x^2",
                    "xMin": -5.0,
                    "xMax": 5.0,
                    "yMin": 0.0,
                    "yMax": 25.0,
                    "series": [
                        {
                            "color": "#e53935",
                            "points": [[-4.0, 16.0], [-2.0, 4.0], [0.0, 0.0], [2.0, 4.0], [4.0, 16.0]]
                        }
                    ],
                    "link": "https://desmos.com/calculator"
                }
            ]
        })
        .to_string()
        .into_bytes()
    }

    #[test]
    fn inkstead_parses_strokes_shapes_text_graphs_and_links() {
        let bytes = sample_inkj();
        assert!(is_inkstead(&bytes));
        assert!(!is_inkstead(b"{}"));
        assert!(!is_inkstead(b"{\"name\": \"unrelated\"}"));
        assert!(!is_inkstead(b"not json"));

        let mut warnings = Vec::new();
        let (_doc, pages, canvas, meta) =
            parse_inkstead(&bytes, &mut |w| warnings.push(w)).unwrap();
        assert!(warnings.is_empty(), "{warnings:?}");
        assert!(!canvas);
        assert_eq!(meta.title.as_deref(), Some("Calculus Graph Sheet"));
        assert_eq!(meta.page_count, 1);
        assert_eq!(meta.stroke_count, 1);
        assert_eq!(meta.shape_count, 2);
        assert_eq!(meta.text_count, 1);

        assert_eq!(meta.graphs.len(), 1);
        assert_eq!(meta.graphs[0].title.as_deref(), Some("Parabola"));
        assert_eq!(meta.graphs[0].expression.as_deref(), Some("y = x^2"));
        assert_eq!(meta.graphs[0].series_count, 1);
        assert_eq!(
            meta.graphs[0].link.as_deref(),
            Some("https://desmos.com/calculator")
        );

        assert_eq!(meta.links.len(), 3);
        assert_eq!(meta.links[0].object_id.as_deref(), Some("sh1"));
        assert_eq!(meta.links[0].target, "https://example.com/theorem");
        assert_eq!(meta.links[1].object_id.as_deref(), Some("t1"));
        assert_eq!(meta.links[1].target, "page:2");
        assert_eq!(meta.links[1].label.as_deref(), Some("Proof page"));
        assert_eq!(meta.links[2].object_id.as_deref(), Some("g1"));
        assert_eq!(meta.links[2].target, "https://desmos.com/calculator");

        let page = &pages[0];
        assert_eq!(page.width, 600.0);
        assert_eq!(page.height, 800.0);
        assert!(page
            .items
            .iter()
            .any(|it| matches!(it, Item::Text(t) if t.text == "Parabola: y = x^2")));
    }

    #[test]
    fn inkstead_rejects_excessive_json_nesting() {
        let deep = format!(
            "{}1{}",
            "[".repeat(MAX_JSON_DEPTH + 4),
            "]".repeat(MAX_JSON_DEPTH + 4)
        );
        assert!(!is_inkstead(deep.as_bytes()));
        let err = parse_inkstead(deep.as_bytes(), &mut |_| {})
            .err()
            .expect("expected nesting depth error");
        assert!(err.contains("nesting depth"), "{err}");
    }
}
