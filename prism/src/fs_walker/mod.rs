use crate::domain::{FileIdentity, ImageEntry, RecycleSupport, ScanConfig, ScanDiagnostics};
use jwalk::WalkDir;
use rayon::prelude::*;
use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::UNIX_EPOCH;

pub const IMAGE_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "jpe", "jfif", "png", "webp", "avif", "bmp", "tif", "tiff", "gif", "ico",
    "tga", "qoi", "pnm", "ppm", "pgm", "pbm", "pam", "hdr",
];

const PROTECTED_SEGMENTS: &[&str] = &[
    "windows",
    "program files",
    "program files (x86)",
    "$recycle.bin",
    "system volume information",
];

pub struct WalkOutput {
    pub entries: Vec<ImageEntry>,
    pub diagnostics: ScanDiagnostics,
}

/// Removes duplicate or nested roots (e.g. `C:\Pics` and `C:\Pics\Trips`) so files
/// are never scanned twice and falsely matched against themselves.
/// Strips Windows `\\?\` extended-length prefixes so local drives retain Recycle Bin support.
pub fn normalize_scan_roots(roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut canonical: Vec<PathBuf> = roots
        .iter()
        .filter_map(|p| {
            fs::canonicalize(p)
                .ok()
                .map(strip_windows_verbatim_prefix)
                .or_else(|| Some(strip_windows_verbatim_prefix(p.clone())))
        })
        .collect();
    canonical.sort_by_key(|p| p.components().count());

    let mut deduped: Vec<PathBuf> = Vec::new();
    for path in canonical {
        if !deduped.iter().any(|parent| path.starts_with(parent)) {
            deduped.push(path);
        }
    }
    deduped
}

fn strip_windows_verbatim_prefix(path: PathBuf) -> PathBuf {
    let raw = path.to_string_lossy();
    if let Some(unc_tail) = raw.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{unc_tail}"));
    }
    if let Some(local_tail) = raw.strip_prefix(r"\\?\") {
        return PathBuf::from(local_tail);
    }
    path
}

enum CandidateInspectOutcome {
    Valid {
        path: PathBuf,
        dedup_key: PathBuf,
        size_bytes: u64,
        modified_epoch_secs: u64,
    },
    SkippedSystem,
    SkippedReparse,
    SkippedCloud,
    SkippedZeroByte,
    IoError(String),
    Ignored,
}

