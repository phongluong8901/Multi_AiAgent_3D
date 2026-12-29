use std::collections::VecDeque;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

const MAX_LOG_LINES: usize = 350;

struct LogStore {
    started: Instant,
    lines: VecDeque<String>,
}

static STORE: OnceLock<Mutex<LogStore>> = OnceLock::new();

fn store() -> &'static Mutex<LogStore> {
    STORE.get_or_init(|| {
        Mutex::new(LogStore {
            started: Instant::now(),
            lines: VecDeque::with_capacity(MAX_LOG_LINES),
        })
    })
}

fn redact_secrets(s: &str) -> String {
    if let Some(idx) = s.find("key=") {
        let after = &s[idx + 4..];
        let end = after
            .find(|c: char| c.is_whitespace() || c == '&' || c == ')' || c == '"' || c == '\'')
            .unwrap_or(after.len());
        let mut out = String::with_capacity(s.len());
        out.push_str(&s[..idx + 4]);
        out.push_str("***REDACTED***");
        out.push_str(&after[end..]);
        return out;
    }
    s.to_string()
}

/// Logs a formatted line to stdout and appends it to the in-memory ring buffer for Copy Log.
pub fn log(msg: impl AsRef<str>) {
    let clean = redact_secrets(msg.as_ref());
    println!("{}", clean);
    push_only(&clean);
}

/// Logs an error line to stderr and appends it to the in-memory ring buffer.
pub fn log_err(msg: impl AsRef<str>) {
    let clean = redact_secrets(msg.as_ref());
    eprintln!("{}", clean);
    push_only(&clean);
}

fn push_only(s: &str) {
    if let Ok(mut st) = store().lock() {
        let secs = st.started.elapsed().as_secs_f64();
        let entry = format!("[+{:07.2}s] {}", secs, s.trim());
        if st.lines.len() >= MAX_LOG_LINES {
            st.lines.pop_front();
        }
        st.lines.push_back(entry);
    }
}

/// Returns `(line_count, full_log_text)` suitable for clipboard export and bug diagnosis.
pub fn dump_text(header: &str) -> (usize, String) {
    if let Ok(st) = store().lock() {
        let count = st.lines.len();
        let mut out = String::with_capacity(count * 96 + 256);
        out.push_str("=== skyDuck Session Log ===\n");
        if !header.is_empty() {
            out.push_str(header);
            out.push('\n');
        }
        out.push_str("---------------------------\n");
        for line in &st.lines {
            out.push_str(line);
            out.push('\n');
        }
        return (count, out);
    }
    (0, "=== skyDuck Session Log (empty) ===\n".to_string())
}
