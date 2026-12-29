use bevy::prelude::*;
use bevy_egui::{egui, EguiContexts};
use rapier3d::prelude::RigidBodyHandle;

use crate::physics::environment::{MapPreset, WindFlowMode};
use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};
use crate::ui::scene::{above_ground_arrow, scale_force_vis};
use crate::ui::state::{
    CameraPreset, ExperimentPreset, MouseTool, RightPanelMode, RightTab, SelectedObject, SimState,
    WorkspaceSection, BALL_RADIUS,
};

// Nhúng font TrueType hỗ trợ đầy đủ tiếng Việt có dấu trực tiếp vào binary
const UI_SANS_FONT: &[u8] = include_bytes!("../../assets/fonts/segoeui.ttf");
const UI_MONO_FONT: &[u8] = include_bytes!("../../assets/fonts/consola.ttf");

// =============================================================================
// THEME STUDIO SẠCH — KHÔNG TRÀN CHỮ, KHÔNG ĐÈ PANEL, CĂN LỀ CHUẨN CAD
// =============================================================================

fn apply_studio_theme(ctx: &egui::Context) {
    let mut fonts = egui::FontDefinitions::default();
    fonts.font_data.insert(
        "studio_sans".to_owned(),
        egui::FontData::from_static(UI_SANS_FONT),
    );
    fonts.font_data.insert(
        "studio_mono".to_owned(),
        egui::FontData::from_static(UI_MONO_FONT),
    );
    fonts
        .families
        .entry(egui::FontFamily::Proportional)
        .or_default()
        .insert(0, "studio_sans".to_owned());
    fonts
        .families
        .entry(egui::FontFamily::Monospace)
        .or_default()
        .insert(0, "studio_mono".to_owned());
    ctx.set_fonts(fonts);

    let mut style = (*ctx.style()).clone();
    let mut visuals = egui::Visuals::dark();

    visuals.panel_fill = egui::Color32::from_rgb(15, 19, 27);
    visuals.window_fill = egui::Color32::from_rgb(18, 22, 32);
    visuals.window_rounding = egui::Rounding::same(8.0);
    visuals.window_stroke = egui::Stroke::new(1.0, egui::Color32::from_rgb(44, 56, 76));
    visuals.extreme_bg_color = egui::Color32::from_rgb(10, 13, 19);
    visuals.faint_bg_color = egui::Color32::from_rgb(21, 27, 38);

    visuals.widgets.noninteractive.bg_fill = egui::Color32::from_rgb(21, 27, 38);
    visuals.widgets.noninteractive.bg_stroke =
        egui::Stroke::new(1.0, egui::Color32::from_rgb(38, 48, 66));
    visuals.widgets.noninteractive.fg_stroke =
        egui::Stroke::new(1.0, egui::Color32::from_rgb(224, 232, 244));

    visuals.widgets.inactive.bg_fill = egui::Color32::from_rgb(28, 36, 50);
    visuals.widgets.inactive.bg_stroke =
        egui::Stroke::new(1.0, egui::Color32::from_rgb(48, 60, 82));
    visuals.widgets.inactive.rounding = egui::Rounding::same(5.0);

    visuals.widgets.hovered.bg_fill = egui::Color32::from_rgb(38, 52, 74);
    visuals.widgets.hovered.bg_stroke =
        egui::Stroke::new(1.0, egui::Color32::from_rgb(76, 162, 245));
    visuals.widgets.hovered.rounding = egui::Rounding::same(5.0);

    visuals.widgets.active.bg_fill = egui::Color32::from_rgb(32, 114, 206);
    visuals.widgets.active.rounding = egui::Rounding::same(5.0);

    visuals.selection.bg_fill = egui::Color32::from_rgb(30, 110, 200);
    visuals.selection.stroke = egui::Stroke::new(1.0, egui::Color32::from_rgb(112, 192, 255));

    style.visuals = visuals;
    style.spacing.item_spacing = egui::vec2(6.0, 6.0);
    style.spacing.button_padding = egui::vec2(8.0, 4.5);
    ctx.set_style(style);
}

fn section_card() -> egui::Frame {
    egui::Frame::none()
        .fill(egui::Color32::from_rgb(21, 27, 38))
        .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(38, 49, 68)))
        .rounding(egui::Rounding::same(7.0))
        .inner_margin(egui::Margin::same(10.0))
}

fn section_header(ui: &mut egui::Ui, title: &str, subtitle: &str) {
    ui.label(
        egui::RichText::new(title)
            .strong()
            .size(13.5)
            .color(egui::Color32::WHITE),
    );
    ui.label(
        egui::RichText::new(subtitle)
            .size(11.0)
            .color(egui::Color32::from_rgb(138, 156, 182)),
    );
    ui.add_space(4.0);
    ui.separator();
    ui.add_space(4.0);
}

/// Thanh trượt chuẩn Studio (Figma / Blender):
/// Dòng 1: Tên thông số bên trái + giá trị monospace bên phải
/// Dòng 2: Thanh kéo full chiều rộng -> KHÔNG BAO GIỜ bị cắt chữ hay lệch lề!
fn slider_f32(
    ui: &mut egui::Ui,
    label: &str,
    value: &mut f32,
    range: std::ops::RangeInclusive<f32>,
    decimals: usize,
    unit: &str,
) {
    ui.horizontal(|ui| {
        ui.label(
            egui::RichText::new(label)
                .size(11.5)
                .color(egui::Color32::from_rgb(196, 208, 226)),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let val_str = if unit.is_empty() {
                format!("{:.*}", decimals, *value)
            } else {
                format!("{:.*} {}", decimals, *value, unit)
            };
            ui.label(
                egui::RichText::new(val_str)
                    .monospace()
                    .size(11.0)
                    .color(egui::Color32::from_rgb(122, 198, 255)),
            );
        });
    });
    let prev = ui.spacing().slider_width;
    ui.spacing_mut().slider_width = (ui.available_width() - 6.0).max(60.0);
    ui.add(egui::Slider::new(value, range).show_value(false));
    ui.spacing_mut().slider_width = prev;
    ui.add_space(2.0);
}

fn slider_usize(
    ui: &mut egui::Ui,
    label: &str,
    value: &mut usize,
    range: std::ops::RangeInclusive<usize>,
    unit: &str,
) {
    ui.horizontal(|ui| {
        ui.label(
            egui::RichText::new(label)
                .size(11.5)
                .color(egui::Color32::from_rgb(196, 208, 226)),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            ui.label(
                egui::RichText::new(format!("{} {}", *value, unit))
                    .monospace()
                    .size(11.0)
                    .color(egui::Color32::from_rgb(122, 198, 255)),
            );
        });
    });
    let prev = ui.spacing().slider_width;
    ui.spacing_mut().slider_width = (ui.available_width() - 6.0).max(60.0);
    ui.add(egui::Slider::new(value, range).show_value(false));
    ui.spacing_mut().slider_width = prev;
    ui.add_space(2.0);
}

fn rail_button(ui: &mut egui::Ui, selected: bool, tag: &str, label: &str) -> bool {
    let fill = if selected {
        egui::Color32::from_rgb(26, 74, 132)
    } else {
        egui::Color32::TRANSPARENT
    };
    let stroke = if selected {
        egui::Stroke::new(1.2, egui::Color32::from_rgb(80, 170, 252))
    } else {
        egui::Stroke::new(1.0, egui::Color32::TRANSPARENT)
    };
    let txt_col = if selected {
        egui::Color32::WHITE
    } else {
        egui::Color32::from_rgb(154, 170, 196)
    };

    egui::Frame::none()
        .fill(fill)
        .stroke(stroke)
        .rounding(6.0)
        .inner_margin(egui::Margin::symmetric(3.0, 7.0))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.vertical_centered(|ui| {
                ui.label(
                    egui::RichText::new(tag)
                        .monospace()
                        .strong()
                        .size(11.5)
                        .color(if selected {
                            egui::Color32::from_rgb(122, 224, 255)
                        } else {
                            egui::Color32::from_rgb(126, 146, 176)
                        }),
                );
                ui.label(egui::RichText::new(label).size(10.5).color(txt_col));
            });
        })
        .response
        .interact(egui::Sense::click())
        .clicked()
}

fn pill_btn(ui: &mut egui::Ui, selected: bool, label: &str, active_col: egui::Color32) -> bool {
    let fill = if selected {
        active_col
    } else {
        egui::Color32::from_rgb(27, 34, 48)
    };
    let text_col = if selected {
        egui::Color32::WHITE
    } else {
        egui::Color32::from_rgb(176, 190, 212)
    };
    ui.add(
        egui::Button::new(egui::RichText::new(label).size(11.5).color(text_col))
            .fill(fill)
            .rounding(5.0),
    )
    .clicked()
}

fn full_btn(ui: &mut egui::Ui, selected: bool, label: &str) -> bool {
    let fill = if selected {
        egui::Color32::from_rgb(32, 112, 204)
    } else {
        egui::Color32::from_rgb(27, 34, 48)
    };
    let text_col = if selected {
        egui::Color32::WHITE
    } else {
        egui::Color32::from_rgb(174, 188, 210)
    };
    ui.add_sized(
        [ui.available_width(), 26.0],
        egui::Button::new(egui::RichText::new(label).size(11.5).color(text_col))
            .fill(fill)
            .rounding(5.0),
    )
    .clicked()
}

fn toggle_chip(ui: &mut egui::Ui, value: &mut bool, label: &str, active_color: egui::Color32) {
    if pill_btn(ui, *value, label, active_color) {
        *value = !*value;
    }
}

fn color_dot(ui: &mut egui::Ui, color: egui::Color32, label: &str) {
    ui.horizontal(|ui| {
        let (rect, _) = ui.allocate_exact_size(egui::vec2(10.0, 10.0), egui::Sense::hover());
        ui.painter().rect_filled(rect, 2.5, color);
        ui.label(egui::RichText::new(label).size(11.0));
    });
}

fn draw_progress_bar(ui: &mut egui::Ui, fraction: f32, fill_color: egui::Color32, label: &str) {
    let f = fraction.clamp(0.0, 1.0);
    let desired = egui::vec2(ui.available_width(), 18.0);
    let (rect, _) = ui.allocate_exact_size(desired, egui::Sense::hover());
    let p = ui.painter();
    p.rect_filled(rect, 4.0, egui::Color32::from_rgb(12, 16, 23));
    let mut fill_rect = rect;
    fill_rect.set_width(rect.width() * f);
    if f > 0.005 {
        p.rect_filled(fill_rect, 4.0, fill_color);
    }
    p.rect_stroke(
        rect,
        4.0,
        egui::Stroke::new(1.0, egui::Color32::from_rgb(44, 56, 76)),
    );
    p.text(
        rect.center(),
        egui::Align2::CENTER_CENTER,
        label,
        egui::FontId::monospace(10.0),
        egui::Color32::WHITE,
    );
}

fn draw_bipolar_gauge(ui: &mut egui::Ui, value_norm: f32, label: &str) {
    let v = value_norm.clamp(-1.0, 1.0);
    let desired = egui::vec2(ui.available_width(), 18.0);
    let (rect, _) = ui.allocate_exact_size(desired, egui::Sense::hover());
    let p = ui.painter();
    p.rect_filled(rect, 4.0, egui::Color32::from_rgb(12, 16, 23));

    let mid_x = rect.center().x;
    let half_w = rect.width() * 0.5;
    let bar_rect = if v >= 0.0 {
        egui::Rect::from_min_max(
            egui::pos2(mid_x, rect.top() + 1.0),
            egui::pos2(mid_x + half_w * v, rect.bottom() - 1.0),
        )
    } else {
        egui::Rect::from_min_max(
            egui::pos2(mid_x + half_w * v, rect.top() + 1.0),
            egui::pos2(mid_x, rect.bottom() - 1.0),
        )
    };
    let bar_col = if v.abs() > 0.16 {
        egui::Color32::from_rgb(225, 82, 62)
    } else {
        egui::Color32::from_rgb(44, 178, 108)
    };
    p.rect_filled(bar_rect, 2.5, bar_col);
    p.line_segment(
        [egui::pos2(mid_x, rect.top()), egui::pos2(mid_x, rect.bottom())],
        egui::Stroke::new(1.0, egui::Color32::from_rgb(148, 164, 190)),
    );
    p.rect_stroke(
        rect,
        4.0,
        egui::Stroke::new(1.0, egui::Color32::from_rgb(44, 56, 76)),
    );
    p.text(
        rect.center(),
        egui::Align2::CENTER_CENTER,
        label,
        egui::FontId::monospace(10.0),
        egui::Color32::WHITE,
    );
}

struct PlotSeries<'a> {
    name: &'a str,
    color: egui::Color32,
    values: Vec<(f32, f32)>,
}

fn draw_live_plot(ui: &mut egui::Ui, title: &str, unit: &str, series: &[PlotSeries<'_>]) {
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.strong(egui::RichText::new(title).size(11.5));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                ui.label(
                    egui::RichText::new(unit)
                        .size(10.5)
                        .color(egui::Color32::from_rgb(138, 154, 178)),
                );
            });
        });

        let size = egui::vec2(ui.available_width(), 102.0);
        let (rect, _) = ui.allocate_exact_size(size, egui::Sense::hover());
        let p = ui.painter();

        p.rect_filled(rect, 4.0, egui::Color32::from_rgb(10, 14, 21));
        p.rect_stroke(
            rect,
            4.0,
            egui::Stroke::new(1.0, egui::Color32::from_rgb(40, 52, 72)),
        );

        let mut min_t = f32::INFINITY;
        let mut max_t = f32::NEG_INFINITY;
        let mut min_y = f32::INFINITY;
        let mut max_y = f32::NEG_INFINITY;

        for s in series {
            for &(t, y) in &s.values {
                if t < min_t {
                    min_t = t;
                }
                if t > max_t {
                    max_t = t;
                }
                if y < min_y {
                    min_y = y;
                }
                if y > max_y {
                    max_y = y;
                }
            }
        }

        if !min_t.is_finite() || max_t <= min_t {
            p.text(
                rect.center(),
                egui::Align2::CENTER_CENTER,
                "Bấm Chạy để ghi dữ liệu đồ thị",
                egui::FontId::proportional(11.0),
                egui::Color32::from_rgb(115, 130, 155),
            );
            return;
        }

        let pad_y = ((max_y - min_y).abs() * 0.12).max(0.5);
        min_y -= pad_y;
        max_y += pad_y;
        let inner = rect.shrink2(egui::vec2(34.0, 10.0));

        for step in 0..=2 {
            let frac = step as f32 / 2.0;
            let y_px = inner.bottom() - frac * inner.height();
            let val = min_y + frac * (max_y - min_y);
            p.line_segment(
                [egui::pos2(inner.left(), y_px), egui::pos2(inner.right(), y_px)],
                egui::Stroke::new(1.0, egui::Color32::from_rgb(28, 36, 50)),
            );
            p.text(
                egui::pos2(inner.left() - 3.0, y_px),
                egui::Align2::RIGHT_CENTER,
                format!("{:.1}", val),
                egui::FontId::monospace(9.5),
                egui::Color32::from_rgb(134, 150, 174),
            );
        }

        for s in series {
            if s.values.len() < 2 {
                continue;
            }
            let pts: Vec<egui::Pos2> = s
                .values
                .iter()
                .map(|&(t, y)| {
                    let nx = ((t - min_t) / (max_t - min_t).max(1e-4)).clamp(0.0, 1.0);
                    let ny = ((y - min_y) / (max_y - min_y).max(1e-4)).clamp(0.0, 1.0);
                    egui::pos2(
                        inner.left() + nx * inner.width(),
                        inner.bottom() - ny * inner.height(),
                    )
                })
                .collect();
            p.add(egui::Shape::line(pts, egui::Stroke::new(1.8, s.color)));
        }

        ui.horizontal_wrapped(|ui| {
            for s in series {
                if !s.values.is_empty() {
                    color_dot(ui, s.color, s.name);
                }
            }
        });
    });
}

// =============================================================================
// MAIN STUDIO SHELL (KHÔNG BAO GIỜ TRÀN / ĐÈ NHAU TRÊN MỌI ĐỘ PHÂN GIẢI & DPI)
// =============================================================================

