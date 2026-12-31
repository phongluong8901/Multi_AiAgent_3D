use rapier3d::prelude::nalgebra::{Matrix3, Quaternion, UnitQuaternion, Vector3};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

/// Cau hinh day du cua robot 2 chan 14 khop MicroDuck + 2 ten lua chan + 2 ten lua lung
/// (doc/ghi tai `character_microduck/config.toml`).
#[derive(Clone, Debug)]
pub struct MicroDuckConfig {
    // [model]
    pub scale: f32,
    pub xml_path: String,
    pub assets_dir: String,

    // [mass]
    pub robot_dry_mass_kg: f32,
    pub thruster_hardware_mass_kg: f32,
    pub fuel_mass_kg: f32,
    pub isp_seconds: f32,
    pub battery_capacity_wh: f32,

    // [parachute] - Du khi dong hoc ram-air (tu bung khi het xang/het pin, leo lai bang khop chan!)
    pub parachute_enabled: bool,
    pub parachute_auto_deploy: bool,
    pub parachute_radius_m: f32,
    pub parachute_cd: f32,
    pub parachute_glide_ratio: f32,
    pub parachute_line_length_m: f32,

    // [back_jetpack] - 2 ong ten lua gan sau lung trunk_base
    pub back_enabled: bool,
    pub back_fixed_throttle_mode: bool,
    pub boot_thrust_share: f32,
    pub back_max_thrust_each_n: f32,
    pub back_tilt_deg: f32,
    pub back_offset_x_m: f32,
    pub back_offset_y_m: f32,
    pub back_half_spacing_z_m: f32,

    // [boot_thrusters] - 2 ong ten lua gan truc tiep tren 2 ban chan (ankle_left / ankle_right)
    pub boot_enabled: bool,
    pub boot_max_thrust_each_n: f32,
    pub boot_tilt_deg: f32,
    pub boot_offset_x_m: f32,
    pub boot_offset_y_m: f32,
    pub boot_outward_z_m: f32,

    // [bamboo_copter] - Chong chong tre gan dinh dau `jaw_soft` (100% vat ly thuc: T = Ct*rho*n^2*D^4, tau_Q = Cq*rho*n^2*D^5!)
    pub bamboo_enabled: bool,
    pub bamboo_coaxial: bool,
    pub bamboo_mass_kg: f32,
    pub bamboo_max_thrust_n: f32,
    pub bamboo_rotor_radius_m: f32,
    pub bamboo_max_rpm: f32,
    pub bamboo_offset_x_m: f32,
    pub bamboo_offset_y_m: f32,
    pub bamboo_ground_effect: bool,

    // [wings] - Canh Robot Cam 2 dot gan hai ben suon `trunk_base` (Blade-Element Airfoil Lift/Drag/Stall)
    pub wings_enabled: bool,
    pub wings_mass_kg: f32,
    pub wings_area_each_m2: f32,
    pub wings_chord_m: f32,
    pub wings_aspect_ratio: f32,
    pub wings_dihedral_deg: f32,
    pub wings_incidence_deg: f32,
    pub wings_auto_spread: bool,
    pub wings_spread_deg: f32,
    pub wings_enable_flap: bool,
    pub wings_flap_hz: f32,
    pub wings_flap_amp_deg: f32,
    pub wings_offset_x_m: f32,
    pub wings_offset_y_m: f32,
    pub wings_half_spacing_z_m: f32,

    // [aerodynamics]
    pub frontal_area_m2: f32,
    pub side_area_m2: f32,
    pub top_area_m2: f32,
    pub cd_body: f32,

    // [control] - Muc tieu & he so PID bay (ket hop khop chan dieu huong luc day!)
    pub enable_attitude_pid: bool,
    pub enable_altitude_hold: bool,
    pub enable_position_hold: bool,
    pub pilot_speed_mps: f32,
    pub spawn_x_m: f32,
    pub spawn_y_m: f32,
    pub spawn_z_m: f32,
    pub target_x_m: f32,
    pub target_y_m: f32,
    pub target_z_m: f32,
    pub target_yaw_deg: f32,
    pub kp_alt: f32,
    pub ki_alt: f32,
    pub kd_alt: f32,
    pub kp_pos: f32,
    pub ki_pos: f32,
    pub kd_pos: f32,
    pub kp_att: f32,
    pub kd_att: f32,
    pub kp_yaw: f32,
    pub kd_yaw: f32,

    // [joint_pid] - Dieu khien PID cho 14 khop (10 khop chan + 4 khop co/dau)
    pub joint_kp_leg: f32,
    pub joint_ki_leg: f32,
    pub joint_kd_leg: f32,
    pub joint_kp_head: f32,
    pub joint_ki_head: f32,
    pub joint_kd_head: f32,
    pub max_joint_torque_nm: f32,
    pub joint_damping: f32,
    pub joint_armature: f32,

    // [balance_pid] - Bo can bang than bang IMU (Pitch / Roll)
    pub enable_balance_pid: bool,
    pub balance_kp_pitch: f32,
    pub balance_ki_pitch: f32,
    pub balance_kd_pitch: f32,
    pub balance_kp_roll: f32,
    pub balance_ki_roll: f32,
    pub balance_kd_roll: f32,

    // [gait] - Dang dung & chu ky buoc chan
    pub stand_crouch_rad: f32,
    pub walk_freq_hz: f32,
    pub walk_stride_rad: f32,
    pub walk_roll_rad: f32,
    pub walk_lift_rad: f32,

    // [roller_skates] - Banh xe Patin & ket hop ONNX song song phu kien
    pub roller_skates_enabled: bool,
    pub roller_skates_mass_kg: f32,
    pub roller_skates_crr: f32,
    pub roller_skates_lateral_mu: f32,
    pub allow_onnx_with_accessories: bool,
}

impl Default for MicroDuckConfig {
    fn default() -> Self {
        Self {
            scale: 1.0,
            xml_path: "character_microduck/robot_groundcontact.xml".to_string(),
            assets_dir: "character_microduck/assets".to_string(),

            robot_dry_mass_kg: 0.737243,
            thruster_hardware_mass_kg: 0.085,
            fuel_mass_kg: 0.250,
            isp_seconds: 140.0,
            battery_capacity_wh: 4.5,

            parachute_enabled: true,
            parachute_auto_deploy: true,
            parachute_radius_m: 0.58,
            parachute_cd: 1.45,
            parachute_glide_ratio: 1.15,
            parachute_line_length_m: 0.58,

            back_enabled: true,
            back_fixed_throttle_mode: false,
            boot_thrust_share: 0.72,
            back_max_thrust_each_n: 7.5,
            back_tilt_deg: 16.0,
            back_offset_x_m: -0.062,
            back_offset_y_m: -0.008,
            back_half_spacing_z_m: 0.020,

            boot_enabled: true,
            boot_max_thrust_each_n: 8.5,
            boot_tilt_deg: 0.0,
            boot_offset_x_m: 0.004,
            boot_offset_y_m: -0.016,
            boot_outward_z_m: 0.022,

            bamboo_enabled: false,
            bamboo_coaxial: true,
            bamboo_mass_kg: 0.065,
            bamboo_max_thrust_n: 16.5,
            bamboo_rotor_radius_m: 0.145,
            bamboo_max_rpm: 8500.0,
            bamboo_offset_x_m: 0.016,
            bamboo_offset_y_m: 0.041,
            bamboo_ground_effect: true,

            wings_enabled: false,
            wings_mass_kg: 0.048,
            wings_area_each_m2: 0.026,
            wings_chord_m: 0.090,
            wings_aspect_ratio: 3.2,
            wings_dihedral_deg: 14.0,
            wings_incidence_deg: 8.0,
            wings_auto_spread: true,
            wings_spread_deg: 85.0,
            wings_enable_flap: true,
            wings_flap_hz: 7.2,
            wings_flap_amp_deg: 40.0,
            wings_offset_x_m: -0.008,
            wings_offset_y_m: 0.014,
            wings_half_spacing_z_m: 0.036,

            frontal_area_m2: 0.028,
            side_area_m2: 0.032,
            top_area_m2: 0.020,
            cd_body: 0.88,

            enable_attitude_pid: true,
            enable_altitude_hold: true,
            enable_position_hold: true,
            pilot_speed_mps: 2.5,
            spawn_x_m: 0.0,
            spawn_y_m: 0.138,
            spawn_z_m: 0.0,
            target_x_m: 0.0,
            target_y_m: 1.2,
            target_z_m: 0.0,
            target_yaw_deg: 0.0,
            kp_alt: 5.5,
            ki_alt: 1.4,
            kd_alt: 3.6,
            kp_pos: 2.4,
            ki_pos: 0.45,
            kd_pos: 2.2,
            kp_att: 1.9,
            kd_att: 0.38,
            kp_yaw: 1.2,
            kd_yaw: 0.26,

            joint_kp_leg: 3.8,
            joint_ki_leg: 1.6,
            joint_kd_leg: 0.18,
            joint_kp_head: 1.5,
            joint_ki_head: 0.6,
            joint_kd_head: 0.08,
            max_joint_torque_nm: 0.96,
            joint_damping: 0.053,
            joint_armature: 0.0018,

            enable_balance_pid: true,
            balance_kp_pitch: 0.55,
            balance_ki_pitch: 0.25,
            balance_kd_pitch: 0.08,
            balance_kp_roll: 0.50,
            balance_ki_roll: 0.20,
            balance_kd_roll: 0.07,

            stand_crouch_rad: 0.22,
            walk_freq_hz: 1.35,
            walk_stride_rad: 0.20,
            walk_roll_rad: 0.09,
            walk_lift_rad: 0.24,

            roller_skates_enabled: false,
            roller_skates_mass_kg: 0.055,
            roller_skates_crr: 0.012,
            roller_skates_lateral_mu: 0.78,
            allow_onnx_with_accessories: true,
        }
    }
}

