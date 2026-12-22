use serde::Deserialize;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, WebviewWindow};

#[derive(Deserialize, Clone, Copy, Debug, Default)]
pub struct UiRect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

pub struct HitboxState {
    pub char_x: AtomicI32,
    pub char_y: AtomicI32,
    pub char_r: AtomicI32,
    pub ui_rects: Mutex<Vec<UiRect>>,
    pub is_dragging: AtomicBool,
    pub manual_interactive: AtomicBool,
    pub cursor_x: AtomicI32,
    pub cursor_y: AtomicI32,
    pub audio_peak_milli: AtomicI32,
    pub audio_left_milli: AtomicI32,
    pub audio_right_milli: AtomicI32,
    pub audio_beat_seq: AtomicI32,
    pub audio_bpm: AtomicI32,
    pub key_press_counter: AtomicI32,
    pub cursor_idle_ms: AtomicI32,
    pub goose_nudging: AtomicBool,
}

impl HitboxState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            char_x: AtomicI32::new(-9999),
            char_y: AtomicI32::new(-9999),
            char_r: AtomicI32::new(100),
            ui_rects: Mutex::new(Vec::new()),
            is_dragging: AtomicBool::new(false),
            manual_interactive: AtomicBool::new(false),
            cursor_x: AtomicI32::new(0),
            cursor_y: AtomicI32::new(0),
            audio_peak_milli: AtomicI32::new(0),
            audio_left_milli: AtomicI32::new(0),
            audio_right_milli: AtomicI32::new(0),
            audio_beat_seq: AtomicI32::new(0),
            audio_bpm: AtomicI32::new(0),
            key_press_counter: AtomicI32::new(0),
            cursor_idle_ms: AtomicI32::new(0),
            goose_nudging: AtomicBool::new(false),
        })
    }
}

fn point_in_rect_padded(px: i32, py: i32, rect: UiRect, pad: i32) -> bool {
    if rect.w <= 0 || rect.h <= 0 {
        return false;
    }
    px >= (rect.x - pad)
        && px <= (rect.x + rect.w + pad)
        && py >= (rect.y - pad)
        && py <= (rect.y + rect.h + pad)
}

#[cfg(windows)]
fn acquire_audio_meter() -> Option<windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation> {
    use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
    use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
        device.Activate::<IAudioMeterInformation>(CLSCTX_ALL, None).ok()
    }
}

#[cfg(windows)]
fn hwnd_has_transparent_clickthrough(window: &WebviewWindow) -> Option<bool> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TRANSPARENT,
    };

    let raw_hwnd = window.hwnd().ok()?;
    let hwnd = HWND(raw_hwnd.0);
    let ex_style = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
    Some((ex_style & (WS_EX_TRANSPARENT.0 as isize)) != 0)
}

/// Configures the GTK3 window on Linux as a persistent always-on-top transparent desktop overlay.
/// Avoids GNOME Mutter's fullscreen-lowering heuristic (undecorated monitor-sized windows get
/// pushed behind newly focused apps) by using workarea geometry + Utility hint + sticky + keep_above.
#[cfg(target_os = "linux")]
pub fn configure_linux_overlay_window(window: &WebviewWindow) {
    let win = window.clone();
    let _ = window.run_on_main_thread(move || {
        use gtk::gdk::prelude::MonitorExt;
        use gtk::prelude::GtkWindowExt;
        if let Ok(gtk_win) = win.gtk_window() {
            gtk_win.unmaximize();
            gtk_win.set_decorated(false);
            gtk_win.set_type_hint(gtk::gdk::WindowTypeHint::Utility);
            gtk_win.set_skip_taskbar_hint(true);
            gtk_win.set_skip_pager_hint(true);
            gtk_win.stick();
            gtk_win.set_keep_above(true);

            if let Some(display) = gtk::gdk::Display::default() {
                let monitor = display
                    .primary_monitor()
                    .or_else(|| display.monitor(0));
                if let Some(mon) = monitor {
                    let wa = mon.workarea();
                    let geo = mon.geometry();
                    // Keep at least 1px smaller than exact monitor dimensions so Mutter
                    // never misclassifies the undecorated overlay as a fullscreen app.
                    let w = wa.width().max(640);
                    let h = if wa.width() == geo.width() && wa.height() == geo.height() {
                        (wa.height() - 1).max(480)
                    } else {
                        wa.height().max(480)
                    };
                    gtk_win.move_(wa.x(), wa.y());
                    gtk_win.resize(w, h);
                }
            }
            gtk_win.set_keep_above(true);
        }
    });
}

