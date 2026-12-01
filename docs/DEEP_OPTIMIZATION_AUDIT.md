# ClearFrame Deep Full-Project Optimization Audit

Full-codebase performance, memory, allocation, concurrency, and UI responsiveness audit across `clearframe/src/`, `clearframe/ui/`, `clearframe/Cargo.toml`, and `.github/workflows/rust-ci.yml`.
This report covers **newly discovered remaining optimization opportunities** after Bottlenecks #1–#7 (tracked in `docs/PERFORMANCE_BOTTLENECKS.md`).

---

## Executive Summary

| Priority | ID | Subsystem | Issue | Estimated Impact |
| --- | --- | --- | --- | --- |
| **P0** | OPT-01 | `main.rs`, `hashing/mod.rs` | Synchronous UI-thread `regroup_from_cache()` + full binary cache load/save per threshold slider tick | Eliminates 200ms–3s+ UI freezes while dragging threshold slider |
| **P0** | OPT-02 | `app/image_cache.rs` | Full-res decode for 220px thumbnails, single-thread decode serialization, stale preview work, `.clear()` cache cliff | 10×–20× faster JPEG thumbnail pop-in; eliminates cache-wipe stutters |
| **P0** | OPT-03 | `app/presenter.rs`, `main.rs` | Full `VecModel` rebuild + `DuplicateGroup` deep clone (`ag.clone()`) + linear scan on every click/checkbox/keystroke | Cuts per-interaction UI latency & eliminates `ListView` scroll jumps |
| **P1** | OPT-04 | `hashing/perceptual.rs`, `vision_ai.rs` | Redundant 64×64 re-downsample, 160+ KiB stack buffers, `to_vec()` alloc, ~3,844 `atan2`/`sqrt` calls/image | ~2×–3× faster perceptual + Vision AI feature extraction |
| **P1** | OPT-05 | `hashing/cache.rs` | 4 temporary `Vec<u8>` heap allocs per entry on save, double `cache_path_key()` allocs, SipHash, no stale eviction | 4×–10× faster cache serialization; prevents 250k saturation |
| **P1** | OPT-06 | `hashing/bktree.rs`, `cluster.rs`, `exact.rs`, `hybrid.rs` | ~`4N` heap `Vec`s in BK-Trees, 1-item `Vec` allocs for unique sizes, SipHash on BLAKE3 digests, duplicate `vision_component_scores` | Eliminates ~50k–150k small heap allocs; faster clustering & exact bucketing |
| **P2** | OPT-07 | `fs_walker/mod.rs`, `exif_orient.rs` | Sequential multi-root walk, `128 KiB` heap buffer alloc per JPEG in `read_jpeg_fast_info`, repeated `File::open` fallback | Lower allocator churn & faster JPEG header probing |
| **P2** | OPT-08 | `domain/types.rs`, `exact.rs`, `cluster.rs` | `ImageEntry` (~300+ B) heap `String` duplication (`format_label`, `file_name`) and full cloning into `GroupMember` | ~25–45 MB lower RAM at 100k scanned images |
| **P3** | OPT-09 | `ui/components/*.slint`, `Cargo.toml` | `FolderPanel` non-virtualized `for`, reactive slider spam, `SharedPixelBuffer` double copy, release profile tuning | Smoother UI bindings & smaller release binary |

---

## P0 — Critical UI Responsiveness & Decode Bottlenecks

### OPT-01: Synchronous UI-Thread Re-Grouping & Disk Cache I/O on Settings/Slider Changes
- **Locations:**
  - `clearframe/src/main.rs:206-253` (`on_settings_changed`, lines `231-233`)
  - `clearframe/src/app/controller.rs:139-147` (`AppState::regroup_from_cache`)
  - `clearframe/src/hashing/mod.rs:90-131` (`regroup_cached_entries`)
  - `clearframe/ui/components/common.slint:111-114` (`LabeledRangeSlider` fires `value-changed` on every drag step)
- **Problem:**
  1. When `perceptual_ready == true`, dragging the Similarity Threshold slider from `88%` to `70%` emits `settings-changed` **18 times**. Each tick executes `guard.regroup_from_cache()` **synchronously on the Slint UI thread** while holding `Mutex<AppState>`.
  2. Inside `regroup_cached_entries`, ClearFrame rebuilds exact groups, builds and queries 4 BK-Trees, calls `populate_matched_entry_metadata` (Win32 `File::open` + `GetFileInformationByHandle` syscalls), AND executes `SignatureCache::load_default()` (`hashing/mod.rs:123`)—reading and parsing the entire `%LOCALAPPDATA%\ClearFrame\signature_cache.bin` from disk on every single slider tick!