pub fn ui_controls(mut contexts: EguiContexts, mut sim: NonSendMut<SimState>) {
    let ctx = contexts.ctx_mut();
    if !sim.ui_theme_applied {
        apply_studio_theme(ctx);
        sim.ui_theme_applied = true;
    }

    // Reset nút giữ tên lửa ngang mỗi frame để không bao giờ bị kẹt
    sim.world.rocket.ui_side_hold_input = 0.0;

    // -------------------------------------------------------------------------
    // 1. TOP BAR GỌN (~840px TỔNG -> KHÔNG BAO GIỜ CHỒNG CHÉO Ở MỌI DPI!)
    // -------------------------------------------------------------------------
    egui::TopBottomPanel::top("studio_top_bar")
        .exact_height(42.0)
        .frame(
            egui::Frame::none()
                .fill(egui::Color32::from_rgb(12, 16, 23))
                .inner_margin(egui::Margin::symmetric(10.0, 6.0))
                .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(32, 42, 58))),
        )
        .show(ctx, |ui| {
            ui.horizontal_centered(|ui| {
                // Trái: Chọn kịch bản
                let current_preset = sim.active_experiment;
                let mut picked_preset = current_preset;
                egui::ComboBox::from_id_source("header_preset_combo")
                    .width(195.0)
                    .selected_text(
                        egui::RichText::new(current_preset.title())
                            .size(11.5)
                            .color(egui::Color32::from_rgb(232, 238, 248)),
                    )
                    .show_ui(ui, |ui| {
                        for preset in ExperimentPreset::ALL {
                            ui.selectable_value(&mut picked_preset, preset, preset.title());
                        }
                    });
                if picked_preset != current_preset {
                    sim.apply_experiment(picked_preset);
                }

                ui.separator();

                // Giữa: Chạy / Reset / Ném lại / +1 / Tốc độ / Thời gian
                let (run_label, run_fill) = if sim.is_running {
                    ("Tạm dừng", egui::Color32::from_rgb(198, 118, 22))
                } else {
                    ("Chạy", egui::Color32::from_rgb(24, 150, 94))
                };
                if ui
                    .add(
                        egui::Button::new(
                            egui::RichText::new(run_label)
                                .strong()
                                .size(11.5)
                                .color(egui::Color32::WHITE),
                        )
                        .fill(run_fill)
                        .rounding(5.0),
                    )
                    .on_hover_text("Chạy / Tạm dừng (Space)")
                    .clicked()
                {
                    sim.is_running = !sim.is_running;
                }

                if ui.button("Reset").on_hover_text("Về t=0 và Tạm dừng (0)").clicked() {
                    sim.is_running = false;
                    sim.reset();
                }

                if ui.button("Ném lại").on_hover_text("Reset và chạy ngay (R)").clicked() {
                    sim.reset();
                    sim.is_running = true;
                }

                if ui
                    .add_enabled(!sim.is_running, egui::Button::new("+1"))
                    .on_hover_text("Chạy 1 bước vật lý")
                    .clicked()
                {
                    sim.step_once_requested = true;
                }

                // Tốc độ gọn trong ComboBox nhỏ (tiết kiệm 100px!)
                egui::ComboBox::from_id_source("top_speed_combo")
                    .width(58.0)
                    .selected_text(format!("{:.1}x", sim.time_scale))
                    .show_ui(ui, |ui| {
                        for &(spd, lbl) in &[
                            (0.1, "0.1x"),
                            (0.2, "0.2x"),
                            (0.5, "0.5x"),
                            (1.0, "1.0x"),
                            (1.5, "1.5x"),
                        ] {
                            if ui
                                .selectable_label((sim.time_scale - spd).abs() < 0.04, lbl)
                                .clicked()
                            {
                                sim.time_scale = spd;
                            }
                        }
                    });

                ui.label(
                    egui::RichText::new(format!("t={:.2}s", sim.world.time))
                        .monospace()
                        .size(11.5)
                        .color(egui::Color32::from_rgb(156, 194, 235)),
                );

                // Phải: Công cụ chuột gọn + Camera + Bật/tắt Panel phải
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if pill_btn(
                        ui,
                        sim.right_panel_open,
                        "Chi tiết",
                        egui::Color32::from_rgb(34, 112, 198),
                    ) {
                        sim.right_panel_open = !sim.right_panel_open;
                    }

                    ui.menu_button(egui::RichText::new("Camera").size(11.5), |ui| {
                        ui.set_min_width(185.0);
                        for (preset, name) in [
                            (CameraPreset::DefaultOverview, "Tổng quan 3D (F)"),
                            (CameraPreset::Side2D, "Nhìn ngang 2D"),
                            (CameraPreset::TopDown, "Từ trên xuống"),
                            (CameraPreset::WaterPoolClose, "Cận cảnh Hồ nước SPH"),
                            (CameraPreset::WheelTrack, "Cận cảnh Bánh xe"),
                        ] {
                            if ui.button(name).clicked() {
                                sim.camera_preset_request = Some(preset);
                                ui.close_menu();
                            }
                        }
                    });

                    ui.separator();

                    if pill_btn(
                        ui,
                        sim.mouse_tool == MouseTool::PlaceBlock,
                        "Đặt khối",
                        egui::Color32::from_rgb(186, 122, 28),
                    ) {
                        sim.mouse_tool = MouseTool::PlaceBlock;
                        sim.place_mode_active = true;
                        sim.active_section = Some(WorkspaceSection::Objects);
                    }
                    if pill_btn(
                        ui,
                        sim.mouse_tool == MouseTool::GrabThrow,
                        "Cầm ném",
                        egui::Color32::from_rgb(28, 146, 98),
                    ) {
                        sim.mouse_tool = MouseTool::GrabThrow;
                        sim.place_mode_active = false;
                        sim.ghost_place_pos = None;
                    }
                    if pill_btn(
                        ui,
                        sim.mouse_tool == MouseTool::SelectGizmo,
                        "Chọn",
                        egui::Color32::from_rgb(34, 122, 210),
                    ) {
                        sim.mouse_tool = MouseTool::SelectGizmo;
                        sim.place_mode_active = false;
                        sim.ghost_place_pos = None;
                    }
                });
            });
        });

    // -------------------------------------------------------------------------
    // 2. BOTTOM STATUS BAR CỐ ĐỊNH 24px (KHÔNG BAO GIỜ ĐÈ LÊN PANEL!)
    // -------------------------------------------------------------------------
    egui::TopBottomPanel::bottom("studio_status_bar")
        .exact_height(24.0)
        .frame(
            egui::Frame::none()
                .fill(egui::Color32::from_rgb(11, 14, 21))
                .inner_margin(egui::Margin::symmetric(10.0, 3.0))
                .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(28, 37, 52))),
        )
        .show(ctx, |ui| {
            ui.horizontal_centered(|ui| {
                let hint = match sim.mouse_tool {
                    MouseTool::SelectGizmo => {
                        if sim.selected_object != SelectedObject::None {
                            "Gizmo 3D: Kéo mũi tên X/Y/Z để di chuyển vật | Esc: Bỏ chọn"
                        } else {
                            "Click chuột trái vào vật thể trong 3D để chọn & chỉnh | Chuột phải: Xoay 3D"
                        }
                    }
                    MouseTool::GrabThrow => {
                        "Giữ chuột trái lên vật để nhấc & vẩy ném | Cuộn chuột: Đẩy xa/gần"
                    }
                    MouseTool::PlaceBlock => {
                        "Click chuột trái lên sàn để đặt khối | Chuột phải: Thoát đặt khối"
                    }
                };
                ui.label(
                    egui::RichText::new(hint)
                        .size(11.0)
                        .color(egui::Color32::from_rgb(162, 180, 206)),
                );

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let wind_tag = if sim.is_vacuum {
                        "Chân không (ρ=0)".to_string()
                    } else if !sim.enable_wind || sim.wind_speed < 0.1 {
                        "Không gió".to_string()
                    } else {
                        format!("{} · {:.1} m/s", sim.wind_flow_mode.label(), sim.wind_speed)
                    };
                    ui.label(
                        egui::RichText::new(wind_tag)
                            .monospace()
                            .size(10.5)
                            .color(egui::Color32::from_rgb(112, 198, 245)),
                    );
                });
            });
        });

    // -------------------------------------------------------------------------
    // 3. LEFT ACTIVITY RAIL (78px RỘNG RÃI — 4 MỤC KHÔNG BAO GIỜ RỚT DÒNG!)
    // -------------------------------------------------------------------------
    egui::SidePanel::left("studio_activity_rail")
        .exact_width(78.0)
        .resizable(false)
        .frame(
            egui::Frame::none()
                .fill(egui::Color32::from_rgb(11, 15, 22))
                .inner_margin(egui::Margin::symmetric(5.0, 8.0))
                .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(30, 40, 56))),
        )
        .show(ctx, |ui| {
            let items = [
                (WorkspaceSection::Scenarios, "KB", "Kịch bản"),
                (WorkspaceSection::Objects, "3D", "Vật thể"),
                (WorkspaceSection::Environment, "MT", "Môi trường"),
                (WorkspaceSection::Settings, "ST", "Cài đặt"),
            ];
            for (sec, tag, label) in items {
                let is_open = sim.active_section == Some(sec);
                if rail_button(ui, is_open, tag, label) {
                    if is_open {
                        sim.active_section = None;
                    } else {
                        sim.active_section = Some(sec);
                    }
                }
                ui.add_space(4.0);
            }

            ui.with_layout(egui::Layout::bottom_up(egui::Align::Center), |ui| {
                let cfd_on = sim.show_cfd_streamlines;
                if rail_button(ui, cfd_on, "CFD", "Dòng khí") {
                    sim.show_cfd_streamlines = !sim.show_cfd_streamlines;
                }
            });
        });

    // -------------------------------------------------------------------------
    // 4. LEFT WORKSPACE DRAWER (305px, FULL-WIDTH SLIDERS KHÔNG BAO GIỜ CẮT CHỮ)
    // -------------------------------------------------------------------------
    if let Some(section) = sim.active_section {
        egui::SidePanel::left("studio_left_drawer")
            .resizable(true)
            .default_width(305.0)
            .min_width(275.0)
            .max_width(370.0)
            .frame(
                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(15, 19, 27))
                    .inner_margin(egui::Margin::same(10.0))
                    .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(32, 42, 58))),
            )
            .show(ctx, |ui| {
                egui::ScrollArea::vertical()
                    .id_source("left_drawer_scroll")
                    .auto_shrink([false, false])
                    .show(ui, |ui| match section {
                        WorkspaceSection::Scenarios => render_section_scenarios(ui, &mut sim),
                        WorkspaceSection::Objects => render_section_objects(ui, &mut sim),
                        WorkspaceSection::Environment => render_section_environment(ui, &mut sim),
                        WorkspaceSection::Settings => render_section_settings(ui, &mut sim),
                    });
            });
    }

    sim.sync_live_params();

    // -------------------------------------------------------------------------
    // 5. RIGHT CONTEXTUAL PANEL (THUỘC TÍNH VẬT | PHÂN TÍCH & ĐỒ THỊ)
    // -------------------------------------------------------------------------
    if sim.right_panel_open {
        egui::SidePanel::right("studio_right_panel")
            .resizable(true)
            .default_width(335.0)
            .min_width(300.0)
            .max_width(430.0)
            .frame(
                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(15, 19, 27))
                    .inner_margin(egui::Margin::same(10.0))
                    .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(32, 42, 58))),
            )
            .show(ctx, |ui| {
                ui.columns(2, |cols| {
                    if full_btn(
                        &mut cols[0],
                        sim.right_panel_mode == RightPanelMode::Inspector,
                        "Thuộc tính",
                    ) {
                        sim.right_panel_mode = RightPanelMode::Inspector;
                    }
                    if full_btn(
                        &mut cols[1],
                        sim.right_panel_mode == RightPanelMode::Analytics,
                        "Phân tích",
                    ) {
                        sim.right_panel_mode = RightPanelMode::Analytics;
                    }
                });
                ui.add_space(4.0);
                ui.separator();
                ui.add_space(4.0);

                egui::ScrollArea::vertical()
                    .id_source("right_panel_scroll")
                    .auto_shrink([false, false])
                    .show(ui, |ui| match sim.right_panel_mode {
                        RightPanelMode::Inspector => render_inspector_panel(ui, &mut sim),
                        RightPanelMode::Analytics => render_analytics_panel(ui, &mut sim),
                    });
            });
    }
}

// =============================================================================
// LEFT SECTION 1: KỊCH BẢN & BẢN ĐỒ
// =============================================================================

fn render_section_scenarios(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Kịch bản & Bản đồ",
        "Chọn bài toán có sẵn hoặc mở Trang trống",
    );

    let empty_sel = sim.active_experiment == ExperimentPreset::EmptySandbox;
    let empty_frame = egui::Frame::none()
        .fill(if empty_sel {
            egui::Color32::from_rgb(18, 60, 74)
        } else {
            egui::Color32::from_rgb(18, 34, 44)
        })
        .stroke(egui::Stroke::new(
            1.4,
            if empty_sel {
                egui::Color32::from_rgb(76, 220, 234)
            } else {
                egui::Color32::from_rgb(44, 112, 128)
            },
        ))
        .rounding(7.0)
        .inner_margin(egui::Margin::symmetric(9.0, 7.0));

    if empty_frame
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(
                egui::RichText::new(ExperimentPreset::EmptySandbox.title())
                    .strong()
                    .size(12.0)
                    .color(egui::Color32::from_rgb(118, 238, 248)),
            );
            ui.label(
                egui::RichText::new(ExperimentPreset::EmptySandbox.desc())
                    .size(10.5)
                    .color(egui::Color32::from_rgb(172, 200, 214)),
            );
        })
        .response
        .interact(egui::Sense::click())
        .clicked()
    {
        sim.apply_experiment(ExperimentPreset::EmptySandbox);
        sim.active_section = Some(WorkspaceSection::Objects);
    }

    ui.add_space(6.0);
    for preset in ExperimentPreset::ALL {
        if preset == ExperimentPreset::EmptySandbox {
            continue;
        }
        let selected = sim.active_experiment == preset;
        let frame = egui::Frame::none()
            .fill(if selected {
                egui::Color32::from_rgb(26, 52, 88)
            } else {
                egui::Color32::from_rgb(21, 27, 38)
            })
            .stroke(egui::Stroke::new(
                if selected { 1.4 } else { 1.0 },
                if selected {
                    egui::Color32::from_rgb(84, 172, 252)
                } else {
                    egui::Color32::from_rgb(38, 49, 68)
                },
            ))
            .rounding(6.0)
            .inner_margin(egui::Margin::symmetric(9.0, 6.0));

        if frame
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.label(
                    egui::RichText::new(preset.title())
                        .strong()
                        .size(11.5)
                        .color(if selected {
                            egui::Color32::WHITE
                        } else {
                            egui::Color32::from_rgb(214, 224, 238)
                        }),
                );
                ui.label(
                    egui::RichText::new(preset.desc())
                        .size(10.5)
                        .color(egui::Color32::from_rgb(142, 158, 182)),
                );
            })
            .response
            .interact(egui::Sense::click())
            .clicked()
        {
            sim.apply_experiment(preset);
        }
        ui.add_space(3.0);
    }

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Bản đồ sân thử");
        ui.add_space(4.0);
        let presets = [
            (MapPreset::FlatGround, "Sàn phẳng"),
            (MapPreset::SphWaterPool, "Bể nước SPH"),
            (MapPreset::TargetWall, "Tường chắn"),
            (MapPreset::CombinedArena, "Tổng hợp"),
        ];
        ui.columns(2, |cols| {
            for (idx, (preset, name)) in presets.iter().enumerate() {
                if full_btn(&mut cols[idx % 2], sim.map_preset == *preset, name)
                    && sim.map_preset != *preset
                {
                    sim.map_preset = *preset;
                    sim.reset();
                    sim.is_running = false;
                }
            }
        });
        ui.add_space(6.0);
        if ui
            .add_sized(
                [ui.available_width(), 26.0],
                egui::Button::new("Khôi phục mặc định kịch bản")
                    .fill(egui::Color32::from_rgb(126, 46, 54))
                    .rounding(5.0),
            )
            .clicked()
        {
            let active = sim.active_experiment;
            sim.saved_sandbox_blocks.clear();
            sim.clear_sandbox_requested = true;
            sim.apply_experiment(active);
        }
    });
}

