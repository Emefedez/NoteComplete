use crate::{hex, Cursor, Error, Result};
use serde_json::{json, Value};

const OUTLINE_FLAG: u16 = 0x0100;

#[derive(Debug, Clone, PartialEq)]
pub struct StrokePathElement {
    kind: u16,
    pub(crate) points: [[f64; 2]; 3],
}
impl StrokePathElement {
    fn arity(kind: u16) -> Option<usize> {
        [1, 1, 2, 3, 0].get(usize::from(kind)).copied()
    }

    pub(crate) fn points(&self) -> &[[f64; 2]] {
        &self.points[..Self::arity(self.kind).unwrap()]
    }

    pub(crate) fn svg_command(&self) -> char {
        ['M', 'L', 'Q', 'C', 'Z'][usize::from(self.kind)]
    }
}

fn decode_outline(r: &mut Cursor<'_>) -> Result<Vec<Vec<StrokePathElement>>> {
    let paths = r.uint(8)?;
    if paths > (r.remaining() / 8) as u64 {
        return Err(Error::new(r.at(), "Invalid stroke path count"));
    }
    let mut outline = Vec::new();
    for _ in 0..paths {
        let count = r.uint(8)?;
        if count > (r.remaining() / 2) as u64 {
            return Err(Error::new(r.at(), "Invalid stroke path element count"));
        }
        let mut path = Vec::new();
        for _ in 0..count {
            let at = r.at();
            let kind = r.uint(2)? as u16;
            let arity = StrokePathElement::arity(kind)
                .ok_or_else(|| Error::new(at, "Unsupported stroke path element"))?;
            let mut points = [[0.; 2]; 3];
            for point in &mut points[..arity] {
                *point = [r.float(8)?, r.float(8)?];
            }
            path.push(StrokePathElement { kind, points });
        }
        outline.push(path);
    }
    Ok(outline)
}

#[derive(Debug, Clone, PartialEq)]
pub struct Style {
    pub rgba: [f64; 4],
    pub tool: u16,
    pub extra: [u8; 8],
}
impl Default for Style {
    fn default() -> Self {
        Self {
            rgba: [0., 0., 0., 1.],
            tool: 0,
            extra: [0; 8],
        }
    }
}
#[derive(Debug, Clone, PartialEq)]
pub struct Stroke {
    pub offset: usize,
    pub size: usize,
    pub header: [u8; 38],
    pub flags: u16,
    pub id: u64,
    pub z_order: u64,
    pub layer: u32,
    pub radius: f64,
    pub unknown: u32,
    pub link: Option<(u32, String)>,
    pub points: Vec<[f64; 2]>,
    pub radii: Vec<f64>,
    pub bounds: Vec<f64>,
    pub quantized: Vec<[u16; 2]>,
    pub auxiliary: Vec<u8>,
    pub outline: Option<Vec<Vec<StrokePathElement>>>,
    pub style: Style,
}
impl Stroke {
    pub(crate) fn encode_outline(&self, out: &mut Vec<u8>) {
        if let Some(paths) = &self.outline {
            out.extend((paths.len() as u64).to_be_bytes());
            for path in paths {
                out.extend((path.len() as u64).to_be_bytes());
                for element in path {
                    out.extend(element.kind.to_be_bytes());
                    for v in element.points().iter().flatten() {
                        out.extend(v.to_be_bytes());
                    }
                }
            }
        }
    }

