use image::DynamicImage;
use std::fs::File;
use std::io::Read;
use std::path::Path;

const MAX_HEADER_READ_BYTES: usize = 128 * 1024;
const MIN_THUMB_BYTES: usize = 512;

#[derive(Debug, Clone)]
pub struct JpegFastInfo {
    pub orientation: u16,
    pub main_dims: Option<(u32, u32)>,
    pub exif_thumbnail: Option<Vec<u8>>,
}

/// Reads the JPEG EXIF Orientation tag (0x0112) without adding external crate bloat.
/// Returns a value in `1..=8`, defaulting to `1` (upright) for non-JPEG or untagged files.
pub fn read_jpeg_exif_orientation(path: &Path) -> u16 {
    read_jpeg_fast_info(path).map_or(1, |info| info.orientation)
}

/// Parses EXIF Orientation (IFD0), optional embedded JPEG thumbnail (IFD1), and SOF0/SOF1/SOF2
/// main frame dimensions in a single <=128 KiB header read.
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
    let mut main_dims = None;
    let mut exif_thumbnail = None;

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
            let (orient, thumb) = parse_tiff_exif(&payload[6..]);
            if orientation == 1 && orient != 1 {
                orientation = orient;
            }
            if exif_thumbnail.is_none() {
                exif_thumbnail = thumb;
            }
        } else if matches!(marker, 0xC0..=0xC2) && payload.len() >= 5 && main_dims.is_none() {
            let h = u16::from_be_bytes([payload[1], payload[2]]) as u32;
            let w = u16::from_be_bytes([payload[3], payload[4]]) as u32;
            if w > 0 && h > 0 {
                main_dims = Some((w, h));
            }
        }

        if main_dims.is_some() && exif_thumbnail.is_some() {
            break;
        }
        pos += seg_len;
    }

    Some(JpegFastInfo {
        orientation,
        main_dims,
        exif_thumbnail,
    })
}

fn parse_tiff_exif(tiff: &[u8]) -> (u16, Option<Vec<u8>>) {
    if tiff.len() < 8 {
        return (1, None);
    }
    let little = match &tiff[0..2] {
        b"II" => true,
        b"MM" => false,
        _ => return (1, None),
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

    let mut orientation = 1u16;
    let ifd0_offset = read_u32(4) as usize;
    if ifd0_offset + 2 > tiff.len() {
        return (1, None);
    }
    let count0 = read_u16(ifd0_offset) as usize;
    for i in 0..count0 {
        let entry = ifd0_offset + 2 + i * 12;
        if entry + 12 > tiff.len() {
            break;
        }
        if read_u16(entry) == 0x0112 {
            let val = read_u16(entry + 8);
            if (1..=8).contains(&val) {
                orientation = val;
            }
        }
    }

    let next_ptr_off = ifd0_offset + 2 + count0 * 12;
    if next_ptr_off + 4 > tiff.len() {
        return (orientation, None);
    }
    let ifd1_offset = read_u32(next_ptr_off) as usize;
    if ifd1_offset == 0 || ifd1_offset + 2 > tiff.len() {
        return (orientation, None);
    }

    let count1 = read_u16(ifd1_offset) as usize;
    let mut compression: Option<u32> = None;
    let mut thumb_off: Option<usize> = None;
    let mut thumb_len: Option<usize> = None;

    for i in 0..count1 {
        let entry = ifd1_offset + 2 + i * 12;
        if entry + 12 > tiff.len() {
            break;
        }
        let tag = read_u16(entry);
        let field_type = read_u16(entry + 2);
        match tag {
            0x0103 => {
                let val = if field_type == 3 {
                    read_u16(entry + 8) as u32
                } else {
                    read_u32(entry + 8)
                };
                compression = Some(val);
            }
            0x0201 => thumb_off = Some(read_u32(entry + 8) as usize),
            0x0202 => thumb_len = Some(read_u32(entry + 8) as usize),
            _ => {}
        }
    }

    let thumb = match (thumb_off, thumb_len) {
        (Some(off), Some(len))
            if compression.unwrap_or(6) == 6
                && len >= MIN_THUMB_BYTES
                && off.checked_add(len).is_some_and(|end| end <= tiff.len())
                && tiff[off] == 0xFF
                && tiff[off + 1] == 0xD8 =>
        {
            Some(tiff[off..off + len].to_vec())
        }
        _ => None,
    };

    (orientation, thumb)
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
    fn parses_exif_orientation_ifd1_thumbnail_and_sof0_dimensions() {
        // Minimal little-endian TIFF containing IFD0 (Orientation=6) + IFD1 (JPEG thumbnail)
        let fake_thumb: Vec<u8> = [vec![0xFF, 0xD8, 0xFF, 0xD9], vec![0xAA; 600]].concat();
        let mut tiff = Vec::new();
        tiff.extend_from_slice(b"II");
        tiff.extend_from_slice(&42u16.to_le_bytes());
        tiff.extend_from_slice(&8u32.to_le_bytes()); // IFD0 offset = 8

        // IFD0 at 8: 1 entry -> 2 + 12 + 4 = 18 bytes -> IFD1 at 26
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x0112u16.to_le_bytes()); // Orientation
        tiff.extend_from_slice(&3u16.to_le_bytes()); // SHORT
        tiff.extend_from_slice(&1u32.to_le_bytes());
        tiff.extend_from_slice(&6u16.to_le_bytes());
        tiff.extend_from_slice(&0u16.to_le_bytes());
        tiff.extend_from_slice(&26u32.to_le_bytes()); // Next IFD = 26

        // IFD1 at 26: 3 entries -> 2 + 36 + 4 = 42 bytes -> thumb data at 68
        let thumb_offset = 68u32;
        tiff.extend_from_slice(&3u16.to_le_bytes());
        for (tag, ftype, val) in [
            (0x0103u16, 3u16, 6u32),
            (0x0201u16, 4u16, thumb_offset),
            (0x0202u16, 4u16, fake_thumb.len() as u32),
        ] {
            tiff.extend_from_slice(&tag.to_le_bytes());
            tiff.extend_from_slice(&ftype.to_le_bytes());
            tiff.extend_from_slice(&1u32.to_le_bytes());
            tiff.extend_from_slice(&val.to_le_bytes());
        }
        tiff.extend_from_slice(&0u32.to_le_bytes());
        tiff.extend_from_slice(&fake_thumb);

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
        assert_eq!(info.exif_thumbnail.as_deref(), Some(fake_thumb.as_slice()));
    }
}
