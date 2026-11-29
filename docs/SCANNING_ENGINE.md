# Scanning & Matching Engine

## Crates Used
- `walkdir` — Recursive filesystem traversal with `follow_links(false)`.
- `windows-sys` — Windows file attribute checks (`FILE_ATTRIBUTE_REPARSE_POINT`, `FILE_ATTRIBUTE_OFFLINE`, `FILE_ATTRIBUTE_RECALL_ON_OPEN`, `FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS`), NTFS hard-link identity (`GetFileInformationByHandle`), and volume type checks (`GetDriveTypeW`).
- `blake3` — Multi-stage cryptographic hashing for exact duplicate confirmation.
- `image` — Content-guessed format decoding (`ImageReader::with_guessed_format`) and image header dimension reads.
- `rayon` — Parallel CPU-bound hashing across cores.
- `trash` — Moves confirmed files safely to the Windows Recycle Bin.
- `rfd` — Native Windows folder picker dialog.

## Exact Duplicate Pipeline (`rust/src/hashing/exact.rs`)
1. **Size Bucketing**: Files with unique byte sizes are skipped with zero disk reads.
2. **Head + Tail Partial BLAKE3**: Hashes the first 16 KiB and last 16 KiB to reject files that share identical headers (e.g., EXIF/camera templates) without reading whole files.
3. **Full Streaming BLAKE3**: Streams 64 KiB chunks for full cryptographic verification.
4. **Optional Byte-by-Byte Verification**: `byte_verify_exact` performs a direct byte comparison against the anchor file.
5. **NTFS Hard-Link Deduplication**: Groups sharing `(dwVolumeSerialNumber, nFileIndex)` count as one physical file and report `0 B` extra reclaimable space.

## Perceptual Similar Image Pipeline (`rust/src/hashing/perceptual.rs` & `exif_orient.rs`)
1. **EXIF Orientation Normalization**: Parses JPEG EXIF Orientation (`0x0112`, values `1..=8`) and normalizes rotation/flip before hashing.
2. **Dual Perceptual Fingerprint**:
   - **64-bit dHash**: 9×8 grayscale horizontal gradient comparison.
   - **64-bit 2D-DCT pHash**: 32×32 grayscale downsample -> top-left 8×8 DCT coefficients -> median threshold over 63 AC coefficients.
   - Weighted similarity score: `60% pHash + 40% dHash`.
3. **BK-Tree Spatial Index**: Clusters similar images in sub-quadratic time (`O(N log N)`) and caches signatures in `AppState.cached_entries` so threshold slider changes (`75%–99%`) re-group instantaneously without re-reading disk.
