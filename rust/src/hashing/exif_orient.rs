use image::DynamicImage;
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// Reads the JPEG EXIF Orientation tag (0x0112) without adding external crate bloat.
/// Returns a value in `1..=8`, defaulting to `1` (upright) for non-JPEG or untagged files.
pub fn read_jpeg_exif_orientation(path: &Path) -> u16 {
    let mut file = match File::open(path) {
        Ok(f) => f,
        Err(_) => return 1,
    };
    let mut buf = [0u8; 64 * 1024];
    let n = match file.read(&mut buf) {
        Ok(n) if n > 12 => n,
        _ => return 1,
    };
    let data = &buf[..n];
    if data[0] != 0xFF || data[1] != 0xD8 {
        return 1;
    }

    let mut pos = 2usize;
    while pos + 4 < data.len() {
        if data[pos] != 0xFF {
            break;
        }
        let marker = data[pos + 1];
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        let seg_len = u16::from_be_bytes([data[pos + 2], data[pos + 3]]) as usize;
        if seg_len < 2 || pos + 2 + seg_len > data.len() {
            break;
        }
        if marker == 0xE1 && seg_len >= 14 && &data[pos + 4..pos + 10] == b"Exif\0\0" {
            return parse_tiff_orientation(&data[pos + 10..pos + 2 + seg_len]);
        }
        pos += 2 + seg_len;
    }
    1
}

fn parse_tiff_orientation(tiff: &[u8]) -> u16 {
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

    let ifd_offset = read_u32(4) as usize;
    if ifd_offset + 2 > tiff.len() {
        return 1;
    }
    let count = read_u16(ifd_offset) as usize;
    for i in 0..count {
        let entry = ifd_offset + 2 + i * 12;
        if entry + 12 > tiff.len() {
            break;
        }
        let tag = read_u16(entry);
        if tag == 0x0112 {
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
