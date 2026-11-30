use crate::domain::VisionDescriptor;
use crate::hashing::exif_orient::{apply_exif_orientation, read_jpeg_exif_orientation};
use crate::hashing::vision_ai::extract_vision_descriptor;
use image::imageops::FilterType;
use image::io::Limits;
use image::{DynamicImage, ImageReader};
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

/// Decodes an image using content-guessed format + EXIF orientation normalization,
/// downsamples in a single pass to a 32x32 luma grid, and extracts horizontal dHash,
/// vertical dHash, and 2D-DCT pHash simultaneously.
pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIM);
    limits.max_image_height = Some(MAX_DECODE_DIM);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    reader.limits(limits);

    let decoded = reader.decode().ok()?;
    let orientation = read_jpeg_exif_orientation(path);
    let normalized = apply_exif_orientation(decoded, orientation);

    let width = normalized.width();
    let height = normalized.height();
    let grid = downsample_to_32x32_luma(&normalized);

    let dhash = compute_dhash_from_grid(&grid);
    let v_dhash = compute_v_dhash_from_grid(&grid);
    let phash = compute_phash_from_grid(&grid);
    let vision = extract_vision_descriptor(&normalized);

    Some(PerceptualSignature {
        dhash,
        v_dhash,
        phash,
        vision,
        width,
        height,
    })
}

/// Single-pass box-averaged luma downsampler from full resolution directly into a 32x32 f32 grid.
fn downsample_to_32x32_luma(img: &DynamicImage) -> [f32; 1024] {
    let w = img.width() as usize;
    let h = img.height() as usize;
    let mut grid = [0.0f32; 1024];

    if w < 32 || h < 32 {
        let gray = img.resize_exact(32, 32, FilterType::Triangle).to_luma8();
        for (dst, &src) in grid.iter_mut().zip(gray.as_raw().iter()) {
            *dst = src as f32;
        }
        return grid;
    }

    let mut sums = [0.0f64; 1024];
    let mut counts = [0u32; 1024];
    let x_bucket: Vec<usize> = (0..w).map(|x| (x * 32) / w).collect();

    match img {
        DynamicImage::ImageRgb8(rgb) => {
            accumulate_rgb_chunks(rgb.as_raw(), w, h, 3, &x_bucket, &mut sums, &mut counts);
        }
        DynamicImage::ImageRgba8(rgba) => {
            accumulate_rgb_chunks(rgba.as_raw(), w, h, 4, &x_bucket, &mut sums, &mut counts);
        }
        DynamicImage::ImageLuma8(gray) => {
            let raw = gray.as_raw();
            for y in 0..h {
                let row_off = ((y * 32) / h) * 32;
                let row = &raw[y * w..(y + 1) * w];
                for (x, &v) in row.iter().enumerate() {
                    let cell = row_off + x_bucket[x];
                    sums[cell] += v as f64;
                    counts[cell] += 1;
                }
            }
        }
        _ => {
            let rgb = img.to_rgb8();
            accumulate_rgb_chunks(rgb.as_raw(), w, h, 3, &x_bucket, &mut sums, &mut counts);
        }
    }

    for ((dst, &sum), &cnt) in grid.iter_mut().zip(sums.iter()).zip(counts.iter()) {
        if cnt > 0 {
            *dst = (sum / cnt as f64) as f32;
        }
    }
    grid
}

fn accumulate_rgb_chunks(
    raw: &[u8],
    w: usize,
    h: usize,
    channels: usize,
    x_bucket: &[usize],
    sums: &mut [f64; 1024],
    counts: &mut [u32; 1024],
) {
    let stride = w * channels;
    for y in 0..h {
        let row_off = ((y * 32) / h) * 32;
        let row = &raw[y * stride..(y + 1) * stride];
        for (x, px) in row.chunks_exact(channels).enumerate() {
            let luma = 0.299 * px[0] as f64 + 0.587 * px[1] as f64 + 0.114 * px[2] as f64;
            let cell = row_off + x_bucket[x];
            sums[cell] += luma;
            counts[cell] += 1;
        }
    }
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
    let mir_p = phash ^ 0xAAAA_AAAA_AAAA_AAAE;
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

/// Burkhard-Keller (BK) Tree for sub-quadratic perceptual hash range queries.
pub struct BkTree {
    root: Option<BkNode>,
}

struct BkNode {
    index: usize,
    hash: u64,
    children: Vec<(u8, BkNode)>,
}

impl Default for BkTree {
    fn default() -> Self {
        Self::new()
    }
}

impl BkTree {
    pub fn new() -> Self {
        Self { root: None }
    }

    pub fn insert(&mut self, index: usize, hash: u64) {
        match &mut self.root {
            None => {
                self.root = Some(BkNode {
                    index,
                    hash,
                    children: Vec::new(),
                });
            }
            Some(node) => insert_node(node, index, hash),
        }
    }

    pub fn query(&self, target: u64, max_dist: u8) -> Vec<usize> {
        let mut results = Vec::new();
        if let Some(root) = &self.root {
            query_node(root, target, max_dist, &mut results);
        }
        results
    }
}

fn insert_node(node: &mut BkNode, index: usize, hash: u64) {
    let d = hamming_distance(node.hash, hash);
    if let Some((_, child)) = node.children.iter_mut().find(|(edge, _)| *edge == d) {
        insert_node(child, index, hash);
    } else {
        node.children.push((
            d,
            BkNode {
                index,
                hash,
                children: Vec::new(),
            },
        ));
    }
}

fn query_node(node: &BkNode, target: u64, max_dist: u8, out: &mut Vec<usize>) {
    let d = hamming_distance(node.hash, target);
    if d <= max_dist {
        out.push(node.index);
    }
    let min_edge = d.saturating_sub(max_dist);
    let max_edge = d.saturating_add(max_dist);
    for (edge, child) in &node.children {
        if *edge >= min_edge && *edge <= max_edge {
            query_node(child, target, max_dist, out);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    #[test]
    fn bktree_matches_bruteforce_within_radius() {
        let hashes = [
            0x0000_0000_0000_0000u64,
            0x0000_0000_0000_000Fu64, // dist 4
            0x0000_0000_FFFF_0000u64, // dist 16
            0x0000_0000_0000_00FFu64, // dist 8
        ];
        let mut tree = BkTree::new();
        for (i, &h) in hashes.iter().enumerate() {
            tree.insert(i, h);
        }
        let mut found = tree.query(0, 8);
        found.sort();
        assert_eq!(found, vec![0, 1, 3]);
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