pub fn collect_image_entries(
    config: &ScanConfig,
    cancel: &AtomicBool,
    mut on_batch: impl FnMut(usize, &Path),
) -> WalkOutput {
    let mut diagnostics = ScanDiagnostics::default();
    let skipped_system = Arc::new(AtomicUsize::new(0));
    let skipped_reparse = Arc::new(AtomicUsize::new(0));
    let skipped_cloud = Arc::new(AtomicUsize::new(0));

    let clean_roots = normalize_scan_roots(&config.roots);
    let mut candidate_paths: Vec<PathBuf> = Vec::new();

    for root in &clean_roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        if config.exclude_system_paths && is_protected_path(root) {
            diagnostics.skipped_system_paths += 1;
            continue;
        }

        match fs::symlink_metadata(root) {
            Ok(root_meta) => {
                let attrs = windows_attributes(&root_meta);
                if config.skip_reparse_points
                    && (root_meta.file_type().is_symlink() || attrs.is_reparse)
                {
                    diagnostics.skipped_reparse_points += 1;
                    continue;
                }
                if config.skip_cloud_placeholders && attrs.is_cloud_placeholder {
                    diagnostics.skipped_cloud_placeholders += 1;
                    continue;
                }
                if root_meta.is_file() {
                    if is_supported_image_path(root) {
                        candidate_paths.push(root.clone());
                    }
                    continue;
                }
            }
            Err(err) => {
                diagnostics
                    .permission_or_io_errors
                    .push(format!("{}: {err}", root.display()));
                continue;
            }
        }

        let skip_sys_flag = config.exclude_system_paths;
        let skip_rep_flag = config.skip_reparse_points;
        let skip_cloud_flag = config.skip_cloud_placeholders;
        let sys_ctr = Arc::clone(&skipped_system);
        let rep_ctr = Arc::clone(&skipped_reparse);
        let cld_ctr = Arc::clone(&skipped_cloud);

        let walker = WalkDir::new(root).follow_links(false).process_read_dir(
            move |_depth, _parent_path, _read_dir_state, children| {
                children.retain_mut(|res| {
                    let Ok(dir_entry) = res else {
                        return true;
                    };

                    if dir_entry.file_type.is_symlink() {
                        if skip_rep_flag {
                            dir_entry.read_children_path = None;
                            rep_ctr.fetch_add(1, Ordering::Relaxed);
                            return false;
                        }
                        return true;
                    }

                    if dir_entry.file_type.is_dir() {
                        if skip_sys_flag && is_protected_dir_name(&dir_entry.file_name) {
                            dir_entry.read_children_path = None;
                            sys_ctr.fetch_add(1, Ordering::Relaxed);
                            return false;
                        }
                        if skip_rep_flag || skip_cloud_flag {
                            let full_path = dir_entry.path();
                            if let Ok(meta) = fs::symlink_metadata(&full_path) {
                                let attrs = windows_attributes(&meta);
                                if skip_rep_flag && attrs.is_reparse {
                                    dir_entry.read_children_path = None;
                                    rep_ctr.fetch_add(1, Ordering::Relaxed);
                                    return false;
                                }
                                if skip_cloud_flag && attrs.is_cloud_placeholder {
                                    dir_entry.read_children_path = None;
                                    cld_ctr.fetch_add(1, Ordering::Relaxed);
                                    return false;
                                }
                            }
                        }
                        return true;
                    }

                    is_supported_image_os(&dir_entry.file_name)
                });
            },
        );

        for item in walker {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            let dir_entry = match item {
                Ok(e) => e,
                Err(err) => {
                    diagnostics.permission_or_io_errors.push(err.to_string());
                    continue;
                }
            };
            if dir_entry.file_type.is_file() {
                let p = dir_entry.path();
                if candidate_paths.len().is_multiple_of(256) {
                    on_batch(candidate_paths.len() + 1, p.parent().unwrap_or(&p));
                }
                candidate_paths.push(p);
            }
        }
    }

    let exclude_sys = config.exclude_system_paths;
    let skip_rep = config.skip_reparse_points;
    let skip_cloud = config.skip_cloud_placeholders;
    let skip_zero = config.skip_zero_byte_files;

    let outcomes: Vec<CandidateInspectOutcome> = candidate_paths
        .into_par_iter()
        .map(|path| {
            if cancel.load(Ordering::Relaxed) {
                return CandidateInspectOutcome::Ignored;
            }
            if exclude_sys && is_protected_path(&path) {
                return CandidateInspectOutcome::SkippedSystem;
            }
            let meta = match fs::symlink_metadata(&path) {
                Ok(m) => m,
                Err(err) => {
                    return CandidateInspectOutcome::IoError(format!("{}: {err}", path.display()));
                }
            };
            let attrs = windows_attributes(&meta);
            if skip_rep && (meta.file_type().is_symlink() || attrs.is_reparse) {
                return CandidateInspectOutcome::SkippedReparse;
            }
            if skip_cloud && attrs.is_cloud_placeholder {
                return CandidateInspectOutcome::SkippedCloud;
            }
            if !meta.is_file() {
                return CandidateInspectOutcome::Ignored;
            }
            let size_bytes = meta.len();
            if skip_zero && size_bytes == 0 {
                return CandidateInspectOutcome::SkippedZeroByte;
            }
            let modified_epoch_secs = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |d| d.as_secs());
            let dedup_key = if skip_rep {
                path.clone()
            } else {
                fs::canonicalize(&path).unwrap_or_else(|_| path.clone())
            };
            CandidateInspectOutcome::Valid {
                path,
                dedup_key,
                size_bytes,
                modified_epoch_secs,
            }
        })
        .collect();

    let mut entries = Vec::with_capacity(outcomes.len());
    let mut seen_paths: HashSet<String> = HashSet::with_capacity(outcomes.len());
    let mut next_id: u64 = 1;

    for outcome in outcomes {
        match outcome {
            CandidateInspectOutcome::Valid {
                path,
                dedup_key,
                size_bytes,
                modified_epoch_secs,
            } => {
                if !seen_paths.insert(crate::hashing::cache::cache_path_key(&dedup_key)) {
                    continue;
                }
                let file_name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_else(|| path.display().to_string());
                let format_label = path
                    .extension()
                    .map(|e| e.to_string_lossy().to_ascii_uppercase())
                    .unwrap_or_else(|| "IMG".to_string());
                entries.push(ImageEntry {
                    id: next_id,
                    path,
                    file_name,
                    size_bytes,
                    modified_epoch_secs,
                    width: 0,
                    height: 0,
                    format_label,
                    identity: None,
                    partial_hash: None,
                    full_blake3: None,
                    dhash: None,
                    v_dhash: None,
                    phash: None,
                    vision: None,
                    recycle_support: RecycleSupport::Supported,
                });
                next_id += 1;
            }
            CandidateInspectOutcome::SkippedSystem => diagnostics.skipped_system_paths += 1,
            CandidateInspectOutcome::SkippedReparse => diagnostics.skipped_reparse_points += 1,
            CandidateInspectOutcome::SkippedCloud => {
                diagnostics.skipped_cloud_placeholders += 1;
            }
            CandidateInspectOutcome::SkippedZeroByte => diagnostics.skipped_zero_byte += 1,
            CandidateInspectOutcome::IoError(err) => diagnostics.permission_or_io_errors.push(err),
            CandidateInspectOutcome::Ignored => {}
        }
    }

    diagnostics.skipped_system_paths += skipped_system.load(Ordering::Relaxed);
    diagnostics.skipped_reparse_points += skipped_reparse.load(Ordering::Relaxed);
    diagnostics.skipped_cloud_placeholders += skipped_cloud.load(Ordering::Relaxed);

    if let Some(last_root) = clean_roots.last() {
        on_batch(entries.len(), last_root);
    }
    WalkOutput {
        entries,
        diagnostics,
    }
}

