use rapier3d::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::solvers::fluid::SphFluid;

/// Mo hinh banh xe lan 3D chuan dong luc hoc o to:
/// - Cong thuc Pacejka Magic Formula tinh luc bam doc F_x(kappa) theo ty le truot doc kappa
/// - Mo-men quan tinh vanh + lop (I = 0.70 m R^2)
/// - Nhun dan hoi huong tam cua lop cao su (Kelvin-Voigt spring-damper)
/// - Ma sat lan (C_rr), luc can gio khi quyen va tuong tac 2 chieu voi ho nuoc SPH
pub struct RollingWheel {
    pub enabled: bool,
    pub pos: Vector<Real>,
    pub vel: Vector<Real>,
    /// Goc xoay tich luy quanh truc -Z (rad), > 0 la lan tien theo +X
    pub angle_rad: Real,
    /// Van toc goc omega (rad/s), > 0 la xoay tien theo +X
    pub omega: Real,

    // Thong so hinh hoc & vat ly
    pub radius: Real,
    pub width: Real,
    pub mass: Real,
    /// He so phan bo khoi luong vanh lop (0.5 = dia dac, 1.0 = vanh rong, ~0.70 = banh xe that)
    pub inertia_factor: Real,
    /// Mo-men dong co keo (N.m), > 0 tien, < 0 lui
    pub drive_torque: Real,
    /// Mo-men phanh (N.m), luon chong lai chieu quay omega
    pub brake_torque: Real,
    /// He so bam cuc dai cua lop tren mat duong (0.2 = bang, 0.6 = uot, 1.0 = nhua kho, 1.35 = slick)
    pub tire_grip_mu: Real,
    pub rolling_resistance_crr: Real,
    pub tire_stiffness: Real,
    pub tire_damping: Real,

    // Thong so do luong thoi gian thuc
    pub normal_force_n: Real,
    pub traction_force_x: Real,
    pub rolling_res_force_x: Real,
    pub aero_drag_force: Vector<Real>,
    pub fluid_force: Vector<Real>,
    /// Ty le truot doc kappa (-1.0..=1.0): 0 = lan tinh, >0.15 = quay tron (wheelspin), <-0.15 = bo phanh (skid)
    pub slip_ratio: Real,
    pub radial_compression_m: Real,
    pub is_on_ground: bool,
    pub is_slipping: bool,
}

impl RollingWheel {
    pub fn new(
        start_pos: Vector<Real>,
        radius: Real,
        mass: Real,
        drive_torque: Real,
        brake_torque: Real,
        tire_grip_mu: Real,
        enabled: bool,
    ) -> Self {
        Self {
            enabled,
            pos: start_pos,
            vel: vector![0.0, 0.0, 0.0],
            angle_rad: 0.0,
            omega: 0.0,
            radius,
            width: 0.18,
            mass,
            inertia_factor: 0.70,
            drive_torque,
            brake_torque,
            tire_grip_mu,
            rolling_resistance_crr: 0.015,
            tire_stiffness: 14_000.0,
            tire_damping: 260.0,
            normal_force_n: 0.0,
            traction_force_x: 0.0,
            rolling_res_force_x: 0.0,
            aero_drag_force: vector![0.0, 0.0, 0.0],
            fluid_force: vector![0.0, 0.0, 0.0],
            slip_ratio: 0.0,
            radial_compression_m: 0.0,
            is_on_ground: false,
            is_slipping: false,
        }
    }

    pub fn moment_of_inertia(&self) -> Real {
        (self.inertia_factor * self.mass * self.radius * self.radius).max(1e-4)
    }

    pub fn kinetic_energy(&self) -> Real {
        if !self.enabled {
            return 0.0;
        }
        0.5 * self.mass * self.vel.norm_squared()
            + 0.5 * self.moment_of_inertia() * self.omega * self.omega
    }

    pub fn potential_energy(&self, g_mag: Real) -> Real {
        if !self.enabled {
            return 0.0;
        }
        self.mass * g_mag * (self.pos.y - self.radius).max(0.0)
    }

    /// Cong thuc Pacejka Magic Formula cho luc bam doc lop cao su
    fn pacejka_longitudinal(slip_ratio: Real, mu_peak: Real, normal_force: Real) -> Real {
        // Tham so tieu chuan lop cao su tren mat duong
        let b: Real = 10.0;
        let c: Real = 1.9;
        let e: Real = 0.97;
        let bx = b * slip_ratio;
        let shape = (c * (bx - e * (bx - bx.atan())).atan()).sin();
        mu_peak * normal_force * shape
    }

