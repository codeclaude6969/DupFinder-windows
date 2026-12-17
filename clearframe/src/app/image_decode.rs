use crate::app::image_cache::ImageSlotKind;
use crate::hashing::exif_orient::{
    apply_exif_orientation, parse_jpeg_fast_info, read_jpeg_exif_orientation,
};
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Limits, RgbImage, RgbaImage};
use slint::{Rgba8Pixel, SharedPixelBuffer};
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;

pub const THUMB_MAX_DIM: u32 = 240;
pub const PREVIEW_MAX_DIM: u32 = 1440;
pub const LARGE_MAX_DIM: u32 = 6144;

const MAX_DECODE_DIM: u32 = 16_384;
const MAX_DECODE_ALLOC_BYTES: u64 = 384 * 1024 * 1024;
const MAX_SINGLE_READ_BYTES: u64 = 48 * 1024 * 1024;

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

fn decode_rgba_buffer_inner(
    path: &Path,
    kind: ImageSlotKind,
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
    let resized = resize_for_slot(decoded, kind);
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
                return DynamicImage::ImageRgb8(small).resize(max_dim, max_dim, filter);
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
                return DynamicImage::ImageRgba8(small).resize(max_dim, max_dim, filter);
            }
        }
        _ => {}
    }

    img.resize(max_dim, max_dim, filter)
}