/// Tim duong dan tuong doi (uu tien CWD, fallback tim nguoc tu thu muc chua file .exe)
pub fn resolve_character_path(rel_or_abs: &str) -> PathBuf {
    let p = PathBuf::from(rel_or_abs);
    if p.is_absolute() || p.exists() {
        return p;
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent();
        for _ in 0..4 {
            if let Some(dir) = cur {
                let cand = dir.join(rel_or_abs);
                if cand.exists() {
                    return cand;
                }
                cur = dir.parent();
            } else {
                break;
            }
        }
    }
    p
}

pub const DEFAULT_CONFIG_REL_PATH: &str = "character_microduck/config.toml";

impl MicroDuckConfig {
    pub fn load_default() -> (Self, String) {
        let path = resolve_character_path(DEFAULT_CONFIG_REL_PATH);
        match Self::load_from_file(&path) {
            Ok(cfg) => (
                cfg,
                format!("[CONFIG] Loaded {}", path.display()),
            ),
            Err(e) => (
                Self::default(),
                format!("[WARN] Using default MicroDuck config ({})", e),
            ),
        }
    }

    pub fn load_from_file(path: &Path) -> Result<Self, String> {
        let raw = fs::read_to_string(path)
            .map_err(|e| format!("Khong doc duoc {}: {}", path.display(), e))?;
        let mut cfg = Self::default();
        let mut section = String::new();

        for line in raw.lines() {
            // Cat comment `# ...` (tru khi nam trong dau ngoac kep)
            let clean = strip_toml_comment(line).trim();
            if clean.is_empty() {
                continue;
            }
            if clean.starts_with('[') && clean.ends_with(']') {
                section = clean[1..clean.len() - 1].trim().to_ascii_lowercase();
                continue;
            }
            let Some((k_raw, v_raw)) = clean.split_once('=') else {
                continue;
            };
            let key = k_raw.trim().to_ascii_lowercase();
            let val = v_raw.trim();

            let parse_f32 = |s: &str| s.parse::<f32>().ok();
            let parse_bool = |s: &str| match s.to_ascii_lowercase().as_str() {
                "true" | "1" | "yes" => Some(true),
                "false" | "0" | "no" => Some(false),
                _ => None,
            };
            let parse_str = |s: &str| {
                if (s.starts_with('"') && s.ends_with('"') && s.len() >= 2)
                    || (s.starts_with('\'') && s.ends_with('\'') && s.len() >= 2)
                {
                    s[1..s.len() - 1].to_string()
                } else {
                    s.to_string()
                }
            };

            match (section.as_str(), key.as_str()) {
                ("model", "scale") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.scale = v.clamp(0.25, 5.0);
                    }
                }
                ("model", "xml_path") => cfg.xml_path = parse_str(val),
                ("model", "assets_dir") => cfg.assets_dir = parse_str(val),

                ("mass", "robot_dry_mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.robot_dry_mass_kg = v.max(0.05);
                    }
                }
                ("mass", "thruster_hardware_mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.thruster_hardware_mass_kg = v.max(0.0);
                    }
                }
                ("mass", "fuel_mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.fuel_mass_kg = v.max(0.0);
                    }
                }
                ("mass", "isp_seconds") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.isp_seconds = v.max(20.0);
                    }
                }
                ("mass", "battery_capacity_wh") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.battery_capacity_wh = v.clamp(0.2, 100.0);
                    }
                }

                ("parachute", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.parachute_enabled = v;
                    }
                }
                ("parachute", "auto_deploy") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.parachute_auto_deploy = v;
                    }
                }
                ("parachute", "radius_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.parachute_radius_m = v.clamp(0.20, 1.50);
                    }
                }
                ("parachute", "cd") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.parachute_cd = v.clamp(0.5, 2.5);
                    }
                }
                ("parachute", "glide_ratio") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.parachute_glide_ratio = v.clamp(0.0, 3.0);
                    }
                }
                ("parachute", "line_length_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.parachute_line_length_m = v.clamp(0.25, 1.50);
                    }
                }

                ("back_jetpack", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.back_enabled = v;
                    }
                }
                ("back_jetpack", "fixed_throttle_mode") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.back_fixed_throttle_mode = v;
                    }
                }
                ("back_jetpack", "boot_thrust_share") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_thrust_share = v.clamp(0.15, 1.0);
                    }
                }
                ("back_jetpack", "max_thrust_each_n") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.back_max_thrust_each_n = v.max(0.0);
                    }
                }
                ("back_jetpack", "tilt_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.back_tilt_deg = v.clamp(-60.0, 90.0);
                    }
                }
                ("back_jetpack", "offset_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.back_offset_x_m = v;
                    }
                }
                ("back_jetpack", "offset_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.back_offset_y_m = v;
                    }
                }
                ("back_jetpack", "half_spacing_z_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.back_half_spacing_z_m = v.abs();
                    }
                }

                ("boot_thrusters", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.boot_enabled = v;
                    }
                }
                ("boot_thrusters", "max_thrust_each_n") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_max_thrust_each_n = v.max(0.0);
                    }
                }
                ("boot_thrusters", "tilt_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_tilt_deg = v.clamp(-45.0, 45.0);
                    }
                }
                ("boot_thrusters", "offset_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_offset_x_m = v;
                    }
                }
                ("boot_thrusters", "offset_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_offset_y_m = v;
                    }
                }
                ("boot_thrusters", "outward_z_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.boot_outward_z_m = v.abs();
                    }
                }

                ("bamboo_copter", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.bamboo_enabled = v;
                    }
                }
                ("bamboo_copter", "coaxial") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.bamboo_coaxial = v;
                    }
                }
                ("bamboo_copter", "mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_mass_kg = v.max(0.0);
                    }
                }
                ("bamboo_copter", "max_thrust_n") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_max_thrust_n = v.max(0.0);
                    }
                }
                ("bamboo_copter", "rotor_radius_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_rotor_radius_m = v.clamp(0.03, 0.45);
                    }
                }
                ("bamboo_copter", "max_rpm") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_max_rpm = v.clamp(500.0, 42000.0);
                    }
                }
                ("bamboo_copter", "offset_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_offset_x_m = v;
                    }
                }
                ("bamboo_copter", "offset_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.bamboo_offset_y_m = v;
                    }
                }
                ("bamboo_copter", "enable_ground_effect") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.bamboo_ground_effect = v;
                    }
                }

                ("wings", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.wings_enabled = v;
                    }
                }
                ("wings", "mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_mass_kg = v.max(0.0);
                    }
                }
                ("wings", "area_each_m2") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_area_each_m2 = v.clamp(0.002, 0.50);
                    }
                }
                ("wings", "chord_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_chord_m = v.clamp(0.02, 0.50);
                    }
                }
                ("wings", "aspect_ratio") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_aspect_ratio = v.clamp(1.0, 16.0);
                    }
                }
                ("wings", "dihedral_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_dihedral_deg = v.clamp(-20.0, 35.0);
                    }
                }
                ("wings", "incidence_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_incidence_deg = v.clamp(-15.0, 30.0);
                    }
                }
                ("wings", "auto_spread") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.wings_auto_spread = v;
                    }
                }
                ("wings", "spread_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_spread_deg = v.clamp(0.0, 95.0);
                    }
                }
                ("wings", "enable_flap") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.wings_enable_flap = v;
                    }
                }
                ("wings", "flap_hz") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_flap_hz = v.clamp(0.0, 12.0);
                    }
                }
                ("wings", "flap_amp_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_flap_amp_deg = v.clamp(0.0, 60.0);
                    }
                }
                ("wings", "offset_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_offset_x_m = v;
                    }
                }
                ("wings", "offset_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_offset_y_m = v;
                    }
                }
                ("wings", "half_spacing_z_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.wings_half_spacing_z_m = v.abs();
                    }
                }

                ("aerodynamics", "frontal_area_m2") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.frontal_area_m2 = v.max(0.001);
                    }
                }
                ("aerodynamics", "side_area_m2") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.side_area_m2 = v.max(0.001);
                    }
                }
                ("aerodynamics", "top_area_m2") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.top_area_m2 = v.max(0.001);
                    }
                }
                ("aerodynamics", "cd_body") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.cd_body = v.clamp(0.1, 3.0);
                    }
                }

                ("control", "enable_attitude_pid") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.enable_attitude_pid = v;
                    }
                }
                ("control", "enable_altitude_hold") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.enable_altitude_hold = v;
                    }
                }
                ("control", "enable_position_hold") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.enable_position_hold = v;
                    }
                }
                ("control", "pilot_speed_mps") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.pilot_speed_mps = v.clamp(0.4, 8.0);
                    }
                }
                ("control", "spawn_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.spawn_x_m = v;
                    }
                }
                ("control", "spawn_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.spawn_y_m = v;
                    }
                }
                ("control", "spawn_z_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.spawn_z_m = v;
                    }
                }
                ("control", "target_x_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.target_x_m = v;
                    }
                }
                ("control", "target_y_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.target_y_m = v;
                    }
                }
                ("control", "target_z_m") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.target_z_m = v;
                    }
                }
                ("control", "target_yaw_deg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.target_yaw_deg = v;
                    }
                }
                ("control", "kp_alt") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kp_alt = v.max(0.0);
                    }
                }
                ("control", "ki_alt") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.ki_alt = v.max(0.0);
                    }
                }
                ("control", "kd_alt") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kd_alt = v.max(0.0);
                    }
                }
                ("control", "kp_pos") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kp_pos = v.max(0.0);
                    }
                }
                ("control", "ki_pos") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.ki_pos = v.max(0.0);
                    }
                }
                ("control", "kd_pos") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kd_pos = v.max(0.0);
                    }
                }
                ("control", "kp_att") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kp_att = v.max(0.0);
                    }
                }
                ("control", "kd_att") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kd_att = v.max(0.0);
                    }
                }
                ("control", "kp_yaw") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kp_yaw = v.max(0.0);
                    }
                }
                ("control", "kd_yaw") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.kd_yaw = v.max(0.0);
                    }
                }

                ("joint_pid", "kp_leg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_kp_leg = v.clamp(0.0, 25.0);
                    }
                }
                ("joint_pid", "ki_leg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_ki_leg = v.clamp(0.0, 20.0);
                    }
                }
                ("joint_pid", "kd_leg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_kd_leg = v.clamp(0.0, 2.0);
                    }
                }
                ("joint_pid", "kp_head") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_kp_head = v.clamp(0.0, 20.0);
                    }
                }
                ("joint_pid", "ki_head") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_ki_head = v.clamp(0.0, 15.0);
                    }
                }
                ("joint_pid", "kd_head") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_kd_head = v.clamp(0.0, 2.0);
                    }
                }
                ("joint_pid", "max_torque_nm") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.max_joint_torque_nm = v.clamp(0.05, 8.0);
                    }
                }
                ("joint_pid", "damping") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_damping = v.clamp(0.0, 1.0);
                    }
                }
                ("joint_pid", "armature") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.joint_armature = v.clamp(0.0002, 0.02);
                    }
                }

                ("balance_pid", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.enable_balance_pid = v;
                    }
                }
                ("balance_pid", "kp_pitch") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_kp_pitch = v.clamp(0.0, 5.0);
                    }
                }
                ("balance_pid", "ki_pitch") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_ki_pitch = v.clamp(0.0, 5.0);
                    }
                }
                ("balance_pid", "kd_pitch") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_kd_pitch = v.clamp(0.0, 2.0);
                    }
                }
                ("balance_pid", "kp_roll") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_kp_roll = v.clamp(0.0, 5.0);
                    }
                }
                ("balance_pid", "ki_roll") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_ki_roll = v.clamp(0.0, 5.0);
                    }
                }
                ("balance_pid", "kd_roll") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.balance_kd_roll = v.clamp(0.0, 2.0);
                    }
                }

                ("gait", "stand_crouch_rad") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.stand_crouch_rad = v.clamp(0.0, 0.9);
                    }
                }
                ("gait", "walk_freq_hz") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.walk_freq_hz = v.clamp(0.3, 4.0);
                    }
                }
                ("gait", "walk_stride_rad") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.walk_stride_rad = v.clamp(0.0, 0.7);
                    }
                }
                ("gait", "walk_roll_rad") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.walk_roll_rad = v.clamp(0.0, 0.35);
                    }
                }
                ("gait", "walk_lift_rad") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.walk_lift_rad = v.clamp(0.0, 0.8);
                    }
                }
                ("roller_skates", "enabled") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.roller_skates_enabled = v;
                    }
                }
                ("roller_skates", "mass_kg") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.roller_skates_mass_kg = v.clamp(0.0, 0.5);
                    }
                }
                ("roller_skates", "crr") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.roller_skates_crr = v.clamp(0.002, 0.25);
                    }
                }
                ("roller_skates", "lateral_mu") => {
                    if let Some(v) = parse_f32(val) {
                        cfg.roller_skates_lateral_mu = v.clamp(0.05, 1.5);
                    }
                }
                ("roller_skates", "allow_onnx_with_accessories") => {
                    if let Some(v) = parse_bool(val) {
                        cfg.allow_onnx_with_accessories = v;
                    }
                }
                _ => {}
            }
        }

        Ok(cfg)
    }

    pub fn save_default(&self) -> Result<PathBuf, String> {
        let path = resolve_character_path(DEFAULT_CONFIG_REL_PATH);
        self.save_to_file(&path)?;
        Ok(path)
    }

    pub fn save_to_file(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let body = format!(
            "# MicroDuck 3D 14-DOF Articulated Bipedal + 4 Rockets (character_microduck/config.toml)\n\
             # Chinh sua truc tiep roi bam \"Nap lai config.toml\" trong Inspector.\n\n\
             [model]\n\
             scale = {:.4}\n\
             xml_path = \"{}\"\n\
             assets_dir = \"{}\"\n\n\
             [mass]\n\
             robot_dry_mass_kg = {:.6}\n\
             thruster_hardware_mass_kg = {:.4}\n\
             fuel_mass_kg = {:.4}\n\
             isp_seconds = {:.2}\n\
             battery_capacity_wh = {:.2}\n\n\
             [parachute]\n\
             enabled = {}\n\
             auto_deploy = {}\n\
             radius_m = {:.3}\n\
             cd = {:.2}\n\
             glide_ratio = {:.2}\n\
             line_length_m = {:.3}\n\n\
             [back_jetpack]\n\
             enabled = {}\n\
             fixed_throttle_mode = {}\n\
             boot_thrust_share = {:.2}\n\
             max_thrust_each_n = {:.3}\n\
             tilt_deg = {:.2}\n\
             offset_x_m = {:.4}\n\
             offset_y_m = {:.4}\n\
             half_spacing_z_m = {:.4}\n\n\
             [boot_thrusters]\n\
             enabled = {}\n\
             max_thrust_each_n = {:.3}\n\
             tilt_deg = {:.2}\n\
             offset_x_m = {:.4}\n\
             offset_y_m = {:.4}\n\
             outward_z_m = {:.4}\n\n\
             [bamboo_copter]\n\
             enabled = {}\n\
             coaxial = {}\n\
             mass_kg = {:.4}\n\
             max_thrust_n = {:.3}\n\
             rotor_radius_m = {:.4}\n\
             max_rpm = {:.1}\n\
             offset_x_m = {:.4}\n\
             offset_y_m = {:.4}\n\
             enable_ground_effect = {}\n\n\
             [wings]\n\
             enabled = {}\n\
             mass_kg = {:.4}\n\
             area_each_m2 = {:.4}\n\
             chord_m = {:.4}\n\
             aspect_ratio = {:.2}\n\
             dihedral_deg = {:.2}\n\
             incidence_deg = {:.2}\n\
             auto_spread = {}\n\
             spread_deg = {:.2}\n\
             enable_flap = {}\n\
             flap_hz = {:.2}\n\
             flap_amp_deg = {:.1}\n\
             offset_x_m = {:.4}\n\
             offset_y_m = {:.4}\n\
             half_spacing_z_m = {:.4}\n\n\
             [aerodynamics]\n\
             frontal_area_m2 = {:.4}\n\
             side_area_m2 = {:.4}\n\
             top_area_m2 = {:.4}\n\
             cd_body = {:.3}\n\n\
             [control]\n\
             enable_attitude_pid = {}\n\
             enable_altitude_hold = {}\n\
             enable_position_hold = {}\n\
             spawn_x_m = {:.4}\n\
             spawn_y_m = {:.4}\n\
             spawn_z_m = {:.4}\n\
             target_x_m = {:.4}\n\
             target_y_m = {:.4}\n\
             target_z_m = {:.4}\n\
             target_yaw_deg = {:.2}\n\
             kp_alt = {:.3}\n\
             ki_alt = {:.3}\n\
             kd_alt = {:.3}\n\
             kp_pos = {:.3}\n\
             ki_pos = {:.3}\n\
             kd_pos = {:.3}\n\
             kp_att = {:.3}\n\
             kd_att = {:.3}\n\
             kp_yaw = {:.3}\n\
             kd_yaw = {:.3}\n\n\
             [joint_pid]\n\
             kp_leg = {:.3}\n\
             ki_leg = {:.3}\n\
             kd_leg = {:.3}\n\
             kp_head = {:.3}\n\
             ki_head = {:.3}\n\
             kd_head = {:.3}\n\
             max_torque_nm = {:.3}\n\
             damping = {:.4}\n\
             armature = {:.5}\n\n\
             [balance_pid]\n\
             enabled = {}\n\
             kp_pitch = {:.3}\n\
             ki_pitch = {:.3}\n\
             kd_pitch = {:.3}\n\
             kp_roll = {:.3}\n\
             ki_roll = {:.3}\n\
             kd_roll = {:.3}\n\n\
             [gait]\n\
             stand_crouch_rad = {:.3}\n\
             walk_freq_hz = {:.3}\n\
             walk_stride_rad = {:.3}\n\
             walk_roll_rad = {:.3}\n\
             walk_lift_rad = {:.3}\n\n\
             [roller_skates]\n\
             enabled = {}\n\
             mass_kg = {:.4}\n\
             crr = {:.4}\n\
             lateral_mu = {:.3}\n\
             allow_onnx_with_accessories = {}\n",
            self.scale,
            self.xml_path,
            self.assets_dir,
            self.robot_dry_mass_kg,
            self.thruster_hardware_mass_kg,
            self.fuel_mass_kg,
            self.isp_seconds,
            self.battery_capacity_wh,
            self.parachute_enabled,
            self.parachute_auto_deploy,
            self.parachute_radius_m,
            self.parachute_cd,
            self.parachute_glide_ratio,
            self.parachute_line_length_m,
            self.back_enabled,
            self.back_fixed_throttle_mode,
            self.boot_thrust_share,
            self.back_max_thrust_each_n,
            self.back_tilt_deg,
            self.back_offset_x_m,
            self.back_offset_y_m,
            self.back_half_spacing_z_m,
            self.boot_enabled,
            self.boot_max_thrust_each_n,
            self.boot_tilt_deg,
            self.boot_offset_x_m,
            self.boot_offset_y_m,
            self.boot_outward_z_m,
            self.bamboo_enabled,
            self.bamboo_coaxial,
            self.bamboo_mass_kg,
            self.bamboo_max_thrust_n,
            self.bamboo_rotor_radius_m,
            self.bamboo_max_rpm,
            self.bamboo_offset_x_m,
            self.bamboo_offset_y_m,
            self.bamboo_ground_effect,
            self.wings_enabled,
            self.wings_mass_kg,
            self.wings_area_each_m2,
            self.wings_chord_m,
            self.wings_aspect_ratio,
            self.wings_dihedral_deg,
            self.wings_incidence_deg,
            self.wings_auto_spread,
            self.wings_spread_deg,
            self.wings_enable_flap,
            self.wings_flap_hz,
            self.wings_flap_amp_deg,
            self.wings_offset_x_m,
            self.wings_offset_y_m,
            self.wings_half_spacing_z_m,
            self.frontal_area_m2,
            self.side_area_m2,
            self.top_area_m2,
            self.cd_body,
            self.enable_attitude_pid,
            self.enable_altitude_hold,
            self.enable_position_hold,
            self.spawn_x_m,
            self.spawn_y_m,
            self.spawn_z_m,
            self.target_x_m,
            self.target_y_m,
            self.target_z_m,
            self.target_yaw_deg,
            self.kp_alt,
            self.ki_alt,
            self.kd_alt,
            self.kp_pos,
            self.ki_pos,
            self.kd_pos,
            self.kp_att,
            self.kd_att,
            self.kp_yaw,
            self.kd_yaw,
            self.joint_kp_leg,
            self.joint_ki_leg,
            self.joint_kd_leg,
            self.joint_kp_head,
            self.joint_ki_head,
            self.joint_kd_head,
            self.max_joint_torque_nm,
            self.joint_damping,
            self.joint_armature,
            self.enable_balance_pid,
            self.balance_kp_pitch,
            self.balance_ki_pitch,
            self.balance_kd_pitch,
            self.balance_kp_roll,
            self.balance_ki_roll,
            self.balance_kd_roll,
            self.stand_crouch_rad,
            self.walk_freq_hz,
            self.walk_stride_rad,
            self.walk_roll_rad,
            self.walk_lift_rad,
            self.roller_skates_enabled,
            self.roller_skates_mass_kg,
            self.roller_skates_crr,
            self.roller_skates_lateral_mu,
            self.allow_onnx_with_accessories,
        );
        fs::write(path, body)
            .map_err(|e| format!("Khong ghi duoc {}: {}", path.display(), e))
    }
}

