// Windows UI Automation chỉ đọc vùng được chọn sau thao tác chủ động.
// Không lấy toàn văn khi ứng dụng nguồn không hỗ trợ TextPattern.
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, WebviewWindow};
use windows::Win32::{
    System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_MULTITHREADED,
    },
    UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationTextPattern, UIA_TextPatternId,
    },
};

static BUSY: AtomicBool = AtomicBool::new(false);

fn read_selection() -> windows::core::Result<String> {
    // Chỉ gọi sau khi khởi tạo COM. Mọi đối tượng UIA được giải phóng trên luồng này.
    unsafe {
        let uia: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
        let control = uia.GetFocusedElement()?;
        if control.CurrentIsPassword()?.as_bool() {
            return Ok(String::new());
        }
        let pattern: IUIAutomationTextPattern = control.GetCurrentPatternAs(UIA_TextPatternId)?;
        let ranges = pattern.GetSelection()?;
        if ranges.Length()? != 1 {
            return Ok(String::new());
        }
        let text = ranges.GetElement(0)?.GetText(2000)?.to_string();
        Ok(text.trim().to_owned())
    }
}

pub fn show(window: WebviewWindow) {
    if BUSY.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        let text = unsafe {
            if CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() {
                let selected = read_selection().unwrap_or_default();
                CoUninitialize();
                selected
            } else {
                String::new()
            }
        };
        let _ = window.emit_to(window.label(), "desktop-mate://english-selection", text);
        let _ = window.set_focus();
        BUSY.store(false, Ordering::Release);
    });
}
