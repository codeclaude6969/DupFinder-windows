use crate::app::controller::{group_has_warning, AppState, FilterMode, RecycleFeedback};
use crate::app::format::{
    format_bytes, format_bytes_detailed, format_elapsed, format_epoch_utc, format_scan_pct,
};
use crate::app::image_cache::with_ui_image_cache;
pub use crate::app::preview_sync::apply_decoded_image_to_window;
use crate::app::preview_sync::{build_comparison_meta, resolve_keep_and_candidate};
use crate::domain::{DuplicateGroup, MatchKind, RecycleSupport};
use crate::{
    AppWindow, BatchSectionSummary, ComparisonMetadata, FolderItem, GroupMemberItem,
    GroupSummaryItem, ScanSettingsState,
};
use slint::{ComponentHandle, ModelRc, SharedString, VecModel};
use std::cell::RefCell;
use std::path::PathBuf;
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
    selected_count: i32,
    reclaimable_label: String,
    total_size_label: String,
    has_warning: bool,
    batch_selected: bool,
    thumb_path: Option<PathBuf>,
}

pub fn sync_progress_from_state(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let (pct, stage_label, cur_dir, scanned, found_bytes, elapsed, epoch, preview_paths) = {
        let guard = match state.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if !guard.is_scanning {
            drop(guard);
            sync_window_from_state(window, state);
            return;
        }
        (
            guard.progress.percent,
            guard.progress.stage_label.clone(),
            guard.progress.current_folder.clone(),
            guard.progress.scanned_files,
            guard.progress.found_bytes,
            guard.progress.elapsed_secs,
            guard.cache_epoch,
            guard.scan_preview_paths.clone(),
        )
    };

    window.set_screen_stage(2);
    window.set_is_scanning(true);
    window.set_scan_progress(pct);
    window.set_scan_pct_label(SharedString::from(format_scan_pct(pct)));
    window.set_elapsed_label(SharedString::from(format_elapsed(elapsed)));
    window.set_current_scan_folder(SharedString::from(&cur_dir));
    window.set_found_image_count(scanned as i32);
    window.set_found_bytes_label(SharedString::from(format_bytes_detailed(found_bytes)));
    window.set_status_message(SharedString::from(&stage_label));

    if !preview_paths.is_empty() {
        let weak = window.as_weak();
        with_ui_image_cache(|cache| {
            cache.sync_epoch(epoch);
            let rows: Vec<GroupMemberItem> = preview_paths
                .iter()
                .map(|(eid, p)| GroupMemberItem {
                    group_id: -1,
                    entry_id: *eid as i32,
                    file_name: SharedString::default(),
                    directory: SharedString::default(),
                    full_path: SharedString::from(p.display().to_string()),
                    resolution_label: SharedString::default(),
                    size_label: SharedString::default(),
                    modified_label: SharedString::default(),
                    size_tone: 0,
                    res_tone: 0,
                    selected_for_removal: false,
                    is_hardlink_sibling: false,
                    recycle_supported: true,
                    thumbnail: cache.load_or_queue_thumbnail(p, &weak, state),
                })
                .collect();
            window.set_scan_preview_items(ModelRc::from(Rc::new(VecModel::from(rows))));
        });
    }
}

