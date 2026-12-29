use crate::app::controller::AppState;
use crate::app::format::{
    format_bytes_detailed, format_epoch_utc, format_hash_prefix, recycle_label,
};
use crate::app::image_cache::ImageSlotKind;
use crate::domain::{DuplicateGroup, GroupMember, MatchKind};
use crate::{AppWindow, ComparisonMetadata};
use slint::{Image, Model, SharedString};
use std::path::Path;
use std::sync::{Arc, Mutex};

struct ImageMatchTargets {
    keep_match: bool,
    cand_match: bool,
    large_keep_match: bool,
    large_cand_match: bool,
    confirm_recycle_match: bool,
    single_recycle_match: bool,
    matching_entry_ids: Vec<i32>,
    matching_group_ids: Vec<i32>,
}

pub fn apply_decoded_image_to_window(
    window: &AppWindow,
    state: &Arc<Mutex<AppState>>,
    kind: ImageSlotKind,
    path: &Path,
    img: Image,
) {
    let targets = {
        let Ok(guard) = state.lock() else {
            return;
        };
        let group_ids: Vec<i32> = guard
            .groups
            .iter()
            .filter(|g| g.members.first().is_some_and(|m| m.entry.path == path))
            .map(|g| g.group_id as i32)
            .collect();

        let confirm_recycle_match = guard
            .confirm_recycle_preview_path
            .as_deref()
            .is_some_and(|p| p == path);
        let single_recycle_match = guard
            .single_recycle_preview_path
            .as_deref()
            .is_some_and(|p| p == path);

        let visible = guard.filtered_groups();
        let active = guard
            .selected_group_id
            .and_then(|id| visible.iter().copied().find(|g| g.group_id == id))
            .or_else(|| visible.first().copied());
        if let Some(active) = active {
            let (keep, cand) = resolve_keep_and_candidate(active, guard.focused_entry_id);
            let keep_match = keep.is_some_and(|k| k.entry.path == path);
            let cand_match = cand.is_some_and(|c| c.entry.path == path);
            let large_keep_match = guard.large_keep_entry_id.is_some_and(|lid| {
                active
                    .members
                    .iter()
                    .any(|m| m.entry.id == lid && m.entry.path == path)
            });
            let large_cand_match = guard.large_cand_entry_id.is_some_and(|lid| {
                active
                    .members
                    .iter()
                    .any(|m| m.entry.id == lid && m.entry.path == path)
            });
            let ids: Vec<i32> = active
                .members
                .iter()
                .filter(|m| m.entry.path == path)
                .map(|m| m.entry.id as i32)
                .collect();
            ImageMatchTargets {
                keep_match,
                cand_match,
                large_keep_match,
                large_cand_match,
                confirm_recycle_match,
                single_recycle_match,
                matching_entry_ids: ids,
                matching_group_ids: group_ids,
            }
        } else {
            ImageMatchTargets {
                keep_match: false,
                cand_match: false,
                large_keep_match: false,
                large_cand_match: false,
                confirm_recycle_match,
                single_recycle_match,
                matching_entry_ids: Vec::new(),
                matching_group_ids: group_ids,
            }
        }
    };

    match kind {
        ImageSlotKind::Preview => {
            if targets.keep_match {
                window.set_keep_preview(img.clone());
            }
            if targets.cand_match {
                window.set_candidate_preview(img.clone());
            }
            if targets.confirm_recycle_match {
                window.set_confirm_recycle_preview(img.clone());
            }
            if targets.single_recycle_match {
                window.set_single_recycle_preview(img);
            }
        }
        ImageSlotKind::Large => {
            if targets.large_keep_match {
                window.set_large_keep_preview(img.clone());
            }
            if targets.large_cand_match {
                window.set_large_candidate_preview(img);
            }
        }
        ImageSlotKind::Thumbnail => {
            let path_str = path.display().to_string();
            let scan_model = window.get_scan_preview_items();
            for row_idx in 0..scan_model.row_count() {
                let Some(mut row) = scan_model.row_data(row_idx) else {
                    continue;
                };
                if row.full_path.as_str() == path_str {
                    row.thumbnail = img.clone();
                    scan_model.set_row_data(row_idx, row);
                }
            }
            if !targets.matching_entry_ids.is_empty() {
                let model = window.get_active_group_members();
                for row_idx in 0..model.row_count() {
                    let Some(mut row) = model.row_data(row_idx) else {
                        continue;
                    };
                    if targets.matching_entry_ids.contains(&row.entry_id) {
                        row.thumbnail = img.clone();
                        model.set_row_data(row_idx, row);
                    }
                }
            }
            if !targets.matching_group_ids.is_empty() {
                let gmodel = window.get_group_items();
                for row_idx in 0..gmodel.row_count() {
                    let Some(mut row) = gmodel.row_data(row_idx) else {
                        continue;
                    };
                    if targets.matching_group_ids.contains(&row.group_id) {
                        row.thumbnail = img.clone();
                        gmodel.set_row_data(row_idx, row);
                    }
                }
            }
        }
    }
}

