//! Declarative, bounded actions for one foreground window. No coordinates,
//! arbitrary keyboard sequences, submission, or shell commands in this plan.
use crate::{
    app_log::log,
    ocr,
    os_control::OSController,
    screen::{get_foreground_hwnd, get_primary_monitor_rect, ScreenCapturer},
    task::Task,
    ui_overlay::UiHandle,
    uia_control::{self, UiElementInfo},
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Action {
    Wait,
    WaitText,
    Select,
    Focus,
    Fill,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub action: Action,
    pub label: String,
    #[serde(default)]
    pub role: String,
    #[serde(default)]
    pub text: String,
}

impl Step {
    fn valid(&self) -> bool {
        if self.label.trim().is_empty()
            || self.label.chars().count() > 41
            || self.label.chars().any(char::is_control)
            || matches!(self.label.as_str(), "(ô nhập liệu)" | "(vùng soạn thảo)")
        {
            return false;
        }
        if self.action != Action::Fill && !self.text.is_empty() {
            return false;
        }
        match self.action {
            Action::Wait => matches!(
                self.role.as_str(),
                "Button"
                    | "Edit"
                    | "Tab"
                    | "Link"
                    | "Menu"
                    | "Item"
                    | "Tree"
                    | "Radio"
                    | "Check"
                    | "Combo"
            ),
            Action::WaitText => self.role.is_empty(),
            Action::Select => matches!(self.role.as_str(), "Tab" | "Item" | "Tree"),
            Action::Focus => self.role == "Edit",
            Action::Fill => {
                self.role == "Edit"
                    && !self.text.trim().is_empty()
                    && self.text.len() <= 1024
                    && !self.text.chars().any(char::is_control)
            }
        }
    }
}
pub fn parse(args: &Value) -> Option<Vec<Step>> {
    let rows = args["steps"].as_array()?;
    if !(1..=6).contains(&rows.len()) {
        return None;
    }
    let steps: Vec<Step> = serde_json::from_value(args["steps"].clone()).ok()?;
    steps.iter().all(Step::valid).then_some(steps)
}

pub fn declaration() -> Value {
    json!({"name":"local_sequence","description":"Thực hiện 1 đến 6 bước trên cùng cửa sổ, mỗi bước tự tìm lại nhãn duy nhất. wait đợi control theo role, wait_text đợi dòng chữ OCR không kèm role, select chọn Tab/Item/Tree, focus đặt con trỏ vào Edit, fill điền text vào Edit trống đã nêu trong yêu cầu. Không gửi, không Enter. Dừng khi không xác minh được. Đọc completed trước khi lập lại kế hoạch.",
        "parameters":{"type":"OBJECT","properties":{"steps":{"type":"ARRAY","items":{"type":"OBJECT","properties":{
            "action":{"type":"STRING","enum":["wait","wait_text","select","focus","fill"]},
            "role":{"type":"STRING","description":"Loại UIA đúng như UI_ELEMENTS. Bỏ qua với wait_text."},
            "label":{"type":"STRING","description":"Nhãn hiển thị chính xác, không mô tả lại."},
            "text":{"type":"STRING","description":"Chỉ dùng với fill."}
        },"required":["action","label"]}}},"required":["steps"]}})
}

// Parse only explicit leading launch instructions. Keep the original command
// for the planner, and record the action so resume cannot replay it.
pub fn opening(cmd: &str) -> Option<String> {
    split_open(cmd).map(|(app, _)| app)
}
fn split_open(cmd: &str) -> Option<(String, &str)> {
    let s = cmd.trim();
    if s.contains(['\n', '\r']) {
        return None;
    }
    let pos = [" rồi ", " sau đó ", " và ", " then ", " and ", ", "]
        .iter()
        .filter_map(|sep| s.find(sep).map(|p| (p, sep.len())))
        .min()?;
    let tail = s[pos.0 + pos.1..].trim();
    if tail.is_empty() {
        return None;
    }
    Some((crate::task::local_app(&s[..pos.0])?, tail))
}

// Only fully specified quoted labels and values qualify for offline execution.
// Do not infer recipients, click arbitrary buttons or append Enter.
pub fn explicit_steps(cmd: &str) -> Option<Vec<Step>> {
    let (_, tail) = split_open(cmd)?;
    let mut steps = Vec::new();
    for instruction in tail.split(" rồi ") {
        let parts: Vec<_> = instruction.trim().split('"').collect();
        let (action, role, label, text) = match parts.as_slice() {
            ["chọn tab ", name, ""] => (Action::Select, "Tab", *name, ""),
            ["chọn mục ", name, ""] => (Action::Select, "Item", *name, ""),
            ["đợi chữ ", name, ""] => (Action::WaitText, "", *name, ""),
            ["đợi ô ", name, ""] => (Action::Wait, "Edit", *name, ""),
            ["chọn ô ", name, ""] => (Action::Focus, "Edit", *name, ""),
            ["nhập ", value, " vào ô ", name, ""] => (Action::Fill, "Edit", *name, *value),
            _ => return None,
        };
        let item = Step {
            action,
            label: label.into(),
            role: role.into(),
            text: text.into(),
        };
        if !item.valid() || steps.len() >= 6 {
            return None;
        }
        steps.push(item);
    }
    Some(steps)
}

fn unique(items: Vec<UiElementInfo>, step: &Step) -> Result<Option<UiElementInfo>, &'static str> {
    let label = step.label.trim().to_lowercase();
    let mut hits = items
        .into_iter()
        .filter(|e| e.role == step.role && e.name.to_lowercase() == label);
    let first = hits.next();
    if hits.next().is_some() {
        return Err("ambiguous");
    }
    Ok(first)
}