pub fn sync_window_from_state(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let mut guard = match state.lock() {
        Ok(g) => g,
        Err(_) => return,
    };

    window.set_screen_stage(guard.screen_stage);
    window.set_scan_mode(guard.scan_mode);
    window.set_is_scanning(guard.is_scanning);
    window.set_has_completed_scan(guard.has_completed_scan);
    window.set_scan_progress(guard.progress.percent);
    window.set_scan_pct_label(SharedString::from(format_scan_pct(guard.progress.percent)));
    window.set_elapsed_label(SharedString::from(format_elapsed(
        guard.progress.elapsed_secs,
    )));
    window.set_current_scan_folder(SharedString::from(&guard.progress.current_folder));
    window.set_found_image_count(guard.progress.scanned_files as i32);
    window.set_found_bytes_label(SharedString::from(format_bytes_detailed(
        guard.progress.found_bytes,
    )));
    window.set_status_message(SharedString::from(&guard.progress.stage_label));

    let (exact_count, similar_count, selected_count, reclaim_bytes) = guard.summary_counts();
    let (_, tot_imgs, tot_bytes) = guard.results_totals();
    let warning_count = guard.warning_group_count();
    if warning_count == 0 && guard.filter_mode == FilterMode::Warnings {
        guard.filter_mode = FilterMode::All;
        window.set_active_filter_tab(0);
    }
    let batch_stats = guard.batch_overview();
    window.set_exact_group_count(exact_count as i32);
    window.set_similar_group_count(similar_count as i32);
    window.set_warning_group_count(warning_count as i32);
    window.set_selected_file_count(selected_count as i32);
    window.set_reclaimable_label(SharedString::from(format_bytes_detailed(reclaim_bytes)));
    window.set_total_images_count(tot_imgs as i32);
    window.set_total_images_size(SharedString::from(format_bytes_detailed(tot_bytes)));
    window.set_batch_summary(BatchSectionSummary {
        all_groups: batch_stats.all.groups as i32,
        all_selected_files: batch_stats.all.selected_files as i32,
        all_reclaimable: SharedString::from(format_bytes(batch_stats.all.reclaimable_bytes)),
        exact_groups: batch_stats.exact.groups as i32,
        exact_selected_files: batch_stats.exact.selected_files as i32,
        exact_reclaimable: SharedString::from(format_bytes(batch_stats.exact.reclaimable_bytes)),
        similar_groups: batch_stats.similar.groups as i32,
        similar_selected_files: batch_stats.similar.selected_files as i32,
        similar_reclaimable: SharedString::from(format_bytes(
            batch_stats.similar.reclaimable_bytes,
        )),
        checked_groups: batch_stats.checked.groups as i32,
        checked_selected_files: batch_stats.checked.selected_files as i32,
        checked_reclaimable: SharedString::from(format_bytes(
            batch_stats.checked.reclaimable_bytes,
        )),
    });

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

    let all_folders_sel = !guard.folders.is_empty() && guard.folders.iter().all(|f| f.enabled);
    let any_folder_sel = guard.folders.iter().any(|f| f.enabled);
    let enabled_folders: Vec<_> = guard.folders.iter().filter(|f| f.enabled).collect();
    let selected_count = enabled_folders.len() as i32;
    let file_count = enabled_folders.iter().filter(|f| f.is_file).count();
    let selected_is_file = !enabled_folders.is_empty() && file_count == enabled_folders.len();
    let first_enabled = enabled_folders.first().copied();
    let selected_label = match enabled_folders.len() {
        0 => String::new(),
        1 => first_enabled.map(|f| f.label.clone()).unwrap_or_default(),
        n if file_count == n => format!("{n} images selected"),
        n if file_count == 0 => format!("{n} folders selected"),
        n => format!("{n} items selected"),
    };
    let selected_id = first_enabled.map(|f| f.id).unwrap_or(-1);
    window.set_all_folders_selected(all_folders_sel);
    window.set_any_folder_selected(any_folder_sel);
    window.set_selected_folder_count(selected_count);
    window.set_selected_folder_label(SharedString::from(selected_label));
    window.set_selected_folder_id(selected_id);
    window.set_selected_folder_is_file(selected_is_file);
    let folder_rows: Vec<FolderItem> = guard
        .folders
        .iter()
        .map(|f| FolderItem {
            id: f.id,
            label: SharedString::from(&f.label),
            path: SharedString::from(f.path.display().to_string()),
            enabled: f.enabled,
            is_cloud: f.is_cloud,
            is_file: f.is_file,
        })
        .collect();
    window.set_folder_items(ModelRc::from(Rc::new(VecModel::from(folder_rows))));

    let (row_drafts, active_selection) = {
        let visible = guard.filtered_groups();
        let drafts: Vec<GroupRowDraft> = visible
            .iter()
            .map(|g| {
                let first = g.members.first();
                let sel_cnt = g.members.iter().filter(|m| m.selected_for_removal).count();
                let total_grp_bytes: u64 = g.members.iter().map(|m| m.entry.size_bytes).sum();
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
                    selected_count: sel_cnt as i32,
                    reclaimable_label: format_bytes_detailed(g.reclaimable_bytes),
                    total_size_label: format_bytes_detailed(total_grp_bytes),
                    has_warning: group_has_warning(g),
                    batch_selected: guard.batch_selected_groups.contains(&g.group_id),
                    thumb_path: first.map(|m| m.entry.path.clone()),
                }
            })
            .collect();
        let all_vis_batch = !drafts.is_empty() && drafts.iter().all(|d| d.batch_selected);
        window.set_all_visible_batch_selected(all_vis_batch);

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

            let min_bytes = group
                .members
                .iter()
                .map(|m| m.entry.size_bytes)
                .min()
                .unwrap_or(0);
            let max_bytes = group
                .members
                .iter()
                .map(|m| m.entry.size_bytes)
                .max()
                .unwrap_or(0);
            let min_px = group
                .members
                .iter()
                .map(|m| (m.entry.width as u64) * (m.entry.height as u64))
                .min()
                .unwrap_or(0);
            let max_px = group
                .members
                .iter()
                .map(|m| (m.entry.width as u64) * (m.entry.height as u64))
                .max()
                .unwrap_or(0);

            let member_rows: Vec<GroupMemberItem> = group
                .members
                .iter()
                .map(|m| {
                    let px = (m.entry.width as u64) * (m.entry.height as u64);
                    let size_tone = if max_bytes > min_bytes && m.entry.size_bytes == max_bytes {
                        1
                    } else if max_bytes > min_bytes && m.entry.size_bytes == min_bytes {
                        -1
                    } else {
                        0
                    };
                    let res_tone = if max_px > min_px && px == max_px {
                        1
                    } else if max_px > min_px && px == min_px {
                        -1
                    } else {
                        0
                    };
                    GroupMemberItem {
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
                        full_path: SharedString::from(m.entry.path.display().to_string()),
                        resolution_label: SharedString::from(format!(
                            "{}×{}",
                            m.entry.width, m.entry.height
                        )),
                        size_label: SharedString::from(format_bytes_detailed(m.entry.size_bytes)),
                        modified_label: SharedString::from(format_epoch_utc(
                            m.entry.modified_epoch_secs,
                        )),
                        size_tone,
                        res_tone,
                        selected_for_removal: m.selected_for_removal,
                        is_hardlink_sibling: m.is_hardlink_sibling,
                        recycle_supported: m.entry.recycle_support == RecycleSupport::Supported,
                        thumbnail: cache.load_or_queue_thumbnail(&m.entry.path, &weak, state),
                    }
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
                    selected_count: d.selected_count,
                    reclaimable_label: SharedString::from(d.reclaimable_label),
                    total_size_label: SharedString::from(d.total_size_label),
                    has_warning: d.has_warning,
                    batch_selected: d.batch_selected,
                    thumbnail,
                }
            })
            .collect();
        window.set_group_items(ModelRc::from(Rc::new(VecModel::from(model_rows))));
    });
}

