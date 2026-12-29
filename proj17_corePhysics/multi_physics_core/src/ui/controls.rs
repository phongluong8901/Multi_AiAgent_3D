use crate::ui::app::PhysicsApp;
use eframe::egui;

pub fn show_controls(ctx: &egui::Context, app: &mut PhysicsApp) {
    egui::SidePanel::left("control_panel")
        .min_width(270.0)
        .show(ctx, |ui| {
            ui.heading("Cau hinh Vat ly");
            ui.separator();

            ui.horizontal(|ui| {
                if ui
                    .button(if app.is_running {
                        "Tam dung"
                    } else {
                        "Chay"
                    })
                    .clicked()
                {
                    app.is_running = !app.is_running;
                }
                if ui.button("Nem lai (Reset)").clicked() {
                    app.reset_simulation();
                    app.is_running = true;
                }
            });

            ui.add_space(10.0);
            ui.strong("Moi truong");
            ui.checkbox(&mut app.is_vacuum, "Che do Chan khong (rho = 0)");
            ui.add(egui::Slider::new(&mut app.gravity_y, -20.0..=-1.0).text("Trong luc Y"));

            ui.add_enabled_ui(!app.is_vacuum, |ui| {
                ui.add(egui::Slider::new(&mut app.air_density, 0.1..=5.0).text("Mat do khi"));
                ui.add(egui::Slider::new(&mut app.wind_x, -20.0..=20.0).text("Gio X (m/s)"));
            });

            ui.add_space(10.0);
            ui.strong("Thong so Nem");
            ui.add(egui::Slider::new(&mut app.start_height, 1.0..=10.0).text("Do cao tha (m)"));
            ui.add(egui::Slider::new(&mut app.throw_x, 0.0..=15.0).text("Luc nem ngang"));
            ui.add(egui::Slider::new(&mut app.throw_y, -5.0..=10.0).text("Luc nem len"));

            ui.add_space(10.0);
            ui.strong("Vat lieu Bong Thuy Tinh");
            ui.add(egui::Slider::new(&mut app.glass_restitution, 0.0..=1.0).text("Do nay"));
            ui.add(egui::Slider::new(&mut app.glass_friction, 0.0..=1.0).text("Ma sat"));
            ui.add(
                egui::Slider::new(&mut app.glass_fracture_force, 20.0..=1000.0)
                    .text("Nguong vo (N)"),
            );

            ui.add_space(15.0);
            ui.separator();
            ui.strong("Thong so thoi gian thuc");
            ui.label(format!("Thoi gian: {:.2} s", app.world.time));

            let m1 = &app.world.meta[&app.rubber_handle];
            let p1 = app.world.bodies[app.rubber_handle].translation();
            ui.colored_label(
                egui::Color32::from_rgb(70, 200, 120),
                format!(
                    "Cao su: x={:.2}m, y={:.2}m | Max F={:.0}N",
                    p1.x, p1.y, m1.max_impact_force
                ),
            );

            let m2 = &app.world.meta[&app.glass_handle];
            let p2 = app.world.bodies[app.glass_handle].translation();
            let status = if m2.is_broken { " [DA VO]" } else { "" };
            ui.colored_label(
                egui::Color32::from_rgb(90, 180, 255),
                format!(
                    "Thuy tinh: x={:.2}m, y={:.2}m | Max F={:.0}N{}",
                    p2.x, p2.y, m2.max_impact_force, status
                ),
            );
        });
}
