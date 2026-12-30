//! Cross-platform Microsoft Edge Neural TTS engine (Windows & Linux).
//! Implements Microsoft Edge Read Aloud WSS protocol with Sec-MS-GEC v2 DRM
//! (CS64 + custom SHA-256 schedule matching edge-tts >= 7.3) over pure Rust
//! tokio-tungstenite + rustls + webpki-roots. Zero OS-specific dependencies.
//!
//! Also provides `fetch_book_url_text` for CORS-free open-library book downloads
//! (Project Gutenberg, Wikisource, Internet Archive, LibriVox) on Windows & Linux.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicI64, AtomicU64, Ordering};
use std::sync::{Once, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::Manager;
use tokio::net::TcpStream;
use tokio::sync::Mutex as TokioMutex;
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::header::{
    HeaderName, HeaderValue, CACHE_CONTROL, COOKIE, ORIGIN, PRAGMA, USER_AGENT,
};
use tokio_tungstenite::tungstenite::{Error as WsError, Message};

const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION: &str = "143.0.3650.75";
const CHROMIUM_MAJOR: &str = "143";
const SEC_MS_GEC_VERSION: &str = "2-143.0.3650.75";
const WIN_EPOCH_SECS: i64 = 11_644_473_600;
const EDGE_WS_KEEPALIVE_SECS: u64 = 25;
const EDGE_WS_MAX_IDLE_POOL: usize = 2;

static RUSTLS_INIT: Once = Once::new();
static CLOCK_SKEW_SECS: AtomicI64 = AtomicI64::new(0);
static NONCE_COUNTER: AtomicU64 = AtomicU64::new(1);

type EdgeWsStream = WebSocketStream<MaybeTlsStream<TcpStream>>;

struct EdgeWsSession {
    stream: EdgeWsStream,
    last_used: Instant,
}

static EDGE_WS_POOL: OnceLock<TokioMutex<Vec<EdgeWsSession>>> = OnceLock::new();

fn edge_ws_pool() -> &'static TokioMutex<Vec<EdgeWsSession>> {
    EDGE_WS_POOL.get_or_init(|| TokioMutex::new(Vec::new()))
}

// ============================================================================
// SEC-MS-GEC V2 CRYPTOGRAPHY (CS64 + CUSTOM SHA-256 SCHEDULE, MATCHING EDGE-TTS 7.3+)
// ============================================================================

const SHA256_INITIAL: [u32; 8] = [
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
];

const SHA256_STATE: [u32; 8] = [
    0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2,
];

const SHA256_SCHEDULE: [u32; 14] = [
    0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6,
    0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564,
];

const SHA256_ROUND_CONSTANTS: [u32; 64] = [
    0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
    0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
    0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
    0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
    0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
    0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
    0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
    0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2,
];

const SHA256_ADJUSTMENT: u32 = 0xC9DC06A7;
const SHA256_SIGMA0_ADJUSTMENT: u32 = 0x059C0B80;
const SHA256_SIGMA1_ADJUSTMENT: u32 = 0x000B92C0;

const CS64_COEFFICIENTS: [(u32, u32); 14] = [
    (0xE82E91B1, 0xB32700D0),
    (0x44DE24C6, 0x88DFF51D),
    (0x3BEB65BC, 0x29514038),
    (0xC89C5933, 0xB328CBDF),
    (0x8D1EC211, 0xD405B4D5),
    (0x314EF5D5, 0x26E55F3C),
    (0xE92491B1, 0x607801C6),
    (0xF0A5B9D5, 0x82B2C1FB),
    (0x06064CF3, 0xFA51A3DA),
    (0xDA79FA60, 0x207CC464),
    (0xBED20560, 0x3C3C74F3),
    (0x89F9C9F8, 0xD2D14B61),
    (0x35FA38C6, 0xBB04A2C1),
    (0xCB49E3C6, 0xC5626167),
];

const CS64_FACTOR: u32 = 0x82893933;
const CS64_ADJUSTMENT0: u32 = 0xF2F90B1A;
const CS64_ADJUSTMENT1: u32 = 0x0B1A0000;

#[inline]
fn sigma0(v: u32) -> u32 {
    v.rotate_right(7) ^ v.rotate_right(18) ^ (v >> 3)
}

#[inline]
fn sigma1(v: u32) -> u32 {
    v.rotate_right(17) ^ v.rotate_right(19) ^ (v >> 10)
}

fn expand_sha256_schedule(words: &mut [u32; 64], first_word: usize) {
    for i in first_word..64 {
        let s1 = sigma1(words[i - 2]);
        let s0 = sigma0(words[i - 15]);
        words[i] = s1
            .wrapping_add(words[i - 7])
            .wrapping_add(s0)
            .wrapping_add(words[i - 16]);
    }
}

fn sha256_rounds(state: [u32; 8], words: &[u32; 64], first_round: usize) -> [u32; 8] {
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = state;
    let use_adj = first_round == 14;
    for i in first_round..64 {
        let k = if use_adj && i == 14 {
            SHA256_ADJUSTMENT
        } else {
            SHA256_ROUND_CONSTANTS[i]
        };
        let big_s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
        let ch = g ^ (e & (f ^ g));
        let t1 = h
            .wrapping_add(big_s1)
            .wrapping_add(ch)
            .wrapping_add(k)
            .wrapping_add(words[i]);
        let big_s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
        let maj = (a & b) | (c & (a | b));
        let t2 = big_s0.wrapping_add(maj);

        h = g;
        g = f;
        f = e;
        e = d.wrapping_add(t1);
        d = c;
        c = b;
        b = a;
        a = t1.wrapping_add(t2);
    }
    [a, b, c, d, e, f, g, h]
}

