use rapier3d::prelude::*;
use std::f32::consts::PI;

/// Hằng số khí quyển & trọng trường thực theo hành tinh (chuẩn ISA / NASA Mars-GRAM / Mặt Trăng)
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlanetAtmosphere {
    Earth,
    Mars,
    Moon,
}

#[derive(Clone, Copy, Debug)]
pub struct PlanetSpec {
    pub g0: Real,
    pub r_spec: Real,
    pub gamma: Real,
    pub p0_ref_pa: Real,
    pub t0_ref_k: Real,
    pub rho0_ref: Real,
    pub lapse_rate_k_per_m: Real,
    pub tropopause_m: Real,
    pub mu0_suth: Real,
    pub t_ref_suth_k: Real,
    pub s_suth_k: Real,
    pub planet_radius_m: Real,
    pub j2: Real,
    pub omega_rad_s: Real,
}

impl PlanetAtmosphere {
    pub const ALL: [PlanetAtmosphere; 3] = [
        PlanetAtmosphere::Earth,
        PlanetAtmosphere::Mars,
        PlanetAtmosphere::Moon,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            PlanetAtmosphere::Earth => "Trái Đất (ISA)",
            PlanetAtmosphere::Mars => "Sao Hỏa (CO₂)",
            PlanetAtmosphere::Moon => "Mặt Trăng (0 Pa)",
        }
    }

    pub fn spec(&self) -> PlanetSpec {
        match self {
            PlanetAtmosphere::Earth => PlanetSpec {
                g0: 9.80665,
                r_spec: 287.05,
                gamma: 1.40,
                p0_ref_pa: 101_325.0,
                t0_ref_k: 288.15,
                rho0_ref: 1.225,
                lapse_rate_k_per_m: 0.0065,
                tropopause_m: 11_000.0,
                mu0_suth: 1.716e-5,
                t_ref_suth_k: 273.15,
                s_suth_k: 110.4,
                planet_radius_m: 6_371_000.0,
                j2: 1.08263e-3,
                omega_rad_s: 7.292115e-5,
            },
            PlanetAtmosphere::Mars => PlanetSpec {
                g0: 3.72076,
                r_spec: 188.92,
                gamma: 1.29,
                p0_ref_pa: 610.0,
                t0_ref_k: 215.0,
                rho0_ref: 0.01502,
                lapse_rate_k_per_m: 0.00222,
                tropopause_m: 7_000.0,
                mu0_suth: 1.370e-5,
                t_ref_suth_k: 273.15,
                s_suth_k: 222.0,
                planet_radius_m: 3_389_500.0,
                j2: 1.96045e-3,
                omega_rad_s: 7.0882e-5,
            },
            PlanetAtmosphere::Moon => PlanetSpec {
                g0: 1.622,
                r_spec: 287.05,
                gamma: 1.40,
                p0_ref_pa: 0.0,
                t0_ref_k: 250.0,
                rho0_ref: 0.0,
                lapse_rate_k_per_m: 0.0,
                tropopause_m: 0.0,
                mu0_suth: 0.0,
                t_ref_suth_k: 273.15,
                s_suth_k: 110.4,
                planet_radius_m: 1_737_400.0,
                j2: 2.027e-4,
                omega_rad_s: 2.6617e-6,
            },
        }
    }
}

/// Cấu trúc mẫu môi trường vật lý hợp nhất trả về từ Core Engine tại mọi vị trí (pos, vel, t)
/// dùng chung cho mọi thiết bị bay (Tên lửa, Quadcopter, Trực thăng đồng trục, UAV, MicroDuck).
#[derive(Clone, Copy, Debug)]
pub struct EnvSample {
    pub rho: Real,
    pub pressure_pa: Real,
    pub temp_k: Real,
    pub gamma: Real,
    pub r_spec: Real,
    pub speed_of_sound: Real,
    pub viscosity: Real,
    pub wind_vel: Vector<Real>,
    pub gravity: Vector<Real>,
    pub ground_height: Real,
    pub ground_normal: Vector<Real>,
    pub altitude_agl: Real,
}

impl EnvSample {
    /// Số Reynolds Re = rho * |v_rel| * c / mu(T)
    pub fn reynolds(&self, rel_speed_mps: Real, char_length_m: Real) -> Real {
        if self.rho <= 1e-9 || self.viscosity <= 1e-12 {
            return 0.0;
        }
        (self.rho * rel_speed_mps.abs() * char_length_m.max(1e-4)) / self.viscosity
    }

    /// Số Mach M = |v_rel| / a(h)
    pub fn mach(&self, rel_speed_mps: Real) -> Real {
        if self.speed_of_sound <= 1.0 {
            return 0.0;
        }
        rel_speed_mps.abs() / self.speed_of_sound
    }
}

