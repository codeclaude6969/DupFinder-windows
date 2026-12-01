use crate::domain::{
    AutoSelectRule, DuplicateGroup, ImageEntry, MatchKind, RecycleSupport, ScanConfig,
    ScanDiagnostics, ScanFolderEntry, ScanProgress,
};
use crate::fs_walker::collect_image_entries;
use crate::hashing::{
    apply_auto_select, compute_reclaimable_bytes, hash_and_group_images, regroup_cached_entries,
};
use crate::safety::{audit_cleanup_selection, execute_safe_recycle, PreFlightReport};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FilterMode {
    All,
    Exact,
    Similar,
    Warnings,
}

pub struct AppState {
    pub folders: Vec<ScanFolderEntry>,
    pub next_folder_id: i32,
    pub config: ScanConfig,
    pub cached_entries: Vec<ImageEntry>,
    pub groups: Vec<DuplicateGroup>,
    pub diagnostics: ScanDiagnostics,
    pub progress: ScanProgress,
    pub is_scanning: bool,
    pub cancel_flag: Arc<AtomicBool>,
    pub filter_mode: FilterMode,
    pub search_query: String,
    pub selected_group_id: Option<u64>,
    pub focused_entry_id: Option<u64>,
    pub cache_epoch: u64,
    pub perceptual_ready: bool,
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

impl AppState {
    pub fn new() -> Self {
        let mut folders = Vec::new();
        let mut next_id = 1;
        for path in default_picture_folders() {
            let label = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.display().to_string());
            folders.push(ScanFolderEntry {
                id: next_id,
                label,
                path,
                enabled: true,
                is_cloud: false,
            });
            next_id += 1;
        }

        let roots = folders
            .iter()
            .filter(|f| f.enabled)
            .map(|f| f.path.clone())
            .collect();

        Self {
            folders,
            next_folder_id: next_id,
            config: ScanConfig {
                roots,
                ..ScanConfig::default()
            },
            cached_entries: Vec::new(),
            groups: Vec::new(),
            diagnostics: ScanDiagnostics::default(),
            progress: ScanProgress::default(),
            is_scanning: false,
            cancel_flag: Arc::new(AtomicBool::new(false)),
            filter_mode: FilterMode::All,
            search_query: String::new(),
            selected_group_id: None,
            focused_entry_id: None,
            cache_epoch: 0,
            perceptual_ready: false,
        }
    }

    pub fn add_folder(&mut self, path: PathBuf) {
        if self.folders.iter().any(|f| f.path == path) {
            return;
        }
        let label = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| path.display().to_string());
        let is_cloud = path
            .to_string_lossy()
            .to_ascii_lowercase()
            .contains("onedrive");
        self.folders.push(ScanFolderEntry {
            id: self.next_folder_id,
            label,
            path,
            enabled: true,
            is_cloud,
        });
        self.next_folder_id += 1;
        self.sync_roots_from_folders();
    }

    pub fn toggle_folder(&mut self, folder_id: i32) {
        if let Some(f) = self.folders.iter_mut().find(|f| f.id == folder_id) {
            f.enabled = !f.enabled;
        }
        self.sync_roots_from_folders();
    }

    pub fn remove_folder(&mut self, folder_id: i32) {
        self.folders.retain(|f| f.id != folder_id);
        self.sync_roots_from_folders();
    }

    fn sync_roots_from_folders(&mut self) {
        self.config.roots = self
            .folders
            .iter()
            .filter(|f| f.enabled)
            .map(|f| f.path.clone())
            .collect();
    }

    pub fn regroup_from_cache(&mut self) {
        if self.cached_entries.is_empty() || self.is_scanning {
            return;
        }
        let no_cancel = AtomicBool::new(false);
        self.groups = regroup_cached_entries(&mut self.cached_entries, &self.config, &no_cancel);
        self.selected_group_id = self.groups.first().map(|g| g.group_id);
        self.focused_entry_id = None;
    }

    pub fn filtered_groups(&self) -> Vec<&DuplicateGroup> {
        let q = self.search_query.trim().to_ascii_lowercase();
        self.groups
            .iter()
            .filter(|g| {
                match self.filter_mode {
                    FilterMode::All => {}
                    FilterMode::Exact if g.kind != MatchKind::Exact => return false,
                    FilterMode::Similar if g.kind != MatchKind::Similar => return false,
                    FilterMode::Warnings if !group_has_warning(g) => return false,
                    _ => {}
                }
                if !q.is_empty() {
                    let matched = g.members.iter().any(|m| {
                        m.entry.file_name.to_ascii_lowercase().contains(&q)
                            || m.entry
                                .path
                                .to_string_lossy()
                                .to_ascii_lowercase()
                                .contains(&q)
                    });
                    if !matched {
                        return false;
                    }
                }
                true
            })
            .collect()
    }

    pub fn toggle_member(&mut self, group_id: u64, entry_id: u64) {
        if let Some(group) = self.groups.iter_mut().find(|g| g.group_id == group_id) {
            if let Some(member) = group.members.iter_mut().find(|m| m.entry.id == entry_id) {
                member.selected_for_removal = !member.selected_for_removal;
            }
            group.reclaimable_bytes = compute_reclaimable_bytes(&group.members);
        }
    }

    pub fn apply_rule(&mut self, rule: AutoSelectRule) {
        apply_auto_select(&mut self.groups, rule);
    }

    pub fn preflight_audit(&self) -> PreFlightReport {
        audit_cleanup_selection(&self.groups)
    }

    pub fn summary_counts(&self) -> (usize, usize, usize, u64) {
        let exact = self
            .groups
            .iter()
            .filter(|g| g.kind == MatchKind::Exact)
            .count();
        let similar = self
            .groups
            .iter()
            .filter(|g| g.kind == MatchKind::Similar)
            .count();
        let report = audit_cleanup_selection(&self.groups);
        (exact, similar, report.total_selected, report.total_bytes)
    }

    pub fn run_recycle_cleanup(
        &mut self,
        override_last_copy: bool,
        skip_non_recyclable: bool,
    ) -> String {
        let outcome =
            execute_safe_recycle(&mut self.groups, override_last_copy, skip_non_recyclable);
        self.cache_epoch = self.cache_epoch.wrapping_add(1);
        // Prune deleted paths from cached_entries in memory (zero disk stat syscalls)
        if !outcome.deleted_paths.is_empty() {
            self.cached_entries
                .retain(|e| !outcome.deleted_paths.contains(&e.path));
        }
        if self
            .selected_group_id
            .is_some_and(|id| !self.groups.iter().any(|g| g.group_id == id))
        {
            self.selected_group_id = self.groups.first().map(|g| g.group_id);
            self.focused_entry_id = None;
        }
        format!(
            "Moved {} file(s) ({:.1} MB) to Recycle Bin.",
            outcome.moved_to_recycle_bin,
            outcome.reclaimed_bytes as f64 / (1024.0 * 1024.0),
        )
    }
}

