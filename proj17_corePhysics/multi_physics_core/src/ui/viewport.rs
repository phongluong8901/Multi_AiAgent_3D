use crate::ui::app::PhysicsApp;
use eframe::egui;

pub fn show_viewport(ctx: &egui::Context, app: &PhysicsApp) {
    egui::CentralPanel::default().show(ctx, |ui| {
        let (response, painter) = ui.allocate_painter(ui.available_size(), egui::Sense::hover());
        let rect = response.rect;

        painter.rect_filled(rect, 0.0, egui::Color32::from_rgb(20, 22, 26));

        let scale = 50.0; // 1 mét = 50 pixel
        let origin = egui::pos2(rect.left() + 80.0, rect.bottom() - 60.0);
        let to_screen = |x: f32, y: f32| egui::pos2(origin.x + x * scale, origin.y - y * scale);

        // Vẽ lưới tọa độ
        let grid_stroke = egui::Stroke::new(1.0, egui::Color32::from_rgb(35, 38, 45));
        for m in 0..20 {
            let x = origin.x + m as f32 * scale;
            painter.line_segment(
                [egui::pos2(x, rect.top()), egui::pos2(x, origin.y)],
                grid_stroke,
            );
        }
        for m in 0..12 {
            let y = origin.y - m as f32 * scale;
            painter.line_segment(
                [egui::pos2(rect.left(), y), egui::pos2(rect.right(), y)],
                grid_stroke,
            );
        }

        // Vẽ mặt đất
        painter.line_segment(
            [
                egui::pos2(rect.left(), origin.y),
                egui::pos2(rect.right(), origin.y),
            ],
            egui::Stroke::new(2.0, egui::Color32::from_rgb(160, 165, 175)),
        );

        // Quỹ đạo cao su
        if app.rubber_trail.len() > 1 {
            let pts: Vec<egui::Pos2> = app
                .rubber_trail
                .iter()
                .map(|p| to_screen(p.x, p.y))
                .collect();
            painter.add(egui::Shape::line(
                pts,
                egui::Stroke::new(
                    1.5,
                    egui::Color32::from_rgba_unmultiplied(70, 200, 120, 140),
                ),
            ));
        }

        // Quỹ đạo thủy tinh
        if app.glass_trail.len() > 1 {
            let pts: Vec<egui::Pos2> = app
                .glass_trail
                .iter()
                .map(|p| to_screen(p.x, p.y))
                .collect();
            painter.add(egui::Shape::line(
                pts,
                egui::Stroke::new(
                    1.5,
                    egui::Color32::from_rgba_unmultiplied(90, 180, 255, 140),
                ),
            ));
        }

        // Vẽ bóng cao su
        let p1 = app.world.bodies[app.rubber_handle].translation();
        let r1 = app.world.meta[&app.rubber_handle].radius * scale;
        painter.circle_filled(
            to_screen(p1.x, p1.y),
            r1.max(8.0),
            egui::Color32::from_rgb(70, 200, 120),
        );

        // Vẽ bóng thủy tinh
        let p2 = app.world.bodies[app.glass_handle].translation();
        let m2 = &app.world.meta[&app.glass_handle];
        let r2 = m2.radius * scale;
        let pos2_screen = to_screen(p2.x, p2.y);

        if m2.is_broken {
            painter.circle_stroke(
                pos2_screen,
                r2.max(8.0) + 4.0,
                egui::Stroke::new(2.0, egui::Color32::from_rgb(240, 70, 70)),
            );
            painter.text(
                pos2_screen + egui::vec2(0.0, -22.0),
                egui::Align2::CENTER_CENTER,
                "VO!",
                egui::FontId::proportional(14.0),
                egui::Color32::from_rgb(240, 70, 70),
            );
        } else {
            painter.circle_filled(
                pos2_screen,
                r2.max(8.0),
                egui::Color32::from_rgb(90, 180, 255),
            );
        }
    });
}
