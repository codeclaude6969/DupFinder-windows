use crate::domain::VisionDescriptor;
use crate::hashing::exif_orient::{
    apply_exif_orientation, read_jpeg_exif_orientation, read_jpeg_fast_info, JpegFastInfo,
};
use crate::hashing::vision_ai::extract_vision_descriptor;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Limits};
use std::f32::consts::PI;
use std::path::Path;
use std::sync::OnceLock;

const MAX_DECODE_DIM: u32 = 20_000;
const MAX_DECODE_ALLOC_BYTES: u64 = 160 * 1024 * 1024;

#[derive(Debug, Clone, Copy)]
pub struct PerceptualSignature {
    pub dhash: u64,
    pub v_dhash: u64,
    pub phash: u64,
    pub vision: VisionDescriptor,
    pub width: u32,
    pub height: u32,
}

static DCT_COS: OnceLock<[[f32; 32]; 8]> = OnceLock::new();

fn dct_table() -> &'static [[f32; 32]; 8] {
    DCT_COS.get_or_init(|| {
        let mut table = [[0.0f32; 32]; 8];
        for (u, row) in table.iter_mut().enumerate() {
            for (x, cell) in row.iter_mut().enumerate() {
                *cell = ((PI * (2 * x + 1) as f32 * u as f32) / 64.0).cos();
            }
        }
        table
    })
}

fn is_jpeg_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            ext.eq_ignore_ascii_case("jpg")
                || ext.eq_ignore_ascii_case("jpeg")
                || ext.eq_ignore_ascii_case("jpe")
        })
}

fn try_decode_exif_thumbnail(info: &JpegFastInfo) -> Option<(u32, u32, DynamicImage)> {
    let (raw_w, raw_h) = info.main_dims?;
    let thumb_bytes = info.exif_thumbnail.as_deref()?;
    let thumb = image::load_from_memory_with_format(thumb_bytes, ImageFormat::Jpeg).ok()?;
    let (tw, th) = (thumb.width(), thumb.height());
    if tw.max(th) < 128 || tw.min(th) < 96 || raw_w == 0 || raw_h == 0 {
        return None;
    }
    let main_ratio = raw_w as f32 / raw_h as f32;
    let thumb_ratio = tw as f32 / th as f32;
    let rel_diff = (main_ratio - thumb_ratio).abs() / main_ratio;
    if rel_diff > 0.02 {
        return None;
    }
    Some((raw_w, raw_h, thumb))
}

/// Decodes an image for signature extraction: for JPEGs, prefers a verified embedded EXIF
/// thumbnail matching the main SOF0..SOF2 aspect ratio within ±2%; otherwise falls back to
/// `ImageReader::decode()`, downsampling once to 64x64 RGB before applying EXIF orientation.
pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    let jpeg_info = if is_jpeg_extension(path) {
        read_jpeg_fast_info(path)
    } else {
        None
    };

    let (raw_w, raw_h, orientation, decoded) =
        if let Some((mw, mh, thumb)) = jpeg_info.as_ref().and_then(try_decode_exif_thumbnail) {
            let orient = jpeg_info.as_ref().map_or(1, |i| i.orientation);
            (mw, mh, orient, thumb)
        } else {
            let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
            let is_jpeg = reader.format() == Some(ImageFormat::Jpeg);
            let mut limits = Limits::default();
            limits.max_image_width = Some(MAX_DECODE_DIM);
            limits.max_image_height = Some(MAX_DECODE_DIM);
            limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
            reader.limits(limits);

            let img = reader.decode().ok()?;
            let orient = if let Some(ref info) = jpeg_info {
                info.orientation
            } else if is_jpeg {
                read_jpeg_exif_orientation(path)
            } else {
                1
            };
            (img.width(), img.height(), orient, img)
        };

    let (width, height) = if matches!(orientation, 5..=8) {
        (raw_h, raw_w)
    } else {
        (raw_w, raw_h)
    };

    let tiny = downsample_to_64x64_rgb_image(&decoded);
    let normalized_tiny = if orientation != 1 {
        apply_exif_orientation(DynamicImage::ImageRgb8(tiny), orientation)
    } else {
        DynamicImage::ImageRgb8(tiny)
    };

    let grid = downsample_to_32x32_luma(&normalized_tiny);
    let dhash = compute_dhash_from_grid(&grid);
    let v_dhash = compute_v_dhash_from_grid(&grid);
    let phash = compute_phash_from_grid(&grid);
    let vision = extract_vision_descriptor(&normalized_tiny);

    Some(PerceptualSignature {
        dhash,
        v_dhash,
        phash,
        vision,
        width,
        height,
    })
}