/// Loại bề mặt địa hình mặt sàn (tác động thật đến ma sát μ, độ nảy e, cản lăn C_rr,
/// mô-đun Hertz E, giảm chấn nền mềm & thủy động lực học khi ngập nước).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GroundSurface {
    /// Sàn bê tông / đá studio tiêu chuẩn (E = 30 GPa, μ = 0.78)
    Concrete,
    /// Sàn ngập nước nông toàn sân (độ sâu 0.24 m, Ác-si-mét + lực cản thủy động lực)
    ShallowWater,
    /// Sàn băng / dầu cực trơn (μ = 0.06, cản lăn gần 0)
    SlipperyIce,
    /// Sàn cỏ tự nhiên mềm (C_rr cao, hấp thụ nảy mạnh, ứng suất Hertz thấp)
    GrassTurf,
    /// Sàn cát / bùn mềm lún (hấp thụ va chạm tối đa, cản lăn & giảm chấn nhớt cao)
    SandMud,
    /// Nhựa đường ướt mưa (μ = 0.36, kiểm thử trượt bánh xe Pacejka)
    WetAsphalt,
}

#[derive(Clone, Copy, Debug)]
pub struct SurfacePhysicsSpec {
    pub friction: Real,
    pub restitution: Real,
    pub rolling_resistance_crr: Real,
    pub youngs_modulus_pa: Real,
    pub poisson_ratio: Real,
    pub surface_damping: Real,
    pub water_depth_m: Real,
    pub water_density_kg_m3: Real,
    pub water_viscosity_pa_s: Real,
    pub wheel_grip_mu: Real,
}

impl GroundSurface {
    pub const ALL: [GroundSurface; 6] = [
        GroundSurface::Concrete,
        GroundSurface::ShallowWater,
        GroundSurface::SlipperyIce,
        GroundSurface::GrassTurf,
        GroundSurface::SandMud,
        GroundSurface::WetAsphalt,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            GroundSurface::Concrete => "Bê tông chuẩn",
            GroundSurface::ShallowWater => "Sàn Nước (24cm)",
            GroundSurface::SlipperyIce => "Sàn Trơn (Băng)",
            GroundSurface::GrassTurf => "Sàn Cỏ mềm",
            GroundSurface::SandMud => "Sàn Cát / Bùn",
            GroundSurface::WetAsphalt => "Nhựa ướt",
        }
    }

    pub fn short_label(&self) -> &'static str {
        match self {
            GroundSurface::Concrete => "Bê tông",
            GroundSurface::ShallowWater => "Sàn nước",
            GroundSurface::SlipperyIce => "Sàn trơn",
            GroundSurface::GrassTurf => "Sàn cỏ",
            GroundSurface::SandMud => "Cát/Bùn",
            GroundSurface::WetAsphalt => "Nhựa ướt",
        }
    }

    pub fn desc(&self) -> &'static str {
        match self {
            GroundSurface::Concrete => {
                "Sàn cứng E=30 GPa, ma sát cao μ=0.78 — thủy tinh rơi mạnh sẽ vỡ theo ứng suất Hertz"
            }
            GroundSurface::ShallowWater => {
                "Ngập nước 24 cm toàn sân: lực đẩy Ác-si-mét (vật nhẹ nổi, vật nặng chìm) + cản thủy động lực"
            }
            GroundSurface::SlipperyIce => {
                "Mặt băng trơn μ=0.06, C_rr=0.002 — bóng trượt dài, bánh xe quay trơn, robot dễ trượt chân"
            }
            GroundSurface::GrassTurf => {
                "Thảm cỏ mềm E=18 MPa, C_rr=0.058 — giảm nảy mạnh, bảo vệ thủy tinh giảm ứng suất Hertz"
            }
            GroundSurface::SandMud => {
                "Cát/bùn mềm E=8 MPa, e=0.14, C_rr=0.115 — hấp thụ gần hết động năng nảy và cản lăn rất lớn"
            }
            GroundSurface::WetAsphalt => {
                "Đường nhựa ướt mưa μ=0.36 — kiểm thử độ bám Pacejka & phanh trượt"
            }
        }
    }

    pub fn spec(&self) -> SurfacePhysicsSpec {
        match self {
            GroundSurface::Concrete => SurfacePhysicsSpec {
                friction: 0.78,
                restitution: 0.85,
                rolling_resistance_crr: 0.014,
                youngs_modulus_pa: 30.0e9,
                poisson_ratio: 0.20,
                surface_damping: 0.0,
                water_depth_m: 0.0,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 1.00,
            },
            GroundSurface::ShallowWater => SurfacePhysicsSpec {
                friction: 0.28,
                restitution: 0.38,
                rolling_resistance_crr: 0.042,
                youngs_modulus_pa: 15.0e9,
                poisson_ratio: 0.25,
                surface_damping: 0.4,
                water_depth_m: 0.24,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 0.42,
            },
            GroundSurface::SlipperyIce => SurfacePhysicsSpec {
                friction: 0.06,
                restitution: 0.72,
                rolling_resistance_crr: 0.002,
                youngs_modulus_pa: 9.0e9,
                poisson_ratio: 0.33,
                surface_damping: 0.0,
                water_depth_m: 0.0,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 0.14,
            },
            GroundSurface::GrassTurf => SurfacePhysicsSpec {
                friction: 0.68,
                restitution: 0.34,
                rolling_resistance_crr: 0.058,
                youngs_modulus_pa: 18.0e6,
                poisson_ratio: 0.40,
                surface_damping: 2.6,
                water_depth_m: 0.0,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 0.60,
            },
            GroundSurface::SandMud => SurfacePhysicsSpec {
                friction: 0.52,
                restitution: 0.14,
                rolling_resistance_crr: 0.115,
                youngs_modulus_pa: 8.0e6,
                poisson_ratio: 0.35,
                surface_damping: 6.4,
                water_depth_m: 0.0,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 0.46,
            },
            GroundSurface::WetAsphalt => SurfacePhysicsSpec {
                friction: 0.36,
                restitution: 0.68,
                rolling_resistance_crr: 0.020,
                youngs_modulus_pa: 12.0e9,
                poisson_ratio: 0.30,
                surface_damping: 0.15,
                water_depth_m: 0.0,
                water_density_kg_m3: 1000.0,
                water_viscosity_pa_s: 1.002e-3,
                wheel_grip_mu: 0.52,
            },
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MapPreset {
    FlatGround,
    SphWaterPool,
    TargetWall,
    CombinedArena,
}

impl MapPreset {
    pub fn label(&self) -> &'static str {
        match self {
            MapPreset::FlatGround => "Sàn phẳng (Mặc định)",
            MapPreset::SphWaterPool => "Bể nước SPH (FSI)",
            MapPreset::TargetWall => "Tường chắn (Va chạm xiên)",
            MapPreset::CombinedArena => "Tổng hợp (Nước SPH + Tường)",
        }
    }

    pub fn has_water(&self) -> bool {
        matches!(self, MapPreset::SphWaterPool | MapPreset::CombinedArena)
    }

    pub fn has_wall(&self) -> bool {
        matches!(self, MapPreset::TargetWall | MapPreset::CombinedArena)
    }
}

/// Chế độ trường dòng khí động học 3D (Aerodynamic Flow Field Regime) cho thiết bị bay
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WindFlowMode {
    /// Gió thẳng tầng ổn định (Laminar + lớp biên Shear sát sàn)
    Laminar,
    /// Gió nhiễu khí quyển đa tần kiểu Dryden / von Kármán (gió giật & xoáy nhỏ 3 trục)
    TurbulentDryden,
    /// Gió xoáy lốc Rankine 3D (lõi quay cứng + vùng ngoài 1/r + dòng cuốn lên tâm xoáy)
    VortexSwirl,
    /// Gió cắt ngang & gió giật theo tầng độ cao (Crosswind Shear & Microburst)
    CrosswindShear,
}

impl WindFlowMode {
    pub const ALL: [WindFlowMode; 4] = [
        WindFlowMode::Laminar,
        WindFlowMode::TurbulentDryden,
        WindFlowMode::VortexSwirl,
        WindFlowMode::CrosswindShear,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            WindFlowMode::Laminar => "Gió thẳng (1 hướng)",
            WindFlowMode::TurbulentDryden => "Gió giật (Bão nhiễu)",
            WindFlowMode::VortexSwirl => "Lốc xoáy (Cực đoan)",
            WindFlowMode::CrosswindShear => "Gió cắt tầng",
        }
    }

    pub fn desc(&self) -> &'static str {
        match self {
            WindFlowMode::Laminar => {
                "Gió thổi thẳng 1 hướng chuẩn hầm gió — chỉ tạo xoáy Kármán & nhiễu khi đập vào vật thể"
            }
            WindFlowMode::TurbulentDryden => {
                "Thời tiết giông bão: gió có sẵn nhiễu động đa tần Dryden 3 trục"
            }
            WindFlowMode::VortexSwirl => {
                "Thời tiết cực đoan: tâm lốc xoáy Rankine 3D đặt giữa sân"
            }
            WindFlowMode::CrosswindShear => {
                "Thời tiết cực đoan: hướng gió đổi gắt theo từng tầng độ cao"
            }
        }
    }
}