    pub fn step(
        &mut self,
        dt: Real,
        time: Real,
        env: &Environment,
        fluid: &mut SphFluid,
        wall_x: Option<Real>,
    ) {
        if !self.enabled {
            return;
        }

        let eff_g = env.effective_gravity();
        let m = self.mass.max(0.5);
        let r = self.radius.max(0.1);
        let inertia = self.moment_of_inertia();

        // 1. Nhun dan hoi huong tam cua lop cao su khi tiep xuc mat san (y = 0)
        let penetration = r - self.pos.y;
        if penetration > 0.0 {
            self.is_on_ground = true;
            self.radial_compression_m = penetration.min(r * 0.25);
            let f_spring = self.tire_stiffness * penetration;
            let f_damp = self.tire_damping * (-self.vel.y);
            self.normal_force_n = (f_spring + f_damp).max(0.0);
        } else {
            self.is_on_ground = false;
            self.radial_compression_m = 0.0;
            self.normal_force_n = 0.0;
        }

        // 2. Luc bam doc Pacejka & ma sat lan tai vet tiep xuc lop-duong (theo dia hinh mat san)
        let surf = env.ground_surface.spec();
        let eff_crr = if env.ground_surface == crate::physics::environment::GroundSurface::SlipperyIce {
            self.rolling_resistance_crr.min(surf.rolling_resistance_crr)
        } else {
            self.rolling_resistance_crr.max(surf.rolling_resistance_crr)
        };
        let mut fx_traction = 0.0;
        let mut fx_rolling = 0.0;
        if self.is_on_ground && self.normal_force_n > 0.1 && env.enable_friction {
            let v_wheel = self.omega * r;
            let denom = self.vel.x.abs().max(v_wheel.abs()).max(0.35);
            let kappa = ((v_wheel - self.vel.x) / denom).clamp(-1.0, 1.0);
            self.slip_ratio = kappa;
            self.is_slipping = kappa.abs() > 0.16 && (self.vel.x.abs() > 0.2 || v_wheel.abs() > 0.4);

            fx_traction = Self::pacejka_longitudinal(kappa, self.tire_grip_mu, self.normal_force_n);
            fx_rolling = -eff_crr * self.normal_force_n * (self.vel.x / 0.15).tanh()
                - surf.surface_damping * m * 0.55 * self.vel.x;
        } else {
            self.slip_ratio = 0.0;
            self.is_slipping = false;
        }

        self.traction_force_x = fx_traction;
        self.rolling_res_force_x = fx_rolling;

        // 3. Khi dong hoc (Gio thuc te + Luc can)
        let mut f_aero = vector![0.0, 0.0, 0.0];
        let local_rho = env.air_density_at(self.pos.y);
        if local_rho > 0.0 {
            if env.enable_buoyancy {
                let wheel_vol = PI * r * r * self.width;
                f_aero += -local_rho * wheel_vol * eff_g;
            }
            if env.enable_drag || env.enable_wind {
                let local_wind = env.sample_wind_at(self.pos, time);
                let v_rel = if env.enable_drag {
                    self.vel - local_wind
                } else {
                    -local_wind
                };
                let sp = v_rel.norm();
                if sp > 1e-4 {
                    let frontal_area = 2.0 * r * self.width;
                    f_aero += -0.5 * local_rho * 0.65 * frontal_area * sp * v_rel;
                }
            }
        }
        self.aero_drag_force = f_aero;

        // 4. Tuong tac hai chieu voi ho nuoc SPH (tao tia nuoc ban sau lop xe + luc can nuoc)
        let mut f_fluid = vector![0.0, 0.0, 0.0];
        if fluid.enabled {
            let interact_r = r + 0.18;
            if self.pos.x >= fluid.pool_min.x - interact_r
                && self.pos.x <= fluid.pool_max.x + interact_r
                && self.pos.z >= fluid.pool_min.z - interact_r
                && self.pos.z <= fluid.pool_max.z + interact_r
                && self.pos.y <= fluid.pool_max.y + r
            {
                let mut hits = 0usize;
                let mut avg_v = vector![0.0, 0.0, 0.0];
                for p in &mut fluid.particles {
                    let diff = p.pos - self.pos;
                    let dist = diff.norm();
                    if dist < interact_r {
                        hits += 1;
                        avg_v += p.vel;
                        let dir = if dist > 1e-4 {
                            diff / dist
                        } else {
                            vector![-0.4, 1.0, 0.0].normalize()
                        };
                        // Lop quay nhanh hat tia nuoc len va ve phia sau (rooster-tail splash)
                        let spray = vector![-self.omega * r * 0.35, (self.omega.abs() * r * 0.45).min(4.5), 0.0];
                        p.vel += (dir * ((interact_r - dist) * 12.0) + spray) * (dt * 12.0);
                    }
                }
                if hits > 0 {
                    avg_v /= hits as Real;
                    let sub = (hits as Real / 10.0).clamp(0.0, 1.0);
                    let vol = PI * r * r * self.width;
                    let f_buoy = -fluid.rest_density * vol * sub * eff_g;
                    let v_rel = self.vel - avg_v;
                    let sp = v_rel.norm();
                    let f_drag = -0.5 * fluid.rest_density * 0.75 * (2.0 * r * self.width) * sub * sp * v_rel;
                    f_fluid = f_buoy + f_drag;
                    fluid.fluid_drag_energy_j += (-f_drag.dot(&self.vel) * dt).max(0.0);
                }
            }
        }
        // 4b. Tuong tac voi San Nuoc nong (ShallowWater) khi banh xe lan qua vung nuoc ngap
        if surf.water_depth_m > 0.0 {
            let h_sub = (surf.water_depth_m - (self.pos.y - r)).clamp(0.0, 2.0 * r);
            if h_sub > 1e-4 {
                let f_sub = h_sub / (2.0 * r);
                let vol = PI * r * r * self.width;
                let f_buoy = if env.enable_buoyancy {
                    -surf.water_density_kg_m3 * vol * f_sub * eff_g
                } else {
                    vector![0.0, 0.0, 0.0]
                };
                let sp = self.vel.norm();
                let area_sub = 2.0 * r * self.width * f_sub;
                let f_drag = if sp > 1e-4 {
                    -0.5 * surf.water_density_kg_m3 * 0.85 * area_sub * sp * self.vel
                } else {
                    vector![0.0, 0.0, 0.0]
                };
                f_fluid += f_buoy + f_drag;
            }
        }
        self.fluid_force = f_fluid;

        // 5. Tich phan chuyen dong tinh tien
        let f_total = vector![
            fx_traction + fx_rolling + f_aero.x + f_fluid.x,
            m * eff_g.y + self.normal_force_n + f_aero.y + f_fluid.y,
            0.0 // Giu banh xe chay thang tren lan duong Z co dinh
        ];
        self.vel += (f_total / m) * dt;
        self.pos += self.vel * dt;

        // Gioi han do lun toi da de tranh xuyen san khi roi tu cao
        if self.pos.y < r * 0.75 {
            self.pos.y = r * 0.75;
            if self.vel.y < 0.0 {
                self.vel.y = -self.vel.y * 0.35;
            }
        }

        // Va cham voi tuong chan be tong (neu Map co tuong)
        if let Some(wx) = wall_x {
            if self.pos.x + r > wx && self.pos.y < 4.2 && self.pos.z.abs() < 2.6 {
                self.pos.x = wx - r;
                if self.vel.x > 0.0 {
                    self.vel.x = -self.vel.x * 0.42;
                    self.omega *= 0.25;
                }
            }
        }

        // 6. Tich phan chuyen dong quay: I * alpha = tau_drive - F_x * R - tau_rr - tau_brake
        let tau_contact = -fx_traction * r;
        let tau_rr = if self.is_on_ground && env.enable_friction {
            -self.rolling_resistance_crr * self.normal_force_n * r * (self.omega / 0.5).tanh()
        } else {
            0.0
        };
        let omega_no_brake = self.omega + ((self.drive_torque + tau_contact + tau_rr) / inertia) * dt;

        // Phanh chong lai chieu quay, dung chinh xac tai 0 khong bi dao nguoc
        if self.brake_torque > 0.0 {
            let max_brake_dw = (self.brake_torque / inertia) * dt;
            if omega_no_brake.abs() <= max_brake_dw {
                self.omega = 0.0;
            } else {
                self.omega = omega_no_brake - omega_no_brake.signum() * max_brake_dw;
            }
        } else {
            self.omega = omega_no_brake;
        }

        // Gioi han omega de tranh quay vo cuc khi khong ma sat
        self.omega = self.omega.clamp(-120.0, 120.0);
        self.angle_rad += self.omega * dt;
    }
}
