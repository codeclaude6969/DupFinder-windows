# Codebase Registry

| Path | Role | Owner |
| --- | --- | --- |
| `rust/Cargo.toml` | Authoritative package version & Rust dependencies | Core Build |
| `rust/build.rs` | Compiles `rust/ui/app.slint` (`fluent-light`) and embeds `rust/assets/clearframe.ico` on Windows | Core Build |
| `rust/assets/clearframe.*` | Multi-size Windows `.ico` (`.exe`) and `256×256` `.png` (Slint taskbar & titlebar icon) | Assets |
| `rust/src/main.rs` | Slint `AppWindow` bootstrap, window controls, native drag-and-drop import & callback wiring | App Shell |
| `rust/src/domain/types.rs` | Shared domain models, folder entries, diagnostics | Domain |
| `rust/src/fs_walker/mod.rs` | Parallel `jwalk` traversal, directory pruning, root normalization, drive/hardlink checks | Filesystem |
| `rust/src/hashing/exact.rs` | Size -> head+tail BLAKE3 -> full BLAKE3 (128 KiB) -> byte-verify + lazy hardlink check | Hashing |
| `rust/src/hashing/exif_orient.rs` | Pure-Rust JPEG EXIF orientation parser & normalizer | Hashing |
| `rust/src/hashing/perceptual.rs` | Single-pass 32×32 luma, h/v dHash + `OnceLock` DCT pHash, aspect guard & BK-Tree | Hashing |
| `rust/src/hashing/vision_ai.rs` | Pure-Rust offline Vision AI (HOG edge descriptor, Vision-LSH, mirror check, chroma, palette) | Hashing |
| `rust/src/hashing/hybrid.rs` | 5-signal Hybrid Model scoring (DCT pHash + H/V dHash + HOG + Luma + Color) | Hashing |
| `rust/src/hashing/mod.rs` | Exact + 4-tree Hybrid AI coordinator, chunked progress & 1%–100% cached re-grouping | Hashing |
| `rust/src/safety/mod.rs` | Pre-deletion revalidation, Recycle Bin checks, last-copy guard | Safety |
| `rust/src/app/controller.rs` | Background scan threads, entry cache & filter state | Orchestration |
| `rust/src/app/image_cache.rs` | UI-thread EXIF-aware cached thumbnail & preview loader (`image` crate) | Presentation |
| `rust/src/app/presenter.rs` | Reusable Rust-to-Slint view-model mapper & formatters | Presentation |
| `rust/ui/theme/tokens.slint` | Authoritative Slint Light Theme design tokens | UI Theme |
| `rust/ui/components/button.slint` | Unified Slint `AppButton` & `AppIconButton` controls (`Primary`, `Secondary`, `SoftDanger`, `Danger`, `Subtle`) | Slint UI |
| `rust/ui/components/icons.slint` | Crisp vector `Path` icons (`FolderIcon`, `SettingsIcon`, `TrashIcon`, `PlayIcon`, `StopIcon`, `CloseIcon`) | Slint UI |
| `rust/ui/components/common.slint` | Centralized Slint UI primitives (`SurfaceCard`, `SubtleBox`, `EmptyStateBox`, `AlertBanner`, `LabeledRangeSlider`) | Slint UI |
| `rust/ui/components/folders_modal.slint` | Dedicated Scan Folders import & selection popup modal | Slint UI |
| `rust/ui/components/settings_modal.slint` | Unified Settings popup modal (Detection Engine, Offline Vision AI, 1–100%, Safety Guards) | Slint UI |
| `rust/ui/components/*.slint` | Reusable Slint controls (`titlebar`, `filter_bar`, `folder_panel`, `group_browser`, `inspector_pane`, `dialogs`) | Slint UI |
| `rust/ui/app.slint` | Frameless root `AppWindow` shell (sidebar-free 2-pane workspace) | Slint UI |
| `.github/workflows/rust-ci.yml` | Single unified Windows CI (`fmt`, `clippy`, `test`, `clearframe.exe`) & auto GitHub Release | CI/CD |
| `src/components/common/*` | Centralized simulator UI primitives (`Button`, `IconButton`, `SafeImage`, `SegmentedTabs`, `AlertCallout`) | UI Simulator |
| `src/*` | Disposable React light-theme UI simulator | UI Simulator |
