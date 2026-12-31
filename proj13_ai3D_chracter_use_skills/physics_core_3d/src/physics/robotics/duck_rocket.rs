use super::flight_clip::FlightClipFrame;
use super::velstand;
use rapier3d::prelude::nalgebra::{Quaternion, Translation, UnitQuaternion, Vector3};
use rapier3d::prelude::*;

use crate::physics::environment::Environment;
use crate::physics::robotics::duck_loader::{
    DuckCadAssembly, DuckJointSpec, DuckLinkSpec, MicroDuckConfig,
};
use crate::physics::robotics::sensors::AvionicsSensorSuite;
use crate::physics::solvers::aerodynamics::{
    compute_airfoil_forces_env, AirfoilProfile,
};
use crate::physics::solvers::cfd_grid::CfdGrid3D;

pub const DUCK_NUM_JOINTS: usize = 14;
const G0: Real = 9.80665;

/// Che do dieu khien cho robot 2 chan 14 khop MicroDuck + 4 ten lua / Chong chong tre / Canh vo Ornithopter
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DuckControlMode {
    /// Bay bang 2 ten lua chan + 2 ten lua lung; cac khop chan/co/dau tu dong xoay bang PID de dieu huong luc day!
    JetpackFlight,
    /// Bay bang Chong chong tre gan dinh dau `jaw_soft` (luc nang T = Ct*rho*n^2*D^4; bẻ co/dau lai ngang!)
    BambooCopterFlight,
    /// Bay vo canh sinh hoc (Ornithopter 100% khi dong hoc Airfoil + canh duoi on dinh + PID tan so/bien do vo!)
    WingFlapFlight,
    /// Ha canh bang Du khi dong hoc ram-air (tu bung khi het xang/pin hoac bung thu cong; leo lai bang khop chan!)
    ParachuteGlide,
    /// Tat ten lua — dung thang bang chu dong bang PID 14 khop + phan hoi IMU (Pitch/Roll)
    BalanceStand,
    /// Tat ten lua — nhun / Squat nhip nhang giu than thang bang
    SquatWave,
    /// Tat ten lua — di bo 2 chan (CPG doi trong tam hip_roll + buoc chan + IMU PID)
    BipedalWalk,
    OnnxWalk,
    /// Tat ten lua — dung thang bang + xoay dau / co quan sat 4 bac tu do
    HeadLook,
    /// Chinh tay tung goc cua ca 14 khop (co the dot them ga ten lua thu cong de xem huong phan luc xoay theo chan!)
    ManualJoints,
}

impl DuckControlMode {
    pub const ALL: [DuckControlMode; 10] = [
        DuckControlMode::JetpackFlight,
        DuckControlMode::BambooCopterFlight,
        DuckControlMode::WingFlapFlight,
        DuckControlMode::ParachuteGlide,
        DuckControlMode::BalanceStand,
        DuckControlMode::SquatWave,
        DuckControlMode::BipedalWalk,
        DuckControlMode::OnnxWalk,
        DuckControlMode::HeadLook,
        DuckControlMode::ManualJoints,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            DuckControlMode::JetpackFlight => "Bay tên lửa + Khớp chân",
            DuckControlMode::BambooCopterFlight => "Bay Chong chóng tre",
            DuckControlMode::WingFlapFlight => "Đập cánh hãm rơi (Lái đáp)",
            DuckControlMode::ParachuteGlide => "Nhảy dù (Lái bằng khớp)",
            DuckControlMode::BalanceStand => "Đứng thăng bằng",
            DuckControlMode::SquatWave => "Nhún / Squat",
            DuckControlMode::BipedalWalk => "Đi bộ 2 chân",
            DuckControlMode::OnnxWalk => "Đi bộ ONNX",
            DuckControlMode::HeadLook => "Xoay đầu",
            DuckControlMode::ManualJoints => "Chỉnh tay 14 khớp",
        }
    }
}

/// Trang thai telemetry & bo dieu khien PID thoi gian thuc cua 1 khop xoay
#[derive(Clone, Debug)]
pub struct DuckJointState {
    pub name: String,
    pub label_vi: String,
    pub parent_link_idx: usize,
    pub child_link_idx: usize,
    pub is_head: bool,
    pub range_min_rad: f32,
    pub range_max_rad: f32,
    pub rest_axis_bevy: [f32; 3],
    pub local_quat_mj: UnitQuaternion<f32>,
    pub joint_handle: Option<MultibodyJointHandle>,

    // Trang thai do duoc & muc tieu (rad)
    pub angle_rad: f32,
    pub vel_rad_s: f32,
    pub vel_filt_rad_s: f32,
    pub target_rad: f32,
    pub manual_target_rad: f32,
    pub error_rad: f32,
    pub integral_rad_s: f32,

    // Thanh phan mo-men PID (N.m)
    pub torque_p_nm: f32,
    pub torque_i_nm: f32,
    pub torque_d_nm: f32,
    pub torque_cmd_nm: f32,
    pub torque_saturated: bool,
    pub disabled: bool,
}

impl DuckJointState {
    fn from_spec(spec: &DuckJointSpec, local_quat_mj: UnitQuaternion<f32>) -> Self {
        let label_vi = match spec.name.as_str() {
            "left_hip_yaw" => "Hông Trái · Yaw",
            "left_hip_roll" => "Hông Trái · Roll",
            "left_hip_pitch" => "Hông Trái · Pitch",
            "left_knee" => "Gối Trái",
            "left_ankle" => "Cổ chân Trái",
            "neck_pitch" => "Cổ · Gật",
            "head_pitch" => "Đầu · Ngẩng/Cúi",
            "head_yaw" => "Đầu · Xoay ngang",
            "head_roll" => "Đầu · Nghiêng",
            "right_hip_yaw" => "Hông Phải · Yaw",
            "right_hip_roll" => "Hông Phải · Roll",
            "right_hip_pitch" => "Hông Phải · Pitch",
            "right_knee" => "Gối Phải",
            "right_ankle" => "Cổ chân Phải",
            other => other,
        }
        .to_string();

        Self {
            name: spec.name.clone(),
            label_vi,
            parent_link_idx: spec.parent_link_idx,
            child_link_idx: spec.child_link_idx,
            is_head: spec.is_head_joint,
            range_min_rad: spec.range_min_rad,
            range_max_rad: spec.range_max_rad,
            rest_axis_bevy: spec.rest_axis_bevy,
            local_quat_mj,
            joint_handle: None,
            angle_rad: 0.0,
            vel_rad_s: 0.0,
            vel_filt_rad_s: 0.0,
            target_rad: 0.0,
            manual_target_rad: 0.0,
            error_rad: 0.0,
            integral_rad_s: 0.0,
            torque_p_nm: 0.0,
            torque_i_nm: 0.0,
            torque_d_nm: 0.0,
            torque_cmd_nm: 0.0,
            torque_saturated: false,
            disabled: false,
        }
    }
}

/// Robot 2 chan MicroDuck 15 link / 14 khop xoay + 2 ten lua ban chan (gan tren ankle_left/ankle_right)
/// + 2 ten lua sau lung (gan tren trunk_base). Khi bay, 14 khop chan/dau duoc dieu khien PID de dieu huong
/// luc day cua 2 ong ten lua chan (khong can voi phun TVC gia!).
pub struct MicroDuckRocket {
    pub enabled: bool,
    pub cfg: MicroDuckConfig,
    /// Handle cua than chinh `trunk_base` (link 0)
    pub handle: Option<RigidBodyHandle>,
    pub link_handles: Vec<RigidBodyHandle>,
    pub link_specs: Vec<DuckLinkSpec>,
    #[allow(dead_code)]
    pub joint_specs: Vec<DuckJointSpec>,
    pub joints: Vec<DuckJointState>,
    pub xml_total_mass_kg: f32,
    pub link_rest_quat_inv: Vec<UnitQuaternion<f32>>,

    // Che do dieu khien & lenh van hanh
    pub mode: DuckControlMode,
    pub cmd_forward: f32,
    pub cmd_right: f32,
    pub cmd_turn: f32,
    pub cmd_alt: f32,
    pub gait_phase_rad: f32,
    onnx_elapsed: f32,
    onnx_policy_elapsed: f32,
    onnx_action: [f32; 14],
    onnx_action_queue: [[f32; 14]; 4],
    pub onnx_sit_target: bool,
    pub onnx_policy_name: String,
    onnx_model: Option<velstand::OnnxPolicyModel>,
    pub head_target_yaw_deg: f32,
    pub head_target_pitch_deg: f32,
    pub head_target_roll_deg: f32,
    pub failed_joint: Option<usize>,

    // 4 dong co ten lua thuc te: [0]=Chan Trai (ankle_left), [1]=Chan Phai (ankle_right), [2]=Lung Trai, [3]=Lung Phai
    pub fuel_mass: Real,
    pub initial_fuel_mass: Real,
    pub fuel_empty: bool,
    pub manual_boot_throttle: Real,
    pub manual_back_throttle: Real,
    pub failed_thruster: Option<usize>,
    pub thruster_throttle: [Real; 4],
    pub thruster_thrust_n: [Real; 4],
    pub thruster_world_pos: [Vector<Real>; 4],
    pub thruster_world_force: [Vector<Real>; 4],
    pub thruster_world_exhaust_dir: [Vector<Real>; 4],

    // Chong chong tre (Bamboo Copter) gan dinh dau `jaw_soft` (100% vat ly canh quat thuc T = Ct*rho*n^2*D^4!)
    pub manual_bamboo_throttle: Real,
    pub bamboo_throttle: Real,
    pub bamboo_thrust_n: Real,
    pub bamboo_max_avail_thrust_n: Real,
    pub bamboo_power_w: Real,
    pub bamboo_reaction_torque_nm: Real,
    pub bamboo_rpm: Real,
    pub bamboo_angle_rad: Real,
    pub bamboo_lower_angle_rad: Real,
    pub bamboo_ground_effect_factor: Real,
    pub bamboo_world_pos: Vector<Real>,
    pub bamboo_world_force: Vector<Real>,
    pub bamboo_world_downwash_dir: Vector<Real>,
    pub bamboo_head_pitch_cmd_rad: Real,
    pub bamboo_head_roll_cmd_rad: Real,

    // Pin LiPo thuc te cho Chong chong tre, Canh vo Ornithopter & 14 Servo
    pub battery_energy_wh: Real,
    pub initial_battery_wh: Real,
    pub battery_empty: bool,
    pub battery_power_w: Real,
    pub wings_flap_power_w: Real,

    // Du khi dong hoc Ram-Air (tu bung khi het nhien lieu / het pin; leo lai ha canh bang khop chan!)
    pub parachute_deployed: bool,
    pub parachute_deploy_frac: Real,
    pub parachute_world_pos: Vector<Real>,
    pub parachute_force_vec: Vector<Real>,
    pub parachute_steer_fwd: Real,
    pub parachute_steer_right: Real,
    pub parachute_steer_yaw: Real,
    pub parachute_flare_active: bool,
    pub parachute_canopy_bank_rad: Real,
    pub parachute_canopy_pitch_rad: Real,

    // Canh Robot Cam 2 dot + Canh duoi on dinh (Blade-Element Ornithopter Airfoil Lift + Drag + Stall)
    pub wings_current_spread_deg: Real,
    pub wings_flap_angle_rad: Real,
    pub wings_left_flap_rad: Real,
    pub wings_right_flap_rad: Real,
    pub wings_left_pitch_rad: Real,
    pub wings_right_pitch_rad: Real,
    pub wings_outer_fold_rad: Real,
    pub wings_tail_elev_rad: Real,
    pub wings_tail_rudder_rad: Real,
    pub wings_flap_throttle: Real,
    pub wings_live_hz: Real,
    pub wings_flap_phase_rad: Real,
    pub wings_lift_vec: Vector<Real>,
    pub wings_drag_vec: Vector<Real>,
    pub wings_left_lift_vec: Vector<Real>,
    pub wings_right_lift_vec: Vector<Real>,
    pub wings_left_cp_world: Vector<Real>,
    pub wings_right_cp_world: Vector<Real>,
    pub wings_aoa_deg: Real,

    // Trang thai PID bay + goc dieu huong khop chan khi bay (100% vat ly thuc, khong co luc/mo-men gia!)
    pub alt_integral: Real,
    pub pos_integral_x: Real,
    pub pos_integral_z: Real,
    pub pitch_integral: Real,
    pub roll_integral: Real,
    pub flight_leg_pitch_cmd_rad: Real,
    pub flight_hip_trim_rad: Real,
    pub flight_leg_roll_cmd_rad: Real,
    pub flight_leg_yaw_scissor_rad: Real,

    // Hinh hoc CAD 1:1
    pub base_half_extents: Vector<Real>,
    pub trunk_to_sole_y: Real,
    pub left_foot_link_idx: Option<usize>,
    pub right_foot_link_idx: Option<usize>,
    pub head_link_idx: Option<usize>,

    // Cam bien IMU/Baro/GPS + Bo loc trang thai
    pub sensors: AvionicsSensorSuite,
    pub roll_deg: Real,
    pub pitch_deg: Real,
    pub yaw_deg: Real,
    pub aoa_deg: Real,
    pub balance_pitch_int: Real,
    pub balance_roll_int: Real,
    pub balance_pitch_out_rad: Real,
    pub balance_roll_out_rad: Real,

    // Luc moi truong & telemetry tong hop
    pub current_gravity_vec: Vector<Real>,
    pub current_drag_vec: Vector<Real>,
    /// Fraction of the change in aerodynamic load due to ambient wind.
    /// The laboratory uses full coupling. Desktop can attenuate it independently.
    pub wind_force_fraction: Real,
    pub current_fluid_vec: Vector<Real>,
    pub left_foot_in_contact: bool,
    pub right_foot_in_contact: bool,
    pub left_foot_pos: Vector<Real>,
    pub right_foot_pos: Vector<Real>,
    pub com_world_pos: Vector<Real>,
    pub joint_rms_error_deg: Real,
    pub total_joint_torque_nm: Real,
    pub total_mechanical_power_w: Real,
    pub last_reynolds: Real,
    pub last_mach: Real,
    pub is_fallen: bool,
}

impl MicroDuckRocket {
    pub fn from_config(
        cfg: MicroDuckConfig,
        cad: Option<&DuckCadAssembly>,
        enabled: bool,
    ) -> Self {
        let (base_half_extents, trunk_to_sole_y, link_specs, joint_specs, xml_total_mass_kg) =
            if let Some(asm) = cad {
                let he = asm.half_extents();
                (
                    vector![he[0], he[1], he[2]],
                    asm.trunk_to_sole_y,
                    asm.links.clone(),
                    asm.joints.clone(),
                    asm.xml_total_mass_kg.max(0.05),
                )
            } else {
                (
                    vector![0.072, 0.132, 0.071],
                    0.132,
                    Vec::new(),
                    Vec::new(),
                    0.737243,
                )
            };

        let left_foot_link_idx = link_specs.iter().position(|l| l.name == "ankle_left");
        let right_foot_link_idx = link_specs.iter().position(|l| l.name == "ankle_right");
        let head_link_idx = link_specs.iter().position(|l| l.name == "jaw_soft");

        let link_rest_quat_inv: Vec<UnitQuaternion<f32>> = link_specs
            .iter()
            .map(|l| {
                UnitQuaternion::from_quaternion(Quaternion::new(
                    l.rest_world_quat_bevy[3],
                    l.rest_world_quat_bevy[0],
                    l.rest_world_quat_bevy[1],
                    l.rest_world_quat_bevy[2],
                ))
                .inverse()
            })
            .collect();

        let mut joints = Vec::with_capacity(joint_specs.len());
        for js in &joint_specs {
            let lq = link_specs
                .get(js.child_link_idx)
                .map(|l| {
                    UnitQuaternion::from_quaternion(Quaternion::new(
                        l.local_quat_mj[0],
                        l.local_quat_mj[1],
                        l.local_quat_mj[2],
                        l.local_quat_mj[3],
                    ))
                })
                .unwrap_or_else(UnitQuaternion::identity);
            joints.push(DuckJointState::from_spec(js, lq));
        }

        let sensors = AvionicsSensorSuite::new(0xD0C1_14DF, true);
        let init_fuel = cfg.fuel_mass_kg.max(0.0);
        let init_battery_wh = cfg.battery_capacity_wh.max(0.1);
        let init_wing_spread = if cfg.wings_auto_spread {
            10.0
        } else {
            cfg.wings_spread_deg
        };

        Self {
            enabled,
            cfg,
            handle: None,
            link_handles: Vec::new(),
            link_specs,
            joint_specs,
            joints,
            xml_total_mass_kg,
            link_rest_quat_inv,
            mode: DuckControlMode::JetpackFlight,
            cmd_forward: 0.0,
            cmd_right: 0.0,
            cmd_turn: 0.0,
            cmd_alt: 0.0,
            gait_phase_rad: 0.0,
            onnx_elapsed: 0.02,
            onnx_policy_elapsed: 0.0,
            onnx_action: [0.0; 14],
            onnx_action_queue: [[0.0; 14]; 4],
            onnx_sit_target: false,
            onnx_policy_name: "velstand".to_string(),
            onnx_model: None,
            head_target_yaw_deg: 0.0,
            head_target_pitch_deg: 0.0,
            head_target_roll_deg: 0.0,
            failed_joint: None,
            fuel_mass: init_fuel,
            initial_fuel_mass: init_fuel.max(0.001),
            fuel_empty: init_fuel <= 1e-5,
            manual_boot_throttle: 0.0,
            manual_back_throttle: 0.0,
            failed_thruster: None,
            thruster_throttle: [0.0; 4],
            thruster_thrust_n: [0.0; 4],
            thruster_world_pos: [vector![0.0, 0.0, 0.0]; 4],
            thruster_world_force: [vector![0.0, 0.0, 0.0]; 4],
            thruster_world_exhaust_dir: [vector![0.0, -1.0, 0.0]; 4],
            manual_bamboo_throttle: 0.0,
            bamboo_throttle: 0.0,
            bamboo_thrust_n: 0.0,
            bamboo_max_avail_thrust_n: 0.0,
            bamboo_power_w: 0.0,
            bamboo_reaction_torque_nm: 0.0,
            bamboo_rpm: 0.0,
            bamboo_angle_rad: 0.0,
            bamboo_lower_angle_rad: 0.0,
            bamboo_ground_effect_factor: 1.0,
            bamboo_world_pos: vector![0.0, 0.28, 0.0],
            bamboo_world_force: vector![0.0, 0.0, 0.0],
            bamboo_world_downwash_dir: vector![0.0, -1.0, 0.0],
            bamboo_head_pitch_cmd_rad: 0.0,
            bamboo_head_roll_cmd_rad: 0.0,
            battery_energy_wh: init_battery_wh,
            initial_battery_wh: init_battery_wh,
            battery_empty: false,
            battery_power_w: 0.0,
            wings_flap_power_w: 0.0,
            parachute_deployed: false,
            parachute_deploy_frac: 0.0,
            parachute_world_pos: vector![0.0, 0.8, 0.0],
            parachute_force_vec: vector![0.0, 0.0, 0.0],
            parachute_steer_fwd: 0.0,
            parachute_steer_right: 0.0,
            parachute_steer_yaw: 0.0,
            parachute_flare_active: false,
            parachute_canopy_bank_rad: 0.0,
            parachute_canopy_pitch_rad: 0.0,
            wings_current_spread_deg: init_wing_spread,
            wings_flap_angle_rad: 0.0,
            wings_left_flap_rad: 0.0,
            wings_right_flap_rad: 0.0,
            wings_left_pitch_rad: 0.0,
            wings_right_pitch_rad: 0.0,
            wings_outer_fold_rad: 0.0,
            wings_tail_elev_rad: 0.0,
            wings_tail_rudder_rad: 0.0,
            wings_flap_throttle: 0.0,
            wings_live_hz: 0.0,
            wings_flap_phase_rad: 0.0,
            wings_lift_vec: vector![0.0, 0.0, 0.0],
            wings_drag_vec: vector![0.0, 0.0, 0.0],
            wings_left_lift_vec: vector![0.0, 0.0, 0.0],
            wings_right_lift_vec: vector![0.0, 0.0, 0.0],
            wings_left_cp_world: vector![0.0, 0.14, -0.08],
            wings_right_cp_world: vector![0.0, 0.14, 0.08],
            wings_aoa_deg: 0.0,
            alt_integral: 0.0,
            pos_integral_x: 0.0,
            pos_integral_z: 0.0,
            pitch_integral: 0.0,
            roll_integral: 0.0,
            flight_leg_pitch_cmd_rad: 0.0,
            flight_hip_trim_rad: 0.0,
            flight_leg_roll_cmd_rad: 0.0,
            flight_leg_yaw_scissor_rad: 0.0,
            base_half_extents,
            trunk_to_sole_y,
            left_foot_link_idx,
            right_foot_link_idx,
            head_link_idx,
            sensors,
            roll_deg: 0.0,
            pitch_deg: 0.0,
            yaw_deg: 0.0,
            aoa_deg: 0.0,
            balance_pitch_int: 0.0,
            balance_roll_int: 0.0,
            balance_pitch_out_rad: 0.0,
            balance_roll_out_rad: 0.0,
            current_gravity_vec: vector![0.0, 0.0, 0.0],
            current_drag_vec: vector![0.0, 0.0, 0.0],
            wind_force_fraction: 1.0,
            current_fluid_vec: vector![0.0, 0.0, 0.0],
            left_foot_in_contact: false,
            right_foot_in_contact: false,
            left_foot_pos: vector![0.0, 0.0, 0.0],
            right_foot_pos: vector![0.0, 0.0, 0.0],
            com_world_pos: vector![0.0, 0.14, 0.0],
            joint_rms_error_deg: 0.0,
            total_joint_torque_nm: 0.0,
            total_mechanical_power_w: 0.0,
            last_reynolds: 0.0,
            last_mach: 0.0,
            is_fallen: false,
        }
    }