// =============================================================================
// LEFT SECTION 2: VẬT THỂ (SCENE OUTLINER + TẠO KHỐI GAZEBO)
// =============================================================================

fn render_section_objects(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Vật thể trong cảnh",
        "Bật/tắt đối tượng hoặc bấm tên để chỉnh Thuộc tính",
    );

    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.strong("Thiết bị bay & Vật mẫu");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt hết").clicked() {
                    sim.enable_drone = false;
                    sim.enable_rocket = false;
                    sim.enable_duck = false;
                    sim.enable_wheel = false;
                    sim.enable_rubber = false;
                    sim.enable_glass = false;
                    sim.enable_soft_body = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });
        ui.add_space(4.0);

        let outliner_row = |ui: &mut egui::Ui,
                            enabled: &mut bool,
                            obj: SelectedObject,
                            selected: &mut SelectedObject,
                            open_right: &mut bool,
                            right_mode: &mut RightPanelMode,
                            label: &str,
                            dot_col: egui::Color32| {
            let is_sel = *selected == obj;
            let row_fill = if is_sel {
                egui::Color32::from_rgb(30, 62, 102)
            } else {
                egui::Color32::TRANSPARENT
            };
            egui::Frame::none()
                .fill(row_fill)
                .rounding(5.0)
                .inner_margin(egui::Margin::symmetric(5.0, 3.5))
                .show(ui, |ui| {
                    ui.horizontal(|ui| {
                        ui.checkbox(enabled, "");
                        let (r, _) =
                            ui.allocate_exact_size(egui::vec2(8.0, 8.0), egui::Sense::hover());
                        ui.painter().rect_filled(r, 4.0, dot_col);
                        let resp = ui.add(
                            egui::Label::new(
                                egui::RichText::new(label).size(12.0).color(if *enabled {
                                    egui::Color32::WHITE
                                } else {
                                    egui::Color32::from_rgb(122, 136, 158)
                                }),
                            )
                            .sense(egui::Sense::click()),
                        );
                        if resp.clicked() {
                            *enabled = true;
                            *selected = obj;
                            *open_right = true;
                            *right_mode = RightPanelMode::Inspector;
                        }
                    });
                });
        };

        outliner_row(
            ui,
            &mut sim.enable_duck,
            SelectedObject::MicroDuck,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Vịt MicroDuck (14 Khớp + 4 Tên lửa)",
            egui::Color32::from_rgb(255, 166, 46),
        );
        outliner_row(
            ui,
            &mut sim.enable_drone,
            SelectedObject::Drone,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Drone 4 cánh (6-DOF)",
            egui::Color32::from_rgb(72, 224, 250),
        );
        outliner_row(
            ui,
            &mut sim.enable_rocket,
            SelectedObject::Rocket,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Khối Tên lửa (AoA + PID)",
            egui::Color32::from_rgb(255, 148, 56),
        );
        outliner_row(
            ui,
            &mut sim.enable_wheel,
            SelectedObject::Wheel,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Bánh xe Pacejka",
            egui::Color32::from_rgb(240, 198, 68),
        );
        outliner_row(
            ui,
            &mut sim.enable_rubber,
            SelectedObject::RubberBall,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Bóng Cao su",
            egui::Color32::from_rgb(68, 212, 126),
        );
        outliner_row(
            ui,
            &mut sim.enable_glass,
            SelectedObject::GlassBall,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Bóng Thủy tinh (Vỡ)",
            egui::Color32::from_rgb(88, 192, 255),
        );
        outliner_row(
            ui,
            &mut sim.enable_soft_body,
            SelectedObject::SoftBody,
            &mut sim.selected_object,
            &mut sim.right_panel_open,
            &mut sim.right_panel_mode,
            "Bóng mềm XPBD",
            egui::Color32::from_rgb(242, 122, 92),
        );
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Tạo khối 3D (Gazebo)");
        ui.add_space(4.0);
        let shapes = [
            PrimitiveShape::Cube,
            PrimitiveShape::Sphere,
            PrimitiveShape::TrianglePrism,
            PrimitiveShape::Cylinder,
        ];
        ui.columns(2, |cols| {
            for (idx, sh) in shapes.iter().enumerate() {
                if full_btn(&mut cols[idx % 2], sim.spawn_shape == *sh, sh.label()) {
                    sim.spawn_shape = *sh;
                    sim.mouse_tool = MouseTool::PlaceBlock;
                    sim.place_mode_active = true;
                }
            }
        });

        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            for m in [
                PrimitiveMaterial::Wood,
                PrimitiveMaterial::Rubber,
                PrimitiveMaterial::Steel,
                PrimitiveMaterial::Glass,
                PrimitiveMaterial::Foam,
            ] {
                if pill_btn(
                    ui,
                    sim.spawn_material == m,
                    m.label(),
                    egui::Color32::from_rgb(36, 118, 200),
                ) {
                    sim.spawn_material = m;
                }
            }
        });

        ui.add_space(4.0);
        slider_f32(ui, "Kích thước khối", &mut sim.spawn_size, 0.16..=0.85, 2, "m");
        ui.checkbox(&mut sim.spawn_is_static, "Cố định (Vật cản tĩnh)");
        ui.checkbox(&mut sim.continuous_place, "Đặt liên tiếp nhiều khối");

        ui.add_space(4.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Thả ngay (+1)").fill(egui::Color32::from_rgb(28, 138, 92)),
                )
                .clicked()
            {
                let jitter = (sim.world.sandbox_bodies.len() % 5) as f32 * 0.18 - 0.36;
                let shape = sim.spawn_shape;
                let material = sim.spawn_material;
                let size = sim.spawn_size;
                let is_static = sim.spawn_is_static;
                sim.add_sandbox_block(
                    shape,
                    material,
                    rapier3d::prelude::Vector::new(2.2 + jitter, size * 0.5 + 0.01, jitter),
                    size,
                    is_static,
                );
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Đặt lên sàn").fill(egui::Color32::from_rgb(34, 112, 198)),
                )
                .clicked()
            {
                sim.mouse_tool = MouseTool::PlaceBlock;
                sim.place_mode_active = true;
            }
        });

        ui.add_space(4.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized([cols[0].available_width(), 24.0], egui::Button::new("Xây Tháp (6)"))
                .clicked()
            {
                sim.spawn_pyramid_stack();
            }
            if cols[1]
                .add_sized([cols[1].available_width(), 24.0], egui::Button::new("Hàng Trụ (6)"))
                .clicked()
            {
                sim.spawn_domino_row();
            }
        });

        if !sim.world.sandbox_bodies.is_empty() {
            ui.add_space(4.0);
            if ui
                .add_sized(
                    [ui.available_width(), 24.0],
                    egui::Button::new(format!("Xóa {} khối Sandbox", sim.world.sandbox_bodies.len()))
                        .fill(egui::Color32::from_rgb(156, 46, 46)),
                )
                .clicked()
            {
                sim.clear_sandbox_requested = true;
                if matches!(sim.selected_object, SelectedObject::SandboxBlock(_)) {
                    sim.selected_object = SelectedObject::None;
                }
            }
        }
    });
}

// =============================================================================
// LEFT SECTION 3: MÔI TRƯỜNG & KHÍ ĐỘNG HỌC CFD
// =============================================================================

fn render_section_environment(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Môi trường & Khí động học",
        "Gió thẳng 1 hướng tạo xoáy khi đập vào vật, hoặc thời tiết cực đoan",
    );

    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.colored_label(egui::Color32::from_rgb(92, 208, 255), "Chế độ gió 3D");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                ui.checkbox(&mut sim.show_cfd_streamlines, "Đường dòng CFD");
            });
        });
        ui.add_space(4.0);

        ui.columns(2, |cols| {
            for (idx, mode) in WindFlowMode::ALL.iter().enumerate() {
                if full_btn(&mut cols[idx % 2], sim.wind_flow_mode == *mode, mode.label()) {
                    sim.wind_flow_mode = *mode;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.show_cfd_streamlines = true;
                }
            }
        });
        ui.add_space(3.0);
        ui.label(
            egui::RichText::new(sim.wind_flow_mode.desc())
                .size(10.5)
                .color(egui::Color32::from_rgb(144, 164, 190)),
        );

        ui.add_space(6.0);
        ui.add_enabled_ui(!sim.is_vacuum && sim.enable_wind, |ui| {
            slider_f32(ui, "Tốc độ gió", &mut sim.wind_speed, 0.0..=60.0, 1, "m/s");
            slider_f32(ui, "Hướng ngang", &mut sim.wind_azimuth_deg, 0.0..=360.0, 0, "°");
            slider_f32(ui, "Góc dốc gió", &mut sim.wind_elevation_deg, -45.0..=45.0, 0, "°");
            ui.horizontal_wrapped(|ui| {
                if ui.small_button("Tắt 0").clicked() {
                    sim.wind_speed = 0.0;
                }
                if ui.small_button("Ngược 12").clicked() {
                    sim.wind_speed = 12.0;
                    sim.wind_azimuth_deg = 180.0;
                }
                if ui.small_button("Ngang +Z 18").clicked() {
                    sim.wind_speed = 18.0;
                    sim.wind_azimuth_deg = 90.0;
                }
                if ui.small_button("Ngang -Z 18").clicked() {
                    sim.wind_speed = 18.0;
                    sim.wind_azimuth_deg = 270.0;
                }
                if ui.small_button("Bão 35").clicked() {
                    sim.wind_speed = 35.0;
                }
                if ui.small_button("Siêu bão 55").clicked() {
                    sim.wind_speed = 55.0;
                }
            });
            ui.add_space(3.0);
            if sim.wind_flow_mode == WindFlowMode::VortexSwirl {
                slider_f32(ui, "Cường độ xoáy", &mut sim.vortex_strength, 2.0..=24.0, 1, "m/s");
                slider_f32(ui, "Bán kính lõi xoáy", &mut sim.vortex_radius, 0.6..=4.0, 2, "m");
            }
            if sim.wind_flow_mode != WindFlowMode::Laminar {
                slider_f32(
                    ui,
                    "Độ nhiễu động",
                    &mut sim.turbulence_intensity,
                    0.0..=1.0,
                    2,
                    "",
                );
            }
            ui.checkbox(&mut sim.enable_wind_shear, "Lớp biên gió sát sàn (Shear)");
            ui.checkbox(
                &mut sim.enable_cfd_solver,
                "Giải CFD Navier–Stokes 3D (Tương tác 2 chiều thật)",
            );
        });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Trọng trường & Khí quyển");
        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Trái Đất").clicked() {
                sim.enable_gravity = true;
                sim.gravity_y = -9.81;
                sim.is_vacuum = false;
                sim.air_density = 1.225;
            }
            if ui.small_button("Mặt Trăng").clicked() {
                sim.enable_gravity = true;
                sim.gravity_y = -1.62;
                sim.is_vacuum = true;
            }
            if ui.small_button("Sao Hỏa").clicked() {
                sim.enable_gravity = true;
                sim.gravity_y = -3.72;
                sim.is_vacuum = false;
                sim.air_density = 0.02;
            }
            if ui.small_button("0g").clicked() {
                sim.enable_gravity = false;
            }
        });
        ui.add_space(4.0);
        ui.add_enabled_ui(sim.enable_gravity, |ui| {
            slider_f32(ui, "Gia tốc trọng trường g_Y", &mut sim.gravity_y, -20.0..=-0.5, 2, "m/s²");
        });
        ui.checkbox(&mut sim.is_vacuum, "Chân không (ρ = 0)");
        ui.add_enabled_ui(!sim.is_vacuum, |ui| {
            slider_f32(ui, "Nhiệt độ không khí", &mut sim.temperature_c, -30.0..=50.0, 0, "°C");
            slider_f32(ui, "Mật độ không khí ρ", &mut sim.air_density, 0.02..=5.0, 3, "kg/m³");
        });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.strong("Công tắc Lực & Mặt sàn");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt hết").clicked() {
                    sim.is_vacuum = true;
                    sim.enable_gravity = false;
                    sim.enable_drag = false;
                    sim.enable_wind = false;
                    sim.enable_magnus = false;
                    sim.enable_buoyancy = false;
                    sim.enable_friction = false;
                }
                if ui.small_button("Bật hết").clicked() {
                    sim.is_vacuum = false;
                    sim.enable_gravity = true;
                    sim.enable_drag = true;
                    sim.enable_wind = true;
                    sim.enable_magnus = true;
                    sim.enable_buoyancy = true;
                    sim.enable_friction = true;
                }
            });
        });
        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            let blue = egui::Color32::from_rgb(36, 118, 200);
            toggle_chip(ui, &mut sim.enable_gravity, "Trọng lực", blue);
            toggle_chip(ui, &mut sim.enable_drag, "Cản khí", blue);
            toggle_chip(ui, &mut sim.enable_wind, "Lực gió", blue);
            toggle_chip(ui, &mut sim.enable_magnus, "Magnus", blue);
            toggle_chip(ui, &mut sim.enable_buoyancy, "Ác-si-mét", blue);
            toggle_chip(ui, &mut sim.enable_friction, "Ma sát", blue);
        });
        ui.separator();
        slider_f32(ui, "Độ nảy mặt sàn", &mut sim.ground_restitution, 0.0..=1.0, 2, "");
        ui.add_enabled_ui(sim.enable_friction, |ui| {
            slider_f32(ui, "Ma sát mặt sàn", &mut sim.ground_friction, 0.0..=1.0, 2, "");
        });
    });
}

// =============================================================================
// LEFT SECTION 4: CÀI ĐẶT HIỂN THỊ (SETTINGS)
// =============================================================================

fn render_section_settings(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Cài đặt Hiển thị",
        "Bật/tắt đường dòng CFD, vector lực, quỹ đạo và phím tắt",
    );

    section_card().show(ui, |ui| {
        ui.colored_label(egui::Color32::from_rgb(92, 208, 255), "1. Khí động học CFD");
        ui.add_space(3.0);
        ui.checkbox(&mut sim.show_cfd_streamlines, "Đường dòng CFD (Tách dòng & Xoáy)");
        ui.checkbox(&mut sim.show_rotor_downwash, "Vòng xoáy Downwash 4 cánh Drone");
        ui.checkbox(&mut sim.show_wind_mask, "Lưới mũi tên gió toàn sân");
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("2. Lực 3D & Quỹ đạo");
        ui.add_space(3.0);
        ui.checkbox(&mut sim.show_vectors, "Vector lực & gia tốc 3D");
        ui.checkbox(&mut sim.show_force_labels, "Nhãn tên lực trong viewport 3D");
        ui.checkbox(&mut sim.show_trails, "Quỹ đạo bay thực tế");
        ui.checkbox(&mut sim.show_throw_vector, "Mũi tên Lực ném F_ném");
        ui.checkbox(&mut sim.show_no_force_line, "Đường không lực (Thẳng)");
        ui.checkbox(&mut sim.show_impacts, "Điểm chạm & phản lực sàn");
        ui.checkbox(&mut sim.show_grid, "Lưới nhấn 5m & Trục XYZ");

        ui.separator();
        ui.checkbox(&mut sim.show_custom_trajectory, "Custom Quỹ đạo (Dự báo nhiều nhịp)");
        ui.add_enabled_ui(sim.show_custom_trajectory, |ui| {
            ui.checkbox(&mut sim.custom_traj_follow_live, "Tự động theo các lực đang bật");
            slider_usize(ui, "Số nhịp nảy dự báo", &mut sim.custom_traj_max_bounces, 1..=8, "nhịp");
            if !sim.custom_traj_follow_live {
                ui.horizontal_wrapped(|ui| {
                    let gold = egui::Color32::from_rgb(172, 130, 30);
                    toggle_chip(ui, &mut sim.custom_traj_gravity, "Trọng lực", gold);
                    toggle_chip(ui, &mut sim.custom_traj_drag, "Cản khí", gold);
                    toggle_chip(ui, &mut sim.custom_traj_wind, "Lực gió", gold);
                    toggle_chip(ui, &mut sim.custom_traj_magnus, "Magnus", gold);
                    toggle_chip(ui, &mut sim.custom_traj_buoyancy, "Ác-si-mét", gold);
                    toggle_chip(ui, &mut sim.custom_traj_friction, "Ma sát", gold);
                });
            }
        });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("3. Phím tắt");
        ui.add_space(2.0);
        ui.monospace("Space / 0 / R : Chạy / Reset / Ném");
        ui.monospace("1 / 2         : Panel Trái / Phải");
        ui.monospace("F / Esc       : Camera / Bỏ chọn");
        ui.monospace("WASD / U,J    : Lái Drone / Tên lửa");
        ui.monospace("Q / E         : Xoay Yaw / Nghiêng");
    });
}

