use std::collections::HashSet;
use std::time::Instant;

use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation, CUIAutomation8, IUIAutomation, IUIAutomationCondition, TreeScope_Descendants,
    UIA_BoundingRectanglePropertyId, UIA_ButtonControlTypeId, UIA_CheckBoxControlTypeId,
    UIA_ComboBoxControlTypeId, UIA_ControlTypePropertyId, UIA_DocumentControlTypeId,
    UIA_EditControlTypeId, UIA_HyperlinkControlTypeId, UIA_IsEnabledPropertyId,
    UIA_IsOffscreenPropertyId, UIA_ListItemControlTypeId, UIA_MenuItemControlTypeId,
    UIA_NamePropertyId, UIA_RadioButtonControlTypeId, UIA_TabItemControlTypeId,
    UIA_TreeItemControlTypeId, UIA_CONTROLTYPE_ID,
};

use crate::screen::MonitorRect;

#[derive(Debug, Clone)]
pub struct UiElementInfo {
    pub id: usize,
    pub role: &'static str,
    pub name: String,
    pub x_1000: f64,
    pub y_1000: f64,
    pub px: i32,
    pub py: i32,
    #[allow(dead_code)]
    pub rect: [i32; 4],
}

fn control_type_label(ct: UIA_CONTROLTYPE_ID) -> Option<(&'static str, u8)> {
    // Returns (short_label, priority_rank: lower = higher priority)
    match ct {
        x if x == UIA_EditControlTypeId => Some(("Edit", 0)),
        x if x == UIA_ButtonControlTypeId => Some(("Button", 1)),
        x if x == UIA_TabItemControlTypeId => Some(("Tab", 1)),
        x if x == UIA_ComboBoxControlTypeId => Some(("Combo", 1)),
        x if x == UIA_MenuItemControlTypeId => Some(("Menu", 2)),
        x if x == UIA_HyperlinkControlTypeId => Some(("Link", 2)),
        x if x == UIA_ListItemControlTypeId => Some(("Item", 2)),
        x if x == UIA_CheckBoxControlTypeId => Some(("Check", 3)),
        x if x == UIA_RadioButtonControlTypeId => Some(("Radio", 3)),
        x if x == UIA_TreeItemControlTypeId => Some(("Tree", 3)),
        x if x == UIA_DocumentControlTypeId => Some(("Doc", 4)),
        _ => None,
    }
}

/// Fast native Windows UI Automation scan of the target window using `FindAllBuildCache`
/// (single cross-process COM batch, typically 10-30ms on Zalo, Chrome, Edge, Notepad, Explorer).
pub fn scan_window_elements(
    hwnd: isize,
    mon: MonitorRect,
    max_items: usize,
) -> (Vec<UiElementInfo>, u128) {
    let t0 = Instant::now();
    if hwnd == 0 || max_items == 0 {
        return (Vec::new(), 0);
    }

    let elems = unsafe { scan_window_elements_inner(hwnd, mon, max_items).unwrap_or_default() };
    (elems, t0.elapsed().as_millis())
}

