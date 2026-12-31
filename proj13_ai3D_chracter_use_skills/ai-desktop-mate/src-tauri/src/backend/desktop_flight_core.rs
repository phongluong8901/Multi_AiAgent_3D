//! Native Headless Rapier3D Flight Core (`multi_physics_core`) embedded in Tauri.
//!
//! - On the ground (walking / 30 ONNX skills): stays completely inactive (`active = None`, 0% CPU).
//! - During flight (Jetpack / Boot Thrusters / Bamboo Copter / Mini Wings / Parachute):
//!   runs the exact same `MicroDuckRocket` + `Rapier3D` 14-DOF solver as `physics_core_3d`
//!   (without Bevy/CFD/SPH) and streams exact `trunk_quat_mj[4]` + `joints_rad[14]` to Three.js.
//! - Also provides headless Rapier3D wind calibration and `.duckflight.json` clip loading.

use multi_physics_core::physics::environment::{Environment, GroundSurface, WindFlowMode};
use multi_physics_core::physics::robotics::desktop_sync::{
    compass_deg_to_sim_azimuth_deg, export_desktop_physics_profile, run_wind_calibration_sweep,
    DesktopPhysicsProfile,
};
use multi_physics_core::physics::robotics::duck_loader::{
    load_microduck_cad_assembly, DuckCadAssembly, MicroDuckConfig,
};
use multi_physics_core::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};
use multi_physics_core::physics::robotics::flight_clip::list_flight_clip_files;
use multi_physics_core::physics::solvers::cfd_grid::CfdGrid3D;
use rapier3d::prelude::*;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FlightStartRequest {
    /// "rocket_pid" | "copter_pid" | "wing_glide" | "parachute_glide"
    pub mode: String,
    pub altitude_m: f32,
    pub vx_mps: f32,
    pub vy_mps: f32,
    pub target_dx_m: f32,
    pub target_altitude_m: f32,
    pub wind_kmh: f32,
    pub wind_dir_deg: f32,
    pub wind_force_fraction: Option<f32>,
    pub gravity_mps2: f32,
    pub back_jetpack: bool,
    pub boot_thrusters: bool,
    pub bamboo_copter: bool,
    pub mini_wings: bool,
    pub parachute: bool,
    pub fuel_kg: f32,
    pub battery_wh: f32,
    pub surface_mu: Option<f32>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FlightStepRequest {
    pub dt_sec: f32,
    pub mode: Option<String>,
    pub target_dx_m: f32,
    pub target_altitude_m: f32,
    pub wind_kmh: f32,
    pub wind_dir_deg: f32,
    pub parachute_open: Option<bool>,
    pub cmd_forward: Option<f32>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NativeFlightFrame {
    pub active: bool,
    pub sim_time_s: f32,
    pub rel_pos_mj: [f32; 3],
    pub vel_mj: [f32; 3],
    pub trunk_z_m: f32,
    pub trunk_quat_mj: [f32; 4],
    pub pitch_rad: f32,
    pub roll_rad: f32,
    pub yaw_rad: f32,
    pub joints_rad: [f32; 14],
    pub thrusters: [f32; 4],
    pub copter_rpm: f32,
    pub wing_flap_rad: f32,
    pub parachute_deploy: f32,
    pub fuel_kg: f32,
    pub battery_wh: f32,
    pub fuel_empty: bool,
    pub battery_empty: bool,
    pub grounded: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FlightClipSummary {
    pub name: String,
    pub file_name: String,
    pub mode: String,
    pub duration_s: f32,
    pub frame_count: usize,
    pub wind_mps: f32,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HeadlessCalibrationRequest {
    pub wind_kmh: f32,
    pub wind_dir_deg: f32,
    pub gravity_mps2: f32,
    pub back_jetpack: bool,
    pub boot_thrusters: bool,
    pub bamboo_copter: bool,
    pub mini_wings: bool,
    pub parachute: bool,
    pub roller_skates: bool,
    pub surface_mu: f32,
}

struct ActiveFlightWorld {
    bodies: RigidBodySet,
    colliders: ColliderSet,
    impulse_joints: ImpulseJointSet,
    multibody_joints: MultibodyJointSet,
    island_manager: IslandManager,
    broad_phase: DefaultBroadPhase,
    narrow_phase: NarrowPhase,
    ccd_solver: CCDSolver,
    pipeline: PhysicsPipeline,
    query_pipeline: QueryPipeline,
    env: Environment,
    cfd: CfdGrid3D,
    duck: MicroDuckRocket,
    origin_bevy: Vector<Real>,
    sim_time_s: f32,
}

struct DesktopFlightCoreInner {
    physics_root: Option<PathBuf>,
    cached_cfg: Option<MicroDuckConfig>,
    cached_cad: Option<DuckCadAssembly>,
    active: Option<ActiveFlightWorld>,
}

pub struct DesktopFlightCoreState {
    inner: Mutex<DesktopFlightCoreInner>,
}

impl DesktopFlightCoreState {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(DesktopFlightCoreInner {
                physics_root: None,
                cached_cfg: None,
                cached_cad: None,
                active: None,
            }),
        }
    }
}

impl Default for DesktopFlightCoreState {
    fn default() -> Self {
        Self::new()
    }
}

fn find_physics_root(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if cfg!(debug_assertions) {
        if let Some(app_dir) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            if let Some(proj_root) = app_dir.parent() {
                candidates.push(proj_root.join("physics_core_3d"));
            }
        }
    }
    if let Ok(resources) = app.path().resource_dir() {
        candidates.push(resources.join("physics_core_3d"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("physics_core_3d"));
            candidates.push(dir.join("resources").join("physics_core_3d"));
        }
    }
    if let Some(app_dir) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        if let Some(proj_root) = app_dir.parent() {
            candidates.push(proj_root.join("physics_core_3d"));
        }
    }
    candidates
        .into_iter()
        .find(|p| p.join("character_microduck").join("config.toml").is_file())
}

