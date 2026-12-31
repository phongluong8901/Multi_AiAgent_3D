//! Sim-to-Desktop Physics & Wind Calibration Bridge (`desktop_physics_profile.json` <-> `desktop_inbound_sync.json`).
//! Runs real Rapier3D wind calibration sweeps on MicroDuck and exports verified physical parameters
//! so the desktop companion (`ai-desktop-mate`) reproduces the exact tested physics and wind response.

use rapier3d::prelude::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::physics::environment::{Environment, GroundSurface, WindFlowMode};
use crate::physics::robotics::duck_loader::{
    DuckCadAssembly, MicroDuckConfig, resolve_character_path,
};
use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};
use crate::physics::solvers::cfd_grid::CfdGrid3D;

pub const DEFAULT_DESKTOP_PROFILE_REL_PATH: &str = "character_microduck/desktop_physics_profile.json";
pub const DEFAULT_INBOUND_SYNC_REL_PATH: &str = "character_microduck/desktop_inbound_sync.json";

/// Real Rapier3D wind calibration measurements exported to desktop.
#[derive(Clone, Debug)]
pub struct WindCalibrationMetrics {
    /// Wind speed (m/s) at which MicroDuck starts slipping on smooth desktop/taskbar surface
    pub wind_slip_threshold_mps_desktop: f32,
    /// Wind speed (m/s) at which MicroDuck starts slipping on grippy window surface
    pub wind_slip_threshold_mps_window: f32,
    /// Wind speed (m/s) at which MicroDuck with roller skates starts rolling under wind
    pub wind_slip_threshold_mps_roller: f32,
    /// Wind speed (m/s) at which MicroDuck needs crouch brace / risks tipping
    pub wind_tip_threshold_mps: f32,
    /// Calibrated trunk lean angle (rad) per Newton of lateral wind force
    pub wind_lean_rad_per_n: f32,
    /// Effective wind drag area (m^2) including body + equipped aero accessories
    pub wind_drag_area_eff_m2: f32,
    /// Airborne lateral wind drift gain calibrated across flight gear
    pub air_wind_drift_gain: f32,
    /// Measured retro-burn brake safety margin (m)
    pub retroburn_brake_margin_m: f32,
    /// Snapshot of active wind settings in the lab when exported
    pub measured_wind_speed_mps: f32,
    pub measured_wind_azimuth_deg: f32,
    pub measured_wind_flow_mode: String,
    pub calibration_notes: String,
}

impl Default for WindCalibrationMetrics {
    fn default() -> Self {
        Self {
            wind_slip_threshold_mps_desktop: 5.5,
            wind_slip_threshold_mps_window: 10.5,
            wind_slip_threshold_mps_roller: 2.2,
            wind_tip_threshold_mps: 13.5,
            wind_lean_rad_per_n: 0.145,
            wind_drag_area_eff_m2: 0.032,
            air_wind_drift_gain: 1.0,
            retroburn_brake_margin_m: 0.28,
            measured_wind_speed_mps: 3.0,
            measured_wind_azimuth_deg: 0.0,
            measured_wind_flow_mode: "Dryden".to_string(),
            calibration_notes: "Mac dinh physics_core_3d (chua chay quet gio)".to_string(),
        }
    }
}

/// Complete Sim-to-Desktop profile snapshot exported from `physics_core_3d`.
#[derive(Clone, Debug)]
pub struct DesktopPhysicsProfile {
    pub exported_at_unix_s: u64,
    pub source_surface: String,
    pub source_policy: String,
    pub gravity_mps2: f32,
    pub desktop_crr: f32,
    pub window_crr: f32,
    pub surface_mu: f32,
    pub air_drag_scale: f32,
    pub wind_scale: f32,
    pub duck_cfg: MicroDuckConfig,
    pub wind_cal: WindCalibrationMetrics,
}

