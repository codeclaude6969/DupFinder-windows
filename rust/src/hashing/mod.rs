pub mod exact;
pub mod exif_orient;
pub mod hybrid;
pub mod perceptual;
pub mod vision_ai;

use crate::domain::{
    AutoSelectRule, DuplicateGroup, FileIdentity, GroupMember, ImageEntry, MatchKind, ScanConfig,
};
use crate::fs_walker::read_file_identity;
use perceptual::BkTree;
use rayon::prelude::*;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};

pub struct HashRunOutput {
    pub entries: Vec<ImageEntry>,
    pub groups: Vec<DuplicateGroup>,
}

pub fn hash_and_group_images(
    mut entries: Vec<ImageEntry>,
    config: &ScanConfig,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(&str, usize),
) -> HashRunOutput {
    if cancel.load(Ordering::Relaxed) || entries.is_empty() {
        return HashRunOutput {
            entries,
            groups: Vec::new(),
        };
    }

    if config.detect_exact {
        on_progress("Computing partial & full BLAKE3 hashes...", 0);
        let _ = exact::find_exact_groups(
            &mut entries,
            config.dedupe_hardlinks,
            config.byte_verify_exact,
            cancel,
            &mut 1,
        );
    }

    if config.detect_similar && !cancel.load(Ordering::Relaxed) {
        let label = if config.use_offline_ai {
            "Extracting Hybrid AI + perceptual descriptors..."
        } else {
            "Computing perceptual dHash + DCT pHash..."
        };
        on_progress(label, 0);
        compute_missing_perceptual_signatures(&mut entries, cancel, &mut |done| {
            on_progress(label, done);
        });
    }

    let groups = regroup_cached_entries(&mut entries, config, cancel);
    HashRunOutput { entries, groups }
}

/// Fast re-grouping over already-hashed entries when the user changes the similarity threshold
/// slider (1%-100%), toggles Exact/Similar detection, or toggles the Hybrid Vision AI engine.
pub fn regroup_cached_entries(
    entries: &mut [ImageEntry],
    config: &ScanConfig,
    cancel: &AtomicBool,
) -> Vec<DuplicateGroup> {
    let mut groups = Vec::new();
    let mut next_group_id: u64 = 1;

    if config.detect_exact && !cancel.load(Ordering::Relaxed) {
        let exact_groups = exact::find_exact_groups(
            entries,
            config.dedupe_hardlinks,
            config.byte_verify_exact,
            cancel,
            &mut next_group_id,
        );
        groups.extend(exact_groups);
    }

    if config.detect_similar && !cancel.load(Ordering::Relaxed) {
        compute_missing_perceptual_signatures(entries, cancel, &mut |_| {});
        let similar_groups = cluster_similar_hybrid(
            entries,
            config.similarity_threshold,
            config.use_offline_ai,
            config.detect_exact,
            config.dedupe_hardlinks,
            cancel,
            &mut next_group_id,
        );
        groups.extend(similar_groups);
    }

    apply_auto_select(&mut groups, AutoSelectRule::KeepHighestResolution);
    groups.sort_by(|a, b| b.reclaimable_bytes.cmp(&a.reclaimable_bytes));
    groups
}

/// Computes perceptual + offline Vision AI signatures once per unique `full_blake3` hash and
/// propagates results to exact-duplicate siblings so identical files are never decoded twice.
fn compute_missing_perceptual_signatures(
    entries: &mut [ImageEntry],
    cancel: &AtomicBool,
    on_batch_done: &mut impl FnMut(usize),
) {
    let mut decode_indices: Vec<usize> = Vec::new();
    let mut by_full_hash: HashMap<[u8; 32], Vec<usize>> = HashMap::new();

    for (idx, entry) in entries.iter().enumerate() {
        let missing = entry.dhash.is_none()
            || entry.v_dhash.is_none()
            || entry.phash.is_none()
            || entry.vision.is_none();
        if !missing {
            continue;
        }
        if let Some(full) = entry.full_blake3 {
            let group = by_full_hash.entry(full).or_default();
            if group.is_empty() {
                decode_indices.push(idx);
            }
            group.push(idx);
        } else {
            decode_indices.push(idx);
        }
    }

    let mut processed = 0usize;
    for chunk in decode_indices.chunks(64) {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let computed: Vec<(usize, Option<perceptual::PerceptualSignature>)> = chunk
            .par_iter()
            .filter(|_| !cancel.load(Ordering::Relaxed))
            .map(|&idx| {
                (
                    idx,
                    perceptual::compute_perceptual_signature(&entries[idx].path),
                )
            })
            .collect();

        for (idx, res) in computed {
            let Some(sig) = res else {
                continue;
            };
            if let Some(full) = entries[idx].full_blake3 {
                if let Some(siblings) = by_full_hash.get(&full) {
                    for &sib_idx in siblings {
                        entries[sib_idx].dhash = Some(sig.dhash);
                        entries[sib_idx].v_dhash = Some(sig.v_dhash);
                        entries[sib_idx].phash = Some(sig.phash);
                        entries[sib_idx].vision = Some(sig.vision);
                        entries[sib_idx].width = sig.width;
                        entries[sib_idx].height = sig.height;
                    }
                    continue;
                }
            }
            entries[idx].dhash = Some(sig.dhash);
            entries[idx].v_dhash = Some(sig.v_dhash);
            entries[idx].phash = Some(sig.phash);
            entries[idx].vision = Some(sig.vision);
            entries[idx].width = sig.width;
            entries[idx].height = sig.height;
        }

        processed += chunk.len();
        on_batch_done(processed);
    }
}