async fn resolve(
    hwnd: isize,
    step: &Step,
    ctrl: &OSController,
    cap: &Arc<Mutex<ScreenCapturer>>,
) -> Result<Option<UiElementInfo>, &'static str> {
    let until = Instant::now()
        + Duration::from_millis(if matches!(step.action, Action::Wait | Action::WaitText) {
            4000
        } else {
            1300
        });
    let mut attempts = 0;
    loop {
        if ctrl.stopped() {
            return Err("window_changed");
        }
        attempts += 1;
        if step.action == Action::WaitText {
            if ocr::locate(cap, hwnd, &step.label, None).await.is_some() && !ctrl.stopped() {
                return Ok(None);
            }
        } else {
            let scan = tokio::task::spawn_blocking(move || {
                uia_control::scan_window_elements(hwnd, get_primary_monitor_rect(), usize::MAX)
            });
            let Ok(Ok((entries, _))) =
                tokio::time::timeout(until.saturating_duration_since(Instant::now()), scan).await
            else {
                return Err("scan_timeout");
            };
            if ctrl.stopped() {
                return Err("window_changed");
            }
            if let Some(elem) = unique(entries, step)? {
                if attempts > 1 {
                    log(format!("[LOCAL] resolved after {attempts} scans"));
                }
                return Ok(Some(elem));
            }
        }
        if Instant::now() >= until {
            return Err("not_found");
        }
        tokio::time::sleep(Duration::from_millis(if step.action == Action::WaitText {
            420
        } else {
            160
        }))
        .await;
    }
}

