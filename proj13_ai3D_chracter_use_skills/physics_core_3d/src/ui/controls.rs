use bevy::prelude::*;
use bevy_egui::{egui, EguiContexts};
use rapier3d::prelude::RigidBodyHandle;

use crate::physics::environment::{GroundSurface, MapPreset, PlanetAtmosphere, WindFlowMode};
use crate::physics::solvers::cfd_grid::CfdGridQuality;
use crate::physics::robotics::duck_rocket::DuckControlMode;
use crate::physics::solvers::room_hvac::{
    FanKind, FurnitureKind, RoomPreset, RoomWallSide, WallInsulationPreset,
};
use rapier3d::prelude::Vector;
use crate::physics::solvers::thermo_pressure::{
    NozzleMaterial, PropellantType, RocketThermoPreset,
};
use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};
use crate::ui::scene::{above_ground_arrow, scale_force_vis};
use crate::ui::state::{
    AirProbe, CameraPreset, CfdHeatmapField, ExperimentPreset, FemSubTab, FlyingVehicleKind,
    MouseTool, RightPanelMode, RightTab, RoomFloorStyle, RoomSketchTool, SelectedObject, SimState,
    WorkspaceSection, BALL_RADIUS,
};

// Nhúng font TrueType hỗ trợ đầy đủ tiếng Việt có dấu trực tiếp vào binary
const UI_SANS_FONT: &[u8] = include_bytes!("../../assets/fonts/segoeui.ttf");
const UI_MONO_FONT: &[u8] = include_bytes!("../../assets/fonts/consola.ttf");

// =============================================================================
// THEME STUDIO CHUYÊN NGHIỆP (CAD / CAE DARK SLATE — KHÔNG EMOJI, VECTOR ICON SẮC NÉT)
// =============================================================================

const BG_SHELL: egui::Color32 = egui::Color32::from_rgb(11, 14, 21);
const BG_PANEL: egui::Color32 = egui::Color32::from_rgb(15, 19, 28);
const BG_CARD: egui::Color32 = egui::Color32::from_rgb(21, 27, 39);
const BG_RECESSED: egui::Color32 = egui::Color32::from_rgb(12, 16, 24);
const BORDER_SUBTLE: egui::Color32 = egui::Color32::from_rgb(34, 44, 62);
const BORDER_CARD: egui::Color32 = egui::Color32::from_rgb(42, 54, 76);
const ACCENT_BLUE: egui::Color32 = egui::Color32::from_rgb(46, 142, 245);
const ACCENT_CYAN: egui::Color32 = egui::Color32::from_rgb(72, 206, 248);
const ACCENT_GREEN: egui::Color32 = egui::Color32::from_rgb(38, 184, 124);
const ACCENT_AMBER: egui::Color32 = egui::Color32::from_rgb(236, 154, 46);
const TEXT_PRIMARY: egui::Color32 = egui::Color32::from_rgb(234, 240, 250);
const TEXT_SECONDARY: egui::Color32 = egui::Color32::from_rgb(184, 198, 220);
const TEXT_MUTED: egui::Color32 = egui::Color32::from_rgb(128, 146, 174);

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

    visuals.panel_fill = BG_PANEL;
    visuals.window_fill = egui::Color32::from_rgb(18, 23, 34);
    visuals.window_rounding = egui::Rounding::same(10.0);
    visuals.window_stroke = egui::Stroke::new(1.0, BORDER_CARD);
    visuals.extreme_bg_color = BG_RECESSED;
    visuals.faint_bg_color = BG_CARD;

    visuals.widgets.noninteractive.bg_fill = BG_CARD;
    visuals.widgets.noninteractive.bg_stroke = egui::Stroke::new(1.0, BORDER_SUBTLE);
    visuals.widgets.noninteractive.fg_stroke = egui::Stroke::new(1.0, TEXT_PRIMARY);

    visuals.widgets.inactive.bg_fill = egui::Color32::from_rgb(28, 36, 52);
    visuals.widgets.inactive.bg_stroke = egui::Stroke::new(1.0, egui::Color32::from_rgb(48, 62, 86));
    visuals.widgets.inactive.fg_stroke = egui::Stroke::new(1.0, TEXT_SECONDARY);
    visuals.widgets.inactive.rounding = egui::Rounding::same(6.0);

    visuals.widgets.hovered.bg_fill = egui::Color32::from_rgb(38, 52, 76);
    visuals.widgets.hovered.bg_stroke = egui::Stroke::new(1.1, ACCENT_BLUE);
    visuals.widgets.hovered.fg_stroke = egui::Stroke::new(1.0, egui::Color32::WHITE);
    visuals.widgets.hovered.rounding = egui::Rounding::same(6.0);

    visuals.widgets.active.bg_fill = egui::Color32::from_rgb(32, 114, 212);
    visuals.widgets.active.bg_stroke = egui::Stroke::new(1.2, ACCENT_CYAN);
    visuals.widgets.active.fg_stroke = egui::Stroke::new(1.0, egui::Color32::WHITE);
    visuals.widgets.active.rounding = egui::Rounding::same(6.0);

    visuals.selection.bg_fill = egui::Color32::from_rgb(30, 112, 206);
    visuals.selection.stroke = egui::Stroke::new(1.0, ACCENT_CYAN);
    visuals.slider_trailing_fill = true;

    style.visuals = visuals;
    style.spacing.item_spacing = egui::vec2(6.0, 6.0);
    style.spacing.button_padding = egui::vec2(9.0, 5.0);
    style.spacing.slider_rail_height = 5.0;
    style.spacing.interact_size.y = 22.0;
    ctx.set_style(style);
}

#[derive(Clone, Copy)]
enum StudioIcon {
    Scenarios,
    Cube3D,
    WindEnv,
    RoomPlan,
    RocketThermo,
    BeamFem,
    LabBench,
    Sliders,
    Streamlines,
    Play,
    Pause,
    Reset,
    Step,
    Pointer,
    Hand,
    PlusCube,
}

/// Vẽ biểu tượng vector sắc nét bằng egui::Painter (100% đường nét CAD sạch, không dùng emoji)
fn paint_studio_icon(painter: &egui::Painter, rect: egui::Rect, icon: StudioIcon, color: egui::Color32) {
    let c = rect.center();
    let r = rect.width().min(rect.height()) * 0.42;
    let stroke = egui::Stroke::new(1.5, color);
    let thin = egui::Stroke::new(1.25, color);

    match icon {
        StudioIcon::Scenarios => {
            // 3 tầng lớp kịch bản (Layers)
            let w = r * 1.15;
            let h = r * 0.45;
            let top = [
                egui::pos2(c.x, c.y - r * 0.95),
                egui::pos2(c.x + w, c.y - r * 0.40),
                egui::pos2(c.x, c.y + r * 0.15),
                egui::pos2(c.x - w, c.y - r * 0.40),
            ];
            painter.add(egui::Shape::closed_line(top.to_vec(), stroke));
            for dy in [h * 1.05, h * 1.95] {
                painter.add(egui::Shape::line(
                    vec![
                        egui::pos2(c.x - w, c.y - r * 0.40 + dy),
                        egui::pos2(c.x, c.y + r * 0.15 + dy),
                        egui::pos2(c.x + w, c.y - r * 0.40 + dy),
                    ],
                    thin,
                ));
            }
        }
        StudioIcon::Cube3D => {
            // Hình lập phương 3D isometric
            let dx = r * 0.92;
            let dy = r * 0.50;
            let p_top = egui::pos2(c.x, c.y - r);
            let p_tr = egui::pos2(c.x + dx, c.y - dy);
            let p_br = egui::pos2(c.x + dx, c.y + dy);
            let p_bot = egui::pos2(c.x, c.y + r);
            let p_bl = egui::pos2(c.x - dx, c.y + dy);
            let p_tl = egui::pos2(c.x - dx, c.y - dy);
            painter.add(egui::Shape::closed_line(
                vec![p_top, p_tr, p_br, p_bot, p_bl, p_tl],
                stroke,
            ));
            painter.line_segment([p_tl, c], thin);
            painter.line_segment([p_tr, c], thin);
            painter.line_segment([c, p_bot], thin);
        }
        StudioIcon::WindEnv => {
            // 3 luồng gió cong mượt
            for (row, len) in [(-0.55_f32, 0.95_f32), (0.0, 1.15), (0.55, 0.75)] {
                let y = c.y + row * r;
                painter.line_segment(
                    [egui::pos2(c.x - r, y), egui::pos2(c.x + r * len - 2.0, y)],
                    stroke,
                );
                painter.circle_stroke(
                    egui::pos2(c.x + r * len - 1.5, y - if row > 0.1 { -2.2 } else { 2.2 }),
                    2.2,
                    thin,
                );
            }
        }
        StudioIcon::RoomPlan => {
            // Mặt bằng phòng có cửa mở + tâm quạt
            let box_r = egui::Rect::from_center_size(c, egui::vec2(r * 2.0, r * 1.75));
            painter.line_segment([box_r.left_top(), box_r.right_top()], stroke);
            painter.line_segment([box_r.left_top(), box_r.left_bottom()], stroke);
            painter.line_segment([box_r.left_bottom(), box_r.right_bottom()], stroke);
            // Cạnh phải chừa ô cửa sổ ở giữa
            painter.line_segment(
                [box_r.right_top(), egui::pos2(box_r.right(), c.y - r * 0.35)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(box_r.right(), c.y + r * 0.35), box_r.right_bottom()],
                stroke,
            );
            // Tâm quạt 4 cánh
            painter.circle_filled(c, 1.8, color);
            for ang in [0.4_f32, 1.97, 3.54, 5.11] {
                painter.line_segment(
                    [c, egui::pos2(c.x + ang.cos() * r * 0.55, c.y + ang.sin() * r * 0.55)],
                    thin,
                );
            }
        }
        StudioIcon::RocketThermo => {
            // Loa phụt De Laval / Tên lửa
            let nose = egui::pos2(c.x, c.y - r * 1.05);
            let fl = egui::pos2(c.x - r * 0.55, c.y + r * 0.35);
            let fr = egui::pos2(c.x + r * 0.55, c.y + r * 0.35);
            painter.add(egui::Shape::closed_line(vec![nose, fr, fl], stroke));
            // Vệt lửa dưới loa phụt
            painter.line_segment(
                [egui::pos2(c.x - r * 0.25, c.y + r * 0.45), egui::pos2(c.x, c.y + r * 1.05)],
                thin,
            );
            painter.line_segment(
                [egui::pos2(c.x + r * 0.25, c.y + r * 0.45), egui::pos2(c.x, c.y + r * 1.05)],
                thin,
            );
        }
        StudioIcon::BeamFem => {
            // Dàn tam giác / Dầm cầu kết cấu FEM
            let bl = egui::pos2(c.x - r * 1.0, c.y + r * 0.55);
            let br = egui::pos2(c.x + r * 1.0, c.y + r * 0.55);
            let tl = egui::pos2(c.x - r * 0.5, c.y - r * 0.55);
            let tr = egui::pos2(c.x + r * 0.5, c.y - r * 0.55);
            let bm = egui::pos2(c.x, c.y + r * 0.55);
            painter.add(egui::Shape::closed_line(vec![bl, tl, tr, br], stroke));
            painter.line_segment([tl, bm], thin);
            painter.line_segment([tr, bm], thin);
        }
        StudioIcon::LabBench => {
            // Trục tọa độ đồ thị + đường cong kiểm nghiệm (Sweep / Benchmark)
            let bl = egui::pos2(c.x - r * 0.9, c.y + r * 0.8);
            let tl = egui::pos2(c.x - r * 0.9, c.y - r * 0.85);
            let br = egui::pos2(c.x + r * 0.95, c.y + r * 0.8);
            painter.line_segment([tl, bl], stroke);
            painter.line_segment([bl, br], stroke);
            let curve = vec![
                egui::pos2(c.x - r * 0.72, c.y + r * 0.55),
                egui::pos2(c.x - r * 0.25, c.y + r * 0.15),
                egui::pos2(c.x + r * 0.22, c.y - r * 0.52),
                egui::pos2(c.x + r * 0.82, c.y - r * 0.22),
            ];
            painter.add(egui::Shape::line(curve, stroke));
            painter.circle_filled(egui::pos2(c.x + r * 0.22, c.y - r * 0.52), 2.1, color);
        }
        StudioIcon::Sliders => {
            // 3 thanh tinh chỉnh ngang có nút tròn
            for (dy, pos_x) in [(-0.62_f32, -0.25_f32), (0.0, 0.35), (0.62, -0.10)] {
                let y = c.y + dy * r;
                painter.line_segment([egui::pos2(c.x - r, y), egui::pos2(c.x + r, y)], thin);
                painter.circle_filled(egui::pos2(c.x + pos_x * r, y), 2.5, color);
            }
        }
        StudioIcon::Streamlines => {
            // Đường dòng sóng sin
            for row in [-0.55_f32, 0.0, 0.55] {
                let mut pts = Vec::with_capacity(7);
                for k in 0..=6 {
                    let u = k as f32 / 6.0;
                    let x = c.x - r + u * r * 2.0;
                    let y = c.y + row * r + (u * std::f32::consts::TAU).sin() * (r * 0.22);
                    pts.push(egui::pos2(x, y));
                }
                painter.add(egui::Shape::line(pts, thin));
            }
        }
        StudioIcon::Play => {
            let tri = vec![
                egui::pos2(c.x - r * 0.55, c.y - r * 0.78),
                egui::pos2(c.x + r * 0.85, c.y),
                egui::pos2(c.x - r * 0.55, c.y + r * 0.78),
            ];
            painter.add(egui::Shape::convex_polygon(tri, color, egui::Stroke::NONE));
        }
        StudioIcon::Pause => {
            let w = r * 0.42;
            let h = r * 1.45;
            painter.rect_filled(
                egui::Rect::from_center_size(egui::pos2(c.x - r * 0.42, c.y), egui::vec2(w, h)),
                1.2,
                color,
            );
            painter.rect_filled(
                egui::Rect::from_center_size(egui::pos2(c.x + r * 0.42, c.y), egui::vec2(w, h)),
                1.2,
                color,
            );
        }
        StudioIcon::Reset => {
            // Vòng cung quay lại + đầu mũi tên
            let mut pts = Vec::with_capacity(10);
            for k in 0..=9 {
                let a = -0.6 + (k as f32 / 9.0) * 4.8;
                pts.push(egui::pos2(c.x + a.cos() * r * 0.82, c.y + a.sin() * r * 0.82));
            }
            painter.add(egui::Shape::line(pts, stroke));
            let tip = egui::pos2(c.x + (-0.6_f32).cos() * r * 0.82, c.y + (-0.6_f32).sin() * r * 0.82);
            painter.line_segment([tip, egui::pos2(tip.x - 4.0, tip.y - 1.5)], stroke);
            painter.line_segment([tip, egui::pos2(tip.x - 1.0, tip.y - 4.5)], stroke);
        }
        StudioIcon::Step => {
            let tri = vec![
                egui::pos2(c.x - r * 0.72, c.y - r * 0.68),
                egui::pos2(c.x + r * 0.28, c.y),
                egui::pos2(c.x - r * 0.72, c.y + r * 0.68),
            ];
            painter.add(egui::Shape::convex_polygon(tri, color, egui::Stroke::NONE));
            painter.line_segment(
                [egui::pos2(c.x + r * 0.58, c.y - r * 0.68), egui::pos2(c.x + r * 0.58, c.y + r * 0.68)],
                egui::Stroke::new(2.0, color),
            );
        }
        StudioIcon::Pointer => {
            let pts = vec![
                egui::pos2(c.x - r * 0.55, c.y - r * 0.82),
                egui::pos2(c.x - r * 0.55, c.y + r * 0.72),
                egui::pos2(c.x - r * 0.08, c.y + r * 0.28),
                egui::pos2(c.x + r * 0.68, c.y + r * 0.28),
            ];
            painter.add(egui::Shape::closed_line(pts, stroke));
        }
        StudioIcon::Hand => {
            // Biểu tượng kẹp / cầm kéo 4 hướng
            painter.line_segment([egui::pos2(c.x - r * 0.8, c.y), egui::pos2(c.x + r * 0.8, c.y)], stroke);
            painter.line_segment([egui::pos2(c.x, c.y - r * 0.8), egui::pos2(c.x, c.y + r * 0.8)], stroke);
            painter.circle_stroke(c, r * 0.32, thin);
        }
        StudioIcon::PlusCube => {
            let box_r = egui::Rect::from_center_size(c, egui::vec2(r * 1.65, r * 1.65));
            painter.rect_stroke(box_r, 2.0, stroke);
            painter.line_segment([egui::pos2(c.x - r * 0.42, c.y), egui::pos2(c.x + r * 0.42, c.y)], stroke);
            painter.line_segment([egui::pos2(c.x, c.y - r * 0.42), egui::pos2(c.x, c.y + r * 0.42)], stroke);
        }
    }
}

fn section_card() -> egui::Frame {
    egui::Frame::none()
        .fill(BG_CARD)
        .stroke(egui::Stroke::new(1.0, BORDER_CARD))
        .rounding(egui::Rounding::same(8.0))
        .inner_margin(egui::Margin::same(10.0))
}

fn toolbar_group_frame() -> egui::Frame {
    egui::Frame::none()
        .fill(BG_RECESSED)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .rounding(egui::Rounding::same(7.0))
        .inner_margin(egui::Margin::symmetric(4.0, 2.5))
}

/// Ô chỉ số KPI gọn gàng (2 hoặc 3 cột): nhãn nhỏ phía trên + số liệu monospace nổi bật phía dưới
fn kpi_tile(ui: &mut egui::Ui, label: &str, value: &str, accent: egui::Color32) {
    egui::Frame::none()
        .fill(BG_RECESSED)
        .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
        .rounding(6.0)
        .inner_margin(egui::Margin::symmetric(7.0, 5.0))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(egui::RichText::new(label).size(9.5).color(TEXT_MUTED));
            ui.label(
                egui::RichText::new(value)
                    .monospace()
                    .strong()
                    .size(11.5)
                    .color(accent),
            );
        });
}

/// Thẻ đóng/mở gọn gàng kiểu Blender / Isaac Sim với tiêu đề đậm, thanh badge trạng thái và mũi tên vector
fn collapsible_section_card(
    ui: &mut egui::Ui,
    id_source: &str,
    title: &str,
    badge: &str,
    default_open: bool,
    add_body: impl FnOnce(&mut egui::Ui),
) {
    let id = ui.make_persistent_id(id_source);
    let mut state = egui::collapsing_header::CollapsingState::load_with_default_open(
        ui.ctx(),
        id,
        default_open,
    );

    section_card().show(ui, |ui| {
        let avail_w = ui.available_width();
        let (hdr_rect, hdr_resp) =
            ui.allocate_exact_size(egui::vec2(avail_w, 22.0), egui::Sense::click());
        let hdr_resp = hdr_resp.on_hover_cursor(egui::CursorIcon::PointingHand);
        let p = ui.painter();
        if hdr_resp.hovered() {
            p.rect_filled(
                hdr_rect.expand2(egui::vec2(3.0, 1.0)),
                4.0,
                egui::Color32::from_rgba_unmultiplied(64, 96, 148, 42),
            );
        }
        // Vẽ mũi tên đóng/mở rõ nét (bấm vào bất cứ đâu trên thanh tiêu đề đều đóng/mở ngay lập tức!)
        let c = egui::pos2(hdr_rect.left() + 7.0, hdr_rect.center().y);
        let st = egui::Stroke::new(1.7, if state.is_open() { ACCENT_CYAN } else { TEXT_MUTED });
        if state.is_open() {
            p.line_segment([egui::pos2(c.x - 4.0, c.y - 2.0), egui::pos2(c.x, c.y + 3.0)], st);
            p.line_segment([egui::pos2(c.x, c.y + 3.0), egui::pos2(c.x + 4.0, c.y - 2.0)], st);
        } else {
            p.line_segment([egui::pos2(c.x - 2.0, c.y - 4.0), egui::pos2(c.x + 3.0, c.y)], st);
            p.line_segment([egui::pos2(c.x + 3.0, c.y), egui::pos2(c.x - 2.0, c.y + 4.0)], st);
        }
        p.text(
            egui::pos2(hdr_rect.left() + 18.0, hdr_rect.center().y),
            egui::Align2::LEFT_CENTER,
            title,
            egui::FontId::proportional(11.8),
            TEXT_PRIMARY,
        );
        if !badge.is_empty() {
            let galley = p.layout_no_wrap(
                badge.to_string(),
                egui::FontId::monospace(9.5),
                ACCENT_CYAN,
            );
            let bw = galley.size().x + 10.0;
            let brect = egui::Rect::from_min_max(
                egui::pos2(hdr_rect.right() - bw, hdr_rect.center().y - 8.5),
                egui::pos2(hdr_rect.right(), hdr_rect.center().y + 8.5),
            );
            p.rect_filled(brect, 4.0, egui::Color32::from_rgb(26, 36, 52));
            p.galley(
                egui::pos2(brect.left() + 5.0, brect.center().y - galley.size().y * 0.5),
                galley,
                ACCENT_CYAN,
            );
        }

        if hdr_resp.clicked() {
            state.toggle(ui);
        }

        if state.is_open() {
            ui.add_space(4.0);
            ui.separator();
            ui.add_space(4.0);
            add_body(ui);
        }
    });
    state.store(ui.ctx());
}

fn section_header(ui: &mut egui::Ui, title: &str, subtitle: &str) {
    ui.horizontal(|ui| {
        let (bar, _) = ui.allocate_exact_size(egui::vec2(3.5, 28.0), egui::Sense::hover());
        ui.painter().rect_filled(bar, 2.0, ACCENT_BLUE);
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 1.0;
            ui.label(
                egui::RichText::new(title)
                    .strong()
                    .size(14.0)
                    .color(egui::Color32::WHITE),
            );
            ui.label(egui::RichText::new(subtitle).size(10.5).color(TEXT_MUTED));
        });
    });
    ui.add_space(6.0);
}

/// Thanh trượt chuẩn Studio (Figma / Blender / Isaac Sim):
/// Dòng 1: Tên thông số bên trái + ô DragValue nhập trực tiếp số chính xác bên phải (click để gõ hoặc kéo!)
/// Dòng 2: Thanh kéo full chiều rộng mượt mà
fn slider_f32(
    ui: &mut egui::Ui,
    label: &str,
    value: &mut f32,
    range: std::ops::RangeInclusive<f32>,
    decimals: usize,
    unit: &str,
) {
    let min_v = *range.start();
    let max_v = *range.end();
    let speed = ((max_v - min_v) * 0.005).max(0.001);
    ui.horizontal(|ui| {
        ui.label(egui::RichText::new(label).size(11.3).color(TEXT_SECONDARY));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let suffix = if unit.is_empty() {
                String::new()
            } else {
                format!(" {}", unit)
            };
            ui.add(
                egui::DragValue::new(value)
                    .range(min_v..=max_v)
                    .speed(speed)
                    .fixed_decimals(decimals)
                    .suffix(suffix),
            );
        });
    });
    let prev = ui.spacing().slider_width;
    ui.spacing_mut().slider_width = (ui.available_width() - 4.0).max(60.0);
    ui.add(egui::Slider::new(value, range).show_value(false));
    ui.spacing_mut().slider_width = prev;
    ui.add_space(2.5);
}

fn slider_usize(
    ui: &mut egui::Ui,
    label: &str,
    value: &mut usize,
    range: std::ops::RangeInclusive<usize>,
    unit: &str,
) {
    let min_v = *range.start();
    let max_v = *range.end();
    ui.horizontal(|ui| {
        ui.label(egui::RichText::new(label).size(11.3).color(TEXT_SECONDARY));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let suffix = if unit.is_empty() {
                String::new()
            } else {
                format!(" {}", unit)
            };
            ui.add(
                egui::DragValue::new(value)
                    .range(min_v..=max_v)
                    .speed(1.0)
                    .suffix(suffix),
            );
        });
    });
    let prev = ui.spacing().slider_width;
    ui.spacing_mut().slider_width = (ui.available_width() - 4.0).max(60.0);
    ui.add(egui::Slider::new(value, range).show_value(false));
    ui.spacing_mut().slider_width = prev;
    ui.add_space(2.5);
}

fn rail_button(ui: &mut egui::Ui, selected: bool, icon: StudioIcon, label: &str) -> bool {
    let desired = egui::vec2(ui.available_width(), 50.0);
    let (rect, resp) = ui.allocate_exact_size(desired, egui::Sense::click());
    let hovered = resp.hovered();

    let fill = if selected {
        egui::Color32::from_rgb(24, 54, 94)
    } else if hovered {
        egui::Color32::from_rgb(22, 30, 44)
    } else {
        egui::Color32::TRANSPARENT
    };
    let stroke = if selected {
        egui::Stroke::new(1.0, egui::Color32::from_rgb(66, 154, 245))
    } else if hovered {
        egui::Stroke::new(1.0, BORDER_CARD)
    } else {
        egui::Stroke::NONE
    };
    let icon_col = if selected {
        ACCENT_CYAN
    } else if hovered {
        TEXT_PRIMARY
    } else {
        TEXT_MUTED
    };
    let txt_col = if selected {
        egui::Color32::WHITE
    } else if hovered {
        TEXT_PRIMARY
    } else {
        TEXT_MUTED
    };

    let p = ui.painter();
    p.rect_filled(rect, 7.0, fill);
    if stroke != egui::Stroke::NONE {
        p.rect_stroke(rect, 7.0, stroke);
    }
    if selected {
        // Thanh chỉ thị dọc sáng bên mép trái kiểu VS Code / Isaac Sim
        let bar = egui::Rect::from_min_max(
            egui::pos2(rect.left() + 1.5, rect.top() + 9.0),
            egui::pos2(rect.left() + 4.5, rect.bottom() - 9.0),
        );
        p.rect_filled(bar, 2.0, ACCENT_CYAN);
    }

    let icon_rect = egui::Rect::from_center_size(
        egui::pos2(rect.center().x, rect.top() + 18.0),
        egui::vec2(18.0, 18.0),
    );
    paint_studio_icon(p, icon_rect, icon, icon_col);
    p.text(
        egui::pos2(rect.center().x, rect.bottom() - 10.5),
        egui::Align2::CENTER_CENTER,
        label,
        egui::FontId::proportional(10.0),
        txt_col,
    );

    resp.clicked()
}

