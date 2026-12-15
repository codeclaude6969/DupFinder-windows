use crate::app::controller::AppState;
use crate::app::presenter::apply_decoded_image_to_window;
use crate::hashing::exif_orient::{
    apply_exif_orientation, parse_jpeg_fast_info, read_jpeg_exif_orientation,
};
use crate::AppWindow;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Limits, RgbImage, RgbaImage};
use slint::{Image, Rgba8Pixel, SharedPixelBuffer, Weak};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;

const MAX_THUMBS_CACHED: usize = 1_500;
const MAX_PREVIEWS_CACHED: usize = 48;
const MAX_LARGE_CACHED: usize = 8;
const MAX_DECODE_DIM: u32 = 16_384;
const MAX_DECODE_ALLOC_BYTES: u64 = 256 * 1024 * 1024;
const MAX_SINGLE_READ_BYTES: u64 = 32 * 1024 * 1024;
const THUMB_MAX_DIM: u32 = 220;
const PREVIEW_MAX_DIM: u32 = 1100;
const LARGE_MAX_DIM: u32 = 2400;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ImageSlotKind {
    Thumbnail,
    Preview,
    Large,
}

struct DecodeRequest {
    epoch: u64,
    kind: ImageSlotKind,
    path: PathBuf,
    weak: Weak<AppWindow>,
    state: Arc<Mutex<AppState>>,
}

struct BoundedImageMap {
    capacity: usize,
    map: HashMap<PathBuf, Image>,
    order: VecDeque<PathBuf>,
}

impl BoundedImageMap {
    fn new(capacity: usize) -> Self {
        Self {
            capacity: capacity.max(1),
            map: HashMap::new(),
            order: VecDeque::new(),
        }
    }

    fn get(&self, path: &Path) -> Option<&Image> {
        self.map.get(path)
    }

    fn insert(&mut self, path: PathBuf, img: Image) {
        if let Some(existing) = self.map.get_mut(&path) {
            *existing = img;
            return;
        }
        while self.map.len() >= self.capacity {
            let Some(oldest) = self.order.pop_front() else {
                break;
            };
            self.map.remove(&oldest);
        }
        self.order.push_back(path.clone());
        self.map.insert(path, img);
    }

    fn clear(&mut self) {
        self.map.clear();
        self.order.clear();
    }
}

thread_local! {
    static UI_IMAGE_CACHE: RefCell<ImageCache> = RefCell::new(ImageCache::new());
}

pub fn with_ui_image_cache<R>(f: impl FnOnce(&mut ImageCache) -> R) -> R {
    UI_IMAGE_CACHE.with(|cell| f(&mut cell.borrow_mut()))
}

pub struct ImageCache {
    epoch: u64,
    shared_epoch: Arc<AtomicU64>,
    thumbs: BoundedImageMap,
    previews: BoundedImageMap,
    large_previews: BoundedImageMap,
    failed: HashSet<PathBuf>,
    in_flight: HashSet<(ImageSlotKind, PathBuf)>,
    preview_sender: Option<mpsc::Sender<DecodeRequest>>,
    thumb_sender: Option<mpsc::Sender<DecodeRequest>>,
}

impl Default for ImageCache {
    fn default() -> Self {
        Self::new()
    }
}

impl ImageCache {
    pub fn new() -> Self {
        Self {
            epoch: 0,
            shared_epoch: Arc::new(AtomicU64::new(0)),
            thumbs: BoundedImageMap::new(MAX_THUMBS_CACHED),
            previews: BoundedImageMap::new(MAX_PREVIEWS_CACHED),
            large_previews: BoundedImageMap::new(MAX_LARGE_CACHED),
            failed: HashSet::new(),
            in_flight: HashSet::new(),
            preview_sender: None,
            thumb_sender: None,
        }
    }

    pub fn sync_epoch(&mut self, epoch: u64) {
        if self.epoch != epoch {
            self.clear();
            self.epoch = epoch;
            self.shared_epoch.store(epoch, Ordering::Relaxed);
        }
    }

    pub fn clear(&mut self) {
        self.thumbs.clear();
        self.previews.clear();
        self.large_previews.clear();
        self.failed.clear();
        self.in_flight.clear();
    }

    pub fn load_or_queue_thumbnail(
        &mut self,
        path: &Path,
        weak: &Weak<AppWindow>,
        state: &Arc<Mutex<AppState>>,
    ) -> Image {
        if self.failed.contains(path) {
            return Image::default();
        }
        if let Some(cached) = self.thumbs.get(path) {
            return cached.clone();
        }
        self.enqueue(ImageSlotKind::Thumbnail, path, weak, state);
        Image::default()
    }

