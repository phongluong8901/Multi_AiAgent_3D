use bevy::input::mouse::{MouseMotion, MouseWheel};
use bevy::prelude::*;
use bevy::window::PrimaryWindow;
use bevy_egui::EguiContexts;
use rapier3d::prelude::{RigidBodyHandle, Vector};

use crate::ui::state::{CameraPreset, GizmoAxis, MouseTool, SelectedObject, SimState, BALL_RADIUS};

pub const GIZMO_AXIS_LEN: f32 = 1.05;

#[derive(Component)]
pub struct OrbitCamera {
    pub focus: Vec3,
    pub distance: f32,
    pub yaw: f32,
    pub pitch: f32,
}

impl Default for OrbitCamera {
    fn default() -> Self {
        Self::from_preset(CameraPreset::DefaultOverview)
    }
}

impl OrbitCamera {
    pub fn from_preset(preset: CameraPreset) -> Self {
        match preset {
            CameraPreset::DefaultOverview => Self {
                focus: Vec3::new(3.2, 1.9, 0.0),
                distance: 13.0,
                yaw: 0.0,
                pitch: 0.25,
            },
            CameraPreset::Side2D => Self {
                focus: Vec3::new(3.5, 2.2, 0.0),
                distance: 13.5,
                yaw: 0.0,
                pitch: 0.05,
            },
            CameraPreset::TopDown => Self {
                focus: Vec3::new(3.5, 0.2, 0.0),
                distance: 15.0,
                yaw: 0.0,
                pitch: 1.42,
            },
            CameraPreset::WaterPoolClose => Self {
                focus: Vec3::new(4.7, 1.0, 0.0),
                distance: 7.5,
                yaw: 0.35,
                pitch: 0.42,
            },
            CameraPreset::WheelTrack => Self {
                focus: Vec3::new(1.2, 0.7, -1.15),
                distance: 8.5,
                yaw: 0.12,
                pitch: 0.22,
            },
            CameraPreset::MicroDuckClose => Self {
                focus: Vec3::new(0.0, 0.45, 0.0),
                distance: 1.65,
                yaw: -0.58,
                pitch: 0.24,
            },
            CameraPreset::RoomHvacOverview => Self {
                focus: Vec3::new(2.4, 1.45, 0.0),
                distance: 9.2,
                yaw: 0.55,
                pitch: 0.46,
            },
            CameraPreset::ThermoLabClose => Self {
                focus: Vec3::new(0.8, 2.0, 0.0),
                distance: 5.4,
                yaw: 0.28,
                pitch: 0.16,
            },
            CameraPreset::FemLabClose => Self {
                focus: Vec3::new(0.0, 1.35, 0.0),
                distance: 6.2,
                yaw: 0.08,
                pitch: 0.14,
            },
        }
    }
}

/// Tinh tham so `s` tren truc (axis_origin + s * axis_dir) gan tia chuot (ray_origin + t * ray_dir) nhat,
/// va khoang cach ngan nhat giua 2 duong thang.
fn closest_point_on_axis_to_ray(
    ray_origin: Vec3,
    ray_dir: Vec3,
    axis_origin: Vec3,
    axis_dir: Vec3,
) -> (f32, f32) {
    let w0 = ray_origin - axis_origin;
    let a = ray_dir.dot(ray_dir);
    let b = ray_dir.dot(axis_dir);
    let c = axis_dir.dot(axis_dir);
    let d = ray_dir.dot(w0);
    let e = axis_dir.dot(w0);
    let denom = a * c - b * b;
    if denom.abs() < 1e-6 {
        return (0.0, f32::INFINITY);
    }
    let t = (b * e - c * d) / denom;
    let s = (a * e - b * d) / denom;
    if t < 0.1 {
        return (s, f32::INFINITY);
    }
    let p_ray = ray_origin + ray_dir * t;
    let p_axis = axis_origin + axis_dir * s;
    (s, p_ray.distance(p_axis))
}

fn axis_vec(axis: GizmoAxis) -> Vec3 {
    match axis {
        GizmoAxis::X => Vec3::X,
        GizmoAxis::Y => Vec3::Y,
        GizmoAxis::Z => Vec3::Z,
    }
}

