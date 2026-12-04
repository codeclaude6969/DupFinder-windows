use image::DynamicImage;
use std::fs::File;
use std::io::Read;
use std::path::Path;

const MAX_HEADER_READ_BYTES: usize = 128 * 1024;

#[derive(Debug, Clone)]
pub struct JpegFastInfo {
    pub orientation: u16,
    pub main_dims: Option<(u32, u32)>,
}

/// Reads the JPEG EXIF Orientation tag (0x0112) without adding external crate bloat.
/// Returns a value in `1..=8`, defaulting to `1` (upright) for non-JPEG or untagged files.
pub fn read_jpeg_exif_orientation(path: &Path) -> u16 {
    read_jpeg_fast_info(path).map_or(1, |info| info.orientation)
}

/// Parses EXIF Orientation (IFD0) and SOF0/SOF1/SOF2 main frame dimensions in a single
/// `<=128 KiB` header read.
pub fn read_jpeg_fast_info(path: &Path) -> Option<JpegFastInfo> {
    let mut file = File::open(path).ok()?;
    let mut buf = vec![0u8; MAX_HEADER_READ_BYTES];
    let mut total = 0usize;
    while total < buf.len() {
        let n = file.read(&mut buf[total..]).ok()?;
        if n == 0 {
            break;
        }
        total += n;
    }
    parse_jpeg_fast_info(&buf[..total])
}

pub fn parse_jpeg_fast_info(data: &[u8]) -> Option<JpegFastInfo> {
    if data.len() < 4 || data[0] != 0xFF || data[1] != 0xD8 {
        return None;
    }

    let mut orientation = 1u16;
    let mut seen_exif = false;
    let mut main_dims = None;

    let mut pos = 2usize;
    while pos + 1 < data.len() {
        if data[pos] != 0xFF {
            break;
        }
        while pos < data.len() && data[pos] == 0xFF {
            pos += 1;
        }
        if pos >= data.len() {
            break;
        }
        let marker = data[pos];
        pos += 1;

        if marker == 0x00 || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
            continue;
        }
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        if pos + 2 > data.len() {
            break;
        }
        let seg_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
        if seg_len < 2 || pos + seg_len > data.len() {
            break;
        }
        let payload = &data[pos + 2..pos + seg_len];

        if marker == 0xE1 && payload.len() >= 14 && &payload[..6] == b"Exif\0\0" {
            let orient = parse_tiff_exif_orientation(&payload[6..]);
            if orientation == 1 && orient != 1 {
                orientation = orient;
            }
            seen_exif = true;
        } else if matches!(marker, 0xC0..=0xC2) && payload.len() >= 5 && main_dims.is_none() {
            let h = u16::from_be_bytes([payload[1], payload[2]]) as u32;
            let w = u16::from_be_bytes([payload[3], payload[4]]) as u32;
            if w > 0 && h > 0 {
                main_dims = Some((w, h));
            }
        }

        if main_dims.is_some() && seen_exif {
            break;
        }
        pos += seg_len;
    }

    Some(JpegFastInfo {
        orientation,
        main_dims,
    })
}

fn parse_tiff_exif_orientation(tiff: &[u8]) -> u16 {
    if tiff.len() < 8 {
        return 1;
    }
    let little = match &tiff[0..2] {
        b"II" => true,
        b"MM" => false,
        _ => return 1,
    };
    let read_u16 = |off: usize| -> u16 {
        if off + 2 > tiff.len() {
            return 0;
        }
        if little {
            u16::from_le_bytes([tiff[off], tiff[off + 1]])
        } else {
            u16::from_be_bytes([tiff[off], tiff[off + 1]])
        }
    };
    let read_u32 = |off: usize| -> u32 {
        if off + 4 > tiff.len() {
            return 0;
        }
        if little {
            u32::from_le_bytes([tiff[off], tiff[off + 1], tiff[off + 2], tiff[off + 3]])
        } else {
            u32::from_be_bytes([tiff[off], tiff[off + 1], tiff[off + 2], tiff[off + 3]])
        }
    };

    let ifd0_offset = read_u32(4) as usize;
    if ifd0_offset
        .checked_add(2)
        .is_none_or(|end| end > tiff.len())
    {
        return 1;
    }
    let count0 = read_u16(ifd0_offset) as usize;
    for i in 0..count0 {
        let Some(off) = i.checked_mul(12).and_then(|o| o.checked_add(2)) else {
            break;
        };
        let Some(entry) = ifd0_offset.checked_add(off) else {
            break;
        };
        if entry.checked_add(12).is_none_or(|end| end > tiff.len()) {
            break;
        }
        if read_u16(entry) == 0x0112 {
            let val = read_u16(entry + 8);
            if (1..=8).contains(&val) {
                return val;
            }
        }
    }
    1
}

pub fn apply_exif_orientation(img: DynamicImage, orientation: u16) -> DynamicImage {
    match orientation {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_exif_orientation_and_sof0_dimensions() {
        let mut tiff = Vec::new();
        tiff.extend_from_slice(b"II");
        tiff.extend_from_slice(&42u16.to_le_bytes());
        tiff.extend_from_slice(&8u32.to_le_bytes());

        // IFD0 at 8: 1 entry (Orientation=6)
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x0112u16.to_le_bytes());
        tiff.extend_from_slice(&3u16.to_le_bytes());
        tiff.extend_from_slice(&1u32.to_le_bytes());
        tiff.extend_from_slice(&6u16.to_le_bytes());
        tiff.extend_from_slice(&0u16.to_le_bytes());
        tiff.extend_from_slice(&0u32.to_le_bytes());

        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE1];
        let app1_len = (2 + 6 + tiff.len()) as u16;
        jpeg.extend_from_slice(&app1_len.to_be_bytes());
        jpeg.extend_from_slice(b"Exif\0\0");
        jpeg.extend_from_slice(&tiff);
        // SOF0 marker with 4000x3000 dimensions
        jpeg.extend_from_slice(&[0xFF, 0xC0, 0x00, 0x0B, 0x08]);
        jpeg.extend_from_slice(&3000u16.to_be_bytes());
        jpeg.extend_from_slice(&4000u16.to_be_bytes());
        jpeg.extend_from_slice(&[0x01, 0x01, 0x11, 0x00, 0xFF, 0xDA]);

        let info = parse_jpeg_fast_info(&jpeg).expect("should parse JPEG headers");
        assert_eq!(info.orientation, 6);
        assert_eq!(info.main_dims, Some((4000, 3000)));
    }
}
