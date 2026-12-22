use std::sync::atomic::Ordering;
use std::sync::Arc;
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, Emitter, Manager};

use crate::core::hitbox::HitboxState;

pub fn setup_system_tray(app: &App, hitbox: Arc<HitboxState>) -> tauri::Result<()> {
    let toggle_visible =
        MenuItemBuilder::with_id("tray_toggle_visible", "Ẩn / Hiện Vịt 3D").build(app)?;
    let open_chat =
        MenuItemBuilder::with_id("tray_open_chat", "Mở Khung Chat (Alt+Q)").build(app)?;
    let click_through = MenuItemBuilder::with_id(
        "tray_click_through",
        "Xuyên Chuột Khẩn Cấp (Click-Through)",
    )
    .build(app)?;
    let toggle_3d_pause = MenuItemBuilder::with_id(
        "tray_toggle_3d_pause",
        "Tạm Dừng / Tiếp Tục Đồ Họa 3D",
    )
    .build(app)?;
    let quit_app =
        MenuItemBuilder::with_id("tray_quit", "Thoát Duck AI Manager").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&toggle_visible)
        .item(&open_chat)
        .separator()
        .item(&click_through)
        .item(&toggle_3d_pause)
        .separator()
        .item(&quit_app)
        .build()?;

    let mut builder = TrayIconBuilder::with_id("duck-main-tray")
        .menu(&menu)
        .tooltip("Duck AI Manager")
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let hitbox_menu = hitbox.clone();
    builder
        .on_menu_event(move |app_handle, event| {
            let id = event.id().as_ref();
            match id {
                "tray_toggle_visible" => {
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let visible = win.is_visible().unwrap_or(true);
                        if visible {
                            let _ = win.hide();
                        } else {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                }
                "tray_open_chat" => {
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let _ = win.set_ignore_cursor_events(false);
                        #[cfg(target_os = "linux")]
                        {
                            hitbox_menu.manual_interactive.store(true, Ordering::Relaxed);
                            crate::core::hitbox::apply_linux_input_region(&win, &hitbox_menu);
                        }
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                    let _ = app_handle.emit("desktop-mate://tray-open-chat", ());
                }
                "tray_click_through" => {
                    hitbox_menu
                        .manual_interactive
                        .store(false, Ordering::Relaxed);
                    hitbox_menu.is_dragging.store(false, Ordering::Relaxed);
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let _ = win.set_ignore_cursor_events(true);
                    }
                    let _ = app_handle.emit("desktop-mate://tray-force-clickthrough", ());
                }
                "tray_toggle_3d_pause" => {
                    let _ = app_handle.emit("desktop-mate://tray-toggle-3d-pause", ());
                }
                "tray_quit" => {
                    app_handle.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app_handle = tray.app_handle();
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                let _ = app_handle.emit("desktop-mate://tray-open-chat", ());
            }
        })
        .build(app)?;

    Ok(())
}