// =============================================================================
// RIGHT PANEL MODE 1: THUỘC TÍNH VẬT THỂ (INSPECTOR)
// =============================================================================

fn render_inspector_panel(ui: &mut egui::Ui, sim: &mut SimState) {
    if sim.selected_object == SelectedObject::None {
        section_card().show(ui, |ui| {
            ui.strong("Chưa chọn vật thể nào");
            ui.label(
                egui::RichText::new(
                    "Click chuột trái vào vật thể trong không gian 3D (hoặc chọn ở mục Vật thể bên trái) để chỉnh thông số và kéo Gizmo X/Y/Z.",
                )
                .size(11.5)
                .color(egui::Color32::from_rgb(148, 166, 192)),
            );
            ui.add_space(6.0);
            ui.horizontal_wrapped(|ui| {
                if sim.enable_duck && ui.button("Vịt MicroDuck").clicked() {
                    sim.selected_object = SelectedObject::MicroDuck;
                }
                if sim.enable_drone && ui.button("Drone 4 cánh").clicked() {
                    sim.selected_object = SelectedObject::Drone;
                }
                if sim.enable_rocket && ui.button("Tên lửa").clicked() {
                    sim.selected_object = SelectedObject::Rocket;
                }
                if sim.enable_wheel && ui.button("Bánh xe").clicked() {
                    sim.selected_object = SelectedObject::Wheel;
                }
                if sim.enable_rubber && ui.button("Bóng Cao su").clicked() {
                    sim.selected_object = SelectedObject::RubberBall;
                }
                if sim.enable_glass && ui.button("Bóng Thủy tinh").clicked() {
                    sim.selected_object = SelectedObject::GlassBall;
                }
            });
        });
        return;
    }

    // Tọa độ X/Y/Z chia 3 cột đều — không bao giờ tràn ngang
    if let Some(mut pos) = sim.selected_object_position() {
        section_card().show(ui, |ui| {
            ui.label(
                egui::RichText::new("Tọa độ 3D (Gizmo X / Y / Z)")
                    .strong()
                    .size(11.5),
            );
            ui.add_space(3.0);
            let mut changed = false;
            ui.columns(3, |cols| {
                cols[0].horizontal(|ui| {
                    ui.colored_label(egui::Color32::from_rgb(248, 86, 86), "X");
                    changed |= ui
                        .add(
                            egui::DragValue::new(&mut pos.x)
                                .speed(0.05)
                                .max_decimals(2)
                                .suffix("m"),
                        )
                        .changed();
                });
                cols[1].horizontal(|ui| {
                    ui.colored_label(egui::Color32::from_rgb(70, 232, 120), "Y");
                    changed |= ui
                        .add(
                            egui::DragValue::new(&mut pos.y)
                                .speed(0.05)
                                .max_decimals(2)
                                .suffix("m"),
                        )
                        .changed();
                });
                cols[2].horizontal(|ui| {
                    ui.colored_label(egui::Color32::from_rgb(82, 162, 255), "Z");
                    changed |= ui
                        .add(
                            egui::DragValue::new(&mut pos.z)
                                .speed(0.05)
                                .max_decimals(2)
                                .suffix("m"),
                        )
                        .changed();
                });
            });
            if changed {
                sim.set_selected_object_position(pos);
            }
        });
        ui.add_space(6.0);
    }

    match sim.selected_object {
        SelectedObject::Drone => render_drone_inspector(ui, sim),
        SelectedObject::Rocket => render_rocket_inspector(ui, sim),
        SelectedObject::MicroDuck => render_duck_inspector(ui, sim),
        SelectedObject::Wheel => render_wheel_inspector(ui, sim),
        SelectedObject::RubberBall => render_ball_inspector(ui, sim, false),
        SelectedObject::GlassBall => render_ball_inspector(ui, sim, true),
        SelectedObject::SoftBody => render_soft_inspector(ui, sim),
        SelectedObject::SandboxBlock(h) => render_sandbox_block_inspector(ui, sim, h),
        SelectedObject::None => {}
    }
}

fn render_drone_inspector(ui: &mut egui::Ui, sim: &mut SimState) {
    section_card().show(ui, |ui| {
        let dr = &sim.world.drone;
        let rho = sim.world.env.air_density_at(
            dr.handle
                .and_then(|h| sim.world.bodies.get(h))
                .map(|rb| rb.translation().y)
                .unwrap_or(0.0),
        );
        let g_mag = (-sim.world.env.effective_gravity().y).max(0.01);
        let twr = dr.max_twr(rho, g_mag);

        ui.horizontal(|ui| {
            ui.colored_label(
                egui::Color32::from_rgb(76, 224, 252),
                "Drone 4 cánh chữ X (6-DOF)",
            );
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    sim.enable_drone = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });

        let twr_col = if twr >= 1.5 {
            egui::Color32::from_rgb(70, 218, 132)
        } else if twr >= 1.0 {
            egui::Color32::from_rgb(245, 198, 65)
        } else {
            egui::Color32::from_rgb(245, 85, 85)
        };
        ui.colored_label(
            twr_col,
            format!(
                "TWR = {:.2} {} | P = {:.0} W",
                twr,
                if twr >= 1.0 { "(Bay tốt)" } else { "(Thiếu khí!)" },
                dr.power_watts
            ),
        );

        let bat_col = if dr.battery_fraction() < 0.2 {
            egui::Color32::from_rgb(228, 66, 66)
        } else {
            egui::Color32::from_rgb(44, 186, 128)
        };
        draw_progress_bar(
            ui,
            dr.battery_fraction(),
            bat_col,
            &format!(
                "Pin LiPo {:.1}/{:.0}Wh ({:.0}%)",
                dr.battery_wh,
                dr.initial_battery_wh,
                dr.battery_fraction() * 100.0
            ),
        );

        ui.monospace(format!(
            "Roll {:+.1}° | Pitch {:+.1}° | Yaw {:+.1}°",
            dr.roll_deg, dr.pitch_deg, dr.yaw_deg
        ));
        ui.monospace(format!(
            "Hiệu ứng đất x{:.2} | Downwash {:.1}m/s",
            dr.ground_effect_factor, dr.induced_downwash_speed
        ));
        ui.monospace(format!(
            "Cản khí {:.2}N | Góc tấn AoA {:.1}°",
            dr.current_drag_vec.norm(),
            dr.aoa_deg
        ));

        ui.add_space(4.0);
        ui.strong("4 Động cơ (M1–M4)");
        let tags = ["M1 CCW", "M2 CCW", "M3 CW ", "M4 CW "];
        for i in 0..4 {
            let frac = (dr.motor_omega[i] / dr.max_omega.max(1.0)).clamp(0.0, 1.0);
            let col = if dr.failed_motor == Some(i) {
                egui::Color32::from_rgb(205, 52, 52)
            } else {
                egui::Color32::from_rgb(38, 152, 214)
            };
            draw_progress_bar(
                ui,
                frac,
                col,
                &format!(
                    "{} · {:4.0} RPM · {:4.1} N",
                    tags[i], dr.motor_rpm[i], dr.motor_thrust_n[i]
                ),
            );
        }
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Điều khiển bay (Cascaded PID)");
        ui.add_space(3.0);
        ui.checkbox(&mut sim.drone_pos_hold, "PID giữ vị trí ngang (X, Z)");
        ui.checkbox(&mut sim.drone_alt_hold, "PID giữ độ cao (Y)");
        ui.checkbox(&mut sim.drone_ground_effect, "Hiệu ứng mặt đất (Ground Effect)");
        ui.separator();
        ui.checkbox(
            &mut sim.enable_noisy_sensors,
            "Cảm biến thật (IMU + Baro + GPS 12.5Hz)",
        );
        ui.add_enabled_ui(sim.enable_noisy_sensors, |ui| {
            slider_f32(ui, "Mức nhiễu cảm biến", &mut sim.sensor_noise_scale, 0.0..=3.0, 2, "x");
            ui.monospace(format!(
                "Sai số bộ lọc: Pos {:.3}m | Góc {:.2}°",
                sim.world.drone.sensors.pos_error_m, sim.world.drone.sensors.tilt_error_deg
            ));
        });

        ui.add_space(4.0);
        slider_f32(ui, "Mục tiêu X", &mut sim.drone_target_x, -6.0..=8.0, 2, "m");
        slider_f32(ui, "Mục tiêu Y", &mut sim.drone_target_y, 0.25..=9.0, 2, "m");
        slider_f32(ui, "Mục tiêu Z", &mut sim.drone_target_z, -5.0..=5.0, 2, "m");
        slider_f32(ui, "Hướng Yaw", &mut sim.drone_target_yaw_deg, -180.0..=180.0, 0, "°");
        slider_f32(ui, "Khối lượng Drone", &mut sim.drone_mass, 0.8..=8.0, 2, "kg");

        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Treo 2.5m").clicked() {
                sim.drone_alt_hold = true;
                sim.drone_target_y = 2.5;
            }
            if ui.small_button("Hiệu ứng đất (0.28m)").clicked() {
                sim.drone_alt_hold = true;
                sim.drone_target_y = 0.28;
            }
            if ui.small_button("Sạc pin").clicked() {
                sim.world.drone.battery_wh = sim.world.drone.initial_battery_wh;
            }
        });

        ui.separator();
        ui.label(
            egui::RichText::new("Thử nghiệm ngắt hỏng động cơ:")
                .size(11.0)
                .color(egui::Color32::from_rgb(168, 182, 204)),
        );
        ui.horizontal_wrapped(|ui| {
            let red = egui::Color32::from_rgb(190, 48, 48);
            if pill_btn(
                ui,
                sim.drone_failed_motor.is_none(),
                "4 OK",
                egui::Color32::from_rgb(30, 146, 94),
            ) {
                sim.drone_failed_motor = None;
            }
            for i in 0..4 {
                if pill_btn(
                    ui,
                    sim.drone_failed_motor == Some(i),
                    &format!("M{}", i + 1),
                    red,
                ) {
                    sim.drone_failed_motor = Some(i);
                }
            }
        });
    });
}

fn render_rocket_inspector(ui: &mut egui::Ui, sim: &mut SimState) {
    section_card().show(ui, |ui| {
        let rk = &sim.world.rocket;
        let g_mag = (-sim.world.env.effective_gravity().y).max(0.01);
        let twr = rk.max_twr(g_mag);
        let twr_col = if twr >= 1.15 {
            egui::Color32::from_rgb(70, 218, 132)
        } else if twr >= 1.0 {
            egui::Color32::from_rgb(245, 198, 65)
        } else {
            egui::Color32::from_rgb(245, 85, 85)
        };
        ui.horizontal(|ui| {
            ui.colored_label(
                twr_col,
                format!("TWR = {:.2} | ΔV = {:.0} m/s", twr, rk.delta_v_remaining()),
            );
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    sim.enable_rocket = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });

        let fuel_col = if rk.fuel_fraction() < 0.2 {
            egui::Color32::from_rgb(228, 66, 66)
        } else {
            egui::Color32::from_rgb(245, 162, 42)
        };
        draw_progress_bar(
            ui,
            rk.fuel_fraction(),
            fuel_col,
            &format!(
                "Nhiên liệu {:.2}/{:.1}kg ({:.0}%)",
                rk.fuel_mass,
                rk.initial_fuel_mass,
                rk.fuel_fraction() * 100.0
            ),
        );

        ui.monospace(format!(
            "Nghiêng {:.1}° | AoA {:.1}° | Nâng {:.1}N",
            rk.tilt_deg,
            rk.aoa_deg,
            rk.current_lift_vec.norm()
        ));

        ui.separator();
        ui.checkbox(&mut sim.rocket_attitude_pid, "PID giữ thăng bằng (RCS)");
        ui.checkbox(&mut sim.rocket_altitude_hold, "PID giữ độ cao Y");
        ui.checkbox(&mut sim.rocket_position_hold_x, "PID giữ vị trí X (2 tên lửa bên)");
        ui.checkbox(
            &mut sim.enable_noisy_sensors,
            "Cảm biến thật (IMU + Baro + GPS có nhiễu)",
        );
        ui.add_enabled_ui(sim.enable_noisy_sensors, |ui| {
            slider_f32(ui, "Mức nhiễu cảm biến", &mut sim.sensor_noise_scale, 0.0..=3.0, 2, "x");
            ui.monospace(format!(
                "Sai số bộ lọc: Pos {:.3}m | Góc {:.2}°",
                sim.world.rocket.sensors.pos_error_m, sim.world.rocket.sensors.tilt_error_deg
            ));
        });
        ui.add_space(4.0);

        if sim.rocket_altitude_hold {
            slider_f32(ui, "Mục tiêu độ cao Y", &mut sim.rocket_target_alt, 0.6..=12.0, 2, "m");
        } else {
            slider_f32(ui, "Ga tên lửa dưới", &mut sim.rocket_manual_main, 0.0..=1.0, 2, "");
        }

        if sim.rocket_position_hold_x {
            slider_f32(ui, "Mục tiêu vị trí X", &mut sim.rocket_target_x, -8.0..=10.0, 2, "m");
        } else {
            slider_f32(ui, "Ga tên lửa ngang", &mut sim.rocket_manual_side, -1.0..=1.0, 2, "");
        }

        let mut ui_side_hold = 0.0_f32;
        ui.columns(2, |cols| {
            let left_btn = cols[0].add_sized(
                [cols[0].available_width(), 26.0],
                egui::Button::new("<< Đốt phải").fill(egui::Color32::from_rgb(34, 120, 184)),
            );
            if left_btn.is_pointer_button_down_on() {
                ui_side_hold = -1.0;
            }
            let right_btn = cols[1].add_sized(
                [cols[1].available_width(), 26.0],
                egui::Button::new("Đốt trái >>").fill(egui::Color32::from_rgb(34, 120, 184)),
            );
            if right_btn.is_pointer_button_down_on() {
                ui_side_hold = 1.0;
            }
        });
        sim.world.rocket.ui_side_hold_input = ui_side_hold;

        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("X = 5m").clicked() {
                sim.rocket_position_hold_x = true;
                sim.rocket_target_x = 5.0;
            }
            if ui.small_button("X = 0m").clicked() {
                sim.rocket_position_hold_x = true;
                sim.rocket_target_x = 0.0;
            }
            if ui.small_button("Hạ cánh").clicked() {
                sim.rocket_altitude_hold = true;
                sim.rocket_target_alt = 0.6;
            }
            if ui.small_button("Nạp xăng").clicked() {
                sim.world.rocket.fuel_mass = sim.rocket_fuel_mass;
                sim.world.rocket.initial_fuel_mass = sim.rocket_fuel_mass.max(0.01);
                sim.world.rocket.fuel_empty = false;
            }
        });

        ui.add_space(4.0);
        egui::CollapsingHeader::new("Động cơ & Nhiên liệu")
            .default_open(false)
            .show(ui, |ui| {
                slider_f32(ui, "Khối lượng khô", &mut sim.rocket_dry_mass, 1.0..=50.0, 1, "kg");
                slider_f32(ui, "Nhiên liệu ban đầu", &mut sim.rocket_fuel_mass, 0.5..=40.0, 1, "kg");
                slider_f32(ui, "Xung lượng riêng Isp", &mut sim.rocket_isp, 25.0..=450.0, 0, "s");
                slider_f32(ui, "Lực dưới tối đa", &mut sim.rocket_main_thrust, 0.0..=800.0, 0, "N");
                slider_f32(ui, "Lực ngang tối đa", &mut sim.rocket_side_thrust, 0.0..=400.0, 0, "N");
                slider_f32(ui, "Lệch tâm ngang", &mut sim.rocket_side_lever_y, -0.40..=0.40, 2, "m");
            });
    });
}

