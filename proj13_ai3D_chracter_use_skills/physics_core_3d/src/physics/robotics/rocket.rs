use rapier3d::prelude::nalgebra::UnitQuaternion;
use rapier3d::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::robotics::sensors::AvionicsSensorSuite;
use crate::physics::solvers::aerodynamics::{compute_airfoil_forces_env, AirfoilProfile};
use crate::physics::solvers::cfd_grid::CfdGrid3D;

const G0: Real = 9.80665;

/// Khoi Robot Ten lua 6-DOF (Hopper) chay tren Rapier3D:
/// - Khoi luong thay doi thuc theo tieu hao nhien lieu: m(t) = m_dry + m_fuel(t)
/// - Luu luong dot nhien lieu theo phuong trinh Tsiolkovsky: dm/dt = (|T_main| + |T_side| + |T_rcs|) / (Isp * g0)
/// - 1 dong co ten lua duoi (+Y cuc bo) + 1 cap dong co ten lua ngang (+/-X cuc bo, co canh tay don)
/// - Bo on dinh goc nghieng PID (Attitude RCS) + Giu do cao PID (Altitude Hold) + Lai thu cong WASD
pub struct RocketHopper {
    pub enabled: bool,
    pub handle: Option<RigidBodyHandle>,
    pub half_extents: Vector<Real>,

    // Khoi luong & nhien lieu
    pub dry_mass: Real,
    pub fuel_mass: Real,
    pub initial_fuel_mass: Real,
    /// Xung luong rieng dong co Isp (s) -> van toc phuot khi ve = Isp * g0
    pub isp_seconds: Real,

    // Cau hinh luc ten lua tuy chinh (N)
    pub main_max_thrust: Real,
    pub side_max_thrust: Real,
    /// Do lech tam theo truc Y cua ten lua ngang (m): 0 = di qua trong tam, != 0 tao mo-men xoay!
    pub side_lever_arm_y: Real,

    // Che do dieu khien & muc tieu PID
    pub enable_attitude_pid: bool,
    pub enable_altitude_hold: bool,
    pub enable_position_hold_x: bool,
    pub target_altitude: Real,
    pub target_x: Real,
    pub manual_main_throttle: Real,  // 0.0..=1.0
    pub manual_side_throttle: Real,  // -1.0..=1.0 (+X phai, -X trai)
    pub key_main_input: Real,        // tu phim W / Up (0..1)
    pub key_side_input: Real,        // tu phim A/D hoac Left/Right (-1..1)
    pub ui_side_hold_input: Real,    // tu nut giu chuot tren UI (-1..1)
    pub key_roll_input: Real,        // tu phim Q/E (-1..1)

    // Thong so do luong thoi gian thuc
    pub current_main_thrust_n: Real,
    pub current_side_thrust_n: Real,
    pub current_main_vec: Vector<Real>,
    pub current_side_vec: Vector<Real>,
    pub current_gravity_vec: Vector<Real>,
    pub current_drag_vec: Vector<Real>,
    pub current_lift_vec: Vector<Real>,
    pub current_aero_torque_vec: Vector<Real>,
    pub current_fluid_vec: Vector<Real>,
    pub aoa_deg: Real,
    pub mass_flow_rate: Real,
    pub tilt_deg: Real,
    pub fuel_empty: bool,
    /// Bộ cảm biến hàng không thực tế (IMU + Baro + GPS 12.5Hz + Bộ lọc trạng thái)
    pub sensors: AvionicsSensorSuite,
    alt_integral: Real,
    x_integral: Real,
}

