use rapier3d::prelude::nalgebra::UnitQuaternion;
use rapier3d::prelude::*;
use std::f32::consts::{FRAC_PI_4, PI};

use crate::physics::environment::Environment;
use crate::physics::robotics::sensors::AvionicsSensorSuite;
use crate::physics::solvers::aerodynamics::{compute_airfoil_forces_env, AirfoilProfile};
use crate::physics::solvers::cfd_grid::CfdGrid3D;

/// Drone 4 cánh quạt chữ X (Quadcopter 6-DOF) chuẩn khí động học hàng không chạy trên Rapier3D:
/// - 4 động cơ độc lập M1..M4 (2 CCW + 2 CW) với quán tính ESC bậc 1 (motor lag)
/// - Lực nâng cánh quạt theo mật độ không khí thực T_i = k_T * rho(y, T) * omega_i^2
/// - Hiệu ứng mặt đất Cheeseman–Bennett khi bay thấp (h < 4*R)
/// - Mô-men phản lực cánh quạt (Yaw reaction torque) & lực cản luồng khí vào (H-force / Blade flapping)
/// - Fusion khí động học đa điểm: lấy mẫu trường gió tại từng cánh quạt + thân (AoA) -> gió xoáy/nhiễu tạo mô-men nghiêng thật!
/// - Bộ điều khiển tầng (Cascaded PID: Position Hold -> Tilt Pitch/Roll -> Attitude Rate PD -> X-Mixer 4 motor)
pub struct QuadcopterDrone {
    pub enabled: bool,
    pub handle: Option<RigidBodyHandle>,

    // Tham số hình học & vật lý
    pub mass: Real,
    pub arm_length: Real,    // Khoảng cách tâm -> trục động cơ (m)
    pub rotor_radius: Real,  // Bán kính cánh quạt (m)
    pub max_omega: Real,     // Tốc độ góc tối đa mỗi cánh (rad/s)
    pub motor_tau_s: Real,   // Hằng số thời gian đáp ứng ESC/động cơ (s)
    pub k_thrust_rho: Real,  // Hệ số lực nâng k_T (N / (kg/m^3 * (rad/s)^2))
    pub k_torque_rho: Real,  // Hệ số mô-men cản k_Q (N.m / (kg/m^3 * (rad/s)^2))

    // Trạng thái 4 động cơ & pin
    pub motor_omega: [Real; 4],
    pub motor_cmd_omega: [Real; 4],
    pub motor_thrust_n: [Real; 4],
    pub motor_rpm: [Real; 4],
    pub rotor_angles: [Real; 4],
    /// Mô phỏng hỏng 1 động cơ giữa chuyến bay (None = cả 4 hoạt động tốt, Some(0..3) = chết động cơ i)
    pub failed_motor: Option<usize>,
    pub battery_wh: Real,
    pub initial_battery_wh: Real,
    pub power_watts: Real,

    // Chế độ điều khiển & mục tiêu PID
    pub enable_position_hold: bool,
    pub enable_altitude_hold: bool,
    pub enable_ground_effect: bool,
    pub target_pos: Vector<Real>,
    pub target_yaw_deg: Real,

    // Đầu vào lái thủ công (WASD / Q/E / U/J)
    pub key_pitch_input: Real, // W/S (-1..1)
    pub key_roll_input: Real,  // A/D (-1..1)
    pub key_alt_input: Real,   // Shift/Ctrl hoặc R/F (-1..1)
    pub key_yaw_input: Real,   // Q/E (-1..1)

    // Dữ liệu đo lường thời gian thực (Telemetry)
    pub roll_deg: Real,
    pub pitch_deg: Real,
    pub yaw_deg: Real,
    pub aoa_deg: Real,
    pub ground_effect_factor: Real,
    pub local_vorticity: Real,
    pub induced_downwash_speed: Real,
    pub current_total_thrust_vec: Vector<Real>,
    pub current_gravity_vec: Vector<Real>,
    pub current_drag_vec: Vector<Real>,
    pub current_lift_vec: Vector<Real>,
    pub current_aero_torque: Vector<Real>,
    pub current_fluid_vec: Vector<Real>,
    pub motor_world_positions: [Vector<Real>; 4],
    pub motor_thrust_vecs: [Vector<Real>; 4],
    /// Bộ cảm biến hàng không thực tế (IMU + Baro + GPS 12.5Hz + Bộ lọc ước lượng trạng thái)
    pub sensors: AvionicsSensorSuite,

