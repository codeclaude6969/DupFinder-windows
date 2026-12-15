use crate::app::controller::AppState;
use crate::domain::ScanProgress;
use crate::fs_walker::collect_image_entries;
use crate::hashing::{hash_and_group_images, regroup_cached_entries};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const WORKER_STACK_BYTES: usize = 8 * 1024 * 1024;

pub fn spawn_background_scan(
    shared: Arc<Mutex<AppState>>,
    on_ui_tick: impl Fn() + Send + Sync + 'static,
) {
    let notify = Arc::new(on_ui_tick);
    let (config, cancel_flag) = {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        if guard.is_scanning {
            return;
        }
        guard.sync_roots_from_folders();
        if guard.config.roots.is_empty() {
            guard.progress.stage_label = "Select at least one folder to scan".to_string();
            guard.progress.percent = 0.0;
            drop(guard);
            notify();
            return;
        }
        guard.screen_stage = 2; // Scanning screen
        guard.is_scanning = true;
        guard.perceptual_ready = false;
        guard.has_completed_scan = false;
        guard.scan_preview_paths.clear();
        guard.cache_epoch = guard.cache_epoch.wrapping_add(1);
        guard.cancel_flag = Arc::new(AtomicBool::new(false));
        let first_root = guard
            .config
            .roots
            .first()
            .map(|p| p.display().to_string())
            .unwrap_or_default();
        guard.progress = ScanProgress {
            stage_label: "Scanning folders...".to_string(),
            current_folder: first_root,
            percent: 0.02,
            ..ScanProgress::default()
        };
        (guard.config.clone(), guard.cancel_flag.clone())
    };
    notify();

    let shared_worker = Arc::clone(&shared);
    let notify_worker = Arc::clone(&notify);
    let spawn_res = thread::Builder::new()
        .name("clearframe-scan-worker".to_string())
        .stack_size(WORKER_STACK_BYTES)
        .spawn(move || {
            let outcome = catch_unwind(AssertUnwindSafe(|| {
                run_scan_job(
                    &shared_worker,
                    &config,
                    &cancel_flag,
                    notify_worker.as_ref(),
                );
            }));
            if outcome.is_err() {
                abort_scan_after_panic(&shared_worker, "Scan failed after an unexpected error");
                notify_worker();
            }
        });

    if spawn_res.is_err() {
        abort_scan_after_panic(&shared, "Could not start background scan thread");
        notify();
    }
}

pub fn spawn_background_regroup(
    shared: Arc<Mutex<AppState>>,
    on_ui_tick: impl Fn() + Send + Sync + 'static,
) {
    let notify = Arc::new(on_ui_tick);
    let (entries, config, cancel_flag) = {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        if guard.is_scanning || guard.cached_entries.is_empty() {
            return;
        }
        guard.is_scanning = true;
        guard.cancel_flag = Arc::new(AtomicBool::new(false));
        guard.progress = ScanProgress {
            stage_label: "Analyzing similar images...".to_string(),
            percent: 0.25,
            ..ScanProgress::default()
        };
        (
            std::mem::take(&mut guard.cached_entries),
            guard.config.clone(),
            guard.cancel_flag.clone(),
        )
    };
    notify();

    let shared_worker = Arc::clone(&shared);
    let notify_worker = Arc::clone(&notify);
    let spawn_res = thread::Builder::new()
        .name("clearframe-regroup-worker".to_string())
        .stack_size(WORKER_STACK_BYTES)
        .spawn(move || {
            let shared_job = Arc::clone(&shared_worker);
            let notify_job = Arc::clone(&notify_worker);
            let outcome = catch_unwind(AssertUnwindSafe(move || {
                run_regroup_job(
                    &shared_job,
                    entries,
                    &config,
                    &cancel_flag,
                    notify_job.as_ref(),
                );
            }));
            if outcome.is_err() {
                abort_scan_after_panic(&shared_worker, "Regroup failed after an error");
                notify_worker();
            }
        });

    if spawn_res.is_err() {
        abort_scan_after_panic(&shared, "Could not start background analysis thread");
        notify();
    }
}

fn run_regroup_job(
    shared: &Arc<Mutex<AppState>>,
    mut entries: Vec<crate::domain::ImageEntry>,
    config: &crate::domain::ScanConfig,
    cancel_flag: &AtomicBool,
    on_ui_tick: &(impl Fn() + Send + Sync),
) {
    let groups = regroup_cached_entries(&mut entries, config, cancel_flag);
    {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        guard.cached_entries = entries;
        guard.selected_group_id = groups.first().map(|g| g.group_id);
        guard.focused_entry_id = groups
            .first()
            .and_then(|g| g.members.get(1).or_else(|| g.members.first()))
            .map(|m| m.entry.id);
        guard.groups = groups;
        guard.batch_selected_groups.clear();
        guard.perceptual_ready = config.detect_similar && !cancel_flag.load(Ordering::Relaxed);
        guard.progress.groups_found = guard.groups.len();
        guard.progress.percent = 1.0;
        guard.progress.is_complete = true;
        guard.progress.stage_label = format!("{} groups found", guard.groups.len());
        guard.is_scanning = false;
    }
    on_ui_tick();
}