unsafe fn scan_window_elements_inner(
    hwnd: isize,
    mon: MonitorRect,
    max_items: usize,
) -> windows::core::Result<Vec<UiElementInfo>> {
    // Initialize COM on this worker thread (ignore RPC_E_CHANGED_MODE if already STA)
    let _com = ComGuard(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());

    let uia: IUIAutomation = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)
        .or_else(|_| CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER))?;

    let root = uia.ElementFromHandle(HWND(hwnd as *mut _))?;

    let control_types = [
        UIA_EditControlTypeId,
        UIA_ButtonControlTypeId,
        UIA_TabItemControlTypeId,
        UIA_ComboBoxControlTypeId,
        UIA_MenuItemControlTypeId,
        UIA_HyperlinkControlTypeId,
        UIA_ListItemControlTypeId,
        UIA_CheckBoxControlTypeId,
        UIA_RadioButtonControlTypeId,
        UIA_TreeItemControlTypeId,
        UIA_DocumentControlTypeId,
    ];

    let mut conds: Vec<Option<IUIAutomationCondition>> = Vec::with_capacity(control_types.len());
    for ct in control_types {
        let v = VARIANT::from(ct.0 as i32);
        if let Ok(c) = uia.CreatePropertyCondition(UIA_ControlTypePropertyId, &v) {
            conds.push(Some(c));
        }
    }
    if conds.is_empty() {
        return Ok(Vec::new());
    }
    let or_cond = uia.CreateOrConditionFromNativeArray(&conds)?;

    let cache_req = uia.CreateCacheRequest()?;
    let _ = cache_req.AddProperty(UIA_NamePropertyId);
    let _ = cache_req.AddProperty(UIA_ControlTypePropertyId);
    let _ = cache_req.AddProperty(UIA_BoundingRectanglePropertyId);
    let _ = cache_req.AddProperty(UIA_IsOffscreenPropertyId);
    let _ = cache_req.AddProperty(UIA_IsEnabledPropertyId);

    let arr = root.FindAllBuildCache(TreeScope_Descendants, &or_cond, &cache_req)?;
    let available = arr.Length().unwrap_or(0);
    // Never claim uniqueness from a truncated tree in a local sequence.
    if max_items == usize::MAX && available > 450 {
        return Ok(Vec::new());
    }
    let total = available.min(450);

    let mon_r = mon.left + mon.width;
    let mon_b = mon.top + mon.height;
    let mw = (mon.width - 1).max(1) as f64;
    let mh = (mon.height - 1).max(1) as f64;

    let mut candidates: Vec<(u8, i32, i32, &'static str, String, [i32; 4])> = Vec::new();
    let mut seen: HashSet<(String, i32, i32)> = HashSet::new();

    for i in 0..total {
        let Ok(el) = arr.GetElement(i) else { continue };
        if el.CachedIsOffscreen().map(|b| b.as_bool()).unwrap_or(true) {
            continue;
        }
        if !el.CachedIsEnabled().map(|b| b.as_bool()).unwrap_or(true) {
            continue;
        }
        let Ok(rc) = el.CachedBoundingRectangle() else {
            continue;
        };
        let w = rc.right - rc.left;
        let h = rc.bottom - rc.top;
        if w < 8 || h < 8 || w > mon.width + 20 || h > mon.height + 20 {
            continue;
        }
        let cx = (rc.left + rc.right) / 2;
        let cy = (rc.top + rc.bottom) / 2;
        if cx < mon.left || cx >= mon_r || cy < mon.top || cy >= mon_b {
            continue;
        }

        let Ok(ct) = el.CachedControlType() else {
            continue;
        };
        let Some((role, prio)) = control_type_label(ct) else {
            continue;
        };

        // Skip giant full-window Document/WebView containers (e.g. Electron/Chrome whole-window "Zalo" Doc)
        // which would otherwise hijack coordinate clicks toward the screen center!
        if role == "Doc" && w > (mon.width * 55 / 100) && h > (mon.height * 55 / 100) {
            continue;
        }

        let raw_name = el.CachedName().map(|b| b.to_string()).unwrap_or_default();
        let clean_name: String = raw_name
            .replace(['\r', '\n', '\t'], " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(42)
            .collect();

        if clean_name.is_empty() && role != "Edit" && role != "Doc" {
            continue;
        }
        let display_name = if clean_name.is_empty() {
            if role == "Edit" {
                "(ô nhập liệu)".to_string()
            } else {
                "(vùng soạn thảo)".to_string()
            }
        } else {
            clean_name
        };

        // Deduplicate overlapping identical elements within 8px bucket
        let key = (format!("{}:{}", role, display_name), cx / 8, cy / 8);
        if !seen.insert(key) {
            continue;
        }

        candidates.push((
            prio,
            cy,
            cx,
            role,
            display_name,
            [rc.left, rc.top, rc.right, rc.bottom],
        ));
    }

    // Prioritize interactive inputs/buttons/tabs first, then top-to-bottom reading order
    candidates.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
    candidates.truncate(max_items);

    // Re-sort final capped list by visual reading order (top-to-bottom, left-to-right) for LLM readability
    candidates.sort_by(|a, b| (a.1 / 24).cmp(&(b.1 / 24)).then(a.2.cmp(&b.2)));

    let mut out = Vec::with_capacity(candidates.len());
    for (idx, (_, cy, cx, role, name, rect)) in candidates.into_iter().enumerate() {
        let nx = (((cx - mon.left) as f64 / mw) * 1000.0).clamp(0.0, 1000.0);
        let ny = (((cy - mon.top) as f64 / mh) * 1000.0).clamp(0.0, 1000.0);
        out.push(UiElementInfo {
            id: idx + 1,
            role,
            name,
            x_1000: nx,
            y_1000: ny,
            px: cx,
            py: cy,
            rect,
        });
    }
    Ok(out)
}

/// Formats discovered UIA elements into a compact, token-efficient table for the LLM prompt.
pub fn format_elements_for_prompt(elems: &[UiElementInfo]) -> String {
    if elems.is_empty() {
        return String::new();
    }
    let mut s = String::with_capacity(elems.len() * 44 + 96);
    s.push_str("\n[UI_ELEMENTS (tọa độ chính xác từ Windows UIA — chỉ gọi click_element(id) nếu tên và loại khớp mục tiêu)]\n");
    for e in elems {
        s.push_str(&format!(
            "#{} [{}] \"{}\" @({:.0},{:.0})\n",
            e.id, e.role, e.name, e.x_1000, e.y_1000
        ));
    }
    s
}

struct ComGuard(bool);
impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe { windows::Win32::System::Com::CoUninitialize() }
        }
    }
}

