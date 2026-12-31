//! One rolling window for every Smart API request, including crops and retries.
//! Entries survive task boundaries and cancellation, and contain no task data.
use serde_json::Value;
use std::{
    collections::{HashMap, VecDeque},
    time::{Duration, Instant},
};

const WINDOW: Duration = Duration::from_secs(61);
pub const MAX_RETRIES: u32 = 3;
const MAX_WAIT: u64 = 120;
pub fn model_key(model: &str) -> &str {
    match model.trim_start_matches("models/") {
        // Both names route to the same Google quota bucket.
        "gemini-2.5-flash" => "gemini-3.5-flash-lite",
        other => other,
    }
}

#[derive(Default)]
struct Bucket {
    recent: VecDeque<Instant>,
    blocked_until: Option<Instant>,
    learned: Option<usize>,
}

pub struct Limiter {
    rpm: usize,
    buckets: HashMap<String, Bucket>,
}

#[derive(Debug, PartialEq)]
pub enum Slot {
    Ready { used: usize, limit: usize },
    Wait(Duration),
}
#[derive(Debug, PartialEq)]
pub enum Retry {
    After(u64),
    Stop(&'static str),
}

fn seconds(value: &str) -> Option<u64> {
    let n = value.trim().trim_end_matches('s').parse::<f64>().ok()?;
    (n.is_finite() && n >= 0.).then(|| n.ceil() as u64)
}

fn parse_hint(header: Option<&str>, raw: &str) -> (Option<u64>, Option<usize>, bool) {
    let data = serde_json::from_str::<Value>(raw).unwrap_or(Value::Null);
    let err = &data["error"];
    let message = err["message"].as_str().unwrap_or(raw).to_ascii_lowercase();
    let mut delay = header.and_then(seconds);
    if let Some((_, tail)) = message.split_once("retry in ") {
        let number = tail
            .split(|c: char| !c.is_ascii_digit() && c != '.')
            .next()
            .unwrap_or("");
        if tail[number.len()..].trim_start().starts_with('s') {
            delay = delay.max(seconds(number));
        }
    }
    let mut hard = message.contains("per day")
        || message.contains("daily quota")
        || message.contains("limit: 0,")
        || message.contains("perday")
        || message.contains("spend limit");
    let mut rpm = None;
    for detail in err["details"].as_array().into_iter().flatten() {
        delay = delay.max(detail["retryDelay"].as_str().and_then(seconds));
        for v in detail["violations"].as_array().into_iter().flatten() {
            let id = v["quotaId"].as_str().unwrap_or("").to_ascii_lowercase();
            let value = v["quotaValue"]
                .as_u64()
                .or_else(|| v["quotaValue"].as_str()?.parse().ok());
            hard |= id.contains("perday") || value == Some(0);
            if id.contains("requestsperminute") {
                rpm = value.and_then(|n| usize::try_from(n).ok());
            }
        }
    }
    if rpm.is_none() && message.contains("requests per minute") {
        rpm = message.split_once("limit:").and_then(|(_, s)| {
            s.trim()
                .split(|c: char| !c.is_ascii_digit())
                .next()?
                .parse()
                .ok()
        });
    }
    (delay, rpm, hard || rpm == Some(0))
}

impl Limiter {
    pub fn new(rpm: usize) -> Self {
        Self {
            rpm: rpm.max(1),
            buckets: HashMap::new(),
        }
    }
    pub fn reserve(&mut self, model: &str, now: Instant) -> Slot {
        let bucket = self.buckets.entry(model_key(model).to_owned()).or_default();
        while bucket
            .recent
            .front()
            .is_some_and(|t| now.duration_since(*t) >= WINDOW)
        {
            bucket.recent.pop_front();
        }
        let limit = bucket.learned.unwrap_or(self.rpm).min(self.rpm);
        let mut release = bucket.blocked_until.unwrap_or(now);
        if bucket.recent.len() >= limit {
            release = release.max(bucket.recent[bucket.recent.len() - limit] + WINDOW);
        }
        if release > now {
            return Slot::Wait(release - now);
        }
        bucket.recent.push_back(now);
        Slot::Ready {
            used: bucket.recent.len(),
            limit,
        }
    }

    // Service errors are transient, not an instruction to lower the RPM limit.
    // Reuse reserve() so waits remain cancellable and every retry consumes a slot.
    pub fn service_delay(
        &mut self,
        model: &str,
        now: Instant,
        attempt: u32,
        header: Option<&str>,
        body: &str,
    ) -> Option<u64> {
        if attempt >= 2 {
            return None;
        }
        let delay = parse_hint(header, body).0.unwrap_or(0).max(2 << attempt);
        if delay > MAX_WAIT {
            return None;
        }
        let until = now.checked_add(Duration::from_secs(delay))?;
        let bucket = self.buckets.entry(model_key(model).to_owned()).or_default();
        bucket.blocked_until = Some(bucket.blocked_until.unwrap_or(now).max(until));
        Some(delay)
    }

