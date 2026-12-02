use crate::domain::{CleanupOutcome, DuplicateGroup, GroupMember, RecycleSupport};
use crate::fs_walker::read_file_identity;
use std::fs;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone)]
pub struct PreFlightReport {
    pub total_selected: usize,
    pub total_bytes: u64,
    pub groups_leaving_zero_copies: Vec<u64>,
    pub non_recyclable_paths: Vec<String>,
}

pub fn audit_cleanup_selection(groups: &[DuplicateGroup]) -> PreFlightReport {
    audit_group_cleanup(groups, None)
}

pub fn audit_group_cleanup(
    groups: &[DuplicateGroup],
    target_group_id: Option<u64>,
) -> PreFlightReport {
    let mut total_selected = 0usize;
    let mut total_bytes = 0u64;
    let mut groups_leaving_zero_copies = Vec::new();
    let mut non_recyclable_paths = Vec::new();

    for group in groups {
        if target_group_id.is_some_and(|gid| group.group_id != gid) {
            continue;
        }
        let selected_count = group
            .members
            .iter()
            .filter(|m| m.selected_for_removal)
            .count();

        if selected_count > 0 && selected_count == group.members.len() {
            groups_leaving_zero_copies.push(group.group_id);
        }

        for member in &group.members {
            if !member.selected_for_removal {
                continue;
            }
            total_selected += 1;
            if !member.is_hardlink_sibling {
                total_bytes += member.entry.size_bytes;
            }
            if member.entry.recycle_support != RecycleSupport::Supported {
                non_recyclable_paths.push(member.entry.path.display().to_string());
            }
        }
    }

    PreFlightReport {
        total_selected,
        total_bytes,
        groups_leaving_zero_copies,
        non_recyclable_paths,
    }
}

pub fn execute_safe_recycle(
    groups: &mut Vec<DuplicateGroup>,
    allow_last_copy_override: bool,
    skip_non_recyclable: bool,
) -> CleanupOutcome {
    execute_safe_recycle_filtered(groups, None, allow_last_copy_override, skip_non_recyclable)
}

pub fn execute_safe_recycle_filtered(
    groups: &mut Vec<DuplicateGroup>,
    target_group_id: Option<u64>,
    allow_last_copy_override: bool,
    skip_non_recyclable: bool,
) -> CleanupOutcome {
    let report = audit_group_cleanup(groups, target_group_id);
    let mut outcome = CleanupOutcome::default();

    if !report.groups_leaving_zero_copies.is_empty() && !allow_last_copy_override {
        outcome.errors.push(
            "Blocked: one or more groups have all members selected without explicit override."
                .to_string(),
        );
        return outcome;
    }

    for group in groups.iter_mut() {
        if target_group_id.is_some_and(|gid| group.group_id != gid) {
            continue;
        }
        let mut retained = Vec::with_capacity(group.members.len());
        for member in group.members.drain(..) {
            if !member.selected_for_removal {
                retained.push(member);
                continue;
            }

            if member.entry.recycle_support != RecycleSupport::Supported {
                let _ = skip_non_recyclable;
                outcome
                    .blocked_permanent_delete
                    .push(member.entry.path.display().to_string());
                retained.push(member);
                continue;
            }

            if !revalidate_member(&member) {
                outcome
                    .skipped_changed
                    .push(member.entry.path.display().to_string());
                retained.push(member);
                continue;
            }

            match trash::delete(&member.entry.path) {
                Ok(()) => {
                    outcome.moved_to_recycle_bin += 1;
                    if !member.is_hardlink_sibling {
                        outcome.reclaimed_bytes += member.entry.size_bytes;
                    }
                    outcome.deleted_paths.insert(member.entry.path);
                }
                Err(err) => {
                    outcome
                        .errors
                        .push(format!("{}: {err}", member.entry.path.display()));
                    retained.push(member);
                }
            }
        }
        group.members = retained;
        group.reclaimable_bytes = crate::hashing::compute_reclaimable_bytes(&group.members);
    }

    groups.retain(|g| g.members.len() > 1);
    outcome
}