    pos_integral: Vector<Real>,
}

impl QuadcopterDrone {
    /// Tọa độ 4 cánh quạt chữ X trong hệ cục bộ thân Drone (m) và chiều quay (+1 CCW, -1 CW)
    /// M0: Trước-Phải (+X, -Z, +1) | M1: Sau-Trái (-X, +Z, +1)
    /// M2: Trước-Trái (+X, +Z, -1) | M3: Sau-Phải (-X, -Z, -1)
    pub fn rotor_layout(&self) -> [(Vector<Real>, Real); 4] {
        let d = self.arm_length * FRAC_PI_4.cos();
        let y = 0.065;
        [
            (vector![d, y, -d], 1.0),
            (vector![-d, y, d], 1.0),
            (vector![d, y, d], -1.0),
            (vector![-d, y, -d], -1.0),
        ]
    }

    pub fn new(mass: Real, target_pos: Vector<Real>, enabled: bool) -> Self {
        let m = mass.max(0.4);
        // Chọn hệ số lực nâng sao cho tại rho=1.225, omega_max=960 rad/s -> TWR ~ 3.2 cho drone 2.4kg
        let k_thrust_rho = 1.65e-5 * (m / 2.4);
        let k_torque_rho = k_thrust_rho * 0.024;
        Self {
            enabled,
            handle: None,
            mass: m,
            arm_length: 0.34,
            rotor_radius: 0.145,
            max_omega: 960.0,
            motor_tau_s: 0.032,
            k_thrust_rho,
            k_torque_rho,
            motor_omega: [0.0; 4],
            motor_cmd_omega: [0.0; 4],
            motor_thrust_n: [0.0; 4],
            motor_rpm: [0.0; 4],
            rotor_angles: [0.0, 0.8, 1.6, 2.4],
            failed_motor: None,
            battery_wh: 48.0,
            initial_battery_wh: 48.0,
            power_watts: 0.0,
            enable_position_hold: true,
            enable_altitude_hold: true,
            enable_ground_effect: true,
            target_pos,
            target_yaw_deg: 0.0,
            key_pitch_input: 0.0,
            key_roll_input: 0.0,
            key_alt_input: 0.0,
            key_yaw_input: 0.0,
            roll_deg: 0.0,
            pitch_deg: 0.0,
            yaw_deg: 0.0,
            aoa_deg: 0.0,
            ground_effect_factor: 1.0,
            local_vorticity: 0.0,
            induced_downwash_speed: 0.0,
            current_total_thrust_vec: vector![0.0, 0.0, 0.0],
            current_gravity_vec: vector![0.0, 0.0, 0.0],
            current_drag_vec: vector![0.0, 0.0, 0.0],
            current_lift_vec: vector![0.0, 0.0, 0.0],
            current_aero_torque: vector![0.0, 0.0, 0.0],
            current_fluid_vec: vector![0.0, 0.0, 0.0],
            motor_world_positions: [vector![0.0, 0.0, 0.0]; 4],
            motor_thrust_vecs: [vector![0.0, 0.0, 0.0]; 4],
            sensors: AvionicsSensorSuite::new(0xD804_1234, true),
            pos_integral: vector![0.0, 0.0, 0.0],
        }
    }

    pub fn battery_fraction(&self) -> Real {
        if self.initial_battery_wh <= 1e-4 {
            0.0
        } else {
            (self.battery_wh / self.initial_battery_wh).clamp(0.0, 1.0)
        }
    }

    pub fn max_total_thrust(&self, rho: Real) -> Real {
        4.0 * self.k_thrust_rho * rho.max(0.0) * self.max_omega * self.max_omega
    }

    pub fn max_twr(&self, rho: Real, g_mag: Real) -> Real {
        let w = self.mass * g_mag.max(0.01);
        if w <= 1e-4 {
            0.0
        } else {
            self.max_total_thrust(rho) / w
        }
    }