fn cluster_similar_hybrid(
    entries: &mut [ImageEntry],
    threshold_pct: u8,
    use_offline_ai: bool,
    detect_exact: bool,
    dedupe_hardlinks: bool,
    cancel: &AtomicBool,
    next_group_id: &mut u64,
) -> Vec<DuplicateGroup> {
    let threshold_pct = threshold_pct.clamp(1, 100);
    let mut hashed_indices: Vec<usize> = entries
        .iter()
        .enumerate()
        .filter_map(|(idx, e)| {
            (e.dhash.is_some() && e.v_dhash.is_some() && e.phash.is_some()).then_some(idx)
        })
        .collect();

    if hashed_indices.len() < 2 {
        return Vec::new();
    }

    // Anchor clusters on the highest-resolution master image first.
    hashed_indices.sort_by(|&a, &b| {
        let area_a = (entries[a].width as u64) * (entries[a].height as u64);
        let area_b = (entries[b].width as u64) * (entries[b].height as u64);
        area_b
            .cmp(&area_a)
            .then_with(|| entries[b].size_bytes.cmp(&entries[a].size_bytes))
            .then_with(|| entries[a].id.cmp(&entries[b].id))
    });

    // Multi-index candidate retrieval across pHash, h-dHash, v-dHash, and Vision-LSH BK-Trees
    let max_pct_loss = 100u8.saturating_sub(threshold_pct) as u32;
    let max_candidate_dist = if threshold_pct <= 45 {
        64
    } else {
        (((max_pct_loss * 64) / 100) + 18).min(64) as u8
    };

    let mut phash_tree = BkTree::new();
    let mut dhash_tree = BkTree::new();
    let mut vdhash_tree = BkTree::new();
    let mut lsh_tree = BkTree::new();

    for (pos, &entry_idx) in hashed_indices.iter().enumerate() {
        let entry = &entries[entry_idx];
        if let Some(ph) = entry.phash {
            phash_tree.insert(pos, ph);
        }
        if let Some(dh) = entry.dhash {
            dhash_tree.insert(pos, dh);
        }
        if let Some(vh) = entry.v_dhash {
            vdhash_tree.insert(pos, vh);
        }
        if use_offline_ai {
            if let Some(vis) = entry.vision {
                lsh_tree.insert(pos, vision_ai::vision_lsh_hash(&vis));
            }
        }
    }

    let mut visited = vec![false; hashed_indices.len()];
    let mut candidate_set: HashSet<usize> = HashSet::new();
    let mut groups = Vec::new();

    for i in 0..hashed_indices.len() {
        if visited[i] || cancel.load(Ordering::Relaxed) {
            continue;
        }
        visited[i] = true;
        let anchor = &entries[hashed_indices[i]];
        let p_a = anchor.phash.unwrap_or(0);
        let d_a = anchor.dhash.unwrap_or(0);
        let v_a = anchor.v_dhash.unwrap_or(0);

        candidate_set.clear();
        for pos in phash_tree.query(p_a, max_candidate_dist) {
            candidate_set.insert(pos);
        }
        for pos in dhash_tree.query(d_a, max_candidate_dist) {
            candidate_set.insert(pos);
        }
        for pos in vdhash_tree.query(v_a, max_candidate_dist) {
            candidate_set.insert(pos);
        }
        if use_offline_ai {
            if let Some(vis) = anchor.vision {
                let lsh_a = vision_ai::vision_lsh_hash(&vis);
                for pos in lsh_tree.query(lsh_a, max_candidate_dist) {
                    candidate_set.insert(pos);
                }
                if threshold_pct <= 94 {
                    let flip_lsh =
                        vision_ai::vision_lsh_hash(&vision_ai::flipped_horizontal_descriptor(&vis));
                    for pos in lsh_tree.query(flip_lsh, max_candidate_dist) {
                        candidate_set.insert(pos);
                    }
                }
            }
        }

        let mut cluster = vec![(hashed_indices[i], 100u8, 0u8)];

        for &cand_pos in &candidate_set {
            if cand_pos == i || visited[cand_pos] {
                continue;
            }
            let cand = &entries[hashed_indices[cand_pos]];
            if detect_exact
                && anchor.full_blake3.is_some()
                && anchor.full_blake3 == cand.full_blake3
            {
                visited[cand_pos] = true;
                continue;
            }
            if let Some(matched) =
                hybrid::score_hybrid_pair(anchor, cand, threshold_pct, use_offline_ai)
            {
                visited[cand_pos] = true;
                cluster.push((
                    hashed_indices[cand_pos],
                    matched.similarity_pct,
                    matched.hamming_distance,
                ));
            }
        }

        if cluster.len() > 1 {
            // Keep anchor first, then rank remaining matches by descending similarity
            cluster[1..].sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.2.cmp(&b.2)));
            let min_sim = cluster.iter().map(|c| c.1).min().unwrap_or(threshold_pct);
            let mut seen_identities: HashSet<(u32, u64)> = HashSet::new();
            let mut physical_copies = 0usize;
            let mut members = Vec::with_capacity(cluster.len());

            for (idx, sim, dist) in cluster {
                if entries[idx].identity.is_none() {
                    entries[idx].identity = read_file_identity(&entries[idx].path);
                }
                let entry = entries[idx].clone();
                let is_hardlink_sibling = if dedupe_hardlinks {
                    match entry.identity {
                        Some(FileIdentity {
                            volume_serial,
                            file_index,
                            ..
                        }) => !seen_identities.insert((volume_serial, file_index)),
                        None => false,
                    }
                } else {
                    false
                };
                if !is_hardlink_sibling {
                    physical_copies += 1;
                }
                members.push(GroupMember {
                    entry,
                    similarity_pct: sim,
                    hamming_distance: dist,
                    selected_for_removal: false,
                    is_hardlink_sibling,
                });
            }

            if physical_copies > 1 {
                let reclaimable = compute_reclaimable_bytes(&members);
                groups.push(DuplicateGroup {
                    group_id: *next_group_id,
                    kind: MatchKind::Similar,
                    similarity_pct: min_sim,
                    reclaimable_bytes: reclaimable,
                    members,
                });
                *next_group_id += 1;
            }
        }
    }

    groups
}