    pub fn reject(
        &mut self,
        model: &str,
        now: Instant,
        attempt: u32,
        header: Option<&str>,
        body: &str,
    ) -> Retry {
        let (hint, limit, hard) = parse_hint(header, body);
        let bucket = self.buckets.entry(model_key(model).to_owned()).or_default();
        if hard {
            return Retry::Stop("Gemini báo đã hết hạn mức ngày, hạn mức chi tiêu hoặc hạn mức bằng 0. Kiểm tra dự án trong AI Studio.");
        }
        if let Some(rpm) = limit {
            bucket.learned = Some(bucket.learned.unwrap_or(self.rpm).min(rpm));
        }
        // Prefer the longest server hint. Add one second to avoid racing
        // a quota reset. A second 429 replaces the previous wait.
        let delay = hint
            .unwrap_or(5u64 << attempt.min(3))
            .max(1)
            .saturating_add(1);
        if let Some(until) = now.checked_add(Duration::from_secs(delay)) {
            bucket.blocked_until = Some(until);
        }
        if delay > MAX_WAIT {
            return Retry::Stop("Gemini yêu cầu chờ hơn 2 phút. Đã dừng tác vụ.");
        }
        if attempt >= MAX_RETRIES {
            return Retry::Stop("Gemini vẫn giới hạn sau 3 lần thử lại. Đã dừng tác vụ.");
        }
        Retry::After(delay)
    }
    pub fn max_wait() -> Duration {
        Duration::from_secs(MAX_WAIT)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn transient_errors_back_off_without_replaying_actions_or_resetting_quota() {
        let mut q = Limiter::new(15);
        let t = Instant::now();
        let name = "gemini-3.6-flash";
        assert!(matches!(q.reserve(name, t), Slot::Ready { used: 1, .. }));
        assert_eq!(q.service_delay(name, t, 0, None, ""), Some(2));
        assert_eq!(q.reserve(name, t), Slot::Wait(Duration::from_secs(2)));
        let t = t + Duration::from_secs(2);
        assert!(matches!(q.reserve(name, t), Slot::Ready { used: 2, .. }));
        assert_eq!(q.service_delay(name, t, 1, None, ""), Some(4));
        assert_eq!(q.service_delay(name, t, 2, None, ""), None);
        let body = r#"{"error":{"details":[{"retryDelay":"7s"}]}}"#;
        assert_eq!(q.service_delay(name, t, 0, Some("6"), body), Some(7));
        assert_eq!(q.service_delay(name, t, 0, Some("150"), body), None);
        assert_eq!(q.reserve(name, t), Slot::Wait(Duration::from_secs(7)));
    }

    #[test]
    fn shared_across_aliases_crops_and_turns() {
        let mut q = Limiter::new(15);
        let t = Instant::now();
        for i in 0..15 {
            let model = if i % 2 == 0 {
                "gemini-2.5-flash"
            } else {
                "gemini-3.5-flash-lite"
            };
            assert_eq!(
                q.reserve(model, t + Duration::from_secs(i)),
                Slot::Ready {
                    used: i as usize + 1,
                    limit: 15
                }
            );
        }
        assert_eq!(
            q.reserve("gemini-2.5-flash", t + Duration::from_secs(55)),
            Slot::Wait(Duration::from_secs(6))
        );
        assert!(matches!(q.reserve("other", t), Slot::Ready { .. }));
        assert!(matches!(
            q.reserve("gemini-2.5-flash", t + WINDOW),
            Slot::Ready { .. }
        ));
    }
    #[test]
    fn reproduces_short_retry_then_new_minute() {
        let mut q = Limiter::new(100);
        let t = Instant::now();
        assert_eq!(
            q.reject("flash", t, 0, None, "Please retry in 0.75s."),
            Retry::After(2)
        );
        let t = t + Duration::from_secs(2);
        assert_eq!(q.reject("flash",t,1,None,"limit: 15, model: gemini-3.5-flash-lite, Generate content requests per minute limit exceeded on Free Tier. Please retry in 58.834180867s."),Retry::After(60));
        assert_eq!(q.reserve("flash", t), Slot::Wait(Duration::from_secs(60)));
        assert_eq!(
            q.reserve("flash", t + Duration::from_secs(60)),
            Slot::Ready { used: 1, limit: 15 }
        );
    }
    #[test]
    fn respects_provider_and_handles_hard_limits() {
        let data = r#"{"error":{"message":"retry in 2.5s","details":[{"retryDelay":"8.23s"},{"violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel","quotaValue":"7"}]}]}}"#;
        assert_eq!(parse_hint(Some("4"), data), (Some(9), Some(7), false));
        assert_eq!(parse_hint(Some("11"), data).0, Some(11));
        let mut q = Limiter::new(15);
        for msg in [
            "requests per day exceeded",
            "limit: 0, model: test",
            "retry in 300s",
        ] {
            assert!(matches!(
                q.reject("x", Instant::now(), 0, None, msg),
                Retry::Stop(_)
            ));
        }
        assert!(matches!(
            q.reject("x", Instant::now(), 3, None, "429"),
            Retry::Stop(_)
        ));
        assert_eq!(
            q.reject("x", Instant::now(), 1, None, "429"),
            Retry::After(11)
        );
    }
}