pub fn group_has_warning(group: &DuplicateGroup) -> bool {
    let all_selected =
        !group.members.is_empty() && group.members.iter().all(|m| m.selected_for_removal);
    let has_unc = group
        .members
        .iter()
        .any(|m| m.selected_for_removal && m.entry.recycle_support != RecycleSupport::Supported);
    all_selected || has_unc
}

pub fn spawn_background_scan(
    shared: Arc<Mutex<AppState>>,
    on_ui_tick: impl Fn() + Send + Sync + 'static,
) {
    let (config, cancel_flag) = {
        let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
        if guard.is_scanning {
            return;
        }
        guard.sync_roots_from_folders();
        if guard.config.roots.is_empty() {
            guard.progress.stage_label = "Add a folder to scan".to_string();
            guard.progress.percent = 0.0;
            drop(guard);
            on_ui_tick();
            return;
        }
        guard.is_scanning = true;
        guard.perceptual_ready = false;
        guard.cache_epoch = guard.cache_epoch.wrapping_add(1);
        guard.cancel_flag = Arc::new(AtomicBool::new(false));
        guard.progress = ScanProgress {
            stage_label: "Scanning folders...".to_string(),
            percent: 0.05,
            ..ScanProgress::default()
        };
        (guard.config.clone(), guard.cancel_flag.clone())
    };
    on_ui_tick();

    thread::spawn(move || {
        let mut last_emit = Instant::now();
        let walk_out = collect_image_entries(&config, &cancel_flag, |count| {
            if last_emit.elapsed() >= Duration::from_millis(80) {
                let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
                guard.progress.stage_label = format!("Found {count} images...");
                guard.progress.scanned_files = count;
                guard.progress.percent = 0.35;
                drop(guard);
                on_ui_tick();
                last_emit = Instant::now();
            }
        });

        let total_entries = walk_out.entries.len().max(1);
        let diagnostics = walk_out.diagnostics;
        let run_out =
            hash_and_group_images(walk_out.entries, &config, &cancel_flag, |stage, hashed| {
                if hashed == 0 || last_emit.elapsed() >= Duration::from_millis(80) {
                    let frac = (hashed as f32 / total_entries as f32).clamp(0.0, 1.0);
                    let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
                    guard.progress.stage_label = stage.to_string();
                    guard.progress.hashed_images = hashed;
                    guard.progress.percent = 0.40 + 0.50 * frac;
                    drop(guard);
                    on_ui_tick();
                    last_emit = Instant::now();
                }
            });

        {
            let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
            guard.progress.groups_found = run_out.groups.len();
            guard.progress.percent = 1.0;
            guard.progress.is_complete = true;
            guard.progress.stage_label = if cancel_flag.load(Ordering::Relaxed) {
                "Cancelled".to_string()
            } else if run_out.entries.is_empty() && !diagnostics.permission_or_io_errors.is_empty()
            {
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
            guard.perceptual_ready = config.detect_similar && !cancel_flag.load(Ordering::Relaxed);
            guard.is_scanning = false;
        }
        on_ui_tick();
    });
}

pub fn spawn_background_regroup(
    shared: Arc<Mutex<AppState>>,
    on_ui_tick: impl Fn() + Send + Sync + 'static,
) {
    let (mut entries, config, cancel_flag) = {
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
    on_ui_tick();

    thread::spawn(move || {
        let groups = regroup_cached_entries(&mut entries, &config, &cancel_flag);
        {
            let mut guard = shared.lock().unwrap_or_else(|e| e.into_inner());
            guard.cached_entries = entries;
            guard.selected_group_id = groups.first().map(|g| g.group_id);
            guard.focused_entry_id = groups
                .first()
                .and_then(|g| g.members.get(1).or_else(|| g.members.first()))
                .map(|m| m.entry.id);
            guard.groups = groups;
            guard.perceptual_ready = config.detect_similar && !cancel_flag.load(Ordering::Relaxed);
            guard.progress.percent = 1.0;
            guard.progress.stage_label = format!("{} groups found", guard.groups.len());
            guard.is_scanning = false;
        }
        on_ui_tick();
    });
}

fn default_picture_folders() -> Vec<PathBuf> {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let pics = PathBuf::from(profile).join("Pictures");
        if pics.exists() {
            return vec![pics];
        }
    }
    Vec::new()
}
