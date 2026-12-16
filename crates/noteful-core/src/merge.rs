use std::collections::{BTreeMap, BTreeSet};

/// Decision for a single page during lazy 3-way `.nfedit` merge (inspired by MobiXournal).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PageMergeDecision {
    Unchanged,
    TakeLocal,
    TakeRemote,
    MergeItems,
}

/// Compare base, local, and remote per-page SHA-256 digests so untouched pages
/// are adopted verbatim without inflating or re-parsing page data.
pub fn merge_page_digests(
    base: &BTreeMap<String, String>,
    local: &BTreeMap<String, String>,
    remote: &BTreeMap<String, String>,
) -> BTreeMap<String, PageMergeDecision> {
    let mut keys = BTreeSet::new();
    keys.extend(base.keys().cloned());
    keys.extend(local.keys().cloned());
    keys.extend(remote.keys().cloned());

    let mut out = BTreeMap::new();
    for k in keys {
        let b = base.get(&k);
        let l = local.get(&k);
        let r = remote.get(&k);
        let decision = if l == r {
            PageMergeDecision::Unchanged
        } else if l == b {
            PageMergeDecision::TakeRemote
        } else if r == b {
            PageMergeDecision::TakeLocal
        } else {
            PageMergeDecision::MergeItems
        };
        out.insert(k, decision);
    }
    out
}

/// An item snapshot on a page for item-ID-level 3-way merge.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MergeItem {
    pub id: String,
    pub digest: String,
    pub modified_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ItemMergeResult {
    pub winners: BTreeMap<String, MergeItem>,
    pub conflicts: Vec<String>,
}

/// Item-ID 3-way merge for a page edited concurrently on two devices:
/// - Additions on either side are unioned cleanly.
/// - Deletions on one side with no change on the other are respected.
/// - Concurrent modifications to the same item resolve deterministically via
///   latest `modified_ms` (breaking ties by lexicographic digest) and record the ID in `conflicts`.
pub fn merge_page_items(
    base: &BTreeMap<String, MergeItem>,
    local: &BTreeMap<String, MergeItem>,
    remote: &BTreeMap<String, MergeItem>,
) -> ItemMergeResult {
    let mut ids = BTreeSet::new();
    ids.extend(base.keys().cloned());
    ids.extend(local.keys().cloned());
    ids.extend(remote.keys().cloned());

    let mut winners = BTreeMap::new();
    let mut conflicts = Vec::new();

    for id in ids {
        let b = base.get(&id);
        let l = local.get(&id);
        let r = remote.get(&id);

        match (b, l, r) {
            (_, Some(li), Some(ri)) if li.digest == ri.digest => {
                winners.insert(id, li.clone());
            }
            (Some(bi), Some(li), Some(ri)) if li.digest == bi.digest => {
                winners.insert(id, ri.clone());
            }
            (Some(bi), Some(li), Some(ri)) if ri.digest == bi.digest => {
                winners.insert(id, li.clone());
            }
            (_, Some(li), Some(ri)) => {
                conflicts.push(id.clone());
                let win = if (li.modified_ms, &li.digest) >= (ri.modified_ms, &ri.digest) {
                    li.clone()
                } else {
                    ri.clone()
                };
                winners.insert(id, win);
            }
            (None, Some(li), None) => {
                winners.insert(id, li.clone());
            }
            (None, None, Some(ri)) => {
                winners.insert(id, ri.clone());
            }
            (Some(bi), Some(li), None) => {
                // Local modified while remote deleted -> keep modified local item & flag conflict
                if li.digest != bi.digest {
                    conflicts.push(id.clone());
                    winners.insert(id, li.clone());
                }
            }
            (Some(bi), None, Some(ri)) => {
                // Remote modified while local deleted -> keep modified remote item & flag conflict
                if ri.digest != bi.digest {
                    conflicts.push(id.clone());
                    winners.insert(id, ri.clone());
                }
            }
            (_, None, None) => {}
        }
    }

    ItemMergeResult { winners, conflicts }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, digest: &str, modified_ms: u64) -> (String, MergeItem) {
        (
            id.to_string(),
            MergeItem {
                id: id.to_string(),
                digest: digest.to_string(),
                modified_ms,
            },
        )
    }

    #[test]
    fn lazy_page_digest_merge_skips_untouched_pages() {
        let base = BTreeMap::from([
            ("p1".into(), "h1".into()),
            ("p2".into(), "h2".into()),
            ("p3".into(), "h3".into()),
            ("p4".into(), "h4".into()),
        ]);
        let local = BTreeMap::from([
            ("p1".into(), "h1".into()),
            ("p2".into(), "h2-local".into()),
            ("p3".into(), "h3".into()),
            ("p4".into(), "h4-local".into()),
        ]);
        let remote = BTreeMap::from([
            ("p1".into(), "h1".into()),
            ("p2".into(), "h2".into()),
            ("p3".into(), "h3-remote".into()),
            ("p4".into(), "h4-remote".into()),
        ]);

        let out = merge_page_digests(&base, &local, &remote);
        assert_eq!(out["p1"], PageMergeDecision::Unchanged);
        assert_eq!(out["p2"], PageMergeDecision::TakeLocal);
        assert_eq!(out["p3"], PageMergeDecision::TakeRemote);
        assert_eq!(out["p4"], PageMergeDecision::MergeItems);
    }

    #[test]
    fn item_merge_unions_concurrent_additions_and_resolves_conflicts_deterministically() {
        let base = BTreeMap::from([item("s1", "v1", 10), item("s2", "v1", 10)]);
        let local = BTreeMap::from([item("s1", "v2-local", 20), item("s3-local", "new-l", 25)]);
        let remote = BTreeMap::from([
            item("s1", "v2-remote", 30),
            item("s2", "v1", 10),
            item("s4-remote", "new-r", 22),
        ]);

        let merged = merge_page_items(&base, &local, &remote);
        assert!(merged.winners.contains_key("s3-local"));
        assert!(merged.winners.contains_key("s4-remote"));
        assert!(!merged.winners.contains_key("s2")); // deleted cleanly on local
        assert_eq!(merged.winners["s1"].digest, "v2-remote"); // newer timestamp wins
        assert_eq!(merged.conflicts, vec!["s1".to_string()]);
    }
}
