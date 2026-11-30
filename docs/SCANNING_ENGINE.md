# Scanning & Matching Engine

## Crates Used
- `jwalk` — Multi-threaded parallel filesystem traversal with `follow_links(false)` and worker-thread `process_read_dir` directory pruning + zero-alloc extension filtering.
- `windows-sys` — Windows file attribute checks (`FILE_ATTRIBUTE_REPARSE_POINT`, `FILE_ATTRIBUTE_OFFLINE`, `FILE_ATTRIBUTE_RECALL_ON_OPEN`, `FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS`), lazy NTFS hard-link identity (`GetFileInformationByHandle`), and cached volume type checks (`GetDriveTypeW`).
- `blake3` — Multi-stage SIMD-accelerated cryptographic hashing for exact duplicate confirmation.
- `image` — Content-guessed format decoding (`ImageReader::with_guessed_format`) and image header dimension reads.
- `rayon` — Parallel CPU-bound hashing across cores.
- `trash` — Moves confirmed files safely to the Windows Recycle Bin.
- `rfd` — Native Windows folder picker dialog.

## Parallel Filesystem Walk (`clearframe/src/fs_walker/mod.rs`)
1. **Root Overlap Deduplication**: Nested or duplicate roots are normalized upfront so files are never scanned twice.
2. **Parallel Tree Pruning**: `jwalk` worker threads prune protected Windows folders (`Windows`, `Program Files`, `$Recycle.Bin`, `System Volume Information`), symlinks, NTFS directory junctions, and cloud placeholders *before* descending, and drop non-image filenames with zero heap allocation.
3. **Cached Drive Checks & Lazy NTFS Identity**: `GetDriveTypeW` is cached per drive prefix, and `GetFileInformationByHandle` (`CreateFile` open) is deferred strictly to matched duplicate groups instead of every unique file on disk.

## Exact Duplicate Pipeline (`clearframe/src/hashing/exact.rs`)
1. **Size Bucketing**: Files with unique byte sizes are skipped with zero disk reads.
2. **Head + Tail Partial BLAKE3**: Hashes the first 16 KiB and last 16 KiB to reject same-size non-duplicates; files `<= 32 KiB` complete their full BLAKE3 hash in a single read pass.
3. **Full Streaming BLAKE3**: Streams 128 KiB chunks in parallel across cores for cryptographic confirmation.
4. **Optional Byte-by-Byte Verification**: `byte_verify_exact` performs a direct byte comparison against the anchor file.
5. **Lazy NTFS Hard-Link Deduplication**: Groups sharing `(dwVolumeSerialNumber, nFileIndex)` count as one physical file and report `0 B` extra reclaimable space.

## Hybrid Similar Image Model (`perceptual.rs`, `vision_ai.rs`, `hybrid.rs` & `exif_orient.rs`)
1. **Exact-Sibling Decode Deduplication**: When `full_blake3` matches across exact copies, only one representative image is decoded and its perceptual + Vision AI descriptors are copied to identical siblings.
2. **EXIF Orientation Normalization**: Parses JPEG EXIF Orientation (`0x0112`, values `1..=8`) and normalizes rotation/flip before feature extraction.
3. **Multi-Index Candidate Retrieval (`O(N log N)`)**: Queries three complementary BK-Trees simultaneously (**2D-DCT `pHash`**, **Horizontal `dHash`**, and **64-bit `Vision-LSH`**) so cropped, color-graded, or exposure-edited variants are never missed by a single index.
4. **5-Signal Hybrid Model (`hybrid.rs`, 100% offline & free)**:
   - **Perceptual Structure (`40%`)**: 2D-DCT `pHash` + Horizontal/Vertical `dHash`.
   - **Sobel HOG Edge Orientations (`28%`)**: captures local geometry invariant to exposure/contrast.
   - **4×4 Luma Structure (`14%`)** + **Opponent Chroma & Hue-Chroma Palette (`18%`)**: eliminates false positives across differently colored scenes.
   - Includes **horizontal-mirror recovery** (when palette matches) and a **structural mismatch guard**.
5. **1%–100% Threshold & Instant Re-Grouping**: Anchors groups on highest-resolution masters in `AppState.cached_entries` and ranks members by similarity descending.