/// Kiem tra tia chuot co tro trung 1 trong 3 mui ten Gizmo X/Y/Z khong
fn pick_gizmo_axis(
    gizmo_origin: Vec3,
    ray_origin: Vec3,
    ray_dir: Vec3,
) -> Option<(GizmoAxis, f32)> {
    let mut best: Option<(GizmoAxis, f32, f32)> = None;
    let hit_threshold = 0.16;

    for axis in [GizmoAxis::X, GizmoAxis::Y, GizmoAxis::Z] {
        let dir = axis_vec(axis);
        let (s, dist) = closest_point_on_axis_to_ray(ray_origin, ray_dir, gizmo_origin, dir);
        if s >= 0.08 && s <= GIZMO_AXIS_LEN + 0.16 && dist <= hit_threshold {
            if best.map_or(true, |(_, _, d)| dist < d) {
                best = Some((axis, s, dist));
            }
        }
    }

    best.map(|(a, s, _)| (a, s))
}

/// Chon bat ky doi tuong 3D nao (Bong, XPBD, Banh xe, Ten lua, Khoi Sandbox) theo tia chuot
fn pick_selectable_object(sim: &SimState, origin: Vec3, dir: Vec3) -> Option<SelectedObject> {
    let mut best: Option<(SelectedObject, f32)> = None;

    let mut test_sphere = |obj: SelectedObject, center: Vec3, radius: f32| {
        let oc = center - origin;
        let proj = oc.dot(dir);
        if proj <= 0.15 {
            return;
        }
        let closest = origin + dir * proj;
        if closest.distance(center) <= radius {
            if best.map_or(true, |(_, d)| proj < d) {
                best = Some((obj, proj));
            }
        }
    };

    for sb in &sim.world.sandbox_bodies {
        if let Some(rb) = sim.world.bodies.get(sb.handle) {
            let t = rb.translation();
            test_sphere(
                SelectedObject::SandboxBlock(sb.handle),
                Vec3::new(t.x, t.y, t.z),
                sb.size * 0.72 + 0.06,
            );
        }
    }

    if sim.enable_rubber {
        if let Some(rb) = sim.world.bodies.get(sim.rubber_handle) {
            let t = rb.translation();
            test_sphere(
                SelectedObject::RubberBall,
                Vec3::new(t.x, t.y, t.z),
                BALL_RADIUS + 0.14,
            );
        }
    }

    if sim.enable_glass {
        let broken = sim
            .world
            .meta
            .get(&sim.glass_handle)
            .map(|m| m.is_broken)
            .unwrap_or(false);
        if !broken {
            if let Some(rb) = sim.world.bodies.get(sim.glass_handle) {
                let t = rb.translation();
                test_sphere(
                    SelectedObject::GlassBall,
                    Vec3::new(t.x, t.y, t.z),
                    BALL_RADIUS + 0.14,
                );
            }
        }
    }

    if sim.enable_soft_body && sim.world.soft_body.enabled {
        let c = sim.world.soft_body.center();
        test_sphere(
            SelectedObject::SoftBody,
            Vec3::new(c.x, c.y, c.z),
            BALL_RADIUS * 1.4 + 0.14,
        );
    }

    if sim.enable_wheel && sim.world.wheel.enabled {
        let p = sim.world.wheel.pos;
        test_sphere(
            SelectedObject::Wheel,
            Vec3::new(p.x, p.y, p.z),
            sim.world.wheel.radius + 0.12,
        );
    }

    if sim.enable_rocket && sim.world.rocket.enabled {
        if let Some(rh) = sim.world.rocket.handle {
            if let Some(rb) = sim.world.bodies.get(rh) {
                let t = rb.translation();
                test_sphere(SelectedObject::Rocket, Vec3::new(t.x, t.y, t.z), 0.56);
            }
        }
    }

    if sim.enable_drone && sim.world.drone.enabled {
        if let Some(dh) = sim.world.drone.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let t = rb.translation();
                test_sphere(SelectedObject::Drone, Vec3::new(t.x, t.y, t.z), 0.48);
            }
        }
    }

    if sim.enable_duck && sim.world.duck.enabled {
        if let Some(dh) = sim.world.duck.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let t = rb.translation();
                let r = (0.18 * sim.world.duck.cfg.scale).max(0.14);
                test_sphere(SelectedObject::MicroDuck, Vec3::new(t.x, t.y, t.z), r);
            }
        }
    }

    best.map(|(obj, _)| obj)
}