fn token_sha256_init(first7: &[u8]) -> [u32; 8] {
    let mut words = [0u32; 64];
    words[14] = ((first7[0] as u32) << 16) | ((first7[1] as u32) << 8) | (first7[2] as u32);
    words[15] = u32::from_be_bytes([first7[3], first7[4], first7[5], first7[6]]);

    for i in 16..30 {
        let mut val = SHA256_SCHEDULE[i - 16];
        if i - 2 >= 14 {
            let s1 = if i == 16 {
                sigma1(words[i - 2]) ^ SHA256_SIGMA1_ADJUSTMENT
            } else {
                sigma1(words[i - 2])
            };
            val = val.wrapping_add(s1);
        }
        if i - 7 >= 14 {
            val = val.wrapping_add(words[i - 7]);
        }
        if i - 15 >= 14 {
            let s0 = if i == 29 {
                sigma0(words[i - 15]) ^ SHA256_SIGMA0_ADJUSTMENT
            } else {
                sigma0(words[i - 15])
            };
            val = val.wrapping_add(s0);
        }
        words[i] = val;
    }

    words[30] = sigma1(words[28])
        .wrapping_add(words[23])
        .wrapping_add(sigma0(words[15]))
        .wrapping_add(words[14])
        .wrapping_add(SHA256_ADJUSTMENT)
        .wrapping_sub(SHA256_ROUND_CONSTANTS[14]);

    expand_sha256_schedule(&mut words, 31);
    let working = sha256_rounds(SHA256_STATE, &words, 14);
    let mut out = [0u32; 8];
    for i in 0..8 {
        out[i] = SHA256_INITIAL[i].wrapping_add(working[i]);
    }
    out
}

fn token_sha256_digest(data: &[u8]) -> [u8; 32] {
    let length = 57 + data.len();
    let pad_zeros = (55usize.wrapping_sub(length)) % 64;
    let mut padded = Vec::with_capacity(data.len() - 7 + 1 + pad_zeros + 8);
    padded.extend_from_slice(&data[7..]);
    padded.push(0x80);
    padded.resize(padded.len() + pad_zeros, 0);
    padded.extend_from_slice(&((length as u64) * 8).to_be_bytes());

    let mut state = token_sha256_init(&data[..7]);
    for chunk in padded.chunks_exact(64) {
        let mut words = [0u32; 64];
        for i in 0..16 {
            let off = i * 4;
            words[i] = u32::from_be_bytes([chunk[off], chunk[off + 1], chunk[off + 2], chunk[off + 3]]);
        }
        expand_sha256_schedule(&mut words, 16);
        let working = sha256_rounds(state, &words, 0);
        for i in 0..8 {
            state[i] = state[i].wrapping_add(working[i]);
        }
    }

    let mut digest = [0u8; 32];
    for (i, w) in state.iter().enumerate() {
        digest[i * 4..i * 4 + 4].copy_from_slice(&w.to_be_bytes());
    }
    digest
}

fn words_le4_even(data: &[u8]) -> Vec<u32> {
    let rem = data.len() % 4;
    let pad = if rem == 0 { 0 } else { 4 - rem };
    let mut padded = Vec::with_capacity(data.len() + pad);
    padded.extend_from_slice(data);
    padded.resize(data.len() + pad, 0);
    let mut words: Vec<u32> = padded
        .chunks_exact(4)
        .map(|c| u32::from_le_bytes([c[0], c[1], c[2], c[3]]))
        .collect();
    if words.len() % 2 == 1 {
        words.push(0);
    }
    words
}