fn toolbar_icon_btn(
    ui: &mut egui::Ui,
    selected: bool,
    icon: StudioIcon,
    label: &str,
    active_fill: egui::Color32,
    hover_tip: &str,
) -> bool {
    let text_w = if label.is_empty() { 0.0 } else { label.chars().count() as f32 * 6.2 + 8.0 };
    let desired = egui::vec2((24.0 + text_w).max(28.0), 26.0);
    let (rect, resp) = ui.allocate_exact_size(desired, egui::Sense::click());
    let hovered = resp.hovered();

    let fill = if selected {
        active_fill
    } else if hovered {
        egui::Color32::from_rgb(36, 48, 68)
    } else {
        egui::Color32::from_rgb(24, 31, 45)
    };
    let stroke = if selected {
        egui::Stroke::new(1.0, egui::Color32::from_rgba_unmultiplied(255, 255, 255, 70))
    } else if hovered {
        egui::Stroke::new(1.0, ACCENT_BLUE)
    } else {
        egui::Stroke::new(1.0, BORDER_SUBTLE)
    };
    let fg = if selected || hovered {
        egui::Color32::WHITE
    } else {
        TEXT_SECONDARY
    };

    let p = ui.painter();
    p.rect_filled(rect, 5.5, fill);
    p.rect_stroke(rect, 5.5, stroke);

    let icon_x = if label.is_empty() {
        rect.center().x
    } else {
        rect.left() + 13.0
    };
    paint_studio_icon(
        p,
        egui::Rect::from_center_size(egui::pos2(icon_x, rect.center().y), egui::vec2(13.0, 13.0)),
        icon,
        fg,
    );
    if !label.is_empty() {
        p.text(
            egui::pos2(rect.left() + 24.0, rect.center().y),
            egui::Align2::LEFT_CENTER,
            label,
            egui::FontId::proportional(11.0),
            fg,
        );
    }

    let resp = if hover_tip.is_empty() {
        resp
    } else {
        resp.on_hover_text(hover_tip)
    };
    resp.clicked()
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
    let Some(ctx) = contexts.try_ctx_mut() else {
        return;
    };
    if !sim.ui_theme_applied {
        apply_studio_theme(ctx);
        sim.ui_theme_applied = true;
    }

    // Reset nút giữ tên lửa ngang mỗi frame để không bao giờ bị kẹt
    sim.world.rocket.ui_side_hold_input = 0.0;
    sim.duck_ui_cmd_fwd = 0.0;
    sim.duck_ui_cmd_right = 0.0;
    sim.duck_ui_cmd_turn = 0.0;
    sim.duck_ui_cmd_alt = 0.0;
    if sim.duck_mode != crate::physics::robotics::duck_rocket::DuckControlMode::OnnxWalk {
        sim.duck_walk_until = 0.0;
    }

    // -------------------------------------------------------------------------
    // 1. TOP STUDIO TOOLBAR (46px — CHIA 3 CỤM RÕ RÀNG: CẢNH | TRANSPORT | CÔNG CỤ)
    // -------------------------------------------------------------------------
    egui::TopBottomPanel::top("studio_top_bar")
        .exact_height(46.0)
        .frame(
            egui::Frame::none()
                .fill(BG_SHELL)
                .inner_margin(egui::Margin::symmetric(10.0, 5.0))
                .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
        )
        .show(ctx, |ui| {
            ui.horizontal_centered(|ui| {
                // Brand mark gọn (vector cube + tên Studio)
                let (brand_rect, _) =
                    ui.allocate_exact_size(egui::vec2(18.0, 18.0), egui::Sense::hover());
                paint_studio_icon(ui.painter(), brand_rect, StudioIcon::Cube3D, ACCENT_CYAN);
                ui.label(
                    egui::RichText::new("PHYS 3D")
                        .strong()
                        .size(11.5)
                        .color(TEXT_PRIMARY),
                );
                ui.add_space(4.0);

                // Cụm 1: Chọn Kịch bản + Địa hình sàn nhanh
                toolbar_group_frame().show(ui, |ui| {
                    ui.horizontal(|ui| {
                        let current_preset = sim.active_experiment;
                        let mut picked_preset = current_preset;
                        egui::ComboBox::from_id_source("header_preset_combo")
                            .width(185.0)
                            .selected_text(
                                egui::RichText::new(current_preset.title())
                                    .size(11.2)
                                    .color(TEXT_PRIMARY),
                            )
                            .show_ui(ui, |ui| {
                                for preset in ExperimentPreset::ALL {
                                    ui.selectable_value(&mut picked_preset, preset, preset.title());
                                }
                            });
                        if picked_preset != current_preset {
                            sim.apply_experiment(picked_preset);
                        }

                        let cur_surf = sim.ground_surface;
                        let mut picked_surf = cur_surf;
                        egui::ComboBox::from_id_source("header_surface_combo")
                            .width(102.0)
                            .selected_text(
                                egui::RichText::new(format!("Sàn: {}", cur_surf.short_label()))
                                    .size(11.0)
                                    .color(surface_swatch_color(cur_surf)),
                            )
                            .show_ui(ui, |ui| {
                                for surf in GroundSurface::ALL {
                                    ui.selectable_value(&mut picked_surf, surf, surf.label());
                                }
                            });
                        if picked_surf != cur_surf {
                            sim.apply_ground_surface(picked_surf);
                        }
                    });
                });

                ui.add_space(2.0);

                // Cụm 2: Transport Điều khiển mô phỏng (Play/Pause · +1 · Reset · R · Tốc độ · Đồng hồ)
                toolbar_group_frame().show(ui, |ui| {
                    ui.horizontal(|ui| {
                        let (run_icon, run_label, run_fill) = if sim.is_running {
                            (StudioIcon::Pause, "Dừng", egui::Color32::from_rgb(198, 120, 24))
                        } else {
                            (StudioIcon::Play, "Chạy", egui::Color32::from_rgb(24, 152, 96))
                        };
                        if toolbar_icon_btn(
                            ui,
                            true,
                            run_icon,
                            run_label,
                            run_fill,
                            "Chạy / Tạm dừng (Space)",
                        ) {
                            sim.replay.scrubbing = false;
                            sim.is_running = !sim.is_running;
                        }

                        ui.add_enabled_ui(!sim.is_running, |ui| {
                            if toolbar_icon_btn(
                                ui,
                                false,
                                StudioIcon::Step,
                                "",
                                ACCENT_BLUE,
                                "Bước đơn +1 frame vật lý",
                            ) {
                                sim.step_once_requested = true;
                            }
                        });

                        if toolbar_icon_btn(
                            ui,
                            false,
                            StudioIcon::Reset,
                            "",
                            ACCENT_BLUE,
                            "Đưa về t=0 và Tạm dừng (0)",
                        ) {
                            sim.is_running = false;
                            sim.reset();
                        }

                        if ui
                            .add(
                                egui::Button::new(
                                    egui::RichText::new("Chạy lại")
                                        .size(11.0)
                                        .color(TEXT_PRIMARY),
                                )
                                .min_size(egui::vec2(54.0, 26.0)),
                            )
                            .on_hover_text("Reset và chạy ngay (R)")
                            .clicked()
                        {
                            sim.reset();
                            sim.is_running = true;
                        }

                        egui::ComboBox::from_id_source("top_speed_combo")
                            .width(54.0)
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

                        // Đồng hồ mô phỏng kèm chấm trạng thái
                        let (dot_r, _) =
                            ui.allocate_exact_size(egui::vec2(8.0, 8.0), egui::Sense::hover());
                        ui.painter().circle_filled(
                            dot_r.center(),
                            3.5,
                            if sim.is_running { ACCENT_GREEN } else { ACCENT_AMBER },
                        );
                        ui.label(
                            egui::RichText::new(format!("{:05.2}s", sim.world.time))
                                .monospace()
                                .strong()
                                .size(11.2)
                                .color(ACCENT_CYAN),
                        );
                    });
                });

                // Cụm 3 (Phải): Công cụ chuột có vector icon + Camera + Panel Thuộc tính
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let sel_tag = match sim.selected_object {
                        SelectedObject::None => "Chi tiết",
                        SelectedObject::RubberBall => "Cao su",
                        SelectedObject::GlassBall => "Thủy tinh",
                        SelectedObject::SoftBody => "Bóng mềm",
                        SelectedObject::Wheel => "Bánh xe",
                        SelectedObject::Rocket => "Tên lửa",
                        SelectedObject::Drone => "Drone",
                        SelectedObject::MicroDuck => "MicroDuck",
                        SelectedObject::SandboxBlock(_) => "Khối 3D",
                    };
                    if pill_btn(
                        ui,
                        sim.right_panel_open,
                        sel_tag,
                        egui::Color32::from_rgb(34, 114, 206),
                    ) {
                        sim.right_panel_open = !sim.right_panel_open;
                    }

                    ui.menu_button(egui::RichText::new("Camera").size(11.2), |ui| {
                        ui.set_min_width(195.0);
                        for (preset, name) in [
                            (CameraPreset::DefaultOverview, "Tổng quan 3D (F)"),
                            (CameraPreset::Side2D, "Nhìn ngang 2D"),
                            (CameraPreset::TopDown, "Từ trên xuống"),
                            (CameraPreset::WaterPoolClose, "Cận cảnh Hồ nước SPH"),
                            (CameraPreset::WheelTrack, "Cận cảnh Bánh xe"),
                            (CameraPreset::MicroDuckClose, "Cận cảnh MicroDuck 1:1"),
                            (CameraPreset::RoomHvacOverview, "Cận cảnh Phòng & Quạt CFD"),
                            (CameraPreset::ThermoLabClose, "Cận cảnh Áp suất & Nhiệt"),
                        ] {
                            if ui.button(name).clicked() {
                                sim.camera_preset_request = Some(preset);
                                ui.close_menu();
                            }
                        }
                    });

                    toolbar_group_frame().show(ui, |ui| {
                        ui.horizontal(|ui| {
                            if toolbar_icon_btn(
                                ui,
                                sim.mouse_tool == MouseTool::PlaceBlock,
                                StudioIcon::PlusCube,
                                "Đặt khối",
                                egui::Color32::from_rgb(186, 122, 28),
                                "Click lên sàn 3D để đặt khối Gazebo",
                            ) {
                                sim.mouse_tool = MouseTool::PlaceBlock;
                                sim.place_mode_active = true;
                                sim.active_section = Some(WorkspaceSection::Objects);
                            }
                            if toolbar_icon_btn(
                                ui,
                                sim.mouse_tool == MouseTool::GrabThrow,
                                StudioIcon::Hand,
                                "Cầm ném",
                                egui::Color32::from_rgb(28, 146, 98),
                                "Giữ chuột trái để nhấc và vẩy ném vật",
                            ) {
                                sim.mouse_tool = MouseTool::GrabThrow;
                                sim.place_mode_active = false;
                                sim.ghost_place_pos = None;
                            }
                            if toolbar_icon_btn(
                                ui,
                                sim.mouse_tool == MouseTool::SelectGizmo,
                                StudioIcon::Pointer,
                                "Chọn",
                                egui::Color32::from_rgb(34, 122, 210),
                                "Chọn vật thể và kéo Gizmo X/Y/Z",
                            ) {
                                sim.mouse_tool = MouseTool::SelectGizmo;
                                sim.place_mode_active = false;
                                sim.ghost_place_pos = None;
                            }
                        });
                    });
                });
            });
        });

    // -------------------------------------------------------------------------
    // 2. BOTTOM STATUS BAR (26px — CHỈ THỊ CHẾ ĐỘ + TELEMETRY NHANH)
    // -------------------------------------------------------------------------
    egui::TopBottomPanel::bottom("studio_status_bar")
        .exact_height(26.0)
        .frame(
            egui::Frame::none()
                .fill(BG_SHELL)
                .inner_margin(egui::Margin::symmetric(10.0, 3.0))
                .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
        )
        .show(ctx, |ui| {
            ui.horizontal_centered(|ui| {
                let (mode_tag, mode_col, hint) = match sim.mouse_tool {
                    MouseTool::SelectGizmo => (
                        "CHỌN",
                        ACCENT_BLUE,
                        if sim.selected_object != SelectedObject::None {
                            "Kéo mũi tên Gizmo X/Y/Z để dịch chuyển vật | Esc: Bỏ chọn"
                        } else {
                            "Click trái vào vật thể trong 3D để chỉnh | Chuột phải: Xoay | Cuộn: Zoom"
                        },
                    ),
                    MouseTool::GrabThrow => (
                        "CẦM NÉM",
                        ACCENT_GREEN,
                        "Giữ chuột trái lên vật để nhấc & vẩy ném | Cuộn chuột: Đẩy xa/gần",
                    ),
                    MouseTool::PlaceBlock => (
                        "ĐẶT KHỐI",
                        ACCENT_AMBER,
                        "Click trái lên sàn để đặt khối | Chuột phải: Thoát chế độ đặt khối",
                    ),
                };

                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(20, 32, 48))
                    .stroke(egui::Stroke::new(1.0, mode_col))
                    .rounding(4.0)
                    .inner_margin(egui::Margin::symmetric(6.0, 1.0))
                    .show(ui, |ui| {
                        ui.label(
                            egui::RichText::new(mode_tag)
                                .monospace()
                                .strong()
                                .size(9.5)
                                .color(mode_col),
                        );
                    });

                ui.label(egui::RichText::new(hint).size(10.8).color(TEXT_MUTED));

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let fps = sim.live_fps;
                    let fps_col = if fps >= 45.0 {
                        ACCENT_GREEN
                    } else if fps >= 25.0 {
                        ACCENT_AMBER
                    } else {
                        egui::Color32::from_rgb(245, 96, 78)
                    };
                    ui.label(
                        egui::RichText::new(format!("{:.0} FPS ({:.1}ms)", fps, sim.live_frame_ms))
                            .monospace()
                            .strong()
                            .size(10.2)
                            .color(fps_col),
                    );
                    ui.separator();

                    let cfd_tag = if sim.world.cfd.enabled && !sim.is_vacuum {
                        format!(
                            "CFD {}×{}×{} ({:.2}m)",
                            sim.world.cfd.nx, sim.world.cfd.ny, sim.world.cfd.nz, sim.world.cfd.dx
                        )
                    } else {
                        "CFD TẮT".to_string()
                    };
                    if ui
                        .add(
                            egui::Button::new(
                                egui::RichText::new(cfd_tag)
                                    .monospace()
                                    .size(10.0)
                                    .color(if sim.world.cfd.enabled && !sim.is_vacuum {
                                        ACCENT_GREEN
                                    } else {
                                        TEXT_MUTED
                                    }),
                            )
                            .frame(false),
                        )
                        .on_hover_text("Click để đổi nhanh độ mịn lưới CFD (Chuẩn 19k <-> Cao 65k <-> Siêu mịn 154k)")
                        .clicked()
                    {
                        let next_q = match sim.room_cfd_quality {
                            CfdGridQuality::Standard => CfdGridQuality::High,
                            CfdGridQuality::High => CfdGridQuality::Ultra,
                            CfdGridQuality::Ultra => CfdGridQuality::Standard,
                        };
                        sim.room_cfd_quality = next_q;
                        let env_copy = sim.world.env.clone();
                        let t_now = sim.world.time;
                        sim.world.cfd.set_quality(next_q, &env_copy, t_now);
                        sim.world.seed_cfd_for_scene();
                    }
                    ui.separator();

                    let temp_tag = if sim.world.room.enabled {
                        format!(
                            "Trong {:.1}°C / Ngoài {:.1}°C",
                            sim.world.room.metrics.avg_temp_c, sim.world.room.outdoor_temp_c
                        )
                    } else {
                        format!("{:.0}°C", sim.temperature_c)
                    };
                    ui.label(
                        egui::RichText::new(temp_tag)
                            .monospace()
                            .size(10.2)
                            .color(ACCENT_AMBER),
                    );
                    ui.separator();

                    let wind_tag = if sim.is_vacuum {
                        "Chân không (ρ=0)".to_string()
                    } else if !sim.enable_wind || sim.wind_speed < 0.1 {
                        "Lặng gió".to_string()
                    } else {
                        format!("{} · {:.1} m/s", sim.wind_flow_mode.label(), sim.wind_speed)
                    };
                    ui.label(
                        egui::RichText::new(wind_tag)
                            .monospace()
                            .size(10.2)
                            .color(ACCENT_CYAN),
                    );
                });
            });
        });

    // 2b. Gói 8 — THANH TUA THỜI GIAN & CHUYỂN ĐỘNG CHẬM (REPLAY SCRUBBING TIMELINE)
    if sim.show_replay_bar && !sim.replay.frames.is_empty() {
        egui::TopBottomPanel::bottom("studio_replay_bar")
            .exact_height(30.0)
            .frame(
                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(16, 22, 34))
                    .inner_margin(egui::Margin::symmetric(10.0, 3.0))
                    .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
            )
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    let rec_col = if sim.replay.scrubbing {
                        ACCENT_AMBER
                    } else if sim.replay.enabled {
                        egui::Color32::from_rgb(236, 72, 86)
                    } else {
                        TEXT_MUTED
                    };
                    let tag = if sim.replay.scrubbing { "REPLAY" } else { "REC" };
                    if ui
                        .add(
                            egui::Button::new(
                                egui::RichText::new(tag).monospace().strong().size(9.8).color(rec_col),
                            )
                            .min_size(egui::vec2(48.0, 20.0)),
                        )
                        .clicked()
                    {
                        if sim.replay.scrubbing {
                            sim.replay.scrubbing = false;
                        } else {
                            sim.replay.enabled = !sim.replay.enabled;
                        }
                    }

                    let max_idx = sim.replay.frames.len().saturating_sub(1);
                    if ui.small_button("< -1f").clicked() {
                        sim.replay.scrubbing = true;
                        sim.is_running = false;
                        sim.replay.cursor_idx = sim.replay.cursor_idx.saturating_sub(1);
                    }
                    if ui.small_button("+1f >").clicked() {
                        sim.replay.scrubbing = true;
                        sim.is_running = false;
                        sim.replay.cursor_idx = (sim.replay.cursor_idx + 1).min(max_idx);
                    }

                    let cur_t = sim.replay.current_frame().map(|f| f.time_s).unwrap_or(sim.world.time);
                    let max_t = sim.replay.frames.back().map(|f| f.time_s).unwrap_or(0.0);
                    ui.label(
                        egui::RichText::new(format!(
                            "{:05.2}s / {:05.2}s ({}f)",
                            cur_t,
                            max_t,
                            sim.replay.frames.len()
                        ))
                        .monospace()
                        .size(10.0)
                        .color(ACCENT_CYAN),
                    );

                    let prev_idx = sim.replay.cursor_idx;
                    let slider_w = (ui.available_width() - 250.0).max(110.0);
                    let prev_sw = ui.spacing().slider_width;
                    ui.spacing_mut().slider_width = slider_w;
                    let resp = ui.add(
                        egui::Slider::new(&mut sim.replay.cursor_idx, 0..=max_idx).show_value(false),
                    );
                    ui.spacing_mut().slider_width = prev_sw;
                    if resp.dragged() || sim.replay.cursor_idx != prev_idx {
                        sim.replay.scrubbing = true;
                        sim.is_running = false;
                    }

                    for &(spd, lbl) in &[(0.1, "0.1x"), (0.25, "0.25x"), (0.5, "0.5x"), (1.0, "1x")] {
                        if pill_btn(ui, (sim.time_scale - spd).abs() < 0.03, lbl, ACCENT_BLUE) {
                            sim.time_scale = spd;
                        }
                    }

                    if sim.replay.scrubbing {
                        if ui.small_button("Quay lại Live").clicked() {
                            sim.replay.scrubbing = false;
                            sim.replay.cursor_idx = max_idx;
                        }
                    }
                });
            });
    }

    // -------------------------------------------------------------------------
    // 3. LEFT ACTIVITY RAIL (74px — VECTOR ICON SẮC NÉT KIỂU BLENDER / ISAAC SIM)
    // -------------------------------------------------------------------------
    egui::SidePanel::left("studio_activity_rail")
        .exact_width(74.0)
        .resizable(false)
        .frame(
            egui::Frame::none()
                .fill(BG_SHELL)
                .inner_margin(egui::Margin::symmetric(5.0, 8.0))
                .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
        )
        .show(ctx, |ui| {
            let items = [
                (WorkspaceSection::Scenarios, StudioIcon::Scenarios, "Kịch bản"),
                (WorkspaceSection::Objects, StudioIcon::Cube3D, "Vật thể"),
                (WorkspaceSection::Environment, StudioIcon::WindEnv, "Môi trường"),
                (WorkspaceSection::RoomVentilation, StudioIcon::RoomPlan, "Phòng"),
                (WorkspaceSection::ThermoPressure, StudioIcon::RocketThermo, "Vật thể bay"),
                (WorkspaceSection::MicroDuck, StudioIcon::Cube3D, "MicroDuck"),
                (WorkspaceSection::FemStructure, StudioIcon::BeamFem, "Kết cấu"),
                (WorkspaceSection::LabSuite, StudioIcon::LabBench, "Kiểm nghiệm"),
                (WorkspaceSection::Settings, StudioIcon::Sliders, "Hiển thị"),
            ];
            for (sec, icon, label) in items {
                let is_open = sim.active_section == Some(sec);
                if rail_button(ui, is_open, icon, label) {
                    if is_open {
                        sim.active_section = None;
                    } else {
                        sim.active_section = Some(sec);
                        // Smart Setup theo Tab: XÓA SẠCH vật thể cũ trước khi mở tab mới để KHÔNG BAO GIỜ bị lưu hình chồng chéo!
                        match sec {
                            WorkspaceSection::RoomVentilation => {
                                if !sim.world.room.enabled {
                                    sim.clear_all_scene_modules();
                                    sim.world.room.enabled = true;
                                    sim.enable_cfd_solver = true;
                                    sim.is_vacuum = false;
                                    sim.enable_wind = true;
                                    sim.reset();
                                    sim.is_running = true;
                                }
                                // Tự động mở Panel Phải cho Thiết bị HVAC, Heatmap & Báo cáo MEP (chia 2 bên gọn gàng!)
                                sim.right_panel_open = true;
                                sim.right_panel_mode = RightPanelMode::Inspector;
                                sim.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
                            }
                            WorkspaceSection::FemStructure => {
                                if !sim.world.fem.enabled {
                                    sim.clear_all_scene_modules();
                                    sim.world.fem.enabled = true;
                                    let gravity = sim.gravity_y.abs() as f64;
                                    sim.world.fem.rebuild_mesh_and_solve(gravity);
                                    sim.reset();
                                }
                                sim.camera_preset_request = Some(CameraPreset::FemLabClose);
                            }
                            WorkspaceSection::ThermoPressure => {
                                if !sim.enable_rocket && !sim.enable_drone && !sim.enable_duck {
                                    let fv = sim.flying_vehicle;
                                    sim.apply_flying_vehicle(fv);
                                }
                            }
                            WorkspaceSection::MicroDuck => {
                                sim.flying_vehicle = FlyingVehicleKind::MicroDuckJetpack;
                                if !sim.enable_duck || sim.world.room.enabled || sim.world.fem.enabled {
                                    sim.clear_all_scene_modules();
                                    sim.enable_duck = true;
                                    sim.world.duck.enabled = true;
                                    sim.selected_object = SelectedObject::MicroDuck;
                                    sim.reset();
                                }
                                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                            }
                            _ => {}
                        }
                    }
                }
                ui.add_space(3.0);
            }

            ui.with_layout(egui::Layout::bottom_up(egui::Align::Center), |ui| {
                let cfd_on = sim.show_cfd_streamlines;
                if rail_button(ui, cfd_on, StudioIcon::Streamlines, "Dòng khí") {
                    sim.show_cfd_streamlines = !sim.show_cfd_streamlines;
                }
            });
        });

    // -------------------------------------------------------------------------
    // 4. LEFT WORKSPACE DRAWER (320px RỘNG RÃI, ĐẸP MẮT, KHÔNG CẮT CHỮ)
    // -------------------------------------------------------------------------
    if let Some(section) = sim.active_section {
        egui::SidePanel::left("studio_left_drawer")
            .resizable(true)
            .default_width(322.0)
            .min_width(290.0)
            .max_width(400.0)
            .frame(
                egui::Frame::none()
                    .fill(BG_PANEL)
                    .inner_margin(egui::Margin::same(10.0))
                    .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
            )
            .show(ctx, |ui| {
                egui::ScrollArea::vertical()
                    .id_source("left_drawer_scroll")
                    .auto_shrink([false, false])
                    .show(ui, |ui| match section {
                        WorkspaceSection::Scenarios => render_section_scenarios(ui, &mut sim),
                        WorkspaceSection::Objects => render_section_objects(ui, &mut sim),
                        WorkspaceSection::Environment => render_section_environment(ui, &mut sim),
                        WorkspaceSection::RoomVentilation => {
                            render_section_room_ventilation(ui, &mut sim)
                        }
                        WorkspaceSection::ThermoPressure => {
                            render_section_thermo_pressure(ui, &mut sim)
                        }
                        WorkspaceSection::MicroDuck => render_section_microduck_lab(ui, &mut sim),
                        WorkspaceSection::FemStructure => {
                            render_section_fem_structure(ui, &mut sim)
                        }
                        WorkspaceSection::LabSuite => render_section_lab_suite(ui, &mut sim),
                        WorkspaceSection::Settings => render_section_settings(ui, &mut sim),
                    });
            });
    }

    // -------------------------------------------------------------------------
    // 5. RIGHT CONTEXTUAL PANEL (THUỘC TÍNH VẬT | PHÂN TÍCH & ĐỒ THỊ)
    // -------------------------------------------------------------------------
    if sim.right_panel_open {
        egui::SidePanel::right("studio_right_panel")
            .resizable(true)
            .default_width(345.0)
            .min_width(305.0)
            .max_width(440.0)
            .frame(
                egui::Frame::none()
                    .fill(BG_PANEL)
                    .inner_margin(egui::Margin::same(10.0))
                    .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE)),
            )
            .show(ctx, |ui| {
                toolbar_group_frame().show(ui, |ui| {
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
                            "Phân tích & Đồ thị",
                        ) {
                            sim.right_panel_mode = RightPanelMode::Analytics;
                        }
                    });
                });
                ui.add_space(6.0);

                egui::ScrollArea::vertical()
                    .id_source("right_panel_scroll")
                    .auto_shrink([false, false])
                    .show(ui, |ui| match sim.right_panel_mode {
                        RightPanelMode::Inspector => render_inspector_panel(ui, &mut sim),
                        RightPanelMode::Analytics => render_analytics_panel(ui, &mut sim),
                    });
            });
    }

    // QUAN TRỌNG: Gọi sync_live_params() SAU CẢ Left Drawer lẫn Right Panel để MỌI nút bấm & nút giữ RC (W/A/S/D/U/J/Q/E) trong MicroDuck nhận lệnh ngay trong cùng frame!
    sim.sync_live_params();
}

fn surface_swatch_color(surf: GroundSurface) -> egui::Color32 {
    match surf {
        GroundSurface::Concrete => egui::Color32::from_rgb(168, 186, 212),
        GroundSurface::ShallowWater => egui::Color32::from_rgb(76, 214, 246),
        GroundSurface::SlipperyIce => egui::Color32::from_rgb(186, 232, 255),
        GroundSurface::GrassTurf => egui::Color32::from_rgb(104, 214, 118),
        GroundSurface::SandMud => egui::Color32::from_rgb(228, 188, 122),
        GroundSurface::WetAsphalt => egui::Color32::from_rgb(138, 162, 198),
    }
}

