use crate::domain::VisionDescriptor;
use image::imageops::FilterType;
use image::DynamicImage;
use std::f32::consts::PI;

const GRID: usize = 64;
const PIXELS: usize = GRID * GRID;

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

/// Computes normalized multi-modal offline vision similarity in `[0.0, 1.0]`.
pub fn vision_similarity_ratio(a: &VisionDescriptor, b: &VisionDescriptor) -> f32 {
    let edge_sim = cosine_i8(&a.edge_structure, &b.edge_structure).max(0.0);
    let luma_sim = ((cosine_i8(&a.luma_structure, &b.luma_structure) + 1.0) * 0.5).clamp(0.0, 1.0);
    let chroma_sim =
        ((cosine_i8(&a.spatial_chroma, &b.spatial_chroma) + 1.0) * 0.5).clamp(0.0, 1.0);
    let palette_sim = cosine_i8(&a.color_palette, &b.color_palette).max(0.0);

    (0.40 * edge_sim + 0.25 * luma_sim + 0.20 * chroma_sim + 0.15 * palette_sim).clamp(0.0, 1.0)
}

fn downsample_to_64x64_rgb(img: &DynamicImage) -> RgbPlanes {
    let w = img.width() as usize;
    let h = img.height() as usize;
    let mut r = [0.0f32; PIXELS];
    let mut g = [0.0f32; PIXELS];
    let mut b = [0.0f32; PIXELS];

    if w < GRID || h < GRID {
        let resized = img.resize_exact(GRID as u32, GRID as u32, FilterType::Triangle);
        let rgb = resized.to_rgb8();
        for (i, px) in rgb.as_raw().chunks_exact(3).enumerate() {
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
            accumulate_planes(
                rgba.as_raw(),
                w,
                h,
                4,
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
            if mag <= 1.0 {
                continue;
            }
            let mut angle = gy.atan2(gx);
            if angle < 0.0 {
                angle += PI;
            }
            let bin = ((angle / PI) * 8.0).floor().clamp(0.0, 7.0) as usize;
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

fn cosine_i8(a: &[i8], b: &[i8]) -> f32 {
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
        return 1.0;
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
}