    pub fn dry_mass_total(&self) -> Real {
        let rocket_hw = if self.cfg.boot_enabled || self.cfg.back_enabled {
            self.cfg.thruster_hardware_mass_kg.max(0.0)
        } else {
            0.0
        };
        let bamboo_m = if self.cfg.bamboo_enabled {
            self.cfg.bamboo_mass_kg.max(0.0)
        } else {
            0.0
        };
        let wings_m = if self.cfg.wings_enabled {
            self.cfg.wings_mass_kg.max(0.0)
        } else {
            0.0
        };
        let roller_m = if self.cfg.roller_skates_enabled {
            self.cfg.roller_skates_mass_kg.max(0.0)
        } else {
            0.0
        };
        (self.cfg.robot_dry_mass_kg + rocket_hw + bamboo_m + wings_m + roller_m).max(0.05)
    }

    pub fn set_onnx_policy(&mut self, policy_name: &str) -> Result<String, String> {
        let clean = policy_name.trim().trim_end_matches(".onnx");
        self.onnx_policy_elapsed = 0.0;
        self.onnx_action = [0.0; 14];
        self.onnx_action_queue = [[0.0; 14]; 4];
        if clean.is_empty() || clean == "velstand" {
            self.onnx_policy_name = "velstand".to_string();
            self.onnx_model = None;
            return Ok("[ONNX] Da chon policy mac dinh `velstand` (61 -> 14)".to_string());
        }
        let model = velstand::OnnxPolicyModel::load_by_name(clean)?;
        let msg = format!(
            "[ONNX] Da nap policy `{}` (in={}, out={})",
            model.name, model.input_dim, model.output_dim
        );
        self.onnx_policy_name = model.name.clone();
        self.onnx_model = Some(model);
        Ok(msg)
    }

    /// Capture an exact 14-DOF Rapier3D pose frame in MuJoCo/Desktop conventions
    /// (`+X` forward, `+Y` left, `+Z` up, quaternion `[w, x, y, z]`) for real-time C3 flight
    /// streaming or physics-baked `.duckflight.json` clip recording.
    pub fn capture_flight_pose(
        &self,
        bodies: &RigidBodySet,
        t_s: f32,
        origin_bevy: Vector<Real>,
    ) -> FlightClipFrame {
        let (pos_b, vel_b, rot_b) = self
            .handle
            .and_then(|h| bodies.get(h))
            .map(|rb| (*rb.translation(), *rb.linvel(), *rb.rotation()))
            .unwrap_or((
                vector![self.cfg.spawn_x_m, self.cfg.spawn_y_m, self.cfg.spawn_z_m],
                vector![0.0, 0.0, 0.0],
                UnitQuaternion::from_axis_angle(&Vector3::x_axis(), -std::f32::consts::FRAC_PI_2),
            ));

        // Convert Bevy upright-deviation rotation (+X fwd, +Y up, +Z right) -> MuJoCo world (+X fwd, +Y left, +Z up).
        // Using `link_upright_rot` handles both full 15-link CAD mode and fallback box mode without any 90-deg offset.
        let q_up_bevy = self.link_upright_rot(0, bodies).unwrap_or(rot_b);
        let q_b2m =
            UnitQuaternion::from_axis_angle(&Vector3::x_axis(), std::f32::consts::FRAC_PI_2);
        let q_m2b =
            UnitQuaternion::from_axis_angle(&Vector3::x_axis(), -std::f32::consts::FRAC_PI_2);
        let q_mj = q_b2m * q_up_bevy * q_m2b;
        let rel_b = pos_b - origin_bevy;

        let mut joints_rad = velstand::HOME;
        for (i, name) in velstand::JOINTS.iter().enumerate() {
            if let Some(idx) = self.find_joint_idx(name) {
                joints_rad[i] = self.joints[idx].angle_rad;
            }
        }

        FlightClipFrame {
            t_s,
            rel_pos_mj: [rel_b.x, -rel_b.z, rel_b.y],
            vel_mj: [vel_b.x, -vel_b.z, vel_b.y],
            trunk_z_m: pos_b.y.max(0.02),
            trunk_quat_mj: [q_mj.w, q_mj.i, q_mj.j, q_mj.k],
            pitch_rad: self.pitch_deg.to_radians(),
            roll_rad: self.roll_deg.to_radians(),
            yaw_rad: self.yaw_deg.to_radians(),
            joints_rad,
            thrusters: self.thruster_throttle,
            copter_rpm: self.bamboo_rpm,
            wing_flap_rad: self.wings_flap_angle_rad,
            parachute_deploy: self.parachute_deploy_frac,
            fuel_kg: self.fuel_mass,
            battery_wh: self.battery_energy_wh,
            grounded: self.left_foot_in_contact || self.right_foot_in_contact,
        }
    }

    pub fn update_foot_friction(
        &self,
        bodies: &RigidBodySet,
        colliders: &mut ColliderSet,
        ground_friction: Real,
    ) {
        let foot_friction = if self.cfg.roller_skates_enabled {
            self.cfg.roller_skates_crr.clamp(0.004, 0.25)
        } else {
            ground_friction.clamp(0.05, 1.35)
        };
        let combine = if self.cfg.roller_skates_enabled {
            CoefficientCombineRule::Min
        } else {
            CoefficientCombineRule::Average
        };
        for idx in [self.left_foot_link_idx, self.right_foot_link_idx]
            .into_iter()
            .flatten()
        {
            if let Some(&h) = self.link_handles.get(idx) {
                if let Some(rb) = bodies.get(h) {
                    for &ch in rb.colliders() {
                        if let Some(col) = colliders.get_mut(ch) {
                            col.set_friction(foot_friction);
                            col.set_friction_combine_rule(combine);
                        }
                    }
                }
            }
        }
    }

    pub fn total_mass(&self) -> Real {
        let eff_fuel = if self.cfg.boot_enabled || self.cfg.back_enabled {
            self.fuel_mass.max(0.0)
        } else {
            0.0
        };
        self.dry_mass_total() + eff_fuel
    }

    pub fn fuel_fraction(&self) -> Real {
        (self.fuel_mass / self.initial_fuel_mass.max(0.001)).clamp(0.0, 1.0)
    }

    pub fn battery_fraction(&self) -> Real {
        (self.battery_energy_wh / self.initial_battery_wh.max(0.01)).clamp(0.0, 1.0)
    }

    pub fn delta_v_remaining(&self) -> Real {
        let m0 = self.total_mass();
        let mf = self.dry_mass_total();
        if m0 <= mf + 1e-5 {
            0.0
        } else {
            self.cfg.isp_seconds * G0 * (m0 / mf).ln()
        }
    }

    pub fn thruster_max_thrusts(&self) -> [Real; 4] {
        let boot = if self.cfg.boot_enabled {
            self.cfg.boot_max_thrust_each_n.max(0.0)
        } else {
            0.0
        };
        let back = if self.cfg.back_enabled {
            self.cfg.back_max_thrust_each_n.max(0.0)
        } else {
            0.0
        };
        let mut arr = [boot, boot, back, back];
        if let Some(f) = self.failed_thruster {
            if f < 4 {
                arr[f] = 0.0;
            }
        }
        arr
    }

    /// Luc nang khi dong hoc cuc dai THUC TE cua chong chong tre o `max_rpm` va mat do `rho`:
    /// T = C_T * rho * n^2 * D^4 (nhan 2 * 0.85 cho dong truc 2 tang nguoc chieu!)
    pub fn bamboo_aerodynamic_max_thrust_n(&self, rho: Real, ge_factor: Real) -> Real {
        if !self.cfg.bamboo_enabled || rho <= 0.0 {
            return 0.0;
        }
        const CT_PROP: Real = 0.11;
        const COAX_EFF: Real = 0.85;
        let s = self.cfg.scale.max(0.25);
        let d = 2.0 * (self.cfg.bamboo_rotor_radius_m * s).max(0.02);
        let n_max = self.cfg.bamboo_max_rpm.max(0.0) / 60.0;
        let single_max = CT_PROP * rho * n_max * n_max * d.powi(4) * ge_factor;
        if self.cfg.bamboo_coaxial {
            single_max * 2.0 * COAX_EFF
        } else {
            single_max
        }
    }

    pub fn max_vertical_twr(&self, g_mag: Real) -> Real {
        let max_arr = self.thruster_max_thrusts();
        let boot_v = (max_arr[0] + max_arr[1]) * self.cfg.boot_tilt_deg.to_radians().cos().max(0.0);
        let back_v = (max_arr[2] + max_arr[3]) * self.cfg.back_tilt_deg.to_radians().cos().max(0.0);
        let bamboo_v = self.bamboo_aerodynamic_max_thrust_n(1.225, 1.0);
        let weight = (self.total_mass() * g_mag).max(0.05);
        (boot_v + back_v + bamboo_v) / weight
    }

    pub fn half_extents_scaled(&self) -> Vector<Real> {
        self.base_half_extents * self.cfg.scale.max(0.25)
    }

    pub fn sole_height_below_trunk(&self) -> Real {
        self.trunk_to_sole_y * self.cfg.scale.max(0.25)
    }

    pub fn reset_pid_integrals(&mut self) {
        self.balance_pitch_int = 0.0;
        self.balance_roll_int = 0.0;
        self.alt_integral = 0.0;
        self.pos_integral_x = 0.0;
        self.pos_integral_z = 0.0;
        self.pitch_integral = 0.0;
        self.roll_integral = 0.0;
        for j in &mut self.joints {
            j.integral_rad_s = 0.0;
            j.vel_filt_rad_s = 0.0;
        }
    }

    pub fn set_enabled_in_world(&mut self, bodies: &mut RigidBodySet, enabled: bool) {
        self.enabled = enabled;
        for &h in &self.link_handles {
            if let Some(rb) = bodies.get_mut(h) {
                rb.set_enabled(enabled);
                if enabled {
                    rb.wake_up(true);
                }
            }
        }
    }

    pub fn teleport_root_by_delta(&self, bodies: &mut RigidBodySet, delta: Vector<Real>) {
        for &h in &self.link_handles {
            if let Some(rb) = bodies.get_mut(h) {
                let p = *rb.translation() + delta;
                rb.set_translation(p, true);
                rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                rb.set_angvel(vector![0.0, 0.0, 0.0], true);
            }
        }
    }

    /// Cap nhat khoi luong nhien lieu dang dot (Tsiolkovsky) len `trunk_base` (link 0)
    fn sync_trunk_fuel_mass(&self, bodies: &mut RigidBodySet) {
        let Some(root_handle) = self.handle else {
            return;
        };
        let Some(link0) = self.link_specs.first() else {
            return;
        };
        let Some(rb) = bodies.get_mut(root_handle) else {
            return;
        };
        let s = self.cfg.scale.max(0.25);
        let s2 = s * s;
        let mass_scale = (self.cfg.robot_dry_mass_kg / self.xml_total_mass_kg).max(0.1);
        let base_trunk_m = (link0.mass_kg * mass_scale).max(0.05);
        let rocket_hw = if self.cfg.boot_enabled || self.cfg.back_enabled {
            self.cfg.thruster_hardware_mass_kg.max(0.0)
        } else {
            0.0
        };
        let wings_m = if self.cfg.wings_enabled {
            self.cfg.wings_mass_kg.max(0.0)
        } else {
            0.0
        };
        let bamboo_m = if self.cfg.bamboo_enabled {
            self.cfg.bamboo_mass_kg.max(0.0)
        } else {
            0.0
        };
        let eff_fuel = if self.cfg.boot_enabled || self.cfg.back_enabled {
            self.fuel_mass.max(0.0)
        } else {
            0.0
        };
        let extra_m = rocket_hw + wings_m + bamboo_m + eff_fuel;
        let total_trunk_m = base_trunk_m + extra_m;
        let armature = self.cfg.joint_armature.max(0.0005) * s2;
        let extra_i = extra_m * (0.045 * s) * (0.045 * s);
        let inertia = vector![
            link0.inertia_diag_local_mj[0] * mass_scale * s2 + armature + extra_i,
            link0.inertia_diag_local_mj[1] * mass_scale * s2 + armature + extra_i,
            link0.inertia_diag_local_mj[2] * mass_scale * s2 + armature + extra_i
        ];
        let local_com = point![
            link0.com_local_mj[0] * s,
            link0.com_local_mj[1] * s,
            link0.com_local_mj[2] * s
        ];
        rb.set_additional_mass_properties(
            MassProperties::new(local_com, total_trunk_m, inertia),
            true,
        );
    }

    /// Sinh toan bo 15 link cung + 14 khop ban le Featherstone (MultibodyJointSet) trong Rapier3D
    pub fn spawn_in_world(
        &mut self,
        bodies: &mut RigidBodySet,
        colliders: &mut ColliderSet,
        multibody_joints: &mut MultibodyJointSet,
        ground_friction: Real,
    ) {
        self.link_handles.clear();
        self.handle = None;

        let s = self.cfg.scale.max(0.25);
        let min_y = self.trunk_to_sole_y * s + 0.002;
        let spawn_y = self.cfg.spawn_y_m.max(min_y);
        let root_pos = vector![self.cfg.spawn_x_m, spawn_y, self.cfg.spawn_z_m];

        let duck_groups =
            InteractionGroups::new(Group::GROUP_2, Group::ALL.difference(Group::GROUP_2));

        if self.link_specs.is_empty() {
            let he = self.half_extents_scaled();
            let rb = RigidBodyBuilder::dynamic()
                .translation(root_pos)
                .linear_damping(0.05)
                .angular_damping(0.08)
                .additional_mass(self.total_mass())
                .enabled(self.enabled)
                .build();
            let h = bodies.insert(rb);
            let col = ColliderBuilder::cuboid(he.x, he.y, he.z)
                .density(0.0)
                .friction(ground_friction.max(0.9))
                .restitution(0.02)
                .collision_groups(duck_groups)
                .build();
            colliders.insert_with_parent(col, h, bodies);
            self.handle = Some(h);
            self.link_handles.push(h);
            self.com_world_pos = root_pos;
            return;
        }

        let mass_scale = (self.cfg.robot_dry_mass_kg / self.xml_total_mass_kg).max(0.1);
        let s2 = s * s;
        let armature = self.cfg.joint_armature.max(0.0005) * s2;

        for (idx, link) in self.link_specs.iter().enumerate() {
            let pos = root_pos
                + vector![
                    link.rest_world_pos_bevy[0] * s,
                    link.rest_world_pos_bevy[1] * s,
                    link.rest_world_pos_bevy[2] * s
                ];
            let q = UnitQuaternion::from_quaternion(Quaternion::new(
                link.rest_world_quat_bevy[3],
                link.rest_world_quat_bevy[0],
                link.rest_world_quat_bevy[1],
                link.rest_world_quat_bevy[2],
            ));

            let extra_m = if idx == 0 {
                let rocket_hw = if self.cfg.boot_enabled || self.cfg.back_enabled {
                    self.cfg.thruster_hardware_mass_kg.max(0.0) + self.fuel_mass.max(0.0)
                } else {
                    0.0
                };
                let bamboo_m = if self.cfg.bamboo_enabled {
                    self.cfg.bamboo_mass_kg.max(0.0)
                } else {
                    0.0
                };
                let wings_m = if self.cfg.wings_enabled {
                    self.cfg.wings_mass_kg.max(0.0)
                } else {
                    0.0
                };
                let roller_m = if self.cfg.roller_skates_enabled {
                    self.cfg.roller_skates_mass_kg.max(0.0)
                } else {
                    0.0
                };
                rocket_hw + bamboo_m + wings_m + roller_m
            } else {
                0.0
            };
            let link_mass = (link.mass_kg * mass_scale).max(0.004) + extra_m;
            let extra_i = extra_m * (0.045 * s) * (0.045 * s);
            let inertia = vector![
                link.inertia_diag_local_mj[0] * mass_scale * s2 + armature + extra_i,
                link.inertia_diag_local_mj[1] * mass_scale * s2 + armature + extra_i,
                link.inertia_diag_local_mj[2] * mass_scale * s2 + armature + extra_i
            ];
            let local_com = point![
                link.com_local_mj[0] * s,
                link.com_local_mj[1] * s,
                link.com_local_mj[2] * s
            ];

            let rb = RigidBodyBuilder::dynamic()
                .position(Isometry::from_parts(Translation::from(pos), q))
                .linear_damping(0.04)
                .angular_damping(0.06)
                .additional_mass_properties(MassProperties::new(local_com, link_mass, inertia))
                .can_sleep(false)
                .enabled(self.enabled)
                .build();
            let h = bodies.insert(rb);

            if link.has_collision {
                let c = link.collider_center_local_mj;
                let he = link.collider_half_extents_local_mj;
                let friction = if link.is_foot {
                    if self.cfg.roller_skates_enabled {
                        self.cfg.roller_skates_crr.clamp(0.004, 0.25)
                    } else {
                        ground_friction.clamp(0.05, 1.35)
                    }
                } else {
                    0.65
                };
                let restitution = if link.is_foot { 0.01 } else { 0.06 };
                let col = ColliderBuilder::cuboid(he[0] * s, he[1] * s, he[2] * s)
                    .translation(vector![c[0] * s, c[1] * s, c[2] * s])
                    .density(0.0)
                    .friction(friction)
                    .friction_combine_rule(if link.is_foot {
                        if self.cfg.roller_skates_enabled {
                            CoefficientCombineRule::Min
                        } else {
                            CoefficientCombineRule::Average
                        }
                    } else {
                        CoefficientCombineRule::Average
                    })
                    .restitution(restitution)
                    .collision_groups(duck_groups)
                    .build();
                colliders.insert_with_parent(col, h, bodies);
            }

            if idx == 0 {
                self.handle = Some(h);
            }
            self.link_handles.push(h);
        }

        // Noi 14 khop ban le Featherstone (MultibodyJointSet)
        let r_z_to_x = UnitQuaternion::from_axis_angle(
            &Vector3::y_axis(),
            -std::f32::consts::FRAC_PI_2,
        );
        let max_tau = self.cfg.max_joint_torque_nm * s2;

        for j in &mut self.joints {
            let Some(&p_handle) = self.link_handles.get(j.parent_link_idx) else {
                continue;
            };
            let Some(&c_handle) = self.link_handles.get(j.child_link_idx) else {
                continue;
            };
            let Some(child_spec) = self.link_specs.get(j.child_link_idx) else {
                continue;
            };

            let lp = vector![
                child_spec.local_pos_mj[0] * s,
                child_spec.local_pos_mj[1] * s,
                child_spec.local_pos_mj[2] * s
            ];
            let local_frame1 =
                Isometry::from_parts(Translation::from(lp), j.local_quat_mj * r_z_to_x);
            let local_frame2 = Isometry::from_parts(Translation::identity(), r_z_to_x);

            let (kp, kd) = if j.is_head {
                (self.cfg.joint_kp_head * s2, self.cfg.joint_kd_head * s2)
            } else {
                (self.cfg.joint_kp_leg * s2, self.cfg.joint_kd_leg * s2)
            };

            let joint = GenericJointBuilder::new(JointAxesMask::LOCKED_REVOLUTE_AXES)
                .local_frame1(local_frame1)
                .local_frame2(local_frame2)
                .limits(JointAxis::AngX, [j.range_min_rad, j.range_max_rad])
                .motor_model(JointAxis::AngX, MotorModel::ForceBased)
                .motor_position(JointAxis::AngX, 0.0, kp, kd + self.cfg.joint_damping * s2)
                .motor_max_force(JointAxis::AngX, max_tau)
                .build();

            j.joint_handle = multibody_joints.insert(p_handle, c_handle, joint, true);
        }

        self.sensors
            .reset(root_pos, vector![0.0, 0.0, 0.0], UnitQuaternion::identity());
        self.com_world_pos = root_pos;
        self.reset_pid_integrals();
    }

