mod app;
mod domain;
mod fs_walker;
mod hashing;
mod safety;

use app::controller::{group_has_warning, spawn_background_scan, AppState, FilterMode};
use domain::{AutoSelectRule, GroupMember, MatchKind, RecycleSupport};
use slint::{Image, ModelRc, SharedString, VecModel};
use std::path::Path;
use std::rc::Rc;
use std::sync::{Arc, Mutex};

slint::include_modules!();

fn main() -> Result<(), slint::PlatformError> {
    let window = AppWindow::new()?;
    let version = env!("CARGO_PKG_VERSION");
    window.set_app_version(SharedString::from(format!("v{version}")));

    let state = Arc::new(Mutex::new(AppState::new()));
    sync_window_from_state(&window, &state);

    // Start & Cancel Scan
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_start_scan(move || {
            let weak_ui = weak.clone();
            let state_inner = Arc::clone(&state_ref);
            spawn_background_scan(Arc::clone(&state_ref), move || {
                let state_tick = Arc::clone(&state_inner);
                let _ = weak_ui.upgrade_in_event_loop(move |win| {
                    sync_window_from_state(&win, &state_tick);
                });
            });
        });
    }
    {
        let state_ref = Arc::clone(&state);
        window.on_cancel_scan(move || {
            if let Ok(guard) = state_ref.lock() {
                guard
                    .cancel_flag
                    .store(true, std::sync::atomic::Ordering::Relaxed);
            }
        });
    }

    // Folder Management (rfd native picker)
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_add_folder(move || {
            if let Some(path) = rfd::FileDialog::new().pick_folder() {
                if let Ok(mut guard) = state_ref.lock() {
                    guard.add_folder(path);
                }
                if let Some(win) = weak.upgrade() {
                    sync_window_from_state(&win, &state_ref);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_toggle_folder(move |fid| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.toggle_folder(fid);
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_remove_folder(move |fid| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.remove_folder(fid);
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }

    // Config & Similarity Threshold (triggers instant cached re-grouping!)
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_config_changed(
            move |exact, similar, threshold, skip_cloud, skip_reparse, dedupe_hl, exclude_sys| {
                let mut should_regroup = false;
                if let Ok(mut guard) = state_ref.lock() {
                    let threshold_u8 = threshold.clamp(75, 99) as u8;
                    let cluster_changed = guard.config.detect_exact != exact
                        || guard.config.detect_similar != similar
                        || guard.config.similarity_threshold != threshold_u8
                        || guard.config.dedupe_hardlinks != dedupe_hl;

                    guard.config.detect_exact = exact;
                    guard.config.detect_similar = similar;
                    guard.config.similarity_threshold = threshold_u8;
                    guard.config.skip_cloud_placeholders = skip_cloud;
                    guard.config.skip_reparse_points = skip_reparse;
                    guard.config.dedupe_hardlinks = dedupe_hl;
                    guard.config.exclude_system_paths = exclude_sys;

                    if cluster_changed && !guard.cached_entries.is_empty() && !guard.is_scanning {
                        guard.regroup_from_cache();
                        should_regroup = true;
                    }
                }
                if should_regroup {
                    if let Some(win) = weak.upgrade() {
                        sync_window_from_state(&win, &state_ref);
                    }
                }
            },
        );
    }

    // Filtering, Search & Auto-Select
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_filter_changed(move |tab| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.filter_mode = match tab {
                    1 => FilterMode::Exact,
                    2 => FilterMode::Similar,
                    3 => FilterMode::Warnings,
                    _ => FilterMode::All,
                };
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_search_changed(move |query| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.search_query = query.to_string();
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_apply_auto_select(move |rule_index| {
            let rule = match rule_index {
                1 => AutoSelectRule::KeepOldest,
                2 => AutoSelectRule::KeepNewest,
                3 => AutoSelectRule::KeepLargestFile,
                4 => AutoSelectRule::ClearAll,
                _ => AutoSelectRule::KeepHighestResolution,
            };
            if let Ok(mut guard) = state_ref.lock() {
                guard.apply_rule(rule);
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }

    // Group & Candidate Selection + Member Toggle
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_select_group(move |group_id| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.selected_group_id = Some(group_id as u64);
                guard.focused_entry_id = None;
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_select_candidate(move |entry_id| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.focused_entry_id = Some(entry_id as u64);
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_toggle_member_selection(move |group_id, entry_id| {
            if let Ok(mut guard) = state_ref.lock() {
                guard.toggle_member(group_id as u64, entry_id as u64);
            }
            if let Some(win) = weak.upgrade() {
                sync_window_from_state(&win, &state_ref);
            }
        });
    }

    // Pre-Flight Recycle Dialog & Execution
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_prepare_recycle_dialog(move || {
            if let (Ok(guard), Some(win)) = (state_ref.lock(), weak.upgrade()) {
                let report = guard.preflight_audit();
                win.set_has_last_copy_warning(!report.groups_leaving_zero_copies.is_empty());
                win.set_non_recyclable_count(report.non_recyclable_paths.len() as i32);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(&state);
        window.on_confirm_recycle(move |override_last_copy, skip_unc| {
            let summary = if let Ok(mut guard) = state_ref.lock() {
                guard.run_recycle_cleanup(override_last_copy, skip_unc)
            } else {
                String::new()
            };
            if let Some(win) = weak.upgrade() {
                win.set_status_message(SharedString::from(summary));
                sync_window_from_state(&win, &state_ref);
            }
        });
    }

    window.run()
}

fn sync_window_from_state(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let guard = match state.lock() {
        Ok(g) => g,
        Err(_) => return,
    };

    window.set_is_scanning(guard.is_scanning);
    window.set_scan_progress(guard.progress.percent);
    window.set_status_message(SharedString::from(&guard.progress.stage_label));

    let diag = &guard.diagnostics;
    let diag_str = if diag.skipped_cloud_placeholders > 0 || diag.skipped_reparse_points > 0 {
        format!(
            "{} cloud · {} reparse skipped",
            diag.skipped_cloud_placeholders, diag.skipped_reparse_points
        )
    } else {
        String::new()
    };
    window.set_diagnostics_label(SharedString::from(diag_str));

    let (exact_count, similar_count, selected_count, reclaim_bytes) = guard.summary_counts();
    window.set_exact_group_count(exact_count as i32);
    window.set_similar_group_count(similar_count as i32);
    window.set_selected_file_count(selected_count as i32);
    window.set_reclaimable_label(SharedString::from(format_bytes(reclaim_bytes)));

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

    let visible = guard.filtered_groups();
    let model_rows: Vec<GroupSummaryItem> = visible
        .iter()
        .map(|g| {
            let primary_name = g
                .members
                .first()
                .map(|m| m.entry.file_name.clone())
                .unwrap_or_default();
            GroupSummaryItem {
                group_id: g.group_id as i32,
                title: SharedString::from(primary_name),
                kind_label: SharedString::from(match g.kind {
                    MatchKind::Exact => "Exact BLAKE3",
                    MatchKind::Similar => "Similar pHash+dHash",
                }),
                similarity_pct: g.similarity_pct as i32,
                member_count: g.members.len() as i32,
                reclaimable_label: SharedString::from(format_bytes(g.reclaimable_bytes)),
                has_warning: group_has_warning(g),
            }
        })
        .collect();
    window.set_group_items(ModelRc::from(Rc::new(VecModel::from(model_rows))));

    let active_group = guard
        .selected_group_id
        .and_then(|id| visible.iter().copied().find(|g| g.group_id == id))
        .or_else(|| visible.first().copied());

    if let Some((idx, group)) = active_group.and_then(|ag| {
        visible
            .iter()
            .position(|g| g.group_id == ag.group_id)
            .map(|i| (i, ag))
    }) {
        window.set_active_group_index(idx as i32);
        let group_title = group
            .members
            .first()
            .map(|m| m.entry.file_name.as_str())
            .unwrap_or("");
        window.set_active_group_title(SharedString::from(group_title));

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
                modified_label: SharedString::from(format_epoch_utc(m.entry.modified_epoch_secs)),
                selected_for_removal: m.selected_for_removal,
                is_hardlink_sibling: m.is_hardlink_sibling,
                recycle_supported: m.entry.recycle_support == RecycleSupport::Supported,
                thumbnail: load_slint_image(&m.entry.path),
            })
            .collect();
        window.set_active_group_members(ModelRc::from(Rc::new(VecModel::from(member_rows))));

        let keep = group
            .members
            .iter()
            .find(|m| !m.selected_for_removal)
            .or_else(|| group.members.first());
        let cand = guard
            .focused_entry_id
            .and_then(|eid| group.members.iter().find(|m| m.entry.id == eid))
            .or_else(|| {
                let keep_id = keep.map(|k| k.entry.id);
                group.members.iter().find(|m| Some(m.entry.id) != keep_id)
            })
            .or(keep);

        if let (Some(k), Some(c)) = (keep, cand) {
            window.set_focused_entry_id(c.entry.id as i32);
            window.set_keep_preview(load_slint_image(&k.entry.path));
            window.set_candidate_preview(load_slint_image(&c.entry.path));
            window.set_comparison_meta(build_comparison_meta(k, c));
        }
    } else {
        window.set_active_group_index(-1);
        window.set_active_group_members(ModelRc::from(Rc::new(VecModel::<GroupMemberItem>::default())));
    }
}

fn build_comparison_meta(keep: &GroupMember, cand: &GroupMember) -> ComparisonMetadata {
    ComparisonMetadata {
        keep_name: SharedString::from(&keep.entry.file_name),
        keep_resolution: SharedString::from(format!("{}×{}", keep.entry.width, keep.entry.height)),
        keep_size: SharedString::from(format_bytes(keep.entry.size_bytes)),
        keep_modified: SharedString::from(format_epoch_utc(keep.entry.modified_epoch_secs)),
        keep_hash: SharedString::from(format_hash_prefix(keep.entry.full_blake3)),
        keep_recycle: SharedString::from(recycle_label(keep.entry.recycle_support)),
        cand_name: SharedString::from(&cand.entry.file_name),
        cand_resolution: SharedString::from(format!("{}×{}", cand.entry.width, cand.entry.height)),
        cand_size: SharedString::from(format_bytes(cand.entry.size_bytes)),
        cand_modified: SharedString::from(format_epoch_utc(cand.entry.modified_epoch_secs)),
        cand_hash: SharedString::from(format_hash_prefix(cand.entry.full_blake3)),
        cand_similarity: SharedString::from(format!(
            "{}% ({}/64 bits)",
            cand.similarity_pct, cand.hamming_distance
        )),
        cand_recycle: SharedString::from(recycle_label(cand.entry.recycle_support)),
    }
}

fn load_slint_image(path: &Path) -> Image {
    Image::load_from_path(path).unwrap_or_default()
}

fn format_hash_prefix(hash: Option<[u8; 32]>) -> String {
    match hash {
        Some(bytes) => bytes[..6]
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>(),
        None => "Perceptual only".to_string(),
    }
}

fn recycle_label(support: RecycleSupport) -> &'static str {
    match support {
        RecycleSupport::Supported => "Supported",
        RecycleSupport::NetworkSharePermanent => "Unavailable (UNC)",
        RecycleSupport::RemovableOrUnsupported => "Removable (No Bin)",
        RecycleSupport::Oversized => "Oversized (>4 GB)",
    }
}

fn format_epoch_utc(secs: u64) -> String {
    // Civil date conversion from Unix epoch seconds (Howard Hinnant algorithm)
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

fn format_bytes(bytes: u64) -> String {
    const MB: f64 = 1024.0 * 1024.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    if bytes as f64 >= GB {
        format!("{:.2} GB", bytes as f64 / GB)
    } else {
        format!("{:.1} MB", bytes as f64 / MB)
    }
}