#[derive(Clone)]
pub struct Environment {
    /// Hành tinh / Khí quyển chuẩn (Trái Đất ISA / Sao Hỏa CO₂ / Mặt Trăng chân không)
    pub planet: PlanetAtmosphere,
    pub gravity: Vector<Real>,
    /// Mật độ không khí tham chiếu ở mực mặt đất (kg/m^3)
    pub air_density: Real,
    /// Nhiệt độ không khí tại mực mặt đất (°C) -> tính ISA T(h), a(h) và độ nhớt Sutherland mu(T)
    pub temperature_c: Real,
    /// Vector gió tham chiếu tại độ cao y_ref = 1.2 m (m/s)
    pub wind_velocity: Vector<Real>,
    /// Chế độ dòng khí động học (Thẳng / Nhiễu 3D Curl không nén / Xoáy Rankine / Cắt tầng)
    pub wind_flow_mode: WindFlowMode,
    /// Bật lớp biên gió logarit gần mặt đất (Wind Shear)
    pub enable_wind_shear: bool,
    /// Cường độ nhiễu loạn / gió giật (0.0..1.0)
    pub turbulence_intensity: Real,
    /// Tâm xoáy gió Rankine (m)
    pub vortex_center: Vector<Real>,
    /// Cường độ vận tốc tiếp tuyến cực đại của xoáy gió (m/s)
    pub vortex_strength: Real,
    /// Bán kính lõi xoáy Rankine (m)
    pub vortex_radius: Real,

