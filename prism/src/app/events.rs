use crate::app::batch::{batch_scope_label, RecycleFeedback};
use crate::app::controller::AppState;
use crate::app::format::format_bytes_detailed;
use crate::app::presenter::{
    show_recycle_toast, sync_recycle_dialog_preview, sync_window_from_state, RecycleDialogTarget,
};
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
            let Some(win) = weak.upgrade() else {
                return;
            };
            let (report, label, preview_path, epoch) = {
                let Ok(mut guard) = state_ref.lock() else {
                    return;
                };
                let report = guard.preflight_audit(scope_code);
                let label = batch_scope_label(scope_code, guard.batch_selected_groups.len());
                let preview_path = guard.first_selected_path_for_scope(scope_code);
                guard.confirm_recycle_preview_path = preview_path.clone();
                (report, label, preview_path, guard.cache_epoch)
            };
            win.set_confirm_recycle_scope_label(SharedString::from(label));
            win.set_confirm_recycle_count(report.total_selected as i32);
            win.set_confirm_recycle_label(SharedString::from(format_bytes_detailed(
                report.total_bytes,
            )));
            win.set_has_last_copy_warning(!report.groups_leaving_zero_copies.is_empty());
            win.set_non_recyclable_count(report.non_recyclable_paths.len() as i32);
            sync_recycle_dialog_preview(
                &win,
                &state_ref,
                RecycleDialogTarget::Batch,
                preview_path,
                epoch,
            );
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_prepare_single_recycle_dialog(move |group_id, entry_id| {
            let Some(win) = weak.upgrade() else {
                return;
            };
            let (preview_path, epoch) = {
                let Ok(mut guard) = state_ref.lock() else {
                    return;
                };
                let path = if group_id >= 0 && entry_id >= 0 {
                    guard.find_member_path(group_id as u64, entry_id as u64)
                } else {
                    None
                };
                guard.single_recycle_preview_path = path.clone();
                (path, guard.cache_epoch)
            };
            sync_recycle_dialog_preview(
                &win,
                &state_ref,
                RecycleDialogTarget::Single,
                preview_path,
                epoch,
            );
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        window.on_confirm_recycle(move |override_last_copy, skip_unc, scope_code| {
            let feedback = state_ref.lock().ok().map(|mut g| {
                g.confirm_recycle_preview_path = None;
                g.run_recycle_cleanup(override_last_copy, skip_unc, scope_code)
            });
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
        window.on_dismiss_group(move |group_id| {
            if group_id < 0 {
                return;
            }
            let removed = state_ref
                .lock()
                .ok()
                .map(|mut g| g.dismiss_group(group_id as u64))
                .unwrap_or(false);
            if removed {
                if let Some(win) = weak.upgrade() {
                    let fb = RecycleFeedback {
                        title: "Group removed from list".to_string(),
                        detail: "Your photos remain safe on disk.".to_string(),
                        is_error: false,
                    };
                    sync_window_from_state(&win, &state_ref);
                    show_recycle_toast(&win, &fb);
                }
            }
        });
    }
}