/// Tim vat the dong gan nhat bi tia chuot cat qua (dung cho che do Cam & Nem kieu Gazebo)
fn pick_body_along_ray(sim: &SimState, origin: Vec3, dir: Vec3) -> Option<(RigidBodyHandle, f32)> {
    let mut best: Option<(RigidBodyHandle, f32)> = None;

    let mut test_candidate = |handle: RigidBodyHandle, grab_radius: f32| {
        let Some(rb) = sim.world.bodies.get(handle) else {
            return;
        };
        if !rb.is_enabled() || !rb.is_dynamic() {
            return;
        }
        let t = rb.translation();
        let center = Vec3::new(t.x, t.y, t.z);
        let oc = center - origin;
        let proj = oc.dot(dir);
        if proj <= 0.15 {
            return;
        }
        let closest = origin + dir * proj;
        if closest.distance(center) <= grab_radius {
            if best.map_or(true, |(_, d)| proj < d) {
                best = Some((handle, proj));
            }
        }
    };

    for sb in &sim.world.sandbox_bodies {
        if !sb.is_static {
            test_candidate(sb.handle, sb.size * 0.72 + 0.08);
        }
    }
    if sim.enable_rubber {
        test_candidate(sim.rubber_handle, BALL_RADIUS + 0.14);
    }
    if sim.enable_glass {
        test_candidate(sim.glass_handle, BALL_RADIUS + 0.14);
    }
    if sim.enable_rocket {
        if let Some(rh) = sim.world.rocket.handle {
            test_candidate(rh, 0.52);
        }
    }
    if sim.enable_drone {
        if let Some(dh) = sim.world.drone.handle {
            test_candidate(dh, 0.45);
        }
    }
    if sim.enable_duck {
        if let Some(dh) = sim.world.duck.handle {
            test_candidate(dh, (0.18 * sim.world.duck.cfg.scale).max(0.14));
        }
    }

    best
}

