use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::SystemTime;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct FileIdentity {
    pub volume_serial: u32,
    pub file_index: u64,
    pub link_count: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MatchKind {
    Exact,
    Similar,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AutoSelectRule {
    KeepHighestResolution,
    KeepOldest,
    KeepNewest,
    KeepLargestFile,
    KeepShortestPath,
    ClearAll,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RecycleSupport {
    Supported,
    NetworkSharePermanent,
    RemovableOrUnsupported,
    Oversized,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanFolderEntry {
    pub id: i32,
    pub label: String,
    pub path: PathBuf,
    pub enabled: bool,
    pub is_cloud: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct VisionDescriptor {
    pub luma_structure: [i8; 16],
    pub spatial_chroma: [i8; 32],
    pub color_palette: [i8; 16],
    pub edge_structure: [i8; 32],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanConfig {
    pub roots: Vec<PathBuf>,
    pub detect_exact: bool,
    pub detect_similar: bool,
    /// Similarity percentage threshold in range 1..=100
    pub similarity_threshold: u8,
    pub use_offline_ai: bool,
    pub skip_cloud_placeholders: bool,
    pub skip_reparse_points: bool,
    pub dedupe_hardlinks: bool,
    pub exclude_system_paths: bool,
    pub skip_zero_byte_files: bool,
    pub byte_verify_exact: bool,
}

impl Default for ScanConfig {
    fn default() -> Self {
        Self {
            roots: Vec::new(),
            detect_exact: true,
            detect_similar: true,
            similarity_threshold: 88,
            use_offline_ai: true,
            skip_cloud_placeholders: true,
            skip_reparse_points: true,
            dedupe_hardlinks: true,
            exclude_system_paths: true,
            skip_zero_byte_files: true,
            byte_verify_exact: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImageEntry {
    pub id: u64,
    pub path: PathBuf,
    pub file_name: String,
    pub size_bytes: u64,
    pub modified_epoch_secs: u64,
    pub width: u32,
    pub height: u32,
    pub format_label: String,
    pub identity: Option<FileIdentity>,
    pub partial_hash: Option<[u8; 32]>,
    pub full_blake3: Option<[u8; 32]>,
    pub dhash: Option<u64>,
    pub v_dhash: Option<u64>,
    pub phash: Option<u64>,
    pub vision: Option<VisionDescriptor>,
    pub recycle_support: RecycleSupport,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupMember {
    pub entry: ImageEntry,
    pub similarity_pct: u8,
    pub hamming_distance: u8,
    pub selected_for_removal: bool,
    pub is_hardlink_sibling: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroup {
    pub group_id: u64,
    pub kind: MatchKind,
    pub similarity_pct: u8,
    pub reclaimable_bytes: u64,
    pub members: Vec<GroupMember>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ScanDiagnostics {
    pub skipped_cloud_placeholders: usize,
    pub skipped_reparse_points: usize,
    pub skipped_system_paths: usize,
    pub skipped_zero_byte: usize,
    pub permission_or_io_errors: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct ScanProgress {
    pub stage_label: String,
    pub scanned_files: usize,
    pub hashed_images: usize,
    pub groups_found: usize,
    pub percent: f32,
    pub is_complete: bool,
}

#[derive(Debug, Clone)]
pub struct CleanupCandidate {
    pub group_id: u64,
    pub entry_id: u64,
    pub path: PathBuf,
    pub expected_size: u64,
    pub expected_modified: SystemTime,
    pub expected_identity: Option<FileIdentity>,
    pub recycle_support: RecycleSupport,
}

#[derive(Debug, Clone, Default)]
pub struct CleanupOutcome {
    pub moved_to_recycle_bin: usize,
    pub reclaimed_bytes: u64,
    pub skipped_changed: Vec<String>,
    pub blocked_permanent_delete: Vec<String>,
    pub errors: Vec<String>,
}