fn render_surface_selector_ui(ui: &mut egui::Ui, sim: &mut SimState) {
    ui.horizontal(|ui| {
        ui.strong("Địa hình mặt sàn (Vật lý thật)");
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            ui.label(
                egui::RichText::new(sim.ground_surface.short_label())
                    .strong()
                    .size(11.0)
                    .color(surface_swatch_color(sim.ground_surface)),
            );
        });
    });
    ui.add_space(4.0);

    let mut picked = sim.ground_surface;
    ui.columns(2, |cols| {
        for (idx, surf) in GroundSurface::ALL.iter().enumerate() {
            let active = sim.ground_surface == *surf;
            let accent = surface_swatch_color(*surf);
            let fill = if active {
                egui::Color32::from_rgb(28, 58, 96)
            } else {
                egui::Color32::from_rgb(24, 31, 44)
            };
            let stroke_col = if active {
                accent
            } else {
                egui::Color32::from_rgb(44, 56, 76)
            };
            let btn = egui::Button::new(
                egui::RichText::new(surf.label())
                    .size(11.0)
                    .color(if active { egui::Color32::WHITE } else { accent }),
            )
            .fill(fill)
            .stroke(egui::Stroke::new(if active { 1.3 } else { 1.0 }, stroke_col))
            .rounding(5.0);
            if cols[idx % 2]
                .add_sized([cols[idx % 2].available_width(), 24.0], btn)
                .clicked()
            {
                picked = *surf;
            }
            cols[idx % 2].add_space(3.0);
        }
    });
    if picked != sim.ground_surface {
        sim.apply_ground_surface(picked);
    }

    let spec = sim.ground_surface.spec();
    let e_label = if spec.youngs_modulus_pa >= 1.0e9 {
        format!("{:.0} GPa", spec.youngs_modulus_pa / 1.0e9)
    } else {
        format!("{:.0} MPa", spec.youngs_modulus_pa / 1.0e6)
    };
    let extra = if spec.water_depth_m > 0.0 {
        format!(" | h_nước={:.0}cm", spec.water_depth_m * 100.0)
    } else if spec.surface_damping > 0.0 {
        format!(" | Cản mềm={:.1}", spec.surface_damping)
    } else {
        String::new()
    };
    ui.label(
        egui::RichText::new(format!(
            "μ={:.2} | e={:.2} | C_rr={:.3} | E={}{}",
            spec.friction, spec.restitution, spec.rolling_resistance_crr, e_label, extra
        ))
        .monospace()
        .size(10.0)
        .color(egui::Color32::from_rgb(162, 196, 232)),
    );
    ui.label(
        egui::RichText::new(sim.ground_surface.desc())
            .size(10.0)
            .color(egui::Color32::from_rgb(142, 158, 182)),
    );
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
    let groups: [(&str, &str, &[ExperimentPreset]); 5] = [
        (
            "scen_grp_mech",
            "Cơ học, Va chạm & Bánh xe",
            &[
                ExperimentPreset::ProjectileWind,
                ExperimentPreset::VacuumGalileo,
                ExperimentPreset::HertzGlassFracture,
                ExperimentPreset::MagnusCurve,
                ExperimentPreset::XpbdSoftBodyLab,
                ExperimentPreset::PacejkaWheelLab,
            ],
        ),
        (
            "scen_grp_fluid",
            "Chất lỏng SPH & Phòng CFD",
            &[
                ExperimentPreset::SphWaterPool,
                ExperimentPreset::RoomFansCfd,
            ],
        ),
        (
            "scen_grp_aero",
            "Robot & Thiết bị bay",
            &[
                ExperimentPreset::RocketHopper,
                ExperimentPreset::QuadcopterWindLab,
                ExperimentPreset::MicroDuckJetpack,
                ExperimentPreset::MicroDuckBambooCopter,
                ExperimentPreset::MicroDuckWingsGlider,
            ],
        ),
        (
            "scen_grp_thermo",
            "Tên lửa Siêu thanh & Kết cấu FEM",
            &[
                ExperimentPreset::ThermoPressureLab,
                ExperimentPreset::FemStructureLab,
            ],
        ),
        (
            "scen_grp_full",
            "Tổng hợp toàn hệ",
            &[ExperimentPreset::FullSandbox],
        ),
    ];

    for (gid, gtitle, list) in groups {
        let has_active = list.contains(&sim.active_experiment);
        let badge = format!("{} bài", list.len());
        collapsible_section_card(ui, gid, gtitle, &badge, has_active || gid == "scen_grp_fluid", |ui| {
            for &preset in list {
                let selected = sim.active_experiment == preset;
                let frame = egui::Frame::none()
                    .fill(if selected {
                        egui::Color32::from_rgb(26, 52, 88)
                    } else {
                        BG_RECESSED
                    })
                    .stroke(egui::Stroke::new(
                        if selected { 1.3 } else { 1.0 },
                        if selected { ACCENT_BLUE } else { BORDER_SUBTLE },
                    ))
                    .rounding(6.0)
                    .inner_margin(egui::Margin::symmetric(8.0, 5.5));

                if frame
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(
                            egui::RichText::new(preset.title())
                                .strong()
                                .size(11.3)
                                .color(if selected { egui::Color32::WHITE } else { TEXT_PRIMARY }),
                        );
                        ui.label(
                            egui::RichText::new(preset.desc())
                                .size(10.0)
                                .color(TEXT_MUTED),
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
        });
        ui.add_space(5.0);
    }

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Công trình & Vật cản trên sân");
        ui.add_space(4.0);
        let presets = [
            (MapPreset::FlatGround, "Sân thoáng"),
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
            sim.apply_ground_surface(GroundSurface::Concrete);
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
                sim.world.springs.clear();
                if matches!(sim.selected_object, SelectedObject::SandboxBlock(_)) {
                    sim.selected_object = SelectedObject::None;
                }
            }
        }
    });

    // Hệ Lò xo – Giảm chấn (Hooke + Kelvin–Voigt có ngưỡng đứt thật)
    ui.add_space(6.0);
    let sp_badge = format!("{} lò xo", sim.world.springs.len());
    collapsible_section_card(
        ui,
        "sandbox_springs_card",
        "Lò xo – Giảm chấn & Khớp treo",
        &sp_badge,
        false,
        |ui| {
            slider_f32(ui, "Độ cứng k", &mut sim.spring_stiffness_k, 10.0..=600.0, 0, "N/m");
            slider_f32(ui, "Giảm chấn c", &mut sim.spring_damping_c, 0.0..=30.0, 1, "N·s/m");
            slider_f32(
                ui,
                "Lực căng đứt F_max",
                &mut sim.spring_max_tension_n,
                30.0..=2000.0,
                0,
                "N",
            );
            ui.add_space(3.0);
            ui.columns(2, |cols| {
                if cols[0]
                    .add_sized([cols[0].available_width(), 25.0], egui::Button::new("Con lắc lò xo"))
                    .clicked()
                {
                    sim.spawn_spring_pendulum();
                }
                if cols[1]
                    .add_sized([cols[1].available_width(), 25.0], egui::Button::new("Cầu treo đàn hồi"))
                    .clicked()
                {
                    sim.spawn_elastic_bridge();
                }
            });
            ui.add_space(3.0);
            ui.columns(2, |cols| {
                if cols[0]
                    .add_sized([cols[0].available_width(), 24.0], egui::Button::new("Treo vật đang chọn"))
                    .clicked()
                {
                    sim.attach_spring_to_selected();
                }
                if cols[1]
                    .add_sized([cols[1].available_width(), 24.0], egui::Button::new("Xóa lò xo"))
                    .clicked()
                {
                    sim.world.springs.clear();
                }
            });
            if !sim.world.springs.is_empty() {
                let broken_cnt = sim.world.springs.iter().filter(|s| s.broken).count();
                let peak_f = sim
                    .world
                    .springs
                    .iter()
                    .map(|s| s.current_force_n.abs())
                    .fold(0.0_f32, f32::max);
                ui.monospace(format!(
                    "Lực đỉnh: {:.1} N | Đứt: {}/{}",
                    peak_f,
                    broken_cnt,
                    sim.world.springs.len()
                ));
            }
        },
    );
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
                    if sim.wind_speed < 0.5 {
                        sim.wind_speed = 10.0;
                    }
                    sim.show_wind_mask = true;
                    sim.show_cfd_streamlines = true;
                    sim.is_running = true;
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
            if sim.enable_cfd_solver {
                ui.add_space(3.0);
                ui.label(
                    egui::RichText::new("Mật độ lưới CFD 3D (Red-Black SOR + LES):")
                        .size(10.5)
                        .color(egui::Color32::from_rgb(154, 180, 212)),
                );
                let q_accent = egui::Color32::from_rgb(36, 156, 132);
                let mut new_q = sim.room_cfd_quality;
                ui.horizontal_wrapped(|ui| {
                    for q in [
                        CfdGridQuality::Standard,
                        CfdGridQuality::High,
                        CfdGridQuality::Ultra,
                    ] {
                        if pill_btn(ui, sim.room_cfd_quality == q, q.label(), q_accent) {
                            new_q = q;
                        }
                    }
                });
                if new_q != sim.room_cfd_quality {
                    sim.room_cfd_quality = new_q;
                    let env_copy = sim.world.env.clone();
                    let t_now = sim.world.time;
                    sim.world.cfd.set_quality(new_q, &env_copy, t_now);
                    sim.world.seed_cfd_for_scene();
                }
                ui.monospace(format!(
                    "{}×{}×{} = {} ô | dx={:.2}m | |∇·u|={:.3}/s",
                    sim.world.cfd.nx,
                    sim.world.cfd.ny,
                    sim.world.cfd.nz,
                    sim.world.cfd.cell_count(),
                    sim.world.cfd.dx,
                    sim.world.cfd.last_divergence_rms
                ));
            }
        });
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Gió giật 1-Cosine (Hàng không) & Cột khí nóng Thermals");
        ui.add_space(3.0);
        ui.horizontal(|ui| {
            ui.checkbox(&mut sim.gust_enabled, "Bật gió giật 1-Cosine");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Bắn cú gió giật ngay!").clicked() {
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.gust_enabled = true;
                    sim.gust_trigger_time = sim.world.time;
                    sim.show_wind_mask = true;
                    sim.is_running = true;
                }
            });
        });
        if sim.gust_enabled {
            slider_f32(ui, "Biên độ giật V_m", &mut sim.gust_amplitude_mps, 2.0..=35.0, 1, "m/s");
            slider_f32(ui, "Nửa bước sóng giật d_m", &mut sim.gust_length_m, 1.5..=14.0, 1, "m");
            slider_f32(ui, "Hướng sóng giật", &mut sim.gust_azimuth_deg, 0.0..=360.0, 0, "°");
        }
        ui.separator();
        ui.checkbox(&mut sim.thermal_enabled, "Cột khí nóng bốc lên (Thermals cho UAV / Chim lượn)");
        if sim.thermal_enabled {
            slider_f32(ui, "Vận tốc bốc lên w_max", &mut sim.thermal_max_updraft_mps, 1.0..=12.0, 1, "m/s");
            slider_f32(ui, "Bán kính cột nhiệt R_t", &mut sim.thermal_radius_m, 1.0..=8.0, 1, "m");
            ui.horizontal(|ui| {
                ui.label("Tâm cột (X, Z):");
                ui.add(egui::DragValue::new(&mut sim.thermal_center_x).speed(0.2).prefix("X "));
                ui.add(egui::DragValue::new(&mut sim.thermal_center_z).speed(0.2).prefix("Z "));
            });
        }
    });

    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Trọng trường & Khí quyển Đa hành tinh (ISA 2 tầng)");
        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            for pl in PlanetAtmosphere::ALL {
                if pill_btn(ui, sim.planet == pl, pl.label(), ACCENT_BLUE) {
                    sim.apply_planet(pl);
                }
            }
            if ui.small_button("0g").clicked() {
                sim.enable_gravity = false;
            }
        });
        ui.add_space(4.0);
        let env_now = sim.world.env.sample(Vector::new(0.0, 1.5, 0.0), Vector::zeros(), sim.world.time);
        ui.monospace(format!(
            "P={:.1} kPa | T={:.1} K | ρ={:.4} kg/m³",
            env_now.pressure_pa * 1e-3,
            env_now.temp_k,
            env_now.rho
        ));
        ui.monospace(format!(
            "Âm thanh a={:.1} m/s | Nhớt μ={:.2e} Pa·s | γ={:.2}",
            env_now.speed_of_sound, env_now.viscosity, env_now.gamma
        ));
        ui.add_space(4.0);
        ui.add_enabled_ui(sim.enable_gravity, |ui| {
            slider_f32(ui, "Gia tốc trọng trường g_Y", &mut sim.gravity_y, -20.0..=-0.5, 2, "m/s²");
            ui.checkbox(
                &mut sim.enable_orbital_gravity,
                "Trọng trường Cầu + Độ dẹt J2 + Coriolis (Tên lửa tầm cao)",
            );
            if sim.enable_orbital_gravity {
                slider_f32(ui, "Vĩ độ phóng φ", &mut sim.orbital_latitude_deg, -90.0..=90.0, 0, "°");
                slider_f32(ui, "Độ cao quỹ đạo giả lập", &mut sim.orbital_altitude_offset_km, 0.0..=400.0, 0, "km");
            }
        });
        ui.checkbox(&mut sim.is_vacuum, "Chân không (ρ = 0)");
        ui.add_enabled_ui(!sim.is_vacuum, |ui| {
            slider_f32(ui, "Nhiệt độ không khí", &mut sim.temperature_c, -90.0..=50.0, 0, "°C");
            slider_f32(ui, "Mật độ không khí ρ", &mut sim.air_density, 0.01..=5.0, 3, "kg/m³");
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
            let prev_wind = sim.enable_wind;
            toggle_chip(ui, &mut sim.enable_gravity, "Trọng lực", blue);
            toggle_chip(ui, &mut sim.enable_drag, "Cản khí", blue);
            toggle_chip(ui, &mut sim.enable_wind, "Lực gió", blue);
            toggle_chip(ui, &mut sim.enable_magnus, "Magnus", blue);
            toggle_chip(ui, &mut sim.enable_buoyancy, "Ác-si-mét", blue);
            toggle_chip(ui, &mut sim.enable_friction, "Ma sát", blue);
            if !prev_wind && sim.enable_wind {
                sim.is_vacuum = false;
                if sim.wind_speed < 0.5 {
                    sim.wind_speed = 10.0;
                }
                sim.show_wind_mask = true;
                sim.show_cfd_streamlines = true;
            }
        });
        let scene_empty = !sim.enable_rubber
            && !sim.enable_glass
            && !sim.enable_soft_body
            && !sim.enable_wheel
            && !sim.enable_rocket
            && !sim.enable_drone
            && !sim.enable_duck
            && !sim.world.room.enabled
            && !sim.world.fem.enabled
            && !sim.world.fluid.enabled
            && sim.world.sandbox_bodies.is_empty();
        if scene_empty {
            ui.add_space(4.0);
            if ui
                .add_sized(
                    [ui.available_width(), 24.0],
                    egui::Button::new("Thả nhanh Bóng Cao su vào cảnh để thử Gió & Lực"),
                )
                .clicked()
            {
                sim.enable_rubber = true;
                sim.show_custom_trajectory = true;
                sim.show_no_force_line = true;
                sim.reset();
                sim.selected_object = SelectedObject::RubberBall;
                sim.is_running = true;
            }
        }
        ui.separator();
        render_surface_selector_ui(ui, sim);
        ui.add_space(4.0);
        ui.label(
            egui::RichText::new("Màu nền sàn khu vực phòng:")
                .size(10.5)
                .color(egui::Color32::from_rgb(154, 180, 212)),
        );
        let fl_accent = egui::Color32::from_rgb(52, 134, 214);
        ui.horizontal_wrapped(|ui| {
            for st in RoomFloorStyle::ALL {
                if pill_btn(ui, sim.room_floor_style == st, st.label(), fl_accent) {
                    sim.room_floor_style = st;
                }
            }
        });
        ui.add_space(4.0);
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
        ui.add_space(3.0);
        ui.label(
            egui::RichText::new("Mật độ lưới CFD 3D:")
                .size(10.5)
                .color(egui::Color32::from_rgb(154, 180, 212)),
        );
        let q_accent = egui::Color32::from_rgb(36, 156, 132);
        let mut new_q = sim.room_cfd_quality;
        ui.horizontal_wrapped(|ui| {
            for q in [
                CfdGridQuality::Standard,
                CfdGridQuality::High,
                CfdGridQuality::Ultra,
            ] {
                if pill_btn(ui, sim.room_cfd_quality == q, q.label(), q_accent) {
                    new_q = q;
                }
            }
        });
        if new_q != sim.room_cfd_quality {
            sim.room_cfd_quality = new_q;
            let env_copy = sim.world.env.clone();
            let t_now = sim.world.time;
            sim.world.cfd.set_quality(new_q, &env_copy, t_now);
            sim.world.seed_cfd_for_scene();
        }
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
    // Khi đang ở Tab Phòng (hoặc Phòng đang bật & không chọn vật thể riêng): Panel Phải hiển thị Thiết bị HVAC, Heatmap, Đo đạc & Báo cáo MEP!
    if sim.world.room.enabled
        && (sim.active_section == Some(WorkspaceSection::RoomVentilation)
            || sim.selected_object == SelectedObject::None)
    {
        render_room_right_panel(ui, sim);
        return;
    }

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

        let batt_col = if dk.battery_fraction() < 0.2 {
            egui::Color32::from_rgb(228, 66, 66)
        } else {
            egui::Color32::from_rgb(56, 196, 146)
        };
        draw_progress_bar(
            ui,
            dk.battery_fraction(),
            batt_col,
            &format!(
                "Pin LiPo {:.2}/{:.2} Wh ({:.0}%) · {:.0} W",
                dk.battery_energy_wh,
                dk.initial_battery_wh,
                dk.battery_fraction() * 100.0,
                dk.battery_power_w
            ),
        );

        if dk.parachute_deploy_frac > 0.02 {
            let f_chute = dk.parachute_force_vec.norm();
            let flare_tag = if dk.parachute_flare_active { " | FLARE" } else { "" };
            draw_progress_bar(
                ui,
                dk.parachute_deploy_frac,
                egui::Color32::from_rgb(248, 108, 38),
                &format!(
                    "Dù Ram-Air {:.0}% · F_dù {:.1} N{}",
                    dk.parachute_deploy_frac * 100.0,
                    f_chute,
                    flare_tag
                ),
            );
        }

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

        // Telemetry CHONG CHONG TRE & CANH ROBOT CAM (hien ngay khi bat — 100% vat ly thuc)
        if dk.cfg.bamboo_enabled {
            let b_frac = (dk.bamboo_rpm / dk.cfg.bamboo_max_rpm.max(1.0)).clamp(0.0, 1.0);
            let mode_tag = if dk.cfg.bamboo_coaxial { "Đồng trục 2 tầng" } else { "1 cánh đơn" };
            draw_progress_bar(
                ui,
                b_frac,
                egui::Color32::from_rgb(248, 206, 46),
                &format!(
                    "Chong chóng ({}) · {:5.0} RPM · {:4.1}/{:4.1} N",
                    mode_tag, dk.bamboo_rpm, dk.bamboo_thrust_n, dk.bamboo_max_avail_thrust_n
                ),
            );
            ui.monospace(format!(
                "T = Ct·ρ·n²·D⁴ | P={:.0} W | τ_Yaw={:+.3} N·m | GE x{:.2}",
                dk.bamboo_power_w, dk.bamboo_reaction_torque_nm, dk.bamboo_ground_effect_factor
            ));
        }
        if dk.cfg.wings_enabled {
            let weight_n = (dk.total_mass() * sim.gravity_y.abs().max(0.1)).max(0.1);
            let lift_y = dk.wings_lift_vec.y;
            let lw_ratio = lift_y / weight_n;
            let full_span_m =
                2.0 * (dk.cfg.wings_area_each_m2 / dk.cfg.wings_chord_m.max(0.04)) + 0.08;
            ui.monospace(format!(
                "Cánh gọn {:.2}m ({:.1}Hz) | Hãm/Nâng {:+.1}/{:.1}N (L/W={:.2})",
                full_span_m,
                dk.wings_live_hz,
                lift_y,
                weight_n,
                lw_ratio,
            ));
        }
    });

    ui.add_space(6.0);
    let ensure_duck_active = |sim: &mut SimState, refill: bool| {
        sim.enable_duck = true;
        sim.world.duck.enabled = true;
        sim.replay.scrubbing = false;
        if sim.world.duck.handle.is_none() {
            sim.reset();
        }
        if refill {
            if sim.world.duck.fuel_mass < 0.02 {
                sim.world.duck.fuel_mass = sim.duck_cfg.fuel_mass_kg.max(0.15);
                sim.world.duck.initial_fuel_mass = sim.world.duck.fuel_mass;
                sim.world.duck.fuel_empty = false;
            }
            if sim.world.duck.battery_energy_wh < 0.2 {
                sim.world.duck.battery_energy_wh = sim.duck_cfg.battery_capacity_wh.max(2.0);
                sim.world.duck.initial_battery_wh = sim.world.duck.battery_energy_wh;
                sim.world.duck.battery_empty = false;
            }
        }
        sim.is_running = true;
    };
    section_card().show(ui, |ui| {
        ui.strong("Phụ kiện gắn trên MicroDuck (Lưu tại config.toml)");
        ui.add_space(3.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Chỉ 4 Tên lửa").clicked() {
                sim.duck_cfg.boot_enabled = true;
                sim.duck_cfg.back_enabled = true;
                sim.duck_cfg.bamboo_enabled = false;
                sim.duck_cfg.wings_enabled = false;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.enable_position_hold = true;
                sim.duck_cfg.target_y_m = sim.duck_cfg.target_y_m.max(1.0);
                sim.duck_mode = DuckControlMode::JetpackFlight;
                ensure_duck_active(sim, true);
            }
            if ui.small_button("Chỉ Chong chóng").clicked() {
                sim.duck_cfg.boot_enabled = false;
                sim.duck_cfg.back_enabled = false;
                sim.duck_cfg.bamboo_enabled = true;
                sim.duck_cfg.wings_enabled = false;
                sim.duck_mode = DuckControlMode::BambooCopterFlight;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.enable_position_hold = true;
                sim.duck_cfg.target_y_m = sim.duck_cfg.target_y_m.max(1.0);
                ensure_duck_active(sim, true);
            }
            if ui.small_button("Chỉ Cánh Robot").clicked() {
                sim.duck_cfg.boot_enabled = false;
                sim.duck_cfg.back_enabled = false;
                sim.duck_cfg.bamboo_enabled = false;
                sim.duck_cfg.wings_enabled = true;
                sim.duck_cfg.wings_auto_spread = false;
                sim.duck_cfg.wings_spread_deg = 88.0;
                sim.duck_mode = DuckControlMode::BalanceStand;
                ensure_duck_active(sim, false);
            }
            if ui.small_button("Chong chóng + Cánh").clicked() {
                sim.duck_cfg.boot_enabled = false;
                sim.duck_cfg.back_enabled = false;
                sim.duck_cfg.bamboo_enabled = true;
                sim.duck_cfg.wings_enabled = true;
                sim.duck_mode = DuckControlMode::BambooCopterFlight;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.enable_position_hold = true;
                sim.duck_cfg.target_y_m = sim.duck_cfg.target_y_m.max(1.0);
                ensure_duck_active(sim, true);
            }
            if ui.small_button("Tên lửa + Cánh lượn").clicked() {
                sim.duck_cfg.boot_enabled = true;
                sim.duck_cfg.back_enabled = true;
                sim.duck_cfg.bamboo_enabled = false;
                sim.duck_cfg.wings_enabled = true;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.target_y_m = sim.duck_cfg.target_y_m.max(1.0);
                sim.duck_mode = DuckControlMode::JetpackFlight;
                ensure_duck_active(sim, true);
            }
            if ui.small_button("Đủ 4 phụ kiện").clicked() {
                sim.duck_cfg.boot_enabled = true;
                sim.duck_cfg.back_enabled = true;
                sim.duck_cfg.bamboo_enabled = true;
                sim.duck_cfg.wings_enabled = true;
                ensure_duck_active(sim, true);
            }
        });
        ui.add_space(3.0);
        ui.columns(2, |cols| {
            cols[0].checkbox(&mut sim.duck_cfg.bamboo_enabled, "Chong chóng tre (Đầu)");
            cols[1].checkbox(&mut sim.duck_cfg.wings_enabled, "Cánh Robot Cam (Sườn)");
        });
        ui.columns(2, |cols| {
            cols[0].checkbox(&mut sim.duck_cfg.boot_enabled, "Tên lửa Chân (2 bên)");
            cols[1].checkbox(&mut sim.duck_cfg.back_enabled, "Tên lửa Lưng (Jetpack)");
        });

        if sim.duck_cfg.bamboo_enabled {
            ui.separator();
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    egui::RichText::new("Mẫu thực tế:")
                        .size(10.5)
                        .color(egui::Color32::from_rgb(248, 206, 86)),
                );
                if ui.small_button("Doraemon 1 cánh (Không đủ lực)").clicked() {
                    sim.duck_cfg.bamboo_coaxial = false;
                    sim.duck_cfg.bamboo_rotor_radius_m = 0.065;
                    sim.duck_cfg.bamboo_max_rpm = 9500.0;
                    sim.duck_mode = DuckControlMode::BambooCopterFlight;
                    ensure_duck_active(sim, true);
                }
                if ui.small_button("FPV 1 cánh 32k RPM (Xoay tít!)").clicked() {
                    sim.duck_cfg.bamboo_coaxial = false;
                    sim.duck_cfg.bamboo_rotor_radius_m = 0.065;
                    sim.duck_cfg.bamboo_max_rpm = 32000.0;
                    sim.duck_mode = DuckControlMode::BambooCopterFlight;
                    ensure_duck_active(sim, true);
                }
                if ui.small_button("Đồng trục 29cm (Bay ổn định)").clicked() {
                    sim.duck_cfg.bamboo_coaxial = true;
                    sim.duck_cfg.bamboo_rotor_radius_m = 0.145;
                    sim.duck_cfg.bamboo_max_rpm = 8500.0;
                    sim.duck_mode = DuckControlMode::BambooCopterFlight;
                    ensure_duck_active(sim, true);
                }
            });
            ui.checkbox(
                &mut sim.duck_cfg.bamboo_coaxial,
                "Đồng trục 2 tầng quay ngược chiều (Triệt mô-men xoay Yaw)",
            );
            slider_f32(
                ui,
                "Ga thủ công chong chóng",
                &mut sim.duck_manual_bamboo,
                0.0..=1.0,
                2,
                "",
            );
            slider_f32(
                ui,
                "Bán kính cánh R (D=2R)",
                &mut sim.duck_cfg.bamboo_rotor_radius_m,
                0.04..=0.28,
                3,
                "m",
            );
            slider_f32(
                ui,
                "Tốc độ cực đại RPM",
                &mut sim.duck_cfg.bamboo_max_rpm,
                2000.0..=38000.0,
                0,
                "rpm",
            );
            ui.checkbox(
                &mut sim.duck_cfg.bamboo_ground_effect,
                "Hiệu ứng mặt đất (Ground Effect) chong chóng",
            );
        }

        if sim.duck_cfg.wings_enabled {
            ui.separator();
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    egui::RichText::new("Thử nghiệm Cánh:")
                        .size(10.5)
                        .color(egui::Color32::from_rgb(248, 206, 86)),
                );
                if ui.small_button("Thả lượn 2.2m (Gió 12)").clicked() {
                    sim.duck_cfg.boot_enabled = false;
                    sim.duck_cfg.back_enabled = false;
                    sim.duck_cfg.bamboo_enabled = false;
                    sim.duck_cfg.wings_enabled = true;
                    sim.duck_cfg.wings_auto_spread = false;
                    sim.duck_cfg.wings_spread_deg = 88.0;
                    sim.duck_cfg.wings_area_each_m2 = 0.036;
                    sim.duck_cfg.wings_chord_m = 0.095;
                    sim.duck_cfg.wings_flap_hz = 4.2;
                    sim.duck_cfg.wings_flap_amp_deg = 22.0;
                    sim.duck_cfg.spawn_y_m = 2.2;
                    sim.duck_mode = DuckControlMode::BalanceStand;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 12.0;
                    sim.wind_azimuth_deg = 180.0;
                    sim.reset();
                    sim.is_running = true;
                }
                if ui.small_button("Hầm gió 16 m/s (Từ sàn)").clicked() {
                    sim.duck_cfg.boot_enabled = false;
                    sim.duck_cfg.back_enabled = false;
                    sim.duck_cfg.bamboo_enabled = false;
                    sim.duck_cfg.wings_enabled = true;
                    sim.duck_cfg.wings_auto_spread = false;
                    sim.duck_cfg.wings_spread_deg = 88.0;
                    sim.duck_cfg.wings_area_each_m2 = 0.036;
                    sim.duck_cfg.wings_chord_m = 0.095;
                    sim.duck_cfg.spawn_y_m = 0.138;
                    sim.duck_mode = DuckControlMode::BalanceStand;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 16.0;
                    sim.wind_azimuth_deg = 180.0;
                    sim.reset();
                    sim.is_running = true;
                }
                if ui.small_button("Lặng gió 0 m/s (Cánh nhỏ)").clicked() {
                    sim.duck_cfg.boot_enabled = false;
                    sim.duck_cfg.back_enabled = false;
                    sim.duck_cfg.bamboo_enabled = false;
                    sim.duck_cfg.wings_enabled = true;
                    sim.duck_cfg.wings_auto_spread = false;
                    sim.duck_cfg.wings_spread_deg = 88.0;
                    sim.duck_cfg.wings_area_each_m2 = 0.036;
                    sim.duck_cfg.wings_chord_m = 0.095;
                    sim.duck_cfg.wings_flap_hz = 4.2;
                    sim.duck_cfg.wings_flap_amp_deg = 22.0;
                    sim.duck_cfg.spawn_y_m = 0.138;
                    sim.duck_mode = DuckControlMode::BalanceStand;
                    sim.wind_speed = 0.0;
                    sim.reset();
                    sim.is_running = true;
                }
                if ui.small_button("Thả đập cánh 5m (Hãm rơi & Lái)").clicked() {
                    sim.duck_cfg.boot_enabled = false;
                    sim.duck_cfg.back_enabled = false;
                    sim.duck_cfg.bamboo_enabled = false;
                    sim.duck_cfg.wings_enabled = true;
                    sim.duck_cfg.wings_auto_spread = false;
                    sim.duck_cfg.wings_spread_deg = 85.0;
                    sim.duck_cfg.wings_enable_flap = true;
                    sim.duck_cfg.wings_area_each_m2 = 0.026;
                    sim.duck_cfg.wings_chord_m = 0.090;
                    sim.duck_cfg.wings_aspect_ratio = 3.2;
                    sim.duck_cfg.wings_dihedral_deg = 14.0;
                    sim.duck_cfg.wings_flap_hz = 7.2;
                    sim.duck_cfg.wings_flap_amp_deg = 40.0;
                    sim.duck_cfg.parachute_enabled = false;
                    sim.duck_cfg.spawn_x_m = 0.0;
                    sim.duck_cfg.spawn_y_m = 5.0;
                    sim.duck_cfg.spawn_z_m = 0.0;
                    sim.duck_cfg.enable_position_hold = false;
                    sim.duck_mode = DuckControlMode::WingFlapFlight;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 1.5;
                    sim.wind_azimuth_deg = 180.0;
                    sim.reset();
                    sim.is_running = true;
                }
            });
            ui.checkbox(
                &mut sim.duck_cfg.wings_auto_spread,
                "Tự bung cánh khi bay / xếp gọn khi đứng",
            );
            ui.checkbox(
                &mut sim.duck_cfg.wings_enable_flap,
                "Đập cánh hãm rơi & điều hướng (Không cần đuôi)",
            );
            if sim.duck_cfg.wings_enable_flap {
                slider_f32(ui, "Tần số vỗ cánh", &mut sim.duck_cfg.wings_flap_hz, 0.0..=11.0, 1, "Hz");
                slider_f32(ui, "Biên độ vỗ cánh", &mut sim.duck_cfg.wings_flap_amp_deg, 0.0..=55.0, 0, "°");
            }
            slider_f32(
                ui,
                "Góc bung cánh",
                &mut sim.duck_cfg.wings_spread_deg,
                0.0..=95.0,
                0,
                "°",
            );
            slider_f32(
                ui,
                "Diện tích mỗi cánh (gọn)",
                &mut sim.duck_cfg.wings_area_each_m2,
                0.008..=0.065,
                3,
                "m²",
            );
            slider_f32(
                ui,
                "Góc đặt cánh (Incidence)",
                &mut sim.duck_cfg.wings_incidence_deg,
                -10.0..=25.0,
                1,
                "°",
            );
            slider_f32(
                ui,
                "Góc chữ V (Dihedral)",
                &mut sim.duck_cfg.wings_dihedral_deg,
                -10.0..=25.0,
                1,
                "°",
            );
        }
    });

        ui.add_space(6.0);
        section_card().show(ui, |ui| {
            ui.strong("Dù khí động học Ram-Air & Cắt pin / Xả xăng khẩn cấp");
            ui.add_space(3.0);
            ui.horizontal_wrapped(|ui| {
                if ui
                    .add(
                        egui::Button::new(
                            egui::RichText::new("Cắt pin / Xả xăng (Test bung dù)")
                                .size(11.0)
                                .color(egui::Color32::WHITE),
                        )
                        .fill(egui::Color32::from_rgb(198, 56, 48)),
                    )
                    .clicked()
                {
                    sim.world.duck.fuel_mass = 0.0;
                    sim.world.duck.fuel_empty = true;
                    sim.world.duck.battery_energy_wh = 0.0;
                    sim.world.duck.battery_empty = true;
                }
                let chute_btn_lbl = if sim.world.duck.parachute_deployed {
                    "Thu dù (P)"
                } else {
                    "Bung dù khẩn cấp (P)"
                };
                if ui
                    .add(
                        egui::Button::new(
                            egui::RichText::new(chute_btn_lbl)
                                .size(11.0)
                                .color(egui::Color32::WHITE),
                        )
                        .fill(egui::Color32::from_rgb(232, 102, 28)),
                    )
                    .clicked()
                {
                    sim.duck_cfg.parachute_enabled = true;
                    sim.world.duck.parachute_deployed = !sim.world.duck.parachute_deployed;
                }
                if ui.small_button("Thả nhảy dù 5m (Lái khớp)").clicked() {
                    sim.duck_cfg.parachute_enabled = true;
                    sim.duck_cfg.parachute_auto_deploy = true;
                    sim.duck_cfg.spawn_x_m = 0.0;
                    sim.duck_cfg.spawn_y_m = 5.0;
                    sim.duck_cfg.spawn_z_m = 0.0;
                    sim.duck_cfg.target_x_m = 0.0;
                    sim.duck_cfg.target_z_m = 0.0;
                    sim.duck_cfg.enable_position_hold = false;
                    sim.duck_mode = DuckControlMode::ParachuteGlide;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 1.5;
                    sim.wind_azimuth_deg = 180.0;
                    sim.reset();
                    sim.world.duck.parachute_deployed = true;
                    sim.world.duck.parachute_deploy_frac = 0.35;
                    sim.is_running = true;
                }
                if ui.small_button("Thả đập cánh 5m (Gọn)").clicked() {
                    sim.duck_cfg.parachute_enabled = false;
                    sim.duck_cfg.wings_enabled = true;
                    sim.duck_cfg.wings_auto_spread = false;
                    sim.duck_cfg.wings_spread_deg = 85.0;
                    sim.duck_cfg.wings_enable_flap = true;
                    sim.duck_cfg.wings_area_each_m2 = 0.026;
                    sim.duck_cfg.wings_chord_m = 0.090;
                    sim.duck_cfg.wings_dihedral_deg = 14.0;
                    sim.duck_cfg.wings_flap_hz = 7.2;
                    sim.duck_cfg.wings_flap_amp_deg = 40.0;
                    sim.duck_cfg.spawn_x_m = 0.0;
                    sim.duck_cfg.spawn_y_m = 5.0;
                    sim.duck_cfg.spawn_z_m = 0.0;
                    sim.duck_cfg.enable_position_hold = false;
                    sim.duck_mode = DuckControlMode::WingFlapFlight;
                    sim.is_vacuum = false;
                    sim.enable_wind = true;
                    sim.wind_speed = 1.5;
                    sim.wind_azimuth_deg = 180.0;
                    sim.reset();
                    sim.is_running = true;
                }
                if ui.small_button("Sạc đầy pin & Nạp xăng").clicked() {
                    sim.world.duck.fuel_mass = sim.duck_cfg.fuel_mass_kg.max(0.05);
                    sim.world.duck.initial_fuel_mass = sim.duck_cfg.fuel_mass_kg.max(0.05);
                    sim.world.duck.fuel_empty = false;
                    sim.world.duck.battery_energy_wh = sim.duck_cfg.battery_capacity_wh.max(0.5);
                    sim.world.duck.initial_battery_wh = sim.duck_cfg.battery_capacity_wh.max(0.5);
                    sim.world.duck.battery_empty = false;
                    sim.world.duck.parachute_deployed = false;
                }
            });
            ui.add_space(3.0);
            ui.columns(2, |cols| {
                cols[0].checkbox(&mut sim.duck_cfg.parachute_enabled, "Gắn dù cứu hộ");
                cols[1].checkbox(
                    &mut sim.duck_cfg.parachute_auto_deploy,
                    "Tự bung khi hết pin/xăng",
                );
            });
            slider_f32(
                ui,
                "Bán kính dù R",
                &mut sim.duck_cfg.parachute_radius_m,
                0.25..=1.20,
                2,
                "m",
            );
            slider_f32(
                ui,
                "Hệ số cản dù Cd",
                &mut sim.duck_cfg.parachute_cd,
                0.80..=2.20,
                2,
                "",
            );
            slider_f32(
                ui,
                "Hệ số lượn lái (L/D)",
                &mut sim.duck_cfg.parachute_glide_ratio,
                0.0..=2.50,
                2,
                "",
            );
            slider_f32(
                ui,
                "Chiều dài dây treo",
                &mut sim.duck_cfg.parachute_line_length_m,
                0.30..=1.20,
                2,
                "m",
            );
            slider_f32(
                ui,
                "Dung lượng Pin LiPo",
                &mut sim.duck_cfg.battery_capacity_wh,
                0.5..=25.0,
                1,
                "Wh",
            );
        });

        ui.add_space(6.0);
        section_card().show(ui, |ui| {
            ui.strong("Chế độ hoạt động (WASD + U/J + Q/E + P dù)");
        ui.add_space(3.0);
        let accent = egui::Color32::from_rgb(42, 132, 232);
        ui.horizontal_wrapped(|ui| {
            for mode in DuckControlMode::ALL {
                if pill_btn(ui, sim.duck_mode == mode, mode.label(), accent) {
                    if mode == DuckControlMode::OnnxWalk {
                        sim.enable_duck = true;
                        sim.world.duck.enabled = true;
                        sim.start_onnx_walk();
                    } else {
                        sim.duck_mode = mode;
                        let need_power = matches!(
                            mode,
                            DuckControlMode::JetpackFlight
                                | DuckControlMode::BambooCopterFlight
                                | DuckControlMode::WingFlapFlight
                        );
                        if mode == DuckControlMode::JetpackFlight && !sim.duck_cfg.boot_enabled && !sim.duck_cfg.back_enabled {
                            sim.duck_cfg.boot_enabled = true;
                            sim.duck_cfg.back_enabled = true;
                        } else if mode == DuckControlMode::BambooCopterFlight {
                            sim.duck_cfg.bamboo_enabled = true;
                        } else if mode == DuckControlMode::WingFlapFlight {
                            sim.duck_cfg.wings_enabled = true;
                            sim.duck_cfg.wings_enable_flap = true;
                        } else if mode == DuckControlMode::ParachuteGlide {
                            sim.duck_cfg.parachute_enabled = true;
                            sim.world.duck.parachute_deployed = true;
                        }
                        ensure_duck_active(sim, need_power);
                    }
                }
            }
        });

        ui.add_space(4.0);
        ui.columns(2, |cols| {
            let is_flying = matches!(
                sim.duck_mode,
                DuckControlMode::JetpackFlight
                    | DuckControlMode::BambooCopterFlight
                    | DuckControlMode::WingFlapFlight
            );
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 28.0],
                    egui::Button::new(
                        egui::RichText::new("Cất cánh & Treo PID")
                            .strong()
                            .size(11.5)
                            .color(egui::Color32::WHITE),
                    )
                    .fill(if is_flying {
                        egui::Color32::from_rgb(28, 152, 98)
                    } else {
                        egui::Color32::from_rgb(30, 118, 186)
                    })
                    .rounding(5.0),
                )
                .clicked()
            {
                let xz = sim
                    .world
                    .duck
                    .handle
                    .and_then(|dh| sim.world.bodies.get(dh))
                    .map(|rb| (rb.translation().x, rb.translation().z));
                if let Some((px, pz)) = xz {
                    sim.duck_cfg.target_x_m = px;
                    sim.duck_cfg.target_z_m = pz;
                }
                if !sim.duck_cfg.boot_enabled
                    && !sim.duck_cfg.back_enabled
                    && !sim.duck_cfg.bamboo_enabled
                    && !sim.duck_cfg.wings_enabled
                {
                    sim.duck_cfg.boot_enabled = true;
                    sim.duck_cfg.back_enabled = true;
                }
                sim.duck_mode = if sim.duck_cfg.bamboo_enabled
                    && !sim.duck_cfg.boot_enabled
                    && !sim.duck_cfg.back_enabled
                {
                    DuckControlMode::BambooCopterFlight
                } else if sim.duck_cfg.wings_enabled
                    && !sim.duck_cfg.boot_enabled
                    && !sim.duck_cfg.back_enabled
                {
                    DuckControlMode::WingFlapFlight
                } else {
                    DuckControlMode::JetpackFlight
                };
                sim.duck_manual_boot = 0.0;
                sim.duck_manual_back = 0.0;
                sim.duck_manual_bamboo = 0.0;
                sim.duck_cfg.enable_altitude_hold = true;
                sim.duck_cfg.enable_position_hold = true;
                sim.duck_cfg.target_y_m = 1.0;
                ensure_duck_active(sim, true);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 28.0],
                    egui::Button::new(
                        egui::RichText::new("Hạ cánh Đứng PID")
                            .strong()
                            .size(11.5)
                            .color(egui::Color32::WHITE),
                    )
                    .fill(if !is_flying {
                        egui::Color32::from_rgb(28, 152, 98)
                    } else {
                        egui::Color32::from_rgb(68, 78, 96)
                    })
                    .rounding(5.0),
                )
                .clicked()
            {
                sim.duck_mode = DuckControlMode::BalanceStand;
                sim.duck_manual_boot = 0.0;
                sim.duck_manual_back = 0.0;
                sim.duck_manual_bamboo = 0.0;
                ensure_duck_active(sim, false);
            }
        });
        ui.add_space(4.0);
        ui.horizontal_wrapped(|ui| {
            ui.checkbox(&mut sim.duck_follow_camera, "Camera bám theo Vịt");
            if ui.small_button("Zoom sát 1:1").clicked() {
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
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
        if matches!(
            sim.duck_mode,
            DuckControlMode::JetpackFlight
                | DuckControlMode::BambooCopterFlight
                | DuckControlMode::WingFlapFlight
                | DuckControlMode::ParachuteGlide
        ) || sim.world.duck.parachute_deploy_frac > 0.12
        {
            ui.separator();
            let rc_title = if sim.duck_mode == DuckControlMode::ParachuteGlide
                || sim.world.duck.parachute_deploy_frac > 0.12
            {
                "Lái dù hạ cánh bằng khớp chân (Giữ chuột hoặc WASD / Q-E)"
            } else {
                "Bộ điều khiển bay RC (Giữ nút chuột hoặc WASD / U-J / Q-E)"
            };
            ui.strong(rc_title);
            ui.add_space(3.0);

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
                if sim.duck_mode == DuckControlMode::OnnxWalk {
                    let speed = sim.world.duck.handle
                        .and_then(|h| sim.world.bodies.get(h))
                        .map(|body| body.linvel().x.hypot(body.linvel().z))
                        .unwrap_or_default();
                    ui.label(format!("ONNX 50 Hz · {:.2} m/s · U cất cánh", speed));
                    ui.label("Giữ nút hoặc phím để lái. Thả để đứng.");
                    ui.horizontal_wrapped(|ui| {
                        if ui.button("Đi thử 2 giây").clicked() {
                            sim.start_onnx_walk();
                        }
                        if ui.button("Đứng lại").clicked() {
                            sim.duck_walk_until = 0.0;
                            sim.world.duck.cmd_forward = 0.0;
                            sim.world.duck.cmd_turn = 0.0;
                        }
                    });
                    ui.horizontal_wrapped(|ui| {
                        for (label, fwd, turn) in [
                            ("W Tiến", 1., 0.), ("S Lùi", -1., 0.),
                            ("A Trái", 0., 1.), ("D Phải", 0., -1.),
                        ] {
                            if ui.button(label).is_pointer_button_down_on() {
                                sim.is_running = true;
                                sim.duck_ui_cmd_fwd = fwd;
                                sim.duck_ui_cmd_turn = turn;
                            }
                        }
                    });
                } else {
                    slider_f32(ui, "Độ chùng gối đứng", &mut sim.duck_cfg.stand_crouch_rad, 0.0..=0.78, 2, "rad");
                }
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
        ui.strong("Đồng bộ Desktop & Kiểm Nghiệm Gió (Sim-to-Desktop)");
        ui.label(
            egui::RichText::new(&sim.duck_sync_banner)
                .size(10.5)
                .color(egui::Color32::from_rgb(138, 220, 184)),
        );
        ui.add_space(4.0);

        // 1. Đa Policy ONNX + Bánh xe Patin + ONNX song song phụ kiện
        ui.horizontal(|ui| {
            ui.label("Policy ONNX:");
            let mut picked_policy = sim.duck_onnx_policy.clone();
            egui::ComboBox::from_id_source("duck_onnx_policy_combo")
                .selected_text(&picked_policy)
                .width(145.0)
                .show_ui(ui, |ui| {
                    for p in &sim.duck_onnx_policies {
                        ui.selectable_value(&mut picked_policy, p.clone(), p);
                    }
                });
            if picked_policy != sim.duck_onnx_policy {
                sim.select_duck_onnx_policy(&picked_policy);
            }
            if ui.small_button("Quét .onnx").clicked() {
                sim.refresh_onnx_policies();
            }
            if ui.small_button("Chạy lại").clicked() {
                sim.replay_duck_onnx_policy();
            }
        });
        if sim.duck_onnx_policy.eq_ignore_ascii_case("alpha_sitstand") {
            ui.checkbox(&mut sim.world.duck.onnx_sit_target, "Ngồi xuống (Sit Target)");
        }

        ui.horizontal_wrapped(|ui| {
            ui.checkbox(
                &mut sim.duck_cfg.roller_skates_enabled,
                "Gắn Bánh Patin (ma sát lăn thấp)",
            );
            ui.checkbox(
                &mut sim.duck_cfg.allow_onnx_with_accessories,
                "ONNX + Phụ kiện song song",
            );
        });
        if sim.duck_cfg.roller_skates_enabled {
            slider_f32(
                ui,
                "Cản lăn Patin C_rr",
                &mut sim.duck_cfg.roller_skates_crr,
                0.004..=0.080,
                3,
                "",
            );
        }

        // 2. Chọn nhanh gió theo km/h + La bàn 8 hướng (khớp 1:1 Desktop)
        ui.add_space(3.0);
        let cur_kmh = sim.wind_speed * 3.6;
        let cur_compass =
            crate::physics::robotics::desktop_sync::sim_azimuth_deg_to_compass_deg(
                sim.wind_azimuth_deg,
            );
        ui.label(
            egui::RichText::new(format!(
                "Gió chuẩn Desktop: {:.0} km/h ({:.1} m/s) · La bàn {:.0}°",
                cur_kmh, sim.wind_speed, cur_compass
            ))
            .size(10.5)
            .color(egui::Color32::from_rgb(164, 198, 232)),
        );
        ui.horizontal_wrapped(|ui| {
            for (lbl, deg) in [
                ("Bắc 0°", 0.0_f32),
                ("ĐB 45°", 45.0),
                ("Đông 90°", 90.0),
                ("ĐN 135°", 135.0),
                ("Nam 180°", 180.0),
                ("TN 225°", 225.0),
                ("Tây 270°", 270.0),
                ("TB 315°", 315.0),
            ] {
                if ui.small_button(lbl).clicked() {
                    let target_kmh = if cur_kmh < 2.0 { 22.0 } else { cur_kmh };
                    sim.apply_wind_compass_kmh(target_kmh, deg);
                }
            }
        });
        ui.horizontal_wrapped(|ui| {
            for (lbl, kmh) in [
                ("0 km/h", 0.0_f32),
                ("12 km/h", 12.0),
                ("25 km/h", 25.0),
                ("45 km/h", 45.0),
                ("65 km/h", 65.0),
            ] {
                if ui.small_button(lbl).clicked() {
                    sim.apply_wind_compass_kmh(kmh, cur_compass);
                }
            }
        });

        // 3. Đo ngưỡng gió thực bằng Rapier3D & Xuất Profile ra Desktop
        ui.add_space(4.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 28.0],
                    egui::Button::new(
                        egui::RichText::new("Quét Gió & Xuất Desktop")
                            .strong()
                            .size(11.0)
                            .color(egui::Color32::WHITE),
                    )
                    .fill(egui::Color32::from_rgb(24, 134, 96))
                    .rounding(5.0),
                )
                .clicked()
            {
                sim.run_wind_calibration_and_export_desktop();
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 28.0],
                    egui::Button::new(
                        egui::RichText::new("Xuất Nhanh Profile")
                            .size(11.0)
                            .color(egui::Color32::WHITE),
                    )
                    .fill(egui::Color32::from_rgb(42, 102, 178))
                    .rounding(5.0),
                )
                .clicked()
            {
                sim.export_desktop_profile_quick();
            }
        });
        ui.add_space(3.0);
        ui.label(
            egui::RichText::new(&sim.duck_last_wind_cal.calibration_notes)
                .size(10.0)
                .color(egui::Color32::from_rgb(174, 192, 214)),
        );

        // 4. Ghi Clip Bay That 50 Hz (Rapier3D 14-DOF) -> Xuat ra Desktop khong fake data
        ui.add_space(5.0);
        ui.separator();
        ui.strong("Ghi Clip Bay Thật (50 Hz Rapier3D -> Desktop)");
        ui.horizontal(|ui| {
            ui.label("Tên clip:");
            ui.add(
                egui::TextEdit::singleline(&mut sim.flight_clip_name)
                    .desired_width(120.0)
                    .hint_text("maneuver_01"),
            );
            if !sim.flight_clip_recording {
                if ui
                    .add(
                        egui::Button::new(
                            egui::RichText::new("Ghi 50Hz")
                                .size(11.0)
                                .color(egui::Color32::WHITE),
                        )
                        .fill(egui::Color32::from_rgb(184, 52, 52)),
                    )
                    .clicked()
                {
                    sim.start_flight_clip_recording();
                }
            } else if ui
                .add(
                    egui::Button::new(
                        egui::RichText::new(format!(
                            "Dừng & Lưu ({}f)",
                            sim.flight_clip_frames.len()
                        ))
                        .size(11.0)
                        .color(egui::Color32::WHITE),
                    )
                    .fill(egui::Color32::from_rgb(28, 146, 98)),
                )
                .clicked()
            {
                sim.stop_and_save_flight_clip();
            }
        });
        ui.label(
            egui::RichText::new(&sim.flight_clip_status)
                .size(10.0)
                .color(egui::Color32::from_rgb(174, 210, 190)),
        );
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

