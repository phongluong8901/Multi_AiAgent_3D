use rapier3d::prelude::*;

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
    pub gravity: Vector<Real>,
    /// Mật độ không khí tham chiếu ở 20°C, mực mặt đất (kg/m^3)
    pub air_density: Real,
    /// Nhiệt độ không khí (°C) -> tính độ nhớt Sutherland mu(T) và mật độ theo nhiệt độ
    pub temperature_c: Real,
    /// Vector gió tham chiếu tại độ cao y_ref = 4.0 m (m/s)
    pub wind_velocity: Vector<Real>,
    /// Chế độ dòng khí động học (Thẳng / Nhiễu Dryden / Xoáy Rankine / Cắt tầng)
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

    /// Độ nhớt động lực học mu(T) theo định luật Sutherland (Pa·s)
    pub fn dynamic_viscosity(&self) -> Real {
        let t_k = (self.temperature_c + 273.15).max(150.0);
        let t0 = 273.15;
        let s = 110.4;
        let mu0 = 1.716e-5;
        mu0 * (t_k / t0).powf(1.5) * ((t0 + s) / (t_k + s))
    }

    /// Mật độ không khí tại độ cao y (m) hiệu chỉnh theo nhiệt độ và khí quyển chuẩn ISA
    pub fn air_density_at(&self, altitude_y: Real) -> Real {
        if self.air_density <= 0.0 {
            return 0.0;
        }
        let t_k = (self.temperature_c + 273.15).max(150.0);
        let temp_scale = 293.15 / t_k;
        let alt_scale = (-altitude_y.max(0.0) / 8500.0).exp();
        self.air_density * temp_scale * alt_scale
    }

    /// Trường gió khí động học 3D tại điểm `pos` và thời điểm `time`:
    /// Hỗ trợ đầy đủ 4 chế độ dòng chảy thực tế: Gió thẳng, Nhiễu Dryden, Xoáy Rankine 3D, Gió cắt tầng
    pub fn sample_wind_at(&self, pos: Vector<Real>, time: Real) -> Vector<Real> {
        if !self.enable_wind || self.air_density <= 0.0 {
            return vector![0.0, 0.0, 0.0];
        }

        // 1. Lớp biên gió logarit theo chiều cao y (z0 = 0.05m, y_ref = 4.0m)
        let shear_factor = if self.enable_wind_shear {
            let z0: Real = 0.05;
            let y_ref: Real = 4.0;
            let y = pos.y.max(0.01);
            (((y + z0) / z0).ln() / ((y_ref + z0) / z0).ln()).clamp(0.18, 1.45)
        } else {
            1.0
        };

        let mean_wind = self.wind_velocity * shear_factor;
        let base_speed = self.wind_velocity.norm();

        match self.wind_flow_mode {
            // 1. Gió thẳng tầng (Laminar)
            WindFlowMode::Laminar => mean_wind,

            // 2. Gió nhiễu khí quyển đa tần Dryden (macro gusts + fine eddies 3D)
            WindFlowMode::TurbulentDryden => {
                if self.turbulence_intensity <= 1e-4 {
                    return mean_wind;
                }
                let amp = (base_speed.max(2.5) * 0.52) * self.turbulence_intensity * shear_factor;
                let t = time * 1.45;
                // Tần số thấp (gió giật vĩ mô) + tần số cao (xoáy nhỏ)
                let gx = (pos.x * 0.42 + t).sin() * (pos.y * 0.62 - t * 0.72).cos()
                    + 0.45 * (pos.z * 0.85 + pos.y * 0.4 + t * 1.35).cos()
                    + 0.22 * (pos.x * 1.9 - pos.z * 1.7 + t * 2.8).sin();
                let gy = 0.42 * (pos.x * 0.52 - t * 0.88).cos() * (pos.z * 0.65 + t).sin()
                    + 0.18 * (pos.y * 1.6 + pos.x * 1.3 - t * 2.4).cos();
                let gz = (pos.y * 0.48 + t * 0.82).sin() * (pos.x * 0.38 - pos.z * 0.52 + t).cos()
                    + 0.40 * (pos.x * 0.95 + t * 1.6).sin()
                    + 0.20 * (pos.z * 2.1 + pos.y * 1.4 - t * 2.6).cos();

                mean_wind + vector![gx, gy, gz] * amp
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
        }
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