pub fn execute_single_recycle(
    groups: &mut Vec<DuplicateGroup>,
    group_id: u64,
    entry_id: u64,
) -> CleanupOutcome {
    let mut outcome = CleanupOutcome::default();

    let Some(group) = groups.iter_mut().find(|g| g.group_id == group_id) else {
        outcome
            .errors
            .push("Selected group is no longer available.".to_string());
        return outcome;
    };

    let Some(idx) = group.members.iter().position(|m| m.entry.id == entry_id) else {
        outcome
            .errors
            .push("Selected image is no longer in this group.".to_string());
        return outcome;
    };

    if group.members[idx].entry.recycle_support != RecycleSupport::Supported {
        outcome
            .blocked_permanent_delete
            .push(group.members[idx].entry.path.display().to_string());
        return outcome;
    }

    if !revalidate_member(&group.members[idx]) {
        outcome
            .skipped_changed
            .push(group.members[idx].entry.path.display().to_string());
        return outcome;
    }

    let member = group.members.remove(idx);
    match trash::delete(&member.entry.path) {
        Ok(()) => {
            outcome.moved_to_recycle_bin = 1;
            if !member.is_hardlink_sibling {
                outcome.reclaimed_bytes = member.entry.size_bytes;
            }
            outcome.deleted_paths.insert(member.entry.path);
            group.reclaimable_bytes = group
                .members
                .iter()
                .filter(|m| m.selected_for_removal && !m.is_hardlink_sibling)
                .map(|m| m.entry.size_bytes)
                .sum();
        }
        Err(err) => {
            outcome
                .errors
                .push(format!("{}: {err}", member.entry.path.display()));
            group.members.insert(idx, member);
        }
    }

    groups.retain(|g| g.members.len() > 1);
    outcome
}

fn revalidate_member(member: &GroupMember) -> bool {
    let path = &member.entry.path;
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return false,
    };

    if !meta.is_file() || meta.len() != member.entry.size_bytes {
        return false;
    }

    let current_mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);

    if current_mtime != member.entry.modified_epoch_secs {
        return false;
    }

    if let Some(expected_id) = member.entry.identity {
        match read_file_identity(path) {
            Some(current_id)
                if current_id.volume_serial == expected_id.volume_serial
                    && current_id.file_index == expected_id.file_index => {}
            _ => return false,
        }
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{ImageEntry, MatchKind};
    use std::path::PathBuf;

    fn sample_member(id: u64, size: u64, selected: bool, hardlink: bool) -> GroupMember {
        GroupMember {
            entry: ImageEntry {
                id,
                path: PathBuf::from(format!(r"C:\Pictures\img_{id}.jpg")),
                file_name: format!("img_{id}.jpg"),
                size_bytes: size,
                modified_epoch_secs: 1000,
                width: 1920,
                height: 1080,
                format_label: "JPEG".to_string(),
                identity: None,
                partial_hash: None,
                full_blake3: None,
                dhash: None,
                v_dhash: None,
                phash: None,
                vision: None,
                recycle_support: RecycleSupport::Supported,
            },
            similarity_pct: 100,
            hamming_distance: 0,
            selected_for_removal: selected,
            is_hardlink_sibling: hardlink,
        }
    }

    #[test]
    fn audit_flags_zero_copy_groups_and_excludes_hardlink_bytes() {
        let groups = vec![DuplicateGroup {
            group_id: 1,
            kind: MatchKind::Exact,
            similarity_pct: 100,
            reclaimable_bytes: 500,
            members: vec![
                sample_member(1, 500, true, false),
                sample_member(2, 500, true, true),
            ],
        }];

        let report = audit_cleanup_selection(&groups);
        assert_eq!(report.total_selected, 2);
        assert_eq!(report.total_bytes, 500);
        assert_eq!(report.groups_leaving_zero_copies, vec![1]);
    }

    #[test]
    fn single_recycle_blocks_unc_network_paths() {
        let mut unc_member = sample_member(2, 1024, false, false);
        unc_member.entry.recycle_support = RecycleSupport::NetworkSharePermanent;
        let mut groups = vec![DuplicateGroup {
            group_id: 1,
            kind: MatchKind::Exact,
            similarity_pct: 100,
            reclaimable_bytes: 0,
            members: vec![sample_member(1, 1024, false, false), unc_member],
        }];

        let outcome = execute_single_recycle(&mut groups, 1, 2);
        assert_eq!(outcome.moved_to_recycle_bin, 0);
        assert_eq!(outcome.blocked_permanent_delete.len(), 1);
        assert_eq!(groups[0].members.len(), 2);
    }
}