/// Resolve a live element again before every operation. Only a lookup failure
/// before any UI mutation is eligible for an automatic retry.
pub fn semantic_action(
    info: &UiElementInfo,
    ctrl: &crate::os_control::OSController,
    action: crate::local::Action,
    text: &str,
) -> Result<(), &'static str> {
    use crate::local::Action;
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::Accessibility::*;
    const UNCERTAIN: &str = "unknown_outcome";
    unsafe {
        let _com = ComGuard(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let uia: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            .map_err(|_| "uia_unavailable")?;
        let el = uia
            .ElementFromPoint(POINT {
                x: info.px,
                y: info.py,
            })
            .map_err(|_| "stale")?;
        let r = el.CurrentBoundingRectangle().map_err(|_| "stale")?;
        let label = el.CurrentName().map_err(|_| "stale")?.to_string();
        let kind = el
            .CurrentControlType()
            .ok()
            .and_then(control_type_label)
            .map(|v| v.0);
        if kind != Some(info.role)
            || label.split_whitespace().collect::<Vec<_>>().join(" ") != info.name
            || [r.left, r.top, r.right, r.bottom] != info.rect
            || !el.CurrentIsEnabled().is_ok_and(|b| b.as_bool())
            || !el.CurrentIsOffscreen().is_ok_and(|v| !v.as_bool())
            || ctrl.stopped()
        {
            return Err("stale");
        }
        match action {
            Action::Select => {
                let p = el
                    .GetCurrentPatternAs::<IUIAutomationSelectionItemPattern>(
                        UIA_SelectionItemPatternId,
                    )
                    .map_err(|_| "unsupported_selection")?;
                if p.CurrentIsSelected().is_ok_and(|v| v.as_bool()) {
                    return Ok(());
                }
                if ctrl.stopped() {
                    return Err("window_changed");
                }
                p.Select().map_err(|_| UNCERTAIN)?;
                if !p.CurrentIsSelected().is_ok_and(|v| v.as_bool()) {
                    return Err(UNCERTAIN);
                }
            }
            Action::Focus | Action::Fill => {
                if info.role != "Edit" || !el.CurrentIsPassword().is_ok_and(|v| !v.as_bool()) {
                    return Err("protected");
                }
                if ctrl.stopped() {
                    return Err("window_changed");
                }
                el.SetFocus().map_err(|_| UNCERTAIN)?;
                if !el.CurrentHasKeyboardFocus().is_ok_and(|v| v.as_bool()) || ctrl.stopped() {
                    return Err("focus_lost");
                }
                if action == Action::Fill {
                    let value = el
                        .GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)
                        .map_err(|_| "unsupported_edit")?;
                    if !value.CurrentIsReadOnly().is_ok_and(|v| !v.as_bool()) {
                        return Err("read_only");
                    }
                    let old = value.CurrentValue().map_err(|_| "unreadable")?.to_string();
                    if old == text {
                        return Ok(());
                    }
                    if !old.is_empty() {
                        return Err("nonempty");
                    }
                    if ctrl.stopped() || !el.CurrentHasKeyboardFocus().is_ok_and(|v| v.as_bool()) {
                        return Err("focus_lost");
                    }
                    value
                        .SetValue(&windows::core::BSTR::from(text))
                        .map_err(|_| UNCERTAIN)?;
                    if !value.CurrentValue().is_ok_and(|v| v.to_string() == text) {
                        return Err(UNCERTAIN);
                    }
                }
            }
            _ => return Err("invalid_action"),
        }
        Ok(())
    }
}