    /// Hệ số khuếch đại lực nâng do Hiệu ứng mặt đất (Cheeseman–Bennett, 1955)
    pub fn compute_ground_effect(&self, altitude_y: Real) -> Real {
        if !self.enable_ground_effect {
            return 1.0;
        }
        let h = altitude_y.max(self.rotor_radius * 0.55);
        let ratio = self.rotor_radius / (4.0 * h);
        let denom = (1.0 - ratio * ratio).max(0.68);
        (1.0 / denom).clamp(1.0, 1.45)
    }

    fn drone_mass_props(&self) -> MassProperties {
        let m = self.mass.max(0.4);
        let l = self.arm_length;
        // Mô-men quán tính khung chữ X (trung tâm + 4 motor ở đầu tay đòn)
        let ix = m * (0.14 * l * l + 0.012);
        let iz = m * (0.14 * l * l + 0.012);
        let iy = m * (0.26 * l * l + 0.018);
        MassProperties::new(point![0.0, 0.0, 0.0], m, vector![ix, iy, iz])
    }

    pub fn spawn_in_world(
        &mut self,
        bodies: &mut RigidBodySet,
        colliders: &mut ColliderSet,
        pos: Vector<Real>,
        friction: Real,
    ) {
        let rb = RigidBodyBuilder::dynamic()
            .translation(pos)
            .linear_damping(0.015)
            .angular_damping(0.06)
            .ccd_enabled(true)
            .build();
        let handle = bodies.insert(rb);

        let col = ColliderBuilder::cuboid(0.32, 0.09, 0.32)
            .mass_properties(self.drone_mass_props())
            .restitution(0.15)
            .restitution_combine_rule(CoefficientCombineRule::Multiply)
            .friction(friction)
            .build();
        colliders.insert_with_parent(col, handle, bodies);

        if let Some(rb_mut) = bodies.get_mut(handle) {
            rb_mut.set_enabled(self.enabled);
            rb_mut.recompute_mass_properties_from_colliders(colliders);
        }
        self.handle = Some(handle);
        self.sync_motor_positions(pos, UnitQuaternion::identity());
        self.sensors
            .reset(pos, vector![0.0, 0.0, 0.0], UnitQuaternion::identity());
    }

    pub fn sync_mass_to_rapier(&self, bodies: &mut RigidBodySet, colliders: &mut ColliderSet) {
        let Some(handle) = self.handle else {
            return;
        };
        let mprops = self.drone_mass_props();
        if let Some(rb) = bodies.get(handle) {
            let col_handles: Vec<ColliderHandle> = rb.colliders().to_vec();
            for ch in col_handles {
                if let Some(col) = colliders.get_mut(ch) {
                    col.set_mass_properties(mprops);
                }
            }
        }
        if let Some(rb) = bodies.get_mut(handle) {
            rb.set_enabled(self.enabled);
            rb.recompute_mass_properties_from_colliders(colliders);
        }
    }

    fn sync_motor_positions(&mut self, pos: Vector<Real>, rot: UnitQuaternion<Real>) {
        let layout = self.rotor_layout();
        for i in 0..4 {
            self.motor_world_positions[i] = pos + rot * layout[i].0;
        }
    }

