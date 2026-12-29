use crate::app::controller::AppState;
use crate::app::image_decode::decode_rgba_buffer_for_slot;
use crate::app::presenter::apply_decoded_image_to_window;
use crate::AppWindow;
use slint::{Image, Rgba8Pixel, SharedPixelBuffer, Weak};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const MAX_THUMBS_CACHED: usize = 800;
const MAX_PREVIEWS_CACHED: usize = 24;
const MAX_LARGE_CACHED: usize = 4;
const FAILED_RETRY_COOLDOWN: Duration = Duration::from_secs(15);
const MAX_FAILED_TRACKED: usize = 2_000;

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

    fn touch(&mut self, path: &Path) {
        if self.order.back().is_some_and(|p| p == path) {
            return;
        }
        if let Some(pos) = self.order.iter().rposition(|p| p == path) {
            if let Some(moved) = self.order.remove(pos) {
                self.order.push_back(moved);
            }
        }
    }

    fn get(&mut self, path: &Path) -> Option<&Image> {
        if !self.map.contains_key(path) {
            return None;
        }
        self.touch(path);
        self.map.get(path)
    }

    fn insert(&mut self, path: PathBuf, img: Image) {
        if let Some(existing) = self.map.get_mut(&path) {
            *existing = img;
            self.touch(&path);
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
    failed: HashMap<PathBuf, Instant>,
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
            failed: HashMap::new(),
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

    fn is_failed_recently(&mut self, path: &Path) -> bool {
        let Some(&failed_at) = self.failed.get(path) else {
            return false;
        };
        if failed_at.elapsed() < FAILED_RETRY_COOLDOWN {
            return true;
        }
        self.failed.remove(path);
        false
    }

    fn mark_failed(&mut self, path: PathBuf) {
        if self.failed.len() >= MAX_FAILED_TRACKED {
            self.failed
                .retain(|_, ts| ts.elapsed() < FAILED_RETRY_COOLDOWN);
        }
        if self.failed.len() < MAX_FAILED_TRACKED || self.failed.contains_key(&path) {
            self.failed.insert(path, Instant::now());
        }
    }

    pub fn load_or_queue_thumbnail(
        &mut self,
        path: &Path,
        weak: &Weak<AppWindow>,
        state: &Arc<Mutex<AppState>>,
    ) -> Image {
        if self.is_failed_recently(path) {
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
        if self.is_failed_recently(path) {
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
        if self.is_failed_recently(path) {
            return Image::default();
        }
        if let Some(cached) = self.large_previews.get(path) {
            return cached.clone();
        }
        self.enqueue(ImageSlotKind::Large, path, weak, state);
        if let Some(preview) = self.previews.get(path) {
            return preview.clone();
        }
        self.thumbs.get(path).cloned().unwrap_or_default()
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
            self.mark_failed(path.to_path_buf());
            return None;
        };
        self.failed.remove(path);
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
            ImageSlotKind::Thumbnail => self
                .ensure_thumb_worker()
                .is_some_and(|tx| tx.send(req).is_ok()),
            ImageSlotKind::Preview | ImageSlotKind::Large => self
                .ensure_preview_worker()
                .is_some_and(|tx| tx.send(req).is_ok()),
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

    fn ensure_preview_worker(&mut self) -> Option<&mpsc::Sender<DecodeRequest>> {
        if self.preview_sender.is_none() {
            let (tx, rx) = mpsc::channel::<DecodeRequest>();
            let epoch_ref = Arc::clone(&self.shared_epoch);
            let spawn_res = thread::Builder::new()
                .name("prism-preview-decode".to_string())
                .stack_size(4 * 1024 * 1024)
                .spawn(move || run_preview_worker(rx, epoch_ref));
            if spawn_res.is_ok() {
                self.preview_sender = Some(tx);
            } else {
                let fallback_epoch = Arc::clone(&self.shared_epoch);
                let (ftx, frx) = mpsc::channel::<DecodeRequest>();
                if thread::Builder::new()
                    .spawn(move || run_preview_worker(frx, fallback_epoch))
                    .is_ok()
                {
                    self.preview_sender = Some(ftx);
                }
            }
        }
        self.preview_sender.as_ref()
    }

    fn ensure_thumb_worker(&mut self) -> Option<&mpsc::Sender<DecodeRequest>> {
        if self.thumb_sender.is_none() {
            let (tx, rx) = mpsc::channel::<DecodeRequest>();
            let shared_rx = Arc::new(Mutex::new(rx));
            let mut spawned = 0usize;
            for idx in 0..2 {
                let rx_ref = Arc::clone(&shared_rx);
                let epoch_ref = Arc::clone(&self.shared_epoch);
                let ok = thread::Builder::new()
                    .name(format!("prism-thumb-decode-{idx}"))
                    .stack_size(4 * 1024 * 1024)
                    .spawn(move || run_thumb_worker(rx_ref, epoch_ref))
                    .is_ok();
                if ok {
                    spawned += 1;
                }
            }
            if spawned == 0 {
                let rx_ref = Arc::clone(&shared_rx);
                let epoch_ref = Arc::clone(&self.shared_epoch);
                if thread::Builder::new()
                    .spawn(move || run_thumb_worker(rx_ref, epoch_ref))
                    .is_ok()
                {
                    spawned = 1;
                }
            }
            if spawned > 0 {
                self.thumb_sender = Some(tx);
            }
        }
        self.thumb_sender.as_ref()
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
    let decoded = decode_rgba_buffer_for_slot(&req.path, req.kind);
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::image_decode::THUMB_MAX_DIM;
    use image::{Rgb, RgbImage};

    #[test]
    fn decode_preserves_large_native_pixels_and_downscales_thumbnails() {
        let tmp = std::env::temp_dir().join("prism_async_img_cache_test");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let img_path = tmp.join("big.png");

        let img = RgbImage::from_fn(900, 450, |x, y| Rgb([(x % 255) as u8, (y % 255) as u8, 80]));
        img.save(&img_path).unwrap();

        let thumb = decode_rgba_buffer_for_slot(&img_path, ImageSlotKind::Thumbnail).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (THUMB_MAX_DIM, 120));

        let large = decode_rgba_buffer_for_slot(&img_path, ImageSlotKind::Large).unwrap();
        assert_eq!((large.width(), large.height()), (900, 450));

        let mut cache = ImageCache::new();
        cache.sync_epoch(3);
        cache.failed.insert(img_path.clone(), Instant::now());
        cache.in_flight.insert((ImageSlotKind::Thumbnail, img_path));
        cache.sync_epoch(4);
        assert!(cache.failed.is_empty());
        assert!(cache.in_flight.is_empty());
        assert_eq!(cache.shared_epoch.load(Ordering::Relaxed), 4);

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