pub fn orbit_camera_system(
    mut contexts: EguiContexts,
    mut sim: NonSendMut<SimState>,
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut motion_evr: EventReader<MouseMotion>,
    mut scroll_evr: EventReader<MouseWheel>,
    window_query: Query<&Window, With<PrimaryWindow>>,
    mut cam_query: Query<(&mut OrbitCamera, &mut Transform, &Camera, &GlobalTransform)>,
) {
    let Ok((mut orbit, mut transform, camera, cam_global_tf)) = cam_query.get_single_mut() else {
        return;
    };

    let Some(egui_ctx) = contexts.try_ctx_mut() else {
        return;
    };

    // Dong bo place_mode_active voi mouse_tool
    sim.place_mode_active = sim.mouse_tool == MouseTool::PlaceBlock;

    // Phim tat thao tac nhanh
    if !egui_ctx.wants_keyboard_input() {
        if keys.just_pressed(KeyCode::Space) {
            sim.is_running = !sim.is_running;
        }
        if keys.just_pressed(KeyCode::KeyR) {
            sim.reset();
            sim.is_running = true;
        }
        if keys.just_pressed(KeyCode::Digit0) {
            sim.is_running = false;
            sim.reset();
        }
        if keys.just_pressed(KeyCode::Digit1) {
            if sim.active_section.is_some() {
                sim.active_section = None;
            } else {
                sim.active_section = Some(crate::ui::state::WorkspaceSection::Objects);
            }
        }
        if keys.just_pressed(KeyCode::Digit2) {
            sim.right_panel_open = !sim.right_panel_open;
        }
        if keys.just_pressed(KeyCode::KeyF) {
            sim.camera_preset_request = Some(CameraPreset::DefaultOverview);
        }
        if keys.just_pressed(KeyCode::KeyP) && sim.enable_duck && sim.duck_cfg.parachute_enabled {
            sim.world.duck.parachute_deployed = !sim.world.duck.parachute_deployed;
        }
        if keys.just_pressed(KeyCode::Escape) {
            sim.mouse_tool = MouseTool::SelectGizmo;
            sim.place_mode_active = false;
            sim.ghost_place_pos = None;
            sim.grabbed_body = None;
            sim.grab_target_pos = None;
            sim.active_gizmo_axis = None;
            sim.selected_object = SelectedObject::None;
        }

        // Dieu khien MicroDuck 14 khop + 4 ten lua:
        // - Khi o che do Bay ten lua: WASD bay ngang, U/J len/xuong do cao, Q/E xoay Yaw
        // - Khi o che do Mat dat: W/S di bo tien/lui, A/D/Q/E re, giu U de cat canh treo PID!
        if sim.enable_duck
            && ((!sim.enable_drone && !sim.enable_rocket)
                || sim.selected_object == SelectedObject::MicroDuck)
        {
            use crate::physics::robotics::duck_rocket::DuckControlMode;
            let dt = time.delta_seconds().min(0.05);
            let fwd = keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp);
            let back = keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown);
            let right = keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight);
            let left = keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft);
            let up = keys.pressed(KeyCode::KeyU) || keys.pressed(KeyCode::PageUp);
            let dn = keys.pressed(KeyCode::KeyJ) || keys.pressed(KeyCode::PageDown);
            let yaw_l = keys.pressed(KeyCode::KeyQ);
            let yaw_r = keys.pressed(KeyCode::KeyE);

            let key_fwd = match (fwd, back) {
                (true, false) => 1.0,
                (false, true) => -1.0,
                _ => 0.0,
            };
            let trim_p = if sim.uses_custom_aircraft_mesh() { sim.flight_pitch_trim } else { 0.0 };
            let trim_r = if sim.uses_custom_aircraft_mesh() { sim.flight_roll_trim } else { 0.0 };
            let trim_y = if sim.uses_custom_aircraft_mesh() { sim.flight_yaw_trim } else { 0.0 };
            sim.world.duck.cmd_forward = (key_fwd + sim.duck_ui_cmd_fwd + trim_p).clamp(-1.0, 1.0);

            if matches!(
                sim.duck_mode,
                DuckControlMode::JetpackFlight
                    | DuckControlMode::BambooCopterFlight
                    | DuckControlMode::WingFlapFlight
                    | DuckControlMode::ParachuteGlide
            ) || sim.world.duck.parachute_deploy_frac > 0.12
            {
                let key_right = match (right, left) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                };
                let key_turn = match (yaw_l, yaw_r) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                };
                let key_alt = match (up, dn) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                };

                sim.world.duck.cmd_right = (key_right + sim.duck_ui_cmd_right + trim_r).clamp(-1.0, 1.0);
                sim.world.duck.cmd_turn = (key_turn + sim.duck_ui_cmd_turn + trim_y).clamp(-1.0, 1.0);
                let eff_alt = (key_alt + sim.duck_ui_cmd_alt).clamp(-1.0, 1.0);
                if sim.uses_custom_aircraft_mesh()
                    && sim.flying_vehicle == crate::ui::state::FlyingVehicleKind::FixedWingUav
                    && sim.duck_cfg.back_enabled
                {
                    sim.duck_manual_back = (sim.flight_throttle_trim + eff_alt * 0.35).clamp(0.0, 1.0);
                    sim.world.duck.manual_back_throttle = sim.duck_manual_back;
                }

                let in_parachute = sim.duck_mode == DuckControlMode::ParachuteGlide
                    || sim.world.duck.parachute_deploy_frac > 0.12;
                if !in_parachute {
                    if sim.world.duck.cmd_turn.abs() > 0.05 {
                        sim.duck_cfg.target_yaw_deg =
                            (sim.duck_cfg.target_yaw_deg + sim.world.duck.cmd_turn * 75.0 * dt)
                                .rem_euclid(360.0);
                        if sim.duck_cfg.target_yaw_deg > 180.0 {
                            sim.duck_cfg.target_yaw_deg -= 360.0;
                        }
                    }
                    if sim.duck_cfg.enable_altitude_hold {
                        if eff_alt.abs() > 0.05 {
                            sim.duck_cfg.target_y_m =
                                (sim.duck_cfg.target_y_m + eff_alt * 1.5 * dt).clamp(0.14, 12.0);
                        }
                        sim.world.duck.cmd_alt = 0.0;
                    } else {
                        sim.world.duck.cmd_alt = eff_alt;
                    }
                    if sim.world.duck.cmd_forward.abs() > 0.05
                        || sim.world.duck.cmd_right.abs() > 0.05
                    {
                        let xz = sim
                            .world
                            .duck
                            .handle
                            .and_then(|dh| sim.world.bodies.get(dh))
                            .map(|rb| (rb.translation().x, rb.translation().z));
                        if let Some((dx, dz)) = xz {
                            sim.duck_cfg.target_x_m = dx;
                            sim.duck_cfg.target_z_m = dz;
                        }
                    }
                } else {
                    // Khi dang nhay du: chi giu lai lenh dieu khien khop chan (WASD / Q-E)
                    sim.world.duck.cmd_alt = 0.0;
                }
            } else {
                sim.world.duck.cmd_right = 0.0;
                sim.world.duck.cmd_alt = 0.0;
                let key_turn = match (left || yaw_l, right || yaw_r) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                };
                sim.world.duck.cmd_turn = (key_turn + sim.duck_ui_cmd_turn).clamp(-1.0, 1.0);
                if sim.duck_mode == DuckControlMode::OnnxWalk {
                    sim.onnx_walk_input(key_fwd, key_turn);
                }
                let eff_alt = match (up, dn) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                } + sim.duck_ui_cmd_alt;
                // Nhan phim U khi dang dung tren san -> cat canh muot sang che do bay treo PID!
                if up && matches!(sim.duck_mode, DuckControlMode::BalanceStand | DuckControlMode::OnnxWalk) {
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
                    sim.duck_cfg.target_y_m = sim.duck_cfg.target_y_m.max(0.9);
                    sim.duck_cfg.enable_altitude_hold = true;
                    sim.duck_cfg.enable_position_hold = true;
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
                } else if eff_alt > 0.05 {
                    sim.duck_cfg.stand_crouch_rad =
                        (sim.duck_cfg.stand_crouch_rad - 0.55 * dt).clamp(0.0, 0.78);
                } else if eff_alt < -0.05 {
                    sim.duck_cfg.stand_crouch_rad =
                        (sim.duck_cfg.stand_crouch_rad + 0.55 * dt).clamp(0.0, 0.78);
                }
                if sim.world.duck.cmd_forward.abs() > 0.05 && sim.duck_mode == DuckControlMode::BalanceStand {
                    sim.duck_mode = DuckControlMode::BipedalWalk;
                }
            }
        } else {
            sim.world.duck.cmd_forward = 0.0;
            sim.world.duck.cmd_right = 0.0;
            sim.world.duck.cmd_turn = 0.0;
            sim.world.duck.cmd_alt = 0.0;
        }

        // Lai Drone 4 canh bang phim WASD / Mui ten (ngang), U/J (cao), Q/E (xoay yaw)
        if sim.enable_drone
            && ((!sim.enable_rocket && !sim.enable_duck)
                || sim.selected_object == SelectedObject::Drone)
        {
            let dt = time.delta_seconds().min(0.05);
            let fwd = keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp);
            let back = keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown);
            let right = keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight);
            let left = keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft);
            let alt_up = keys.pressed(KeyCode::KeyU) || keys.pressed(KeyCode::PageUp);
            let alt_dn = keys.pressed(KeyCode::KeyJ) || keys.pressed(KeyCode::PageDown);
            let yaw_l = keys.pressed(KeyCode::KeyQ);
            let yaw_r = keys.pressed(KeyCode::KeyE);

            sim.world.drone.key_pitch_input = match (fwd, back) {
                (true, false) => 1.0,
                (false, true) => -1.0,
                _ => 0.0,
            };
            sim.world.drone.key_roll_input = match (right, left) {
                (true, false) => 1.0,
                (false, true) => -1.0,
                _ => 0.0,
            };
            sim.world.drone.key_yaw_input = match (yaw_l, yaw_r) {
                (true, false) => 1.0,
                (false, true) => -1.0,
                _ => 0.0,
            };
            if sim.drone_alt_hold {
                if alt_up {
                    sim.drone_target_y = (sim.drone_target_y + 2.4 * dt).clamp(0.25, 10.0);
                }
                if alt_dn {
                    sim.drone_target_y = (sim.drone_target_y - 2.4 * dt).clamp(0.25, 10.0);
                }
                sim.world.drone.key_alt_input = 0.0;
            } else {
                sim.world.drone.key_alt_input = match (alt_up, alt_dn) {
                    (true, false) => 1.0,
                    (false, true) => -1.0,
                    _ => 0.0,
                };
            }
            if sim.world.drone.key_pitch_input.abs() > 0.05 || sim.world.drone.key_roll_input.abs() > 0.05 {
                let d_xz = sim
                    .world
                    .drone
                    .handle
                    .and_then(|dh| sim.world.bodies.get(dh))
                    .map(|rb| (rb.translation().x, rb.translation().z));
                if let Some((dx, dz)) = d_xz {
                    sim.drone_target_x = dx;
                    sim.drone_target_z = dz;
                }
            }
        } else {
            sim.world.drone.key_pitch_input = 0.0;
            sim.world.drone.key_roll_input = 0.0;
            sim.world.drone.key_alt_input = 0.0;
            sim.world.drone.key_yaw_input = 0.0;
        }

        // Lai Khoi Ten lua bang phim WASD / Mui ten & Q/E
        if sim.enable_rocket
            && ((!sim.enable_drone && !sim.enable_duck)
                || sim.selected_object == SelectedObject::Rocket)
        {
            let dt = time.delta_seconds().min(0.05);
            let up = keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp);
            let down = keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown);
            let right = keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight);
            let left = keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft);
            let roll_l = keys.pressed(KeyCode::KeyQ);
            let roll_r = keys.pressed(KeyCode::KeyE);

            if sim.rocket_altitude_hold {
                if up {
                    sim.rocket_target_alt = (sim.rocket_target_alt + 2.8 * dt).clamp(0.5, 12.0);
                }
                if down {
                    sim.rocket_target_alt = (sim.rocket_target_alt - 2.8 * dt).clamp(0.5, 12.0);
                }
                sim.world.rocket.key_main_input = 0.0;
            } else {
                sim.world.rocket.key_main_input = if up { 1.0 } else { 0.0 };
            }

            if sim.rocket_position_hold_x {
                if right {
                    sim.rocket_target_x = (sim.rocket_target_x + 3.5 * dt).clamp(-8.0, 10.0);
                }
                if left {
                    sim.rocket_target_x = (sim.rocket_target_x - 3.5 * dt).clamp(-8.0, 10.0);
                }
                sim.world.rocket.key_side_input = 0.0;
            } else {
                sim.world.rocket.key_side_input = match (left, right) {
                    (true, false) => -1.0,
                    (false, true) => 1.0,
                    _ => 0.0,
                };
            }
            sim.world.rocket.key_roll_input = match (roll_l, roll_r) {
                (true, false) => -1.0,
                (false, true) => 1.0,
                _ => 0.0,
            };
        } else {
            sim.world.rocket.key_main_input = 0.0;
            sim.world.rocket.key_side_input = 0.0;
            sim.world.rocket.key_roll_input = 0.0;
        }
    } else {
        sim.world.rocket.key_main_input = 0.0;
        sim.world.rocket.key_side_input = 0.0;
        sim.world.rocket.key_roll_input = 0.0;
        sim.world.duck.cmd_forward = 0.0;
        sim.world.duck.cmd_right = 0.0;
        sim.world.duck.cmd_turn = 0.0;
        sim.world.duck.cmd_alt = 0.0;
    }

    if let Some(preset) = sim.camera_preset_request.take() {
        *orbit = OrbitCamera::from_preset(preset);
        if preset == CameraPreset::RoomHvacOverview && sim.world.room.enabled {
            let rm = &sim.world.room;
            let span = rm.length_x.max(rm.width_z).max(4.5);
            orbit.focus = Vec3::new(rm.center_x, (rm.height_y * 0.45).clamp(1.2, 3.2), rm.center_z);
            orbit.distance = (span * 1.48).clamp(8.5, 24.5);
        }
    }

    let pointer_on_ui = egui_ctx.wants_pointer_input() || egui_ctx.is_pointer_over_area();

    let mut scroll_y = 0.0_f32;
    for ev in scroll_evr.read() {
        scroll_y += ev.y;
    }

    if !mouse_buttons.pressed(MouseButton::Left) {
        sim.grabbed_body = None;
        sim.grab_target_pos = None;
        sim.active_gizmo_axis = None;
    }

    if pointer_on_ui {
        sim.ghost_place_pos = None;
        sim.hovered_body = None;
        sim.hovered_gizmo_axis = None;
        motion_evr.clear();
    } else {
        if let Ok(window) = window_query.get_single() {
            if let Some(cursor_pos) = window.cursor_position() {
                if let Some(ray) = camera.viewport_to_world(cam_global_tf, cursor_pos) {
                    let origin = ray.origin;
                    let dir = *ray.direction;

                    match sim.mouse_tool {
                        // -----------------------------------------------------
                        // 1. CHON VAT THE + KEO TRUC 3D TRANSFORM GIZMO (X/Y/Z)
                        // -----------------------------------------------------
                        MouseTool::SelectGizmo => {
                            sim.ghost_place_pos = None;
                            sim.hovered_body = None;

                            if let Some(active_axis) = sim.active_gizmo_axis {
                                let a_dir = axis_vec(active_axis);
                                let (s, _) = closest_point_on_axis_to_ray(
                                    origin,
                                    dir,
                                    sim.gizmo_drag_start_obj_pos,
                                    a_dir,
                                );
                                let delta = s - sim.gizmo_drag_start_param;
                                let new_pos = sim.gizmo_drag_start_obj_pos + a_dir * delta;
                                sim.set_selected_object_position(new_pos);
                            } else {
                                // Kiem tra hover vao 1 trong 3 truc Gizmo cua vat dang chon
                                let gizmo_hit = sim
                                    .selected_object_position()
                                    .and_then(|gpos| {
                                        pick_gizmo_axis(gpos, origin, dir).map(|(a, s)| (gpos, a, s))
                                    });
                                sim.hovered_gizmo_axis = gizmo_hit.map(|(_, a, _)| a);

                                if mouse_buttons.just_pressed(MouseButton::Left) {
                                    if let Some((gpos, axis, s)) = gizmo_hit {
                                        sim.active_gizmo_axis = Some(axis);
                                        sim.gizmo_drag_start_obj_pos = gpos;
                                        sim.gizmo_drag_start_param = s;
                                    } else {
                                        let picked = pick_selectable_object(&sim, origin, dir);
                                        sim.selected_object =
                                            picked.unwrap_or(SelectedObject::None);
                                        if sim.selected_object != SelectedObject::None {
                                            sim.right_panel_open = true;
                                            sim.right_panel_mode =
                                                crate::ui::state::RightPanelMode::Inspector;
                                        }
                                    }
                                }
                            }
                        }

                        // -----------------------------------------------------
                        // 2. DAT KHOI GAZEBO
                        // -----------------------------------------------------
                        MouseTool::PlaceBlock => {
                            sim.hovered_body = None;
                            sim.hovered_gizmo_axis = None;
                            let place_y = sim.spawn_size * 0.5 + 0.01;
                            if dir.y.abs() > 1e-4 {
                                let t = (place_y - origin.y) / dir.y;
                                if t > 0.2 && t < 60.0 {
                                    let mut hit = origin + dir * t;
                                    hit.x = hit.x.clamp(-14.0, 14.0);
                                    hit.z = hit.z.clamp(-14.0, 14.0);
                                    hit.y = place_y;
                                    sim.ghost_place_pos = Some(hit);

                                    if mouse_buttons.just_pressed(MouseButton::Left) {
                                        let shape = sim.spawn_shape;
                                        let material = sim.spawn_material;
                                        let size = sim.spawn_size;
                                        let is_static = sim.spawn_is_static;
                                        sim.add_sandbox_block(
                                            shape,
                                            material,
                                            Vector::new(hit.x, hit.y, hit.z),
                                            size,
                                            is_static,
                                        );
                                        if !sim.continuous_place {
                                            sim.mouse_tool = MouseTool::SelectGizmo;
                                            sim.place_mode_active = false;
                                            sim.ghost_place_pos = None;
                                        }
                                    }
                                } else {
                                    sim.ghost_place_pos = None;
                                }
                            }
                            if mouse_buttons.just_pressed(MouseButton::Right) {
                                sim.mouse_tool = MouseTool::SelectGizmo;
                                sim.place_mode_active = false;
                                sim.ghost_place_pos = None;
                            }
                        }

                        // -----------------------------------------------------
                        // 3. CAM KEO & NEM VAT THE KIEU GAZEBO
                        // -----------------------------------------------------
                        MouseTool::GrabThrow => {
                            sim.ghost_place_pos = None;
                            sim.hovered_gizmo_axis = None;

                            if sim.grabbed_body.is_none() {
                                let hit = pick_body_along_ray(&sim, origin, dir);
                                sim.hovered_body = hit.map(|(h, _)| h);

                                if mouse_buttons.just_pressed(MouseButton::Left) {
                                    if let Some((handle, dist)) = hit {
                                        sim.grabbed_body = Some(handle);
                                        sim.grab_distance = dist.clamp(2.0, 28.0);
                                    }
                                }
                            }

                            if let Some(handle) = sim.grabbed_body {
                                if scroll_y.abs() > 0.001 {
                                    sim.grab_distance =
                                        (sim.grab_distance + scroll_y * 0.65).clamp(2.0, 28.0);
                                    scroll_y = 0.0;
                                }

                                let mut target = origin + dir * sim.grab_distance;
                                let min_y = sim
                                    .world
                                    .sandbox_bodies
                                    .iter()
                                    .find(|b| b.handle == handle)
                                    .map(|b| b.size * 0.5 + 0.02)
                                    .unwrap_or(BALL_RADIUS + 0.02);
                                target.y = target.y.max(min_y);
                                sim.grab_target_pos = Some(target);

                                let is_running = sim.is_running;
                                if let Some(rb) = sim.world.bodies.get_mut(handle) {
                                    if is_running {
                                        let cur = *rb.translation();
                                        let cur_v = Vec3::new(cur.x, cur.y, cur.z);
                                        let diff = target - cur_v;
                                        let vel = (diff * 14.0).clamp_length_max(18.0);
                                        rb.set_linvel(Vector::new(vel.x, vel.y, vel.z), true);
                                        let w = *rb.angvel() * 0.85;
                                        rb.set_angvel(w, true);
                                    } else {
                                        rb.set_translation(
                                            Vector::new(target.x, target.y, target.z),
                                            true,
                                        );
                                        rb.set_linvel(Vector::new(0.0, 0.0, 0.0), true);
                                        rb.set_angvel(Vector::new(0.0, 0.0, 0.0), true);
                                    }
                                }
                                if !is_running {
                                    sim.update_saved_sandbox_pos(handle, target);
                                }
                            }
                        }
                    }
                }
            }
        }

        // ---------------------------------------------------------------------
        // DIEU KHIEN CAMERA 3D (CHUOT PHAI XOAY / CHUOT GIUA DICH / CUON ZOOM)
        // ---------------------------------------------------------------------
        if mouse_buttons.pressed(MouseButton::Right) {
            for ev in motion_evr.read() {
                orbit.yaw -= ev.delta.x * 0.005;
                orbit.pitch = (orbit.pitch + ev.delta.y * 0.005).clamp(0.05, 1.48);
            }
        } else if mouse_buttons.pressed(MouseButton::Middle) {
            let rot = Quat::from_euler(EulerRot::YXZ, orbit.yaw, -orbit.pitch, 0.0);
            let right = rot * Vec3::X;
            let up = rot * Vec3::Y;
            let pan_scale = orbit.distance * 0.0015;
            for ev in motion_evr.read() {
                orbit.focus -= right * ev.delta.x * pan_scale;
                orbit.focus += up * ev.delta.y * pan_scale;
                orbit.focus.y = orbit.focus.y.max(0.15);
            }
        } else {
            motion_evr.clear();
        }

        if scroll_y.abs() > 0.001 {
            // Zoom muot theo ti le khoang cach (cho phep zoom sat 0.35m de soi MicroDuck 1:1!)
            let step = (orbit.distance * 0.12).clamp(0.06, 1.4);
            orbit.distance = (orbit.distance - scroll_y * step).clamp(0.35, 45.0);
        }
    }

    // Camera bam theo MicroDuck muot ma khi bat tuy chon (tranh bay ra khoi khung hinh khi cat canh/lai RC)
    if sim.duck_follow_camera
        && sim.enable_duck
        && sim.selected_object == SelectedObject::MicroDuck
        && !mouse_buttons.pressed(MouseButton::Middle)
    {
        if let Some(dh) = sim.world.duck.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let t = rb.translation();
                let desired_focus = Vec3::new(t.x, (t.y + 0.08).max(0.25), t.z);
                let alpha = (time.delta_seconds() * 6.5).clamp(0.02, 0.35);
                orbit.focus = orbit.focus.lerp(desired_focus, alpha);
            }
        }
    }

    let rot = Quat::from_euler(EulerRot::YXZ, orbit.yaw, -orbit.pitch, 0.0);
    transform.translation = orbit.focus + rot * Vec3::new(0.0, 0.0, orbit.distance);
    transform.look_at(orbit.focus, Vec3::Y);
}
