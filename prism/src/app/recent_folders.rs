use crate::domain::ScanFolderEntry;
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_RECENT_FOLDERS: usize = 40;
const RECENT_FOLDERS_FILENAME: &str = "recent_folders.txt";

pub fn default_recent_folders_path() -> Option<PathBuf> {
    for var in ["LOCALAPPDATA", "APPDATA", "XDG_CONFIG_HOME"] {
        if let Some(base) = std::env::var_os(var) {
            if !base.is_empty() {
                return Some(
                    PathBuf::from(base)
                        .join("Prism")
                        .join(RECENT_FOLDERS_FILENAME),
                );
            }
        }
    }
    if let Some(home) = std::env::var_os("HOME") {
        if !home.is_empty() {
            return Some(
                PathBuf::from(home)
                    .join(".config")
                    .join("Prism")
                    .join(RECENT_FOLDERS_FILENAME),
            );
        }
    }
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join(RECENT_FOLDERS_FILENAME)))
}

/// Normalizes a path string for deduplication (strips trailing slashes; lowercases on Windows).
pub fn normalize_path_key(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let trimmed = if raw.len() > 3 {
        raw.trim_end_matches(['/', '\\'])
    } else {
        raw.as_ref()
    };
    if cfg!(windows) {
        trimmed.to_ascii_lowercase()
    } else {
        trimmed.to_string()
    }
}

/// Returns `None` if no saved file exists yet (first run),
/// or `Some(list)` preserving saved order and enabled state (even if empty).
pub fn load_recent_folders() -> Option<Vec<(PathBuf, bool)>> {
    if cfg!(test) {
        return None;
    }
    let path = default_recent_folders_path()?;
    load_from_path(&path)
}

pub fn save_recent_folders(folders: &[ScanFolderEntry]) -> std::io::Result<()> {
    if cfg!(test) {
        return Ok(());
    }
    let Some(path) = default_recent_folders_path() else {
        return Ok(());
    };
    save_to_path(&path, folders)
}

pub fn load_from_path(path: &Path) -> Option<Vec<(PathBuf, bool)>> {
    if !path.exists() {
        return None;
    }
    let raw = fs::read_to_string(path).ok()?;
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for line in raw.lines() {
        if out.len() >= MAX_RECENT_FOLDERS {
            break;
        }
        let trimmed = line.trim_end_matches('\r');
        if trimmed.is_empty() {
            continue;
        }
        // Supports both legacy "flag\tpath" and new "flag\tunix_ts\tpath" formats
        let mut parts = trimmed.splitn(3, '\t');
        let (enabled, path_str) = match (parts.next(), parts.next(), parts.next()) {
            (Some(flag), Some(_ts), Some(rest)) => (flag != "0", rest),
            (Some(flag), Some(rest), None) => (flag != "0", rest),
            _ => (true, trimmed),
        };
        let clean = path_str.trim();
        if clean.is_empty() || clean.contains('\n') || clean.contains('\r') || clean.contains('\t')
        {
            continue;
        }
        let pb = PathBuf::from(clean);
        let key = normalize_path_key(&pb);
        if seen.insert(key) {
            out.push((pb, enabled));
        }
    }
    Some(out)
}

pub fn save_to_path(path: &Path, folders: &[ScanFolderEntry]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let now_ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut seen = HashSet::new();
    let mut buf = String::new();
    let mut count = 0usize;
    for entry in folders {
        if count >= MAX_RECENT_FOLDERS {
            break;
        }
        let path_str = entry.path.to_string_lossy();
        if path_str.is_empty()
            || path_str.contains('\n')
            || path_str.contains('\r')
            || path_str.contains('\t')
        {
            continue;
        }
        if !seen.insert(normalize_path_key(&entry.path)) {
            continue;
        }
        let flag = if entry.enabled { '1' } else { '0' };
        buf.push(flag);
        buf.push('\t');
        buf.push_str(&now_ts.to_string());
        buf.push('\t');
        buf.push_str(&path_str);
        buf.push('\n');
        count += 1;
    }

    let tmp = path.with_extension("txt.tmp");
    let write_res = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(buf.as_bytes())?;
        file.flush()?;
        Ok(())
    })();

    if write_res.is_ok() {
        #[cfg(windows)]
        if path.exists() {
            let _ = fs::remove_file(path);
        }
        if fs::rename(&tmp, path).is_ok() {
            return Ok(());
        }
        let _ = fs::remove_file(&tmp);
    }

    // Fallback direct write if rename was blocked (e.g., Windows file lock / AV scan)
    let mut file = fs::File::create(path)?;
    file.write_all(buf.as_bytes())?;
    file.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_file(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir().join(format!("prism_recent_test_{name}_{nanos}.txt"))
    }

    fn mk_entry(id: i32, path: &str, enabled: bool) -> ScanFolderEntry {
        ScanFolderEntry {
            id,
            label: path.to_string(),
            path: PathBuf::from(path),
            enabled,
            is_cloud: false,
            is_file: false,
        }
    }

    #[test]
    fn missing_file_returns_none() {
        let path = temp_file("missing");
        assert!(load_from_path(&path).is_none());
    }

    #[test]
    fn round_trip_preserves_order_and_enabled_flags() {
        let path = temp_file("roundtrip");
        let entries = vec![
            mk_entry(1, "C:/Users/Alex/Pictures", true),
            mk_entry(2, "D:/Photos/Trips", false),
        ];
        save_to_path(&path, &entries).unwrap();
        let loaded = load_from_path(&path).unwrap();
        let _ = fs::remove_file(&path);
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded[0], (PathBuf::from("C:/Users/Alex/Pictures"), true));
        assert_eq!(loaded[1], (PathBuf::from("D:/Photos/Trips"), false));
    }

    #[test]
    fn reads_legacy_two_column_format() {
        let path = temp_file("legacy");
        fs::write(&path, "1\tC:/Legacy/Photos\n0\tD:/Old/Shots\n").unwrap();
        let loaded = load_from_path(&path).unwrap();
        let _ = fs::remove_file(&path);
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded[0], (PathBuf::from("C:/Legacy/Photos"), true));
        assert_eq!(loaded[1], (PathBuf::from("D:/Old/Shots"), false));
    }

    #[test]
    fn empty_list_stays_empty_after_reload() {
        let path = temp_file("empty");
        save_to_path(&path, &[]).unwrap();
        let loaded = load_from_path(&path).unwrap();
        let _ = fs::remove_file(&path);
        assert!(loaded.is_empty());
    }
}
