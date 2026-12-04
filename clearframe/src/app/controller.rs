use crate::app::shell::default_picture_folders;
use crate::domain::{
    AutoSelectRule, DuplicateGroup, ImageEntry, MatchKind, RecycleSupport, ScanConfig,
    ScanDiagnostics, ScanFolderEntry, ScanProgress,
};
use crate::hashing::{apply_auto_select, compute_reclaimable_bytes, regroup_cached_entries};
use crate::safety::{
    audit_cleanup_selection, audit_group_cleanup, execute_safe_recycle_filtered,
    execute_single_recycle, PreFlightReport,
};
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

pub use crate::app::worker::{spawn_background_regroup, spawn_background_scan};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FilterMode {
    All,
    Exact,
    Similar,
    Warnings,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SortMode {
    Reclaimable,
    Similarity,
    Copies,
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
    pub sort_mode: SortMode,
    pub search_query: String,
    pub selected_group_id: Option<u64>,
    pub focused_entry_id: Option<u64>,
    pub large_entry_id: Option<u64>,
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
            sort_mode: SortMode::Reclaimable,
            search_query: String::new(),
            selected_group_id: None,
            focused_entry_id: None,
            large_entry_id: None,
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

    pub(crate) fn sync_roots_from_folders(&mut self) {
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
        let mut list: Vec<&DuplicateGroup> = self
            .groups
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
            .collect();

        match self.sort_mode {
            SortMode::Reclaimable => {
                list.sort_by_key(|g| std::cmp::Reverse(g.reclaimable_bytes));
            }
            SortMode::Similarity => {
                list.sort_by(|a, b| {
                    b.similarity_pct
                        .cmp(&a.similarity_pct)
                        .then_with(|| b.reclaimable_bytes.cmp(&a.reclaimable_bytes))
                });
            }
            SortMode::Copies => {
                list.sort_by(|a, b| {
                    b.members
                        .len()
                        .cmp(&a.members.len())
                        .then_with(|| b.reclaimable_bytes.cmp(&a.reclaimable_bytes))
                });
            }
        }
        list
    }

    pub fn toggle_member(&mut self, group_id: u64, entry_id: u64) {
        if let Some(group) = self.groups.iter_mut().find(|g| g.group_id == group_id) {
            if let Some(member) = group.members.iter_mut().find(|m| m.entry.id == entry_id) {
                member.selected_for_removal = !member.selected_for_removal;
            }
            group.reclaimable_bytes = compute_reclaimable_bytes(&group.members);
        }
    }

    pub fn set_group_selection(&mut self, group_id: u64, select_duplicates: bool) {
        if let Some(group) = self.groups.iter_mut().find(|g| g.group_id == group_id) {
            if select_duplicates {
                apply_auto_select(
                    std::slice::from_mut(group),
                    AutoSelectRule::KeepHighestResolution,
                );
            } else {
                for m in &mut group.members {
                    m.selected_for_removal = false;
                }
                group.reclaimable_bytes = 0;
            }
        }
    }

    pub fn keep_only_member(&mut self, group_id: u64, entry_id: u64) {
        if let Some(group) = self.groups.iter_mut().find(|g| g.group_id == group_id) {
            for m in &mut group.members {
                m.selected_for_removal = m.entry.id != entry_id && !m.is_hardlink_sibling;
            }
            group.reclaimable_bytes = compute_reclaimable_bytes(&group.members);
        }
    }

    pub fn dismiss_group(&mut self, group_id: u64) {
        self.groups.retain(|g| g.group_id != group_id);
        if self.selected_group_id == Some(group_id) {
            self.selected_group_id = self.groups.first().map(|g| g.group_id);
            self.focused_entry_id = None;
        }
    }

    pub fn step_navigation(&mut self, group_delta: i32, member_delta: i32) {
        let visible_ids: Vec<u64> = self.filtered_groups().iter().map(|g| g.group_id).collect();
        if visible_ids.is_empty() {
            return;
        }
        let current_gid = self
            .selected_group_id
            .filter(|id| visible_ids.contains(id))
            .unwrap_or(visible_ids[0]);
        if group_delta != 0 {
            let pos = visible_ids
                .iter()
                .position(|&id| id == current_gid)
                .unwrap_or(0) as isize;
            let max_idx = (visible_ids.len() - 1) as isize;
            let next = (pos + group_delta as isize).clamp(0, max_idx) as usize;
            self.selected_group_id = Some(visible_ids[next]);
            self.focused_entry_id = None;
            return;
        }
        if member_delta == 0 {
            return;
        }
        if let Some(group) = self.groups.iter().find(|g| g.group_id == current_gid) {
            if group.members.is_empty() {
                return;
            }
            let pos = self
                .focused_entry_id
                .and_then(|eid| group.members.iter().position(|m| m.entry.id == eid))
                .unwrap_or(0) as isize;
            let max_idx = (group.members.len() - 1) as isize;
            let next = (pos + member_delta as isize).clamp(0, max_idx) as usize;
            self.focused_entry_id = Some(group.members[next].entry.id);
        }
    }

    pub fn find_member_path(&self, group_id: u64, entry_id: u64) -> Option<PathBuf> {
        self.groups
            .iter()
            .find(|g| g.group_id == group_id)
            .and_then(|g| g.members.iter().find(|m| m.entry.id == entry_id))
            .map(|m| m.entry.path.clone())
    }

    pub fn apply_rule(&mut self, rule: AutoSelectRule) {
        apply_auto_select(&mut self.groups, rule);
    }

    pub fn preflight_audit(&self, active_group_only: bool) -> PreFlightReport {
        let gid = active_group_only
            .then_some(self.selected_group_id)
            .flatten();
        audit_group_cleanup(&self.groups, gid)
    }

    pub fn summary_counts(&self) -> (usize, usize, usize, u64) {
        let exact = self
            .groups
            .iter()
            .filter(|g| g.kind == MatchKind::Exact)
            .count();
        let similar = self.groups.len().saturating_sub(exact);
        let report = audit_cleanup_selection(&self.groups);
        (exact, similar, report.total_selected, report.total_bytes)
    }

    pub fn run_recycle_cleanup(
        &mut self,
        override_last_copy: bool,
        skip_non_recyclable: bool,
        active_group_only: bool,
    ) -> String {
        let gid = active_group_only
            .then_some(self.selected_group_id)
            .flatten();
        let outcome = execute_safe_recycle_filtered(
            &mut self.groups,
            gid,
            override_last_copy,
            skip_non_recyclable,
        );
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
        let msg = format!(
            "Moved {} file(s) ({:.1} MB) to Recycle Bin.",
            outcome.moved_to_recycle_bin,
            outcome.reclaimed_bytes as f64 / (1024.0 * 1024.0),
        );
        self.progress.stage_label = msg.clone();
        msg
    }

    pub fn run_single_recycle(&mut self, group_id: u64, entry_id: u64) -> String {
        let file_name = self
            .groups
            .iter()
            .find(|g| g.group_id == group_id)
            .and_then(|g| g.members.iter().find(|m| m.entry.id == entry_id))
            .map(|m| m.entry.file_name.clone())
            .unwrap_or_else(|| "file".to_string());

        let outcome = execute_single_recycle(&mut self.groups, group_id, entry_id);
        let msg = if outcome.moved_to_recycle_bin > 0 {
            self.cache_epoch = self.cache_epoch.wrapping_add(1);
            if !outcome.deleted_paths.is_empty() {
                self.cached_entries
                    .retain(|e| !outcome.deleted_paths.contains(&e.path));
            }
            if self
                .selected_group_id
                .is_some_and(|id| !self.groups.iter().any(|g| g.group_id == id))
            {
                self.selected_group_id = self.groups.first().map(|g| g.group_id);
            }
            self.focused_entry_id = None;
            format!(
                "Moved {file_name} ({:.1} MB) to Recycle Bin.",
                outcome.reclaimed_bytes as f64 / (1024.0 * 1024.0),
            )
        } else if !outcome.blocked_permanent_delete.is_empty() {
            format!("Blocked: {file_name} is on a path without Recycle Bin support.")
        } else if !outcome.skipped_changed.is_empty() {
            format!("Skipped: {file_name} changed on disk since scan.")
        } else {
            outcome
                .errors
                .first()
                .cloned()
                .unwrap_or_else(|| format!("Could not recycle {file_name}."))
        };
        self.progress.stage_label = msg.clone();
        msg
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
