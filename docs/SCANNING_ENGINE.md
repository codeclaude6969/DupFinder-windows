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
3. **Parallel Metadata & Lazy Group Evaluation**: `rayon::par_iter()` executes `fs::symlink_metadata` across all cores and Windows I/O queues simultaneously; `GetFileInformationByHandle`, `modified_epoch_secs`, and cached `GetDriveTypeW` (`RecycleSupport`) lookups are deferred strictly to matched duplicate/similar group members via `populate_matched_entry_metadata`.

## Exact Duplicate Pipeline (`clearframe/src/hashing/exact.rs`)
1. **Size Bucketing**: Files with unique byte sizes are skipped with zero disk reads.
2. **Head + Tail Partial BLAKE3**: Hashes the first 16 KiB and last 16 KiB using reusable `thread_local!` 128 KiB worker buffers; files `<= 32 KiB` complete their full BLAKE3 hash in a single read pass.
3. **Full Streaming BLAKE3**: Streams 128 KiB chunks with zero per-file heap allocation across cores; oriented dimensions & EXIF orientation are read once per confirmed `full_blake3` group and copied to siblings.
4. **Optional Byte-by-Byte Verification**: `byte_verify_exact` performs a direct byte comparison against the anchor file using the reusable worker buffers.
5. **Lazy NTFS Hard-Link & Metadata Population**: Groups sharing `(dwVolumeSerialNumber, nFileIndex)` count as one physical file and report `0 B` extra reclaimable space.

## Hybrid Similar Image Model (`perceptual.rs`, `bktree.rs`, `cache.rs`, `vision_ai.rs`, `hybrid.rs` & `exif_orient.rs`)
1. **Persistent Disk Cache & Exact-Sibling Deduplication**: Unchanged `(path, size, mtime)` signatures load from `%LOCALAPPDATA%\ClearFrame\signature_cache.bin`, and when `full_blake3` matches across exact copies, only one representative image is decoded (scheduled largest-first with LPT `par_iter`).
2. **JPEG EXIF Thumbnail Fast Path & Orientation Normalization**: Reads IFD0 EXIF Orientation (`0x0112`), `SOF0..SOF2` dimensions, and IFD1 embedded JPEG thumbnails in one `<= 128 KiB` header read; decodes verified thumbnails (`>= 128×96`, aspect within `±2%`) directly instead of decoding full 12–48 MP JPEGs, falling back safely to `ImageReader::decode()`.
3. **Multi-Index Candidate Retrieval (`O(N log N)`)**: Queries four complementary BK-Trees (`bktree.rs`) simultaneously (**2D-DCT `pHash`**, **Horizontal `dHash`**, **Vertical `dHash`**, and **64-bit `Vision-LSH`**) so cropped, color-graded, or exposure-edited variants are never missed by a single index.
4. **5-Signal Hybrid Model (`hybrid.rs`, 100% offline & free)**:
   - **Perceptual Structure (`40%`)**: 2D-DCT `pHash` + Horizontal/Vertical `dHash`.
   - **Sobel HOG Edge Orientations (`28%`)**: captures local geometry invariant to exposure/contrast.
   - **4×4 Luma Structure (`14%`)** + **Opponent Chroma & Hue-Chroma Palette (`18%`)**: eliminates false positives across differently colored scenes.
   - Includes **horizontal-mirror recovery** (when palette matches) and a **structural mismatch guard**.
5. **1%–100% Threshold & Instant Re-Grouping**: Anchors groups on highest-resolution masters in `AppState.cached_entries` and ranks members by similarity descending.