fn strip_toml_comment(line: &str) -> &str {
    let mut in_quotes = false;
    for (idx, ch) in line.char_indices() {
        match ch {
            '"' => in_quotes = !in_quotes,
            '#' if !in_quotes => return &line[..idx],
            _ => {}
        }
    }
    line
}

/// Nhom tam giac CAD da gop theo vat lieu (duoc nap truc tiep tu STL + XML)
#[derive(Clone, Debug)]
pub struct DuckCadMeshGroup {
    pub material_name: String,
    pub rgba: [f32; 4],
    pub metallic: f32,
    pub roughness: f32,
    pub emissive_amber: bool,
    pub positions: Vec<[f32; 3]>,
    pub normals: Vec<[f32; 3]>,
}

/// Thong so 1 link (than cung) trong cay dong hoc 15 link cua MicroDuck
#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct DuckLinkSpec {
    pub name: String,
    pub parent_idx: Option<usize>,
    /// Vi tri & huong cuc bo so voi link cha trong he MuJoCo cua link cha
    pub local_pos_mj: [f32; 3],
    pub local_quat_mj: [f32; 4], // [w, x, y, z]
    /// Vi tri & huong o tu the nghi (q=0) trong he Bevy (+X tien, +Y len, +Z phai), goc tai trunk_base
    pub rest_world_pos_bevy: [f32; 3],
    pub rest_world_quat_bevy: [f32; 4], // [x, y, z, w]
    pub mass_kg: f32,
    pub com_local_mj: [f32; 3],
    pub inertia_diag_local_mj: [f32; 3],
    /// Nhom luoi STL thuoc rieng link nay (toa do cuc bo MuJoCo cua chinh link do)
    pub mesh_groups: Vec<DuckCadMeshGroup>,
    /// Hop va cham (AABB) tinh chinh xac tu luoi STL / collision cua link trong toa do cuc bo link
    pub collider_center_local_mj: [f32; 3],
    pub collider_half_extents_local_mj: [f32; 3],
    pub is_foot: bool,
    pub has_collision: bool,
}

