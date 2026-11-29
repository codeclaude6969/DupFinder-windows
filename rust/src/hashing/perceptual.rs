use crate::hashing::exif_orient::{apply_exif_orientation, read_jpeg_exif_orientation};
use image::imageops::FilterType;
use image::ImageReader;
use std::f32::consts::PI;
use std::path::Path;

#[derive(Debug, Clone, Copy)]
pub struct PerceptualSignature {
    pub dhash: u64,
    pub phash: u64,
    pub width: u32,
    pub height: u32,
}

/// Decodes an image using content-guessed format + EXIF orientation normalization,
/// then computes both a 64-bit gradient dHash and a 64-bit 2D-DCT pHash.
pub fn compute_perceptual_signature(path: &Path) -> Option<PerceptualSignature> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let decoded = reader.decode().ok()?;
    let orientation = read_jpeg_exif_orientation(path);
    let normalized = apply_exif_orientation(decoded, orientation);

    let width = normalized.width();
    let height = normalized.height();

    let dhash = compute_dhash(&normalized);
    let phash = compute_phash(&normalized);

    Some(PerceptualSignature {
        dhash,
        phash,
        width,
        height,
    })
}

fn compute_dhash(img: &image::DynamicImage) -> u64 {
    let gray = img.resize_exact(9, 8, FilterType::Triangle).to_luma8();
    let mut hash: u64 = 0;
    for y in 0..8 {
        for x in 0..8 {
            let left = gray.get_pixel(x, y).0[0];
            let right = gray.get_pixel(x + 1, y).0[0];
            if left > right {
                hash |= 1u64 << (y * 8 + x);
            }
        }
    }
    hash
}

/// Computes a 64-bit DCT pHash from a 32x32 grayscale downsample.
fn compute_phash(img: &image::DynamicImage) -> u64 {
    const N: usize = 32;
    let gray = img
        .resize_exact(N as u32, N as u32, FilterType::Triangle)
        .to_luma8();

    let mut matrix = [[0.0f32; N]; N];
    for y in 0..N {
        for x in 0..N {
            matrix[y][x] = gray.get_pixel(x as u32, y as u32).0[0] as f32;
        }
    }

    // 1D DCT on rows then columns for top-left 8x8 low-frequency coefficients
    let mut row_dct = [[0.0f32; 8]; N];
    for y in 0..N {
        for u in 0..8 {
            let mut sum = 0.0f32;
            for x in 0..N {
                sum +=
                    matrix[y][x] * ((PI * (2 * x + 1) as f32 * u as f32) / (2.0 * N as f32)).cos();
            }
            row_dct[y][u] = sum;
        }
    }

    let mut coeffs = [0.0f32; 64];
    for v in 0..8 {
        for u in 0..8 {
            let mut sum = 0.0f32;
            for y in 0..N {
                sum +=
                    row_dct[y][u] * ((PI * (2 * y + 1) as f32 * v as f32) / (2.0 * N as f32)).cos();
            }
            coeffs[v * 8 + u] = sum;
        }
    }

    // Median of the 63 AC coefficients (excluding DC coeff at index 0)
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

/// Weighted combined similarity percentage (60% pHash + 40% dHash).
pub fn combined_similarity_percent(
    dhash_a: u64,
    phash_a: u64,
    dhash_b: u64,
    phash_b: u64,
) -> (u8, u8) {
    let d_dist = hamming_distance(dhash_a, dhash_b) as u32;
    let p_dist = hamming_distance(phash_a, phash_b) as u32;
    let d_sim = ((64 - d_dist) * 100) as f32 / 64.0;
    let p_sim = ((64 - p_dist) * 100) as f32 / 64.0;
    let combined = (0.6 * p_sim + 0.4 * d_sim).round() as u8;
    let avg_dist = ((d_dist + p_dist) / 2) as u8;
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
        let (sim, _) = combined_similarity_percent(s1.dhash, s1.phash, s2.dhash, s2.phash);
        assert!(sim >= 85, "expected similarity >= 85, got {sim}");

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
