use crate::domain::RecycleSupport;

pub fn format_bytes(bytes: u64) -> String {
    const MB: f64 = 1024.0 * 1024.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    if bytes as f64 >= GB {
        format!("{:.2} GB", bytes as f64 / GB)
    } else {
        format!("{:.1} MB", bytes as f64 / MB)
    }
}

pub fn format_bytes_detailed(bytes: u64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = 1024.0 * 1024.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    let b = bytes as f64;
    if bytes == 0 {
        "0 Byte".to_string()
    } else if b >= GB {
        format!("{:.2} GB", b / GB)
    } else if b >= MB {
        format!("{:.2} MB", b / MB)
    } else if b >= KB {
        format!("{:.1} KB", b / KB)
    } else {
        format!("{bytes} Byte")
    }
}

pub fn format_elapsed(secs: u64) -> String {
    format!("{}:{:02}", secs / 60, secs % 60)
}

pub fn format_scan_pct(percent: f32) -> String {
    let clamped = (percent * 100.0).clamp(0.0, 100.0);
    format!("{clamped:.2}%")
}

pub fn format_hash_prefix(hash: Option<[u8; 32]>) -> String {
    match hash {
        Some(bytes) => bytes[..6]
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>(),
        None => "-".to_string(),
    }
}

pub fn recycle_label(support: RecycleSupport) -> &'static str {
    match support {
        RecycleSupport::Supported => "Supported",
        RecycleSupport::NetworkSharePermanent => "Unavailable (UNC)",
        RecycleSupport::RemovableOrUnsupported => "No Recycle Bin",
        RecycleSupport::Oversized => "Too large (>4 GB)",
    }
}

pub fn format_epoch_utc(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3600;
    let min = (rem % 3600) / 60;
    let sec = rem % 60;

    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{year:04}/{m:02}/{d:02} {hour:02}:{min:02}:{sec:02}")
}
