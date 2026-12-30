use rapier3d::prelude::nalgebra::UnitQuaternion;
use rapier3d::prelude::*;
use std::collections::HashMap;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::solvers::cfd_grid::CfdGrid3D;
use crate::physics::world::BodyMeta;

/// Tham so khi dong hoc cho be mat tao luc nang (canh may bay, canh quat drone, vay on dinh ten lua)
#[derive(Clone, Copy, Debug)]
pub struct AirfoilProfile {
    pub area: Real,            // Dien tich be mat S (m^2)
    pub chord: Real,           // Day cung trung binh c (m)
    pub aspect_ratio: Real,    // Ty so sai canh AR = b^2 / S
    pub cl_zero: Real,         // He so nang tai goc tan alpha = 0 (0 voi airfoil doi xung)
    pub stall_angle_rad: Real, // Goc that toc (stall), thuong 14-16 do
    pub cd0: Real,             // He so can ma sat/hinh dang tai alpha = 0
    pub oswald_e: Real,        // He so hieu suat Oswald (0.7..0.9)
    pub cd_perp: Real,         // He so can khi vuong goc dong khi (alpha = 90 do)
}

impl AirfoilProfile {
    /// Canh doi xung NACA 0012 (dung cho canh doi xung / duoi may bay / canh quat)
    pub fn naca0012(area: Real, chord: Real, aspect_ratio: Real) -> Self {
        Self {
            area: area.max(1e-4),
            chord: chord.max(1e-3),
            aspect_ratio: aspect_ratio.max(0.5),
            cl_zero: 0.0,
            stall_angle_rad: 15.0_f32.to_radians(),
            cd0: 0.012,
            oswald_e: 0.85,
            cd_perp: 1.85,
        }
    }

    /// Canh co do cong (cambered wing) tao luc nang duong ngay tai alpha = 0
    pub fn cambered_wing(area: Real, chord: Real, aspect_ratio: Real) -> Self {
        Self {
            area: area.max(1e-4),
            chord: chord.max(1e-3),
            aspect_ratio: aspect_ratio.max(0.5),
            cl_zero: 0.28,
            stall_angle_rad: 14.5_f32.to_radians(),
            cd0: 0.016,
            oswald_e: 0.82,
            cd_perp: 1.90,
        }
    }

    /// Vay on dinh duoi ten lua (low-AR flat/symmetric fin, chiu goc tan lon)
    pub fn rocket_fin(area: Real, chord: Real) -> Self {
        Self {
            area: area.max(1e-4),
            chord: chord.max(1e-3),
            aspect_ratio: 1.8,
            cl_zero: 0.0,
            stall_angle_rad: 18.0_f32.to_radians(),
            cd0: 0.025,
            oswald_e: 0.78,
            cd_perp: 1.75,
        }
    }
}

/// Ket qua tinh luc nang - luc can theo goc tan AoA tren 1 be mat khi dong
#[derive(Clone, Copy, Debug, Default)]
pub struct AirfoilResult {
    pub lift_force: Vector<Real>,
    pub drag_force: Vector<Real>,
    pub total_force: Vector<Real>,
    pub torque: Vector<Real>,
    pub alpha_rad: Real,
    pub cl: Real,
    pub cd: Real,
}

/// Tinh he so nang C_L(alpha), he so can C_D(alpha) va he so mo-men chui C_M(alpha)
/// co chuyen tiep muot giua che do dong bam (tuyen tinh Prandtl) va che do that toc (post-stall).
pub fn airfoil_coeffs(profile: &AirfoilProfile, alpha_rad: Real) -> (Real, Real, Real) {
    // Chuan hoa alpha ve [-pi, pi]
    let alpha = alpha_rad.sin().atan2(alpha_rad.cos());
    let abs_a = alpha.abs();

    // Do doc nang huu han canh Prandtl: dCL/da = 2*pi / (1 + 2 / AR)
    let cl_slope = (2.0 * PI) / (1.0 + 2.0 / profile.aspect_ratio.max(0.5));

    // Vung dong bam (attached flow)
    let cl_attached = profile.cl_zero + cl_slope * alpha.sin();

    // Vung hau that toc (post-stall theo du lieu ham gio NACA 0012 Sheldahl & Klimas):
    // C_L giam ro ret sau goc stall, xap xi 0.82 * sin(2 * alpha)
    let cl_stalled = 0.82 * (2.0 * alpha).sin();

    // Ham tron sigmoid gon (~2 do) quanh goc stall de the hien ro dinh CL_max va suy giam stall
    let stall_width = 0.035_f32;
    let blend = 1.0 / (1.0 + (-(abs_a - profile.stall_angle_rad) / stall_width).exp());

    let cl = (1.0 - blend) * cl_attached + blend * cl_stalled;

    // He so can: can ma sat CD0 + can cam ung CL^2 / (pi * AR * e) + can ap suat sau stall
    let cd_induced = (cl * cl) / (PI * profile.aspect_ratio.max(0.5) * profile.oswald_e.max(0.2));
    let sin_a = alpha.sin();
    let cd_attached = profile.cd0 + cd_induced;
    let cd_stalled = profile.cd0 + profile.cd_perp * sin_a * sin_a;
    let cd = ((1.0 - blend) * cd_attached + blend * cd_stalled).max(profile.cd0);

    // He so mo-men chui quanh 1/4 day cung (tang phuc hoi khi stall)
    let cm = -0.25 * cl * (0.15 + 0.85 * blend);

    (cl, cd, cm)
}