/// Inbound state sent from `ai-desktop-mate` when launching `physics_core_3d --desktop-sync <file>`.
#[derive(Clone, Debug, Default)]
pub struct DesktopInboundSync {
    pub wind_kmh: Option<f32>,
    pub wind_dir_deg: Option<f32>,
    pub gravity_mps2: Option<f32>,
    pub duck_dry_mass_kg: Option<f32>,
    pub desktop_crr: Option<f32>,
    pub surface_mu: Option<f32>,
    pub back_jetpack: Option<bool>,
    pub boot_thrusters: Option<bool>,
    pub bamboo_copter: Option<bool>,
    pub mini_wings: Option<bool>,
    pub parachute: Option<bool>,
    pub roller_skates: Option<bool>,
    pub back_jet_thrust_each_n: Option<f32>,
    pub boot_jet_thrust_each_n: Option<f32>,
    pub copter_rotor_radius_m: Option<f32>,
    pub copter_max_rpm: Option<f32>,
    pub wing_area_each_m2: Option<f32>,
    pub parachute_radius_m: Option<f32>,
    pub parachute_cd: Option<f32>,
    pub onnx_policy: Option<String>,
    pub start_in_onnx: Option<bool>,
}

/// Convert desktop meteorological compass wind direction (0=N, 90=E, 180=S, 270=W)
/// into `physics_core_3d` Bevy wind azimuth degrees (where duck faces +X, right=+Z).
pub fn compass_deg_to_sim_azimuth_deg(dir_deg: f32) -> f32 {
    // Desktop duck faces viewer (+Z screen = North in duck-facing compass);
    // in physics_core_3d duck faces +X, so North->South wind blows toward -X (180 deg)
    // and East->West wind blows toward +Z (90 deg).
    let d = ((dir_deg % 360.0) + 360.0) % 360.0;
    (180.0 - d).rem_euclid(360.0)
}

/// Inverse mapping: physics_core_3d Bevy wind azimuth degrees -> desktop compass degrees.
pub fn sim_azimuth_deg_to_compass_deg(az_deg: f32) -> f32 {
    (180.0 - az_deg).rem_euclid(360.0)
}