    fn extract_trunk_rpy_rad(trunk_rot_bevy: &UnitQuaternion<Real>) -> (Real, Real, Real) {
        let fwd = trunk_rot_bevy * vector![1.0, 0.0, 0.0];
        let up = trunk_rot_bevy * vector![0.0, 0.0, 1.0];
        let right = trunk_rot_bevy * vector![0.0, -1.0, 0.0];
        let pitch = fwd.y.clamp(-1.0, 1.0).asin();
        let roll = (-right.y).atan2(up.y);
        let yaw = (-fwd.z).atan2(fwd.x);
        (roll, pitch, yaw)
    }

    fn measure_joint_kinematics(
        j: &DuckJointState,
        parent_rb: &RigidBody,
        child_rb: &RigidBody,
    ) -> (Real, Real) {
        let q_expected_child = parent_rb.rotation() * j.local_quat_mj;
        let q_rel = q_expected_child.inverse() * child_rb.rotation();
        let mut angle = 2.0 * q_rel.k.atan2(q_rel.w);
        if angle > std::f32::consts::PI {
            angle -= std::f32::consts::TAU;
        } else if angle < -std::f32::consts::PI {
            angle += std::f32::consts::TAU;
        }

        let axis_world = child_rb.rotation() * vector![0.0, 0.0, 1.0];
        let rel_omega = child_rb.angvel() - parent_rb.angvel();
        let vel = rel_omega.dot(&axis_world);
        (angle, vel)
    }

    fn find_joint_idx(&self, name: &str) -> Option<usize> {
        self.joints.iter().position(|j| j.name == name)
    }

    /// Lay huong thang dung he Bevy (+X tien, +Y len, +Z phai) cua 1 link bat ky tai thoi diem hien tai
    pub fn link_upright_rot(&self, link_idx: usize, bodies: &RigidBodySet) -> Option<UnitQuaternion<Real>> {
        let h = *self.link_handles.get(link_idx)?;
        let rb = bodies.get(h)?;
        let q_inv = *self.link_rest_quat_inv.get(link_idx)?;
        Some(rb.rotation() * q_inv)
    }

    /// Tinh muc tieu goc cho ca 14 khop theo che do (ho tro tron bo 29 policy ONNX cung obs[48..60] va tre 4 buoc)
    fn update_onnx(&mut self, dt: f32, gyro: Vector<Real>, gravity: Vector<Real>) {
        self.onnx_elapsed += dt;
        const PERIOD: f32 = 1.0 / 50.0;
        if self.onnx_elapsed + 1e-7 < PERIOD {
            return;
        }
        self.onnx_elapsed = (self.onnx_elapsed - PERIOD).max(0.0) % PERIOD;
        self.onnx_policy_elapsed += PERIOD;

        let mut obs = [0.0; 61];
        obs[..3].copy_from_slice(gyro.as_slice());
        obs[3..6].copy_from_slice(gravity.as_slice());
        for (i, name) in velstand::JOINTS.iter().enumerate() {
            let Some(idx) = self.find_joint_idx(name) else { return; };
            let joint = &self.joints[idx];
            obs[6 + i] = joint.angle_rad - velstand::HOME[i];
            obs[20 + i] = joint.vel_rad_s;
            obs[34 + i] = self.onnx_action[i];
        }

        let pname = self.onnx_policy_name.to_ascii_lowercase();
        let t = self.onnx_policy_elapsed;
        let head_p = self.head_target_pitch_deg.to_radians().clamp(-0.32, 0.32);
        let head_y = self.head_target_yaw_deg.to_radians().clamp(-0.50, 0.50);
        let head_r = self.head_target_roll_deg.to_radians().clamp(-0.22, 0.22);

        // Map 13D unified command vector obs[48..60] matching desktop `microduckRlEngine.ts`
        if matches!(
            pname.as_str(),
            "roulade"
                | "ball_kick_left"
                | "ball_kick_right"
                | "xinhuagu_standup_teacher_v3"
                | "xinhuagu_sideroll"
                | "strut"
                | "pecking_around"
                | "beak_throw"
                | "step_up"
                | "step_up_stand_recovery"
                | "static_grasp"
                | "headstand_fold"
                | "headstand_legs_together"
                | "headstand_split"
                | "headstand_backroll"
                | "headstand_splitover"
        ) {
            // Episodic skills trained with all-zero 13D command
        } else if pname == "backflip" {
            if t < 0.28 {
                obs[57] = -0.028;
                obs[59] = 0.20;
                obs[52] = 0.22;
            }
        } else if pname == "max_jump" {
            if t < 0.28 {
                obs[57] = -0.028;
                obs[59] = 0.16;
                obs[52] = 0.16;
            }
        } else if pname == "long_jump" {
            if t < 0.30 {
                obs[57] = -0.028;
                obs[59] = 0.22;
                obs[52] = 0.18;
            }
        } else if pname == "moonwalk" {
            if t < 4.3 {
                obs[48] = 0.22;
                obs[51] = 0.04;
                obs[52] = -0.06 + (t * 5.2).sin() * 0.09;
            } else {
                obs[48] = 0.0;
                obs[50] = 1.5;
            }
        } else if pname == "roller_crouch" {
            let phase = (t * 0.45) % 1.0;
            obs[48] = (std::f32::consts::TAU * phase).cos();
            obs[49] = (std::f32::consts::TAU * phase).sin();
        } else if pname == "alpha_sitstand" {
            obs[48] = if self.onnx_sit_target { 1.0 } else { 0.0 };
            obs[52] = head_p;
            obs[53] = head_y;
            obs[54] = head_r;
        } else if pname == "headstand_switch" {
            obs[48] = 1.0;
        } else if pname == "running" || pname == "sprint_2m" {
            let fwd = if self.cmd_forward.abs() < 0.05 {
                0.72
            } else {
                (self.cmd_forward * 0.78).clamp(-0.25, 0.85)
            };
            obs[48] = fwd;
            obs[49] = -0.10 * self.cmd_right;
            obs[50] = 0.75 * self.cmd_turn;
            obs[52] = head_p;
            obs[53] = head_y;
            obs[54] = head_r;
        } else if pname == "roller" {
            obs[48] = if self.cmd_forward > 0.05 {
                (self.cmd_forward * 0.68).max(0.42)
            } else {
                self.cmd_forward * 0.45
            };
            obs[49] = -0.18 * self.cmd_right;
            obs[50] = 0.85 * self.cmd_turn;
            obs[52] = head_p;
            obs[53] = head_y;
            obs[54] = head_r;
        } else {
            // velstand / backwards_scoot / step_up_walk / generic velocity policy
            obs[48] = 0.20 * self.cmd_forward;
            obs[49] = -0.10 * self.cmd_right;
            obs[50] = 0.75 * self.cmd_turn;
            obs[52] = head_p;
            obs[53] = head_y;
            obs[54] = head_r;
        }

        let raw_action = if let Some(ref model) = self.onnx_model {
            model.infer_obs(&obs)
        } else {
            velstand::infer(obs)
        };
        let clean_action = if raw_action.iter().all(|v| v.is_finite()) {
            raw_action
        } else {
            [0.0; 14]
        };

        // Keep `velstand` zero-lag to preserve existing verification tests; apply MuJoCo-matched
        // 4-step (20ms*4) actuator delay queue for dynamic acrobatic/running ONNX policies.
        if pname == "velstand" {
            self.onnx_action = clean_action;
        } else {
            self.onnx_action = self.onnx_action_queue[0];
            for k in 0..3 {
                self.onnx_action_queue[k] = self.onnx_action_queue[k + 1];
            }
            self.onnx_action_queue[3] = clean_action;
        }
    }

    fn compute_joint_targets(&mut self, dt: Real, sim_time: Real) {
        let s_pitch = |j: &DuckJointState| if j.rest_axis_bevy[2] >= 0.0 { 1.0_f32 } else { -1.0_f32 };
        let s_roll = |j: &DuckJointState| if j.rest_axis_bevy[0] >= 0.0 { 1.0_f32 } else { -1.0_f32 };
        let s_yaw = |j: &DuckJointState| if j.rest_axis_bevy[1] >= 0.0 { 1.0_f32 } else { -1.0_f32 };

        let est_up = self.sensors.est_up;
        let est_fwd = self.sensors.est_fwd;
        let horiz_fwd = {
            let f = vector![est_fwd.x, 0.0, est_fwd.z];
            if f.norm_squared() > 1e-6 {
                f.normalize()
            } else {
                vector![1.0, 0.0, 0.0]
            }
        };
        let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];
        // Doc goc Pitch & Roll THAT tu vector `est_up` cua Complementary Filter (vi `est_fwd.y` trong sensors.rs luon = 0!)
        let est_pitch_rad = (-est_up.dot(&horiz_fwd)).atan2(est_up.y);
        let est_roll_rad = (est_up.dot(&horiz_right)).atan2(est_up.y);
        let pitch_rate = self.sensors.est_angvel.dot(&horiz_right);
        let roll_rate = self.sensors.est_angvel.dot(&horiz_fwd);

        // 0. Uu tien cao nhat: HA CANH DU (ParachuteGlide hoac du vua tu bung khi het xang/het pin!):
        // Dung 10 khop chan (hip_pitch / hip_roll / ankle) doi trong tam & keo day lai du + tu the tiep dat an toan!
        if self.mode == DuckControlMode::ParachuteGlide || self.parachute_deploy_frac > 0.12 {
            let ws_pitch = (self.parachute_steer_fwd * 0.48).clamp(-0.50, 0.50);
            let ws_roll = (self.parachute_steer_right * 0.34).clamp(-0.36, 0.36);
            let ws_yaw = (self.parachute_steer_yaw * 0.35).clamp(-0.38, 0.38);
            let flare_tuck = if self.parachute_flare_active { 0.28 } else { 0.0 };

            let l_hip_p = (0.36 + ws_pitch + flare_tuck + ws_yaw * 0.25).clamp(-0.45, 1.05);
            let r_hip_p = (0.36 + ws_pitch + flare_tuck - ws_yaw * 0.25).clamp(-0.45, 1.05);
            let knee = (-0.42 - flare_tuck * 0.35).clamp(-0.90, -0.15);
            let l_ankle = -(l_hip_p + knee);
            let r_ankle = -(r_hip_p + knee);

            for j in &mut self.joints {
                let sp = s_pitch(j);
                let sr = s_roll(j);
                let sy = s_yaw(j);
                let raw = match j.name.as_str() {
                    "left_hip_yaw" => sy * (ws_yaw * 0.45),
                    "left_hip_roll" => sr * (ws_roll - 0.04),
                    "left_hip_pitch" => sp * l_hip_p,
                    "left_knee" => sp * knee,
                    "left_ankle" => sp * l_ankle,

                    "right_hip_yaw" => sy * (-ws_yaw * 0.45),
                    "right_hip_roll" => sr * (ws_roll + 0.04),
                    "right_hip_pitch" => sp * r_hip_p,
                    "right_knee" => sp * knee,
                    "right_ankle" => sp * r_ankle,

                    "neck_pitch" => sp * (-est_pitch_rad * 0.30 - 0.12),
                    "head_pitch" => sp * (self.head_target_pitch_deg.to_radians() - est_pitch_rad * 0.35),
                    "head_yaw" => sy * (self.head_target_yaw_deg.to_radians() + ws_yaw * 0.75 + ws_roll * 0.6),
                    "head_roll" => sr * (self.head_target_roll_deg.to_radians() - est_roll_rad * 0.35),
                    _ => 0.0,
                };
                j.target_rad = raw.clamp(j.range_min_rad, j.range_max_rad);
            }
            return;
        }

        // 1. Che do BAY TEN LUA (100% VAT LY THUC — KHONG CO LUC GIA HAY MO-MEN GIA!):
        // Giong co che giu thang bang ten lua (Falcon 9 / Iron Man): 2 ong ten lua gan o ban chan (duoi CoM)
        // dung chinh 10 khop chan PID (ankle, hip_pitch, hip_roll, hip_yaw) de bẻ huong luc day & on dinh 6-DOF!
        if self.mode == DuckControlMode::JetpackFlight {
            self.balance_pitch_out_rad = self.flight_leg_pitch_cmd_rad;
            self.balance_roll_out_rad = self.flight_leg_roll_cmd_rad;

            // Dua chan ve vi tri can bang mo-men quanh CoM (trong che do khoa ga ong lung, chan co bien do
            // xoay tu -0.68 rad (ra sau CoM -> cui mui) den +1.15 rad (ra truoc CoM -> ngoc mui) va goi tu co
            // theo hong de khop co chan LUON con bien do bẻ goc thoai mai khong bi cham cuoi hanh trinh!)
            let (lp_neutral, lp_min) = if self.cfg.back_fixed_throttle_mode {
                (0.32_f32, -0.68_f32)
            } else {
                (0.58_f32, -0.25_f32)
            };
            let lp_base = (lp_neutral + self.flight_hip_trim_rad).clamp(lp_min, 1.18);
            let knee_base = if self.cfg.back_fixed_throttle_mode {
                (-0.18 - 0.42 * lp_base.max(0.0)).clamp(-0.68, -0.10)
            } else {
                -0.22
            };
            let scissor = self.flight_leg_yaw_scissor_rad;
            let l_hip = lp_base + scissor * 0.20;
            let r_hip = lp_base - scissor * 0.20;
            let l_ankle = -(l_hip + knee_base) + self.flight_leg_pitch_cmd_rad + scissor;
            let r_ankle = -(r_hip + knee_base) + self.flight_leg_pitch_cmd_rad - scissor;
            let l_roll = self.flight_leg_roll_cmd_rad;
            let r_roll = self.flight_leg_roll_cmd_rad;

            for j in &mut self.joints {
                let sp = s_pitch(j);
                let sr = s_roll(j);
                let sy = s_yaw(j);
                let raw = match j.name.as_str() {
                    "left_hip_yaw" => sy * (scissor * 0.30),
                    "left_hip_roll" => sr * (l_roll - 0.03),
                    "left_hip_pitch" => sp * l_hip,
                    "left_knee" => sp * knee_base,
                    "left_ankle" => sp * l_ankle,

                    "right_hip_yaw" => sy * (-scissor * 0.30),
                    "right_hip_roll" => sr * (r_roll + 0.03),
                    "right_hip_pitch" => sp * r_hip,
                    "right_knee" => sp * knee_base,
                    "right_ankle" => sp * r_ankle,

                    // Co va dau nhin theo huong bay & giu ngang dau
                    "neck_pitch" => sp * (-est_pitch_rad * 0.35),
                    "head_pitch" => sp * (self.head_target_pitch_deg.to_radians() - est_pitch_rad * 0.45),
                    "head_yaw" => sy * (self.head_target_yaw_deg.to_radians() + self.cmd_turn * 0.35),
                    "head_roll" => sr * (self.head_target_roll_deg.to_radians() - est_roll_rad * 0.45),
                    _ => 0.0,
                };
                j.target_rad = raw.clamp(j.range_min_rad, j.range_max_rad);
            }
            return;
        }

        // 1b. Che do BAY CHONG CHONG TRE (100% vat ly con lac thuc — KHONG CO cyclic_tau gia!):
        // Luc nang dat tren dinh dau (+0.14m tren CoM) -> treo tu nhien nhu con lac on dinh;
        // khop co/dau that (`neck_pitch`, `head_pitch`, `head_roll`) giu truc canh thang dung, giam chan lac & nghieng lai X/Z!
        if self.mode == DuckControlMode::BambooCopterFlight {
            self.balance_pitch_out_rad = self.bamboo_head_pitch_cmd_rad;
            self.balance_roll_out_rad = self.bamboo_head_roll_cmd_rad;
            let swing = (sim_time * 2.6).sin() * 0.04;
            let head_stab_pitch = (-est_pitch_rad * 0.95 - pitch_rate * 0.24 + self.bamboo_head_pitch_cmd_rad)
                .clamp(-0.68, 0.68);
            let head_stab_roll = (-est_roll_rad * 0.95 - roll_rate * 0.22 + self.bamboo_head_roll_cmd_rad)
                .clamp(-0.44, 0.44);

            for j in &mut self.joints {
                let sp = s_pitch(j);
                let sr = s_roll(j);
                let sy = s_yaw(j);
                let raw = match j.name.as_str() {
                    // 2 chan khe co ve phia truoc nhe de dua CoM nam thang duoi truc chong chong tre tren dau!
                    "left_hip_yaw" => 0.0,
                    "left_hip_roll" => sr * (-0.04),
                    "left_hip_pitch" => sp * (0.34 + swing),
                    "left_knee" => sp * (-0.36),
                    "left_ankle" => sp * (0.04),

                    "right_hip_yaw" => 0.0,
                    "right_hip_roll" => sr * (0.04),
                    "right_hip_pitch" => sp * (0.34 - swing),
                    "right_knee" => sp * (-0.36),
                    "right_ankle" => sp * (0.04),

                    // Co & dau tu can bang truc chong chong tre + nghieng theo lenh lai WASD
                    "neck_pitch" => sp * (head_stab_pitch * 0.45),
                    "head_pitch" => sp * (self.head_target_pitch_deg.to_radians() + head_stab_pitch * 0.55),
                    "head_yaw" => sy * (self.head_target_yaw_deg.to_radians() + self.cmd_turn * 0.30),
                    "head_roll" => sr * (self.head_target_roll_deg.to_radians() + head_stab_roll),
                    _ => 0.0,
                };
                j.target_rad = raw.clamp(j.range_min_rad, j.range_max_rad);
            }
            return;
        }