fn run_scan_job(
    shared: &Arc<Mutex<AppState>>,
    config: &crate::domain::ScanConfig,
    cancel_flag: &AtomicBool,
    on_ui_tick: &(impl Fn() + Send + Sync),
) {
    let scan_start = Instant::now();
    let mut last_emit = Instant::now();
    let walk_out = collect_image_entries(config, cancel_flag, |count, folder_path| {
        if last_emit.elapsed() >= Duration::from_millis(80) {
            let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
            let formatted = format_thousands(count);
            guard.progress.stage_label = format!("Scanning folders · {formatted} images found");
            guard.progress.current_folder = folder_path.display().to_string();
            guard.progress.scanned_files = count;
            guard.progress.elapsed_secs = scan_start.elapsed().as_secs();
            guard.progress.percent = 0.32;
            drop(guard);
            on_ui_tick();
            last_emit = Instant::now();
        }
    });

    let found_total_bytes: u64 = walk_out.entries.iter().map(|e| e.size_bytes).sum();
    let preview_sample: Vec<(u64, std::path::PathBuf)> = walk_out
        .entries
        .iter()
        .take(15)
        .map(|e| (e.id, e.path.clone()))
        .collect();
    {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        guard.progress.scanned_files = walk_out.entries.len();
        guard.progress.found_bytes = found_total_bytes;
        guard.progress.elapsed_secs = scan_start.elapsed().as_secs();
        guard.progress.percent = 0.38;
        guard.scan_preview_paths = preview_sample;
    }
    on_ui_tick();

    let diagnostics = walk_out.diagnostics;
    let mut active_stage = String::new();
    let mut stage_start = Instant::now();
    let run_out = hash_and_group_images(
        walk_out.entries,
        config,
        cancel_flag,
        |stage, done, total| {
            if stage != active_stage {
                active_stage = stage.to_string();
                stage_start = Instant::now();
            }
            if done == 0 || last_emit.elapsed() >= Duration::from_millis(80) {
                let frac = if total > 0 {
                    (done as f32 / total as f32).clamp(0.0, 1.0)
                } else {
                    0.0
                };
                let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
                guard.progress.stage_label =
                    format_hash_progress(stage, done, total, stage_start);
                guard.progress.hashed_images = done;
                guard.progress.elapsed_secs = scan_start.elapsed().as_secs();
                guard.progress.percent = 0.40 + 0.56 * frac;
                drop(guard);
                on_ui_tick();
                last_emit = Instant::now();
            }
        },
    );

    let was_cancelled = cancel_flag.load(Ordering::Relaxed);
    {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        guard.progress.groups_found = run_out.groups.len();
        guard.progress.elapsed_secs = scan_start.elapsed().as_secs();
        guard.progress.percent = if was_cancelled {
            guard.progress.percent
        } else {
            1.0
        };
        guard.progress.is_complete = !was_cancelled;
        guard.progress.stage_label = if was_cancelled {
            "Scan cancelled".to_string()
        } else if run_out.entries.is_empty() && !diagnostics.permission_or_io_errors.is_empty() {
            let err_count = diagnostics.permission_or_io_errors.len();
            format!("{err_count} folder errors")
        } else {
            format!("{} groups found", run_out.groups.len())
        };
        guard.diagnostics = diagnostics;
        guard.selected_group_id = run_out.groups.first().map(|g| g.group_id);
        guard.focused_entry_id = run_out
            .groups
            .first()
            .and_then(|g| g.members.get(1).or_else(|| g.members.first()))
            .map(|m| m.entry.id);
        guard.cached_entries = run_out.entries;
        guard.groups = run_out.groups;
        guard.batch_selected_groups.clear();
        guard.perceptual_ready = config.detect_similar && !was_cancelled;
        guard.has_completed_scan = !was_cancelled;
        guard.is_scanning = false;
        if !was_cancelled {
            guard.screen_stage = 3; // Advance cleanly to Results stage
        }
    }
    on_ui_tick();
}

fn format_hash_progress(stage: &str, done: usize, total: usize, stage_start: Instant) -> String {
    if total == 0 || done == 0 {
        return stage.to_string();
    }
    let done_str = format_thousands(done);
    let total_str = format_thousands(total);
    let elapsed = stage_start.elapsed().as_secs_f64();
    if done < total && done >= 12 && elapsed >= 0.8 {
        let rate = done as f64 / elapsed;
        if rate > 0.0 {
            let rem_secs = ((total - done) as f64 / rate).ceil().max(1.0) as u64;
            let eta = format_eta(rem_secs);
            return format!("{done_str} / {total_str} images · {eta} remaining");
        }
    }
    format!("{done_str} / {total_str} images")
}

fn format_eta(secs: u64) -> String {
    if secs >= 60 {
        format!("~{}m {}s", secs / 60, secs % 60)
    } else {
        format!("~{secs}s")
    }
}

fn format_thousands(n: usize) -> String {
    let s = n.to_string();
    let mut out = String::with_capacity(s.len() + s.len() / 3);
    for (idx, ch) in s.chars().enumerate() {
        if idx > 0 && (s.len() - idx).is_multiple_of(3) {
            out.push(',');
        }
        out.push(ch);
    }
    out
}

fn abort_scan_after_panic(shared: &Arc<Mutex<AppState>>, message: &str) {
    let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
    guard.is_scanning = false;
    guard.progress.is_complete = false;
    guard.progress.percent = 0.0;
    guard.progress.stage_label = message.to_string();
}