/// Run a real headless Rapier3D wind sweep on the current MicroDuck configuration
/// to measure actual slip thresholds (desktop smooth, window rough, roller skates),
/// tip/crouch threshold, and lean compliance under lateral wind.
pub fn run_wind_calibration_sweep(
    base_cfg: &MicroDuckConfig,
    cad: Option<&DuckCadAssembly>,
    gravity_y: f32,
    active_wind_speed_mps: f32,
    active_wind_azimuth_deg: f32,
    active_wind_flow_mode: WindFlowMode,
) -> WindCalibrationMetrics {
    let g_abs = gravity_y.abs().clamp(1.0, 25.0);

    // Helper: run a fast headless Rapier3D trial at a given surface friction, roller flag, and wind speed.
    // Returns (max_horizontal_slip_m, avg_tilt_rad, max_wind_force_n, fell).
    let run_trial = |surface: GroundSurface, roller: bool, wind_mps: f32| -> (f32, f32, f32, bool) {
        let mut cfg = base_cfg.clone();
        cfg.spawn_x_m = 0.0;
        cfg.spawn_y_m = 0.138;
        cfg.spawn_z_m = 0.0;
        cfg.roller_skates_enabled = roller;
        cfg.parachute_enabled = false;
        cfg.enable_balance_pid = true;

        let mut bodies = RigidBodySet::new();
        let mut colliders = ColliderSet::new();
        let mut impulse_joints = ImpulseJointSet::new();
        let mut multibody_joints = MultibodyJointSet::new();
        let mut island_manager = IslandManager::new();
        let mut broad_phase = DefaultBroadPhase::new();
        let mut narrow_phase = NarrowPhase::new();
        let mut ccd_solver = CCDSolver::new();
        let mut pipeline = PhysicsPipeline::new();
        let mut query_pipeline = QueryPipeline::new();

        let surf_spec = surface.spec();
        let ground_col = ColliderBuilder::cuboid(25.0, 0.25, 25.0)
            .translation(vector![0.0, -0.25, 0.0])
            .friction(surf_spec.friction)
            .restitution(surf_spec.restitution)
            .build();
        colliders.insert(ground_col);

        let mut duck = MicroDuckRocket::from_config(cfg, cad, true);
        duck.mode = DuckControlMode::BalanceStand;
        duck.spawn_in_world(
            &mut bodies,
            &mut colliders,
            &mut multibody_joints,
            surf_spec.friction,
        );

        let mut env = Environment::earth_with_wind(0.0, wind_mps);
        env.gravity = vector![0.0, -g_abs, 0.0];
        env.wind_flow_mode = WindFlowMode::Laminar;
        env.enable_wind_shear = false;
        env.apply_surface_material(surface);

        let cfd = CfdGrid3D::new(false);
        let mut params = IntegrationParameters::default();
        let dt = 1.0 / 120.0;
        params.dt = dt;

        // 0.20s settle without wind, then 0.55s under lateral wind (+Z)
        let settle_steps = 24;
        let wind_steps = 66;
        let mut start_xz = (0.0_f32, 0.0_f32);
        let mut max_disp = 0.0_f32;
        let mut tilt_sum = 0.0_f32;
        let mut tilt_n = 0.0_f32;
        let mut max_f_wind = 0.0_f32;

        for step_i in 0..(settle_steps + wind_steps) {
            let t = step_i as f32 * dt;
            env.wind_velocity = if step_i < settle_steps {
                vector![0.0, 0.0, 0.0]
            } else {
                vector![0.0, 0.0, wind_mps]
            };

            duck.step(
                dt,
                t,
                &env,
                &cfd,
                &mut bodies,
                &mut multibody_joints,
            );
            pipeline.step(
                &env.effective_gravity(),
                &params,
                &mut island_manager,
                &mut broad_phase,
                &mut narrow_phase,
                &mut bodies,
                &mut colliders,
                &mut impulse_joints,
                &mut multibody_joints,
                &mut ccd_solver,
                Some(&mut query_pipeline),
                &(),
                &(),
            );

            if let Some(h) = duck.handle {
                if let Some(rb) = bodies.get(h) {
                    let p = rb.translation();
                    if step_i == settle_steps {
                        start_xz = (p.x, p.z);
                    } else if step_i > settle_steps {
                        let d = ((p.x - start_xz.0).hypot(p.z - start_xz.1)).max(0.0);
                        if d > max_disp {
                            max_disp = d;
                        }
                        let tilt = duck
                            .roll_deg
                            .abs()
                            .max(duck.pitch_deg.abs())
                            .to_radians();
                        tilt_sum += tilt;
                        tilt_n += 1.0;
                        let fw = duck.current_drag_vec.norm();
                        if fw > max_f_wind {
                            max_f_wind = fw;
                        }
                    }
                }
            }
        }

        let avg_tilt = if tilt_n > 0.0 {
            tilt_sum / tilt_n
        } else {
            0.0
        };
        (max_disp, avg_tilt, max_f_wind, duck.is_fallen)
    };

    // Sweep wind speeds on 3 representative surfaces:
    // 1. Roller skates on smooth surface (SlipperyIce / desktop)
    // 2. Bare feet on smooth desktop (WetAsphalt/Ice equivalent mu ~ 0.36)
    // 3. Bare feet on grippy window (Concrete mu ~ 0.78)
    let find_slip_and_tip =
        |surface: GroundSurface, roller: bool, speeds: &[f32]| -> (f32, f32, f32) {
            let mut slip_mps = *speeds.last().unwrap_or(&16.0);
            let mut tip_mps = *speeds.last().unwrap_or(&18.0) + 2.0;
            let mut found_slip = false;
            let mut found_tip = false;
            let mut lean_samples_sum = 0.0_f32;
            let mut lean_samples_n = 0.0_f32;

            for &v in speeds {
                let (disp, avg_tilt, f_wind, fell) = run_trial(surface, roller, v);
                if !found_slip && disp > 0.025 {
                    slip_mps = v;
                    found_slip = true;
                }
                if !found_tip && (fell || avg_tilt > 0.32) {
                    tip_mps = v;
                    found_tip = true;
                }
                if f_wind > 0.08 && !fell {
                    lean_samples_sum += (avg_tilt / f_wind).clamp(0.03, 0.45);
                    lean_samples_n += 1.0;
                }
            }
            let lean_per_n = if lean_samples_n > 0.0 {
                lean_samples_sum / lean_samples_n
            } else {
                0.145
            };
            (slip_mps, tip_mps, lean_per_n)
        };

    let (roller_slip, _, _) =
        find_slip_and_tip(GroundSurface::WetAsphalt, true, &[1.5, 3.0, 5.0, 8.0, 12.0]);
    let (desktop_slip, desktop_tip, lean_desktop) = find_slip_and_tip(
        GroundSurface::WetAsphalt,
        false,
        &[3.0, 6.0, 9.0, 12.0, 16.0, 21.0],
    );
    let (window_slip, window_tip, lean_window) = find_slip_and_tip(
        GroundSurface::Concrete,
        false,
        &[5.0, 9.0, 13.0, 17.0, 22.0],
    );

    let lean_rad_per_n = ((lean_desktop + lean_window) * 0.5).clamp(0.05, 0.36);
    let tip_mps = desktop_tip.min(window_tip).clamp(6.0, 28.0);

    // Effective wind drag area combining duck body + equipped accessories
    let mut area_eff = base_cfg.side_area_m2.max(0.022);
    if base_cfg.wings_enabled {
        area_eff += base_cfg.wings_area_each_m2 * 1.1;
    }
    if base_cfg.parachute_enabled {
        area_eff += std::f32::consts::PI * base_cfg.parachute_radius_m * base_cfg.parachute_radius_m * 0.14;
    }
    if base_cfg.bamboo_enabled {
        area_eff += 0.012;
    }

    // Calibrated airborne drift gain and retro-burn margin from T/W
    let total_m = (base_cfg.robot_dry_mass_kg
        + base_cfg.thruster_hardware_mass_kg
        + base_cfg.fuel_mass_kg
        + if base_cfg.bamboo_enabled { base_cfg.bamboo_mass_kg } else { 0.0 }
        + if base_cfg.wings_enabled { base_cfg.wings_mass_kg } else { 0.0 }
        + if base_cfg.roller_skates_enabled { base_cfg.roller_skates_mass_kg } else { 0.0 })
    .max(0.2);
    let max_thrust = (if base_cfg.boot_enabled {
        base_cfg.boot_max_thrust_each_n * 2.0
    } else {
        0.0
    }) + (if base_cfg.back_enabled {
        base_cfg.back_max_thrust_each_n * 2.0
    } else {
        0.0
    }) + (if base_cfg.bamboo_enabled {
        base_cfg.bamboo_max_thrust_n
    } else {
        0.0
    });
    let tw = (max_thrust / (total_m * g_abs)).max(0.5);
    let retroburn_margin = (0.42 / tw.sqrt()).clamp(0.16, 0.55);
    let air_drift_gain = (area_eff / 0.032).sqrt().clamp(0.75, 2.2);

    let flow_name = active_wind_flow_mode.label().to_string();

    let notes = format!(
        "Quet Rapier3D OK (g={:.2} m/s2, KL={:.2} kg): Truot Patin > {:.1} m/s · Taskbar > {:.1} m/s · Cua so > {:.1} m/s · Chong gio > {:.1} m/s · Nghieng {:.2} rad/N",
        g_abs, total_m, roller_slip, desktop_slip, window_slip, tip_mps, lean_rad_per_n
    );

    WindCalibrationMetrics {
        wind_slip_threshold_mps_desktop: desktop_slip,
        wind_slip_threshold_mps_window: window_slip,
        wind_slip_threshold_mps_roller: roller_slip,
        wind_tip_threshold_mps: tip_mps,
        wind_lean_rad_per_n: lean_rad_per_n,
        wind_drag_area_eff_m2: area_eff,
        air_wind_drift_gain: air_drift_gain,
        retroburn_brake_margin_m: retroburn_margin,
        measured_wind_speed_mps: active_wind_speed_mps,
        measured_wind_azimuth_deg: active_wind_azimuth_deg,
        measured_wind_flow_mode: flow_name,
        calibration_notes: notes,
    }
}

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c => out.push(c),
        }
    }
    out
}

