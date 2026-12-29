use crate::domain::{ImageEntry, VisionDescriptor};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};

const CACHE_MAGIC: &[u8; 8] = b"PRSM0003";
const MAX_CACHE_ENTRIES: usize = 250_000;
const MAX_KEY_BYTES: usize = 32_768;

const FLAG_PARTIAL: u8 = 0x01;
const FLAG_FULL: u8 = 0x02;
const FLAG_PERCEPTUAL: u8 = 0x04;
const FLAG_VISION: u8 = 0x08;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CachedSignature {
    pub size_bytes: u64,
    pub modified_epoch_secs: u64,
    pub width: u32,
    pub height: u32,
    pub partial_hash: Option<[u8; 32]>,
    pub full_blake3: Option<[u8; 32]>,
    pub dhash: Option<u64>,
    pub v_dhash: Option<u64>,
    pub phash: Option<u64>,
    pub vision: Option<VisionDescriptor>,
}

#[derive(Debug, Default)]
pub struct SignatureCache {
    entries: HashMap<String, CachedSignature>,
}

impl SignatureCache {
    pub fn load_default() -> Self {
        if cfg!(test) {
            return Self::default();
        }
        let Some(path) = default_cache_path() else {
            return Self::default();
        };
        Self::load_from_path(&path)
    }

    pub fn save_default(&self) -> std::io::Result<()> {
        if cfg!(test) {
            return Ok(());
        }
        let Some(path) = default_cache_path() else {
            return Ok(());
        };
        self.save_to_path(&path)
    }

    pub fn load_from_path(path: &Path) -> Self {
        const MAX_CACHE_FILE_BYTES: u64 = 256 * 1024 * 1024;
        let Ok(mut file) = File::open(path) else {
            return Self::default();
        };
        if file
            .metadata()
            .is_ok_and(|m| m.len() > MAX_CACHE_FILE_BYTES)
        {
            return Self::default();
        }
        let mut data = Vec::new();
        if file.read_to_end(&mut data).is_err() {
            return Self::default();
        }
        Self::decode_binary(&data).unwrap_or_default()
    }