/// Lazily populates NTFS FileIdentity, modified timestamp, and Recycle Bin support only for
/// images that matched into a duplicate or similar group.
pub fn populate_matched_entry_metadata(entry: &mut ImageEntry) {
    if entry.identity.is_none() {
        entry.identity = read_file_identity(&entry.path);
    }
    if entry.modified_epoch_secs == 0 {
        entry.modified_epoch_secs = read_modified_epoch_secs(&entry.path);
    }
    entry.recycle_support = detect_recycle_support(&entry.path, entry.size_bytes);
}

fn read_modified_epoch_secs(path: &Path) -> u64 {
    fs::symlink_metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn is_supported_image_path(path: &Path) -> bool {
    path.file_name().is_some_and(is_supported_image_os)
}

fn is_supported_image_os(file_name: &OsStr) -> bool {
    Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            IMAGE_EXTENSIONS
                .iter()
                .any(|&allowed| ext.eq_ignore_ascii_case(allowed))
        })
}

fn is_protected_dir_name(dir_name: &OsStr) -> bool {
    dir_name.to_str().is_some_and(|name| {
        PROTECTED_SEGMENTS
            .iter()
            .any(|&seg| name.eq_ignore_ascii_case(seg))
    })
}

fn is_protected_path(path: &Path) -> bool {
    path.components()
        .any(|comp| is_protected_dir_name(comp.as_os_str()))
}

