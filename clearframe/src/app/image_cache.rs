use crate::app::controller::AppState;
use crate::app::presenter::apply_decoded_image_to_window;
use crate::hashing::exif_orient::{apply_exif_orientation, read_jpeg_exif_orientation};
use crate::AppWindow;
use image::{ImageReader, Limits};
use slint::{Image, Rgba8Pixel, SharedPixelBuffer, Weak};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;

const MAX_THUMBS_CACHED: usize = 1_500;
const MAX_PREVIEWS_CACHED: usize = 24;
const MAX_LARGE_CACHED: usize = 6;
const MAX_DECODE_DIM: u32 = 16_384;
const MAX_DECODE_ALLOC_BYTES: u64 = 128 * 1024 * 1024;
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

thread_local! {
    static UI_IMAGE_CACHE: RefCell<ImageCache> = RefCell::new(ImageCache::new());
}

pub fn with_ui_image_cache<R>(f: impl FnOnce(&mut ImageCache) -> R) -> R {
    UI_IMAGE_CACHE.with(|cell| f(&mut cell.borrow_mut()))
}

pub struct ImageCache {
    epoch: u64,
    shared_epoch: Arc<AtomicU64>,
    thumbs: HashMap<PathBuf, Image>,
    previews: HashMap<PathBuf, Image>,
    large_previews: HashMap<PathBuf, Image>,
    failed: HashSet<PathBuf>,
    in_flight: HashSet<(ImageSlotKind, PathBuf)>,
    sender: Option<mpsc::Sender<DecodeRequest>>,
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
            thumbs: HashMap::new(),
            previews: HashMap::new(),
            large_previews: HashMap::new(),
            failed: HashSet::new(),
            in_flight: HashSet::new(),
            sender: None,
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
        Image::default()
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
        self.previews.get(path).cloned().unwrap_or_default()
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
            ImageSlotKind::Thumbnail => {
                if self.thumbs.len() >= MAX_THUMBS_CACHED {
                    self.thumbs.clear();
                }
                self.thumbs.insert(path.to_path_buf(), img.clone());
            }
            ImageSlotKind::Preview => {
                if self.previews.len() >= MAX_PREVIEWS_CACHED {
                    self.previews.clear();
                }
                self.previews.insert(path.to_path_buf(), img.clone());
            }
            ImageSlotKind::Large => {
                if self.large_previews.len() >= MAX_LARGE_CACHED {
                    self.large_previews.clear();
                }
                self.large_previews.insert(path.to_path_buf(), img.clone());
            }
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
        if self.ensure_worker().send(req).is_err() {
            self.sender = None;
            self.in_flight.remove(&(kind, path.to_path_buf()));
        }
    }

    fn ensure_worker(&mut self) -> &mpsc::Sender<DecodeRequest> {
        if self.sender.is_none() {
            let (tx, rx) = mpsc::channel::<DecodeRequest>();
            let epoch_ref = Arc::clone(&self.shared_epoch);
            let builder = thread::Builder::new()
                .name("clearframe-img-decode".to_string())
                .stack_size(4 * 1024 * 1024);
            if builder
                .spawn(move || run_decode_worker(rx, epoch_ref))
                .is_err()
            {
                let fallback_epoch = Arc::clone(&self.shared_epoch);
                let (ftx, frx) = mpsc::channel::<DecodeRequest>();
                thread::spawn(move || run_decode_worker(frx, fallback_epoch));
                self.sender = Some(ftx);
            } else {
                self.sender = Some(tx);
            }
        }
        self.sender.as_ref().expect("worker sender initialized")
    }
}

fn run_decode_worker(rx: mpsc::Receiver<DecodeRequest>, epoch_ref: Arc<AtomicU64>) {
    while let Ok(first) = rx.recv() {
        let mut queue: VecDeque<DecodeRequest> = VecDeque::new();
        let mut seen: HashSet<(ImageSlotKind, PathBuf)> = HashSet::new();

        push_deduped_request(&mut queue, &mut seen, first, &epoch_ref);
        while let Ok(next) = rx.try_recv() {
            push_deduped_request(&mut queue, &mut seen, next, &epoch_ref);
        }

        while let Some(req) = queue.pop_front() {
            if req.epoch != epoch_ref.load(Ordering::Relaxed) {
                continue;
            }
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
                let img_opt = with_ui_image_cache(|cache| {
                    cache.finish_decode(req_epoch, kind, &path, decoded)
                });
                if let Some(img) = img_opt {
                    apply_decoded_image_to_window(&win, &state, kind, &path, img);
                }
            });
        }
    }
}

fn push_deduped_request(
    queue: &mut VecDeque<DecodeRequest>,
    seen: &mut HashSet<(ImageSlotKind, PathBuf)>,
    req: DecodeRequest,
    epoch_ref: &AtomicU64,
) {
    if req.epoch != epoch_ref.load(Ordering::Relaxed) {
        return;
    }
    if !seen.insert((req.kind, req.path.clone())) {
        return;
    }
    if matches!(req.kind, ImageSlotKind::Preview | ImageSlotKind::Large) {
        queue.push_front(req);
    } else {
        queue.push_back(req);
    }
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
    let dims_reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let (hdr_w, hdr_h) = dims_reader.into_dimensions().ok()?;
    let rgba_bytes = (hdr_w as u64).checked_mul(hdr_h as u64)?.checked_mul(4)?;
    if hdr_w == 0
        || hdr_h == 0
        || hdr_w > MAX_DECODE_DIM
        || hdr_h > MAX_DECODE_DIM
        || rgba_bytes > MAX_DECODE_ALLOC_BYTES * 2
    {
        return None;
    }

    let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let is_jpeg = reader.format() == Some(image::ImageFormat::Jpeg);
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    reader.limits(limits);

    let decoded = reader.decode().ok()?;
    if decoded.width() == 0 || decoded.height() == 0 {
        return None;
    }
    let orientation = if is_jpeg {
        read_jpeg_exif_orientation(path)
    } else {
        1
    };
    let resized = decoded.thumbnail(max_dim, max_dim);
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

        let img = RgbImage::from_fn(400, 200, |x, y| Rgb([(x % 255) as u8, (y % 255) as u8, 80]));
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