impl RocketHopper {
    pub fn new(
        dry_mass: Real,
        fuel_mass: Real,
        isp_seconds: Real,
        main_max_thrust: Real,
        side_max_thrust: Real,
        side_lever_arm_y: Real,
        enable_attitude_pid: bool,
        enable_altitude_hold: bool,
        enable_position_hold_x: bool,
        target_altitude: Real,
        target_x: Real,
        enabled: bool,
    ) -> Self {
        Self {
            enabled,
            handle: None,
            half_extents: vector![0.28, 0.45, 0.28],
            dry_mass: dry_mass.max(0.5),
            fuel_mass: fuel_mass.max(0.0),
            initial_fuel_mass: fuel_mass.max(0.01),
            isp_seconds: isp_seconds.max(30.0),
            main_max_thrust: main_max_thrust.max(0.0),
            side_max_thrust: side_max_thrust.max(0.0),
            side_lever_arm_y,
            enable_attitude_pid,
            enable_altitude_hold,
            enable_position_hold_x,
            target_altitude: target_altitude.max(0.5),
            target_x,
            manual_main_throttle: 0.0,
            manual_side_throttle: 0.0,
            key_main_input: 0.0,
            key_side_input: 0.0,
            ui_side_hold_input: 0.0,
            key_roll_input: 0.0,
            current_main_thrust_n: 0.0,
            current_side_thrust_n: 0.0,
            current_main_vec: vector![0.0, 0.0, 0.0],
            current_side_vec: vector![0.0, 0.0, 0.0],
            current_gravity_vec: vector![0.0, 0.0, 0.0],
            current_drag_vec: vector![0.0, 0.0, 0.0],
            current_lift_vec: vector![0.0, 0.0, 0.0],
            current_aero_torque_vec: vector![0.0, 0.0, 0.0],
            current_fluid_vec: vector![0.0, 0.0, 0.0],
            aoa_deg: 0.0,
            mass_flow_rate: 0.0,
            tilt_deg: 0.0,
            fuel_empty: fuel_mass <= 0.0,
            sensors: AvionicsSensorSuite::new(0x50C7_9876, true),
            alt_integral: 0.0,
            x_integral: 0.0,
        }
    }

    pub fn total_mass(&self) -> Real {
        (self.dry_mass + self.fuel_mass).max(0.5)
    }

    pub fn fuel_fraction(&self) -> Real {
        if self.initial_fuel_mass <= 1e-4 {
            0.0
        } else {
            (self.fuel_mass / self.initial_fuel_mass).clamp(0.0, 1.0)
        }
    }

    /// Ty so Luc day / Trong luong (TWR > 1.0 moi bay len duoc)
    pub fn max_twr(&self, g_mag: Real) -> Real {
        let weight = self.total_mass() * g_mag.max(0.01);
        if weight <= 1e-4 {
            0.0
        } else {
            self.main_max_thrust / weight
        }
    }

    /// Delta-V con lai theo phuong trinh ten lua Tsiolkovsky: dv = Isp * g0 * ln(m_total / m_dry)
    pub fn delta_v_remaining(&self) -> Real {
        let m_tot = self.total_mass();
        let m_dry = self.dry_mass.max(0.5);
        if m_tot <= m_dry {
            0.0
        } else {
            self.isp_seconds * G0 * (m_tot / m_dry).ln()
        }
    }

    fn box_mass_props(&self) -> MassProperties {
        let m = self.total_mass();
        let w = self.half_extents.x * 2.0;
        let h = self.half_extents.y * 2.0;
        let d = self.half_extents.z * 2.0;
        let ix = m * (h * h + d * d) / 12.0;
        let iy = m * (w * w + d * d) / 12.0;
        let iz = m * (w * w + h * h) / 12.0;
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
            .linear_damping(0.01)
            .angular_damping(0.05)
            .ccd_enabled(true)
            .build();
        let handle = bodies.insert(rb);

        let he = self.half_extents;
        let col = ColliderBuilder::cuboid(he.x, he.y, he.z)
            .mass_properties(self.box_mass_props())
            .restitution(0.18)
            .restitution_combine_rule(CoefficientCombineRule::Multiply)
            .friction(friction)
            .build();
        colliders.insert_with_parent(col, handle, bodies);

        if let Some(rb_mut) = bodies.get_mut(handle) {
            rb_mut.set_enabled(self.enabled);
            rb_mut.recompute_mass_properties_from_colliders(colliders);
        }
        self.handle = Some(handle);
        self.sensors
            .reset(pos, vector![0.0, 0.0, 0.0], UnitQuaternion::identity());
    }