fn render_right_plots(ui: &mut egui::Ui, sim: &mut SimState) {
    // Thanh xuat du lieu thuc nghiem CSV chuan Excel/Python
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.strong(format!("Dữ liệu thực nghiệm ({} mẫu)", sim.plot_history.len()));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui
                    .add(
                        egui::Button::new(
                            egui::RichText::new("Xuất CSV").size(10.8).color(egui::Color32::WHITE),
                        )
                        .fill(egui::Color32::from_rgb(28, 128, 92)),
                    )
                    .clicked()
                {
                    sim.export_telemetry_csv();
                }
            });
        });
        if !sim.io_status_msg.is_empty() {
            ui.label(
                egui::RichText::new(&sim.io_status_msg)
                    .monospace()
                    .size(9.5)
                    .color(ACCENT_CYAN),
            );
        }
    });
    ui.add_space(6.0);

    let h = &sim.plot_history;

    // 1. Do thi lich su rieng cho PHONG CFD & DAU DO 3D
    if sim.world.room.enabled {
        let rt_series = [
            PlotSeries {
                name: "TB trong (°C)",
                color: ACCENT_AMBER,
                values: h.iter().map(|s| (s.t, s.room_avg_t)).collect(),
            },
            PlotSeries {
                name: "Min (°C)",
                color: ACCENT_CYAN,
                values: h.iter().map(|s| (s.t, s.room_min_t)).collect(),
            },
            PlotSeries {
                name: "Đầu dò #1",
                color: ACCENT_GREEN,
                values: h.iter().map(|s| (s.t, s.probe0_temp)).collect(),
            },
        ];
        draw_live_plot(ui, "Nhiệt độ Phòng & Đầu dò T(t)", "°C", &rt_series);
        ui.add_space(6.0);

        let rh_series = [
            PlotSeries {
                name: "Độ ẩm RH (%)",
                color: egui::Color32::from_rgb(82, 198, 255),
                values: h.iter().map(|s| (s.t, s.room_avg_rh)).collect(),
            },
            PlotSeries {
                name: "Thông gió (ACH)",
                color: ACCENT_GREEN,
                values: h.iter().map(|s| (s.t, s.room_ach)).collect(),
            },
        ];
        draw_live_plot(ui, "Độ ẩm RH & Thông gió ACH(t)", "% / ACH", &rh_series);
        ui.add_space(6.0);

        let p_series = [
            PlotSeries {
                name: "Áp dư ΔP_in (Pa)",
                color: egui::Color32::from_rgb(245, 132, 72),
                values: h.iter().map(|s| (s.t, s.room_dp_pa)).collect(),
            },
            PlotSeries {
                name: "Đầu dò #1 |v| (m/s)",
                color: ACCENT_CYAN,
                values: h.iter().map(|s| (s.t, s.probe0_speed)).collect(),
            },
        ];
        draw_live_plot(ui, "Áp suất Phòng & Tốc độ Đầu dò", "Pa / m/s", &p_series);
        ui.add_space(6.0);
    }

    // 2. Do thi lich su rieng cho TEN LUA DE LAVAL (Nhiet 2 lop + Ung suat nhiet + Max-Q)
    if sim.world.thermo.enabled {
        let wall_series = [
            PlotSeries {
                name: "Vách trong T_in (K)",
                color: egui::Color32::from_rgb(255, 92, 62),
                values: h.iter().map(|s| (s.t, s.rocket_wall_in_k)).collect(),
            },
            PlotSeries {
                name: "Vách ngoài T_out (K)",
                color: ACCENT_CYAN,
                values: h.iter().map(|s| (s.t, s.rocket_wall_out_k)).collect(),
            },
        ];
        draw_live_plot(ui, "Truyền nhiệt 2 lớp vách Loa phụt", "K", &wall_series);
        ui.add_space(6.0);

        let stress_series = [
            PlotSeries {
                name: "Ứng suất nhiệt (MPa)",
                color: ACCENT_AMBER,
                values: h.iter().map(|s| (s.t, s.rocket_thermal_stress_mpa)).collect(),
            },
            PlotSeries {
                name: "Áp suất Pc (bar)",
                color: ACCENT_GREEN,
                values: h.iter().map(|s| (s.t, s.rocket_pc_bar)).collect(),
            },
            PlotSeries {
                name: "Max-Q (kPa)",
                color: egui::Color32::from_rgb(225, 98, 245),
                values: h.iter().map(|s| (s.t, s.rocket_max_q_kpa)).collect(),
            },
        ];
        draw_live_plot(ui, "Ứng suất nhiệt, Pc & Max-Q", "MPa / bar / kPa", &stress_series);
        ui.add_space(6.0);
    }

    let any_actor = sim.enable_rubber
        || sim.enable_glass
        || sim.enable_soft_body
        || sim.enable_wheel
        || sim.enable_rocket
        || sim.enable_drone
        || sim.enable_duck;
    if !any_actor {
        if !sim.world.room.enabled && !sim.world.thermo.enabled {
            section_card().show(ui, |ui| {
                ui.label("Trang trống chưa bật đối tượng đồ thị.");
            });
        }
        return;
    }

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
    let Ok((camera, cam_tf)) = camera_query.get_single() else {
        return;
    };

    let Some(ctx) = contexts.try_ctx_mut() else {
        return;
    };
    let vp_rect = ctx.available_rect().shrink(6.0);
    if vp_rect.width() < 40.0 || vp_rect.height() < 40.0 {
        return;
    }

    let painter = ctx.layer_painter(egui::LayerId::new(
        egui::Order::Background,
        egui::Id::new("force_3d_labels"),
    ));

    // A. Nhan noi cho cac Dau do diem 3D (Air Probes) & Thang mau dinh luong CFD (Colorbar Legend)
    if sim.world.room.enabled && !sim.is_vacuum {
        for pr in &sim.air_probes {
            if !pr.enabled {
                continue;
            }
            let txt = format!(
                "{} | {:.2}m/s · {:.1}°C · ΔP{:+.1}Pa · RH{:.0}%",
                pr.name, pr.live_speed_mps, pr.live_temp_c, pr.live_dp_pa, pr.live_rh_pct
            );
            draw_world_label(
                &painter,
                vp_rect,
                camera,
                cam_tf,
                pr.pos + Vec3::Y * 0.24,
                &txt,
                egui::Color32::from_rgb(252, 224, 86),
            );
        }

        if sim.room_show_colorbar {
            let rm = &sim.world.room;
            let speed_ref = (rm.metrics.max_speed_mps * 0.85).clamp(1.6, 3.6);
            let mut t_lo = rm.outdoor_temp_c.min(rm.indoor_init_temp_c).min(rm.metrics.min_temp_c);
            let mut t_hi = rm.outdoor_temp_c.max(rm.indoor_init_temp_c).max(rm.metrics.max_temp_c);
            for f in &rm.fans {
                if f.enabled && f.kind == FanKind::AirConditioner {
                    t_lo = t_lo.min(f.set_temp_c);
                    t_hi = t_hi.max(f.set_temp_c);
                }
            }
            if t_hi - t_lo < 6.0 {
                let mid = 0.5 * (t_lo + t_hi);
                t_lo = mid - 3.0;
                t_hi = mid + 3.0;
            }

            let (title, v_min, v_mid, v_max) = if sim.room_heatmap_field != CfdHeatmapField::Off {
                match sim.room_heatmap_field {
                    CfdHeatmapField::Temperature => (
                        "Heatmap: Nhiệt độ (°C)",
                        format!("{:.1}°", t_lo),
                        format!("{:.1}°", 0.5 * (t_lo + t_hi)),
                        format!("{:.1}°", t_hi),
                    ),
                    CfdHeatmapField::Speed => (
                        "Heatmap: Tốc độ gió (m/s)",
                        "0.0".to_string(),
                        format!("{:.1}", speed_ref * 0.5),
                        format!("{:.1}", speed_ref),
                    ),
                    CfdHeatmapField::Pressure => (
                        "Heatmap: Áp suất dư ΔP (Pa)",
                        "-4.0".to_string(),
                        "0.0".to_string(),
                        "+4.0".to_string(),
                    ),
                    CfdHeatmapField::Humidity => (
                        "Heatmap: Độ ẩm RH (%)",
                        "25%".to_string(),
                        "58%".to_string(),
                        "90%".to_string(),
                    ),
                    CfdHeatmapField::Vorticity => (
                        "Heatmap: Độ xoáy (1/s)",
                        "0.0".to_string(),
                        "4.0".to_string(),
                        "8.0".to_string(),
                    ),
                    CfdHeatmapField::PmvComfort => (
                        "Heatmap: Tiện nghi ASHRAE PMV",
                        "-3 Lạnh".to_string(),
                        "0 Êm ái".to_string(),
                        "+3 Nóng".to_string(),
                    ),
                    CfdHeatmapField::DraftRisk => (
                        "Heatmap: Gió lùa ISO Draft DR (%)",
                        "0%".to_string(),
                        "22%".to_string(),
                        "45%+".to_string(),
                    ),
                    CfdHeatmapField::Co2Ppm => (
                        "Heatmap: Nồng độ CO₂ / Khói (ppm)",
                        "400".to_string(),
                        "1200".to_string(),
                        "2000+".to_string(),
                    ),
                    CfdHeatmapField::AgeOfAir => (
                        "Heatmap: Tuổi không khí (giây)",
                        "0s Tươi".to_string(),
                        "90s".to_string(),
                        "180s+ Tù".to_string(),
                    ),
                    CfdHeatmapField::Off => ("", String::new(), String::new(), String::new()),
                }
            } else if sim.room_color_by_temp {
                (
                    "Dòng khí: Nhiệt độ (°C)",
                    format!("{:.1}°", t_lo),
                    format!("{:.1}°", 0.5 * (t_lo + t_hi)),
                    format!("{:.1}°", t_hi),
                )
            } else {
                (
                    "Dòng khí: Tốc độ (m/s)",
                    "0.0".to_string(),
                    format!("{:.1}", speed_ref * 0.5),
                    format!("{:.1}", speed_ref),
                )
            };

            let cb_w = 196.0_f32;
            let cb_h = 46.0_f32;
            let cb_rect = egui::Rect::from_min_size(
                egui::pos2(vp_rect.right() - cb_w - 10.0, vp_rect.bottom() - cb_h - 10.0),
                egui::vec2(cb_w, cb_h),
            );
            painter.rect_filled(cb_rect, 6.0, egui::Color32::from_rgba_unmultiplied(11, 15, 22, 220));
            painter.rect_stroke(cb_rect, 6.0, egui::Stroke::new(1.0, BORDER_CARD));
            painter.text(
                egui::pos2(cb_rect.left() + 8.0, cb_rect.top() + 9.0),
                egui::Align2::LEFT_CENTER,
                title,
                egui::FontId::proportional(10.0),
                TEXT_PRIMARY,
            );
            let bar_rect = egui::Rect::from_min_max(
                egui::pos2(cb_rect.left() + 8.0, cb_rect.top() + 18.0),
                egui::pos2(cb_rect.right() - 8.0, cb_rect.top() + 29.0),
            );
            let steps = 24usize;
            for i in 0..steps {
                let t = (i as f32 + 0.5) / steps as f32;
                let (r, g, b) = if t < 0.25 {
                    let u = t / 0.25;
                    (18.0 + 14.0 * u, 60.0 + 145.0 * u, 245.0)
                } else if t < 0.50 {
                    let u = (t - 0.25) / 0.25;
                    (32.0 + 36.0 * u, 205.0 + 35.0 * u, 245.0 - 140.0 * u)
                } else if t < 0.75 {
                    let u = (t - 0.50) / 0.25;
                    (68.0 + 182.0 * u, 240.0 - 30.0 * u, 105.0 - 75.0 * u)
                } else {
                    let u = (t - 0.75) / 0.25;
                    (250.0, 210.0 - 160.0 * u, 30.0 - 15.0 * u)
                };
                let x0 = bar_rect.left() + (i as f32 / steps as f32) * bar_rect.width();
                let x1 = bar_rect.left() + ((i + 1) as f32 / steps as f32) * bar_rect.width();
                painter.rect_filled(
                    egui::Rect::from_min_max(
                        egui::pos2(x0, bar_rect.top()),
                        egui::pos2(x1 + 0.5, bar_rect.bottom()),
                    ),
                    0.0,
                    egui::Color32::from_rgb(r as u8, g as u8, b as u8),
                );
            }
            painter.rect_stroke(bar_rect, 2.0, egui::Stroke::new(0.8, BORDER_SUBTLE));
            painter.text(
                egui::pos2(bar_rect.left(), cb_rect.bottom() - 7.0),
                egui::Align2::LEFT_CENTER,
                v_min,
                egui::FontId::monospace(9.0),
                ACCENT_CYAN,
            );
            painter.text(
                egui::pos2(bar_rect.center().x, cb_rect.bottom() - 7.0),
                egui::Align2::CENTER_CENTER,
                v_mid,
                egui::FontId::monospace(9.0),
                ACCENT_GREEN,
            );
            painter.text(
                egui::pos2(bar_rect.right(), cb_rect.bottom() - 7.0),
                egui::Align2::RIGHT_CENTER,
                v_max,
                egui::FontId::monospace(9.0),
                ACCENT_AMBER,
            );
        }
    }

    if !sim.show_force_labels {
        return;
    }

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
            if dk.cfg.bamboo_enabled && dk.bamboo_thrust_n > 0.1 {
                let bp = Vec3::new(
                    dk.bamboo_world_pos.x,
                    dk.bamboo_world_pos.y + 0.12 * s,
                    dk.bamboo_world_pos.z,
                );
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    bp,
                    &format!("T_chongchóng {:.1}N", dk.bamboo_thrust_n),
                    egui::Color32::from_rgb(252, 224, 72),
                );
            }
            if dk.cfg.wings_enabled && dk.wings_lift_vec.norm() > 0.08 {
                draw_world_label(
                    &painter,
                    vp_rect,
                    camera,
                    cam_tf,
                    com + Vec3::new(0.0, 0.08 * s, -0.18 * s),
                    &format!("L_cánh {:.2}N", dk.wings_lift_vec.norm()),
                    egui::Color32::from_rgb(70, 238, 148),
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

/// Tab rieng "Phong & Quat" (QT): mo phong khi dong hoc CFD 3D cho Quat tran, Quat cay va ve khong gian kin/ho
fn render_section_room_ventilation(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Phòng & Quạt (CFD 3D)",
        "Mô phỏng khí động học Navier-Stokes cho Quạt trần, Quạt cây & Vẽ không gian kín / hở",
    );

    // 1. Cong tac bat/tat & 4 Kich ban nhanh 1-click
    section_card().show(ui, |ui| {
        let mut enabled = sim.world.room.enabled;
        if ui
            .checkbox(&mut enabled, "Bật mô phỏng Phòng & Quạt CFD")
            .changed()
        {
            if enabled {
                sim.clear_all_scene_modules();
                sim.world.room.enabled = true;
                sim.enable_cfd_solver = true;
                sim.is_vacuum = false;
                sim.enable_wind = true;
                if sim.world.room.fans.is_empty() {
                    sim.world.room.apply_preset(RoomPreset::ClosedCeilingFan);
                }
                sim.reset();
                sim.is_running = true;
                sim.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
            } else {
                sim.world.room.enabled = false;
            }
            sim.world.room.bump_geometry();
            sim.world.room.bump_fans();
        }
        ui.add_space(3.0);
        ui.horizontal_wrapped(|ui| {
            if ui
                .add_enabled(!sim.room_undo_stack.is_empty(), egui::Button::new("Undo").small())
                .clicked()
            {
                sim.undo_room();
            }
            if ui
                .add_enabled(!sim.room_redo_stack.is_empty(), egui::Button::new("Redo").small())
                .clicked()
            {
                sim.redo_room();
            }
            if ui.small_button("Góc nhìn").clicked() {
                sim.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
            }
            if ui.small_button("Lưu phòng").clicked() {
                sim.save_room_layout_file();
            }
            if ui.small_button("Nạp phòng").clicked() {
                sim.load_room_layout_file();
            }
            if ui.small_button("Đồ thị").clicked() {
                sim.right_panel_open = true;
                sim.right_panel_mode = RightPanelMode::Analytics;
                sim.right_tab = RightTab::Plots;
            }
        });
        if !sim.io_status_msg.is_empty() {
            ui.label(
                egui::RichText::new(&sim.io_status_msg)
                    .monospace()
                    .size(9.2)
                    .color(ACCENT_CYAN),
            );
        }

        ui.add_space(4.0);
        ui.label(
            egui::RichText::new("Mẫu không gian 1-click (Tự chạy CFD):")
                .size(11.0)
                .color(egui::Color32::from_rgb(168, 186, 212)),
        );
        ui.add_space(2.0);
        let apply_room_sample = |sim: &mut SimState, preset: RoomPreset, wind: f32| {
            sim.enable_rubber = false;
            sim.enable_glass = false;
            sim.enable_soft_body = false;
            sim.enable_wheel = false;
            sim.enable_rocket = false;
            sim.enable_drone = false;
            sim.enable_duck = false;
            sim.enable_cfd_solver = true;
            sim.is_vacuum = false;
            sim.enable_wind = true;
            sim.wind_speed = wind;
            sim.wind_azimuth_deg = 0.0;
            sim.show_wind_mask = false;
            sim.show_cfd_streamlines = false;
            sim.show_no_force_line = false;
            sim.show_custom_trajectory = false;
            sim.show_throw_vector = false;
            sim.room_show_tracers = true;
            sim.room_show_slice_vectors = true;
            sim.world.room.apply_preset(preset);
            sim.reset();
            sim.is_running = true;
            sim.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
        };

        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Phòng kín + 1 Quạt trần"),
                )
                .clicked()
            {
                apply_room_sample(sim, RoomPreset::ClosedCeilingFan, 0.0);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Phòng rộng · 2 Quạt trần"),
                )
                .clicked()
            {
                apply_room_sample(sim, RoomPreset::DualCeilingFans, 0.0);
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Cửa sổ + Quạt cây"),
                )
                .clicked()
            {
                apply_room_sample(sim, RoomPreset::CrossVentStandingFan, 0.6);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Trần + Cây + Vách ngăn"),
                )
                .clicked()
            {
                apply_room_sample(sim, RoomPreset::DualFanRoom, 0.0);
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Điều hòa + Quạt trần"),
                )
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_show_thermal_panel = true;
                apply_room_sample(sim, RoomPreset::AcAndCeilingFan, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Cửa sổ Đối lưu Nhiệt"),
                )
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_show_thermal_panel = true;
                apply_room_sample(sim, RoomPreset::ThermalWindowStack, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Không gian hở"),
                )
                .clicked()
            {
                sim.room_color_by_temp = false;
                apply_room_sample(sim, RoomPreset::OpenSpaceFans, 0.0);
            }
            let thermal_btn_lbl = if sim.room_show_thermal_panel {
                "Ẩn Nhiệt Trong/Ngoài"
            } else {
                "Hiện Nhiệt Trong/Ngoài"
            };
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new(thermal_btn_lbl).fill(if sim.room_show_thermal_panel {
                        egui::Color32::from_rgb(30, 88, 128)
                    } else {
                        egui::Color32::from_rgb(28, 35, 48)
                    }),
                )
                .clicked()
            {
                sim.room_show_thermal_panel = !sim.room_show_thermal_panel;
            }
        });

        ui.add_space(6.0);
        ui.separator();
        ui.label(
            egui::RichText::new("Kịch bản Kỹ sư MEP / HVAC thực tế (1-click):")
                .size(11.0)
                .strong()
                .color(ACCENT_CYAN),
        );
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Phòng ngủ (ĐH + Giường)"),
                )
                .on_hover_text("Kiểm tra gió lùa buốt gáy (DR%) & tiện nghi PMV quanh giường và tủ")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::DraftRisk;
                sim.room_show_thermal_panel = true;
                apply_room_sample(sim, RoomPreset::BedroomAcComfort, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Bếp nấu + Hút mùi CO₂"),
                )
                .on_hover_text("Bếp 2.4kW phát khói/CO₂ + Máy hút mùi trên bếp & cửa sổ cấp khí tươi")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::Co2Ppm;
                apply_room_sample(sim, RoomPreset::KitchenSmokeHood, 0.3);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Văn phòng Nắng Tây"),
                )
                .on_hover_text("Tính tải lạnh BTU/h dưới nắng chiều 15h chiếu qua kính hướng Tây + 4 người")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::Temperature;
                sim.room_show_thermal_panel = true;
                apply_room_sample(sim, RoomPreset::OfficeWestSolar, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Server Data Center"),
                )
                .on_hover_text("Hành lang nóng/lạnh (Hot/Cold Aisle), 2 tủ Rack 4.6kW + 2 CRAC đối lưu")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::Temperature;
                sim.room_show_thermal_panel = true;
                apply_room_sample(sim, RoomPreset::ServerDataCenter, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
        });
        ui.add_space(2.0);
        if ui
            .add_sized(
                [ui.available_width(), 25.0],
                egui::Button::new("Phòng sạch Áp suất âm (Cleanroom · HEPA + Hút khí)"),
            )
            .on_hover_text("Kiểm nghiệm áp suất âm ΔP_in < 0 Pa ngăn phát tán khí/bụi ra hành lang")
            .clicked()
        {
            sim.room_color_by_temp = false;
            sim.room_heatmap_field = CfdHeatmapField::Pressure;
            apply_room_sample(sim, RoomPreset::CleanroomNegPressure, 0.0);
            sim.temperature_c = sim.world.room.outdoor_temp_c;
        }
        ui.add_space(4.0);
        ui.label(
            egui::RichText::new("Công trình Nhà 2 Tầng, Mái Dốc & Xưởng Công nghiệp:")
                .size(10.8)
                .strong()
                .color(ACCENT_AMBER),
        );
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Nhà 2 Tầng + Cầu thang"),
                )
                .on_hover_text("Sàn tầng 2 có giếng cầu thang thông tầng + mái dốc: soi khí nóng & CO2 bốc lên tầng 2")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_show_vertical_slice = true;
                sim.room_heatmap_field = CfdHeatmapField::Temperature;
                sim.room_heatmap_vertical = true;
                sim.room_heatmap_dual = true;
                apply_room_sample(sim, RoomPreset::TwoStoryHouseStairs, 0.4);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Nhà Mái Dốc (Nắng Tây)"),
                )
                .on_hover_text("Mái nhà dốc tam giác chịu nắng chiều: theo dõi túi khí nóng tích tụ dưới đỉnh mái")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_show_vertical_slice = true;
                sim.room_heatmap_field = CfdHeatmapField::Temperature;
                sim.room_heatmap_vertical = true;
                sim.room_heatmap_dual = true;
                apply_room_sample(sim, RoomPreset::PitchedRoofHouse, 0.3);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Xưởng Sản Xuất (CNC)"),
                )
                .on_hover_text("Máy phay CNC 3.2kW + Máy tiện 2.6kW + Trạm máy tính + 2 quạt hút công nghiệp & mái dốc")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::Co2Ppm;
                sim.room_heatmap_vertical = false;
                apply_room_sample(sim, RoomPreset::FactoryWorkshop, 0.8);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Phòng họp 8 người (CO₂)"),
                )
                .on_hover_text("Kiểm nghiệm tích tụ CO2 & nhiệt độ trong phòng họp đông người")
                .clicked()
            {
                sim.room_color_by_temp = true;
                sim.room_heatmap_field = CfdHeatmapField::Co2Ppm;
                sim.room_heatmap_vertical = false;
                apply_room_sample(sim, RoomPreset::MeetingRoomCo2, 0.0);
                sim.temperature_c = sim.world.room.outdoor_temp_c;
            }
        });
        ui.add_space(3.0);
        let prev_arch = (sim.world.room.has_second_floor, sim.world.room.has_pitched_roof);
        ui.horizontal_wrapped(|ui| {
            ui.checkbox(&mut sim.world.room.has_second_floor, "Sàn Tầng 2 + Cầu thang");
            ui.checkbox(&mut sim.world.room.has_pitched_roof, "Mái dốc tam giác");
        });
        if (sim.world.room.has_second_floor, sim.world.room.has_pitched_roof) != prev_arch {
            if sim.world.room.has_second_floor && sim.world.room.height_y < 4.0 {
                sim.world.room.height_y = 4.4;
            }
            sim.world.room.bump_geometry();
        }
    });

    if !sim.world.room.enabled {
        ui.add_space(6.0);
        ui.label(
            egui::RichText::new(
                "Bật công tắc trên hoặc bấm 1 mẫu bất kỳ để mở không gian phòng & quạt CFD 3D.",
            )
            .size(11.0)
            .color(egui::Color32::from_rgb(142, 160, 186)),
        );
        return;
    }

    // Dải KPI tổng quan 3 cột luôn nhìn rõ trạng thái phòng tức thì
    ui.add_space(6.0);
    {
        let m = &sim.world.room.metrics;
        ui.columns(3, |cols| {
            kpi_tile(
                &mut cols[0],
                "Trong / Ngoài",
                &format!("{:.1}° / {:.0}°", m.avg_temp_c, m.outdoor_temp_c),
                ACCENT_AMBER,
            );
            kpi_tile(
                &mut cols[1],
                "Gió TB / Max",
                &format!("{:.2} / {:.1}", m.avg_speed_mps, m.max_speed_mps),
                ACCENT_CYAN,
            );
            kpi_tile(
                &mut cols[2],
                "Thông gió",
                &format!("{:.0} ACH", m.ach_per_hour),
                ACCENT_GREEN,
            );
        });
    }

    // =========================================================================
    // CHẨN ĐOÁN KỸ SƯ MEP TỰ ĐỘNG (SMART ADVISOR + 1-CLICK FIX + CHỌN MÁY LẠNH)
    // =========================================================================
    ui.add_space(6.0);
    {
        let diags = sim.world.room.diagnose_engineering_issues();
        let (std_btu, kwh_month) = sim.world.room.commercial_ac_recommendation();
        let crit_cnt = diags.iter().filter(|d| d.severity == "CRITICAL").count();
        let warn_cnt = diags.iter().filter(|d| d.severity == "WARN").count();
        let diag_badge = if crit_cnt > 0 {
            format!("{} Lỗi nặng", crit_cnt)
        } else if warn_cnt > 0 {
            format!("{} Cảnh báo", warn_cnt)
        } else {
            "Đạt chuẩn".to_string()
        };
        collapsible_section_card(
            ui,
            "room_smart_mep_advisor_card",
            "Chẩn đoán Kỹ sư MEP Tự động",
            &diag_badge,
            true,
            |ui| {
                ui.label(
                    egui::RichText::new(format!(
                        "Máy lạnh khuyên dùng: {} BTU/h (tải thực {:.0} W) · Điện ~{:.0} kWh/tháng",
                        std_btu, sim.world.room.metrics.total_cooling_load_w, kwh_month
                    ))
                    .monospace()
                    .size(10.3)
                    .color(ACCENT_CYAN),
                );
                ui.add_space(4.0);

                let mut pending_fix: Option<&'static str> = None;
                for item in &diags {
                    let (tag_col, border_col) = match item.severity {
                        "CRITICAL" => (
                            egui::Color32::from_rgb(248, 102, 92),
                            egui::Color32::from_rgb(138, 44, 42),
                        ),
                        "WARN" => (
                            egui::Color32::from_rgb(248, 194, 62),
                            egui::Color32::from_rgb(122, 92, 34),
                        ),
                        _ => (
                            egui::Color32::from_rgb(56, 214, 132),
                            egui::Color32::from_rgb(36, 104, 68),
                        ),
                    };
                    egui::Frame::none()
                        .fill(BG_RECESSED)
                        .stroke(egui::Stroke::new(1.0, border_col))
                        .rounding(5.0)
                        .inner_margin(egui::Margin::symmetric(7.0, 5.0))
                        .show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.horizontal_wrapped(|ui| {
                                ui.label(
                                    egui::RichText::new(format!("[{}]", item.severity))
                                        .monospace()
                                        .strong()
                                        .size(9.8)
                                        .color(tag_col),
                                );
                                ui.label(
                                    egui::RichText::new(&item.title)
                                        .strong()
                                        .size(10.4)
                                        .color(TEXT_PRIMARY),
                                );
                            });
                            ui.label(
                                egui::RichText::new(&item.detail)
                                    .size(9.9)
                                    .color(TEXT_MUTED),
                            );
                            if let (Some(fid), Some(flbl)) = (item.fix_id, item.fix_label) {
                                ui.add_space(2.0);
                                if ui.small_button(flbl).clicked() {
                                    pending_fix = Some(fid);
                                }
                            }
                        });
                    ui.add_space(3.0);
                }
                if let Some(fid) = pending_fix {
                    sim.push_room_undo();
                    let msg = sim.world.room.apply_diagnostic_fix(fid);
                    sim.io_status_msg = msg;
                }
            },
        );
    }

    // =========================================================================
    // MỤC ẨN/HIỆN: NHIỆT ĐỘ TRONG / NGOÀI NHÀ -> MẬT ĐỘ ρ(T) -> ÁP SUẤT -> LƯU TỐC KHÍ
    // (Bật/tắt độc lập, KHÔNG làm ẩn bảng vẽ 2D hay quạt bên dưới!)
    // =========================================================================
    if sim.room_show_thermal_panel {
        ui.add_space(6.0);
        let badge_dt = format!(
            "ΔT {:+.1}°C",
            sim.world.room.metrics.avg_temp_c - sim.world.room.metrics.outdoor_temp_c
        );
        collapsible_section_card(
            ui,
            "room_thermal_pressure_card",
            "Nhiệt độ Trong / Ngoài & Áp suất",
            &badge_dt,
            true,
            |ui| {
                ui.label(
                    egui::RichText::new(
                        "Khí lý tưởng ρ(T)=P/(R·T) -> Chênh mật độ Δρ -> Lực đẩy nổi & chênh áp ΔP(y) đẩy khí thật qua cửa sổ.",
                    )
                    .size(10.3)
                    .color(TEXT_MUTED),
                );
                ui.add_space(4.0);

                let prev_in = sim.world.room.indoor_init_temp_c;
                let prev_out = sim.world.room.outdoor_temp_c;
                let prev_rh_in = sim.world.room.indoor_init_rh_pct;
                let prev_rh_out = sim.world.room.outdoor_rh_pct;
                slider_f32(
                    ui,
                    "Nhiệt độ TRONG nhà (T_in)",
                    &mut sim.world.room.indoor_init_temp_c,
                    14.0..=44.0,
                    1,
                    "°C",
                );
                slider_f32(
                    ui,
                    "Nhiệt độ NGOÀI trời (T_out)",
                    &mut sim.world.room.outdoor_temp_c,
                    4.0..=44.0,
                    1,
                    "°C",
                );
                slider_f32(
                    ui,
                    "Độ ẩm TRONG nhà (RH_in)",
                    &mut sim.world.room.indoor_init_rh_pct,
                    15.0..=95.0,
                    0,
                    "%",
                );
                slider_f32(
                    ui,
                    "Độ ẩm NGOÀI trời (RH_out)",
                    &mut sim.world.room.outdoor_rh_pct,
                    15.0..=95.0,
                    0,
                    "%",
                );
                slider_f32(
                    ui,
                    "Truyền nhiệt tường U",
                    &mut sim.world.room.wall_u_value_w_m2k,
                    0.0..=4.5,
                    2,
                    "W/m²K",
                );

                // Đồng bộ tức thì nhiệt độ & độ ẩm trong nhà / ngoài trời vào đúng miền ô CFD 3D!
                let rmin = rapier3d::prelude::Vector::new(
                    sim.world.room.min_x(),
                    0.0,
                    sim.world.room.min_z(),
                );
                let rmax = rapier3d::prelude::Vector::new(
                    sim.world.room.max_x(),
                    sim.world.room.height_y,
                    sim.world.room.max_z(),
                );
                if (sim.world.room.indoor_init_temp_c - prev_in).abs() > 1e-3 {
                    sim.world
                        .cfd
                        .set_region_temperature(rmin, rmax, sim.world.room.indoor_init_temp_c);
                }
                if (sim.world.room.outdoor_temp_c - prev_out).abs() > 1e-3 {
                    sim.temperature_c = sim.world.room.outdoor_temp_c;
                    sim.world
                        .cfd
                        .set_outside_region_temperature(rmin, rmax, sim.world.room.outdoor_temp_c);
                }
                if (sim.world.room.indoor_init_rh_pct - prev_rh_in).abs() > 0.1 {
                    sim.world
                        .cfd
                        .set_region_humidity(rmin, rmax, sim.world.room.indoor_init_rh_pct, true);
                }
                if (sim.world.room.outdoor_rh_pct - prev_rh_out).abs() > 0.1 {
                    sim.world
                        .cfd
                        .set_region_humidity(rmin, rmax, sim.world.room.outdoor_rh_pct, false);
                }

                ui.add_space(3.0);
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("Nóng 36° / Ngoài 16°").clicked() {
                        sim.world.room.indoor_init_temp_c = 36.0;
                        sim.world.room.outdoor_temp_c = 16.0;
                        sim.temperature_c = 16.0;
                        sim.room_color_by_temp = true;
                        sim.world.cfd.set_region_temperature(rmin, rmax, 36.0);
                        sim.world.cfd.set_outside_region_temperature(rmin, rmax, 16.0);
                    }
                    if ui.small_button("Lạnh 19° / Ngoài 38°").clicked() {
                        sim.world.room.indoor_init_temp_c = 19.0;
                        sim.world.room.outdoor_temp_c = 38.0;
                        sim.temperature_c = 38.0;
                        sim.room_color_by_temp = true;
                        sim.world.cfd.set_region_temperature(rmin, rmax, 19.0);
                        sim.world.cfd.set_outside_region_temperature(rmin, rmax, 38.0);
                    }
                    if ui.small_button("Cân bằng 26°").clicked() {
                        sim.world.room.indoor_init_temp_c = 26.0;
                        sim.world.room.outdoor_temp_c = 26.0;
                        sim.temperature_c = 26.0;
                        sim.world.cfd.set_region_temperature(rmin, rmax, 26.0);
                        sim.world.cfd.set_outside_region_temperature(rmin, rmax, 26.0);
                    }
                });

                ui.add_space(5.0);
                let m = &sim.world.room.metrics;
                ui.columns(2, |cols| {
                    kpi_tile(
                        &mut cols[0],
                        "Mật độ ρ (Trong / Ngoài)",
                        &format!("{:.3} / {:.3}", m.rho_indoor_kg_m3, m.rho_outdoor_kg_m3),
                        TEXT_PRIMARY,
                    );
                    kpi_tile(
                        &mut cols[1],
                        "Áp ống khói ΔP_stack",
                        &format!("{:+.2} Pa", m.stack_pressure_pa),
                        ACCENT_AMBER,
                    );
                });
                ui.add_space(4.0);
                ui.columns(2, |cols| {
                    kpi_tile(
                        &mut cols[0],
                        "Áp dư CFD ΔP_in",
                        &format!("{:+.2} Pa", m.indoor_avg_dp_pa),
                        ACCENT_CYAN,
                    );
                    kpi_tile(
                        &mut cols[1],
                        "Cửa (Vào / Ra m³/s)",
                        &format!("{:.2} / {:.2}", m.window_inflow_m3s, m.window_outflow_m3s),
                        ACCENT_GREEN,
                    );
                });
                ui.add_space(4.0);
                ui.columns(2, |cols| {
                    kpi_tile(
                        &mut cols[0],
                        "Độ ẩm RH / Điểm sương",
                        &format!("{:.0}% · {:.1}°C", m.avg_rh_pct, m.dew_point_c),
                        ACCENT_CYAN,
                    );
                    kpi_tile(
                        &mut cols[1],
                        "Tách ẩm ĐH (Ẩn / Nước)",
                        &format!("{:.0}W · {:.0}ml/h", m.ac_latent_power_w, m.ac_condensate_ml_hr),
                        TEXT_PRIMARY,
                    );
                });

                // Đọc chi tiết từng cửa sổ / cửa đi đang mở từ lưới CFD thực!
                let open_list: Vec<(String, crate::physics::solvers::room_hvac::OpeningFlowTelemetry)> =
                    sim.world
                        .room
                        .openings
                        .iter()
                        .enumerate()
                        .filter(|(_, op)| op.is_open)
                        .map(|(i, op)| {
                            let tag = if op.is_door { "Cửa đi" } else { "Cửa sổ" };
                            let tel = sim
                                .world
                                .room
                                .metrics
                                .opening_flows
                                .get(i)
                                .cloned()
                                .unwrap_or_default();
                            (format!("{} {}", tag, op.side.label()), tel)
                        })
                        .collect();

                if open_list.is_empty() {
                    ui.add_space(4.0);
                    ui.label(
                        egui::RichText::new(
                            "Đang đóng kín tất cả cửa -> Không trao đổi khí ra ngoài (mở cửa sổ ở mục Cấu trúc phòng bên dưới).",
                        )
                        .size(10.3)
                        .color(ACCENT_AMBER),
                    );
                } else {
                    ui.add_space(4.0);
                    for (name, tel) in open_list {
                        egui::Frame::none()
                            .fill(BG_RECESSED)
                            .stroke(egui::Stroke::new(1.0, BORDER_SUBTLE))
                            .rounding(6.0)
                            .inner_margin(egui::Margin::symmetric(7.0, 5.0))
                            .show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.horizontal(|ui| {
                                    ui.label(
                                        egui::RichText::new(&name)
                                            .strong()
                                            .size(10.5)
                                            .color(ACCENT_GREEN),
                                    );
                                    ui.with_layout(
                                        egui::Layout::right_to_left(egui::Align::Center),
                                        |ui| {
                                            ui.label(
                                                egui::RichText::new(format!(
                                                    "ΔP {:+.2} Pa",
                                                    tel.delta_p_pa
                                                ))
                                                .monospace()
                                                .size(9.8)
                                                .color(ACCENT_CYAN),
                                            );
                                        },
                                    );
                                });
                                ui.label(
                                    egui::RichText::new(format!(
                                        "Vào {:.2} | Ra {:.2} m³/s · Trên ra {:+.2} | Dưới vào {:+.2} m/s",
                                        tel.inflow_m3s,
                                        tel.outflow_m3s,
                                        tel.upper_outflow_mps,
                                        tel.lower_inflow_mps
                                    ))
                                    .monospace()
                                    .size(9.6)
                                    .color(TEXT_SECONDARY),
                                );
                            });
                    }
                }
            },
        );
    }

    // 2. Bang ve khong gian 2D tuong tac (Blueprint Canvas) — LUÔN HIỂN THỊ!
    ui.add_space(6.0);
    let wall_badge = format!("{} vách", sim.world.room.drawn_walls.len());
    collapsible_section_card(
        ui,
        "room_blueprint_2d_card",
        "Vẽ không gian mặt bằng 2D (Custom)",
        &wall_badge,
        true,
        |ui| {
        toolbar_group_frame().show(ui, |ui| {
            ui.horizontal_wrapped(|ui| {
                for (tool, lbl) in [
                    (RoomSketchTool::DrawWall, "Vẽ tường"),
                    (RoomSketchTool::ToggleWall, "Kín/Hở"),
                    (RoomSketchTool::AddWindow, "Đục cửa sổ"),
                    (RoomSketchTool::PlaceCeilingFan, "Quạt trần"),
                    (RoomSketchTool::PlaceStandingFan, "Quạt cây"),
                    (RoomSketchTool::PlaceAc, "Điều hòa"),
                    (RoomSketchTool::PlaceHeater, "Nguồn nhiệt"),
                    (RoomSketchTool::Erase, "Xóa"),
                ] {
                    if pill_btn(ui, sim.room_sketch_tool == tool, lbl, ACCENT_BLUE) {
                        sim.room_sketch_tool = tool;
                        sim.room_sketch_drag_start = None;
                    }
                }
            });
        });

        // Thanh chon nhanh Huong nang & Gio nang ngay tren ban ve 2D!
        ui.add_space(3.0);
        ui.horizontal_wrapped(|ui| {
            ui.label(egui::RichText::new("Hướng nắng:").size(10.0).color(ACCENT_AMBER));
            if pill_btn(ui, !sim.world.room.solar_enabled, "Tắt", TEXT_MUTED) {
                sim.world.room.solar_enabled = false;
            }
            for side in [
                RoomWallSide::East,
                RoomWallSide::West,
                RoomWallSide::South,
                RoomWallSide::North,
            ] {
                let active = sim.world.room.solar_enabled && sim.world.room.solar_wall == side;
                if pill_btn(ui, active, side.label(), egui::Color32::from_rgb(245, 168, 42)) {
                    sim.world.room.solar_enabled = true;
                    sim.world.room.solar_wall = side;
                    sim.room_color_by_temp = true;
                }
            }
        });
        if sim.world.room.solar_enabled {
            let irr_now = sim.world.room.current_solar_irradiance_w_m2();
            let floor_sun_c = sim.world.room.metrics.avg_temp_c + (irr_now * sim.world.room.window_shgc / 55.0).clamp(0.0, 18.0);
            ui.horizontal(|ui| {
                ui.add(
                    egui::Slider::new(&mut sim.world.room.solar_hour, 6.0..=18.0)
                        .fixed_decimals(1)
                        .suffix("h"),
                );
                ui.label(
                    egui::RichText::new(format!("{:.0} W/m² · Sàn ~{:.1}°C", irr_now, floor_sun_c))
                        .monospace()
                        .size(9.8)
                        .color(egui::Color32::from_rgb(255, 206, 74)),
                );
            });
        }

        ui.add_space(4.0);
        let canvas_w = ui.available_width().max(220.0);
        let canvas_h = (canvas_w * 0.68).clamp(165.0, 230.0);
        let (rect, resp) =
            ui.allocate_exact_size(egui::vec2(canvas_w, canvas_h), egui::Sense::click_and_drag());
        let painter = ui.painter_at(rect);

        // Khung ban ve kien truc CAD
        painter.rect_filled(rect, 7.0, egui::Color32::from_rgb(9, 14, 22));
        painter.rect_stroke(rect, 7.0, egui::Stroke::new(1.1, BORDER_CARD));

        let wx_min = -2.0_f32;
        let wx_max = 7.2_f32;
        let wz_min = -3.1_f32;
        let wz_max = 3.1_f32;
        let w_to_s = |wx: f32, wz: f32| -> egui::Pos2 {
            let u = ((wx - wx_min) / (wx_max - wx_min)).clamp(0.0, 1.0);
            let v = ((wz - wz_min) / (wz_max - wz_min)).clamp(0.0, 1.0);
            egui::pos2(rect.left() + u * rect.width(), rect.top() + v * rect.height())
        };
        let s_to_w = |p: egui::Pos2| -> (f32, f32) {
            let u = ((p.x - rect.left()) / rect.width().max(1.0)).clamp(0.0, 1.0);
            let v = ((p.y - rect.top()) / rect.height().max(1.0)).clamp(0.0, 1.0);
            (wx_min + u * (wx_max - wx_min), wz_min + v * (wz_max - wz_min))
        };

        // Luoi nen 1m + nhan huong (Tây / Đông / Bắc / Nam)
        let grid_col = egui::Color32::from_rgba_unmultiplied(68, 92, 124, 38);
        for gx in -2..=7 {
            painter.line_segment(
                [w_to_s(gx as f32, wz_min), w_to_s(gx as f32, wz_max)],
                egui::Stroke::new(1.0, grid_col),
            );
        }
        for gz in -3..=3 {
            painter.line_segment(
                [w_to_s(wx_min, gz as f32), w_to_s(wx_max, gz as f32)],
                egui::Stroke::new(1.0, grid_col),
            );
        }
        let compass_col = egui::Color32::from_rgba_unmultiplied(134, 158, 190, 160);
        painter.text(
            egui::pos2(rect.center().x, rect.top() + 8.0),
            egui::Align2::CENTER_CENTER,
            "Bắc (-Z)",
            egui::FontId::monospace(8.5),
            compass_col,
        );
        painter.text(
            egui::pos2(rect.center().x, rect.bottom() - 8.0),
            egui::Align2::CENTER_CENTER,
            "Nam (+Z)",
            egui::FontId::monospace(8.5),
            compass_col,
        );
        painter.text(
            egui::pos2(rect.left() + 6.0, rect.center().y),
            egui::Align2::LEFT_CENTER,
            "Tây",
            egui::FontId::monospace(8.5),
            compass_col,
        );
        painter.text(
            egui::pos2(rect.right() - 6.0, rect.center().y),
            egui::Align2::RIGHT_CENTER,
            "Đông",
            egui::FontId::monospace(8.5),
            compass_col,
        );

        // Nhãn nhiệt độ Trong / Ngoài ngay góc bản vẽ 2D
        painter.text(
            egui::pos2(rect.left() + 7.0, rect.top() + 9.0),
            egui::Align2::LEFT_CENTER,
            format!(
                "Trong {:.0}°C | Ngoài {:.0}°C",
                sim.world.room.metrics.avg_temp_c, sim.world.room.outdoor_temp_c
            ),
            egui::FontId::monospace(8.8),
            ACCENT_AMBER,
        );

        // Luoi vector gio CFD 2D song dong ngay tren ban ve mat bang (to mau theo Toc do hoac Nhiet do!)
        let sy = sim.room_slice_y_m.clamp(0.2, sim.world.room.height_y - 0.15);
        let spd_ref_2d = (sim.world.room.metrics.max_speed_mps * 0.85).clamp(1.6, 3.6);
        let t_lo_2d = sim
            .world
            .room
            .outdoor_temp_c
            .min(sim.world.room.indoor_init_temp_c)
            .min(sim.world.room.metrics.min_temp_c);
        let t_hi_2d = sim
            .world
            .room
            .outdoor_temp_c
            .max(sim.world.room.indoor_init_temp_c)
            .max(sim.world.room.metrics.max_temp_c)
            .max(t_lo_2d + 4.0);
        for ix in 0..14 {
            let px = wx_min + (ix as f32 + 0.5) / 14.0 * (wx_max - wx_min);
            for iz in 0..9 {
                let pz = wz_min + (iz as f32 + 0.5) / 9.0 * (wz_max - wz_min);
                let pv = rapier3d::prelude::Vector::new(px, sy, pz);
                if let Some(v) = sim.world.cfd.sample_velocity_trilinear(pv) {
                    let sp = (v.x * v.x + v.z * v.z).sqrt();
                    if sp > 0.10 {
                        let p0 = w_to_s(px, pz);
                        let dx = (v.x / sp) * (sp * 5.2).clamp(3.0, 14.0);
                        let dz = (v.z / sp) * (sp * 5.2).clamp(3.0, 14.0);
                        let t = if sim.room_color_by_temp {
                            let tc = sim.world.cfd.sample_temperature_trilinear(pv);
                            ((tc - t_lo_2d) / (t_hi_2d - t_lo_2d).max(4.0)).clamp(0.0, 1.0)
                        } else {
                            (sp / spd_ref_2d).clamp(0.0, 1.0)
                        };
                        let (r, g, b) = if t < 0.33 {
                            let u = t / 0.33;
                            (25.0 + 18.0 * u, 95.0 + 140.0 * u, 250.0)
                        } else if t < 0.66 {
                            let u = (t - 0.33) / 0.33;
                            (43.0 + 207.0 * u, 235.0 - 15.0 * u, 250.0 - 210.0 * u)
                        } else {
                            let u = (t - 0.66) / 0.34;
                            (250.0, 220.0 - 155.0 * u, 40.0 - 20.0 * u)
                        };
                        let col = egui::Color32::from_rgba_unmultiplied(r as u8, g as u8, b as u8, 205);
                        let p1 = egui::pos2(p0.x + dx, p0.y + dz);
                        painter.line_segment([p0, p1], egui::Stroke::new(1.5, col));
                        // Đầu mũi tên nhỏ 2D để nhìn rõ hướng luồng gió khắp bản vẽ!
                        let inv_len = 1.0 / (dx * dx + dz * dz).sqrt().max(1e-3);
                        let ux = dx * inv_len;
                        let uz = dz * inv_len;
                        let head = 3.2_f32;
                        let h1 = egui::pos2(p1.x - ux * head - uz * head * 0.55, p1.y - uz * head + ux * head * 0.55);
                        let h2 = egui::pos2(p1.x - ux * head + uz * head * 0.55, p1.y - uz * head - ux * head * 0.55);
                        painter.line_segment([p1, h1], egui::Stroke::new(1.2, col));
                        painter.line_segment([p1, h2], egui::Stroke::new(1.2, col));
                    }
                }
            }
        }

        // Ve 4 tuong bao cua phong (kin = dam xanh, ho = mo dut)
        let rm = &sim.world.room;
        let rx0 = rm.min_x();
        let rx1 = rm.max_x();
        let rz0 = rm.min_z();
        let rz1 = rm.max_z();
        let wall_edges = [
            (w_to_s(rx0, rz0), w_to_s(rx0, rz1), rm.wall_west),
            (w_to_s(rx1, rz0), w_to_s(rx1, rz1), rm.wall_east),
            (w_to_s(rx0, rz0), w_to_s(rx1, rz0), rm.wall_north),
            (w_to_s(rx0, rz1), w_to_s(rx1, rz1), rm.wall_south),
        ];
        for (a, b, closed) in wall_edges {
            let stroke = if closed {
                egui::Stroke::new(3.0, egui::Color32::from_rgb(112, 198, 255))
            } else {
                egui::Stroke::new(1.2, egui::Color32::from_rgba_unmultiplied(110, 130, 160, 90))
            };
            painter.line_segment([a, b], stroke);
        }

        // Ve cua so / cua di dang mo (vach xanh ngoc sang)
        for op in &rm.openings {
            if !op.is_open {
                continue;
            }
            let (a, b) = match op.side {
                RoomWallSide::West | RoomWallSide::East => {
                    let fx = if op.side == RoomWallSide::West { rx0 } else { rx1 };
                    let cz = rz0 + op.u_center * (rz1 - rz0);
                    let hw = op.width_m * 0.5;
                    (w_to_s(fx, (cz - hw).max(rz0)), w_to_s(fx, (cz + hw).min(rz1)))
                }
                RoomWallSide::North | RoomWallSide::South => {
                    let fz = if op.side == RoomWallSide::North { rz0 } else { rz1 };
                    let cx = rx0 + op.u_center * (rx1 - rx0);
                    let hw = op.width_m * 0.5;
                    (w_to_s((cx - hw).max(rx0), fz), w_to_s((cx + hw).min(rx1), fz))
                }
            };
            painter.line_segment(
                [a, b],
                egui::Stroke::new(4.2, egui::Color32::from_rgb(42, 240, 185)),
            );
            // Mũi tên 2D chỉ rõ khí VÀO (xanh cyan) / RA (cam đỏ) ngay tại cửa sổ!
            if let Some((bmin, bmax, n_out)) = rm.opening_world_bounds(op) {
                let mid_w = 0.5 * (bmin + bmax);
                if let Some(v) = sim.world.cfd.sample_velocity_trilinear(mid_w) {
                    let vn = v.dot(&n_out);
                    if vn.abs() > 0.03 {
                        let c2 = egui::pos2(0.5 * (a.x + b.x), 0.5 * (a.y + b.y));
                        let nx = n_out.x;
                        let nz = n_out.z;
                        let sgn = if vn > 0.0 { 1.0_f32 } else { -1.0_f32 }; // +1 ra ngoài, -1 vào phòng
                        let col_io = if vn > 0.0 {
                            egui::Color32::from_rgb(255, 112, 48)
                        } else {
                            egui::Color32::from_rgb(46, 224, 255)
                        };
                        let p_a = egui::pos2(c2.x - nx * sgn * 8.0, c2.y - nz * sgn * 8.0);
                        let p_b = egui::pos2(c2.x + nx * sgn * 10.0, c2.y + nz * sgn * 10.0);
                        painter.line_segment([p_a, p_b], egui::Stroke::new(2.2, col_io));
                        let ux = nx * sgn;
                        let uz = nz * sgn;
                        painter.line_segment(
                            [p_b, egui::pos2(p_b.x - ux * 4.5 - uz * 3.0, p_b.y - uz * 4.5 + ux * 3.0)],
                            egui::Stroke::new(1.8, col_io),
                        );
                        painter.line_segment(
                            [p_b, egui::pos2(p_b.x - ux * 4.5 + uz * 3.0, p_b.y - uz * 4.5 - ux * 3.0)],
                            egui::Stroke::new(1.8, col_io),
                        );
                    }
                }
            }
        }

        // Ve cac vach ngan ve tay (cam)
        for w in &rm.drawn_walls {
            painter.line_segment(
                [w_to_s(w.x0, w.z0), w_to_s(w.x1, w.z1)],
                egui::Stroke::new(3.0, egui::Color32::from_rgb(245, 162, 62)),
            );
        }

        // Ve do noi that can gio & vung nang mat troi tren ban ve 2D
        for it in &rm.furniture {
            if !it.enabled {
                continue;
            }
            let c = w_to_s(it.pos_x, it.pos_z);
            let pw = (it.size_x / (wx_max - wx_min) * rect.width()).max(6.0);
            let ph = (it.size_z / (wz_max - wz_min) * rect.height()).max(6.0);
            let fr = egui::Rect::from_center_size(c, egui::vec2(pw, ph));
            let fill = egui::Color32::from_rgba_unmultiplied(
                (it.color_rgb[0] * 255.0) as u8,
                (it.color_rgb[1] * 255.0) as u8,
                (it.color_rgb[2] * 255.0) as u8,
                130,
            );
            painter.rect_filled(fr, 2.0, fill);
            painter.rect_stroke(fr, 2.0, egui::Stroke::new(1.0, egui::Color32::from_rgb(200, 212, 228)));
        }
        if rm.solar_enabled {
            let irr_2d = rm.current_solar_irradiance_w_m2();
            let sun_col = egui::Color32::from_rgb(255, 206, 62);
            // Tia nắng mũi tên chiếu từ hướng Mặt trời vào phòng trên bản vẽ 2D
            let (ray_dx, ray_dz) = match rm.solar_wall {
                RoomWallSide::West => (1.0_f32, 0.0_f32),
                RoomWallSide::East => (-1.0_f32, 0.0_f32),
                RoomWallSide::North => (0.0_f32, 1.0_f32),
                RoomWallSide::South => (0.0_f32, -1.0_f32),
            };
            for k in -1..=1 {
                let off = k as f32 * 0.95;
                let (sx, sz) = match rm.solar_wall {
                    RoomWallSide::West => (rx0 - 0.85, rm.center_z + off),
                    RoomWallSide::East => (rx1 + 0.85, rm.center_z + off),
                    RoomWallSide::North => (rm.center_x + off, rz0 - 0.75),
                    RoomWallSide::South => (rm.center_x + off, rz1 + 0.75),
                };
                let p_s = w_to_s(sx, sz);
                let p_e = w_to_s(sx + ray_dx * 1.35, sz + ray_dz * 1.35);
                painter.line_segment([p_s, p_e], egui::Stroke::new(1.8, sun_col));
                painter.line_segment(
                    [p_e, egui::pos2(p_e.x - ray_dx * 5.0 - ray_dz * 3.0, p_e.y - ray_dz * 5.0 + ray_dx * 3.0)],
                    egui::Stroke::new(1.5, sun_col),
                );
                painter.line_segment(
                    [p_e, egui::pos2(p_e.x - ray_dx * 5.0 + ray_dz * 3.0, p_e.y - ray_dz * 5.0 - ray_dx * 3.0)],
                    egui::Stroke::new(1.5, sun_col),
                );
            }
            for (pp, pr, sw) in rm.solar_floor_patches() {
                if sw > 5.0 {
                    let c = w_to_s(pp.x, pp.z);
                    let r_px = (pr / (wx_max - wx_min) * rect.width()).clamp(8.0, 30.0);
                    painter.circle_filled(
                        c,
                        r_px,
                        egui::Color32::from_rgba_unmultiplied(255, 186, 38, 76),
                    );
                    painter.circle_stroke(
                        c,
                        r_px,
                        egui::Stroke::new(1.4, egui::Color32::from_rgb(255, 214, 72)),
                    );
                }
            }
            let sun_floor_c = rm.metrics.avg_temp_c + (irr_2d * rm.window_shgc / 55.0).clamp(0.0, 18.0);
            painter.text(
                egui::pos2(rect.right() - 7.0, rect.top() + 9.0),
                egui::Align2::RIGHT_CENTER,
                format!("Nắng {} {:.0}h · {:.0}W/m² (~{:.0}°C)", rm.solar_wall.label(), rm.solar_hour, irr_2d, sun_floor_c),
                egui::FontId::monospace(8.4),
                sun_col,
            );
        }

        // Ve vi tri Quat tran & Quat cay
        for fan in &rm.fans {
            let p = w_to_s(fan.pos_x, fan.pos_z);
            match fan.kind {
                FanKind::Ceiling => {
                    let r_px = (fan.radius_m / (wx_max - wx_min) * rect.width()).clamp(7.0, 28.0);
                    let col = if fan.enabled {
                        egui::Color32::from_rgb(90, 212, 255)
                    } else {
                        egui::Color32::from_rgb(110, 120, 136)
                    };
                    painter.circle_stroke(p, r_px, egui::Stroke::new(1.5, col));
                    for k in 0..4 {
                        let ang = fan.blade_angle_rad + k as f32 * std::f32::consts::FRAC_PI_2;
                        let tip = egui::pos2(p.x + r_px * ang.cos(), p.y + r_px * ang.sin());
                        painter.line_segment([p, tip], egui::Stroke::new(1.8, col));
                    }
                }
                FanKind::Standing => {
                    let col = if fan.enabled {
                        egui::Color32::from_rgb(48, 232, 168)
                    } else {
                        egui::Color32::from_rgb(110, 120, 136)
                    };
                    painter.circle_filled(p, 5.5, col);
                    let yaw = fan.live_yaw_deg.to_radians();
                    let tip = egui::pos2(p.x + 17.0 * yaw.cos(), p.y + 17.0 * yaw.sin());
                    painter.line_segment([p, tip], egui::Stroke::new(2.2, col));
                }
                FanKind::AirConditioner => {
                    let col = if !fan.enabled {
                        egui::Color32::from_rgb(110, 120, 136)
                    } else if fan.set_temp_c <= sim.temperature_c {
                        egui::Color32::from_rgb(72, 212, 255)
                    } else {
                        egui::Color32::from_rgb(255, 132, 62)
                    };
                    let yaw = fan.yaw_deg.to_radians();
                    let lat_x = -yaw.sin();
                    let lat_z = yaw.cos();
                    let half_w = 13.0_f32;
                    let a = egui::pos2(p.x - lat_x * half_w, p.y - lat_z * half_w);
                    let b = egui::pos2(p.x + lat_x * half_w, p.y + lat_z * half_w);
                    painter.line_segment([a, b], egui::Stroke::new(5.0, col));
                    let tip = egui::pos2(p.x + 18.0 * yaw.cos(), p.y + 18.0 * yaw.sin());
                    painter.line_segment([p, tip], egui::Stroke::new(2.0, col));
                }
                FanKind::ExhaustHood => {
                    let col = if fan.enabled {
                        egui::Color32::from_rgb(248, 186, 58)
                    } else {
                        egui::Color32::from_rgb(110, 120, 136)
                    };
                    let hr = egui::Rect::from_center_size(p, egui::vec2(14.0, 10.0));
                    painter.rect_stroke(hr, 2.0, egui::Stroke::new(1.8, col));
                    painter.circle_filled(p, 3.0, col);
                }
            }
        }

        // Ve cac nguon nhiet (Bep / May suoi — cham cam do) & Dau do 3D (vang) tren ban ve 2D
        for hs in &rm.heat_sources {
            let p = w_to_s(hs.pos_x, hs.pos_z);
            let col = if hs.enabled {
                egui::Color32::from_rgb(255, 102, 42)
            } else {
                egui::Color32::from_rgb(110, 120, 136)
            };
            painter.circle_filled(p, 5.5, col);
            painter.circle_stroke(p, 9.0, egui::Stroke::new(1.3, col));
        }
        for pr in &sim.air_probes {
            if !pr.enabled {
                continue;
            }
            let p = w_to_s(pr.pos.x, pr.pos.z);
            let col = egui::Color32::from_rgb(252, 224, 86);
            painter.line_segment([egui::pos2(p.x - 5.0, p.y), egui::pos2(p.x + 5.0, p.y)], egui::Stroke::new(1.4, col));
            painter.line_segment([egui::pos2(p.x, p.y - 5.0), egui::pos2(p.x, p.y + 5.0)], egui::Stroke::new(1.4, col));
            painter.circle_stroke(p, 4.0, egui::Stroke::new(1.2, col));
        }

        // Tuong tac chuot tren bang ve 2D
        if let Some(pointer) = resp.interact_pointer_pos() {
            let (wx, wz) = s_to_w(pointer);
            match sim.room_sketch_tool {
                RoomSketchTool::DrawWall => {
                    if resp.drag_started() {
                        sim.room_sketch_drag_start = Some([wx, wz]);
                    }
                    if let Some([sx, sz]) = sim.room_sketch_drag_start {
                        painter.line_segment(
                            [w_to_s(sx, sz), w_to_s(wx, wz)],
                            egui::Stroke::new(2.2, egui::Color32::from_rgb(255, 206, 86)),
                        );
                        if resp.drag_stopped() {
                            sim.push_room_undo();
                            sim.world.room.add_drawn_wall_with_height(
                                sx,
                                sz,
                                wx,
                                wz,
                                sim.room_draw_wall_height_m,
                            );
                            sim.room_sketch_drag_start = None;
                        }
                    }
                }
                RoomSketchTool::ToggleWall => {
                    if resp.clicked() {
                        let d_w = (wx - rx0).abs();
                        let d_e = (wx - rx1).abs();
                        let d_n = (wz - rz0).abs();
                        let d_s = (wz - rz1).abs();
                        let min_d = d_w.min(d_e).min(d_n).min(d_s);
                        if min_d < 0.75 {
                            sim.push_room_undo();
                            if (min_d - d_w).abs() < 1e-4 {
                                sim.world.room.wall_west = !sim.world.room.wall_west;
                            } else if (min_d - d_e).abs() < 1e-4 {
                                sim.world.room.wall_east = !sim.world.room.wall_east;
                            } else if (min_d - d_n).abs() < 1e-4 {
                                sim.world.room.wall_north = !sim.world.room.wall_north;
                            } else {
                                sim.world.room.wall_south = !sim.world.room.wall_south;
                            }
                            sim.world.room.bump_geometry();
                        }
                    }
                }
                RoomSketchTool::AddWindow => {
                    if resp.clicked() {
                        let d_w = (wx - rx0).abs();
                        let d_e = (wx - rx1).abs();
                        let d_n = (wz - rz0).abs();
                        let d_s = (wz - rz1).abs();
                        let min_d = d_w.min(d_e).min(d_n).min(d_s);
                        if min_d < 0.85 {
                            sim.push_room_undo();
                            let span_x = (rx1 - rx0).max(0.2);
                            let span_z = (rz1 - rz0).max(0.2);
                            if (min_d - d_w).abs() < 1e-4 {
                                sim.world.room.add_opening_on_wall(
                                    RoomWallSide::West,
                                    (wz - rz0) / span_z,
                                    false,
                                );
                            } else if (min_d - d_e).abs() < 1e-4 {
                                sim.world.room.add_opening_on_wall(
                                    RoomWallSide::East,
                                    (wz - rz0) / span_z,
                                    false,
                                );
                            } else if (min_d - d_n).abs() < 1e-4 {
                                sim.world.room.add_opening_on_wall(
                                    RoomWallSide::North,
                                    (wx - rx0) / span_x,
                                    false,
                                );
                            } else {
                                sim.world.room.add_opening_on_wall(
                                    RoomWallSide::South,
                                    (wx - rx0) / span_x,
                                    false,
                                );
                            }
                        }
                    }
                }
                RoomSketchTool::PlaceCeilingFan => {
                    if resp.clicked() {
                        sim.push_room_undo();
                        sim.world.room.add_ceiling_fan(wx, wz);
                    }
                }
                RoomSketchTool::PlaceHeater => {
                    if resp.clicked() {
                        sim.push_room_undo();
                        sim.world.room.add_heat_source(wx, wz, 1500.0, "Máy sưởi / Bếp");
                        sim.room_color_by_temp = true;
                    }
                }
                RoomSketchTool::PlaceStandingFan => {
                    if resp.drag_started() {
                        sim.room_sketch_drag_start = Some([wx, wz]);
                    }
                    if let Some([sx, sz]) = sim.room_sketch_drag_start {
                        painter.line_segment(
                            [w_to_s(sx, sz), w_to_s(wx, wz)],
                            egui::Stroke::new(2.0, egui::Color32::from_rgb(56, 240, 178)),
                        );
                        if resp.drag_stopped() {
                            let dx = wx - sx;
                            let dz = wz - sz;
                            let yaw = if dx * dx + dz * dz > 0.04 {
                                dz.atan2(dx).to_degrees()
                            } else {
                                (sim.world.room.center_z - sz)
                                    .atan2(sim.world.room.center_x - sx)
                                    .to_degrees()
                            };
                            sim.world.room.add_standing_fan(sx, sz, yaw);
                            sim.room_sketch_drag_start = None;
                        }
                    } else if resp.clicked() {
                        let yaw = (sim.world.room.center_z - wz)
                            .atan2(sim.world.room.center_x - wx)
                            .to_degrees();
                        sim.world.room.add_standing_fan(wx, wz, yaw);
                    }
                }
                RoomSketchTool::PlaceAc => {
                    if resp.drag_started() {
                        sim.room_sketch_drag_start = Some([wx, wz]);
                    }
                    if let Some([sx, sz]) = sim.room_sketch_drag_start {
                        painter.line_segment(
                            [w_to_s(sx, sz), w_to_s(wx, wz)],
                            egui::Stroke::new(2.4, egui::Color32::from_rgb(72, 212, 255)),
                        );
                        if resp.drag_stopped() {
                            let dx = wx - sx;
                            let dz = wz - sz;
                            let yaw = if dx * dx + dz * dz > 0.04 {
                                dz.atan2(dx).to_degrees()
                            } else {
                                (sim.world.room.center_z - sz)
                                    .atan2(sim.world.room.center_x - sx)
                                    .to_degrees()
                            };
                            sim.world.room.add_ac_unit(sx, sz, yaw);
                            sim.room_sketch_drag_start = None;
                        }
                    } else if resp.clicked() {
                        let yaw = (sim.world.room.center_z - wz)
                            .atan2(sim.world.room.center_x - wx)
                            .to_degrees();
                        sim.world.room.add_ac_unit(wx, wz, yaw);
                    }
                }
                RoomSketchTool::Erase => {
                    if resp.clicked() {
                        // Xoa quat gan nhat (< 0.55m), neu khong co thi xoa tuong ve tay gan nhat
                        let mut best_fan: Option<(u32, f32)> = None;
                        for fan in &sim.world.room.fans {
                            let d = ((fan.pos_x - wx).powi(2) + (fan.pos_z - wz).powi(2)).sqrt();
                            if d < 0.55 && best_fan.map_or(true, |(_, bd)| d < bd) {
                                best_fan = Some((fan.id, d));
                            }
                        }
                        if let Some((fid, _)) = best_fan {
                            sim.push_room_undo();
                            sim.world.room.remove_fan(fid);
                        } else {
                            let mut best_heat: Option<(u32, f32)> = None;
                            for hs in &sim.world.room.heat_sources {
                                let d = ((hs.pos_x - wx).powi(2) + (hs.pos_z - wz).powi(2)).sqrt();
                                if d < 0.55 && best_heat.map_or(true, |(_, bd)| d < bd) {
                                    best_heat = Some((hs.id, d));
                                }
                            }
                            if let Some((hid, _)) = best_heat {
                                sim.push_room_undo();
                                sim.world.room.remove_heat_source(hid);
                            } else {
                                let mut best_wall: Option<(usize, f32)> = None;
                                for (idx, w) in sim.world.room.drawn_walls.iter().enumerate() {
                                    let vx = w.x1 - w.x0;
                                    let vz = w.z1 - w.z0;
                                    let l2 = (vx * vx + vz * vz).max(1e-5);
                                    let t = (((wx - w.x0) * vx + (wz - w.z0) * vz) / l2).clamp(0.0, 1.0);
                                    let px = w.x0 + vx * t;
                                    let pz = w.z0 + vz * t;
                                    let d = ((wx - px).powi(2) + (wz - pz).powi(2)).sqrt();
                                    if d < 0.45 && best_wall.map_or(true, |(_, bd)| d < bd) {
                                        best_wall = Some((idx, d));
                                    }
                                }
                                if let Some((idx, _)) = best_wall {
                                    sim.push_room_undo();
                                    sim.world.room.drawn_walls.remove(idx);
                                    sim.world.room.bump_geometry();
                                }
                            }
                        }
                    }
                }
            }
        }

        // Tâm ngắm (crosshair) + tọa độ mét trực tiếp khi rê chuột trên bản vẽ 2D
        if let Some(hover_p) = resp.hover_pos() {
            let (hx, hz) = s_to_w(hover_p);
            let ch_col = egui::Color32::from_rgba_unmultiplied(120, 210, 255, 75);
            painter.line_segment(
                [egui::pos2(hover_p.x, rect.top()), egui::pos2(hover_p.x, rect.bottom())],
                egui::Stroke::new(1.0, ch_col),
            );
            painter.line_segment(
                [egui::pos2(rect.left(), hover_p.y), egui::pos2(rect.right(), hover_p.y)],
                egui::Stroke::new(1.0, ch_col),
            );
            painter.text(
                egui::pos2(rect.right() - 7.0, rect.top() + 9.0),
                egui::Align2::RIGHT_CENTER,
                format!("X={:+.1}m  Z={:+.1}m", hx, hz),
                egui::FontId::monospace(8.8),
                ACCENT_CYAN,
            );
        }

        // Gợi ý thao tác trực tiếp theo công cụ đang chọn
        let tool_tip = match sim.room_sketch_tool {
            RoomSketchTool::DrawWall => "Kéo chuột từ điểm đầu tới điểm cuối để vẽ vách ngăn mới.",
            RoomSketchTool::ToggleWall => "Click vào 1 trong 4 cạnh tường bao xanh để đóng / mở tường.",
            RoomSketchTool::AddWindow => "Click trực tiếp lên 1 trong 4 tường bao để đục thêm Cửa sổ mới!",
            RoomSketchTool::PlaceCeilingFan => "Click vào vị trí bất kỳ trên mặt bằng để treo Quạt trần.",
            RoomSketchTool::PlaceStandingFan => "Click hoặc kéo chuột để đặt Quạt cây và chọn hướng thổi.",
            RoomSketchTool::PlaceAc => "Click hoặc kéo chuột sát tường để gắn Điều hòa & hướng thổi.",
            RoomSketchTool::PlaceHeater => "Click vào vị trí bất kỳ để đặt Nguồn nhiệt 1500 W (Bếp/Máy sưởi).",
            RoomSketchTool::Erase => "Click vào quạt / điều hòa / nguồn nhiệt / vách vẽ tay để xóa nhanh.",
        };
        ui.label(egui::RichText::new(tool_tip).size(10.0).color(TEXT_MUTED));

        ui.add_space(4.0);
        let max_wh = sim.world.room.height_y.max(1.2);
        sim.room_draw_wall_height_m = sim.room_draw_wall_height_m.clamp(0.3, max_wh);
        slider_f32(
            ui,
            "Chiều cao vách mới khi vẽ",
            &mut sim.room_draw_wall_height_m,
            0.30..=max_wh,
            2,
            "m",
        );
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Kín hết (4T + Trần)").clicked() {
                sim.world.room.set_all_closed();
            }
            if ui.small_button("Mở hết (Hở)").clicked() {
                sim.world.room.set_all_open();
            }
            if ui.small_button("Xóa tường vẽ tay").clicked() {
                sim.world.room.drawn_walls.clear();
                sim.world.room.bump_geometry();
            }
        });

        // Chinh sua chieu cao / cao do chan tung vach ngan ve tay
        if !sim.world.room.drawn_walls.is_empty() {
            ui.separator();
            ui.strong(format!(
                "Chỉnh vách ngăn vẽ tay ({})",
                sim.world.room.drawn_walls.len()
            ));
            let mut del_wall: Option<usize> = None;
            let mut wall_dirty = false;
            let room_h = sim.world.room.height_y.max(1.2);
            for (idx, w) in sim.world.room.drawn_walls.iter_mut().enumerate() {
                let len = ((w.x1 - w.x0).powi(2) + (w.z1 - w.z0).powi(2)).sqrt();
                ui.horizontal(|ui| {
                    ui.label(
                        egui::RichText::new(format!("Vách #{} (dài {:.1}m)", idx + 1, len))
                            .size(11.0)
                            .color(egui::Color32::from_rgb(245, 178, 86)),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button("Xóa").clicked() {
                            del_wall = Some(idx);
                        }
                    });
                });
                let prev_h = w.height_m;
                let prev_b = w.bottom_y_m;
                slider_f32(ui, "Chiều cao vách", &mut w.height_m, 0.30..=room_h, 2, "m");
                slider_f32(
                    ui,
                    "Cách mặt sàn (vách treo)",
                    &mut w.bottom_y_m,
                    0.0..=(room_h - 0.3).max(0.1),
                    2,
                    "m",
                );
                if (w.height_m - prev_h).abs() > 1e-4 || (w.bottom_y_m - prev_b).abs() > 1e-4 {
                    wall_dirty = true;
                }
            }
            if let Some(i) = del_wall {
                sim.world.room.drawn_walls.remove(i);
                sim.world.room.bump_geometry();
            } else if wall_dirty {
                sim.world.room.bump_geometry();
            }
        }
    });

    // 3. Kich thuoc phong, 4 tuong + tran & cua so / cua di
    ui.add_space(6.0);
    let open_cnt = sim.world.room.openings.iter().filter(|o| o.is_open).count();
    let struct_badge = format!("{}/{} cửa mở", open_cnt, sim.world.room.openings.len());
    collapsible_section_card(
        ui,
        "room_structure_card",
        "Cấu trúc phòng & Cửa thông gió",
        &struct_badge,
        true,
        |ui| {
        let mut geo_changed = false;
        let prev_l = sim.world.room.length_x;
        let prev_w = sim.world.room.width_z;
        let prev_h = sim.world.room.height_y;
        slider_f32(ui, "Chiều dài phòng/xưởng (X)", &mut sim.world.room.length_x, 3.0..=18.0, 1, "m");
        slider_f32(ui, "Chiều rộng phòng/xưởng (Z)", &mut sim.world.room.width_z, 2.4..=12.0, 1, "m");
        slider_f32(ui, "Chiều cao trần/tường (Y)", &mut sim.world.room.height_y, 2.2..=7.0, 1, "m");
        if (sim.world.room.length_x - prev_l).abs() > 1e-4
            || (sim.world.room.width_z - prev_w).abs() > 1e-4
            || (sim.world.room.height_y - prev_h).abs() > 1e-4
        {
            geo_changed = true;
            sim.world.room.bump_fans();
            sim.world.seed_cfd_for_scene();
        }

        ui.columns(2, |cols| {
            geo_changed |= cols[0].checkbox(&mut sim.world.room.wall_west, "Tường Tây (-X)").changed();
            geo_changed |= cols[1].checkbox(&mut sim.world.room.wall_east, "Tường Đông (+X)").changed();
        });
        ui.columns(2, |cols| {
            geo_changed |= cols[0].checkbox(&mut sim.world.room.wall_north, "Tường Bắc (-Z)").changed();
            geo_changed |= cols[1].checkbox(&mut sim.world.room.wall_south, "Tường Nam (+Z)").changed();
        });
        geo_changed |= ui.checkbox(&mut sim.world.room.has_ceiling, "Trần nhà kín (+Y)").changed();

        if !sim.world.room.openings.is_empty() {
            ui.separator();
            ui.label(
                egui::RichText::new("Cửa đi & Cửa sổ (Đục thật trên CFD & Collider Rapier3D):")
                    .size(10.8)
                    .color(TEXT_SECONDARY),
            );
            let mut del_op: Option<usize> = None;
            let room_h = sim.world.room.height_y.max(1.2);
            for (idx, op) in sim.world.room.openings.iter_mut().enumerate() {
                let tag = if op.is_door { "Cửa đi" } else { "Cửa sổ" };
                let lbl = format!("Mở {} · {}", tag, op.side.label());
                ui.horizontal(|ui| {
                    if ui.checkbox(&mut op.is_open, lbl).changed() {
                        geo_changed = true;
                    }
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button("Xóa").clicked() {
                            del_op = Some(idx);
                        }
                    });
                });
                if op.is_open {
                    let mut open_pct = op.open_fraction * 100.0;
                    let prev_pct = open_pct;
                    let prev_w = op.width_m;
                    let prev_b = op.bottom_y_m;
                    let prev_t = op.top_y_m;
                    slider_f32(ui, "  Mức hé mở", &mut open_pct, 10.0..=100.0, 0, "%");
                    slider_f32(ui, "  Chiều rộng cửa", &mut op.width_m, 0.45..=3.2, 2, "m");
                    slider_f32(ui, "  Mép dưới (bệ)", &mut op.bottom_y_m, 0.0..=(room_h - 0.5).max(0.2), 2, "m");
                    slider_f32(ui, "  Mép trên", &mut op.top_y_m, (op.bottom_y_m + 0.3).min(room_h)..=room_h, 2, "m");
                    op.open_fraction = (open_pct / 100.0).clamp(0.10, 1.0);
                    if (open_pct - prev_pct).abs() > 0.5
                        || (op.width_m - prev_w).abs() > 1e-3
                        || (op.bottom_y_m - prev_b).abs() > 1e-3
                        || (op.top_y_m - prev_t).abs() > 1e-3
                    {
                        geo_changed = true;
                    }
                }
            }
            if let Some(i) = del_op {
                sim.world.room.remove_opening(i);
                geo_changed = false;
            }
        }

        if geo_changed {
            sim.world.room.bump_geometry();
        }
    });

    ui.add_space(6.0);
    if !sim.right_panel_open {
        if ui
            .add_sized(
                [ui.available_width(), 26.0],
                egui::Button::new("Mở Panel Phải: Quạt, Điều hòa, Heatmap & Báo cáo MEP ->"),
            )
            .clicked()
        {
            sim.right_panel_open = true;
            sim.right_panel_mode = RightPanelMode::Inspector;
        }
    } else {
        ui.label(
            egui::RichText::new(
                "Bên phải màn hình: Quạt/Điều hòa · Nguồn nhiệt · Heatmap 2 mặt cắt · ASHRAE PMV/CO₂ · Nắng · Nội thất & Tối ưu MEP.",
            )
            .size(10.0)
            .color(ACCENT_CYAN),
        );
    }
}

