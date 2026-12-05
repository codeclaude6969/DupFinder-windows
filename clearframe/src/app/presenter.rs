use crate::app::controller::{group_has_warning, AppState, FilterMode, RecycleFeedback};
use crate::app::image_cache::{with_ui_image_cache, ImageSlotKind};
use crate::domain::{DuplicateGroup, GroupMember, MatchKind, RecycleSupport};
use crate::{
    AppWindow, ComparisonMetadata, FolderItem, GroupMemberItem, GroupSummaryItem, ScanSettingsState,
};
use slint::{ComponentHandle, Image, Model, ModelRc, SharedString, VecModel};
use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::{Arc, Mutex};
use std::time::Duration;

thread_local! {
    static TOAST_TIMER: RefCell<Option<slint::Timer>> = const { RefCell::new(None) };
}

struct GroupRowDraft {
    group_id: i32,
    title: String,
    kind_label: &'static str,
    similarity_pct: i32,
    member_count: i32,
    reclaimable_label: String,
    has_warning: bool,
    thumb_path: Option<PathBuf>,
}

pub fn sync_progress_from_state(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let guard = match state.lock() {
        Ok(g) => g,
        Err(_) => return,
    };
    if !guard.is_scanning {
        drop(guard);
        sync_window_from_state(window, state);
        return;
    }
    window.set_is_scanning(true);
    window.set_scan_progress(guard.progress.percent);
    window.set_status_message(SharedString::from(&guard.progress.stage_label));
}

