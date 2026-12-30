mod physics;
mod ui;

use bevy::prelude::*;
use bevy_egui::EguiPlugin;

use crate::ui::camera::orbit_camera_system;
use crate::ui::controls::{draw_force_labels_system, ui_controls};
use crate::ui::scene::{
    draw_gizmos_system, setup_scene, step_and_sync_physics, sync_drone_visuals_system,
    sync_duck_accessories_visuals_system, sync_duck_parachute_visuals_system,
    sync_duck_visuals_system, sync_ground_surface_visuals_system,
    sync_room_heatmap_and_probes_system, sync_room_hvac_visuals_system,
    sync_thermo_visuals_system, update_fx_particles_system,
};
use crate::ui::state::SimState;

fn main() {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "Multi-Physics 3D Studio".into(),
                resolution: (1440.0, 860.0).into(),
                ..default()
            }),
            ..default()
        }))
        .add_plugins(EguiPlugin)
        .insert_non_send_resource(SimState::new())
        .add_systems(Startup, setup_scene)
        .add_systems(
            Update,
            (
                ui_controls,
                step_and_sync_physics,
                sync_ground_surface_visuals_system,
                sync_drone_visuals_system,
                sync_duck_visuals_system,
                sync_duck_accessories_visuals_system,
                sync_duck_parachute_visuals_system,
                sync_room_hvac_visuals_system,
                sync_room_heatmap_and_probes_system,
                sync_thermo_visuals_system,
                update_fx_particles_system,
                draw_gizmos_system,
                orbit_camera_system,
                draw_force_labels_system,
            )
                .chain(),
        )
        .run();
}
