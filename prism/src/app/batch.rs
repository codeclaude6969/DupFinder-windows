use crate::app::format::format_bytes;
use crate::domain::{AutoSelectRule, CleanupOutcome, DuplicateGroup, MatchKind, RecycleSupport};
use crate::hashing::apply_auto_select;
use crate::safety::{audit_scope_cleanup, scope_matches_group, RecycleScope};
use std::collections::HashSet;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct RecycleFeedback {
    pub title: String,
    pub detail: String,
    pub is_error: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct SectionBatchStats {
    pub groups: usize,
    pub selected_files: usize,
    pub reclaimable_bytes: u64,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct BatchOverviewStats {
    pub all: SectionBatchStats,
    pub exact: SectionBatchStats,
    pub similar: SectionBatchStats,
    pub checked: SectionBatchStats,
}

pub fn compute_batch_overview(
    groups: &[DuplicateGroup],
    checked_groups: &HashSet<u64>,
) -> BatchOverviewStats {
    let mut stats = BatchOverviewStats::default();
    for g in groups {
        let mut sel_files = 0usize;
        let mut sel_bytes = 0u64;
        for m in &g.members {
            if m.selected_for_removal {
                sel_files += 1;
                if !m.is_hardlink_sibling {
                    sel_bytes += m.entry.size_bytes;
                }
            }
        }
        stats.all.groups += 1;
        stats.all.selected_files += sel_files;
        stats.all.reclaimable_bytes += sel_bytes;

        match g.kind {
            MatchKind::Exact => {
                stats.exact.groups += 1;
                stats.exact.selected_files += sel_files;
                stats.exact.reclaimable_bytes += sel_bytes;
            }
            MatchKind::Similar => {
                stats.similar.groups += 1;
                stats.similar.selected_files += sel_files;
                stats.similar.reclaimable_bytes += sel_bytes;
            }
        }

        if checked_groups.contains(&g.group_id) {
            stats.checked.groups += 1;
            stats.checked.selected_files += sel_files;
            stats.checked.reclaimable_bytes += sel_bytes;
        }
    }
    stats
}

pub fn toggle_batch_group(
    groups: &mut [DuplicateGroup],
    checked_groups: &mut HashSet<u64>,
    group_id: u64,
) {
    if checked_groups.contains(&group_id) {
        checked_groups.remove(&group_id);
        return;
    }
    checked_groups.insert(group_id);
    ensure_group_has_removable_selection(groups, group_id);
}

pub fn set_visible_batch_groups(
    groups: &mut [DuplicateGroup],
    checked_groups: &mut HashSet<u64>,
    visible_ids: &[u64],
    select_all: bool,
) {
    if select_all {
        for &gid in visible_ids {
            checked_groups.insert(gid);
            ensure_group_has_removable_selection(groups, gid);
        }
    } else {
        for gid in visible_ids {
            checked_groups.remove(gid);
        }
    }
}

fn ensure_group_has_removable_selection(groups: &mut [DuplicateGroup], group_id: u64) {
    if let Some(group) = groups.iter_mut().find(|g| g.group_id == group_id) {
        let has_marked = group.members.iter().any(|m| m.selected_for_removal);
        if !has_marked && group.members.len() > 1 {
            apply_auto_select(
                std::slice::from_mut(group),
                AutoSelectRule::KeepHighestResolution,
            );
        }
    }
}

pub fn batch_scope_from_code<'a>(
    scope_code: i32,
    active_group_id: Option<u64>,
    checked_groups: &'a HashSet<u64>,
) -> RecycleScope<'a> {
    match scope_code {
        1 => RecycleScope::ExactOnly,
        2 => RecycleScope::SimilarOnly,
        3 => RecycleScope::GroupSet(checked_groups),
        4 => active_group_id.map_or(RecycleScope::GroupSet(checked_groups), RecycleScope::Group),
        _ => RecycleScope::All,
    }
}

pub fn batch_scope_label(scope_code: i32, checked_count: usize) -> String {
    match scope_code {
        1 => "Duplicates (Exact) only".to_string(),
        2 => "Similar photos only".to_string(),
        3 => format!("Selected groups ({checked_count})"),
        4 => "Current group only".to_string(),
        _ => "All duplicate & similar groups".to_string(),
    }
}

