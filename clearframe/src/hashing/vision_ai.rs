use crate::domain::VisionDescriptor;
use image::imageops::FilterType;
use image::DynamicImage;
use std::f32::consts::PI;

const GRID: usize = 64;
const PIXELS: usize = GRID * GRID;

#[derive(Debug, Clone, Copy)]
pub struct VisionScores {
    pub edge_sim: f32,
    pub luma_sim: f32,
    pub chroma_sim: f32,
    pub palette_sim: f32,
}

struct RgbPlanes {
    r: [f32; PIXELS],
    g: [f32; PIXELS],
    b: [f32; PIXELS],
}

/// Pure-Rust offline computer-vision descriptor extracted in a single pass from a 64x64 RGB grid:
/// - 4x4 mean-centered luma structure (exposure invariant)
/// - 4x4 spatial opponent chroma (R-G, Y-B)
/// - 16-bin Hue-Chroma palette distribution (crop/pan resilient)
/// - 2x2 quadrant x 8-bin Sobel edge orientation histogram (HOG structural descriptor)
pub fn extract_vision_descriptor(img: &DynamicImage) -> VisionDescriptor {
    let planes = downsample_to_64x64_rgb(img);

    let mut luma = [0.0f32; PIXELS];
    let mut cell_luma = [0.0f32; 16];
    let mut cell_rg = [0.0f32; 16];
    let mut cell_yb = [0.0f32; 16];
    let mut palette_bins = [0.0f32; 16];

    for y in 0..GRID {
        let cy = y / 16;
        for x in 0..GRID {
            let idx = y * GRID + x;
            let r = planes.r[idx];
            let g = planes.g[idx];
            let b = planes.b[idx];

            let y_val = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[idx] = y_val;

            let cell = cy * 4 + (x / 16);
            cell_luma[cell] += y_val;
            cell_rg[cell] += (r - g) / 255.0;
            cell_yb[cell] += (0.5 * (r + g) - b) / 255.0;

            accumulate_hue_bin(r, g, b, &mut palette_bins);
        }
    }

    let mean_luma = cell_luma.iter().sum::<f32>() / 16.0;
    for val in &mut cell_luma {
        *val -= mean_luma;
    }

    let mut chroma_raw = [0.0f32; 32];
    for c in 0..16 {
        chroma_raw[c * 2] = cell_rg[c];
        chroma_raw[c * 2 + 1] = cell_yb[c];
    }

    let hog_raw = compute_hog_quadrants(&luma);

    VisionDescriptor {
        luma_structure: quantize_l2_unit_16(&cell_luma),
        spatial_chroma: quantize_l2_unit_32(&chroma_raw),
        color_palette: quantize_l2_unit_16(&palette_bins),
        edge_structure: quantize_l2_unit_32(&hog_raw),
    }
}

/// Encodes sign/activity bits from luma structure (16), spatial chroma (32), and edge bins (16)
/// into a 64-bit Locality-Sensitive Hash (LSH) for BK-Tree indexing.
/// Edge pairs `(0,4), (1,7), (2,6), (3,5)` per quadrant are mirror-symmetric under horizontal flip.
pub fn vision_lsh_hash(v: &VisionDescriptor) -> u64 {
    const EDGE_PAIRS: [(usize, usize); 4] = [(0, 4), (1, 7), (2, 6), (3, 5)];
    let mut h: u64 = 0;
    for (i, &val) in v.luma_structure.iter().enumerate() {
        if val > 0 {
            h |= 1u64 << i;
        }
    }
    for (i, &val) in v.spatial_chroma.iter().enumerate() {
        if val > 0 {
            h |= 1u64 << (16 + i);
        }
    }
    for quad in 0..4 {
        for (p_idx, &(b1, b2)) in EDGE_PAIRS.iter().enumerate() {
            let base = quad * 8;
            let pair_energy =
                v.edge_structure[base + b1] as i16 + v.edge_structure[base + b2] as i16;
            if pair_energy > 28 {
                h |= 1u64 << (48 + quad * 4 + p_idx);
            }
        }
    }
    h
}

