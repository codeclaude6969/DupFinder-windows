use std::path::{Path, PathBuf};
use std::process::Command;

pub fn reveal_path_in_explorer(path: &Path) {
    #[cfg(windows)]
    {
        let _ = Command::new("explorer.exe")
            .arg(format!("/select,{}", path.display()))
            .spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = path;
    }
}

pub fn open_path_default(path: &Path) {
    #[cfg(windows)]
    {
        let _ = Command::new("explorer.exe").arg(path).spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = path;
    }
}

pub fn open_with_dialog(path: &Path) {
    #[cfg(windows)]
    {
        let _ = Command::new("rundll32.exe")
            .arg("shell32.dll,OpenAs_RunDLL")
            .arg(path)
            .spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = path;
    }
}

pub fn default_drives_and_folders() -> Vec<(String, PathBuf, bool)> {
    let mut entries = Vec::new();
    #[cfg(windows)]
    {
        for letter in 'C'..='Z' {
            let root_str = format!("{letter}:\\");
            let root = PathBuf::from(&root_str);
            if root.exists() {
                entries.push((root_str, root, false));
            }
        }
    }
    if let Ok(profile) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        let base = PathBuf::from(profile);
        let pics = base.join("Pictures");
        if pics.exists() && !entries.iter().any(|(_, p, _)| p == &pics) {
            entries.push(("Pictures".to_string(), pics, true));
        }
    }
    entries
}
