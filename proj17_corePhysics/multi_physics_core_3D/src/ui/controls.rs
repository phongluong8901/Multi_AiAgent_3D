use bevy::prelude::*;
use bevy_egui::{egui, EguiContexts};

use crate::ui::state::SimState;

pub fn ui_controls(mut contexts: EguiContexts, mut sim: NonSendMut<SimState>) {
    egui::SidePanel::left("control_panel")
        .min_width(260.0)
        .show(contexts.ctx_mut(), |ui| {
            ui.heading("Multi-Physics 3D");
            ui.label("Chuot phai: Xoay | Cuon: Zoom");
            ui.separator();

            ui.horizontal(|ui| {
                if ui
                    .button(if sim.is_running { "Tam dung" } else { "Chay" })
                    .clicked()
                {
                    sim.is_running = !sim.is_running;
                }
                if ui.button("Nem lai (Reset)").clicked() {
                    sim.reset();
                    sim.is_running = true;
                }
            });

            ui.add_space(10.0);
            ui.strong("Moi truong");
            ui.checkbox(&mut sim.is_vacuum, "Che do Chan khong (rho = 0)");
            ui.add(egui::Slider::new(&mut sim.gravity_y, -20.0..=-1.0).text("Trong luc Y"));

            ui.add_enabled_ui(!sim.is_vacuum, |ui| {
                ui.add(egui::Slider::new(&mut sim.air_density, 0.1..=5.0).text("Mat do khi"));
                ui.add(egui::Slider::new(&mut sim.wind_x, -20.0..=20.0).text("Gio X (m/s)"));
                ui.add(egui::Slider::new(&mut sim.wind_z, -20.0..=20.0).text("Gio Z (m/s)"));
            });

            ui.add_space(10.0);
            ui.strong("Thong so Nem");
            ui.add(egui::Slider::new(&mut sim.start_height, 1.0..=10.0).text("Do cao tha (m)"));
            ui.add(egui::Slider::new(&mut sim.throw_x, 0.0..=15.0).text("Luc nem X"));
            ui.add(egui::Slider::new(&mut sim.throw_y, -5.0..=10.0).text("Luc nem Y"));

            ui.add_space(10.0);
            ui.strong("Bong Thuy Tinh");
            ui.add(egui::Slider::new(&mut sim.glass_restitution, 0.0..=1.0).text("Do nay"));
            ui.add(egui::Slider::new(&mut sim.glass_friction, 0.0..=1.0).text("Ma sat"));
            ui.add(
                egui::Slider::new(&mut sim.glass_fracture_force, 20.0..=1000.0)
                    .text("Nguong vo (N)"),
            );

            ui.add_space(12.0);
            ui.separator();
            ui.label(format!("Thoi gian: {:.2} s", sim.world.time));

            if let Some(m1) = sim.world.meta.get(&sim.rubber_handle) {
                ui.colored_label(
                    egui::Color32::from_rgb(70, 200, 120),
                    format!("Cao su | Max F: {:.0} N", m1.max_impact_force),
                );
            }
            if let Some(m2) = sim.world.meta.get(&sim.glass_handle) {
                let status = if m2.is_broken { " [DA VO]" } else { "" };
                ui.colored_label(
                    egui::Color32::from_rgb(90, 180, 255),
                    format!("Thuy tinh | Max F: {:.0} N{}", m2.max_impact_force, status),
                );
            }
        });
}
