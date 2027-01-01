use crate::app::controller::AppState;
use crate::app::file_picker::{
    list_directory_entries, list_quick_places, parent_dir, resolve_initial_dir,
};
use crate::app::presenter::sync_window_from_state;
use crate::{fs_walker, AppWindow, PickerEntryItem, PickerPlaceItem};
use slint::{ComponentHandle, ModelRc, SharedString, VecModel};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub struct PickerState {
    pub current_dir: PathBuf,
    pub mode: i32, // 0: Folders, 1: Images
    pub search_query: String,
    pub show_hidden: bool,
    pub history: Vec<PathBuf>,
    pub selected_paths: HashSet<PathBuf>,
    pub active_single_path: Option<PathBuf>,
    pub error_text: String,
}

impl PickerState {
    pub fn new(initial_dir: PathBuf) -> Self {
        Self {
            current_dir: initial_dir,
            mode: 0,
            search_query: String::new(),
            show_hidden: false,
            history: Vec::new(),
            selected_paths: HashSet::new(),
            active_single_path: None,
            error_text: String::new(),
        }
    }

    pub fn navigate_to(&mut self, dir: PathBuf) {
        if dir.is_dir() {
            if self.current_dir != dir {
                self.history.push(self.current_dir.clone());
                if self.history.len() > 40 {
                    self.history.remove(0);
                }
            }
            self.current_dir = dir;
            self.active_single_path = None;
            self.selected_paths.clear();
            self.error_text.clear();
        } else {
            self.error_text = format!("Folder not found: {}", dir.display());
        }
    }
}

pub fn sync_picker_to_window(window: &AppWindow, picker: &mut PickerState) {
    let places = list_quick_places();
    let place_items: Vec<PickerPlaceItem> = places
        .into_iter()
        .map(|p| PickerPlaceItem {
            label: SharedString::from(p.label),
            path: SharedString::from(p.path.to_string_lossy().into_owned()),
            is_drive: p.is_drive,
        })
        .collect();
    window.set_picker_places(ModelRc::new(VecModel::from(place_items)));

    let include_files = picker.mode == 1;
    let entry_items = match list_directory_entries(
        &picker.current_dir,
        include_files,
        picker.show_hidden,
        &picker.search_query,
    ) {
        Ok(list) => {
            picker.error_text.clear();
            list.into_iter()
                .map(|e| {
                    let selected = picker.selected_paths.contains(&e.full_path)
                        || picker.active_single_path.as_ref() == Some(&e.full_path);
                    PickerEntryItem {
                        name: SharedString::from(e.name),
                        full_path: SharedString::from(e.full_path.to_string_lossy().into_owned()),
                        is_dir: e.is_dir,
                        size_label: SharedString::from(e.size_label),
                        selected,
                    }
                })
                .collect()
        }
        Err(err) => {
            picker.error_text = err;
            Vec::new()
        }
    };

    window.set_picker_entries(ModelRc::new(VecModel::from(entry_items)));
    window.set_picker_current_path(SharedString::from(
        picker.current_dir.to_string_lossy().into_owned(),
    ));
    window.set_picker_mode(picker.mode);
    window.set_picker_show_hidden(picker.show_hidden);
    window.set_picker_search(SharedString::from(&picker.search_query));
    window.set_picker_can_back(!picker.history.is_empty());
    window.set_picker_can_up(parent_dir(&picker.current_dir).is_some());
    window.set_picker_error(SharedString::from(&picker.error_text));

    let sel_count = if picker.mode == 1 {
        picker.selected_paths.len()
    } else if picker.active_single_path.is_some() {
        1
    } else {
        0
    };
    window.set_picker_selected_count(sel_count as i32);

    let confirm_label = if picker.mode == 1 {
        if sel_count > 0 {
            format!(
                "Add {sel_count} image{}",
                if sel_count == 1 { "" } else { "s" }
            )
        } else {
            "Select Images".to_string()
        }
    } else {
        "Select Folder".to_string()
    };
    window.set_picker_confirm_label(SharedString::from(confirm_label));
}