    pub fn load_or_queue_preview(
        &mut self,
        path: &Path,
        weak: &Weak<AppWindow>,
        state: &Arc<Mutex<AppState>>,
    ) -> Image {
        if self.failed.contains(path) {
            return Image::default();
        }
        if let Some(cached) = self.previews.get(path) {
            return cached.clone();
        }
        self.enqueue(ImageSlotKind::Preview, path, weak, state);
        self.thumbs.get(path).cloned().unwrap_or_default()
    }

    pub fn load_or_queue_large_preview(
        &mut self,
        path: &Path,
        weak: &Weak<AppWindow>,
        state: &Arc<Mutex<AppState>>,
    ) -> Image {
        if self.failed.contains(path) {
            return Image::default();
        }
        if let Some(cached) = self.large_previews.get(path) {
            return cached.clone();
        }
        self.enqueue(ImageSlotKind::Large, path, weak, state);
        self.previews
            .get(path)
            .or_else(|| self.thumbs.get(path))
            .cloned()
            .unwrap_or_default()
    }

    fn finish_decode(
        &mut self,
        req_epoch: u64,
        kind: ImageSlotKind,
        path: &Path,
        decoded: Option<SharedPixelBuffer<Rgba8Pixel>>,
    ) -> Option<Image> {
        let key = (kind, path.to_path_buf());
        self.in_flight.remove(&key);
        if req_epoch != self.epoch {
            return None;
        }
        let Some(buffer) = decoded else {
            self.failed.insert(path.to_path_buf());
            return None;
        };
        let img = Image::from_rgba8(buffer);
        match kind {
            ImageSlotKind::Thumbnail => self.thumbs.insert(path.to_path_buf(), img.clone()),
            ImageSlotKind::Preview => self.previews.insert(path.to_path_buf(), img.clone()),
            ImageSlotKind::Large => self.large_previews.insert(path.to_path_buf(), img.clone()),
        }
        Some(img)
    }

    fn enqueue(
        &mut self,
        kind: ImageSlotKind,
        path: &Path,
        weak: &Weak<AppWindow>,
        state: &Arc<Mutex<AppState>>,
    ) {
        let key = (kind, path.to_path_buf());
        if !self.in_flight.insert(key) {
            return;
        }
        let req = DecodeRequest {
            epoch: self.epoch,
            kind,
            path: path.to_path_buf(),
            weak: weak.clone(),
            state: Arc::clone(state),
        };
        let send_ok = match kind {
            ImageSlotKind::Thumbnail => self.ensure_thumb_worker().send(req).is_ok(),
            ImageSlotKind::Preview | ImageSlotKind::Large => {
                self.ensure_preview_worker().send(req).is_ok()
            }
        };
        if !send_ok {
            if matches!(kind, ImageSlotKind::Thumbnail) {
                self.thumb_sender = None;
            } else {
                self.preview_sender = None;
            }
            self.in_flight.remove(&(kind, path.to_path_buf()));
        }
    }

    fn ensure_preview_worker(&mut self) -> &mpsc::Sender<DecodeRequest> {
        if self.preview_sender.is_none() {
            let (tx, rx) = mpsc::channel::<DecodeRequest>();
            let epoch_ref = Arc::clone(&self.shared_epoch);
            let spawn_res = thread::Builder::new()
                .name("clearframe-preview-decode".to_string())
                .stack_size(4 * 1024 * 1024)
                .spawn(move || run_preview_worker(rx, epoch_ref));
            if spawn_res.is_err() {
                let fallback_epoch = Arc::clone(&self.shared_epoch);
                let (ftx, frx) = mpsc::channel::<DecodeRequest>();
                thread::spawn(move || run_preview_worker(frx, fallback_epoch));
                self.preview_sender = Some(ftx);
            } else {
                self.preview_sender = Some(tx);
            }
        }
        self.preview_sender.as_ref().expect("preview sender ready")
    }

    fn ensure_thumb_worker(&mut self) -> &mpsc::Sender<DecodeRequest> {
        if self.thumb_sender.is_none() {
            let (tx, rx) = mpsc::channel::<DecodeRequest>();
            let shared_rx = Arc::new(Mutex::new(rx));
            for idx in 0..2 {
                let rx_ref = Arc::clone(&shared_rx);
                let epoch_ref = Arc::clone(&self.shared_epoch);
                let _ = thread::Builder::new()
                    .name(format!("clearframe-thumb-decode-{idx}"))
                    .stack_size(4 * 1024 * 1024)
                    .spawn(move || run_thumb_worker(rx_ref, epoch_ref));
            }
            self.thumb_sender = Some(tx);
        }
        self.thumb_sender.as_ref().expect("thumb sender ready")
    }
}