fn cs64_digest(data: &[u8], digest: &[u8; 32]) -> (u32, u32) {
    let key_a = u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]]) | 1;
    let key_b = u32::from_le_bytes([digest[4], digest[5], digest[6], digest[7]]) | 1;
    let factors = [key_a.wrapping_mul(CS64_FACTOR), key_b.wrapping_mul(CS64_FACTOR)];

    let mut terms: Vec<u32> = Vec::with_capacity(32);
    let mut offsets: Vec<u32> = Vec::with_capacity(32);

    for (i, &(coeff, off)) in CS64_COEFFICIENTS.iter().enumerate() {
        terms.push(coeff.wrapping_mul(factors[i % 2]));
        offsets.push(off);
    }

    let mut prefixed = Vec::with_capacity(data.len() + 1);
    prefixed.push(0u8);
    prefixed.extend_from_slice(data);

    for (i, word) in words_le4_even(&prefixed).into_iter().enumerate() {
        let mut term = word.wrapping_mul(if i % 2 == 0 { key_a } else { key_b });
        let mut offset = word
            .rotate_left(16)
            .wrapping_mul(if i % 2 == 0 { 0xEF0569FB } else { 0xC31713DB });
        if i == 0 {
            term = term.wrapping_add(CS64_ADJUSTMENT0.wrapping_mul(factors[0]));
            offset = offset.wrapping_add(CS64_ADJUSTMENT1);
        }
        terms.push(term);
        offsets.push(offset);
    }

    let mut swap_acc: u32 = 0;
    let mut swap_last: u32 = 0;
    let mut state: u32 = 0;
    let mut acc: u32 = 0;

    let mut i = 0;
    while i + 1 < terms.len() {
        let x = terms[i];
        let y = terms[i + 1];

        let t1 = offsets[i].wrapping_add(x).rotate_left(16);
        let q1 = t1.wrapping_mul(0x76F50F34);
        swap_acc = swap_acc.wrapping_add(q1.rotate_left(16).wrapping_mul(0xC3EFEA97).wrapping_add(q1));

        let t2 = offsets[i + 1].wrapping_add(y).rotate_left(16);
        let q2 = t2.wrapping_mul(0x1881CE3C);
        swap_last = q2.rotate_left(16).wrapping_mul(0x35BD1EC9).wrapping_add(q2);
        swap_acc = swap_acc.wrapping_add(swap_last);

        state = state.wrapping_mul(key_a).wrapping_add(x);
        state = state.rotate_left(16).wrapping_mul(0xCF98B111);
        state = state.rotate_left(16).wrapping_mul(0x87085B9F);
        state = state.rotate_left(16).wrapping_mul(0x12CEB96D);
        state = state.rotate_left(16).wrapping_mul(0x257E1D83);
        acc = acc.wrapping_add(state);

        let mut tb = state.wrapping_mul(key_b).wrapping_add(y);
        tb = tb.rotate_left(16).wrapping_mul(0xA27416F5);
        tb = tb.rotate_left(16).wrapping_mul(0xD38396FF);
        state = tb
            .rotate_left(16)
            .wrapping_mul(0x7C932B89)
            .rotate_left(16)
            .wrapping_mul(0xBFA49F69);
        acc = acc.wrapping_add(state);

        i += 2;
    }

    (swap_last ^ state, swap_acc ^ acc)
}

fn generate_sec_ms_gec_v2_for_unix(unix_secs: i64) -> String {
    let win_secs = unix_secs + WIN_EPOCH_SECS;
    let rounded_secs = win_secs - win_secs.rem_euclid(300);
    let ticks: i128 = (rounded_secs as i128) * 10_000_000;
    let payload = format!("{ticks}{TRUSTED_CLIENT_TOKEN}");
    let digest = token_sha256_digest(payload.as_bytes());
    let (c0, c1) = cs64_digest(payload.as_bytes(), &digest);
    let mut cs64_bytes = [0u8; 8];
    cs64_bytes[0..4].copy_from_slice(&c0.to_le_bytes());
    cs64_bytes[4..8].copy_from_slice(&c1.to_le_bytes());
    format!(
        "{}-{}",
        bytes_to_hex(&cs64_bytes, true),
        bytes_to_hex(&digest, true)
    )
}

fn generate_sec_ms_gec() -> String {
    let adjusted_unix = current_unix_secs() + CLOCK_SKEW_SECS.load(Ordering::Relaxed);
    generate_sec_ms_gec_v2_for_unix(adjusted_unix)
}

// ============================================================================
// RUNTIME HELPERS
// ============================================================================

#[allow(deprecated)]
fn ensure_rustls_provider() {
    RUSTLS_INIT.call_once(|| {
        let _ = rustls::crypto::ring::default_provider().install_default();
    });
}

fn current_unix_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn bytes_to_hex(bytes: &[u8], uppercase: bool) -> String {
    const LOWER: &[u8; 16] = b"0123456789abcdef";
    const UPPER: &[u8; 16] = b"0123456789ABCDEF";
    let table = if uppercase { UPPER } else { LOWER };
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(table[(b >> 4) as usize] as char);
        out.push(table[(b & 0x0F) as usize] as char);
    }
    out
}

fn gen_random_hex_32(uppercase: bool) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let seq = NONCE_COUNTER.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let mut hasher = Sha256::new();
    hasher.update(nanos.to_le_bytes());
    hasher.update(seq.to_le_bytes());
    hasher.update(pid.to_le_bytes());
    let digest = hasher.finalize();
    bytes_to_hex(&digest[..16], uppercase)
}