pub fn export_desktop_physics_profile(profile: &DesktopPhysicsProfile) -> Result<PathBuf, String> {
    if let Ok(data_dir) = std::env::var("PHYSICS_CORE_DATA_DIR") {
        let p = PathBuf::from(data_dir).join("desktop_physics_profile.json");
        export_desktop_physics_profile_to(&p, profile)?;
        // Cố gắng ghi thêm vào character_microduck nếu thư mục ghi được (bỏ qua nếu đang ở Program Files chỉ đọc)
        let local = resolve_character_path(DEFAULT_DESKTOP_PROFILE_REL_PATH);
        let _ = export_desktop_physics_profile_to(&local, profile);
        return Ok(p);
    }
    let path = resolve_character_path(DEFAULT_DESKTOP_PROFILE_REL_PATH);
    export_desktop_physics_profile_to(&path, profile)?;
    Ok(path)
}

pub fn export_desktop_physics_profile_to(
    path: &Path,
    p: &DesktopPhysicsProfile,
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let ts = if p.exported_at_unix_s > 0 {
        p.exported_at_unix_s
    } else {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    };
    let c = &p.duck_cfg;
    let w = &p.wind_cal;
    let compass_deg = sim_azimuth_deg_to_compass_deg(w.measured_wind_azimuth_deg);

    let json = format!(
        "{{\n\
  \"version\": 1,\n\
  \"exportedAtUnixS\": {ts},\n\
  \"sourceSurface\": \"{surf}\",\n\
  \"sourcePolicy\": \"{pol}\",\n\
  \"tuning\": {{\n\
    \"gravityMps2\": {grav:.4},\n\
    \"duckDryMassKg\": {dry_m:.6},\n\
    \"desktopCrr\": {desk_crr:.4},\n\
    \"windowCrr\": {win_crr:.4},\n\
    \"surfaceMu\": {mu:.3},\n\
    \"airDragScale\": {drag:.3},\n\
    \"windScale\": {wscale:.3},\n\
    \"backJetThrustEachN\": {back_t:.3},\n\
    \"bootJetThrustEachN\": {boot_t:.3},\n\
    \"copterRotorRadiusM\": {cop_r:.4},\n\
    \"copterMaxRpm\": {cop_rpm:.1},\n\
    \"wingAreaEachM2\": {wing_a:.4},\n\
    \"wingLiftScale\": {wing_ls:.3},\n\
    \"parachuteRadiusM\": {para_r:.3},\n\
    \"parachuteCd\": {para_cd:.3}\n\
  }},\n\
  \"accessories\": {{\n\
    \"backJetpack\": {acc_back},\n\
    \"bootThrusters\": {acc_boot},\n\
    \"bambooCopter\": {acc_cop},\n\
    \"miniWings\": {acc_wing},\n\
    \"parachute\": {acc_para},\n\
    \"rollerSkates\": {acc_roll},\n\
    \"rollerCrr\": {roll_crr:.4}\n\
  }},\n\
  \"pid\": {{\n\
    \"kpAlt\": {kp_alt:.3},\n\
    \"kiAlt\": {ki_alt:.3},\n\
    \"kdAlt\": {kd_alt:.3},\n\
    \"kpPos\": {kp_pos:.3},\n\
    \"kiPos\": {ki_pos:.3},\n\
    \"kdPos\": {kd_pos:.3},\n\
    \"kpAtt\": {kp_att:.3},\n\
    \"kdAtt\": {kd_att:.3},\n\
    \"balanceKpPitch\": {b_kp_p:.3},\n\
    \"balanceKpRoll\": {b_kp_r:.3}\n\
  }},\n\
  \"windCalibration\": {{\n\
    \"windSlipThresholdMpsDesktop\": {slip_d:.3},\n\
    \"windSlipThresholdMpsWindow\": {slip_w:.3},\n\
    \"windSlipThresholdMpsRoller\": {slip_r:.3},\n\
    \"windTipThresholdMps\": {tip:.3},\n\
    \"windLeanRadPerN\": {lean:.4},\n\
    \"windDragAreaEffM2\": {area_eff:.4},\n\
    \"airWindDriftGain\": {drift_g:.3},\n\
    \"retroburnBrakeMarginM\": {retro:.3},\n\
    \"measuredWindSpeedMps\": {mw_spd:.3},\n\
    \"measuredWindCompassDeg\": {mw_comp:.1},\n\
    \"measuredWindFlowMode\": \"{mw_mode}\",\n\
    \"calibrationNotes\": \"{notes}\"\n\
  }}\n\
}}\n",
        surf = json_escape(&p.source_surface),
        pol = json_escape(&p.source_policy),
        grav = p.gravity_mps2,
        dry_m = c.robot_dry_mass_kg,
        desk_crr = p.desktop_crr,
        win_crr = p.window_crr,
        mu = p.surface_mu,
        drag = p.air_drag_scale,
        wscale = p.wind_scale,
        back_t = c.back_max_thrust_each_n,
        boot_t = c.boot_max_thrust_each_n,
        cop_r = c.bamboo_rotor_radius_m,
        cop_rpm = c.bamboo_max_rpm,
        wing_a = c.wings_area_each_m2,
        wing_ls = (c.wings_aspect_ratio / 3.2).clamp(0.4, 2.5),
        para_r = c.parachute_radius_m,
        para_cd = c.parachute_cd,
        acc_back = c.back_enabled,
        acc_boot = c.boot_enabled,
        acc_cop = c.bamboo_enabled,
        acc_wing = c.wings_enabled,
        acc_para = c.parachute_enabled,
        acc_roll = c.roller_skates_enabled,
        roll_crr = c.roller_skates_crr,
        kp_alt = c.kp_alt,
        ki_alt = c.ki_alt,
        kd_alt = c.kd_alt,
        kp_pos = c.kp_pos,
        ki_pos = c.ki_pos,
        kd_pos = c.kd_pos,
        kp_att = c.kp_att,
        kd_att = c.kd_att,
        b_kp_p = c.balance_kp_pitch,
        b_kp_r = c.balance_kp_roll,
        slip_d = w.wind_slip_threshold_mps_desktop,
        slip_w = w.wind_slip_threshold_mps_window,
        slip_r = w.wind_slip_threshold_mps_roller,
        tip = w.wind_tip_threshold_mps,
        lean = w.wind_lean_rad_per_n,
        area_eff = w.wind_drag_area_eff_m2,
        drift_g = w.air_wind_drift_gain,
        retro = w.retroburn_brake_margin_m,
        mw_spd = w.measured_wind_speed_mps,
        mw_comp = compass_deg,
        mw_mode = json_escape(&w.measured_wind_flow_mode),
        notes = json_escape(&w.calibration_notes),
    );

    fs::write(path, json).map_err(|e| format!("Khong ghi duoc {}: {e}", path.display()))
}

