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
    path: 'ui/app.slint',
    role: 'Complete 3-pane AppWindow with FolderPanel, FilterBar, GroupMemberRow, and InspectorPane',
    language: 'slint',
    code: `import { ListView, ScrollView, Slider } from "std-widgets.slint";
import { Theme } from "./theme/tokens.slint";
import { FolderItem, FolderPanel } from "./components/folder_panel.slint";
import { FilterBar } from "./components/filter_bar.slint";
import { GroupMemberItem, GroupMemberRow, GroupSummaryCard, GroupSummaryItem } from "./components/group_row.slint";
import { ComparisonMetadata, InspectorPane } from "./components/inspector_pane.slint";
import { RecycleConfirmDialog } from "./components/dialogs.slint";

export component AppWindow inherits Window {
    title: "ClearFrame — Duplicate & Similar Image Finder";
    preferred-width: 1400px;
    preferred-height: 860px;
    background: Theme.bg-canvas;
    // Full Rust <-> Slint callbacks for folders, filters, slider, member selection & Recycle Bin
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
    role: 'EXIF-aware 64-bit dHash + 64-bit 2D-DCT pHash + BK-Tree spatial index for O(N log N) similarity clustering',
    language: 'rust',
    code: `pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let decoded = reader.decode().ok()?;
    let orientation = read_jpeg_exif_orientation(path);
    let normalized = apply_exif_orientation(decoded, orientation);

    let dhash = compute_dhash(&normalized);
    let phash = compute_phash(&normalized);
    Some(PerceptualSignature {
        dhash,
        phash,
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