/// Applies exact native GTK3 input-shape click-through region on Linux (works on both X11/XWayland and Wayland).
/// Transparent areas outside the duck and active UI panels pass clicks directly through to desktop apps
/// at the compositor level with zero polling overhead.
#[cfg(target_os = "linux")]
pub fn apply_linux_input_region(window: &WebviewWindow, hitbox: &HitboxState) {
    let manual = hitbox.manual_interactive.load(Ordering::Relaxed);
    let is_dragging = hitbox.is_dragging.load(Ordering::Relaxed);
    let cx = hitbox.char_x.load(Ordering::Relaxed);
    let cy = hitbox.char_y.load(Ordering::Relaxed);
    let rad = hitbox.char_r.load(Ordering::Relaxed).max(0);
    let rects: Vec<UiRect> = hitbox
        .ui_rects
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();

    let win = window.clone();
    let _ = window.run_on_main_thread(move || {
        use gtk::prelude::{GtkWindowExt, WidgetExt};
        if let Ok(gtk_win) = win.gtk_window() {
            gtk_win.set_keep_above(true);
            if manual || is_dragging {
                gtk_win.input_shape_combine_region(None);
                return;
            }
            let region = gtk::cairo::Region::create();
            let mut has_any = false;
            if cx > -5000 && cy > -5000 && rad > 0 {
                let r = rad + 24;
                let x0 = (cx - r).max(0);
                let y0 = (cy - r).max(0);
                let w = ((cx + r) - x0).max(1);
                let h = ((cy + r) - y0).max(1);
                let _ = region.union_rectangle(&gtk::cairo::RectangleInt::new(x0, y0, w, h));
                has_any = true;
            }
            for rect in &rects {
                if rect.w > 0 && rect.h > 0 {
                    let pad = 12;
                    let x0 = (rect.x - pad).max(0);
                    let y0 = (rect.y - pad).max(0);
                    let w = rect.w + pad * 2;
                    let h = rect.h + pad * 2;
                    let _ = region.union_rectangle(&gtk::cairo::RectangleInt::new(x0, y0, w, h));
                    has_any = true;
                }
            }
            if has_any {
                gtk_win.input_shape_combine_region(Some(&region));
            }
        }
    });
}