    /// Gió giật cục bộ chuẩn hàng không Discrete 1-Cosine Gust: v(s) = 0.5*Vm*(1 - cos(pi*s/dm))
    pub gust_enabled: bool,
    pub gust_amplitude_mps: Real,
    pub gust_length_m: Real,
    pub gust_trigger_time: Real,
    pub gust_azimuth_deg: Real,
    pub gust_wave_speed_mps: Real,

    /// Cột khí nóng bốc lên (Thermal Updraft) Gaussian cho UAV cánh bằng & MicroDuck bay lượn
    pub thermal_enabled: bool,
    pub thermal_center: Vector<Real>,
    pub thermal_max_updraft_mps: Real,
    pub thermal_radius_m: Real,
    pub thermal_ceiling_m: Real,

    /// Tùy chọn Trường hấp dẫn Cầu + Độ dẹt J2 + Coriolis/Ly tâm (cho Tên lửa bay cao / quỹ đạo)
    pub enable_orbital_gravity: bool,
    pub orbital_latitude_deg: Real,
    pub orbital_altitude_offset_m: Real,

    /// Loại địa hình bề mặt sàn hiện tại (Bê tông / Nước / Trơn băng / Cỏ / Cát bùn / Nhựa ướt)
    pub ground_surface: GroundSurface,
    /// Tính chất đàn hồi mặt sàn (tự cập nhật theo `ground_surface`; bê tông mặc định: E = 30 GPa, nu = 0.20)
    pub ground_youngs_modulus: Real,
    pub ground_poisson_ratio: Real,

    /// Công tắc bật/tắt độc lập từng loại lực
    pub enable_gravity: bool,
    pub enable_drag: bool,
    pub enable_wind: bool,
    pub enable_magnus: bool,
    pub enable_buoyancy: bool,
    pub enable_friction: bool,
}

impl Environment {
    pub fn earth_with_wind(wind_x: Real, wind_z: Real) -> Self {
        Self {
            planet: PlanetAtmosphere::Earth,
            gravity: vector![0.0, -9.81, 0.0],
            air_density: 1.225,
            temperature_c: 20.0,
            wind_velocity: vector![wind_x, 0.0, wind_z],
            wind_flow_mode: WindFlowMode::Laminar,
            enable_wind_shear: true,
            turbulence_intensity: 0.0,
            vortex_center: vector![2.2, 0.0, 0.0],
            vortex_strength: 11.0,
            vortex_radius: 1.8,
            gust_enabled: false,
            gust_amplitude_mps: 12.0,
            gust_length_m: 4.5,
            gust_trigger_time: 0.0,
            gust_azimuth_deg: 90.0,
            gust_wave_speed_mps: 8.0,
            thermal_enabled: false,
            thermal_center: vector![1.5, 0.0, 0.0],
            thermal_max_updraft_mps: 4.5,
            thermal_radius_m: 2.8,
            thermal_ceiling_m: 35.0,
            enable_orbital_gravity: false,
            orbital_latitude_deg: 21.0,
            orbital_altitude_offset_m: 0.0,
            ground_surface: GroundSurface::Concrete,
            ground_youngs_modulus: 30.0e9,
            ground_poisson_ratio: 0.20,
            enable_gravity: true,
            enable_drag: true,
            enable_wind: true,
            enable_magnus: true,
            enable_buoyancy: true,
            enable_friction: true,
        }
    }

    pub fn set_planet(&mut self, planet: PlanetAtmosphere) {
        self.planet = planet;
        let sp = planet.spec();
        self.gravity = vector![0.0, -sp.g0, 0.0];
        self.air_density = sp.rho0_ref;
        self.temperature_c = sp.t0_ref_k - 273.15;
    }

    pub fn apply_surface_material(&mut self, surface: GroundSurface) {
        let spec = surface.spec();
        self.ground_surface = surface;
        self.ground_youngs_modulus = spec.youngs_modulus_pa;
        self.ground_poisson_ratio = spec.poisson_ratio;
    }

    pub fn effective_gravity(&self) -> Vector<Real> {
        if self.enable_gravity {
            self.gravity
        } else {
            vector![0.0, 0.0, 0.0]
        }
    }