fn ensure_assets_loaded(
    app: &AppHandle,
    inner: &mut DesktopFlightCoreInner,
    force_reload_cfg: bool,
) -> Result<(PathBuf, MicroDuckConfig, Option<DuckCadAssembly>), String> {
    let root = match (&inner.physics_root, force_reload_cfg) {
        (Some(p), false) if p.is_dir() => p.clone(),
        _ => {
            let found = find_physics_root(app).ok_or_else(|| {
                "[FLIGHT CORE] Khong tim thay character_microduck/config.toml".to_string()
            })?;
            inner.physics_root = Some(found.clone());
            found
        }
    };

    if force_reload_cfg || inner.cached_cfg.is_none() {
        let cfg_path = root.join("character_microduck").join("config.toml");
        let mut cfg = MicroDuckConfig::load_from_file(&cfg_path)?;
        cfg.xml_path = root
            .join("character_microduck")
            .join("robot_groundcontact.xml")
            .to_string_lossy()
            .into_owned();
        cfg.assets_dir = root
            .join("character_microduck")
            .join("assets")
            .to_string_lossy()
            .into_owned();
        inner.cached_cfg = Some(cfg);
    }

    if inner.cached_cad.is_none() {
        if let Some(ref cfg) = inner.cached_cfg {
            if let Ok(cad) = load_microduck_cad_assembly(cfg) {
                inner.cached_cad = Some(cad);
            }
        }
    }

    let cfg = inner
        .cached_cfg
        .clone()
        .ok_or_else(|| "[FLIGHT CORE] Khong nap duoc MicroDuckConfig".to_string())?;
    Ok((root, cfg, inner.cached_cad.clone()))
}