pub fn sync_window_from_state(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let mut guard = match state.lock() {
        Ok(g) => g,
        Err(_) => return,
    };

    window.set_is_scanning(guard.is_scanning);
    window.set_has_completed_scan(guard.has_completed_scan);
    window.set_scan_progress(guard.progress.percent);
    window.set_status_message(SharedString::from(&guard.progress.stage_label));

    let (exact_count, similar_count, selected_count, reclaim_bytes) = guard.summary_counts();
    let warning_count = guard.warning_group_count();
    if warning_count == 0 && guard.filter_mode == FilterMode::Warnings {
        guard.filter_mode = FilterMode::All;
        window.set_active_filter_tab(0);
    }
    window.set_exact_group_count(exact_count as i32);
    window.set_similar_group_count(similar_count as i32);
    window.set_warning_group_count(warning_count as i32);
    window.set_selected_file_count(selected_count as i32);
    window.set_reclaimable_label(SharedString::from(format_bytes(reclaim_bytes)));

    window.set_scan_settings(ScanSettingsState {
        detect_exact: guard.config.detect_exact,
        detect_similar: guard.config.detect_similar,
        similarity_threshold: guard.config.similarity_threshold as i32,
        use_offline_ai: guard.config.use_offline_ai,
        skip_cloud_placeholders: guard.config.skip_cloud_placeholders,
        skip_reparse_points: guard.config.skip_reparse_points,
        dedupe_hardlinks: guard.config.dedupe_hardlinks,
        exclude_system_paths: guard.config.exclude_system_paths,
    });

    let folder_rows: Vec<FolderItem> = guard
        .folders
        .iter()
        .map(|f| FolderItem {
            id: f.id,
            label: SharedString::from(&f.label),
            path: SharedString::from(f.path.display().to_string()),
            enabled: f.enabled,
            is_cloud: f.is_cloud,
        })
        .collect();
    window.set_folder_items(ModelRc::from(Rc::new(VecModel::from(folder_rows))));

    let (row_drafts, active_selection) = {
        let visible = guard.filtered_groups();
        let drafts: Vec<GroupRowDraft> = visible
            .iter()
            .map(|g| {
                let first = g.members.first();
                GroupRowDraft {
                    group_id: g.group_id as i32,
                    title: first.map(|m| m.entry.file_name.clone()).unwrap_or_default(),
                    kind_label: match g.kind {
                        MatchKind::Exact => "Exact",
                        MatchKind::Similar if guard.config.use_offline_ai => "Hybrid AI",
                        MatchKind::Similar => "Similar",
                    },
                    similarity_pct: g.similarity_pct as i32,
                    member_count: g.members.len() as i32,
                    reclaimable_label: format_bytes(g.reclaimable_bytes),
                    has_warning: group_has_warning(g),
                    thumb_path: first.map(|m| m.entry.path.clone()),
                }
            })
            .collect();

        let active_group = guard
            .selected_group_id
            .and_then(|id| visible.iter().copied().find(|g| g.group_id == id))
            .or_else(|| visible.first().copied());

        let owned_selection: Option<(usize, DuplicateGroup)> = active_group.and_then(|ag| {
            visible
                .iter()
                .position(|g| g.group_id == ag.group_id)
                .map(|i| (i, ag.clone()))
        });
        (drafts, owned_selection)
    };

    let resolved_gid = active_selection.as_ref().map(|(_, g)| g.group_id);
    if guard.selected_group_id != resolved_gid {
        guard.selected_group_id = resolved_gid;
        guard.focused_entry_id = None;
    }

    let weak = window.as_weak();
    let focused_id = guard.focused_entry_id;
    let cache_epoch = guard.cache_epoch;
    drop(guard);

    with_ui_image_cache(|cache| {
        cache.sync_epoch(cache_epoch);

        if let Some((idx, group)) = active_selection {
            window.set_active_group_index(idx as i32);
            window.set_active_group_id(group.group_id as i32);
            let group_selected = group
                .members
                .iter()
                .filter(|m| m.selected_for_removal)
                .count() as i32;
            window.set_active_group_selected_count(group_selected);
            window.set_active_group_reclaimable_label(SharedString::from(format_bytes(
                group.reclaimable_bytes,
            )));
            let group_title = group
                .members
                .first()
                .map(|m| m.entry.file_name.as_str())
                .unwrap_or("");
            window.set_active_group_title(SharedString::from(group_title));

            let (keep, cand) = resolve_keep_and_candidate(&group, focused_id);
            let group_kind = group.kind;
            if let (Some(k), Some(c)) = (keep, cand) {
                let keep_img = cache.load_or_queue_preview(&k.entry.path, &weak, state);
                let cand_img = cache.load_or_queue_preview(&c.entry.path, &weak, state);
                window.set_focused_entry_id(c.entry.id as i32);
                window.set_keep_preview(keep_img);
                window.set_candidate_preview(cand_img);
                window.set_comparison_meta(build_comparison_meta(k, c, group_kind));
            }

            let member_rows: Vec<GroupMemberItem> = group
                .members
                .iter()
                .map(|m| GroupMemberItem {
                    group_id: group.group_id as i32,
                    entry_id: m.entry.id as i32,
                    file_name: SharedString::from(&m.entry.file_name),
                    directory: SharedString::from(
                        m.entry
                            .path
                            .parent()
                            .map(|p| p.display().to_string())
                            .unwrap_or_default(),
                    ),
                    resolution_label: SharedString::from(format!(
                        "{}×{}",
                        m.entry.width, m.entry.height
                    )),
                    size_label: SharedString::from(format_bytes(m.entry.size_bytes)),
                    modified_label: SharedString::from(format_epoch_utc(
                        m.entry.modified_epoch_secs,
                    )),
                    selected_for_removal: m.selected_for_removal,
                    is_hardlink_sibling: m.is_hardlink_sibling,
                    recycle_supported: m.entry.recycle_support == RecycleSupport::Supported,
                    thumbnail: cache.load_or_queue_thumbnail(&m.entry.path, &weak, state),
                })
                .collect();
            window.set_active_group_members(ModelRc::from(Rc::new(VecModel::from(member_rows))));
        } else {
            window.set_active_group_index(-1);
            window.set_active_group_id(-1);
            window.set_active_group_selected_count(0);
            window.set_active_group_reclaimable_label(SharedString::from("0.0 MB"));
            window.set_focused_entry_id(-1);
            window.set_active_group_title(SharedString::default());
            window.set_keep_preview(slint::Image::default());
            window.set_candidate_preview(slint::Image::default());
            window.set_comparison_meta(ComparisonMetadata::default());
            window.set_active_group_members(ModelRc::from(Rc::new(
                VecModel::<GroupMemberItem>::default(),
            )));
        }

        let model_rows: Vec<GroupSummaryItem> = row_drafts
            .into_iter()
            .map(|d| {
                let thumbnail = d
                    .thumb_path
                    .as_deref()
                    .map(|p| cache.load_or_queue_thumbnail(p, &weak, state))
                    .unwrap_or_default();
                GroupSummaryItem {
                    group_id: d.group_id,
                    title: SharedString::from(d.title),
                    kind_label: SharedString::from(d.kind_label),
                    similarity_pct: d.similarity_pct,
                    member_count: d.member_count,
                    reclaimable_label: SharedString::from(d.reclaimable_label),
                    has_warning: d.has_warning,
                    thumbnail,
                }
            })
            .collect();
        window.set_group_items(ModelRc::from(Rc::new(VecModel::from(model_rows))));
    });
}

pub fn load_large_preview_for_window(
    window: &AppWindow,
    state: &Arc<Mutex<AppState>>,
    group_id: u64,
    entry_id: u64,
) {
    let (path_opt, epoch) = {
        let Ok(mut guard) = state.lock() else {
            return;
        };
        guard.large_entry_id = Some(entry_id);
        (
            guard.find_member_path(group_id, entry_id),
            guard.cache_epoch,
        )
    };
    let Some(path) = path_opt else {
        return;
    };
    let weak = window.as_weak();
    with_ui_image_cache(|cache| {
        cache.sync_epoch(epoch);
        let img = cache.load_or_queue_large_preview(&path, &weak, state);
        window.set_large_preview(img);
    });
}

