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

pub fn default_picture_folders() -> Vec<PathBuf> {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let pics = PathBuf::from(profile).join("Pictures");
        if pics.exists() {
            return vec![pics];
        }
    }
    Vec::new()
}
