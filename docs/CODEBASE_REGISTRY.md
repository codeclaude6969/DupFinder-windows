# Codebase Registry

| Path | Role | Owner |
| --- | --- | --- |
| `prism/Cargo.toml` | Authoritative package version & Rust dependencies | Core Build |
| `prism/build.rs` | Compiles `prism/ui/app.slint` (`fluent-light`) and embeds `prism/assets/prism.ico` on Windows | Core Build |
| `prism/assets/prism.*` | Multi-size Windows `.ico` (`.exe`) and `256×256` `.png` (Slint taskbar & titlebar icon) | Assets |
| `prism/src/main.rs` | Slint `AppWindow` bootstrap, window controls, native drag-and-drop import & callback wiring | App Shell |
| `prism/src/domain/types.rs` | Shared domain models, folder entries, diagnostics | Domain |
| `prism/src/fs_walker/mod.rs` | Parallel `jwalk` traversal, directory pruning, root normalization, drive/hardlink checks | Filesystem |
| `prism/src/hashing/exact.rs` | Size -> head+tail BLAKE3 -> full BLAKE3 (128 KiB) -> byte-verify + lazy hardlink check | Hashing |
| `prism/src/hashing/exif_orient.rs` | Pure-Rust JPEG EXIF orientation, IFD1 thumbnail & SOF0..2 dimension parser | Hashing |
| `prism/src/hashing/bktree.rs` | Burkhard-Keller (BK) Tree for sub-quadratic Hamming range queries | Hashing |
| `prism/src/hashing/perceptual.rs` | EXIF-thumbnail fast path, single-pass 32×32 luma, h/v dHash, DCT pHash & aspect guard | Hashing |
| `prism/src/hashing/vision_ai.rs` | Pure-Rust offline Vision AI (HOG edge descriptor, Vision-LSH, mirror check, chroma, palette) | Hashing |
| `prism/src/hashing/hybrid.rs` | 5-signal Hybrid Model scoring (DCT pHash + H/V dHash + HOG + Luma + Color) | Hashing |
| `prism/src/hashing/cache.rs` | Binary disk signature cache (`%LOCALAPPDATA%\Prism\signature_cache.bin`) | Hashing |
| `prism/src/hashing/cluster.rs` | O(N log N) 4-BK-Tree multi-index candidate retrieval & cluster builder | Hashing |
| `prism/src/hashing/mod.rs` | Exact + Hybrid AI coordinator, disk cache hit/upsert & 1%–100% live re-grouping | Hashing |
| `prism/src/safety/mod.rs` | Pre-deletion revalidation, Recycle Bin checks, last-copy guard | Safety |
| `prism/src/app/batch.rs` | Per-section batch stats (`All`, `Duplicates`, `Similar`, `Selected`), group batch helpers & recycle feedback | Orchestration |
| `prism/src/app/controller.rs` | App state, 4-stage wizard navigation, drive/folder toggles, sorting & group selection | Orchestration |
| `prism/src/app/controller_tests.rs` | Unit tests verifying safe `dismiss_group` next-visible selection and untouched cache | Testing |
| `prism/src/app/events.rs` | Modular Slint callbacks for wizard stages, group batch selection, safe group dismiss & scoped Recycle Bin cleanup | Orchestration |
| `prism/src/app/format.rs` | Centralized byte, elapsed timer, percentage, and UTC timestamp formatters | Presentation |
| `prism/src/app/worker.rs` | Isolated 8 MiB stack scan & regroup background workers with live folder/bytes/elapsed telemetry | Orchestration |
| `prism/src/app/shell.rs` | `com.mirazkbr.prism` AppUserModelID, DWM rounded corners, Explorer reveal, app launch & drive discovery | OS Shell |
| `prism/src/app/image_cache.rs` | Async mpsc-backed EXIF-aware thumbnail, preview & 2400px Large View decoder | Presentation |
| `prism/src/app/presenter.rs` | Reusable Rust-to-Slint view-model mapper, scan preview grid slots, async image applier & diff cues | Presentation |
| `prism/ui/theme.slint` | Authoritative Slint soft-blue & crisp white Light Theme design tokens | UI Theme |
| `prism/ui/components/button.slint` | Unified Slint `AppButton`, `AppIconButton` & `SidebarToggleButton` controls | Slint UI |
| `prism/ui/components/icons.slint` | Crisp vector `Path` icons (`DuplicatesNavIcon`, `SimilarNavIcon`, `SolidFolderIcon`, `GridViewIcon`, `ListViewIcon`, `CompareEyeIcon`, etc.) | Slint UI |
| `prism/ui/components/common.slint` | Centralized Slint UI primitives (`SurfaceCard`, `SubtleBox`, `EmptyStateBox`, `AlertBanner`, `LabeledRangeSlider`) | Slint UI |
| `prism/ui/components/wizard_illustrations.slint` | Native Slint vector `WelcomeHeroGraphic`, `ScanningEmptyBoxGraphic` & `CircularGaugeRing` | Slint UI |
| `prism/ui/components/wizard_sidebar.slint` | Soft periwinkle-blue left mode rail (`Duplicates`, `Similar Photos`, `Select Folders`, `Scan Settings`) | Slint UI |
| `prism/ui/components/welcome_stage.slint` | Stage 0 landing screen with vector duplicate cards illustration & `Get Started` CTA | Slint UI |
| `prism/ui/components/folder_select_stage.slint` | Stage 1 drive & folder checklist (`Select All`, `+ Select Folder`, `Settings`, `Back`/`Scan`) | Slint UI |
| `prism/ui/components/scanning_stage.slint` | Stage 2 circular emerald % gauge, `Elapsed time`, `Found` card & live photo grid | Slint UI |
| `prism/ui/components/results_sidebar.slint` | Stage 3 left sidebar (`Size | Quantity` tabs, `Auto select ▾`, `Select all groups`, `Group 1..N`, totals) | Slint UI |
| `prism/ui/components/results_views.slint` | Stage 3 `ResultsGridCard` & 4-row metadata `ResultsDetailRow` with visual diff highlights | Slint UI |
| `prism/ui/components/results_footer.slint` | Stage 3 bottom-right `Selected: N (Size)`, Trash scope popover menu & primary `Remove` CTA | Slint UI |
| `prism/ui/components/results_stage.slint` | Stage 3 workspace combining `BatchDeleteStrip`, `ResultsSidebar`, search/view switcher & 3 views | Slint UI |
| `prism/ui/components/folders_modal.slint` | Dedicated Scan Folders import & selection popup modal | Slint UI |
| `prism/ui/components/settings_modal.slint` | Unified Settings popup modal (Detection Engine, Offline Vision AI, 1–100%, Safety Guards) | Slint UI |
| `prism/ui/components/overlay_wipe.slint` | Interactive split-wipe image overlay comparison canvas | Slint UI |
| `prism/ui/components/inline_details.slint` | Inline `Keep` vs `Compare` metadata diff & quick file actions inside preview panel | Slint UI |
| `prism/ui/components/large_viewer.slint` | Large View lightbox with mouse-wheel zoom, drag pan, Open App, Open With & Folder reveal | Slint UI |
| `prism/ui/components/batch_strip.slint` | Always-visible per-section Batch Delete strip (`All`, `Duplicates`, `Similar`, `Selected`) | Slint UI |
| `prism/ui/components/toast.slint` | Auto-dismissing light-glass ToastBanner for Recycle Bin confirmation & warning feedback | Slint UI |
| `prism/ui/components/*.slint` | Reusable Slint controls (`titlebar`, `group_row`, `studio_stage`, `dialogs`, `overlays`) | Slint UI |
| `prism/ui/app.slint` | Frameless 4-stage soft-blue wizard `AppWindow` shell with keyboard shortcuts & dialogs | Slint UI |
| `.github/workflows/rust-ci.yml` | Single unified Windows CI (`fmt`, `clippy`, `test`, `prism.exe`) & auto GitHub Release | CI/CD |
| `.github/workflows/auto-update-engines.yml` | Weekly self-updating Cargo engine workflow gated by `fmt`, `clippy`, `test` & release build | CI/CD |
| `.github/actions/setup-avif-windows/action.yml` | Reusable cached static `libdav1d` setup for standalone AVIF decoding on Windows | CI/CD |
| `.github/dependabot.yml` | Weekly grouped PRs for Rust/Slint engines, web preview packages & GitHub Actions | CI/CD |
| `docs/PERFORMANCE_BOTTLENECKS.md` | Bengali audit & step-by-step fix roadmap for scanning/UI performance bottlenecks | Docs |
| `docs/DEEP_OPTIMIZATION_AUDIT.md` | Deep full-project optimization audit (OPT-01 to OPT-09 across CPU, memory, I/O, UI & build) | Docs |
| `src/components/common/*` | Centralized simulator UI primitives (`Button`, `IconButton`, `SafeImage`, `SegmentedTabs`, `AlertCallout`) | UI Simulator |
| `src/components/BatchDeleteStrip.tsx` | Always-visible per-section Batch Delete bar (`All`, `Duplicates`, `Similar`, `Selected`) | UI Simulator |
| `src/components/wizard/*` | 4-stage guided wizard simulator (`WizardSidebar`, `WelcomeStage`, `FolderSelectStage`, `ScanningStage`, `ResultsStage`) | UI Simulator |
| `src/*` | Guided 4-stage Prism `v0.3.8` React UI simulator with Grid, Details & Compare modes | UI Simulator |