async fn execute_one(
    cached: &mut Option<UiElementInfo>,
    step: &Step,
    hwnd: isize,
    ctrl: &OSController,
    ui: Option<&UiHandle>,
    cap: &Arc<Mutex<ScreenCapturer>>,
) -> Result<(), &'static str> {
    // Only retry a stale lookup before dispatch. A failed COM call can have
    // had a side effect already, so its outcome must be observed first.
    for attempt in 0..2 {
        // A wait immediately followed by focus/fill can reuse its locator.
        // The UIA action still verifies the live role, bounds and name.
        let remembered = cached.take().filter(|e| {
            step.role == "Edit"
                && e.role == "Edit"
                && matches!(step.action, Action::Focus | Action::Fill)
                && e.name.to_lowercase() == step.label.trim().to_lowercase()
        });
        let el = if let Some(el) = remembered {
            log("[LOCAL] reuse validated field locator");
            el
        } else if let Some(el) = resolve(hwnd, step, ctrl, cap).await? {
            el
        } else {
            return Ok(());
        };
        if step.action == Action::Wait {
            *cached = Some(el);
            return Ok(());
        }
        if let Some(ui) = ui {
            if ui.dodge_point_if_needed(el.px, el.py) {
                tokio::time::sleep(Duration::from_millis(190)).await;
            }
            ui.show_ai_cursor(el.px, el.py, "SkyDuck", 800);
        }
        if ctrl.stopped() || !ocr::owns(hwnd, (el.px, el.py)) {
            return Err("obscured_or_focus_lost");
        }
        if step.action == Action::Focus {
            *cached = Some(el.clone());
        }
        let worker = ctrl.clone();
        let action = step.action;
        let value = step.text.clone();
        let result = tokio::task::spawn_blocking(move || {
            uia_control::semantic_action(&el, &worker, action, &value)
        })
        .await
        .map_err(|_| "unknown_outcome")?;
        if result == Err("stale") && attempt == 0 {
            *cached = None;
            continue;
        }
        result?;
        if ctrl.stopped() {
            return Err("window_changed_after_action");
        }
        return Ok(());
    }
    Err("stale")
}

