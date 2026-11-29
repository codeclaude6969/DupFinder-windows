use crate::domain::ImageEntry;
use crate::hashing::perceptual::{aspect_ratio_compatible, combined_similarity_percent};
use crate::hashing::vision_ai::{
    flipped_horizontal_descriptor, vision_component_scores, vision_similarity_ratio,
};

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

    let (percep_sim, avg_dist) = combined_similarity_percent(d_a, v_a, p_a, d_b, v_b, p_b);

    if !use_offline_ai {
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
    let (best_ai, best_scores) = if threshold_pct <= 94 && direct_scores.palette_sim >= 0.78 {
        let vb_flip = flipped_horizontal_descriptor(&vb);
        let flip_ai = vision_similarity_ratio(&va, &vb_flip);
        if flip_ai > direct_ai + 0.08 {
            // Discount mirrored copy slightly so non-mirrored duplicates rank higher
            (flip_ai * 0.94, vision_component_scores(&va, &vb_flip))
        } else {
            (direct_ai, direct_scores)
        }
    } else {
        (direct_ai, direct_scores)
    };

    // Hybrid blend: 60% Offline Vision AI + 40% Multi-hash Perceptual
    let mut hybrid_pct = (0.40 * (percep_sim as f32)
        + 0.28 * (best_scores.edge_sim * 100.0)
        + 0.14 * (best_scores.luma_sim * 100.0)
        + 0.18 * (0.55 * best_scores.chroma_sim + 0.45 * best_scores.palette_sim) * 100.0)
        .max(0.55 * (best_ai * 100.0) + 0.45 * (percep_sim as f32));

    // Structural mismatch guard prevents unrelated neutral-background scenes from false matches
    if threshold_pct >= 75 && best_scores.edge_sim < 0.28 && percep_sim < 68 {
        hybrid_pct *= 0.72;
    }

    let final_pct = hybrid_pct.round().clamp(1.0, 100.0) as u8;
    (final_pct >= threshold_pct).then_some(HybridMatch {
        similarity_pct: final_pct,
        hamming_distance: avg_dist,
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
    fn hybrid_model_matches_bright_resize_and_rejects_different_scene() {
        let tmp = std::env::temp_dir().join("clearframe_hybrid_test");
        let _ = std::fs::create_dir_all(&tmp);
        let p_orig = tmp.join("orig.png");
        let p_edit = tmp.join("edit.png");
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

        img_orig.save(&p_orig).unwrap();
        img_edit.save(&p_edit).unwrap();
        img_diff.save(&p_diff).unwrap();

        let e_orig = entry_from_sig(1, p_orig);
        let e_edit = entry_from_sig(2, p_edit);
        let e_diff = entry_from_sig(3, p_diff);

        let matched = score_hybrid_pair(&e_orig, &e_edit, 85, true);
        assert!(matched.is_some(), "expected brightened resize >= 85%");
        let rejected = score_hybrid_pair(&e_orig, &e_diff, 80, true);
        assert!(rejected.is_none(), "expected different scene rejected");

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