    pub fn save_to_path(&self, path: &Path) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let tmp_path = path.with_extension("bin.tmp");
        {
            let file = File::create(&tmp_path)?;
            let mut writer = BufWriter::new(file);
            self.write_binary(&mut writer)?;
            writer.flush()?;
        }
        if path.exists() {
            let _ = fs::remove_file(path);
        }
        fs::rename(&tmp_path, path)
    }

    /// Populates unchanged `ImageEntry` records from disk cache so repeat scans skip decoding.
    pub fn apply_to_entries(&self, entries: &mut [ImageEntry]) -> usize {
        if self.entries.is_empty() {
            return 0;
        }
        let mut hits = 0usize;
        for entry in entries {
            if entry.modified_epoch_secs == 0 {
                continue;
            }
            let key = cache_path_key(&entry.path);
            let Some(cached) = self.entries.get(&key) else {
                continue;
            };
            if cached.size_bytes != entry.size_bytes
                || cached.modified_epoch_secs != entry.modified_epoch_secs
            {
                continue;
            }
            if entry.width == 0 && cached.width > 0 {
                entry.width = cached.width;
                entry.height = cached.height;
            }
            if entry.partial_hash.is_none() {
                entry.partial_hash = cached.partial_hash;
            }
            if entry.full_blake3.is_none() {
                entry.full_blake3 = cached.full_blake3;
            }
            if entry.dhash.is_none() {
                entry.dhash = cached.dhash;
            }
            if entry.v_dhash.is_none() {
                entry.v_dhash = cached.v_dhash;
            }
            if entry.phash.is_none() {
                entry.phash = cached.phash;
            }
            if entry.vision.is_none() {
                entry.vision = cached.vision;
            }
            hits += 1;
        }
        hits
    }

    /// Inserts or updates newly computed signatures, returning count of changed cache records.
    pub fn upsert_from_entries(&mut self, entries: &[ImageEntry]) -> usize {
        let mut changed = 0usize;
        for entry in entries {
            if entry.modified_epoch_secs == 0 {
                continue;
            }
            let has_any = entry.partial_hash.is_some()
                || entry.full_blake3.is_some()
                || entry.phash.is_some()
                || entry.vision.is_some();
            if !has_any {
                continue;
            }

            let key = cache_path_key(&entry.path);
            let next = CachedSignature {
                size_bytes: entry.size_bytes,
                modified_epoch_secs: entry.modified_epoch_secs,
                width: entry.width,
                height: entry.height,
                partial_hash: entry.partial_hash,
                full_blake3: entry.full_blake3,
                dhash: entry.dhash,
                v_dhash: entry.v_dhash,
                phash: entry.phash,
                vision: entry.vision,
            };

            if let Some(prev) = self.entries.get(&key) {
                if *prev == next {
                    continue;
                }
            } else if self.entries.len() >= MAX_CACHE_ENTRIES {
                continue;
            }
            self.entries.insert(key, next);
            changed += 1;
        }
        changed
    }

    fn write_binary(&self, w: &mut impl Write) -> std::io::Result<()> {
        w.write_all(CACHE_MAGIC)?;
        let count = (self.entries.len().min(MAX_CACHE_ENTRIES)) as u32;
        w.write_all(&count.to_le_bytes())?;

        for (key, sig) in self.entries.iter().take(count as usize) {
            let key_bytes = key.as_bytes();
            let key_len = key_bytes.len().min(MAX_KEY_BYTES) as u32;
            w.write_all(&key_len.to_le_bytes())?;
            w.write_all(&key_bytes[..key_len as usize])?;
            w.write_all(&sig.size_bytes.to_le_bytes())?;
            w.write_all(&sig.modified_epoch_secs.to_le_bytes())?;
            w.write_all(&sig.width.to_le_bytes())?;
            w.write_all(&sig.height.to_le_bytes())?;

            let has_perceptual =
                sig.dhash.is_some() && sig.v_dhash.is_some() && sig.phash.is_some();
            let mut flags = 0u8;
            if sig.partial_hash.is_some() {
                flags |= FLAG_PARTIAL;
            }
            if sig.full_blake3.is_some() {
                flags |= FLAG_FULL;
            }
            if has_perceptual {
                flags |= FLAG_PERCEPTUAL;
            }
            if sig.vision.is_some() {
                flags |= FLAG_VISION;
            }
            w.write_all(&[flags])?;

            if let Some(p) = &sig.partial_hash {
                w.write_all(p)?;
            }
            if let Some(f) = &sig.full_blake3 {
                w.write_all(f)?;
            }
            if has_perceptual {
                w.write_all(&sig.dhash.unwrap_or(0).to_le_bytes())?;
                w.write_all(&sig.v_dhash.unwrap_or(0).to_le_bytes())?;
                w.write_all(&sig.phash.unwrap_or(0).to_le_bytes())?;
            }
            if let Some(v) = &sig.vision {
                write_i8_slice(w, &v.luma_structure)?;
                write_i8_slice(w, &v.spatial_chroma)?;
                write_i8_slice(w, &v.color_palette)?;
                write_i8_slice(w, &v.edge_structure)?;
                w.write_all(&[v.mean_luma])?;
            }
        }
        Ok(())
    }

    fn decode_binary(data: &[u8]) -> Option<Self> {
        if data.len() < 12 || &data[..8] != CACHE_MAGIC {
            return None;
        }
        let mut pos = 8usize;
        let count = (read_u32(data, &mut pos)? as usize).min(MAX_CACHE_ENTRIES);
        let mut entries = HashMap::with_capacity(count.min(4096));

        for _ in 0..count {
            let key_len = read_u32(data, &mut pos)? as usize;
            if key_len > MAX_KEY_BYTES {
                return None;
            }
            let end = pos.checked_add(key_len)?;
            let key_bytes = data.get(pos..end)?;
            pos = end;
            let key = String::from_utf8_lossy(key_bytes).into_owned();

            let size_bytes = read_u64(data, &mut pos)?;
            let modified_epoch_secs = read_u64(data, &mut pos)?;
            let width = read_u32(data, &mut pos)?;
            let height = read_u32(data, &mut pos)?;
            let flags = *data.get(pos)?;
            pos += 1;

            let partial_hash = if (flags & FLAG_PARTIAL) != 0 {
                Some(read_fixed_u8::<32>(data, &mut pos)?)
            } else {
                None
            };
            let full_blake3 = if (flags & FLAG_FULL) != 0 {
                Some(read_fixed_u8::<32>(data, &mut pos)?)
            } else {
                None
            };
            let (dhash, v_dhash, phash) = if (flags & FLAG_PERCEPTUAL) != 0 {
                (
                    Some(read_u64(data, &mut pos)?),
                    Some(read_u64(data, &mut pos)?),
                    Some(read_u64(data, &mut pos)?),
                )
            } else {
                (None, None, None)
            };
            let vision = if (flags & FLAG_VISION) != 0 {
                Some(VisionDescriptor {
                    luma_structure: read_fixed_i8::<16>(data, &mut pos)?,
                    spatial_chroma: read_fixed_i8::<32>(data, &mut pos)?,
                    color_palette: read_fixed_i8::<16>(data, &mut pos)?,
                    edge_structure: read_fixed_i8::<32>(data, &mut pos)?,
                    mean_luma: {
                        let b = *data.get(pos)?;
                        pos += 1;
                        b
                    },
                })
            } else {
                None
            };

            entries.insert(
                key,
                CachedSignature {
                    size_bytes,
                    modified_epoch_secs,
                    width,
                    height,
                    partial_hash,
                    full_blake3,
                    dhash,
                    v_dhash,
                    phash,
                    vision,
                },
            );
        }

        Some(Self { entries })
    }
}

pub fn default_cache_path() -> Option<PathBuf> {
    if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
        if !local_app_data.is_empty() {
            return Some(
                PathBuf::from(local_app_data)
                    .join("Prism")
                    .join("signature_cache.bin"),
            );
        }
    }
    if let Some(xdg) = std::env::var_os("XDG_CACHE_HOME") {
        if !xdg.is_empty() {
            return Some(
                PathBuf::from(xdg)
                    .join("Prism")
                    .join("signature_cache.bin"),
            );
        }
    }
    std::env::var_os("HOME").map(|home| {
        PathBuf::from(home)
            .join(".cache")
            .join("Prism")
            .join("signature_cache.bin")
    })
}

