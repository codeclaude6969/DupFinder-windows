# Prism Architecture

Prism is a Windows desktop duplicate and perceptual similar image finder built with **Rust + Slint**.

## Layer Boundaries
- **Domain (`prism/src/domain/`)**: Pure data structures (`ScanConfig`, `ImageEntry`, `DuplicateGroup`, `MatchKind`, `AutoSelectRule`, `CleanupOutcome`). Zero UI or filesystem side effects.
- **Filesystem Walker (`prism/src/fs_walker/`)**: Windows-safe recursive traversal using `walkdir`. Enforces reparse-point/junction exclusion, OneDrive/cloud placeholder avoidance, zero-byte and system path exclusion, and NTFS file identity (`volume_serial` + `file_index`) extraction for hard-link deduplication.
- **Hashing & Perceptual Grouping (`prism/src/hashing/`)**:
  - Exact matching: Size bucketing -> 16 KiB partial BLAKE3 -> full-content BLAKE3 verification.
  - Perceptual similarity: 9×8 grayscale 64-bit dHash + Hamming distance clustering against the user's similarity threshold (`75%..=99%`).
- **Safety & Cleanup (`prism/src/safety/`)**: Pre-deletion revalidation (exists, size, mtime, file identity), per-volume Recycle Bin support check (blocking silent permanent deletion on UNC/network shares), last-copy group protection, and `trash::delete` execution.
- **App Controller (`prism/src/app/`)**: Background worker threads with throttled 80ms progress batching to keep the Slint UI thread responsive.
- **Slint UI (`prism/ui/`)**: Light-theme desktop interface consuming shared tokens in `prism/ui/theme.slint`.
- **React Simulator (`src/`)**: Disposable browser-based interactive UI simulator for validating light-theme layout, perceptual threshold filtering, side-by-side image comparison, and safety workflows.