fn parse_http_date_to_unix(date_str: &str) -> Option<i64> {
    let parts: Vec<&str> = date_str.split_whitespace().collect();
    if parts.len() < 5 {
        return None;
    }
    let day: i64 = parts[1].parse().ok()?;
    let month: i64 = match parts[2] {
        "Jan" => 1,
        "Feb" => 2,
        "Mar" => 3,
        "Apr" => 4,
        "May" => 5,
        "Jun" => 6,
        "Jul" => 7,
        "Aug" => 8,
        "Sep" => 9,
        "Oct" => 10,
        "Nov" => 11,
        "Dec" => 12,
        _ => return None,
    };
    let year: i64 = parts[3].parse().ok()?;
    let hms: Vec<&str> = parts[4].split(':').collect();
    if hms.len() != 3 {
        return None;
    }
    let hour: i64 = hms[0].parse().ok()?;
    let minute: i64 = hms[1].parse().ok()?;
    let second: i64 = hms[2].parse().ok()?;

    let y = year - if month <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let m_adj = month + if month > 2 { -3 } else { 9 };
    let doy = (153 * m_adj + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days_since_epoch = era * 146_097 + doe - 719_468;

    Some(days_since_epoch * 86_400 + hour * 3_600 + minute * 60 + second)
}

fn format_edge_timestamp() -> String {
    let secs = (current_unix_secs() + CLOCK_SKEW_SECS.load(Ordering::Relaxed)).max(0);
    let days = secs / 86_400;
    let rem = secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    const WDAYS: [&str; 7] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let wday = WDAYS[((days + 4).rem_euclid(7)) as usize];

    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    let mon = MONTHS[(m - 1) as usize];

    format!(
        "{wday} {mon} {d:02} {year:04} {hour:02}:{minute:02}:{second:02} GMT+0000 (Coordinated Universal Time)"
    )
}

fn sanitize_voice(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 64
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return "vi-VN-NamMinhNeural".to_string();
    }
    trimmed.to_string()
}

fn to_full_ssml_voice_name(short_voice: &str) -> String {
    // Converts "vi-VN-NamMinhNeural" -> "Microsoft Server Speech Text to Speech Voice (vi-VN, NamMinhNeural)"
    let parts: Vec<&str> = short_voice.split('-').collect();
    if parts.len() >= 3 {
        let locale = format!("{}-{}", parts[0], parts[1]);
        let speaker = parts[2..].join("-");
        return format!("Microsoft Server Speech Text to Speech Voice ({locale}, {speaker})");
    }
    short_voice.to_string()
}

fn sanitize_prosody_rate(raw: Option<String>) -> String {
    if let Some(val) = raw {
        let s = val.trim();
        if (s.starts_with('+') || s.starts_with('-'))
            && s.ends_with('%')
            && s.len() >= 3
            && s.len() <= 5
            && s[1..s.len() - 1].chars().all(|c| c.is_ascii_digit())
        {
            return s.to_string();
        }
    }
    "+0%".to_string()
}

fn sanitize_prosody_pitch(raw: Option<String>) -> String {
    if let Some(val) = raw {
        let s = val.trim();
        if (s.starts_with('+') || s.starts_with('-'))
            && s.ends_with("Hz")
            && s.len() >= 4
            && s.len() <= 7
            && s[1..s.len() - 2].chars().all(|c| c.is_ascii_digit())
        {
            return s.to_string();
        }
    }
    "+0Hz".to_string()
}

fn escape_ssml_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 32);
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            '\u{0000}'..='\u{0008}' | '\u{000B}' | '\u{000C}' | '\u{000E}'..='\u{001F}' => {
                out.push(' ');
            }
            _ => out.push(ch),
        }
    }
    out
}

fn bytes_to_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

async fn open_edge_ws_stream() -> Result<EdgeWsStream, (String, Option<i64>)> {
    let conn_id = gen_random_hex_32(false);
    let muid = gen_random_hex_32(true);
    let sec_ms_gec = generate_sec_ms_gec();

    let url = format!(
        "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken={TRUSTED_CLIENT_TOKEN}&ConnectionId={conn_id}&Sec-MS-GEC={sec_ms_gec}&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}"
    );

    let mut request = url
        .into_client_request()
        .map_err(|e| (format!("Lỗi tạo request Edge TTS: {e}"), None))?;

    let ua = format!(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/{CHROMIUM_MAJOR}.0.0.0"
    );
    let cookie_val = format!("muid={muid};");
    let headers = request.headers_mut();
    headers.insert(
        ORIGIN,
        HeaderValue::from_static("chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"),
    );
    headers.insert(PRAGMA, HeaderValue::from_static("no-cache"));
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    headers.insert(
        HeaderName::from_static("accept-encoding"),
        HeaderValue::from_static("gzip, deflate, br, zstd"),
    );
    headers.insert(
        HeaderName::from_static("accept-language"),
        HeaderValue::from_static("en-US,en;q=0.9"),
    );
    if let Ok(v) = HeaderValue::from_str(&ua) {
        headers.insert(USER_AGENT, v);
    }
    if let Ok(v) = HeaderValue::from_str(&cookie_val) {
        headers.insert(COOKIE, v);
    }

    let connect_res = tokio::time::timeout(Duration::from_secs(12), connect_async(request))
        .await
        .map_err(|_| ("Hết thời gian kết nối Edge Neural TTS".to_string(), None))?;

    let (mut ws_stream, _) = match connect_res {
        Ok(pair) => pair,
        Err(WsError::Http(resp)) => {
            let status = resp.status();
            let server_unix = resp
                .headers()
                .get("date")
                .and_then(|v| v.to_str().ok())
                .and_then(parse_http_date_to_unix);
            return Err((
                format!(
                    "Edge TTS handshake HTTP {} (v2/{})",
                    status.as_u16(),
                    CHROMIUM_FULL_VERSION
                ),
                server_unix,
            ));
        }
        Err(e) => return Err((format!("Lỗi kết nối WebSocket Edge TTS: {e}"), None)),
    };

    let ts = format_edge_timestamp();
    let config_msg = format!(
        "X-Timestamp:{ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"}},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}}}}}\r\n"
    );
    ws_stream
        .send(Message::Text(config_msg.into()))
        .await
        .map_err(|e| (format!("Lỗi gửi cấu hình Edge TTS: {e}"), None))?;

    Ok(ws_stream)
}

