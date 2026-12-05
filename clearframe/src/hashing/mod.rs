pub mod bktree;
pub mod cache;
pub mod cluster;
pub mod exact;
pub mod exif_orient;
pub mod hybrid;
pub mod perceptual;
pub mod vision_ai;

use crate::domain::{AutoSelectRule, DuplicateGroup, GroupMember, ImageEntry, ScanConfig};
use rayon::prelude::*;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub struct HashRunOutput {
    pub entries: Vec<ImageEntry>,
    pub groups: Vec<DuplicateGroup>,
}

pub fn hash_and_group_images(
    mut entries: Vec<ImageEntry>,
    config: &ScanConfig,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(&str, usize, usize) + Send,
) -> HashRunOutput {
    if cancel.load(Ordering::Relaxed) || entries.is_empty() {
        return HashRunOutput {
            entries,
            groups: Vec::new(),
        };
    }

    let total_entries = entries.len();
    let mut disk_cache = cache::SignatureCache::load_default();
    let cache_hits = disk_cache.apply_to_entries(&mut entries);
    if cache_hits > 0 {
        on_progress(
            &format!("Loaded {cache_hits} cached signatures..."),
            cache_hits,
            total_entries,
        );
    }

    let mut groups = Vec::new();
    let mut next_group_id: u64 = 1;

    if config.detect_exact {
        on_progress("Checking exact duplicates...", 0, total_entries);
        groups.extend(exact::find_exact_groups(
            &mut entries,
            config.dedupe_hardlinks,
            config.byte_verify_exact,
            cancel,
            &mut next_group_id,
        ));
    }

    if config.detect_similar && !cancel.load(Ordering::Relaxed) {
        let label = if config.use_offline_ai {
            "Analyzing Hybrid AI similarity..."
        } else {
            "Computing perceptual hashes..."
        };
        on_progress(label, 0, total_entries);
        compute_missing_perceptual_signatures(&mut entries, cancel, &mut |done, total| {
            on_progress(label, done, total);
        });
        groups.extend(cluster::cluster_similar_hybrid(
            &mut entries,
            config.similarity_threshold,
            config.use_offline_ai,
            config.detect_exact,
            config.dedupe_hardlinks,
            cancel,
            &mut next_group_id,
        ));
    }

    if disk_cache.upsert_from_entries(&entries) > 0 {
        let _ = disk_cache.save_default();
    }

    apply_auto_select(&mut groups, AutoSelectRule::KeepHighestResolution);
    groups.sort_by_key(|a| std::cmp::Reverse(a.reclaimable_bytes));
    HashRunOutput { entries, groups }
}

/// Fast re-grouping over already-hashed entries when the user changes the similarity threshold
/// slider (1%-100%), toggles Exact/Similar detection, or toggles the Hybrid Vision AI engine.
pub fn regroup_cached_entries(
    entries: &mut [ImageEntry],
    config: &ScanConfig,
    cancel: &AtomicBool,
) -> Vec<DuplicateGroup> {
    regroup_entries_inner(entries, config, cancel, true)
}

/// Re-clusters entries without spawning decodes for previously unreadable images (UI-thread safe).
pub fn regroup_already_hashed_entries(
    entries: &mut [ImageEntry],
    config: &ScanConfig,
    cancel: &AtomicBool,
) -> Vec<DuplicateGroup> {
    regroup_entries_inner(entries, config, cancel, false)
}

fn regroup_entries_inner(
    entries: &mut [ImageEntry],
    config: &ScanConfig,
    cancel: &AtomicBool,
    decode_missing: bool,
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
        if decode_missing {
            compute_missing_perceptual_signatures(entries, cancel, &mut |_, _| {});
        }
        let similar_groups = cluster::cluster_similar_hybrid(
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

    if decode_missing {
        let mut disk_cache = cache::SignatureCache::load_default();
        if disk_cache.upsert_from_entries(entries) > 0 {
            let _ = disk_cache.save_default();
        }
    }

    apply_auto_select(&mut groups, AutoSelectRule::KeepHighestResolution);
    groups.sort_by_key(|a| std::cmp::Reverse(a.reclaimable_bytes));
    groups
}

/// Computes perceptual + offline Vision AI signatures once per unique `full_blake3` hash and
/// propagates results to exact-duplicate siblings so identical files are never decoded twice.
/// Uses LPT scheduling (largest files first) across an unbounded `par_iter` to avoid stragglers.
fn compute_missing_perceptual_signatures(
    entries: &mut [ImageEntry],
    cancel: &AtomicBool,
    on_batch_done: &mut (impl FnMut(usize, usize) + Send),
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

    if decode_indices.is_empty() {
        return;
    }

    // LPT scheduling: process largest images first so tail worker threads stay balanced.
    decode_indices.sort_unstable_by_key(|&idx| std::cmp::Reverse(entries[idx].size_bytes));

    let decode_total = decode_indices.len();
    let done_count = AtomicUsize::new(0);
    let progress_gate = Mutex::new((Instant::now(), on_batch_done));
    let entries_ref: &[ImageEntry] = entries;

    let worker_threads = std::thread::available_parallelism().map_or(4, |n| n.get().clamp(2, 4));
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(worker_threads)
        .stack_size(4 * 1024 * 1024)
        .build();
    let run_decode = || -> Vec<(usize, Option<perceptual::PerceptualSignature>)> {
        decode_indices
            .par_iter()
            .filter(|_| !cancel.load(Ordering::Relaxed))
            .map(|&idx| {
                let sig = perceptual::compute_perceptual_signature(&entries_ref[idx].path);
                let done = done_count.fetch_add(1, Ordering::Relaxed) + 1;
                if let Ok(mut gate) = progress_gate.try_lock() {
                    if gate.0.elapsed() >= Duration::from_millis(80) {
                        gate.0 = Instant::now();
                        (gate.1)(done, decode_total);
                    }
                }
                (idx, sig)
            })
            .collect()
    };
    let computed = match pool {
        Ok(p) => p.install(run_decode),
        Err(_) => run_decode(),
    };

    if let Ok(mut gate) = progress_gate.lock() {
        (gate.1)(done_count.load(Ordering::Relaxed), decode_total);
    }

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
                .max_by_key(|(_, m)| {
                    (
                        (m.entry.width as u64) * (m.entry.height as u64),
                        m.entry.size_bytes,
                        std::cmp::Reverse(m.entry.modified_epoch_secs),
                        std::cmp::Reverse(m.entry.path.as_os_str().len()),
                    )
                })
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
                .max_by_key(|(_, m)| {
                    (
                        m.entry.size_bytes,
                        (m.entry.width as u64) * (m.entry.height as u64),
                        std::cmp::Reverse(m.entry.modified_epoch_secs),
                        std::cmp::Reverse(m.entry.path.as_os_str().len()),
                    )
                })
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
    use crate::domain::{MatchKind, RecycleSupport};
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
        let mut out = hash_and_group_images(entries, &cfg, &cancel, |_, _, _| {});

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