    /// Gia tốc trọng trường tại (pos, vel): Flat-Earth mặc định, hoặc Spherical + J2 + Coriolis/Ly tâm khi bật chế độ quỹ đạo
    pub fn gravity_at(&self, pos: Vector<Real>, vel: Vector<Real>) -> Vector<Real> {
        if !self.enable_gravity {
            return vector![0.0, 0.0, 0.0];
        }
        if !self.enable_orbital_gravity {
            return self.gravity;
        }
        let sp = self.planet.spec();
        let alt = (pos.y.max(0.0) + self.orbital_altitude_offset_m.max(0.0)) as f64;
        let re = sp.planet_radius_m as f64;
        let r = (re + alt).max(re * 0.5);
        let g0 = self.gravity.y.abs().max(0.01) as f64;
        // 1. Trọng trường cầu suy giảm theo 1/r^2
        let g_spherical = g0 * (re / r).powi(2);

        // 2. Nhiễu độ dẹt cực J2 (hệ cục bộ East=+X, Up=+Y, South=+Z tại vĩ độ phi)
        let lat = (self.orbital_latitude_deg as f64).to_radians();
        let sin_lat = lat.sin();
        let cos_lat = lat.cos();
        let j2_coeff = 1.5 * (sp.j2 as f64) * g_spherical * (re / r).powi(2);
        // Thành phần hướng tâm (Up) và kinh tuyến (South = +Z) của a_J2
        let a_j2_up = -j2_coeff * (1.0 - 3.0 * sin_lat * sin_lat);
        let a_j2_south = -j2_coeff * (2.0 * sin_lat * cos_lat);

        // 3. Lực quán tính do hành tinh tự quay (Coriolis -2 Omega x v và Ly tâm -Omega x (Omega x r))
        // Vector quay Omega trong hệ East(+X), Up(+Y), South(+Z): [0, w*sin(lat), -w*cos(lat)]
        let w = sp.omega_rad_s as f64;
        let ox = 0.0_f64;
        let oy = w * sin_lat;
        let oz = -w * cos_lat;
        let vx = vel.x as f64;
        let vy = vel.y as f64;
        let vz = vel.z as f64;
        // -2 * (Omega x v)
        let cor_x = -2.0 * (oy * vz - oz * vy);
        let cor_y = -2.0 * (oz * vx - ox * vz);
        let cor_z = -2.0 * (ox * vy - oy * vx);
        // Ly tâm: omega^2 * r * cos(lat) hướng vuông góc trục quay (Up: cos(lat), South: sin(lat))
        let cent_mag = w * w * r * cos_lat;
        let cent_up = cent_mag * cos_lat;
        let cent_south = cent_mag * sin_lat;

        vector![
            cor_x as Real,
            (-g_spherical + a_j2_up + cor_y + cent_up) as Real,
            (a_j2_south + cor_z + cent_south) as Real
        ]
    }

    /// Khí quyển chuẩn 2 tầng ISA theo độ cao `altitude_m` và hành tinh (Earth / Mars / Moon).
    /// Trả về `(pressure_pa, temp_k, rho_kg_m3, speed_of_sound_mps, viscosity_pa_s)`.
    pub fn atmosphere_at(&self, altitude_m: Real) -> (Real, Real, Real, Real, Real) {
        if self.air_density <= 1e-7 || self.planet == PlanetAtmosphere::Moon {
            return (0.0, (self.temperature_c + 273.15).max(120.0), 0.0, 0.0, 0.0);
        }
        let sp = self.planet.spec();
        let h = altitude_m.max(0.0);
        let t0 = (self.temperature_c + 273.15).max(140.0);
        // Giữ tương thích tuyệt đối với air_density & temperature_c tùy chỉnh của người dùng ở h=0
        let t_nom = match self.planet {
            PlanetAtmosphere::Earth => 293.15,
            PlanetAtmosphere::Mars => 215.0,
            PlanetAtmosphere::Moon => 250.0,
        };
        let rho0 = self.air_density * (t_nom / t0);
        let p0 = rho0 * sp.r_spec * t0;

        let g_eff = self.gravity.y.abs().max(0.1);
        let lapse = sp.lapse_rate_k_per_m;
        let h_trop = sp.tropopause_m;

        let (t_k, p_pa) = if lapse > 1e-6 && h_trop > 1.0 {
            let t_trop = (t0 - lapse * h_trop).max(130.0);
            let exp_pow = g_eff / (sp.r_spec * lapse);
            if h <= h_trop {
                let t = (t0 - lapse * h).max(t_trop);
                let p = p0 * (t / t0).powf(exp_pow);
                (t, p)
            } else {
                let p_trop = p0 * (t_trop / t0).powf(exp_pow);
                let scale_h = (sp.r_spec * t_trop) / g_eff;
                let p = p_trop * (-(h - h_trop) / scale_h).exp();
                (t_trop, p)
            }
        } else {
            let scale_h = (sp.r_spec * t0) / g_eff;
            (t0, p0 * (-h / scale_h).exp())
        };

        let rho = (p_pa / (sp.r_spec * t_k)).max(0.0);
        let speed_of_sound = (sp.gamma * sp.r_spec * t_k).max(0.0).sqrt();
        // Định luật Sutherland mu(T) đúng cho từng thành phần khí (Không khí Trái Đất / CO2 Sao Hỏa)
        let mu = sp.mu0_suth
            * (t_k / sp.t_ref_suth_k).powf(1.5)
            * ((sp.t_ref_suth_k + sp.s_suth_k) / (t_k + sp.s_suth_k));

        (p_pa.max(0.0), t_k, rho, speed_of_sound, mu.max(0.0))
    }