async fn synthesize_on_stream(
    ws_stream: &mut EdgeWsStream,
    text: &str,
    short_voice: &str,
    rate: &str,
    pitch: &str,
) -> Result<(Vec<u8>, bool), String> {
    let req_id = gen_random_hex_32(false);
    let ts = format_edge_timestamp();
    let full_voice = to_full_ssml_voice_name(short_voice);
    let escaped = escape_ssml_text(text);
    let ssml_msg = format!(
        "X-RequestId:{req_id}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{ts}Z\r\nPath:ssml\r\n\r\n<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='{full_voice}'><prosody pitch='{pitch}' rate='{rate}' volume='+0%'>{escaped}</prosody></voice></speak>"
    );
    ws_stream
        .send(Message::Text(ssml_msg.into()))
        .await
        .map_err(|e| format!("Lỗi gửi SSML Edge TTS: {e}"))?;

    let mut audio_bytes: Vec<u8> = Vec::with_capacity(32 * 1024);
    let mut keep_alive_ok = false;

    let read_result = tokio::time::timeout(Duration::from_secs(18), async {
        while let Some(frame_res) = ws_stream.next().await {
            match frame_res {
                Ok(Message::Binary(bin)) => {
                    if bin.len() > 2 {
                        let header_len = u16::from_be_bytes([bin[0], bin[1]]) as usize;
                        let body_start = 2 + header_len;
                        if body_start < bin.len() {
                            let header = &bin[2..body_start];
                            if header
                                .windows(10)
                                .any(|w| w.eq_ignore_ascii_case(b"Path:audio"))
                            {
                                audio_bytes.extend_from_slice(&bin[body_start..]);
                            }
                        }
                    }
                }
                Ok(Message::Text(txt)) => {
                    if txt.contains("Path:turn.end") {
                        keep_alive_ok = true;
                        break;
                    }
                }
                Ok(Message::Close(_)) => break,
                Ok(Message::Ping(payload)) => {
                    let _ = ws_stream.send(Message::Pong(payload)).await;
                }
                Ok(_) => {}
                Err(e) => {
                    return Err(format!("Lỗi luồng nhận Edge TTS: {e}"));
                }
            }
        }
        Ok(())
    })
    .await;

    match read_result {
        Ok(Ok(())) => {}
        Ok(Err(e)) => {
            if audio_bytes.len() < 256 {
                return Err(e);
            }
            keep_alive_ok = false;
        }
        Err(_) => {
            if audio_bytes.len() < 256 {
                return Err("Hết thời gian nhận âm thanh Edge TTS".to_string());
            }
            keep_alive_ok = false;
        }
    }

    if audio_bytes.len() < 128 {
        return Err("Edge TTS không trả về dữ liệu âm thanh MP3".to_string());
    }

    Ok((audio_bytes, keep_alive_ok))
}

async fn synthesize_with_keepalive(
    text: &str,
    short_voice: &str,
    rate: &str,
    pitch: &str,
) -> Result<Vec<u8>, (String, Option<i64>)> {
    // 1. Pop an idle Keep-Alive WebSocket WITHOUT holding the lock during network I/O,
    //    so 2 parallel TTS producer workers synthesize truly concurrently!
    let cached_session = {
        let mut pool = edge_ws_pool().lock().await;
        let mut chosen: Option<EdgeWsSession> = None;
        while let Some(s) = pool.pop() {
            if s.last_used.elapsed() < Duration::from_secs(EDGE_WS_KEEPALIVE_SECS) {
                chosen = Some(s);
                break;
            }
            // Drop expired session quietly
        }
        chosen
    };

    if let Some(mut session) = cached_session {
        if let Ok((bytes, keep_ok)) =
            synthesize_on_stream(&mut session.stream, text, short_voice, rate, pitch).await
        {
            if keep_ok {
                session.last_used = Instant::now();
                let mut pool = edge_ws_pool().lock().await;
                if pool.len() < EDGE_WS_MAX_IDLE_POOL {
                    pool.push(session);
                } else {
                    drop(pool);
                    let _ = session.stream.close(None).await;
                }
            } else {
                let _ = session.stream.close(None).await;
            }
            return Ok(bytes);
        }
        let _ = session.stream.close(None).await;
    }

    // 2. Fresh connection + return to pool for subsequent chunks
    let mut stream = open_edge_ws_stream().await?;
    match synthesize_on_stream(&mut stream, text, short_voice, rate, pitch).await {
        Ok((bytes, keep_ok)) => {
            if keep_ok {
                let mut pool = edge_ws_pool().lock().await;
                if pool.len() < EDGE_WS_MAX_IDLE_POOL {
                    pool.push(EdgeWsSession {
                        stream,
                        last_used: Instant::now(),
                    });
                } else {
                    drop(pool);
                    let _ = stream.close(None).await;
                }
            } else {
                let _ = stream.close(None).await;
            }
            Ok(bytes)
        }
        Err(err) => {
            let _ = stream.close(None).await;
            Err((err, None))
        }
    }
}