/// Tinh luc nang, luc can & mo-men khi dong 3D cua 1 be mat (canh / canh quat / vay ten lua)
/// - `local_chord_dir`: huong truc day cung (tu duoi len mui canh / truc tien cua vat) trong he cuc bo
/// - `local_normal_dir`: huong phap tuyen mat tren cua canh (huong luc nang duong) trong he cuc bo
/// - `local_cp_offset`: toa do tam ap suat (Center of Pressure) so voi trong tam CoM trong he cuc bo
pub fn compute_airfoil_forces(
    profile: &AirfoilProfile,
    body_linvel: Vector<Real>,
    body_angvel: Vector<Real>,
    body_rot: UnitQuaternion<Real>,
    local_wind: Vector<Real>,
    local_chord_dir: Vector<Real>,
    local_normal_dir: Vector<Real>,
    local_cp_offset: Vector<Real>,
    local_rho: Real,
) -> AirfoilResult {
    if local_rho <= 1e-6 {
        return AirfoilResult::default();
    }

    let chord_w = (body_rot * local_chord_dir)
        .try_normalize(1e-5)
        .unwrap_or(vector![0.0, 1.0, 0.0]);
    let normal_w = (body_rot * local_normal_dir)
        .try_normalize(1e-5)
        .unwrap_or(vector![1.0, 0.0, 0.0]);
    let r_cp_w = body_rot * local_cp_offset;

    // Van toc cuc bo tai tam ap suat CP bao gom ca chuyen dong quay: v_cp = v + omega x r_cp
    let v_cp = body_linvel + body_angvel.cross(&r_cp_w);
    // Dong khi tuong doi thoi VAO be mat: v_flow = v_wind - v_cp
    let v_flow = local_wind - v_cp;

    // Chieu dong khi len mat phang (chord, normal) - bo thanh phan doc theo sai canh (spanwise)
    let v_chord = v_flow.dot(&chord_w);
    let v_norm = v_flow.dot(&normal_w);
    let v_in_plane = chord_w * v_chord + normal_w * v_norm;
    let speed_sq = v_in_plane.norm_squared();
    if speed_sq < 1e-6 {
        return AirfoilResult::default();
    }
    let speed = speed_sq.sqrt();

    // Khi vat tien theo +chord_w, dong khi thoi theo -chord_w (v_chord < 0).
    // Neu dong khi tu duoi thoi len (+normal_w, v_norm > 0) -> goc tan alpha > 0 -> luc nang theo +normal_w.
    let alpha_rad = v_norm.atan2(-v_chord);
    let (cl, cd, cm) = airfoil_coeffs(profile, alpha_rad);

    let q_bar = 0.5 * local_rho * speed_sq;
    let drag_dir = v_in_plane / speed; // Luc can luon cung chieu dong khi v_flow

    // Huong luc nang vuong goc voi dong khi trong mat phang (chord, normal)
    let span_axis = chord_w.cross(&normal_w);
    let lift_dir = drag_dir
        .cross(&span_axis)
        .try_normalize(1e-5)
        .unwrap_or(normal_w);

    let drag_force = drag_dir * (q_bar * profile.area * cd);
    let lift_force = lift_dir * (q_bar * profile.area * cl);
    let total_force = lift_force + drag_force;

    // Mo-men = r_cp x F + mo-men chui noi tai quanh truc sai canh
    let pitch_moment = span_axis * (q_bar * profile.area * profile.chord * cm);
    let torque = r_cp_w.cross(&total_force) + pitch_moment;

    AirfoilResult {
        lift_force,
        drag_force,
        total_force,
        torque,
        alpha_rad,
        cl,
        cd,
    }
}

/// He so can C_d(Re) cho hinh cau theo Morrison (2013), co hieu chinh do nham be mat k_s/D
/// (do nham cang cao -> diem drag crisis dich chuyen ve Re thap hon, giong bong golf).
pub fn sphere_drag_coeff(re: Real, surface_roughness: Real) -> Real {
    let re = re.max(1e-3);
    let t1 = 24.0 / re;
    let r5 = re / 5.0;
    let t2 = (2.6 * r5) / (1.0 + r5.powf(1.52));

    let re_crit = (263_000.0 / (1.0 + 250.0 * surface_roughness.max(0.0))).max(30_000.0);
    let x = (re / re_crit).min(100.0);
    let t3 = (0.411 * x.powf(0.06)) / (1.0 + x.powf(8.0));

    let r6 = re / 1_000_000.0;
    let t4 = (0.25 * r6) / (1.0 + r6);

    (t1 + t2 + t3 + t4).clamp(0.08, 25000.0)
}

