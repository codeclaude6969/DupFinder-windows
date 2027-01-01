pub use crate::app::batch::RecycleFeedback;
use crate::app::batch::{
    batch_preflight_summary, batch_scope_from_code, build_recycle_feedback,
    build_single_recycle_feedback, compute_batch_overview, first_selected_preview_path,
    set_visible_batch_groups, toggle_batch_group, BatchOverviewStats,
};
use crate::app::recent_folders::{load_recent_folders, normalize_path_key, save_recent_folders};
use crate::app::shell::default_drives_and_folders;
use crate::domain::{
    AutoSelectRule, DuplicateGroup, ImageEntry, MatchKind, RecycleSupport, ScanConfig,
    ScanDiagnostics, ScanFolderEntry, ScanProgress,
};
use crate::hashing::{
    apply_auto_select, compute_reclaimable_bytes, regroup_already_hashed_entries,
};
use crate::safety::{
    audit_cleanup_selection, execute_safe_recycle_scope, execute_single_recycle, PreFlightReport,
};
use std::collections::HashSet;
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
    pub screen_stage: i32, // 0: Welcome, 1: SelectFolders, 2: Scanning, 3: Results
    pub scan_mode: i32,    // 0: Duplicates, 1: Similar Photos
    pub folders: Vec<ScanFolderEntry>,
    pub next_folder_id: i32,
    pub config: ScanConfig,
    pub cached_entries: Vec<ImageEntry>,
    pub scan_preview_paths: Vec<(u64, PathBuf)>,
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
    pub large_keep_entry_id: Option<u64>,
    pub large_cand_entry_id: Option<u64>,
    pub confirm_recycle_preview_path: Option<PathBuf>,
    pub single_recycle_preview_path: Option<PathBuf>,
    pub batch_selected_groups: HashSet<u64>,
    pub cache_epoch: u64,
    pub perceptual_ready: bool,
    pub has_completed_scan: bool,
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
        if let Some(saved) = load_recent_folders() {
            for (path, enabled) in saved {
                folders.push(build_folder_entry(next_id, path, enabled));
                next_id += 1;
            }
        } else {
            for (label, path, enabled) in default_drives_and_folders() {
                folders.push(ScanFolderEntry {
                    id: next_id,
                    label,
                    path,
                    enabled,
                    is_cloud: false,
                    is_file: false,
                });
                next_id += 1;
            }
        }
        let roots = folders
            .iter()
            .filter(|f| f.enabled)
            .map(|f| f.path.clone())
            .collect();

        Self {
            screen_stage: 0,
            scan_mode: 0,
            folders,
            next_folder_id: next_id,
            config: ScanConfig {
                roots,
                ..ScanConfig::default()
            },
            cached_entries: Vec::new(),
            scan_preview_paths: Vec::new(),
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
            large_keep_entry_id: None,
            large_cand_entry_id: None,
            confirm_recycle_preview_path: None,
            single_recycle_preview_path: None,
            batch_selected_groups: HashSet::new(),
            cache_epoch: 0,
            perceptual_ready: false,
            has_completed_scan: false,
        }
    }

    pub fn add_folder(&mut self, path: PathBuf) {
        let key = normalize_path_key(&path);
        if let Some(pos) = self
            .folders
            .iter()
            .position(|f| normalize_path_key(&f.path) == key)
        {
            let mut existing = self.folders.remove(pos);
            existing.enabled = true;
            self.folders.insert(0, existing);
            self.sync_roots_from_folders();
            let _ = save_recent_folders(&self.folders);
            return;
        }
        let entry = build_folder_entry(self.next_folder_id, path, true);
        self.folders.insert(0, entry);
        self.next_folder_id += 1;
        self.sync_roots_from_folders();
        let _ = save_recent_folders(&self.folders);
    }

    pub fn toggle_folder(&mut self, folder_id: i32) {
        if let Some(f) = self.folders.iter_mut().find(|f| f.id == folder_id) {
            f.enabled = !f.enabled;
        }
        self.sync_roots_from_folders();
        let _ = save_recent_folders(&self.folders);
    }

    pub fn set_all_folders_enabled(&mut self, enabled: bool) {
        for f in &mut self.folders {
            f.enabled = enabled;
        }
        self.sync_roots_from_folders();
        let _ = save_recent_folders(&self.folders);
    }

    pub fn remove_folder(&mut self, folder_id: i32) {
        self.folders.retain(|f| f.id != folder_id);
        self.sync_roots_from_folders();
        let _ = save_recent_folders(&self.folders);
    }

    pub fn clear_folders(&mut self) {
        self.folders.clear();
        self.sync_roots_from_folders();
        let _ = save_recent_folders(&self.folders);
    }

    pub fn persist_folders(&self) {
        let _ = save_recent_folders(&self.folders);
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
        self.groups =
            regroup_already_hashed_entries(&mut self.cached_entries, &self.config, &no_cancel);
        self.batch_selected_groups.clear();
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

    pub fn dismiss_group(&mut self, group_id: u64) -> bool {
        let visible_ids: Vec<u64> = self.filtered_groups().iter().map(|g| g.group_id).collect();
        let prev_pos = visible_ids.iter().position(|&id| id == group_id);
        let prev_len = self.groups.len();
        self.groups.retain(|g| g.group_id != group_id);
        if self.groups.len() == prev_len {
            return false;
        }
        self.batch_selected_groups.remove(&group_id);
        if self.selected_group_id == Some(group_id) {
            let remaining: Vec<u64> = visible_ids
                .into_iter()
                .filter(|&id| id != group_id)
                .collect();
            self.selected_group_id = match (prev_pos, remaining.is_empty()) {
                (Some(pos), false) => Some(remaining[pos.min(remaining.len() - 1)]),
                (_, false) => Some(remaining[0]),
                (_, true) => None,
            };
            self.focused_entry_id = None;
        }
        true
    }

    pub fn toggle_group_batch(&mut self, group_id: u64) {
        toggle_batch_group(&mut self.groups, &mut self.batch_selected_groups, group_id);
    }

    pub fn set_visible_groups_batch(&mut self, select_all: bool) {
        let visible_ids: Vec<u64> = self.filtered_groups().iter().map(|g| g.group_id).collect();
        set_visible_batch_groups(
            &mut self.groups,
            &mut self.batch_selected_groups,
            &visible_ids,
            select_all,
        );
    }

    pub fn clear_batch_groups(&mut self) {
        self.batch_selected_groups.clear();
    }

    pub fn batch_overview(&self) -> BatchOverviewStats {
        compute_batch_overview(&self.groups, &self.batch_selected_groups)
    }

    pub fn results_totals(&self) -> (usize, usize, u64) {
        let mut images = 0usize;
        let mut bytes = 0u64;
        for g in &self.groups {
            images += g.members.len();
            bytes += g.members.iter().map(|m| m.entry.size_bytes).sum::<u64>();
        }
        (self.groups.len(), images, bytes)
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
        self.selected_group_id = Some(current_gid);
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

    pub fn preflight_audit(&self, scope_code: i32) -> PreFlightReport {
        batch_preflight_summary(
            &self.groups,
            scope_code,
            self.selected_group_id,
            &self.batch_selected_groups,
        )
    }

    pub fn first_selected_path_for_scope(&self, scope_code: i32) -> Option<PathBuf> {
        let scope = batch_scope_from_code(
            scope_code,
            self.selected_group_id,
            &self.batch_selected_groups,
        );
        first_selected_preview_path(&self.groups, scope)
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

    pub fn warning_group_count(&self) -> usize {
        self.groups.iter().filter(|g| group_has_warning(g)).count()
    }

    pub fn run_recycle_cleanup(
        &mut self,
        override_last_copy: bool,
        skip_non_recyclable: bool,
        scope_code: i32,
    ) -> RecycleFeedback {
        let outcome = {
            let scope = batch_scope_from_code(
                scope_code,
                self.selected_group_id,
                &self.batch_selected_groups,
            );
            execute_safe_recycle_scope(
                &mut self.groups,
                scope,
                override_last_copy,
                skip_non_recyclable,
            )
        };
        self.cache_epoch = self.cache_epoch.wrapping_add(1);
        self.batch_selected_groups
            .retain(|id| self.groups.iter().any(|g| g.group_id == *id));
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
        let feedback = build_recycle_feedback(&outcome);
        self.progress.stage_label = feedback.title.clone();
        feedback
    }

    pub fn run_single_recycle(&mut self, group_id: u64, entry_id: u64) -> RecycleFeedback {
        let file_name = self
            .groups
            .iter()
            .find(|g| g.group_id == group_id)
            .and_then(|g| g.members.iter().find(|m| m.entry.id == entry_id))
            .map(|m| m.entry.file_name.clone())
            .unwrap_or_else(|| "file".to_string());
        let outcome = execute_single_recycle(&mut self.groups, group_id, entry_id);
        let feedback = build_single_recycle_feedback(&outcome, &file_name);
        if outcome.moved_to_recycle_bin > 0 {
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
            self.batch_selected_groups
                .retain(|id| self.groups.iter().any(|g| g.group_id == *id));
            self.focused_entry_id = None;
        }
        self.progress.stage_label = feedback.title.clone();
        feedback
    }
}

fn build_folder_entry(id: i32, path: PathBuf, enabled: bool) -> ScanFolderEntry {
    let label = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| path.display().to_string());
    let is_cloud = path
        .to_string_lossy()
        .to_ascii_lowercase()
        .contains("onedrive");
    let is_file = path.is_file();
    ScanFolderEntry {
        id,
        label,
        path,
        enabled,
        is_cloud,
        is_file,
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
