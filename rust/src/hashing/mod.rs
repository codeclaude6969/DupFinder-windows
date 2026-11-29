pub mod exact;
pub mod exif_orient;
pub mod perceptual;

use crate::domain::{
    AutoSelectRule, DuplicateGroup, GroupMember, ImageEntry, MatchKind, ScanConfig,
};
use perceptual::BkTree;
use rayon::prelude::*;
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
        on_progress("Computing perceptual dHash + DCT pHash...", entries.len());
        compute_missing_perceptual_signatures(&mut entries, cancel);
    }

    let groups = regroup_cached_entries(&mut entries, config, cancel);
    HashRunOutput { entries, groups }
}

/// Fast re-grouping over already-hashed entries when the user changes the similarity threshold
/// slider or toggles Exact/Similar detection without rescanning disk.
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
        compute_missing_perceptual_signatures(entries, cancel);
        let similar_groups = cluster_similar_with_bktree(
            entries,
            config.similarity_threshold,
            cancel,
            &mut next_group_id,
        );
        groups.extend(similar_groups);
    }

    apply_auto_select(&mut groups, AutoSelectRule::KeepHighestResolution);
    groups.sort_by(|a, b| b.reclaimable_bytes.cmp(&a.reclaimable_bytes));
    groups
}

fn compute_missing_perceptual_signatures(entries: &mut [ImageEntry], cancel: &AtomicBool) {
    let computed: Vec<(usize, Option<perceptual::PerceptualSignature>)> = entries
        .par_iter()
        .enumerate()
        .filter(|(_, e)| {
            (e.dhash.is_none() || e.phash.is_none()) && !cancel.load(Ordering::Relaxed)
        })
        .map(|(idx, e)| (idx, perceptual::compute_perceptual_signature(&e.path)))
        .collect();

    for (idx, res) in computed {
        if let Some(sig) = res {
            entries[idx].dhash = Some(sig.dhash);
            entries[idx].phash = Some(sig.phash);
            entries[idx].width = sig.width;
            entries[idx].height = sig.height;
        }
    }
}

fn cluster_similar_with_bktree(
    entries: &[ImageEntry],
    threshold_pct: u8,
    cancel: &AtomicBool,
    next_group_id: &mut u64,
) -> Vec<DuplicateGroup> {
    let hashed_indices: Vec<usize> = entries
        .iter()
        .enumerate()
        .filter_map(|(idx, e)| (e.dhash.is_some() && e.phash.is_some()).then_some(idx))
        .collect();

    if hashed_indices.len() < 2 {
        return Vec::new();
    }

    // Build BK-Tree on 64-bit pHash with generous candidate radius so combined score filters accurately
    let max_pct_loss = 100u8.saturating_sub(threshold_pct) as u32;
    let max_candidate_dist = (((max_pct_loss * 64) / 100) + 12).min(28) as u8;

    let mut tree = BkTree::new();
    for (pos, &entry_idx) in hashed_indices.iter().enumerate() {
        if let Some(ph) = entries[entry_idx].phash {
            tree.insert(pos, ph);
        }
    }

    let mut visited = vec![false; hashed_indices.len()];
    let mut groups = Vec::new();

    for i in 0..hashed_indices.len() {
        if visited[i] || cancel.load(Ordering::Relaxed) {
            continue;
        }
        visited[i] = true;
        let anchor = &entries[hashed_indices[i]];
        let (d_a, p_a) = (anchor.dhash.unwrap_or(0), anchor.phash.unwrap_or(0));

        let candidates = tree.query(p_a, max_candidate_dist);
        let mut cluster = vec![(hashed_indices[i], 100u8, 0u8)];

        for cand_pos in candidates {
            if cand_pos == i || visited[cand_pos] {
                continue;
            }
            let cand = &entries[hashed_indices[cand_pos]];
            if anchor.full_blake3.is_some() && anchor.full_blake3 == cand.full_blake3 {
                continue;
            }
            let (d_b, p_b) = (cand.dhash.unwrap_or(0), cand.phash.unwrap_or(0));
            let (sim, avg_dist) = perceptual::combined_similarity_percent(d_a, p_a, d_b, p_b);
            if sim >= threshold_pct {
                visited[cand_pos] = true;
                cluster.push((hashed_indices[cand_pos], sim, avg_dist));
            }
        }

        if cluster.len() > 1 {
            let min_sim = cluster.iter().map(|c| c.1).min().unwrap_or(threshold_pct);
            let members: Vec<GroupMember> = cluster
                .into_iter()
                .map(|(idx, sim, dist)| GroupMember {
                    entry: entries[idx].clone(),
                    similarity_pct: sim,
                    hamming_distance: dist,
                    selected_for_removal: false,
                    is_hardlink_sibling: false,
                })
                .collect();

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