pub fn apply_auto_select(groups: &mut [DuplicateGroup], rule: AutoSelectRule) {
    for group in groups {
        if group.members.is_empty() {
            continue;
        }
        if rule == AutoSelectRule::ClearAll {
            for member in group.members.iter_mut() {
                member.selected_for_removal = false;
            }
            group.reclaimable_bytes = 0;
            continue;
        }

        let keep_idx = match rule {
            AutoSelectRule::KeepHighestResolution => group
                .members
                .iter()
                .enumerate()
                .max_by_key(|(_, m)| (m.entry.width as u64) * (m.entry.height as u64))
                .map(|(i, _)| i)
                .unwrap_or(0),
            AutoSelectRule::KeepOldest => group
                .members
                .iter()
                .enumerate()
                .min_by_key(|(_, m)| m.entry.modified_epoch_secs)
                .map(|(i, _)| i)
                .unwrap_or(0),
            AutoSelectRule::KeepNewest => group
                .members
                .iter()
                .enumerate()
                .max_by_key(|(_, m)| m.entry.modified_epoch_secs)
                .map(|(i, _)| i)
                .unwrap_or(0),
            AutoSelectRule::KeepLargestFile => group
                .members
                .iter()
                .enumerate()
                .max_by_key(|(_, m)| m.entry.size_bytes)
                .map(|(i, _)| i)
                .unwrap_or(0),
            AutoSelectRule::KeepShortestPath => group
                .members
                .iter()
                .enumerate()
                .min_by_key(|(_, m)| m.entry.path.as_os_str().len())
                .map(|(i, _)| i)
                .unwrap_or(0),
            AutoSelectRule::ClearAll => 0,
        };

        for (i, member) in group.members.iter_mut().enumerate() {
            member.selected_for_removal = i != keep_idx && !member.is_hardlink_sibling;
        }
        group.reclaimable_bytes = compute_reclaimable_bytes(&group.members);
    }
}

