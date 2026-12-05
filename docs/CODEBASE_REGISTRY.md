# Codebase Registry

| Path | Role | Owner |
| --- | --- | --- |
| `clearframe/Cargo.toml` | Authoritative package version & Rust dependencies | Core Build |
| `clearframe/build.rs` | Compiles `clearframe/ui/app.slint` (`fluent-light`) and embeds `clearframe/assets/clearframe.ico` on Windows | Core Build |
| `clearframe/assets/clearframe.*` | Multi-size Windows `.ico` (`.exe`) and `256×256` `.png` (Slint taskbar & titlebar icon) | Assets |
| `clearframe/src/main.rs` | Slint `AppWindow` bootstrap, window controls, native drag-and-drop import & callback wiring | App Shell |
| `clearframe/src/domain/types.rs` | Shared domain models, folder entries, diagnostics | Domain |
| `clearframe/src/fs_walker/mod.rs` | Parallel `jwalk` traversal, directory pruning, root normalization, drive/hardlink checks | Filesystem |
| `clearframe/src/hashing/exact.rs` | Size -> head+tail BLAKE3 -> full BLAKE3 (128 KiB) -> byte-verify + lazy hardlink check | Hashing |
| `clearframe/src/hashing/exif_orient.rs` | Pure-Rust JPEG EXIF orientation, IFD1 thumbnail & SOF0..2 dimension parser | Hashing |
| `clearframe/src/hashing/bktree.rs` | Burkhard-Keller (BK) Tree for sub-quadratic Hamming range queries | Hashing |
| `clearframe/src/hashing/perceptual.rs` | EXIF-thumbnail fast path, single-pass 32×32 luma, h/v dHash, DCT pHash & aspect guard | Hashing |
| `clearframe/src/hashing/vision_ai.rs` | Pure-Rust offline Vision AI (HOG edge descriptor, Vision-LSH, mirror check, chroma, palette) | Hashing |
| `clearframe/src/hashing/hybrid.rs` | 5-signal Hybrid Model scoring (DCT pHash + H/V dHash + HOG + Luma + Color) | Hashing |
| `clearframe/src/hashing/cache.rs` | Binary disk signature cache (`%LOCALAPPDATA%\ClearFrame\signature_cache.bin`) | Hashing |
| `clearframe/src/hashing/cluster.rs` | O(N log N) 4-BK-Tree multi-index candidate retrieval & cluster builder | Hashing |
| `clearframe/src/hashing/mod.rs` | Exact + Hybrid AI coordinator, disk cache hit/upsert & 1%–100% live re-grouping | Hashing |
| `clearframe/src/safety/mod.rs` | Pre-deletion revalidation, Recycle Bin checks, last-copy guard | Safety |
| `clearframe/src/app/controller.rs` | App state, entry cache, sorting, group/member selection & filter state | Orchestration |
| `clearframe/src/app/worker.rs` | Isolated 8 MiB stack scan & regroup background workers with panic recovery | Orchestration |
| `clearframe/src/app/shell.rs` | Windows File Explorer reveal, default external app launch, Open With dialog & default folders | OS Shell |
| `clearframe/src/app/image_cache.rs` | Async mpsc-backed EXIF-aware thumbnail, preview & 2400px Large View decoder | Presentation |
| `clearframe/src/app/presenter.rs` | Reusable Rust-to-Slint view-model mapper, async image applier & formatters | Presentation |
| `clearframe/ui/theme.slint` | Authoritative Slint Light Theme design tokens | UI Theme |
| `clearframe/ui/components/button.slint` | Unified Slint `AppButton`, `AppIconButton` & `SidebarToggleButton` controls | Slint UI |
| `clearframe/ui/components/icons.slint` | Crisp vector `Path` icons (`FolderIcon`, `SettingsIcon`, `TrashIcon`, `ZoomInIcon`, `MaximizeViewIcon`, etc.) | Slint UI |
| `clearframe/ui/components/common.slint` | Centralized Slint UI primitives (`SurfaceCard`, `SubtleBox`, `EmptyStateBox`, `AlertBanner`, `LabeledRangeSlider`) | Slint UI |
| `clearframe/ui/components/folders_modal.slint` | Dedicated Scan Folders import & selection popup modal | Slint UI |
| `clearframe/ui/components/settings_modal.slint` | Unified Settings popup modal (Detection Engine, Offline Vision AI, 1–100%, Safety Guards) | Slint UI |
| `clearframe/ui/components/overlay_wipe.slint` | Interactive split-wipe image overlay comparison canvas | Slint UI |
| `clearframe/ui/components/inline_details.slint` | Inline `Keep` vs `Compare` metadata diff & quick file actions inside preview panel | Slint UI |
| `clearframe/ui/components/large_viewer.slint` | Large View lightbox with mouse-wheel zoom, drag pan, Open App, Open With & Folder reveal | Slint UI |
| `clearframe/ui/components/toast.slint` | Auto-dismissing light-glass ToastBanner for Recycle Bin confirmation & warning feedback | Slint UI |
| `clearframe/ui/components/*.slint` | Reusable Slint controls (`titlebar`, `summary_ribbon`, `filter_bar`, `folder_panel`, `group_browser`, `group_row`, `filmstrip_bar`, `studio_stage`, `dialogs`) | Slint UI |
| `clearframe/ui/app.slint` | Frameless 2-column studio `AppWindow` shell with keyboard shortcuts, Prev/Next nav & dialogs | Slint UI |
| `.github/workflows/rust-ci.yml` | Single unified Windows CI (`fmt`, `clippy`, `test`, `clearframe.exe`) & auto GitHub Release | CI/CD |
| `docs/PERFORMANCE_BOTTLENECKS.md` | Bengali audit & step-by-step fix roadmap for scanning/UI performance bottlenecks | Docs |
| `docs/DEEP_OPTIMIZATION_AUDIT.md` | Deep full-project optimization audit (OPT-01 to OPT-09 across CPU, memory, I/O, UI & build) | Docs |
| `src/components/common/*` | Centralized simulator UI primitives (`Button`, `IconButton`, `SafeImage`, `SegmentedTabs`, `AlertCallout`) | UI Simulator |
| `src/*` | 3-column 2026 Studio React UI simulator (`GroupListPane`, `StudioStagePane`, `ComparisonInspector`) | UI Simulator |