#[tauri::command]
pub async fn fetch_edge_neural_tts_audio(
    text: String,
    voice: Option<String>,
    rate: Option<String>,
    pitch: Option<String>,
) -> Result<String, String> {
    ensure_rustls_provider();

    let clean_text: String = text.trim().chars().take(1200).collect();
    if clean_text.is_empty() {
        return Err("Nội dung đọc trống".to_string());
    }

    let safe_voice = sanitize_voice(voice.as_deref().unwrap_or("vi-VN-NamMinhNeural"));
    let safe_rate = sanitize_prosody_rate(rate);
    let safe_pitch = sanitize_prosody_pitch(pitch);

    match synthesize_with_keepalive(&clean_text, &safe_voice, &safe_rate, &safe_pitch).await {
        Ok(bytes) => Ok(format!("data:audio/mpeg;base64,{}", bytes_to_base64(&bytes))),
        Err((err_msg, Some(server_unix))) => {
            let new_skew = server_unix - current_unix_secs();
            CLOCK_SKEW_SECS.store(new_skew, Ordering::Relaxed);
            let retry_bytes =
                synthesize_with_keepalive(&clean_text, &safe_voice, &safe_rate, &safe_pitch)
                    .await
                    .map_err(|(e2, _)| {
                        format!("{err_msg}; thử lại sau đồng bộ giờ thất bại: {e2}")
                    })?;
            Ok(format!(
                "data:audio/mpeg;base64,{}",
                bytes_to_base64(&retry_bytes)
            ))
        }
        Err((err_msg, None)) => {
            tokio::time::sleep(Duration::from_millis(220)).await;
            let retry_bytes =
                synthesize_with_keepalive(&clean_text, &safe_voice, &safe_rate, &safe_pitch)
                    .await
                    .map_err(|(e2, _)| format!("{err_msg}; thử lại thất bại: {e2}"))?;
            Ok(format!(
                "data:audio/mpeg;base64,{}",
                bytes_to_base64(&retry_bytes)
            ))
        }
    }
}

// ============================================================================
// PIPER ONNX LOCAL OFFLINE CPU TTS (0ms NETWORK / BACKUP ENGINE — WIN & LINUX)
// ============================================================================

const PIPER_VI_MODEL_NAME: &str = "vi_VN-vais1000-medium.onnx";
const PIPER_VI_MODEL_URL: &str =
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx";
const PIPER_VI_CONFIG_URL: &str =
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx.json";

#[cfg(windows)]
const PIPER_BIN_ARCHIVE_URL: &str =
    "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip";
#[cfg(not(windows))]
const PIPER_BIN_ARCHIVE_URL: &str =
    "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz";

#[derive(Debug, Clone, Serialize)]
pub struct PiperTtsStatus {
    pub installed: bool,
    pub binary_ready: bool,
    pub vi_model_ready: bool,
    pub dir: String,
    pub status_text: String,
}

fn piper_base_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Không xác định được thư mục dữ liệu app: {e}"))?;
    Ok(base.join("piper"))
}

fn find_piper_binary(base_dir: &Path) -> Option<PathBuf> {
    #[cfg(windows)]
    let candidates = [
        base_dir.join("piper").join("piper.exe"),
        base_dir.join("piper.exe"),
    ];
    #[cfg(not(windows))]
    let candidates = [
        base_dir.join("piper").join("piper"),
        base_dir.join("piper"),
    ];
    for c in candidates {
        if c.is_file() {
            return Some(c);
        }
    }
    None
}

fn piper_vi_model_paths(base_dir: &Path) -> (PathBuf, PathBuf) {
    let models_dir = base_dir.join("models");
    let onnx = models_dir.join(PIPER_VI_MODEL_NAME);
    let json = models_dir.join(format!("{PIPER_VI_MODEL_NAME}.json"));
    (onnx, json)
}

fn inspect_piper_status(base_dir: &Path) -> PiperTtsStatus {
    let binary_ready = find_piper_binary(base_dir).is_some();
    let (onnx, json) = piper_vi_model_paths(base_dir);
    let vi_model_ready = onnx
        .metadata()
        .map(|m| m.len() > 1_000_000)
        .unwrap_or(false)
        && json.metadata().map(|m| m.len() > 100).unwrap_or(false);
    let installed = binary_ready && vi_model_ready;
    let status_text = if installed {
        "Piper ONNX Offline (CPU 0ms · Tiếng Việt) đã sẵn sàng làm dự phòng.".to_string()
    } else if binary_ready {
        "Đã có bộ chạy Piper, thiếu model giọng Tiếng Việt (~63MB).".to_string()
    } else {
        "Chưa cài Piper Offline (CPU 0ms, ~85MB). Bấm Cài Piper để dùng dự phòng không cần mạng."
            .to_string()
    };
    PiperTtsStatus {
        installed,
        binary_ready,
        vi_model_ready,
        dir: base_dir.to_string_lossy().to_string(),
        status_text,
    }
}

fn run_hidden_command(cmd: &mut Command) -> Result<std::process::Output, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.output().map_err(|e| format!("Lỗi thực thi tiến trình: {e}"))
}

