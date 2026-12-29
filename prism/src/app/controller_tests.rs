use super::controller::{AppState, FilterMode};
use crate::domain::{DuplicateGroup, GroupMember, ImageEntry, MatchKind, RecycleSupport};
use std::path::PathBuf;

fn make_entry(id: u64, name: &str, size_bytes: u64) -> ImageEntry {
    ImageEntry {
        id,
        path: PathBuf::from(format!("C:\\Photos\\{name}")),
        file_name: name.to_string(),
        size_bytes,
        modified_epoch_secs: 100,
        width: 1000,
        height: 800,
        format_label: "JPG".to_string(),
        identity: None,
        partial_hash: None,
        full_blake3: None,
        dhash: None,
        v_dhash: None,
        phash: None,
        vision: None,
        recycle_support: RecycleSupport::Supported,
    }
}

fn make_group(group_id: u64, size: u64, kind: MatchKind) -> DuplicateGroup {
    DuplicateGroup {
        group_id,
        kind,
        similarity_pct: 100,
        reclaimable_bytes: size,
        members: vec![
            GroupMember {
                entry: make_entry(group_id * 10 + 1, "a.jpg", size),
                similarity_pct: 100,
                hamming_distance: 0,
                selected_for_removal: false,
                is_hardlink_sibling: false,
            },
            GroupMember {
                entry: make_entry(group_id * 10 + 2, "b.jpg", size),
                similarity_pct: 100,
                hamming_distance: 0,
                selected_for_removal: true,
                is_hardlink_sibling: false,
            },
        ],
    }
}

#[test]
fn dismiss_group_selects_next_visible_and_preserves_cache() {
    let mut state = AppState::new();
    state.cached_entries.push(make_entry(99, "keep.jpg", 500));
    state.groups = vec![
        make_group(1, 300, MatchKind::Exact),
        make_group(2, 200, MatchKind::Exact),
        make_group(3, 100, MatchKind::Similar),
        make_group(4, 50, MatchKind::Exact),
    ];
    state.filter_mode = FilterMode::Exact;
    state.selected_group_id = Some(2);
    state.focused_entry_id = Some(22);
    state.batch_selected_groups.insert(2);

    assert!(state.dismiss_group(2));
    assert_eq!(state.selected_group_id, Some(4));
    assert_eq!(state.focused_entry_id, None);
    assert!(!state.batch_selected_groups.contains(&2));
    assert_eq!(state.cached_entries.len(), 1);
    assert!(state.dismiss_group(4));
    assert_eq!(state.selected_group_id, Some(1));
    assert!(!state.dismiss_group(999));
}