pub fn spawn_cursor_tracker(window: WebviewWindow, hitbox: Arc<HitboxState>) {
    #[cfg(target_os = "linux")]
    {
        // Linux uses native GTK3 `input_shape_combine_region` updated on demand by
        // `update_character_hitbox` / `set_manual_interactive` — zero background polling needed.
        configure_linux_overlay_window(&window);
        let _ = window.set_ignore_cursor_events(false);
        let _ = hitbox;
        return;
    }

    #[cfg(windows)]
    let _ = window.set_ignore_cursor_events(true);
    #[cfg(not(any(windows, target_os = "linux")))]
    let _ = window.set_ignore_cursor_events(false);
    #[cfg(not(target_os = "linux"))]
    std::thread::spawn(move || {
        #[cfg(windows)]
        let mut audio_meter = {
            unsafe {
                let _ = windows::Win32::System::Com::CoInitializeEx(
                    None,
                    windows::Win32::System::Com::COINIT_MULTITHREADED,
                );
            }
            acquire_audio_meter()
        };
        let mut tick_count: u32 = 0;
        let mut prev_raw_x: i32 = 0;
        let mut prev_raw_y: i32 = 0;
        let mut has_prev_raw = false;
        let mut prev_keys_down: u64 = 0;
        let mut prev_alt_q = false;
        let mut prev_alt_w = false;
        let mut last_hotkey_at = Instant::now() - Duration::from_secs(2);
        let mut cached_scale: f64 = 1.0;
        let mut cached_win_pos: Option<(i32, i32)> = None;
        #[cfg(windows)]
        let mut audio_fast_env: f32 = 0.0;
        #[cfg(windows)]
        let mut audio_slow_env: f32 = 0.0;
        #[cfg(windows)]
        let mut avg_bpm: f32 = 120.0;
        #[cfg(windows)]
        let mut last_beat_at = Instant::now() - Duration::from_secs(5);

        let mut currently_ignoring = false;
        let mut sleep_ms: u64 = 16;
        let mut last_touch_or_interact_at = Instant::now() - Duration::from_secs(5);
        loop {
            std::thread::sleep(Duration::from_millis(sleep_ms));
            tick_count = tick_count.wrapping_add(1);

            let mut cursor_x = hitbox.cursor_x.load(Ordering::Relaxed);
            let mut cursor_y = hitbox.cursor_y.load(Ordering::Relaxed);
            let mut has_cursor = false;
            #[allow(unused_assignments)]
            let mut left_btn_down = false;
            #[allow(unused_assignments)]
            let mut is_near_cursor = true;

            #[cfg(windows)]
            {
                use windows::Win32::Foundation::POINT;
                use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
                use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

                let mut pt = POINT::default();
                unsafe {
                    if GetCursorPos(&mut pt).is_ok() {
                        if !has_prev_raw {
                            prev_raw_x = pt.x;
                            prev_raw_y = pt.y;
                            has_prev_raw = true;
                        } else if hitbox.goose_nudging.load(Ordering::Relaxed) {
                            prev_raw_x = pt.x;
                            prev_raw_y = pt.y;
                        } else if (pt.x - prev_raw_x).abs() + (pt.y - prev_raw_y).abs() <= 2 {
                            let cur = hitbox.cursor_idle_ms.load(Ordering::Relaxed);
                            if cur < 3_600_000 {
                                hitbox.cursor_idle_ms.store(cur.saturating_add(sleep_ms as i32), Ordering::Relaxed);
                            }
                        } else {
                            hitbox.cursor_idle_ms.store(0, Ordering::Relaxed);
                            prev_raw_x = pt.x;
                            prev_raw_y = pt.y;
                        }

                        if tick_count == 1 || tick_count % 30 == 0 {
                            cached_scale = window.scale_factor().unwrap_or(1.0).max(0.5);
                            cached_win_pos = window.outer_position().ok().map(|p| (p.x, p.y));
                        }
                        if let Some((wx, wy)) = cached_win_pos {
                            cursor_x = ((pt.x - wx) as f64 / cached_scale).round() as i32;
                            cursor_y = ((pt.y - wy) as f64 / cached_scale).round() as i32;
                        } else {
                            cursor_x = (pt.x as f64 / cached_scale).round() as i32;
                            cursor_y = (pt.y as f64 / cached_scale).round() as i32;
                        }
                        hitbox.cursor_x.store(cursor_x, Ordering::Relaxed);
                        hitbox.cursor_y.store(cursor_y, Ordering::Relaxed);
                        has_cursor = true;
                    }

                    // Theo dõi nhịp gõ phím toàn cục qua GetAsyncKeyState (~32-42ms/lần)
                    if sleep_ms >= 24 || tick_count % 2 == 0 {
                        let mut mask: u64 = 0;
                        let mut bit_idx: u32 = 0;
                        for vk in [0x08_i32, 0x0D, 0x20] {
                            if (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 {
                                mask |= 1u64 << bit_idx;
                            }
                            bit_idx += 1;
                        }
                        for vk in 0x30_i32..=0x5A_i32 {
                            if (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 {
                                mask |= 1u64 << bit_idx;
                            }
                            bit_idx += 1;
                        }
                        let newly_pressed = mask & !prev_keys_down;
                        if newly_pressed != 0 {
                            hitbox
                                .key_press_counter
                                .fetch_add(newly_pressed.count_ones() as i32, Ordering::Relaxed);
                        }
                        prev_keys_down = mask;
                    }

                    // Global Hotkey: Alt+Q (Gọi khung chat) và Alt+W (Bật/Tắt chế độ nấp mép màn hình)
                    left_btn_down = (GetAsyncKeyState(0x01_i32) as u16 & 0x8000) != 0;
                    let alt_down = (GetAsyncKeyState(0x12_i32) as u16 & 0x8000) != 0;
                    let q_down = (GetAsyncKeyState(0x51_i32) as u16 & 0x8000) != 0;
                    let w_down = (GetAsyncKeyState(0x57_i32) as u16 & 0x8000) != 0;
                    let cur_alt_q = alt_down && q_down;
                    let cur_alt_w = alt_down && w_down;

                    if cur_alt_q && !prev_alt_q && last_hotkey_at.elapsed() >= Duration::from_millis(450) {
                        last_hotkey_at = Instant::now();
                        let _ = window.set_focus();
                        let _ = window.emit("desktop-mate://global-hotkey", "summon_chat");
                    } else if cur_alt_w && !prev_alt_w && last_hotkey_at.elapsed() >= Duration::from_millis(450) {
                        last_hotkey_at = Instant::now();
                        let _ = window.emit("desktop-mate://global-hotkey", "toggle_edge_peek");
                    }
                    prev_alt_q = cur_alt_q;
                    prev_alt_w = cur_alt_w;

                    // Đo biên độ nhạc hệ thống Stereo + phát hiện nhịp Bass/Beat (WASAPI) mỗi ~32-42ms
                    if sleep_ms >= 24 || tick_count % 2 == 0 {
                        if audio_meter.is_none() || tick_count % 300 == 0 {
                            if let Some(fresh_meter) = acquire_audio_meter() {
                                audio_meter = Some(fresh_meter);
                            }
                        }
                        if let Some(ref meter) = audio_meter {
                            match meter.GetPeakValue() {
                                Ok(raw_peak) => {
                                    let p = raw_peak.clamp(0.0, 1.0);
                                    let mut left_p = p;
                                    let mut right_p = p;
                                    if let Ok(ch_count) = meter.GetMeteringChannelCount() {
                                        let n = (ch_count as usize).min(8);
                                        if n >= 2 {
                                            let mut peaks = [0.0_f32; 8];
                                            if meter.GetChannelsPeakValues(&mut peaks[..n]).is_ok() {
                                                left_p = peaks[0].clamp(0.0, 1.0);
                                                right_p = peaks[1].clamp(0.0, 1.0);
                                            }
                                        }
                                    }

                                    hitbox
                                        .audio_peak_milli
                                        .store((p * 1000.0) as i32, Ordering::Relaxed);
                                    hitbox
                                        .audio_left_milli
                                        .store((left_p * 1000.0) as i32, Ordering::Relaxed);
                                    hitbox
                                        .audio_right_milli
                                        .store((right_p * 1000.0) as i32, Ordering::Relaxed);

                                    audio_fast_env = if p > audio_fast_env {
                                        audio_fast_env * 0.35 + p * 0.65
                                    } else {
                                        audio_fast_env * 0.72 + p * 0.28
                                    };
                                    audio_slow_env = audio_slow_env * 0.91 + p * 0.09;

                                    let transient = audio_fast_env - audio_slow_env;
                                    let since_beat_ms = last_beat_at.elapsed().as_millis() as f32;
                                    if p > 0.085 && transient > 0.062 && since_beat_ms >= 240.0 {
                                        if since_beat_ms <= 1450.0 {
                                            let inst_bpm =
                                                (60_000.0 / since_beat_ms).clamp(68.0, 192.0);
                                            avg_bpm = avg_bpm * 0.72 + inst_bpm * 0.28;
                                            hitbox
                                                .audio_bpm
                                                .store(avg_bpm.round() as i32, Ordering::Relaxed);
                                        }
                                        last_beat_at = Instant::now();
                                        hitbox.audio_beat_seq.fetch_add(1, Ordering::Relaxed);
                                    } else if p < 0.015 && since_beat_ms > 3000.0 {
                                        hitbox.audio_bpm.store(0, Ordering::Relaxed);
                                    }
                                }
                                Err(_) => {
                                    audio_meter = None;
                                    hitbox.audio_peak_milli.store(0, Ordering::Relaxed);
                                    hitbox.audio_left_milli.store(0, Ordering::Relaxed);
                                    hitbox.audio_right_milli.store(0, Ordering::Relaxed);
                                    hitbox.audio_bpm.store(0, Ordering::Relaxed);
                                }
                            }
                        }
                    }
                }
            }

            if hitbox.manual_interactive.load(Ordering::Relaxed) {
                if currently_ignoring {
                    let _ = window.set_ignore_cursor_events(false);
                    currently_ignoring = false;
                }
                sleep_ms = 16;
                continue;
            }

            #[cfg(not(windows))]
            if !has_cursor {
                if currently_ignoring {
                    let _ = window.set_ignore_cursor_events(false);
                    currently_ignoring = false;
                }
                sleep_ms = 250;
                continue;
            }

            let is_dragging = hitbox.is_dragging.load(Ordering::Relaxed);
            let mut should_interact = is_dragging;

            if !should_interact && has_cursor {
                let cx = hitbox.char_x.load(Ordering::Relaxed);
                let cy = hitbox.char_y.load(Ordering::Relaxed);
                let rad = hitbox.char_r.load(Ordering::Relaxed).max(0);
                let rad_eff = (rad as i64) + if left_btn_down { 160 } else { 10 };

                let dx = (cursor_x as i64) - (cx as i64);
                let dy = (cursor_y as i64) - (cy as i64);
                let dist_sq = dx.saturating_mul(dx).saturating_add(dy.saturating_mul(dy));
                let near_rad = (rad as i64) + 220;
                is_near_cursor = dist_sq <= near_rad.saturating_mul(near_rad);
                if dist_sq <= rad_eff.saturating_mul(rad_eff) {
                    should_interact = true;
                }

                if !should_interact {
                    if let Ok(rects) = hitbox.ui_rects.lock() {
                        for r in rects.iter() {
                            if point_in_rect_padded(cursor_x, cursor_y, *r, 8) {
                                should_interact = true;
                                is_near_cursor = true;
                                break;
                            }
                            if !is_near_cursor && point_in_rect_padded(cursor_x, cursor_y, *r, 80) {
                                is_near_cursor = true;
                            }
                        }
                    }
                }
            }

            // On Windows touchscreens there is no pre-touch hover: keep a short sticky grace window
            // after touching/interacting near the duck so immediate hold/drag/throw gestures are never clipped.
            if should_interact {
                last_touch_or_interact_at = Instant::now();
            } else if left_btn_down && last_touch_or_interact_at.elapsed() < Duration::from_millis(650) {
                should_interact = true;
            } else if last_touch_or_interact_at.elapsed() < Duration::from_millis(280) && is_near_cursor {
                should_interact = true;
            }

            if should_interact && currently_ignoring {
                let _ = window.set_ignore_cursor_events(false);
                currently_ignoring = false;
            } else if !should_interact && !currently_ignoring {
                let _ = window.set_ignore_cursor_events(true);
                currently_ignoring = true;
            } else if !should_interact && currently_ignoring && tick_count % 20 == 0 {
                // Self-heal if Windows/WebView2 focus or maximize stripped WS_EX_TRANSPARENT
                #[cfg(windows)]
                if hwnd_has_transparent_clickthrough(&window) == Some(false) {
                    let _ = window.set_ignore_cursor_events(true);
                }
            }

            let is_audio_active = hitbox.audio_peak_milli.load(Ordering::Relaxed) > 15;
            let idle_ms = hitbox.cursor_idle_ms.load(Ordering::Relaxed);
            sleep_ms = if is_dragging || should_interact || is_near_cursor || is_audio_active {
                16
            } else if idle_ms > 2_000 {
                42
            } else {
                24
            };
        }
    });
}
