use crate::app::batch::batch_scope_label;
use crate::app::controller::AppState;
use crate::app::format::format_bytes_detailed;
use crate::app::presenter::{show_recycle_toast, sync_window_from_state};
use crate::AppWindow;
use slint::{ComponentHandle, SharedString, Weak};
use std::sync::{Arc, Mutex};

fn mutate_and_sync(
    weak: &Weak<AppWindow>,
    state: &Arc<Mutex<AppState>>,
    mutate: impl FnOnce(&mut AppState),
) {
    if let Ok(mut guard) = state.lock() {
        mutate(&mut guard);
    } else {
        return;
    }
    if let Some(win) = weak.upgrade() {
        sync_window_from_state(&win, state);
    }
}

pub fn wire_batch_and_recycle_callbacks(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_set_screen_stage(move |stage| {
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.screen_stage = stage.clamp(0, 3);
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_set_scan_mode(move |mode| {
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.scan_mode = mode.clamp(0, 1);
                if guard.scan_mode == 1 {
                    guard.config.detect_similar = true;
                } else {
                    guard.config.detect_exact = true;
                }
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_toggle_all_folders(move |enabled| {
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.set_all_folders_enabled(enabled);
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_toggle_group_batch(move |group_id| {
            if group_id < 0 {
                return;
            }
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.toggle_group_batch(group_id as u64);
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_toggle_visible_batch(move |select_all| {
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.set_visible_groups_batch(select_all);
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_clear_batch_groups(move || {
            mutate_and_sync(&weak, &state_ref, |guard| {
                guard.clear_batch_groups();
            });
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_prepare_recycle_dialog(move |scope_code| {
            if let (Ok(guard), Some(win)) = (state_ref.lock(), weak.upgrade()) {
                let report = guard.preflight_audit(scope_code);
                let label = batch_scope_label(scope_code, guard.batch_selected_groups.len());
                win.set_confirm_recycle_scope_label(SharedString::from(label));
                win.set_confirm_recycle_count(report.total_selected as i32);
                win.set_confirm_recycle_label(SharedString::from(format_bytes_detailed(
                    report.total_bytes,
                )));
                win.set_has_last_copy_warning(!report.groups_leaving_zero_copies.is_empty());
                win.set_non_recyclable_count(report.non_recyclable_paths.len() as i32);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_confirm_recycle(move |override_last_copy, skip_unc, scope_code| {
            let feedback = state_ref
                .lock()
                .ok()
                .map(|mut g| g.run_recycle_cleanup(override_last_copy, skip_unc, scope_code));
            if let (Some(win), Some(fb)) = (weak.upgrade(), feedback) {
                win.set_status_message(SharedString::from(&fb.title));
                sync_window_from_state(&win, &state_ref);
                show_recycle_toast(&win, &fb);
            }
        });
    }
}