- **Fix Plan:**
  1. Route **all** `cluster_changed` regroup operations through a debounced (~120 ms) background `spawn_background_regroup` with a monotonic `regroup_gen: AtomicU64` + `cancel_flag` so stale slider ticks cancel immediately.
  2. Remove `SignatureCache::load_default()` / `save_default()` from `regroup_cached_entries` when `compute_missing_perceptual_signatures` computed `0` new signatures (zero disk I/O during threshold drags).

### OPT-02: Full-Res Thumbnail Decoding, Single-Thread Worker Blocking & Cache-Wipe Cliff
- **Locations:** `clearframe/src/app/image_cache.rs:14-15, 136-149, 177-272`
- **Problem:**
  1. **No EXIF Thumbnail Fast Path for UI Thumbnails (`image_cache.rs:244-260`):** `decode_scaled_rgba_buffer` calls `ImageReader::decode()` at full 12–48 MP camera resolution even when `max_dim == THUMB_MAX_DIM (220)`, then runs `normalized.thumbnail(220, 220)` (Lanczos3 over up to 72 MB RAM).
  2. **Single-Core Serial Worker (`image_cache.rs:177-223`):** One worker thread decodes all thumbnails and previews sequentially; a single 50 MB TIFF/PNG stalls all thumbnails behind it.
  3. **No Cancellation for Abandoned Group Previews (`image_cache.rs:198-206`):** Worker only checks `epoch` (which increments only on scan/recycle), not a `selection_gen: AtomicU64`. Rapidly clicking across 10 groups leaves stale `1100px` preview decodes running to completion.
  4. **100% Cache-Clear Cliff (`image_cache.rs:138-146`):** Hitting `MAX_THUMBS_CACHED (300)` or `MAX_PREVIEWS_CACHED (24)` calls `self.thumbs.clear()` / `self.previews.clear()`, evicting even the currently visible images and triggering immediate re-decoding.
  5. **Extra Resize + Copy (`image_cache.rs:260-270`):** `thumbnail()` runs even if `w <= max_dim && h <= max_dim`, and `to_rgba8()` allocates a buffer that `SharedPixelBuffer::clone_from_slice` copies again.
- **Fix Plan:**
  1. For `max_dim <= THUMB_MAX_DIM` on JPEGs, reuse `read_jpeg_fast_info` + IFD1 EXIF thumbnail (`>= 160px`, aspect within `±2%` of `SOF0..SOF2`) before falling back to full decode.
  2. Use `FilterType::Triangle` when downscaling large previews (`> 2000px`), and skip `.thumbnail()` when `w <= max_dim && h <= max_dim`.
  3. Add `selection_gen: Arc<AtomicU64>` (incremented on group/candidate change) to drop stale queued `Preview` requests, and use bounded LRU (`VecDeque` pop-front) instead of `.clear()`.

### OPT-03: Full Model Reconstruction & `DuplicateGroup` Deep-Clone on Every UI Action
- **Locations:**
  - `clearframe/src/app/presenter.rs:27-193` (`sync_window_from_state`, line `118`: `ag.clone()`)
  - `clearframe/src/main.rs:258-327` (`on_filter_changed`, `on_search_changed`, `on_apply_auto_select`, `on_select_group`, `on_select_candidate`, `on_toggle_member_selection`)
  - `clearframe/src/app/controller.rs:149-177, 196-209` (`filtered_groups`, `summary_counts`)
- **Problem:**
  1. Every click on a candidate copy (`on_select_candidate`), every checkbox toggle (`on_toggle_member_selection`), and every search keystroke (`on_search_changed`) calls `sync_window_from_state`, which rebuilds `folder_items`, `group_items`, and `active_group_members` `VecModel`s from scratch.
  2. Replacing `window.set_group_items(...)` and `window.set_active_group_members(...)` forces Slint `ListView` to tear down/recreate delegates and can reset scroll offsets when toggling a single checkbox.
  3. `presenter.rs:118` executes **`ag.clone()`**, deep-cloning the full `DuplicateGroup` (`Vec<GroupMember>`, `ImageEntry`, `PathBuf`, `String`) on every UI click.
  4. `on_search_changed` executes un-debounced linear string search allocating `.to_string_lossy().to_ascii_lowercase()` for every member path on every typed character.
  5. `apply_decoded_image_to_window` (`presenter.rs:206-213`) runs `guard.filtered_groups()` (full search + filter over all groups) on every decoded thumbnail/preview callback just to locate `selected_group_id`!
