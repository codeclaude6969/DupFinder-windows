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
| `clearframe/src/app/batch.rs` | Per-section batch stats (`All`, `Duplicates`, `Similar`, `Selected`), group batch helpers & recycle feedback | Orchestration |
| `clearframe/src/app/controller.rs` | App state, 4-stage wizard navigation, drive/folder toggles, sorting & group selection | Orchestration |
| `clearframe/src/app/events.rs` | Modular Slint callbacks for wizard stages, group batch selection & scoped Recycle Bin cleanup | Orchestration |
| `clearframe/src/app/format.rs` | Centralized byte, elapsed timer, percentage, and UTC timestamp formatters | Presentation |
| `clearframe/src/app/worker.rs` | Isolated 8 MiB stack scan & regroup background workers with live folder/bytes/elapsed telemetry | Orchestration |
| `clearframe/src/app/shell.rs` | Windows File Explorer reveal, default external app launch, Open With dialog & drive/folder discovery | OS Shell |
| `clearframe/src/app/image_cache.rs` | Async mpsc-backed EXIF-aware thumbnail, preview & 2400px Large View decoder | Presentation |
| `clearframe/src/app/presenter.rs` | Reusable Rust-to-Slint view-model mapper, scan preview grid slots, async image applier & diff cues | Presentation |
| `clearframe/ui/theme.slint` | Authoritative Slint soft-blue & crisp white Light Theme design tokens | UI Theme |
| `clearframe/ui/components/button.slint` | Unified Slint `AppButton`, `AppIconButton` & `SidebarToggleButton` controls | Slint UI |
| `clearframe/ui/components/icons.slint` | Crisp vector `Path` icons (`DuplicatesNavIcon`, `SimilarNavIcon`, `SolidFolderIcon`, `GridViewIcon`, `ListViewIcon`, `CompareEyeIcon`, etc.) | Slint UI |
| `clearframe/ui/components/common.slint` | Centralized Slint UI primitives (`SurfaceCard`, `SubtleBox`, `EmptyStateBox`, `AlertBanner`, `LabeledRangeSlider`) | Slint UI |
| `clearframe/ui/components/wizard_illustrations.slint` | Native Slint vector `WelcomeHeroGraphic`, `ScanningEmptyBoxGraphic` & `CircularGaugeRing` | Slint UI |
| `clearframe/ui/components/wizard_sidebar.slint` | Soft periwinkle-blue left mode rail (`Duplicates`, `Similar Photos`, `Select Folders`, `Scan Settings`) | Slint UI |
| `clearframe/ui/components/welcome_stage.slint` | Stage 0 landing screen with vector duplicate cards illustration & `Get Started` CTA | Slint UI |
| `clearframe/ui/components/folder_select_stage.slint` | Stage 1 drive & folder checklist (`Select All`, `+ Select Folder`, `Settings`, `Back`/`Scan`) | Slint UI |
| `clearframe/ui/components/scanning_stage.slint` | Stage 2 circular emerald % gauge, `Elapsed time`, `Found` card & live photo grid | Slint UI |
| `clearframe/ui/components/results_sidebar.slint` | Stage 3 left sidebar (`Size | Quantity` tabs, `Auto select ▾`, `Select all groups`, `Group 1..N`, totals) | Slint UI |
| `clearframe/ui/components/results_views.slint` | Stage 3 `ResultsGridCard` & 4-row metadata `ResultsDetailRow` with visual diff highlights | Slint UI |
| `clearframe/ui/components/results_footer.slint` | Stage 3 bottom-right `Selected: N (Size)`, Trash scope popover menu & primary `Remove` CTA | Slint UI |
| `clearframe/ui/components/results_stage.slint` | Stage 3 workspace combining `BatchDeleteStrip`, `ResultsSidebar`, search/view switcher & 3 views | Slint UI |
| `clearframe/ui/components/folders_modal.slint` | Dedicated Scan Folders import & selection popup modal | Slint UI |
| `clearframe/ui/components/settings_modal.slint` | Unified Settings popup modal (Detection Engine, Offline Vision AI, 1–100%, Safety Guards) | Slint UI |
| `clearframe/ui/components/overlay_wipe.slint` | Interactive split-wipe image overlay comparison canvas | Slint UI |
| `clearframe/ui/components/inline_details.slint` | Inline `Keep` vs `Compare` metadata diff & quick file actions inside preview panel | Slint UI |
| `clearframe/ui/components/large_viewer.slint` | Large View lightbox with mouse-wheel zoom, drag pan, Open App, Open With & Folder reveal | Slint UI |
| `clearframe/ui/components/batch_strip.slint` | Always-visible per-section Batch Delete strip (`All`, `Duplicates`, `Similar`, `Selected`) | Slint UI |
| `clearframe/ui/components/toast.slint` | Auto-dismissing light-glass ToastBanner for Recycle Bin confirmation & warning feedback | Slint UI |
| `clearframe/ui/components/*.slint` | Reusable Slint controls (`titlebar`, `group_row`, `studio_stage`, `dialogs`, `overlays`) | Slint UI |
| `clearframe/ui/app.slint` | Frameless 4-stage soft-blue wizard `AppWindow` shell with keyboard shortcuts & dialogs | Slint UI |
| `.github/workflows/rust-ci.yml` | Single unified Windows CI (`fmt`, `clippy`, `test`, `clearframe.exe`) & auto GitHub Release | CI/CD |
| `docs/PERFORMANCE_BOTTLENECKS.md` | Bengali audit & step-by-step fix roadmap for scanning/UI performance bottlenecks | Docs |
| `docs/DEEP_OPTIMIZATION_AUDIT.md` | Deep full-project optimization audit (OPT-01 to OPT-09 across CPU, memory, I/O, UI & build) | Docs |
| `src/components/common/*` | Centralized simulator UI primitives (`Button`, `IconButton`, `SafeImage`, `SegmentedTabs`, `AlertCallout`) | UI Simulator |
| `src/components/BatchDeleteStrip.tsx` | Always-visible per-section Batch Delete bar (`All`, `Duplicates`, `Similar`, `Selected`) | UI Simulator |
| `src/components/wizard/*` | 4-stage guided wizard simulator (`WizardSidebar`, `WelcomeStage`, `FolderSelectStage`, `ScanningStage`, `ResultsStage`) | UI Simulator |
| `src/*` | Guided 4-stage ClearFrame `v0.3.8` React UI simulator with Grid, Details & Compare modes | UI Simulator |