    pub fn eraser_mask(&self) -> Option<Vec<[f64; 2]>> {
        let n = self.points.len();
        let aux = &self.auxiliary;
        if self.flags & 2 == 0 || n < 2 || aux.len() != n * 8 {
            return None;
        }
        let word = |i: usize| u32::from_be_bytes(aux[i..i + 4].try_into().unwrap());
        if word(0) != 0 || word(4) as usize != n - 1 {
            return None;
        }
        let pairs: Vec<[f64; 2]> = aux[8..]
            .as_chunks::<8>()
            .0
            .iter()
            .map(|c| {
                let v = |i: usize| f32::from_be_bytes(c[i..i + 4].try_into().unwrap()) as f64;
                [v(0), v(4)]
            })
            .collect();
        pairs
            .iter()
            .flatten()
            .all(|v| v.is_finite() && (-1e-3..=1. + 1e-3).contains(v))
            .then_some(pairs)
    }
    pub fn visible_runs(&self) -> Vec<(Vec<[f64; 2]>, Vec<f64>)> {
        let Some(mask) = self.eraser_mask() else {
            return vec![(self.points.clone(), self.radii.clone())];
        };
        let at = |i: usize, t: f64| {
            let (p, q) = (self.points[i], self.points[i + 1]);
            let r = (!self.radii.is_empty())
                .then(|| self.radii[i] + (self.radii[i + 1] - self.radii[i]) * t);
            ([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], r)
        };
        let point = |i: usize| (self.points[i], self.radii.get(i).copied());
        let mut out = Vec::new();
        let mut cur: Vec<([f64; 2], Option<f64>)> = Vec::new();
        let mut flush = |cur: &mut Vec<([f64; 2], Option<f64>)>| {
            if cur.len() > 1 {
                let (p, r): (Vec<_>, Vec<_>) = cur.drain(..).unzip();
                out.push((p, r.into_iter().flatten().collect()));
            }
            cur.clear();
        };
        for (i, [a, b]) in mask.into_iter().enumerate() {
            if a <= 0. && b <= 0. {
                if cur.is_empty() {
                    cur.push(point(i));
                }
                cur.push(point(i + 1));
                continue;
            }
            if a + b >= 1. {
                flush(&mut cur);
                continue;
            }
            if b > 0. {
                flush(&mut cur);
                cur.push(at(i, b));
            } else if cur.is_empty() {
                cur.push(point(i));
            }
            cur.push(at(i, 1. - a));
            if a > 0. {
                flush(&mut cur);
            }
        }
        flush(&mut cur);
        out
    }
    pub fn to_json(&self) -> Value {
        json!({"offset_in_blob":self.offset,"size":self.size,"record_prefix":"f101",
            "opaque_header_hex":hex(&self.header),"id_raw":format!("{:016x}",self.id),
            "flags":self.flags,"z_order_raw":self.z_order,"layer_raw":self.layer,
            "thickness_candidate":self.radius,"unknown_0x30":self.unknown,
            "linked_object":self.link.as_ref().map(|l| &l.1),
            "point_count":self.points.len(),"encoding":if self.points.len()<=4 {"float32"} else {"quantized_uint16"},
            "float32_0x38_0x3c_0x40_0x44":&self.bounds[..self.bounds.len().min(4)],
            "uint16_pairs":self.quantized,"candidate_points":self.points,"radii":self.radii,
            "pressure_candidate":self.radii,"auxiliary_hex":hex(&self.auxiliary),
            "style":{"rgba":self.style.rgba,"tool_raw":self.style.tool,"extra_hex":hex(&self.style.extra)}})
    }
}
pub fn decode_strokes(data: &[u8]) -> Result<Vec<Stroke>> {
    let mut r = Cursor::new(data, 0);
    let mut style = Style::default();
    let mut out = Vec::new();
    let mut budget = data.len();
    while r.remaining() > 0 {
        let offset = r.pos;
        let cmd = r.uint(2)?;
        if cmd == 0xf102 {
            let rgba = [r.float(8)?, r.float(8)?, r.float(8)?, r.float(8)?];
            if rgba.iter().any(|x| !(0.0..=1.0).contains(x)) {
                return Err(Error::new(offset, "Invalid RGBA"));
            }
            let tool = r.uint(2)? as u16;
            let mut extra = [0; 8];
            extra.copy_from_slice(r.take(8)?);
            style = Style { rgba, tool, extra };
            continue;
        }
        if cmd != 0xf101 {
            return Err(Error::new(offset, "Unsupported stroke command"));
        }
        let mut header = [0; 38];
        header.copy_from_slice(r.take(38)?);
        let mut h = Cursor::new(&header, offset + 2);
        let id = h.uint(8)?;
        let flags = h.uint(2)? as u16;
        if flags & !(0x17 | OUTLINE_FLAG) != 0 {
            return Err(Error::new(offset, "Unsupported stroke flags"));
        }
        h.take(16)?;
        let z_order = h.uint(8)?;
        let layer = h.uint(4)? as u32;
        let link = if flags & 0x10 != 0 {
            let opaque = r.uint(4)? as u32;
            let n = r.uint(4)? as usize;
            let at = r.at();
            let id = std::str::from_utf8(r.take(n)?)
                .map_err(|_| Error::new(at, "Invalid stroke link"))?;
            Some((opaque, id.to_owned()))
        } else {
            None
        };
        let radius = r.float(8)?;
        let unknown = r.uint(4)? as u32;
        let count = r.uint(4)? as usize;
        let dim = if flags & 1 != 0 { 3 } else { 2 };
        if count > budget || count > data.len() / 4 {
            return Err(Error::new(r.at(), "Stroke point budget exceeded"));
        }
        budget -= count;
        let auxiliary = if flags & 2 != 0 {
            r.take(count * 8)?.to_vec()
        } else {
            Vec::new()
        };
        let mut bounds = Vec::new();
        let mut points = Vec::new();
        let mut radii = Vec::new();
        let mut quantized = Vec::new();
        if count > 4 {
            for _ in 0..dim * 2 {
                bounds.push(r.float(4)?);
            }
        }
        for _ in 0..count {
            let mut p = [0.; 3];
            let mut q = [0u16; 3];
            for j in 0..dim {
                p[j] = if count <= 4 {
                    r.float(4)?
                } else {
                    q[j] = r.uint(2)? as u16;
                    bounds[j * 2] + f64::from(q[j]) / 65535. * bounds[j * 2 + 1]
                };
                if !p[j].is_finite() {
                    return Err(Error::new(r.at(), "Non-finite coordinate"));
                }
            }
            points.push([p[0], p[1]]);
            if dim == 3 {
                radii.push(p[2]);
            }
            if count > 4 {
                quantized.push([q[0], q[1]]);
            }
        }
        let outline = if flags & OUTLINE_FLAG != 0 {
            Some(decode_outline(&mut r)?)
        } else {
            None
        };
        out.push(Stroke {
            offset,
            size: r.pos - offset,
            header,
            flags,
            id,
            z_order,
            layer,
            radius,
            unknown,
            link,
            points,
            radii,
            bounds,
            quantized,
            auxiliary,
            outline,
            style: style.clone(),
        });
    }
    Ok(out)
}