fn parse_flight_mode(mode: &str) -> DuckControlMode {
    match mode.trim().to_ascii_lowercase().as_str() {
        "copter_pid" | "bamboo" | "bamboo_copter" => DuckControlMode::BambooCopterFlight,
        "wing_glide" | "wings" | "wing_flap" => DuckControlMode::WingFlapFlight,
        "parachute_glide" | "parachute" => DuckControlMode::ParachuteGlide,
        _ => DuckControlMode::JetpackFlight,
    }
}

fn apply_wind_to_env(env: &mut Environment, wind_kmh: f32, wind_dir_deg: f32) {
    let wind_mps = (wind_kmh.max(0.0) / 3.6).clamp(0.0, 45.0);
    let az_rad = compass_deg_to_sim_azimuth_deg(wind_dir_deg).to_radians();
    env.wind_velocity = vector![wind_mps * az_rad.cos(), 0.0, wind_mps * az_rad.sin()];
    env.wind_flow_mode = WindFlowMode::TurbulentDryden;
    env.enable_wind_shear = false;
    env.turbulence_intensity = if wind_mps > 0.5 { 0.18 } else { 0.0 };
}

fn snapshot_world(w: &ActiveFlightWorld) -> NativeFlightFrame {
    let f = w
        .duck
        .capture_flight_pose(&w.bodies, w.sim_time_s, w.origin_bevy);
    NativeFlightFrame {
        active: true,
        sim_time_s: w.sim_time_s,
        rel_pos_mj: f.rel_pos_mj,
        vel_mj: f.vel_mj,
        trunk_z_m: f.trunk_z_m,
        trunk_quat_mj: f.trunk_quat_mj,
        pitch_rad: f.pitch_rad,
        roll_rad: f.roll_rad,
        yaw_rad: f.yaw_rad,
        joints_rad: f.joints_rad,
        thrusters: f.thrusters,
        copter_rpm: f.copter_rpm,
        wing_flap_rad: f.wing_flap_rad,
        parachute_deploy: f.parachute_deploy,
        fuel_kg: f.fuel_kg,
        battery_wh: f.battery_wh,
        fuel_empty: w.duck.fuel_empty,
        battery_empty: w.duck.battery_empty,
        grounded: f.grounded,
    }
}

