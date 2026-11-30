use crate::domain::{DuplicateGroup, FileIdentity, GroupMember, ImageEntry, MatchKind};
use crate::fs_walker::read_file_identity;
use crate::hashing::compute_reclaimable_bytes;
use crate::hashing::exif_orient::read_jpeg_exif_orientation;
use image::ImageReader;
use rayon::prelude::*;
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

const PARTIAL_SLICE_BYTES: usize = 16 * 1024;
const FULL_HASH_BUF_BYTES: usize = 128 * 1024;

type PartialHashResult = (usize, Option<[u8; 32]>, Option<[u8; 32]>);
type FullHashResult = (usize, Option<[u8; 32]>, Option<(u32, u32)>);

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

    // Stage 3: Full-content streaming BLAKE3 (128 KiB buffer) + image dimension read
    let fulls: Vec<FullHashResult> = full_candidates
        .par_iter()
        .filter(|_| !cancel.load(Ordering::Relaxed))
        .map(|&idx| {
            let path = &entries[idx].path;
            let full = entries[idx].full_blake3.or_else(|| hash_full(path, cancel));
            let dims = if entries[idx].width > 0 {
                Some((entries[idx].width, entries[idx].height))
            } else {
                read_oriented_dimensions(path)
            };
            (idx, full, dims)
        })
        .collect();

    let mut by_full: HashMap<[u8; 32], Vec<usize>> = HashMap::new();
    for (idx, full, dims) in fulls {
        if let Some((w, h)) = dims {
            entries[idx].width = w;
            entries[idx].height = h;
        }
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
        let verified_idxs = if byte_verify_exact {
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

        // Lazy NTFS FileIdentity lookup ONLY on confirmed exact-duplicate candidates
        for &idx in &verified_idxs {
            if entries[idx].identity.is_none() {
                entries[idx].identity = read_file_identity(&entries[idx].path);
            }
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

fn read_oriented_dimensions(path: &Path) -> Option<(u32, u32)> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let (w, h) = reader.into_dimensions().ok()?;
    if matches!(read_jpeg_exif_orientation(path), 5..=8) {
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
    let mut hasher = blake3::Hasher::new();
    let mut buf = vec![0u8; PARTIAL_SLICE_BYTES];

    let Ok(head_read) = read_up_to(&mut file, &mut buf) else {
        return (None, None);
    };
    hasher.update(&buf[..head_read]);

    let tail_offset = size_bytes - PARTIAL_SLICE_BYTES as u64;
    if file.seek(SeekFrom::Start(tail_offset)).is_err() {
        return (None, None);
    }
    let Ok(tail_read) = read_up_to(&mut file, &mut buf) else {
        return (None, None);
    };
    hasher.update(&buf[..tail_read]);

    (Some(*hasher.finalize().as_bytes()), None)
}

fn hash_full(path: &Path, cancel: &AtomicBool) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = vec![0u8; FULL_HASH_BUF_BYTES];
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
}

fn files_byte_identical(a: &Path, b: &Path) -> bool {
    let (Ok(fa), Ok(fb)) = (File::open(a), File::open(b)) else {
        return false;
    };
    let mut ra = BufReader::with_capacity(FULL_HASH_BUF_BYTES, fa);
    let mut rb = BufReader::with_capacity(FULL_HASH_BUF_BYTES, fb);
    let mut ba = vec![0u8; FULL_HASH_BUF_BYTES];
    let mut bb = vec![0u8; FULL_HASH_BUF_BYTES];
    loop {
        let (Ok(na), Ok(nb)) = (ra.read(&mut ba), rb.read(&mut bb)) else {
            return false;
        };
        if na != nb || ba[..na] != bb[..nb] {
            return false;
        }
        if na == 0 {
            return true;
        }
    }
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
        let tmp = std::env::temp_dir().join("clearframe_exact_test");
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
}
