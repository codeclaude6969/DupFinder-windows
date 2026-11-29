#![cfg_attr(all(windows, not(test)), windows_subsystem = "windows")]

mod app;
mod domain;
mod fs_walker;
mod hashing;
mod safety;

use app::controller::{spawn_background_scan, AppState, FilterMode};
use app::presenter::sync_window_from_state;
use domain::AutoSelectRule;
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
    let window = AppWindow::new()?;
    let version = env!("CARGO_PKG_VERSION");
    window.set_app_version(SharedString::from(format!("v{version}")));

    let state = Arc::new(Mutex::new(AppState::new()));
    sync_window_from_state(&window, &state);

    wire_window_controls(&window);
    wire_app_callbacks(&window, &state);

    window.run()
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
    window.on_drag_window_by(move |dx_logical, dy_logical| {
        if let Some(win) = weak.upgrade() {
            let w = win.window();
            if w.is_maximized() {
                return;
            }
            let scale = w.scale_factor();
            let pos = w.position();
            let nx = pos.x + (dx_logical * scale).round() as i32;
            let ny = pos.y + (dy_logical * scale).round() as i32;
            w.set_position(slint::PhysicalPosition::new(nx, ny));
        }
    });
}

fn wire_app_callbacks(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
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
            with_state_and_sync(&weak, &state_ref, |guard| {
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

                if cluster_changed && !guard.cached_entries.is_empty() && !guard.is_scanning {
                    guard.regroup_from_cache();
                    true
                } else {
                    false
                }
            });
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
            with_state_and_sync(&weak, &state_ref, |guard| {
                guard.toggle_member(group_id as u64, entry_id as u64);
                true
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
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
        let state_ref = Arc::clone(state);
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
}