pub fn batch_preflight_summary(
    groups: &[DuplicateGroup],
    scope_code: i32,
    active_group_id: Option<u64>,
    checked_groups: &HashSet<u64>,
) -> crate::safety::PreFlightReport {
    let scope = batch_scope_from_code(scope_code, active_group_id, checked_groups);
    audit_scope_cleanup(groups, scope)
}

pub fn first_selected_preview_path(
    groups: &[DuplicateGroup],
    scope: RecycleScope<'_>,
) -> Option<PathBuf> {
    let mut fallback: Option<PathBuf> = None;
    for group in groups {
        if !scope_matches_group(scope, group) {
            continue;
        }
        for member in &group.members {
            if !member.selected_for_removal {
                continue;
            }
            if member.entry.recycle_support == RecycleSupport::Supported {
                return Some(member.entry.path.clone());
            }
            if fallback.is_none() {
                fallback = Some(member.entry.path.clone());
            }
        }
    }
    fallback
}

pub fn build_recycle_feedback(outcome: &CleanupOutcome) -> RecycleFeedback {
    if outcome.moved_to_recycle_bin > 0 {
        let count = outcome.moved_to_recycle_bin;
        let noun = if count == 1 { "file" } else { "files" };
        let size_str = format_bytes(outcome.reclaimed_bytes);
        let mut notes = Vec::new();
        if !outcome.blocked_permanent_delete.is_empty() {
            let blocked = outcome.blocked_permanent_delete.len();
            notes.push(format!("{blocked} blocked (no Recycle Bin)"));
        }
        if !outcome.skipped_changed.is_empty() {
            let skipped = outcome.skipped_changed.len();
            notes.push(format!("{skipped} skipped (changed)"));
        }
        let detail = if notes.is_empty() {
            "You can restore removed files from Windows Recycle Bin.".to_string()
        } else {
            let summary = notes.join(", ");
            format!("Restorable from Windows Recycle Bin · {summary}.")
        };
        RecycleFeedback {
            title: format!("Moved {count} {noun} ({size_str}) to Recycle Bin"),
            detail,
            is_error: false,
        }
    } else if !outcome.blocked_permanent_delete.is_empty() {
        RecycleFeedback {
            title: "Blocked — Recycle Bin unavailable".to_string(),
            detail: "Files on UNC or unsupported drives were left untouched.".to_string(),
            is_error: true,
        }
    } else if !outcome.skipped_changed.is_empty() {
        RecycleFeedback {
            title: "Skipped changed files".to_string(),
            detail: "Files changed on disk since the scan completed.".to_string(),
            is_error: true,
        }
    } else if let Some(err) = outcome.errors.first() {
        RecycleFeedback {
            title: "Could not move files to Recycle Bin".to_string(),
            detail: err.clone(),
            is_error: true,
        }
    } else {
        RecycleFeedback {
            title: "No files moved".to_string(),
            detail: "No eligible files were selected for removal.".to_string(),
            is_error: true,
        }
    }
}

pub fn build_single_recycle_feedback(outcome: &CleanupOutcome, file_name: &str) -> RecycleFeedback {
    if outcome.moved_to_recycle_bin > 0 {
        let size_str = format_bytes(outcome.reclaimed_bytes);
        RecycleFeedback {
            title: format!("Moved {file_name} ({size_str}) to Recycle Bin"),
            detail: "You can restore this file from Windows Recycle Bin.".to_string(),
            is_error: false,
        }
    } else if !outcome.blocked_permanent_delete.is_empty() {
        RecycleFeedback {
            title: format!("Blocked: {file_name}"),
            detail: "Path does not support Windows Recycle Bin.".to_string(),
            is_error: true,
        }
    } else if !outcome.skipped_changed.is_empty() {
        RecycleFeedback {
            title: format!("Skipped: {file_name}"),
            detail: "File changed on disk since the scan completed.".to_string(),
            is_error: true,
        }
    } else {
        let err = outcome
            .errors
            .first()
            .cloned()
            .unwrap_or_else(|| format!("Could not recycle {file_name}."));
        RecycleFeedback {
            title: format!("Could not recycle {file_name}"),
            detail: err,
            is_error: true,
        }
    }
}
