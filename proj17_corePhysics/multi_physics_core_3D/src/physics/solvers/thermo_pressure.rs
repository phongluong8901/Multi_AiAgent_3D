use rapier3d::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::robotics::rocket::RocketHopper;

pub const R_UNIVERSAL: Real = 8.3144626; // J/(mol*K)
const G0: Real = 9.80665;
const STEFAN_BOLTZMANN: Real = 5.670374e-8;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PropellantType {
    LoxRp1,
    LoxCh4,
    LoxLh2,
    SolidApcp,
}

impl PropellantType {
    pub const ALL: [PropellantType; 4] = [
        PropellantType::LoxRp1,
        PropellantType::LoxCh4,
        PropellantType::LoxLh2,
        PropellantType::SolidApcp,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            PropellantType::LoxRp1 => "LOX / RP-1 (Merlin)",
            PropellantType::LoxCh4 => "LOX / CH4 (Raptor)",
            PropellantType::LoxLh2 => "LOX / LH2 (RS-25)",
            PropellantType::SolidApcp => "Nhiên liệu rắn APCP",
        }
    }

    /// (gamma, molar_mass_kg_mol, optimal_of, peak_tc_k, coolant_temp_k)
    pub fn specs(&self) -> (Real, Real, Real, Real, Real) {
        match self {
            PropellantType::LoxRp1 => (1.22, 0.0233, 2.35, 3420.0, 290.0),
            PropellantType::LoxCh4 => (1.24, 0.0205, 3.60, 3550.0, 115.0),
            PropellantType::LoxLh2 => (1.20, 0.0135, 6.00, 3340.0, 35.0),
            PropellantType::SolidApcp => (1.18, 0.0265, 2.00, 3150.0, 300.0),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NozzleMaterial {
    CopperAlloy,
    Inconel718,
    CarbonCarbon,
}

impl NozzleMaterial {
    pub const ALL: [NozzleMaterial; 3] = [
        NozzleMaterial::CopperAlloy,
        NozzleMaterial::Inconel718,
        NozzleMaterial::CarbonCarbon,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            NozzleMaterial::CopperAlloy => "Hợp kim Đồng (1350 K)",
            NozzleMaterial::Inconel718 => "Inconel 718 (1600 K)",
            NozzleMaterial::CarbonCarbon => "Carbon-Carbon (2850 K)",
        }
    }

    /// (melt_temp_k, thermal_mass_j_per_k, emissivity)
    pub fn specs(&self) -> (Real, Real, Real) {
        match self {
            NozzleMaterial::CopperAlloy => (1350.0, 4200.0, 0.35),
            NozzleMaterial::Inconel718 => (1600.0, 5200.0, 0.65),
            NozzleMaterial::CarbonCarbon => (2850.0, 6500.0, 0.88),
        }
    }

    /// Thong so co-nhiet cho bai toan dan nhiet 2 lop & ung suat nhiet vach loa phut:
    /// (k_w_mk, youngs_gpa, cte_per_k, poisson, yield_mpa)
    pub fn thermo_mechanical(&self) -> (Real, Real, Real, Real, Real) {
        match self {
            NozzleMaterial::CopperAlloy => (320.0, 115.0, 17.0e-6, 0.34, 280.0),
            NozzleMaterial::Inconel718 => (22.0, 205.0, 13.0e-6, 0.29, 1030.0),
            NozzleMaterial::CarbonCarbon => (65.0, 120.0, 2.5e-6, 0.22, 350.0),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NozzleExpansionState {
    Off,
    FlowSeparation,
    OverExpanded,
    IdealExpanded,
    UnderExpanded,
}

impl NozzleExpansionState {
    pub fn label(&self) -> &'static str {
        match self {
            NozzleExpansionState::Off => "Động cơ tắt",
            NozzleExpansionState::FlowSeparation => "Tách dòng (Pe << Pa · Rung lắc!)",
            NozzleExpansionState::OverExpanded => "Giãn quá mức (Pe < Pa · Mach Diamonds)",
            NozzleExpansionState::IdealExpanded => "Giãn tối ưu (Pe ≈ Pa · Hiệu suất đỉnh)",
            NozzleExpansionState::UnderExpanded => "Giãn chưa đủ (Pe > Pa · Xòe chuông)",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RocketThermoPreset {
    SeaLevelMachDiamonds,
    HighAltitudeVacuumBell,
    NoCoolingWallMelt,
    HighSpeedMaxQHeating,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct NozzleAxialSample {
    pub x_norm: f32,
    pub radius_norm: f32,
    pub mach: f32,
    pub pressure_bar: f32,
    pub temp_k: f32,
}

/// Mo hinh Nhiet dong luc hoc & Ap suat Dong co Ten lua De Laval + Khi dong nhiet mui ten lua:
/// - Giai dong nen dang entropy qua loa phut De Laval (Mach 1 tai co hong -> sieu thanh Me tai mieng)
/// - Luc day phu thuoc do cao & ap suat khi quyen: F = m_dot * v_e + (P_e - P_a(h)) * A_e
/// - Truyen nhiet Bartz vach co hong + Lam mat tai sinh nhien lieu + Nong chay vach loa phut
/// - Ap suat dong Max-Q (q = 0.5*rho*v^2) & Gia nhiet mui ten lua (Stagnation + Sutton-Graves)
#[derive(Clone, Debug)]
pub struct RocketThermoSystem {
    pub enabled: bool,
    pub couple_to_rocket_thrust: bool,

    // Thong so thiet ke buong dot & loa phut De Laval
    pub propellant: PropellantType,
    pub nozzle_material: NozzleMaterial,
    /// Ap suat buong dot thiet ke P_c (bar, 1 bar = 100 kPa; 10..250 bar)
    pub design_chamber_pressure_bar: Real,
    /// Ti le tron Oxy / Nhien lieu (O/F)
    pub mixture_ratio_of: Real,
    /// Duong kinh co hong loa phut D_t (mm)
    pub throat_diameter_mm: Real,
    /// Ty so dien tich gian no loa phut epsilon = A_e / A_t
    pub expansion_ratio: Real,
    /// Bat lam mat tai sinh bang nhien lieu lanh chay trong vach loa phut
    pub regen_cooling_enabled: bool,
    pub cooling_effectiveness: Real,
    /// Do cao khi quyen gia lap (km, cong them vao do cao bay thuc y) de test ap suat moi truong Pa(h)
    pub sim_altitude_km: Real,
    /// Luon cho phep hien thi phan bo loa phut & Mach Diamonds trong 3D
    pub show_mach_diamonds: bool,
    pub show_thermal_glow: bool,

    // Trang thai nhiet - ap suat tuc thoi (Live Telemetry)
    pub live_throttle: Real,
    pub live_chamber_pressure_bar: Real,
    pub live_chamber_temp_k: Real,
    pub live_throat_pressure_bar: Real,
    pub live_throat_temp_k: Real,
    pub live_exit_mach: Real,
    pub live_exit_pressure_kpa: Real,
    pub live_exit_temp_k: Real,
    pub live_exhaust_vel_mps: Real,
    pub live_mass_flow_kg_s: Real,
    pub live_ambient_pressure_kpa: Real,
    pub live_ambient_temp_k: Real,
    pub live_thrust_n: Real,
    pub live_max_thrust_n: Real,
    pub live_isp_s: Real,
    pub expansion_state: NozzleExpansionState,
    pub pe_over_pa: Real,

    // Truyen nhiet 2 lop vach loa phut (Bartz mat trong + Dan nhiet Fourier + Lam mat mat ngoai + Ung suat nhiet!)
    pub nozzle_wall_temp_k: Real,
    pub nozzle_outer_wall_temp_k: Real,
    pub throat_heat_flux_mw_m2: Real,
    pub thermal_stress_mpa: Real,
    pub thermal_shock_cracked: bool,
    pub nozzle_melted: bool,

    // Song xung kich sieu thanh (Prandtl-Meyer & Pack's Shock-Cell Wavelength)
    pub shock_cell_wavelength_m: Real,
    pub plume_prandtl_meyer_deg: Real,

    // Ap suat dong Max-Q + Tai uon khi dong AoA & Pha huy ket cau
    pub enable_max_q_failure: bool,
    pub max_q_limit_kpa: Real,
    pub max_q_load_ratio: Real,
    pub structural_failed: bool,
    pub flight_mach: Real,
    pub dynamic_pressure_kpa: Real,
    pub max_q_kpa: Real,
    pub stagnation_temp_k: Real,
    pub nose_temp_k: Real,

    // 24 diem doc truc loa phut De Laval de ve bieu do P(x), T(x), M(x)
    pub nozzle_profile: Vec<NozzleAxialSample>,
}

impl Default for RocketThermoSystem {
    fn default() -> Self {
        let mut sys = Self {
            enabled: false,
            couple_to_rocket_thrust: true,
            propellant: PropellantType::LoxRp1,
            nozzle_material: NozzleMaterial::Inconel718,
            design_chamber_pressure_bar: 70.0,
            mixture_ratio_of: 2.35,
            throat_diameter_mm: 6.8,
            expansion_ratio: 12.0,
            regen_cooling_enabled: true,
            cooling_effectiveness: 0.78,
            sim_altitude_km: 0.0,
            show_mach_diamonds: true,
            show_thermal_glow: true,

            live_throttle: 0.0,
            live_chamber_pressure_bar: 1.013,
            live_chamber_temp_k: 293.15,
            live_throat_pressure_bar: 1.013,
            live_throat_temp_k: 293.15,
            live_exit_mach: 3.1,
            live_exit_pressure_kpa: 101.3,
            live_exit_temp_k: 293.15,
            live_exhaust_vel_mps: 0.0,
            live_mass_flow_kg_s: 0.0,
            live_ambient_pressure_kpa: 101.325,
            live_ambient_temp_k: 293.15,
            live_thrust_n: 0.0,
            live_max_thrust_n: 240.0,
            live_isp_s: 260.0,
            expansion_state: NozzleExpansionState::Off,
            pe_over_pa: 1.0,

            nozzle_wall_temp_k: 295.0,
            nozzle_outer_wall_temp_k: 295.0,
            throat_heat_flux_mw_m2: 0.0,
            thermal_stress_mpa: 0.0,
            thermal_shock_cracked: false,
            nozzle_melted: false,
            shock_cell_wavelength_m: 0.0,
            plume_prandtl_meyer_deg: 0.0,
            enable_max_q_failure: false,
            max_q_limit_kpa: 45.0,
            max_q_load_ratio: 0.0,
            structural_failed: false,

            flight_mach: 0.0,
            dynamic_pressure_kpa: 0.0,
            max_q_kpa: 0.0,
            stagnation_temp_k: 293.15,
            nose_temp_k: 295.0,
            nozzle_profile: Vec::with_capacity(24),
        };
        sys.rebuild_profile(1.0);
        sys
    }
}

impl RocketThermoSystem {
    /// Giai so Mach sieu thanh (M > 1) hoac duoi am (M < 1) tu ty so dien tich A/A* bang chia doi chinh xac
    pub fn solve_area_mach(area_ratio: Real, gamma: Real, supersonic: bool) -> Real {
        let eps = area_ratio.max(1.0001);
        let gp1 = gamma + 1.0;
        let gm1 = gamma - 1.0;
        let exp = gp1 / (2.0 * gm1);

        let f = |m: Real| -> Real {
            let term = (2.0 / gp1) * (1.0 + 0.5 * gm1 * m * m);
            (1.0 / m) * term.powf(exp)
        };

        let (mut lo, mut hi) = if supersonic {
            (1.0001_f32, 16.0_f32)
        } else {
            (0.02_f32, 0.9999_f32)
        };

        for _ in 0..32 {
            let mid = 0.5 * (lo + hi);
            let val = f(mid);
            if supersonic {
                if val < eps {
                    lo = mid;
                } else {
                    hi = mid;
                }
            } else if val > eps {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        0.5 * (lo + hi)
    }

    /// Nhiet do buong dot Tc (K) theo loai nhien lieu & ti le tron O/F (toi uu tai diem ty luong)
    pub fn combustion_temp_k(&self) -> Real {
        let (_g, _mm, opt_of, peak_tc, _) = self.propellant.specs();
        let rel_err = ((self.mixture_ratio_of - opt_of) / opt_of.max(0.5)).clamp(-0.75, 0.75);
        // Lechtile O/F (giau nhien lieu hoac giau oxy) lam giam nhiet do chay theo parabol thuc te
        (peak_tc * (1.0 - 0.55 * rel_err * rel_err)).clamp(1400.0, 3850.0)
    }

    /// Tinh ap suat (Pa) & nhiet do (K) khi quyen tieu chuan ISA theo do cao tong (m)
    pub fn isa_atmosphere(alt_m: Real, env: &Environment) -> (Real, Real, Real) {
        if env.air_density <= 0.0 {
            return (0.0, 180.0, 0.0);
        }
        let h = alt_m.max(0.0);
        let t0 = (env.temperature_c + 273.15).max(200.0);
        let p0 = 101_325.0 * (env.air_density / 1.225).clamp(0.0, 5.0);
        // Tang doi luu (<11km): giam 6.5 K/km; tang binh luu (11..50km): dang nhiet/giam ham mu
        let t_a = if h < 11_000.0 {
            (t0 - 0.0065 * h).max(216.65)
        } else {
            216.65
        };
        let p_a = if h < 11_000.0 {
            p0 * (t_a / t0).powf(5.2558)
        } else {
            let p11 = p0 * (216.65 / t0).powf(5.2558);
            p11 * (-(h - 11_000.0) / 6341.6).exp()
        };
        let rho_a = (p_a * 0.0289647) / (R_UNIVERSAL * t_a);
        (p_a.max(0.0), t_a, rho_a.max(0.0))
    }

    /// Tinh toan bo thong so dong co De Laval tai muc ga `throttle` (0..1) va ap suat moi truong `p_a_pa`
    /// Tra ve (thrust_n, isp_s, m_dot, ve_mps, pe_pa, te_k, me)
    pub fn evaluate_nozzle(
        &self,
        throttle: Real,
        p_a_pa: Real,
    ) -> (Real, Real, Real, Real, Real, Real, Real) {
        let (gamma, molar_mass, _, _, _) = self.propellant.specs();
        let r_spec = R_UNIVERSAL / molar_mass;
        let tc = self.combustion_temp_k();
        let pc_pa = (self.design_chamber_pressure_bar.clamp(5.0, 300.0) * 1e5) * throttle.clamp(0.0, 1.0);
        if pc_pa < 1e4 {
            return (0.0, 0.0, 0.0, 0.0, p_a_pa, 293.15, 1.0);
        }

        let dt_m = (self.throat_diameter_mm.clamp(3.0, 60.0)) * 1e-3;
        let a_t = 0.25 * PI * dt_m * dt_m;
        let eps = self.expansion_ratio.clamp(2.0, 80.0);
        let a_e = a_t * eps;

        let me = Self::solve_area_mach(eps, gamma, true);
        let gm1 = gamma - 1.0;
        let gp1 = gamma + 1.0;
        let isentropic = 1.0 + 0.5 * gm1 * me * me;
        let te = tc / isentropic;
        let pe = pc_pa * isentropic.powf(-gamma / gm1);
        let ve = me * (gamma * r_spec * te).sqrt();

        // Luu luong khoi luong qua co hong nghet (Mach = 1):
        let choke_factor = (gamma / r_spec).sqrt() * (2.0 / gp1).powf(gp1 / (2.0 * gm1));
        let m_dot = (pc_pa * a_t / tc.sqrt()) * choke_factor;

        // Phuong trinh luc day ten lua chuan hang khong: F = m_dot * v_e + (P_e - P_a) * A_e
        let thrust = (m_dot * ve + (pe - p_a_pa) * a_e).max(0.0);
        let isp = if m_dot > 1e-6 {
            thrust / (m_dot * G0)
        } else {
            0.0
        };
        (thrust, isp, m_dot, ve, pe, te, me)
    }

    /// Ham gian no Prandtl–Meyer nu(M) [do] cho dong sieu thanh nen duoc 2D/truc doi xung
    pub fn prandtl_meyer_deg(mach: Real, gamma: Real) -> Real {
        let m = mach.max(1.0);
        let m2m1 = (m * m - 1.0).max(0.0);
        let r = ((gamma + 1.0) / (gamma - 1.0)).sqrt();
        let rad = r * (m2m1.sqrt() / r).atan() - m2m1.sqrt().atan();
        rad.to_degrees()
    }

    /// Buoc song o xung kich Mach Diamonds theo cong thuc kinh dien Pack (1950):
    /// L_cell = 1.306 * D_e * sqrt(M_j^2 - 1) [m]
    pub fn pack_shock_cell_wavelength(throat_diam_m: Real, expansion_ratio: Real, mach_exit: Real) -> Real {
        let d_e = throat_diam_m * expansion_ratio.max(1.0).sqrt();
        let m2m1 = (mach_exit * mach_exit - 1.0).max(0.0);
        1.306 * d_e * m2m1.sqrt()
    }

    pub fn reset_thermal_state(&mut self, env: &Environment) {
        let t0 = (env.temperature_c + 273.15).max(200.0);
        self.nozzle_wall_temp_k = t0;
        self.nozzle_outer_wall_temp_k = t0;
        self.nose_temp_k = t0;
        self.throat_heat_flux_mw_m2 = 0.0;
        self.thermal_stress_mpa = 0.0;
        self.thermal_shock_cracked = false;
        self.nozzle_melted = false;
        self.structural_failed = false;
        self.max_q_load_ratio = 0.0;
        self.max_q_kpa = 0.0;
        self.dynamic_pressure_kpa = 0.0;
        self.flight_mach = 0.0;
        self.stagnation_temp_k = t0;
    }

    pub fn apply_preset(&mut self, preset: RocketThermoPreset, env: &Environment) {
        self.enabled = true;
        self.couple_to_rocket_thrust = true;
        self.show_mach_diamonds = true;
        self.show_thermal_glow = true;
        self.reset_thermal_state(env);

        match preset {
            RocketThermoPreset::SeaLevelMachDiamonds => {
                self.propellant = PropellantType::LoxRp1;
                self.nozzle_material = NozzleMaterial::Inconel718;
                self.design_chamber_pressure_bar = 65.0;
                self.mixture_ratio_of = 2.35;
                self.throat_diameter_mm = 7.4;
                self.expansion_ratio = 15.0; // Over-expanded nhe o mat bien -> Mach Diamonds cuc ro!
                self.regen_cooling_enabled = true;
                self.cooling_effectiveness = 0.80;
                self.sim_altitude_km = 0.0;
            }
            RocketThermoPreset::HighAltitudeVacuumBell => {
                self.propellant = PropellantType::LoxLh2;
                self.nozzle_material = NozzleMaterial::CarbonCarbon;
                self.design_chamber_pressure_bar = 85.0;
                self.mixture_ratio_of = 6.00;
                self.throat_diameter_mm = 6.4;
                self.expansion_ratio = 42.0; // Loa phut chuong chan khong lon -> xoe rong & Isp > 420s!
                self.regen_cooling_enabled = true;
                self.cooling_effectiveness = 0.85;
                self.sim_altitude_km = 38.0;
            }
            RocketThermoPreset::NoCoolingWallMelt => {
                self.propellant = PropellantType::LoxCh4;
                self.nozzle_material = NozzleMaterial::CopperAlloy; // Nong chay tai 1350 K!
                self.design_chamber_pressure_bar = 140.0;
                self.mixture_ratio_of = 3.60;
                self.throat_diameter_mm = 5.4;
                self.expansion_ratio = 12.0;
                self.regen_cooling_enabled = false; // TAT lam mat tai sinh -> vach nong do ruc & chay thung!
                self.cooling_effectiveness = 0.0;
                self.sim_altitude_km = 0.0;
            }
            RocketThermoPreset::HighSpeedMaxQHeating => {
                self.propellant = PropellantType::LoxCh4;
                self.nozzle_material = NozzleMaterial::Inconel718;
                self.design_chamber_pressure_bar = 110.0;
                self.mixture_ratio_of = 3.60;
                self.throat_diameter_mm = 7.6;
                self.expansion_ratio = 10.0;
                self.regen_cooling_enabled = true;
                self.cooling_effectiveness = 0.85;
                self.sim_altitude_km = 0.0;
            }
        }
        self.rebuild_profile(1.0);
    }

    /// Cap nhat phan bo doc theo truc loa phut De Laval (Buong dot -> Co hong Mach 1 -> Mieng loa phut Me)
    pub fn rebuild_profile(&mut self, throttle_vis: Real) {
        self.nozzle_profile.clear();
        let (gamma, _, _, _, _) = self.propellant.specs();
        let tc = self.combustion_temp_k();
        let pc_bar = self.design_chamber_pressure_bar * throttle_vis.clamp(0.05, 1.0);
        let eps = self.expansion_ratio.clamp(2.0, 80.0);
        let r_exit = eps.sqrt();
        let r_chamber = 2.4_f32;
        let gm1 = gamma - 1.0;

        let n = 24usize;
        for i in 0..n {
            let x = i as f32 / (n - 1) as f32;
            let (r_norm, supersonic) = if x < 0.35 {
                let u = x / 0.35;
                let s = 0.5 * (1.0 + (PI * u).cos());
                (1.0 + (r_chamber - 1.0) * s, false)
            } else {
                let u = (x - 0.35) / 0.65;
                // Duong cong hinh chuong Rao parabolic
                let bell = u.powf(0.72);
                (1.0 + (r_exit - 1.0) * bell, true)
            };
            let area_ratio = (r_norm * r_norm).max(1.0);
            let m = if (x - 0.35).abs() < 0.025 {
                1.0
            } else {
                Self::solve_area_mach(area_ratio, gamma, supersonic)
            };
            let isen = 1.0 + 0.5 * gm1 * m * m;
            let t = tc / isen;
            let p = pc_bar * isen.powf(-gamma / gm1);
            self.nozzle_profile.push(NozzleAxialSample {
                x_norm: x,
                radius_norm: r_norm,
                mach: m,
                pressure_bar: p,
                temp_k: t,
            });
        }
    }

    /// Cap nhat ap suat buong dot, truyen nhiet Bartz vach loa phut, nhiet mui ten lua & dong bo voi RocketHopper!
    pub fn step(
        &mut self,
        dt: Real,
        env: &Environment,
        rocket: &mut RocketHopper,
        bodies: &RigidBodySet,
    ) {
        if !self.enabled {
            return;
        }

        let (pos, vel) = rocket
            .handle
            .and_then(|h| bodies.get(h))
            .map(|rb| (*rb.translation(), *rb.linvel()))
            .unwrap_or((vector![0.8, 0.5, 0.0], vector![0.0, 0.0, 0.0]));

        let total_alt_m = (pos.y.max(0.0) + self.sim_altitude_km.max(0.0) * 1000.0).max(0.0);
        let (p_a_pa, t_a_k, rho_a) = Self::isa_atmosphere(total_alt_m, env);
        self.live_ambient_pressure_kpa = p_a_pa * 1e-3;
        self.live_ambient_temp_k = t_a_k;

        // 1. Tinh luc day & Isp cuc dai tai do cao hien tai tu phuong trinh De Laval
        let (max_f, max_isp, _, _, _, _, _) = self.evaluate_nozzle(1.0, p_a_pa);
        self.live_max_thrust_n = max_f;

        if self.couple_to_rocket_thrust && rocket.enabled {
            if self.nozzle_melted || self.structural_failed {
                rocket.main_max_thrust = 0.0;
            } else {
                rocket.main_max_thrust = max_f;
                rocket.isp_seconds = max_isp.max(40.0);
            }
        }

        // 2. Xac dinh muc ga thuc te dang dot cua dong co chinh ten lua
        let throttle = if rocket.enabled
            && !rocket.fuel_empty
            && !self.nozzle_melted
            && !self.structural_failed
            && max_f > 1.0
        {
            (rocket.current_main_thrust_n / max_f).clamp(0.0, 1.0)
        } else {
            0.0
        };
        self.live_throttle = throttle;

        let (gamma, _, _, _, coolant_t_k) = self.propellant.specs();
        let gm1 = gamma - 1.0;

        if throttle > 0.02 {
            let (f_now, isp_now, m_dot, ve, pe_pa, te_k, me) = self.evaluate_nozzle(throttle, p_a_pa);
            let tc = self.combustion_temp_k();
            let pc_bar = self.design_chamber_pressure_bar * throttle;
            let crit = 2.0 / (gamma + 1.0);
            self.live_chamber_pressure_bar = pc_bar;
            self.live_chamber_temp_k = tc;
            self.live_throat_temp_k = tc * crit;
            self.live_throat_pressure_bar = pc_bar * crit.powf(gamma / gm1);
            self.live_exit_mach = me;
            self.live_exit_pressure_kpa = pe_pa * 1e-3;
            self.live_exit_temp_k = te_k;
            self.live_exhaust_vel_mps = ve;
            self.live_mass_flow_kg_s = m_dot;
            self.live_thrust_n = f_now;
            self.live_isp_s = isp_now;
            let dt_m_p = (self.throat_diameter_mm * 1e-3).max(0.003);
            self.shock_cell_wavelength_m =
                Self::pack_shock_cell_wavelength(dt_m_p, self.expansion_ratio, me);
            self.plume_prandtl_meyer_deg = Self::prandtl_meyer_deg(me, gamma);

            let ratio = if p_a_pa > 50.0 {
                pe_pa / p_a_pa
            } else {
                99.0
            };
            self.pe_over_pa = ratio;
            self.expansion_state = if ratio < 0.38 {
                NozzleExpansionState::FlowSeparation
            } else if ratio < 0.90 {
                NozzleExpansionState::OverExpanded
            } else if ratio <= 1.15 {
                NozzleExpansionState::IdealExpanded
            } else {
                NozzleExpansionState::UnderExpanded
            };
        } else {
            self.live_chamber_pressure_bar = p_a_pa * 1e-5;
            self.live_chamber_temp_k = t_a_k;
            self.live_throat_pressure_bar = p_a_pa * 1e-5;
            self.live_throat_temp_k = t_a_k;
            self.live_exit_pressure_kpa = p_a_pa * 1e-3;
            self.live_exit_temp_k = t_a_k;
            self.live_exhaust_vel_mps = 0.0;
            self.live_mass_flow_kg_s = 0.0;
            self.live_thrust_n = 0.0;
            self.pe_over_pa = 1.0;
            self.expansion_state = NozzleExpansionState::Off;
        }

        // 3. Truyen nhiet 2 lop qua thanh loa phut (Mat trong: Bartz <-> Dan nhiet Fourier <-> Mat ngoai: Lam mat tai sinh & Buc xa!)
        let (melt_k, wall_cap_j_k, emiss) = self.nozzle_material.specs();
        let (k_wall, youngs_gpa, cte, poisson, yield_mpa) =
            self.nozzle_material.thermo_mechanical();
        let dt_m = (self.throat_diameter_mm * 1e-3).max(0.003);
        let a_wall_eff = (PI * dt_m * 0.14).max(0.002);
        let wall_thick_m = 0.0025_f32; // Be day vach loa phut 2.5 mm

        let q_flux_w_m2 = if throttle > 0.02 {
            // Bartz correlation thuc te (o 140 bar Methalox dat ~40-90 MW/m^2 tai co hong!):
            let pc_b = self.live_chamber_pressure_bar.max(1.0);
            let h_gas = 7800.0 * (pc_b / 50.0).powf(0.8) * (0.01 / dt_m).powf(0.2);
            let t_aw = self.live_chamber_temp_k * 0.92;
            (h_gas * (t_aw - self.nozzle_wall_temp_k)).max(0.0)
        } else {
            0.0
        };
        self.throat_heat_flux_mw_m2 = q_flux_w_m2 * 1e-6;

        let q_in_w = q_flux_w_m2 * a_wall_eff;
        // Dan nhiet Fourier giua mat trong (T_inner) & mat ngoai (T_outer): q_cond = (k / t_w) * A * (T_in - T_out)
        let g_cond = (k_wall / wall_thick_m) * a_wall_eff;
        let q_cond_w = g_cond * (self.nozzle_wall_temp_k - self.nozzle_outer_wall_temp_k);

        // Lam mat tai sinh bang nhien lieu lanh chay qua ranh vach ngoai + buc xa ra moi truong
        let q_regen_w = if self.regen_cooling_enabled && throttle > 0.02 {
            let h_cool =
                42_000.0 * self.cooling_effectiveness.clamp(0.0, 1.0) * throttle.powf(0.65);
            (h_cool * a_wall_eff * (self.nozzle_outer_wall_temp_k - coolant_t_k)).max(0.0)
        } else {
            0.0
        };
        let q_rad_w = emiss
            * STEFAN_BOLTZMANN
            * (a_wall_eff * 2.5)
            * (self.nozzle_outer_wall_temp_k.powi(4) - t_a_k.powi(4));
        let q_conv_out_w = 24.0 * (a_wall_eff * 3.0) * (self.nozzle_outer_wall_temp_k - t_a_k);

        // Chia nhiet dung 2 lop (50% mat trong, 50% mat ngoai), tich phan sub-step an toan on dinh voi k lon (Dong 320 W/mK)
        let c_half = (wall_cap_j_k * 0.5).max(500.0);
        let sub_n = 4usize;
        let dt_sub = (dt * 8.0) / sub_n as Real;
        for _ in 0..sub_n {
            let q_c = g_cond * (self.nozzle_wall_temp_k - self.nozzle_outer_wall_temp_k);
            let q_rg = if self.regen_cooling_enabled && throttle > 0.02 {
                let h_cool =
                    42_000.0 * self.cooling_effectiveness.clamp(0.0, 1.0) * throttle.powf(0.65);
                (h_cool * a_wall_eff * (self.nozzle_outer_wall_temp_k - coolant_t_k)).max(0.0)
            } else {
                0.0
            };
            let d_in = ((q_in_w - q_c) / c_half) * dt_sub;
            let d_out = ((q_c - q_rg - q_rad_w - q_conv_out_w) / c_half) * dt_sub;
            self.nozzle_wall_temp_k =
                (self.nozzle_wall_temp_k + d_in).clamp(150.0, melt_k + 120.0);
            self.nozzle_outer_wall_temp_k =
                (self.nozzle_outer_wall_temp_k + d_out).clamp(120.0, melt_k + 100.0);
        }
        let _ = q_cond_w;
        let _ = q_regen_w;

        // Ung suat nhiet uon thanh loa phut: sigma_th = E * alpha * |T_in - T_out| / (2*(1 - nu)) [MPa]
        let delta_t_wall = (self.nozzle_wall_temp_k - self.nozzle_outer_wall_temp_k).abs();
        self.thermal_stress_mpa =
            (youngs_gpa * 1000.0 * cte * delta_t_wall) / (2.0 * (1.0 - poisson));
        if self.thermal_stress_mpa > yield_mpa {
            self.thermal_shock_cracked = true;
        }
        if self.nozzle_wall_temp_k >= melt_k {
            self.nozzle_melted = true;
        }

        // 4. Ap suat dong Max-Q + Tai uon AoA & Gia nhiet khi dong hoc mui ten lua (Stagnation + Sutton-Graves!)
        let speed = vel.norm();
        let a_sound = (1.4 * 287.05 * t_a_k).sqrt().max(100.0);
        self.flight_mach = speed / a_sound;
        let q_dyn_pa = 0.5 * rho_a * speed * speed;
        self.dynamic_pressure_kpa = q_dyn_pa * 1e-3;
        self.max_q_kpa = self.max_q_kpa.max(self.dynamic_pressure_kpa);
        let aoa_rad = rocket.aoa_deg.to_radians().abs().min(1.5);
        let eff_q_load = self.dynamic_pressure_kpa * (1.0 + 2.5 * aoa_rad.sin());
        self.max_q_load_ratio = eff_q_load / self.max_q_limit_kpa.max(5.0);
        if self.enable_max_q_failure && self.max_q_load_ratio >= 1.0 {
            self.structural_failed = true;
        }

        let t_stag = t_a_k * (1.0 + 0.2 * self.flight_mach * self.flight_mach);
        self.stagnation_temp_k = t_stag;
        // Gia nhiet ma sat khi quyen mui ten lua (Sutton-Graves + doi luu tang bien)
        let r_nose = 0.14_f32;
        let q_nose_flux = 1.7415e-4 * (rho_a / r_nose).sqrt() * speed.powi(3);
        let h_nose = 18.0 + 3.2 * (rho_a * speed).sqrt();
        let q_nose_net = q_nose_flux + h_nose * (t_stag - self.nose_temp_k)
            - 0.72 * STEFAN_BOLTZMANN * (self.nose_temp_k.powi(4) - t_a_k.powi(4));
        let dt_nose = (q_nose_net / 1400.0) * dt * 6.0;
        self.nose_temp_k = (self.nose_temp_k + dt_nose).clamp(180.0, 2600.0);
    }
}
