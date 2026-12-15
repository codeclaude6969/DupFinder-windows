export interface SourceFileEntry {
  path: string;
  role: string;
  language: 'slint' | 'rust';
  code: string;
}

export const SLINT_SOURCE_FILES: SourceFileEntry[] = [
  {
    path: 'clearframe/ui/theme.slint',
    role: 'Soft periwinkle-blue & pure white Light Theme design tokens',
    language: 'slint',
    code: `export global Theme {
    out property <brush> window-bg: @linear-gradient(155deg, #DCE7FC 0%, #EFF4FF 55%, #F6F9FF 100%);
    out property <brush> sidebar-rail-bg: @linear-gradient(180deg, #D8E5FF 0%, #E7F0FF 65%, #EDF3FF 100%);
    out property <color> surface-card: #FFFFFF;
    out property <color> surface-tile: #EEF2F7;
    out property <color> hairline: #E2E8F0;
    out property <color> text: #1E293B;
    out property <color> text-muted: #64748B;
    out property <color> accent: #3B76F6;
    out property <color> emerald: #22C55E;
    out property <color> folder-gold: #F5B731;
    out property <color> danger: #C2352B;
}`,
  },
  {
    path: 'clearframe/ui/app.slint',
    role: 'Frameless 4-stage guided AppWindow (Welcome, SelectFolders, Scanning, Results)',
    language: 'slint',
    code: `export component AppWindow inherits Window {
    title: "ClearFrame";
    icon: @image-url("../assets/clearframe_icon.png");
    no-frame: true;
    resize-border-width: 6px;
    preferred-width: 1200px;
    preferred-height: 760px;
    background: Theme.window-bg;

    in-out property <int> screen-stage: 0; // 0: Welcome, 1: Folders, 2: Scanning, 3: Results
    in-out property <int> scan-mode: 0;    // 0: Duplicates, 1: Similar Photos
    in-out property <int> results-view-mode: 0; // 0: Grid, 1: Details, 2: Split/Overlay
}`,
  },
  {
    path: 'clearframe/ui/components/studio_stage.slint',
    role: 'Light-theme Gallery Split/Overlay wipe comparison stage + Horizontal Visual Copies Filmstrip',
    language: 'slint',
    code: `export component StudioStagePane inherits VerticalLayout {
    in property <bool> has-selection: false;
    in property <image> keep-preview;
    in property <image> candidate-preview;
    in-out property <bool> overlay-mode: false;
    in-out property <int> wipe-percent: 50;
    in property <[GroupMemberItem]> active-group-members: [];
}`,
  },
  {
    path: 'clearframe/ui/components/folders_modal.slint',
    role: 'Dedicated Folders popup modal with drag & drop support and directory toggles',
    language: 'slint',
    code: `export component FolderModal inherits Rectangle {
    in property <bool> visible-dialog: false;
    in property <[FolderItem]> folders: [];
    in property <bool> is-scanning: false;
    callback add-folder();
    callback toggle-folder(int);
    callback remove-folder(int);
    callback start-scan();
    callback close();
}`,
  },
  {
    path: 'clearframe/ui/components/settings_modal.slint',
    role: 'Unified Settings popup modal (Detection, Hybrid AI, 1–100% threshold & Safety)',
    language: 'slint',
    code: `export struct ScanSettingsState {
    detect_exact: bool,
    detect_similar: bool,
    similarity_threshold: int,
    use_offline_ai: bool,
    skip_cloud_placeholders: bool,
    skip_reparse_points: bool,
    dedupe_hardlinks: bool,
    exclude_system_paths: bool,
}`,
  },
  {
    path: 'clearframe/ui/components/inspector_pane.slint',
    role: 'Right Metadata Diff & Recycle Bin Safety Inspector',
    language: 'slint',
    code: `export component InspectorPane inherits SurfaceCard {
    in property <bool> has-selection: false;
    in property <int> selected-file-count: 0;
    in property <string> reclaimable-label: "0.0 MB";
    in property <ComparisonMetadata> meta;
    callback request-recycle();
}`,
  },
];

export const RUST_SOURCE_FILES: SourceFileEntry[] = [
  {
    path: 'clearframe/src/main.rs',
    role: 'Slint bootstrap, native winit_030 drag-and-drop import & background callbacks',
    language: 'rust',
    code: `fn wire_drag_and_drop(window: &AppWindow, state: &Arc<Mutex<AppState>>) {
    let weak = window.as_weak();
    let state_ref = Arc::clone(state);
    window.window().on_winit_window_event(move |_win, event| {
        match event {
            WindowEvent::HoveredFile(_) => { /* show drop overlay */ }
            WindowEvent::HoveredFileCancelled => { /* hide drop overlay */ }
            WindowEvent::DroppedFile(path) => {
                // Add dropped folder (or parent folder of dropped image)
            }
            _ => {}
        }
        EventResult::Propagate
    });
}`,
  },
  {
    path: 'clearframe/src/hashing/exact.rs',
    role: '4-stage exact duplicate pipeline: Size -> Head+Tail BLAKE3 -> Full BLAKE3 + EXIF dims',
    language: 'rust',
    code: `fn hash_partial_or_small(path: &Path, size_bytes: u64) -> (Option<[u8; 32]>, Option<[u8; 32]>) {
    if size_bytes <= (PARTIAL_SLICE_BYTES as u64) * 2 {
        let no_cancel = AtomicBool::new(false);
        let full = hash_full(path, &no_cancel);
        return (full, full);
    }
    // Hash first 16 KiB + seek to last 16 KiB with BLAKE3
}`,
  },
  {
    path: 'clearframe/src/hashing/vision_ai.rs',
    role: 'Pure-Rust offline Vision AI (Sobel HOG edges, 4×4 luma, opponent chroma, hue palette, mirror-symmetric LSH)',
    language: 'rust',
    code: `pub fn extract_vision_descriptor(img: &DynamicImage) -> VisionDescriptor {
    // Single-pass 64×64 RGB planes -> 4×4 mean-centered luma, opponent chroma,
    // 16-bin Hue-Chroma palette & 2×2×8 Sobel HOG edge orientation descriptor
}`,
  },
  {
    path: 'clearframe/src/hashing/hybrid.rs',
    role: '5-signal Hybrid Model combining 4 BK-Tree perceptual hashes + Offline Vision AI + mirror & flat-image guards',
    language: 'rust',
    code: `pub fn score_hybrid_pair(
    anchor: &ImageEntry,
    cand: &ImageEntry,
    threshold_pct: u8,
    use_offline_ai: bool,
) -> Option<HybridMatch> {
    // 40% (pHash + h-dHash + v-dHash) + 28% HOG Edges + 14% Luma + 18% Color/Palette
}`,
  },
  {
    path: 'clearframe/src/safety/mod.rs',
    role: 'Pre-deletion file revalidation, UNC/removable Recycle Bin guard, last-copy guard & trash::delete',
    language: 'rust',
    code: `if !revalidate_member(&member) {
    outcome.skipped_changed.push(member.entry.path.display().to_string());
    retained.push(member);
    continue;
}
trash::delete(&member.entry.path)?;`,
  },
];