        // 1c. Che do DAP CANH HAM ROI & LAI HA CANH (Canh gon, KHONG can duoi!):
        // Doi trong tam 2 chan theo lenh lai WASD/QE + chuan bi tu the chung goi tiep dat an toan!
        if self.mode == DuckControlMode::WingFlapFlight {
            let ws_pitch = (self.cmd_forward * 0.35 - est_pitch_rad * 0.65).clamp(-0.42, 0.42);
            let ws_roll = (self.cmd_right * 0.28 - est_roll_rad * 0.55).clamp(-0.32, 0.32);
            let ws_yaw = (self.cmd_turn * 0.30).clamp(-0.32, 0.32);
            let l_hip = (0.38 + ws_pitch).clamp(-0.35, 0.95);
            let r_hip = (0.38 + ws_pitch).clamp(-0.35, 0.95);
            let knee = -0.52_f32;
            let ankle = -(0.38 + ws_pitch + knee);

            for j in &mut self.joints {
                let sp = s_pitch(j);
                let sr = s_roll(j);
                let sy = s_yaw(j);
                let raw = match j.name.as_str() {
                    "left_hip_yaw" => sy * (ws_yaw * 0.35),
                    "left_hip_roll" => sr * (ws_roll - 0.04),
                    "left_hip_pitch" => sp * l_hip,
                    "left_knee" => sp * knee,
                    "left_ankle" => sp * ankle,

                    "right_hip_yaw" => sy * (-ws_yaw * 0.35),
                    "right_hip_roll" => sr * (ws_roll + 0.04),
                    "right_hip_pitch" => sp * r_hip,
                    "right_knee" => sp * knee,
                    "right_ankle" => sp * ankle,

                    "neck_pitch" => sp * (-est_pitch_rad * 0.40),
                    "head_pitch" => sp * (self.head_target_pitch_deg.to_radians() - est_pitch_rad * 0.45),
                    "head_yaw" => sy * (self.head_target_yaw_deg.to_radians() + self.cmd_turn * 0.55 + ws_roll * 0.6),
                    "head_roll" => sr * (self.head_target_roll_deg.to_radians() - est_roll_rad * 0.45),
                    _ => 0.0,
                };
                j.target_rad = raw.clamp(j.range_min_rad, j.range_max_rad);
            }
            return;
        }

        // 2. Bo can bang IMU (Roll/Pitch PID) cho cac che do dung/di tren mat dat
        let (bal_pitch, bal_roll) = if self.cfg.enable_balance_pid && !self.is_fallen {
            self.balance_pitch_int = (self.balance_pitch_int + (-est_pitch_rad) * dt).clamp(-0.35, 0.35);
            self.balance_roll_int = (self.balance_roll_int + (-est_roll_rad) * dt).clamp(-0.30, 0.30);

            let bp = (self.cfg.balance_kp_pitch * (-est_pitch_rad)
                + self.cfg.balance_ki_pitch * self.balance_pitch_int
                - self.cfg.balance_kd_pitch * pitch_rate)
                .clamp(-0.42, 0.42);
            let br = (self.cfg.balance_kp_roll * (-est_roll_rad)
                + self.cfg.balance_ki_roll * self.balance_roll_int
                - self.cfg.balance_kd_roll * roll_rate)
                .clamp(-0.30, 0.30);
            (bp, br)
        } else {
            self.balance_pitch_int *= 0.95;
            self.balance_roll_int *= 0.95;
            (0.0, 0.0)
        };
        self.balance_pitch_out_rad = bal_pitch;
        self.balance_roll_out_rad = bal_roll;

        if self.mode == DuckControlMode::OnnxWalk && !self.is_fallen {
            for (i, name) in velstand::JOINTS.iter().enumerate() {
                if let Some(idx) = self.find_joint_idx(name) {
                    let joint = &mut self.joints[idx];
                    joint.target_rad = (velstand::HOME[i] + self.onnx_action[i])
                        .clamp(joint.range_min_rad, joint.range_max_rad);
                }
            }
            return;
        }

        // 3. Che do Chinh tay 14 khop
        if self.mode == DuckControlMode::ManualJoints {
            for j in &mut self.joints {
                j.target_rad = j.manual_target_rad.clamp(j.range_min_rad, j.range_max_rad);
            }
            if self.cfg.enable_balance_pid {
                for name in ["left_ankle", "right_ankle"] {
                    if let Some(idx) = self.find_joint_idx(name) {
                        let sp = s_pitch(&self.joints[idx]);
                        let j = &mut self.joints[idx];
                        j.target_rad = (j.target_rad - sp * bal_pitch * 0.85)
                            .clamp(j.range_min_rad, j.range_max_rad);
                    }
                }
                for name in ["left_hip_roll", "right_hip_roll"] {
                    if let Some(idx) = self.find_joint_idx(name) {
                        let sr = s_roll(&self.joints[idx]);
                        let j = &mut self.joints[idx];
                        j.target_rad = (j.target_rad + sr * bal_roll * 0.55)
                            .clamp(j.range_min_rad, j.range_max_rad);
                    }
                }
            }
            return;
        }

        // 4. Cac che do mat dat (Dung thang bang / Nhun Squat / Di bo 2 chan / Xoay dau)
        let base_crouch = self.cfg.stand_crouch_rad.clamp(0.0, 0.85);
        let crouch = match self.mode {
            DuckControlMode::SquatWave => {
                let wave = 0.5 - 0.5 * (sim_time * std::f32::consts::TAU * 0.65).cos();
                (base_crouch + 0.36 * wave).clamp(0.05, 0.78)
            }
            _ => base_crouch,
        };

        let com_trim = 0.42_f32;
        let (l_hip_p, l_knee, l_ankle, l_roll, l_yaw, r_hip_p, r_knee, r_ankle, r_roll, r_yaw) =
            if self.mode == DuckControlMode::BipedalWalk {
                let speed_scale = if self.cmd_forward.abs() > 0.05 || self.cmd_turn.abs() > 0.05 {
                    self.cmd_forward.clamp(-1.0, 1.0)
                } else {
                    0.75
                };
                self.gait_phase_rad = (self.gait_phase_rad
                    + std::f32::consts::TAU * self.cfg.walk_freq_hz * dt)
                    % std::f32::consts::TAU;
                let ph = self.gait_phase_rad;
                let s_ph = ph.sin();
                let c_ph = ph.cos();

                // Chu ky buoc di 2 chan tien (+X) giu de ban chan phang tuyet doi (la = -(lh + lk)):
                // Khi sin(ph) > 0: doi trong tam sang chan PHAI (-roll_sway), nhac chan TRAI (`lift_l`) vung ra TRUOC (-cos: -1 -> +1),
                // trong khi chan PHAI dang bam san dap ra SAU (+cos: +1 -> -1) -> day robot DI TIEN (+X)!
                let stride = self.cfg.walk_stride_rad * speed_scale * 0.90;
                let lift_l = s_ph.max(0.0) * self.cfg.walk_lift_rad * 0.90;
                let lift_r = (-s_ph).max(0.0) * self.cfg.walk_lift_rad * 0.90;

                let roll_sway = -s_ph * self.cfg.walk_roll_rad * 0.85;
                let turn_yaw = self.cmd_turn.clamp(-1.0, 1.0) * 0.20;

                let swing_l = -c_ph;
                let swing_r = c_ph;

                let lh = com_trim + crouch + stride * swing_l + lift_l * 0.55;
                let lk = -2.0 * crouch - lift_l * 1.25;
                let la = -(lh + lk);
                let lr = roll_sway;
                let ly = turn_yaw * (0.5 + 0.5 * swing_l);

                let rh = com_trim + crouch + stride * swing_r + lift_r * 0.55;
                let rk = -2.0 * crouch - lift_r * 1.25;
                let ra = -(rh + rk);
                let rr = roll_sway;
                let ry = turn_yaw * (0.5 + 0.5 * swing_r);

                (lh, lk, la, lr, ly, rh, rk, ra, rr, ry)
            } else {
                (
                    com_trim + crouch,
                    -2.0 * crouch,
                    -com_trim + crouch,
                    0.0,
                    0.0,
                    com_trim + crouch,
                    -2.0 * crouch,
                    -com_trim + crouch,
                    0.0,
                    0.0,
                )
            };

        let (neck_p, head_p, head_y, head_r) = match self.mode {
            DuckControlMode::HeadLook => (
                0.14 * (sim_time * 1.1).sin(),
                0.24 * (sim_time * 1.7).sin(),
                0.75 * (sim_time * 0.85).sin(),
                0.22 * (sim_time * 1.3).cos(),
            ),
            DuckControlMode::BipedalWalk => (
                0.06 * self.gait_phase_rad.sin(),
                self.head_target_pitch_deg.to_radians() - 0.06 * self.gait_phase_rad.sin(),
                self.head_target_yaw_deg.to_radians() - 0.14 * self.gait_phase_rad.sin(),
                self.head_target_roll_deg.to_radians() - 0.08 * self.gait_phase_rad.cos(),
            ),
            _ => (
                0.0,
                self.head_target_pitch_deg.to_radians(),
                self.head_target_yaw_deg.to_radians(),
                self.head_target_roll_deg.to_radians(),
            ),
        };