pub fn resolve_keep_and_candidate(
    group: &DuplicateGroup,
    focused_entry_id: Option<u64>,
) -> (Option<&GroupMember>, Option<&GroupMember>) {
    let keep = group
        .members
        .iter()
        .find(|m| !m.selected_for_removal)
        .or_else(|| group.members.first());
    let keep_id = keep.map(|k| k.entry.id);
    let cand = focused_entry_id
        .filter(|&eid| Some(eid) != keep_id)
        .and_then(|eid| group.members.iter().find(|m| m.entry.id == eid))
        .or_else(|| group.members.iter().find(|m| Some(m.entry.id) != keep_id))
        .or(keep);
    (keep, cand)
}

pub fn build_comparison_meta(
    keep: &GroupMember,
    cand: &GroupMember,
    kind: MatchKind,
) -> ComparisonMetadata {
    let sim_label = match kind {
        MatchKind::Exact => "100% match".to_string(),
        MatchKind::Similar => format!("{}% match", cand.similarity_pct),
    };
    let keep_dir = keep
        .entry
        .path
        .parent()
        .map(|p| p.display().to_string())
        .unwrap_or_default();
    let cand_dir = cand
        .entry
        .path
        .parent()
        .map(|p| p.display().to_string())
        .unwrap_or_default();
    let keep_px = (keep.entry.width as u64) * (keep.entry.height as u64);
    let cand_px = (cand.entry.width as u64) * (cand.entry.height as u64);
    let (keep_res_tone, cand_res_tone) = match keep_px.cmp(&cand_px) {
        std::cmp::Ordering::Greater => (1, -1),
        std::cmp::Ordering::Less => (-1, 1),
        std::cmp::Ordering::Equal => (0, 0),
    };
    let keep_bytes = keep.entry.size_bytes;
    let cand_bytes = cand.entry.size_bytes;
    let (keep_size_tone, cand_size_tone) = match keep_bytes.cmp(&cand_bytes) {
        std::cmp::Ordering::Greater => (1, -1),
        std::cmp::Ordering::Less => (-1, 1),
        std::cmp::Ordering::Equal => (0, 0),
    };
    let dir_differs = keep_dir != cand_dir;
    ComparisonMetadata {
        keep_entry_id: keep.entry.id as i32,
        keep_name: SharedString::from(&keep.entry.file_name),
        keep_dir: SharedString::from(keep_dir),
        keep_resolution: SharedString::from(format!("{}×{}", keep.entry.width, keep.entry.height)),
        keep_size: SharedString::from(format_bytes_detailed(keep.entry.size_bytes)),
        keep_modified: SharedString::from(format_epoch_utc(keep.entry.modified_epoch_secs)),
        keep_hash: SharedString::from(format_hash_prefix(keep.entry.full_blake3)),
        keep_recycle: SharedString::from(recycle_label(keep.entry.recycle_support)),
        cand_entry_id: cand.entry.id as i32,
        cand_name: SharedString::from(&cand.entry.file_name),
        cand_dir: SharedString::from(cand_dir),
        cand_resolution: SharedString::from(format!("{}×{}", cand.entry.width, cand.entry.height)),
        cand_size: SharedString::from(format_bytes_detailed(cand.entry.size_bytes)),
        cand_modified: SharedString::from(format_epoch_utc(cand.entry.modified_epoch_secs)),
        cand_hash: SharedString::from(format_hash_prefix(cand.entry.full_blake3)),
        cand_similarity: SharedString::from(sim_label),
        cand_recycle: SharedString::from(recycle_label(cand.entry.recycle_support)),
        keep_res_tone,
        cand_res_tone,
        keep_size_tone,
        cand_size_tone,
        dir_differs,
    }
}