    /// Độ nhớt động lực học mu(T) theo định luật Sutherland (Pa·s) tại độ cao mặt đất
    pub fn dynamic_viscosity(&self) -> Real {
        let sp = self.planet.spec();
        if sp.mu0_suth <= 0.0 {
            return 0.0;
        }
        let t_k = (self.temperature_c + 273.15).max(140.0);
        sp.mu0_suth
            * (t_k / sp.t_ref_suth_k).powf(1.5)
            * ((sp.t_ref_suth_k + sp.s_suth_k) / (t_k + sp.s_suth_k))
    }

    /// Mật độ không khí tại độ cao y (m) theo khí quyển chuẩn ISA 2 tầng
    pub fn air_density_at(&self, altitude_y: Real) -> Real {
        let (_, _, rho, _, _) = self.atmosphere_at(altitude_y);
        rho
    }

    /// Tốc độ âm thanh a(h) = sqrt(gamma * R_spec * T(h)) tại độ cao y (m)
    pub fn speed_of_sound_at(&self, altitude_y: Real) -> Real {
        let (_, _, _, a, _) = self.atmosphere_at(altitude_y);
        a
    }

    /// Lấy mẫu toàn bộ thông số môi trường hợp nhất `EnvSample` tại `(pos, vel, time)`
    pub fn sample(&self, pos: Vector<Real>, vel: Vector<Real>, time: Real) -> EnvSample {
        let sp = self.planet.spec();
        let alt_total = pos.y.max(0.0) + if self.enable_orbital_gravity {
            self.orbital_altitude_offset_m.max(0.0)
        } else {
            0.0
        };
        let (pressure_pa, temp_k, rho, speed_of_sound, viscosity) = self.atmosphere_at(alt_total);
        let wind_vel = self.sample_wind_at(pos, time);
        let gravity = self.gravity_at(pos, vel);
        let ground_height: Real = 0.0;
        let ground_normal = vector![0.0, 1.0, 0.0];
        let altitude_agl = (pos.y - ground_height).max(0.0);
        EnvSample {
            rho,
            pressure_pa,
            temp_k,
            gamma: sp.gamma,
            r_spec: sp.r_spec,
            speed_of_sound,
            viscosity,
            wind_vel,
            gravity,
            ground_height,
            ground_normal,
            altitude_agl,
        }
    }

    /// Trường nhiễu 3D Curl Noise bảo toàn không nén tuyệt đối (div(curl(Psi)) == 0)
    /// Tính đạo hàm giải tích trực tiếp từ thế vector đa tần mượt theo (x, y, z, t).
    pub fn curl_noise_3d(pos: Vector<Real>, time: Real) -> Vector<Real> {
        let x = pos.x;
        let y = pos.y;
        let z = pos.z;
        let t = time * 1.15;

        // Thế vector Psi = (px, py, pz) gồm 2 bậc bước sóng (vĩ mô k1 & xoáy nhỏ k2)
        // px(y, z) + py(z, x) + pz(x, y) và thành phần chéo 3D:
        let k1 = 0.55_f32;
        let k2 = 1.35_f32;

        // d(pz)/dy - d(py)/dz
        let dpz_dy = (k1 * (k1 * x + k1 * y + t).cos() * (k1 * z - 0.7 * t).cos())
            + 0.45 * k2 * (k2 * y - k2 * z + 1.6 * t).cos();
        let dpy_dz = (-k1 * (k1 * z + k1 * x - 0.8 * t).sin() * (k1 * y + 0.6 * t).sin())
            - 0.45 * k2 * (k2 * z + k2 * x - 1.4 * t).sin();
        let ux = dpz_dy - dpy_dz;

        // d(px)/dz - d(pz)/dx
        let dpx_dz = (k1 * (k1 * y + k1 * z + 0.9 * t).cos() * (k1 * x - 0.5 * t).cos())
            + 0.45 * k2 * (k2 * z - k2 * x + 1.5 * t).cos();
        let dpz_dx = (k1 * (k1 * x + k1 * y + t).cos() * (k1 * z - 0.7 * t).cos())
            + 0.0;
        let uy = (dpx_dz - dpz_dx) * 0.65;

        // d(py)/dx - d(px)/dy
        let dpy_dx = (-k1 * (k1 * z + k1 * x - 0.8 * t).sin() * (k1 * y + 0.6 * t).sin())
            - 0.45 * k2 * (k2 * z + k2 * x - 1.4 * t).sin();
        let dpx_dy = (k1 * (k1 * y + k1 * z + 0.9 * t).cos() * (k1 * x - 0.5 * t).cos())
            + 0.0;
        let uz = dpy_dx - dpx_dy;

        // Kiểm chứng giải tích:
        // d(ux)/dx = d2(pz)/dxdy - d2(py)/dxdz
        // d(uy)/dy = (scaled? -> dùng hệ số đồng nhất để div == 0 tuyệt đối!)
        let _ = uy;
        // Bảo toàn đúng div(u) = 0 bằng 100% đạo hàm giải tích đồng nhất (không scale lệch trục):
        let uy_exact = dpx_dz - dpz_dx;
        vector![ux, uy_exact, uz] * 0.58
    }