    /// Cập nhật 1 bước vật lý 6-DOF cho Quadcopter Drone
    pub fn step(
        &mut self,
        dt: Real,
        time: Real,
        env: &Environment,
        cfd: &CfdGrid3D,
        bodies: &mut RigidBodySet,
        colliders: &mut ColliderSet,
    ) {
        self.current_total_thrust_vec = vector![0.0, 0.0, 0.0];
        self.current_drag_vec = vector![0.0, 0.0, 0.0];
        self.current_lift_vec = vector![0.0, 0.0, 0.0];
        self.current_aero_torque = vector![0.0, 0.0, 0.0];
        self.motor_thrust_n = [0.0; 4];
        self.motor_thrust_vecs = [vector![0.0, 0.0, 0.0]; 4];
        self.power_watts = 0.0;
        self.aoa_deg = 0.0;

        let Some(handle) = self.handle else {
            return;
        };
        if !self.enabled {
            if let Some(rb) = bodies.get_mut(handle) {
                rb.set_enabled(false);
            }
            return;
        }

        let (pos, rot, linvel, angvel) = {
            let Some(rb) = bodies.get_mut(handle) else {
                return;
            };
            rb.set_enabled(true);
            rb.reset_forces(true);
            rb.reset_torques(true);
            (*rb.translation(), *rb.rotation(), *rb.linvel(), *rb.angvel())
        };

        self.sync_motor_positions(pos, rot);

        let env_s = env.sample(pos, linvel, time);
        let eff_g = env_s.gravity;
        let g_mag = (-eff_g.y).max(0.0);
        let m = self.mass.max(0.4);
        self.current_gravity_vec = m * eff_g;

        let local_rho = env_s.rho;
        let local_up = rot * vector![0.0, 1.0, 0.0];
        let local_fwd = rot * vector![1.0, 0.0, 0.0];
        let local_right = rot * vector![0.0, 0.0, 1.0];

        // Tính góc Roll / Pitch / Yaw (hệ trục Bevy/Rapier: +X mũi trước, +Y hướng lên, +Z phải)
        self.pitch_deg = local_fwd.y.clamp(-1.0, 1.0).asin().to_degrees();
        self.roll_deg = (-local_right.y).clamp(-1.0, 1.0).asin().to_degrees();
        self.yaw_deg = local_fwd.z.atan2(local_fwd.x).to_degrees();

        self.ground_effect_factor = self.compute_ground_effect(env_s.altitude_agl);
        self.local_vorticity = if cfd.enabled {
            cfd.sample_vorticity_mag(pos)
        } else {
            env.sample_vorticity_mag(pos, time)
        };

        // Cập nhật cảm biến thực tế IMU + Barometer + GPS + Bộ lọc trạng thái
        let avg_omega =
            (self.motor_omega[0] + self.motor_omega[1] + self.motor_omega[2] + self.motor_omega[3])
                * 0.25;
        let vib = (avg_omega / self.max_omega.max(1.0)).clamp(0.0, 1.0);
        self.sensors
            .update(dt, pos, linvel, rot, angvel, eff_g, vib);

        // ---------------------------------------------------------------------
        // 1. FUSION KHÍ ĐỘNG HỌC 2 CHIỀU TỪ LƯỚI NAVIER–STOKES 3D THỰC TẾ
        // ---------------------------------------------------------------------
        let mut f_aero = vector![0.0, 0.0, 0.0];
        let mut tau_aero = vector![0.0, 0.0, 0.0];
        if local_rho > 0.0 {
            if env.enable_buoyancy {
                let vol = 0.014; // Thể tích thân + pin
                f_aero += -local_rho * vol * eff_g;
            }
            if env.enable_drag || env.enable_wind {
                let wind_center = cfd
                    .sample_velocity_trilinear(pos)
                    .unwrap_or_else(|| env.sample_wind_at(pos, time));
                let eff_v = if env.enable_drag {
                    linvel
                } else {
                    vector![0.0, 0.0, 0.0]
                };
                let eff_w = if env.enable_drag {
                    angvel
                } else {
                    vector![0.0, 0.0, 0.0]
                };

                // Khí động học thân chính theo góc tấn AoA
                let body_profile = AirfoilProfile {
                    area: 0.14,
                    chord: 0.42,
                    aspect_ratio: 1.4,
                    cl_zero: 0.0,
                    stall_angle_rad: 20.0_f32.to_radians(),
                    cd0: 0.35,
                    oswald_e: 0.70,
                    cd_perp: 1.25,
                };
                let res_x = compute_airfoil_forces_env(
                    &body_profile,
                    eff_v,
                    eff_w,
                    rot,
                    wind_center,
                    vector![1.0, 0.0, 0.0],
                    vector![0.0, 1.0, 0.0],
                    vector![0.0, 0.02, 0.0],
                    &env_s,
                );
                let res_z = compute_airfoil_forces_env(
                    &body_profile,
                    eff_v,
                    eff_w,
                    rot,
                    wind_center,
                    vector![0.0, 0.0, 1.0],
                    vector![0.0, 1.0, 0.0],
                    vector![0.0, 0.02, 0.0],
                    &env_s,
                );
                f_aero += res_x.total_force + res_z.drag_force * 0.5 + res_z.lift_force * 0.5;
                tau_aero += res_x.torque + res_z.torque * 0.5;

                // Lấy mẫu trường khí CFD thực tại từng vị trí 4 cánh quạt -> vùng khuất gió / xoáy Kármán từ tường đẩy thật!
                let layout = self.rotor_layout();
                let mut h_force_total = vector![0.0, 0.0, 0.0];
                for i in 0..4 {
                    let r_w = rot * layout[i].0;
                    let tip_p = pos + r_w;
                    let w_tip = cfd
                        .sample_velocity_trilinear(tip_p)
                        .unwrap_or_else(|| env.sample_wind_at(tip_p, time));
                    let v_tip = eff_v + eff_w.cross(&r_w);
                    let v_flow = w_tip - v_tip;
                    // Thành phần dòng khí trong mặt phẳng đĩa cánh quạt (H-force / Blade flapping drag)
                    let v_in_disk = v_flow - local_up * v_flow.dot(&local_up);
                    let f_h = v_in_disk * (0.045 * local_rho * (1.0 + self.motor_omega[i] * 0.002));
                    // Thành phần gió dọc trục đĩa cánh quạt thay đổi góc tấn cánh (induced lift disturbance)
                    let v_axial = v_flow.dot(&local_up);
                    let f_ax = local_up
                        * (v_axial * 0.065 * local_rho * (1.0 + self.motor_omega[i] * 0.0015));

                    let f_rotor_aero = f_h + f_ax;
                    h_force_total += f_rotor_aero;
                    tau_aero += r_w.cross(&f_rotor_aero);
                }

                f_aero += h_force_total;
                self.current_drag_vec = res_x.drag_force + res_z.drag_force * 0.5 + h_force_total;
                self.current_lift_vec = res_x.lift_force + res_z.lift_force * 0.5;
                self.current_aero_torque = tau_aero;

                let v_flow_c = wind_center - eff_v;
                if v_flow_c.norm_squared() > 1e-4 {
                    let cos_a = (-v_flow_c.normalize()).dot(&local_fwd).clamp(-1.0, 1.0);
                    self.aoa_deg = cos_a.acos().to_degrees();
                }
            }
        }

        // ---------------------------------------------------------------------
        // 2. BỘ ĐIỀU KHIỂN TẦNG CASCADED PID + MOTOR MIXER 4 CÁNH CHỮ X
        // ---------------------------------------------------------------------
        let mut total_force = f_aero;
        let mut total_torque = tau_aero;

        if self.battery_wh > 1e-4 {
            // PID đọc dữ liệu ƯỚC LƯỢNG TỪ CẢM BIẾN THẬT (IMU + Baro + GPS) thay vì Ground Truth!
            let est_pos = self.sensors.est_pos;
            let est_vel = self.sensors.est_vel;
            let est_up = self.sensors.est_up;
            let est_angvel = self.sensors.est_angvel;
            let est_yaw_deg = self.sensors.est_yaw_deg;

            // 2a. Vòng ngoài: tính gia tốc mục tiêu theo X, Y, Z
            let des_ax: f32;
            let des_az: f32;
            let des_ay: f32;

            let manual_horiz = self.key_pitch_input.abs() > 0.02 || self.key_roll_input.abs() > 0.02;
            if self.enable_position_hold && !manual_horiz {
                let err_x = self.target_pos.x - est_pos.x;
                let err_z = self.target_pos.z - est_pos.z;
                self.pos_integral.x = (self.pos_integral.x + err_x * dt).clamp(-2.5, 2.5);
                self.pos_integral.z = (self.pos_integral.z + err_z * dt).clamp(-2.5, 2.5);
                let kp_xy = 2.6;
                let kd_xy = 2.4;
                let ki_xy = 0.55;
                des_ax = (kp_xy * err_x - kd_xy * est_vel.x + ki_xy * self.pos_integral.x)
                    .clamp(-5.5, 5.5);
                des_az = (kp_xy * err_z - kd_xy * est_vel.z + ki_xy * self.pos_integral.z)
                    .clamp(-5.5, 5.5);
            } else {
                self.pos_integral.x = 0.0;
                self.pos_integral.z = 0.0;
                let yaw_rad = est_yaw_deg.to_radians();
                let fwd_x = yaw_rad.cos();
                let fwd_z = yaw_rad.sin();
                let right_x = -fwd_z;
                let right_z = fwd_x;
                let des_vx = (fwd_x * self.key_pitch_input + right_x * self.key_roll_input) * 5.0;
                let des_vz = (fwd_z * self.key_pitch_input + right_z * self.key_roll_input) * 5.0;
                des_ax = ((des_vx - est_vel.x) * 2.5).clamp(-6.0, 6.0);
                des_az = ((des_vz - est_vel.z) * 2.5).clamp(-6.0, 6.0);
            }

            if self.enable_altitude_hold {
                let err_y = self.target_pos.y - est_pos.y;
                self.pos_integral.y = (self.pos_integral.y + err_y * dt).clamp(-3.0, 3.0);
                des_ay = g_mag + 4.8 * err_y - 3.4 * est_vel.y + 1.1 * self.pos_integral.y;
            } else {
                des_ay = (g_mag + self.key_alt_input * 5.0).max(0.0);
            }

            // Vector lực nâng tổng mong muốn -> hướng trục +Y mong muốn (desired_up)
            let req_vec = vector![des_ax, des_ay.max(1.5), des_az];
            let max_tilt_tan = 28.0_f32.to_radians().tan();
            let horiz_mag = (req_vec.x * req_vec.x + req_vec.z * req_vec.z).sqrt();
            let max_h = req_vec.y * max_tilt_tan;
            let clamped_req = if horiz_mag > max_h && horiz_mag > 1e-4 {
                let sc = max_h / horiz_mag;
                vector![req_vec.x * sc, req_vec.y, req_vec.z * sc]
            } else {
                req_vec
            };

            let desired_up = clamped_req
                .try_normalize(1e-5)
                .unwrap_or(vector![0.0, 1.0, 0.0]);
            let tilt_comp = est_up.y.max(0.45);
            let collective_thrust = (m * clamped_req.y / tilt_comp)
                .clamp(0.0, self.max_total_thrust(local_rho.max(0.1)));

            // 2b. Vòng trong: Điều khiển thái độ 3 trục (từ IMU est_up & est_angvel)
            let att_err_world = est_up.cross(&desired_up);
            let att_err_body = rot.inverse() * att_err_world;
            let angvel_body = rot.inverse() * est_angvel;

            let mut yaw_err_rad = (self.target_yaw_deg - est_yaw_deg).to_radians();
            while yaw_err_rad > PI {
                yaw_err_rad -= 2.0 * PI;
            }
            while yaw_err_rad < -PI {
                yaw_err_rad += 2.0 * PI;
            }
            let yaw_rate_cmd = if self.key_yaw_input.abs() > 0.02 {
                self.target_yaw_deg = self.yaw_deg;
                self.key_yaw_input * 2.2
            } else {
                yaw_err_rad * 2.8
            };

            let kp_rp = 16.0 * (m / 2.4);
            let kd_rp = 4.2 * (m / 2.4);
            let kd_yaw = 1.6 * (m / 2.4);

            // Trong hệ cục bộ (+X mũi, +Y lên, +Z phải):
            // tau_x = mô-men Roll (quay quanh mũi +X), tau_z = mô-men Pitch (quay quanh cánh +Z), tau_y = Yaw
            let tau_x_cmd = (att_err_body.x * kp_rp - angvel_body.x * kd_rp).clamp(-4.5, 4.5);
            let tau_z_cmd = (att_err_body.z * kp_rp - angvel_body.z * kd_rp).clamp(-4.5, 4.5);
            let tau_y_cmd = ((yaw_rate_cmd - angvel_body.y) * kd_yaw).clamp(-1.8, 1.8);

            // 2c. Bộ trộn X-Frame Mixer chuyển (T_total, tau_x, tau_y, tau_z) -> lực mong muốn cho 4 cánh M0..M3
            // Kiểm tra dấu cánh tay đòn r_i x (0, T_i, 0) = (-r_z * T_i, 0, +r_x * T_i):
            // M0 (+d, -d, s=+1): tau_x = +d*T0, tau_z = +d*T0, tau_y = +kq/kt*T0
            // M1 (-d, +d, s=+1): tau_x = -d*T1, tau_z = -d*T1, tau_y = +kq/kt*T1
            // M2 (+d, +d, s=-1): tau_x = -d*T2, tau_z = +d*T2, tau_y = -kq/kt*T2
            // M3 (-d, -d, s=-1): tau_x = +d*T3, tau_z = -d*T3, tau_y = -kq/kt*T3
            let d = (self.arm_length * FRAC_PI_4.cos()).max(0.1);
            let c_t = collective_thrust * 0.25;
            let c_x = tau_x_cmd / (4.0 * d);
            let c_z = tau_z_cmd / (4.0 * d);
            let c_y = tau_y_cmd / (4.0 * 0.08);

            let t_cmds = [
                (c_t + c_x + c_z + c_y).max(0.0),
                (c_t - c_x - c_z + c_y).max(0.0),
                (c_t - c_x + c_z - c_y).max(0.0),
                (c_t + c_x - c_z - c_y).max(0.0),
            ];

            let eff_rho = local_rho.max(0.05);
            let denom = (self.k_thrust_rho * eff_rho * self.ground_effect_factor).max(1e-9);
            for i in 0..4 {
                if self.failed_motor == Some(i) {
                    self.motor_cmd_omega[i] = 0.0;
                } else {
                    self.motor_cmd_omega[i] = (t_cmds[i] / denom).sqrt().clamp(0.0, self.max_omega);
                }
            }
        } else {
            self.motor_cmd_omega = [0.0; 4];
        }

        // ---------------------------------------------------------------------
        // 3. QUÁN TÍNH ĐỘNG CƠ (ESC LAG) + LỰC NÂNG & MÔ-MEN 4 CÁNH THỰC TẾ
        // ---------------------------------------------------------------------
        let layout = self.rotor_layout();
        let alpha_esc = (dt / self.motor_tau_s.max(0.005)).min(1.0);
        let mut total_thrust_mag = 0.0_f32;
        let mut total_power = 0.0_f32;

        for i in 0..4 {
            self.motor_omega[i] += (self.motor_cmd_omega[i] - self.motor_omega[i]) * alpha_esc;
            let w = self.motor_omega[i];
            self.motor_rpm[i] = w * (60.0 / (2.0 * PI));
            self.rotor_angles[i] =
                (self.rotor_angles[i] + layout[i].1 * w * dt) % (2.0 * PI);

            let t_i = self.k_thrust_rho * local_rho * w * w * self.ground_effect_factor;
            let q_i = self.k_torque_rho * local_rho * w * w;
            self.motor_thrust_n[i] = t_i;
            total_thrust_mag += t_i;

            let f_i = local_up * t_i;
            self.motor_thrust_vecs[i] = f_i;
            total_force += f_i;

            let r_w = rot * layout[i].0;
            // Mô-men roll/pitch từ tay đòn r_i x F_i + mô-men phản lực yaw từ chiều quay cánh
            total_torque += r_w.cross(&f_i) + local_up * (layout[i].1 * q_i);

            // Công suất cơ học cánh quạt P_i = Q_i * omega_i / hiệu suất ESC (0.78)
            total_power += (q_i * w) / 0.78;
        }

        self.current_total_thrust_vec = local_up * total_thrust_mag;
        self.power_watts = total_power;
        self.battery_wh = (self.battery_wh - (total_power * dt) / 3600.0).max(0.0);

        // Vận tốc luồng khí đẩy xuống trung bình (Momentum theory: v_i = sqrt(T / (2 * rho * 4 * A_disk)))
        let disk_area_total = 4.0 * PI * self.rotor_radius * self.rotor_radius;
        self.induced_downwash_speed = if local_rho > 1e-4 && total_thrust_mag > 0.1 {
            (total_thrust_mag / (2.0 * local_rho * disk_area_total)).sqrt()
        } else {
            0.0
        };

        if let Some(rb) = bodies.get_mut(handle) {
            rb.add_force(total_force, true);
            rb.add_torque(total_torque, true);
        }
        let _ = colliders;
    }
}