/// Panel Phải của Tab Phòng: Thiết bị HVAC, Nguồn nhiệt, Đầu dò, Heatmap 2 mặt cắt, Báo cáo ASHRAE, Nắng & Tối ưu MEP
fn render_room_right_panel(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Thiết bị HVAC, Heatmap & Báo cáo MEP",
        "Điều khiển quạt/điều hòa, nguồn nhiệt, mặt cắt Heatmap song song và chẩn đoán ASHRAE 55 / IAQ",
    );

    // 4. Danh sach & dieu khien Quat tran / Quat cay / Dieu hoa
    let fan_badge = format!("{} thiết bị", sim.world.room.fans.len());
    collapsible_section_card(
        ui,
        "room_fans_ac_card",
        "Quạt trần, Quạt cây & Điều hòa",
        &fan_badge,
        true,
        |ui| {
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("+ Quạt trần").clicked() {
                sim.world.room.add_ceiling_fan_auto();
            }
            if ui.small_button("+ Quạt cây").clicked() {
                let cx = sim.world.room.min_x() + 0.9;
                let cz = sim.world.room.center_z;
                sim.world.room.add_standing_fan(cx, cz, 0.0);
            }
            if ui.small_button("+ Điều hòa").clicked() {
                sim.world.room.add_ac_unit_auto();
                sim.room_color_by_temp = true;
            }
            if ui.small_button("+ Máy hút mùi").clicked() {
                sim.push_room_undo();
                sim.world.room.add_exhaust_hood_auto();
            }
        });

        let mut remove_id: Option<u32> = None;
        let mut fan_visual_dirty = false;
        let room_x_range = (sim.world.room.min_x() - 1.0)..=(sim.world.room.max_x() + 1.0);
        let room_z_range = (sim.world.room.min_z() - 0.8)..=(sim.world.room.max_z() + 0.8);
        let room_h_max = (sim.world.room.height_y - 0.24).max(1.9);

        for (idx, fan) in sim.world.room.fans.iter_mut().enumerate() {
            ui.separator();
            let title = match fan.kind {
                FanKind::Ceiling => format!("Quạt trần #{}", idx + 1),
                FanKind::Standing => format!("Quạt cây #{}", idx + 1),
                FanKind::AirConditioner => format!("Điều hòa #{}", idx + 1),
                FanKind::ExhaustHood => format!("Máy hút mùi #{}", idx + 1),
            };
            ui.horizontal(|ui| {
                ui.checkbox(&mut fan.enabled, title);
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.small_button("Xóa").clicked() {
                        remove_id = Some(fan.id);
                    }
                    let info = if fan.kind == FanKind::AirConditioner {
                        format!("{:.0}°C · {:.2} m³/s", fan.set_temp_c, fan.live_airflow_m3s)
                    } else if fan.kind == FanKind::ExhaustHood {
                        format!("Hút {:.2} m³/s · {:.0}W", fan.live_airflow_m3s, fan.electric_power_watts())
                    } else {
                        format!("Q={:.2} m³/s · {:.1}N", fan.live_airflow_m3s, fan.live_thrust_n)
                    };
                    ui.label(
                        egui::RichText::new(info)
                            .monospace()
                            .size(10.0)
                            .color(egui::Color32::from_rgb(112, 214, 255)),
                    );
                });
            });

            let prev_x = fan.pos_x;
            let prev_z = fan.pos_z;
            let prev_r = fan.radius_m;
            let prev_h = fan.mount_height_m;
            let prev_yaw = fan.yaw_deg;
            let prev_temp = fan.set_temp_c;

            match fan.kind {
                FanKind::Ceiling => {
                    slider_f32(ui, "Tốc độ quay", &mut fan.rpm, 0.0..=450.0, 0, "RPM");
                    slider_f32(ui, "Bán kính cánh", &mut fan.radius_m, 0.35..=1.10, 2, "m");
                    ui.checkbox(&mut fan.reverse_flow, "Đảo chiều hút ngược lên trần (Chế độ Đông)");
                }
                FanKind::Standing => {
                    slider_f32(ui, "Tốc độ quay", &mut fan.rpm, 0.0..=1650.0, 0, "RPM");
                    slider_f32(ui, "Bán kính cánh", &mut fan.radius_m, 0.14..=0.40, 2, "m");
                    slider_f32(ui, "Chiều cao trụ quạt", &mut fan.mount_height_m, 0.65..=1.80, 2, "m");
                    slider_f32(ui, "Góc hướng ngang", &mut fan.yaw_deg, -180.0..=180.0, 0, "°");
                    slider_f32(ui, "Góc ngẩng/cúi", &mut fan.tilt_deg, -25.0..=35.0, 0, "°");
                    ui.checkbox(&mut fan.oscillate, "Bật tuốc năng quay qua lại (±42°)");
                    if !fan.oscillate {
                        fan.live_yaw_deg = fan.yaw_deg;
                    }
                }
                FanKind::AirConditioner => {
                    slider_f32(ui, "Nhiệt độ cài đặt", &mut fan.set_temp_c, 16.0..=30.0, 1, "°C");
                    slider_f32(ui, "Quạt dàn lạnh", &mut fan.rpm, 0.0..=1500.0, 0, "RPM");
                    slider_f32(ui, "Độ cao treo tường", &mut fan.mount_height_m, 1.70..=room_h_max, 2, "m");
                    slider_f32(ui, "Hướng thổi ngang", &mut fan.yaw_deg, -180.0..=180.0, 0, "°");
                    slider_f32(ui, "Góc cánh vẫy", &mut fan.tilt_deg, -55.0..=5.0, 0, "°");
                    ui.checkbox(&mut fan.oscillate, "Bật cánh vẫy đảo gió lên/xuống");
                    if !fan.oscillate {
                        fan.live_tilt_deg = fan.tilt_deg;
                    }
                }
                FanKind::ExhaustHood => {
                    slider_f32(ui, "Tốc độ hút", &mut fan.rpm, 0.0..=1800.0, 0, "RPM");
                    slider_f32(ui, "Độ cao chụp hút", &mut fan.mount_height_m, 1.40..=room_h_max, 2, "m");
                    slider_f32(ui, "Bán kính chụp", &mut fan.radius_m, 0.22..=0.58, 2, "m");
                }
            }
            slider_f32(ui, "Vị trí X", &mut fan.pos_x, room_x_range.clone(), 2, "m");
            slider_f32(ui, "Vị trí Z", &mut fan.pos_z, room_z_range.clone(), 2, "m");

            if (fan.pos_x - prev_x).abs() > 1e-4
                || (fan.pos_z - prev_z).abs() > 1e-4
                || (fan.radius_m - prev_r).abs() > 1e-4
                || (fan.mount_height_m - prev_h).abs() > 1e-4
                || (fan.kind == FanKind::AirConditioner
                    && ((fan.yaw_deg - prev_yaw).abs() > 1e-4
                        || (fan.set_temp_c - prev_temp).abs() > 1e-4))
            {
                fan_visual_dirty = true;
            }
        }
        if let Some(id) = remove_id {
            sim.world.room.remove_fan(id);
        } else if fan_visual_dirty {
            sim.world.room.bump_fans();
        }
    });

    // 5. Nguon nhiet (Bep / May suoi / Cua nang) & Dau do diem 3D tuong tac
    ui.add_space(6.0);
    let hp_badge = format!(
        "{} nhiệt · {} đầu dò",
        sim.world.room.heat_sources.len(),
        sim.air_probes.len()
    );
    collapsible_section_card(
        ui,
        "room_heaters_probes_card",
        "Nguồn nhiệt (Watt) & Đầu dò điểm 3D",
        &hp_badge,
        false,
        |ui| {
            ui.horizontal_wrapped(|ui| {
                if ui.small_button("+ Máy sưởi 1500W").clicked() {
                    sim.push_room_undo();
                    let cx = sim.world.room.center_x;
                    let cz = sim.world.room.center_z;
                    sim.world.room.add_heat_source(cx, cz, 1500.0, "Máy sưởi");
                    sim.room_color_by_temp = true;
                }
                if ui.small_button("+ Người (100W · CO₂)").clicked() {
                    sim.push_room_undo();
                    let cx = sim.world.room.center_x + 0.8;
                    let cz = sim.world.room.center_z;
                    sim.world.room.add_heat_and_co2_source(cx, cz, 100.0, 0.35, "Người ngồi");
                }
                if ui.small_button("+ Bếp/Khói (1800W · CO₂)").clicked() {
                    sim.push_room_undo();
                    let cx = sim.world.room.max_x() - 0.85;
                    let cz = sim.world.room.min_z() + 0.85;
                    sim.world.room.add_heat_and_co2_source(cx, cz, 1800.0, 2.20, "Bếp / Khói");
                    sim.room_heatmap_field = CfdHeatmapField::Co2Ppm;
                }
                if ui.small_button("+ Đầu dò 3D").clicked() && sim.air_probes.len() < 3 {
                    let n = sim.air_probes.len() + 1;
                    sim.air_probes.push(AirProbe {
                        name: format!("Đầu dò #{}", n),
                        enabled: true,
                        pos: Vec3::new(sim.world.room.max_x() - 0.3, 1.5, sim.world.room.center_z),
                        live_vel: Vec3::ZERO,
                        live_speed_mps: 0.0,
                        live_temp_c: 26.0,
                        live_rh_pct: 60.0,
                        live_dp_pa: 0.0,
                        live_vorticity: 0.0,
                        live_pmv: 0.0,
                        live_ppd_pct: 5.0,
                        live_dr_pct: 0.0,
                        live_co2_ppm: 420.0,
                        live_age_s: 0.0,
                    });
                }
            });

            let mut del_h: Option<u32> = None;
            let hs_x_rng = (sim.world.room.min_x() + 0.25)..=(sim.world.room.max_x() - 0.25);
            let hs_z_rng = (sim.world.room.min_z() + 0.25)..=(sim.world.room.max_z() - 0.25);
            for hs in &mut sim.world.room.heat_sources {
                ui.separator();
                ui.horizontal(|ui| {
                    ui.checkbox(&mut hs.enabled, format!("{} #{}" , hs.label, hs.id));
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button("Xóa").clicked() {
                            del_h = Some(hs.id);
                        }
                    });
                });
                slider_f32(ui, "Công suất nhiệt", &mut hs.power_watts, 0.0..=4000.0, 0, "W");
                slider_f32(ui, "Phát thải CO₂ / Khói", &mut hs.co2_emission_lpm, 0.0..=6.0, 2, "L/ph");
                slider_f32(ui, "  Vị trí X", &mut hs.pos_x, hs_x_rng.clone(), 2, "m");
                slider_f32(ui, "  Vị trí Z", &mut hs.pos_z, hs_z_rng.clone(), 2, "m");
            }
            if let Some(id) = del_h {
                sim.world.room.remove_heat_source(id);
            }

            let mut del_p: Option<usize> = None;
            let rx_rng = (sim.world.room.min_x() - 1.5)..=(sim.world.room.max_x() + 1.5);
            let rz_rng = (sim.world.room.min_z() - 1.0)..=(sim.world.room.max_z() + 1.0);
            let ry_rng = 0.15..=(sim.world.room.height_y - 0.1).max(0.5);
            for (idx, pr) in sim.air_probes.iter_mut().enumerate() {
                ui.separator();
                ui.horizontal(|ui| {
                    ui.checkbox(&mut pr.enabled, &pr.name);
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button("Xóa").clicked() {
                            del_p = Some(idx);
                        }
                    });
                });
                if pr.enabled {
                    ui.monospace(format!(
                        "|v|={:.2}m/s | T={:.1}°C | ΔP={:+.2}Pa | RH={:.0}%",
                        pr.live_speed_mps, pr.live_temp_c, pr.live_dp_pa, pr.live_rh_pct
                    ));
                    ui.monospace(format!(
                        "PMV={:+.2} (PPD {:.0}%) | DR={:.0}% | CO₂={:.0}ppm | Age={:.0}s",
                        pr.live_pmv, pr.live_ppd_pct, pr.live_dr_pct, pr.live_co2_ppm, pr.live_age_s
                    ));
                    slider_f32(ui, "  X đầu dò", &mut pr.pos.x, rx_rng.clone(), 2, "m");
                    slider_f32(ui, "  Y đầu dò", &mut pr.pos.y, ry_rng.clone(), 2, "m");
                    slider_f32(ui, "  Z đầu dò", &mut pr.pos.z, rz_rng.clone(), 2, "m");
                }
            }
            if let Some(i) = del_p {
                sim.air_probes.remove(i);
            }
        },
    );

    // 6. Hien thi dong khi phong, Mat cat Heatmap 2D lien tuc & Thong so do dac
    ui.add_space(6.0);
    let vis_badge = if sim.room_heatmap_field != CfdHeatmapField::Off {
        sim.room_heatmap_field.label()
    } else if sim.room_color_by_temp {
        "Màu Nhiệt"
    } else {
        "Màu Tốc độ"
    };
    collapsible_section_card(
        ui,
        "room_flow_vis_card",
        "Heatmap 2D, Dòng khí & Đo đạc",
        vis_badge,
        true,
        |ui| {
        ui.label(
            egui::RichText::new("Mặt cắt Heatmap tô màu liên tục (chuẩn Ansys/OpenFOAM):")
                .size(10.5)
                .color(TEXT_SECONDARY),
        );
        ui.horizontal_wrapped(|ui| {
            for f in CfdHeatmapField::ALL {
                if pill_btn(ui, sim.room_heatmap_field == f, f.label(), ACCENT_BLUE) {
                    sim.room_heatmap_field = f;
                }
            }
        });
        if sim.room_heatmap_field != CfdHeatmapField::Off {
            ui.checkbox(
                &mut sim.room_heatmap_dual,
                "Hiện song song 2 mặt cắt (Ngang X–Z + Đứng X–Y)",
            );
            ui.columns(2, |cols| {
                cols[0].add_enabled_ui(!sim.room_heatmap_dual, |ui| {
                    ui.checkbox(&mut sim.room_heatmap_vertical, "Mặt cắt Đứng (X–Y)");
                });
                cols[1].checkbox(&mut sim.room_show_colorbar, "Thước màu Colorbar");
            });
            slider_f32(
                ui,
                "Độ đậm mặt cắt Heatmap",
                &mut sim.room_heatmap_alpha,
                0.20..=0.88,
                2,
                "",
            );
        } else {
            ui.checkbox(&mut sim.room_show_colorbar, "Hiện thước màu Colorbar 3D");
        }
        ui.separator();
        ui.checkbox(
            &mut sim.room_show_fan_streamlines,
            "Đường dòng 3D liên tục từ Quạt & Điều hòa",
        );
        ui.checkbox(
            &mut sim.room_show_window_streamlines,
            "Đường dòng 3D qua Cửa sổ / Cửa đi (soi đối lưu 2 chiều)",
        );
        ui.checkbox(&mut sim.room_show_tracers, "Dải hạt dòng khí 3D (Ribbon Tracers)");
        if sim.room_show_tracers {
            slider_usize(
                ui,
                "Mật độ luồng khí 3D",
                &mut sim.room_tracer_count,
                200..=1400,
                "dải",
            );
        }
        ui.checkbox(&mut sim.room_show_slice_vectors, "Lát cắt ngang vector gió (X–Z)");
        ui.checkbox(
            &mut sim.room_show_vertical_slice,
            "Lát cắt đứng (X–Y · soi vòng đối lưu trần–sàn)",
        );
        ui.checkbox(
            &mut sim.room_color_by_temp,
            "Tô màu theo Nhiệt độ (°C: Xanh lạnh -> Đỏ nóng)",
        );
        ui.checkbox(&mut sim.room_xray_walls, "Tường trong suốt (X-Ray nhìn vào phòng kín)");
        slider_f32(
            ui,
            "Độ cao lát cắt gió Y",
            &mut sim.room_slice_y_m,
            0.20..=(sim.world.room.height_y - 0.15).max(0.5),
            2,
            "m",
        );

        ui.separator();
        let m = &sim.world.room.metrics;
        ui.monospace(format!(
            "Nhiệt: Trong {:.1}°C (Min {:.1}/Max {:.1}) | Ngoài {:.1}°C",
            m.avg_temp_c, m.min_temp_c, m.max_temp_c, m.outdoor_temp_c
        ));
        ui.monospace(format!(
            "Vận tốc TB: {:.2} m/s | Cực đại: {:.2} m/s",
            m.avg_speed_mps, m.max_speed_mps
        ));
        ui.monospace(format!(
            "Vùng tù khí (<0.25m/s): {:.1}% | Xoáy: {:.2}/s",
            m.dead_zone_pct, m.avg_vorticity
        ));
        ui.monospace(format!(
            "Thông gió qua cửa: {:.2} m³/s ({:.0} ACH)",
            m.ventilation_flux_m3s, m.ach_per_hour
        ));
        let air_frac = (1.0 - m.dead_zone_pct / 100.0).clamp(0.0, 1.0);
        draw_progress_bar(
            ui,
            air_frac,
            egui::Color32::from_rgb(38, 178, 198),
            &format!("Độ thoáng lưu thông phòng: {:.0}%", air_frac * 100.0),
        );
    });

    // 7. Chi so Tien nghi Nhiet ASHRAE 55 / ISO 7730 (PMV, PPD, Draft Risk) & IAQ (CO2, Tuoi khi)
    ui.add_space(6.0);
    let comfort_badge = format!(
        "PMV {:+.2} · CO₂ {:.0}",
        sim.world.room.metrics.avg_pmv, sim.world.room.metrics.avg_co2_ppm
    );
    collapsible_section_card(
        ui,
        "room_ashrae_iaq_card",
        "Tiện nghi ASHRAE 55 (PMV/PPD/DR) & IAQ (CO₂)",
        &comfort_badge,
        true,
        |ui| {
            let m = &sim.world.room.metrics;
            let pmv_col = if m.avg_pmv.abs() <= 0.5 {
                egui::Color32::from_rgb(56, 214, 132)
            } else if m.avg_pmv.abs() <= 1.2 {
                egui::Color32::from_rgb(245, 190, 56)
            } else {
                egui::Color32::from_rgb(245, 88, 72)
            };
            ui.horizontal(|ui| {
                ui.label(
                    egui::RichText::new(format!(
                        "PMV: {:+.2} | PPD: {:.0}% | Max Draft DR: {:.0}%",
                        m.avg_pmv, m.avg_ppd_pct, m.max_draft_risk_pct
                    ))
                    .monospace()
                    .size(11.0)
                    .color(pmv_col),
                );
            });
            ui.monospace(format!(
                "Độ lệch nhiệt σ_T: {:.2}°C | Gió vùng ngồi (0.1–1.2m): {:.2} m/s",
                m.temp_std_dev_c, m.occupied_avg_speed_mps
            ));
            ui.monospace(format!(
                "CO₂ TB: {:.0} ppm (Max {:.0}) | Tuổi khí: {:.0}s (Max {:.0}s)",
                m.avg_co2_ppm, m.max_co2_ppm, m.avg_age_of_air_s, m.max_age_of_air_s
            ));
            ui.add_space(3.0);
            slider_f32(
                ui,
                "Hoạt động cơ thể (Met: 1.0 nghỉ · 1.2 việc)",
                &mut sim.world.room.occupant_met,
                0.8..=2.4,
                2,
                "met",
            );
            slider_f32(
                ui,
                "Độ dày quần áo (Clo: 0.5 hè · 1.0 vest)",
                &mut sim.world.room.occupant_clo,
                0.25..=1.50,
                2,
                "clo",
            );
            let prev_co2 = sim.world.room.indoor_init_co2_ppm;
            slider_f32(
                ui,
                "CO₂ ban đầu trong phòng",
                &mut sim.world.room.indoor_init_co2_ppm,
                420.0..=2500.0,
                0,
                "ppm",
            );
            if (sim.world.room.indoor_init_co2_ppm - prev_co2).abs() > 5.0 {
                let rmin = Vector::new(sim.world.room.min_x(), 0.0, sim.world.room.min_z());
                let rmax = Vector::new(
                    sim.world.room.max_x(),
                    sim.world.room.height_y,
                    sim.world.room.max_z(),
                );
                let c_in = sim.world.room.indoor_init_co2_ppm;
                sim.world.cfd.set_region_co2(rmin, rmax, c_in, true);
            }
            ui.horizontal_wrapped(|ui| {
                if ui.small_button("Soi Heatmap PMV").clicked() {
                    sim.room_heatmap_field = CfdHeatmapField::PmvComfort;
                }
                if ui.small_button("Soi Gió lùa DR%").clicked() {
                    sim.room_heatmap_field = CfdHeatmapField::DraftRisk;
                }
                if ui.small_button("Soi CO₂/Khói").clicked() {
                    sim.room_heatmap_field = CfdHeatmapField::Co2Ppm;
                }
                if ui.small_button("Soi Tuổi khí").clicked() {
                    sim.room_heatmap_field = CfdHeatmapField::AgeOfAir;
                }
            });
        },
    );

    // 8. Buc xa Mat troi qua cua so kinh & Cach nhiet tuong (U-value -> Tai lanh BTU/h)
    ui.add_space(6.0);
    let solar_badge = format!("{:.0} BTU/h", sim.world.room.metrics.recommended_ac_btu_hr);
    collapsible_section_card(
        ui,
        "room_solar_insulation_card",
        "Bức xạ Mặt trời & Cách nhiệt Tường (BTU/h)",
        &solar_badge,
        false,
        |ui| {
            ui.checkbox(
                &mut sim.world.room.solar_enabled,
                "Bật nắng chiếu qua cửa sổ kính (Solar Heat Gain xuống sàn)",
            );
            if sim.world.room.solar_enabled {
                ui.horizontal_wrapped(|ui| {
                    for side in [
                        RoomWallSide::East,
                        RoomWallSide::West,
                        RoomWallSide::South,
                        RoomWallSide::North,
                    ] {
                        if pill_btn(
                            ui,
                            sim.world.room.solar_wall == side,
                            side.label(),
                            egui::Color32::from_rgb(240, 152, 42),
                        ) {
                            sim.world.room.solar_wall = side;
                        }
                    }
                });
                slider_f32(ui, "Giờ nắng trong ngày", &mut sim.world.room.solar_hour, 6.0..=18.0, 1, "h");
                slider_f32(
                    ui,
                    "Hệ số truyền nắng kính (SHGC)",
                    &mut sim.world.room.window_shgc,
                    0.15..=0.88,
                    2,
                    "",
                );
                slider_f32(
                    ui,
                    "Cường độ nắng đỉnh",
                    &mut sim.world.room.solar_peak_irradiance_w_m2,
                    200.0..=1100.0,
                    0,
                    "W/m²",
                );
            }
            ui.separator();
            ui.label(
                egui::RichText::new("Cách nhiệt tường bao (chọn mẫu nhanh hoặc kéo U-value):")
                    .size(10.5)
                    .color(TEXT_SECONDARY),
            );
            ui.horizontal_wrapped(|ui| {
                for p in WallInsulationPreset::ALL {
                    let sel = (sim.world.room.wall_u_value_w_m2k - p.u_value()).abs() < 0.08;
                    if pill_btn(ui, sel, p.label(), ACCENT_BLUE) {
                        sim.world.room.wall_u_value_w_m2k = p.u_value();
                    }
                }
            });
            slider_f32(
                ui,
                "Hệ số truyền nhiệt tường U",
                &mut sim.world.room.wall_u_value_w_m2k,
                0.0..=6.0,
                2,
                "W/m²K",
            );
            let m = &sim.world.room.metrics;
            ui.separator();
            ui.monospace(format!(
                "Tải nắng: {:.0}W | Tường: {:.0}W | Nội nhiệt: {:.0}W | Gió tươi: {:.0}W",
                m.solar_gain_load_w, m.wall_conduction_load_w, m.internal_heat_load_w, m.ventilation_load_w
            ));
            ui.label(
                egui::RichText::new(format!(
                    "Tổng tải lạnh thực tế: {:.0} W ≈ {:.0} BTU/h",
                    m.total_cooling_load_w, m.recommended_ac_btu_hr
                ))
                .monospace()
                .size(11.0)
                .color(ACCENT_CYAN),
            );
        },
    );

    // 9. Do Noi that can gio (CFD + Collider 3D) & Tuong tac truc tiep voi MicroDuck!
    ui.add_space(6.0);
    let furn_badge = format!("{} đồ nội thất", sim.world.room.furniture.len());
    collapsible_section_card(
        ui,
        "room_furniture_duck_card",
        "Đồ Nội thất Cản gió & Thả MicroDuck vào Phòng",
        &furn_badge,
        false,
        |ui| {
            ui.horizontal_wrapped(|ui| {
                for fk in FurnitureKind::ALL {
                    if ui.small_button(format!("+ {}", fk.label())).clicked() {
                        sim.push_room_undo();
                        sim.world.room.add_furniture_auto(fk);
                    }
                }
            });
            let mut del_f: Option<u32> = None;
            let mut furn_dirty = false;
            let fx_rng = (sim.world.room.min_x() + 0.2)..=(sim.world.room.max_x() - 0.2);
            let fz_rng = (sim.world.room.min_z() + 0.2)..=(sim.world.room.max_z() - 0.2);
            let fh_max = (sim.world.room.height_y - 0.15).max(0.5);
            for item in &mut sim.world.room.furniture {
                ui.separator();
                let prev = (
                    item.enabled,
                    item.pos_x,
                    item.pos_z,
                    item.size_x,
                    item.size_y,
                    item.size_z,
                    item.yaw_deg,
                );
                ui.horizontal(|ui| {
                    ui.checkbox(&mut item.enabled, &item.label);
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button("Xóa").clicked() {
                            del_f = Some(item.id);
                        }
                    });
                });
                slider_f32(ui, "  Vị trí X", &mut item.pos_x, fx_rng.clone(), 2, "m");
                slider_f32(ui, "  Vị trí Z", &mut item.pos_z, fz_rng.clone(), 2, "m");
                slider_f32(ui, "  Dài X", &mut item.size_x, 0.15..=3.2, 2, "m");
                slider_f32(ui, "  Cao Y", &mut item.size_y, 0.20..=fh_max, 2, "m");
                slider_f32(ui, "  Rộng Z", &mut item.size_z, 0.15..=2.8, 2, "m");
                slider_f32(ui, "  Xoay Yaw", &mut item.yaw_deg, -180.0..=180.0, 0, "°");
                let cur = (
                    item.enabled,
                    item.pos_x,
                    item.pos_z,
                    item.size_x,
                    item.size_y,
                    item.size_z,
                    item.yaw_deg,
                );
                if cur != prev {
                    furn_dirty = true;
                }
            }
            if let Some(id) = del_f {
                sim.world.room.remove_furniture(id);
            } else if furn_dirty {
                sim.world.room.bump_geometry();
            }

            ui.separator();
            ui.label(
                egui::RichText::new("Thử nghiệm MicroDuck 14-DOF trực tiếp trong luồng quạt/điều hòa phòng:")
                    .size(10.5)
                    .color(TEXT_SECONDARY),
            );
            ui.horizontal_wrapped(|ui| {
                if ui.button("Thả MicroDuck vào Phòng").clicked() {
                    let cx = sim.world.room.center_x;
                    let cz = sim.world.room.center_z;
                    sim.enable_duck = true;
                    sim.world.duck.enabled = true;
                    sim.world.duck.cfg.spawn_x_m = cx;
                    sim.world.duck.cfg.spawn_y_m = 0.14;
                    sim.world.duck.cfg.spawn_z_m = cz;
                    sim.world.duck.cfg.target_x_m = cx;
                    sim.world.duck.cfg.target_y_m = 1.25;
                    sim.world.duck.cfg.target_z_m = cz;
                    sim.world.duck.mode = DuckControlMode::BalanceStand;
                    sim.duck_mode = DuckControlMode::BalanceStand;
                    sim.reset();
                    sim.selected_object = SelectedObject::MicroDuck;
                    sim.is_running = true;
                    sim.io_status_msg = "[ROOM] Da tha MicroDuck vao giua phong CFD 3D!".to_string();
                }
                if sim.enable_duck {
                    if ui.small_button("Đi bộ ONNX").clicked() {
                        sim.duck_mode = DuckControlMode::OnnxWalk;
                        sim.world.duck.mode = DuckControlMode::OnnxWalk;
                    }
                    if ui.small_button("Bay tên lửa").clicked() {
                        sim.duck_mode = DuckControlMode::JetpackFlight;
                        sim.world.duck.mode = DuckControlMode::JetpackFlight;
                    }
                    if ui.small_button("Vẫy cánh").clicked() {
                        sim.duck_mode = DuckControlMode::WingFlapFlight;
                        sim.world.duck.cfg.wings_enabled = true;
                        sim.world.duck.mode = DuckControlMode::WingFlapFlight;
                    }
                }
            });
        },
    );

    // 10. Toi uu tu dong (Auto-Optimize), So sanh A vs B & Xuat bao cao CSV / VTK
    ui.add_space(6.0);
    let score_badge = format!("{:.0}/100 điểm", sim.world.room.metrics.layout_score);
    collapsible_section_card(
        ui,
        "room_optimize_export_card",
        "Tối ưu Bố cục (A/B) & Xuất CSV / VTK",
        &score_badge,
        true,
        |ui| {
            let m = &sim.world.room.metrics;
            let score_col = if m.layout_score >= 78.0 {
                egui::Color32::from_rgb(56, 214, 132)
            } else if m.layout_score >= 58.0 {
                egui::Color32::from_rgb(245, 190, 56)
            } else {
                egui::Color32::from_rgb(245, 96, 78)
            };
            draw_progress_bar(
                ui,
                (m.layout_score / 100.0).clamp(0.0, 1.0),
                score_col,
                &format!(
                    "Điểm bố cục HVAC: {:.1}/100 · Điện tiêu thụ: {:.0} W",
                    m.layout_score, m.total_electric_power_w
                ),
            );
            ui.add_space(4.0);
            ui.horizontal_wrapped(|ui| {
                if ui.button("Tự động tối ưu vị trí Quạt/ĐH").clicked() {
                    sim.push_room_undo();
                    let msg = sim.world.room.auto_optimize_layout(&sim.world.cfd);
                    sim.io_status_msg = msg;
                }
                if ui.button("Lưu Phương án A").clicked() {
                    let snap = sim.world.room.capture_layout_snapshot("Phương án A");
                    sim.world.room.saved_snapshot_a = Some(snap);
                    sim.io_status_msg = "[A/B] Da luu chi so Phuong an A de so sanh!".to_string();
                }
            });

            if let Some(a) = &sim.world.room.saved_snapshot_a {
                ui.add_space(3.0);
                let cur = &sim.world.room.metrics;
                ui.label(
                    egui::RichText::new("So sánh Hiện tại (B) vs Phương án A:")
                        .size(10.5)
                        .color(ACCENT_CYAN),
                );
                ui.monospace(format!(
                    "Điểm: {:.1} vs {:.1} ({:+.1})",
                    cur.layout_score,
                    a.score,
                    cur.layout_score - a.score
                ));
                ui.monospace(format!(
                    "σ_T: {:.2}°C vs {:.2}°C ({:+.2}) | PPD: {:.0}% vs {:.0}%",
                    cur.temp_std_dev_c,
                    a.temp_std_dev_c,
                    cur.temp_std_dev_c - a.temp_std_dev_c,
                    cur.avg_ppd_pct,
                    a.avg_ppd_pct
                ));
                ui.monospace(format!(
                    "CO₂: {:.0} vs {:.0} ppm | ACH: {:.1} vs {:.1} | Điện: {:.0} vs {:.0}W",
                    cur.avg_co2_ppm,
                    a.avg_co2_ppm,
                    cur.ach_per_hour,
                    a.ach_per_hour,
                    cur.total_electric_power_w,
                    a.total_electric_power_w
                ));
            }

            ui.separator();
            ui.horizontal_wrapped(|ui| {
                if ui.button("Xuất báo cáo CSV").clicked() {
                    let path = std::path::Path::new("exports").join("room_hvac_report.csv");
                    match sim
                        .world
                        .room
                        .export_csv_report(&sim.world.cfd, sim.room_slice_y_m, &path)
                    {
                        Ok(msg) => sim.io_status_msg = msg,
                        Err(e) => sim.io_status_msg = format!("[ERROR] {}", e),
                    }
                }
                if ui.button("Xuất lưới 3D VTK (ParaView)").clicked() {
                    let path = std::path::Path::new("exports").join("room_cfd_3d.vtk");
                    match sim.world.room.export_vtk_grid(&sim.world.cfd, &path) {
                        Ok(msg) => sim.io_status_msg = msg,
                        Err(e) => sim.io_status_msg = format!("[ERROR] {}", e),
                    }
                }
            });
            if !sim.io_status_msg.is_empty() {
                ui.label(
                    egui::RichText::new(&sim.io_status_msg)
                        .size(10.0)
                        .color(ACCENT_CYAN),
                );
            }
        },
    );
}