fn downsample_to_64x64_rgb_image(img: &DynamicImage) -> image::RgbImage {
    let w = img.width() as usize;
    let h = img.height() as usize;
    if w < 64 || h < 64 {
        return img.resize_exact(64, 64, FilterType::Triangle).to_rgb8();
    }
    if let DynamicImage::ImageRgb8(rgb) = img {
        if w == 64 && h == 64 {
            return rgb.clone();
        }
    }

    let step_x = (w / 256).max(1);
    let step_y = (h / 256).max(1);
    let mut sr = [0.0f64; 4096];
    let mut sg = [0.0f64; 4096];
    let mut sb = [0.0f64; 4096];
    let mut counts = [0u32; 4096];
    let x_map: Vec<(usize, usize)> = (0..w).step_by(step_x).map(|x| (x, (x * 64) / w)).collect();

    match img {
        DynamicImage::ImageRgb8(rgb) => {
            accumulate_rgb_strided(
                rgb.as_raw(),
                w,
                h,
                3,
                step_y,
                &x_map,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
        DynamicImage::ImageRgba8(rgba) => {
            accumulate_rgb_strided(
                rgba.as_raw(),
                w,
                h,
                4,
                step_y,
                &x_map,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
        DynamicImage::ImageLuma8(gray) => {
            let raw = gray.as_raw();
            for y in (0..h).step_by(step_y) {
                let row_off = ((y * 64) / h) * 64;
                let row = &raw[y * w..(y + 1) * w];
                for &(x, cx) in &x_map {
                    let cell = row_off + cx;
                    let v = row[x] as f64;
                    sr[cell] += v;
                    sg[cell] += v;
                    sb[cell] += v;
                    counts[cell] += 1;
                }
            }
        }
        _ => {
            let rgb = img.to_rgb8();
            accumulate_rgb_strided(
                rgb.as_raw(),
                w,
                h,
                3,
                step_y,
                &x_map,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
    }

    let mut out = vec![0u8; 4096 * 3];
    for (i, &cnt) in counts.iter().enumerate() {
        if cnt > 0 {
            let inv = 1.0 / cnt as f64;
            out[i * 3] = (sr[i] * inv).round().clamp(0.0, 255.0) as u8;
            out[i * 3 + 1] = (sg[i] * inv).round().clamp(0.0, 255.0) as u8;
            out[i * 3 + 2] = (sb[i] * inv).round().clamp(0.0, 255.0) as u8;
        }
    }
    image::RgbImage::from_raw(64, 64, out).unwrap_or_else(|| image::RgbImage::new(64, 64))
}

#[allow(clippy::too_many_arguments)]
fn accumulate_rgb_strided(
    raw: &[u8],
    w: usize,
    h: usize,
    channels: usize,
    step_y: usize,
    x_map: &[(usize, usize)],
    sr: &mut [f64; 4096],
    sg: &mut [f64; 4096],
    sb: &mut [f64; 4096],
    counts: &mut [u32; 4096],
) {
    let stride = w * channels;
    for y in (0..h).step_by(step_y) {
        let row_off = ((y * 64) / h) * 64;
        let row = &raw[y * stride..(y + 1) * stride];
        for &(x, cx) in x_map {
            let off = x * channels;
            let cell = row_off + cx;
            sr[cell] += row[off] as f64;
            sg[cell] += row[off + 1] as f64;
            sb[cell] += row[off + 2] as f64;
            counts[cell] += 1;
        }
    }
}

/// Box-averaged 32x32 luma grid; operates in O(1) directly over a pre-scaled 64x64 RGB buffer.
fn downsample_to_32x32_luma(img: &DynamicImage) -> [f32; 1024] {
    let tiny = downsample_to_64x64_rgb_image(img);
    let raw = tiny.as_raw();
    let mut grid = [0.0f32; 1024];
    for gy in 0..32 {
        for gx in 0..32 {
            let mut sum = 0.0f32;
            for dy in 0..2 {
                let row = (gy * 2 + dy) * 64;
                for dx in 0..2 {
                    let off = (row + gx * 2 + dx) * 3;
                    sum += 0.299 * raw[off] as f32
                        + 0.587 * raw[off + 1] as f32
                        + 0.114 * raw[off + 2] as f32;
                }
            }
            grid[gy * 32 + gx] = sum * 0.25;
        }
    }
    grid
}

fn block_average_grid(grid: &[f32; 1024], out_w: usize, out_h: usize, out: &mut [f32]) {
    for gy in 0..out_h {
        let sy0 = (gy * 32) / out_h;
        let sy1 = (((gy + 1) * 32) / out_h).max(sy0 + 1);
        for gx in 0..out_w {
            let sx0 = (gx * 32) / out_w;
            let sx1 = (((gx + 1) * 32) / out_w).max(sx0 + 1);
            let mut sum = 0.0f32;
            let mut cnt = 0usize;
            for sy in sy0..sy1 {
                for sx in sx0..sx1 {
                    sum += grid[sy * 32 + sx];
                    cnt += 1;
                }
            }
            out[gy * out_w + gx] = sum / cnt as f32;
        }
    }
}

/// 64-bit horizontal gradient dHash from a 9x8 downsample of the 32x32 luma grid.
fn compute_dhash_from_grid(grid: &[f32; 1024]) -> u64 {
    let mut small = [0.0f32; 72];
    block_average_grid(grid, 9, 8, &mut small);

    let mut hash: u64 = 0;
    for y in 0..8 {
        for x in 0..8 {
            if small[y * 9 + x] > small[y * 9 + x + 1] {
                hash |= 1u64 << (y * 8 + x);
            }
        }
    }
    hash
}

/// 64-bit vertical gradient dHash from an 8x9 downsample of the 32x32 luma grid.
fn compute_v_dhash_from_grid(grid: &[f32; 1024]) -> u64 {
    let mut small = [0.0f32; 72];
    block_average_grid(grid, 8, 9, &mut small);

    let mut hash: u64 = 0;
    for y in 0..8 {
        for x in 0..8 {
            if small[y * 8 + x] > small[(y + 1) * 8 + x] {
                hash |= 1u64 << (y * 8 + x);
            }
        }
    }
    hash
}

/// Computes a 64-bit DCT pHash from the 32x32 luma grid using precomputed cosine tables.
fn compute_phash_from_grid(grid: &[f32; 1024]) -> u64 {
    const N: usize = 32;
    let cos_table = dct_table();

    let mut row_dct = [[0.0f32; 8]; N];
    for (y, row_out) in row_dct.iter_mut().enumerate() {
        let row_in = &grid[y * N..(y + 1) * N];
        for (u, out_val) in row_out.iter_mut().enumerate() {
            let mut sum = 0.0f32;
            for (&pix, &c) in row_in.iter().zip(cos_table[u].iter()) {
                sum += pix * c;
            }
            *out_val = sum;
        }
    }

    let mut coeffs = [0.0f32; 64];
    for v in 0..8 {
        for u in 0..8 {
            let mut sum = 0.0f32;
            for (row, &c) in row_dct.iter().zip(cos_table[v].iter()) {
                sum += row[u] * c;
            }
            coeffs[v * 8 + u] = sum;
        }
    }

    let mut ac = coeffs[1..64].to_vec();
    ac.sort_by(|a, b| a.total_cmp(b));
    let median = ac[ac.len() / 2];

    let mut hash: u64 = 0;
    for (idx, &val) in coeffs.iter().enumerate() {
        if idx > 0 && val > median {
            hash |= 1u64 << idx;
        }
    }
    hash
}

pub fn hamming_distance(a: u64, b: u64) -> u8 {
    (a ^ b).count_ones() as u8
}

/// Computes O(1) horizontally mirrored equivalents of `(dhash, v_dhash, phash)`.
pub fn mirrored_horizontal_hashes(dhash: u64, v_dhash: u64, phash: u64) -> (u64, u64, u64) {
    let mir_d = (!dhash).swap_bytes().reverse_bits();
    let mir_v = v_dhash.swap_bytes().reverse_bits();
    let mir_p = phash ^ 0xAAAA_AAAA_AAAA_AAAA;
    (mir_d, mir_v, mir_p)
}

/// Rejects false matches between drastically different aspect ratios (e.g. tall vs wide)
/// while keeping genuine aspect crops (e.g. 16:9 vs 4:3) compatible.
pub fn aspect_ratio_compatible(w1: u32, h1: u32, w2: u32, h2: u32) -> bool {
    if w1 == 0 || h1 == 0 || w2 == 0 || h2 == 0 {
        return true;
    }
    let r1 = w1 as f32 / h1 as f32;
    let r2 = w2 as f32 / h2 as f32;
    let ratio_diff = if r1 >= r2 { r1 / r2 } else { r2 / r1 };
    ratio_diff <= 1.85
}

/// Weighted combined similarity percentage (50% pHash + 25% h-dHash + 25% v-dHash).
pub fn combined_similarity_percent(
    dhash_a: u64,
    v_dhash_a: u64,
    phash_a: u64,
    dhash_b: u64,
    v_dhash_b: u64,
    phash_b: u64,
) -> (u8, u8) {
    let d_dist = hamming_distance(dhash_a, dhash_b) as u32;
    let v_dist = hamming_distance(v_dhash_a, v_dhash_b) as u32;
    let p_dist = hamming_distance(phash_a, phash_b) as u32;

    let d_sim = ((64 - d_dist) * 100) as f32 / 64.0;
    let v_sim = ((64 - v_dist) * 100) as f32 / 64.0;
    let p_sim = ((64 - p_dist) * 100) as f32 / 64.0;

    let combined = (0.50 * p_sim + 0.25 * d_sim + 0.25 * v_sim).round() as u8;
    let avg_dist = ((p_dist * 2 + d_dist + v_dist) / 4) as u8;
    (combined, avg_dist)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};
    use std::io::Cursor;

    fn encode_test_jpeg(w: u32, h: u32) -> Vec<u8> {
        let img = RgbImage::from_fn(w, h, |x, y| Rgb([(x % 255) as u8, (y % 255) as u8, 128]));
        let mut bytes = Vec::new();
        DynamicImage::ImageRgb8(img)
            .write_to(&mut Cursor::new(&mut bytes), ImageFormat::Jpeg)
            .unwrap();
        bytes
    }

    #[test]
    fn exif_thumbnail_guard_accepts_matching_aspect_and_rejects_mismatch() {
        let thumb_bytes = encode_test_jpeg(160, 120);

        let matching = JpegFastInfo {
            orientation: 6,
            main_dims: Some((4000, 3000)),
            exif_thumbnail: Some(thumb_bytes.clone()),
        };
        let decoded =
            try_decode_exif_thumbnail(&matching).expect("4:3 thumbnail matches 4000x3000");
        assert_eq!((decoded.0, decoded.1), (4000, 3000));

        let letterboxed = JpegFastInfo {
            orientation: 1,
            main_dims: Some((4000, 2250)),
            exif_thumbnail: Some(thumb_bytes),
        };
        assert!(
            try_decode_exif_thumbnail(&letterboxed).is_none(),
            "4:3 letterboxed thumbnail must be rejected for 16:9 main frame"
        );

        let tiny_bytes = encode_test_jpeg(96, 72);
        let tiny = JpegFastInfo {
            orientation: 1,
            main_dims: Some((4000, 3000)),
            exif_thumbnail: Some(tiny_bytes),
        };
        assert!(try_decode_exif_thumbnail(&tiny).is_none());
    }

    #[test]
    fn resized_and_brightness_shifted_image_stays_similar() {
        let tmp = std::env::temp_dir().join("clearframe_perceptual_test");
        let _ = std::fs::create_dir_all(&tmp);
        let p1 = tmp.join("orig.png");
        let p2 = tmp.join("variant.png");

        let mut img1 = RgbImage::new(64, 64);
        let mut img2 = RgbImage::new(48, 48);
        for y in 0..64 {
            for x in 0..64 {
                let v = ((x * 4 + y * 2) % 255) as u8;
                img1.put_pixel(x, y, Rgb([v, v / 2, 255 - v]));
            }
        }
        for y in 0..48 {
            for x in 0..48 {
                let sx = (x * 64) / 48;
                let sy = (y * 64) / 48;
                let v = (((sx * 4 + sy * 2) % 255) as u8).saturating_add(15);
                img2.put_pixel(x, y, Rgb([v, v / 2, 255 - v]));
            }
        }
        img1.save(&p1).unwrap();
        img2.save(&p2).unwrap();

        let s1 = compute_perceptual_signature(&p1).unwrap();
        let s2 = compute_perceptual_signature(&p2).unwrap();
        let (sim, _) = combined_similarity_percent(
            s1.dhash, s1.v_dhash, s1.phash, s2.dhash, s2.v_dhash, s2.phash,
        );
        assert!(sim >= 85, "expected similarity >= 85, got {sim}");

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn aspect_ratio_guard_rejects_extreme_mismatch_and_allows_crops() {
        assert!(aspect_ratio_compatible(1920, 1080, 1600, 1200)); // 16:9 vs 4:3
        assert!(!aspect_ratio_compatible(3000, 1000, 1000, 3000)); // 3:1 vs 1:3
    }

    #[test]
    fn mirrored_hashes_preserve_vertical_and_horizontal_gradients() {
        let mut img = RgbImage::new(64, 64);
        for y in 0..64 {
            for x in 0..64 {
                let lum = ((x * 3 + y * 5) % 240) as u8;
                img.put_pixel(x, y, Rgb([lum, lum / 2, 200 - lum / 2]));
            }
        }
        let mir = image::imageops::flip_horizontal(&img);
        let grid_a = downsample_to_32x32_luma(&DynamicImage::ImageRgb8(img));
        let grid_b = downsample_to_32x32_luma(&DynamicImage::ImageRgb8(mir));

        let (da, va, pa) = (
            compute_dhash_from_grid(&grid_a),
            compute_v_dhash_from_grid(&grid_a),
            compute_phash_from_grid(&grid_a),
        );
        let (db, vb, pb) = (
            compute_dhash_from_grid(&grid_b),
            compute_v_dhash_from_grid(&grid_b),
            compute_phash_from_grid(&grid_b),
        );
        let (md, mv, mp) = mirrored_horizontal_hashes(db, vb, pb);
        let (sim, _) = combined_similarity_percent(da, va, pa, md, mv, mp);
        assert!(sim >= 85, "mirrored sim >= 85, got {sim}");
    }
}
