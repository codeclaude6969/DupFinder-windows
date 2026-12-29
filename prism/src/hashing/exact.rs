use crate::domain::{DuplicateGroup, FileIdentity, GroupMember, ImageEntry, MatchKind};
use crate::fs_walker::populate_matched_entry_metadata;
use crate::hashing::compute_reclaimable_bytes;
use crate::hashing::exif_orient::{orientation_swaps_axes, read_jpeg_fast_info};
use image::metadata::Orientation;
use image::{ImageDecoder, ImageReader};
use rayon::prelude::*;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

const PARTIAL_SLICE_BYTES: usize = 16 * 1024;
const FULL_HASH_BUF_BYTES: usize = 128 * 1024;

type PartialHashResult = (usize, Option<[u8; 32]>, Option<[u8; 32]>);
type FullHashResult = (usize, Option<[u8; 32]>);

thread_local! {
    static HASH_IO_BUF: RefCell<Vec<u8>> = RefCell::new(vec![0u8; FULL_HASH_BUF_BYTES]);
    static CMP_IO_BUF: RefCell<Vec<u8>> = RefCell::new(vec![0u8; FULL_HASH_BUF_BYTES]);
}

pub fn find_exact_groups(
    entries: &mut [ImageEntry],
    dedupe_hardlinks: bool,
    byte_verify_exact: bool,
    cancel: &AtomicBool,
    next_group_id: &mut u64,
) -> Vec<DuplicateGroup> {
    // Stage 1: Exact byte size pre-filter (zero file I/O for unique sizes)
    let mut by_size: HashMap<u64, Vec<usize>> = HashMap::new();
    for (idx, entry) in entries.iter().enumerate() {
        by_size.entry(entry.size_bytes).or_default().push(idx);
    }

    let size_candidates: Vec<usize> = by_size
        .into_values()
        .filter(|idxs| idxs.len() > 1)
        .flatten()
        .collect();

    // Stage 2: Partial BLAKE3 over head (16 KiB) + tail (16 KiB).
    // Files <= 32 KiB are hashed completely in one pass so Stage 3 skips re-reading them.
    let partials: Vec<PartialHashResult> = size_candidates
        .par_iter()
        .filter(|_| !cancel.load(Ordering::Relaxed))
        .map(|&idx| {
            let entry = &entries[idx];
            if let (Some(p), f) = (entry.partial_hash, entry.full_blake3) {
                return (idx, Some(p), f);
            }
            let (partial, full) = hash_partial_or_small(&entry.path, entry.size_bytes);
            (idx, partial, full)
        })
        .collect();

    let mut by_partial: HashMap<(u64, [u8; 32]), Vec<usize>> = HashMap::new();
    for (idx, partial, full) in partials {
        if let Some(f) = full {
            entries[idx].full_blake3 = Some(f);
        }
        if let Some(h) = partial {
            entries[idx].partial_hash = Some(h);
            by_partial
                .entry((entries[idx].size_bytes, h))
                .or_default()
                .push(idx);
        }
    }

    let full_candidates: Vec<usize> = by_partial
        .into_values()
        .filter(|idxs| idxs.len() > 1)
        .flatten()
        .collect();

    // Stage 3: Full-content streaming BLAKE3 using thread-local 128 KiB I/O buffers
    let fulls: Vec<FullHashResult> = full_candidates
        .par_iter()
        .filter(|_| !cancel.load(Ordering::Relaxed))
        .map(|&idx| {
            let full = entries[idx]
                .full_blake3
                .or_else(|| hash_full(&entries[idx].path, cancel));
            (idx, full)
        })
        .collect();

    let mut by_full: HashMap<[u8; 32], Vec<usize>> = HashMap::new();
    for (idx, full) in fulls {
        if let Some(h) = full {
            entries[idx].full_blake3 = Some(h);
            by_full.entry(h).or_default().push(idx);
        }
    }

    let mut groups = Vec::new();
    for idxs in by_full.into_values() {
        if idxs.len() < 2 {
            continue;
        }

        // Optional Stage 4: Strict byte-by-byte verification against the anchor file
        let mut verified_idxs = if byte_verify_exact {
            let anchor = &entries[idxs[0]].path;
            let mut kept = vec![idxs[0]];
            for &idx in &idxs[1..] {
                if files_byte_identical(anchor, &entries[idx].path) {
                    kept.push(idx);
                }
            }
            kept
        } else {
            idxs
        };

        if verified_idxs.len() < 2 {
            continue;
        }
        verified_idxs.sort_by(|&a, &b| {
            entries[a]
                .modified_epoch_secs
                .cmp(&entries[b].modified_epoch_secs)
                .then_with(|| {
                    let la = entries[a].path.as_os_str().len();
                    let lb = entries[b].path.as_os_str().len();
                    la.cmp(&lb)
                })
                .then_with(|| entries[a].path.cmp(&entries[b].path))
        });

        // Read image dimensions & EXIF orientation once per unique full_blake3 group and copy
        let group_dims = verified_idxs
            .iter()
            .find_map(|&idx| {
                (entries[idx].width > 0 && entries[idx].height > 0)
                    .then_some((entries[idx].width, entries[idx].height))
            })
            .or_else(|| read_oriented_dimensions(&entries[verified_idxs[0]].path));

        // Lazy FileIdentity, mtime, and Recycle Bin lookup ONLY on confirmed duplicates
        if let Some((w, h)) = group_dims {
            for &idx in &verified_idxs {
                if entries[idx].width == 0 || entries[idx].height == 0 {
                    entries[idx].width = w;
                    entries[idx].height = h;
                }
            }
        }
        for &idx in &verified_idxs {
            populate_matched_entry_metadata(&mut entries[idx]);
        }

        let mut seen_identities: HashSet<(u32, u64)> = HashSet::new();
        let mut physical_copies = 0usize;
        let mut members = Vec::with_capacity(verified_idxs.len());

        for idx in verified_idxs {
            let entry = entries[idx].clone();
            let is_hardlink_sibling = if dedupe_hardlinks {
                match entry.identity {
                    Some(FileIdentity {
                        volume_serial,
                        file_index,
                        ..
                    }) => !seen_identities.insert((volume_serial, file_index)),
                    None => false,
                }
            } else {
                false
            };
            if !is_hardlink_sibling {
                physical_copies += 1;
            }
            members.push(GroupMember {
                entry,
                similarity_pct: 100,
                hamming_distance: 0,
                selected_for_removal: false,
                is_hardlink_sibling,
            });
        }

        if physical_copies > 1 {
            let reclaimable = compute_reclaimable_bytes(&members);
            groups.push(DuplicateGroup {
                group_id: *next_group_id,
                kind: MatchKind::Exact,
                similarity_pct: 100,
                reclaimable_bytes: reclaimable,
                members,
            });
            *next_group_id += 1;
        }
    }

    groups
}

