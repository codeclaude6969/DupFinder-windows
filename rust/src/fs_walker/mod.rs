use crate::domain::{FileIdentity, ImageEntry, RecycleSupport, ScanConfig, ScanDiagnostics};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::UNIX_EPOCH;
use walkdir::WalkDir;

const IMAGE_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "bmp", "tif", "tiff", "gif",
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
pub fn normalize_scan_roots(roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut canonical: Vec<PathBuf> = roots
        .iter()
        .filter_map(|p| fs::canonicalize(p).ok().or_else(|| Some(p.clone())))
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

pub fn collect_image_entries(
    config: &ScanConfig,
    cancel: &AtomicBool,
    mut on_batch: impl FnMut(usize),
) -> WalkOutput {
    let mut entries = Vec::new();
    let mut diagnostics = ScanDiagnostics::default();
    let mut seen_paths: HashSet<PathBuf> = HashSet::new();
    let mut next_id: u64 = 1;

    let clean_roots = normalize_scan_roots(&config.roots);

    for root in &clean_roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let walker = WalkDir::new(root).follow_links(false).into_iter();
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

            let path = dir_entry.path();
            if config.exclude_system_paths && is_protected_path(path) {
                diagnostics.skipped_system_paths += 1;
                continue;
            }

            let meta = match fs::symlink_metadata(path) {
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

            if !meta.is_file() || !is_supported_image(path) {
                continue;
            }

            let canonical_path = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
            if !seen_paths.insert(canonical_path) {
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

            let identity = read_file_identity(path);
            let recycle_support = detect_recycle_support(path, size_bytes);

            entries.push(ImageEntry {
                id: next_id,
                path: PathBuf::from(path),
                file_name,
                size_bytes,
                modified_epoch_secs,
                width: 0,
                height: 0,
                format_label,
                identity,
                partial_hash: None,
                full_blake3: None,
                dhash: None,
                phash: None,
                recycle_support,
            });
            next_id += 1;

            if entries.len() % 64 == 0 {
                on_batch(entries.len());
            }
        }
    }

    on_batch(entries.len());
    WalkOutput {
        entries,
        diagnostics,
    }
}

fn is_supported_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| {
            let lower = ext.to_ascii_lowercase();
            IMAGE_EXTENSIONS.contains(&lower.as_str())
        })
        .unwrap_or(false)
}

fn is_protected_path(path: &Path) -> bool {
    path.components().any(|comp| {
        let s = comp.as_os_str().to_string_lossy().to_ascii_lowercase();
        PROTECTED_SEGMENTS.contains(&s.as_str())
    })
}

pub fn detect_recycle_support(path: &Path, size_bytes: u64) -> RecycleSupport {
    let raw = path.to_string_lossy();
    if raw.starts_with(r"\\") {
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
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_REMOTE: u32 = 4;

    let Some(std::path::Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    let mut root = prefix.as_os_str().to_os_string();
    root.push("\\");
    let wide: Vec<u16> = root.encode_wide().chain(Some(0)).collect();
    let kind = unsafe { GetDriveTypeW(wide.as_ptr()) };
    kind == DRIVE_REMOVABLE || kind == DRIVE_REMOTE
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
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
        FILE_FLAG_BACKUP_SEMANTICS, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE,
        OPEN_EXISTING,
    };

    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    unsafe {
        let handle = CreateFileW(
            wide.as_ptr(),
            0,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            std::ptr::null(),
            OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS,
            std::ptr::null_mut(),
        );
        if handle == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut info: BY_HANDLE_FILE_INFORMATION = std::mem::zeroed();
        let ok = GetFileInformationByHandle(handle, &mut info);
        CloseHandle(handle);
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
}