- **Fix Plan:**
  1. Split `sync_window_from_state` into granular updates:
     - `on_select_candidate` -> `sync_inspector_only` (updates only `focused_entry_id`, previews, and `ComparisonMetadata`).
     - `on_toggle_member_selection` -> update `selected_file_count`/`reclaimable_label`, mutate single row via `Model::set_row_data` on `active_group_members` & `group_items`, plus `sync_inspector_only`.
     - `on_select_group` -> `sync_active_group_only` (do not rebuild `folder_items` or `group_items`).
  2. In `apply_decoded_image_to_window`, look up `guard.groups.iter().find(|g| g.group_id == id)` directly (`O(G)` without `filtered_groups()` `Vec` alloc or search string matching).
  3. Avoid `ag.clone()` by extracting only lightweight `SharedString` display metadata + paths under the lock.

---

## P1 — High-Impact Hashing, Clustering & Cache Optimization

### OPT-04: Redundant 64×64 Pass, 160+ KiB Stack Arrays, Heap `to_vec()` & Per-Pixel Trig
- **Locations:**
  - `clearframe/src/hashing/perceptual.rs:104-116, 139-269, 351-353`
  - `clearframe/src/hashing/vision_ai.rs:28-76, 164-293, 318-339`
- **Problem:**
  1. **Double 64×64 Pass:** `perceptual.rs:104` produces a 64×64 `RgbImage`, then:
     - `downsample_to_32x32_luma` (`perceptual.rs:250`) calls `downsample_to_64x64_rgb_image` **again**, hitting `rgb.clone()` (`12 KiB` alloc/copy).
     - `extract_vision_descriptor` (`vision_ai.rs:29`) calls `downsample_to_64x64_rgb`, copying the 64×64 `u8` buffer into `RgbPlanes` (`3 × 4096 × f32` = **48 KiB** stack frame).
  2. **Oversized `[f64; 4096]` Accumulators (`perceptual.rs:141-144`, `vision_ai.rs:193-196`):** Uses `4 × 4096` `f64`/`u32` arrays (**112 KiB** on worker thread stacks) when `u32` accumulators (`3 × 4096 × u32` = 48 KiB, zero `f64` casts) handle `u8` sums up to 16M samples per bucket without overflow.
  3. **Heap Allocation in `compute_phash_from_grid` (`perceptual.rs:351-353`):** `let mut ac = coeffs[1..64].to_vec(); ac.sort_by(...)` allocates a `Vec<f32>` on the heap for every image instead of stack `[f32; 63]` + `select_nth_unstable_by(31, f32::total_cmp)`.
  4. **~3,844 `sqrt` + `atan2` Calls per Image (`vision_ai.rs:320-337`):** `compute_hog_quadrants` computes `sqrt()` and `gy.atan2(gx)` for every `62×62` pixel.
- **Fix Plan:**
  1. Add `luma_32x32_from_rgb64(raw: &[u8])` and `extract_vision_from_rgb64(raw: &[u8])` taking the single 64×64 `&[u8]` slice directly—zero `RgbImage::clone()`, zero `RgbPlanes`.
  2. Replace `coeffs[1..64].to_vec()` + full sort with stack `[f32; 63]` + `select_nth_unstable_by(31, f32::total_cmp)`.
  3. Replace `atan2` in `compute_hog_quadrants` with exact slope-comparison sector binning (`|gy| vs |gx| * tan(22.5°)` and `tan(67.5°)`), and filter `gx * gx + gy * gy <= 0.25` before calling `.sqrt()`.
  4. Switch `sr`/`sg`/`sb` downsampling accumulators from `[f64; 4096]` to `[u32; 4096]`.

### OPT-05: `SignatureCache` Heap Churn During Save/Lookup & Unbounded Stale Entries
- **Locations:** `clearframe/src/hashing/cache.rs:60-65, 94, 145, 163-165, 172-223, 328-347`
- **Problem:**
  1. **`write_i8_slice` Allocates `Vec<u8>` 4× Per Entry (`cache.rs:344-347`):** Saving 50,000 cached images triggers **200,000 tiny `Vec<u8>` heap allocations** (`write_binary` lines `216-219`).
  2. **Double Path Key Construction (`cache.rs:94, 145, 328-342`):** Both `apply_to_entries` and `upsert_from_entries` allocate and `.to_lowercase()` `cache_path_key(&entry.path)` for every image (`2N` string heap allocs).
  3. **Un-sized `read_to_end` (`cache.rs:60-61`):** `Vec::new()` repeatedly reallocates and grows while reading multi-MB `signature_cache.bin`.
  4. **Cache Saturation (`cache.rs:163-165`):** Once `entries.len() >= 250_000`, deleted/moved files are never pruned, silently preventing any new files from being cached.