/// Thong so 1 khop ban le (hinge joint) trong 14 khop cua MicroDuck
#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct DuckJointSpec {
    pub name: String,
    pub parent_link_idx: usize,
    pub child_link_idx: usize,
    pub axis_local_mj: [f32; 3],
    /// Truc xoay cua khop trong he toa do Bevy (+X tien, +Y len, +Z phai) tai tu the nghi q = 0
    pub rest_axis_bevy: [f32; 3],
    pub range_min_rad: f32,
    pub range_max_rad: f32,
    pub is_head_joint: bool,
}

/// Toan bo cum CAD + Cay dong hoc 15 link / 14 khop cua MicroDuck o ti le 1:1
#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct DuckCadAssembly {
    pub mesh_groups: Vec<DuckCadMeshGroup>,
    pub links: Vec<DuckLinkSpec>,
    pub joints: Vec<DuckJointSpec>,
    pub xml_total_mass_kg: f32,
    pub xml_link_count: usize,
    pub loaded_geom_count: usize,
    pub total_triangles: usize,
    pub com_mj: [f32; 3],
    pub min_local: [f32; 3],
    pub max_local: [f32; 3],
    pub inertia_diag_bevy: [f32; 3],
    pub sole_bottom_y: f32,
    /// Khoang cach thang dung tu goc `trunk_base` xuong day ban chan (`sole_left`/`sole_right`) o q=0
    pub trunk_to_sole_y: f32,
}

