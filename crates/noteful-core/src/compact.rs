use crate::editor::{Edit, Editor};
use crate::{Error, Result};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Compacted {
    pub edits_before: usize,
    pub edits_after: usize,
    pub bytes_before: usize,
    pub bytes_after: usize,
}

fn added_index(id: &str) -> Option<usize> {
    id.strip_prefix("new:")
        .or_else(|| id.strip_prefix("image:"))?
        .parse()
        .ok()
}
fn renamed(id: &str, map: &HashMap<usize, usize>) -> Result<String> {
    match added_index(id) {
        None => Ok(id.to_owned()),
        Some(i) => {
            let to = map
                .get(&i)
                .ok_or_else(|| Error::new(0, "Compacting lost an item another edit names"))?;
            Ok(format!(
                "{}{to}",
                if id.starts_with("new:") {
                    "new:"
                } else {
                    "image:"
                }
            ))
        }
    }
}
fn renumbered_place(z: [f64; 2], kept: &[(usize, usize)]) -> [f64; 2] {
    if z[0] == crate::manipulation::IMPORTED {
        return z;
    }
    let v = z[1];
    let after = kept.partition_point(|(old, _)| (*old as f64) < v);
    let lo = after.checked_sub(1).map(|k| kept[k]);
    let hi = kept.get(after).copied();
    let to = |n: usize| n as f64;
    let value = match (lo, hi) {
        (_, Some((old, new))) if old as f64 == v => to(new),
        (Some((o0, n0)), Some((o1, n1))) => {
            to(n0) + (v - to(o0)) * (to(n1) - to(n0)) / (to(o1) - to(o0))
        }
        (Some((o0, n0)), None) => to(n0) + (v - to(o0)),
        (None, Some((o1, n1))) => to(n1) - (to(o1) - v),
        (None, None) => v,
    };
    [z[0], value]
}
fn unnamed(svg: &str) -> String {
    let mut svg = svg.to_owned();
    for attr in [" data-item=\"", " data-tape=\""] {
        let mut out = String::with_capacity(svg.len());
        let mut rest = svg.as_str();
        while let Some(at) = rest.find(attr) {
            out.push_str(&rest[..at]);
            let tail = &rest[at + attr.len()..];
            rest = tail.find('"').map_or("", |end| &tail[end + 1..]);
        }
        out.push_str(rest);
        svg = out;
    }
    svg
}

fn without_ids(list: &serde_json::Value) -> serde_json::Value {
    let mut list = list.clone();
    if let Some(items) = list.as_array_mut() {
        for item in items {
            if let Some(o) = item.as_object_mut() {
                o.remove("id");
            }
        }
    }
    list
}

impl Editor {
    pub fn history_mark(&self) -> Result<(usize, String)> {
        Ok((self.cursor, self.prefix_digest(self.cursor)?))
    }
    pub fn prefix_digest(&self, edits: usize) -> Result<String> {
        let prefix = self
            .history
            .get(..edits)
            .ok_or_else(|| Error::new(0, "Past the history"))?;
        let bytes = serde_json::to_vec(prefix).map_err(|e| Error::new(0, e.to_string()))?;
        Ok(crate::md5_hex(&bytes))
    }
    pub fn history_floor(&self) -> usize {
        self.floor
    }

    pub fn compact_history(&mut self, upto: usize) -> Result<Compacted> {
        let (next, done) = self.compacted(upto)?;
        *self = next;
        Ok(done)
    }

    pub fn compact_preview(&self, upto: usize) -> Result<Compacted> {
        Ok(self.compacted(upto)?.1)
    }

