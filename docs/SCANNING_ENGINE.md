# Scanning & Matching Engine

## Crates Used
- `jwalk` — Multi-threaded parallel filesystem traversal with `follow_links(false)` and worker-thread `process_read_dir` directory pruning + zero-alloc extension filtering.
- `windows-sys` — Windows file attribute checks (`FILE_ATTRIBUTE_REPARSE_POINT`, `FILE_ATTRIBUTE_OFFLINE`, `FILE_ATTRIBUTE_RECALL_ON_OPEN`, `FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS`), lazy NTFS hard-link identity (`GetFileInformationByHandle`), and cached volume type checks (`GetDriveTypeW`).
- `blake3` — Multi-stage SIMD-accelerated cryptographic hashing for exact duplicate confirmation.
- `image` — Content-guessed format decoding (`ImageReader::with_guessed_format`) and image header dimension reads.
- `rayon` — Parallel CPU-bound hashing across cores.
- `trash` — Moves confirmed files safely to the Windows Recycle Bin.
- `rfd` — Native Windows folder picker dialog.

## Parallel Filesystem Walk (`rust/src/fs_walker/mod.rs`)
1. **Root Overlap Deduplication**: Nested or duplicate roots are normalized upfront so files are never scanned twice.
2. **Parallel Tree Pruning**: `jwalk` worker threads prune protected Windows folders (`Windows`, `Program Files`, `$Recycle.Bin`, `System Volume Information`), symlinks, NTFS directory junctions, and cloud placeholders *before* descending, and drop non-image filenames with zero heap allocation.
3. **Cached Drive Checks & Lazy NTFS Identity**: `GetDriveTypeW` is cached per drive prefix, and `GetFileInformationByHandle` (`CreateFile` open) is deferred strictly to matched duplicate groups instead of every unique file on disk.

## Exact Duplicate Pipeline (`rust/src/hashing/exact.rs`)
1. **Size Bucketing**: Files with unique byte sizes are skipped with zero disk reads.
2. **Head + Tail Partial BLAKE3**: Hashes the first 16 KiB and last 16 KiB to reject same-size non-duplicates; files `<= 32 KiB` complete their full BLAKE3 hash in a single read pass.
3. **Full Streaming BLAKE3**: Streams 128 KiB chunks in parallel across cores for cryptographic confirmation.
4. **Optional Byte-by-Byte Verification**: `byte_verify_exact` performs a direct byte comparison against the anchor file.
5. **Lazy NTFS Hard-Link Deduplication**: Groups sharing `(dwVolumeSerialNumber, nFileIndex)` count as one physical file and report `0 B` extra reclaimable space.

## Perceptual & Offline Vision AI Pipeline (`rust/src/hashing/perceptual.rs`, `vision_ai.rs` & `exif_orient.rs`)
1. **Exact-Sibling Decode Deduplication**: When `full_blake3` matches across exact copies, only one representative image is decoded and its perceptual + Vision AI descriptors are copied to identical siblings.
2. **EXIF Orientation Normalization**: Parses JPEG EXIF Orientation (`0x0112`, values `1..=8`) and normalizes rotation/flip before feature extraction.
3. **Single-Pass Perceptual Fingerprints (`perceptual.rs`)**:
   - **64-bit Horizontal `dHash`** + **64-bit Vertical `v_dhash`** + **64-bit 2D-DCT `pHash`** via `OnceLock`-cached `8×32` cosine lookup over a 32×32 box-averaged luma grid.
4. **Pure-Rust Offline Vision AI (`vision_ai.rs`)** *(100% local, zero downloads, zero paid APIs)*:
   - **2×2 × 8-bin Sobel HOG Edge Descriptor** (`40%` weight): captures shape and structural geometry invariant to brightness/exposure shifts.
   - **4×4 Exposure-Invariant Luma Structure** (`25%` weight) + **4×4 Spatial Opponent Chroma** (`20%` weight) + **16-bin Hue-Chroma Palette** (`15%` weight): prevents false positives between visually different color scenes.
   - Ensemble score when enabled: `55% Offline Vision AI + 45% Dual Perceptual Hash`.
5. **1%–100% Threshold & Resolution-Anchored BK-Tree Clustering**: Anchors clusters on highest-resolution masters in `AppState.cached_entries` so threshold changes across `1%–100%` (both exact & similar matches) re-group instantaneously without re-reading disk.