// Do not replay an ambiguous COM error as a second physical click.
pub fn activate(
    info: &UiElementInfo,
    ctrl: &crate::os_control::OSController,
    button: &str,
    clicks: i64,
) -> serde_json::Value {
    use serde_json::json;
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::Accessibility::*;
    let stale =
        json!({"status":"error","error":"Control changed or not available. Observe again."});
    unsafe {
        let _com = ComGuard(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let Ok(uia): windows::core::Result<IUIAutomation> =
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
        else {
            return stale;
        };
        let Ok(el) = uia.ElementFromPoint(POINT {
            x: info.px,
            y: info.py,
        }) else {
            return stale;
        };
        let Ok(rc) = el.CurrentBoundingRectangle() else {
            return stale;
        };
        let name = el.CurrentName().unwrap_or_default().to_string();
        let name: String = name
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(42)
            .collect();
        if info.rect != [rc.left, rc.top, rc.right, rc.bottom]
            || el
                .CurrentControlType()
                .ok()
                .and_then(control_type_label)
                .map(|p| p.0)
                != Some(info.role)
            || (if name.is_empty() {
                !matches!(info.name.as_str(), "(ô nhập liệu)" | "(vùng soạn thảo)")
            } else {
                name != info.name
            })
            || !el.CurrentIsEnabled().is_ok_and(|b| b.as_bool())
            || ctrl.stopped()
        {
            return stale;
        }
        if button == "left" && clicks == 1 {
            macro_rules! pattern {
                ($ty:ty,$id:ident,$action:ident) => {
                    if let Ok(p)=el.GetCurrentPatternAs::<$ty>($id){
                        if ctrl.stopped(){return stale}
                        return match p.$action(){
                            Ok(())=>json!({"status":"ok","method":stringify!($action)}),
                            Err(_)=>stale,
                        }
                    }
                }
            }
            match info.role {
                "Button" | "Link" | "Menu" => {
                    pattern!(IUIAutomationInvokePattern, UIA_InvokePatternId, Invoke)
                }
                "Tab" | "Radio" => pattern!(
                    IUIAutomationSelectionItemPattern,
                    UIA_SelectionItemPatternId,
                    Select
                ),
                "Check" => pattern!(IUIAutomationTogglePattern, UIA_TogglePatternId, Toggle),
                "Edit" if el.SetFocus().is_ok() => {
                    if !el.CurrentHasKeyboardFocus().is_ok_and(|b| b.as_bool()) {
                        return stale;
                    }
                    return json!({"status":"ok","method":"SetFocus"});
                }
                _ => {}
            }
        }
        ctrl.click(info.x_1000, info.y_1000, button, clicks)
    }
}

// Never snap to the nearest neighbour. Require one exact name inside its own bounds.
pub fn match_target<'a>(
    items: &'a [UiElementInfo],
    label: &str,
    (x, y): (i32, i32),
) -> Option<&'a UiElementInfo> {
    let label = label.trim().to_lowercase();
    let mut hits = items.iter().filter(|e| {
        let [l, t, r, b] = e.rect;
        matches!(
            e.role,
            "Button" | "Tab" | "Link" | "Menu" | "Check" | "Radio"
        ) && x >= l
            && x < r
            && y >= t
            && y < b
            && !label.is_empty()
            && e.name.to_lowercase() == label
    });
    let item = hits.next()?;
    hits.next().is_none().then_some(item)
}

#[test]
fn exact_match_only() {
    let mut items = vec![UiElementInfo {
        id: 1,
        name: "Đóng".into(),
        role: "Edit",
        rect: [0, 0, 30, 30],
        px: 15,
        py: 15,
        x_1000: 10.,
        y_1000: 10.,
    }];
    assert!(match_target(&items, "Đóng", (5, 5)).is_none());
    items[0].role = "Button";
    assert!(match_target(&items, "đóng", (5, 5)).is_some());
    assert!(match_target(&items, "Đóng", (31, 5)).is_none());
    items.push(items[0].clone());
    assert!(match_target(&items, "Đóng", (5, 5)).is_none());
}

fn contains_click(bounds: [i32; 4], point: Option<(i32, i32)>) -> bool {
    let [left, top, right, bottom] = bounds;
    point.is_none_or(|(x, y)| (left..right).contains(&x) && (top..bottom).contains(&y))
}