fn run_preview_worker(rx: mpsc::Receiver<DecodeRequest>, epoch_ref: Arc<AtomicU64>) {
    let mut queue: VecDeque<DecodeRequest> = VecDeque::new();
    while let Ok(first) = rx.recv() {
        push_latest_preview(&mut queue, first, &epoch_ref);
        while let Some(req) = queue.pop_back() {
            while let Ok(newer) = rx.try_recv() {
                push_latest_preview(&mut queue, newer, &epoch_ref);
            }
            if req.epoch != epoch_ref.load(Ordering::Relaxed) {
                continue;
            }
            process_decode_request(req);
            while let Ok(newer) = rx.try_recv() {
                push_latest_preview(&mut queue, newer, &epoch_ref);
            }
        }
    }
}

fn push_latest_preview(
    queue: &mut VecDeque<DecodeRequest>,
    req: DecodeRequest,
    epoch_ref: &AtomicU64,
) {
    if req.epoch != epoch_ref.load(Ordering::Relaxed) {
        return;
    }
    queue.retain(|item| !(item.kind == req.kind && item.path == req.path));
    queue.push_back(req);
}

fn run_thumb_worker(rx: Arc<Mutex<mpsc::Receiver<DecodeRequest>>>, epoch_ref: Arc<AtomicU64>) {
    loop {
        let req = {
            let Ok(guard) = rx.lock() else {
                return;
            };
            match guard.recv() {
                Ok(r) => r,
                Err(_) => return,
            }
        };
        if req.epoch != epoch_ref.load(Ordering::Relaxed) {
            continue;
        }
        process_decode_request(req);
    }
}

fn process_decode_request(req: DecodeRequest) {
    let max_dim = match req.kind {
        ImageSlotKind::Thumbnail => THUMB_MAX_DIM,
        ImageSlotKind::Preview => PREVIEW_MAX_DIM,
        ImageSlotKind::Large => LARGE_MAX_DIM,
    };
    let decoded = decode_scaled_rgba_buffer(&req.path, max_dim);
    let weak = req.weak.clone();
    let state = Arc::clone(&req.state);
    let path = req.path;
    let kind = req.kind;
    let req_epoch = req.epoch;

    let _ = weak.upgrade_in_event_loop(move |win| {
        let img_opt =
            with_ui_image_cache(|cache| cache.finish_decode(req_epoch, kind, &path, decoded));
        if let Some(img) = img_opt {
            apply_decoded_image_to_window(&win, &state, kind, &path, img);
        }
    });
}

fn decode_scaled_rgba_buffer(path: &Path, max_dim: u32) -> Option<SharedPixelBuffer<Rgba8Pixel>> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        decode_scaled_rgba_buffer_inner(path, max_dim)
    }))
    .ok()
    .flatten()
}

fn decode_scaled_rgba_buffer_inner(
    path: &Path,
    max_dim: u32,
) -> Option<SharedPixelBuffer<Rgba8Pixel>> {
    let mut file = File::open(path).ok()?;
    let file_len = file.metadata().ok()?.len();
    let (decoded, orientation) = if file_len > 0 && file_len <= MAX_SINGLE_READ_BYTES {
        let mut raw = Vec::with_capacity(file_len as usize);
        file.read_to_end(&mut raw).ok()?;
        let dims_reader = ImageReader::new(Cursor::new(&raw))
            .with_guessed_format()
            .ok()?;
        let format = dims_reader.format();
        let (hdr_w, hdr_h) = dims_reader.into_dimensions().ok()?;
        if !dims_within_budget(hdr_w, hdr_h) {
            return None;
        }
        let orient = if format == Some(ImageFormat::Jpeg) {
            parse_jpeg_fast_info(&raw).map_or(1, |i| i.orientation)
        } else {
            1
        };
        let mut reader = ImageReader::new(Cursor::new(&raw))
            .with_guessed_format()
            .ok()?;
        reader.limits(decode_limits());
        (reader.decode().ok()?, orient)
    } else {
        drop(file);
        let dims_reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
        let (hdr_w, hdr_h) = dims_reader.into_dimensions().ok()?;
        if !dims_within_budget(hdr_w, hdr_h) {
            return None;
        }
        let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
        let is_jpeg = reader.format() == Some(ImageFormat::Jpeg);
        reader.limits(decode_limits());
        let decoded = reader.decode().ok()?;
        let orient = if is_jpeg {
            read_jpeg_exif_orientation(path)
        } else {
            1
        };
        (decoded, orient)
    };

    if decoded.width() == 0 || decoded.height() == 0 {
        return None;
    }
    let resized = fast_downscale_image(decoded, max_dim);
    let normalized = apply_exif_orientation(resized, orientation);
    let rgba = normalized.to_rgba8();
    let (w, h) = (rgba.width(), rgba.height());
    let expected_len = (w as usize).checked_mul(h as usize)?.checked_mul(4)?;
    if w == 0 || h == 0 || rgba.as_raw().len() != expected_len {
        return None;
    }
    Some(SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(
        rgba.as_raw(),
        w,
        h,
    ))
}