fn read_up_to(file: &mut File, buf: &mut [u8]) -> std::io::Result<usize> {
    let mut total = 0usize;
    while total < buf.len() {
        let n = file.read(&mut buf[total..])?;
        if n == 0 {
            break;
        }
        total += n;
    }
    Ok(total)
}

fn is_jpeg_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            ext.eq_ignore_ascii_case("jpg")
                || ext.eq_ignore_ascii_case("jpeg")
                || ext.eq_ignore_ascii_case("jpe")
                || ext.eq_ignore_ascii_case("jfif")
        })
}

fn read_oriented_dimensions(path: &Path) -> Option<(u32, u32)> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        read_oriented_dimensions_inner(path)
    }))
    .ok()
    .flatten()
}

fn read_oriented_dimensions_inner(path: &Path) -> Option<(u32, u32)> {
    let jpeg_info = if is_jpeg_extension(path) {
        read_jpeg_fast_info(path)
    } else {
        None
    };
    if let Some((orient, (w, h))) = jpeg_info
        .as_ref()
        .and_then(|i| i.main_dims.map(|d| (i.orientation, d)))
    {
        if w == 0 || h == 0 {
            return None;
        }
        return Some(if matches!(orient, 5..=8) {
            (h, w)
        } else {
            (w, h)
        });
    }

    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let mut decoder = reader.into_decoder().ok()?;
    let (w, h) = decoder.dimensions();
    if w == 0 || h == 0 {
        return None;
    }
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let swaps_axes = orientation_swaps_axes(orientation)
        || jpeg_info.is_some_and(|i| matches!(i.orientation, 5..=8));
    if swaps_axes {
        Some((h, w))
    } else {
        Some((w, h))
    }
}

fn hash_partial_or_small(path: &Path, size_bytes: u64) -> (Option<[u8; 32]>, Option<[u8; 32]>) {
    if size_bytes <= (PARTIAL_SLICE_BYTES as u64) * 2 {
        let no_cancel = AtomicBool::new(false);
        let full = hash_full(path, &no_cancel);
        return (full, full);
    }

    let Ok(mut file) = File::open(path) else {
        return (None, None);
    };

    HASH_IO_BUF.with(|cell| {
        let mut guard = cell.borrow_mut();
        let buf = &mut guard[..PARTIAL_SLICE_BYTES];
        let mut hasher = blake3::Hasher::new();

        let Ok(head_read) = read_up_to(&mut file, buf) else {
            return (None, None);
        };
        hasher.update(&buf[..head_read]);

        let tail_offset = size_bytes - PARTIAL_SLICE_BYTES as u64;
        if file.seek(SeekFrom::Start(tail_offset)).is_err() {
            return (None, None);
        }
        let Ok(tail_read) = read_up_to(&mut file, buf) else {
            return (None, None);
        };
        hasher.update(&buf[..tail_read]);

        (Some(*hasher.finalize().as_bytes()), None)
    })
}