/// Tab rieng "Ap suat & Nhiet Ten lua" (NH): Buong dot Pc/Tc, Loa phut sieu thanh De Laval, Bartz Wall Heating & Max-Q!
fn render_section_thermo_pressure(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Vật thể bay & Khí động học",
        "8 phương tiện bay chuẩn vật lý thực (không fake data) — mỗi loại có bảng thông số chuyên biệt riêng",
    );

    // 1. Bộ chọn 8 phương tiện bay (chuyển đổi sạch, tự dọn cảnh cũ)
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.colored_label(ACCENT_CYAN, "Chọn phương tiện bay:");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Khởi tạo lại").clicked() {
                    let v = sim.flying_vehicle;
                    sim.apply_flying_vehicle(v);
                }
            });
        });
        ui.add_space(4.0);
        ui.columns(2, |cols| {
            for (idx, kind) in FlyingVehicleKind::ALL.iter().enumerate() {
                if full_btn(&mut cols[idx % 2], sim.flying_vehicle == *kind, kind.short_label()) {
                    sim.apply_flying_vehicle(*kind);
                }
            }
        });
        ui.add_space(3.0);
        ui.label(
            egui::RichText::new(format!("Đang chọn: {}", sim.flying_vehicle.label()))
                .size(10.5)
                .strong()
                .color(ACCENT_AMBER),
        );
    });

    ui.add_space(6.0);

    // 2. Bảng tham số chuyên biệt CHO ĐÚNG PHƯƠNG TIỆN ĐANG CHỌN (không gộp chung!)
    match sim.flying_vehicle {
        FlyingVehicleKind::QuadcopterDrone => {
            if !sim.enable_drone {
                sim.apply_flying_vehicle(FlyingVehicleKind::QuadcopterDrone);
            }
            section_card().show(ui, |ui| {
                ui.strong("Cấu hình nhanh Drone 4 cánh");
                ui.add_space(3.0);
                ui.checkbox(&mut sim.show_rotor_downwash, "Vẽ luồng downwash 4 cánh quạt");
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("Treo 2.6m + Gió 8m/s").clicked() {
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.wind_speed = 8.0;
                        sim.drone_target_y = 2.6;
                        sim.drone_alt_hold = true;
                        sim.drone_pos_hold = true;
                        sim.is_running = true;
                    }
                    if ui.small_button("Thử hỏng 1 động cơ M1").clicked() {
                        sim.drone_failed_motor = if sim.drone_failed_motor == Some(0) {
                            None
                        } else {
                            Some(0)
                        };
                        sim.is_running = true;
                    }
                });
            });
            ui.add_space(5.0);
            render_drone_inspector(ui, sim);
            return;
        }
        FlyingVehicleKind::NasaIngenuityCoaxial | FlyingVehicleKind::SingleRotorHelicopter => {
            let is_coax = sim.flying_vehicle == FlyingVehicleKind::NasaIngenuityCoaxial;
            section_card().show(ui, |ui| {
                ui.strong(if is_coax {
                    "Trực thăng Đồng trục NASA Ingenuity (2 tầng ngược chiều)"
                } else {
                    "Trực thăng 1 Cánh quạt (Phản lực mô-men Yaw thực)"
                });
                ui.add_space(3.0);
                ui.label(
                    egui::RichText::new(if is_coax {
                        "Hai tầng cánh quay ngược chiều triệt tiêu mô-men phản lực. Thử so sánh khí quyển Trái Đất (ρ=1.225) vs Sao Hỏa (ρ=0.020)!"
                    } else {
                        "Một tầng cánh sinh mô-men phản lực khí động học làm xoay thân nếu không có bù đuôi."
                    })
                    .size(10.0)
                    .color(TEXT_MUTED),
                );
                ui.add_space(4.0);
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("Khí quyển Trái Đất (ISA)").clicked() {
                        sim.apply_planet(PlanetAtmosphere::Earth);
                        sim.duck_cfg.bamboo_max_rpm = 11000.0;
                        sim.reset();
                        sim.is_running = true;
                    }
                    if ui.small_button("Sao Hỏa CO₂ (a≈240m/s, ρ=0.015)").clicked() {
                        sim.apply_planet(PlanetAtmosphere::Mars);
                        sim.duck_cfg.bamboo_rotor_radius_m = 0.34;
                        sim.duck_cfg.bamboo_max_rpm = 18000.0;
                        sim.reset();
                        sim.is_running = true;
                    }
                    if ui.small_button("Cất cánh 2.4m").clicked() {
                        sim.duck_cfg.target_y_m = 2.4;
                        sim.duck_cfg.enable_altitude_hold = true;
                        sim.duck_mode = DuckControlMode::BambooCopterFlight;
                        sim.is_running = true;
                    }
                });
                ui.add_space(4.0);
                ui.checkbox(&mut sim.duck_cfg.bamboo_coaxial, "Chế độ đồng trục 2 tầng (Coaxial)");
                ui.checkbox(&mut sim.duck_cfg.bamboo_ground_effect, "Hiệu ứng đệm mặt đất (Cheeseman-Bennett)");
                slider_f32(ui, "Bán kính cánh R", &mut sim.duck_cfg.bamboo_rotor_radius_m, 0.08..=0.45, 3, "m");
                slider_f32(ui, "Vòng tua cực đại", &mut sim.duck_cfg.bamboo_max_rpm, 3000.0..=26000.0, 0, "RPM");
                slider_f32(ui, "Độ cao mục tiêu", &mut sim.duck_cfg.target_y_m, 0.4..=6.0, 2, "m");
                slider_f32(ui, "Gió ngang thử nghiệm", &mut sim.wind_speed, 0.0..=25.0, 1, "m/s");

                let d = &sim.world.duck;
                let bat_pct = (d.battery_energy_wh / d.initial_battery_wh.max(1e-3)).clamp(0.0, 1.0) * 100.0;
                let a_snd = sim.world.env.speed_of_sound_at(d.com_world_pos.y);
                ui.separator();
                ui.monospace(format!(
                    "RPM: {:.0} | Lực nâng: {:.2} N | Độ cao: {:.2} m",
                    d.bamboo_rpm, d.bamboo_thrust_n, d.com_world_pos.y
                ));
                ui.monospace(format!(
                    "M_tip: {:.2} (a={:.0} m/s) | Re_tip: {:.0}",
                    d.last_mach, a_snd, d.last_reynolds
                ));
                ui.monospace(format!(
                    "Pin: {:.0}% | Roll {:+.1}° Pitch {:+.1}° Yaw {:+.1}°",
                    bat_pct,
                    d.roll_deg,
                    d.pitch_deg,
                    d.yaw_deg
                ));
            });
            ui.add_space(5.0);
            render_flight_stick_and_aero_charts(ui, sim);
            return;
        }
        FlyingVehicleKind::FixedWingUav => {
            section_card().show(ui, |ui| {
                ui.strong("UAV Cánh bằng (Lý thuyết Cánh hữu hạn Prandtl)");
                ui.add_space(3.0);
                ui.label(
                    egui::RichText::new(
                        "Lực nâng L = 0.5·ρ·V²·S·CL(α) và cản cảm ứng CDi = CL²/(π·AR·e). Nếu vận tốc đối lưu quá nhỏ sẽ bị thất tốc (Stall)!",
                    )
                    .size(10.0)
                    .color(TEXT_MUTED),
                );
                ui.add_space(4.0);
                ui.horizontal_wrapped(|ui| {
                    if ui.small_button("Thả lượn 3.5m + Gió ngược 12 m/s").clicked() {
                        sim.duck_cfg.spawn_y_m = 3.5;
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.wind_speed = 12.0;
                        sim.wind_azimuth_deg = 180.0;
                        sim.reset();
                        sim.is_running = true;
                    }
                    if ui.small_button("Thử Thất tốc (Gió 0 m/s)").clicked() {
                        sim.wind_speed = 0.0;
                        sim.duck_cfg.back_enabled = false;
                        sim.reset();
                        sim.is_running = true;
                    }
                    if ui.small_button("Bật Cột khí nóng Thermal").clicked() {
                        sim.thermal_enabled = true;
                        sim.thermal_center_x = 0.0;
                        sim.thermal_center_z = 0.0;
                        sim.thermal_max_updraft_mps = 5.5;
                        sim.thermal_radius_m = 3.2;
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.show_wind_mask = true;
                        sim.is_running = true;
                    }
                });
                ui.add_space(4.0);
                ui.checkbox(&mut sim.duck_cfg.back_enabled, "Động cơ đẩy sau lưng (Tạo airspeed)");
                slider_f32(ui, "Diện tích mỗi cánh S", &mut sim.duck_cfg.wings_area_each_m2, 0.015..=0.14, 3, "m²");
                slider_f32(ui, "Tỷ lệ dài/rộng AR", &mut sim.duck_cfg.wings_aspect_ratio, 2.0..=10.0, 1, "");
                slider_f32(ui, "Góc đặt cánh (Incidence)", &mut sim.duck_cfg.wings_incidence_deg, -4.0..=22.0, 1, "°");
                slider_f32(ui, "Góc nhị diện (Dihedral)", &mut sim.duck_cfg.wings_dihedral_deg, 0.0..=20.0, 1, "°");
                slider_f32(ui, "Gió hầm khí động", &mut sim.wind_speed, 0.0..=30.0, 1, "m/s");

                let d = &sim.world.duck;
                let vy = d
                    .handle
                    .and_then(|h| sim.world.bodies.get(h))
                    .map(|rb| rb.linvel().y)
                    .unwrap_or(0.0);
                ui.separator();
                ui.monospace(format!(
                    "Lực nâng cánh: {:.2} N | Độ cao: {:.2} m | Vy: {:+.2} m/s",
                    d.wings_lift_vec.y, d.com_world_pos.y, vy
                ));
                ui.monospace(format!(
                    "Góc Roll {:+.1}° | Pitch {:+.1}° | Góc xòe {:.0}°",
                    d.roll_deg, d.pitch_deg, d.wings_current_spread_deg
                ));
            });
            ui.add_space(5.0);
            render_flight_stick_and_aero_charts(ui, sim);
            return;
        }
        FlyingVehicleKind::MicroDuckJetpack
        | FlyingVehicleKind::MicroDuckWings
        | FlyingVehicleKind::MicroDuckCopter => {
            section_card().show(ui, |ui| {
                ui.strong(sim.flying_vehicle.label());
                ui.add_space(3.0);
                if ui
                    .add_sized(
                        [ui.available_width(), 26.0],
                        egui::Button::new("Mở Tab Nghiên cứu MicroDuck 14-DOF Đầy đủ ->"),
                    )
                    .clicked()
                {
                    sim.active_section = Some(WorkspaceSection::MicroDuck);
                }
                ui.add_space(4.0);
                match sim.flying_vehicle {
                    FlyingVehicleKind::MicroDuckJetpack => {
                        slider_f32(ui, "Độ cao treo PID", &mut sim.duck_cfg.target_y_m, 0.4..=5.0, 2, "m");
                        slider_f32(ui, "Lực đẩy tối đa 1 động cơ chân", &mut sim.duck_cfg.boot_max_thrust_each_n, 4.0..=32.0, 1, "N");
                        slider_f32(ui, "Lực đẩy tối đa 1 động cơ lưng", &mut sim.duck_cfg.back_max_thrust_each_n, 4.0..=32.0, 1, "N");
                        slider_f32(ui, "Gió ngang thử nghiệm", &mut sim.wind_speed, 0.0..=28.0, 1, "m/s");
                    }
                    FlyingVehicleKind::MicroDuckWings => {
                        ui.checkbox(&mut sim.duck_cfg.wings_enable_flap, "Bật vỗ cánh chủ động");
                        slider_f32(ui, "Tần số vỗ cánh", &mut sim.duck_cfg.wings_flap_hz, 2.0..=14.0, 1, "Hz");
                        slider_f32(ui, "Biên độ vỗ cánh", &mut sim.duck_cfg.wings_flap_amp_deg, 15.0..=60.0, 0, "°");
                        slider_f32(ui, "Diện tích mỗi cánh", &mut sim.duck_cfg.wings_area_each_m2, 0.01..=0.10, 3, "m²");
                        slider_f32(ui, "Độ cao thả", &mut sim.duck_cfg.spawn_y_m, 1.0..=10.0, 1, "m");
                    }
                    FlyingVehicleKind::MicroDuckCopter => {
                        ui.checkbox(&mut sim.duck_cfg.bamboo_coaxial, "Chong chóng 2 tầng đồng trục");
                        slider_f32(ui, "Bán kính cánh", &mut sim.duck_cfg.bamboo_rotor_radius_m, 0.08..=0.30, 3, "m");
                        slider_f32(ui, "Vòng tua cực đại", &mut sim.duck_cfg.bamboo_max_rpm, 3000.0..=18000.0, 0, "RPM");
                        slider_f32(ui, "Độ cao treo PID", &mut sim.duck_cfg.target_y_m, 0.4..=5.0, 2, "m");
                    }
                    _ => {}
                }
                let d = &sim.world.duck;
                let vy = d
                    .handle
                    .and_then(|h| sim.world.bodies.get(h))
                    .map(|rb| rb.linvel().y)
                    .unwrap_or(0.0);
                ui.separator();
                ui.monospace(format!(
                    "Cao: {:.2} m | Vy: {:+.2} m/s | Lực nâng cánh: {:.2} N | Cản gió: {:.2} N",
                    d.com_world_pos.y, vy, d.wings_lift_vec.y, d.current_drag_vec.norm()
                ));
                ui.monospace(format!(
                    "Thái độ: Roll {:+.1}° | Pitch {:+.1}° | Chế độ: {}",
                    d.roll_deg,
                    d.pitch_deg,
                    d.mode.label()
                ));
            });
            return;
        }
        FlyingVehicleKind::RocketHopper => {
            // Tiếp tục render bảng Buồng đốt & Loa phụt De Laval chuyên dụng cho Tên lửa ở ngay dưới!
        }
    }

    // 1. Cong tac bat/tat & 4 Kich ban Ten lua 1-click
    section_card().show(ui, |ui| {
        let mut enabled = sim.world.thermo.enabled;
        ui.horizontal(|ui| {
            if ui
                .checkbox(&mut enabled, "Bật mô phỏng Nhiệt – Áp suất Tên lửa")
                .changed()
            {
                sim.world.thermo.enabled = enabled;
                if enabled {
                    sim.enable_rocket = true;
                    sim.selected_object = SelectedObject::Rocket;
                    sim.camera_preset_request = Some(CameraPreset::ThermoLabClose);
                }
            }
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Soi Tên lửa").clicked() {
                    sim.camera_preset_request = Some(CameraPreset::ThermoLabClose);
                }
            });
        });

        ui.add_space(4.0);
        let apply_rk_thermo = |sim: &mut SimState, preset: RocketThermoPreset, alt_hold: bool, man_th: f32| {
            sim.enable_rubber = false;
            sim.enable_glass = false;
            sim.enable_soft_body = false;
            sim.enable_wheel = false;
            sim.enable_rocket = true;
            sim.enable_drone = false;
            sim.enable_duck = false;
            sim.world.room.enabled = false;
            sim.world.room.bump_geometry();
            sim.world.room.bump_fans();
            sim.enable_cfd_solver = true;
            sim.is_vacuum = false;
            sim.enable_wind = true;
            sim.wind_speed = 2.0;
            sim.wind_azimuth_deg = 180.0;
            sim.rocket_dry_mass = 8.0;
            sim.rocket_fuel_mass = 10.0;
            sim.rocket_attitude_pid = true;
            sim.rocket_altitude_hold = alt_hold;
            sim.rocket_position_hold_x = alt_hold;
            sim.rocket_target_alt = 3.2;
            sim.rocket_target_x = 0.8;
            sim.rocket_manual_main = man_th;
            sim.rocket_manual_side = 0.0;
            sim.show_wind_mask = false;
            sim.show_cfd_streamlines = true;
            sim.show_no_force_line = false;
            sim.show_custom_trajectory = false;
            sim.show_throw_vector = false;
            let env_tmp = sim.world.env.clone();
            sim.world.thermo.apply_preset(preset, &env_tmp);
            sim.reset();
            sim.selected_object = SelectedObject::Rocket;
            sim.is_running = true;
            sim.camera_preset_request = Some(CameraPreset::ThermoLabClose);
        };

        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Mặt biển (Mach Diamonds)"),
                )
                .clicked()
            {
                apply_rk_thermo(sim, RocketThermoPreset::SeaLevelMachDiamonds, true, 0.0);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Tầng cao 38km (Xòe chuông)"),
                )
                .clicked()
            {
                apply_rk_thermo(sim, RocketThermoPreset::HighAltitudeVacuumBell, true, 0.0);
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 26.0],
                    egui::Button::new("Tắt làm mát (Nóng chảy!)"),
                )
                .clicked()
            {
                apply_rk_thermo(sim, RocketThermoPreset::NoCoolingWallMelt, true, 0.0);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 26.0],
                    egui::Button::new("Phóng tốc độ cao (Max-Q)"),
                )
                .clicked()
            {
                apply_rk_thermo(sim, RocketThermoPreset::HighSpeedMaxQHeating, false, 1.0);
            }
        });
    });

    if !sim.world.thermo.enabled {
        ui.add_space(6.0);
        ui.label(
            egui::RichText::new(
                "Bật công tắc trên hoặc chọn 1 trong 4 kịch bản để mô phỏng buồng đốt & loa phụt De Laval trên Tên lửa.",
            )
            .size(11.0)
            .color(egui::Color32::from_rgb(142, 160, 186)),
        );
        return;
    }

    // 2. Bieu do phan bo Ap suat P(x), Nhiet do T(x), Mach M(x) doc theo mat cat loa phut De Laval!
    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Mặt cắt Loa phụt De Laval · P(x), T(x), Mach(x)");
        ui.add_space(3.0);

        let th = &sim.world.thermo;
        let state_col = match th.expansion_state {
            crate::physics::solvers::thermo_pressure::NozzleExpansionState::FlowSeparation => {
                egui::Color32::from_rgb(255, 86, 72)
            }
            crate::physics::solvers::thermo_pressure::NozzleExpansionState::OverExpanded => {
                egui::Color32::from_rgb(255, 198, 72)
            }
            crate::physics::solvers::thermo_pressure::NozzleExpansionState::IdealExpanded => {
                egui::Color32::from_rgb(56, 224, 148)
            }
            crate::physics::solvers::thermo_pressure::NozzleExpansionState::UnderExpanded => {
                egui::Color32::from_rgb(146, 152, 255)
            }
            crate::physics::solvers::thermo_pressure::NozzleExpansionState::Off => {
                egui::Color32::from_rgb(145, 160, 182)
            }
        };
        ui.colored_label(
            state_col,
            format!("{} (Pe/Pa = {:.2})", th.expansion_state.label(), th.pe_over_pa),
        );

        let w = ui.available_width().max(210.0);
        let h = 118.0_f32;
        let (rect, _) = ui.allocate_exact_size(egui::vec2(w, h), egui::Sense::hover());
        let painter = ui.painter_at(rect);
        painter.rect_filled(rect, 5.0, egui::Color32::from_rgb(10, 14, 22));
        painter.rect_stroke(
            rect,
            5.0,
            egui::Stroke::new(1.0, egui::Color32::from_rgb(44, 58, 80)),
        );

        let prof = &th.nozzle_profile;
        if prof.len() >= 2 {
            let max_r = prof
                .iter()
                .map(|s| s.radius_norm)
                .fold(1.0_f32, f32::max)
                .max(2.5);
            let max_p = prof
                .iter()
                .map(|s| s.pressure_bar)
                .fold(1.0_f32, f32::max)
                .max(10.0);
            let max_t = prof
                .iter()
                .map(|s| s.temp_k)
                .fold(500.0_f32, f32::max)
                .max(1000.0);
            let max_m = prof
                .iter()
                .map(|s| s.mach)
                .fold(1.5_f32, f32::max)
                .max(2.0);

            let map_x = |xn: f32| rect.left() + 8.0 + xn * (rect.width() - 16.0);
            let map_y = |yn: f32| rect.bottom() - 10.0 - yn.clamp(0.0, 1.0) * (rect.height() - 24.0);

            // Ve hinh dang mat cat loa phut De Laval mo phia sau
            let cy = rect.center().y;
            let wall_col = egui::Color32::from_rgba_unmultiplied(120, 145, 180, 95);
            for pair in prof.windows(2) {
                let x0 = map_x(pair[0].x_norm);
                let x1 = map_x(pair[1].x_norm);
                let dy0 = (pair[0].radius_norm / max_r) * (rect.height() * 0.42);
                let dy1 = (pair[1].radius_norm / max_r) * (rect.height() * 0.42);
                painter.line_segment(
                    [egui::pos2(x0, cy - dy0), egui::pos2(x1, cy - dy1)],
                    egui::Stroke::new(1.4, wall_col),
                );
                painter.line_segment(
                    [egui::pos2(x0, cy + dy0), egui::pos2(x1, cy + dy1)],
                    egui::Stroke::new(1.4, wall_col),
                );
            }

            // Vach co hong Mach 1 (x = 0.35)
            let x_th = map_x(0.35);
            painter.line_segment(
                [egui::pos2(x_th, rect.top() + 14.0), egui::pos2(x_th, rect.bottom() - 6.0)],
                egui::Stroke::new(1.0, egui::Color32::from_rgba_unmultiplied(245, 200, 75, 120)),
            );

            // 3 duong cong: P (xanh cyan), T (do cam), Mach (xanh la)
            for pair in prof.windows(2) {
                let x0 = map_x(pair[0].x_norm);
                let x1 = map_x(pair[1].x_norm);
                painter.line_segment(
                    [
                        egui::pos2(x0, map_y(pair[0].pressure_bar / max_p)),
                        egui::pos2(x1, map_y(pair[1].pressure_bar / max_p)),
                    ],
                    egui::Stroke::new(2.0, egui::Color32::from_rgb(72, 206, 255)),
                );
                painter.line_segment(
                    [
                        egui::pos2(x0, map_y(pair[0].temp_k / max_t)),
                        egui::pos2(x1, map_y(pair[1].temp_k / max_t)),
                    ],
                    egui::Stroke::new(2.0, egui::Color32::from_rgb(255, 108, 66)),
                );
                painter.line_segment(
                    [
                        egui::pos2(x0, map_y(pair[0].mach / max_m)),
                        egui::pos2(x1, map_y(pair[1].mach / max_m)),
                    ],
                    egui::Stroke::new(2.0, egui::Color32::from_rgb(76, 232, 138)),
                );
            }
            painter.text(
                egui::pos2(rect.left() + 6.0, rect.top() + 3.0),
                egui::Align2::LEFT_TOP,
                "P(x) cyan | T(x) cam | Mach(x) xanh lá | Cổ M=1",
                egui::FontId::monospace(9.0),
                egui::Color32::from_rgb(176, 198, 226),
            );
        }

        ui.add_space(5.0);
        ui.columns(2, |cols| {
            kpi_tile(
                &mut cols[0],
                "Buồng đốt Pc / Tc",
                &format!("{:.0} bar · {:.0} K", th.live_chamber_pressure_bar, th.live_chamber_temp_k),
                ACCENT_AMBER,
            );
            kpi_tile(
                &mut cols[1],
                "Miệng loa Me / Pe",
                &format!("M{:.2} · {:.1} kPa", th.live_exit_mach, th.live_exit_pressure_kpa),
                ACCENT_CYAN,
            );
        });
        ui.add_space(4.0);
        ui.columns(2, |cols| {
            kpi_tile(
                &mut cols[0],
                "Lực đẩy F / Max",
                &format!("{:.0} / {:.0} N", th.live_thrust_n, th.live_max_thrust_n),
                ACCENT_GREEN,
            );
            kpi_tile(
                &mut cols[1],
                "Isp · Vận tốc xả ve",
                &format!("{:.0}s · {:.0} m/s", th.live_isp_s, th.live_exhaust_vel_mps),
                TEXT_PRIMARY,
            );
        });
        ui.add_space(3.0);
        ui.label(
            egui::RichText::new(format!(
                "Cổ M=1: {:.1} bar / {:.0} K | Pa={:.1} kPa | m_dot={:.3} kg/s",
                th.live_throat_pressure_bar,
                th.live_throat_temp_k,
                th.live_ambient_pressure_kpa,
                th.live_mass_flow_kg_s
            ))
            .monospace()
            .size(9.8)
            .color(TEXT_MUTED),
        );
    });

    // 3. Nhiet vach loa phut (Bartz) + Lam mat tai sinh + Max-Q Mui ten lua
    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Truyền nhiệt vách Loa phụt & Max-Q Mũi tên lửa");
        ui.add_space(3.0);

        let th = &sim.world.thermo;
        let (melt_k, _, _) = th.nozzle_material.specs();
        let wall_frac = (th.nozzle_wall_temp_k / melt_k).clamp(0.0, 1.0);
        let wall_col = if th.nozzle_melted || wall_frac > 0.88 {
            egui::Color32::from_rgb(235, 52, 48)
        } else if wall_frac > 0.65 {
            egui::Color32::from_rgb(245, 148, 42)
        } else {
            egui::Color32::from_rgb(56, 186, 146)
        };
        if th.nozzle_melted {
            ui.colored_label(
                egui::Color32::from_rgb(255, 76, 68),
                "[CHÁY THỦNG LOA PHỤT] Vách vượt ngưỡng nóng chảy -> Động cơ đã ngắt!",
            );
        }
        if th.thermal_shock_cracked {
            ui.colored_label(
                egui::Color32::from_rgb(255, 168, 52),
                "[CẢNH BÁO SỐC NHIỆT] Ứng suất nhiệt thành loa vượt giới hạn chảy!",
            );
        }
        if th.structural_failed {
            ui.colored_label(
                egui::Color32::from_rgb(255, 76, 68),
                "[GÃY KẾT CẤU MAX-Q] Áp suất động + AoA vượt giới hạn bền thân tên lửa!",
            );
        }
        draw_progress_bar(
            ui,
            wall_frac,
            wall_col,
            &format!(
                "Vách trong: {:.0}/{:.0} K | Ngoài: {:.0} K (q={:.1} MW/m²)",
                th.nozzle_wall_temp_k, melt_k, th.nozzle_outer_wall_temp_k, th.throat_heat_flux_mw_m2
            ),
        );
        let (_, _, _, _, yield_mpa) = th.nozzle_material.thermo_mechanical();
        let stress_frac = (th.thermal_stress_mpa / yield_mpa.max(10.0)).clamp(0.0, 1.0);
        draw_progress_bar(
            ui,
            stress_frac,
            if stress_frac > 0.85 {
                egui::Color32::from_rgb(235, 62, 52)
            } else {
                ACCENT_AMBER
            },
            &format!(
                "Ứng suất nhiệt σ_th: {:.0} / {:.0} MPa",
                th.thermal_stress_mpa, yield_mpa
            ),
        );
        ui.monospace(format!(
            "Sóng xung kích Pack: L_cell={:.3}m | Prandtl–Meyer ν={:.1}°",
            th.shock_cell_wavelength_m, th.plume_prandtl_meyer_deg
        ));
        ui.monospace(format!(
            "Mũi: T={:.0} K | T_dừng={:.0} K | Mach={:.2} | q={:.2} kPa (Max-Q {:.2})",
            th.nose_temp_k, th.stagnation_temp_k, th.flight_mach, th.dynamic_pressure_kpa, th.max_q_kpa
        ));

        ui.add_space(3.0);
        ui.checkbox(
            &mut sim.world.thermo.enable_max_q_failure,
            "Bật gãy kết cấu tên lửa khi vượt giới hạn Max-Q + AoA",
        );
        if sim.world.thermo.enable_max_q_failure {
            slider_f32(
                ui,
                "Ngưỡng bền Max-Q thân tên lửa",
                &mut sim.world.thermo.max_q_limit_kpa,
                5.0..=120.0,
                0,
                "kPa",
            );
        }

        ui.add_space(3.0);
        ui.horizontal_wrapped(|ui| {
            if ui.small_button("Sửa / Làm nguội loa phụt").clicked() {
                let env_tmp = sim.world.env.clone();
                sim.world.thermo.reset_thermal_state(&env_tmp);
            }
            if ui.small_button("Nạp đầy xăng Tên lửa").clicked() {
                sim.world.rocket.fuel_mass = sim.rocket_fuel_mass.max(8.0);
                sim.world.rocket.initial_fuel_mass = sim.rocket_fuel_mass.max(8.0);
                sim.world.rocket.fuel_empty = false;
            }
        });
    });

    // 4. Cau hinh Nhien lieu, Vat lieu loa phut, Ap suat buong dot Pc & Do cao khi quyen
    ui.add_space(6.0);
    section_card().show(ui, |ui| {
        ui.strong("Thiết kế Buồng đốt & Loa phụt De Laval");
        ui.add_space(3.0);
        let accent = egui::Color32::from_rgb(38, 128, 224);
        let mut prof_dirty = false;

        ui.label(
            egui::RichText::new("Nhiên liệu tên lửa:")
                .size(11.0)
                .color(egui::Color32::from_rgb(168, 186, 212)),
        );
        ui.horizontal_wrapped(|ui| {
            for prop in PropellantType::ALL {
                if pill_btn(ui, sim.world.thermo.propellant == prop, prop.label(), accent) {
                    sim.world.thermo.propellant = prop;
                    let (_, _, opt_of, _, _) = prop.specs();
                    sim.world.thermo.mixture_ratio_of = opt_of;
                    prof_dirty = true;
                }
            }
        });

        ui.add_space(3.0);
        ui.label(
            egui::RichText::new("Vật liệu vách loa phụt:")
                .size(11.0)
                .color(egui::Color32::from_rgb(168, 186, 212)),
        );
        ui.horizontal_wrapped(|ui| {
            for mat in NozzleMaterial::ALL {
                if pill_btn(
                    ui,
                    sim.world.thermo.nozzle_material == mat,
                    mat.label(),
                    egui::Color32::from_rgb(206, 112, 34),
                ) {
                    sim.world.thermo.nozzle_material = mat;
                }
            }
        });

        ui.add_space(4.0);
        let th_m = &mut sim.world.thermo;
        let prev_pc = th_m.design_chamber_pressure_bar;
        let prev_of = th_m.mixture_ratio_of;
        let prev_eps = th_m.expansion_ratio;
        slider_f32(
            ui,
            "Áp suất buồng đốt Pc",
            &mut th_m.design_chamber_pressure_bar,
            10.0..=250.0,
            0,
            "bar",
        );
        slider_f32(
            ui,
            "Tỷ lệ trộn Oxy / Nhiên liệu (O/F)",
            &mut th_m.mixture_ratio_of,
            1.0..=8.5,
            2,
            "",
        );
        slider_f32(
            ui,
            "Đường kính cổ họng Dt",
            &mut th_m.throat_diameter_mm,
            4.0..=18.0,
            1,
            "mm",
        );
        slider_f32(
            ui,
            "Tỷ số giãn nở loa phụt ε = Ae/At",
            &mut th_m.expansion_ratio,
            4.0..=60.0,
            1,
            "",
        );
        slider_f32(
            ui,
            "Độ cao khí quyển giả lập (giảm Pa)",
            &mut th_m.sim_altitude_km,
            0.0..=60.0,
            1,
            "km",
        );

        ui.separator();
        ui.checkbox(
            &mut th_m.regen_cooling_enabled,
            "Làm mát tái sinh vách loa phụt bằng nhiên liệu lạnh",
        );
        if th_m.regen_cooling_enabled {
            slider_f32(
                ui,
                "Hiệu suất làm mát tái sinh",
                &mut th_m.cooling_effectiveness,
                0.0..=1.0,
                2,
                "",
            );
        }
        ui.checkbox(
            &mut th_m.couple_to_rocket_thrust,
            "Ghép lực đẩy F & Isp thực trực tiếp vào Tên lửa",
        );
        ui.columns(2, |cols| {
            cols[0].checkbox(&mut th_m.show_mach_diamonds, "Vẽ Mach Diamonds / Xòe");
            cols[1].checkbox(&mut th_m.show_thermal_glow, "Phát sáng nhiệt 3D");
        });

        if prof_dirty
            || (th_m.design_chamber_pressure_bar - prev_pc).abs() > 1e-3
            || (th_m.mixture_ratio_of - prev_of).abs() > 1e-3
            || (th_m.expansion_ratio - prev_eps).abs() > 1e-3
        {
            let tv = th_m.live_throttle.max(0.5);
            th_m.rebuild_profile(tv);
        }
    });
}