pub fn wire_file_picker_callbacks(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let initial = state
        .lock()
        .map(|g| resolve_initial_dir(&g.folders))
        .unwrap_or_else(|_| PathBuf::from("."));
    let picker = Arc::new(Mutex::new(PickerState::new(initial)));

    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        let picker_ref = Arc::clone(&picker);
        window.on_open_picker(move |mode| {
            let init_dir = state_ref
                .lock()
                .map(|g| resolve_initial_dir(&g.folders))
                .unwrap_or_else(|_| PathBuf::from("."));
            if let Ok(mut p) = picker_ref.lock() {
                p.mode = if mode == 1 { 1 } else { 0 };
                p.search_query.clear();
                p.selected_paths.clear();
                p.active_single_path = None;
                if !p.current_dir.is_dir() {
                    p.current_dir = init_dir;
                }
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                    win.set_show_picker_dialog(true);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_navigate(move |raw_path| {
            if let Ok(mut p) = picker_ref.lock() {
                let target = PathBuf::from(raw_path.trim());
                p.navigate_to(target);
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_go_up(move || {
            if let Ok(mut p) = picker_ref.lock() {
                if let Some(par) = parent_dir(&p.current_dir) {
                    p.navigate_to(par);
                }
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_go_back(move || {
            if let Ok(mut p) = picker_ref.lock() {
                if let Some(prev) = p.history.pop() {
                    p.current_dir = prev;
                    p.active_single_path = None;
                    p.selected_paths.clear();
                    p.error_text.clear();
                }
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_set_mode(move |mode| {
            if let Ok(mut p) = picker_ref.lock() {
                p.mode = if mode == 1 { 1 } else { 0 };
                p.selected_paths.clear();
                p.active_single_path = None;
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_set_search(move |q| {
            if let Ok(mut p) = picker_ref.lock() {
                p.search_query = q.to_string();
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_toggle_hidden(move || {
            if let Ok(mut p) = picker_ref.lock() {
                p.show_hidden = !p.show_hidden;
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let picker_ref = Arc::clone(&picker);
        window.on_picker_select_entry(move |raw_path, is_dir| {
            if let Ok(mut p) = picker_ref.lock() {
                let pb = PathBuf::from(raw_path.as_str());
                if p.mode == 1 && !is_dir {
                    if !p.selected_paths.remove(&pb) {
                        p.selected_paths.insert(pb);
                    }
                    p.active_single_path = None;
                } else {
                    p.active_single_path = Some(pb);
                }
                if let Some(win) = weak.upgrade() {
                    sync_picker_to_window(&win, &mut p);
                }
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        let picker_ref = Arc::clone(&picker);
        window.on_picker_confirm(move || {
            let chosen: Vec<PathBuf> = if let Ok(p) = picker_ref.lock() {
                if p.mode == 1 {
                    let mut list: Vec<PathBuf> = p.selected_paths.iter().cloned().collect();
                    if list.is_empty() {
                        if let Some(single) = &p.active_single_path {
                            if single.is_file() {
                                list.push(single.clone());
                            }
                        }
                    }
                    list
                } else if let Some(single) = &p.active_single_path {
                    if single.is_dir() {
                        vec![single.clone()]
                    } else {
                        vec![p.current_dir.clone()]
                    }
                } else {
                    vec![p.current_dir.clone()]
                }
            } else {
                Vec::new()
            };

            if chosen.is_empty() {
                return;
            }
            if let Ok(mut guard) = state_ref.lock() {
                for path in chosen {
                    guard.add_folder(path);
                }
                if guard.screen_stage == 1 {
                    guard.screen_stage = 0;
                }
            }
            if let Some(win) = weak.upgrade() {
                win.set_show_picker_dialog(false);
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
    {
        let weak = window.as_weak();
        let state_ref = Arc::clone(state);
        let picker_ref = Arc::clone(&picker);
        window.on_picker_open_system(move || {
            let mode = picker_ref.lock().map(|p| p.mode).unwrap_or(0);
            let added = if mode == 1 {
                rfd::FileDialog::new()
                    .add_filter("Images", fs_walker::IMAGE_EXTENSIONS)
                    .pick_files()
                    .unwrap_or_default()
            } else {
                rfd::FileDialog::new().pick_folder().into_iter().collect()
            };
            if added.is_empty() {
                return;
            }
            if let Ok(mut guard) = state_ref.lock() {
                for path in added {
                    guard.add_folder(path);
                }
                if guard.screen_stage == 1 {
                    guard.screen_stage = 0;
                }
            }
            if let Some(win) = weak.upgrade() {
                win.set_show_picker_dialog(false);
                sync_window_from_state(&win, &state_ref);
            }
        });
    }
}