/// Tinh toan khi dong hoc thuc (Sutherland mu(T), Wind Shear, Turbulence 3D, Cd(Re, roughness),
/// Ac-si-met, Magnus) va tra ve cong tieu tan khi dong hoc W_aero (J) trong buoc dt.
pub fn apply_aerodynamics(
    env: &Environment,
    cfd: &CfdGrid3D,
    time: Real,
    dt: Real,
    bodies: &mut RigidBodySet,
    meta_map: &mut HashMap<RigidBodyHandle, BodyMeta>,
) -> Real {
    let eff_g = env.effective_gravity();
    let mu = env.dynamic_viscosity();
    let mut aero_work_j: Real = 0.0;

    for (handle, meta) in meta_map.iter_mut() {
        let Some(rb) = bodies.get_mut(*handle) else {
            continue;
        };

        rb.reset_forces(true);
        rb.reset_torques(true);
        meta.gravity_force = if rb.is_enabled() && !meta.is_broken {
            rb.mass() * eff_g
        } else {
            vector![0.0, 0.0, 0.0]
        };
        meta.drag_force = vector![0.0, 0.0, 0.0];
        meta.buoyancy_force = vector![0.0, 0.0, 0.0];
        meta.magnus_force = vector![0.0, 0.0, 0.0];
        meta.local_wind = vector![0.0, 0.0, 0.0];
        meta.reynolds = 0.0;
        meta.drag_coeff = 0.0;

        if meta.is_broken || !rb.is_enabled() {
            continue;
        }

        let pos = *rb.translation();
        let vel = *rb.linvel();
        let local_rho = env.air_density_at(pos.y);
        if local_rho <= 0.0 {
            continue;
        }

        let local_wind = cfd
            .sample_velocity_trilinear(pos)
            .unwrap_or_else(|| env.sample_wind_at(pos, time));
        meta.local_wind = local_wind;

        let r = meta.radius;
        let area = PI * r * r;
        let volume = (4.0 / 3.0) * PI * r * r * r;

        // 1. Luc day Ac-si-met theo mat do khi thuc tai do cao y
        if env.enable_buoyancy {
            let f_buoyancy = -local_rho * volume * eff_g;
            rb.add_force(f_buoyancy, true);
            meta.buoyancy_force = f_buoyancy;
            aero_work_j += -f_buoyancy.dot(&vel) * dt;
        }

        // 2. Luc can & gio C_d(Re, roughness)
        let v_rel = vel - local_wind;
        let speed = v_rel.norm();
        if speed > 1e-4 {
            let re = (local_rho * speed * (2.0 * r)) / mu.max(1e-9);
            let cd = sphere_drag_coeff(re, meta.material.surface_roughness);
            meta.reynolds = re;
            meta.drag_coeff = cd;

            if env.enable_drag || env.enable_wind {
                let v_for_force = if env.enable_drag {
                    v_rel
                } else {
                    -local_wind
                };
                let sp = v_for_force.norm();
                if sp > 1e-4 {
                    let f_drag = -0.5 * local_rho * cd * area * sp * v_for_force;
                    rb.add_force(f_drag, true);
                    meta.drag_force = f_drag;
                    aero_work_j += -f_drag.dot(&vel) * dt;
                }
            }

            // 3. Hieu ung Magnus khi bong dang xoay
            if env.enable_magnus {
                let omega = *rb.angvel();
                let omega_mag = omega.norm();
                if omega_mag > 1e-3 {
                    let spin_ratio = (r * omega_mag) / speed;
                    let cl = (spin_ratio / (1.0 + spin_ratio)).min(0.5);
                    let omega_hat = omega / omega_mag;
                    let lift_dir = omega_hat.cross(&v_rel);
                    if lift_dir.norm() > 1e-5 {
                        let f_magnus = 0.5 * local_rho * area * cl * speed * lift_dir;
                        rb.add_force(f_magnus, true);
                        meta.magnus_force = f_magnus;
                        aero_work_j += -f_magnus.dot(&vel) * dt;
                    }
                }
            }
        }

        // 4. Mo-men can xoay khi dong hoc
        if env.enable_drag {
            let omega = *rb.angvel();
            let omega_mag = omega.norm();
            if omega_mag > 1e-4 {
                let c_spin = 0.04;
                let spin_torque = -c_spin * local_rho * r.powi(5) * omega_mag * omega;
                rb.add_torque(spin_torque, true);
                aero_work_j += -spin_torque.dot(&omega) * dt;
            }
        }
    }

    aero_work_j
}