        for j in &mut self.joints {
            let sp = s_pitch(j);
            let sr = s_roll(j);
            let sy = s_yaw(j);
            let raw_target = match j.name.as_str() {
                "left_hip_yaw" => sy * l_yaw,
                "left_hip_roll" => sr * (l_roll + bal_roll * 0.75),
                "left_hip_pitch" => sp * (l_hip_p + bal_pitch * 0.35),
                "left_knee" => sp * l_knee,
                "left_ankle" => sp * (l_ankle - bal_pitch * 1.05),

                "right_hip_yaw" => sy * r_yaw,
                "right_hip_roll" => sr * (r_roll + bal_roll * 0.75),
                "right_hip_pitch" => sp * (r_hip_p + bal_pitch * 0.35),
                "right_knee" => sp * r_knee,
                "right_ankle" => sp * (r_ankle - bal_pitch * 1.05),

                "neck_pitch" => sp * neck_p,
                "head_pitch" => sp * (head_p - bal_pitch * 0.35),
                "head_yaw" => sy * head_y,
                "head_roll" => sr * (head_r - bal_roll * 0.40),
                _ => 0.0,
            };
            j.target_rad = raw_target.clamp(j.range_min_rad, j.range_max_rad);
        }
    }

    /// Tinh va ap luc day 4 dong co ten lua (2 ong chan gan tren ankle_left/ankle_right + 2 ong lung tren trunk_base)
    fn apply_4_rockets_and_flight_pid(
        &mut self,
        dt: Real,
        eff_g: Vector<Real>,
        bodies: &mut RigidBodySet,
    ) {
        let s = self.cfg.scale.max(0.25);
        let max_arr = self.thruster_max_thrusts();
        let boot_tilt = self.cfg.boot_tilt_deg.to_radians();
        let back_tilt = self.cfg.back_tilt_deg.to_radians();

        let Some(root_handle) = self.handle else {
            return;
        };
        let Some(q_trunk_up) = self.link_upright_rot(0, bodies) else {
            return;
        };
        let q_left_up = self
            .left_foot_link_idx
            .and_then(|idx| self.link_upright_rot(idx, bodies))
            .unwrap_or(q_trunk_up);
        let q_right_up = self
            .right_foot_link_idx
            .and_then(|idx| self.link_upright_rot(idx, bodies))
            .unwrap_or(q_trunk_up);

        let left_handle = self
            .left_foot_link_idx
            .and_then(|idx| self.link_handles.get(idx).copied())
            .unwrap_or(root_handle);
        let right_handle = self
            .right_foot_link_idx
            .and_then(|idx| self.link_handles.get(idx).copied())
            .unwrap_or(root_handle);

        let trunk_pos = *bodies.get(root_handle).unwrap().translation();
        let left_foot_origin = *bodies.get(left_handle).unwrap().translation();
        let right_foot_origin = *bodies.get(right_handle).unwrap().translation();

        // Toa do va huong phuot thuc te cua 4 ong ten lua (2 ong chan xoay truc tiep theo 2 ban chan!)
        let boot_dir_local = vector![boot_tilt.sin(), boot_tilt.cos(), 0.0];
        let back_dir_local = vector![back_tilt.sin(), back_tilt.cos(), 0.0];

        let dir_w: [Vector<Real>; 4] = [
            q_left_up * boot_dir_local,
            q_right_up * boot_dir_local,
            q_trunk_up * back_dir_local,
            q_trunk_up * back_dir_local,
        ];
        let pos_w: [Vector<Real>; 4] = [
            left_foot_origin
                + q_left_up
                    * vector![
                        self.cfg.boot_offset_x_m * s,
                        self.cfg.boot_offset_y_m * s,
                        -self.cfg.boot_outward_z_m * s
                    ],
            right_foot_origin
                + q_right_up
                    * vector![
                        self.cfg.boot_offset_x_m * s,
                        self.cfg.boot_offset_y_m * s,
                        self.cfg.boot_outward_z_m * s
                    ],
            trunk_pos
                + q_trunk_up
                    * vector![
                        self.cfg.back_offset_x_m * s,
                        self.cfg.back_offset_y_m * s,
                        -self.cfg.back_half_spacing_z_m * s
                    ],
            trunk_pos
                + q_trunk_up
                    * vector![
                        self.cfg.back_offset_x_m * s,
                        self.cfg.back_offset_y_m * s,
                        self.cfg.back_half_spacing_z_m * s
                    ],
        ];
        let target_bodies: [RigidBodyHandle; 4] =
            [left_handle, right_handle, root_handle, root_handle];

        self.thruster_world_pos = pos_w;
        for i in 0..4 {
            self.thruster_world_exhaust_dir[i] = -dir_w[i];
        }

        // Neu khong o che do bay & khong co ga thu cong -> tat 4 ten lua
        let manual_active =
            self.manual_boot_throttle > 0.005 || self.manual_back_throttle > 0.005;
        if (self.mode != DuckControlMode::JetpackFlight && !manual_active) || self.fuel_empty {
            self.thruster_throttle = [0.0; 4];
            self.thruster_thrust_n = [0.0; 4];
            self.thruster_world_force = [vector![0.0, 0.0, 0.0]; 4];
            self.flight_leg_pitch_cmd_rad *= 0.92;
            self.flight_leg_roll_cmd_rad *= 0.92;
            self.flight_leg_yaw_scissor_rad *= 0.92;
            return;
        }

        // Neu dang o che do mat dat/thu cong nhung nguoi dung keo ga thu cong: dot dung ga thu cong
        if self.mode != DuckControlMode::JetpackFlight {
            let th_arr = [
                self.manual_boot_throttle.clamp(0.0, 1.0),
                self.manual_boot_throttle.clamp(0.0, 1.0),
                self.manual_back_throttle.clamp(0.0, 1.0),
                self.manual_back_throttle.clamp(0.0, 1.0),
            ];
            let mut total_t = 0.0_f32;
            for i in 0..4 {
                let f_mag = th_arr[i] * max_arr[i];
                let f_vec = dir_w[i] * f_mag;
                self.thruster_throttle[i] = if max_arr[i] > 1e-4 { th_arr[i] } else { 0.0 };
                self.thruster_thrust_n[i] = f_mag;
                self.thruster_world_force[i] = f_vec;
                total_t += f_mag;
                if f_mag > 1e-4 {
                    if let Some(rb) = bodies.get_mut(target_bodies[i]) {
                        rb.add_force_at_point(f_vec, Point::from(pos_w[i]), true);
                    }
                }
            }
            if total_t > 1e-4 {
                let dm = (total_t / (self.cfg.isp_seconds * G0)) * dt;
                self.fuel_mass = (self.fuel_mass - dm).max(0.0);
                if self.fuel_mass <= 1e-5 {
                    self.fuel_mass = 0.0;
                    self.fuel_empty = true;
                }
                self.sync_trunk_fuel_mass(bodies);
            }
            return;
        }

        // =====================================================================
        // CHE DO BAY TEN LUA (100% VAT LY THUC — KHONG CO LUC GIA f_corr HAY MO-MEN GIA trim_tau!):
        // Moi luc ngang X/Z va mo-men Roll/Pitch/Yaw deu sinh ra TU NHIEN tu:
        //   1) 4 luc day ten lua that tai dung diem gan tren 2 ban chan & sau lung
        //   2) 10 khop chan PID bẻ huong 2 ong ten lua ban chan (ankle, hip_pitch, hip_roll, hip_yaw)
        // =====================================================================
        let m = self.total_mass();
        let g_mag = (-eff_g.y).max(0.0);
        let est_pos = self.sensors.est_pos;
        let est_vel = self.sensors.est_vel;
        let est_up = self.sensors.est_up;
        let est_fwd = self.sensors.est_fwd;
        let est_omega = self.sensors.est_angvel;

        // 1. PID do cao Y
        let ay_cmd = if self.cfg.enable_altitude_hold {
            let err_y = self.cfg.target_y_m - est_pos.y;
            self.alt_integral = (self.alt_integral + err_y * dt).clamp(-1.8, 1.8);
            (self.cfg.kp_alt * err_y + self.cfg.ki_alt * self.alt_integral - self.cfg.kd_alt * est_vel.y)
                .clamp(-8.0, 14.0)
        } else {
            self.alt_integral = 0.0;
            self.cmd_alt * 8.0
        };

        // 2. PID vi tri X, Z (hoac lai WASD truc tiep)
        let horiz_fwd = {
            let f = vector![est_fwd.x, 0.0, est_fwd.z];
            if f.norm_squared() > 1e-6 {
                f.normalize()
            } else {
                vector![1.0, 0.0, 0.0]
            }
        };
        let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];

        let (ax_world, az_world) = if self.cmd_forward.abs() > 0.05 || self.cmd_right.abs() > 0.05 {
            let spd = self.cfg.pilot_speed_mps.clamp(0.4, 8.0);
            let v_des = horiz_fwd * (self.cmd_forward * spd) + horiz_right * (self.cmd_right * spd * 0.85);
            let a = (v_des - vector![est_vel.x, 0.0, est_vel.z]) * 2.0;
            (a.x.clamp(-5.5, 5.5), a.z.clamp(-5.5, 5.5))
        } else if self.cfg.enable_position_hold {
            let ex = self.cfg.target_x_m - est_pos.x;
            let ez = self.cfg.target_z_m - est_pos.z;
            self.pos_integral_x = (self.pos_integral_x + ex * dt).clamp(-12.0, 12.0);
            self.pos_integral_z = (self.pos_integral_z + ez * dt).clamp(-14.0, 14.0);
            // Bo dieu khien vi tri giam chan toi han du luc tich phan de triet gio ngang & bao toi 35+ m/s!
            let kp_px = self.cfg.kp_pos * 0.44;
            let ki_px = self.cfg.ki_pos * 0.85;
            let kd_px = self.cfg.kd_pos * 0.98;
            let kp_pz = self.cfg.kp_pos * 0.95;
            let ki_pz = self.cfg.ki_pos * 2.05;
            let kd_pz = self.cfg.kd_pos * 1.18;
            let ax = (kp_px * ex + ki_px * self.pos_integral_x - kd_px * est_vel.x).clamp(-9.5, 9.5);
            let az = (kp_pz * ez + ki_pz * self.pos_integral_z - kd_pz * est_vel.z).clamp(-9.5, 9.5);
            (ax, az)
        } else {
            self.pos_integral_x *= 0.95;
            self.pos_integral_z *= 0.95;
            (0.0, 0.0)
        };

        // Gia toc mong muon theo he truc than (tien +X, phai +Z)
        let a_fwd_des = ax_world * horiz_fwd.x + az_world * horiz_fwd.z;
        let a_right_des = ax_world * horiz_right.x + az_world * horiz_right.z;

        // 3. Tinh tong luc day thang dung CHINH XAC (`boot_cap_v` / `back_cap_v` da nhan cos goc `dir_w[i].y`!)
        let f_total_vert_req = (m * (g_mag + ay_cmd)).max(0.0);

        let boot_cap_v = (max_arr[0] * dir_w[0].y.max(0.15)) + (max_arr[1] * dir_w[1].y.max(0.15));
        let back_cap_v = (max_arr[2] * dir_w[2].y.max(0.15)) + (max_arr[3] * dir_w[3].y.max(0.15));
        let total_cap_v = (boot_cap_v + back_cap_v).max(1e-4);

        let (base_boot_th, base_back_th) = if self.cfg.back_fixed_throttle_mode {
            // Che do khoa ga ong lung co dinh: ong lung chi chay dung `manual_back_throttle`,
            // toan bo nang do cao & can bang do 2 ong chan + 10 khop chan dam nhan!
            let b_back = if back_cap_v > 1e-3 {
                self.manual_back_throttle.clamp(0.0, 1.0)
            } else {
                0.0
            };
            let rem_v = (f_total_vert_req - b_back * back_cap_v).max(0.0);
            let b_boot = if boot_cap_v > 1e-3 {
                (rem_v / boot_cap_v).clamp(0.0, 1.0)
            } else {
                0.0
            };
            ((b_boot + self.manual_boot_throttle).clamp(0.0, 1.0), b_back)
        } else {
            let boot_share = self.cfg.boot_thrust_share.clamp(0.15, 1.0);
            let back_share = 1.0 - boot_share;
            let mut b_boot = if boot_cap_v > 1e-3 {
                let sh = if back_cap_v > 1e-3 { boot_share } else { 1.0 };
                (f_total_vert_req * sh / boot_cap_v).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let mut b_back = if back_cap_v > 1e-3 {
                let sh = if boot_cap_v > 1e-3 { back_share } else { 1.0 };
                (f_total_vert_req * sh / back_cap_v).clamp(0.0, 1.0)
            } else {
                0.0
            };
            if f_total_vert_req > total_cap_v * 0.85 {
                let boost = (f_total_vert_req / total_cap_v).clamp(0.0, 1.0);
                b_boot = b_boot.max(boost);
                b_back = b_back.max(boost);
            }
            (
                (b_boot + self.manual_boot_throttle).clamp(0.0, 1.0),
                (b_back + self.manual_back_throttle).clamp(0.0, 1.0),
            )
        };

        // 4. Do goc thai do Pitch/Roll/Yaw THAT tu `est_up` cua Complementary Filter (sensors.rs dat est_fwd.y = 0!)
        let cur_pitch_rad = (-est_up.dot(&horiz_fwd)).atan2(est_up.y);
        let cur_roll_rad = (est_up.dot(&horiz_right)).atan2(est_up.y);
        let cur_yaw_deg = -self.sensors.est_yaw_deg;
        let mut yaw_err_deg = self.cfg.target_yaw_deg - cur_yaw_deg;
        while yaw_err_deg > 180.0 {
            yaw_err_deg -= 360.0;
        }
        while yaw_err_deg < -180.0 {
            yaw_err_deg += 360.0;
        }
        let yaw_err_rad = yaw_err_deg.to_radians();

        let roll_rate = est_omega.dot(&horiz_fwd);
        let yaw_rate = est_omega.dot(&est_up);
        let pitch_rate = est_omega.dot(&horiz_right);

        // 5. DIEU KHIEN PHAN HOI AM CHUAN TEN LUA (INVERTED PENDULUM / IRON MAN LEG-GIMBAL — 0 LUC GIA, 0 MO-MEN GIA!):
        // - Vong ngoai (Vi tri X/Z): tinh goc nghieng than mong muon (`desired_pitch_rad`, `desired_roll_rad`):
        //     + Bay tien / chong gio nguoc (f_req_fwd > 0) -> nghieng mui XUONG (`desired_pitch_rad < 0`)
        //     + Tat gio khi ong lung nghieng 16 deg (f_back_fwd > 0) -> nghieng mui LEN (`desired_pitch_rad > 0`) de triet luc ngang!
        // - Vong trong (Thai do Pitch/Roll/Yaw):
        //     + 2 ong ten lua chan o DUOI CoM (y ~ -0.10m): bẻ goc co chan `legP = -u_pitch` (phan hoi am!)
        //       khi mui cui xuong (u_pitch > 0) -> legP < 0 -> luc day boot day ban chan ra TRUOC (+X) -> nang mui LEN (+Z)!
        //     + Dong thoi vi sai ga 4 ong (Boot vs Back cho Pitch, Boot L vs R cho Roll, Scissor + Back L/R cho Yaw)!
        let f_back_est = base_back_th * (max_arr[2] + max_arr[3]);
        let f_back_fwd = f_back_est * back_tilt.sin();
        let f_vert_est = (m * g_mag.max(1.5)).max(2.0);
        let f_boot_est = (base_boot_th * (max_arr[0] + max_arr[1])).max(2.0);

        let f_req_fwd = m * a_fwd_des - f_back_fwd;
        let desired_pitch_rad = (-f_req_fwd / f_vert_est).clamp(-0.46, 0.46);
        // Khi co gio ngang (+Z hoac -Z): chia luc chong gio giua nghieng than Roll (toi +-28 deg)
        // va xoay ngang 2 khop hong hip_roll (toi da +-21.5 deg theo gioi han XML +-22 deg!)
        let raw_roll_req = (m * a_right_des / f_vert_est).clamp(-0.90, 0.90);
        let desired_roll_rad = (raw_roll_req * 0.62).clamp(-0.48, 0.48);
        let leg_roll_vec_cmd = (m * a_right_des / f_boot_est * 0.82).clamp(-0.37, 0.37);

        let (diff_roll, diff_pitch, diff_yaw) = if self.cfg.enable_attitude_pid {
            let pitch_err = desired_pitch_rad - cur_pitch_rad;
            let roll_err = desired_roll_rad - cur_roll_rad;
            let pitch_i_lim = if self.cfg.back_fixed_throttle_mode { 0.85 } else { 0.45 };
            self.pitch_integral = (self.pitch_integral + pitch_err * dt).clamp(-pitch_i_lim, pitch_i_lim);
            self.roll_integral = (self.roll_integral + roll_err * dt).clamp(-0.85, 0.85);

            // Vong trong Pitch/Roll bang thong CAO (dap ung trong ~0.09s, khong bi tre pha gay luon!):
            let kp_p = self.cfg.kp_att * 4.40;
            let kd_p = self.cfg.kd_att * 2.35;
            let u_pitch_pd = (kp_p * pitch_err - kd_p * pitch_rate).clamp(-0.95, 0.95);
            let u_pitch = (u_pitch_pd + 1.40 * self.pitch_integral).clamp(-1.0, 1.0);

            // Vong trong Roll du luc chong mo-men gio ngang tren dau + mo-men phan luc khi 2 chan xoay hip_roll
            let u_roll_pd = (self.cfg.kp_att * 3.85 * roll_err - self.cfg.kd_att * 2.45 * roll_rate)
                .clamp(-0.95, 0.95);
            let u_roll = (u_roll_pd + 1.55 * self.roll_integral).clamp(-1.0, 1.0);

            let u_yaw = (self.cfg.kp_yaw * (yaw_err_rad + self.cmd_turn * 0.45)
                - self.cfg.kd_yaw * 1.65 * yaw_rate)
                .clamp(-0.60, 0.60);

            let (raw_leg_p, raw_hip_trim) = if self.cfg.back_fixed_throttle_mode {
                // Che do khoa ga ong lung: dung doi trong tam chan `hip_trim` (minimum-phase, khong triet luc phanh!)
                // de giu goc Pitch, con co chan `raw_leg_p` tap trung giam chan toc do goc `pitch_rate`!
                let lp = (-(kp_p * 0.22 * pitch_err - kd_p * 0.75 * pitch_rate)).clamp(-0.42, 0.42);
                let ht = (2.15 * self.pitch_integral
                    + 1.10 * pitch_err
                    - 0.24 * pitch_rate
                    + desired_pitch_rad * 0.85)
                    .clamp(-0.95, 0.82);
                (lp, ht)
            } else {
                let lp = (-u_pitch_pd * 0.52).clamp(-0.48, 0.48);
                // +desired_pitch_rad: gio nguoc (desired_pitch < 0) duoi chan ra sau, tat gio / phanh dua chan ra truoc!
                let ht = (0.95 * self.pitch_integral
                    + 0.30 * pitch_err
                    + desired_pitch_rad * 0.85)
                    .clamp(-0.42, 0.52);
                (lp, ht)
            };
            // Xoay ngang 2 khop hong `left_hip_roll / right_hip_roll` toi +-21.5 deg de bẻ 2 ong ten lua chan chong gio ngang!
            let raw_leg_r = (leg_roll_vec_cmd + roll_rate * 0.06).clamp(-0.375, 0.375);
            let raw_scissor = (u_yaw * 0.65).clamp(-0.38, 0.38);

            let lp_f = (dt * 48.0).min(1.0);
            self.flight_leg_pitch_cmd_rad += (raw_leg_p - self.flight_leg_pitch_cmd_rad) * lp_f;
            self.flight_hip_trim_rad += (raw_hip_trim - self.flight_hip_trim_rad) * lp_f;
            self.flight_leg_roll_cmd_rad += (raw_leg_r - self.flight_leg_roll_cmd_rad) * lp_f;
            self.flight_leg_yaw_scissor_rad += (raw_scissor - self.flight_leg_yaw_scissor_rad) * lp_f;

            (u_roll, u_pitch, u_yaw)
        } else {
            self.pitch_integral *= 0.92;
            self.roll_integral *= 0.92;
            self.flight_leg_pitch_cmd_rad *= 0.94;
            self.flight_hip_trim_rad *= 0.94;
            self.flight_leg_roll_cmd_rad *= 0.94;
            self.flight_leg_yaw_scissor_rad *= 0.94;
            (0.0, 0.0, 0.0)
        };

        // Phan bo ga vi sai thuan vat ly len 4 ong ten lua:
        // - Boot Left (z < 0) vs Boot Right (z > 0): tao mo-men Roll lon (+0.086 m tay don!)
        // - Boot (phia truoc CoM) vs Back (phia sau x=-0.062 m): tao mo-men Pitch 2 chieu!
        // - Back Left vs Back Right: vi sai tao mo-men Yaw bo tro cho scissor 2 ong chan!
        let mut th_cmd = if self.cfg.back_fixed_throttle_mode {
            // Che do ga ong lung co dinh: 2 ong lung khoa dung `manual_back_throttle`,
            // 2 ong chan giu Do cao + Roll, con Pitch do 100% khop co chan + hong (ankle/hip_pitch) bẻ goc!
            [
                (base_boot_th + diff_roll * 0.65).clamp(0.0, 1.0),
                (base_boot_th - diff_roll * 0.65).clamp(0.0, 1.0),
                base_back_th.clamp(0.0, 1.0),
                base_back_th.clamp(0.0, 1.0),
            ]
        } else {
            [
                (base_boot_th + diff_roll * 0.68 + diff_pitch * 0.68).clamp(0.0, 1.0),
                (base_boot_th - diff_roll * 0.68 + diff_pitch * 0.68).clamp(0.0, 1.0),
                (base_back_th + diff_roll * 0.28 - diff_pitch * 0.85 - diff_yaw * 0.45).clamp(0.0, 1.0),
                (base_back_th - diff_roll * 0.28 - diff_pitch * 0.85 + diff_yaw * 0.45).clamp(0.0, 1.0),
            ]
        };

        // Chuan hoa luc day thang dung khi bao hoa vi sai (tranh bay vot len cao khi nghieng mui lai RC nhanh!)
        if !self.cfg.back_fixed_throttle_mode && self.cfg.enable_altitude_hold {
            let f_vert_cmd: f32 = (0..4)
                .map(|i| th_cmd[i] * max_arr[i] * dir_w[i].y.max(0.05))
                .sum();
            if f_vert_cmd > f_total_vert_req + 0.35 && f_vert_cmd > 1e-3 {
                let scale = (f_total_vert_req / f_vert_cmd).clamp(0.35, 1.0);
                for th in &mut th_cmd {
                    *th *= scale;
                }
            }
        }

        // 6. CHI AP DUNG 4 LUC DAY TEN LUA THUC TAI 4 LOA PHUOT — TUYET DOI KHONG CO LUC GIA / MO-MEN GIA!
        let mut total_thrust_mag = 0.0_f32;
        for i in 0..4 {
            let f_mag = th_cmd[i] * max_arr[i];
            let f_vec = dir_w[i] * f_mag;
            self.thruster_throttle[i] = if max_arr[i] > 1e-4 { th_cmd[i] } else { 0.0 };
            self.thruster_thrust_n[i] = f_mag;
            self.thruster_world_force[i] = f_vec;
            total_thrust_mag += f_mag;

            if f_mag > 1e-4 {
                if let Some(rb) = bodies.get_mut(target_bodies[i]) {
                    rb.add_force_at_point(f_vec, Point::from(pos_w[i]), true);
                }
            }
        }

        // 7. Dot nhien lieu theo phuong trinh Tsiolkovsky & cap nhat khoi luong thuc len trunk_base
        if total_thrust_mag > 1e-4 {
            let dm = (total_thrust_mag / (self.cfg.isp_seconds * G0)) * dt;
            self.fuel_mass = (self.fuel_mass - dm).max(0.0);
            if self.fuel_mass <= 1e-5 {
                self.fuel_mass = 0.0;
                self.fuel_empty = true;
            }
            self.sync_trunk_fuel_mass(bodies);
        }
    }

    /// Vat ly CHONG CHONG TRE 100% THUC TE (KHONG CO cyclic_tau gia, KHONG gan cung luc nang!):
    /// - Luc nang canh quat chuan khi dong hoc: T = C_T * rho * n^2 * D^4 * G_IGE (voi n = RPM/60, D = 2R)
    /// - Mo-men phan luc Dinh luat III Newton: tau_Q = C_Q * rho * n^2 * D^5:
    ///     + Che do 1 canh don (`bamboo_coaxial == false`): phan luc xoay nguoc than vit cuc manh khi roi san!
    ///     + Che do Dong truc 2 tang (`bamboo_coaxial == true`): 2 tang quay nguoc chieu triet xoay + vi sai RPM lai Yaw!
    /// - Khong bom mo-men gia vao `trunk_base`: moi luc nang va dieu huong X/Z den 100% tu truc quat tren dinh dau + khop co/dau!
    fn apply_bamboo_copter_physics(
        &mut self,
        dt: Real,
        eff_g: Vector<Real>,
        env: &Environment,
        bodies: &mut RigidBodySet,
    ) {
        const CT_PROP: Real = 0.11;
        const CQ_PROP: Real = 0.0115;
        const COAX_EFF: Real = 0.85;

        let Some(root_handle) = self.handle else {
            return;
        };
        let s = self.cfg.scale.max(0.25);
        let head_idx = self.head_link_idx.unwrap_or(0);
        let head_handle = self
            .link_handles
            .get(head_idx)
            .copied()
            .unwrap_or(root_handle);
        let q_head_up = self
            .link_upright_rot(head_idx, bodies)
            .or_else(|| self.link_upright_rot(0, bodies))
            .unwrap_or_else(UnitQuaternion::identity);
        let head_pos = bodies
            .get(head_handle)
            .map(|rb| *rb.translation())
            .unwrap_or_else(|| vector![0.0, 0.25, 0.0]);

        let rotor_offset_local = vector![
            self.cfg.bamboo_offset_x_m * s,
            (self.cfg.bamboo_offset_y_m + 0.032) * s,
            0.0
        ];
        let rotor_world_pos = head_pos + q_head_up * rotor_offset_local;
        let rotor_up = q_head_up * vector![0.0, 1.0, 0.0];
        self.bamboo_world_pos = rotor_world_pos;
        self.bamboo_world_downwash_dir = -rotor_up;

        if !self.cfg.bamboo_enabled {
            self.bamboo_throttle = 0.0;
            self.bamboo_thrust_n = 0.0;
            self.bamboo_max_avail_thrust_n = 0.0;
            self.bamboo_power_w = 0.0;
            self.bamboo_reaction_torque_nm = 0.0;
            self.bamboo_rpm *= 1.0 - (dt * 6.0).min(1.0);
            self.bamboo_ground_effect_factor = 1.0;
            self.bamboo_world_force = vector![0.0, 0.0, 0.0];
            self.bamboo_head_pitch_cmd_rad *= 0.9;
            self.bamboo_head_roll_cmd_rad *= 0.9;
            return;
        }

        let env_s = env.sample(rotor_world_pos, vector![0.0, 0.0, 0.0], 0.0);
        let local_rho = env_s.rho;

        // Hieu ung mat dat Cheeseman-Bennett cho dia quat chong chong tre (dung z_AGL tu EnvSample!)
        let r_eff = (self.cfg.bamboo_rotor_radius_m * s).max(0.02);
        let d_eff = 2.0 * r_eff;
        let ge_factor = if self.cfg.bamboo_ground_effect && env_s.altitude_agl < 4.5 * r_eff {
            let h = env_s.altitude_agl.max(r_eff * 0.65);
            let denom = (1.0 - (r_eff / (4.0 * h)).powi(2)).clamp(0.72, 1.0);
            (1.0 / denom).clamp(1.0, 1.38)
        } else {
            1.0
        };
        self.bamboo_ground_effect_factor = ge_factor;

        // Luc nang cuc dai THUC TE tu T = C_T * rho * n_max^2 * D^4 (chan khong rho=0 -> 0 N!)
        let max_avail_n = self.bamboo_aerodynamic_max_thrust_n(local_rho, ge_factor);
        self.bamboo_max_avail_thrust_n = max_avail_n;
        let m = self.total_mass();
        let g_mag = (-eff_g.y).max(0.0);

        let mut yaw_diff_frac = 0.0_f32;
        let rpm_frac_cmd = if self.battery_empty {
            // Het pin -> dong co chong chong tre ngung cap dien, canh quay cham dan theo quan tinh!
            self.bamboo_head_pitch_cmd_rad *= 0.92;
            self.bamboo_head_roll_cmd_rad *= 0.92;
            0.0
        } else if self.mode == DuckControlMode::BambooCopterFlight {
            let est_pos = self.sensors.est_pos;
            let est_vel = self.sensors.est_vel;
            let est_fwd = self.sensors.est_fwd;
            let est_up = self.sensors.est_up;

            let ay_cmd = if self.cfg.enable_altitude_hold {
                let err_y = self.cfg.target_y_m - est_pos.y;
                self.alt_integral = (self.alt_integral + err_y * dt).clamp(-2.0, 2.0);
                (self.cfg.kp_alt * err_y + self.cfg.ki_alt * self.alt_integral
                    - self.cfg.kd_alt * est_vel.y)
                    .clamp(-7.5, 12.0)
            } else {
                self.alt_integral = 0.0;
                self.cmd_alt * 7.0
            };

            // Dieu huong ngang X/Z 100% bang cach bẻ goc khop co/dau mang chong chong tre!
            let horiz_fwd = {
                let f = vector![est_fwd.x, 0.0, est_fwd.z];
                if f.norm_squared() > 1e-6 {
                    f.normalize()
                } else {
                    vector![1.0, 0.0, 0.0]
                }
            };
            let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];
            let (ax_w, az_w) = if self.cmd_forward.abs() > 0.05 || self.cmd_right.abs() > 0.05 {
                let spd = self.cfg.pilot_speed_mps.clamp(0.4, 6.0);
                let v_des = horiz_fwd * (self.cmd_forward * spd)
                    + horiz_right * (self.cmd_right * spd * 0.85);
                let a = (v_des - vector![est_vel.x, 0.0, est_vel.z]) * 1.8;
                (a.x.clamp(-4.5, 4.5), a.z.clamp(-4.5, 4.5))
            } else if self.cfg.enable_position_hold {
                let ex = self.cfg.target_x_m - est_pos.x;
                let ez = self.cfg.target_z_m - est_pos.z;
                self.pos_integral_x = (self.pos_integral_x + ex * dt).clamp(-8.0, 8.0);
                self.pos_integral_z = (self.pos_integral_z + ez * dt).clamp(-8.0, 8.0);
                let ax = (self.cfg.kp_pos * 0.80 * ex + self.cfg.ki_pos * 0.90 * self.pos_integral_x
                    - self.cfg.kd_pos * 1.05 * est_vel.x)
                    .clamp(-5.2, 5.2);
                let az = (self.cfg.kp_pos * 0.80 * ez + self.cfg.ki_pos * 0.90 * self.pos_integral_z
                    - self.cfg.kd_pos * 1.05 * est_vel.z)
                    .clamp(-5.2, 5.2);
                (ax, az)
            } else {
                (0.0, 0.0)
            };

            let a_fwd = ax_w * horiz_fwd.x + az_w * horiz_fwd.z;
            let a_right = ax_w * horiz_right.x + az_w * horiz_right.z;
            // Nghieng dau ra truoc (pitch_cmd < 0) de vector luc nang nghieng ve +X; nghieng dau sang phai (roll_cmd > 0) de day +Z
            let des_hp = (-a_fwd / g_mag.max(2.0)).atan().clamp(-0.36, 0.36);
            let des_hr = (a_right / g_mag.max(2.0)).atan().clamp(-0.36, 0.36);
            let lp = (dt * 16.0).min(1.0);
            self.bamboo_head_pitch_cmd_rad += (des_hp - self.bamboo_head_pitch_cmd_rad) * lp;
            self.bamboo_head_roll_cmd_rad += (des_hr - self.bamboo_head_roll_cmd_rad) * lp;

            // Vi sai toc do 2 tang dong truc (chi co tac dung khi `bamboo_coaxial == true`) de giu/xoay Yaw thuan vat ly!
            if self.cfg.bamboo_coaxial && self.cfg.enable_attitude_pid {
                let cur_yaw_deg = -self.sensors.est_yaw_deg;
                let mut yaw_err_deg = self.cfg.target_yaw_deg - cur_yaw_deg;
                while yaw_err_deg > 180.0 {
                    yaw_err_deg -= 360.0;
                }
                while yaw_err_deg < -180.0 {
                    yaw_err_deg += 360.0;
                }
                let yaw_rate = self.sensors.est_angvel.dot(&est_up);
                yaw_diff_frac = ((yaw_err_deg.to_radians() + self.cmd_turn * 0.55) * 0.55
                    - yaw_rate * 0.22)
                    .clamp(-0.22, 0.22);
            }

            // Nghich dao cong thuc binh phuong T ~ RPM^2 de tinh ga RPM can thiet
            let req_lift = (m * (g_mag + ay_cmd) / rotor_up.y.max(0.55)).max(0.0);
            let auto_rpm_frac = if max_avail_n > 1e-4 {
                (req_lift / max_avail_n).clamp(0.0, 1.0).sqrt()
            } else {
                1.0 // Khi chan khong rho=0, dong co van quay het toc do nhung luc nang = 0 N!
            };
            (auto_rpm_frac + self.manual_bamboo_throttle).clamp(0.0, 1.0)
        } else if self.mode == DuckControlMode::JetpackFlight {
            self.bamboo_head_pitch_cmd_rad *= 0.92;
            self.bamboo_head_roll_cmd_rad *= 0.92;
            let rockets_available =
                !self.fuel_empty && (self.cfg.boot_enabled || self.cfg.back_enabled);
            if !rockets_available && self.cfg.enable_altitude_hold {
                let err_y = self.cfg.target_y_m - self.sensors.est_pos.y;
                let ay = (self.cfg.kp_alt * err_y - self.cfg.kd_alt * self.sensors.est_vel.y)
                    .clamp(-6.0, 10.0);
                let req = (m * (g_mag + ay) / rotor_up.y.max(0.45)).max(0.0);
                if max_avail_n > 1e-4 {
                    ((req / max_avail_n).clamp(0.0, 1.0).sqrt() + self.manual_bamboo_throttle)
                        .clamp(0.0, 1.0)
                } else {
                    self.manual_bamboo_throttle.clamp(0.0, 1.0)
                }
            } else if self.manual_bamboo_throttle > 0.01 {
                self.manual_bamboo_throttle.clamp(0.0, 1.0)
            } else {
                0.35
            }
        } else {
            self.bamboo_head_pitch_cmd_rad *= 0.92;
            self.bamboo_head_roll_cmd_rad *= 0.92;
            self.manual_bamboo_throttle.clamp(0.0, 1.0)
        };

        // Dong luc hoc quay canh bac 1 (RPM tang/giam theo quan tinh dia quat)
        let target_rpm = rpm_frac_cmd * self.cfg.bamboo_max_rpm;
        let spin_alpha = (dt * 10.0).min(1.0);
        self.bamboo_rpm += (target_rpm - self.bamboo_rpm) * spin_alpha;

        let n_avg = self.bamboo_rpm / 60.0;
        let (n_upper, n_lower) = if self.cfg.bamboo_coaxial {
            (
                (n_avg * (1.0 - yaw_diff_frac)).max(0.0),
                (n_avg * (1.0 + yaw_diff_frac)).max(0.0),
            )
        } else {
            (n_avg.max(0.0), 0.0)
        };

        self.bamboo_angle_rad =
            (self.bamboo_angle_rad + n_upper * std::f32::consts::TAU * dt) % std::f32::consts::TAU;
        self.bamboo_lower_angle_rad = (self.bamboo_lower_angle_rad
            - n_lower * std::f32::consts::TAU * dt)
            .rem_euclid(std::f32::consts::TAU);

        let d4 = d_eff.powi(4);
        let d5 = d4 * d_eff;

        // Tinh so Mach dau canh M_tip = omega*R / a(h) & so Reynolds canh Re_tip (quan trong cho Ingenuity Sao Hoa!)
        let v_tip = std::f32::consts::TAU * n_upper.max(n_lower) * r_eff;
        let tip_mach = env_s.mach(v_tip);
        let tip_re = env_s.reynolds(v_tip, (0.14 * r_eff).max(0.012));
        self.last_mach = tip_mach;
        self.last_reynolds = tip_re;
        // Ton hao nen khi xuyen am khi M_tip > 0.72 & tang can ma sat khi Re_tip thap (< 5e4)
        let mach_thrust_eff = if tip_mach > 0.72 {
            (1.0 - 0.55 * (tip_mach - 0.72).min(0.45)).clamp(0.62, 1.0)
        } else {
            1.0
        };
        let mach_torque_mul = if tip_mach > 0.72 {
            1.0 + 1.8 * (tip_mach - 0.72).powi(2)
        } else {
            1.0
        };
        let re_torque_mul = if tip_re > 100.0 && tip_re < 60_000.0 {
            (1.0 + 0.35 * ((60_000.0 / tip_re).powf(0.28) - 1.0)).clamp(1.0, 1.85)
        } else {
            1.0
        };
        let q_mult = mach_torque_mul * re_torque_mul;

        // Tinh luc nang THUC T = C_T * rho * n^2 * D^4 * G_IGE * eta_M va mo-men phan luc THUC tau_Q!
        let (f_mag, net_yaw_torque_nm, mech_power_w) = if self.cfg.bamboo_coaxial {
            let t_u = COAX_EFF * CT_PROP * local_rho * n_upper * n_upper * d4 * ge_factor * mach_thrust_eff;
            let t_l = COAX_EFF * CT_PROP * local_rho * n_lower * n_lower * d4 * ge_factor * mach_thrust_eff;
            let q_u = CQ_PROP * local_rho * n_upper * n_upper * d5 * q_mult;
            let q_l = CQ_PROP * local_rho * n_lower * n_lower * d5 * q_mult;
            // Tang tren quay CCW (+Y) -> phan luc CW (-q_u); tang duoi quay CW (-Y) -> phan luc CCW (+q_l)
            let net_q = q_l - q_u;
            let p_w = std::f32::consts::TAU * (n_upper * q_u + n_lower * q_l);
            (t_u + t_l, net_q, p_w)
        } else {
            let t_u = CT_PROP * local_rho * n_upper * n_upper * d4 * ge_factor * mach_thrust_eff;
            let q_u = CQ_PROP * local_rho * n_upper * n_upper * d5 * q_mult;
            // 1 canh don quay CCW (+Y) -> Dinh luat III Newton sinh phan luc xoay than nguoc chieu (-q_u)!
            let p_w = std::f32::consts::TAU * n_upper * q_u;
            (t_u, -q_u, p_w)
        };

        let f_vec = rotor_up * f_mag;
        self.bamboo_throttle = if self.cfg.bamboo_max_rpm > 1.0 {
            (self.bamboo_rpm / self.cfg.bamboo_max_rpm).clamp(0.0, 1.0)
        } else {
            0.0
        };
        self.bamboo_thrust_n = f_mag;
        self.bamboo_power_w = mech_power_w;
        self.bamboo_reaction_torque_nm = net_yaw_torque_nm;
        self.bamboo_world_force = f_vec;

        // Dat luc nang THUC tai truc quat tren `head_handle` va mo-men phan luc Dinh luat III Newton
        // truyen qua truc khop co vao `root_handle` (free-base Featherstone) — TUYET DOI KHONG CO cyclic_tau gia!
        if f_mag > 1e-4 {
            if let Some(rb) = bodies.get_mut(head_handle) {
                rb.add_force_at_point(f_vec, Point::from(rotor_world_pos), true);
            }
        }
        if net_yaw_torque_nm.abs() > 1e-5 {
            if let Some(rb) = bodies.get_mut(root_handle) {
                rb.add_torque(rotor_up * net_yaw_torque_nm, true);
            }
        }
    }

    /// Khi dong hoc CANH VIT GON HAM ROI & DIEU HUONG HA CANH (KHONG CAN DUOI, 100% Airfoil Blade-Element THUC!):
    /// - Bay len dung Ten lua hoac Chong chong tre; khi ha canh / het xang: canh vit gon (~28cm/ben) bung rong
    ///   va dap nhanh hoat dong nhu mot chiec du sinh hoc + canh luon dieu huong:
    ///     + Nhip dap xuong (Downstroke): sinh luc can khi dong & xoay mep truoc (LEV) ham toc do roi manh!
    ///     + Nhip nhac len (Upstroke): gap co tay (0.42x) + xoay luot gio (feathering) de khong keo roi xuong!
    ///     + Khong can duoi: goc chu V cao (Dihedral) + vi sai bien do dap trai/phai + pronation tien/lui tu giu
    ///       thang bang va lai vi tri ha canh (WASD / Q-E hoac tu dong ve Target X, Z)!
    ///     + Chan khong (rho = 0) -> luc canh = 0.0 N (tuyet doi KHONG co luc gia!).
    fn apply_wings_aerodynamics(
        &mut self,
        dt: Real,
        sim_time: Real,
        env: &Environment,
        cfd: &CfdGrid3D,
        bodies: &mut RigidBodySet,
    ) {
        self.wings_lift_vec = vector![0.0, 0.0, 0.0];
        self.wings_drag_vec = vector![0.0, 0.0, 0.0];
        self.wings_left_lift_vec = vector![0.0, 0.0, 0.0];
        self.wings_right_lift_vec = vector![0.0, 0.0, 0.0];
        self.wings_aoa_deg = 0.0;
        self.wings_tail_elev_rad = 0.0;
        self.wings_tail_rudder_rad = 0.0;
        self.wings_flap_power_w = 0.0;

        let Some(root_handle) = self.handle else {
            return;
        };
        let Some(q_trunk_up) = self.link_upright_rot(0, bodies) else {
            return;
        };
        let Some((trunk_pos, trunk_vel, trunk_omega)) = bodies
            .get(root_handle)
            .map(|rb| (*rb.translation(), *rb.linvel(), *rb.angvel()))
        else {
            return;
        };
        let s = self.cfg.scale.max(0.25);

        if !self.cfg.wings_enabled {
            self.wings_flap_angle_rad *= 0.9;
            self.wings_left_flap_rad *= 0.9;
            self.wings_right_flap_rad *= 0.9;
            self.wings_outer_fold_rad *= 0.9;
            self.wings_live_hz = 0.0;
            self.wings_flap_throttle = 0.0;
            return;
        }

        let sole_h = self.sole_height_below_trunk();
        let agl = (trunk_pos.y - sole_h).max(0.0);
        let airborne = (!self.left_foot_in_contact && !self.right_foot_in_contact) || agl > 0.08 * s;

        // Kich hoat che do dap canh ham roi khi o che do WingFlapFlight HOAC khi dang roi tu do ma khong bung du
        let rocket_out_airborne = self.mode == DuckControlMode::JetpackFlight && self.fuel_empty && airborne;
        let auto_flutter_brake = !self.parachute_deployed
            && airborne
            && (self.mode == DuckControlMode::WingFlapFlight
                || rocket_out_airborne
                || trunk_vel.y < -0.75);

        // 1. Goc bung canh (tu bung rong khi ha canh / roi / bay gio; xep gon khi dung yen tren san!)
        let target_spread = if auto_flutter_brake {
            self.cfg.wings_spread_deg.clamp(68.0, 95.0)
        } else if self.cfg.wings_auto_spread {
            if airborne || trunk_vel.norm() > 0.7 {
                self.cfg.wings_spread_deg.clamp(20.0, 95.0)
            } else {
                12.0
            }
        } else {
            self.cfg.wings_spread_deg.clamp(0.0, 95.0)
        };
        let spread_alpha = (dt * 10.0).min(1.0);
        self.wings_current_spread_deg +=
            (target_spread - self.wings_current_spread_deg) * spread_alpha;

        // 2. Dieu khien dap canh ham roi & lai vi tri ha canh (WASD / Q-E hoac Target X, Z) — KHONG CAN DUOI!
        let mut flap_throttle = 0.55_f32;
        let mut roll_diff = 0.0_f32;
        let mut steer_fwd = 0.0_f32;
        let mut steer_right = 0.0_f32;
        let mut steer_yaw = 0.0_f32;

        if auto_flutter_brake {
            let est_pos = self.sensors.est_pos;
            let est_vel = self.sensors.est_vel;
            let est_up = self.sensors.est_up;
            let est_fwd = self.sensors.est_fwd;
            let est_omega = self.sensors.est_angvel;

            let horiz_fwd = {
                let f = vector![est_fwd.x, 0.0, est_fwd.z];
                if f.norm_squared() > 1e-6 {
                    f.normalize()
                } else {
                    vector![1.0, 0.0, 0.0]
                }
            };
            let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];

            // Toc do dap tang theo toc do roi + FLARE manh hon khi gan cham dat (agl < 0.85m)!
            let fall_spd = (-est_vel.y).max(0.0);
            let flare_boost = if agl < 0.85 * s && fall_spd > 0.6 {
                0.28
            } else {
                0.0
            };
            flap_throttle = (0.55 + fall_spd * 0.14 + flare_boost).clamp(0.45, 1.25);

            // Lenh lai vi tri dap (RC WASD/QE uu tien; neu khong nhan phim & bat position_hold thi luon ve Target X/Z)
            if self.cmd_forward.abs() > 0.05
                || self.cmd_right.abs() > 0.05
                || self.cmd_turn.abs() > 0.05
            {
                steer_fwd = self.cmd_forward.clamp(-1.0, 1.0);
                steer_right = self.cmd_right.clamp(-1.0, 1.0);
                steer_yaw = self.cmd_turn.clamp(-1.0, 1.0);
            } else if self.cfg.enable_position_hold && self.mode == DuckControlMode::WingFlapFlight {
                let ex = self.cfg.target_x_m - est_pos.x;
                let ez = self.cfg.target_z_m - est_pos.z;
                let e_fwd = ex * horiz_fwd.x + ez * horiz_fwd.z;
                let e_right = ex * horiz_right.x + ez * horiz_right.z;
                let v_fwd = est_vel.x * horiz_fwd.x + est_vel.z * horiz_fwd.z;
                let v_right = est_vel.x * horiz_right.x + est_vel.z * horiz_right.z;
                steer_fwd = (e_fwd * 0.70 - v_fwd * 0.35).clamp(-1.0, 1.0);
                steer_right = (e_right * 0.70 - v_right * 0.35).clamp(-1.0, 1.0);
            }

            // On dinh Roll tu nhien bang vi sai bien do dap trai/phai + nghieng lai ngang
            if self.cfg.enable_attitude_pid {
                let cur_roll = (est_up.dot(&horiz_right)).atan2(est_up.y);
                let roll_rate = est_omega.dot(&horiz_fwd);
                let des_roll = (steer_right * 0.24).clamp(-0.28, 0.28);
                roll_diff = (1.35 * (des_roll - cur_roll) - 0.55 * roll_rate).clamp(-0.48, 0.48);
            }
        }
        self.wings_flap_throttle = flap_throttle;

        // 3. Dong hoc dap canh theo dung tan so `wings_flap_hz` & bien do `wings_flap_amp_deg`
        let base_hz = self.cfg.wings_flap_hz.clamp(0.0, 14.0);
        let base_amp = self.cfg.wings_flap_amp_deg.to_radians().clamp(0.0, 1.05);
        let eff_hz = if auto_flutter_brake {
            (base_hz * (0.72 + 0.34 * flap_throttle)).clamp(3.0, 11.5)
        } else {
            base_hz
        };
        let eff_amp_base = if auto_flutter_brake {
            (base_amp * (0.78 + 0.24 * flap_throttle)).clamp(0.28, 1.00)
        } else {
            base_amp
        };

        let mut phi_dot_l = 0.0_f32;
        let mut phi_dot_r = 0.0_f32;
        let flap_active = !self.battery_empty
            && self.cfg.wings_enable_flap
            && eff_hz > 0.05
            && eff_amp_base > 1e-3
            && (auto_flutter_brake || (self.mode == DuckControlMode::WingFlapFlight && airborne));

        if flap_active {
            self.wings_live_hz = eff_hz;
            self.wings_flap_phase_rad =
                (self.wings_flap_phase_rad + std::f32::consts::TAU * eff_hz * dt)
                    % std::f32::consts::TAU;
            let s_ph = self.wings_flap_phase_rad.sin();
            let c_ph = self.wings_flap_phase_rad.cos();
            let omega_ph = std::f32::consts::TAU * eff_hz;

            let amp_l = (eff_amp_base * (1.0 + roll_diff)).clamp(0.18, 1.05);
            let amp_r = (eff_amp_base * (1.0 - roll_diff)).clamp(0.18, 1.05);
            self.wings_left_flap_rad = amp_l * s_ph;
            self.wings_right_flap_rad = amp_r * s_ph;
            self.wings_flap_angle_rad = 0.5 * (self.wings_left_flap_rad + self.wings_right_flap_rad);
            phi_dot_l = amp_l * omega_ph * c_ph;
            phi_dot_r = amp_r * omega_ph * c_ph;
        } else {
            self.wings_live_hz = 0.0;
            let d = 1.0 - (dt * 9.0).min(1.0);
            self.wings_flap_angle_rad *= d;
            self.wings_left_flap_rad *= d;
            self.wings_right_flap_rad *= d;
        }

        // Gap co tay canh ngoai khi nhac len (upstroke) & duoi thang ban rong khi dap xuong ham roi!
        let avg_phi_dot = 0.5 * (phi_dot_l + phi_dot_r);
        let target_fold = if flap_active && avg_phi_dot > 0.0 {
            ((avg_phi_dot / 14.0).clamp(0.0, 1.0)) * 0.78
        } else {
            0.0
        };
        self.wings_outer_fold_rad += (target_fold - self.wings_outer_fold_rad) * (dt * 28.0).min(1.0);

        // 4. Tich phan 4 dai Phan tu Canh moi ben (8 Blade-Element Strips) — 100% Airfoil + LEV ham roi THUC!
        let spread_frac = (self.wings_current_spread_deg.to_radians().sin()).clamp(0.10, 1.0);
        let local_rho = env.air_density_at(trunk_pos.y);
        if local_rho <= 0.0 || (!env.enable_drag && !env.enable_wind) {
            return;
        }

        let s2 = s * s;
        let chord_eff = (self.cfg.wings_chord_m * s).max(0.02);
        let base_inc = self.cfg.wings_incidence_deg.to_radians();
        // Goc chu V cao hon khi dang ha canh de tu on dinh Roll nhu canh chim luon (khong can duoi!)
        let dih = (self.cfg.wings_dihedral_deg + if auto_flutter_brake { 8.0 } else { 0.0 })
            .clamp(-10.0, 32.0)
            .to_radians();
        const N_STRIPS: usize = 4;

        let mut total_lift = vector![0.0, 0.0, 0.0];
        let mut total_drag = vector![0.0, 0.0, 0.0];
        let mut total_torque = vector![0.0, 0.0, 0.0];
        let mut aoa_sum = 0.0_f32;
        let mut strip_count = 0.0_f32;
        let mut flap_power_sum = 0.0_f32;

        // Pronation tien/lui & vi sai xoay Yaw cho dieu huong ha canh
        let pronation_bias = (-steer_fwd * 0.42).clamp(-0.46, 0.46);
        let yaw_pronation_diff = (steer_yaw * 0.30).clamp(-0.32, 0.32);

        for (side_idx, side) in [-1.0_f32, 1.0_f32].iter().enumerate() {
            let phi_side = if side_idx == 0 {
                self.wings_left_flap_rad
            } else {
                self.wings_right_flap_rad
            };
            let phi_dot_side = if side_idx == 0 { phi_dot_l } else { phi_dot_r };

            let stroke_fold = if phi_dot_side > 0.05 { 0.42_f32 } else { 1.0_f32 };
            let area_wing = self.cfg.wings_area_each_m2 * s2 * spread_frac * stroke_fold;
            let span_each = (area_wing / chord_eff).clamp(0.06 * s, 0.85 * s);
            let strip_profile = AirfoilProfile::cambered_wing(
                area_wing / N_STRIPS as Real,
                chord_eff,
                self.cfg.wings_aspect_ratio.max(1.8),
            );

            let mut side_lift = vector![0.0, 0.0, 0.0];
            let mut side_cp_mid = trunk_pos;
            let mut side_mid_inc = base_inc;
            let side_pron_yaw = if side_idx == 0 {
                yaw_pronation_diff
            } else {
                -yaw_pronation_diff
            };

            for k in 0..N_STRIPS {
                let frac = (k as Real + 0.5) / N_STRIPS as Real;
                let r_k = frac * span_each;
                let z_arm = self.cfg.wings_half_spacing_z_m * s + r_k * (dih + phi_side).cos();
                // Nang diem dat luc khi dong len cao nhe (+0.055m tren CoM) de tao hieu ung con lac tu dung thang khi ham roi!
                let cp_local = vector![
                    self.cfg.wings_offset_x_m * s,
                    (self.cfg.wings_offset_y_m + 0.045) * s + r_k * (dih + phi_side).sin(),
                    side * z_arm
                ];
                let cp_world = trunk_pos + q_trunk_up * cp_local;
                if k == 2 {
                    side_cp_mid = cp_world;
                }

                let lw = cfd
                    .sample_velocity_trilinear(cp_world)
                    .unwrap_or_else(|| env.sample_wind_at(cp_world, sim_time));

                let v_flap_y = phi_dot_side * r_k;
                let eff_v = if env.enable_drag {
                    trunk_vel + (q_trunk_up * vector![0.0, v_flap_y, 0.0])
                } else {
                    q_trunk_up * vector![0.0, v_flap_y, 0.0]
                };
                let eff_w = if env.enable_drag {
                    trunk_omega
                } else {
                    vector![0.0, 0.0, 0.0]
                };

                // Compute both loads at the same pose. Scaling the relative
                // velocity would also weaken lift produced by the wingbeat.
                let strip_load = |lw: Vector<Real>| {
                    let v_rel_world = eff_v - lw;
                    let v_fwd_rel = (-v_rel_world.dot(&(q_trunk_up * vector![1.0, 0.0, 0.0])))
                        .abs()
                        .max(0.6);
                    let feather_twist = if v_flap_y > 0.08 {
                        v_flap_y.atan2(v_fwd_rel).clamp(0.0, 1.42) * 0.96 - base_inc
                    } else if v_flap_y < -0.08 || auto_flutter_brake {
                        (pronation_bias + side_pron_yaw) * frac.sqrt()
                    } else {
                        0.0
                    };
                    let inc = (base_inc + feather_twist).clamp(-0.65, 1.45);

                    let chord_local = vector![inc.cos(), inc.sin(), 0.0].normalize();
                    let normal_base = vector![-inc.sin(), inc.cos(), 0.0];
                    let eff_dih = dih + phi_side * 0.35;
                    let normal_local =
                        (normal_base * eff_dih.cos() + vector![0.0, 0.0, -side * eff_dih.sin()])
                            .normalize();

                    let env_strip = env.sample(cp_world, eff_v, 0.0);
                    let res = compute_airfoil_forces_env(
                        &strip_profile,
                        eff_v,
                        eff_w,
                        q_trunk_up,
                        lw,
                        chord_local,
                        normal_local,
                        cp_local,
                        &env_strip,
                    );

                    // Xoay mep truoc LEV (Leading-Edge Vortex) & luc can luong ham roi khi dap xuong trong khong khi
                    // (100% ty le rho * v_down^2 * S — bang 0 khi khong dap hoac trong chan khong rho = 0!)
                    let mut f_strip = res.total_force;
                    let mut tau_strip = res.torque;
                    if auto_flutter_brake && env.enable_drag {
                        let v_down_rel = (-v_rel_world.y).max(0.0);
                        let downstroke_w = if flap_active && v_flap_y < 0.0 {
                            1.0
                        } else if !flap_active {
                            0.45
                        } else {
                            0.15
                        };
                        if v_down_rel > 0.25 {
                            // Luc ham roi binh phuong van toc (C_d_brake ~ 2.0 khi dap manh, ~0.9 khi luon thu dong)
                            let s_strip = strip_profile.area;
                            let f_brake_mag = 0.5 * local_rho * 1.95 * s_strip * v_down_rel * v_down_rel * downstroke_w;
                            // Vector lai ngang/doc thuan khi dong (nghieng luong day khi tu 2 canh dap!)
                            let glide_fwd = (steer_fwd * 0.52).clamp(-0.55, 0.55);
                            let glide_right = (steer_right * 0.52).clamp(-0.55, 0.55);
                            let dir_w = (q_trunk_up * vector![glide_fwd, 1.0, glide_right]).normalize();
                            let f_brake = dir_w * f_brake_mag;
                            f_strip += f_brake;
                            let r_arm = cp_world - trunk_pos;
                            tau_strip += r_arm.cross(&f_brake);
                        }
                    }
                    (f_strip, tau_strip, res.lift_force, res.alpha_rad, inc)
                };
                let (mut f_strip, mut tau_strip, mut lift, alpha, inc) = strip_load(lw);
                if k == 2 {
                    side_mid_inc = inc;
                }
                let fraction = self.wind_force_fraction;
                if fraction != 1.0 && lw.norm_squared() > 0.0 {
                    let (f0, t0, l0, _, _) = strip_load(Vector::zeros());
                    f_strip = f0 + (f_strip - f0) * fraction;
                    tau_strip = t0 + (tau_strip - t0) * fraction;
                    lift = l0 + (lift - l0) * fraction;
                }

                let v_flap_world = q_trunk_up * vector![0.0, v_flap_y, 0.0];
                flap_power_sum += (-f_strip.dot(&v_flap_world)).max(0.0);

                side_lift += vector![f_strip.x * 0.35, f_strip.y.max(lift.y), f_strip.z * 0.35];
                total_lift += lift;
                total_drag += f_strip - lift;
                total_torque += tau_strip;
                aoa_sum += alpha.to_degrees();
                strip_count += 1.0;
            }

            if side_idx == 0 {
                self.wings_left_cp_world = side_cp_mid;
                self.wings_left_lift_vec = side_lift;
                self.wings_left_pitch_rad = side_mid_inc;
            } else {
                self.wings_right_cp_world = side_cp_mid;
                self.wings_right_lift_vec = side_lift;
                self.wings_right_pitch_rad = side_mid_inc;
            }
        }

        // Giam chan & mo-men tu on dinh tu the khi dong hoc cua doi canh dat phia tren CoM
        // (100% ty le mat do khi local_rho -> bang 0 trong chan khong; giup vit giu than thang/nghieng nhe ~15 deg thay vi chuc ngang 90 deg!)
        if env.enable_drag && local_rho > 0.0 {
            let s_total = 2.0 * self.cfg.wings_area_each_m2 * s2 * spread_frac;
            let aero_damp = -0.55 * local_rho * s_total * trunk_vel.norm().max(1.8) * trunk_omega;
            total_torque += aero_damp;

            if auto_flutter_brake {
                let up_b = q_trunk_up * vector![0.0, 1.0, 0.0];
                let fwd_b = q_trunk_up * vector![1.0, 0.0, 0.0];
                let right_b = q_trunk_up * vector![0.0, 0.0, 1.0];
                // Mong muon than hoi cui nhe theo huong luot (~10-16 deg), KHONG bao gio chuc nam ngang 90 deg
                let desired_pitch_tilt = (steer_fwd * 0.24).clamp(-0.26, 0.26);
                let desired_roll_tilt = (steer_right * 0.22).clamp(-0.24, 0.24);
                let desired_up = (vector![0.0, 1.0, 0.0]
                    + fwd_b * desired_pitch_tilt
                    + right_b * desired_roll_tilt)
                    .normalize();
                let att_err = up_b.cross(&desired_up);
                let lift_mag = (total_lift.y + total_drag.y).clamp(1.5, 18.0);
                // Canh gan phia tren CoM tao canh tay don con lac tu nhien giu than dung thang khi dap canh
                let k_pendulum = 0.085 * s * lift_mag * (local_rho / 1.225).clamp(0.0, 2.0);
                total_torque += att_err * k_pendulum;
            }
        }

        let total_aero = total_lift + total_drag;
        self.wings_lift_vec = vector![total_lift.x, total_aero.y.max(total_lift.y), total_lift.z];
        self.wings_drag_vec = total_drag;
        self.wings_aoa_deg = if strip_count > 0.0 {
            aoa_sum / strip_count
        } else {
            0.0
        };
        self.wings_flap_power_w = flap_power_sum;

        if let Some(rb) = bodies.get_mut(root_handle) {
            rb.add_force(total_aero, true);
            rb.add_torque(total_torque, true);
        }
    }

    /// Vat ly DU KHI DONG HOC RAM-AIR (100% vat ly thuc — KHONG luc gia!):
    /// - Tu dong bung du khi het nhien lieu (ten lua) hoac het pin (chong chong / canh vo) luc dang tren khong,
    ///   hoac khi nguoi dung bam Bung du khan cap / che do `ParachuteGlide`.
    /// - Bung gian tu tu trong ~0.55s (inflation dynamics), luc can ty le rho * Cd * S * v^2 (chan khong = 0 N!).
    /// - 2 nua vom du Trai/Phai treo tren cao (+line_len tren lung): on dinh con lac thang dung tu nhien,
    ///   dong thoi DOC GOC KHOP CHAN THUC (`hip_pitch`, `hip_roll`) de doi trong tam & keo day lai vi tri ha canh!
    fn apply_parachute_aerodynamics(
        &mut self,
        dt: Real,
        sim_time: Real,
        env: &Environment,
        cfd: &CfdGrid3D,
        bodies: &mut RigidBodySet,
    ) {
        self.parachute_force_vec = vector![0.0, 0.0, 0.0];
        self.parachute_flare_active = false;

        let Some(root_handle) = self.handle else {
            return;
        };
        let Some(q_trunk_up) = self.link_upright_rot(0, bodies) else {
            return;
        };
        let Some((trunk_pos, trunk_vel, trunk_omega)) = bodies
            .get(root_handle)
            .map(|rb| (*rb.translation(), *rb.linvel(), *rb.angvel()))
        else {
            return;
        };
        let s = self.cfg.scale.max(0.25);
        let sole_h = self.sole_height_below_trunk();
        let agl = (trunk_pos.y - sole_h).max(0.0);
        let airborne = agl > 0.25 * s;

        // 1. Kiem tra dieu kien tu dong bung du khi het xang / het pin luc dang bay
        if self.cfg.parachute_enabled && !self.parachute_deployed {
            if self.mode == DuckControlMode::ParachuteGlide && agl > 0.10 * s {
                self.parachute_deployed = true;
            } else if self.cfg.parachute_auto_deploy && airborne {
                let rocket_dead = self.mode == DuckControlMode::JetpackFlight && self.fuel_empty;
                let elec_dead = matches!(
                    self.mode,
                    DuckControlMode::BambooCopterFlight | DuckControlMode::WingFlapFlight
                ) && self.battery_empty;
                if rocket_dead || elec_dead {
                    self.parachute_deployed = true;
                }
            }
        }

        // Tu xep du khi da tiep dat an toan & dung han
        if self.parachute_deployed
            && agl < 0.05 * s
            && trunk_vel.norm() < 0.45
            && self.parachute_deploy_frac > 0.65
            && self.mode != DuckControlMode::ParachuteGlide
        {
            self.parachute_deployed = false;
        }

        // Cap nhat do phong vom du muot theo thoi gian (~0.55s bung day)
        if self.parachute_deployed && self.cfg.parachute_enabled {
            self.parachute_deploy_frac = (self.parachute_deploy_frac + dt / 0.55).min(1.0);
        } else {
            self.parachute_deploy_frac = (self.parachute_deploy_frac - dt / 0.40).max(0.0);
        }

        let line_len = self.cfg.parachute_line_length_m.clamp(0.25, 1.50) * s;
        let canopy_center_local = vector![-0.02 * s, line_len, 0.0];
        self.parachute_world_pos = trunk_pos + q_trunk_up * canopy_center_local;

        if self.parachute_deploy_frac <= 0.01 {
            self.parachute_steer_fwd *= 0.9;
            self.parachute_steer_right *= 0.9;
            self.parachute_steer_yaw *= 0.9;
            self.parachute_canopy_bank_rad *= 0.9;
            self.parachute_canopy_pitch_rad *= 0.9;
            return;
        }

        // 2. Tinh lenh lai bai dap (RC thu cong WASD/QE hoac tu dong dan duong ve target X/Z!)
        let est_pos = self.sensors.est_pos;
        let est_vel = self.sensors.est_vel;
        let est_fwd = self.sensors.est_fwd;
        let horiz_fwd = {
            let f = vector![est_fwd.x, 0.0, est_fwd.z];
            if f.norm_squared() > 1e-6 {
                f.normalize()
            } else {
                vector![1.0, 0.0, 0.0]
            }
        };
        let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];

        let (des_fwd, des_right, des_yaw) = if self.cmd_forward.abs() > 0.05
            || self.cmd_right.abs() > 0.05
            || self.cmd_turn.abs() > 0.05
        {
            (
                self.cmd_forward.clamp(-1.0, 1.0),
                self.cmd_right.clamp(-1.0, 1.0),
                self.cmd_turn.clamp(-1.0, 1.0),
            )
        } else if self.cfg.enable_position_hold {
            let ex = self.cfg.target_x_m - est_pos.x;
            let ez = self.cfg.target_z_m - est_pos.z;
            let e_fwd = ex * horiz_fwd.x + ez * horiz_fwd.z;
            let e_right = ex * horiz_right.x + ez * horiz_right.z;
            let v_fwd = est_vel.x * horiz_fwd.x + est_vel.z * horiz_fwd.z;
            let v_right = est_vel.x * horiz_right.x + est_vel.z * horiz_right.z;
            (
                (e_fwd * 0.75 - v_fwd * 0.35).clamp(-1.0, 1.0),
                (e_right * 0.75 - v_right * 0.35).clamp(-1.0, 1.0),
                0.0,
            )
        } else {
            (0.0, 0.0, 0.0)
        };

        let lp = (dt * 12.0).min(1.0);
        self.parachute_steer_fwd += (des_fwd - self.parachute_steer_fwd) * lp;
        self.parachute_steer_right += (des_right - self.parachute_steer_right) * lp;
        self.parachute_steer_yaw += (des_yaw - self.parachute_steer_yaw) * lp;
        self.parachute_flare_active = agl < 0.55 * s && trunk_vel.y < -0.45;

        // 3. Doc GOC KHOP CHAN THUC TE tu robot de chuyen thanh doi trong tam & keo day lai vom du!
        let mut sum_hp = 0.0_f32;
        let mut sum_hr = 0.0_f32;
        let mut cnt_hp = 0.0_f32;
        let mut cnt_hr = 0.0_f32;
        for j in &self.joints {
            let sp = if j.rest_axis_bevy[2] >= 0.0 { 1.0 } else { -1.0 };
            let sr = if j.rest_axis_bevy[0] >= 0.0 { 1.0 } else { -1.0 };
            match j.name.as_str() {
                "left_hip_pitch" | "right_hip_pitch" => {
                    sum_hp += sp * j.angle_rad;
                    cnt_hp += 1.0;
                }
                "left_hip_roll" | "right_hip_roll" => {
                    sum_hr += sr * j.angle_rad;
                    cnt_hr += 1.0;
                }
                _ => {}
            }
        }
        // Chuan hoa do lech khop chan thuc quanh tu the treo trung tinh (hip_pitch ~ 0.36 rad, hip_roll ~ 0)
        let joint_fwd_eff = if cnt_hp > 0.0 {
            ((sum_hp / cnt_hp - 0.36) / 0.45).clamp(-1.0, 1.0)
        } else {
            self.parachute_steer_fwd
        };
        let joint_right_eff = if cnt_hr > 0.0 {
            ((sum_hr / cnt_hr) / 0.32).clamp(-1.0, 1.0)
        } else {
            self.parachute_steer_right
        };

        self.parachute_canopy_bank_rad = (joint_right_eff * 0.28).clamp(-0.32, 0.32);
        self.parachute_canopy_pitch_rad = (-joint_fwd_eff * 0.22).clamp(-0.26, 0.26);

        // 4. Khi dong hoc 2 nua vom du Ram-Air (Trai -Z & Phai +Z) — 100% phu thuoc mat do khi rho!
        let local_rho = env.air_density_at(self.parachute_world_pos.y);
        if local_rho <= 0.0 {
            return;
        }

        let inflate = self.parachute_deploy_frac.powf(1.65);
        let r_chute = self.cfg.parachute_radius_m.clamp(0.20, 1.50) * s;
        let area_total = std::f32::consts::PI * r_chute * r_chute * inflate;
        let area_half = area_total * 0.5;
        let cd_base = self.cfg.parachute_cd.clamp(0.5, 2.5);
        let glide_ld = self.cfg.parachute_glide_ratio.clamp(0.0, 3.0);

        let flare_brake = if self.parachute_flare_active { 0.55 } else { 0.0 };
        let brake_l = (flare_brake + (-joint_right_eff).max(0.0) * 0.45 + self.parachute_steer_yaw.max(0.0) * 0.55)
            .clamp(0.0, 1.0);
        let brake_r = (flare_brake + joint_right_eff.max(0.0) * 0.45 + (-self.parachute_steer_yaw).max(0.0) * 0.55)
            .clamp(0.0, 1.0);

        let mut total_chute_force = vector![0.0, 0.0, 0.0];
        let half_span = (r_chute * 0.42).max(0.14 * s);

        for (side_idx, side) in [-1.0_f32, 1.0_f32].iter().enumerate() {
            let panel_local = vector![-0.02 * s, line_len, side * half_span];
            let r_panel_w = q_trunk_up * panel_local;
            let panel_world = trunk_pos + r_panel_w;
            let v_panel = trunk_vel + trunk_omega.cross(&r_panel_w);

            let lw = cfd
                .sample_velocity_trilinear(panel_world)
                .unwrap_or_else(|| env.sample_wind_at(panel_world, sim_time));
            let panel_load = |v_rel: Vector<Real>| {
                let speed = v_rel.norm();
                if speed <= 1e-4 {
                    return Vector::zeros();
                }

                let brake = if side_idx == 0 { brake_l } else { brake_r };
                let cd_eff = cd_base * (1.0 + 0.55 * brake);

                // Luc can khi dong hoc chuan cua vom du: F_D = -0.5 * rho * Cd * (S/2) * |v_rel| * v_rel
                let f_drag = -0.5 * local_rho * cd_eff * area_half * speed * v_rel;

                // Luc luot ngang Ram-Air Parafoil dieu huong truc tiep boi goc khop chan thuc (weight-shift)!
                // Khi dang ha do cao (v_rel.y < 0), ap suat dong khi trong cac khoang du chuyen 1 phan nang luong roi
                // thanh luc day luot ngang theo huong chan nghieng (joint_fwd_eff, joint_right_eff)!
                let descent_speed = (-v_rel.y).max(0.0);
                let f_glide = if descent_speed > 0.15 && glide_ld > 0.01 {
                    let steer_vec = horiz_fwd * joint_fwd_eff + horiz_right * joint_right_eff;
                    let steer_mag = steer_vec.norm().min(1.0);
                    if steer_mag > 0.02 {
                        let q_desc = 0.5 * local_rho * descent_speed * descent_speed;
                        // Giam luot ngang khi dang flare phanh sat mat dat
                        let flare_scale = 1.0 - 0.55 * flare_brake;
                        (steer_vec / steer_mag) * (q_desc * area_half * glide_ld * steer_mag * flare_scale)
                    } else {
                        vector![0.0, 0.0, 0.0]
                    }
                } else {
                    vector![0.0, 0.0, 0.0]
                };

                f_drag + f_glide
            };
            let mut f_panel = panel_load(v_panel - lw);
            if self.wind_force_fraction != 1.0 && lw.norm_squared() > 0.0 {
                let still = panel_load(v_panel);
                f_panel = still + (f_panel - still) * self.wind_force_fraction;
            }
            total_chute_force += f_panel;

            // Day treo du noi vao dai vai phia tren CoM (+0.07m) — KHONG han cung thanh sat dai 0.58m len dau!
            // Nho vay luc keo du luon giu vit treo thang dung tu nhien nhu nguoi nhay du that (khong bi mo-men 0.58m lat nam ngang!).
            let harness_local = vector![-0.015 * s, 0.075 * s, side * 0.032 * s];
            let harness_world = trunk_pos + q_trunk_up * harness_local;
            if let Some(rb) = bodies.get_mut(root_handle) {
                rb.add_force_at_point(f_panel, Point::from(harness_world), true);
            }
        }

        // Mo-men con lac treo du + giam chan quay trong khong khi (ty le luc cang day du & mat do khi rho)
        if let Some(rb) = bodies.get_mut(root_handle) {
            let up_b = q_trunk_up * vector![0.0, 1.0, 0.0];
            let desired_up = (vector![0.0, 1.0, 0.0]
                + horiz_fwd * (-self.parachute_canopy_pitch_rad * 0.65)
                + horiz_right * (self.parachute_canopy_bank_rad * 0.65))
                .normalize();
            let tension_n = total_chute_force.y.clamp(0.5, 25.0);
            let k_riser = 0.095 * s * tension_n * inflate;
            let c_riser = 0.065 * s * tension_n.max(2.0) * inflate;
            let tau_riser = up_b.cross(&desired_up) * k_riser - trunk_omega * c_riser;
            rb.add_torque(tau_riser, true);
        }

        self.parachute_force_vec = total_chute_force;
    }

    /// Buoc vat ly 500Hz: cap nhat IMU, tinh 4 ten lua + 14 bo PID khop + luc khi dong hoc CFD
    pub fn step(
        &mut self,
        dt: Real,
        sim_time: Real,
        env: &Environment,
        cfd: &CfdGrid3D,
        bodies: &mut RigidBodySet,
        multibody_joints: &mut MultibodyJointSet,
    ) {
        if !self.enabled {
            self.current_gravity_vec = vector![0.0, 0.0, 0.0];
            self.current_drag_vec = vector![0.0, 0.0, 0.0];
            self.thruster_throttle = [0.0; 4];
            self.thruster_thrust_n = [0.0; 4];
            self.thruster_world_force = [vector![0.0, 0.0, 0.0]; 4];
            self.bamboo_throttle = 0.0;
            self.bamboo_thrust_n = 0.0;
            self.bamboo_world_force = vector![0.0, 0.0, 0.0];
            self.wings_lift_vec = vector![0.0, 0.0, 0.0];
            self.wings_drag_vec = vector![0.0, 0.0, 0.0];
            self.parachute_force_vec = vector![0.0, 0.0, 0.0];
            self.battery_power_w = 0.0;
            self.total_joint_torque_nm = 0.0;
            self.total_mechanical_power_w = 0.0;
            return;
        }
        let Some(root_handle) = self.handle else {
            return;
        };

        // Xoa luc/mo-men buoc truoc tren tat ca cac link
        for &lh in &self.link_handles {
            if let Some(rb) = bodies.get_mut(lh) {
                rb.reset_forces(true);
                rb.reset_torques(true);
            }
        }

        let eff_g = env.effective_gravity();
        let s = self.cfg.scale.max(0.25);
        let s2 = s * s;
        self.current_gravity_vec = self.total_mass() * eff_g;

        // 1. Doc trang thai that cua `trunk_base` & cap nhat bo cam bien IMU/Baro/GPS co nhieu
        let (root_pos, root_vel, root_rot, root_omega) = {
            let Some(rb) = bodies.get(root_handle) else {
                return;
            };
            (*rb.translation(), *rb.linvel(), *rb.rotation(), *rb.angvel())
        };

        let (roll_rad, pitch_rad, yaw_rad) = Self::extract_trunk_rpy_rad(&root_rot);
        self.roll_deg = roll_rad.to_degrees();
        self.pitch_deg = pitch_rad.to_degrees();
        self.yaw_deg = yaw_rad.to_degrees();
        self.is_fallen = self.mode != DuckControlMode::JetpackFlight
            && self.mode != DuckControlMode::BambooCopterFlight
            && self.mode != DuckControlMode::WingFlapFlight
            && self.mode != DuckControlMode::ParachuteGlide
            && self.parachute_deploy_frac < 0.15
            && (self.roll_deg.abs() > 62.0 || self.pitch_deg.abs() > 62.0);

        let q_m2b_inv = UnitQuaternion::from_axis_angle(
            &Vector3::x_axis(),
            std::f32::consts::FRAC_PI_2,
        );
        let upright_rot = root_rot * q_m2b_inv;
        let fwd_w = upright_rot * vector![1.0, 0.0, 0.0];
        let up_w = upright_rot * vector![0.0, 1.0, 0.0];
        let right_w = upright_rot * vector![0.0, 0.0, 1.0];

        let thrust_vib = (self.thruster_throttle.iter().sum::<f32>() * 0.25).clamp(0.0, 1.0);
        self.sensors.update(
            dt,
            root_pos,
            root_vel,
            upright_rot,
            root_omega,
            eff_g,
            0.05 + thrust_vib * 0.45,
        );

        // 2. Tinh trong tam tong hop CoM thuc te cua ca 15 link & trang thai cham san cua 2 ban chan
        let mut sum_m = 0.0_f32;
        let mut sum_mp = vector![0.0, 0.0, 0.0];
        for &lh in &self.link_handles {
            if let Some(rb) = bodies.get(lh) {
                let m = rb.mass();
                sum_m += m;
                sum_mp += rb.center_of_mass().coords * m;
            }
        }
        if sum_m > 1e-4 {
            self.com_world_pos = sum_mp / sum_m;
        } else {
            self.com_world_pos = root_pos;
        }

        if let Some(li) = self.left_foot_link_idx {
            if let Some(&h) = self.link_handles.get(li) {
                if let Some(rb) = bodies.get(h) {
                    self.left_foot_pos = *rb.translation();
                    self.left_foot_in_contact = self.left_foot_pos.y < 0.045 * s;
                }
            }
        }
        if let Some(ri) = self.right_foot_link_idx {
            if let Some(&h) = self.link_handles.get(ri) {
                if let Some(rb) = bodies.get(h) {
                    self.right_foot_pos = *rb.translation();
                    self.right_foot_in_contact = self.right_foot_pos.y < 0.045 * s;
                }
            }
        }

        // 2b. Luc can lan / giu huong Patin (anisotropic rolling resistance khi bat banh xe Patin)
        if self.cfg.roller_skates_enabled && (self.left_foot_in_contact || self.right_foot_in_contact)
        {
            let surf_crr = env.ground_surface.spec().rolling_resistance_crr;
            let eff_crr = (self.cfg.roller_skates_crr + surf_crr * 0.35).clamp(0.004, 0.22);
            let normal_n = self.total_mass() * (-eff_g.y).max(0.0);
            let horiz_fwd = {
                let f = vector![fwd_w.x, 0.0, fwd_w.z];
                if f.norm_squared() > 1e-6 {
                    f.normalize()
                } else {
                    vector![1.0, 0.0, 0.0]
                }
            };
            let horiz_right = vector![-horiz_fwd.z, 0.0, horiz_fwd.x];
            let v_fwd = root_vel.dot(&horiz_fwd);
            let v_lat = root_vel.dot(&horiz_right);
            let f_roll = if v_fwd.abs() > 0.015 {
                -horiz_fwd * (v_fwd.signum() * eff_crr * normal_n)
            } else {
                vector![0.0, 0.0, 0.0]
            };
            // Banh patin chong truot ngang nhe nhung van cho gio manh day troi
            let lat_cap = (self.cfg.roller_skates_lateral_mu * 0.35 * normal_n).max(0.0);
            let f_lat_mag = (-v_lat * self.total_mass() * 2.8).clamp(-lat_cap, lat_cap);
            let f_lat = horiz_right * f_lat_mag;
            if let Some(rb) = bodies.get_mut(root_handle) {
                rb.add_force(f_roll + f_lat, true);
            }
        }

        // 3. Tinh & ap luc day 4 dong co ten lua + Chong chong tre + Canh vo Ornithopter + Du khi dong hoc!
        self.apply_4_rockets_and_flight_pid(dt, eff_g, bodies);
        self.apply_bamboo_copter_physics(dt, eff_g, env, bodies);
        self.apply_wings_aerodynamics(dt, sim_time, env, cfd, bodies);
        self.apply_parachute_aerodynamics(dt, sim_time, env, cfd, bodies);

        // 3b. Tieu hao pin LiPo thuc te (Wh) tu cong suat chong chong, vo canh va 14 servo
        let elec_power_w = (self.bamboo_power_w / 0.72)
            + (self.wings_flap_power_w / 0.68)
            + (self.total_mechanical_power_w / 0.70);
        self.battery_power_w = elec_power_w;
        if elec_power_w > 0.1 && !self.battery_empty {
            let d_wh = (elec_power_w * dt) / 3600.0;
            self.battery_energy_wh = (self.battery_energy_wh - d_wh).max(0.0);
            if self.battery_energy_wh <= 1e-5 {
                self.battery_energy_wh = 0.0;
                self.battery_empty = true;
            }
        }

        // 4. Tinh goc muc tieu cho 14 khop theo Mode (JetpackFlight / BambooCopterFlight / BalanceStand / Squat / Walk / Manual)
        if self.mode == DuckControlMode::OnnxWalk && !self.is_fallen && self.parachute_deploy_frac <= 0.12 {
            // Rapier world Y-up -> trunk-local MuJoCo coordinates (Z-up, +Y left).
            self.update_onnx(dt, root_rot.inverse_transform_vector(&root_omega),
                root_rot.inverse_transform_vector(&eff_g.try_normalize(1e-6).unwrap_or_default()));
        } else {
            self.onnx_action = [0.0; 14];
            self.onnx_elapsed = 0.02;
        }
        self.compute_joint_targets(dt, sim_time);

        // 5. Chay 14 bo dieu khien PID doc lap tren tung khop Featherstone
        let max_tau = self.cfg.max_joint_torque_nm * s2;
        let visc_damp = self.cfg.joint_damping * s2;
        let d_alpha = 0.72_f32;

        let mut err_sq_sum = 0.0_f32;
        let mut tau_abs_sum = 0.0_f32;
        let mut power_sum = 0.0_f32;

        for (j_idx, j) in self.joints.iter_mut().enumerate() {
            j.disabled = self.failed_joint == Some(j_idx);

            let (angle, vel) = match (
                self.link_handles
                    .get(j.parent_link_idx)
                    .and_then(|h| bodies.get(*h)),
                self.link_handles
                    .get(j.child_link_idx)
                    .and_then(|h| bodies.get(*h)),
            ) {
                (Some(p_rb), Some(c_rb)) => Self::measure_joint_kinematics(j, p_rb, c_rb),
                _ => (j.angle_rad, 0.0),
            };

            j.angle_rad = angle;
            j.vel_rad_s = vel;
            j.vel_filt_rad_s = d_alpha * j.vel_filt_rad_s + (1.0 - d_alpha) * vel;

            let err = j.target_rad - angle;
            j.error_rad = err;

            let (kp, ki, kd) = if j.is_head {
                (
                    self.cfg.joint_kp_head * s2,
                    self.cfg.joint_ki_head * s2,
                    self.cfg.joint_kd_head * s2,
                )
            } else {
                (
                    self.cfg.joint_kp_leg * s2,
                    self.cfg.joint_ki_leg * s2,
                    self.cfg.joint_kd_leg * s2,
                )
            };

            if j.disabled {
                j.integral_rad_s *= 0.92;
                j.torque_p_nm = 0.0;
                j.torque_i_nm = 0.0;
                j.torque_d_nm = 0.0;
                j.torque_cmd_nm = 0.0;
                j.torque_saturated = false;
            } else {
                let p_term = kp * err;
                let d_term = -kd * j.vel_filt_rad_s;
                let tentative = p_term + ki * j.integral_rad_s + d_term;
                let pushing_out =
                    (tentative >= max_tau && err > 0.0) || (tentative <= -max_tau && err < 0.0);
                if !pushing_out {
                    let i_limit = if ki > 1e-4 {
                        (0.45 * max_tau / ki).min(0.6)
                    } else {
                        0.0
                    };
                    j.integral_rad_s = (j.integral_rad_s + err * dt).clamp(-i_limit, i_limit);
                }

                let i_term = ki * j.integral_rad_s;
                let raw_tau = p_term + i_term + d_term;
                j.torque_p_nm = p_term;
                j.torque_i_nm = i_term;
                j.torque_d_nm = d_term;
                j.torque_saturated = raw_tau.abs() >= max_tau * 0.995;
                j.torque_cmd_nm = raw_tau.clamp(-max_tau, max_tau);
            }

            err_sq_sum += err * err;
            tau_abs_sum += j.torque_cmd_nm.abs();
            power_sum += (j.torque_cmd_nm * vel).abs();

            if let Some(jh) = j.joint_handle {
                if let Some((mb, link_id)) = multibody_joints.get_mut(jh) {
                    if let Some(link) = mb.link_mut(link_id) {
                        link.joint
                            .data
                            .set_motor_model(JointAxis::AngX, MotorModel::ForceBased);
                        if j.disabled {
                            link.joint.data.set_motor_velocity(JointAxis::AngX, 0.0, 0.008 * s2);
                            link.joint.data.set_motor_max_force(JointAxis::AngX, 0.02 * s2);
                        } else {
                            let i_offset = if kp > 1e-4 {
                                (ki * j.integral_rad_s / kp).clamp(-0.45, 0.45)
                            } else {
                                0.0
                            };
                            let q_eff = (j.target_rad + i_offset)
                                .clamp(j.range_min_rad - 0.15, j.range_max_rad + 0.15);
                            link.joint.data.set_motor_position(
                                JointAxis::AngX,
                                q_eff,
                                kp,
                                kd + visc_damp,
                            );
                            link.joint.data.set_motor_max_force(JointAxis::AngX, max_tau);
                        }
                    }
                }
            }
        }

        let n_j = self.joints.len().max(1) as f32;
        self.joint_rms_error_deg = (err_sq_sum / n_j).sqrt().to_degrees();
        self.total_joint_torque_nm = tau_abs_sum;
        self.total_mechanical_power_w = power_sum;

        // 6. Khi dong hoc (Gio CFD 3D tac dong len CA THAN `trunk_base` LAN DAU `jaw_soft` de tao mo-men gio thuc!)
        self.current_drag_vec = vector![0.0, 0.0, 0.0];
        self.aoa_deg = 0.0;
        let local_rho = env.air_density_at(root_pos.y);
        if local_rho > 0.0 && (env.enable_drag || env.enable_wind) {
            // 60% dien tich can gio tren than + 40% tren dau (o phia tren CoM -> gio manh se day nghieng dau/than!)
            let head_handle = self
                .head_link_idx
                .and_then(|idx| self.link_handles.get(idx).copied());
            let parts: [(RigidBodyHandle, f32); 2] = [
                (root_handle, if head_handle.is_some() { 0.60 } else { 1.0 }),
                (head_handle.unwrap_or(root_handle), if head_handle.is_some() { 0.40 } else { 0.0 }),
            ];
            let mut total_drag = vector![0.0, 0.0, 0.0];
            for (h, weight_frac) in parts {
                if weight_frac <= 0.0 {
                    continue;
                }
                let Some((p_pos, p_vel)) = bodies.get(h).map(|rb| (*rb.translation(), *rb.linvel())) else {
                    continue;
                };
                let env_wind = env.sample_wind_at(p_pos, sim_time);
                let lw = match cfd.sample_velocity_trilinear(p_pos) {
                    Some(v_cfd) => {
                        // Khac phuc sai so so hoc o o luoi sat san (iy == 0, y < dx) khi MicroDuck thap 0.14-0.30m trong khong gian thoang:
                        // Neu CFD bi suy hao manh hon lop bien logarit thuc ma khong co tuong chan ngay phia truoc -> dung van toc gio bien chuan!
                        if p_pos.y < cfd.dx * 1.15 && env_wind.norm_squared() > 0.25 {
                            let up_probe = p_pos - env_wind.normalize() * (cfd.dx * 1.2);
                            if !cfd.is_solid_at(up_probe) && v_cfd.norm_squared() < env_wind.norm_squared() * 0.45 {
                                env_wind
                            } else {
                                v_cfd
                            }
                        } else {
                            v_cfd
                        }
                    }
                    None => env_wind,
                };
                let body_drag = |v_rel: Vector<Real>| {
                    let speed = v_rel.norm();
                    if speed <= 1e-4 {
                        return Vector::zeros();
                    }
                    let dir = v_rel / speed;
                    let area = (self.cfg.frontal_area_m2 * s2 * dir.dot(&fwd_w).abs()
                        + self.cfg.top_area_m2 * s2 * dir.dot(&up_w).abs()
                        + self.cfg.side_area_m2 * s2 * dir.dot(&right_w).abs())
                        * weight_frac;
                    -0.5 * local_rho * self.cfg.cd_body * area * speed * v_rel
                };
                let still_velocity = if env.enable_drag { p_vel } else { Vector::zeros() };
                let v_rel = still_velocity - lw;
                let mut f_drag = body_drag(v_rel);
                if self.wind_force_fraction != 1.0 && lw.norm_squared() > 0.0 {
                    let still = body_drag(still_velocity);
                    f_drag = still + (f_drag - still) * self.wind_force_fraction;
                }
                if f_drag.norm_squared() > 0.0 {
                    total_drag += f_drag;
                    if let Some(rb) = bodies.get_mut(h) {
                        rb.add_force(f_drag, true);
                    }
                    if h == root_handle {
                        let v_fwd = v_rel.dot(&fwd_w);
                        let v_up = v_rel.dot(&up_w);
                        self.aoa_deg = (-v_up).atan2(v_fwd.abs().max(0.05)).to_degrees();
                    }
                }
            }
            self.current_drag_vec = total_drag + self.wings_drag_vec;
        } else {
            self.current_drag_vec = self.wings_drag_vec;
        }
    }
}
