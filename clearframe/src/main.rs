#![cfg_attr(all(windows, not(test)), windows_subsystem = "windows")]

mod app;
mod domain;
mod fs_walker;
mod hashing;
mod safety;

use app::controller::{
    spawn_background_regroup, spawn_background_scan, AppState, FilterMode, SortMode,
};
use app::presenter::{
    format_bytes, load_large_preview_for_window, show_recycle_toast, sync_progress_from_state,
    sync_window_from_state,
};
use app::shell::{open_path_default, open_with_dialog, reveal_path_in_explorer};
use domain::AutoSelectRule;
use slint::winit_030::winit::event::WindowEvent;
use slint::winit_030::{EventResult, WinitWindowAccessor};
use slint::{SharedString, Weak};
use std::sync::{Arc, Mutex};

slint::include_modules!();

fn with_state_and_sync(
    weak: &Weak<AppWindow>,
    state: &Arc<Mutex<AppState>>,
    mutate: impl FnOnce(&mut AppState) -> bool,
) {
    let should_sync = if let Ok(mut guard) = state.lock() {
        mutate(&mut guard)
    } else {
        false
    };
    if should_sync {
        if let Some(win) = weak.upgrade() {
            sync_window_from_state(&win, state);
        }
    }
}

fn main() -> Result<(), slint::PlatformError> {
    let _ = rayon::ThreadPoolBuilder::new()
        .stack_size(4 * 1024 * 1024)
        .build_global();

    let window = AppWindow::new()?;
    let version = env!("CARGO_PKG_VERSION");
    window.set_app_version(SharedString::from(format!("v{version}")));

    let state = Arc::new(Mutex::new(AppState::new()));
    sync_window_from_state(&window, &state);

    wire_window_controls(&window);
    wire_drag_and_drop(&window, &state);
    wire_app_callbacks(&window, &state);

    window.run()
}

fn wire_drag_and_drop(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let weak = window.as_weak();
    let state_ref = Arc::clone(state);
    window.window().on_winit_window_event(move |_win, event| {
        match event {
            WindowEvent::HoveredFile(_) => {
                if let Some(win) = weak.upgrade() {
                    win.set_is_drag_over(true);
                }
            }
            WindowEvent::HoveredFileCancelled => {
                if let Some(win) = weak.upgrade() {
                    win.set_is_drag_over(false);
                }
            }
            WindowEvent::DroppedFile(path) => {
                if let Some(win) = weak.upgrade() {
                    win.set_is_drag_over(false);
                }
                let target_dir = if path.is_dir() {
                    Some(path.clone())
                } else if path.is_file() {
                    path.parent().map(|p| p.to_path_buf())
                } else {
                    None
                };
                if let Some(dir) = target_dir {
                    with_state_and_sync(&weak, &state_ref, |guard| {
                        guard.add_folder(dir.clone());
                        let name = dir
                            .file_name()
                            .map(|n| n.to_string_lossy().into_owned())
                            .unwrap_or_else(|| dir.display().to_string());
                        guard.progress.stage_label = format!("Added {name}");
                        true
                    });
                }
            }
            WindowEvent::Resized(_) => {
                if let Some(win) = weak.upgrade() {
                    win.set_is_maximized(win.window().is_maximized());
                }
            }
            _ => {}
        }
        EventResult::Propagate
    });
}

fn wire_window_controls(window: &AppWindow) {
    let weak = window.as_weak();
    window.on_minimize_window(move || {
        if let Some(win) = weak.upgrade() {
            win.window().set_minimized(true);
        }
    });

    let weak = window.as_weak();
    window.on_toggle_maximize(move || {
        if let Some(win) = weak.upgrade() {
            let next = !win.window().is_maximized();
            win.window().set_maximized(next);
            win.set_is_maximized(next);
        }
    });

    let weak = window.as_weak();
    window.on_close_window(move || {
        if let Some(win) = weak.upgrade() {
            let _ = win.hide();
        }
        let _ = slint::quit_event_loop();
    });

    let weak = window.as_weak();
    window.on_drag_window(move || {
        if let Some(win) = weak.upgrade() {
            win.window().with_winit_window(|w| {
                let _ = w.drag_window();
            });
        }
    });
}

