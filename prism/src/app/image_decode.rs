use crate::app::image_cache::ImageSlotKind;
use image::imageops::FilterType;
use image::metadata::Orientation;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits, RgbImage, RgbaImage};
use slint::{Rgba8Pixel, SharedPixelBuffer};
use std::fs::File;
use std::io::{BufRead, BufReader, Cursor, Read, Seek};
use std::path::Path;

pub const THUMB_MAX_DIM: u32 = 240;
pub const PREVIEW_MAX_DIM: u32 = 1440;
pub const LARGE_MAX_DIM: u32 = 4096;

const MAX_DECODE_DIM: u32 = 16_384;
const MAX_DECODE_ALLOC_BYTES: u64 = 256 * 1024 * 1024;
const MAX_SINGLE_READ_BYTES: u64 = 32 * 1024 * 1024;

pub fn decode_rgba_buffer_for_slot(
    path: &Path,
    kind: ImageSlotKind,
) -> Option<SharedPixelBuffer<Rgba8Pixel>> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        decode_rgba_buffer_inner(path, kind)
    }))
    .ok()
    .flatten()
}

fn decode_with_orientation<R: BufRead + Seek>(
    src: R,
    format: ImageFormat,
) -> Option<(DynamicImage, Orientation)> {
    let mut reader = ImageReader::with_format(src, format);
    reader.limits(decode_limits());
    let mut decoder = reader.into_decoder().ok()?;
    let (hdr_w, hdr_h) = decoder.dimensions();
    if !dims_within_budget(hdr_w, hdr_h) {
        return None;
    }
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let decoded = DynamicImage::from_decoder(decoder).ok()?;
    Some((decoded, orientation))
}

fn decode_rgba_buffer_inner(
    path: &Path,
    kind: ImageSlotKind,
) -> Option<SharedPixelBuffer<Rgba8Pixel>> {
    let file = File::open(path).ok()?;
    let file_len = file.metadata().ok()?.len();
    let (decoded, orientation) = if file_len > 0 && file_len <= MAX_SINGLE_READ_BYTES {
        let mut raw = Vec::new();
        raw.try_reserve_exact(file_len as usize).ok()?;
        file.take(MAX_SINGLE_READ_BYTES + 1)
            .read_to_end(&mut raw)
            .ok()?;
        if raw.len() as u64 > MAX_SINGLE_READ_BYTES {
            return None;
        }
        let format = ImageReader::new(Cursor::new(&raw))
            .with_guessed_format()
            .ok()?
            .format()?;
        decode_with_orientation(Cursor::new(&raw), format)?
    } else {
        let format = ImageReader::new(BufReader::new(file))
            .with_guessed_format()
            .ok()?
            .format()?;
        let decode_file = File::open(path).ok()?;
        decode_with_orientation(BufReader::new(decode_file), format)?
    };

    if decoded.width() == 0 || decoded.height() == 0 {
        return None;
    }
    let mut resized = resize_for_slot(decoded, kind);
    if orientation != Orientation::NoTransforms {
        resized.apply_orientation(orientation);
    }
    let rgba = resized.to_rgba8();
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
        && rgba_bytes <= MAX_DECODE_ALLOC_BYTES
}

fn decode_limits() -> Limits {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    limits
}

/// Preserves 100% native full resolution for `Large` inspection (up to `LARGE_MAX_DIM`) so zooming
/// never upscales a pre-blurred buffer, and uses sharp `Lanczos3` / `CatmullRom` resampling when
/// downscaling is required.
fn resize_for_slot(img: DynamicImage, kind: ImageSlotKind) -> DynamicImage {
    let (w, h) = (img.width(), img.height());
    let max_dim = match kind {
        ImageSlotKind::Thumbnail => THUMB_MAX_DIM,
        ImageSlotKind::Preview => PREVIEW_MAX_DIM,
        ImageSlotKind::Large => LARGE_MAX_DIM,
    };

    if w <= max_dim && h <= max_dim {
        return img;
    }

    match kind {
        ImageSlotKind::Large => img.resize(max_dim, max_dim, FilterType::Lanczos3),
        ImageSlotKind::Preview => {
            if w <= 4096 && h <= 4096 {
                img.resize(max_dim, max_dim, FilterType::CatmullRom)
            } else {
                fast_downscale_image(img, max_dim, FilterType::CatmullRom)
            }
        }
        ImageSlotKind::Thumbnail => fast_downscale_image(img, max_dim, FilterType::CatmullRom),
    }
}

fn fast_downscale_image(img: DynamicImage, max_dim: u32, filter: FilterType) -> DynamicImage {
    let (w, h) = (img.width(), img.height());
    let pre_max = max_dim.saturating_mul(2);
    if w <= pre_max && h <= pre_max {
        return img.resize(max_dim, max_dim, filter);
    }

    let scale = (pre_max as f64 / w as f64).min(pre_max as f64 / h as f64);
    let tw = ((w as f64 * scale).round() as u32).max(1);
    let th = ((h as f64 * scale).round() as u32).max(1);
    let (uw, uh, utw, uth) = (w as usize, h as usize, tw as usize, th as usize);

    match &img {
        DynamicImage::ImageRgb8(rgb) => {
            if let Some(out) = downsample_packed(rgb.as_raw(), uw, uh, utw, uth, 3) {
                if let Some(small) = RgbImage::from_raw(tw, th, out) {
                    return DynamicImage::ImageRgb8(small).resize(max_dim, max_dim, filter);
                }
            }
        }
        DynamicImage::ImageRgba8(rgba) => {
            if let Some(out) = downsample_packed(rgba.as_raw(), uw, uh, utw, uth, 4) {
                if let Some(small) = RgbaImage::from_raw(tw, th, out) {
                    return DynamicImage::ImageRgba8(small).resize(max_dim, max_dim, filter);
                }
            }
        }
        _ => {}
    }

    img.resize(max_dim, max_dim, filter)
}

fn downsample_packed(
    src: &[u8],
    uw: usize,
    uh: usize,
    utw: usize,
    uth: usize,
    channels: usize,
) -> Option<Vec<u8>> {
    let src_len = uw.checked_mul(uh)?.checked_mul(channels)?;
    let dst_len = utw.checked_mul(uth)?.checked_mul(channels)?;
    if src.len() < src_len || utw == 0 || uth == 0 {
        return None;
    }
    let mut out = Vec::new();
    out.try_reserve_exact(dst_len).ok()?;
    out.resize(dst_len, 0u8);
    let x_src: Vec<usize> = (0..utw)
        .map(|x| ((x.saturating_mul(uw)) / utw).saturating_mul(channels))
        .collect();
    for y in 0..uth {
        let sy = (y.saturating_mul(uh)) / uth;
        let row_off = sy.checked_mul(uw)?.checked_mul(channels)?;
        let dst_row = y.checked_mul(utw)?.checked_mul(channels)?;
        for (x, &sx_off) in x_src.iter().enumerate() {
            let s = row_off + sx_off;
            let d = dst_row + x * channels;
            out[d..d + channels].copy_from_slice(&src[s..s + channels]);
        }
    }
    Some(out)
}
