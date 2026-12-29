//! Windows shell calls may block inside another process. Keep them off the
//! runtime's blocking pool, even at shutdown. A timed out worker can finish its
//! current syscall but must never attempt a second launch or inject more input.
use crate::{app_log::log, os_control::OSController};
use serde_json::{json, Value};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::{Duration, Instant};
use tokio::sync::{oneshot, Semaphore};

static SLOTS: Semaphore = Semaphore::const_new(2);
const LIMIT: Duration = Duration::from_secs(5);

#[derive(Clone)]
pub(crate) struct Deadline {
    cancelled: Arc<AtomicBool>,
    until: Instant,
}
impl Deadline {
    pub fn expired(&self) -> bool {
        self.cancelled.load(Ordering::Acquire) || Instant::now() >= self.until
    }
}
struct CancelOnDrop(Deadline);
impl Drop for CancelOnDrop {
    fn drop(&mut self) {
        self.0.cancelled.store(true, Ordering::Release);
    }
}

pub async fn dispatch(ctrl: &OSController, name: &str, args: &Value) -> Value {
    let ctrl = ctrl.clone();
    let args = args.clone();
    let name = name.to_owned();
    if !matches!(name.as_str(), "open_app" | "focus_window" | "find_apps") {
        return tokio::task::spawn_blocking(move || ctrl.execute(&name, &args))
            .await
            .unwrap_or_else(|e| json!({"status":"error","error":e.to_string()}));
    }
    let start = Instant::now();
    log(format!(
        "[LAUNCH] begin action={name} limit_ms={}",
        LIMIT.as_millis()
    ));
    let result = bounded(ctrl, LIMIT, move |c| c.execute(&name, &args)).await;
    log(format!(
        "[LAUNCH] end status={} method={} reason={} elapsed_ms={}",
        result["status"],
        result["kind"].as_str().unwrap_or("-"),
        result["reason"].as_str().unwrap_or("-"),
        start.elapsed().as_millis()
    ));
    result
}

async fn bounded(
    mut ctrl: OSController,
    limit: Duration,
    work: impl FnOnce(OSController) -> Value + Send + 'static,
) -> Value {
    if ctrl.stopped() {
        return json!({"status":"aborted"});
    }
    let Ok(slot) = SLOTS.try_acquire() else {
        return json!({"status":"error","reason":"launcher_busy","no_retry":true});
    };
    let guard = CancelOnDrop(Deadline {
        cancelled: Arc::default(),
        until: Instant::now() + limit,
    });
    ctrl.launch_deadline = Some(guard.0.clone());
    let (tx, rx) = oneshot::channel();
    let spawned = std::thread::Builder::new()
        .name("skyduck-launch".into())
        .spawn(move || {
            let _slot = slot;
            let result = work(ctrl);
            let _ = tx.send(result);
        });
    if spawned.is_err() {
        return json!({"status":"error","reason":"launcher_start_failed","no_retry":true});
    }
    match tokio::time::timeout_at(guard.0.until.into(), rx).await {
        Ok(Ok(result)) => result,
        Ok(Err(_)) => json!({"status":"error","reason":"launcher_failed","no_retry":true}),
        Err(_) => json!({"status":"error","reason":"launch_timeout","no_retry":true}),
    }
}

pub fn failure_message(result: &Value) -> &'static str {
    if result["status"] == "ambiguous" {
        return "Có nhiều kết quả phù hợp. Hãy chỉ rõ tên ứng dụng hoặc tiêu đề cửa sổ.";
    }
    match result["reason"].as_str() {
        Some("launch_timeout") => {
            "Windows chưa trả lời sau 5 giây. Đã dừng để tránh mở ứng dụng hai lần."
        }
        Some("launcher_busy") => "Windows còn bận xử lý lệnh mở trước. Đã dừng tác vụ.",
        Some("window_not_foreground") => {
            "Chưa xác minh được cửa sổ cần mở ở phía trước. Đã dừng trước khi bấm hoặc gõ."
        }
        _ => "Không thực hiện được lệnh mở hoặc chuyển cửa sổ.",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn timeout_stops_late_fallback_and_leaves_next_task_usable() {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .build()
            .unwrap();
        runtime.block_on(async {
            let ctrl = OSController::new(Arc::default());
            let (release, hold) = std::sync::mpsc::channel();
            let (check, late) = oneshot::channel();
            let timed = bounded(ctrl.clone(), Duration::from_millis(55), move |worker| {
                let _ = hold.recv_timeout(Duration::from_secs(3));
                let _ = check.send(worker.stopped());
                json!({"status":"ok"})
            })
            .await;
            assert_eq!(timed["reason"], "launch_timeout");
            assert_eq!(timed["no_retry"], true);
            release.send(()).unwrap();
            assert!(late.await.unwrap());
            assert!(!ctrl.stopped());
            let next = bounded(ctrl, Duration::from_secs(2), |_| json!({"status":"ok"})).await;
            assert_eq!(next["status"], "ok");
        });
    }

    #[test]
    fn dropping_task_cancels_worker_before_deadline() {
        let guard = CancelOnDrop(Deadline {
            cancelled: Arc::default(),
            until: Instant::now() + Duration::from_secs(5),
        });
        let token = guard.0.clone();
        assert!(!token.expired());
        drop(guard);
        assert!(token.expired());
    }
}