fn wire_app_callbacks(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_start_scan(move || {
            let has_enabled = state_ref
                .lock()
                .map(|g| g.folders.iter().any(|f| f.enabled))
                .unwrap_or(false);
            if !has_enabled {
                if let Some(win) = weak.upgrade() {
                    win.set_show_folders_dialog(true);
                }
                return;
            }
            let weak_ui = weak.clone();
            let state_inner = Arc::clone(&state_ref);
            spawn_background_scan(Arc::clone(&state_ref), move || {
                let state_tick = Arc::clone(&state_inner);
                let _ = weak_ui.upgrade_in_event_loop(move |win| {
                    sync_progress_from_state(&win, &state_tick);
                });
            });
        });
    }
    {
        let state_ref = Arc::clone(state);
        window.on_cancel_scan(move || {
            if let Ok(guard) = state_ref.lock() {
                guard
                    .cancel_flag
                    .store(true, std::sync::atomic::Ordering::Relaxed);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_add_folder(move || {
            if let Some(path) = rfd::FileDialog::new().pick_folder() {
                with_state_and_sync(&weak, &state_ref, |guard| {
                    guard.add_folder(path);
                    true
                });
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_toggle_folder(move |fid| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.toggle_folder(fid);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_remove_folder(move |fid| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.remove_folder(fid);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_settings_changed(move |s| {
            let (should_sync, need_bg_regroup) = {
                let Ok(mut guard) = state_ref.lock() else {
                    return;
                };
                let threshold_u8 = s.similarity_threshold.clamp(1, 100) as u8;
                let cluster_changed = guard.config.detect_exact != s.detect_exact
                    || guard.config.detect_similar != s.detect_similar
                    || guard.config.similarity_threshold != threshold_u8
                    || guard.config.use_offline_ai != s.use_offline_ai
                    || guard.config.dedupe_hardlinks != s.dedupe_hardlinks;

                guard.config.detect_exact = s.detect_exact;
                guard.config.detect_similar = s.detect_similar;
                guard.config.similarity_threshold = threshold_u8;
                guard.config.use_offline_ai = s.use_offline_ai;
                guard.config.skip_cloud_placeholders = s.skip_cloud_placeholders;
                guard.config.skip_reparse_points = s.skip_reparse_points;
                guard.config.dedupe_hardlinks = s.dedupe_hardlinks;
                guard.config.exclude_system_paths = s.exclude_system_paths;

                let should_recompute =
                    cluster_changed && !guard.cached_entries.is_empty() && !guard.is_scanning;
                if should_recompute && s.detect_similar && !guard.perceptual_ready {
                    (false, true)
                } else if should_recompute {
                    guard.regroup_from_cache();
                    (true, false)
                } else {
                    (false, false)
                }
            };

            if need_bg_regroup {
                let weak_ui = weak.clone();
                let state_inner = Arc::clone(&state_ref);
                spawn_background_regroup(Arc::clone(&state_ref), move || {
                    let state_tick = Arc::clone(&state_inner);
                    let _ = weak_ui.upgrade_in_event_loop(move |win| {
                        sync_progress_from_state(&win, &state_tick);
                    });
                });
            } else if should_sync {
                if let Some(win) = weak.upgrade() {
                    sync_window_from_state(&win, &state_ref);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_filter_changed(move |tab| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.filter_mode = match tab {
                    1 => FilterMode::Exact,
                    2 => FilterMode::Similar,
                    3 => FilterMode::Warnings,
                    _ => FilterMode::All,
                };
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_search_changed(move |query| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.search_query = query.to_string();
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_clear_filters(move || {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.filter_mode = FilterMode::All;
                guard.search_query.clear();
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_apply_auto_select(move |rule_index| {
            let rule = match rule_index {
                1 => AutoSelectRule::KeepOldest,
                2 => AutoSelectRule::KeepNewest,
                3 => AutoSelectRule::KeepLargestFile,
                4 => AutoSelectRule::ClearAll,
                _ => AutoSelectRule::KeepHighestResolution,
            };
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.apply_rule(rule);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_select_group(move |group_id| {
            if group_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.selected_group_id = Some(group_id as u64);
                guard.focused_entry_id = None;
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_select_candidate(move |entry_id| {
            if entry_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.focused_entry_id = Some(entry_id as u64);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_toggle_member_selection(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.toggle_member(group_id as u64, entry_id as u64);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_prepare_recycle_dialog(move |active_only| {
            if let (Ok(guard), Some(win)) = (state_ref.lock(), weak.upgrade()) {
                let report = guard.preflight_audit(active_only);
                win.set_confirm_recycle_count(report.total_selected as i32);
                win.set_confirm_recycle_label(SharedString::from(format_bytes(report.total_bytes)));
                win.set_has_last_copy_warning(!report.groups_leaving_zero_copies.is_empty());
                win.set_non_recyclable_count(report.non_recyclable_paths.len() as i32);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_confirm_recycle(move |override_last_copy, skip_unc, active_only| {
            let feedback = state_ref
                .lock()
                .ok()
                .map(|mut g| g.run_recycle_cleanup(override_last_copy, skip_unc, active_only));
            if let (Some(win), Some(fb)) = (weak.upgrade(), feedback) {
                win.set_status_message(SharedString::from(&fb.title));
                sync_window_from_state(&win, &state_ref);
                show_recycle_toast(&win, &fb);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_sort_changed(move |sort_idx| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.sort_mode = match sort_idx {
                    1 => SortMode::Similarity,
                    2 => SortMode::Copies,
                    _ => SortMode::Reclaimable,
                };
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_group_select_action(move |group_id, select_duplicates| {
            if group_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.set_group_selection(group_id as u64, select_duplicates);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_keep_only_member(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.keep_only_member(group_id as u64, entry_id as u64);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_dismiss_group(move |group_id| {
            if group_id < 0 {
                return;
            }
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.dismiss_group(group_id as u64);
                guard.progress.stage_label = "Group dismissed from review".to_string();
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_confirm_single_recycle(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            let feedback = state_ref
                .lock()
                .ok()
                .map(|mut guard| guard.run_single_recycle(group_id as u64, entry_id as u64));
            if let (Some(win), Some(fb)) = (weak.upgrade(), feedback) {
                win.set_status_message(SharedString::from(&fb.title));
                sync_window_from_state(&win, &state_ref);
                show_recycle_toast(&win, &fb);
            }
        });
    }
    {
        let state_ref = Arc::clone(state);
        window.on_reveal_in_explorer(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            let path = state_ref
                .lock()
                .ok()
                .and_then(|g| g.find_member_path(group_id as u64, entry_id as u64));
            if let Some(p) = path {
                reveal_path_in_explorer(&p);
            }
        });
    }
    {
        let state_ref = Arc::clone(state);
        window.on_open_image_file(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            let path = state_ref
                .lock()
                .ok()
                .and_then(|g| g.find_member_path(group_id as u64, entry_id as u64));
            if let Some(p) = path {
                open_path_default(&p);
            }
        });
    }
    {
        let state_ref = Arc::clone(state);
        window.on_open_with_app(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            let path = state_ref
                .lock()
                .ok()
                .and_then(|g| g.find_member_path(group_id as u64, entry_id as u64));
            if let Some(p) = path {
                open_with_dialog(&p);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_request_large_preview(move |group_id, entry_id| {
            if group_id < 0 || entry_id < 0 {
                return;
            }
            if let Some(win) = weak.upgrade() {
                load_large_preview_for_window(&win, &state_ref, group_id as u64, entry_id as u64);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_navigate_step(move |group_delta, member_delta| {
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.step_navigation(group_delta, member_delta);
                true
            });
        });
    }
}
