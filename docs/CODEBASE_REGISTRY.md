# Codebase Registry

| Path | Role | Owner |
| --- | --- | --- |
| `Cargo.toml` | Authoritative package version & Rust dependencies | Core Build |
| `build.rs` | Compiles `ui/app.slint` with `fluent-light` style | Core Build |
| `rust/src/main.rs` | Slint `AppWindow` bootstrap, image loading & callback wiring | App Shell |
| `rust/src/domain/types.rs` | Shared domain models, folder entries, diagnostics | Domain |
| `rust/src/fs_walker/mod.rs` | Windows-safe directory walker, root normalization, drive/hardlink checks | Filesystem |
| `rust/src/hashing/exact.rs` | Size -> head+tail BLAKE3 -> full BLAKE3 -> byte-verify exact pipeline | Hashing |
| `rust/src/hashing/exif_orient.rs` | Pure-Rust JPEG EXIF orientation parser & normalizer | Hashing |
| `rust/src/hashing/perceptual.rs` | 64-bit dHash + 64-bit DCT pHash + BK-Tree spatial index | Hashing |
| `rust/src/hashing/mod.rs` | Exact + perceptual coordinator & cached threshold re-grouping | Hashing |
| `rust/src/safety/mod.rs` | Pre-deletion revalidation, Recycle Bin checks, last-copy guard | Safety |
| `rust/src/app/controller.rs` | Background scan threads, entry cache & batched UI updates | Orchestration |
| `ui/theme/tokens.slint` | Authoritative Slint Light Theme design tokens | UI Theme |
| `ui/components/*.slint` | Reusable Slint controls, folder panel, filter bar, rows, inspector, dialogs | Slint UI |
| `ui/app.slint` | Main Slint `AppWindow` layout | Slint UI |
| `.github/workflows/rust-ci.yml` | Windows CI build, fmt, clippy, test & artifact upload | CI/CD |
| `.github/workflows/release.yml` | Tagged Windows release packaging reading `Cargo.toml` version | CI/CD |
| `src/*` | Disposable React light-theme UI simulator | UI Simulator |