- **Fix Plan:**
  1. Replace `write_i8_slice` with a zero-alloc fixed `[u8; 32]` stack buffer (`for (d, &s) in buf.iter_mut().zip(slice) { *d = s as u8; }`).
  2. Pre-allocate `Vec::with_capacity(file.metadata().map_or(0, |m| m.len() as usize))` in `load_from_path`.
  3. Compute normalized path keys once (or check `upsert_from_entries` only for indices marked dirty in `hash_and_group_images`).
  4. Track a `last_seen_gen: u32` or evict oldest/missing roots when `len >= MAX_CACHE_ENTRIES`.

### OPT-06: Pointer-Based `BkTree` Allocations, Unique-Size `Vec` Churn, SipHash & Redundant Scoring
- **Locations:**
  - `clearframe/src/hashing/bktree.rs:8-12, 52-80`
  - `clearframe/src/hashing/cluster.rs:50-75, 100-105`
  - `clearframe/src/hashing/exact.rs:33-42, 59-77, 91-103, 145`
  - `clearframe/src/hashing/hybrid.rs:67-89`
- **Problem:**
  1. **4 Pointer-Heavy `BkTree`s (`bktree.rs:8-12`, `cluster.rs:50-53`):** Each `BkNode` owns a `children: Vec<(u8, BkNode)>`. For `N = 20,000` images, 4 trees perform up to **~80,000 heap `Vec` allocations** with pointer-chasing recursion that defeats CPU cache prefetching.
  2. **Unique-Size Heap `Vec` Waste (`exact.rs:33-42`):** `by_size: HashMap<u64, Vec<usize>>` allocates a heap `Vec<usize>` for **every unique file size** (~85–95% of photos!) only to drop singletons on line `40`. Same occurs in `by_partial` and `by_full`.
  3. **Cryptographic `SipHash 1-3` on Pre-Hashed Keys:** `exact.rs` (`[u8; 32]`, `(u64, [u8; 32])`, `u64`, `(u32, u64)`) and `cache.rs` use `std::collections::HashMap` default `SipHash`, double-hashing 32-byte BLAKE3 cryptographic digests.
  4. **Redundant `vision_component_scores` Calls (`hybrid.rs:67-68, 74, 83`):** `vision_similarity_ratio` internally calls `vision_component_scores`, repeating 4 `cosine_i8` loops already executed one line earlier (both for direct and flipped checks).
- **Fix Plan:**
  1. Flatten `BkTree` into an arena (`Vec<FlatBkNode>` + child/sibling `u32` indices) or add **Multi-Index Hashing (MIH)** (`4 × 16-bit` tables) for small radii (`d <= 15`) to eliminate ~80k heap allocs and accelerate candidate lookup.
  2. In `exact.rs`, sort `(size_bytes, idx)` in a single `Vec` (or use `enum Bucket { One(usize), Many(Vec<usize>) }`) for **zero heap allocations on unique sizes**, paired with a lightweight 15-line pure-Rust `BuildHasher` (FX/FNV/BLAKE3-prefix passthrough).
  3. Add `vision_similarity_from_scores(&VisionScores) -> f32` in `vision_ai.rs` and reuse `direct_scores` / `flip_scores` in `hybrid.rs`.

---

## P2 — Filesystem Traversal, I/O Buffers & Memory Footprint

### OPT-07: Sequential Multi-Root Walk & Per-JPEG `128 KiB` Buffer Re-Allocation
- **Locations:**
  - `clearframe/src/fs_walker/mod.rs:90-192, 205, 236`
  - `clearframe/src/hashing/exif_orient.rs:24-36, 196`
  - `clearframe/src/hashing/perceptual.rs:68-96`