#[tauri::command]
pub fn flight_core_start(
    app: AppHandle,
    state: State<'_, DesktopFlightCoreState>,
    req: FlightStartRequest,
) -> Result<NativeFlightFrame, String> {
    let mut inner = state
        .inner
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let (_root, mut cfg, cad) = ensure_assets_loaded(&app, &mut inner, false)?;

    // Keep the virtual floor far below during airborne pose simulation (desktop owns screen floor collision)
    // so gliding/parachuting ducks never crash into a premature virtual floor and tumble horizontal!
    let spawn_y = req.altitude_m.clamp(1.8, 4.5);
    cfg.spawn_x_m = 0.0;
    cfg.spawn_y_m = spawn_y;
    cfg.spawn_z_m = 0.0;
    cfg.target_x_m = req.target_dx_m.clamp(-6.0, 6.0);
    cfg.target_y_m = (spawn_y + (req.target_altitude_m - req.altitude_m)).clamp(1.2, 5.0);
    cfg.target_z_m = 0.0;
    cfg.back_enabled = req.back_jetpack;
    cfg.boot_enabled = req.boot_thrusters;
    cfg.bamboo_enabled = req.bamboo_copter;
    cfg.wings_enabled = req.mini_wings;
    cfg.parachute_enabled = req.parachute;
    cfg.fuel_mass_kg = req.fuel_kg.clamp(0.0, 1.5);
    cfg.battery_capacity_wh = req.battery_wh.clamp(0.0, 50.0);

    let mut bodies = RigidBodySet::new();
    let mut colliders = ColliderSet::new();
    let impulse_joints = ImpulseJointSet::new();
    let mut multibody_joints = MultibodyJointSet::new();
    let island_manager = IslandManager::new();
    let broad_phase = DefaultBroadPhase::new();
    let narrow_phase = NarrowPhase::new();
    let ccd_solver = CCDSolver::new();
    let pipeline = PhysicsPipeline::new();
    let query_pipeline = QueryPipeline::new();

    let surf_mu = req.surface_mu.unwrap_or(0.55).clamp(0.05, 1.4);
    let ground_col = ColliderBuilder::cuboid(80.0, 0.25, 80.0)
        .translation(vector![0.0, -12.25, 0.0])
        .friction(surf_mu)
        .restitution(0.15)
        .build();
    colliders.insert(ground_col);

    let mut duck = MicroDuckRocket::from_config(cfg, cad.as_ref(), true);
    duck.wind_force_fraction = req.wind_force_fraction.unwrap_or(1.0).clamp(0.0, 1.0);
    duck.mode = parse_flight_mode(&req.mode);
    if duck.mode == DuckControlMode::ParachuteGlide {
        duck.parachute_deployed = true;
        duck.parachute_deploy_frac = 0.55;
    }
    duck.spawn_in_world(&mut bodies, &mut colliders, &mut multibody_joints, surf_mu);

    // Transfer initial linear velocity from desktop into Rapier3D bodies (+X fwd, +Y up)
    let init_vel = vector![req.vx_mps.clamp(-3.5, 3.5), req.vy_mps.clamp(-3.5, 3.5), 0.0];
    for &lh in &duck.link_handles {
        if let Some(rb) = bodies.get_mut(lh) {
            rb.set_linvel(init_vel, true);
        }
    }

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.gravity = vector![0.0, -req.gravity_mps2.abs().clamp(1.0, 25.0), 0.0];
    apply_wind_to_env(&mut env, req.wind_kmh, req.wind_dir_deg);

    let origin_bevy = vector![0.0, spawn_y, 0.0];
    let world = ActiveFlightWorld {
        bodies,
        colliders,
        impulse_joints,
        multibody_joints,
        island_manager,
        broad_phase,
        narrow_phase,
        ccd_solver,
        pipeline,
        query_pipeline,
        env,
        cfd: CfdGrid3D::new(false), // CFD disabled on desktop for minimal CPU usage
        duck,
        origin_bevy,
        sim_time_s: 0.0,
    };

    let frame = snapshot_world(&world);
    inner.active = Some(world);
    Ok(frame)
}

#[tauri::command]
pub fn flight_core_step(
    state: State<'_, DesktopFlightCoreState>,
    req: FlightStepRequest,
) -> Result<NativeFlightFrame, String> {
    let mut inner = state
        .inner
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let Some(w) = inner.active.as_mut() else {
        return Err("[FLIGHT CORE] Khong co phien bay dang chay.".to_string());
    };

    if let Some(ref mode_str) = req.mode {
        w.duck.mode = parse_flight_mode(mode_str);
        if w.duck.mode == DuckControlMode::ParachuteGlide {
            w.duck.cfg.parachute_enabled = true;
            w.duck.parachute_deployed = true;
        } else if w.duck.mode == DuckControlMode::WingFlapFlight {
            w.duck.cfg.wings_enabled = true;
        }
    }
    if let Some(open) = req.parachute_open {
        if open {
            w.duck.cfg.parachute_enabled = true;
        }
        w.duck.parachute_deployed = open;
    }
    w.duck.cfg.target_x_m = req.target_dx_m.clamp(-8.0, 8.0);
    w.duck.cfg.target_y_m = req.target_altitude_m.clamp(0.14, 5.0);
    w.duck.cfg.target_z_m = 0.0;
    if let Some(fwd) = req.cmd_forward {
        w.duck.cmd_forward = fwd.clamp(-1.0, 1.0);
    }
    apply_wind_to_env(&mut w.env, req.wind_kmh, req.wind_dir_deg);

    let total_dt = req.dt_sec.clamp(0.004, 0.05);
    const SUB_DT: f32 = 1.0 / 120.0;
    let substeps = ((total_dt / SUB_DT).ceil() as usize).clamp(1, 8);
    let step_dt = total_dt / substeps as f32;

    let mut params = IntegrationParameters::default();
    params.dt = step_dt;

    for _ in 0..substeps {
        w.sim_time_s += step_dt;
        w.duck.step(
            step_dt,
            w.sim_time_s,
            &w.env,
            &w.cfd,
            &mut w.bodies,
            &mut w.multibody_joints,
        );
        w.pipeline.step(
            &w.env.effective_gravity(),
            &params,
            &mut w.island_manager,
            &mut w.broad_phase,
            &mut w.narrow_phase,
            &mut w.bodies,
            &mut w.colliders,
            &mut w.impulse_joints,
            &mut w.multibody_joints,
            &mut w.ccd_solver,
            Some(&mut w.query_pipeline),
            &(),
            &(),
        );
    }

    // Rebase altitude gently if the descending virtual duck approaches y < 1.0m while desktop is still airborne
    if let Some(root_h) = w.duck.handle {
        if let Some(root_y) = w.bodies.get(root_h).map(|rb| rb.translation().y) {
            if root_y < 1.0 {
                let lift_y = 3.0 - root_y;
                for &lh in &w.duck.link_handles {
                    if let Some(rb) = w.bodies.get_mut(lh) {
                        let mut p = *rb.translation();
                        p.y += lift_y;
                        rb.set_translation(p, false);
                    }
                }
            }
        }
    }

    Ok(snapshot_world(w))
}