fn hash_full(path: &Path, cancel: &AtomicBool) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    HASH_IO_BUF.with(|cell| {
        let mut buf = cell.borrow_mut();
        let mut hasher = blake3::Hasher::new();
        loop {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let n = file.read(&mut buf).ok()?;
            if n == 0 {
                break;
            }
            hasher.update(&buf[..n]);
        }
        Some(*hasher.finalize().as_bytes())
    })
}

fn files_byte_identical(a: &Path, b: &Path) -> bool {
    let (Ok(mut fa), Ok(mut fb)) = (File::open(a), File::open(b)) else {
        return false;
    };
    HASH_IO_BUF.with(|cell_a| {
        CMP_IO_BUF.with(|cell_b| {
            let mut ba = cell_a.borrow_mut();
            let mut bb = cell_b.borrow_mut();
            loop {
                let (Ok(na), Ok(nb)) = (read_up_to(&mut fa, &mut ba), read_up_to(&mut fb, &mut bb))
                else {
                    return false;
                };
                if na != nb || ba[..na] != bb[..nb] {
                    return false;
                }
                if na == 0 {
                    return true;
                }
            }
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::RecycleSupport;
    use std::io::Write;
    use std::path::PathBuf;

    fn make_entry(id: u64, path: PathBuf, size: u64) -> ImageEntry {
        ImageEntry {
            id,
            path,
            file_name: format!("f_{id}.bin"),
            size_bytes: size,
            modified_epoch_secs: 100,
            width: 10,
            height: 10,
            format_label: "PNG".to_string(),
            identity: None,
            partial_hash: None,
            full_blake3: None,
            dhash: None,
            v_dhash: None,
            phash: None,
            vision: None,
            recycle_support: RecycleSupport::Supported,
        }
    }

    #[test]
    fn head_tail_and_full_blake3_distinguish_same_size_files() {
        let tmp = std::env::temp_dir().join("prism_exact_test");
        let _ = std::fs::create_dir_all(&tmp);
        let p1 = tmp.join("a.png");
        let p2 = tmp.join("b.png");
        let p3 = tmp.join("c.png");

        let mut payload_a = vec![1u8; 40_000];
        let payload_b = payload_a.clone();
        payload_a[20_000] = 99; // differs only in middle bytes!

        std::fs::File::create(&p1)
            .unwrap()
            .write_all(&payload_b)
            .unwrap();
        std::fs::File::create(&p2)
            .unwrap()
            .write_all(&payload_b)
            .unwrap();
        std::fs::File::create(&p3)
            .unwrap()
            .write_all(&payload_a)
            .unwrap();

        let mut entries = vec![
            make_entry(1, p1, 40_000),
            make_entry(2, p2, 40_000),
            make_entry(3, p3, 40_000),
        ];

        let cancel = AtomicBool::new(false);
        let mut next_id = 1;
        let groups = find_exact_groups(&mut entries, true, true, &cancel, &mut next_id);

        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].members.len(), 2);
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn exact_group_populates_dimensions_from_first_copy() {
        let tmp = std::env::temp_dir().join("prism_exact_dims_test");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let p1 = tmp.join("a.png");
        let p2 = tmp.join("b.png");

        let img = image::RgbImage::new(48, 32);
        img.save(&p1).unwrap();
        std::fs::copy(&p1, &p2).unwrap();
        let size = std::fs::metadata(&p1).unwrap().len();

        let mut e1 = make_entry(1, p1, size);
        let mut e2 = make_entry(2, p2, size);
        e1.width = 0;
        e1.height = 0;
        e2.width = 0;
        e2.height = 0;

        let mut entries = vec![e1, e2];
        let cancel = AtomicBool::new(false);
        let mut next_id = 1;
        let groups = find_exact_groups(&mut entries, true, false, &cancel, &mut next_id);

        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].members[0].entry.width, 48);
        assert_eq!(groups[0].members[0].entry.height, 32);
        assert_eq!(groups[0].members[1].entry.width, 48);
        assert_eq!(groups[0].members[1].entry.height, 32);
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