#[allow(dead_code)]
impl DuckCadAssembly {
    pub fn half_extents(&self) -> [f32; 3] {
        [
            ((self.max_local[0] - self.min_local[0]) * 0.5).max(0.04),
            ((self.max_local[1] - self.min_local[1]) * 0.5).max(0.08),
            ((self.max_local[2] - self.min_local[2]) * 0.5).max(0.04),
        ]
    }

    pub fn height_m(&self) -> f32 {
        (self.max_local[1] - self.min_local[1]).max(0.1)
    }

    pub fn width_m(&self) -> f32 {
        (self.max_local[2] - self.min_local[2]).max(0.05)
    }

    pub fn length_m(&self) -> f32 {
        (self.max_local[0] - self.min_local[0]).max(0.05)
    }
}

#[derive(Clone, Debug)]
struct LinkInertial {
    mass: f32,
    world_com_mj: Vector3<f32>,
    world_rot_mj: UnitQuaternion<f32>,
    full_inertia_mj: [f32; 6], // ixx, iyy, izz, ixy, ixz, iyz
}

/// Chuyen vector tu he MuJoCo (+X tien, +Y trai, +Z len) -> Bevy/Rapier (+X tien, +Y len, -Z trai, +Z phai)
/// Phep quay thuan RotX(-90 deg), det = +1 (giu nguyen chieu phap tuyen tam giac).
#[inline]
fn mj_to_bevy_vec(v: Vector3<f32>) -> [f32; 3] {
    [v.x, v.z, -v.y]
}

fn parse_vec3(s: &str, default: Vector3<f32>) -> Vector3<f32> {
    let mut it = s.split_whitespace().filter_map(|t| t.parse::<f32>().ok());
    match (it.next(), it.next(), it.next()) {
        (Some(x), Some(y), Some(z)) => Vector3::new(x, y, z),
        _ => default,
    }
}

/// MuJoCo quat format: "w x y z"
fn parse_mj_quat(s: &str) -> UnitQuaternion<f32> {
    let mut it = s.split_whitespace().filter_map(|t| t.parse::<f32>().ok());
    match (it.next(), it.next(), it.next(), it.next()) {
        (Some(w), Some(x), Some(y), Some(z)) => {
            UnitQuaternion::from_quaternion(Quaternion::new(w, x, y, z))
        }
        _ => UnitQuaternion::identity(),
    }
}

fn parse_rgba(s: &str) -> [f32; 4] {
    let mut it = s.split_whitespace().filter_map(|t| t.parse::<f32>().ok());
    [
        it.next().unwrap_or(0.82),
        it.next().unwrap_or(0.82),
        it.next().unwrap_or(0.82),
        it.next().unwrap_or(1.0),
    ]
}

fn parse_fullinertia(s: &str) -> [f32; 6] {
    let mut it = s.split_whitespace().filter_map(|t| t.parse::<f32>().ok());
    [
        it.next().unwrap_or(1e-5),
        it.next().unwrap_or(1e-5),
        it.next().unwrap_or(1e-5),
        it.next().unwrap_or(0.0),
        it.next().unwrap_or(0.0),
        it.next().unwrap_or(0.0),
    ]
}

fn extract_xml_attrs(tag_body: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let bytes = tag_body.as_bytes();
    let len = bytes.len();
    let mut i = 0usize;

    // Bo qua ten the dau tien
    while i < len && !bytes[i].is_ascii_whitespace() {
        i += 1;
    }

    while i < len {
        while i < len && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= len || bytes[i] == b'/' {
            break;
        }
        let key_start = i;
        while i < len && bytes[i] != b'=' && !bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        let key = tag_body[key_start..i].trim().to_string();
        while i < len && (bytes[i].is_ascii_whitespace() || bytes[i] == b'=') {
            i += 1;
        }
        if i >= len {
            break;
        }
        let quote = bytes[i];
        if quote == b'"' || quote == b'\'' {
            i += 1;
            let val_start = i;
            while i < len && bytes[i] != quote {
                i += 1;
            }
            let val = tag_body[val_start..i].to_string();
            if i < len {
                i += 1;
            }
            if !key.is_empty() {
                map.insert(key, val);
            }
        } else {
            let val_start = i;
            while i < len && !bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            let val = tag_body[val_start..i].to_string();
            if !key.is_empty() {
                map.insert(key, val);
            }
        }
    }

    map
}

fn read_binary_stl(path: &Path) -> Result<Vec<([f32; 3], [[f32; 3]; 3])>, String> {
    let data = fs::read(path)
        .map_err(|e| format!("Khong doc duoc STL {}: {}", path.display(), e))?;
    if data.len() < 84 {
        return Err(format!("STL {} qua ngan ({} bytes)", path.display(), data.len()));
    }
    let tri_count = u32::from_le_bytes([data[80], data[81], data[82], data[83]]) as usize;
    let expected = 84 + tri_count * 50;
    if data.len() < expected {
        return Err(format!(
            "STL {} thieu du lieu: {} < {}",
            path.display(),
            data.len(),
            expected
        ));
    }

    let mut tris = Vec::with_capacity(tri_count);
    let mut off = 84usize;
    for _ in 0..tri_count {
        let rf = |o: usize| f32::from_le_bytes([data[o], data[o + 1], data[o + 2], data[o + 3]]);
        let n = [rf(off), rf(off + 4), rf(off + 8)];
        let v0 = [rf(off + 12), rf(off + 16), rf(off + 20)];
        let v1 = [rf(off + 24), rf(off + 28), rf(off + 32)];
        let v2 = [rf(off + 36), rf(off + 40), rf(off + 44)];
        tris.push((n, [v0, v1, v2]));
        off += 50;
    }
    Ok(tris)
}

