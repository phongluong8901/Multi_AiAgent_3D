mod physics;
mod ui;

use bevy::prelude::*;
use bevy_egui::EguiPlugin;

use crate::ui::camera::orbit_camera_system;
use crate::ui::controls::{draw_force_labels_system, ui_controls};
use crate::ui::scene::{
    draw_gizmos_system, setup_scene, step_and_sync_physics, sync_custom_aircraft_visuals_system,
    sync_drone_visuals_system, sync_duck_accessories_visuals_system,
    sync_duck_parachute_visuals_system, sync_duck_visuals_system,
    sync_ground_surface_visuals_system, sync_room_heatmap_and_probes_system,
    sync_room_hvac_visuals_system, sync_thermo_visuals_system, update_fx_particles_system,
};
use crate::ui::state::{ExperimentPreset, SimState};

fn parse_preset_arg(val: &str) -> Option<ExperimentPreset> {
    match val.trim().to_ascii_lowercase().as_str() {
        "empty" | "sandbox" => Some(ExperimentPreset::EmptySandbox),
        "projectile" | "wind" => Some(ExperimentPreset::ProjectileWind),
        "vacuum" | "galileo" => Some(ExperimentPreset::VacuumGalileo),
        "glass" | "fracture" => Some(ExperimentPreset::HertzGlassFracture),
        "magnus" => Some(ExperimentPreset::MagnusCurve),
        "soft" | "xpbd" => Some(ExperimentPreset::XpbdSoftBodyLab),
        "water" | "sph" | "sph-water" => Some(ExperimentPreset::SphWaterPool),
        "wheel" | "pacejka" => Some(ExperimentPreset::PacejkaWheelLab),
        "rocket" | "rocket-hopper" => Some(ExperimentPreset::RocketHopper),
        "drone" | "quadcopter" => Some(ExperimentPreset::QuadcopterWindLab),
        "duck" | "microduck" | "microduck-jetpack" | "jetpack" => {
            Some(ExperimentPreset::MicroDuckJetpack)
        }
        "bamboo" | "microduck-bamboo" => Some(ExperimentPreset::MicroDuckBambooCopter),
        "wings" | "microduck-wings" => Some(ExperimentPreset::MicroDuckWingsGlider),
        "room" | "room-cfd" | "hvac" => Some(ExperimentPreset::RoomFansCfd),
        "thermo" | "delaval" | "thermo-pressure" => Some(ExperimentPreset::ThermoPressureLab),
        "fem" | "structure" | "beam" | "truss" => Some(ExperimentPreset::FemStructureLab),
        "full" | "all" => Some(ExperimentPreset::FullSandbox),
        _ => None,
    }
}

fn build_initial_sim_state() -> (SimState, String) {
    let mut sim_state = SimState::new();
    let args: Vec<String> = std::env::args().collect();
    let mut preset_opt: Option<ExperimentPreset> = None;
    let mut desktop_sync_path: Option<String> = None;
    let mut auto_start = false;

    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--preset" => {
                if let Some(val) = args.get(i + 1) {
                    preset_opt = parse_preset_arg(val);
                    i += 1;
                }
            }
            "--desktop-sync" | "--config" => {
                if let Some(val) = args.get(i + 1) {
                    desktop_sync_path = Some(val.clone());
                    i += 1;
                }
            }
            "--autostart" => {
                auto_start = true;
            }
            other if other.starts_with("--preset=") => {
                preset_opt = parse_preset_arg(&other["--preset=".len()..]);
            }
            other if other.starts_with("--desktop-sync=") => {
                desktop_sync_path = Some(other["--desktop-sync=".len()..].to_string());
            }
            other if other.starts_with("--config=") => {
                desktop_sync_path = Some(other["--config=".len()..].to_string());
            }
            _ => {}
        }
        i += 1;
    }

    let title = if let Some(preset) = preset_opt {
        sim_state.apply_experiment(preset);
        if auto_start {
            sim_state.is_running = true;
        }
        format!("Multi-Physics 3D Studio - {}", preset.title())
    } else {
        if auto_start {
            sim_state.is_running = true;
        }
        "Multi-Physics 3D Studio".to_string()
    };

    if let Some(sync_path) = desktop_sync_path {
        sim_state.apply_desktop_inbound_sync(std::path::Path::new(&sync_path));
        if auto_start {
            sim_state.is_running = true;
        }
    }

    (sim_state, title)
}

fn main() {
    let (sim_state, window_title) = build_initial_sim_state();

    App::new()
        .insert_resource(Msaa::Off)
        .insert_resource(bevy::pbr::DirectionalLightShadowMap { size: 1024 })
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        title: window_title,
                        resolution: (1440.0, 860.0).into(),
                        present_mode: bevy::window::PresentMode::Fifo,
                        ..default()
                    }),
                    ..default()
                })
                .set(bevy::render::RenderPlugin {
                    render_creation: bevy::render::settings::RenderCreation::Automatic(
                        bevy::render::settings::WgpuSettings {
                            backends: Some(bevy::render::settings::Backends::all()),
                            ..default()
                        },
                    ),
                    ..default()
                }),
        )
        .add_plugins(EguiPlugin)
        .insert_non_send_resource(sim_state)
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
                sync_custom_aircraft_visuals_system,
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