#[tauri::command]
pub fn flight_core_stop(state: State<'_, DesktopFlightCoreState>) -> bool {
    let mut inner = state
        .inner
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    inner.active.take().is_some()
}

#[tauri::command]
pub fn flight_core_reload_config(
    app: AppHandle,
    state: State<'_, DesktopFlightCoreState>,
) -> Result<String, String> {
    let mut inner = state
        .inner
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let (root, cfg, _) = ensure_assets_loaded(&app, &mut inner, true)?;
    Ok(format!(
        "[FLIGHT CORE] Da nap lai config.toml tu {} (dry={:.3}kg, boot={:.1}N, back={:.1}N)",
        root.display(),
        cfg.robot_dry_mass_kg,
        cfg.boot_max_thrust_each_n,
        cfg.back_max_thrust_each_n
    ))
}

fn clips_dir_for(app: &AppHandle, state: &DesktopFlightCoreState) -> Option<PathBuf> {
    let inner = state
        .inner
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let root = inner
        .physics_root
        .clone()
        .or_else(|| find_physics_root(app))?;
    Some(root.join("character_microduck").join("flight_clips"))
}

#[tauri::command]
pub fn flight_core_list_clips(
    app: AppHandle,
    state: State<'_, DesktopFlightCoreState>,
) -> Vec<FlightClipSummary> {
    let Some(dir) = clips_dir_for(&app, &state) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for path in list_flight_clip_files(&dir) {
        let Ok(text) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or_default()
            .to_string();
        let name = v
            .get("name")
            .and_then(|x| x.as_str())
            .unwrap_or(file_name.trim_end_matches(".duckflight.json"))
            .to_string();
        let mode = v
            .get("mode")
            .and_then(|x| x.as_str())
            .unwrap_or("JetpackFlight")
            .to_string();
        let duration_s = v.get("durationS").and_then(|x| x.as_f64()).unwrap_or(0.0) as f32;
        let frame_count = v
            .get("frameCount")
            .and_then(|x| x.as_u64())
            .unwrap_or(0) as usize;
        let wind_mps = v.get("windMps").and_then(|x| x.as_f64()).unwrap_or(0.0) as f32;
        out.push(FlightClipSummary {
            name,
            file_name,
            mode,
            duration_s,
            frame_count,
            wind_mps,
        });
    }
    out
}