fn render_duck_inspector(ui: &mut egui::Ui, sim: &mut SimState) {
    use crate::physics::robotics::duck_rocket::{DuckControlMode, DUCK_NUM_JOINTS};

    section_card().show(ui, |ui| {
        let dk = &sim.world.duck;
        let g_mag = (-sim.world.env.effective_gravity().y).max(0.01);
        let twr = dk.max_vertical_twr(g_mag);
        let twr_col = if twr >= 1.4 {
            egui::Color32::from_rgb(70, 218, 132)
        } else if twr >= 1.0 {
            egui::Color32::from_rgb(245, 198, 65)
        } else {
            egui::Color32::from_rgb(245, 85, 85)
        };

        ui.horizontal(|ui| {
            ui.colored_label(
                egui::Color32::from_rgb(255, 178, 66),
                "MicroDuck CAD 1:1 (14 Khớp + 4 Tên lửa)",
            );
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    sim.enable_duck = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });

        ui.colored_label(
            twr_col,
            format!(
                "TWR={:.2} | m={:.3}kg | ΔV={:.0}m/s | RMS={:.1}°",
                twr,
                dk.total_mass(),
                dk.delta_v_remaining(),
                dk.joint_rms_error_deg
            ),
        );

        let fuel_col = if dk.fuel_fraction() < 0.2 {
            egui::Color32::from_rgb(228, 66, 66)
        } else {
            egui::Color32::from_rgb(245, 162, 42)
        };
        draw_progress_bar(
            ui,
            dk.fuel_fraction(),
            fuel_col,
            &format!(
                "Nhiên liệu {:.3}/{:.3} kg ({:.0}%)",
                dk.fuel_mass,
                dk.initial_fuel_mass,
                dk.fuel_fraction() * 100.0
            ),
        );

        ui.monospace(format!(
            "Roll {:+.1}° | Pitch {:+.1}° | Yaw {:+.1}° | Cao {:.2} m",
            dk.roll_deg,
            dk.pitch_deg,
            dk.yaw_deg,
            dk.handle
                .and_then(|h| sim.world.bodies.get(h))
                .map(|rb| rb.translation().y)
                .unwrap_or(0.0)
        ));
        ui.monospace(format!(
            "Chân: L[{}] R[{}] | Bẻ chân: P {:+.1}° R {:+.1}° | Σ|τ| {:.2} N·m",
            if dk.left_foot_in_contact { "CHẠM" } else { "BAY" },
            if dk.right_foot_in_contact { "CHẠM" } else { "BAY" },
            dk.flight_leg_pitch_cmd_rad.to_degrees(),
            dk.flight_leg_roll_cmd_rad.to_degrees(),
            dk.total_joint_torque_nm,
        ));

        ui.add_space(4.0);
        ui.strong("4 Tên lửa (2 Chân xoay theo khớp + 2 Lưng)");
        let labels = ["Chân Trái", "Chân Phải", "Lưng Trái", "Lưng Phải"];
        let max_arr = dk.thruster_max_thrusts();
        for i in 0..4 {
            let frac = if max_arr[i] > 1e-4 {
                (dk.thruster_thrust_n[i] / max_arr[i]).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let col = if dk.failed_thruster == Some(i) {
                egui::Color32::from_rgb(205, 52, 52)
            } else if i < 2 {
                egui::Color32::from_rgb(38, 178, 224)
            } else {
                egui::Color32::from_rgb(242, 132, 38)
            };
            draw_progress_bar(
                ui,
                frac,
                col,
                &format!(
                    "{} · {:4.1}/{:4.1} N ({:.0}%)",
                    labels[i],
                    dk.thruster_thrust_n[i],
                    max_arr[i],
                    frac * 100.0
                ),
            );
        }
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Chế độ hoạt động (WASD + U/J + Q/E)");
        ui.add_space(3.0);
        let accent = egui::Color32::from_rgb(42, 132, 232);
        ui.horizontal_wrapped(|ui| {
            for mode in DuckControlMode::ALL {
                if pill_btn(ui, sim.duck_mode == mode, mode.label(), accent) {
                    sim.duck_mode = mode;
                }
            }
        });

        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Zoom sát 1:1").clicked() {
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            if ui.small_button("Cất cánh 1.2m").clicked() {
                sim.duck_mode = DuckControlMode::JetpackFlight;
                sim.duck_manual_boot = 0.0;
                sim.duck_manual_back = 0.0;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.target_y_m = 1.2;
            }
            if ui.small_button("Hạ cánh đứng").clicked() {
                sim.duck_mode = DuckControlMode::BalanceStand;
                sim.duck_manual_boot = 0.0;
                sim.duck_manual_back = 0.0;
            }
            if ui.small_button("Nạp xăng").clicked() {
                sim.world.duck.fuel_mass = sim.duck_cfg.fuel_mass_kg;
                sim.world.duck.initial_fuel_mass = sim.duck_cfg.fuel_mass_kg.max(0.001);
                sim.world.duck.fuel_empty = false;
            }
            if ui.small_button("Reset tích phân I").clicked() {
                sim.world.duck.reset_pid_integrals();
            }
        });

        ui.add_space(3.0);
        if sim.duck_mode == DuckControlMode::JetpackFlight {
            ui.separator();
            ui.strong("Bộ điều khiển bay RC (Giữ nút chuột hoặc WASD / U-J / Q-E)");
            ui.add_space(3.0);

            // Reset lenh UI moi frame; giu nut chuot de lai lien tuc
            sim.duck_ui_cmd_fwd = 0.0;
            sim.duck_ui_cmd_right = 0.0;
            sim.duck_ui_cmd_turn = 0.0;
            sim.duck_ui_cmd_alt = 0.0;

            let hold_btn = |ui: &mut egui::Ui, label: &str, active: bool| -> bool {
                let fill = if active {
                    egui::Color32::from_rgb(38, 138, 232)
                } else {
                    egui::Color32::from_rgb(30, 38, 52)
                };
                let resp = ui.add_sized(
                    [ui.available_width(), 26.0],
                    egui::Button::new(label).fill(fill),
                );
                resp.is_pointer_button_down_on()
            };

            let dk_live_fwd = sim.world.duck.cmd_forward;
            let dk_live_right = sim.world.duck.cmd_right;
            let dk_live_turn = sim.world.duck.cmd_turn;
            let dk_live_alt = sim.world.duck.cmd_alt;

            ui.columns(3, |cols| {
                if hold_btn(&mut cols[0], "Q Xoay Trái", dk_live_turn > 0.1) {
                    sim.duck_ui_cmd_turn = 1.0;
                }
                if hold_btn(&mut cols[1], "W Bay Tiến", dk_live_fwd > 0.1) {
                    sim.duck_ui_cmd_fwd = 1.0;
                }
                if hold_btn(&mut cols[2], "E Xoay Phải", dk_live_turn < -0.1) {
                    sim.duck_ui_cmd_turn = -1.0;
                }
            });
            ui.add_space(2.0);
            ui.columns(3, |cols| {
                if hold_btn(&mut cols[0], "A Bay Trái", dk_live_right < -0.1) {
                    sim.duck_ui_cmd_right = -1.0;
                }
                if cols[1]
                    .add_sized(
                        [cols[1].available_width(), 26.0],
                        egui::Button::new("Giữ chỗ").fill(egui::Color32::from_rgb(28, 118, 82)),
                    )
                    .clicked()
                {
                    if let Some(dh) = sim.world.duck.handle {
                        if let Some(rb) = sim.world.bodies.get(dh) {
                            let p = rb.translation();
                            sim.duck_cfg.target_x_m = p.x;
                            sim.duck_cfg.target_y_m = p.y.max(0.4);
                            sim.duck_cfg.target_z_m = p.z;
                            sim.duck_cfg.enable_altitude_hold = true;
                            sim.duck_cfg.enable_position_hold = true;
                        }
                    }
                }
                if hold_btn(&mut cols[2], "D Bay Phải", dk_live_right > 0.1) {
                    sim.duck_ui_cmd_right = 1.0;
                }
            });
            ui.add_space(2.0);
            ui.columns(3, |cols| {
                if hold_btn(&mut cols[0], "J Hạ xuống", dk_live_alt < -0.1) {
                    sim.duck_ui_cmd_alt = -1.0;
                }
                if hold_btn(&mut cols[1], "S Bay Lùi", dk_live_fwd < -0.1) {
                    sim.duck_ui_cmd_fwd = -1.0;
                }
                if hold_btn(&mut cols[2], "U Bay lên", dk_live_alt > 0.1) {
                    sim.duck_ui_cmd_alt = 1.0;
                }
            });

            ui.add_space(3.0);
            slider_f32(ui, "Tốc độ lái RC", &mut sim.duck_cfg.pilot_speed_mps, 0.5..=6.0, 1, "m/s");

            ui.horizontal_wrapped(|ui| {
                ui.label(
                    egui::RichText::new("Thử gió nhanh:")
                        .size(10.5)
                        .color(egui::Color32::from_rgb(154, 178, 206)),
                );
                if ui.small_button("Tắt gió").clicked() {
                    sim.enable_wind = true;
                    sim.wind_speed = 0.0;
                }
                if ui.small_button("Gió ngang +Z 18").clicked() {
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 18.0;
                    sim.wind_azimuth_deg = 90.0;
                }
                if ui.small_button("Gió ngang -Z 18").clicked() {
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 18.0;
                    sim.wind_azimuth_deg = 270.0;
                }
                if ui.small_button("Gió ngược 18").clicked() {
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 18.0;
                    sim.wind_azimuth_deg = 180.0;
                }
            });

            ui.separator();
            ui.checkbox(&mut sim.duck_cfg.enable_attitude_pid, "PID cân bằng & bẻ khớp chân lái lực đẩy");
            ui.checkbox(&mut sim.duck_cfg.enable_altitude_hold, "PID giữ độ cao Y");
            ui.checkbox(&mut sim.duck_cfg.enable_position_hold, "PID giữ vị trí X, Z");
            ui.checkbox(&mut sim.duck_cfg.boot_enabled, "Bật 2 tên lửa chân (gắn trên bàn chân)");
            ui.checkbox(&mut sim.duck_cfg.back_enabled, "Bật 2 tên lửa lưng (Back Jetpack)");

            ui.add_space(3.0);
            slider_f32(ui, "Mục tiêu X", &mut sim.duck_cfg.target_x_m, -8.0..=10.0, 2, "m");
            slider_f32(ui, "Mục tiêu độ cao Y", &mut sim.duck_cfg.target_y_m, 0.16..=10.0, 2, "m");
            slider_f32(ui, "Mục tiêu Z", &mut sim.duck_cfg.target_z_m, -8.0..=8.0, 2, "m");
            slider_f32(ui, "Hướng Yaw", &mut sim.duck_cfg.target_yaw_deg, -180.0..=180.0, 0, "°");
            slider_f32(ui, "Ga thủ công chân", &mut sim.duck_manual_boot, 0.0..=1.0, 2, "");
            slider_f32(ui, "Ga thủ công lưng", &mut sim.duck_manual_back, 0.0..=1.0, 2, "");

            ui.separator();
            ui.label(
                egui::RichText::new("Thử nghiệm ngắt hỏng 1 ống tên lửa:")
                    .size(11.0)
                    .color(egui::Color32::from_rgb(168, 182, 204)),
            );
            ui.horizontal_wrapped(|ui| {
                let red = egui::Color32::from_rgb(190, 48, 48);
                if pill_btn(
                    ui,
                    sim.duck_failed_thruster.is_none(),
                    "4 OK",
                    egui::Color32::from_rgb(30, 146, 94),
                ) {
                    sim.duck_failed_thruster = None;
                }
                let tags = ["Chân L", "Chân R", "Lưng L", "Lưng R"];
                for (i, tag) in tags.iter().enumerate() {
                    if pill_btn(ui, sim.duck_failed_thruster == Some(i), tag, red) {
                        sim.duck_failed_thruster = Some(i);
                    }
                }
            });
        } else {
            ui.checkbox(
                &mut sim.duck_cfg.enable_balance_pid,
                "Bật cân bằng thân bằng IMU (Roll / Pitch PID)",
            );
            slider_f32(ui, "Ga thủ công chân (thử phản lực)", &mut sim.duck_manual_boot, 0.0..=1.0, 2, "");
            slider_f32(ui, "Ga thủ công lưng (thử phản lực)", &mut sim.duck_manual_back, 0.0..=1.0, 2, "");
            if sim.duck_mode != DuckControlMode::ManualJoints {
                slider_f32(ui, "Độ chùng gối đứng", &mut sim.duck_cfg.stand_crouch_rad, 0.0..=0.78, 2, "rad");
                if sim.duck_mode == DuckControlMode::BipedalWalk {
                    slider_f32(ui, "Tần số bước đi", &mut sim.duck_cfg.walk_freq_hz, 0.4..=3.0, 2, "Hz");
                    slider_f32(ui, "Sải chân (Hip Pitch)", &mut sim.duck_cfg.walk_stride_rad, 0.0..=0.55, 2, "rad");
                    slider_f32(ui, "Đổi trọng tâm (Hip Roll)", &mut sim.duck_cfg.walk_roll_rad, 0.0..=0.25, 2, "rad");
                    slider_f32(ui, "Nhấc gối (Knee Lift)", &mut sim.duck_cfg.walk_lift_rad, 0.0..=0.65, 2, "rad");
                }
                if sim.duck_mode != DuckControlMode::HeadLook {
                    slider_f32(ui, "Đầu Yaw", &mut sim.duck_head_yaw_deg, -120.0..=120.0, 0, "°");
                    slider_f32(ui, "Đầu Pitch", &mut sim.duck_head_pitch_deg, -45.0..=45.0, 0, "°");
                    slider_f32(ui, "Đầu Roll", &mut sim.duck_head_roll_deg, -25.0..=25.0, 0, "°");
                }
            }
        }
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        egui::CollapsingHeader::new("Tinh chỉnh PID Bay & PID 14 Khớp")
            .default_open(false)
            .show(ui, |ui| {
                ui.strong("PID Bay (Độ cao / Vị trí / Thái độ)");
                slider_f32(ui, "Kp độ cao Y", &mut sim.duck_cfg.kp_alt, 0.0..=15.0, 2, "");
                slider_f32(ui, "Ki độ cao Y", &mut sim.duck_cfg.ki_alt, 0.0..=6.0, 2, "");
                slider_f32(ui, "Kd độ cao Y", &mut sim.duck_cfg.kd_alt, 0.0..=10.0, 2, "");
                slider_f32(ui, "Kp vị trí X/Z", &mut sim.duck_cfg.kp_pos, 0.0..=10.0, 2, "");
                slider_f32(ui, "Kd vị trí X/Z", &mut sim.duck_cfg.kd_pos, 0.0..=8.0, 2, "");
                slider_f32(ui, "Kp góc Roll/Pitch", &mut sim.duck_cfg.kp_att, 0.0..=6.0, 2, "");
                slider_f32(ui, "Kd góc Roll/Pitch", &mut sim.duck_cfg.kd_att, 0.0..=2.0, 2, "");
                slider_f32(ui, "Kp Yaw", &mut sim.duck_cfg.kp_yaw, 0.0..=5.0, 2, "");
                slider_f32(ui, "Kd Yaw", &mut sim.duck_cfg.kd_yaw, 0.0..=2.0, 2, "");

                ui.separator();
                ui.strong("PID 14 Khớp Servo (Dynamixel XL330)");
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("XL330 Zin").clicked() {
                        sim.duck_cfg.joint_kp_leg = 0.55;
                        sim.duck_cfg.joint_ki_leg = 0.35;
                        sim.duck_cfg.joint_kd_leg = 0.05;
                        sim.duck_cfg.max_joint_torque_nm = 0.96;
                    }
                    if ui.small_button("Đứng & Bay chuẩn").clicked() {
                        sim.duck_cfg.joint_kp_leg = 2.6;
                        sim.duck_cfg.joint_ki_leg = 1.4;
                        sim.duck_cfg.joint_kd_leg = 0.14;
                        sim.duck_cfg.max_joint_torque_nm = 0.96;
                    }
                    if ui.small_button("Cứng nhanh").clicked() {
                        sim.duck_cfg.joint_kp_leg = 5.5;
                        sim.duck_cfg.joint_ki_leg = 2.2;
                        sim.duck_cfg.joint_kd_leg = 0.22;
                        sim.duck_cfg.max_joint_torque_nm = 1.80;
                    }
                });
                slider_f32(ui, "Kp khớp chân", &mut sim.duck_cfg.joint_kp_leg, 0.1..=12.0, 2, "N·m/r");
                slider_f32(ui, "Ki khớp chân", &mut sim.duck_cfg.joint_ki_leg, 0.0..=8.0, 2, "");
                slider_f32(ui, "Kd khớp chân", &mut sim.duck_cfg.joint_kd_leg, 0.0..=0.8, 3, "");
                slider_f32(ui, "Kp cổ / đầu", &mut sim.duck_cfg.joint_kp_head, 0.1..=8.0, 2, "N·m/r");
                slider_f32(ui, "Ki cổ / đầu", &mut sim.duck_cfg.joint_ki_head, 0.0..=5.0, 2, "");
                slider_f32(ui, "Kd cổ / đầu", &mut sim.duck_cfg.joint_kd_head, 0.0..=0.5, 3, "");
                slider_f32(ui, "Mô-men tối đa servo", &mut sim.duck_cfg.max_joint_torque_nm, 0.2..=4.0, 2, "N·m");
            });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        let is_manual = sim.duck_mode == DuckControlMode::ManualJoints;
        egui::CollapsingHeader::new(if is_manual {
            "Điều khiển trực tiếp 14 khớp (Thủ công)"
        } else {
            "Telemetry 14 khớp (Góc / Mô-men PID / Ngắt lỗi)"
        })
        .default_open(is_manual)
        .show(ui, |ui| {
            let max_t = (sim.duck_cfg.max_joint_torque_nm
                * sim.duck_cfg.scale.max(0.25)
                * sim.duck_cfg.scale.max(0.25))
            .max(0.05);
            let joint_snapshot: Vec<(String, f32, f32, f32, f32, f32, bool, bool)> = sim
                .world
                .duck
                .joints
                .iter()
                .map(|j| {
                    (
                        j.label_vi.clone(),
                        j.angle_rad.to_degrees(),
                        j.target_rad.to_degrees(),
                        j.torque_cmd_nm,
                        j.range_min_rad.to_degrees(),
                        j.range_max_rad.to_degrees(),
                        j.torque_saturated,
                        j.disabled,
                    )
                })
                .collect();

            for (idx, (label, q_deg, ref_deg, tau_nm, min_deg, max_deg, sat, dis)) in
                joint_snapshot.into_iter().enumerate()
            {
                ui.horizontal(|ui| {
                    let fault_col = if dis {
                        egui::Color32::from_rgb(205, 52, 52)
                    } else {
                        egui::Color32::from_rgb(38, 128, 92)
                    };
                    if pill_btn(ui, dis, if dis { "Tắt" } else { "OK" }, fault_col) {
                        sim.duck_failed_joint = if dis { None } else { Some(idx) };
                    }
                    ui.label(
                        egui::RichText::new(&label)
                            .size(11.0)
                            .strong()
                            .color(egui::Color32::from_rgb(218, 228, 240)),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.monospace(format!("{:+5.1}°/{:+5.1}°", q_deg, ref_deg));
                    });
                });

                let frac = (tau_nm.abs() / max_t).clamp(0.0, 1.0);
                let bar_col = if dis {
                    egui::Color32::from_rgb(160, 48, 48)
                } else if sat {
                    egui::Color32::from_rgb(242, 132, 38)
                } else {
                    egui::Color32::from_rgb(48, 186, 228)
                };
                draw_progress_bar(
                    ui,
                    frac,
                    bar_col,
                    &format!("τ = {:+.3} / {:.2} N·m", tau_nm, max_t),
                );

                if is_manual && idx < DUCK_NUM_JOINTS {
                    slider_f32(
                        ui,
                        "Góc đặt",
                        &mut sim.duck_manual_targets_deg[idx],
                        min_deg..=max_deg,
                        1,
                        "°",
                    );
                }
                ui.add_space(2.0);
            }
        });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Hồ sơ character_microduck/config.toml");
        ui.label(
            egui::RichText::new(&sim.duck_status_msg)
                .size(10.5)
                .color(egui::Color32::from_rgb(154, 178, 206)),
        );
        ui.add_space(3.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 24.0],
                    egui::Button::new("Nạp lại config.toml"),
                )
                .clicked()
            {
                sim.reload_duck_config();
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 24.0],
                    egui::Button::new("Lưu config.toml"),
                )
                .clicked()
            {
                sim.save_duck_config();
            }
        });

        ui.add_space(4.0);
        egui::CollapsingHeader::new("Setup 4 Tên lửa, Góc gắn & Nhiên liệu")
            .default_open(true)
            .show(ui, |ui| {
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("Chuẩn 72/28").clicked() {
                        sim.duck_cfg.boot_enabled = true;
                        sim.duck_cfg.back_enabled = true;
                        sim.duck_cfg.back_fixed_throttle_mode = false;
                        sim.duck_cfg.boot_thrust_share = 0.72;
                        sim.duck_cfg.boot_max_thrust_each_n = 8.5;
                        sim.duck_cfg.back_max_thrust_each_n = 7.5;
                        sim.duck_cfg.back_tilt_deg = 16.0;
                    }
                    if ui.small_button("Chỉ 2 Chân").clicked() {
                        sim.duck_cfg.boot_enabled = true;
                        sim.duck_cfg.back_enabled = false;
                        sim.duck_cfg.back_fixed_throttle_mode = false;
                        sim.duck_cfg.boot_thrust_share = 1.0;
                        sim.duck_cfg.boot_max_thrust_each_n = 11.0;
                    }
                    if ui.small_button("Lưng cố định + Chân PID").clicked() {
                        sim.duck_cfg.boot_enabled = true;
                        sim.duck_cfg.back_enabled = true;
                        sim.duck_cfg.back_fixed_throttle_mode = true;
                        sim.duck_manual_back = 0.22;
                    }
                    if ui.small_button("Siêu mạnh 2x").clicked() {
                        sim.duck_cfg.boot_enabled = true;
                        sim.duck_cfg.back_enabled = true;
                        sim.duck_cfg.back_fixed_throttle_mode = false;
                        sim.duck_cfg.boot_max_thrust_each_n = 18.0;
                        sim.duck_cfg.back_max_thrust_each_n = 15.0;
                    }
                });

                ui.add_space(3.0);
                ui.checkbox(
                    &mut sim.duck_cfg.back_fixed_throttle_mode,
                    "Khóa ga ống lưng cố định (chỉ 2 chân + 10 khớp PID)",
                );
                if !sim.duck_cfg.back_fixed_throttle_mode {
                    let mut pct = sim.duck_cfg.boot_thrust_share * 100.0;
                    slider_f32(ui, "Tỷ lệ lực Chân / Tổng", &mut pct, 20.0..=100.0, 0, "%");
                    sim.duck_cfg.boot_thrust_share = (pct / 100.0).clamp(0.20, 1.0);
                }
                ui.separator();
                slider_f32(ui, "Lực mỗi ống chân", &mut sim.duck_cfg.boot_max_thrust_each_n, 0.0..=40.0, 1, "N");
                slider_f32(ui, "Góc gắn ống chân", &mut sim.duck_cfg.boot_tilt_deg, -35.0..=35.0, 1, "°");
                slider_f32(ui, "Vị trí ống chân X", &mut sim.duck_cfg.boot_offset_x_m, -0.08..=0.08, 3, "m");
                slider_f32(ui, "Vị trí ống chân Y", &mut sim.duck_cfg.boot_offset_y_m, -0.06..=0.06, 3, "m");
                slider_f32(ui, "Độ rộng ống chân Z", &mut sim.duck_cfg.boot_outward_z_m, 0.005..=0.08, 3, "m");
                ui.separator();
                slider_f32(ui, "Lực mỗi ống lưng", &mut sim.duck_cfg.back_max_thrust_each_n, 0.0..=40.0, 1, "N");
                slider_f32(ui, "Góc nghiêng ống lưng", &mut sim.duck_cfg.back_tilt_deg, -20.0..=85.0, 1, "°");
                slider_f32(ui, "Vị trí ống lưng X", &mut sim.duck_cfg.back_offset_x_m, -0.14..=0.04, 3, "m");
                slider_f32(ui, "Vị trí ống lưng Y", &mut sim.duck_cfg.back_offset_y_m, -0.08..=0.08, 3, "m");
                slider_f32(ui, "Khoảng cách 2 ống lưng", &mut sim.duck_cfg.back_half_spacing_z_m, 0.008..=0.08, 3, "m");
                ui.separator();
                slider_f32(ui, "Tỉ lệ (1.0 = 1:1 thật)", &mut sim.duck_cfg.scale, 0.5..=4.0, 2, "x");
                slider_f32(ui, "KL robot khô (XML)", &mut sim.duck_cfg.robot_dry_mass_kg, 0.2..=4.0, 3, "kg");
                slider_f32(ui, "KL cụm tên lửa", &mut sim.duck_cfg.thruster_hardware_mass_kg, 0.0..=2.0, 3, "kg");
                slider_f32(ui, "Nhiên liệu đầu", &mut sim.duck_cfg.fuel_mass_kg, 0.05..=5.0, 3, "kg");
                slider_f32(ui, "Xung lượng riêng Isp", &mut sim.duck_cfg.isp_seconds, 30.0..=400.0, 0, "s");
            });
    });
}

