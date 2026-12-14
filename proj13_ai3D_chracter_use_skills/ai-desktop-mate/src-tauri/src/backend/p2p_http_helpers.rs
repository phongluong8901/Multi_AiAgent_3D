use std::collections::VecDeque;
use std::io::Write;
use std::net::TcpStream;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};

pub fn extract_query_param(raw_path: &str, key: &str) -> Option<String> {
    let (_, qs) = raw_path.split_once('?')?;
    for pair in qs.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        if k == key {
            return Some(v.replace('+', " "));
        }
    }
    None
}

pub fn extract_app_id_from_referer(referer: Option<&str>) -> Option<String> {
    let r = referer?;
    let idx = r.find("/apps/")?;
    let tail = &r[idx + 6..];
    let raw_id = tail.split(|c| c == '/' || c == '?' || c == '#').next()?;
    let clean = crate::backend::live_web_apps::sanitize_app_id(raw_id);
    if clean.is_empty() {
        None
    } else {
        Some(clean)
    }
}

pub fn validate_public_https_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 2048
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("URL khong hop le hoac qua dai.".to_string());
    }
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("HTTPS://"))
        .ok_or_else(|| "Chi cho phep proxy URL HTTPS cong khai hop le.".to_string())?;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return Err("Host URL khong hop le.".to_string());
    }
    let host_raw = if authority.starts_with('[') {
        authority
            .split(']')
            .next()
            .unwrap_or("")
            .trim_start_matches('[')
    } else {
        authority.split(':').next().unwrap_or("")
    };
    let host = host_raw.to_ascii_lowercase();
    if host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || host.ends_with(".internal")
        || host == "::1"
        || host.starts_with("127.")
        || host.starts_with("10.")
        || host.starts_with("192.168.")
        || host.starts_with("169.254.")
        || host.starts_with("0.")
        || host.starts_with("fe80")
        || host.starts_with("fc")
        || host.starts_with("fd")
    {
        return Err("Khong cho phep proxy toi dia chi noi bo hoac localhost.".to_string());
    }
    let octets: Vec<u8> = host
        .split('.')
        .filter_map(|p| p.parse::<u8>().ok())
        .collect();
    if octets.len() == 4 {
        if (octets[0] == 172 && (16..=31).contains(&octets[1]))
            || (octets[0] == 100 && (64..=127).contains(&octets[1]))
        {
            return Err("Khong cho phep proxy toi dai IP rieng hoac CGNAT.".to_string());
        }
    }
    Ok(trimmed.to_string())
}

#[derive(Clone, Debug)]
pub struct LiveAppDbEvent {
    pub seq: u64,
    pub app_id: String,
    pub data_json: String,
    pub client_id: String,
}

pub struct LiveAppDbBus {
    pub events: Mutex<VecDeque<LiveAppDbEvent>>,
    pub next_seq: AtomicU64,
    pub notify: Condvar,
}

impl LiveAppDbBus {
    pub fn new() -> Self {
        Self {
            events: Mutex::new(VecDeque::with_capacity(64)),
            next_seq: AtomicU64::new(0),
            notify: Condvar::new(),
        }
    }

    pub fn push(&self, app_id: String, data_json: String, client_id: String) {
        let seq = self.next_seq.fetch_add(1, Ordering::SeqCst) + 1;
        if let Ok(mut guard) = self.events.lock() {
            if guard.len() >= 64 {
                guard.pop_front();
            }
            guard.push_back(LiveAppDbEvent {
                seq,
                app_id,
                data_json,
                client_id,
            });
        }
        self.notify.notify_all();
    }
}

static LIVE_APP_DB_BUS: OnceLock<Arc<LiveAppDbBus>> = OnceLock::new();

pub fn live_app_db_bus() -> &'static Arc<LiveAppDbBus> {
    LIVE_APP_DB_BUS.get_or_init(|| Arc::new(LiveAppDbBus::new()))
}

pub fn send_http_response(
    stream: &mut TcpStream,
    status_line: &str,
    content_type: &str,
    body: &str,
) {
    let bytes = body.as_bytes();
    let header = format!(
        "HTTP/1.1 {status_line}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Duck-Pin, X-Duck-Client, X-Duck-App-Token, X-Duck-App-Id\r\nConnection: close\r\n\r\n",
        bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(bytes);
    let _ = stream.flush();
}