    /// Thành phần gió giật cục bộ Discrete 1-Cosine Gust (chuẩn hàng không FAA/MIL-STD-1797):
    /// v_gust(s) = 0.5 * V_m * (1 - cos(pi * s / d_m)) khi 0 <= s <= 2*d_m
    pub fn sample_discrete_gust(&self, pos: Vector<Real>, time: Real) -> Vector<Real> {
        if !self.gust_enabled || self.gust_amplitude_mps.abs() <= 1e-4 {
            return vector![0.0, 0.0, 0.0];
        }
        let dm = self.gust_length_m.max(0.5);
        let az = self.gust_azimuth_deg.to_radians();
        let dir = vector![az.cos(), 0.0, az.sin()];
        let wave_v = self.gust_wave_speed_mps.max(1.0);
        // Sóng giật đi qua gốc tọa độ sau trigger_time, chiều dài 2*dm
        let s = (time - self.gust_trigger_time) * wave_v - pos.dot(&dir);
        if s >= 0.0 && s <= 2.0 * dm {
            let mag = 0.5 * self.gust_amplitude_mps * (1.0 - (PI * s / dm).cos());
            dir * mag
        } else {
            vector![0.0, 0.0, 0.0]
        }
    }

    /// Thành phần cột khí nóng bốc lên (Thermal Updraft Gaussian): w(r) = w_max * exp(-r^2 / R_t^2)
    pub fn sample_thermal_updraft(&self, pos: Vector<Real>) -> Vector<Real> {
        if !self.thermal_enabled || self.thermal_max_updraft_mps.abs() <= 1e-4 {
            return vector![0.0, 0.0, 0.0];
        }
        let rt = self.thermal_radius_m.max(0.5);
        let dx = pos.x - self.thermal_center.x;
        let dz = pos.z - self.thermal_center.z;
        let r2 = dx * dx + dz * dz;
        let gauss = (-r2 / (rt * rt)).exp();
        let ceil = self.thermal_ceiling_m.max(5.0);
        // Gió đối lưu hình thành từ sát sàn (0..0.6m) và giảm dần ở trần nghịch nhiệt
        let h_fac = (pos.y.max(0.0) / 0.6).clamp(0.0, 1.0)
            * (1.0 - (pos.y.max(0.0) / ceil).powi(2)).clamp(0.0, 1.0);
        let w_up = self.thermal_max_updraft_mps * gauss * h_fac;
        // Hút khí nhẹ vào tâm cột nhiệt ở lớp gần sàn
        let r = r2.sqrt();
        let inflow = if r > 0.05 && pos.y < 1.8 {
            -0.18 * self.thermal_max_updraft_mps * gauss * (1.0 - pos.y / 1.8).max(0.0) * (r / rt).min(1.0)
        } else {
            0.0
        };
        let (rx, rz) = if r > 1e-4 { (dx / r, dz / r) } else { (0.0, 0.0) };
        vector![rx * inflow, w_up, rz * inflow]
    }