fn render_wheel_inspector(ui: &mut egui::Ui, sim: &mut SimState) {
    section_card().show(ui, |ui| {
        let wh = &sim.world.wheel;
        let v_rim = wh.omega * wh.radius;
        ui.horizontal(|ui| {
            ui.monospace(format!("vx={:+.2} | ω·R={:+.2} m/s", wh.vel.x, v_rim));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    sim.enable_wheel = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });

        draw_bipolar_gauge(
            ui,
            wh.slip_ratio,
            &format!("Trượt dọc κ: {:+.1}%", wh.slip_ratio * 100.0),
        );
        ui.monospace(format!(
            "Fx={:+.1}N | Fz={:.0}N | Lún={:.1}mm",
            wh.traction_force_x,
            wh.normal_force_n,
            wh.radial_compression_m * 1e3
        ));

        ui.separator();
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 24.0],
                    egui::Button::new("Tăng tốc").fill(egui::Color32::from_rgb(30, 136, 84)),
                )
                .clicked()
            {
                sim.wheel_drive_torque = 45.0;
                sim.wheel_brake_torque = 0.0;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 24.0],
                    egui::Button::new("Phanh gấp").fill(egui::Color32::from_rgb(180, 52, 52)),
                )
                .clicked()
            {
                sim.wheel_drive_torque = 0.0;
                sim.wheel_brake_torque = 140.0;
            }
        });
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized([cols[0].available_width(), 24.0], egui::Button::new("Thả trôi"))
                .clicked()
            {
                sim.wheel_drive_torque = 0.0;
                sim.wheel_brake_torque = 0.0;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 24.0],
                    egui::Button::new("Đốt lốp").fill(egui::Color32::from_rgb(190, 110, 28)),
                )
                .clicked()
            {
                sim.wheel_drive_torque = 155.0;
                sim.wheel_brake_torque = 0.0;
                sim.wheel_grip_mu = 0.55;
            }
        });

        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Băng 0.2").clicked() {
                sim.wheel_grip_mu = 0.20;
            }
            if ui.small_button("Ướt 0.6").clicked() {
                sim.wheel_grip_mu = 0.60;
            }
            if ui.small_button("Khô 1.0").clicked() {
                sim.wheel_grip_mu = 1.00;
            }
            if ui.small_button("Đua 1.35").clicked() {
                sim.wheel_grip_mu = 1.35;
            }
        });

        ui.add_space(4.0);
        slider_f32(ui, "Mô-men kéo", &mut sim.wheel_drive_torque, -80.0..=160.0, 0, "N·m");
        slider_f32(ui, "Mô-men phanh", &mut sim.wheel_brake_torque, 0.0..=160.0, 0, "N·m");
        slider_f32(ui, "Hệ số bám μ", &mut sim.wheel_grip_mu, 0.15..=1.50, 2, "");

        egui::CollapsingHeader::new("Kích thước & Khối lượng")
            .default_open(false)
            .show(ui, |ui| {
                slider_f32(ui, "Khối lượng bánh", &mut sim.wheel_mass, 2.0..=40.0, 1, "kg");
                slider_f32(ui, "Bán kính lốp", &mut sim.wheel_radius, 0.18..=0.55, 2, "m");
                slider_f32(ui, "Độ cao thả", &mut sim.wheel_drop_height, 0.20..=3.0, 2, "m");
            });
    });
}

fn render_ball_inspector(ui: &mut egui::Ui, sim: &mut SimState, is_glass: bool) {
    let handle = if is_glass {
        sim.glass_handle
    } else {
        sim.rubber_handle
    };
    let accent = if is_glass {
        egui::Color32::from_rgb(90, 194, 255)
    } else {
        egui::Color32::from_rgb(70, 214, 128)
    };
    render_ball_card(ui, sim, handle, accent);
    ui.add_space(6.0);

    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.strong(if is_glass {
                "Bóng Thủy tinh (E = 70 GPa)"
            } else {
                "Bóng Cao su (E = 20 MPa)"
            });
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    if is_glass {
                        sim.enable_glass = false;
                    } else {
                        sim.enable_rubber = false;
                    }
                    sim.selected_object = SelectedObject::None;
                }
            });
        });
        ui.add_space(4.0);

        if is_glass {
            slider_f32(ui, "Khối lượng", &mut sim.glass_mass, 0.1..=10.0, 2, "kg");
            slider_f32(ui, "Hệ số nảy e0", &mut sim.glass_restitution, 0.0..=1.0, 2, "");
            slider_f32(ui, "Ma sát bề mặt", &mut sim.glass_friction, 0.0..=1.0, 2, "");
            slider_f32(ui, "Độ bền kéo UTS", &mut sim.glass_uts_mpa, 30.0..=350.0, 0, "MPa");
        } else {
            slider_f32(ui, "Khối lượng", &mut sim.rubber_mass, 0.1..=10.0, 2, "kg");
            slider_f32(ui, "Hệ số nảy e0", &mut sim.rubber_restitution, 0.0..=1.0, 2, "");
            slider_f32(ui, "Ma sát bề mặt", &mut sim.rubber_friction, 0.0..=1.0, 2, "");
        }

        ui.add_space(4.0);
        egui::CollapsingHeader::new("Lực ném 3D & Xoáy Magnus")
            .default_open(true)
            .show(ui, |ui| {
                slider_f32(ui, "Độ cao thả", &mut sim.start_height, 0.5..=10.0, 2, "m");
                slider_f32(ui, "Lực ném F", &mut sim.throw_force, 0.0..=200.0, 0, "N");
                slider_f32(ui, "Thời gian tác dụng", &mut sim.throw_duration, 0.02..=0.50, 2, "s");
                slider_f32(ui, "Hướng ném ngang", &mut sim.throw_azimuth_deg, -180.0..=180.0, 0, "°");
                slider_f32(ui, "Góc nâng ném", &mut sim.throw_elevation_deg, -45.0..=85.0, 0, "°");
                slider_f32(ui, "Xoáy ngang ωy", &mut sim.spin_y_rad_s, -60.0..=60.0, 0, "rad/s");
                slider_f32(ui, "Xoáy dọc ωz", &mut sim.spin_z_rad_s, -60.0..=60.0, 0, "rad/s");
                ui.checkbox(&mut sim.is_hollow_balls, "Cầu rỗng (I = 2/3 mr²)");
            });
    });
}