#[tauri::command]
pub fn flight_core_load_clip(
    app: AppHandle,
    state: State<'_, DesktopFlightCoreState>,
    clip_name: String,
) -> Result<String, String> {
    let dir = clips_dir_for(&app, &state)
        .ok_or_else(|| "[FLIGHT CORE] Khong tim thay thu muc flight_clips".to_string())?;
    let clean = clip_name
        .trim()
        .trim_end_matches(".duckflight.json")
        .replace(['/', '\\', '.'], "");
    if clean.is_empty() {
        return Err("[FLIGHT CORE] Ten clip khong hop le.".to_string());
    }
    let path: PathBuf = dir.join(format!("{clean}.duckflight.json"));
    if !path.is_file() {
        return Err(format!(
            "[FLIGHT CORE] Khong tim thay clip {}",
            path.display()
        ));
    }
    std::fs::read_to_string(&path)
        .map_err(|e| format!("[FLIGHT CORE] Loi doc clip {}: {e}", path.display()))
}

#[tauri::command]
pub async fn flight_core_run_calibration(
    app: AppHandle,
    state: State<'_, DesktopFlightCoreState>,
    req: HeadlessCalibrationRequest,
) -> Result<String, String> {
    let (root, mut cfg, cad) = {
        let mut inner = state
            .inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        ensure_assets_loaded(&app, &mut inner, true)?
    };

    cfg.back_enabled = req.back_jetpack;
    cfg.boot_enabled = req.boot_thrusters;
    cfg.bamboo_enabled = req.bamboo_copter;
    cfg.wings_enabled = req.mini_wings;
    cfg.parachute_enabled = req.parachute;
    cfg.roller_skates_enabled = req.roller_skates;

    let profile_path = root
        .join("character_microduck")
        .join("desktop_physics_profile.json");

    tauri::async_runtime::spawn_blocking(move || {
        let wind_mps = (req.wind_kmh.max(0.0) / 3.6).clamp(0.0, 45.0);
        let az_deg = compass_deg_to_sim_azimuth_deg(req.wind_dir_deg);
        let wind_cal = run_wind_calibration_sweep(
            &cfg,
            cad.as_ref(),
            -req.gravity_mps2.abs().clamp(1.0, 25.0),
            wind_mps,
            az_deg,
            WindFlowMode::TurbulentDryden,
        );
        let surf_spec = GroundSurface::Concrete.spec();
        let profile = DesktopPhysicsProfile {
            exported_at_unix_s: 0,
            source_surface: "Headless Rapier3D".to_string(),
            source_policy: if cfg.roller_skates_enabled {
                "roller".to_string()
            } else {
                "velstand".to_string()
            },
            gravity_mps2: req.gravity_mps2.abs().clamp(1.0, 25.0),
            desktop_crr: if cfg.roller_skates_enabled {
                cfg.roller_skates_crr
            } else {
                surf_spec.rolling_resistance_crr.clamp(0.004, 0.12)
            },
            window_crr: (surf_spec.rolling_resistance_crr * 2.2).clamp(0.018, 0.16),
            surface_mu: req.surface_mu.clamp(0.06, 1.40),
            air_drag_scale: 1.0,
            wind_scale: 1.0,
            duck_cfg: cfg,
            wind_cal,
        };
        let _ = write_profile_to_path(&profile, &profile_path);
        std::fs::read_to_string(&profile_path)
            .map_err(|e| format!("[FLIGHT CORE] Loi doc profile sau hieu chuan: {e}"))
    })
    .await
    .map_err(|e| format!("[FLIGHT CORE] Loi luong hieu chuan: {e}"))?
}

fn write_profile_to_path(profile: &DesktopPhysicsProfile, path: &Path) -> Result<(), String> {
    if let Ok(written) = export_desktop_physics_profile(profile) {
        if written != path {
            if let Ok(txt) = std::fs::read_to_string(&written) {
                let _ = std::fs::write(path, txt);
            }
        }
        return Ok(());
    }
    Err("Khong ghi duoc desktop_physics_profile.json".to_string())
}
