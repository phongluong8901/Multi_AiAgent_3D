mod physics;
mod ui;

use bevy::prelude::*;
use bevy_egui::EguiPlugin;

use crate::ui::camera::orbit_camera_system;
use crate::ui::controls::ui_controls;
use crate::ui::scene::{setup_scene, step_and_sync_physics};
use crate::ui::state::SimState;

fn main() {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "Multi-Physics 3D Core".into(),
                resolution: (1280.0, 720.0).into(),
                ..default()
            }),
            ..default()
        }))
        .add_plugins(EguiPlugin)
        .insert_non_send_resource(SimState::new())
        .add_systems(Startup, setup_scene)
        .add_systems(
            Update,
            (ui_controls, step_and_sync_physics, orbit_camera_system),
        )
        .run();
}
