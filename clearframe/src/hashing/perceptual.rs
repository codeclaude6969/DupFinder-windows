use crate::domain::VisionDescriptor;
use crate::hashing::exif_orient::{apply_exif_orientation, read_jpeg_exif_orientation};
use crate::hashing::vision_ai::extract_vision_descriptor;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Limits, RgbImage};
use std::f32::consts::PI;
use std::path::Path;
use std::sync::OnceLock;

const MAX_DECODE_DIM: u32 = 16_384;
const MAX_DECODE_ALLOC_BYTES: u64 = 256 * 1024 * 1024;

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

/// Decodes real image pixels (avoiding stale/pre-rotated EXIF thumbnails), applies JPEG EXIF
/// orientation, and extracts dHash, vertical dHash, DCT pHash, and VisionDescriptor.
pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        compute_perceptual_signature_inner(path)
    }))
    .ok()
    .flatten()
}

fn compute_perceptual_signature_inner(path: &Path) -> Option<PerceptualSignature> {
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
    let is_jpeg = reader.format() == Some(ImageFormat::Jpeg);
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    reader.limits(limits);

    let decoded = reader.decode().ok()?;
    let (raw_w, raw_h) = (decoded.width(), decoded.height());
    let decoded_rgba_bytes = (raw_w as u64).checked_mul(raw_h as u64)?.checked_mul(4)?;
    if raw_w == 0 || raw_h == 0 || decoded_rgba_bytes > MAX_DECODE_ALLOC_BYTES * 2 {
        return None;
    }
    let orientation = if is_jpeg {
        read_jpeg_exif_orientation(path)
    } else {
        1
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

fn flatten_alpha_over_white(img: &DynamicImage) -> RgbImage {
    let rgba = img.to_rgba8();
    let mut flat = RgbImage::new(img.width(), img.height());
    let (dst_chunks, _) = flat.as_mut().as_chunks_mut::<3>();
    let (src_chunks, _) = rgba.as_raw().as_chunks::<4>();
    for (dst, src) in dst_chunks.iter_mut().zip(src_chunks.iter()) {
        let a = src[3] as u16;
        let inv = 255 - a;
        dst[0] = ((src[0] as u16 * a + 255 * inv + 127) / 255) as u8;
        dst[1] = ((src[1] as u16 * a + 255 * inv + 127) / 255) as u8;
        dst[2] = ((src[2] as u16 * a + 255 * inv + 127) / 255) as u8;
    }
    flat
}

struct StrideAccum {
    sr: [f64; 4096],
    sg: [f64; 4096],
    sb: [f64; 4096],
    counts: [u32; 4096],
}

impl StrideAccum {
    fn new_boxed() -> Box<Self> {
        Box::new(Self {
            sr: [0.0; 4096],
            sg: [0.0; 4096],
            sb: [0.0; 4096],
            counts: [0; 4096],
        })
    }
}

fn downsample_to_64x64_rgb_image(img: &DynamicImage) -> RgbImage {
    let w = img.width() as usize;
    let h = img.height() as usize;
    if w == 0 || h == 0 {
        return RgbImage::new(64, 64);
    }
    if w < 64 || h < 64 {
        if img.color().has_alpha() {
            let flat = flatten_alpha_over_white(img);
            return DynamicImage::ImageRgb8(flat)
                .resize_exact(64, 64, FilterType::Triangle)
                .to_rgb8();
        }
        return img.resize_exact(64, 64, FilterType::Triangle).to_rgb8();
    }
    if let DynamicImage::ImageRgb8(rgb) = img {
        if w == 64 && h == 64 {
            return rgb.clone();
        }
    }

    let step_x = (w / 256).max(1);
    let step_y = (h / 256).max(1);
    let mut acc = StrideAccum::new_boxed();
    let x_map: Vec<(usize, usize)> = (0..w).step_by(step_x).map(|x| (x, (x * 64) / w)).collect();

    match img {
        DynamicImage::ImageRgb8(rgb) => {
            accumulate_rgb_strided(rgb.as_raw(), w, h, step_y, &x_map, &mut acc);
        }
        DynamicImage::ImageRgba8(rgba) => {
            accumulate_rgba_strided(rgba.as_raw(), w, h, step_y, &x_map, &mut acc);
        }
        DynamicImage::ImageLuma8(gray) => {
            let raw = gray.as_raw();
            for y in (0..h).step_by(step_y) {
                let row_off = ((y * 64) / h) * 64;
                let Some(row) = raw.get(y * w..(y + 1) * w) else {
                    continue;
                };
                for &(x, cx) in &x_map {
                    let cell = row_off + cx;
                    let v = row[x] as f64;
                    acc.sr[cell] += v;
                    acc.sg[cell] += v;
                    acc.sb[cell] += v;
                    acc.counts[cell] += 1;
                }
            }
        }
        _ if img.color().has_alpha() => {
            let rgba = img.to_rgba8();
            accumulate_rgba_strided(rgba.as_raw(), w, h, step_y, &x_map, &mut acc);
        }
        _ => {
            let rgb = img.to_rgb8();
            accumulate_rgb_strided(rgb.as_raw(), w, h, step_y, &x_map, &mut acc);
        }
    }

    let mut out = vec![0u8; 4096 * 3];
    for (i, &cnt) in acc.counts.iter().enumerate() {
        if cnt > 0 {
            let inv = 1.0 / cnt as f64;
            out[i * 3] = (acc.sr[i] * inv).round().clamp(0.0, 255.0) as u8;
            out[i * 3 + 1] = (acc.sg[i] * inv).round().clamp(0.0, 255.0) as u8;
            out[i * 3 + 2] = (acc.sb[i] * inv).round().clamp(0.0, 255.0) as u8;
        }
    }
    RgbImage::from_raw(64, 64, out).unwrap_or_else(|| RgbImage::new(64, 64))
}

fn accumulate_rgb_strided(
    raw: &[u8],
    w: usize,
    h: usize,
    step_y: usize,
    x_map: &[(usize, usize)],
    acc: &mut StrideAccum,
) {
    let stride = w * 3;
    for y in (0..h).step_by(step_y) {
        let row_off = ((y * 64) / h) * 64;
        let Some(row) = raw.get(y * stride..(y + 1) * stride) else {
            continue;
        };
        for &(x, cx) in x_map {
            let off = x * 3;
            let cell = row_off + cx;
            acc.sr[cell] += row[off] as f64;
            acc.sg[cell] += row[off + 1] as f64;
            acc.sb[cell] += row[off + 2] as f64;
            acc.counts[cell] += 1;
        }
    }
}

fn accumulate_rgba_strided(
    raw: &[u8],
    w: usize,
    h: usize,
    step_y: usize,
    x_map: &[(usize, usize)],
    acc: &mut StrideAccum,
) {
    let stride = w * 4;
    for y in (0..h).step_by(step_y) {
        let row_off = ((y * 64) / h) * 64;
        let Some(row) = raw.get(y * stride..(y + 1) * stride) else {
            continue;
        };
        for &(x, cx) in x_map {
            let off = x * 4;
            let cell = row_off + cx;
            let a = row[off + 3] as f64 / 255.0;
            let inv = 255.0 * (1.0 - a);
            acc.sr[cell] += row[off] as f64 * a + inv;
            acc.sg[cell] += row[off + 1] as f64 * a + inv;
            acc.sb[cell] += row[off + 2] as f64 * a + inv;
            acc.counts[cell] += 1;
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
            let mut sum = 0.0f64;
            let mut cnt = 0usize;
            for sy in sy0..sy1 {
                for sx in sx0..sx1 {
                    sum += grid[sy * 32 + sx] as f64;
                    cnt += 1;
                }
            }
            out[gy * out_w + gx] = (sum / cnt as f64) as f32;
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
            if small[y * 9 + x] > small[y * 9 + x + 1] + 1e-4 {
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
            if small[y * 8 + x] > small[(y + 1) * 8 + x] + 1e-4 {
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
    if ac[62] - ac[0] <= 0.05 {
        return 0;
    }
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

/// Computes horizontally mirrored similarity without penalizing uniform/flat `dhash` rows.
pub fn mirrored_horizontal_similarity_percent(
    dhash_a: u64,
    v_dhash_a: u64,
    phash_a: u64,
    dhash_b: u64,
    v_dhash_b: u64,
    phash_b: u64,
) -> (u8, u8) {
    let mut d_dist = 0u32;
    for row in 0..8 {
        let ra = ((dhash_a >> (row * 8)) & 0xFF) as u8;
        let rb = ((dhash_b >> (row * 8)) & 0xFF) as u8;
        if ra != 0 || rb != 0 {
            d_dist += (ra ^ (!rb).reverse_bits()).count_ones();
        }
    }
    let mir_v = v_dhash_b.swap_bytes().reverse_bits();
    let mir_p = phash_b ^ 0xAAAA_AAAA_AAAA_AAAA;
    let v_dist = hamming_distance(v_dhash_a, mir_v) as u32;
    let p_dist = hamming_distance(phash_a, mir_p) as u32;

    let d_sim = ((64 - d_dist) * 100) as f32 / 64.0;
    let v_sim = ((64 - v_dist) * 100) as f32 / 64.0;
    let p_sim = ((64 - p_dist) * 100) as f32 / 64.0;

    let combined = (0.50 * p_sim + 0.25 * d_sim + 0.25 * v_sim).round() as u8;
    let avg_dist = ((p_dist * 2 + d_dist + v_dist) / 4) as u8;
    (combined, avg_dist)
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
        let (sim, _) = mirrored_horizontal_similarity_percent(da, va, pa, db, vb, pb);
        assert!(sim >= 85, "mirrored sim >= 85, got {sim}");

        // Flat top half (sky) + asymmetric bottom half must also mirror accurately
        let mut sky_img = RgbImage::from_pixel(64, 64, Rgb([240, 244, 250]));
        for y in 32..64 {
            for x in 0..64 {
                let lum = ((x * 3 + y * 5) % 210) as u8;
                sky_img.put_pixel(x, y, Rgb([lum, lum / 2, 180]));
            }
        }
        let sky_mir = image::imageops::flip_horizontal(&sky_img);
        let ga = downsample_to_32x32_luma(&DynamicImage::ImageRgb8(sky_img));
        let gb = downsample_to_32x32_luma(&DynamicImage::ImageRgb8(sky_mir));
        let (sim_sky, _) = mirrored_horizontal_similarity_percent(
            compute_dhash_from_grid(&ga),
            compute_v_dhash_from_grid(&ga),
            compute_phash_from_grid(&ga),
            compute_dhash_from_grid(&gb),
            compute_v_dhash_from_grid(&gb),
            compute_phash_from_grid(&gb),
        );
        assert!(sim_sky >= 90, "flat-sky mirrored sim >= 90, got {sim_sky}");
    }
}