/// Mirrors a VisionDescriptor horizontally in O(1) to catch un-tagged mirrored photos.
pub fn flipped_horizontal_descriptor(v: &VisionDescriptor) -> VisionDescriptor {
    let mut luma = [0i8; 16];
    let mut chroma = [0i8; 32];
    let mut edges = [0i8; 32];

    for row in 0..4 {
        for col in 0..4 {
            let src = row * 4 + (3 - col);
            let dst = row * 4 + col;
            luma[dst] = v.luma_structure[src];
            chroma[dst * 2] = v.spatial_chroma[src * 2];
            chroma[dst * 2 + 1] = v.spatial_chroma[src * 2 + 1];
        }
    }

    // Swap left/right quadrants (0<->1, 2<->3) and mirror angle bin b -> (8 - b) % 8
    let quad_map = [1usize, 0, 3, 2];
    for (dst_q, &src_q) in quad_map.iter().enumerate() {
        for bin in 0..8 {
            let src_bin = (8 - bin) % 8;
            edges[dst_q * 8 + bin] = v.edge_structure[src_q * 8 + src_bin];
        }
    }

    VisionDescriptor {
        luma_structure: luma,
        spatial_chroma: chroma,
        color_palette: v.color_palette,
        edge_structure: edges,
    }
}

/// Returns individual component similarities in `[0.0, 1.0]`.
pub fn vision_component_scores(a: &VisionDescriptor, b: &VisionDescriptor) -> VisionScores {
    let edge_sim = cosine_i8(&a.edge_structure, &b.edge_structure, 0.0).max(0.0);
    let luma_sim =
        ((cosine_i8(&a.luma_structure, &b.luma_structure, 0.5) + 1.0) * 0.5).clamp(0.0, 1.0);
    let chroma_sim =
        ((cosine_i8(&a.spatial_chroma, &b.spatial_chroma, 1.0) + 1.0) * 0.5).clamp(0.0, 1.0);
    let palette_sim = cosine_i8(&a.color_palette, &b.color_palette, 1.0).max(0.0);

    VisionScores {
        edge_sim,
        luma_sim,
        chroma_sim,
        palette_sim,
    }
}

/// Computes normalized multi-modal offline vision similarity in `[0.0, 1.0]`.
pub fn vision_similarity_ratio(a: &VisionDescriptor, b: &VisionDescriptor) -> f32 {
    let s = vision_component_scores(a, b);
    (0.40 * s.edge_sim + 0.25 * s.luma_sim + 0.20 * s.chroma_sim + 0.15 * s.palette_sim)
        .clamp(0.0, 1.0)
}