fn dims_within_budget(w: u32, h: u32) -> bool {
    let Some(rgba_bytes) = (w as u64)
        .checked_mul(h as u64)
        .and_then(|p| p.checked_mul(4))
    else {
        return false;
    };
    w > 0
        && h > 0
        && w <= MAX_DECODE_DIM
        && h <= MAX_DECODE_DIM
        && rgba_bytes <= MAX_DECODE_ALLOC_BYTES * 2
}

fn decode_limits() -> Limits {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    limits
}

/// Rapidly pre-decimates oversized RGB8/RGBA8 images (>2.5x target) before a final `Triangle`
/// resize, avoiding slow full-resolution multi-tap filtering on 12MP–48MP photos.
fn fast_downscale_image(img: DynamicImage, max_dim: u32) -> DynamicImage {
    let (w, h) = (img.width(), img.height());
    let pre_max = max_dim.saturating_mul(2);
    if w <= pre_max && h <= pre_max {
        return img.thumbnail(max_dim, max_dim);
    }

    let scale = (pre_max as f64 / w as f64).min(pre_max as f64 / h as f64);
    let tw = ((w as f64 * scale).round() as u32).max(1);
    let th = ((h as f64 * scale).round() as u32).max(1);
    let (uw, uh, utw, uth) = (w as usize, h as usize, tw as usize, th as usize);

    match &img {
        DynamicImage::ImageRgb8(rgb) if rgb.as_raw().len() >= uw * uh * 3 => {
            let src = rgb.as_raw();
            let mut out = vec![0u8; utw * uth * 3];
            let x_src: Vec<usize> = (0..utw).map(|x| ((x * uw) / utw) * 3).collect();
            for y in 0..uth {
                let sy = (y * uh) / uth;
                let row_off = sy * uw * 3;
                let dst_row = y * utw * 3;
                for (x, &sx_off) in x_src.iter().enumerate() {
                    let s = row_off + sx_off;
                    let d = dst_row + x * 3;
                    out[d..d + 3].copy_from_slice(&src[s..s + 3]);
                }
            }
            if let Some(small) = RgbImage::from_raw(tw, th, out) {
                return DynamicImage::ImageRgb8(small).resize(
                    max_dim,
                    max_dim,
                    FilterType::Triangle,
                );
            }
        }
        DynamicImage::ImageRgba8(rgba) if rgba.as_raw().len() >= uw * uh * 4 => {
            let src = rgba.as_raw();
            let mut out = vec![0u8; utw * uth * 4];
            let x_src: Vec<usize> = (0..utw).map(|x| ((x * uw) / utw) * 4).collect();
            for y in 0..uth {
                let sy = (y * uh) / uth;
                let row_off = sy * uw * 4;
                let dst_row = y * utw * 4;
                for (x, &sx_off) in x_src.iter().enumerate() {
                    let s = row_off + sx_off;
                    let d = dst_row + x * 4;
                    out[d..d + 4].copy_from_slice(&src[s..s + 4]);
                }
            }
            if let Some(small) = RgbaImage::from_raw(tw, th, out) {
                return DynamicImage::ImageRgba8(small).resize(
                    max_dim,
                    max_dim,
                    FilterType::Triangle,
                );
            }
        }
        _ => {}
    }

    img.thumbnail(max_dim, max_dim)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    #[test]
    fn decode_scaled_rgba_buffer_downscales_and_sync_epoch_resets_cache() {
        let tmp = std::env::temp_dir().join("clearframe_async_img_cache_test");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let img_path = tmp.join("big.png");

        let img = RgbImage::from_fn(900, 450, |x, y| Rgb([(x % 255) as u8, (y % 255) as u8, 80]));
        img.save(&img_path).unwrap();

        let thumb = decode_scaled_rgba_buffer(&img_path, THUMB_MAX_DIM).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (220, 110));

        let mut cache = ImageCache::new();
        cache.sync_epoch(3);
        cache.failed.insert(img_path.clone());
        cache.in_flight.insert((ImageSlotKind::Thumbnail, img_path));
        cache.sync_epoch(4);
        assert!(cache.failed.is_empty());
        assert!(cache.in_flight.is_empty());
        assert_eq!(cache.shared_epoch.load(Ordering::Relaxed), 4);

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