fn find_json_raw_value<'a>(text: &'a str, key: &str) -> Option<&'a str> {
    let needle = format!("\"{key}\"");
    let pos = text.find(&needle)?;
    let rest = &text[pos + needle.len()..];
    let colon = rest.find(':')?;
    let val = rest[colon + 1..].trim_start();
    if let Some(after_q) = val.strip_prefix('"') {
        let end = after_q.find('"')?;
        return Some(&after_q[..end]);
    }
    let end = val
        .find(|c: char| matches!(c, ',' | '}' | ']' | '\n' | '\r'))
        .unwrap_or(val.len());
    Some(val[..end].trim())
}

fn json_f32(text: &str, key: &str) -> Option<f32> {
    find_json_raw_value(text, key)?.parse::<f32>().ok().filter(|v| v.is_finite())
}

fn json_bool(text: &str, key: &str) -> Option<bool> {
    match find_json_raw_value(text, key)? {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

fn json_str(text: &str, key: &str) -> Option<String> {
    let v = find_json_raw_value(text, key)?;
    if v.is_empty() || v == "null" {
        None
    } else {
        Some(v.to_string())
    }
}

/// Load inbound desktop sync JSON written by `ai-desktop-mate` when launching `physics_core_3d`.
pub fn load_desktop_inbound_sync(path: &Path) -> Result<DesktopInboundSync, String> {
    let text = fs::read_to_string(path)
        .map_err(|e| format!("Khong doc duoc {}: {e}", path.display()))?;
    Ok(DesktopInboundSync {
        wind_kmh: json_f32(&text, "windKmh"),
        wind_dir_deg: json_f32(&text, "windDirDeg"),
        gravity_mps2: json_f32(&text, "gravityMps2"),
        duck_dry_mass_kg: json_f32(&text, "duckDryMassKg"),
        desktop_crr: json_f32(&text, "desktopCrr"),
        surface_mu: json_f32(&text, "surfaceMu"),
        back_jetpack: json_bool(&text, "backJetpack"),
        boot_thrusters: json_bool(&text, "bootThrusters"),
        bamboo_copter: json_bool(&text, "bambooCopter"),
        mini_wings: json_bool(&text, "miniWings"),
        parachute: json_bool(&text, "parachute"),
        roller_skates: json_bool(&text, "rollerSkates"),
        back_jet_thrust_each_n: json_f32(&text, "backJetThrustEachN"),
        boot_jet_thrust_each_n: json_f32(&text, "bootJetThrustEachN"),
        copter_rotor_radius_m: json_f32(&text, "copterRotorRadiusM"),
        copter_max_rpm: json_f32(&text, "copterMaxRpm"),
        wing_area_each_m2: json_f32(&text, "wingAreaEachM2"),
        parachute_radius_m: json_f32(&text, "parachuteRadiusM"),
        parachute_cd: json_f32(&text, "parachuteCd"),
        onnx_policy: json_str(&text, "onnxPolicy"),
        start_in_onnx: json_bool(&text, "startInOnnx"),
    })
}