fn curl_download_file(url: &str, dest: &Path) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Không tạo được thư mục {}: {e}", parent.display()))?;
    }
    let tmp = dest.with_extension("part");
    let mut cmd = Command::new(BOOK_CURL_BIN);
    cmd.args([
        "-sS",
        "-L",
        "--fail",
        "--connect-timeout",
        "12",
        "-m",
        "240",
        "-o",
    ]);
    cmd.arg(&tmp);
    cmd.arg(url);
    let out = run_hidden_command(&mut cmd)?;
    if !out.status.success() {
        let _ = std::fs::remove_file(&tmp);
        let err_s = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Tải thất bại ({url}): {}", err_s.trim()));
    }
    let meta = std::fs::metadata(&tmp).map_err(|e| format!("Không đọc được file vừa tải: {e}"))?;
    if meta.len() < 128 {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("File tải về từ {url} bị trống hoặc hỏng"));
    }
    let _ = std::fs::remove_file(dest);
    std::fs::rename(&tmp, dest).map_err(|e| format!("Không lưu được file tải về: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn get_piper_tts_status(app: tauri::AppHandle) -> Result<PiperTtsStatus, String> {
    let base_dir = piper_base_dir(&app)?;
    Ok(inspect_piper_status(&base_dir))
}

#[tauri::command]
pub async fn install_piper_offline_tts(app: tauri::AppHandle) -> Result<PiperTtsStatus, String> {
    let base_dir = piper_base_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&base_dir)
            .map_err(|e| format!("Không tạo được thư mục Piper: {e}"))?;

        // 1. Download & extract Piper runtime if missing
        if find_piper_binary(&base_dir).is_none() {
            #[cfg(windows)]
            {
                let archive = base_dir.join("piper_windows_amd64.zip");
                curl_download_file(PIPER_BIN_ARCHIVE_URL, &archive)?;
                let mut ps = Command::new("powershell");
                ps.args([
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    &format!(
                        "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
                        archive.to_string_lossy().replace('\'', "''"),
                        base_dir.to_string_lossy().replace('\'', "''")
                    ),
                ]);
                let out = run_hidden_command(&mut ps)?;
                let _ = std::fs::remove_file(&archive);
                if !out.status.success() {
                    return Err(format!(
                        "Giải nén Piper thất bại: {}",
                        String::from_utf8_lossy(&out.stderr).trim()
                    ));
                }
            }
            #[cfg(not(windows))]
            {
                let archive = base_dir.join("piper_linux_x86_64.tar.gz");
                curl_download_file(PIPER_BIN_ARCHIVE_URL, &archive)?;
                let mut tar = Command::new("tar");
                tar.args(["-xzf"]);
                tar.arg(&archive);
                tar.arg("-C");
                tar.arg(&base_dir);
                let out = run_hidden_command(&mut tar)?;
                let _ = std::fs::remove_file(&archive);
                if !out.status.success() {
                    return Err(format!(
                        "Giải nén Piper thất bại: {}",
                        String::from_utf8_lossy(&out.stderr).trim()
                    ));
                }
            }
        }

        // 2. Download Vietnamese ONNX voice model + config if missing
        let (onnx_path, json_path) = piper_vi_model_paths(&base_dir);
        if !onnx_path
            .metadata()
            .map(|m| m.len() > 1_000_000)
            .unwrap_or(false)
        {
            curl_download_file(PIPER_VI_MODEL_URL, &onnx_path)?;
        }
        if !json_path.metadata().map(|m| m.len() > 100).unwrap_or(false) {
            curl_download_file(PIPER_VI_CONFIG_URL, &json_path)?;
        }

        let status = inspect_piper_status(&base_dir);
        if !status.installed {
            return Err("Đã tải nhưng không tìm thấy file chạy Piper hoặc model ONNX.".to_string());
        }
        Ok(status)
    })
    .await
    .map_err(|e| format!("Lỗi tác vụ cài đặt Piper: {e}"))?
}

struct PiperTempFile(PathBuf);

impl Drop for PiperTempFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

// Piper 2023 accepts one Unicode scalar per phoneme key. The Vietnamese
// vais1000 model also lists five English diphthongs. Keep the model intact.
fn piper_compatible_config(path: &Path, temp: PathBuf) -> Result<Option<PiperTempFile>, String> {
    let data = std::fs::read(path).map_err(|e| format!("Không đọc được cấu hình Piper: {e}"))?;
    let mut config: serde_json::Value = serde_json::from_slice(&data)
        .map_err(|e| format!("Cấu hình Piper không hợp lệ: {e}"))?;
    let map = config["phoneme_id_map"]
        .as_object_mut()
        .ok_or_else(|| "Thiếu bảng âm vị Piper".to_string())?;
    let count = map.len();
    for key in ["aɪ", "aʊ", "ɔɪ", "eɪ", "oʊ"] {
        map.remove(key);
    }
    if count == map.len() {
        return Ok(None);
    }
    let file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|e| format!("Không tạo được cấu hình tạm Piper: {e}"))?;
    let guard = PiperTempFile(temp);
    serde_json::to_writer(file, &config)
        .map_err(|e| format!("Không ghi được cấu hình tạm Piper: {e}"))?;
    Ok(Some(guard))
}