pub fn compute_reclaimable_bytes(members: &[GroupMember]) -> u64 {
    members
        .iter()
        .filter(|m| m.selected_for_removal && !m.is_hardlink_sibling)
        .map(|m| m.entry.size_bytes)
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::RecycleSupport;
    use image::{Rgb, RgbImage};
    use std::path::PathBuf;

    fn raw_entry(id: u64, path: PathBuf, size_bytes: u64) -> ImageEntry {
        ImageEntry {
            id,
            path,
            file_name: format!("img_{id}.png"),
            size_bytes,
            modified_epoch_secs: 1000 + id,
            width: 0,
            height: 0,
            format_label: "PNG".to_string(),
            identity: None,
            partial_hash: None,
            full_blake3: None,
            dhash: None,
            v_dhash: None,
            phash: None,
            vision: None,
            recycle_support: RecycleSupport::Supported,
        }
    }

    #[test]
    fn hybrid_pipeline_groups_exact_and_similar_and_regroups_live() {
        let tmp = std::env::temp_dir().join("clearframe_pipeline_e2e");
        let _ = std::fs::create_dir_all(&tmp);
        let p_a1 = tmp.join("a1.png");
        let p_a2 = tmp.join("a2.png");
        let p_var = tmp.join("var.png");
        let p_mir = tmp.join("mir.png");
        let p_other = tmp.join("other.png");

        let mut base = RgbImage::new(96, 96);
        let mut var = RgbImage::new(72, 72);
        let mut other = RgbImage::new(96, 96);
        for y in 0..96 {
            for x in 0..96 {
                let sky = y < 44;
                let px = if sky {
                    Rgb([80, 160, 235])
                } else {
                    Rgb([40, 140, ((x * 3) % 140) as u8])
                };
                base.put_pixel(x, y, px);
                other.put_pixel(
                    x,
                    y,
                    if x < 48 {
                        Rgb([220, 40, 40])
                    } else {
                        Rgb([25, 30, ((y * 4) % 160) as u8])
                    },
                );
            }
        }
        for y in 0..72 {
            for x in 0..72 {
                let sy = y * 96 / 72;
                let sx = x * 96 / 72;
                let px = if sy < 44 {
                    Rgb([100, 178, 245])
                } else {
                    Rgb([55, 155, ((sx * 3) % 140) as u8])
                };
                var.put_pixel(x, y, px);
            }
        }
        let mir = image::imageops::flip_horizontal(&base);

        base.save(&p_a1).unwrap();
        std::fs::copy(&p_a1, &p_a2).unwrap();
        var.save(&p_var).unwrap();
        mir.save(&p_mir).unwrap();
        other.save(&p_other).unwrap();

        let entries = [p_a1, p_a2, p_var, p_mir, p_other]
            .into_iter()
            .enumerate()
            .map(|(i, p)| {
                let sz = std::fs::metadata(&p).unwrap().len();
                raw_entry((i + 1) as u64, p, sz)
            })
            .collect();

        let mut cfg = ScanConfig {
            similarity_threshold: 86,
            use_offline_ai: true,
            ..ScanConfig::default()
        };
        let cancel = AtomicBool::new(false);
        let mut out = hash_and_group_images(entries, &cfg, &cancel, |_, _| {});

        assert!(out.groups.iter().any(|g| g.kind == MatchKind::Exact));
        assert!(out.groups.iter().any(|g| g.kind == MatchKind::Similar));

        // Toggling detect_exact off keeps exact copies visible in Similar group
        cfg.detect_exact = false;
        let regrouped = regroup_cached_entries(&mut out.entries, &cfg, &cancel);
        assert!(regrouped.iter().all(|g| g.kind == MatchKind::Similar));
        let sim_group = regrouped.first().unwrap();
        assert!(sim_group.members.len() >= 3);

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
