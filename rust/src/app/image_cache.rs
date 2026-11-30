use crate::hashing::exif_orient::{apply_exif_orientation, read_jpeg_exif_orientation};
use image::io::Limits;
use image::ImageReader;
use slint::{Image, Rgba8Pixel, SharedPixelBuffer};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

const MAX_THUMBS_CACHED: usize = 300;
const MAX_PREVIEWS_CACHED: usize = 24;
const MAX_DECODE_DIM: u32 = 20_000;
const MAX_DECODE_ALLOC_BYTES: u64 = 160 * 1024 * 1024;

thread_local! {
    static UI_IMAGE_CACHE: RefCell<ImageCache> = RefCell::new(ImageCache::default());
}

pub fn with_ui_image_cache<R>(f: impl FnOnce(&mut ImageCache) -> R) -> R {
    UI_IMAGE_CACHE.with(|cell| f(&mut cell.borrow_mut()))
}

#[derive(Default)]
pub struct ImageCache {
    epoch: u64,
    thumbs: HashMap<PathBuf, Image>,
    previews: HashMap<PathBuf, Image>,
    failed: HashSet<PathBuf>,
}

impl ImageCache {
    pub fn sync_epoch(&mut self, epoch: u64) {
        if self.epoch != epoch {
            self.clear();
            self.epoch = epoch;
        }
    }

    pub fn clear(&mut self) {
        self.thumbs.clear();
        self.previews.clear();
        self.failed.clear();
    }

    pub fn load_thumbnail(&mut self, path: &Path) -> Image {
        if self.failed.contains(path) {
            return Image::default();
        }
        if let Some(cached) = self.thumbs.get(path) {
            return cached.clone();
        }
        if self.thumbs.len() >= MAX_THUMBS_CACHED {
            self.thumbs.clear();
        }
        match decode_scaled_slint_image(path, 220) {
            Some(img) => {
                self.thumbs.insert(path.to_path_buf(), img.clone());
                img
            }
            None => {
                self.failed.insert(path.to_path_buf());
                Image::default()
            }
        }
    }

    pub fn load_preview(&mut self, path: &Path) -> Image {
        if self.failed.contains(path) {
            return Image::default();
        }
        if let Some(cached) = self.previews.get(path) {
            return cached.clone();
        }
        if self.previews.len() >= MAX_PREVIEWS_CACHED {
            self.previews.clear();
        }
        match decode_scaled_slint_image(path, 1100) {
            Some(img) => {
                self.previews.insert(path.to_path_buf(), img.clone());
                img
            }
            None => {
                self.failed.insert(path.to_path_buf());
                Image::default()
            }
        }
    }
}

fn decode_scaled_slint_image(path: &Path, max_dim: u32) -> Option<Image> {
    let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    reader.limits(limits);

    let decoded = reader.decode().ok()?;
    let orientation = read_jpeg_exif_orientation(path);
    let normalized = apply_exif_orientation(decoded, orientation);
    let resized = normalized.thumbnail(max_dim, max_dim);
    let rgba = resized.to_rgba8();
    let (w, h) = (rgba.width(), rgba.height());
    let expected_len = (w as usize).checked_mul(h as usize)?.checked_mul(4)?;
    if w == 0 || h == 0 || rgba.as_raw().len() != expected_len {
        return None;
    }
    let buffer = SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(rgba.as_raw(), w, h);
    Some(Image::from_rgba8(buffer))
}