pub fn detect_recycle_support(path: &Path, size_bytes: u64) -> RecycleSupport {
    let is_unc_prefix = matches!(
        path.components().next(),
        Some(std::path::Component::Prefix(p))
            if matches!(
                p.kind(),
                std::path::Prefix::UNC(_, _) | std::path::Prefix::VerbatimUNC(_, _)
            )
    );
    let raw = path.to_string_lossy();
    let looks_unc = is_unc_prefix || (raw.starts_with(r"\\") && !raw.starts_with(r"\\?\"));
    if looks_unc {
        return RecycleSupport::NetworkSharePermanent;
    }
    if is_remote_or_removable_drive(path) {
        return RecycleSupport::RemovableOrUnsupported;
    }
    if size_bytes > 4 * 1024 * 1024 * 1024 {
        return RecycleSupport::Oversized;
    }
    RecycleSupport::Supported
}

#[cfg(windows)]
fn is_remote_or_removable_drive(path: &Path) -> bool {
    use std::collections::HashMap;
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::{Mutex, OnceLock};
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_REMOTE: u32 = 4;
    static DRIVE_CACHE: OnceLock<Mutex<HashMap<OsString, bool>>> = OnceLock::new();

    let Some(std::path::Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    let key = prefix.as_os_str().to_os_string();
    let cache = DRIVE_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Some(cached) = cache.lock().ok().and_then(|g| g.get(&key).copied()) {
        return cached;
    }

    let mut root = key.clone();
    root.push("\\");
    let wide: Vec<u16> = root.encode_wide().chain(Some(0)).collect();
    let kind = unsafe { GetDriveTypeW(wide.as_ptr()) };
    let unsupported = kind == DRIVE_REMOVABLE || kind == DRIVE_REMOTE;
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, unsupported);
    }
    unsupported
}

#[cfg(not(windows))]
fn is_remote_or_removable_drive(_path: &Path) -> bool {
    false
}

struct WinAttrs {
    is_reparse: bool,
    is_cloud_placeholder: bool,
}

#[cfg(windows)]
fn windows_attributes(meta: &fs::Metadata) -> WinAttrs {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
    const FILE_ATTRIBUTE_OFFLINE: u32 = 0x1000;
    const FILE_ATTRIBUTE_RECALL_ON_OPEN: u32 = 0x0004_0000;
    const FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS: u32 = 0x0040_0000;

    let raw = meta.file_attributes();
    WinAttrs {
        is_reparse: (raw & FILE_ATTRIBUTE_REPARSE_POINT) != 0,
        is_cloud_placeholder: (raw
            & (FILE_ATTRIBUTE_OFFLINE
                | FILE_ATTRIBUTE_RECALL_ON_OPEN
                | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS))
            != 0,
    }
}

#[cfg(not(windows))]
fn windows_attributes(_meta: &fs::Metadata) -> WinAttrs {
    WinAttrs {
        is_reparse: false,
        is_cloud_placeholder: false,
    }
}

#[cfg(windows)]
pub fn read_file_identity(path: &Path) -> Option<FileIdentity> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Foundation::HANDLE;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
    };

    let file = fs::File::open(path).ok()?;
    let handle = file.as_raw_handle() as HANDLE;
    unsafe {
        let mut info: BY_HANDLE_FILE_INFORMATION = std::mem::zeroed();
        let ok = GetFileInformationByHandle(handle, &mut info);
        if ok == 0 {
            return None;
        }
        let file_index = ((info.nFileIndexHigh as u64) << 32) | (info.nFileIndexLow as u64);
        Some(FileIdentity {
            volume_serial: info.dwVolumeSerialNumber,
            file_index,
            link_count: info.nNumberOfLinks,
        })
    }
}

#[cfg(not(windows))]
pub fn read_file_identity(_path: &Path) -> Option<FileIdentity> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nested_roots_are_deduplicated() {
        let tmp = std::env::temp_dir().join("prism_root_norm_test");
        let child = tmp.join("sub");
        let _ = fs::create_dir_all(&child);
        let res = normalize_scan_roots(&[child.clone(), tmp.clone()]);
        assert_eq!(res.len(), 1);
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn verbatim_prefix_stripped_without_marking_local_as_unc() {
        let stripped = strip_windows_verbatim_prefix(PathBuf::from(r"\\?\C:\Pictures\a.jpg"));
        assert_eq!(stripped, PathBuf::from(r"C:\Pictures\a.jpg"));

        let unc = strip_windows_verbatim_prefix(PathBuf::from(r"\\?\UNC\nas\photos\a.jpg"));
        assert_eq!(unc, PathBuf::from(r"\\nas\photos\a.jpg"));
    }

    #[test]
    fn parallel_walker_collects_images_and_defers_matched_metadata() {
        let tmp = std::env::temp_dir().join("prism_parallel_walk_test");
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let valid_img = tmp.join("photo.jpg");
        let zero_img = tmp.join("empty.png");
        let text_file = tmp.join("notes.txt");
        fs::write(&valid_img, b"fake jpeg bytes").unwrap();
        fs::write(&zero_img, b"").unwrap();
        fs::write(&text_file, b"ignored").unwrap();

        let cfg = ScanConfig {
            roots: vec![tmp.clone()],
            ..ScanConfig::default()
        };
        let cancel = AtomicBool::new(false);
        let mut out = collect_image_entries(&cfg, &cancel, |_, _| {});

        assert_eq!(out.entries.len(), 1);
        assert_eq!(out.diagnostics.skipped_zero_byte, 1);
        assert!(out.entries[0].modified_epoch_secs > 0);
        assert!(out.entries[0].identity.is_none());

        populate_matched_entry_metadata(&mut out.entries[0]);
        assert_eq!(out.entries[0].recycle_support, RecycleSupport::Supported);

        let _ = fs::remove_dir_all(&tmp);
    }
}