fn material_pbr_style(mat_name: &str, raw_rgba: [f32; 4]) -> ([f32; 4], f32, f32, bool) {
    let low = mat_name.to_ascii_lowercase();
    if low.contains("noenoeil") {
        return ([0.98, 0.68, 0.10, 1.0], 0.25, 0.28, true);
    }
    if low.contains("lens") && !low.contains("holder") {
        return ([0.04, 0.06, 0.10, 1.0], 0.68, 0.12, false);
    }
    if low.contains("seeed_bearing") || low.contains("banana_pcb") {
        return ([0.80, 0.84, 0.89, 1.0], 0.78, 0.24, false);
    }
    if low.contains("xl330") || low.contains("trunk_base") || low.contains("yaw2roll")
        || low.contains("bearing_roll") || low.contains("yaw_roll_motion")
        || low.contains("motor_support") || low.contains("m12_lens_holder")
    {
        return ([0.13, 0.15, 0.18, 1.0], 0.22, 0.48, false);
    }
    if low.contains("pcb") {
        return ([0.12, 0.48, 0.28, 1.0], 0.24, 0.45, false);
    }
    if low.contains("foot_") || low.contains("ankle_") || low.contains("jaw_material")
        || low.contains("bottom_head_shell")
    {
        return ([0.98, 0.44, 0.10, 1.0], 0.08, 0.42, false);
    }
    if low.contains("sole_") {
        return ([0.96, 0.70, 0.14, 1.0], 0.08, 0.48, false);
    }
    if low.contains("shell") || low.contains("upper_leg_") {
        return ([0.94, 0.95, 0.96, 1.0], 0.08, 0.38, false);
    }
    (raw_rgba, 0.15, 0.46, false)
}