fn render_soft_inspector(ui: &mut egui::Ui, sim: &mut SimState) {
    section_card().show(ui, |ui| {
        let sb = &sim.world.soft_body;
        ui.horizontal(|ui| {
            ui.colored_label(
                egui::Color32::from_rgb(245, 128, 96),
                format!("Bóng mềm XPBD ({:.2} kg)", sb.total_mass),
            );
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Tắt").clicked() {
                    sim.enable_soft_body = false;
                    sim.selected_object = SelectedObject::None;
                }
            });
        });
        draw_progress_bar(
            ui,
            sb.plastic_strain_avg * 2.5,
            egui::Color32::from_rgb(230, 110, 70),
            &format!(
                "Biến dạng {:.1}% | Dẻo {:.1}%",
                sb.max_deformation * 100.0,
                sb.plastic_strain_avg * 100.0
            ),
        );
        ui.separator();
        slider_f32(ui, "Khối lượng", &mut sim.soft_mass, 0.2..=5.0, 2, "kg");
        slider_f32(ui, "Độ cứng đàn hồi k", &mut sim.soft_stiffness, 40.0..=800.0, 0, "");
        slider_f32(ui, "Ngưỡng biến dạng dẻo", &mut sim.soft_yield_strain, 0.05..=0.50, 2, "");
        slider_f32(ui, "Độ dẻo vĩnh viễn", &mut sim.soft_plasticity, 0.0..=0.80, 2, "");
    });
}

fn render_sandbox_block_inspector(
    ui: &mut egui::Ui,
    sim: &mut SimState,
    handle: RigidBodyHandle,
) {
    let info = sim
        .world
        .sandbox_bodies
        .iter()
        .find(|b| b.handle == handle)
        .cloned();
    let Some(info) = info else {
        sim.selected_object = SelectedObject::None;
        return;
    };

    section_card().show(ui, |ui| {
        ui.strong(format!(
            "Khối {} · {}",
            info.shape.label(),
            info.material.label()
        ));
        let mass = sim.world.body_mass(handle);
        let speed = sim
            .world
            .bodies
            .get(handle)
            .map(|rb| rb.linvel().norm())
            .unwrap_or(0.0);
        ui.monospace(format!(
            "{} | m = {:.2} kg | |V| = {:.2} m/s",
            if info.is_static { "Tĩnh" } else { "Động" },
            mass,
            speed
        ));
        ui.monospace(format!("Kích thước: {:.2} m", info.size));
        ui.add_space(6.0);
        if ui
            .add_sized(
                [ui.available_width(), 26.0],
                egui::Button::new("Chuyển sang Cầm & Ném")
                    .fill(egui::Color32::from_rgb(28, 146, 96)),
            )
            .clicked()
        {
            sim.mouse_tool = MouseTool::GrabThrow;
        }
    });
}

// =============================================================================
// RIGHT PANEL MODE 2: PHÂN TÍCH & ĐỒ THỊ LIVE
// =============================================================================

fn render_analytics_panel(ui: &mut egui::Ui, sim: &mut SimState) {
    ui.columns(3, |cols| {
        if full_btn(&mut cols[0], sim.right_tab == RightTab::Overview, "Tổng quan") {
            sim.right_tab = RightTab::Overview;
        }
        if full_btn(&mut cols[1], sim.right_tab == RightTab::Plots, "Đồ thị") {
            sim.right_tab = RightTab::Plots;
        }
        if full_btn(
            &mut cols[2],
            sim.right_tab == RightTab::Impacts,
            &format!("Va chạm ({})", sim.world.impacts.len()),
        ) {
            sim.right_tab = RightTab::Impacts;
        }
    });
    ui.add_space(6.0);

    match sim.right_tab {
        RightTab::Overview => render_right_overview(ui, sim),
        RightTab::Plots => render_right_plots(ui, sim),
        RightTab::Impacts => render_right_impacts(ui, sim),
    }
}

fn render_right_overview(ui: &mut egui::Ui, sim: &SimState) {
    let any_ball = sim.enable_rubber || sim.enable_glass || sim.enable_soft_body;
    let any_actor =
        any_ball || sim.enable_wheel || sim.enable_rocket || sim.enable_drone || sim.enable_duck;

    if !any_actor {
        section_card().show(ui, |ui| {
            ui.colored_label(
                egui::Color32::from_rgb(115, 238, 248),
                "Trang trống (Sandbox tự do)",
            );
            let total_blocks = sim.world.sandbox_bodies.len();
            let dyn_mass: f32 = sim
                .world
                .sandbox_bodies
                .iter()
                .filter(|b| !b.is_static)
                .map(|b| sim.world.body_mass(b.handle))
                .sum();
            ui.monospace(format!("Số khối 3D  : {} khối", total_blocks));
            ui.monospace(format!("Tổng KL động: {:.2} kg", dyn_mass));
            if sim.world.fluid.enabled {
                ui.monospace(format!(
                    "Hạt nước SPH: {} hạt (Rayon)",
                    sim.world.fluid.particles.len()
                ));
            }
        });
        return;
    }

    if any_ball {
        section_card().show(ui, |ui| {
            let e = &sim.world.energy;
            ui.horizontal(|ui| {
                ui.strong("Cân bằng Năng lượng");
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let drift = e.drift_percent();
                    let col = if drift.abs() < 2.0 {
                        egui::Color32::from_rgb(70, 214, 128)
                    } else {
                        egui::Color32::from_rgb(245, 178, 65)
                    };
                    ui.colored_label(col, format!("Lệch {:+.1}%", drift));
                });
            });

            let base = e.initial_total_j.max(e.accounted_total_j()).max(1e-3);
            let desired = egui::vec2(ui.available_width(), 14.0);
            let (rect, _) = ui.allocate_exact_size(desired, egui::Sense::hover());
            let p = ui.painter();
            p.rect_filled(rect, 4.0, egui::Color32::from_rgb(12, 16, 24));
            let segs = [
                (e.kinetic_j.max(0.0), egui::Color32::from_rgb(65, 200, 120)),
                (e.potential_j.max(0.0), egui::Color32::from_rgb(70, 165, 245)),
                (e.aero_work_j.max(0.0), egui::Color32::from_rgb(220, 85, 200)),
                (e.impact_heat_j.max(0.0), egui::Color32::from_rgb(240, 120, 50)),
                (
                    (e.friction_heat_j + e.fracture_surface_j + e.fluid_dissipation_j).max(0.0),
                    egui::Color32::from_rgb(225, 70, 70),
                ),
            ];
            let mut cursor_x = rect.left();
            for (val, col) in segs {
                let w = (val / base).clamp(0.0, 1.0) * rect.width();
                if w > 0.5 {
                    let seg_r = egui::Rect::from_min_max(
                        egui::pos2(cursor_x, rect.top() + 1.0),
                        egui::pos2((cursor_x + w).min(rect.right()), rect.bottom() - 1.0),
                    );
                    p.rect_filled(seg_r, 1.5, col);
                    cursor_x += w;
                }
            }
            p.rect_stroke(
                rect,
                4.0,
                egui::Stroke::new(1.0, egui::Color32::from_rgb(46, 58, 78)),
            );

            ui.monospace(format!(
                "E0={:.1}J | K={:.1} | U={:.1} | Tổng={:.1}J",
                e.initial_total_j,
                e.kinetic_j,
                e.potential_j,
                e.accounted_total_j()
            ));
            ui.monospace(format!(
                "Khí={:+.1} | Chạm={:.1} | MS={:.1} | Nước={:.1}",
                e.aero_work_j, e.impact_heat_j, e.friction_heat_j, e.fluid_dissipation_j
            ));
        });
        ui.add_space(6.0);
    }

    if sim.world.drone.enabled {
        let dr = &sim.world.drone;
        section_card().show(ui, |ui| {
            ui.colored_label(
                egui::Color32::from_rgb(76, 224, 252),
                format!("Drone 4 cánh ({:.2} kg)", dr.mass),
            );
            ui.monospace(format!(
                "Roll {:+.1}° | Pitch {:+.1}° | Yaw {:+.1}°",
                dr.roll_deg, dr.pitch_deg, dr.yaw_deg
            ));
            ui.monospace(format!(
                "Nâng={:.1}N | Cản={:.2}N | Pin={:.0}% | {:.0}W",
                dr.current_total_thrust_vec.norm(),
                dr.current_drag_vec.norm(),
                dr.battery_fraction() * 100.0,
                dr.power_watts
            ));
        });
        ui.add_space(6.0);
    }

    if sim.world.rocket.enabled {
        let rk = &sim.world.rocket;
        section_card().show(ui, |ui| {
            ui.colored_label(
                egui::Color32::from_rgb(255, 160, 68),
                format!("Khối Tên lửa ({:.2} kg)", rk.total_mass()),
            );
            ui.monospace(format!(
                "AoA={:.1}° | Nghiêng={:.1}° | Nâng={:.1}N",
                rk.aoa_deg,
                rk.tilt_deg,
                rk.current_lift_vec.norm()
            ));
            ui.monospace(format!(
                "Xăng={:.2}/{:.1}kg | dm/dt={:.2}kg/s",
                rk.fuel_mass, rk.initial_fuel_mass, rk.mass_flow_rate
            ));
        });
        ui.add_space(6.0);
    }

    if sim.enable_rubber {
        render_ball_card(
            ui,
            sim,
            sim.rubber_handle,
            egui::Color32::from_rgb(70, 214, 128),
        );
        ui.add_space(4.0);
    }

    if sim.enable_glass {
        render_ball_card(
            ui,
            sim,
            sim.glass_handle,
            egui::Color32::from_rgb(90, 194, 255),
        );
        ui.add_space(4.0);
    }

    section_card().show(ui, |ui| {
        ui.strong(format!("Dòng khí: {}", sim.wind_flow_mode.label()));
        let w = sim.wind_vector();
        ui.monospace(format!("Gió W: ({:+.1}, {:+.1}, {:+.1}) m/s", w.x, w.y, w.z));
        ui.monospace(format!(
            "μ={:.2e} Pa·s | ρ={:.3} kg/m³",
            sim.world.env.dynamic_viscosity(),
            sim.world.env.air_density_at(0.0)
        ));
        if sim.world.fluid.enabled {
            ui.monospace(format!(
                "Hồ nước SPH: {} hạt (Rayon)",
                sim.world.fluid.particles.len()
            ));
        }
    });
}

fn render_ball_card(
    ui: &mut egui::Ui,
    sim: &SimState,
    handle: RigidBodyHandle,
    color: egui::Color32,
) {
    let Some(meta) = sim.world.meta.get(&handle) else {
        return;
    };
    let mass = sim.world.body_mass(handle);
    let status = if meta.is_broken {
        format!("[VỠ - {} mảnh]", sim.world.shard_count)
    } else if meta.is_on_ground {
        "[SÀN]".to_string()
    } else {
        "[BAY]".to_string()
    };

    section_card().show(ui, |ui| {
        ui.colored_label(color, format!("{} ({:.2} kg) {}", meta.name, mass, status));
        if let Some(rb) = sim.world.bodies.get(handle) {
            let p = rb.translation();
            let v = rb.linvel();
            let a = meta.acceleration;
            let uts_eff_mpa = (meta.material.tensile_strength * (1.0 - meta.damage)) * 1e-6;

            ui.monospace(format!(
                "P ({:+.2},{:+.2},{:+.2}) | |V|={:.2}m/s",
                p.x,
                p.y,
                p.z,
                v.norm()
            ));
            ui.monospace(format!(
                "A ({:+.1},{:+.1},{:+.1}) | e={:.2}",
                a.x, a.y, a.z, meta.effective_restitution
            ));
            ui.monospace(format!(
                "Fg={:+.1} | N={:+.1} | Fd={:.2} | Fm={:.2}N",
                meta.gravity_force.y,
                meta.normal_force.y,
                meta.drag_force.norm(),
                meta.magnus_force.norm()
            ));

            if meta.is_glass {
                let bar_col = if meta.damage > 0.65 {
                    egui::Color32::from_rgb(225, 65, 65)
                } else {
                    egui::Color32::from_rgb(235, 150, 45)
                };
                draw_progress_bar(
                    ui,
                    meta.damage,
                    bar_col,
                    &format!(
                        "Tổn thương {:.0}% | UTS {:.0} MPa",
                        meta.damage * 100.0,
                        uts_eff_mpa
                    ),
                );
            }
        }
    });
}

fn render_right_plots(ui: &mut egui::Ui, sim: &SimState) {
    let any_actor = sim.enable_rubber
        || sim.enable_glass
        || sim.enable_soft_body
        || sim.enable_wheel
        || sim.enable_rocket
        || sim.enable_drone
        || sim.enable_duck;
    if !any_actor {
        section_card().show(ui, |ui| {
            ui.label("Trang trống chưa bật đối tượng đồ thị.");
        });
        return;
    }

    let h = &sim.plot_history;
    let mut y_series = Vec::new();
    if sim.enable_duck {
        y_series.push(PlotSeries {
            name: "MicroDuck",
            color: egui::Color32::from_rgb(255, 178, 66),
            values: h.iter().map(|s| (s.t, s.duck_y)).collect(),
        });
    }
    if sim.enable_drone {
        y_series.push(PlotSeries {
            name: "Drone",
            color: egui::Color32::from_rgb(76, 224, 252),
            values: h.iter().map(|s| (s.t, s.drone_y)).collect(),
        });
    }
    if sim.enable_rocket {
        y_series.push(PlotSeries {
            name: "Tên lửa",
            color: egui::Color32::from_rgb(255, 168, 56),
            values: h.iter().map(|s| (s.t, s.rocket_y)).collect(),
        });
    }
    if sim.enable_rubber {
        y_series.push(PlotSeries {
            name: "Cao su",
            color: egui::Color32::from_rgb(70, 214, 128),
            values: h.iter().map(|s| (s.t, s.rubber_y)).collect(),
        });
    }
    if sim.enable_glass {
        y_series.push(PlotSeries {
            name: "Thủy tinh",
            color: egui::Color32::from_rgb(90, 194, 255),
            values: h.iter().map(|s| (s.t, s.glass_y)).collect(),
        });
    }
    if sim.enable_soft_body {
        y_series.push(PlotSeries {
            name: "XPBD",
            color: egui::Color32::from_rgb(245, 128, 96),
            values: h.iter().map(|s| (s.t, s.soft_y)).collect(),
        });
    }
    if !y_series.is_empty() {
        draw_live_plot(ui, "Độ cao y(t)", "m", &y_series);
        ui.add_space(6.0);
    }

    if sim.enable_duck {
        let dk_f_series = [PlotSeries {
            name: "Tổng lực 4 tên lửa (N)",
            color: egui::Color32::from_rgb(255, 166, 46),
            values: h.iter().map(|s| (s.t, s.duck_thrust_n)).collect(),
        }];
        draw_live_plot(ui, "Lực đẩy 4 tên lửa MicroDuck T(t)", "N", &dk_f_series);
        ui.add_space(6.0);

        let dk_e_series = [PlotSeries {
            name: "Sai số PID 14 khớp RMS (°)",
            color: egui::Color32::from_rgb(76, 224, 252),
            values: h.iter().map(|s| (s.t, s.duck_rms_err_deg)).collect(),
        }];
        draw_live_plot(ui, "Sai số PID 14 khớp e_rms(t)", "°", &dk_e_series);
        ui.add_space(6.0);

        let dk_t_series = [PlotSeries {
            name: "Tổng mô-men 14 servo (N·m)",
            color: egui::Color32::from_rgb(122, 232, 138),
            values: h.iter().map(|s| (s.t, s.duck_torque_nm)).collect(),
        }];
        draw_live_plot(ui, "Tổng mô-men PID Σ|τ|(t)", "N·m", &dk_t_series);
        ui.add_space(6.0);
    }

    if sim.enable_drone {
        let dr_p_series = [PlotSeries {
            name: "Công suất Drone (W)",
            color: egui::Color32::from_rgb(76, 224, 252),
            values: h.iter().map(|s| (s.t, s.drone_power_w)).collect(),
        }];
        draw_live_plot(ui, "Công suất 4 motor P(t)", "Watt", &dr_p_series);
        ui.add_space(6.0);
    }

    if sim.enable_rocket {
        let rk_fuel_series = [PlotSeries {
            name: "Nhiên liệu (kg)",
            color: egui::Color32::from_rgb(255, 142, 46),
            values: h.iter().map(|s| (s.t, s.rocket_fuel)).collect(),
        }];
        draw_live_plot(ui, "Tiêu hao Nhiên liệu m(t)", "kg", &rk_fuel_series);
        ui.add_space(6.0);
    }

    if sim.enable_rubber || sim.enable_glass || sim.enable_soft_body {
        let e_series = [
            PlotSeries {
                name: "Tổng K+U",
                color: egui::Color32::from_rgb(245, 215, 75),
                values: h.iter().map(|s| (s.t, s.energy_total)).collect(),
            },
            PlotSeries {
                name: "Động năng K",
                color: egui::Color32::from_rgb(70, 214, 128),
                values: h.iter().map(|s| (s.t, s.energy_k)).collect(),
            },
            PlotSeries {
                name: "Thế năng U",
                color: egui::Color32::from_rgb(80, 178, 255),
                values: h.iter().map(|s| (s.t, s.energy_u)).collect(),
            },
        ];
        draw_live_plot(ui, "Cơ năng K(t), U(t) & Tổng E(t)", "J", &e_series);
        ui.add_space(6.0);
    }

    if sim.enable_wheel {
        let w_series = [
            PlotSeries {
                name: "vx (xe)",
                color: egui::Color32::from_rgb(70, 215, 130),
                values: h.iter().map(|s| (s.t, s.wheel_vx)).collect(),
            },
            PlotSeries {
                name: "ω·R (vành)",
                color: egui::Color32::from_rgb(245, 185, 65),
                values: h.iter().map(|s| (s.t, s.wheel_vrim)).collect(),
            },
        ];
        draw_live_plot(ui, "Bánh xe: vx vs ω·R", "m/s", &w_series);
    }
}