    pub fn sync_mass_to_rapier(&self, bodies: &mut RigidBodySet, colliders: &mut ColliderSet) {
        let Some(handle) = self.handle else {
            return;
        };
        let mprops = self.box_mass_props();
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

    /// Cap nhat 1 buoc vat ly ten lua:
    /// - Khi dong hoc + gio 3D
    /// - PID giu do cao & giu thang bang + lai thu cong WASD
    /// - Tieu hao nhien lieu theo Isp & cap nhat khoi luong thuc len Rapier3D
    pub fn step(
        &mut self,
        dt: Real,
        time: Real,
        env: &Environment,
        cfd: &CfdGrid3D,
        bodies: &mut RigidBodySet,
        colliders: &mut ColliderSet,
    ) {
        self.current_main_thrust_n = 0.0;
        self.current_side_thrust_n = 0.0;
        self.current_main_vec = vector![0.0, 0.0, 0.0];
        self.current_side_vec = vector![0.0, 0.0, 0.0];
        self.current_drag_vec = vector![0.0, 0.0, 0.0];
        self.current_lift_vec = vector![0.0, 0.0, 0.0];
        self.current_aero_torque_vec = vector![0.0, 0.0, 0.0];
        self.aoa_deg = 0.0;
        self.mass_flow_rate = 0.0;

        let Some(handle) = self.handle else {
            return;
        };
        if !self.enabled {
            if let Some(rb) = bodies.get_mut(handle) {
                rb.set_enabled(false);
            }
            return;
        }

        // Dong bo khoi luong hien tai (giam dan khi dot nhien lieu)
        self.sync_mass_to_rapier(bodies, colliders);

        let (pos, rot, linvel, angvel) = {
            let Some(rb) = bodies.get_mut(handle) else {
                return;
            };
            rb.set_enabled(true);
            rb.reset_forces(true);
            rb.reset_torques(true);
            (*rb.translation(), *rb.rotation(), *rb.linvel(), *rb.angvel())
        };

        let env_s = env.sample(pos, linvel, time);
        let eff_g = env_s.gravity;
        let m = self.total_mass();
        self.current_gravity_vec = m * eff_g;

        // 1. Khi dong hoc 3D da hinh dang (Than ten lua + 2 cap vay on dinh theo goc tan AoA + Re/Mach thuc)
        let local_rho = env_s.rho;
        let mut f_aero = vector![0.0, 0.0, 0.0];
        let mut tau_aero = vector![0.0, 0.0, 0.0];
        if local_rho > 0.0 {
            if env.enable_buoyancy {
                let vol = (self.half_extents.x * 2.0)
                    * (self.half_extents.y * 2.0)
                    * (self.half_extents.z * 2.0);
                f_aero += -local_rho * vol * eff_g;
            }
            if env.enable_drag || env.enable_wind {
                let local_wind = cfd
                    .sample_velocity_trilinear(pos)
                    .unwrap_or_else(|| env.sample_wind_at(pos, time));
                let eff_linvel = if env.enable_drag {
                    linvel
                } else {
                    vector![0.0, 0.0, 0.0]
                };
                let eff_angvel = if env.enable_drag {
                    angvel
                } else {
                    vector![0.0, 0.0, 0.0]
                };

                // (a) Luc can & nang than chinh theo goc tan AoA (mat cat doc + ngang)
                let body_area_side = (self.half_extents.x * 2.0) * (self.half_extents.y * 2.0);
                let body_profile = AirfoilProfile {
                    area: body_area_side,
                    chord: self.half_extents.y * 2.0,
                    aspect_ratio: 1.2,
                    cl_zero: 0.0,
                    stall_angle_rad: 22.0_f32.to_radians(),
                    cd0: 0.42, // Can mui & duoi truc Y
                    oswald_e: 0.72,
                    cd_perp: 1.15, // Can ngang than tru vuong goc dong khi
                };
                let body_x = compute_airfoil_forces_env(
                    &body_profile,
                    eff_linvel,
                    eff_angvel,
                    rot,
                    local_wind,
                    vector![0.0, 1.0, 0.0],
                    vector![1.0, 0.0, 0.0],
                    vector![0.0, -0.05, 0.0],
                    &env_s,
                );
                let body_z = compute_airfoil_forces_env(
                    &body_profile,
                    eff_linvel,
                    eff_angvel,
                    rot,
                    local_wind,
                    vector![0.0, 1.0, 0.0],
                    vector![0.0, 0.0, 1.0],
                    vector![0.0, -0.05, 0.0],
                    &env_s,
                );

                // (b) 2 cap vay on dinh duoi (Airfoil doi xung dat phia sau CoM -> tao mo-men on dinh thoi tiet)
                let fin_profile = AirfoilProfile::rocket_fin(0.14, 0.28);
                let fin_cp = vector![0.0, -self.half_extents.y * 0.78, 0.0];
                let fin_x = compute_airfoil_forces_env(
                    &fin_profile,
                    eff_linvel,
                    eff_angvel,
                    rot,
                    local_wind,
                    vector![0.0, 1.0, 0.0],
                    vector![1.0, 0.0, 0.0],
                    fin_cp,
                    &env_s,
                );
                let fin_z = compute_airfoil_forces_env(
                    &fin_profile,
                    eff_linvel,
                    eff_angvel,
                    rot,
                    local_wind,
                    vector![0.0, 1.0, 0.0],
                    vector![0.0, 0.0, 1.0],
                    fin_cp,
                    &env_s,
                );

                let total_drag = body_x.drag_force + body_z.drag_force * 0.5 + fin_x.drag_force + fin_z.drag_force;
                let total_lift = body_x.lift_force + body_z.lift_force + fin_x.lift_force + fin_z.lift_force;
                tau_aero = body_x.torque + body_z.torque + fin_x.torque + fin_z.torque;

                f_aero += total_drag + total_lift;
                self.current_drag_vec = total_drag;
                self.current_lift_vec = total_lift;
                self.current_aero_torque_vec = tau_aero;

                // Tinh goc tan tong hop (Angle of Attack) giua truc +Y ten lua va dong khi tuong doi
                let v_flow = local_wind - eff_linvel;
                if v_flow.norm_squared() > 1e-4 {
                    let local_up = rot * vector![0.0, 1.0, 0.0];
                    let v_dir = v_flow.normalize();
                    let cos_a = (-v_dir).dot(&local_up).clamp(-1.0, 1.0);
                    self.aoa_deg = cos_a.acos().to_degrees();
                }
            }
        }

        // Tinh goc nghieng hien tai cua truc +Y cuc bo so voi phuong thang dung +Y the gioi
        let local_up = rot * vector![0.0, 1.0, 0.0];
        let local_right = rot * vector![1.0, 0.0, 0.0];
        let cos_tilt = local_up.y.clamp(-1.0, 1.0);
        self.tilt_deg = cos_tilt.acos() * (180.0 / PI);

        // Cập nhật cảm biến thực tế IMU + Baro + GPS (rung động theo lực đốt động cơ!)
        let thrust_vib = if self.main_max_thrust > 1.0 {
            (self.current_main_thrust_n / self.main_max_thrust).clamp(0.0, 1.0)
        } else {
            0.0
        };
        self.sensors
            .update(dt, pos, linvel, rot, angvel, eff_g, thrust_vib);
        let est_pos = self.sensors.est_pos;
        let est_vel = self.sensors.est_vel;
        let est_up = self.sensors.est_up;
        let est_angvel = self.sensors.est_angvel;

        // 2. Tinh luc ten lua duoi, ten lua ngang & mo-men on dinh PID (doc tu cam bien that!)
        let mut total_force = f_aero;
        let mut total_torque = tau_aero;

        if self.fuel_mass > 1e-5 {
            self.fuel_empty = false;
            let g_mag = (-eff_g.y).max(0.0);

            // 2a. Ga ten lua duoi (Main Bottom Thruster)
            let main_throttle = if self.enable_altitude_hold {
                let alt_err = self.target_altitude - est_pos.y;
                self.alt_integral = (self.alt_integral + alt_err * dt).clamp(-3.0, 3.0);
                let kp = 4.2;
                let kd = 3.2;
                let ki = 1.0;
                let req_acc_y = g_mag + kp * alt_err - kd * est_vel.y + ki * self.alt_integral;
                let tilt_comp = est_up.y.max(0.35);
                let req_thrust = (m * req_acc_y / tilt_comp).max(0.0);
                if self.main_max_thrust > 1e-3 {
                    (req_thrust / self.main_max_thrust).clamp(0.0, 1.0)
                } else {
                    0.0
                }
            } else {
                (self.manual_main_throttle + self.key_main_input).clamp(0.0, 1.0)
            };

            let main_thrust_n = main_throttle * self.main_max_thrust;
            let main_vec = local_up * main_thrust_n;
            total_force += main_vec;
            self.current_main_thrust_n = main_thrust_n;
            self.current_main_vec = main_vec;

            // 2b. Ga 2 ten lua ngang (Side Thrusters)
            let direct_side =
                (self.manual_side_throttle + self.key_side_input + self.ui_side_hold_input)
                    .clamp(-1.0, 1.0);
            let side_throttle = if self.enable_position_hold_x && direct_side.abs() < 0.02 {
                let x_err = self.target_x - est_pos.x;
                self.x_integral = (self.x_integral + x_err * dt).clamp(-3.0, 3.0);
                let kp_x = 3.2;
                let kd_x = 2.6;
                let ki_x = 0.8;
                let req_acc_x = kp_x * x_err - kd_x * est_vel.x + ki_x * self.x_integral;
                let req_force_x = m * req_acc_x - self.current_drag_vec.x;
                if self.side_max_thrust > 1e-3 {
                    (req_force_x / self.side_max_thrust).clamp(-1.0, 1.0)
                } else {
                    0.0
                }
            } else {
                self.x_integral = 0.0;
                direct_side
            };
            let side_thrust_n = side_throttle * self.side_max_thrust;
            let side_vec = local_right * side_thrust_n;
            total_force += side_vec;
            self.current_side_thrust_n = side_thrust_n;
            self.current_side_vec = side_vec;

            if self.side_lever_arm_y.abs() > 1e-4 && side_thrust_n.abs() > 1e-3 {
                let r_arm = local_up * self.side_lever_arm_y;
                total_torque += r_arm.cross(&side_vec);
            }

            // 2c. Bo on dinh goc nghieng PID (RCS doc tu IMU est_up & est_angvel!)
            let mut rcs_thrust_equiv = 0.0;
            if self.enable_attitude_pid {
                let tilt_err = est_up.cross(&vector![0.0, 1.0, 0.0]);
                let kp_att = 32.0 * (m / 10.0).max(0.5);
                let kd_att = 10.0 * (m / 10.0).max(0.5);
                let mut tau_pid = tilt_err * kp_att - est_angvel * kd_att;
                tau_pid.y = -est_angvel.y * kd_att * 0.6;
                let max_rcs_torque = (self.main_max_thrust * 0.18).max(25.0);
                let tmag = tau_pid.norm();
                if tmag > max_rcs_torque {
                    tau_pid *= max_rcs_torque / tmag;
                }
                total_torque += tau_pid;
                rcs_thrust_equiv = tau_pid.norm() / self.half_extents.y.max(0.2);
            }

            if self.key_roll_input.abs() > 1e-3 {
                let manual_tau = vector![0.0, 0.0, -self.key_roll_input * 18.0];
                total_torque += manual_tau;
                rcs_thrust_equiv += manual_tau.norm() / self.half_extents.y.max(0.2);
            }

            // 2d. Tieu hao nhien lieu theo dinh luat Tsiolkovsky: dm/dt = F_total / (Isp * g0)
            let total_thrust_mag =
                main_thrust_n.abs() + side_thrust_n.abs() + rcs_thrust_equiv * 0.25;
            let m_dot = total_thrust_mag / (self.isp_seconds * G0);
            self.mass_flow_rate = m_dot;
            self.fuel_mass = (self.fuel_mass - m_dot * dt).max(0.0);
            if self.fuel_mass <= 1e-5 {
                self.fuel_mass = 0.0;
                self.fuel_empty = true;
            }
        } else {
            self.fuel_empty = true;
            self.alt_integral = 0.0;
            self.x_integral = 0.0;
        }

        if let Some(rb) = bodies.get_mut(handle) {
            rb.add_force(total_force, true);
            rb.add_torque(total_torque, true);
        }
    }
}
