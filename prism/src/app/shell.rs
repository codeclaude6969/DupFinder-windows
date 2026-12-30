use slint::winit_030::winit::window::Window as WinitWindow;
use std::path::{Path, PathBuf};
use std::process::Command;

pub const APP_ID: &str = "com.mirazkbr.prism";

pub fn apply_process_app_id() {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
        let wide: Vec<u16> = APP_ID.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let _ = SetCurrentProcessExplicitAppUserModelID(wide.as_ptr());
        }
    }
}

pub fn apply_window_corner_preference(window: &WinitWindow, rounded: bool) {
    #[cfg(windows)]
    {
        use slint::winit_030::winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
        use windows_sys::Win32::Foundation::HWND;
        use windows_sys::Win32::Graphics::Dwm;
        if let Ok(handle) = window.window_handle() {
            if let RawWindowHandle::Win32(win32) = handle.as_raw() {
                let hwnd = win32.hwnd.get() as HWND;
                let pref = if rounded {
                    Dwm::DWMWCP_ROUND
                } else {
                    Dwm::DWMWCP_DONOTROUND
                };
                unsafe {
                    let _ = Dwm::DwmSetWindowAttribute(
                        hwnd,
                        Dwm::DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                        std::ptr::from_ref(&pref).cast(),
                        std::mem::size_of_val(&pref) as u32,
                    );
                }
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (window, rounded);
    }
}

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