pub fn cache_path_key(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let clean = if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{unc}")
    } else if let Some(local) = raw.strip_prefix(r"\\?\") {
        local.to_string()
    } else {
        raw.into_owned()
    };
    if cfg!(windows) {
        clean.to_lowercase()
    } else {
        clean
    }
}

fn write_i8_slice(w: &mut impl Write, slice: &[i8]) -> std::io::Result<()> {
    let bytes: Vec<u8> = slice.iter().map(|&v| v as u8).collect();
    w.write_all(&bytes)
}

fn read_u32(data: &[u8], pos: &mut usize) -> Option<u32> {
    let end = pos.checked_add(4)?;
    let bytes: [u8; 4] = data.get(*pos..end)?.try_into().ok()?;
    *pos = end;
    Some(u32::from_le_bytes(bytes))
}

fn read_u64(data: &[u8], pos: &mut usize) -> Option<u64> {
    let end = pos.checked_add(8)?;
    let bytes: [u8; 8] = data.get(*pos..end)?.try_into().ok()?;
    *pos = end;
    Some(u64::from_le_bytes(bytes))
}

fn read_fixed_u8<const N: usize>(data: &[u8], pos: &mut usize) -> Option<[u8; N]> {
    let end = pos.checked_add(N)?;
    let out: [u8; N] = data.get(*pos..end)?.try_into().ok()?;
    *pos = end;
    Some(out)
}

fn read_fixed_i8<const N: usize>(data: &[u8], pos: &mut usize) -> Option<[i8; N]> {
    let end = pos.checked_add(N)?;
    let slice = data.get(*pos..end)?;
    *pos = end;
    let mut out = [0i8; N];
    for (dst, &src) in out.iter_mut().zip(slice) {
        *dst = src as i8;
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::RecycleSupport;

    fn sample_entry(path: PathBuf, size: u64, mtime: u64) -> ImageEntry {
        ImageEntry {
            id: 1,
            path,
            file_name: "photo.jpg".to_string(),
            size_bytes: size,
            modified_epoch_secs: mtime,
            width: 4000,
            height: 3000,
            format_label: "JPG".to_string(),
            identity: None,
            partial_hash: Some([1u8; 32]),
            full_blake3: Some([2u8; 32]),
            dhash: Some(0xDEAD_BEEF_0000_0001),
            v_dhash: Some(0xDEAD_BEEF_0000_0002),
            phash: Some(0xDEAD_BEEF_0000_0003),
            vision: Some(VisionDescriptor {
                luma_structure: [-12; 16],
                spatial_chroma: [24; 32],
                color_palette: [7; 16],
                edge_structure: [-33; 32],
                mean_luma: 142,
            }),
            recycle_support: RecycleSupport::Supported,
        }
    }

    #[test]
    fn roundtrip_disk_cache_hits_unchanged_and_misses_modified_files() {
        let tmp = std::env::temp_dir().join("prism_sig_cache_test");
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let cache_file = tmp.join("signature_cache.bin");
        let img_path = tmp.join("sample.jpg");

        let mut writer_cache = SignatureCache::default();
        let computed = vec![sample_entry(img_path.clone(), 123_456, 1_700_000_123)];
        assert_eq!(writer_cache.upsert_from_entries(&computed), 1);
        assert_eq!(writer_cache.upsert_from_entries(&computed), 0);
        writer_cache.save_to_path(&cache_file).unwrap();

        let loaded = SignatureCache::load_from_path(&cache_file);
        let mut target = vec![ImageEntry {
            id: 9,
            path: img_path.clone(),
            file_name: "sample.jpg".to_string(),
            size_bytes: 123_456,
            modified_epoch_secs: 1_700_000_123,
            width: 0,
            height: 0,
            format_label: "JPG".to_string(),
            identity: None,
            partial_hash: None,
            full_blake3: None,
            dhash: None,
            v_dhash: None,
            phash: None,
            vision: None,
            recycle_support: RecycleSupport::Supported,
        }];
        assert_eq!(loaded.apply_to_entries(&mut target), 1);
        assert_eq!(target[0].width, 4000);
        assert_eq!(target[0].full_blake3, Some([2u8; 32]));
        assert_eq!(target[0].phash, Some(0xDEAD_BEEF_0000_0003));
        assert_eq!(target[0].vision.unwrap().mean_luma, 142);

        let mut modified = vec![ImageEntry {
            modified_epoch_secs: 1_700_000_999,
            partial_hash: None,
            full_blake3: None,
            dhash: None,
            v_dhash: None,
            phash: None,
            vision: None,
            ..target[0].clone()
        }];
        assert_eq!(loaded.apply_to_entries(&mut modified), 0);
        assert!(modified[0].full_blake3.is_none());

        let _ = fs::remove_dir_all(&tmp);
    }
}
