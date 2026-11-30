use crate::domain::{FileIdentity, ImageEntry, RecycleSupport, ScanConfig, ScanDiagnostics};
use jwalk::WalkDir;
use std::collections::{HashMap, HashSet};
use std::ffi::{OsStr, OsString};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::UNIX_EPOCH;

const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "tif", "tiff", "gif"];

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

pub fn collect_image_entries(
    config: &ScanConfig,
    cancel: &AtomicBool,
    mut on_batch: impl FnMut(usize),
) -> WalkOutput {
    let mut entries = Vec::new();
    let mut diagnostics = ScanDiagnostics::default();
    let mut seen_paths: HashSet<PathBuf> = HashSet::new();
    let mut drive_recycle_cache: HashMap<OsString, bool> = HashMap::new();
    let mut next_id: u64 = 1;

    let skipped_system = Arc::new(AtomicUsize::new(0));
    let skipped_reparse = Arc::new(AtomicUsize::new(0));
    let skipped_cloud = Arc::new(AtomicUsize::new(0));

    let clean_roots = normalize_scan_roots(&config.roots);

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

            if !dir_entry.file_type.is_file() {
                continue;
            }

            let path = dir_entry.path();
            if config.exclude_system_paths && is_protected_path(&path) {
                diagnostics.skipped_system_paths += 1;
                continue;
            }

            let meta = match fs::symlink_metadata(&path) {
                Ok(m) => m,
                Err(err) => {
                    diagnostics
                        .permission_or_io_errors
                        .push(format!("{}: {err}", path.display()));
                    continue;
                }
            };

            let attrs = windows_attributes(&meta);
            if config.skip_reparse_points && (meta.file_type().is_symlink() || attrs.is_reparse) {
                diagnostics.skipped_reparse_points += 1;
                continue;
            }

            if config.skip_cloud_placeholders && attrs.is_cloud_placeholder {
                diagnostics.skipped_cloud_placeholders += 1;
                continue;
            }

            if !meta.is_file() {
                continue;
            }

            let dedup_key = if config.skip_reparse_points {
                path.clone()
            } else {
                fs::canonicalize(&path).unwrap_or_else(|_| path.clone())
            };
            if !seen_paths.insert(dedup_key) {
                continue;
            }

            let size_bytes = meta.len();
            if config.skip_zero_byte_files && size_bytes == 0 {
                diagnostics.skipped_zero_byte += 1;
                continue;
            }

            let modified_epoch_secs = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);

            let file_name = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.display().to_string());

            let format_label = path
                .extension()
                .map(|e| e.to_string_lossy().to_ascii_uppercase())
                .unwrap_or_else(|| "IMG".to_string());

            let recycle_support =
                detect_recycle_support_cached(&path, size_bytes, &mut drive_recycle_cache);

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
                recycle_support,
            });
            next_id += 1;

            if entries.len() % 128 == 0 {
                on_batch(entries.len());
            }
        }
    }

    diagnostics.skipped_system_paths += skipped_system.load(Ordering::Relaxed);
    diagnostics.skipped_reparse_points += skipped_reparse.load(Ordering::Relaxed);
    diagnostics.skipped_cloud_placeholders += skipped_cloud.load(Ordering::Relaxed);

    on_batch(entries.len());
    WalkOutput {
        entries,
        diagnostics,
    }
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

fn detect_recycle_support_cached(
    path: &Path,
    size_bytes: u64,
    drive_cache: &mut HashMap<OsString, bool>,
) -> RecycleSupport {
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
    if is_remote_or_removable_drive_cached(path, drive_cache) {
        return RecycleSupport::RemovableOrUnsupported;
    }
    if size_bytes > 4 * 1024 * 1024 * 1024 {
        return RecycleSupport::Oversized;
    }
    RecycleSupport::Supported
}

#[cfg(windows)]
fn is_remote_or_removable_drive_cached(
    path: &Path,
    drive_cache: &mut HashMap<OsString, bool>,
) -> bool {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_REMOTE: u32 = 4;

    let Some(std::path::Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    let key = prefix.as_os_str().to_os_string();
    if let Some(&cached) = drive_cache.get(&key) {
        return cached;
    }

    let mut root = key.clone();
    root.push("\\");
    let wide: Vec<u16> = root.encode_wide().chain(Some(0)).collect();
    let kind = unsafe { GetDriveTypeW(wide.as_ptr()) };
    let unsupported = kind == DRIVE_REMOVABLE || kind == DRIVE_REMOTE;
    drive_cache.insert(key, unsupported);
    unsupported
}

#[cfg(not(windows))]
fn is_remote_or_removable_drive_cached(
    _path: &Path,
    _drive_cache: &mut HashMap<OsString, bool>,
) -> bool {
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
        let tmp = std::env::temp_dir().join("clearframe_root_norm_test");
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
}
