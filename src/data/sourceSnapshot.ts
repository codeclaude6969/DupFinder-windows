export interface SourceFileEntry {
  path: string;
  role: string;
  language: 'slint' | 'rust';
  code: string;
}

export const SLINT_SOURCE_FILES: SourceFileEntry[] = [
  {
    path: 'ui/theme/tokens.slint',
    role: 'Shared Light Theme tokens (60-30-10 surface, border, ink & semantic palette)',
    language: 'slint',
    code: `export global Theme {
    out property <color> bg-canvas: #F6F7F9;
    out property <color> bg-surface: #FFFFFF;
    out property <color> bg-subtle: #F0F2F5;
    out property <color> bg-selected: #EAF3FC;
    out property <color> border-hairline: #E2E6EC;
    out property <color> text-primary: #111827;
    out property <color> text-secondary: #4B5563;
    out property <color> accent-primary: #0F6CBD;
    out property <color> status-safe: #16A34A;
    out property <color> status-warn: #D97706;
    out property <color> status-danger: #DC2626;
}`,
  },
  {
    path: 'ui/components/common.slint',
    role: 'Centralized reusable UI primitives (SurfaceCard, SubtleBox, EmptyStateBox, AlertBanner, LabeledRangeSlider)',
    language: 'slint',
    code: `export component SurfaceCard inherits Rectangle {
    background: Theme.bg-surface;
    border-radius: Theme.radius-lg;
    border-width: 1px;
    border-color: Theme.border-hairline;
}

export component EmptyStateBox inherits Rectangle {
    in property <string> message;
    background: Theme.bg-subtle;
    border-radius: Theme.radius-md;
    Text { text: root.message; color: Theme.text-muted; wrap: word-wrap; }
}`,
  },
  {
    path: 'ui/components/titlebar.slint',
    role: 'Frameless custom window control bar (drag-to-move, double-click maximize, minimize, close)',
    language: 'slint',
    code: `export component CustomTitleBar inherits Rectangle {
    in property <string> app-title: "ClearFrame";
    in property <bool> is-maximized: false;
    callback minimize-window();
    callback toggle-maximize();
    callback close-window();
    callback drag-window-by(float, float);
    // Draggable TouchArea + Windows 11 caption buttons
}`,
  },
  {
    path: 'ui/app.slint',
    role: 'Frameless (no-frame: true) 3-pane AppWindow with CustomTitleBar, FolderPanel, FilterBar & InspectorPane',
    language: 'slint',
    code: `import { ListView, ScrollView, Slider } from "std-widgets.slint";
import { Theme } from "./theme/tokens.slint";
import { CustomTitleBar } from "./components/titlebar.slint";
import { FolderItem, FolderPanel } from "./components/folder_panel.slint";
import { FilterBar } from "./components/filter_bar.slint";
import { GroupMemberItem, GroupMemberRow, GroupSummaryCard, GroupSummaryItem } from "./components/group_row.slint";
import { ComparisonMetadata, InspectorPane } from "./components/inspector_pane.slint";
import { RecycleConfirmDialog } from "./components/dialogs.slint";

export component AppWindow inherits Window {
    title: "ClearFrame — Duplicate & Similar Image Finder";
    no-frame: true;
    resize-border-width: 6px;
    preferred-width: 1400px;
    preferred-height: 860px;
    background: Theme.bg-canvas;
    // Full Rust <-> Slint callbacks for window controls, folders, filters, slider & Recycle Bin
}`,
  },
  {
    path: 'ui/components/inspector_pane.slint',
    role: 'Side-by-side Keep vs Candidate previews + tabular metadata comparison table',
    language: 'slint',
    code: `export struct ComparisonMetadata {
    keep_name: string,
    keep_resolution: string,
    keep_size: string,
    keep_modified: string,
    keep_hash: string,
    keep_recycle: string,
    cand_name: string,
    cand_resolution: string,
    cand_size: string,
    cand_modified: string,
    cand_hash: string,
    cand_similarity: string,
    cand_recycle: string,
}`,
  },
];

export const RUST_SOURCE_FILES: SourceFileEntry[] = [
  {
    path: 'rust/src/hashing/exact.rs',
    role: '4-stage exact duplicate pipeline: Size -> Head+Tail 16 KiB BLAKE3 -> Full BLAKE3 -> Byte Verify + Hardlink check',
    language: 'rust',
    code: `fn hash_head_and_tail(path: &Path, size_bytes: u64) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = vec![0u8; PARTIAL_SLICE_BYTES];

    let head_read = file.read(&mut buf).ok()?;
    hasher.update(&buf[..head_read]);

    if size_bytes > (PARTIAL_SLICE_BYTES as u64) * 2 {
        let tail_offset = size_bytes - PARTIAL_SLICE_BYTES as u64;
        if file.seek(SeekFrom::Start(tail_offset)).is_ok() {
            let tail_read = file.read(&mut buf).ok()?;
            hasher.update(&buf[..tail_read]);
        }
    }
    Some(*hasher.finalize().as_bytes())
}`,
  },
  {
    path: 'rust/src/hashing/perceptual.rs',
    role: 'EXIF-aware single-pass 32×32 luma h/v dHash + OnceLock DCT pHash + BK-Tree clustering',
    language: 'rust',
    code: `pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let decoded = reader.decode().ok()?;
    let orientation = read_jpeg_exif_orientation(path);
    let normalized = apply_exif_orientation(decoded, orientation);

    let grid = downsample_to_32x32_luma(&normalized);
    Some(PerceptualSignature {
        dhash: compute_dhash_from_grid(&grid),
        v_dhash: compute_v_dhash_from_grid(&grid),
        phash: compute_phash_from_grid(&grid),
        width: normalized.width(),
        height: normalized.height(),
    })
}`,
  },
  {
    path: 'rust/src/fs_walker/mod.rs',
    role: 'Root deduplication, Windows attributes (reparse/cloud), GetDriveTypeW & NTFS hardlink identity',
    language: 'rust',
    code: `pub fn normalize_scan_roots(roots: &[PathBuf]) -> Vec<PathBuf> {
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
}`,
  },
  {
    path: 'rust/src/safety/mod.rs',
    role: 'Pre-deletion file revalidation, UNC/removable Recycle Bin guard, last-copy guard & trash::delete',
    language: 'rust',
    code: `if !report.groups_leaving_zero_copies.is_empty() && !allow_last_copy_override {
    outcome.errors.push(
        "Blocked: one or more groups have all members selected without explicit override."
            .to_string(),
    );
    return outcome;
}
if !revalidate_member(&member) {
    outcome.skipped_changed.push(member.entry.path.display().to_string());
    retained.push(member);
    continue;
}
trash::delete(&member.entry.path)?;`,
  },
];