- **Problem:**
  1. `fs_walker` iterates `for root in &clean_roots` sequentially; multiple drives/folders do not overlap I/O.
  2. Inside `par_iter()` (`fs_walker/mod.rs:205`), `is_protected_path(&path)` re-scans all path components per image even though `root` and `process_read_dir` already pruned protected directories; when `!skip_reparse_points`, `fs::canonicalize(&path)` (`236`) issues an extra Win32 path-resolution syscall per file.
  3. `read_jpeg_fast_info` (`exif_orient.rs:26`) heap-allocates `vec![0u8; 128 * 1024]` (`128 KiB`) on **every JPEG** instead of reusing a `thread_local!` buffer, and `parse_tiff_exif` (`196`) copies `exif_thumbnail` to a heap `Vec<u8>` before `perceptual.rs` validates dimensions/aspect ratio.
- **Fix Plan:**
  1. Reuse a `thread_local! RefCell<[u8; 128 * 1024]>` in `read_jpeg_fast_info` and read incrementally (e.g., 16 KiB initial read, growing to 128 KiB only if `SOF`/IFD1 wasn't found yet).
  2. Validate `main_dims` vs thumbnail aspect ratio before cloning `exif_thumbnail` bytes, and pass the already-parsed orientation/buffer cleanly on fallback.
  3. Skip redundant per-file `is_protected_path` component walks when `root` and `process_read_dir` already enforce protected-segment pruning.

### OPT-08: `ImageEntry` Struct Bloat & Duplicated Heap Strings in RAM
- **Locations:**
  - `clearframe/src/domain/types.rs:88-105` (`ImageEntry`)
  - `clearframe/src/hashing/exact.rs:150`, `clearframe/src/hashing/cluster.rs:146`
  - `clearframe/src/app/controller.rs:28-29`
- **Problem:**
  1. Every `ImageEntry` stores `format_label: String` (a separate heap allocation just for `"JPG"`/`"PNG"`) and `file_name: String` (duplicating the tail of `path: PathBuf`).
  2. `AppState.cached_entries` retains all `N` entries (`~300+ B` + heap strings each), and `find_exact_groups` / `cluster_similar_hybrid` clone entire `ImageEntry` values into every `GroupMember` (`exact.rs:150`, `cluster.rs:146`).
- **Fix Plan:**
  1. Replace `format_label: String` with a 1-byte `Copy` `ImageFormatLabel` enum (`&'static str`), eliminating `N` heap string allocations.
  2. Derive `file_name` via `path.file_name()` (or store `Arc<ImageEntry>` / index handles inside `GroupMember`) to cut RAM usage and eliminate deep entry clones across `groups`.

---

## P3 — Slint UI Bindings & Release Binary Profile

### OPT-09: Slint UI Binding & Release Build Micro-Optimizations
- **Locations:**
  - `clearframe/ui/components/folder_panel.slint:44` (`for folder in root.folders` inside `ScrollView` rather than `ListView`)
  - `clearframe/ui/components/common.slint:111-114` (`LabeledRangeSlider` fires callback on every drag pixel)
  - `clearframe/Cargo.toml:34-37` (`[profile.release]`)
- **Problem & Fix:**
  1. **`FolderPanel` Virtualization (`folder_panel.slint:44`):** Switching `ScrollView { FolderPanel }` to a `ListView` prevents eager instantiation if dozens/hundreds of folders are queued.
  2. **Slider Drag Throttling (`common.slint:111`):** Guard `if Math.round(val) != root.value` before emitting `value-changed` (already partly helped by `int` rounding, but Slint fires `changed(float)` continuously on sub-integer mouse moves) and debounce in Rust (`OPT-01`).
  3. **Release Binary (`Cargo.toml:34-37`):** Consider `panic = "abort"` in `[profile.release]` to strip Windows unwind tables and shrink `clearframe.exe` (keep `lto = "thin"`, `codegen-units = 1`, `strip = true`).

---

## Recommended Implementation Order
1. **Batch A (Immediate UI & Thumbnail Speed):** `OPT-01` (async debounced regroup + no disk cache reload on drag) -> `OPT-02` (EXIF thumb fast path + LRU + `selection_gen`) -> `OPT-03` (delta UI sync, eliminate `ag.clone()`).
2. **Batch B (Zero-Alloc Hashing & Cache):** `OPT-04` (single 64×64 slice, stack `pHash`, branchless HOG) -> `OPT-05` (`write_i8_slice` stack buffer, cache pruning) -> `OPT-06` (arena/MIH BK-Tree, single-`Vec` size bucketing, fast `BuildHasher`).
3. **Batch C (Memory & Polish):** `OPT-07`, `OPT-08`, `OPT-09`.
