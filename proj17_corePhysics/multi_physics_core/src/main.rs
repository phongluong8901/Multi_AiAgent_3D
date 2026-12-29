mod physics;
mod ui;

use crate::ui::app::PhysicsApp;
use eframe::egui;

fn main() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1100.0, 680.0])
            .with_title("Multi-Physics Core Simulator"),
        ..Default::default()
    };

    eframe::run_native(
        "Multi-Physics Core Simulator",
        options,
        Box::new(|_cc| Ok(Box::new(PhysicsApp::new()))),
    )
}