pub async fn execute(
    steps: &[Step],
    hwnd: isize,
    controller: &OSController,
    ui: Option<&UiHandle>,
    cap: &Arc<Mutex<ScreenCapturer>>,
    task: &mut Task,
) -> Value {
    if hwnd == 0 || get_foreground_hwnd() != hwnd || controller.stopped() {
        return json!({"status":"skipped","completed":0,"reason":"window_changed"});
    }
    let mut ctrl = controller.clone();
    ctrl.expected_window = Some(hwnd);
    let started = Instant::now();
    let mut cached = None;
    for (i, step) in steps.iter().enumerate() {
        if let Some(ui) = ui {
            ui.set_status(&format!("Tại máy {}/{}", i + 1, steps.len()), "#67e8cf");
            ui.set_action(format!(
                "{} · {}",
                match step.action {
                    Action::Wait | Action::WaitText => "Đợi",
                    Action::Focus => "Đặt con trỏ",
                    Action::Select => "Chọn",
                    Action::Fill => "Điền",
                },
                step.label
            ));
        }
        let outcome = execute_one(&mut cached, step, hwnd, &ctrl, ui, cap).await;
        log(format!(
            "[LOCAL] step={}/{} action={:?} result={:?} elapsed_ms={}",
            i + 1,
            steps.len(),
            step.action,
            outcome,
            started.elapsed().as_millis()
        ));
        let status = if outcome.is_ok() { "ok" } else { "error" };
        task.record(
            &format!("local.{:?}", step.action),
            &json!({"status":status}),
        );
        if let Err(reason) = outcome {
            return json!({"status":"error","completed":i,"failed_step":i+1,"reason":reason,"next":"Observe the fresh screen. Do not replay completed or uncertain actions."});
        }
    }
    json!({"status":"ok","completed":steps.len(),"submitted":false})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn explicit_launch_only() {
        assert_eq!(
            opening("Mở Example Studio rồi tìm báo cáo"),
            Some("example studio".into())
        );
        assert_eq!(opening("mở Zalo và tìm Anh Thư"), Some("zalo".into()));
        assert_eq!(opening("open Notes then search"), Some("notes".into()));
        for query in [
            "không mở ứng dụng rồi gõ",
            "mở X",
            "mở X rồi ",
            "mở https://example.net rồi đọc",
            "mở cmd rồi chạy",
        ] {
            assert!(opening(query).is_none());
        }
    }
    #[test]
    fn local_command_requires_all_steps_to_be_unambiguous() {
        let plan = explicit_steps(r#"Mở Example Studio rồi đợi ô "Tên" rồi nhập "An" vào ô "Tên""#)
            .unwrap();
        assert_eq!(plan.len(), 2);
        assert_eq!(plan[1].text, "An");
        assert!(explicit_steps(r#"Mở X rồi nhập "An" vào ô "Tên" rồi gửi"#).is_none());
        assert!(explicit_steps("Mở X rồi chọn ô bất kỳ").is_none());
    }

    #[test]
    #[ignore = "Interactive Windows test. Only writes to the dedicated fixture with a matching process id."]
    fn native_fixture() {
        use crate::screen::{enable_dpi_awareness, get_window_title};
        enable_dpi_awareness();
        let hwnd = get_foreground_hwnd();
        let mut pid = 0;
        unsafe {
            windows_sys::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId(
                hwnd as _, &mut pid,
            );
        }
        assert_eq!(
            pid,
            std::env::var("SKYD_FIXTURE_PID")
                .unwrap()
                .parse::<u32>()
                .unwrap()
        );
        assert_eq!(get_window_title(hwnd), "SkyDuck Offline Fixture");
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .build()
            .unwrap();
        let ctrl = OSController::new(Arc::default());
        let cap = Arc::new(Mutex::new(ScreenCapturer::new(1280, 72, 1.5)));
        let mut task = Task::default();
        let plan=explicit_steps(r#"Mở Example rồi đợi ô "Draft" rồi chọn ô "Draft" rồi nhập "SkyDuck local test" vào ô "Draft""#).unwrap();
        let result = runtime.block_on(execute(&plan, hwnd, &ctrl, None, &cap, &mut task));
        assert_eq!(result["completed"], 3, "{result}");
        assert_eq!(result["submitted"], false);
        let overwrite = explicit_steps(r#"Mở Example rồi nhập "Overwrite" vào ô "Draft""#).unwrap();
        let result = runtime.block_on(execute(&overwrite, hwnd, &ctrl, None, &cap, &mut task));
        assert_eq!(result["reason"], "nonempty", "{result}");
        let ocr_result = runtime.block_on(ocr::locate(&cap, hwnd, "Project Alpha", None));
        assert!(ocr_result.is_some(), "Windows OCR did not match fixture");
        println!("[PASS] local steps=3, overwrite blocked, OCR exact label, API calls=0");
    }

    #[test]
    fn validate_whole_plan_before_dispatch() {
        let ok = json!({"action":"select","role":"Tab","label":"Hồ sơ"});
        assert!(parse(&json!({"steps":[ok,{"action":"wait_text","label":"Sẵn sàng"},{"action":"fill","role":"Edit","label":"Tên","text":"An"}]})).is_some());
        for bad in [
            json!({"action":"fill","role":"Edit","label":"Tên","text":"An\n"}),
            json!({"action":"fill","role":"Edit","label":"Tên","text":"An","press_enter":true}),
            json!({"action":"select","role":"Button","label":"Send"}),
            json!({"action":"focus","role":"Edit","label":"(ô nhập liệu)"}),
            json!({"action":"hotkey","label":"enter"}),
        ] {
            assert!(parse(&json!({"steps":[ok,bad]})).is_none());
        }
        assert!(parse(&json!({"steps":vec![ok;7]})).is_none());
    }
    #[test]
    fn ambiguous_targets_stop() {
        let e = UiElementInfo {
            id: 1,
            role: "Tab",
            name: "Project".into(),
            x_1000: 1.,
            y_1000: 2.,
            px: 1,
            py: 2,
            rect: [0; 4],
        };
        let step = Step {
            action: Action::Select,
            label: "project".into(),
            role: "Tab".into(),
            text: String::new(),
        };
        assert!(unique(vec![e.clone()], &step).unwrap().is_some());
        assert_eq!(unique(vec![e.clone(), e], &step).unwrap_err(), "ambiguous");
    }
}
