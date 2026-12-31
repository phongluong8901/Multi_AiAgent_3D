//! Physics-Baked Flight Clip Recorder & Loader (`.duckflight.json`).
//! Records real 14-DOF Rapier3D flight frames from `physics_core_3d` so new flight animations
//! tested in the physics lab can be replayed identically on the desktop companion without fake data.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::physics::robotics::duck_loader::resolve_character_path;

pub const DEFAULT_FLIGHT_CLIPS_REL_DIR: &str = "character_microduck/flight_clips";

/// Single physics-simulated flight frame in MuJoCo/Desktop conventions (`+X` fwd, `+Y` left, `+Z` up).
#[derive(Clone, Debug)]
pub struct FlightClipFrame {
    pub t_s: f32,
    /// Relative position from clip start `(x_fwd, y_left, z_up)` in meters
    pub rel_pos_mj: [f32; 3],
    /// World linear velocity `(vx_fwd, vy_left, vz_up)` in m/s
    pub vel_mj: [f32; 3],
    /// Absolute trunk height above floor in meters
    pub trunk_z_m: f32,
    /// Trunk orientation in MuJoCo world frame `[w, x, y, z]`
    pub trunk_quat_mj: [f32; 4],
    /// Trunk pitch/roll/yaw in radians (for HUD & VFX)
    pub pitch_rad: f32,
    pub roll_rad: f32,
    pub yaw_rad: f32,
    /// Exact 14 joint angles in `velstand::JOINTS` order (radians)
    pub joints_rad: [f32; 14],
    /// 4 thruster throttles `[boot_L, boot_R, back_L, back_R]` in `0..1`
    pub thrusters: [f32; 4],
    /// Bamboo copter rotor speed (RPM)
    pub copter_rpm: f32,
    /// Ornithopter wing flap angle (radians)
    pub wing_flap_rad: f32,
    /// Ram-air parachute deployment fraction `0..1`
    pub parachute_deploy: f32,
    /// Remaining propellant mass (kg) and battery energy (Wh)
    pub fuel_kg: f32,
    pub battery_wh: f32,
    /// Ground contact flag
    pub grounded: bool,
}

/// Complete physics-baked flight clip exported from `physics_core_3d`.
#[derive(Clone, Debug)]
pub struct FlightClip {
    pub name: String,
    pub mode: String,
    pub exported_at_unix_s: u64,
    pub sample_hz: f32,
    pub gravity_mps2: f32,
    pub wind_mps: f32,
    pub wind_compass_deg: f32,
    pub back_jetpack: bool,
    pub boot_thrusters: bool,
    pub bamboo_copter: bool,
    pub mini_wings: bool,
    pub parachute: bool,
    pub frames: Vec<FlightClipFrame>,
}

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => {}
            _ => out.push(ch),
        }
    }
    out
}

pub fn sanitize_clip_name(raw: &str) -> String {
    let mut out = String::new();
    for ch in raw.trim().chars() {
        if ch.is_ascii_alphanumeric() || ch == '_' || ch == '-' {
            out.push(ch.to_ascii_lowercase());
        } else if ch.is_whitespace() && !out.ends_with('_') {
            out.push('_');
        }
    }
    let trimmed = out.trim_matches('_').to_string();
    if trimmed.is_empty() {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        format!("flight_clip_{ts}")
    } else {
        trimmed
    }
}

pub fn default_flight_clips_dir() -> PathBuf {
    resolve_character_path(DEFAULT_FLIGHT_CLIPS_REL_DIR)
}

