use crate::domain::{ImageEntry, VisionDescriptor};
use crate::hashing::perceptual::{
    aspect_ratio_compatible, combined_similarity_percent, mirrored_horizontal_similarity_percent,
};
use crate::hashing::vision_ai::{
    flipped_horizontal_descriptor, vision_component_scores, vision_similarity_ratio, VisionScores,
};

fn flat_image_similarity_pct(va: &VisionDescriptor, vb: &VisionDescriptor, s: VisionScores) -> u8 {
    let luma_sim = 1.0 - ((va.mean_luma as i16 - vb.mean_luma as i16).abs() as f32 / 255.0);
    let color_sim = 0.50 * s.chroma_sim + 0.50 * s.palette_sim;
    (color_sim * luma_sim * 100.0).round().clamp(1.0, 100.0) as u8
}

#[derive(Debug, Clone, Copy)]
pub struct HybridMatch {
    pub similarity_pct: u8,
    pub hamming_distance: u8,
}

/// Evaluates similarity between an anchor image and a candidate using a 5-signal Hybrid Model:
/// - Frequency domain: 64-bit 2D-DCT pHash (22%)
/// - Spatial gradients: horizontal + vertical 64-bit dHash (18%)
/// - Structural geometry: 2x2x8 Sobel HOG edge orientation descriptor (28%)
/// - Exposure-invariant structure: 4x4 mean-centered luma (14%)
/// - Color fidelity: 4x4 opponent chroma + 16-bin Hue-Chroma palette (18%)
///
/// Falls back cleanly to pure perceptual hashing when `use_offline_ai` is disabled.
pub fn score_hybrid_pair(
    anchor: &ImageEntry,
    cand: &ImageEntry,
    threshold_pct: u8,
    use_offline_ai: bool,
) -> Option<HybridMatch> {
    if threshold_pct >= 65
        && !aspect_ratio_compatible(anchor.width, anchor.height, cand.width, cand.height)
    {
        return None;
    }

    let d_a = anchor.dhash?;
    let v_a = anchor.v_dhash?;
    let p_a = anchor.phash?;
    let d_b = cand.dhash?;
    let v_b = cand.v_dhash?;
    let p_b = cand.phash?;

    let both_zero_hashes = d_a == 0 && v_a == 0 && p_a == 0 && d_b == 0 && v_b == 0 && p_b == 0;
    let (percep_sim, avg_dist) = combined_similarity_percent(d_a, v_a, p_a, d_b, v_b, p_b);

    if !use_offline_ai {
        // Guard flat/uniform images whose perceptual hashes collapse to 0x0.
        if let (true, Some(va), Some(vb)) = (both_zero_hashes, anchor.vision, cand.vision) {
            let s = vision_component_scores(&va, &vb);
            let flat_pct = flat_image_similarity_pct(&va, &vb, s);
            return (flat_pct >= threshold_pct).then_some(HybridMatch {
                similarity_pct: flat_pct,
                hamming_distance: avg_dist,
            });
        }
        return (percep_sim >= threshold_pct).then_some(HybridMatch {
            similarity_pct: percep_sim,
            hamming_distance: avg_dist,
        });
    }

    let (Some(va), Some(vb)) = (anchor.vision, cand.vision) else {
        return (percep_sim >= threshold_pct).then_some(HybridMatch {
            similarity_pct: percep_sim,
            hamming_distance: avg_dist,
        });
    };

    let direct_scores = vision_component_scores(&va, &vb);
    let direct_ai = vision_similarity_ratio(&va, &vb);

    // Check horizontally mirrored match when palette matches well and threshold allows near-matches
    let (best_ai, best_scores, eff_percep, eff_dist) = if threshold_pct <= 94
        && direct_scores.palette_sim >= 0.78
    {
        let vb_flip = flipped_horizontal_descriptor(&vb);
        let flip_ai = vision_similarity_ratio(&va, &vb_flip);
        let (flip_p, flip_d) = mirrored_horizontal_similarity_percent(d_a, v_a, p_a, d_b, v_b, p_b);
        let direct_total = 0.55 * (direct_ai * 100.0) + 0.45 * (percep_sim as f32);
        let flip_total = 0.55 * (flip_ai * 100.0) + 0.45 * (flip_p as f32);
        if flip_total > direct_total + 4.0 && flip_ai + 0.01 >= direct_ai {
            // Discount mirrored copy slightly so un-mirrored copies rank higher
            (
                flip_ai * 0.96,
                vision_component_scores(&va, &vb_flip),
                (flip_p.max(percep_sim) as f32 * 0.96).round() as u8,
                flip_d.min(avg_dist),
            )
        } else {
            (direct_ai, direct_scores, percep_sim, avg_dist)
        }
    } else {
        (direct_ai, direct_scores, percep_sim, avg_dist)
    };

    // Guard flat/uniform images (e.g., solid black vs solid white, solid red vs solid blue)
    // whose perceptual hashes are identically 0x0 despite having unrelated colors/brightness.
    let flat_luma_a = va.luma_structure.iter().all(|&v| v == 0);
    let flat_luma_b = vb.luma_structure.iter().all(|&v| v == 0);
    if both_zero_hashes && flat_luma_a && flat_luma_b && best_scores.edge_sim < 0.1 {
        let flat_pct = flat_image_similarity_pct(&va, &vb, best_scores);
        return (flat_pct >= threshold_pct).then_some(HybridMatch {
            similarity_pct: flat_pct,
            hamming_distance: eff_dist,
        });
    }

    // Hybrid blend: 60% Offline Vision AI + 40% Multi-hash Perceptual
    let mut hybrid_pct = (0.40 * (eff_percep as f32)
        + 0.28 * (best_scores.edge_sim * 100.0)
        + 0.14 * (best_scores.luma_sim * 100.0)
        + 0.18 * (0.55 * best_scores.chroma_sim + 0.45 * best_scores.palette_sim) * 100.0)
        .max(0.55 * (best_ai * 100.0) + 0.45 * (eff_percep as f32));

    // Structural coherence guard prevents unrelated scenes with similar sky/palette from
    // clearing high thresholds solely via non-negative HOG edge baseline.
    if threshold_pct >= 75
        && ((best_scores.edge_sim < 0.28 && eff_percep < 68)
            || (eff_percep < 64 && best_scores.luma_sim < 0.85)
            || eff_percep < 56)
    {
        hybrid_pct *= 0.72;
    }

    // Opposite-color guard prevents strongly mismatched color palettes from falsely grouping
    let both_colorful =
        va.color_palette.iter().any(|&v| v != 0) && vb.color_palette.iter().any(|&v| v != 0);
    if both_colorful
        && threshold_pct >= 50
        && best_scores.palette_sim < 0.20
        && best_scores.chroma_sim < 0.25
    {
        hybrid_pct *= 0.72;
    }

    let final_pct = hybrid_pct.round().clamp(1.0, 100.0) as u8;
    (final_pct >= threshold_pct).then_some(HybridMatch {
        similarity_pct: final_pct,
        hamming_distance: eff_dist,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::RecycleSupport;
    use crate::hashing::perceptual::compute_perceptual_signature;
    use image::{Rgb, RgbImage};
    use std::path::PathBuf;

    fn entry_from_sig(id: u64, path: PathBuf) -> ImageEntry {
        let sig = compute_perceptual_signature(&path).unwrap();
        ImageEntry {
            id,
            path,
            file_name: format!("img_{id}.png"),
            size_bytes: 10_000,
            modified_epoch_secs: 1_000,
            width: sig.width,
            height: sig.height,
            format_label: "PNG".to_string(),
            identity: None,
            partial_hash: None,
            full_blake3: None,
            dhash: Some(sig.dhash),
            v_dhash: Some(sig.v_dhash),
            phash: Some(sig.phash),
            vision: Some(sig.vision),
            recycle_support: RecycleSupport::Supported,
        }
    }

    #[test]
    fn hybrid_model_matches_bright_resize_mirror_and_rejects_different_scene() {
        let tmp = std::env::temp_dir().join("prism_hybrid_test");
        let _ = std::fs::create_dir_all(&tmp);
        let p_orig = tmp.join("orig.png");
        let p_edit = tmp.join("edit.png");
        let p_mir = tmp.join("mirror.png");
        let p_diff = tmp.join("diff.png");

        let mut img_orig = RgbImage::new(96, 96);
        let mut img_edit = RgbImage::new(64, 64);
        let mut img_diff = RgbImage::new(96, 96);

        for y in 0..96 {
            for x in 0..96 {
                let sky = y < 48;
                let px = if sky {
                    Rgb([90, 165, 235])
                } else {
                    Rgb([35, 130, ((x * 2) % 120) as u8])
                };
                img_orig.put_pixel(x, y, px);

                let diff_px = if x < 48 {
                    Rgb([220, 60, 50])
                } else {
                    Rgb([40, 35, ((y * 3) % 150) as u8])
                };
                img_diff.put_pixel(x, y, diff_px);
            }
        }
        for y in 0..64 {
            for x in 0..64 {
                let sky = (y * 96 / 64) < 48;
                let px = if sky {
                    Rgb([115, 185, 245])
                } else {
                    Rgb([50, 150, (((x * 96 / 64) * 2) % 120) as u8])
                };
                img_edit.put_pixel(x, y, px);
            }
        }
        let img_mir = image::imageops::flip_horizontal(&img_orig);

        img_orig.save(&p_orig).unwrap();
        img_edit.save(&p_edit).unwrap();
        img_mir.save(&p_mir).unwrap();
        img_diff.save(&p_diff).unwrap();

        let e_orig = entry_from_sig(1, p_orig);
        let e_edit = entry_from_sig(2, p_edit);
        let e_mir = entry_from_sig(3, p_mir);
        let e_diff = entry_from_sig(4, p_diff);

        assert!(score_hybrid_pair(&e_orig, &e_edit, 85, true).is_some());
        assert!(score_hybrid_pair(&e_orig, &e_mir, 88, true).is_some());
        assert!(score_hybrid_pair(&e_orig, &e_diff, 80, true).is_none());

        let p_red = tmp.join("red.png");
        let p_blue = tmp.join("blue.png");
        RgbImage::from_pixel(64, 64, Rgb([230, 25, 25]))
            .save(&p_red)
            .unwrap();
        RgbImage::from_pixel(64, 64, Rgb([25, 45, 235]))
            .save(&p_blue)
            .unwrap();
        let e_red = entry_from_sig(5, p_red);
        let e_blue = entry_from_sig(6, p_blue);
        assert!(score_hybrid_pair(&e_red, &e_blue, 50, true).is_none());
        assert!(score_hybrid_pair(&e_red, &e_blue, 80, false).is_none());

        let p_w1 = tmp.join("w1.png");
        let p_w2 = tmp.join("w2.png");
        RgbImage::from_pixel(64, 64, Rgb([250, 250, 250]))
            .save(&p_w1)
            .unwrap();
        RgbImage::from_pixel(64, 64, Rgb([250, 250, 250]))
            .save(&p_w2)
            .unwrap();
        let e_w1 = entry_from_sig(7, p_w1);
        let e_w2 = entry_from_sig(8, p_w2);
        assert!(score_hybrid_pair(&e_w1, &e_w2, 95, true).is_some());
        assert!(score_hybrid_pair(&e_w1, &e_w2, 95, false).is_some());

        // Solid black vs solid white must never falsely match
        let p_blk = tmp.join("black.png");
        RgbImage::from_pixel(64, 64, Rgb([0, 0, 0]))
            .save(&p_blk)
            .unwrap();
        let e_blk = entry_from_sig(9, p_blk);
        assert!(score_hybrid_pair(&e_blk, &e_w1, 30, true).is_none());
        assert!(score_hybrid_pair(&e_blk, &e_w1, 30, false).is_none());

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