/// Doc truc tiep file MuJoCo XML goc + toan bo file Binary STL tu `character_microduck/`
/// va lap rap chinh xac thanh cay dong hoc 15 link / 14 khop ti le 1:1.
pub fn load_microduck_cad_assembly(cfg: &MicroDuckConfig) -> Result<DuckCadAssembly, String> {
    let xml_path = resolve_character_path(&cfg.xml_path);
    let assets_dir = resolve_character_path(&cfg.assets_dir);
    let xml = fs::read_to_string(&xml_path)
        .map_err(|e| format!("Khong doc duoc {}: {}", xml_path.display(), e))?;

    struct RawLink {
        name: String,
        parent_idx: Option<usize>,
        local_pos_mj: Vector3<f32>,
        local_rot_mj: UnitQuaternion<f32>,
        world_pos_mj: Vector3<f32>,
        world_rot_mj: UnitQuaternion<f32>,
        mass_kg: f32,
        com_local_mj: Vector3<f32>,
        full_inertia_mj: [f32; 6],
    }

    struct RawLinkGeom {
        link_idx: usize,
        mesh_name: String,
        material_name: String,
        local_pos_mj: Vector3<f32>,
        local_rot_mj: UnitQuaternion<f32>,
        world_pos_mj: Vector3<f32>,
        world_rot_mj: UnitQuaternion<f32>,
        is_collision: bool,
    }

    let mut mesh_files: HashMap<String, String> = HashMap::new();
    let mut materials: HashMap<String, [f32; 4]> = HashMap::new();
    let mut link_inertials: Vec<LinkInertial> = Vec::new();
    let mut raw_links: Vec<RawLink> = Vec::new();
    let mut joints: Vec<DuckJointSpec> = Vec::new();
    let mut raw_geoms: Vec<RawLinkGeom> = Vec::new();

    // Phep quay thuan RotX(-90 deg) chuyen MuJoCo (+X tien, +Y trai, +Z len) -> Bevy (+X tien, +Y len, +Z phai)
    let q_m2b = UnitQuaternion::from_axis_angle(
        &Vector3::x_axis(),
        -std::f32::consts::FRAC_PI_2,
    );

    // Ngan xep khung toa do <body> trong MuJoCo: (link_idx_opt, world_pos_mj, world_rot_mj)
    let mut body_stack: Vec<(Option<usize>, Vector3<f32>, UnitQuaternion<f32>)> =
        vec![(None, Vector3::zeros(), UnitQuaternion::identity())];

    let bytes = xml.as_bytes();
    let len = bytes.len();
    let mut i = 0usize;

    while i < len {
        if bytes[i] != b'<' {
            i += 1;
            continue;
        }
        if xml[i..].starts_with("<!--") {
            if let Some(end_rel) = xml[i + 4..].find("-->") {
                i += 4 + end_rel + 3;
                continue;
            } else {
                break;
            }
        }
        if xml[i..].starts_with("<?") {
            if let Some(end_rel) = xml[i + 2..].find("?>") {
                i += 2 + end_rel + 2;
                continue;
            } else {
                break;
            }
        }
        let Some(close_rel) = xml[i + 1..].find('>') else {
            break;
        };
        let tag_content = xml[i + 1..i + 1 + close_rel].trim();
        i += close_rel + 2;

        if tag_content.is_empty() {
            continue;
        }
        if tag_content.starts_with('/') {
            let close_name = tag_content[1..].trim();
            if close_name == "body" && body_stack.len() > 1 {
                body_stack.pop();
            }
            continue;
        }

        let self_closing = tag_content.ends_with('/');
        let tag_name = tag_content
            .split(|c: char| c.is_ascii_whitespace() || c == '/')
            .next()
            .unwrap_or("");

        match tag_name {
            "body" => {
                let attrs = extract_xml_attrs(tag_content);
                let name = attrs
                    .get("name")
                    .cloned()
                    .unwrap_or_else(|| format!("link_{}", raw_links.len()));
                let local_pos = attrs
                    .get("pos")
                    .map(|s| parse_vec3(s, Vector3::zeros()))
                    .unwrap_or_else(Vector3::zeros);
                let local_rot = attrs
                    .get("quat")
                    .map(|s| parse_mj_quat(s))
                    .unwrap_or_else(UnitQuaternion::identity);
                let (parent_idx, p_pos, p_rot) = *body_stack.last().unwrap();
                let w_pos = p_pos + p_rot * local_pos;
                let w_rot = p_rot * local_rot;
                let link_idx = raw_links.len();
                raw_links.push(RawLink {
                    name,
                    parent_idx,
                    local_pos_mj: local_pos,
                    local_rot_mj: local_rot,
                    world_pos_mj: w_pos,
                    world_rot_mj: w_rot,
                    mass_kg: 0.01,
                    com_local_mj: Vector3::zeros(),
                    full_inertia_mj: [1e-5, 1e-5, 1e-5, 0.0, 0.0, 0.0],
                });
                if !self_closing {
                    body_stack.push((Some(link_idx), w_pos, w_rot));
                }
            }
            "joint" => {
                let attrs = extract_xml_attrs(tag_content);
                let jtype = attrs.get("type").map(|s| s.as_str()).unwrap_or("hinge");
                if jtype == "hinge" {
                    if let Some((Some(child_idx), _, _)) = body_stack.last().copied() {
                        if let Some(parent_idx) = raw_links[child_idx].parent_idx {
                            let jname = attrs
                                .get("name")
                                .cloned()
                                .unwrap_or_else(|| format!("joint_{}", joints.len()));
                            let axis = attrs
                                .get("axis")
                                .map(|s| parse_vec3(s, Vector3::z()))
                                .unwrap_or_else(Vector3::z);
                            let axis_u = if axis.norm_squared() > 1e-8 {
                                axis.normalize()
                            } else {
                                Vector3::z()
                            };
                            let (rmin, rmax) = attrs
                                .get("range")
                                .map(|s| {
                                    let mut it = s
                                        .split_whitespace()
                                        .filter_map(|t| t.parse::<f32>().ok());
                                    (it.next().unwrap_or(-1.57), it.next().unwrap_or(1.57))
                                })
                                .unwrap_or((-1.57, 1.57));
                            let world_axis_bevy =
                                q_m2b * (raw_links[child_idx].world_rot_mj * axis_u);
                            let is_head = jname.contains("neck") || jname.contains("head");
                            joints.push(DuckJointSpec {
                                name: jname,
                                parent_link_idx: parent_idx,
                                child_link_idx: child_idx,
                                axis_local_mj: [axis_u.x, axis_u.y, axis_u.z],
                                rest_axis_bevy: [
                                    world_axis_bevy.x,
                                    world_axis_bevy.y,
                                    world_axis_bevy.z,
                                ],
                                range_min_rad: rmin,
                                range_max_rad: rmax,
                                is_head_joint: is_head,
                            });
                        }
                    }
                }
            }
            "inertial" => {
                let attrs = extract_xml_attrs(tag_content);
                let mass = attrs
                    .get("mass")
                    .and_then(|s| s.parse::<f32>().ok())
                    .unwrap_or(0.0);
                let ipos = attrs
                    .get("pos")
                    .map(|s| parse_vec3(s, Vector3::zeros()))
                    .unwrap_or_else(Vector3::zeros);
                let full_i = attrs
                    .get("fullinertia")
                    .map(|s| parse_fullinertia(s))
                    .unwrap_or([1e-5, 1e-5, 1e-5, 0.0, 0.0, 0.0]);
                let (cur_idx, b_pos, b_rot) = *body_stack.last().unwrap();
                if let Some(idx) = cur_idx {
                    raw_links[idx].mass_kg = mass.max(0.002);
                    raw_links[idx].com_local_mj = ipos;
                    raw_links[idx].full_inertia_mj = full_i;
                }
                link_inertials.push(LinkInertial {
                    mass,
                    world_com_mj: b_pos + b_rot * ipos,
                    world_rot_mj: b_rot,
                    full_inertia_mj: full_i,
                });
            }
            "geom" => {
                let attrs = extract_xml_attrs(tag_content);
                let cls = attrs.get("class").map(|s| s.as_str()).unwrap_or("");
                if (cls == "visual" || cls == "collision") && attrs.contains_key("mesh") {
                    if let Some((Some(link_idx), b_pos, b_rot)) = body_stack.last().copied() {
                        let mesh_name = attrs.get("mesh").cloned().unwrap_or_default();
                        let gpos = attrs
                            .get("pos")
                            .map(|s| parse_vec3(s, Vector3::zeros()))
                            .unwrap_or_else(Vector3::zeros);
                        let grot = attrs
                            .get("quat")
                            .map(|s| parse_mj_quat(s))
                            .unwrap_or_else(UnitQuaternion::identity);
                        let mat_name = attrs
                            .get("material")
                            .cloned()
                            .unwrap_or_else(|| "default_material".to_string());
                        raw_geoms.push(RawLinkGeom {
                            link_idx,
                            mesh_name,
                            material_name: mat_name,
                            local_pos_mj: gpos,
                            local_rot_mj: grot,
                            world_pos_mj: b_pos + b_rot * gpos,
                            world_rot_mj: b_rot * grot,
                            is_collision: cls == "collision",
                        });
                    }
                }
            }
            "mesh" => {
                let attrs = extract_xml_attrs(tag_content);
                if let Some(file) = attrs.get("file") {
                    let stem = Path::new(file)
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or(file.as_str())
                        .to_string();
                    let name = attrs.get("name").cloned().unwrap_or(stem);
                    mesh_files.insert(name, file.clone());
                }
            }
            "material" => {
                let attrs = extract_xml_attrs(tag_content);
                if let Some(name) = attrs.get("name") {
                    let rgba = attrs
                        .get("rgba")
                        .map(|s| parse_rgba(s))
                        .unwrap_or([0.82, 0.82, 0.82, 1.0]);
                    materials.insert(name.clone(), rgba);
                }
            }
            _ => {}
        }
    }

    // 1. Tinh trong tam CoM tong hop & Tensor quan tinh tong hop (Dinh ly truc song song)
    let mut total_mass = 0.0_f32;
    let mut weighted_com = Vector3::zeros();
    for lk in &link_inertials {
        total_mass += lk.mass;
        weighted_com += lk.world_com_mj * lk.mass;
    }
    let com_mj = if total_mass > 1e-6 {
        weighted_com / total_mass
    } else {
        Vector3::new(0.0, 0.0, 0.146)
    };
    let root_pos_mj = raw_links
        .first()
        .map(|l| l.world_pos_mj)
        .unwrap_or(Vector3::new(0.0, 0.0, 0.12));

    let mut inertia_total_mj = Matrix3::<f32>::zeros();
    for lk in &link_inertials {
        let fi = lk.full_inertia_mj;
        let i_local = Matrix3::new(
            fi[0], fi[3], fi[4],
            fi[3], fi[1], fi[5],
            fi[4], fi[5], fi[2],
        );
        let r = lk.world_rot_mj.to_rotation_matrix();
        let i_world = r.matrix() * i_local * r.matrix().transpose();
        let d = lk.world_com_mj - com_mj;
        let d2 = d.norm_squared();
        let parallel = (Matrix3::identity() * d2 - d * d.transpose()) * lk.mass;
        inertia_total_mj += i_world + parallel;
    }
    let inertia_diag_bevy = [
        inertia_total_mj[(0, 0)].max(2.0e-4),
        inertia_total_mj[(2, 2)].max(2.0e-4),
        inertia_total_mj[(1, 1)].max(2.0e-4),
    ];

    // 2. Doc cache STL & dung nhom mesh rieng cho tung link + AABB va cham chinh xac
    let mut stl_cache: HashMap<String, Vec<([f32; 3], [[f32; 3]; 3])>> = HashMap::new();
    let mut global_groups_map: HashMap<String, DuckCadMeshGroup> = HashMap::new();
    let mut per_link_groups: Vec<HashMap<String, DuckCadMeshGroup>> =
        (0..raw_links.len()).map(|_| HashMap::new()).collect();
    let mut per_link_vis_min: Vec<[f32; 3]> = vec![[f32::INFINITY; 3]; raw_links.len()];
    let mut per_link_vis_max: Vec<[f32; 3]> = vec![[f32::NEG_INFINITY; 3]; raw_links.len()];
    let mut per_link_col_min: Vec<[f32; 3]> = vec![[f32::INFINITY; 3]; raw_links.len()];
    let mut per_link_col_max: Vec<[f32; 3]> = vec![[f32::NEG_INFINITY; 3]; raw_links.len()];
    let mut per_link_has_col: Vec<bool> = vec![false; raw_links.len()];

    let mut min_local = [f32::INFINITY; 3];
    let mut max_local = [f32::NEG_INFINITY; 3];
    let mut min_y_from_trunk = f32::INFINITY;
    let mut loaded_geom_count = 0usize;
    let mut total_triangles = 0usize;

    for g in &raw_geoms {
        let Some(file_name) = mesh_files.get(&g.mesh_name) else {
            continue;
        };
        if !stl_cache.contains_key(file_name) {
            let stl_path = assets_dir.join(file_name);
            let tris = read_binary_stl(&stl_path)?;
            stl_cache.insert(file_name.clone(), tris);
        }
        let Some(tris) = stl_cache.get(file_name) else {
            continue;
        };

        if g.is_collision {
            per_link_has_col[g.link_idx] = true;
            for (_, verts) in tris {
                for v in verts {
                    let vl = g.local_pos_mj + g.local_rot_mj * Vector3::new(v[0], v[1], v[2]);
                    let arr = [vl.x, vl.y, vl.z];
                    for a in 0..3 {
                        per_link_col_min[g.link_idx][a] = per_link_col_min[g.link_idx][a].min(arr[a]);
                        per_link_col_max[g.link_idx][a] = per_link_col_max[g.link_idx][a].max(arr[a]);
                    }
                    let vw = g.world_pos_mj + g.world_rot_mj * Vector3::new(v[0], v[1], v[2]);
                    let y_from_trunk = vw.z - root_pos_mj.z;
                    if y_from_trunk < min_y_from_trunk {
                        min_y_from_trunk = y_from_trunk;
                    }
                }
            }
            continue;
        }

        loaded_geom_count += 1;
        let raw_rgba = materials
            .get(&g.material_name)
            .copied()
            .unwrap_or([0.82, 0.82, 0.82, 1.0]);
        let (rgba, metallic, roughness, emissive_amber) =
            material_pbr_style(&g.material_name, raw_rgba);

        let global_entry = global_groups_map
            .entry(g.material_name.clone())
            .or_insert_with(|| DuckCadMeshGroup {
                material_name: g.material_name.clone(),
                rgba,
                metallic,
                roughness,
                emissive_amber,
                positions: Vec::new(),
                normals: Vec::new(),
            });

        let link_entry = per_link_groups[g.link_idx]
            .entry(g.material_name.clone())
            .or_insert_with(|| DuckCadMeshGroup {
                material_name: g.material_name.clone(),
                rgba,
                metallic,
                roughness,
                emissive_amber,
                positions: Vec::new(),
                normals: Vec::new(),
            });

        for (n_raw, verts) in tris {
            let mut p_bevy = [[0.0_f32; 3]; 3];
            let mut p_link = [[0.0_f32; 3]; 3];
            for k in 0..3 {
                let v_stl = Vector3::new(verts[k][0], verts[k][1], verts[k][2]);
                let v_world_mj = g.world_pos_mj + g.world_rot_mj * v_stl;
                let p = mj_to_bevy_vec(v_world_mj - com_mj);
                let y_from_trunk = v_world_mj.z - root_pos_mj.z;
                if y_from_trunk < min_y_from_trunk {
                    min_y_from_trunk = y_from_trunk;
                }
                for a in 0..3 {
                    if p[a] < min_local[a] {
                        min_local[a] = p[a];
                    }
                    if p[a] > max_local[a] {
                        max_local[a] = p[a];
                    }
                }
                p_bevy[k] = p;

                let v_l = g.local_pos_mj + g.local_rot_mj * v_stl;
                let arr_l = [v_l.x, v_l.y, v_l.z];
                for a in 0..3 {
                    per_link_vis_min[g.link_idx][a] = per_link_vis_min[g.link_idx][a].min(arr_l[a]);
                    per_link_vis_max[g.link_idx][a] = per_link_vis_max[g.link_idx][a].max(arr_l[a]);
                }
                p_link[k] = arr_l;
            }

            // Phap tuyen he tong hop (Bevy)
            let e1 = Vector3::new(
                p_bevy[1][0] - p_bevy[0][0],
                p_bevy[1][1] - p_bevy[0][1],
                p_bevy[1][2] - p_bevy[0][2],
            );
            let e2 = Vector3::new(
                p_bevy[2][0] - p_bevy[0][0],
                p_bevy[2][1] - p_bevy[0][1],
                p_bevy[2][2] - p_bevy[0][2],
            );
            let n_calc = e1.cross(&e2);
            let n_final = if n_calc.norm_squared() > 1e-14 {
                let nu = n_calc.normalize();
                [nu.x, nu.y, nu.z]
            } else {
                let nr = g.world_rot_mj * Vector3::new(n_raw[0], n_raw[1], n_raw[2]);
                let nu = if nr.norm_squared() > 1e-12 {
                    nr.normalize()
                } else {
                    Vector3::new(0.0, 0.0, 1.0)
                };
                mj_to_bevy_vec(nu)
            };

            // Phap tuyen he cuc bo cua link (MuJoCo local, phep quay q_m2b co det = +1 nen chieu bao toan 100%)
            let le1 = Vector3::new(
                p_link[1][0] - p_link[0][0],
                p_link[1][1] - p_link[0][1],
                p_link[1][2] - p_link[0][2],
            );
            let le2 = Vector3::new(
                p_link[2][0] - p_link[0][0],
                p_link[2][1] - p_link[0][1],
                p_link[2][2] - p_link[0][2],
            );
            let ln_calc = le1.cross(&le2);
            let ln_final = if ln_calc.norm_squared() > 1e-14 {
                let nu = ln_calc.normalize();
                [nu.x, nu.y, nu.z]
            } else {
                let nr = g.local_rot_mj * Vector3::new(n_raw[0], n_raw[1], n_raw[2]);
                let nu = if nr.norm_squared() > 1e-12 {
                    nr.normalize()
                } else {
                    Vector3::new(0.0, 0.0, 1.0)
                };
                [nu.x, nu.y, nu.z]
            };

            for k in 0..3 {
                global_entry.positions.push(p_bevy[k]);
                global_entry.normals.push(n_final);
                link_entry.positions.push(p_link[k]);
                link_entry.normals.push(ln_final);
            }
            total_triangles += 1;
        }
    }

    if loaded_geom_count == 0 {
        return Err(format!(
            "Khong tim thay mesh visual nao trong {}",
            xml_path.display()
        ));
    }

    // 3. Dong goi 15 DuckLinkSpec hoan chinh
    let mut links = Vec::with_capacity(raw_links.len());
    for (idx, rl) in raw_links.iter().enumerate() {
        let mut lgroups: Vec<DuckCadMeshGroup> =
            std::mem::take(&mut per_link_groups[idx]).into_values().collect();
        lgroups.sort_by(|a, b| a.material_name.cmp(&b.material_name));

        let is_foot = rl.name == "ankle_left" || rl.name == "ankle_right";
        let use_col_bounds = per_link_has_col[idx] && per_link_col_min[idx][0].is_finite();
        let (bmin, bmax) = if use_col_bounds {
            (per_link_col_min[idx], per_link_col_max[idx])
        } else if per_link_vis_min[idx][0].is_finite() {
            (per_link_vis_min[idx], per_link_vis_max[idx])
        } else {
            ([-0.01, -0.01, -0.01], [0.01, 0.01, 0.01])
        };

        let center = [
            0.5 * (bmin[0] + bmax[0]),
            0.5 * (bmin[1] + bmax[1]),
            0.5 * (bmin[2] + bmax[2]),
        ];
        let half = [
            (0.5 * (bmax[0] - bmin[0])).max(0.004),
            (0.5 * (bmax[1] - bmin[1])).max(0.004),
            (0.5 * (bmax[2] - bmin[2])).max(0.004),
        ];

        let rest_pos_bevy = mj_to_bevy_vec(rl.world_pos_mj - root_pos_mj);
        let rest_q_bevy = q_m2b * rl.world_rot_mj;
        let has_collision = is_foot
            || rl.name == "trunk_base"
            || rl.name == "jaw_soft"
            || rl.name == "leg"
            || rl.name == "leg_2";

        links.push(DuckLinkSpec {
            name: rl.name.clone(),
            parent_idx: rl.parent_idx,
            local_pos_mj: [rl.local_pos_mj.x, rl.local_pos_mj.y, rl.local_pos_mj.z],
            local_quat_mj: [
                rl.local_rot_mj.w,
                rl.local_rot_mj.i,
                rl.local_rot_mj.j,
                rl.local_rot_mj.k,
            ],
            rest_world_pos_bevy: rest_pos_bevy,
            rest_world_quat_bevy: [
                rest_q_bevy.i,
                rest_q_bevy.j,
                rest_q_bevy.k,
                rest_q_bevy.w,
            ],
            mass_kg: rl.mass_kg,
            com_local_mj: [rl.com_local_mj.x, rl.com_local_mj.y, rl.com_local_mj.z],
            inertia_diag_local_mj: [
                rl.full_inertia_mj[0].abs().max(1e-6),
                rl.full_inertia_mj[1].abs().max(1e-6),
                rl.full_inertia_mj[2].abs().max(1e-6),
            ],
            mesh_groups: lgroups,
            collider_center_local_mj: center,
            collider_half_extents_local_mj: half,
            is_foot,
            has_collision,
        });
    }

    let mut mesh_groups: Vec<DuckCadMeshGroup> = global_groups_map.into_values().collect();
    mesh_groups.sort_by(|a, b| a.material_name.cmp(&b.material_name));

    let trunk_to_sole_y = if min_y_from_trunk.is_finite() {
        (-min_y_from_trunk).max(0.08)
    } else {
        0.132
    };

    Ok(DuckCadAssembly {
        mesh_groups,
        links,
        joints,
        xml_total_mass_kg: total_mass,
        xml_link_count: link_inertials.len(),
        loaded_geom_count,
        total_triangles,
        com_mj: [com_mj.x, com_mj.y, com_mj.z],
        min_local,
        max_local,
        inertia_diag_bevy,
        sole_bottom_y: min_local[1],
        trunk_to_sole_y,
    })
}