pub fn save_flight_clip(clip: &FlightClip, dir_override: Option<&Path>) -> Result<PathBuf, String> {
    if clip.frames.is_empty() {
        return Err("Clip chua co frame nao de xuat.".to_string());
    }
    let dir = dir_override
        .map(PathBuf::from)
        .unwrap_or_else(default_flight_clips_dir);
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Khong tao duoc thu muc {}: {e}", dir.display()))?;

    let safe_name = sanitize_clip_name(&clip.name);
    let path = dir.join(format!("{safe_name}.duckflight.json"));
    let now_s = if clip.exported_at_unix_s > 0 {
        clip.exported_at_unix_s
    } else {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    };
    let duration_s = clip.frames.last().map(|f| f.t_s).unwrap_or(0.0);

    let mut json = String::with_capacity(clip.frames.len() * 260 + 512);
    json.push_str("{\n");
    json.push_str("  \"schema\": \"duck_flight_clip_v1\",\n");
    json.push_str(&format!("  \"name\": \"{}\",\n", json_escape(&safe_name)));
    json.push_str(&format!("  \"mode\": \"{}\",\n", json_escape(&clip.mode)));
    json.push_str(&format!("  \"exportedAtUnixS\": {now_s},\n"));
    json.push_str(&format!("  \"sampleHz\": {:.1},\n", clip.sample_hz));
    json.push_str(&format!("  \"durationS\": {:.3},\n", duration_s));
    json.push_str(&format!("  \"frameCount\": {},\n", clip.frames.len()));
    json.push_str(&format!("  \"gravityMps2\": {:.4},\n", clip.gravity_mps2));
    json.push_str(&format!("  \"windMps\": {:.3},\n", clip.wind_mps));
    json.push_str(&format!(
        "  \"windCompassDeg\": {:.1},\n",
        clip.wind_compass_deg
    ));
    json.push_str("  \"accessories\": {\n");
    json.push_str(&format!("    \"backJetpack\": {},\n", clip.back_jetpack));
    json.push_str(&format!(
        "    \"bootThrusters\": {},\n",
        clip.boot_thrusters
    ));
    json.push_str(&format!("    \"bambooCopter\": {},\n", clip.bamboo_copter));
    json.push_str(&format!("    \"miniWings\": {},\n", clip.mini_wings));
    json.push_str(&format!("    \"parachute\": {}\n", clip.parachute));
    json.push_str("  },\n");
    json.push_str("  \"frames\": [\n");

    for (idx, f) in clip.frames.iter().enumerate() {
        json.push_str("    {\"t\":");
        json.push_str(&format!("{:.4}", f.t_s));
        json.push_str(&format!(
            ",\"p\":[{:.4},{:.4},{:.4}]",
            f.rel_pos_mj[0], f.rel_pos_mj[1], f.rel_pos_mj[2]
        ));
        json.push_str(&format!(
            ",\"v\":[{:.4},{:.4},{:.4}]",
            f.vel_mj[0], f.vel_mj[1], f.vel_mj[2]
        ));
        json.push_str(&format!(",\"z\":{:.4}", f.trunk_z_m));
        json.push_str(&format!(
            ",\"q\":[{:.5},{:.5},{:.5},{:.5}]",
            f.trunk_quat_mj[0], f.trunk_quat_mj[1], f.trunk_quat_mj[2], f.trunk_quat_mj[3]
        ));
        json.push_str(&format!(
            ",\"rpy\":[{:.4},{:.4},{:.4}]",
            f.roll_rad, f.pitch_rad, f.yaw_rad
        ));
        json.push_str(",\"j\":[");
        for (ji, jv) in f.joints_rad.iter().enumerate() {
            if ji > 0 {
                json.push(',');
            }
            json.push_str(&format!("{:.4}", jv));
        }
        json.push_str("]");
        json.push_str(&format!(
            ",\"th\":[{:.3},{:.3},{:.3},{:.3}]",
            f.thrusters[0], f.thrusters[1], f.thrusters[2], f.thrusters[3]
        ));
        json.push_str(&format!(
            ",\"rpm\":{:.1},\"wf\":{:.4},\"pd\":{:.3},\"fl\":{:.4},\"bt\":{:.4},\"g\":{}",
            f.copter_rpm,
            f.wing_flap_rad,
            f.parachute_deploy,
            f.fuel_kg,
            f.battery_wh,
            if f.grounded { "true" } else { "false" }
        ));
        if idx + 1 < clip.frames.len() {
            json.push_str("},\n");
        } else {
            json.push_str("}\n");
        }
    }

    json.push_str("  ]\n}\n");
    fs::write(&path, json)
        .map_err(|e| format!("Khong ghi duoc {}: {e}", path.display()))?;
    Ok(path)
}

/// List available `.duckflight.json` files in a flight clips directory.
pub fn list_flight_clip_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return out;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                if name.ends_with(".duckflight.json") {
                    out.push(p);
                }
            }
        }
    }
    out.sort();
    out
}