pub fn apply_decoded_image_to_window(
    window: &AppWindow,
    state: &Arc<Mutex<AppState>>,
    kind: ImageSlotKind,
    path: &Path,
    img: Image,
) {
    let (keep_match, cand_match, large_match, matching_entry_ids, matching_group_ids) = {
        let Ok(guard) = state.lock() else {
            return;
        };
        let group_ids: Vec<i32> = guard
            .groups
            .iter()
            .filter(|g| g.members.first().is_some_and(|m| m.entry.path == path))
            .map(|g| g.group_id as i32)
            .collect();

        let visible = guard.filtered_groups();
        let active = guard
            .selected_group_id
            .and_then(|id| visible.iter().copied().find(|g| g.group_id == id))
            .or_else(|| visible.first().copied());
        if let Some(active) = active {
            let (keep, cand) = resolve_keep_and_candidate(active, guard.focused_entry_id);
            let keep_match = keep.is_some_and(|k| k.entry.path == path);
            let cand_match = cand.is_some_and(|c| c.entry.path == path);
            let large_match = guard.large_entry_id.is_some_and(|lid| {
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
            (keep_match, cand_match, large_match, ids, group_ids)
        } else {
            (false, false, false, Vec::new(), group_ids)
        }
    };

    match kind {
        ImageSlotKind::Preview => {
            if keep_match {
                window.set_keep_preview(img.clone());
            }
            if cand_match {
                window.set_candidate_preview(img);
            }
        }
        ImageSlotKind::Large => {
            if large_match {
                window.set_large_preview(img);
            }
        }
        ImageSlotKind::Thumbnail => {
            if !matching_entry_ids.is_empty() {
                let model = window.get_active_group_members();
                for row_idx in 0..model.row_count() {
                    let Some(mut row) = model.row_data(row_idx) else {
                        continue;
                    };
                    if matching_entry_ids.contains(&row.entry_id) {
                        row.thumbnail = img.clone();
                        model.set_row_data(row_idx, row);
                    }
                }
            }
            if !matching_group_ids.is_empty() {
                let gmodel = window.get_group_items();
                for row_idx in 0..gmodel.row_count() {
                    let Some(mut row) = gmodel.row_data(row_idx) else {
                        continue;
                    };
                    if matching_group_ids.contains(&row.group_id) {
                        row.thumbnail = img.clone();
                        gmodel.set_row_data(row_idx, row);
                    }
                }
            }
        }
    }
}

fn resolve_keep_and_candidate(
    group: &DuplicateGroup,
    focused_entry_id: Option<u64>,
) -> (Option<&GroupMember>, Option<&GroupMember>) {
    let keep = group
        .members
        .iter()
        .find(|m| !m.selected_for_removal)
        .or_else(|| group.members.first());
    let cand = focused_entry_id
        .and_then(|eid| group.members.iter().find(|m| m.entry.id == eid))
        .or_else(|| {
            let keep_id = keep.map(|k| k.entry.id);
            group.members.iter().find(|m| Some(m.entry.id) != keep_id)
        })
        .or(keep);
    (keep, cand)
}

fn build_comparison_meta(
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
        keep_size: SharedString::from(format_bytes(keep.entry.size_bytes)),
        keep_modified: SharedString::from(format_epoch_utc(keep.entry.modified_epoch_secs)),
        keep_hash: SharedString::from(format_hash_prefix(keep.entry.full_blake3)),
        keep_recycle: SharedString::from(recycle_label(keep.entry.recycle_support)),
        cand_entry_id: cand.entry.id as i32,
        cand_name: SharedString::from(&cand.entry.file_name),
        cand_dir: SharedString::from(cand_dir),
        cand_resolution: SharedString::from(format!("{}×{}", cand.entry.width, cand.entry.height)),
        cand_size: SharedString::from(format_bytes(cand.entry.size_bytes)),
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

pub fn format_hash_prefix(hash: Option<[u8; 32]>) -> String {
    match hash {
        Some(bytes) => bytes[..6]
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>(),
        None => "-".to_string(),
    }
}

pub fn recycle_label(support: RecycleSupport) -> &'static str {
    match support {
        RecycleSupport::Supported => "Supported",
        RecycleSupport::NetworkSharePermanent => "Unavailable (UNC)",
        RecycleSupport::RemovableOrUnsupported => "No Recycle Bin",
        RecycleSupport::Oversized => "Too large (>4 GB)",
    }
}

pub fn format_epoch_utc(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3600;
    let min = (rem % 3600) / 60;

    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{year:04}-{m:02}-{d:02} {hour:02}:{min:02}")
}

pub fn show_recycle_toast(window: &AppWindow, feedback: &RecycleFeedback) {
    window.set_toast_title(SharedString::from(&feedback.title));
    window.set_toast_detail(SharedString::from(&feedback.detail));
    window.set_toast_is_error(feedback.is_error);
    window.set_toast_visible(true);

    let weak = window.as_weak();
    let timer = slint::Timer::default();
    timer.start(
        slint::TimerMode::SingleShot,
        Duration::from_millis(3800),
        move || {
            if let Some(win) = weak.upgrade() {
                win.set_toast_visible(false);
            }
        },
    );
    TOAST_TIMER.with(|cell| {
        *cell.borrow_mut() = Some(timer);
    });
}

pub fn format_bytes(bytes: u64) -> String {
    const MB: f64 = 1024.0 * 1024.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    if bytes as f64 >= GB {
        format!("{:.2} GB", bytes as f64 / GB)
    } else {
        format!("{:.1} MB", bytes as f64 / MB)
    }
}