#[test]
fn search_focus_cannot_authorize_typing_at_chat_click() {
    let search = [520, 200, 800, 242];
    assert!(!contains_click(search, Some((1050, 850))));
    assert!(contains_click(search, Some((666, 225))));
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TextFocus {
    Edit,
    TextCaret,
    NativeCaret,
    AccessibleCaret,
    OtherField,
    Protected,
    Unknown,
    LostWindow,
}

impl TextFocus {
    pub fn verified(self) -> bool {
        matches!(
            self,
            Self::Edit | Self::TextCaret | Self::NativeCaret | Self::AccessibleCaret
        )
    }
    pub fn can_confirm(self) -> bool {
        matches!(self, Self::Unknown | Self::OtherField)
    }
}

fn caret_matches(point: Option<(i32, i32)>, caret: [i32; 4]) -> bool {
    let [left, top, right, bottom] = caret;
    // A placeholder click can be far to the right of the insertion point.
    // The caret must be on the same line, not in the search box above.
    point.is_some_and(|(x, y)| {
        (8..=80).contains(&(bottom - top))
            && (0..=10).contains(&(right - left))
            && (top - 6..=bottom + 6).contains(&y)
            && (x - left).abs() <= 640
    })
}

fn classify_caret(point: Option<(i32, i32)>, rect: [i32; 4], source: TextFocus) -> TextFocus {
    if caret_matches(point, rect) {
        return source;
    }
    let [l, t, r, b] = rect;
    if point.is_some()
        && l >= 0
        && t >= 0
        && (8..=80).contains(&(b - t))
        && (0..=10).contains(&(r - l))
    {
        TextFocus::OtherField
    } else {
        TextFocus::Unknown
    }
}

fn native_caret(hwnd: isize, point: Option<(i32, i32)>) -> TextFocus {
    use windows_sys::Win32::{
        Foundation::POINT,
        Graphics::Gdi::ClientToScreen,
        UI::WindowsAndMessaging::{GetAncestor, GetGUIThreadInfo, GA_ROOT, GUITHREADINFO},
    };
    unsafe {
        let mut info: GUITHREADINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
        if GetGUIThreadInfo(0, &mut info) == 0
            || info.hwndCaret.is_null()
            || info.hwndFocus.is_null()
            || GetAncestor(info.hwndCaret, GA_ROOT) as isize != hwnd
            || GetAncestor(info.hwndFocus, GA_ROOT) as isize != hwnd
        {
            return TextFocus::Unknown;
        }
        let r = info.rcCaret;
        let mut p = POINT {
            x: r.left,
            y: r.top,
        };
        if ClientToScreen(info.hwndCaret, &mut p) == 0 {
            return TextFocus::Unknown;
        }
        classify_caret(
            point,
            [p.x, p.y, p.x + (r.right - r.left), p.y + (r.bottom - r.top)],
            TextFocus::NativeCaret,
        )
    }
}

// Chromium can expose the insertion rectangle via MSAA even when its
// focused UIA node is just a document and GUITHREADINFO has no caret.
fn accessible_caret(hwnd: isize, point: Option<(i32, i32)>) -> TextFocus {
    use windows::core::Interface;
    use windows::Win32::UI::Accessibility::{AccessibleObjectFromWindow, IAccessible};
    use windows_sys::Win32::UI::WindowsAndMessaging::OBJID_CARET;
    let Some(child) = focused_child(hwnd) else {
        return TextFocus::Unknown;
    };
    unsafe {
        let _com = ComGuard(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let mut raw = std::ptr::null_mut();
        if AccessibleObjectFromWindow(
            HWND(child as _),
            OBJID_CARET as u32,
            &IAccessible::IID,
            &mut raw,
        )
        .is_err()
            || raw.is_null()
        {
            return TextFocus::Unknown;
        }
        let caret = IAccessible::from_raw(raw);
        let (mut x, mut y, mut w, mut h) = (0, 0, 0, 0);
        if caret
            .accLocation(&mut x, &mut y, &mut w, &mut h, &VARIANT::from(0_i32))
            .is_err()
        {
            return TextFocus::Unknown;
        }
        classify_caret(
            point,
            [x, y, x.saturating_add(w), y.saturating_add(h)],
            TextFocus::AccessibleCaret,
        )
    }
}

pub fn focused_child(hwnd: isize) -> Option<isize> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetAncestor, GetGUIThreadInfo, GA_ROOT, GUITHREADINFO,
    };
    unsafe {
        let mut info: GUITHREADINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
        (hwnd != 0
            && GetGUIThreadInfo(0, &mut info) != 0
            && !info.hwndFocus.is_null()
            && GetAncestor(info.hwndFocus, GA_ROOT) as isize == hwnd)
            .then_some(info.hwndFocus as isize)
    }
}