fn render_right_impacts(ui: &mut egui::Ui, sim: &SimState) {
    section_card().show(ui, |ui| {
        ui.strong("Chú giải màu 3D");
        ui.columns(2, |cols| {
            color_dot(&mut cols[0], egui::Color32::from_rgb(46, 143, 245), "Gió thẳng 1 hướng");
            color_dot(&mut cols[0], egui::Color32::from_rgb(245, 188, 42), "Xoáy Kármán sau vật");
            color_dot(&mut cols[0], egui::Color32::from_rgb(155, 115, 255), "Lực ném F_ném");
            color_dot(&mut cols[0], egui::Color32::from_rgb(235, 75, 75), "Trọng lực Fg");
            color_dot(&mut cols[0], egui::Color32::from_rgb(115, 240, 185), "Ác-si-mét Fb");
            color_dot(&mut cols[1], egui::Color32::from_rgb(240, 90, 215), "Cản khí Fd");
            color_dot(&mut cols[1], egui::Color32::from_rgb(80, 235, 255), "Phản lực N / Lực cánh");
            color_dot(&mut cols[1], egui::Color32::from_rgb(255, 130, 50), "Ma sát Fms / F_rr");
            color_dot(&mut cols[1], egui::Color32::from_rgb(240, 240, 65), "Lực Magnus Fm");
            color_dot(&mut cols[1], egui::Color32::from_rgb(65, 235, 185), "Vận tốc V");
        });
    });

    ui.add_space(6.0);
    if sim.world.impacts.is_empty() {
        section_card().show(ui, |ui| {
            ui.label("Chưa có va chạm. Bấm Chạy để quan sát.");
        });
        return;
    }

    for (idx, imp) in sim.world.impacts.iter().rev().enumerate() {
        let num = sim.world.impacts.len() - idx;
        let color = if imp.caused_fracture {
            egui::Color32::from_rgb(255, 95, 95)
        } else if imp.is_glass {
            egui::Color32::from_rgb(110, 200, 255)
        } else {
            egui::Color32::from_rgb(90, 220, 140)
        };
        let tag = if imp.caused_fracture { " [VỠ]" } else { "" };

        section_card().show(ui, |ui| {
            ui.colored_label(
                color,
                format!(
                    "#{} t={:.2}s | {}{} (vn={:.2}m/s)",
                    num, imp.time, imp.body_name, tag, imp.impact_speed
                ),
            );
            ui.monospace(format!(
                "N={:.2}kN | MS={:.2}kN | τ={:.2}ms",
                imp.hertz_force_n * 1e-3,
                imp.friction_force_n * 1e-3,
                imp.contact_duration_s * 1e3
            ));
            ui.monospace(format!(
                "Ứng suất {:.1}MPa | Tổn thương {:.0}%",
                imp.tensile_stress_pa * 1e-6,
                imp.damage_after * 100.0
            ));
        });
        ui.add_space(3.0);
    }
}

// =============================================================================
// 3D -> 2D FLOATING FORCE LABELS (CẮT STRICT TRONG VIEWPORT — KHÔNG ĐÈ PANEL!)
// =============================================================================

fn draw_world_label(
    painter: &egui::Painter,
    viewport_rect: egui::Rect,
    camera: &Camera,
    cam_tf: &GlobalTransform,
    world_pos: Vec3,
    text: &str,
    color: egui::Color32,
) {
    let Some(vp) = camera.world_to_viewport(cam_tf, world_pos) else {
        return;
    };
    let pos = egui::pos2(vp.x, vp.y);
    // Tuyệt đối không vẽ nhãn tràn sang Top Bar / Left Panel / Right Panel / Status Bar!
    if !viewport_rect.contains(pos) {
        return;
    }
    let font = egui::FontId::monospace(10.0);
    let galley = painter.layout_no_wrap(text.to_string(), font, color);
    let rect = egui::Rect::from_center_size(pos, galley.size() + egui::vec2(8.0, 4.0));
    if !viewport_rect.contains_rect(rect) {
        return;
    }
    painter.rect_filled(
        rect,
        4.0,
        egui::Color32::from_rgba_unmultiplied(12, 16, 24, 212),
    );
    painter.rect_stroke(
        rect,
        4.0,
        egui::Stroke::new(0.8, color.linear_multiply(0.75)),
    );
    painter.galley(rect.min + egui::vec2(4.0, 2.0), galley, color);
}

pub fn draw_force_labels_system(
    mut contexts: EguiContexts,
    sim: NonSend<SimState>,
    camera_query: Query<(&Camera, &GlobalTransform)>,
) {
    if !sim.show_force_labels {
        return;
    }
    let Ok((camera, cam_tf)) = camera_query.get_single() else {
        return;
    };

    let ctx = contexts.ctx_mut();
    let vp_rect = ctx.available_rect().shrink(6.0);
    if vp_rect.width() < 40.0 || vp_rect.height() < 40.0 {
        return;
    }

    let painter = ctx.layer_painter(egui::LayerId::new(
        egui::Order::Background,
        egui::Id::new("force_3d_labels"),
    ));

    if sim.show_throw_vector {
        let f_throw = sim.throw_force_vector();
        let f_vis = scale_force_vis(f_throw, 0.85, 2.6);
        if f_vis.length() > 0.05 {
            let label = format!("F_ném ({:.0}N)", f_throw.length());
            let col = egui::Color32::from_rgb(175, 135, 255);
            if sim.enable_rubber {
                let tip = Vec3::new(0.0, sim.start_height, -0.65) + f_vis;
                draw_world_label(&painter, vp_rect, camera, cam_tf, tip, &label, col);
            } else if sim.enable_glass {
                let tip = Vec3::new(0.0, sim.start_height, 0.65) + f_vis;
                draw_world_label(&painter, vp_rect, camera, cam_tf, tip, &label, col);
            } else if sim.enable_soft_body {
                let tip = Vec3::new(0.0, sim.start_height, 0.0) + f_vis;
                draw_world_label(&painter, vp_rect, camera, cam_tf, tip, &label, col);
            }
        }
    }

    if sim.show_vectors {
        for (enabled, handle) in [
            (sim.enable_rubber, sim.rubber_handle),
            (sim.enable_glass, sim.glass_handle),
        ] {
            if !enabled {
                continue;
            }
            let Some(meta) = sim.world.meta.get(&handle) else {
                continue;
            };
            if meta.is_broken {
                continue;
            }
            let Some(rb) = sim.world.bodies.get(handle) else {
                continue;
            };
            let t = rb.translation();
            let pos = Vec3::new(t.x, t.y, t.z);

            let fg = Vec3::new(
                meta.gravity_force.x,
                meta.gravity_force.y,
                meta.gravity_force.z,
            );
            if fg.length() > 0.01 {
                let (s, e) = above_ground_arrow(
                    pos + Vec3::new(0.06, 0.0, 0.0),
                    scale_force_vis(fg, 0.50, 1.5),
                );
                let lp = if pos.y < 0.6 { s } else { e };
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    lp,
                    &format!("Fg {:.1}N", fg.length()),
                    egui::Color32::from_rgb(245, 95, 95),
                );
            }

            let fn_vec = Vec3::new(
                meta.display_normal_force.x,
                meta.display_normal_force.y,
                meta.display_normal_force.z,
            );
            if fn_vec.length() > 0.05 {
                let tip = pos + scale_force_vis(fn_vec, 0.50, 2.0);
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    tip,
                    &format!("N {:.1}N", fn_vec.length()),
                    egui::Color32::from_rgb(90, 238, 255),
                );
            }

            let f_ms = Vec3::new(
                meta.display_friction_force.x,
                meta.display_friction_force.y,
                meta.display_friction_force.z,
            );
            if f_ms.length() > 0.005 {
                let base = Vec3::new(pos.x, (pos.y - BALL_RADIUS).max(0.02), pos.z);
                let tip = base + scale_force_vis(f_ms, 0.45, 1.7);
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    tip,
                    &format!("Fms {:.2}N", f_ms.length()),
                    egui::Color32::from_rgb(255, 145, 65),
                );
            }

            let fd = Vec3::new(meta.drag_force.x, meta.drag_force.y, meta.drag_force.z);
            if fd.length() > 0.005 {
                let tip = pos + scale_force_vis(fd, 0.42, 1.8);
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    tip,
                    &format!("Fd {:.2}N", fd.length()),
                    egui::Color32::from_rgb(245, 105, 225),
                );
            }

            let fm = Vec3::new(
                meta.magnus_force.x,
                meta.magnus_force.y,
                meta.magnus_force.z,
            );
            if fm.length() > 0.005 {
                let tip = pos + scale_force_vis(fm, 0.45, 1.8);
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    tip,
                    &format!("Fm {:.2}N", fm.length()),
                    egui::Color32::from_rgb(245, 245, 80),
                );
            }
        }

        if sim.world.duck.enabled {
            let dk = &sim.world.duck;
            let s = dk.cfg.scale.max(0.25);
            let com = Vec3::new(dk.com_world_pos.x, dk.com_world_pos.y, dk.com_world_pos.z);
            let boot_n = dk.thruster_thrust_n[0] + dk.thruster_thrust_n[1];
            let back_n = dk.thruster_thrust_n[2] + dk.thruster_thrust_n[3];
            if boot_n > 0.1 {
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    com + Vec3::new(0.0, 0.22 * s, 0.12 * s),
                    &format!("T_chân {:.1}N", boot_n),
                    egui::Color32::from_rgb(80, 235, 255),
                );
            }
            if back_n > 0.1 {
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    com + Vec3::new(-0.18 * s, 0.16 * s, 0.0),
                    &format!("T_lưng {:.1}N", back_n),
                    egui::Color32::from_rgb(255, 182, 62),
                );
            }
            draw_world_label(
                &painter,
                vp_rect,
                camera,
                cam_tf,
                com + Vec3::new(0.0, 0.16 * s, 0.0),
                &format!(
                    "14-DOF RMS {:.1}° · Στ {:.2}N·m",
                    dk.joint_rms_error_deg, dk.total_joint_torque_nm
                ),
                egui::Color32::from_rgb(138, 245, 165),
            );
            let fg = Vec3::new(
                dk.current_gravity_vec.x,
                dk.current_gravity_vec.y,
                dk.current_gravity_vec.z,
            );
            if fg.length() > 0.1 {
                let (st, en) = above_ground_arrow(com, scale_force_vis(fg, 0.10 * s, 0.32 * s));
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    if com.y < 0.30 { st } else { en },
                    &format!("Fg {:.1}N", fg.length()),
                    egui::Color32::from_rgb(245, 95, 95),
                );
            }
        }

        if sim.world.drone.enabled {
            let dr = &sim.world.drone;
            if let Some(dh) = dr.handle {
                if let Some(rb) = sim.world.bodies.get(dh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);
                    let tt = Vec3::new(
                        dr.current_total_thrust_vec.x,
                        dr.current_total_thrust_vec.y,
                        dr.current_total_thrust_vec.z,
                    );
                    if tt.length() > 0.5 {
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            pos + Vec3::Y * 0.85,
                            &format!("T_4cánh {:.1}N", tt.length()),
                            egui::Color32::from_rgb(80, 235, 255),
                        );
                    }
                    let fg = Vec3::new(
                        dr.current_gravity_vec.x,
                        dr.current_gravity_vec.y,
                        dr.current_gravity_vec.z,
                    );
                    if fg.length() > 0.5 {
                        let (s, e) = above_ground_arrow(pos, scale_force_vis(fg, 0.45, 1.35));
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            if pos.y < 1.0 { s } else { e },
                            &format!("Fg {:.1}N", fg.length()),
                            egui::Color32::from_rgb(245, 95, 95),
                        );
                    }
                    let fd = Vec3::new(
                        dr.current_drag_vec.x,
                        dr.current_drag_vec.y,
                        dr.current_drag_vec.z,
                    );
                    if fd.length() > 0.1 {
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            pos + scale_force_vis(fd, 0.45, 1.45),
                            &format!("Fd {:.1}N", fd.length()),
                            egui::Color32::from_rgb(245, 105, 225),
                        );
                    }
                }
            }
        }

        if sim.world.rocket.enabled {
            let rk = &sim.world.rocket;
            if let Some(rh) = rk.handle {
                if let Some(rb) = sim.world.bodies.get(rh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);
                    let tm = Vec3::new(
                        rk.current_main_vec.x,
                        rk.current_main_vec.y,
                        rk.current_main_vec.z,
                    );
                    if tm.length() > 1.0 {
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            pos + scale_force_vis(tm, 0.65, 2.4),
                            &format!("T_dưới {:.0}N", tm.length()),
                            egui::Color32::from_rgb(255, 195, 60),
                        );
                    }
                    let ts = Vec3::new(
                        rk.current_side_vec.x,
                        rk.current_side_vec.y,
                        rk.current_side_vec.z,
                    );
                    if ts.length() > 1.0 {
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            pos + scale_force_vis(ts, 0.60, 2.1),
                            &format!("T_ngang {:.0}N", ts.length()),
                            egui::Color32::from_rgb(90, 238, 255),
                        );
                    }
                    let fd = Vec3::new(
                        rk.current_drag_vec.x,
                        rk.current_drag_vec.y,
                        rk.current_drag_vec.z,
                    );
                    if fd.length() > 0.1 {
                        draw_world_label(
                            &painter,
                            vp_rect,
                            camera,
                            cam_tf,
                            pos + scale_force_vis(fd, 0.50, 1.6),
                            &format!("Fd {:.1}N", fd.length()),
                            egui::Color32::from_rgb(245, 105, 225),
                        );
                    }
                }
            }
        }
    }

    if sim.show_impacts {
        for imp in sim.world.impacts.iter().rev().take(6) {
            let normal = Vec3::new(
                imp.surface_normal.x,
                imp.surface_normal.y,
                imp.surface_normal.z,
            )
            .normalize_or_zero();
            let normal = if normal.length_squared() < 0.1 {
                Vec3::Y
            } else {
                normal
            };
            let contact = Vec3::new(imp.point.x, imp.point.y, imp.point.z) + normal * 0.015;
            let rebound_len = (imp.impulse * 0.065).clamp(0.28, 2.0);
            let n_col = if imp.caused_fracture {
                egui::Color32::from_rgb(255, 95, 95)
            } else {
                egui::Color32::from_rgb(90, 238, 255)
            };
            let n_lbl = if imp.caused_fracture {
                format!("N {:.0}kN [VỠ]", imp.hertz_force_n * 1e-3)
            } else {
                format!("N {:.1}kN", imp.hertz_force_n * 1e-3)
            };
            draw_world_label(
                &painter,
                vp_rect,
                camera,
                cam_tf,
                contact + normal * rebound_len,
                &n_lbl,
                n_col,
            );
        }
    }
}
