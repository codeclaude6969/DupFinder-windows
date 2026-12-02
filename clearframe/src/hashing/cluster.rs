use crate::domain::{DuplicateGroup, FileIdentity, GroupMember, ImageEntry, MatchKind};
use crate::fs_walker::populate_matched_entry_metadata;
use crate::hashing::bktree::BkTree;
use crate::hashing::{compute_reclaimable_bytes, hybrid, vision_ai};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};

pub fn cluster_similar_hybrid(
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

    // When Exact detection is active, keep one representative per full_blake3 hash so
    // exact copies are never double-grouped or double-counted inside Similar groups.
    if detect_exact {
        let mut seen_exact: HashSet<[u8; 32]> = HashSet::new();
        hashed_indices.retain(|&idx| match entries[idx].full_blake3 {
            Some(hash) => seen_exact.insert(hash),
            None => true,
        });
    }

    if hashed_indices.len() < 2 {
        return Vec::new();
    }

    // Multi-index candidate retrieval across pHash, h-dHash, v-dHash, and Vision-LSH BK-Trees
    let max_pct_loss = 100u8.saturating_sub(threshold_pct) as u32;
    let max_candidate_dist = if threshold_pct <= 40 {
        40
    } else if use_offline_ai {
        (((max_pct_loss * 64) / 45) + 10).clamp(16, 36) as u8
    } else if threshold_pct < 65 {
        (((max_pct_loss * 64) / 100) + 8).min(34) as u8
    } else {
        (((max_pct_loss * 64) / 100) + 8).min(24) as u8
    };

    let mut phash_tree = BkTree::new();
    let mut dhash_tree = BkTree::new();
    let mut vdhash_tree = BkTree::new();
    let mut lsh_tree = BkTree::new();
    let mut lsh_hashes = vec![None; hashed_indices.len()];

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
                let lsh = vision_ai::vision_lsh_hash(&vis);
                lsh_hashes[pos] = Some(lsh);
                lsh_tree.insert(pos, lsh);
            }
        }
    }

    let mut visited = vec![false; hashed_indices.len()];
    let mut candidate_stamp = vec![0usize; hashed_indices.len()];
    let mut query_buf: Vec<usize> = Vec::new();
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

        query_buf.clear();
        phash_tree.query_into(p_a, max_candidate_dist, &mut query_buf);
        dhash_tree.query_into(d_a, max_candidate_dist, &mut query_buf);
        vdhash_tree.query_into(v_a, max_candidate_dist, &mut query_buf);
        if use_offline_ai {
            if let Some(lsh_a) = lsh_hashes[i] {
                lsh_tree.query_into(lsh_a, max_candidate_dist, &mut query_buf);
            }
            if threshold_pct <= 94 {
                if let Some(vis) = anchor.vision {
                    let flip_lsh =
                        vision_ai::vision_lsh_hash(&vision_ai::flipped_horizontal_descriptor(&vis));
                    lsh_tree.query_into(flip_lsh, max_candidate_dist, &mut query_buf);
                }
            }
        }

        let stamp = i + 1;
        let mut cluster = vec![(hashed_indices[i], 100u8, 0u8)];

        for &cand_pos in &query_buf {
            if cand_pos == i || visited[cand_pos] || candidate_stamp[cand_pos] == stamp {
                continue;
            }
            candidate_stamp[cand_pos] = stamp;
            let cand = &entries[hashed_indices[cand_pos]];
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
                populate_matched_entry_metadata(&mut entries[idx]);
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