fn inspect_uia(point: Option<(i32, i32)>) -> windows::core::Result<TextFocus> {
    use windows::Win32::UI::Accessibility::{
        IUIAutomationTextPattern2, IUIAutomationValuePattern, UIA_TextPattern2Id,
        UIA_ValuePatternId,
    };
    unsafe {
        let _com = ComGuard(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let uia: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
        let el = uia.GetFocusedElement()?;
        if el.CurrentIsPassword()?.as_bool() || !el.CurrentIsEnabled()?.as_bool() {
            return Ok(TextFocus::Protected);
        }
        if !el.CurrentHasKeyboardFocus()?.as_bool() {
            return Ok(TextFocus::Unknown);
        }
        let r = el.CurrentBoundingRectangle()?;
        let ct = el.CurrentControlType()?;
        let edit = ct == UIA_EditControlTypeId;
        if !contains_click([r.left, r.top, r.right, r.bottom], point) {
            return Ok(if edit {
                TextFocus::OtherField
            } else {
                TextFocus::Unknown
            });
        }
        if let Ok(value) = el.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId) {
            if value.CurrentIsReadOnly()?.as_bool() {
                return Ok(if edit {
                    TextFocus::Protected
                } else {
                    TextFocus::Unknown
                });
            }
            if edit || ct == UIA_DocumentControlTypeId {
                return Ok(TextFocus::Edit);
            }
        } else if edit {
            return Ok(TextFocus::Edit);
        }
        // Electron contenteditable often exposes TextPattern2 without ValuePattern.
        if let Ok(text) = el.GetCurrentPatternAs::<IUIAutomationTextPattern2>(UIA_TextPattern2Id) {
            let mut active = windows::core::BOOL::default();
            if text.GetCaretRange(&mut active).is_ok()
                && active.as_bool()
                && r.bottom - r.top <= 200
                && point.is_some()
            {
                return Ok(TextFocus::TextCaret);
            }
        }
        Ok(TextFocus::Unknown)
    }
}

pub fn text_focus(hwnd: isize, point: Option<(i32, i32)>) -> TextFocus {
    if hwnd == 0 || crate::screen::get_foreground_hwnd() != hwnd {
        return TextFocus::LostWindow;
    }
    let mut state = inspect_uia(point).unwrap_or(TextFocus::Unknown);
    if state == TextFocus::Unknown && point.is_some() {
        state = native_caret(hwnd, point);
        if state == TextFocus::Unknown {
            state = accessible_caret(hwnd, point);
        }
    }
    if crate::screen::get_foreground_hwnd() != hwnd {
        TextFocus::LostWindow
    } else {
        state
    }
}

#[test]
fn zalo_caret_on_composer_not_search() {
    let click = Some((988, 847));
    assert!(caret_matches(click, [852, 837, 853, 857]));
    assert!(!caret_matches(click, [666, 214, 667, 236]));
    assert!(!caret_matches(click, [852, 847, 852, 847]));
    assert!(!caret_matches(None, [852, 837, 853, 857]));
    for source in [TextFocus::NativeCaret, TextFocus::AccessibleCaret] {
        assert_eq!(
            classify_caret(click, [666, 214, 667, 236], source),
            TextFocus::OtherField
        );
        assert_eq!(classify_caret(click, [852, 837, 853, 857], source), source);
        assert_eq!(
            classify_caret(click, [0, 0, 0, 0], source),
            TextFocus::Unknown
        );
    }
}
#[test]
fn unverified_input_never_types_automatically() {
    for state in [
        TextFocus::OtherField,
        TextFocus::Unknown,
        TextFocus::Protected,
        TextFocus::LostWindow,
    ] {
        assert!(!state.verified());
    }
    assert!(!TextFocus::Protected.can_confirm());
    assert!(!TextFocus::LostWindow.can_confirm());
    assert!(TextFocus::NativeCaret.verified());
    assert!(TextFocus::TextCaret.verified());
}