#[tauri::command]
pub async fn synthesize_piper_local_tts(
    app: tauri::AppHandle,
    text: String,
    length_scale: Option<f32>,
) -> Result<String, String> {
    let clean_text: String = text.trim().chars().take(1600).collect();
    if clean_text.is_empty() {
        return Err("Nội dung đọc trống".to_string());
    }
    let base_dir = piper_base_dir(&app)?;
    let bin_path = find_piper_binary(&base_dir)
        .ok_or_else(|| "Piper Offline chưa được cài đặt.".to_string())?;
    let (onnx_path, json_path) = piper_vi_model_paths(&base_dir);
    if !onnx_path.is_file() || !json_path.is_file() {
        return Err("Thiếu model giọng Tiếng Việt Piper ONNX.".to_string());
    }

    let safe_scale = length_scale.unwrap_or(1.0).clamp(0.55, 1.8);

    tauri::async_runtime::spawn_blocking(move || {
        let seq = NONCE_COUNTER.fetch_add(1, Ordering::Relaxed);
        let wav_path = base_dir.join(format!("tmp_piper_{}_{seq}.wav", std::process::id()));
        let compat = piper_compatible_config(&json_path, wav_path.with_extension("json"))?;
        let config_path = compat.as_ref().map_or(&json_path, |tmp| &tmp.0);

        let mut cmd = Command::new(&bin_path);
        if let Some(bin_dir) = bin_path.parent() {
            cmd.current_dir(bin_dir);
        }
        cmd.arg("--model")
            .arg(&onnx_path)
            .arg("--config")
            .arg(config_path)
            .arg("--output_file")
            .arg(&wav_path)
            .arg("--length_scale")
            .arg(format!("{safe_scale:.2}"))
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Không khởi chạy được Piper ONNX: {e}"))?;

        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(clean_text.as_bytes());
            let _ = stdin.write_all(b"\n");
        }

        let out = child
            .wait_with_output()
            .map_err(|e| format!("Lỗi chờ tiến trình Piper ONNX: {e}"))?;

        if !out.status.success() {
            let _ = std::fs::remove_file(&wav_path);
            let err_s = String::from_utf8_lossy(&out.stderr);
            return Err(format!("Piper ONNX lỗi tổng hợp giọng: {}", err_s.trim()));
        }

        let wav_bytes = std::fs::read(&wav_path)
            .map_err(|e| format!("Không đọc được file WAV từ Piper: {e}"))?;
        let _ = std::fs::remove_file(&wav_path);

        if wav_bytes.len() < 128 {
            return Err("Piper ONNX trả về dữ liệu WAV trống.".to_string());
        }
        Ok(format!("data:audio/wav;base64,{}", bytes_to_base64(&wav_bytes)))
    })
    .await
    .map_err(|e| format!("Lỗi chạy Piper ONNX: {e}"))?
}

// ============================================================================
// CORS-FREE OPEN-LIBRARY TEXT DOWNLOADER (WINDOWS & LINUX)
// ============================================================================

#[cfg(windows)]
const BOOK_CURL_BIN: &str = "curl.exe";
#[cfg(not(windows))]
const BOOK_CURL_BIN: &str = "curl";

fn is_allowed_open_library_url(url: &str) -> bool {
    const ALLOWED_PREFIXES: &[&str] = &[
        "https://www.gutenberg.org/",
        "https://gutenberg.org/",
        "https://gutendex.com/",
        "https://en.wikisource.org/",
        "https://vi.wikisource.org/",
        "https://vi.wikibooks.org/",
        "https://en.wikibooks.org/",
        "https://voer.edu.vn/",
        "http://voer.edu.vn/",
        "https://www.voer.edu.vn/",
        "http://www.voer.edu.vn/",
        "https://archive.org/",
        "https://librivox.org/",
    ];
    ALLOWED_PREFIXES.iter().any(|p| url.starts_with(p))
}

#[tauri::command]
pub async fn fetch_book_url_text(url: String) -> Result<String, String> {
    let trimmed = url.trim().to_string();
    if !is_allowed_open_library_url(&trimmed) {
        return Err("URL không nằm trong danh sách thư viện mở được hỗ trợ".to_string());
    }
    let allow_html = trimmed.contains("voer.edu.vn/");

    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new(BOOK_CURL_BIN);
        cmd.args([
            "-sS",
            "-L",
            "--compressed",
            "--connect-timeout",
            "8",
            "-m",
            "25",
            "-A",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
            &trimmed,
        ]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let out = cmd
            .output()
            .map_err(|e| format!("Không chạy được curl tải sách: {e}"))?;
        if !out.status.success() {
            let err_s = String::from_utf8_lossy(&out.stderr);
            return Err(format!("Tải sách thất bại: {}", err_s.trim()));
        }
        if out.stdout.len() < 24 {
            return Err("Nội dung tải về quá ngắn hoặc trống".to_string());
        }
        let text = String::from_utf8_lossy(&out.stdout).to_string();
        if !allow_html
            && (text.trim_start().starts_with("<!DOCTYPE html")
                || text.trim_start().starts_with("<html"))
        {
            return Err("Nguồn trả về trang HTML thay vì dữ liệu sách".to_string());
        }
        Ok(text)
    })
    .await
    .map_err(|e| format!("Lỗi tác vụ tải sách: {e}"))?
}