pub fn load_large_pair_for_window(
    window: &AppWindow,
    state: &Arc<Mutex<AppState>>,
    group_id: u64,
    keep_entry_id: u64,
    cand_entry_id: u64,
) {
    let (keep_path, cand_path, epoch) = {
        let Ok(mut guard) = state.lock() else {
            return;
        };
        guard.large_keep_entry_id = Some(keep_entry_id);
        guard.large_cand_entry_id = Some(cand_entry_id);
        let kp = guard.find_member_path(group_id, keep_entry_id);
        let cp = guard.find_member_path(group_id, cand_entry_id);
        (kp, cp, guard.cache_epoch)
    };
    let weak = window.as_weak();
    with_ui_image_cache(|cache| {
        cache.sync_epoch(epoch);
        if let Some(kp) = keep_path.as_deref() {
            let img = cache.load_or_queue_large_preview(kp, &weak, state);
            window.set_large_keep_preview(img);
        }
        if let Some(cp) = cand_path.as_deref() {
            let img = cache.load_or_queue_large_preview(cp, &weak, state);
            window.set_large_candidate_preview(img);
        }
    });
}

pub enum RecycleDialogTarget {
    Batch,
    Single,
}

pub fn sync_recycle_dialog_preview(
    window: &AppWindow,
    state: &Arc<Mutex<AppState>>,
    target: RecycleDialogTarget,
    path: Option<PathBuf>,
    epoch: u64,
) {
    let weak = window.as_weak();
    let img = match path.as_deref() {
        Some(p) => with_ui_image_cache(|cache| {
            cache.sync_epoch(epoch);
            cache.load_or_queue_preview(p, &weak, state)
        }),
        None => slint::Image::default(),
    };
    match target {
        RecycleDialogTarget::Batch => window.set_confirm_recycle_preview(img),
        RecycleDialogTarget::Single => window.set_single_recycle_preview(img),
    }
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