    fn compacted(&self, upto: usize) -> Result<(Editor, Compacted)> {
        if upto < self.floor || upto > self.cursor {
            return Err(Error::new(
                0,
                "That point is outside the history that can be compacted",
            ));
        }
        let bytes_before = self.save_project()?.len();
        let edits_before = self.history.len();
        let end = if upto == self.cursor {
            self.cursor
        } else {
            self.history.len()
        };
        let history = &self.history[..end];

        let mut erased: HashSet<usize> = HashSet::new();
        for edit in &history[..upto] {
            if let Edit::Erase { ids, .. } = edit {
                erased.extend(
                    ids.iter()
                        .filter_map(|id| added_index(id))
                        .filter(|i| *i < upto),
                );
            }
        }
        let mut keep = vec![true; history.len()];
        let mut last_replace: HashMap<(usize, &str), usize> = HashMap::new();
        let mut last_retext: HashMap<(usize, &str), usize> = HashMap::new();
        let mut adjusts: HashMap<(usize, &str), Vec<usize>> = HashMap::new();
        for (i, edit) in history[..upto].iter().enumerate() {
            let named = |id: &str| added_index(id).is_some_and(|n| erased.contains(&n));
            match edit {
                Edit::Add { .. } | Edit::Image { .. } if erased.contains(&i) => keep[i] = false,
                Edit::Adjust { id, .. } | Edit::Replace { id, .. } | Edit::Retext { id, .. }
                    if named(id) =>
                {
                    keep[i] = false
                }
                Edit::Replace { page, id, .. } => {
                    if let Some(before) = last_replace.insert((*page, id), i) {
                        keep[before] = false;
                    }
                }
                Edit::Retext { page, id, .. } => {
                    if let Some(before) = last_retext.insert((*page, id), i) {
                        keep[before] = false;
                    }
                }
                Edit::Adjust { page, id, .. } => adjusts.entry((*page, id)).or_default().push(i),
                _ => {}
            }
        }
        let locked = |i: usize| match &history[i] {
            Edit::Adjust { adjustment, .. } => adjustment.locked,
            _ => None,
        };
        for run in adjusts.values() {
            let mut before = None;
            for (k, &i) in run.iter().enumerate() {
                if let Some(&next) = run.get(k + 1) {
                    if locked(i) == before && locked(next) == locked(i) {
                        keep[i] = false;
                        continue;
                    }
                }
                before = locked(i);
            }
        }

        let mut bg_slots: HashMap<usize, Vec<usize>> = HashMap::new();
        for (i, edit) in history[..upto].iter().enumerate() {
            if let Edit::SetPageBackground { pages, .. } = edit {
                for p in pages {
                    bg_slots.entry(p.page).or_default().push(i);
                }
            }
        }
        let mut live_pdfs: HashSet<String> = HashSet::new();
        for (i, edit) in history.iter().enumerate() {
            if i >= upto {
                if let Edit::SetPageBackground { pages, .. } = edit {
                    for p in pages {
                        if let Some(pdf) = &p.pdf {
                            live_pdfs.insert(pdf.resource.clone());
                        }
                    }
                } else if let Edit::InsertPages { pages, .. } = edit {
                    for p in pages {
                        if let Some(pdf) = &p.pdf {
                            live_pdfs.insert(pdf.resource.clone());
                        }
                    }
                }
            }
        }
        let latest_bg: HashMap<usize, usize> = bg_slots
            .iter()
            .filter_map(|(&slot, list)| list.last().map(|&last| (slot, last)))
            .collect();
        for (i, edit) in history[..upto].iter().enumerate().rev() {
            if let Edit::SetPageBackground { pages, pdf } = edit {
                let all_overwritten = pages.iter().all(|p| latest_bg.get(&p.page) != Some(&i));
                let pdf_needed = pdf.as_ref().is_some_and(|n| live_pdfs.contains(&n.id));
                if all_overwritten && !pdf_needed {
                    keep[i] = false;
                } else {
                    for p in pages {
                        if let Some(r) = &p.pdf {
                            live_pdfs.insert(r.resource.clone());
                        }
                    }
                }
            } else if let Edit::InsertPages { pages, .. } = edit {
                for p in pages {
                    if let Some(r) = &p.pdf {
                        live_pdfs.insert(r.resource.clone());
                    }
                }
            }
        }
        let gone = |id: &str| added_index(id).is_some_and(|n| erased.contains(&n));
        for (i, edit) in history[..upto].iter().enumerate() {
            if let Edit::Erase { ids, .. } = edit {
                if ids.iter().all(|id| gone(id)) {
                    keep[i] = false;
                }
            }
        }
        let map: HashMap<usize, usize> = (0..history.len())
            .filter(|i| keep[*i])
            .enumerate()
            .map(|(n, i)| (i, n))
            .collect();
        let mut kept: Vec<(usize, usize)> = map.iter().map(|(&i, &n)| (i, n)).collect();
        kept.sort_unstable();
        let mut compacted = Vec::with_capacity(map.len());
        for (i, edit) in history.iter().enumerate().filter(|(i, _)| keep[*i]) {
            let mut edit = edit.clone();
            match &mut edit {
                Edit::Erase { ids, .. } => {
                    if i < upto {
                        ids.retain(|id| !gone(id));
                    }
                    for id in ids.iter_mut() {
                        *id = renamed(id, &map)?;
                    }
                }
                Edit::Adjust {
                    id,
                    joined,
                    adjustment,
                    ..
                } => {
                    *id = renamed(id, &map)?;
                    if let Some(z) = adjustment.z.as_mut() {
                        *z = renumbered_place(*z, &kept);
                    }
                    if i < upto {
                        *joined = false;
                    }
                }
                Edit::Replace { id, .. } | Edit::Retext { id, .. } => *id = renamed(id, &map)?,
                Edit::Add { line, .. } if i < upto => line.joined = false,
                _ => {}
            }
            compacted.push((i, edit));
        }
        let floor = compacted.iter().filter(|(i, _)| *i < upto).count();
        let cursor = compacted.iter().filter(|(i, _)| *i < self.cursor).count();

        let mut project: serde_json::Value = serde_json::from_str(&self.save_project()?)
            .map_err(|e| Error::new(0, e.to_string()))?;
        project["history"] =
            serde_json::to_value(compacted.into_iter().map(|(_, e)| e).collect::<Vec<_>>())
                .map_err(|e| Error::new(0, e.to_string()))?;
        project["cursor"] = cursor.into();
        project["floor"] = floor.into();
        project["version"] = if project.get("chinese").is_some() {
            14
        } else if project.get("exam").is_some() {
            12
        } else if project.get("added_audio").is_some() {
            11
        } else if project.get("study").is_some() {
            10
        } else {
            9
        }
        .into();
        let next = Editor::open_project(&project.to_string())?;
        let order = self.page_order();
        if next.page_order() != order {
            return Err(Error::new(
                0,
                "Compacting would change the pages; nothing was changed",
            ));
        }
        for slot in order {
            let a = self.view(slot)?;
            let b = next.view(slot)?;
            if unnamed(a["svg"].as_str().unwrap_or("")) != unnamed(b["svg"].as_str().unwrap_or(""))
                || without_ids(&a["texts"]) != without_ids(&b["texts"])
            {
                return Err(Error::new(
                    0,
                    "Compacting would change a page; nothing was changed",
                ));
            }
        }
        let edits_after = next.history.len();
        let bytes_after = next.save_project()?.len();
        Ok((
            next,
            Compacted {
                edits_before,
                edits_after,
                bytes_before,
                bytes_after,
            },
        ))
    }
}