/// Bộ điều khiển bay 2 chiều thật (Gamepad ảo + Bàn phím WASD/Q-E/U-J + Trim)
/// kèm Biểu đồ Cực khí động CL–CD Polar & Đường bao Công suất Power Required vs Airspeed (100% vật lý thật)
fn render_flight_stick_and_aero_charts(ui: &mut egui::Ui, sim: &mut SimState) {
    use crate::physics::solvers::aerodynamics::{airfoil_coeffs_re_mach, AirfoilProfile};
    use std::f32::consts::PI;

    let is_uav = sim.flying_vehicle == FlyingVehicleKind::FixedWingUav;

    // 1. Bộ điều khiển bay 2 chiều (Gamepad ảo + Trim)
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.colored_label(ACCENT_CYAN, "Điều khiển bay 2 chiều (WASD · Q/E · U/J)");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Reset Trim").clicked() {
                    sim.flight_pitch_trim = 0.0;
                    sim.flight_roll_trim = 0.0;
                    sim.flight_yaw_trim = 0.0;
                    sim.flight_throttle_trim = 0.55;
                }
            });
        });
        ui.add_space(4.0);

        let hold_btn = |ui: &mut egui::Ui, label: &str| -> bool {
            let resp = ui.add_sized([ui.available_width(), 24.0], egui::Button::new(label));
            resp.is_pointer_button_down_on()
        };

        ui.columns(3, |cols| {
            if hold_btn(&mut cols[0], "Xoay Q (-Yaw)") {
                sim.duck_ui_cmd_turn = 1.0;
                sim.is_running = true;
            }
            if hold_btn(&mut cols[1], "Tiến / Chúi (W)") {
                sim.duck_ui_cmd_fwd = 1.0;
                sim.is_running = true;
            }
            if hold_btn(&mut cols[2], "Xoay E (+Yaw)") {
                sim.duck_ui_cmd_turn = -1.0;
                sim.is_running = true;
            }
        });
        ui.add_space(2.0);
        ui.columns(3, |cols| {
            if hold_btn(&mut cols[0], "Trái / Roll (A)") {
                sim.duck_ui_cmd_right = -1.0;
                sim.is_running = true;
            }
            if hold_btn(&mut cols[1], "Lùi / Ngóc (S)") {
                sim.duck_ui_cmd_fwd = -1.0;
                sim.is_running = true;
            }
            if hold_btn(&mut cols[2], "Phải / Roll (D)") {
                sim.duck_ui_cmd_right = 1.0;
                sim.is_running = true;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if hold_btn(&mut cols[0], "Tăng ga / Lên (U)") {
                sim.duck_ui_cmd_alt = 1.0;
                sim.is_running = true;
            }
            if hold_btn(&mut cols[1], "Giảm ga / Xuống (J)") {
                sim.duck_ui_cmd_alt = -1.0;
                sim.is_running = true;
            }
        });

        ui.add_space(4.0);
        slider_f32(ui, "Pitch Trim", &mut sim.flight_pitch_trim, -1.0..=1.0, 2, "");
        slider_f32(ui, "Roll Trim", &mut sim.flight_roll_trim, -1.0..=1.0, 2, "");
        slider_f32(ui, "Yaw Trim", &mut sim.flight_yaw_trim, -1.0..=1.0, 2, "");
        if is_uav {
            slider_f32(ui, "Ga cánh quạt đẩy (Throttle)", &mut sim.flight_throttle_trim, 0.0..=1.0, 2, "");
        } else {
            ui.checkbox(&mut sim.duck_cfg.enable_altitude_hold, "Giữ độ cao tự động (Alt Hold)");
        }
    });

    ui.add_space(5.0);

    // 2. Biểu đồ Cực khí động CL–CD Polar & Đường bao Công suất P_req(V)
    section_card().show(ui, |ui| {
        ui.strong("Cực khí động (CL–CD Polar) & Đường bao Công suất P(V)");
        ui.add_space(3.0);

        let d = &sim.world.duck;
        let pos = d.com_world_pos;
        let vel = d
            .handle
            .and_then(|h| sim.world.bodies.get(h))
            .map(|rb| *rb.linvel())
            .unwrap_or_else(Vector::zeros);
        let env_s = sim.world.env.sample(pos, vel, sim.world.time);
        let rho = env_s.rho.max(1e-4);
        let v_air = (vel - env_s.wind_vel).norm();
        let profile = if is_uav {
            AirfoilProfile::cambered_wing(
                (sim.duck_cfg.wings_area_each_m2 * 2.0).max(0.02),
                sim.duck_cfg.wings_chord_m.max(0.04),
                sim.duck_cfg.wings_aspect_ratio.max(1.5),
            )
        } else {
            AirfoilProfile::naca0012(
                (0.14 * sim.duck_cfg.bamboo_rotor_radius_m.powi(2)).max(0.004),
                (0.14 * sim.duck_cfg.bamboo_rotor_radius_m).max(0.015),
                7.0,
            )
        };
        let re_now = if is_uav {
            env_s.reynolds(v_air.max(4.0), profile.chord)
        } else {
            d.last_reynolds.max(25_000.0)
        };
        let m_now = if is_uav {
            env_s.mach(v_air)
        } else {
            d.last_mach.clamp(0.0, 0.95)
        };

        // --- A. Biểu đồ CL vs CD Polar ---
        let mut polar: Vec<(f32, f32, f32)> = Vec::with_capacity(32);
        let mut best_ld = 0.0_f32;
        let mut best_pt = (0.0_f32, 0.0_f32, 0.0_f32);
        let mut cd_max = 0.05_f32;
        let mut cl_min = -0.3_f32;
        let mut cl_max = 1.2_f32;
        for i in 0..=28 {
            let a_deg = -6.0 + i as f32 * 1.0;
            let (cl, cd, _) = airfoil_coeffs_re_mach(&profile, a_deg.to_radians(), re_now, m_now);
            cd_max = cd_max.max(cd);
            cl_min = cl_min.min(cl);
            cl_max = cl_max.max(cl);
            let ld = if cd > 1e-4 { cl / cd } else { 0.0 };
            if ld > best_ld {
                best_ld = ld;
                best_pt = (cd, cl, a_deg);
            }
            polar.push((cd, cl, a_deg));
        }
        let (live_cl, live_cd, _) = airfoil_coeffs_re_mach(
            &profile,
            d.wings_aoa_deg.clamp(-20.0, 35.0).to_radians(),
            re_now,
            m_now,
        );

        let w = (ui.available_width() - 2.0).max(200.0);
        let (rect1, _) = ui.allocate_exact_size(egui::vec2(w, 92.0), egui::Sense::hover());
        let p1 = ui.painter();
        p1.rect_filled(rect1, 4.0, egui::Color32::from_rgb(12, 17, 26));
        p1.rect_stroke(rect1, 4.0, egui::Stroke::new(1.0, BORDER_CARD));
        let in1 = rect1.shrink2(egui::vec2(10.0, 14.0));
        let map_p1 = |cd: f32, cl: f32| -> egui::Pos2 {
            let x = in1.left() + (cd / cd_max.max(0.1)).clamp(0.0, 1.0) * in1.width();
            let y = in1.bottom()
                - ((cl - cl_min) / (cl_max - cl_min).max(0.2)).clamp(0.0, 1.0) * in1.height();
            egui::pos2(x, y)
        };
        let pts_p1: Vec<egui::Pos2> = polar.iter().map(|&(cd, cl, _)| map_p1(cd, cl)).collect();
        p1.add(egui::Shape::line(pts_p1, egui::Stroke::new(2.0, ACCENT_CYAN)));
        p1.circle_filled(map_p1(best_pt.0, best_pt.1), 3.6, ACCENT_AMBER);
        p1.circle_filled(map_p1(live_cd, live_cl), 4.2, ACCENT_GREEN);
        p1.text(
            egui::pos2(rect1.left() + 6.0, rect1.top() + 7.0),
            egui::Align2::LEFT_CENTER,
            format!(
                "CL–CD Polar (Re={:.0}, M={:.2}) · (L/D)max={:.1} @ {:.0}°",
                re_now, m_now, best_ld, best_pt.2
            ),
            egui::FontId::monospace(8.5),
            TEXT_SECONDARY,
        );

        ui.add_space(5.0);

        // --- B. Đường bao Công suất Power Required P_req(V) vs Airspeed V ---
        let weight_n = (d.total_mass() * sim.world.env.gravity.y.abs().max(0.5)).max(0.5);
        let v_max_plot = if is_uav { 24.0_f32 } else { 18.0_f32 };
        let mut p_tot_v: Vec<(f32, f32)> = Vec::with_capacity(32);
        let mut p_ind_v: Vec<(f32, f32)> = Vec::with_capacity(32);
        let mut p_par_v: Vec<(f32, f32)> = Vec::with_capacity(32);
        let mut p_peak = 1.0_f32;
        let mut v_mp = 6.0_f32;
        let mut p_min = f32::INFINITY;
        let mut v_mr = 8.0_f32;
        let mut best_vp = f32::INFINITY;

        if is_uav {
            let s_area = profile.area;
            let ar = profile.aspect_ratio;
            let e_osw = profile.oswald_e;
            let cd0 = profile.cd0 + 0.018;
            for i in 1..=30 {
                let v = (i as f32 / 30.0) * v_max_plot;
                let v_eff = v.max(2.5);
                let p_par = 0.5 * rho * v_eff.powi(3) * s_area * cd0;
                let p_ind = (2.0 * weight_n * weight_n) / (rho * v_eff * s_area * PI * ar * e_osw);
                let p_tot = (p_par + p_ind).min(600.0);
                p_peak = p_peak.max(p_tot);
                if p_tot < p_min {
                    p_min = p_tot;
                    v_mp = v_eff;
                }
                if p_tot / v_eff < best_vp {
                    best_vp = p_tot / v_eff;
                    v_mr = v_eff;
                }
                p_tot_v.push((v, p_tot));
                p_ind_v.push((v, p_ind.min(p_peak)));
                p_par_v.push((v, p_par.min(p_peak)));
            }
        } else {
            // Công thức Công suất Trực thăng (Momentum + Profile + Parasite)
            let r_rot = sim.duck_cfg.bamboo_rotor_radius_m.max(0.08);
            let a_disk = PI * r_rot * r_rot * if sim.duck_cfg.bamboo_coaxial { 1.35 } else { 1.0 };
            let v_h = (weight_n / (2.0 * rho * a_disk)).max(0.01).sqrt();
            let p_h_ind = weight_n * v_h;
            let p_prof0 = 0.28 * p_h_ind;
            let f_eq = 0.045_f32;
            let v_tip_ref = (sim.duck_cfg.bamboo_max_rpm * 0.65 / 60.0) * std::f32::consts::TAU * r_rot;
            for i in 0..=30 {
                let v = (i as f32 / 30.0) * v_max_plot;
                let vi = v_h * v_h / (v * v + v_h * v_h).sqrt();
                let p_ind = weight_n * vi;
                let mu_adv = v / v_tip_ref.max(25.0);
                let p_prof = p_prof0 * (1.0 + 4.6 * mu_adv * mu_adv);
                let p_par = 0.5 * rho * v.powi(3) * f_eq;
                let p_tot = p_ind + p_prof + p_par;
                p_peak = p_peak.max(p_tot);
                if p_tot < p_min {
                    p_min = p_tot;
                    v_mp = v;
                }
                if v > 1.5 && p_tot / v < best_vp {
                    best_vp = p_tot / v;
                    v_mr = v;
                }
                p_tot_v.push((v, p_tot));
                p_ind_v.push((v, p_ind));
                p_par_v.push((v, p_prof + p_par));
            }
        }

        let (rect2, _) = ui.allocate_exact_size(egui::vec2(w, 94.0), egui::Sense::hover());
        let p2 = ui.painter();
        p2.rect_filled(rect2, 4.0, egui::Color32::from_rgb(12, 17, 26));
        p2.rect_stroke(rect2, 4.0, egui::Stroke::new(1.0, BORDER_CARD));
        let in2 = rect2.shrink2(egui::vec2(10.0, 14.0));
        let map_p2 = |v: f32, pw: f32| -> egui::Pos2 {
            let x = in2.left() + (v / v_max_plot).clamp(0.0, 1.0) * in2.width();
            let y = in2.bottom() - (pw / p_peak.max(1.0)).clamp(0.0, 1.0) * in2.height();
            egui::pos2(x, y)
        };
        p2.add(egui::Shape::line(
            p_ind_v.iter().map(|&(v, pw)| map_p2(v, pw)).collect(),
            egui::Stroke::new(1.2, ACCENT_AMBER),
        ));
        p2.add(egui::Shape::line(
            p_par_v.iter().map(|&(v, pw)| map_p2(v, pw)).collect(),
            egui::Stroke::new(1.2, ACCENT_GREEN),
        ));
        p2.add(egui::Shape::line(
            p_tot_v.iter().map(|&(v, pw)| map_p2(v, pw)).collect(),
            egui::Stroke::new(2.0, ACCENT_CYAN),
        ));
        p2.circle_filled(map_p2(v_mp, p_min), 3.4, ACCENT_AMBER);
        let live_pw = if is_uav { d.total_mechanical_power_w } else { d.bamboo_power_w };
        p2.circle_filled(map_p2(v_air, live_pw.min(p_peak)), 4.2, egui::Color32::from_rgb(248, 92, 92));
        p2.text(
            egui::pos2(rect2.left() + 6.0, rect2.top() + 7.0),
            egui::Align2::LEFT_CENTER,
            format!("P_req(V): Pmin={:.0}W @ Vmp={:.1}m/s · Vmr={:.1}m/s", p_min, v_mp, v_mr),
            egui::FontId::monospace(8.4),
            TEXT_SECONDARY,
        );
        ui.label(
            egui::RichText::new("Cyan: Tổng P_req | Cam: Cảm ứng P_i | Lục: Ma sát P_0 | Chấm đỏ: Vận tốc bay thực")
                .size(9.0)
                .color(TEXT_MUTED),
        );
    });
}

/// Tab riêng cho Phòng Nghiên cứu MicroDuck 14-DOF (Kiểm nghiệm thực tế với gió, sàn, ONNX, dù, cánh, jetpack — ZERO fake data)
fn render_section_microduck_lab(ui: &mut egui::Ui, sim: &mut SimState) {
    section_header(
        ui,
        "Phòng Nghiên cứu MicroDuck 14-DOF",
        "Tùy biến toàn diện robot MicroDuck CAD 1:1 trong môi trường vật lý thực (lớp biên gió sát sàn, ma sát bề mặt, ONNX, dù & cánh)",
    );

    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.colored_label(ACCENT_AMBER, "Bài thử Nghiên cứu Nhanh (Chuẩn Vật lý Thực)");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Soi gần Vịt").clicked() {
                    sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                }
            });
        });
        ui.add_space(4.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 25.0],
                    egui::Button::new("Gió 18 m/s · Sàn Băng"),
                )
                .on_hover_text("Thử khả năng trượt và giữ thăng bằng của MicroDuck trên sàn băng (μ=0.04) dưới gió ngang 18 m/s")
                .clicked()
            {
                sim.clear_all_scene_modules();
                sim.enable_duck = true;
                sim.apply_ground_surface(GroundSurface::SlipperyIce);
                sim.is_vacuum = false;
                sim.enable_wind = true;
                sim.enable_wind_shear = true;
                sim.wind_speed = 18.0;
                sim.wind_azimuth_deg = 90.0;
                sim.show_wind_mask = true;
                sim.show_cfd_streamlines = true;
                sim.duck_cfg.spawn_y_m = 0.145;
                sim.duck_mode = DuckControlMode::BalanceStand;
                sim.reset();
                sim.selected_object = SelectedObject::MicroDuck;
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                sim.is_running = true;
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 25.0],
                    egui::Button::new("Bão 28 m/s · Sàn Bê tông"),
                )
                .on_hover_text("Gió bão sát sàn 28 m/s kiểm nghiệm lực cản khí động & mô-men lật thật lên thân vịt 0.18m")
                .clicked()
            {
                sim.clear_all_scene_modules();
                sim.enable_duck = true;
                sim.apply_ground_surface(GroundSurface::Concrete);
                sim.is_vacuum = false;
                sim.enable_wind = true;
                sim.enable_wind_shear = true;
                sim.wind_speed = 28.0;
                sim.wind_azimuth_deg = 180.0;
                sim.show_wind_mask = true;
                sim.show_cfd_streamlines = true;
                sim.duck_cfg.spawn_y_m = 0.145;
                sim.duck_mode = DuckControlMode::BalanceStand;
                sim.reset();
                sim.selected_object = SelectedObject::MicroDuck;
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                sim.is_running = true;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if cols[0]
                .add_sized(
                    [cols[0].available_width(), 25.0],
                    egui::Button::new("Đi bộ ONNX + Gió 12 m/s"),
                )
                .clicked()
            {
                sim.clear_all_scene_modules();
                sim.enable_duck = true;
                sim.is_vacuum = false;
                sim.enable_wind = true;
                sim.enable_wind_shear = true;
                sim.wind_speed = 12.0;
                sim.wind_azimuth_deg = 90.0;
                sim.show_wind_mask = true;
                sim.show_cfd_streamlines = true;
                sim.duck_cfg.spawn_y_m = 0.145;
                sim.reset();
                sim.start_onnx_walk();
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            if cols[1]
                .add_sized(
                    [cols[1].available_width(), 25.0],
                    egui::Button::new("Thả Dù 5m + Gió ngang"),
                )
                .clicked()
            {
                sim.clear_all_scene_modules();
                sim.enable_duck = true;
                sim.is_vacuum = false;
                sim.enable_wind = true;
                sim.wind_speed = 7.0;
                sim.wind_azimuth_deg = 180.0;
                sim.show_wind_mask = true;
                sim.duck_cfg.parachute_enabled = true;
                sim.duck_cfg.wings_enabled = false;
                sim.duck_cfg.boot_enabled = false;
                sim.duck_cfg.back_enabled = false;
                sim.duck_cfg.bamboo_enabled = false;
                sim.duck_cfg.spawn_y_m = 5.0;
                sim.duck_mode = DuckControlMode::ParachuteGlide;
                sim.reset();
                sim.selected_object = SelectedObject::MicroDuck;
                sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                sim.is_running = true;
            }
        });
        ui.add_space(4.0);
        // Điều chỉnh gió trực tiếp ngay tại phòng thí nghiệm MicroDuck
        slider_f32(ui, "Tốc độ gió sát sàn", &mut sim.wind_speed, 0.0..=45.0, 1, "m/s");
        slider_f32(ui, "Hướng gió ngang", &mut sim.wind_azimuth_deg, 0.0..=360.0, 0, "°");
        let duck_pos = sim.world.duck.com_world_pos;
        let w_at_duck = sim.world.env.sample_wind_at(
            Vector::new(duck_pos.x, duck_pos.y.max(0.14), duck_pos.z),
            sim.world.time,
        );
        ui.monospace(format!(
            "Gió thực tại thân vịt (y={:.2}m): {:.2} m/s | Lực cản gió: {:.2} N",
            duck_pos.y,
            w_at_duck.norm(),
            sim.world.duck.current_drag_vec.norm()
        ));
    });

    ui.add_space(6.0);
    // Nhúng toàn bộ bộ điều khiển 14-DOF, ONNX, Phụ kiện, PID & Đồng bộ Desktop ngay tại tab riêng này
    render_duck_inspector(ui, sim);
}