    /// Trường gió khí động học 3D tại điểm `pos` và thời điểm `time`:
    /// Tổng hợp đầy đủ 4 thành phần: Mean Shear + Discrete 1-Cosine Gust + 3D Curl Turbulence + Thermals!
    pub fn sample_wind_at(&self, pos: Vector<Real>, time: Real) -> Vector<Real> {
        if !self.enable_wind || self.air_density <= 0.0 {
            return vector![0.0, 0.0, 0.0];
        }

        // 1. Lớp biên gió logarit chuẩn vật lý theo độ nhám thực của mặt sàn z0 (m) & độ cao chuẩn y_ref = 1.2m
        let shear_factor = if self.enable_wind_shear {
            let z0: Real = match self.ground_surface {
                GroundSurface::SlipperyIce | GroundSurface::ShallowWater => 0.0005,
                GroundSurface::Concrete | GroundSurface::WetAsphalt => 0.002,
                GroundSurface::SandMud => 0.005,
                GroundSurface::GrassTurf => 0.015,
            };
            let y_ref: Real = 1.2;
            let y = pos.y.max(0.02);
            (((y + z0) / z0).ln() / ((y_ref + z0) / z0).ln()).clamp(0.45, 1.45)
        } else {
            1.0
        };

        let mean_wind = self.wind_velocity * shear_factor;
        let base_speed = self.wind_velocity.norm();
        let extra = self.sample_discrete_gust(pos, time) + self.sample_thermal_updraft(pos);

        let flow = match self.wind_flow_mode {
            // 1. Gió thẳng tầng (Laminar)
            WindFlowMode::Laminar => mean_wind,

            // 2. Nhiễu động 3D Curl Noise bảo toàn không nén (div v = 0)
            WindFlowMode::TurbulentDryden => {
                if self.turbulence_intensity <= 1e-4 {
                    mean_wind
                } else {
                    let amp = (base_speed.max(2.5) * 0.55) * self.turbulence_intensity * shear_factor;
                    mean_wind + Self::curl_noise_3d(pos, time) * amp
                }
            }

            // 3. Gió xoáy lốc Rankine 3D (solid-body core + 1/r potential outer + updraft core)
            WindFlowMode::VortexSwirl => {
                // Tâm xoáy hơi uốn lượn nhẹ theo độ cao & thời gian như lốc xoáy thực tế
                let wobble_x = (pos.y * 0.35 + time * 0.8).sin() * 0.35;
                let wobble_z = (pos.y * 0.35 + time * 0.8).cos() * 0.35;
                let dx = pos.x - (self.vortex_center.x + wobble_x);
                let dz = pos.z - (self.vortex_center.z + wobble_z);
                let r = (dx * dx + dz * dz).sqrt();
                let rc = self.vortex_radius.max(0.35);

                // Tốc độ tiếp tuyến chuẩn mô hình Rankine
                let v_tan = if r < 1e-4 {
                    0.0
                } else if r <= rc {
                    self.vortex_strength * (r / rc)
                } else {
                    self.vortex_strength * (rc / r)
                };

                // Vector tiếp tuyến ngược chiều kim đồng hồ quanh trục +Y: (-dz/r, 0, dx/r)
                let (tx, tz) = if r > 1e-4 {
                    (-dz / r, dx / r)
                } else {
                    (0.0, 0.0)
                };

                // Dòng hút vào nhẹ ở lớp sát đất & cuốn xoắn đi lên trong lõi xoáy
                let core_gauss = (-((r / rc).powi(2))).exp();
                let v_up = self.vortex_strength * 0.32 * core_gauss * (pos.y * 0.35 + 0.35).min(1.2);
                let v_rad = if r > 1e-4 {
                    -self.vortex_strength * 0.14 * core_gauss * (r / rc)
                } else {
                    0.0
                };
                let (rx, rz) = if r > 1e-4 { (dx / r, dz / r) } else { (0.0, 0.0) };

                // Thêm nhiễu loạn nhỏ nếu bật turbulence
                let turb = if self.turbulence_intensity > 1e-4 {
                    let t = time * 2.0;
                    let a = self.vortex_strength * 0.16 * self.turbulence_intensity;
                    vector![
                        (pos.y * 1.1 + t).sin(),
                        0.4 * (pos.x * 1.2 - t).cos(),
                        (pos.z * 1.1 + t * 1.3).cos()
                    ] * a
                } else {
                    vector![0.0, 0.0, 0.0]
                };

                mean_wind * 0.45
                    + vector![tx * v_tan + rx * v_rad, v_up, tz * v_tan + rz * v_rad] * shear_factor
                    + turb
            }

            // 4. Gió cắt ngang theo tầng độ cao + luồng giật (Crosswind Shear & Microburst)
            WindFlowMode::CrosswindShear => {
                // Hướng gió xoay 90° dần khi lên cao từ 0m -> 6m (tạo mô-men cắt ngang mạnh!)
                let layer_angle = ((pos.y / 3.5).clamp(0.0, 2.0) * 1.15)
                    + 0.25 * (time * 0.9 + pos.x * 0.2).sin();
                let ca = layer_angle.cos();
                let sa = layer_angle.sin();
                let rotated = vector![
                    mean_wind.x * ca - mean_wind.z * sa,
                    mean_wind.y,
                    mean_wind.x * sa + mean_wind.z * ca
                ];
                // Luồng giật dọc kiểu microburst / gust pulse
                let gust_pulse = 1.0
                    + (0.35 + 0.45 * self.turbulence_intensity)
                        * (time * 2.2 - pos.x * 0.35).sin();
                let downdraft = -(base_speed.max(3.0) * 0.25 * self.turbulence_intensity)
                    * (pos.x * 0.4 - time * 1.1).cos()
                    * (pos.y * 0.4).min(1.0);
                rotated * gust_pulse + vector![0.0, downdraft, 0.0]
            }
        };
        flow + extra
    }

    /// Ước lượng độ xoáy cục bộ (Vorticity magnitude |∇ × u|, đơn vị 1/s) tại điểm `pos`
    pub fn sample_vorticity_mag(&self, pos: Vector<Real>, time: Real) -> Real {
        let eps: Real = 0.15;
        let inv2e = 0.5 / eps;
        let wx_p = self.sample_wind_at(pos + vector![eps, 0.0, 0.0], time);
        let wx_m = self.sample_wind_at(pos - vector![eps, 0.0, 0.0], time);
        let wy_p = self.sample_wind_at(pos + vector![0.0, eps, 0.0], time);
        let wy_m = self.sample_wind_at(pos - vector![0.0, eps, 0.0], time);
        let wz_p = self.sample_wind_at(pos + vector![0.0, 0.0, eps], time);
        let wz_m = self.sample_wind_at(pos - vector![0.0, 0.0, eps], time);

        let dwz_dy = (wy_p.z - wy_m.z) * inv2e;
        let dwy_dz = (wz_p.y - wz_m.y) * inv2e;
        let dwx_dz = (wz_p.x - wz_m.x) * inv2e;
        let dwz_dx = (wx_p.z - wx_m.z) * inv2e;
        let dwy_dx = (wx_p.y - wx_m.y) * inv2e;
        let dwx_dy = (wy_p.x - wy_m.x) * inv2e;

        vector![dwz_dy - dwy_dz, dwx_dz - dwz_dx, dwy_dx - dwx_dy].norm()
    }
}