fn downsample_to_64x64_rgb(img: &DynamicImage) -> RgbPlanes {
    let w = img.width() as usize;
    let h = img.height() as usize;
    let mut r = [0.0f32; PIXELS];
    let mut g = [0.0f32; PIXELS];
    let mut b = [0.0f32; PIXELS];

    if let DynamicImage::ImageRgb8(rgb) = img {
        if w == GRID && h == GRID {
            for (i, px) in rgb.as_raw().as_chunks::<3>().0.iter().enumerate() {
                r[i] = px[0] as f32;
                g[i] = px[1] as f32;
                b[i] = px[2] as f32;
            }
            return RgbPlanes { r, g, b };
        }
    }

    if w < GRID || h < GRID {
        let rgba = img.to_rgba8();
        let mut flat = image::RgbImage::new(img.width(), img.height());
        let (dst_chunks, _) = flat.as_mut().as_chunks_mut::<3>();
        let (src_chunks, _) = rgba.as_raw().as_chunks::<4>();
        for (dst, src) in dst_chunks.iter_mut().zip(src_chunks.iter()) {
            let a = src[3] as u16;
            let inv = 255 - a;
            dst[0] = ((src[0] as u16 * a + 255 * inv + 127) / 255) as u8;
            dst[1] = ((src[1] as u16 * a + 255 * inv + 127) / 255) as u8;
            dst[2] = ((src[2] as u16 * a + 255 * inv + 127) / 255) as u8;
        }
        let resized = DynamicImage::ImageRgb8(flat).resize_exact(
            GRID as u32,
            GRID as u32,
            FilterType::Triangle,
        );
        let rgb = resized.to_rgb8();
        for (i, px) in rgb.as_raw().as_chunks::<3>().0.iter().enumerate() {
            r[i] = px[0] as f32;
            g[i] = px[1] as f32;
            b[i] = px[2] as f32;
        }
        return RgbPlanes { r, g, b };
    }

    let mut sr = [0.0f64; PIXELS];
    let mut sg = [0.0f64; PIXELS];
    let mut sb = [0.0f64; PIXELS];
    let mut counts = [0u32; PIXELS];
    let x_bucket: Vec<usize> = (0..w).map(|x| (x * GRID) / w).collect();

    match img {
        DynamicImage::ImageRgb8(rgb) => {
            accumulate_planes(
                rgb.as_raw(),
                w,
                h,
                3,
                &x_bucket,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
        DynamicImage::ImageRgba8(rgba) => {
            accumulate_rgba_planes(
                rgba.as_raw(),
                w,
                h,
                &x_bucket,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
        DynamicImage::ImageLuma8(gray) => {
            let raw = gray.as_raw();
            for y in 0..h {
                let row_off = ((y * GRID) / h) * GRID;
                let row = &raw[y * w..(y + 1) * w];
                for (x, &v) in row.iter().enumerate() {
                    let cell = row_off + x_bucket[x];
                    let vf = v as f64;
                    sr[cell] += vf;
                    sg[cell] += vf;
                    sb[cell] += vf;
                    counts[cell] += 1;
                }
            }
        }
        _ if img.color().has_alpha() => {
            let rgba = img.to_rgba8();
            accumulate_rgba_planes(
                rgba.as_raw(),
                w,
                h,
                &x_bucket,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
        _ => {
            let rgb = img.to_rgb8();
            accumulate_planes(
                rgb.as_raw(),
                w,
                h,
                3,
                &x_bucket,
                &mut sr,
                &mut sg,
                &mut sb,
                &mut counts,
            );
        }
    }

    for (i, &cnt) in counts.iter().enumerate() {
        if cnt > 0 {
            let inv = 1.0 / cnt as f64;
            r[i] = (sr[i] * inv) as f32;
            g[i] = (sg[i] * inv) as f32;
            b[i] = (sb[i] * inv) as f32;
        }
    }

    RgbPlanes { r, g, b }
}

#[allow(clippy::too_many_arguments)]
fn accumulate_planes(
    raw: &[u8],
    w: usize,
    h: usize,
    channels: usize,
    x_bucket: &[usize],
    sr: &mut [f64; PIXELS],
    sg: &mut [f64; PIXELS],
    sb: &mut [f64; PIXELS],
    counts: &mut [u32; PIXELS],
) {
    let stride = w * channels;
    for y in 0..h {
        let row_off = ((y * GRID) / h) * GRID;
        let row = &raw[y * stride..(y + 1) * stride];
        for (x, px) in row.chunks_exact(channels).enumerate() {
            let cell = row_off + x_bucket[x];
            sr[cell] += px[0] as f64;
            sg[cell] += px[1] as f64;
            sb[cell] += px[2] as f64;
            counts[cell] += 1;
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn accumulate_rgba_planes(
    raw: &[u8],
    w: usize,
    h: usize,
    x_bucket: &[usize],
    sr: &mut [f64; PIXELS],
    sg: &mut [f64; PIXELS],
    sb: &mut [f64; PIXELS],
    counts: &mut [u32; PIXELS],
) {
    let stride = w * 4;
    for y in 0..h {
        let row_off = ((y * GRID) / h) * GRID;
        let row = &raw[y * stride..(y + 1) * stride];
        for (x, px) in row.as_chunks::<4>().0.iter().enumerate() {
            let cell = row_off + x_bucket[x];
            let a = px[3] as f64 / 255.0;
            let inv = 255.0 * (1.0 - a);
            sr[cell] += px[0] as f64 * a + inv;
            sg[cell] += px[1] as f64 * a + inv;
            sb[cell] += px[2] as f64 * a + inv;
            counts[cell] += 1;
        }
    }
}

fn accumulate_hue_bin(r: f32, g: f32, b: f32, bins: &mut [f32; 16]) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let delta = max - min;
    if delta <= 2.0 {
        return;
    }

    let mut hue = if (max - r).abs() < f32::EPSILON {
        ((g - b) / delta) % 6.0
    } else if (max - g).abs() < f32::EPSILON {
        (b - r) / delta + 2.0
    } else {
        (r - g) / delta + 4.0
    };
    if hue < 0.0 {
        hue += 6.0;
    }

    let bin = ((hue / 6.0) * 16.0).floor().clamp(0.0, 15.0) as usize;
    bins[bin] += delta / 255.0;
}

fn compute_hog_quadrants(luma: &[f32; PIXELS]) -> [f32; 32] {
    let mut hog = [0.0f32; 32];
    for y in 1..(GRID - 1) {
        let qy = if y >= 32 { 2 } else { 0 };
        for x in 1..(GRID - 1) {
            let gx = luma[y * GRID + x + 1] - luma[y * GRID + x - 1];
            let gy = luma[(y + 1) * GRID + x] - luma[(y - 1) * GRID + x];
            let mag = (gx * gx + gy * gy).sqrt();
            if mag <= 0.5 {
                continue;
            }
            let mut angle = gy.atan2(gx);
            if angle < 0.0 {
                angle += PI;
            }
            let bin = (((angle + PI / 16.0) / PI) * 8.0).floor() as usize % 8;
            let quad = qy + usize::from(x >= 32);
            hog[quad * 8 + bin] += mag;
        }
    }
    hog
}

fn quantize_l2_unit_16(src: &[f32; 16]) -> [i8; 16] {
    let mut out = [0i8; 16];
    let norm = src.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm <= 1e-5 {
        return out;
    }
    let scale = 127.0 / norm;
    for (dst, &val) in out.iter_mut().zip(src.iter()) {
        *dst = (val * scale).round().clamp(-127.0, 127.0) as i8;
    }
    out
}

fn quantize_l2_unit_32(src: &[f32; 32]) -> [i8; 32] {
    let mut out = [0i8; 32];
    let norm = src.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm <= 1e-5 {
        return out;
    }
    let scale = 127.0 / norm;
    for (dst, &val) in out.iter_mut().zip(src.iter()) {
        *dst = (val * scale).round().clamp(-127.0, 127.0) as i8;
    }
    out
}

fn cosine_i8(a: &[i8], b: &[i8], both_empty_score: f32) -> f32 {
    let mut dot: i32 = 0;
    let mut na: i32 = 0;
    let mut nb: i32 = 0;
    for (&x, &y) in a.iter().zip(b.iter()) {
        let ix = x as i32;
        let iy = y as i32;
        dot += ix * iy;
        na += ix * ix;
        nb += iy * iy;
    }
    if na == 0 && nb == 0 {
        return both_empty_score;
    }
    if na == 0 || nb == 0 {
        return 0.0;
    }
    let denom = ((na as f32) * (nb as f32)).sqrt();
    (dot as f32 / denom).clamp(-1.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    #[test]
    fn offline_vision_distinguishes_color_and_matches_exposure_shift() {
        let mut warm = RgbImage::new(64, 64);
        let mut warm_bright = RgbImage::new(64, 64);
        let mut cool = RgbImage::new(64, 64);

        for y in 0..64 {
            for x in 0..64 {
                let grad = ((x * 3 + y) % 180) as u8;
                warm.put_pixel(x, y, Rgb([210, 90, grad / 2]));
                warm_bright.put_pixel(x, y, Rgb([245, 120, (grad / 2).saturating_add(25)]));
                cool.put_pixel(x, y, Rgb([grad / 3, 95, 225]));
            }
        }

        let d_warm = extract_vision_descriptor(&DynamicImage::ImageRgb8(warm));
        let d_bright = extract_vision_descriptor(&DynamicImage::ImageRgb8(warm_bright));
        let d_cool = extract_vision_descriptor(&DynamicImage::ImageRgb8(cool));

        let same_sim = vision_similarity_ratio(&d_warm, &d_bright);
        let diff_sim = vision_similarity_ratio(&d_warm, &d_cool);

        assert!(same_sim >= 0.85, "expected high similarity, got {same_sim}");
        assert!(
            same_sim > diff_sim + 0.15,
            "expected warm vs cool ({diff_sim}) lower than warm vs bright ({same_sim})"
        );
    }

    #[test]
    fn flipped_descriptor_recovers_mirrored_image() {
        let mut img = RgbImage::new(64, 64);
        for y in 0..64 {
            for x in 0..64 {
                let r = if x < 32 { 220 } else { 40 };
                let g = ((y * 3) % 255) as u8;
                img.put_pixel(x, y, Rgb([r, g, 90]));
            }
        }
        let mirrored = image::imageops::flip_horizontal(&img);

        let d_orig = extract_vision_descriptor(&DynamicImage::ImageRgb8(img));
        let d_mir = extract_vision_descriptor(&DynamicImage::ImageRgb8(mirrored));
        let d_mir_flipped = flipped_horizontal_descriptor(&d_mir);

        let sim = vision_similarity_ratio(&d_orig, &d_mir_flipped);
        assert!(sim >= 0.90, "expected flipped match >= 0.90, got {sim}");

        let lsh_orig = vision_lsh_hash(&d_orig);
        let lsh_flip = vision_lsh_hash(&d_mir_flipped);
        let lsh_dist = (lsh_orig ^ lsh_flip).count_ones();
        assert!(lsh_dist <= 4, "expected tight mirror LSH, got {lsh_dist}");
    }

    #[test]
    fn transparent_rgba_with_hidden_rgb_garbage_matches_identically() {
        let mut a = image::RgbaImage::new(64, 64);
        let mut b = image::RgbaImage::new(64, 64);
        for y in 0..64 {
            for x in 0..64 {
                if (16..48).contains(&x) && (16..48).contains(&y) {
                    let px = image::Rgba([200, 60, 40, 255]);
                    a.put_pixel(x, y, px);
                    b.put_pixel(x, y, px);
                } else {
                    a.put_pixel(x, y, image::Rgba([0, 0, 0, 0]));
                    b.put_pixel(x, y, image::Rgba([255, 255, 255, 0]));
                }
            }
        }
        let da = extract_vision_descriptor(&DynamicImage::ImageRgba8(a));
        let db = extract_vision_descriptor(&DynamicImage::ImageRgba8(b));
        assert!(vision_similarity_ratio(&da, &db) >= 0.99);
    }

    #[test]
    fn monochrome_images_score_full_similarity_without_chroma_penalty() {
        let mut a = RgbImage::new(64, 64);
        for y in 0..64 {
            for x in 0..64 {
                let v = ((x * 5 + y * 3) % 250) as u8;
                a.put_pixel(x, y, Rgb([v, v, v]));
            }
        }
        let da = extract_vision_descriptor(&DynamicImage::ImageRgb8(a));
        assert!(vision_similarity_ratio(&da, &da) >= 0.99);
    }
}
