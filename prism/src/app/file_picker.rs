use crate::app::format::format_bytes;
use crate::domain::ScanFolderEntry;
use crate::fs_walker::is_supported_image_path;
use std::cmp::Ordering;
use std::fs;
use std::path::{Path, PathBuf};

const MAX_LISTED_ENTRIES: usize = 600;

#[derive(Debug, Clone)]
pub struct PickerPlace {
    pub label: String,
    pub path: PathBuf,
    pub is_drive: bool,
}

#[derive(Debug, Clone)]
pub struct PickerFsEntry {
    pub name: String,
    pub full_path: PathBuf,
    pub is_dir: bool,
    pub size_label: String,
}

pub fn user_home_dir() -> Option<PathBuf> {
    if let Some(profile) = std::env::var_os("USERPROFILE") {
        if !profile.is_empty() {
            return Some(PathBuf::from(profile));
        }
    }
    std::env::var_os("HOME")
        .filter(|h| !h.is_empty())
        .map(PathBuf::from)
}

pub fn list_quick_places() -> Vec<PickerPlace> {
    let mut places = Vec::new();
    if let Some(home) = user_home_dir() {
        for (label, sub) in [
            ("Pictures", "Pictures"),
            ("Downloads", "Downloads"),
            ("Desktop", "Desktop"),
            ("Documents", "Documents"),
        ] {
            let p = home.join(sub);
            if p.is_dir() {
                places.push(PickerPlace {
                    label: label.to_string(),
                    path: p,
                    is_drive: false,
                });
            }
        }
        if home.is_dir() {
            places.push(PickerPlace {
                label: "Home".to_string(),
                path: home,
                is_drive: false,
            });
        }
    }

    #[cfg(windows)]
    {
        for letter in b'A'..=b'Z' {
            let root = format!("{}:\\", letter as char);
            let pb = PathBuf::from(&root);
            if pb.exists() {
                places.push(PickerPlace {
                    label: format!("Local Disk ({}:)", letter as char),
                    path: pb,
                    is_drive: true,
                });
            }
        }
    }

    #[cfg(not(windows))]
    {
        let root = PathBuf::from("/");
        if root.exists() {
            places.push(PickerPlace {
                label: "Computer (/)".to_string(),
                path: root,
                is_drive: true,
            });
        }
    }

    places
}

pub fn resolve_initial_dir(folders: &[ScanFolderEntry]) -> PathBuf {
    for f in folders {
        if f.path.is_dir() {
            return f.path.clone();
        }
        if let Some(parent) = f.path.parent() {
            if parent.is_dir() {
                return parent.to_path_buf();
            }
        }
    }
    if let Some(home) = user_home_dir() {
        let pics = home.join("Pictures");
        if pics.is_dir() {
            return pics;
        }
        if home.is_dir() {
            return home;
        }
    }
    #[cfg(windows)]
    {
        PathBuf::from("C:\\")
    }
    #[cfg(not(windows))]
    {
        PathBuf::from("/")
    }
}

pub fn parent_dir(dir: &Path) -> Option<PathBuf> {
    let p = dir.parent()?;
    if p == dir || p.as_os_str().is_empty() {
        return None;
    }
    Some(p.to_path_buf())
}

pub fn list_directory_entries(
    dir: &Path,
    include_files: bool,
    show_hidden: bool,
    query: &str,
) -> Result<Vec<PickerFsEntry>, String> {
    let read_dir = fs::read_dir(dir).map_err(|e| format!("Cannot open folder: {e}"))?;
    let q = query.trim().to_ascii_lowercase();
    let mut entries = Vec::new();

    for item in read_dir.flatten() {
        let path = item.path();
        let raw_name = item.file_name();
        let name = raw_name.to_string_lossy().into_owned();
        if name.is_empty() {
            continue;
        }
        if !show_hidden && is_hidden_name(&name) {
            continue;
        }
        if !q.is_empty() && !name.to_ascii_lowercase().contains(&q) {
            continue;
        }
        let Ok(ft) = item.file_type() else {
            continue;
        };
        let is_dir = ft.is_dir() || (ft.is_symlink() && path.is_dir());
        if !is_dir && (!include_files || !is_supported_image_path(&path)) {
            continue;
        }
        let size_label = if is_dir {
            "Folder".to_string()
        } else {
            item.metadata()
                .map(|m| format_bytes(m.len()))
                .unwrap_or_default()
        };
        entries.push(PickerFsEntry {
            name,
            full_path: path,
            is_dir,
            size_label,
        });
    }

    entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        _ => a
            .name
            .to_ascii_lowercase()
            .cmp(&b.name.to_ascii_lowercase()),
    });
    entries.truncate(MAX_LISTED_ENTRIES);
    Ok(entries)
}

fn is_hidden_name(name: &str) -> bool {
    name.starts_with('.')
        || name.eq_ignore_ascii_case("desktop.ini")
        || name.eq_ignore_ascii_case("thumbs.db")
        || name.eq_ignore_ascii_case("$recycle.bin")
        || name.eq_ignore_ascii_case("system volume information")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn sorts_folders_before_supported_images_and_filters() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let root = std::env::temp_dir().join(format!("prism_picker_test_{nanos}"));
        fs::create_dir_all(root.join("Zeta")).unwrap();
        fs::create_dir_all(root.join("Alpha")).unwrap();
        fs::create_dir_all(root.join(".hidden")).unwrap();
        fs::write(root.join("photo.png"), b"123").unwrap();
        fs::write(root.join("notes.txt"), b"ignore").unwrap();

        let all = list_directory_entries(&root, true, false, "").unwrap();
        let names: Vec<&str> = all.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(names, vec!["Alpha", "Zeta", "photo.png"]);

        let folders_only = list_directory_entries(&root, false, false, "").unwrap();
        assert_eq!(folders_only.len(), 2);

        let with_hidden = list_directory_entries(&root, false, true, "hid").unwrap();
        assert_eq!(with_hidden.len(), 1);
        assert_eq!(with_hidden[0].name, ".hidden");

        let _ = fs::remove_dir_all(&root);
    }
}