fn render_section_fem_structure(ui: &mut egui::Ui, sim: &mut SimState) {
    use crate::physics::solvers::fem_structure::{
        FemMaterial, FemSectionKind, FemStructurePreset,
    };
    use crate::physics::solvers::fluid::SphSolverMode;

    section_header(
        ui,
        "Vật liệu & Kết cấu FEM Pro",
        "Tách rõ 4 bước kỹ sư CAE f64: 1. Khung & Vật liệu · 2. Đặt Lực & CFD · 3. Biểu đồ & Modal · 4. Tối ưu & DFSPH",
    );

    // Thanh Sub-Tab tách gọn cài đặt Khung và Lực (không còn rối mắt)
    section_card().show(ui, |ui| {
        ui.horizontal(|ui| {
            let was_en = sim.world.fem.enabled;
            ui.checkbox(&mut sim.world.fem.enabled, "Bật Kết cấu FEM 3D");
            if !was_en && sim.world.fem.enabled {
                let g = sim.gravity_y.abs() as f64;
                sim.world.fem.rebuild_mesh_and_solve(g);
                sim.camera_preset_request = Some(CameraPreset::FemLabClose);
            }
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Hàn lại").clicked() {
                    sim.world.fem.enabled = true;
                    let g = sim.gravity_y.abs() as f64;
                    sim.world.fem.rebuild_mesh_and_solve(g);
                }
            });
        });

        ui.add_space(4.0);
        ui.columns(2, |cols| {
            if full_btn(
                &mut cols[0],
                sim.fem_sub_tab == FemSubTab::GeometryMaterial,
                "1. Khung & Vật liệu",
            ) {
                sim.fem_sub_tab = FemSubTab::GeometryMaterial;
            }
            if full_btn(
                &mut cols[1],
                sim.fem_sub_tab == FemSubTab::LoadsCoupling,
                "2. Đặt Lực & CFD",
            ) {
                sim.fem_sub_tab = FemSubTab::LoadsCoupling;
            }
        });
        ui.add_space(2.0);
        ui.columns(2, |cols| {
            if full_btn(
                &mut cols[0],
                sim.fem_sub_tab == FemSubTab::DiagramsModal,
                "3. Biểu đồ & Modal",
            ) {
                sim.fem_sub_tab = FemSubTab::DiagramsModal;
            }
            if full_btn(
                &mut cols[1],
                sim.fem_sub_tab == FemSubTab::OptimizeDfsph,
                "4. Tối ưu & DFSPH",
            ) {
                sim.fem_sub_tab = FemSubTab::OptimizeDfsph;
            }
        });

        // Bảng trạng thái CAE rút gọn luôn hiện trên đầu
        ui.add_space(5.0);
        let f = &sim.world.fem;
        let status_col = if f.fractured_count > 0 || f.buckling_warning || f.resonance_risk {
            egui::Color32::from_rgb(248, 113, 113)
        } else if f.yielding_count > 0 {
            egui::Color32::from_rgb(251, 191, 36)
        } else {
            egui::Color32::from_rgb(52, 211, 153)
        };
        ui.label(egui::RichText::new(&f.status_summary).size(10.2).strong().color(status_col));
        let l_mm = f.span_length_m * 1000.0;
        let limit_l300 = l_mm / 300.0;
        let code_pass = f.fractured_count == 0
            && f.min_safety_factor >= 1.5
            && f.max_deflection_mm <= limit_l300
            && f.min_buckling_fos >= 1.5;
        ui.monospace(format!(
            "{} | Võng {:.2}mm | σ_VM {:.1}MPa | FoS {:.2} | {:.0}kg",
            if code_pass { "[ĐẠT]" } else { "[CẢNH BÁO]" },
            f.max_deflection_mm,
            f.max_von_mises_mpa,
            f.min_safety_factor,
            f.total_mass_kg
        ));
    });

    ui.add_space(6.0);
    let mut rebuild_needed = false;
    let mut resolve_needed = false;

    match sim.fem_sub_tab {
        FemSubTab::GeometryMaterial => {
            section_card().show(ui, |ui| {
                ui.strong("Bước 1 — Chọn Hình dạng Khung, Vật liệu & Tiết diện");
                ui.add_space(4.0);
                ui.horizontal(|ui| {
                    ui.label("Kết cấu:");
                    let prev_preset = sim.world.fem.preset;
                    egui::ComboBox::from_id_source("fem_preset_combo")
                        .selected_text(sim.world.fem.preset.label())
                        .width(195.0)
                        .show_ui(ui, |ui| {
                            for p in FemStructurePreset::ALL {
                                ui.selectable_value(&mut sim.world.fem.preset, p, p.label());
                            }
                        });
                    if sim.world.fem.preset != prev_preset {
                        sim.world.fem.load_pos_override = None;
                        rebuild_needed = true;
                    }
                });
                ui.horizontal_wrapped(|ui| {
                    for (preset, short_lbl) in [
                        (FemStructurePreset::SimplySupportedBeam, "Dầm 2 gối"),
                        (FemStructurePreset::FixedFixedBeam, "Ngàm 2 đầu"),
                        (FemStructurePreset::TwoStoryFrame, "Nhà 2 tầng"),
                        (FemStructurePreset::ParabolicArchBridge, "Cầu vòm"),
                        (FemStructurePreset::TrussTower, "Tháp Anten"),
                    ] {
                        if pill_btn(ui, sim.world.fem.preset == preset, short_lbl, ACCENT_CYAN) {
                            sim.world.fem.preset = preset;
                            sim.world.fem.load_pos_override = None;
                            rebuild_needed = true;
                        }
                    }
                });

                ui.add_space(4.0);
                ui.horizontal(|ui| {
                    ui.label("Vật liệu:");
                    let prev_mat = sim.world.fem.material;
                    egui::ComboBox::from_id_source("fem_mat_combo")
                        .selected_text(sim.world.fem.material.label())
                        .width(195.0)
                        .show_ui(ui, |ui| {
                            for m in FemMaterial::ALL {
                                ui.selectable_value(&mut sim.world.fem.material, m, m.label());
                            }
                        });
                    if sim.world.fem.material != prev_mat {
                        resolve_needed = true;
                    }
                });

                if sim.world.fem.material == FemMaterial::Custom {
                    let prev_c = (
                        sim.world.fem.custom_youngs_gpa,
                        sim.world.fem.custom_yield_mpa,
                        sim.world.fem.custom_ultimate_mpa,
                        sim.world.fem.custom_density_kg_m3,
                        sim.world.fem.custom_alpha_um_mk,
                    );
                    egui::Frame::none()
                        .fill(BG_RECESSED)
                        .stroke(egui::Stroke::new(1.0, BORDER_CARD))
                        .rounding(5.0)
                        .inner_margin(egui::Margin::symmetric(6.0, 4.0))
                        .show(ui, |ui| {
                            ui.label(
                                egui::RichText::new("Thông số Vật liệu Tùy chỉnh (Custom Material Lab):")
                                    .size(10.0)
                                    .strong()
                                    .color(ACCENT_AMBER),
                            );
                            slider_f32(ui, "Mô-đun đàn hồi E", &mut sim.world.fem.custom_youngs_gpa, 2.0..=450.0, 0, "GPa");
                            slider_f32(ui, "Giới hạn chảy σ_y", &mut sim.world.fem.custom_yield_mpa, 15.0..=1400.0, 0, "MPa");
                            slider_f32(ui, "Giới hạn bền đứt σ_u", &mut sim.world.fem.custom_ultimate_mpa, 25.0..=1800.0, 0, "MPa");
                            if sim.world.fem.custom_ultimate_mpa < sim.world.fem.custom_yield_mpa + 10.0 {
                                sim.world.fem.custom_ultimate_mpa = sim.world.fem.custom_yield_mpa + 10.0;
                            }
                            slider_f32(ui, "Khối lượng riêng ρ", &mut sim.world.fem.custom_density_kg_m3, 300.0..=12000.0, 0, "kg/m³");
                            slider_f32(ui, "Giãn nở nhiệt α", &mut sim.world.fem.custom_alpha_um_mk, 0.2..=35.0, 1, "µm/m·K");
                        });
                    let cur_c = (
                        sim.world.fem.custom_youngs_gpa,
                        sim.world.fem.custom_yield_mpa,
                        sim.world.fem.custom_ultimate_mpa,
                        sim.world.fem.custom_density_kg_m3,
                        sim.world.fem.custom_alpha_um_mk,
                    );
                    if cur_c != prev_c {
                        resolve_needed = true;
                    }
                }

                ui.horizontal(|ui| {
                    ui.label("Tiết diện:");
                    let prev_sec = sim.world.fem.section_kind;
                    egui::ComboBox::from_id_source("fem_sec_combo")
                        .selected_text(sim.world.fem.section_kind.label())
                        .width(195.0)
                        .show_ui(ui, |ui| {
                            for s in FemSectionKind::ALL {
                                ui.selectable_value(&mut sim.world.fem.section_kind, s, s.label());
                            }
                        });
                    if sim.world.fem.section_kind != prev_sec {
                        resolve_needed = true;
                    }
                });

                ui.add_space(4.0);
                let prev_span = sim.world.fem.span_length_m;
                let prev_b = sim.world.fem.section_width_m;
                let prev_h = sim.world.fem.section_height_m;
                let prev_sw = sim.world.fem.include_self_weight;
                let prev_fr = sim.world.fem.enable_fracture;

                slider_f32(ui, "Nhịp dầm / cầu L", &mut sim.world.fem.span_length_m, 2.0..=10.0, 1, "m");
                slider_f32(ui, "Chiều rộng tiết diện b", &mut sim.world.fem.section_width_m, 0.04..=0.45, 2, "m");
                slider_f32(ui, "Chiều cao tiết diện h", &mut sim.world.fem.section_height_m, 0.06..=0.60, 2, "m");
                slider_f32(ui, "Phóng đại độ võng 3D", &mut sim.world.fem.visual_deflection_scale, 1.0..=60.0, 0, "x");
                ui.horizontal_wrapped(|ui| {
                    ui.checkbox(&mut sim.world.fem.include_self_weight, "Tự trọng kết cấu");
                    ui.checkbox(&mut sim.world.fem.enable_fracture, "Phá hủy dần (Yield/Fracture)");
                    ui.checkbox(&mut sim.fem_show_moment_3d, "Hiện dải Mô-men M(x) 3D");
                });

                if (sim.world.fem.span_length_m - prev_span).abs() > 1e-4 {
                    rebuild_needed = true;
                }
                if (sim.world.fem.section_width_m - prev_b).abs() > 1e-4
                    || (sim.world.fem.section_height_m - prev_h).abs() > 1e-4
                    || sim.world.fem.include_self_weight != prev_sw
                    || sim.world.fem.enable_fracture != prev_fr
                {
                    resolve_needed = true;
                }
            });
        }
        FemSubTab::LoadsCoupling => {
            section_card().show(ui, |ui| {
                ui.strong("Bước 2 — Đặt Lực Tập trung P, Tải đều w, Gió CFD & Nhiệt");
                ui.add_space(4.0);
                ui.horizontal_wrapped(|ui| {
                    ui.label(egui::RichText::new("Thử tải nhanh:").size(10.0).color(ACCENT_AMBER));
                    if ui.small_button("Quá tải Đứt gãy").clicked() {
                        sim.world.fem.preset = FemStructurePreset::CantileverBeam;
                        sim.world.fem.material = FemMaterial::PineWood;
                        sim.world.fem.section_width_m = 0.08;
                        sim.world.fem.section_height_m = 0.12;
                        sim.world.fem.point_load_kn = 65.0;
                        sim.world.fem.distributed_load_kn_m = 10.0;
                        sim.world.fem.enable_fracture = true;
                        sim.world.fem.load_pos_override = None;
                        rebuild_needed = true;
                    }
                    if ui.small_button("Tải đều 28 kN/m").clicked() {
                        sim.world.fem.preset = FemStructurePreset::SimplySupportedBeam;
                        sim.world.fem.material = FemMaterial::StructuralSteelA36;
                        sim.world.fem.point_load_kn = 35.0;
                        sim.world.fem.distributed_load_kn_m = 28.0;
                        sim.world.fem.load_pos_override = None;
                        rebuild_needed = true;
                    }
                    if ui.small_button("Nhiệt +150°C Ngàm").clicked() {
                        sim.world.fem.preset = FemStructurePreset::FixedFixedBeam;
                        sim.world.fem.material = FemMaterial::Aluminum6061T6;
                        sim.world.fem.enable_thermal_load = true;
                        sim.world.fem.delta_temp_c = 150.0;
                        sim.world.fem.thermal_gradient_c = 60.0;
                        sim.world.fem.point_load_kn = 20.0;
                        sim.world.fem.load_pos_override = None;
                        rebuild_needed = true;
                    }
                    if ui.small_button("Nhà 2 tầng Gió bão").clicked() {
                        sim.world.fem.preset = FemStructurePreset::TwoStoryFrame;
                        sim.world.fem.material = FemMaterial::StructuralSteelA36;
                        sim.world.fem.point_load_kn = 40.0;
                        sim.world.fem.lateral_load_kn = 55.0;
                        sim.world.fem.couple_cfd_wind = true;
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.wind_speed = 24.0;
                        sim.is_running = true;
                        rebuild_needed = true;
                    }
                });

                ui.add_space(4.0);
                let prev_p = sim.world.fem.point_load_kn;
                let prev_w = sim.world.fem.distributed_load_kn_m;
                let prev_fx = sim.world.fem.lateral_load_kn;

                slider_f32(ui, "Tải tập trung đứng P (mũi tên Đỏ)", &mut sim.world.fem.point_load_kn, 0.0..=320.0, 1, "kN");
                let default_pos_pct = match sim.world.fem.preset {
                    FemStructurePreset::CantileverBeam => 100.0_f32,
                    _ => 50.0_f32,
                };
                let mut pos_pct = sim.world.fem.load_pos_override.map(|v| v * 100.0).unwrap_or(default_pos_pct);
                let prev_pos_pct = pos_pct;
                slider_f32(ui, "Vị trí đặt lực P dọc nhịp", &mut pos_pct, 10.0..=100.0, 0, "%");
                if (pos_pct - prev_pos_pct).abs() > 0.5 {
                    sim.world.fem.load_pos_override = Some((pos_pct * 0.01).clamp(0.1, 1.0));
                    resolve_needed = true;
                }
                slider_f32(ui, "Tải phân bố đều w (mũi tên Vàng)", &mut sim.world.fem.distributed_load_kn_m, 0.0..=80.0, 1, "kN/m");
                slider_f32(ui, "Tải ngang Fx (mũi tên Cam)", &mut sim.world.fem.lateral_load_kn, -120.0..=120.0, 1, "kN");
                if (sim.world.fem.point_load_kn - prev_p).abs() > 1e-3
                    || (sim.world.fem.distributed_load_kn_m - prev_w).abs() > 1e-3
                    || (sim.world.fem.lateral_load_kn - prev_fx).abs() > 1e-3
                {
                    resolve_needed = true;
                }

                ui.horizontal(|ui| {
                    if ui.small_button("Tăng tải +25%").clicked() {
                        sim.world.fem.point_load_kn = (sim.world.fem.point_load_kn * 1.25 + 5.0).min(320.0);
                        resolve_needed = true;
                    }
                    if ui.small_button("Đặt tải về 0").clicked() {
                        sim.world.fem.point_load_kn = 0.0;
                        sim.world.fem.distributed_load_kn_m = 0.0;
                        sim.world.fem.lateral_load_kn = 0.0;
                        resolve_needed = true;
                    }
                });

                ui.separator();
                let prev_wind = sim.world.fem.couple_cfd_wind;
                let prev_cd = sim.world.fem.wind_drag_cd;
                ui.checkbox(
                    &mut sim.world.fem.couple_cfd_wind,
                    "Ghép tải Gió CFD 3D trực tiếp (mũi tên Cyan)",
                );
                if sim.world.fem.couple_cfd_wind {
                    slider_f32(ui, "Hệ số cản gió C_d", &mut sim.world.fem.wind_drag_cd, 0.5..=2.2, 2, "");
                    if sim.wind_speed < 1.0 && ui.small_button("Bật gió bão 22 m/s thử kết cấu").clicked() {
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.wind_speed = 22.0;
                        sim.is_running = true;
                    }
                    ui.monospace(format!(
                        "Gió CFD: {:.2} kN | Tách xoáy Strouhal: {:.1} Hz {}",
                        sim.world.fem.coupled_wind_force_kn,
                        sim.world.fem.vortex_shedding_hz,
                        if sim.world.fem.resonance_risk { "[CỘNG HƯỞNG!]" } else { "[Ổn định]" }
                    ));
                }
                if sim.world.fem.couple_cfd_wind != prev_wind || (sim.world.fem.wind_drag_cd - prev_cd).abs() > 1e-3 {
                    let g_abs = sim.gravity_y.abs() as f64;
                    sim.world
                        .fem
                        .update_coupled_cfd_wind(&sim.world.cfd, &sim.world.env, sim.world.time, g_abs);
                }

                ui.separator();
                let prev_th = sim.world.fem.enable_thermal_load;
                let prev_dt = sim.world.fem.delta_temp_c;
                let prev_gr = sim.world.fem.thermal_gradient_c;
                ui.checkbox(
                    &mut sim.world.fem.enable_thermal_load,
                    "Ứng suất Nhiệt & Uốn nhiệt (ε_th = α·ΔT)",
                );
                if sim.world.fem.enable_thermal_load {
                    slider_f32(ui, "Tăng/giảm nhiệt ΔT", &mut sim.world.fem.delta_temp_c, -60.0..=250.0, 0, "°C");
                    slider_f32(ui, "Chênh nhiệt trên–dưới", &mut sim.world.fem.thermal_gradient_c, -100.0..=150.0, 0, "°C");
                }
                if sim.world.fem.enable_thermal_load != prev_th
                    || (sim.world.fem.delta_temp_c - prev_dt).abs() > 0.1
                    || (sim.world.fem.thermal_gradient_c - prev_gr).abs() > 0.1
                {
                    resolve_needed = true;
                }

                // Hiển thị Phản lực gối đỡ trực tiếp ngay dưới bảng đặt lực
                if !sim.world.fem.support_reactions.is_empty() {
                    ui.separator();
                    let mut r_str = String::from("Phản lực gối đỡ (Xanh lá 3D):");
                    for (k, &(_ni, rx, ry, mz)) in sim.world.fem.support_reactions.iter().enumerate() {
                        r_str.push_str(&format!(
                            " G{}[Rx={:+.1}, Ry={:+.1}kN{}]",
                            k + 1,
                            rx,
                            ry,
                            if mz.abs() > 0.2 {
                                format!(", M={:+.1}kN·m", mz)
                            } else {
                                String::new()
                            }
                        ));
                    }
                    ui.label(egui::RichText::new(r_str).monospace().size(9.5).color(ACCENT_GREEN));
                }
            });
        }
        FemSubTab::DiagramsModal => {
            section_card().show(ui, |ui| {
                ui.strong("Bước 3 — Biểu đồ Nội lực V/M, Đường cong σ–ε & Modal Analysis");
                ui.add_space(4.0);
                let f = &sim.world.fem;
                let mat_p = f.active_material_props();
                let err_pct = if f.analytical_deflection_mm > 1e-4 {
                    ((f.max_deflection_mm - f.analytical_deflection_mm).abs() / f.analytical_deflection_mm) * 100.0
                } else {
                    0.0
                };
                ui.label(
                    egui::RichText::new(format!(
                        "• Võng max FEM: {:.3} mm (Giải tích: {:.3} mm · lệch {:.2}%)\n• Von Mises max: {:.1} MPa (Chảy {:.0} / Đứt {:.0} MPa)\n• Oằn Euler P_cr: {:.1} kN (FoS_buckling: {:.2}) | Mô-men max: {:.1} kN·m",
                        f.max_deflection_mm,
                        f.analytical_deflection_mm,
                        err_pct,
                        f.max_von_mises_mpa,
                        mat_p.yield_pa * 1e-6,
                        mat_p.ultimate_pa * 1e-6,
                        f.buckling_critical_kn,
                        f.min_buckling_fos,
                        f.max_bending_moment_knm,
                    ))
                    .size(10.2)
                    .color(TEXT_SECONDARY),
                );
                ui.add_space(4.0);
                // Biểu đồ Nội lực V & M
                let elems = &sim.world.fem.elements;
                if !elems.is_empty() {
                    ui.label(
                        egui::RichText::new("Biểu đồ Nội lực dọc phần tử — Mô-men M (cam) & Lực cắt V (xanh):")
                            .size(10.0)
                            .strong()
                            .color(TEXT_SECONDARY),
                    );
                    let desired = egui::vec2((ui.available_width() - 2.0).max(200.0), 84.0);
                    let (rect, _) = ui.allocate_exact_size(desired, egui::Sense::hover());
                    let p = ui.painter();
                    p.rect_filled(rect, 4.0, egui::Color32::from_rgb(12, 17, 26));
                    p.rect_stroke(rect, 4.0, egui::Stroke::new(1.0, BORDER_CARD));
                    let inner = rect.shrink2(egui::vec2(8.0, 12.0));
                    let max_m = elems.iter().map(|e| e.moment_nm.abs()).fold(1.0_f64, f64::max);
                    let max_v = elems.iter().map(|e| e.shear_n.abs()).fold(1.0_f64, f64::max);
                    let n_el = elems.len().max(1);
                    let dx_bar = inner.width() / n_el as f32;
                    let base_y = inner.bottom();
                    for (i, e) in elems.iter().enumerate() {
                        let x0 = inner.left() + i as f32 * dx_bar + 1.0;
                        let x1 = (inner.left() + (i + 1) as f32 * dx_bar - 1.0).max(x0 + 1.0);
                        let hm = ((e.moment_nm.abs() / max_m) as f32).clamp(0.0, 1.0) * inner.height();
                        let hv = ((e.shear_n.abs() / max_v) as f32).clamp(0.0, 1.0) * inner.height();
                        p.rect_filled(
                            egui::Rect::from_min_max(egui::pos2(x0, base_y - hm), egui::pos2(x1, base_y)),
                            1.5,
                            egui::Color32::from_rgba_unmultiplied(245, 168, 56, 155),
                        );
                        p.circle_filled(
                            egui::pos2(0.5 * (x0 + x1), base_y - hv),
                            2.5,
                            egui::Color32::from_rgb(56, 218, 245),
                        );
                    }
                    p.text(
                        egui::pos2(rect.left() + 6.0, rect.top() + 7.0),
                        egui::Align2::LEFT_CENTER,
                        format!("M_max={:.1} kN·m | V_max={:.1} kN", max_m * 1e-3, max_v * 1e-3),
                        egui::FontId::monospace(8.8),
                        TEXT_SECONDARY,
                    );
                }

                // Đường cong σ-ε
                ui.add_space(4.0);
                let sy_mpa = (mat_p.yield_pa * 1e-6) as f32;
                let su_mpa = ((mat_p.ultimate_pa * 1e-6) as f32).max(sy_mpa * 1.05);
                let vm_cur = sim.world.fem.max_von_mises_mpa;
                let desired2 = egui::vec2((ui.available_width() - 2.0).max(200.0), 80.0);
                let (rect2, _) = ui.allocate_exact_size(desired2, egui::Sense::hover());
                let p2 = ui.painter();
                p2.rect_filled(rect2, 4.0, egui::Color32::from_rgb(12, 17, 26));
                p2.rect_stroke(rect2, 4.0, egui::Stroke::new(1.0, BORDER_CARD));
                let inn = rect2.shrink2(egui::vec2(10.0, 13.0));
                let s_top = (su_mpa * 1.15).max(10.0);
                let to_pt = |u_x: f32, sigma_mpa: f32| -> egui::Pos2 {
                    egui::pos2(
                        inn.left() + u_x.clamp(0.0, 1.0) * inn.width(),
                        inn.bottom() - (sigma_mpa / s_top).clamp(0.0, 1.0) * inn.height(),
                    )
                };
                let y_yield = to_pt(0.0, sy_mpa).y;
                p2.line_segment(
                    [egui::pos2(inn.left(), y_yield), egui::pos2(inn.right(), y_yield)],
                    egui::Stroke::new(0.8, egui::Color32::from_rgba_unmultiplied(248, 190, 62, 120)),
                );
                let curve = [
                    to_pt(0.0, 0.0),
                    to_pt(0.35, sy_mpa),
                    to_pt(0.55, sy_mpa + (su_mpa - sy_mpa) * 0.65),
                    to_pt(0.78, su_mpa),
                    to_pt(0.95, su_mpa * 0.88),
                ];
                p2.add(egui::Shape::line(curve.to_vec(), egui::Stroke::new(2.0, egui::Color32::from_rgb(84, 178, 255))));
                let op_u = if vm_cur <= sy_mpa {
                    0.35 * (vm_cur / sy_mpa.max(1.0))
                } else if vm_cur <= su_mpa {
                    0.35 + 0.43 * ((vm_cur - sy_mpa) / (su_mpa - sy_mpa).max(1.0))
                } else {
                    0.95
                };
                let op_col = if vm_cur >= su_mpa {
                    egui::Color32::from_rgb(232, 72, 224)
                } else if vm_cur >= sy_mpa {
                    egui::Color32::from_rgb(248, 96, 86)
                } else {
                    ACCENT_GREEN
                };
                p2.circle_filled(to_pt(op_u, vm_cur.min(su_mpa)), 4.5, op_col);
                p2.text(
                    egui::pos2(rect2.left() + 6.0, rect2.top() + 7.0),
                    egui::Align2::LEFT_CENTER,
                    format!("σ–ε: σ_y={:.0} | σ_u={:.0} MPa | Hiện tại={:.1} MPa", sy_mpa, su_mpa, vm_cur),
                    egui::FontId::monospace(8.6),
                    TEXT_SECONDARY,
                );

                // Modal Analysis
                ui.add_space(6.0);
                ui.separator();
                ui.strong("Phân tích Dao động riêng (Modal Analysis)");
                if sim.world.fem.mode_shapes.is_empty() {
                    sim.world.fem.compute_modal_analysis();
                }
                ui.horizontal_wrapped(|ui| {
                    for (idx, ms) in sim.world.fem.mode_shapes.iter().enumerate() {
                        if pill_btn(
                            ui,
                            sim.world.fem.modal_anim_enabled && sim.world.fem.modal_active_mode == idx,
                            &format!("Mode {}: {:.1} Hz", ms.mode_index, ms.freq_hz),
                            ACCENT_BLUE,
                        ) {
                            sim.world.fem.modal_active_mode = idx;
                            sim.world.fem.modal_anim_enabled = true;
                            sim.world.fem.enabled = true;
                        }
                    }
                });
                ui.checkbox(&mut sim.world.fem.modal_anim_enabled, "Bật hoạt ảnh Dao động riêng 3D");
                if sim.world.fem.modal_anim_enabled {
                    slider_f32(ui, "Biên độ rung 3D", &mut sim.world.fem.modal_anim_amp_m, 0.04..=0.55, 2, "m");
                }
                if let Some(m1) = sim.world.fem.mode_shapes.first() {
                    let f1_ana = sim.world.fem.modal_analytical_f1_hz;
                    let f1_err = if f1_ana > 1e-3 {
                        ((m1.freq_hz - f1_ana).abs() / f1_ana) * 100.0
                    } else {
                        0.0
                    };
                    ui.monospace(format!(
                        "f1 FEM = {:.2} Hz | Giải tích = {:.2} Hz (lệch {:.2}%)",
                        m1.freq_hz, f1_ana, f1_err
                    ));
                }
            });
        }
        FemSubTab::OptimizeDfsph => {
            section_card().show(ui, |ui| {
                ui.strong("Bước 4 — Tối ưu Tiết diện & So sánh 6 Vật liệu");
                ui.add_space(4.0);
                if ui
                    .add_sized(
                        [ui.available_width(), 26.0],
                        egui::Button::new("Tối ưu Tiết diện Tự động (L/300 & FoS≥2.0)"),
                    )
                    .clicked()
                {
                    sim.world.fem.enabled = true;
                    let g = sim.gravity_y.abs() as f64;
                    let msg = sim.world.fem.auto_optimize_section(g);
                    sim.io_status_msg = msg;
                }
                ui.add_space(3.0);
                if ui
                    .add_sized(
                        [ui.available_width(), 25.0],
                        egui::Button::new("Quét Ma trận So sánh 6 Vật liệu"),
                    )
                    .clicked()
                {
                    sim.world.fem.enabled = true;
                    let g = sim.gravity_y.abs() as f64;
                    sim.world.fem.compare_all_materials(g);
                    sim.io_status_msg = "[MATERIAL] Da quet ma tran so sanh 6 vat lieu cho ket cau hien tai.".to_string();
                }

                if !sim.world.fem.material_comparison.is_empty() {
                    ui.add_space(4.0);
                    let mut pick_mat: Option<FemMaterial> = None;
                    for row in &sim.world.fem.material_comparison {
                        let is_cur = sim.world.fem.material == row.material;
                        let badge = if row.passes_code { "[ĐẠT]" } else { "[KHÔNG]" };
                        let col = if row.passes_code {
                            ACCENT_GREEN
                        } else {
                            egui::Color32::from_rgb(245, 112, 92)
                        };
                        let txt = format!(
                            "{} {:11} | FoS {:4.2} | {:5.1}mm | {:5.0}kg",
                            badge,
                            row.material.short_name(),
                            row.safety_factor,
                            row.max_deflection_mm,
                            row.mass_kg
                        );
                        if ui
                            .add(egui::SelectableLabel::new(
                                is_cur,
                                egui::RichText::new(txt).monospace().size(9.6).color(col),
                            ))
                            .clicked()
                        {
                            pick_mat = Some(row.material);
                        }
                    }
                    if let Some(m) = pick_mat {
                        sim.world.fem.material = m;
                        resolve_needed = true;
                    }
                }
            });

            ui.add_space(6.0);
            section_card().show(ui, |ui| {
                ui.strong("Bộ Giải Chất Lỏng Bất Nén DFSPH vs WCSPH");
                ui.add_space(3.0);
                ui.horizontal(|ui| {
                    ui.selectable_value(
                        &mut sim.world.fluid.solver_mode,
                        SphSolverMode::Dfsph,
                        SphSolverMode::Dfsph.label(),
                    );
                    ui.selectable_value(
                        &mut sim.world.fluid.solver_mode,
                        SphSolverMode::Wcsph,
                        SphSolverMode::Wcsph.label(),
                    );
                });
                let mut d_it = sim.world.fluid.max_density_iters as f32;
                let mut v_it = sim.world.fluid.max_div_iters as f32;
                slider_f32(ui, "Lặp mật độ DFSPH", &mut d_it, 1.0..=12.0, 0, "vòng");
                slider_f32(ui, "Lặp bất phân kỳ DFSPH", &mut v_it, 1.0..=10.0, 0, "vòng");
                sim.world.fluid.max_density_iters = d_it.round() as usize;
                sim.world.fluid.max_div_iters = v_it.round() as usize;
                slider_f32(ui, "Sức căng bề mặt", &mut sim.world.fluid.surface_tension, 0.0..=0.8, 2, "");
                if ui.button("Mở nhanh Bể nước DFSPH (2.016 hạt)").clicked() {
                    sim.apply_experiment(ExperimentPreset::SphWaterPool);
                    sim.active_section = Some(WorkspaceSection::FemStructure);
                    sim.fem_sub_tab = FemSubTab::OptimizeDfsph;
                }
                ui.monospace(format!(
                    "{} | {} hạt | Sai số ρ: {:.2}% | P_RMS: {:.1} Pa",
                    sim.world.fluid.solver_mode.label(),
                    sim.world.fluid.particles.len(),
                    sim.world.fluid.avg_density_err_pct,
                    sim.world.fluid.pressure_rms_pa,
                ));
            });
        }
    }

    if rebuild_needed {
        sim.world.fem.enabled = true;
        let g = sim.gravity_y.abs() as f64;
        sim.world.fem.rebuild_mesh_and_solve(g);
    } else if resolve_needed {
        let g = sim.gravity_y.abs() as f64;
        sim.world.fem.solve(g);
        sim.world.fem.compute_modal_analysis();
    }
}

/// Gói 8 — Tab "Kiểm nghiệm": Quét tham số tự động (tự chạy tức thì khi đổi thông số!), Bảng kiểm chuẩn Giải tích & Tua thời gian Replay
fn render_section_lab_suite(ui: &mut egui::Ui, sim: &mut SimState) {
    use crate::physics::lab_suite::{
        run_analytical_benchmark_suite, run_parameter_sweep, ParameterSweepKind,
    };

    section_header(
        ui,
        "Phòng Thí Nghiệm & Kiểm Nghiệm",
        "1) Chọn bài quét -> 2) Kéo dải Từ/Đến (biểu đồ tự cập nhật tức thì) -> 3) Bấm 'Áp vào 3D' để xem trực tiếp trên cảnh 3D!",
    );

    // 1. QUÉT THAM SỐ TỰ ĐỘNG (BATCH PARAMETER SWEEP — AUTO-RUN KHI ĐỔI THÔNG SỐ)
    section_card().show(ui, |ui| {
        ui.strong("1. Quét Tham Số Tự Động (Đường cong đặc tính)");
        ui.add_space(3.0);

        let prev_kind = sim.sweep_kind;
        let prev_start = sim.sweep_start;
        let prev_end = sim.sweep_end;
        let prev_steps = sim.sweep_steps;

        egui::ComboBox::from_id_source("lab_sweep_kind")
            .selected_text(sim.sweep_kind.label())
            .width((ui.available_width() - 6.0).max(200.0))
            .show_ui(ui, |ui| {
                for k in ParameterSweepKind::ALL {
                    ui.selectable_value(&mut sim.sweep_kind, k, k.label());
                }
            });
        if sim.sweep_kind != prev_kind {
            let (s, e, n) = sim.sweep_kind.default_range();
            sim.sweep_start = s;
            sim.sweep_end = e;
            sim.sweep_steps = n;
        }

        ui.add_space(3.0);
        let (x_lbl, _, _, _) = sim.sweep_kind.axis_labels();
        ui.horizontal(|ui| {
            ui.label(egui::RichText::new(format!("{}:", x_lbl)).size(10.5).color(TEXT_SECONDARY));
            ui.add(egui::DragValue::new(&mut sim.sweep_start).speed(0.5).prefix("Từ "));
            ui.add(egui::DragValue::new(&mut sim.sweep_end).speed(0.5).prefix("Đến "));
            ui.add(egui::DragValue::new(&mut sim.sweep_steps).range(5..=40).suffix(" điểm"));
        });

        let changed = sim.sweep_result.is_none()
            || sim.sweep_kind != prev_kind
            || (sim.sweep_start - prev_start).abs() > 1e-4
            || (sim.sweep_end - prev_end).abs() > 1e-4
            || sim.sweep_steps != prev_steps;

        ui.add_space(4.0);
        let mut run_now = changed;
        ui.horizontal_wrapped(|ui| {
            if ui.button("Chạy lại Quét").clicked() {
                run_now = true;
            }
            if ui
                .button("Áp điểm giữa vào 3D")
                .on_hover_text("Đưa giá trị tham số ở điểm giữa dải quét vào ngay cảnh 3D để trực quan hóa thực tế")
                .clicked()
            {
                let mid = 0.5 * (sim.sweep_start + sim.sweep_end);
                sim.clear_all_scene_modules();
                match sim.sweep_kind {
                    ParameterSweepKind::FemLoadVsDeflection => {
                        sim.world.fem.enabled = true;
                        sim.world.fem.point_load_kn = mid.clamp(0.0, 320.0);
                        let g = sim.gravity_y.abs() as f64;
                        sim.world.fem.rebuild_mesh_and_solve(g);
                        sim.camera_preset_request = Some(CameraPreset::FemLabClose);
                        sim.io_status_msg = format!("[3D] Da ap tai P={:.1} kN vao ket cau FEM 3D.", mid);
                    }
                    ParameterSweepKind::AirfoilLiftVsAoA => {
                        sim.apply_flying_vehicle(FlyingVehicleKind::FixedWingUav);
                        sim.duck_cfg.wings_incidence_deg = mid.clamp(-6.0, 24.0);
                        sim.reset();
                        sim.is_running = true;
                        sim.io_status_msg = format!("[3D] Da ap goc tan AoA={:.1} deg cho UAV Canh bang.", mid);
                    }
                    ParameterSweepKind::RocketNozzleVsAltitude => {
                        sim.apply_flying_vehicle(FlyingVehicleKind::RocketHopper);
                        sim.world.thermo.sim_altitude_km = mid.clamp(0.0, 60.0);
                        sim.world.thermo.rebuild_profile(0.8);
                        sim.io_status_msg = format!("[3D] Da ap do cao {:.1} km cho Loa phut De Laval.", mid);
                    }
                    ParameterSweepKind::RoomTempVsPmvPpd => {
                        sim.world.room.enabled = true;
                        sim.world.room.indoor_init_temp_c = mid.clamp(14.0, 40.0);
                        sim.world.room.outdoor_temp_c = (mid + 2.0).clamp(14.0, 44.0);
                        sim.room_heatmap_field = CfdHeatmapField::PmvComfort;
                        sim.world.room.bump_geometry();
                        sim.world.room.bump_fans();
                        sim.reset();
                        sim.is_running = true;
                        sim.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
                        sim.io_status_msg = format!("[3D] Da ap nhiet do phong {:.1} C va bat Heatmap PMV.", mid);
                    }
                    ParameterSweepKind::MicroDuckWindVsDrag => {
                        sim.enable_duck = true;
                        sim.enable_wind = true;
                        sim.is_vacuum = false;
                        sim.enable_wind_shear = true;
                        sim.wind_speed = mid.clamp(0.0, 50.0);
                        sim.show_wind_mask = true;
                        sim.show_cfd_streamlines = true;
                        sim.duck_cfg.spawn_y_m = 0.145;
                        sim.duck_mode = DuckControlMode::BalanceStand;
                        sim.reset();
                        sim.is_running = true;
                        sim.camera_preset_request = Some(CameraPreset::MicroDuckClose);
                        sim.io_status_msg = format!("[3D] Da ap gio {:.1} m/s len MicroDuck 3D.", mid);
                    }
                }
            }
            if let Some(ref res) = sim.sweep_result {
                if ui.small_button("Xuất CSV").clicked() {
                    let path = std::path::Path::new("exports").join("parameter_sweep.csv");
                    match res.export_csv(&path) {
                        Ok(msg) => sim.io_status_msg = msg,
                        Err(e) => sim.io_status_msg = format!("[ERROR] {}", e),
                    }
                }
            }
        });

        if run_now {
            let res = run_parameter_sweep(
                sim.sweep_kind,
                sim.sweep_start,
                sim.sweep_end,
                sim.sweep_steps,
                &sim.world.fem,
                sim.world.room.metrics.avg_rh_pct.max(40.0),
                sim.world.room.metrics.occupied_avg_speed_mps.max(0.20),
                sim.world.room.occupant_met,
                sim.world.room.occupant_clo,
            );
            sim.io_status_msg = format!("[SWEEP] {}", res.summary);
            sim.sweep_result = Some(res);
        }

        if let Some(ref res) = sim.sweep_result {
            ui.add_space(4.0);
            ui.label(egui::RichText::new(&res.summary).size(10.5).strong().color(ACCENT_CYAN));
            if res.points.len() >= 2 {
                // Vẽ biểu đồ 2D trực tiếp bằng egui::Painter (y1 xanh cyan, y2 cam vàng)
                let desired = egui::vec2((ui.available_width() - 4.0).max(220.0), 125.0);
                let (rect, _) = ui.allocate_exact_size(desired, egui::Sense::hover());
                let p = ui.painter();
                p.rect_filled(rect, 5.0, egui::Color32::from_rgb(13, 18, 28));
                p.rect_stroke(rect, 5.0, egui::Stroke::new(1.0, BORDER_CARD));

                let pad_l = 30.0_f32;
                let pad_r = 10.0_f32;
                let pad_t = 14.0_f32;
                let pad_b = 18.0_f32;
                let inner = egui::Rect::from_min_max(
                    egui::pos2(rect.left() + pad_l, rect.top() + pad_t),
                    egui::pos2(rect.right() - pad_r, rect.bottom() - pad_b),
                );
                let x_min = res.points.iter().map(|pt| pt.x).fold(f32::INFINITY, f32::min);
                let x_max = res.points.iter().map(|pt| pt.x).fold(f32::NEG_INFINITY, f32::max);
                let y1_min = res.points.iter().map(|pt| pt.y1).fold(f32::INFINITY, f32::min);
                let y1_max = res.points.iter().map(|pt| pt.y1).fold(f32::NEG_INFINITY, f32::max);
                let y2_min = res.points.iter().map(|pt| pt.y2).fold(f32::INFINITY, f32::min);
                let y2_max = res.points.iter().map(|pt| pt.y2).fold(f32::NEG_INFINITY, f32::max);
                let dx = (x_max - x_min).max(1e-4);
                let dy1 = (y1_max - y1_min).max(1e-4);
                let dy2 = (y2_max - y2_min).max(1e-4);

                // Đường lưới ngang
                for g in 0..=3 {
                    let fy = g as f32 / 3.0;
                    let yy = inner.bottom() - fy * inner.height();
                    p.line_segment(
                        [egui::pos2(inner.left(), yy), egui::pos2(inner.right(), yy)],
                        egui::Stroke::new(0.6, egui::Color32::from_rgb(30, 42, 60)),
                    );
                }

                let mut pts1 = Vec::with_capacity(res.points.len());
                let mut pts2 = Vec::with_capacity(res.points.len());
                for pt in &res.points {
                    let ux = (pt.x - x_min) / dx;
                    let sx = inner.left() + ux * inner.width();
                    let sy1 = inner.bottom() - ((pt.y1 - y1_min) / dy1) * inner.height();
                    let sy2 = inner.bottom() - ((pt.y2 - y2_min) / dy2) * inner.height();
                    pts1.push(egui::pos2(sx, sy1));
                    pts2.push(egui::pos2(sx, sy2));
                }
                p.add(egui::Shape::line(pts1.clone(), egui::Stroke::new(2.0, ACCENT_CYAN)));
                p.add(egui::Shape::line(pts2, egui::Stroke::new(1.5, ACCENT_AMBER)));
                for pt in pts1 {
                    p.circle_filled(pt, 2.2, ACCENT_CYAN);
                }

                p.text(
                    egui::pos2(rect.left() + 4.0, inner.top()),
                    egui::Align2::LEFT_TOP,
                    format!("{:.1}", y1_max),
                    egui::FontId::monospace(8.5),
                    ACCENT_CYAN,
                );
                p.text(
                    egui::pos2(rect.left() + 4.0, inner.bottom()),
                    egui::Align2::LEFT_BOTTOM,
                    format!("{:.1}", y1_min),
                    egui::FontId::monospace(8.5),
                    ACCENT_CYAN,
                );
                p.text(
                    egui::pos2(inner.left(), rect.bottom() - 2.0),
                    egui::Align2::LEFT_BOTTOM,
                    format!("{:.1}", x_min),
                    egui::FontId::monospace(8.5),
                    TEXT_MUTED,
                );
                p.text(
                    egui::pos2(inner.right(), rect.bottom() - 2.0),
                    egui::Align2::RIGHT_BOTTOM,
                    format!("{:.1} ({})", x_max, res.x_label),
                    egui::FontId::monospace(8.5),
                    TEXT_MUTED,
                );
                ui.label(
                    egui::RichText::new(format!("Xanh: {}  |  Vàng: {}", res.y1_label, res.y2_label))
                        .size(9.5)
                        .color(TEXT_MUTED),
                );
            }
        }
    });

    ui.add_space(6.0);

    // 2. BẢNG KIỂM NGHIỆM GIẢI TÍCH TRONG APP (10 BÀI CHUẨN VẬT LÝ)
    section_card().show(ui, |ui| {
        ui.strong("2. Bộ Kiểm Nghiệm Giải Tích (Sim vs Lý Thuyết)");
        ui.add_space(3.0);
        if ui.button("Chạy 10 Bài Kiểm Nghiệm Vật Lý").clicked() {
            let res = run_analytical_benchmark_suite();
            sim.io_status_msg = format!(
                "[BENCHMARK] Dat {}/{} bai kiem nghiem trong {:.0} ms!",
                res.passed_count, res.total_count, res.elapsed_ms
            );
            sim.benchmark_result = Some(res);
        }

        if let Some(ref br) = sim.benchmark_result {
            ui.add_space(4.0);
            let all_ok = br.passed_count == br.total_count;
            let hdr_col = if all_ok { ACCENT_GREEN } else { ACCENT_AMBER };
            ui.label(
                egui::RichText::new(format!(
                    "Kết quả: {}/{} ĐẠT CHUẨN ({:.0} ms)",
                    br.passed_count, br.total_count, br.elapsed_ms
                ))
                .strong()
                .size(11.0)
                .color(hdr_col),
            );
            ui.add_space(3.0);
            for row in &br.rows {
                ui.separator();
                let tag = if row.passed { "[PASS]" } else { "[FAIL]" };
                let col = if row.passed { ACCENT_GREEN } else { egui::Color32::from_rgb(248, 96, 96) };
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new(tag).monospace().strong().size(9.8).color(col));
                    ui.label(egui::RichText::new(&row.name).size(10.5).strong().color(TEXT_PRIMARY));
                });
                ui.monospace(format!(
                    "Sim: {:.3} {} | Giải tích: {:.3} {} | Lệch: {:.2}%",
                    row.sim_value, row.unit, row.analytical_value, row.unit, row.error_pct
                ));
                ui.label(
                    egui::RichText::new(format!("{} · {}", row.domain, row.formula))
                        .size(9.2)
                        .color(TEXT_MUTED),
                );
            }
        }
    });

    ui.add_space(6.0);

    // 3. QUẢN LÝ BỘ ĐỆM TUA THỜI GIAN (REPLAY TIMELINE)
    section_card().show(ui, |ui| {
        ui.strong("3. Tua Thời Gian & Chuyển Động Chậm (Replay)");
        ui.add_space(3.0);
        ui.checkbox(&mut sim.replay.enabled, "Tự động ghi bộ đệm Replay (40 Hz)");
        ui.checkbox(&mut sim.show_replay_bar, "Hiện thanh Tua ở đáy màn hình");
        ui.monospace(format!(
            "Đã lưu: {} / {} frame ({:.2}s)",
            sim.replay.frames.len(),
            sim.replay.max_frames,
            sim.replay.duration_s()
        ));
        if let Some(f) = sim.replay.current_frame() {
            ui.monospace(format!(
                "Frame hiện tại t={:.2}s | Duck y={:.2}m | FEM σ={:.1}MPa",
                f.time_s, f.duck_alt_m, f.fem_vm_mpa
            ));
        }
        if ui.small_button("Xóa bộ đệm Replay").clicked() {
            sim.replay.clear();
        }
    });
}