/// Corner-preserving, pressure-aware Ramer–Douglas–Peucker stroke simplification
/// (inspired by MobiXournal's `StrokeSimplifier`). Anchors sharp turns >= 35°
/// and preserves endpoints and pressure variations.
pub fn simplify_stroke_points(
    points: &[[f64; 2]],
    radii: &[f64],
    epsilon: f64,
) -> (Vec<[f64; 2]>, Vec<f64>) {
    let n = points.len();
    if n <= 2 || epsilon <= 0.0 {
        return (points.to_vec(), radii.to_vec());
    }
    let has_radii = radii.len() == n;
    let mut keep = vec![false; n];
    keep[0] = true;
    keep[n - 1] = true;

    // Anchor sharp corners (>= 35 deg turn) so handwriting corners stay crisp.
    let corner_cos = (35.0_f64.to_radians()).cos();
    let mut anchors = vec![0usize];
    for i in 1..n - 1 {
        let ax = points[i][0] - points[i - 1][0];
        let ay = points[i][1] - points[i - 1][1];
        let bx = points[i + 1][0] - points[i][0];
        let by = points[i + 1][1] - points[i][1];
        let la = ax.hypot(ay);
        let lb = bx.hypot(by);
        if la > 1e-6 && lb > 1e-6 {
            let cos_turn = (ax * bx + ay * by) / (la * lb);
            if cos_turn < corner_cos {
                keep[i] = true;
                anchors.push(i);
            }
        }
    }
    anchors.push(n - 1);

    let mut stack: Vec<(usize, usize)> = anchors.windows(2).map(|w| (w[0], w[1])).collect();
    while let Some((start, end)) = stack.pop() {
        if end <= start + 1 {
            continue;
        }
        let a = points[start];
        let b = points[end];
        let dx = b[0] - a[0];
        let dy = b[1] - a[1];
        let len_sq = dx * dx + dy * dy;
        let ra = if has_radii { radii[start] } else { 0.0 };
        let rb = if has_radii { radii[end] } else { 0.0 };

        let mut max_d = -1.0_f64;
        let mut split = start;
        for i in (start + 1)..end {
            let p = points[i];
            let t = if len_sq > 1e-12 {
                (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len_sq).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let px = a[0] + t * dx;
            let py = a[1] + t * dy;
            let mut d = (p[0] - px).hypot(p[1] - py);
            if has_radii {
                let expected_r = ra + t * (rb - ra);
                let dr = (radii[i] - expected_r).abs();
                if dr > d {
                    d = dr;
                }
            }
            if d > max_d {
                max_d = d;
                split = i;
            }
        }
        if max_d > epsilon {
            keep[split] = true;
            stack.push((start, split));
            stack.push((split, end));
        }
    }

    let mut out_pts = Vec::with_capacity(n);
    let mut out_radii = Vec::with_capacity(if has_radii { n } else { 0 });
    for i in 0..n {
        if keep[i] {
            out_pts.push(points[i]);
            if has_radii {
                out_radii.push(radii[i]);
            }
        }
    }
    if !has_radii {
        out_radii.extend_from_slice(radii);
    }
    (out_pts, out_radii)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pixel_erased_outline_is_decoded_before_the_next_stroke() {
        let mut stroke = vec![0xf1, 1];
        stroke.extend(1u64.to_be_bytes());
        stroke.extend(OUTLINE_FLAG.to_be_bytes());
        stroke.extend([0; 28]);
        stroke.extend(1f64.to_be_bytes());
        stroke.extend(0u32.to_be_bytes());
        stroke.extend(1u32.to_be_bytes());
        stroke.extend(5f32.to_be_bytes());
        stroke.extend(5f32.to_be_bytes());

        let mut outline = Vec::new();
        outline.extend(2u64.to_be_bytes());
        for (min, max) in [(0f64, 10f64), (4., 6.)] {
            outline.extend(5u64.to_be_bytes());
            for (kind, [x, y]) in [
                (0u16, [min, min]),
                (1, [max, min]),
                (1, [max, max]),
                (1, [min, max]),
            ] {
                outline.extend(kind.to_be_bytes());
                outline.extend(x.to_be_bytes());
                outline.extend(y.to_be_bytes());
            }
            outline.extend(4u16.to_be_bytes());
        }
        let mut blob = stroke.clone();
        blob.extend(&outline);
        stroke[10..12].copy_from_slice(&0u16.to_be_bytes());
        blob.extend(stroke);

        let strokes = decode_strokes(&blob).unwrap();
        assert_eq!(strokes.len(), 2);
        assert_eq!(strokes[1].offset, strokes[0].size);
        let mut encoded = Vec::new();
        strokes[0].encode_outline(&mut encoded);
        assert_eq!(encoded, outline);
        let svg = crate::scene::stroke_svg(&strokes[0]).unwrap();
        assert!(svg.contains("fill-rule=\"evenodd\""));
        assert!(svg.contains("ZM4.00000 4.00000"));
        assert!(decode_strokes(&blob[..strokes[0].size - 1]).is_err());
    }

    #[test]
    fn rdp_simplification_reduces_collinear_points_while_preserving_sharp_corners() {
        // L-shape with 20 collinear points per leg and a sharp 90-degree corner at (100, 0)
        let mut pts = Vec::new();
        for i in 0..=20 {
            pts.push([i as f64 * 5.0, 0.0]);
        }
        for i in 1..=20 {
            pts.push([100.0, i as f64 * 5.0]);
        }
        let radii = vec![1.5; pts.len()];
        let (s_pts, s_radii) = super::simplify_stroke_points(&pts, &radii, 0.35);
        assert_eq!(s_pts.len(), s_radii.len());
        assert_eq!(s_pts.len(), 3);
        assert_eq!(s_pts[0], [0.0, 0.0]);
        assert_eq!(s_pts[1], [100.0, 0.0]);
        assert_eq!(s_pts[2], [100.0, 100.0]);
    }
}
