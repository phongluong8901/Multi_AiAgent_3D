use rapier3d::prelude::*;
use rayon::prelude::*;

use crate::physics::environment::Environment;

/// Mức độ phân giải lưới CFD 3D Navier–Stokes (thay đổi trực tiếp mật độ ô giải PDE)
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CfdGridQuality {
    /// 40 x 20 x 24 = 19.200 ô (dx = 0.30 m) — siêu nhẹ
    Standard,
    /// 60 x 30 x 36 = 64.800 ô (dx = 0.20 m) — chuẩn sắc nét cho cửa sổ, quạt & vách ngăn (Mặc định)
    High,
    /// 80 x 40 x 48 = 153.600 ô (dx = 0.15 m) — độ phân giải nghiên cứu cao
    Ultra,
}

impl CfdGridQuality {
    pub fn dims(&self) -> (usize, usize, usize, Real) {
        match self {
            CfdGridQuality::Standard => (40, 20, 24, 0.30),
            CfdGridQuality::High => (60, 30, 36, 0.20),
            CfdGridQuality::Ultra => (80, 40, 48, 0.15),
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            CfdGridQuality::Standard => "Chuẩn 0.30m (19k)",
            CfdGridQuality::High => "Cao 0.20m (65k)",
            CfdGridQuality::Ultra => "Siêu mịn 0.15m (154k)",
        }
    }

    pub fn sor_iterations(&self) -> usize {
        match self {
            CfdGridQuality::Standard => 10,
            CfdGridQuality::High => 14,
            CfdGridQuality::Ultra => 20,
        }
    }
}

/// Hằng số khí riêng không khí khô R_d, hơi nước R_v (J / (kg·K)) & áp suất khí quyển chuẩn (Pa)
pub const R_AIR_DRY: Real = 287.058;
pub const R_WATER_VAPOR: Real = 461.495;
pub const P_ATM_STANDARD_PA: Real = 101_325.0;
pub const CP_AIR_J_KG_K: Real = 1005.0;

/// Áp suất hơi bão hòa nước theo công thức Alduchov–Eskridge / Magnus–Tetens (Pa)
#[inline]
pub fn saturation_vapor_pressure_pa(temp_c: Real) -> Real {
    let t = temp_c.clamp(-40.0, 80.0);
    610.94 * ((17.625 * t) / (t + 243.04)).exp()
}

/// Điểm sương T_dew (°C) từ nhiệt độ T (°C) và độ ẩm tương đối RH (0..100%)
#[inline]
pub fn dew_point_c(temp_c: Real, rh_pct: Real) -> Real {
    let rh = rh_pct.clamp(1.0, 100.0) * 0.01;
    let gamma = rh.ln() + (17.625 * temp_c) / (temp_c + 243.04);
    (243.04 * gamma) / (17.625 - gamma)
}

/// Tỷ ẩm (Specific Humidity / Mixing Ratio w, kg hơi nước / kg không khí khô)
#[inline]
pub fn humidity_ratio_kg_kg(temp_c: Real, rh_pct: Real, pressure_pa: Real) -> Real {
    let e_v = (rh_pct.clamp(0.0, 100.0) * 0.01 * saturation_vapor_pressure_pa(temp_c))
        .min(pressure_pa * 0.5);
    0.62198 * e_v / (pressure_pa - e_v).max(1000.0)
}

/// Mật độ không khí ẩm theo khí lý tưởng Dalton:
/// rho_moist = (P - e_v)/(R_d * T_K) + e_v/(R_v * T_K)
/// (Khí ẩm nhẹ hơn khí khô vì M_H2O = 18 < M_air = 29!)
#[inline]
pub fn moist_air_density(temp_c: Real, rh_pct: Real, pressure_pa: Real) -> Real {
    let t_k = (temp_c + 273.15).max(180.0);
    let e_v = (rh_pct.clamp(0.0, 100.0) * 0.01 * saturation_vapor_pressure_pa(temp_c))
        .min(pressure_pa * 0.5);
    let p_d = (pressure_pa - e_v).max(100.0);
    (p_d / (R_AIR_DRY * t_k) + e_v / (R_WATER_VAPOR * t_k)).clamp(0.2, 2.5)
}

/// Mật độ không khí khô theo phương trình trạng thái khí lý tưởng: rho(T) = P_atm / (R_air * T_K)
#[inline]
pub fn ideal_gas_air_density(temp_c: Real, pressure_pa: Real) -> Real {
    let t_k = (temp_c + 273.15).max(180.0);
    (pressure_pa / (R_AIR_DRY * t_k)).clamp(0.2, 2.5)
}

/// Bộ giải CFD lưới 3D Navier–Stokes không nén + Đối lưu nhiệt Boussinesq + LES Smagorinsky
/// + Chiếu áp suất Poisson Red-Black Gauss–Seidel SOR + Immersed Boundary Method cho tường & cửa sổ
/// chạy song song đa luồng bằng Rayon.
///
/// Phương trình PDE giải thực tế trên từng ô lưới:
///   du/dt + (u · ∇)u = -(1/rho_0) ∇p' + (nu_air + nu_LES) ∇²u + g * (T - T_out)/T_K * y_hat + f_vort + f_fans
///   dT/dt + (u · ∇)T = (alpha_air + alpha_LES) ∇²T + S_thermal
///   ∇ · u = 0   (chiếu áp suất Poisson bằng Red-Black SOR song song)
pub struct CfdGrid3D {
    pub enabled: bool,
    pub quality: CfdGridQuality,
    pub nx: usize,
    pub ny: usize,
    pub nz: usize,
    pub dx: Real,
    pub origin: Vector<Real>,
    pub vorticity_eps: Real,
    pub viscosity_nu: Real,

    // Trường vận tốc 3D hiện tại & đệm tạm
    pub vel: Vec<Vector<Real>>,
    vel_tmp: Vec<Vector<Real>>,
    // Phân kỳ (divergence) & trường áp suất (pressure) cho bước chiếu ∇.u = 0
    div: Vec<Real>,
    pressure: Vec<Real>,
    // Độ xoáy cục bộ ω = ∇ × u cho Vorticity Confinement
    vorticity: Vec<Vector<Real>>,
    vort_mag: Vec<Real>,

    // Mặt nạ vật rắn (Immersed Boundary): true = ô bị vật rắn chiếm chỗ (tường, vách, khối, drone, bóng)
    pub solid: Vec<bool>,
    solid_vel: Vec<Vector<Real>>,
    // Lực thể tích bơm từ cánh quạt / điều hòa / tên lửa (m/s^2)
    body_force: Vec<Vector<Real>>,
    // Trường nhiệt độ 3D (°C) & nguồn nhiệt (cả cố định nhiệt độ lẫn bơm công suất Watt thực!)
    pub temp_c: Vec<Real>,
    temp_tmp: Vec<Real>,
    temp_target_acc: Vec<Real>,
    temp_weight_acc: Vec<Real>,
    heat_rate_k_s: Vec<Real>,
    // Trường độ ẩm tương đối 3D (RH 0..100%) — ảnh hưởng trực tiếp tới mật độ rho(T, RH) & lực nổi ẩm!
    pub humidity_rh: Vec<Real>,
    humidity_tmp: Vec<Real>,
    rh_target_acc: Vec<Real>,
    rh_weight_acc: Vec<Real>,
    // Trường chất lượng không khí 3D (IAQ): nồng độ CO2 / khói (ppm) & Tuổi không khí (Age of Air, giây)
    pub co2_ppm: Vec<Real>,
    co2_tmp: Vec<Real>,
    co2_rate_ppm_s: Vec<Real>,
    co2_target_acc: Vec<Real>,
    co2_weight_acc: Vec<Real>,
    pub age_of_air_s: Vec<Real>,
    age_tmp: Vec<Real>,
    /// Nhiệt độ, độ ẩm & CO2 khí quyển bên ngoài (tham chiếu ngoài trời T_out, RH_out, CO2_out = 420 ppm)
    pub ambient_temp_c: Real,
    pub ambient_rh_pct: Real,
    pub ambient_co2_ppm: Real,
    /// Bước thời gian CFD gần nhất (dùng quy đổi chính xác thế áp suất phi -> ΔP [Pa])
    pub last_dt_cfd: Real,
    /// Sai số phân kỳ RMS |∇·u| sau chiếu áp suất (1/s) để kiểm chứng bảo toàn khối lượng trực tiếp
    pub last_divergence_rms: Real,
}

impl CfdGrid3D {
    /// Khởi tạo lưới CFD 3D phủ không gian thử nghiệm [-3.0..9.0, 0.0..6.0, -3.6..3.6]
    /// Mặc định mức `High`: 60 x 30 x 36 = 64.800 ô (dx = 0.20 m), đủ sắc nét cho cửa sổ, quạt & đối lưu nhiệt.
    pub fn new(enabled: bool) -> Self {
        Self::new_with_quality(enabled, CfdGridQuality::High)
    }

    pub fn new_with_quality(enabled: bool, quality: CfdGridQuality) -> Self {
        let (nx, ny, nz, dx) = quality.dims();
        let origin = vector![-3.0, 0.0, -3.6];
        let total = nx * ny * nz;

        Self {
            enabled,
            quality,
            nx,
            ny,
            nz,
            dx,
            origin,
            vorticity_eps: 1.6,
            viscosity_nu: 0.012,
            vel: vec![vector![0.0, 0.0, 0.0]; total],
            vel_tmp: vec![vector![0.0, 0.0, 0.0]; total],
            div: vec![0.0; total],
            pressure: vec![0.0; total],
            vorticity: vec![vector![0.0, 0.0, 0.0]; total],
            vort_mag: vec![0.0; total],
            solid: vec![false; total],
            solid_vel: vec![vector![0.0, 0.0, 0.0]; total],
            body_force: vec![vector![0.0, 0.0, 0.0]; total],
            temp_c: vec![26.0; total],
            temp_tmp: vec![26.0; total],
            temp_target_acc: vec![0.0; total],
            temp_weight_acc: vec![0.0; total],
            heat_rate_k_s: vec![0.0; total],
            humidity_rh: vec![55.0; total],
            humidity_tmp: vec![55.0; total],
            rh_target_acc: vec![0.0; total],
            rh_weight_acc: vec![0.0; total],
            co2_ppm: vec![420.0; total],
            co2_tmp: vec![420.0; total],
            co2_rate_ppm_s: vec![0.0; total],
            co2_target_acc: vec![0.0; total],
            co2_weight_acc: vec![0.0; total],
            age_of_air_s: vec![0.0; total],
            age_tmp: vec![0.0; total],
            ambient_temp_c: 26.0,
            ambient_rh_pct: 55.0,
            ambient_co2_ppm: 420.0,
            last_dt_cfd: 0.016,
            last_divergence_rms: 0.0,
        }
    }

    /// Tự động co giãn bước lưới `dx` & tâm `origin` để bao phủ trọn không gian phòng/xưởng lớn (vd xưởng 15m × 9.6m × 6.6m)
    /// mà vẫn giữ nguyên số ô `nx × ny × nz` (KHÔNG tăng tải CPU!)
    pub fn fit_to_room(&mut self, min_x: Real, max_x: Real, max_y: Real, min_z: Real, max_z: Real) {
        let (_, _, _, base_dx) = self.quality.dims();
        let req_lx = (max_x - min_x).max(3.0) + 3.2;
        let req_hy = max_y.max(3.0) + 1.4;
        let req_wz = (max_z - min_z).max(3.0) + 3.2;
        let dx_x = req_lx / self.nx as Real;
        let dx_y = req_hy / self.ny as Real;
        let dx_z = req_wz / self.nz as Real;
        let new_dx = base_dx.max(dx_x).max(dx_y).max(dx_z).clamp(0.15, 0.55);
        self.dx = new_dx;
        let cx = 0.5 * (min_x + max_x);
        let cz = 0.5 * (min_z + max_z);
        self.origin = vector![
            cx - 0.5 * self.nx as Real * new_dx,
            0.0,
            cz - 0.5 * self.nz as Real * new_dx
        ];
    }

    pub fn reset_default_bounds(&mut self) {
        let (_, _, _, base_dx) = self.quality.dims();
        self.dx = base_dx;
        self.origin = vector![-3.0, 0.0, -3.6];
    }

    /// Đổi mật độ lưới CFD (Standard / High / Ultra) theo yêu cầu người dùng mà vẫn giữ vùng miền [-3..9, 0..6, -3.6..3.6]
    pub fn set_quality(&mut self, quality: CfdGridQuality, env: &Environment, time: Real) {
        if self.quality == quality {
            return;
        }
        let enabled = self.enabled;
        *self = Self::new_with_quality(enabled, quality);
        self.seed_from_environment(env, time);
    }

    pub fn cell_count(&self) -> usize {
        self.nx * self.ny * self.nz
    }

    #[inline]
    pub fn idx(&self, ix: usize, iy: usize, iz: usize) -> usize {
        (ix * self.ny + iy) * self.nz + iz
    }

    #[inline]
    pub fn cell_center(&self, ix: usize, iy: usize, iz: usize) -> Vector<Real> {
        vector![
            self.origin.x + (ix as Real + 0.5) * self.dx,
            self.origin.y + (iy as Real + 0.5) * self.dx,
            self.origin.z + (iz as Real + 0.5) * self.dx
        ]
    }

    pub fn domain_min(&self) -> Vector<Real> {
        self.origin
    }

    pub fn domain_max(&self) -> Vector<Real> {
        vector![
            self.origin.x + self.nx as Real * self.dx,
            self.origin.y + self.ny as Real * self.dx,
            self.origin.z + self.nz as Real * self.dx
        ]
    }

    /// Khởi tạo trường vận tốc & nhiệt độ ngoài trời tại t = 0
    pub fn seed_from_environment(&mut self, env: &Environment, time: Real) {
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            *v = env.sample_wind_at(p, time);
        });
        self.pressure.fill(0.0);
        self.solid.fill(false);
        self.body_force.fill(vector![0.0, 0.0, 0.0]);
        self.ambient_temp_c = env.temperature_c;
        self.temp_c.fill(env.temperature_c);
        self.temp_tmp.fill(env.temperature_c);
        self.temp_target_acc.fill(0.0);
        self.temp_weight_acc.fill(0.0);
        self.heat_rate_k_s.fill(0.0);
        self.humidity_rh.fill(self.ambient_rh_pct);
        self.humidity_tmp.fill(self.ambient_rh_pct);
        self.rh_target_acc.fill(0.0);
        self.rh_weight_acc.fill(0.0);
        self.co2_ppm.fill(self.ambient_co2_ppm);
        self.co2_tmp.fill(self.ambient_co2_ppm);
        self.co2_rate_ppm_s.fill(0.0);
        self.co2_target_acc.fill(0.0);
        self.co2_weight_acc.fill(0.0);
        self.age_of_air_s.fill(0.0);
        self.age_tmp.fill(0.0);
    }

    /// Khởi tạo riêng khối khí BÊN TRONG PHÒNG (nhiệt độ & độ ẩm trong nhà, vận tốc tĩnh = 0)
    /// và khối khí NGOÀI TRỜI (`outdoor_temp_c`, `outdoor_rh_pct`, gió ngoài trời)!
    pub fn seed_room_indoor_outdoor(
        &mut self,
        room_min: Vector<Real>,
        room_max: Vector<Real>,
        indoor_temp_c: Real,
        outdoor_temp_c: Real,
        indoor_rh_pct: Real,
        outdoor_rh_pct: Real,
        env: &Environment,
        time: Real,
    ) {
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.ambient_temp_c = outdoor_temp_c;
        self.ambient_rh_pct = outdoor_rh_pct.clamp(5.0, 100.0);
        let in_rh = indoor_rh_pct.clamp(5.0, 100.0);
        let out_rh = self.ambient_rh_pct;
        self.vel
            .par_iter_mut()
            .zip(self.temp_c.par_iter_mut())
            .zip(self.humidity_rh.par_iter_mut())
            .enumerate()
            .for_each(|(flat, ((v, tc), rh))| {
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;
                let p = vector![
                    origin.x + (ix as Real + 0.5) * dx,
                    origin.y + (iy as Real + 0.5) * dx,
                    origin.z + (iz as Real + 0.5) * dx
                ];
                let inside = p.x >= room_min.x
                    && p.x <= room_max.x
                    && p.y >= room_min.y
                    && p.y <= room_max.y
                    && p.z >= room_min.z
                    && p.z <= room_max.z;
                if inside {
                    *v = vector![0.0, 0.0, 0.0];
                    *tc = indoor_temp_c;
                    *rh = in_rh;
                } else {
                    *v = env.sample_wind_at(p, time);
                    *tc = outdoor_temp_c;
                    *rh = out_rh;
                }
            });
        self.temp_tmp.copy_from_slice(&self.temp_c);
        self.humidity_tmp.copy_from_slice(&self.humidity_rh);
        let co2_out = self.ambient_co2_ppm.clamp(350.0, 600.0);
        self.co2_ppm.par_iter_mut().zip(self.age_of_air_s.par_iter_mut()).enumerate().for_each(|(flat, (c, age))| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            let inside = p.x >= room_min.x
                && p.x <= room_max.x
                && p.y >= room_min.y
                && p.y <= room_max.y
                && p.z >= room_min.z
                && p.z <= room_max.z;
            *c = if inside { (co2_out + 180.0).min(1200.0) } else { co2_out };
            *age = if inside { 15.0 } else { 0.0 };
        });
        self.co2_tmp.copy_from_slice(&self.co2_ppm);
        self.age_tmp.copy_from_slice(&self.age_of_air_s);
        self.pressure.fill(0.0);
        self.body_force.fill(vector![0.0, 0.0, 0.0]);
        self.temp_target_acc.fill(0.0);
        self.temp_weight_acc.fill(0.0);
        self.heat_rate_k_s.fill(0.0);
        self.rh_target_acc.fill(0.0);
        self.rh_weight_acc.fill(0.0);
        self.co2_rate_ppm_s.fill(0.0);
        self.co2_target_acc.fill(0.0);
        self.co2_weight_acc.fill(0.0);
    }

    /// Cập nhật ngay nhiệt độ khối khí bên trong phòng (khi người dùng kéo thanh Nhiệt độ trong nhà)
    pub fn set_region_temperature(
        &mut self,
        region_min: Vector<Real>,
        region_max: Vector<Real>,
        temp_c: Real,
    ) {
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.temp_c.par_iter_mut().enumerate().for_each(|(flat, tc)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            if p.x >= region_min.x
                && p.x <= region_max.x
                && p.y >= region_min.y
                && p.y <= region_max.y
                && p.z >= region_min.z
                && p.z <= region_max.z
            {
                *tc = temp_c;
            }
        });
    }

    /// Cập nhật ngay nhiệt độ khối khí NGOÀI TRỜI (tất cả các ô bên ngoài phòng)
    pub fn set_outside_region_temperature(
        &mut self,
        region_min: Vector<Real>,
        region_max: Vector<Real>,
        outdoor_temp_c: Real,
    ) {
        self.ambient_temp_c = outdoor_temp_c;
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.temp_c.par_iter_mut().enumerate().for_each(|(flat, tc)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            let inside = p.x >= region_min.x
                && p.x <= region_max.x
                && p.y >= region_min.y
                && p.y <= region_max.y
                && p.z >= region_min.z
                && p.z <= region_max.z;
            if !inside {
                *tc = outdoor_temp_c;
            }
        });
    }

    /// Cập nhật ngay độ ẩm tương đối trong nhà / ngoài trời
    pub fn set_region_humidity(
        &mut self,
        region_min: Vector<Real>,
        region_max: Vector<Real>,
        rh_pct: Real,
        inside_flag: bool,
    ) {
        let rh_clamped = rh_pct.clamp(5.0, 100.0);
        if !inside_flag {
            self.ambient_rh_pct = rh_clamped;
        }
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.humidity_rh.par_iter_mut().enumerate().for_each(|(flat, rh)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            let inside = p.x >= region_min.x
                && p.x <= region_max.x
                && p.y >= region_min.y
                && p.y <= region_max.y
                && p.z >= region_min.z
                && p.z <= region_max.z;
            if inside == inside_flag {
                *rh = rh_clamped;
            }
        });
    }

    /// Cập nhật ngay nồng độ CO2 ban đầu trong phòng (ppm)
    pub fn set_region_co2(
        &mut self,
        region_min: Vector<Real>,
        region_max: Vector<Real>,
        co2_ppm_val: Real,
        inside_flag: bool,
    ) {
        let clamped = co2_ppm_val.clamp(350.0, 5000.0);
        if !inside_flag {
            self.ambient_co2_ppm = clamped;
        }
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.co2_ppm.par_iter_mut().enumerate().for_each(|(flat, c)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            let inside = p.x >= region_min.x
                && p.x <= region_max.x
                && p.y >= region_min.y
                && p.y <= region_max.y
                && p.z >= region_min.z
                && p.z <= region_max.z;
            if inside == inside_flag {
                *c = clamped;
            }
        });
    }

    /// Xóa mặt nạ vật cản & lực bơm trước mỗi bước cập nhật CFD
    pub fn clear_obstacles_and_forces(&mut self) {
        self.solid.fill(false);
        self.solid_vel.fill(vector![0.0, 0.0, 0.0]);
        self.body_force.fill(vector![0.0, 0.0, 0.0]);
        self.temp_target_acc.fill(0.0);
        self.temp_weight_acc.fill(0.0);
        self.heat_rate_k_s.fill(0.0);
        self.rh_target_acc.fill(0.0);
        self.rh_weight_acc.fill(0.0);
        self.co2_rate_ppm_s.fill(0.0);
        self.co2_target_acc.fill(0.0);
        self.co2_weight_acc.fill(0.0);
    }

    /// Ghi nhận 1 khối hộp nội thất xoay tự do quanh trục Y (`yaw_rad`) vào lưới CFD (giường, tủ, bàn, vách)
    pub fn rasterize_oriented_box_obstacle(
        &mut self,
        center: Vector<Real>,
        half_extents: Vector<Real>,
        yaw_rad: Real,
    ) {
        if !self.enabled {
            return;
        }
        let c = yaw_rad.cos();
        let s = yaw_rad.sin();
        let bound_hx = half_extents.x * c.abs() + half_extents.z * s.abs() + self.dx * 0.25;
        let bound_hz = half_extents.x * s.abs() + half_extents.z * c.abs() + self.dx * 0.25;
        let bound_hy = half_extents.y + self.dx * 0.2;
        let min_p = center - vector![bound_hx, bound_hy, bound_hz];
        let max_p = center + vector![bound_hx, bound_hy, bound_hz];
        let inv_dx = 1.0 / self.dx;

        if max_p.x < self.origin.x
            || min_p.x > self.origin.x + self.nx as Real * self.dx
            || max_p.z < self.origin.z
            || min_p.z > self.origin.z + self.nz as Real * self.dx
            || min_p.y > self.origin.y + self.ny as Real * self.dx
        {
            return;
        }

        let ix0 = (((min_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((max_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((min_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((max_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((min_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((max_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        let pad = self.dx * 0.12;
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let p = self.cell_center(ix, iy, iz) - center;
                    let lx = p.x * c - p.z * s;
                    let lz = p.x * s + p.z * c;
                    if lx.abs() <= half_extents.x + pad
                        && p.y.abs() <= half_extents.y + pad
                        && lz.abs() <= half_extents.z + pad
                    {
                        let id = self.idx(ix, iy, iz);
                        self.solid[id] = true;
                        self.solid_vel[id] = vector![0.0, 0.0, 0.0];
                    }
                }
            }
        }
    }

    /// Ghi nhận 1 vật cản hình hộp (tường chắn, khối Sandbox, thân Tên lửa/Drone) vào lưới CFD
    pub fn rasterize_box_obstacle(
        &mut self,
        center: Vector<Real>,
        half_extents: Vector<Real>,
        vel: Vector<Real>,
    ) {
        if !self.enabled {
            return;
        }
        let pad = self.dx * 0.20;
        let min_p = center - half_extents - vector![pad, pad, pad];
        let max_p = center + half_extents + vector![pad, pad, pad];
        let inv_dx = 1.0 / self.dx;

        if max_p.x < self.origin.x
            || min_p.x > self.origin.x + self.nx as Real * self.dx
            || max_p.z < self.origin.z
            || min_p.z > self.origin.z + self.nz as Real * self.dx
            || min_p.y > self.origin.y + self.ny as Real * self.dx
        {
            return;
        }

        let ix0 = (((min_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((max_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((min_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((max_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((min_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((max_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    self.solid[id] = true;
                    self.solid_vel[id] = vel;
                }
            }
        }
    }

    /// Ghi nhận 1 tấm tường phòng CHÍNH XÁC KHÔNG PHÌNH MÉP CỬA SỔ:
    /// Chỉ đảm bảo bề dày tối thiểu `>= 0.55 * dx` dọc theo trục mỏng (pháp tuyến tường) để tường kín tuyệt đối,
    /// còn 2 trục song song mặt tường giữ ĐÚNG kích thước hình học để ô cửa sổ / cửa đi không bị lấp hụt!
    pub fn rasterize_room_wall_box(&mut self, center: Vector<Real>, half_extents: Vector<Real>) {
        if !self.enabled {
            return;
        }
        let min_thick = self.dx * 0.56;
        let mut h = half_extents;
        // Chỉ đảm bảo độ dày tối thiểu theo trục mỏng nhất (pháp tuyến tấm tường / trần)
        if h.x <= h.y && h.x <= h.z {
            h.x = h.x.max(min_thick);
        } else if h.z <= h.x && h.z <= h.y {
            h.z = h.z.max(min_thick);
        } else {
            h.y = h.y.max(min_thick);
        }

        let min_p = center - h;
        let max_p = center + h;
        let inv_dx = 1.0 / self.dx;

        if max_p.x < self.origin.x
            || min_p.x > self.origin.x + self.nx as Real * self.dx
            || max_p.z < self.origin.z
            || min_p.z > self.origin.z + self.nz as Real * self.dx
            || min_p.y > self.origin.y + self.ny as Real * self.dx
        {
            return;
        }

        let ix0 = (((min_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((max_p.x - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((min_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((max_p.y - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((min_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((max_p.z - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            let cx = self.origin.x + (ix as Real + 0.5) * self.dx;
            if cx < min_p.x || cx > max_p.x {
                continue;
            }
            for iy in iy0..=iy1 {
                let cy = self.origin.y + (iy as Real + 0.5) * self.dx;
                if cy < min_p.y || cy > max_p.y {
                    continue;
                }
                for iz in iz0..=iz1 {
                    let cz = self.origin.z + (iz as Real + 0.5) * self.dx;
                    if cz < min_p.z || cz > max_p.z {
                        continue;
                    }
                    let id = self.idx(ix, iy, iz);
                    self.solid[id] = true;
                    self.solid_vel[id] = vector![0.0, 0.0, 0.0];
                }
            }
        }
    }

    /// Ghi nhận 1 đoạn tường vẽ tay bất kỳ góc nào `(p0 -> p1)` từ độ cao `y_min..y_max` vào lưới CFD
    pub fn rasterize_wall_segment(
        &mut self,
        p0: Vector<Real>,
        p1: Vector<Real>,
        y_min: Real,
        y_max: Real,
        thickness: Real,
    ) {
        if !self.enabled {
            return;
        }
        let seg = vector![p1.x - p0.x, 0.0, p1.z - p0.z];
        let len2 = seg.norm_squared();
        if len2 < 1e-5 {
            return;
        }
        let half_t = (thickness * 0.5).max(self.dx * 0.56);
        let half_t2 = half_t * half_t;
        let inv_dx = 1.0 / self.dx;

        let min_x = p0.x.min(p1.x) - half_t;
        let max_x = p0.x.max(p1.x) + half_t;
        let min_z = p0.z.min(p1.z) - half_t;
        let max_z = p0.z.max(p1.z) + half_t;

        if max_x < self.origin.x
            || min_x > self.origin.x + self.nx as Real * self.dx
            || max_z < self.origin.z
            || min_z > self.origin.z + self.nz as Real * self.dx
        {
            return;
        }

        let ix0 = (((min_x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((max_x - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((y_min - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((y_max - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((min_z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((max_z - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iz in iz0..=iz1 {
                let cx = self.origin.x + (ix as Real + 0.5) * self.dx;
                let cz = self.origin.z + (iz as Real + 0.5) * self.dx;
                let rel = vector![cx - p0.x, 0.0, cz - p0.z];
                let t = (rel.dot(&seg) / len2).clamp(0.0, 1.0);
                let proj = vector![p0.x + seg.x * t, 0.0, p0.z + seg.z * t];
                let d2 = (cx - proj.x).powi(2) + (cz - proj.z).powi(2);
                if d2 <= half_t2 {
                    for iy in iy0..=iy1 {
                        let cy = self.origin.y + (iy as Real + 0.5) * self.dx;
                        if cy < y_min || cy > y_max {
                            continue;
                        }
                        let id = self.idx(ix, iy, iz);
                        self.solid[id] = true;
                        self.solid_vel[id] = vector![0.0, 0.0, 0.0];
                    }
                }
            }
        }
    }

    /// Ghi nhận 1 vật cản hình cầu (quả bóng, bánh xe) vào lưới CFD
    pub fn rasterize_sphere_obstacle(
        &mut self,
        center: Vector<Real>,
        radius: Real,
        vel: Vector<Real>,
    ) {
        if !self.enabled {
            return;
        }
        let r_eff = radius.max(self.dx * 0.65);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;

        let ix0 = (((center.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((center.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((center.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((center.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((center.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((center.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let c = self.cell_center(ix, iy, iz);
                    if (c - center).norm_squared() <= r2 {
                        let id = self.idx(ix, iy, iz);
                        self.solid[id] = true;
                        self.solid_vel[id] = vel;
                    }
                }
            }
        }
    }

    /// Bơm động lượng từ cánh quạt / điều hòa / luồng xả vào lưới khí thực tế (2 chiều!)
    /// `force_newton`: lực tác dụng LÊN KHÔNG KHÍ (ngược chiều lực đẩy)
    pub fn inject_momentum_force(
        &mut self,
        pos: Vector<Real>,
        force_newton: Vector<Real>,
        radius: Real,
        local_rho: Real,
    ) {
        if !self.enabled || local_rho <= 1e-4 || force_newton.norm_squared() < 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.05);
        let inv_dx = 1.0 / self.dx;
        let cell_vol = self.dx * self.dx * self.dx;
        let cell_air_mass = (local_rho * cell_vol).max(1e-4);

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        let mut weight_sum = 0.0_f32;
        let mut targets: Vec<(usize, Real)> = Vec::new();
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r_eff * r_eff {
                        let w = (1.0 - d2 / (r_eff * r_eff)).max(0.05);
                        weight_sum += w;
                        targets.push((id, w));
                    }
                }
            }
        }
        if weight_sum <= 1e-5 {
            return;
        }
        let max_acc = 220.0_f32;
        for (id, w) in targets {
            let acc = (force_newton * (w / weight_sum)) / cell_air_mass;
            let mag = acc.norm();
            let clamped = if mag > max_acc {
                acc * (max_acc / mag)
            } else {
                acc
            };
            self.body_force[id] += clamped;
        }
    }

    /// Bơm nguồn khí lạnh / khí ấm (từ dàn lạnh Điều hòa 1 chiều hoặc 2 chiều) vào trường nhiệt độ 3D
    pub fn inject_temperature_source(
        &mut self,
        pos: Vector<Real>,
        target_temp_c: Real,
        strength: Real,
        radius: Real,
    ) {
        if !self.enabled || strength <= 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.05);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r2 {
                        let w = (1.0 - d2 / r2).max(0.05) * strength;
                        self.temp_target_acc[id] += target_temp_c * w;
                        self.temp_weight_acc[id] += w;
                    }
                }
            }
        }
    }

    /// Bơm mục tiêu độ ẩm (ví dụ dàn lạnh điều hòa tách ẩm xuống ~42-48% RH khi ngưng tụ dưới điểm sương)
    pub fn inject_humidity_target(
        &mut self,
        pos: Vector<Real>,
        target_rh_pct: Real,
        strength: Real,
        radius: Real,
    ) {
        if !self.enabled || strength <= 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.05);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;
        let tgt = target_rh_pct.clamp(10.0, 99.0);

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r2 {
                        let w = (1.0 - d2 / r2).max(0.05) * strength;
                        self.rh_target_acc[id] += tgt * w;
                        self.rh_weight_acc[id] += w;
                    }
                }
            }
        }
    }

    /// Bơm công suất nhiệt thực tế (Watt) từ nguồn nhiệt (bếp / máy sưởi / người / cửa nắng):
    /// dT/dt = Q_watts / (rho * c_p * V_cell) [K/s] — chuẩn bảo toàn năng lượng nhiệt!
    pub fn inject_heat_power_watts(
        &mut self,
        pos: Vector<Real>,
        power_watts: Real,
        radius: Real,
        local_rho: Real,
    ) {
        if !self.enabled || local_rho <= 1e-4 || power_watts.abs() < 1.0 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.15);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;
        let cell_vol = self.dx * self.dx * self.dx;
        let cell_heat_cap = (local_rho * CP_AIR_J_KG_K * cell_vol).max(1.0);

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        let mut w_sum = 0.0_f32;
        let mut cells: Vec<(usize, Real)> = Vec::new();
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r2 {
                        let w = (1.0 - d2 / r2).max(0.05);
                        w_sum += w;
                        cells.push((id, w));
                    }
                }
            }
        }
        if w_sum <= 1e-5 {
            return;
        }
        for (id, w) in cells {
            let q_cell = power_watts * (w / w_sum);
            self.heat_rate_k_s[id] += (q_cell / cell_heat_cap).clamp(-25.0, 25.0);
        }
    }

    /// Bơm nguồn phát thải CO2 / khói thực tế (lít/phút -> quy đổi chính xác thành ppm/s theo thể tích ô dx^3!)
    /// Ví dụ: 1 người ngồi thở ~0.30 L/phút CO2; bếp nấu / khói mạnh ~1.2–3.0 L/phút.
    pub fn inject_co2_emission_lpm(&mut self, pos: Vector<Real>, emission_lpm: Real, radius: Real) {
        if !self.enabled || emission_lpm.abs() < 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.15);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;
        let cell_vol_liters = (self.dx * self.dx * self.dx * 1000.0).max(0.5);
        // 1 L/phút = (1/60) L/s -> chia cho thể tích ô (L) * 1e6 = ppm/s
        let total_ppm_s = (emission_lpm / 60.0) * 1.0e6 / cell_vol_liters;

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        let mut w_sum = 0.0_f32;
        let mut cells: Vec<(usize, Real)> = Vec::new();
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r2 {
                        let w = (1.0 - d2 / r2).max(0.05);
                        w_sum += w;
                        cells.push((id, w));
                    }
                }
            }
        }
        if w_sum <= 1e-5 {
            return;
        }
        for (id, w) in cells {
            self.co2_rate_ppm_s[id] += (total_ppm_s * (w / w_sum)).clamp(-800.0, 800.0);
        }
    }

    /// Bộ lọc / máy hút mùi kéo nồng độ CO2/khói về mức khí tươi `target_ppm`
    pub fn inject_co2_sink_target(
        &mut self,
        pos: Vector<Real>,
        target_ppm: Real,
        strength: Real,
        radius: Real,
    ) {
        if !self.enabled || strength <= 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 1.15);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;
        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r2 {
                        let w = (1.0 - d2 / r2) * strength;
                        self.co2_target_acc[id] += target_ppm * w;
                        self.co2_weight_acc[id] += w;
                    }
                }
            }
        }
    }

    /// Nội suy tam tuyến tính nồng độ CO2 / khói (ppm) không xuyên tường rắn
    pub fn sample_co2_trilinear(&self, pos: Vector<Real>) -> Real {
        self.sample_scalar_trilinear(&self.co2_ppm, pos, self.ambient_co2_ppm)
    }

    /// Nội suy tam tuyến tính Tuổi không khí (Age of Air, giây) không xuyên tường rắn
    pub fn sample_age_of_air_trilinear(&self, pos: Vector<Real>) -> Real {
        self.sample_scalar_trilinear(&self.age_of_air_s, pos, 0.0)
    }

    fn sample_scalar_trilinear(&self, field: &[Real], pos: Vector<Real>, fallback: Real) -> Real {
        if !self.enabled {
            return fallback;
        }
        let fx = (pos.x - self.origin.x) / self.dx - 0.5;
        let fy = (pos.y - self.origin.y) / self.dx - 0.5;
        let fz = (pos.z - self.origin.z) / self.dx - 0.5;
        if fx < 0.0
            || fy < -0.5
            || fz < 0.0
            || fx > (self.nx as Real - 1.0)
            || fy > (self.ny as Real - 1.0)
            || fz > (self.nz as Real - 1.0)
        {
            return fallback;
        }
        let fx = fx.clamp(0.0, self.nx as Real - 1.001);
        let fy = fy.clamp(0.0, self.ny as Real - 1.001);
        let fz = fz.clamp(0.0, self.nz as Real - 1.001);
        let x0 = fx.floor() as usize;
        let y0 = fy.floor() as usize;
        let z0 = fz.floor() as usize;
        let x1 = (x0 + 1).min(self.nx - 1);
        let y1 = (y0 + 1).min(self.ny - 1);
        let z1 = (z0 + 1).min(self.nz - 1);
        let tx = fx - x0 as Real;
        let ty = fy - y0 as Real;
        let tz = fz - z0 as Real;

        let corners = [
            (x0, y0, z0, (1.0 - tx) * (1.0 - ty) * (1.0 - tz)),
            (x1, y0, z0, tx * (1.0 - ty) * (1.0 - tz)),
            (x0, y1, z0, (1.0 - tx) * ty * (1.0 - tz)),
            (x1, y1, z0, tx * ty * (1.0 - tz)),
            (x0, y0, z1, (1.0 - tx) * (1.0 - ty) * tz),
            (x1, y0, z1, tx * (1.0 - ty) * tz),
            (x0, y1, z1, (1.0 - tx) * ty * tz),
            (x1, y1, z1, tx * ty * tz),
        ];
        let mut s = 0.0_f32;
        let mut ws = 0.0_f32;
        for (a, b, c, w) in corners {
            let id = (a * self.ny + b) * self.nz + c;
            if !self.solid[id] {
                s += field[id] * w;
                ws += w;
            }
        }
        if ws > 1e-5 { s / ws } else { fallback }
    }

    /// Nội suy tam tuyến tính độ ẩm tương đối RH (%) có bảo vệ không xuyên tường rắn
    pub fn sample_humidity_trilinear(&self, pos: Vector<Real>) -> Real {
        if !self.enabled {
            return self.ambient_rh_pct;
        }
        let fx = (pos.x - self.origin.x) / self.dx - 0.5;
        let fy = (pos.y - self.origin.y) / self.dx - 0.5;
        let fz = (pos.z - self.origin.z) / self.dx - 0.5;
        if fx < 0.0
            || fy < -0.5
            || fz < 0.0
            || fx > (self.nx as Real - 1.0)
            || fy > (self.ny as Real - 1.0)
            || fz > (self.nz as Real - 1.0)
        {
            return self.ambient_rh_pct;
        }
        let fx = fx.clamp(0.0, self.nx as Real - 1.001);
        let fy = fy.clamp(0.0, self.ny as Real - 1.001);
        let fz = fz.clamp(0.0, self.nz as Real - 1.001);
        let x0 = fx.floor() as usize;
        let y0 = fy.floor() as usize;
        let z0 = fz.floor() as usize;
        let x1 = (x0 + 1).min(self.nx - 1);
        let y1 = (y0 + 1).min(self.ny - 1);
        let z1 = (z0 + 1).min(self.nz - 1);
        let tx = fx - x0 as Real;
        let ty = fy - y0 as Real;
        let tz = fz - z0 as Real;

        let corners = [
            (x0, y0, z0, (1.0 - tx) * (1.0 - ty) * (1.0 - tz)),
            (x1, y0, z0, tx * (1.0 - ty) * (1.0 - tz)),
            (x0, y1, z0, (1.0 - tx) * ty * (1.0 - tz)),
            (x1, y1, z0, tx * ty * (1.0 - tz)),
            (x0, y0, z1, (1.0 - tx) * (1.0 - ty) * tz),
            (x1, y0, z1, tx * (1.0 - ty) * tz),
            (x0, y1, z1, (1.0 - tx) * ty * tz),
            (x1, y1, z1, tx * ty * tz),
        ];
        let mut s = 0.0_f32;
        let mut ws = 0.0_f32;
        for (a, b, c, w) in corners {
            let id = (a * self.ny + b) * self.nz + c;
            if !self.solid[id] {
                s += self.humidity_rh[id] * w;
                ws += w;
            }
        }
        if ws > 1e-5 {
            s / ws
        } else {
            self.ambient_rh_pct
        }
    }

    /// Kiểm tra ô tại tọa độ `pos` có phải tường rắn không
    #[inline]
    pub fn is_solid_at(&self, pos: Vector<Real>) -> bool {
        if !self.enabled {
            return false;
        }
        let fx = ((pos.x - self.origin.x) / self.dx).floor() as isize;
        let fy = ((pos.y - self.origin.y) / self.dx).floor() as isize;
        let fz = ((pos.z - self.origin.z) / self.dx).floor() as isize;
        if fx < 0
            || fy < 0
            || fz < 0
            || fx >= self.nx as isize
            || fy >= self.ny as isize
            || fz >= self.nz as isize
        {
            return false;
        }
        self.solid[self.idx(fx as usize, fy as usize, fz as usize)]
    }

    /// Nội suy tam tuyến tính nhiệt độ không khí (°C) có bảo vệ không xuyên tường rắn!
    pub fn sample_temperature_trilinear(&self, pos: Vector<Real>) -> Real {
        if !self.enabled {
            return self.ambient_temp_c;
        }
        let fx = (pos.x - self.origin.x) / self.dx - 0.5;
        let fy = (pos.y - self.origin.y) / self.dx - 0.5;
        let fz = (pos.z - self.origin.z) / self.dx - 0.5;
        if fx < 0.0
            || fy < -0.5
            || fz < 0.0
            || fx > (self.nx as Real - 1.0)
            || fy > (self.ny as Real - 1.0)
            || fz > (self.nz as Real - 1.0)
        {
            return self.ambient_temp_c;
        }
        let fx = fx.clamp(0.0, self.nx as Real - 1.001);
        let fy = fy.clamp(0.0, self.ny as Real - 1.001);
        let fz = fz.clamp(0.0, self.nz as Real - 1.001);

        let x0 = fx.floor() as usize;
        let y0 = fy.floor() as usize;
        let z0 = fz.floor() as usize;
        let x1 = (x0 + 1).min(self.nx - 1);
        let y1 = (y0 + 1).min(self.ny - 1);
        let z1 = (z0 + 1).min(self.nz - 1);
        let tx = fx - x0 as Real;
        let ty = fy - y0 as Real;
        let tz = fz - z0 as Real;

        // Lấy trọng số chỉ từ các ô khí (không nội suy xuyên tường rắn!)
        let corners = [
            (x0, y0, z0, (1.0 - tx) * (1.0 - ty) * (1.0 - tz)),
            (x1, y0, z0, tx * (1.0 - ty) * (1.0 - tz)),
            (x0, y1, z0, (1.0 - tx) * ty * (1.0 - tz)),
            (x1, y1, z0, tx * ty * (1.0 - tz)),
            (x0, y0, z1, (1.0 - tx) * (1.0 - ty) * tz),
            (x1, y0, z1, tx * (1.0 - ty) * tz),
            (x0, y1, z1, (1.0 - tx) * ty * tz),
            (x1, y1, z1, tx * ty * tz),
        ];
        let mut t_sum = 0.0_f32;
        let mut w_sum = 0.0_f32;
        for (a, b, c, w) in corners {
            let id = (a * self.ny + b) * self.nz + c;
            if !self.solid[id] {
                t_sum += self.temp_c[id] * w;
                w_sum += w;
            }
        }
        if w_sum > 1e-5 {
            t_sum / w_sum
        } else {
            self.ambient_temp_c
        }
    }

    /// Nội suy áp suất dư động lực học + thủy tĩnh ΔP (Pa) từ trường Poisson áp suất Navier–Stokes
    /// ΔP = rho_ref * phi / dt_cfd (chính xác đơn vị Pascal so với khí quyển ngoài trời p = 0)
    pub fn sample_gauge_pressure_pa(&self, pos: Vector<Real>, local_rho: Real) -> Real {
        if !self.enabled || local_rho <= 1e-4 {
            return 0.0;
        }
        let fx = ((pos.x - self.origin.x) / self.dx).floor() as isize;
        let fy = ((pos.y - self.origin.y) / self.dx).floor() as isize;
        let fz = ((pos.z - self.origin.z) / self.dx).floor() as isize;
        if fx < 0
            || fy < 0
            || fz < 0
            || fx >= self.nx as isize
            || fy >= self.ny as isize
            || fz >= self.nz as isize
        {
            return 0.0;
        }
        let id = self.idx(fx as usize, fy as usize, fz as usize);
        let p_raw = self.pressure[id];
        let dt_eff = self.last_dt_cfd.max(0.004);
        (local_rho * p_raw / dt_eff).clamp(-2500.0, 2500.0)
    }

    /// Nội suy tam tuyến tính (trilinear) vận tốc không khí thực tế tại điểm `pos` bất kỳ
    pub fn sample_velocity_trilinear(&self, pos: Vector<Real>) -> Option<Vector<Real>> {
        if !self.enabled {
            return None;
        }
        let fx = (pos.x - self.origin.x) / self.dx - 0.5;
        let fy = (pos.y - self.origin.y) / self.dx - 0.5;
        let fz = (pos.z - self.origin.z) / self.dx - 0.5;

        if fx < 0.0
            || fy < -0.5
            || fz < 0.0
            || fx > (self.nx as Real - 1.0)
            || fy > (self.ny as Real - 1.0)
            || fz > (self.nz as Real - 1.0)
        {
            return None;
        }

        let fx = fx.clamp(0.0, self.nx as Real - 1.001);
        let fy = fy.clamp(0.0, self.ny as Real - 1.001);
        let fz = fz.clamp(0.0, self.nz as Real - 1.001);

        let x0 = fx.floor() as usize;
        let y0 = fy.floor() as usize;
        let z0 = fz.floor() as usize;
        let x1 = (x0 + 1).min(self.nx - 1);
        let y1 = (y0 + 1).min(self.ny - 1);
        let z1 = (z0 + 1).min(self.nz - 1);

        let tx = fx - x0 as Real;
        let ty = fy - y0 as Real;
        let tz = fz - z0 as Real;

        let c000 = self.vel[self.idx(x0, y0, z0)];
        let c100 = self.vel[self.idx(x1, y0, z0)];
        let c010 = self.vel[self.idx(x0, y1, z0)];
        let c110 = self.vel[self.idx(x1, y1, z0)];
        let c001 = self.vel[self.idx(x0, y0, z1)];
        let c101 = self.vel[self.idx(x1, y0, z1)];
        let c011 = self.vel[self.idx(x0, y1, z1)];
        let c111 = self.vel[self.idx(x1, y1, z1)];

        let c00 = c000 * (1.0 - tx) + c100 * tx;
        let c10 = c010 * (1.0 - tx) + c110 * tx;
        let c01 = c001 * (1.0 - tx) + c101 * tx;
        let c11 = c011 * (1.0 - tx) + c111 * tx;

        let c0 = c00 * (1.0 - ty) + c10 * ty;
        let c1 = c01 * (1.0 - ty) + c11 * ty;
        Some(c0 * (1.0 - tz) + c1 * tz)
    }

    /// Nội suy độ xoáy thực tế |∇ × u| (1/s) tại điểm `pos` từ lưới Navier–Stokes
    pub fn sample_vorticity_mag(&self, pos: Vector<Real>) -> Real {
        if !self.enabled {
            return 0.0;
        }
        let fx = ((pos.x - self.origin.x) / self.dx).floor() as isize;
        let fy = ((pos.y - self.origin.y) / self.dx).floor() as isize;
        let fz = ((pos.z - self.origin.z) / self.dx).floor() as isize;
        if fx < 0
            || fy < 0
            || fz < 0
            || fx >= self.nx as isize
            || fy >= self.ny as isize
            || fz >= self.nz as isize
        {
            return 0.0;
        }
        self.vort_mag[self.idx(fx as usize, fy as usize, fz as usize)]
    }

    /// Giải 1 bước phương trình Navier–Stokes 3D + Đối lưu Boussinesq + LES Smagorinsky song song trên Rayon:
    ///   (1) Bơm động lượng quạt/điều hòa + Lực đẩy nổi nhiệt chính xác theo khí lý tưởng g*(T - T_out)/T_K
    ///   (2) Vorticity Confinement (giữ xoáy Kármán & xoáy cánh quạt sắc nét)
    ///   (3) Truyền dòng RK2 (Midpoint) Semi-Lagrangian có bảo vệ không xuyên tường + Độ nhớt rối LES Smagorinsky
    ///   (4) Truyền dòng & khuếch tán trường nhiệt độ 3D RK2 có biên tường đoạn nhiệt Neumann
    ///   (5) Điều kiện biên mở ngoài trời thực tế (Inflow chỉ ở mặt đón gió; mặt khuất gió & lúc lặng gió là biên mở tự do!)
    ///   (6) Chiếu áp suất ∇·u = 0 bằng Red-Black Gauss–Seidel SOR song song (hội tụ nhanh gấp ~12 lần Jacobi!)
    pub fn step(&mut self, dt: Real, time: Real, env: &Environment) {
        if !self.enabled {
            return;
        }
        if env.air_density <= 0.0 {
            self.vel.fill(vector![0.0, 0.0, 0.0]);
            self.vort_mag.fill(0.0);
            self.pressure.fill(0.0);
            self.last_divergence_rms = 0.0;
            return;
        }

        self.last_dt_cfd = dt.max(1e-4);
        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let inv_dx = 1.0 / dx;
        let inv_2dx = 0.5 / dx;
        let origin = self.origin;

        // 1. Nguồn nhiệt điều hòa + Công suất nguồn nóng (W) + Độ ẩm RH + Lực đẩy nổi khí ẩm chính xác!
        {
            self.ambient_temp_c = env.temperature_c;
            let t_out_c = env.temperature_c;
            let rh_out = self.ambient_rh_pct;
            let rho_out = moist_air_density(t_out_c, rh_out, P_ATM_STANDARD_PA);
            let g_mag = (-env.effective_gravity().y).max(0.0);

            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let forces = &self.body_force;
            let t_acc = &self.temp_target_acc;
            let t_w = &self.temp_weight_acc;
            let q_rate = &self.heat_rate_k_s;
            let rh_acc = &self.rh_target_acc;
            let rh_w = &self.rh_weight_acc;
            let co2_rate = &self.co2_rate_ppm_s;
            let co2_acc = &self.co2_target_acc;
            let co2_w = &self.co2_weight_acc;

            self.temp_c
                .par_iter_mut()
                .zip(self.humidity_rh.par_iter_mut())
                .zip(self.co2_ppm.par_iter_mut())
                .enumerate()
                .for_each(|(id, ((tc, rh), co2))| {
                    if !solid[id] {
                        if t_w[id] > 1e-4 {
                            let target = t_acc[id] / t_w[id];
                            let alpha = (t_w[id] * dt * 8.0).clamp(0.0, 0.85);
                            *tc += (target - *tc) * alpha;
                        }
                        if q_rate[id].abs() > 1e-5 {
                            *tc = (*tc + q_rate[id] * dt).clamp(-20.0, 85.0);
                        }
                        if rh_w[id] > 1e-4 {
                            let target_rh = rh_acc[id] / rh_w[id];
                            let alpha = (rh_w[id] * dt * 6.0).clamp(0.0, 0.80);
                            *rh = (*rh + (target_rh - *rh) * alpha).clamp(5.0, 100.0);
                        }
                        if co2_rate[id].abs() > 1e-4 {
                            *co2 = (*co2 + co2_rate[id] * dt).clamp(350.0, 5000.0);
                        }
                        if co2_w[id] > 1e-4 {
                            let target_c = co2_acc[id] / co2_w[id];
                            let alpha = (co2_w[id] * dt * 6.0).clamp(0.0, 0.82);
                            *co2 = (*co2 + (target_c - *co2) * alpha).clamp(350.0, 5000.0);
                        }
                    }
                });

            let temp = &self.temp_c;
            let hum = &self.humidity_rh;
            self.vel.par_iter_mut().enumerate().for_each(|(id, v)| {
                if solid[id] {
                    *v = solid_vel[id];
                } else {
                    // Lực đẩy nổi khí ẩm chính xác theo định luật Dalton:
                    // a_y = g * (rho_out(T_out, RH_out) - rho(T, RH)) / rho_out
                    let rho_local = moist_air_density(temp[id], hum[id], P_ATM_STANDARD_PA);
                    let buoy_ay = (g_mag * (rho_out - rho_local) / rho_out.max(0.2)).clamp(-5.0, 5.0);
                    *v += (forces[id] + vector![0.0, buoy_ay, 0.0]) * dt;
                }
            });
        }

        // 2. Tính trường độ xoáy ω = ∇ × u & áp dụng Vorticity Confinement
        {
            let vel = &self.vel;
            let solid = &self.solid;
            self.vorticity
                .par_iter_mut()
                .zip(self.vort_mag.par_iter_mut())
                .enumerate()
                .for_each(|(flat, (w_out, mag_out))| {
                    let iz = flat % nz;
                    let rem = flat / nz;
                    let iy = rem % ny;
                    let ix = rem / ny;

                    if ix == 0
                        || ix == nx - 1
                        || iy == 0
                        || iy == ny - 1
                        || iz == 0
                        || iz == nz - 1
                        || solid[flat]
                    {
                        *w_out = vector![0.0, 0.0, 0.0];
                        *mag_out = 0.0;
                        return;
                    }

                    let vxp = vel[((ix + 1) * ny + iy) * nz + iz];
                    let vxm = vel[((ix - 1) * ny + iy) * nz + iz];
                    let vyp = vel[(ix * ny + (iy + 1)) * nz + iz];
                    let vym = vel[(ix * ny + (iy - 1)) * nz + iz];
                    let vzp = vel[(ix * ny + iy) * nz + (iz + 1)];
                    let vzm = vel[(ix * ny + iy) * nz + (iz - 1)];

                    let wx = (vyp.z - vym.z - (vzp.y - vzm.y)) * inv_2dx;
                    let wy = (vzp.x - vzm.x - (vxp.z - vxm.z)) * inv_2dx;
                    let wz = (vxp.y - vxm.y - (vyp.x - vym.x)) * inv_2dx;
                    let w = vector![wx, wy, wz];
                    *w_out = w;
                    *mag_out = w.norm();
                });

            let vort = &self.vorticity;
            let vmag = &self.vort_mag;
            let eps = self.vorticity_eps;
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;
                if ix <= 1
                    || ix >= nx - 2
                    || iy <= 1
                    || iy >= ny - 2
                    || iz <= 1
                    || iz >= nz - 2
                    || solid[flat]
                {
                    return;
                }
                // Không đẩy Vorticity Confinement sát ô tường rắn để tránh rung biên tường
                if solid[((ix + 1) * ny + iy) * nz + iz]
                    || solid[((ix - 1) * ny + iy) * nz + iz]
                    || solid[(ix * ny + (iy + 1)) * nz + iz]
                    || solid[(ix * ny + (iy - 1)) * nz + iz]
                    || solid[(ix * ny + iy) * nz + (iz + 1)]
                    || solid[(ix * ny + iy) * nz + (iz - 1)]
                {
                    return;
                }
                let gx = (vmag[((ix + 1) * ny + iy) * nz + iz]
                    - vmag[((ix - 1) * ny + iy) * nz + iz])
                    * inv_2dx;
                let gy = (vmag[(ix * ny + (iy + 1)) * nz + iz]
                    - vmag[(ix * ny + (iy - 1)) * nz + iz])
                    * inv_2dx;
                let gz = (vmag[(ix * ny + iy) * nz + (iz + 1)]
                    - vmag[(ix * ny + iy) * nz + (iz - 1)])
                    * inv_2dx;
                let g = vector![gx, gy, gz];
                let gn = g.norm();
                if gn > 1e-5 {
                    let n_hat = g / gn;
                    let f_conf = n_hat.cross(&vort[flat]) * (eps * dx);
                    let f_mag = f_conf.norm();
                    let clamped = if f_mag > 28.0 {
                        f_conf * (28.0 / f_mag)
                    } else {
                        f_conf
                    };
                    *v += clamped * dt;
                }
            });
        }

        // 3. Truyền dòng RK2 (Midpoint) Semi-Lagrangian bảo vệ không xuyên tường + Độ nhớt rối LES Smagorinsky
        {
            let vel_src = &self.vel;
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let nu_base = self.viscosity_nu;
            let cs_delta2 = (0.14 * dx).powi(2);

            let sample_vel_safe = |px: Real, py: Real, pz: Real, fallback: Vector<Real>| -> Vector<Real> {
                let fx = (px - 0.5).clamp(0.0, nx as Real - 1.001);
                let fy = (py - 0.5).clamp(0.0, ny as Real - 1.001);
                let fz = (pz - 0.5).clamp(0.0, nz as Real - 1.001);

                let x0 = fx.floor() as usize;
                let y0 = fy.floor() as usize;
                let z0 = fz.floor() as usize;
                let x1 = (x0 + 1).min(nx - 1);
                let y1 = (y0 + 1).min(ny - 1);
                let z1 = (z0 + 1).min(nz - 1);

                let tx = fx - x0 as Real;
                let ty = fy - y0 as Real;
                let tz = fz - z0 as Real;

                let s = |a: usize, b: usize, c: usize| -> Vector<Real> {
                    let id = (a * ny + b) * nz + c;
                    if solid[id] { solid_vel[id] } else { vel_src[id] }
                };
                // Nếu tâm điểm truy ngược đâm vào tường rắn thì dừng tại ô hiện tại (chống xuyên tường mỏng!)
                let cx = (px.floor() as isize).clamp(0, (nx - 1) as isize) as usize;
                let cy = (py.floor() as isize).clamp(0, (ny - 1) as isize) as usize;
                let cz = (pz.floor() as isize).clamp(0, (nz - 1) as isize) as usize;
                if solid[(cx * ny + cy) * nz + cz] {
                    return fallback * 0.5;
                }

                let c00 = s(x0, y0, z0) * (1.0 - tx) + s(x1, y0, z0) * tx;
                let c10 = s(x0, y1, z0) * (1.0 - tx) + s(x1, y1, z0) * tx;
                let c01 = s(x0, y0, z1) * (1.0 - tx) + s(x1, y0, z1) * tx;
                let c11 = s(x0, y1, z1) * (1.0 - tx) + s(x1, y1, z1) * tx;
                let c0 = c00 * (1.0 - ty) + c10 * ty;
                let c1 = c01 * (1.0 - ty) + c11 * ty;
                c0 * (1.0 - tz) + c1 * tz
            };

            self.vel_tmp
                .par_iter_mut()
                .enumerate()
                .for_each(|(flat, v_out)| {
                    if solid[flat] {
                        *v_out = solid_vel[flat];
                        return;
                    }
                    let iz = flat % nz;
                    let rem = flat / nz;
                    let iy = rem % ny;
                    let ix = rem / ny;

                    let cur_v = vel_src[flat];
                    // Bước 1 RK2: truy ngược nửa bước (dt / 2)
                    let mx = (ix as Real + 0.5) - cur_v.x * (0.5 * dt) * inv_dx;
                    let my = (iy as Real + 0.5) - cur_v.y * (0.5 * dt) * inv_dx;
                    let mz = (iz as Real + 0.5) - cur_v.z * (0.5 * dt) * inv_dx;
                    let v_mid = sample_vel_safe(mx, my, mz, cur_v);

                    // Bước 2 RK2: truy ngược toàn bước bằng vận tốc trung điểm v_mid
                    let px = (ix as Real + 0.5) - v_mid.x * dt * inv_dx;
                    let py = (iy as Real + 0.5) - v_mid.y * dt * inv_dx;
                    let pz = (iz as Real + 0.5) - v_mid.z * dt * inv_dx;
                    let mut adv = sample_vel_safe(px, py, pz, cur_v);

                    // Độ nhớt phân tử + độ nhớt rối dưới lưới LES Smagorinsky: nu_t = (Cs * dx)^2 * |S|
                    if ix > 0 && ix < nx - 1 && iy > 0 && iy < ny - 1 && iz > 0 && iz < nz - 1 {
                        let sv = |a: usize, b: usize, c: usize| -> Vector<Real> {
                            let id = (a * ny + b) * nz + c;
                            if solid[id] { solid_vel[id] } else { vel_src[id] }
                        };
                        let vxp = sv(ix + 1, iy, iz);
                        let vxm = sv(ix - 1, iy, iz);
                        let vyp = sv(ix, iy + 1, iz);
                        let vym = sv(ix, iy - 1, iz);
                        let vzp = sv(ix, iy, iz + 1);
                        let vzm = sv(ix, iy, iz - 1);

                        let sxx = (vxp.x - vxm.x) * inv_2dx;
                        let syy = (vyp.y - vym.y) * inv_2dx;
                        let szz = (vzp.z - vzm.z) * inv_2dx;
                        let sxy = 0.5 * ((vyp.x - vym.x) + (vxp.y - vxm.y)) * inv_2dx;
                        let sxz = 0.5 * ((vzp.x - vzm.x) + (vxp.z - vxm.z)) * inv_2dx;
                        let syz = 0.5 * ((vzp.y - vzm.y) + (vyp.z - vym.z)) * inv_2dx;
                        let strain_mag = (2.0
                            * (sxx * sxx
                                + syy * syy
                                + szz * szz
                                + 2.0 * (sxy * sxy + sxz * sxz + syz * syz)))
                            .sqrt();
                        let nu_eff = nu_base + cs_delta2 * strain_mag;

                        let lap = vxp + vxm + vyp + vym + vzp + vzm - cur_v * 6.0;
                        adv += lap * (nu_eff * dt * inv_dx * inv_dx).min(0.14);
                    }

                    let sp = adv.norm();
                    if sp > 45.0 {
                        adv *= 45.0 / sp;
                    }
                    *v_out = adv;
                });
            std::mem::swap(&mut self.vel, &mut self.vel_tmp);
        }

        // 3b. Gộp 1 lượt truyền dòng & khuếch tán song song (Fused 4-Scalar Pass: T, RH, CO2, Age of Air)
        //     Tính điểm truy ngược & 8 trọng số tam tuyến tính DUY NHẤT 1 lần/ô -> tăng tốc gấp ~3 lần!
        {
            let vel_src = &self.vel;
            let temp_src = &self.temp_c;
            let rh_src = &self.humidity_rh;
            let co2_src = &self.co2_ppm;
            let age_src = &self.age_of_air_s;
            let solid = &self.solid;
            let t_out_c = env.temperature_c;
            let rh_out = self.ambient_rh_pct;
            let co2_out = self.ambient_co2_ppm;
            let alpha_t = (0.015 * dt * inv_dx * inv_dx).min(0.10);
            let alpha_s = (0.018 * dt * inv_dx * inv_dx).min(0.10);

            self.temp_tmp
                .par_iter_mut()
                .zip(self.humidity_tmp.par_iter_mut())
                .zip(self.co2_tmp.par_iter_mut().zip(self.age_tmp.par_iter_mut()))
                .enumerate()
                .for_each(|(flat, ((t_out, r_out), (c_out, a_out)))| {
                    if solid[flat] {
                        *t_out = temp_src[flat];
                        *r_out = rh_src[flat];
                        *c_out = co2_src[flat];
                        *a_out = age_src[flat];
                        return;
                    }
                    let iz = flat % nz;
                    let rem = flat / nz;
                    let iy = rem % ny;
                    let ix = rem / ny;

                    if ix == 0 || ix == nx - 1 || iy == ny - 1 || iz == 0 || iz == nz - 1 {
                        let v_b = vel_src[flat];
                        let inward = (ix == 0 && v_b.x > 0.02)
                            || (ix == nx - 1 && v_b.x < -0.02)
                            || (iy == ny - 1 && v_b.y < -0.02)
                            || (iz == 0 && v_b.z > 0.02)
                            || (iz == nz - 1 && v_b.z < -0.02);
                        if inward {
                            *t_out = t_out_c;
                            *r_out = rh_out;
                        } else {
                            *t_out = temp_src[flat] * 0.88 + t_out_c * 0.12;
                            *r_out = rh_src[flat] * 0.88 + rh_out * 0.12;
                        }
                        *c_out = co2_out;
                        *a_out = 0.0;
                        return;
                    }

                    let cur_v = vel_src[flat];
                    let cur_t = temp_src[flat];
                    let cur_r = rh_src[flat];
                    let cur_c = co2_src[flat];
                    let cur_a = age_src[flat];

                    let mx = (ix as Real + 0.5) - cur_v.x * (0.5 * dt) * inv_dx;
                    let my = (iy as Real + 0.5) - cur_v.y * (0.5 * dt) * inv_dx;
                    let mz = (iz as Real + 0.5) - cur_v.z * (0.5 * dt) * inv_dx;
                    let mxi = (mx.floor() as isize).clamp(0, (nx - 1) as isize) as usize;
                    let myi = (my.floor() as isize).clamp(0, (ny - 1) as isize) as usize;
                    let mzi = (mz.floor() as isize).clamp(0, (nz - 1) as isize) as usize;
                    let v_mid = if solid[(mxi * ny + myi) * nz + mzi] {
                        vector![0.0, 0.0, 0.0]
                    } else {
                        vel_src[(mxi * ny + myi) * nz + mzi]
                    };

                    let px = (ix as Real + 0.5) - v_mid.x * dt * inv_dx;
                    let py = (iy as Real + 0.5) - v_mid.y * dt * inv_dx;
                    let pz = (iz as Real + 0.5) - v_mid.z * dt * inv_dx;
                    let pxi = (px.floor() as isize).clamp(0, (nx - 1) as isize) as usize;
                    let pyi = (py.floor() as isize).clamp(0, (ny - 1) as isize) as usize;
                    let pzi = (pz.floor() as isize).clamp(0, (nz - 1) as isize) as usize;

                    let (mut adv_t, mut adv_r, mut adv_c, mut adv_a) =
                        if solid[(pxi * ny + pyi) * nz + pzi] {
                            (cur_t, cur_r, cur_c, cur_a)
                        } else {
                            let fx = (px - 0.5).clamp(0.0, nx as Real - 1.001);
                            let fy = (py - 0.5).clamp(0.0, ny as Real - 1.001);
                            let fz = (pz - 0.5).clamp(0.0, nz as Real - 1.001);
                            let x0 = fx.floor() as usize;
                            let y0 = fy.floor() as usize;
                            let z0 = fz.floor() as usize;
                            let x1 = (x0 + 1).min(nx - 1);
                            let y1 = (y0 + 1).min(ny - 1);
                            let z1 = (z0 + 1).min(nz - 1);
                            let tx = fx - x0 as Real;
                            let ty = fy - y0 as Real;
                            let tz = fz - z0 as Real;
                            let omx = 1.0 - tx;
                            let omy = 1.0 - ty;
                            let omz = 1.0 - tz;

                            let ids = [
                                (x0 * ny + y0) * nz + z0,
                                (x1 * ny + y0) * nz + z0,
                                (x0 * ny + y1) * nz + z0,
                                (x1 * ny + y1) * nz + z0,
                                (x0 * ny + y0) * nz + z1,
                                (x1 * ny + y0) * nz + z1,
                                (x0 * ny + y1) * nz + z1,
                                (x1 * ny + y1) * nz + z1,
                            ];
                            let ws = [
                                omx * omy * omz,
                                tx * omy * omz,
                                omx * ty * omz,
                                tx * ty * omz,
                                omx * omy * tz,
                                tx * omy * tz,
                                omx * ty * tz,
                                tx * ty * tz,
                            ];
                            let (mut st, mut sr, mut sc, mut sa) = (0.0, 0.0, 0.0, 0.0);
                            for k in 0..8 {
                                let id = ids[k];
                                let w = ws[k];
                                if solid[id] {
                                    st += cur_t * w;
                                    sr += cur_r * w;
                                    sc += cur_c * w;
                                    sa += cur_a * w;
                                } else {
                                    st += temp_src[id] * w;
                                    sr += rh_src[id] * w;
                                    sc += co2_src[id] * w;
                                    sa += age_src[id] * w;
                                }
                            }
                            (st, sr, sc, sa)
                        };

                    if iy > 0 {
                        let nb = [
                            ((ix + 1) * ny + iy) * nz + iz,
                            ((ix - 1) * ny + iy) * nz + iz,
                            (ix * ny + (iy + 1)) * nz + iz,
                            (ix * ny + (iy - 1)) * nz + iz,
                            (ix * ny + iy) * nz + (iz + 1),
                            (ix * ny + iy) * nz + (iz - 1),
                        ];
                        let (mut lt, mut lr, mut lc, mut la) = (
                            -cur_t * 6.0,
                            -cur_r * 6.0,
                            -cur_c * 6.0,
                            -cur_a * 6.0,
                        );
                        for id in nb {
                            if solid[id] {
                                lt += cur_t;
                                lr += cur_r;
                                lc += cur_c;
                                la += cur_a;
                            } else {
                                lt += temp_src[id];
                                lr += rh_src[id];
                                lc += co2_src[id];
                                la += age_src[id];
                            }
                        }
                        adv_t += lt * alpha_t;
                        adv_r += lr * alpha_t;
                        adv_c += lc * alpha_s;
                        adv_a += la * alpha_s;
                    }

                    *t_out = adv_t.clamp(-20.0, 85.0);
                    *r_out = adv_r.clamp(5.0, 100.0);
                    *c_out = adv_c.clamp(350.0, 5000.0);
                    *a_out = (adv_a + dt).clamp(0.0, 3600.0);
                });

            std::mem::swap(&mut self.temp_c, &mut self.temp_tmp);
            std::mem::swap(&mut self.humidity_rh, &mut self.humidity_tmp);
            std::mem::swap(&mut self.co2_ppm, &mut self.co2_tmp);
            std::mem::swap(&mut self.age_of_air_s, &mut self.age_tmp);
        }

        // 4. Điều kiện biên mở ngoài trời thực tế (OPEN BOUNDARY):
        //    - CHỈ áp đặt Dirichlet gió tới tại các mặt thực sự đón gió (wind > 0.15 m/s)
        //    - Các mặt khuất gió & toàn bộ biên ngoài trời khi trời lặng gió dùng Neumann outflow (∂u/∂n = 0)
        //      kết hợp áp suất khí quyển p = 0 -> cửa sổ mở trao đổi khí hoàn toàn tự do không bị "hộp kín ảo"!
        {
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let w_ref = env.sample_wind_at(vector![2.0, 2.0, 0.0], time);
            let calm_wind = w_ref.norm() < 0.15;

            // Sao chép tạm biên trong ra biên ngoài cho các mặt mở tự do (zero-gradient outflow)
            let vel_copy = self.vel.clone();
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                if solid[flat] {
                    *v = solid_vel[flat];
                    return;
                }
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;

                let is_boundary =
                    ix == 0 || ix == nx - 1 || iy == ny - 1 || iz == 0 || iz == nz - 1;
                if is_boundary {
                    let is_inflow = !calm_wind
                        && ((ix == 0 && w_ref.x > 0.15)
                            || (ix == nx - 1 && w_ref.x < -0.15)
                            || (iz == 0 && w_ref.z > 0.15)
                            || (iz == nz - 1 && w_ref.z < -0.15)
                            || (iy == ny - 1 && w_ref.y < -0.15));

                    if is_inflow {
                        let p = vector![
                            origin.x + (ix as Real + 0.5) * dx,
                            origin.y + (iy as Real + 0.5) * dx,
                            origin.z + (iz as Real + 0.5) * dx
                        ];
                        let target = env.sample_wind_at(p, time);
                        *v = *v * 0.15 + target * 0.85;
                    } else {
                        // Biên mở tự do (Neumann zero-gradient + giảm chấn nhẹ tránh phản xạ sóng)
                        let nix = ix.clamp(1, nx - 2);
                        let niy = iy.min(ny - 2);
                        let niz = iz.clamp(1, nz - 2);
                        let inner = vel_copy[(nix * ny + niy) * nz + niz];
                        *v = inner * 0.96;
                    }
                }
                if iy == 0 && v.y < 0.0 {
                    v.y = 0.0;
                }
            });
        }

        // 5. Chiếu áp suất Navier–Stokes (∇²φ = ∇·u*, u <- u* - ∇φ)
        //    Dùng Red-Black Gauss–Seidel SOR (ω = 1.68) song song đa luồng:
        //    hội tụ nhanh hơn Jacobi ~12 lần -> tường kín chặn gió tuyệt đối, cửa sổ mở thông gió & đối lưu chuẩn!
        {
            let vel = &self.vel;
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;

            // Tính phân kỳ ∇·u có xét điều kiện biên không xuyên tường tại mặt tiếp xúc ô rắn
            self.div.par_iter_mut().enumerate().for_each(|(flat, d_out)| {
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;

                if ix == 0
                    || ix == nx - 1
                    || iy == ny - 1
                    || iz == 0
                    || iz == nz - 1
                    || solid[flat]
                {
                    *d_out = 0.0;
                    return;
                }

                let vc = vel[flat];
                let fx_p = {
                    let id = ((ix + 1) * ny + iy) * nz + iz;
                    if solid[id] { solid_vel[id].x } else { 0.5 * (vc.x + vel[id].x) }
                };
                let fx_m = {
                    let id = ((ix - 1) * ny + iy) * nz + iz;
                    if solid[id] { solid_vel[id].x } else { 0.5 * (vc.x + vel[id].x) }
                };
                let fy_p = {
                    let id = (ix * ny + (iy + 1)) * nz + iz;
                    if solid[id] { solid_vel[id].y } else { 0.5 * (vc.y + vel[id].y) }
                };
                let fy_m = if iy == 0 {
                    0.0
                } else {
                    let id = (ix * ny + (iy - 1)) * nz + iz;
                    if solid[id] { solid_vel[id].y } else { 0.5 * (vc.y + vel[id].y) }
                };
                let fz_p = {
                    let id = (ix * ny + iy) * nz + (iz + 1);
                    if solid[id] { solid_vel[id].z } else { 0.5 * (vc.z + vel[id].z) }
                };
                let fz_m = {
                    let id = (ix * ny + iy) * nz + (iz - 1);
                    if solid[id] { solid_vel[id].z } else { 0.5 * (vc.z + vel[id].z) }
                };

                *d_out = (fx_p - fx_m + fy_p - fy_m + fz_p - fz_m) * inv_dx;
            });

            // Khởi tạo nóng (warm-start) với suy giảm nhẹ để phản ứng nhanh khi người dùng mở/đóng cửa sổ!
            self.pressure.par_iter_mut().for_each(|p| *p *= 0.85);

            // Red-Black SOR song song bằng Rayon:
            // Mỗi bước cập nhật toàn bộ ô màu Đỏ (đọc từ ô Đen) rồi toàn bộ ô màu Đen (đọc từ ô Đỏ) -> 0 race condition!
            let dx2 = dx * dx;
            let omega = 1.66_f32;
            let iters = self.quality.sor_iterations();
            let div = &self.div;
            let solid = &self.solid;

            for _ in 0..iters {
                for color in 0..2usize {
                    let p_ptr = self.pressure.as_mut_ptr() as usize;
                    (1..nx - 1).into_par_iter().for_each(|ix| {
                        let p_base = p_ptr as *mut Real;
                        for iy in 0..ny - 1 {
                            for iz in 1..nz - 1 {
                                if ((ix + iy + iz) & 1) != color {
                                    continue;
                                }
                                let flat = (ix * ny + iy) * nz + iz;
                                if solid[flat] {
                                    unsafe {
                                        *p_base.add(flat) = 0.0;
                                    }
                                    continue;
                                }

                                let mut sum_p = 0.0_f32;
                                let mut open_neighbors = 0.0_f32;

                                // 6 mặt tiếp giáp: mặt giáp tường rắn có Neumann ∂p/∂n = 0 (không góp vào mẫu số)
                                let xp = ((ix + 1) * ny + iy) * nz + iz;
                                if !solid[xp] {
                                    sum_p += unsafe { *p_base.add(xp) };
                                    open_neighbors += 1.0;
                                }
                                let xm = ((ix - 1) * ny + iy) * nz + iz;
                                if !solid[xm] {
                                    sum_p += unsafe { *p_base.add(xm) };
                                    open_neighbors += 1.0;
                                }
                                let yp = (ix * ny + (iy + 1)) * nz + iz;
                                if !solid[yp] {
                                    sum_p += unsafe { *p_base.add(yp) };
                                    open_neighbors += 1.0;
                                }
                                if iy > 0 {
                                    let ym = (ix * ny + (iy - 1)) * nz + iz;
                                    if !solid[ym] {
                                        sum_p += unsafe { *p_base.add(ym) };
                                        open_neighbors += 1.0;
                                    }
                                }
                                let zp = (ix * ny + iy) * nz + (iz + 1);
                                if !solid[zp] {
                                    sum_p += unsafe { *p_base.add(zp) };
                                    open_neighbors += 1.0;
                                }
                                let zm = (ix * ny + iy) * nz + (iz - 1);
                                if !solid[zm] {
                                    sum_p += unsafe { *p_base.add(zm) };
                                    open_neighbors += 1.0;
                                }

                                if open_neighbors > 0.5 {
                                    let p_gs = (sum_p - div[flat] * dx2) / open_neighbors;
                                    unsafe {
                                        let p_old = *p_base.add(flat);
                                        *p_base.add(flat) = p_old + omega * (p_gs - p_old);
                                    }
                                }
                            }
                        }
                    });
                }
            }

            // Trừ gradient áp suất u <- u - ∇φ (Neumann tại tường rắn -> không hút xuyên tường)
            let p_src = &self.pressure;
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                if solid[flat] {
                    *v = solid_vel[flat];
                    return;
                }
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;
                if ix == 0 || ix == nx - 1 || iy == ny - 1 || iz == 0 || iz == nz - 1 {
                    return;
                }
                let p_c = p_src[flat];
                let id_xp = ((ix + 1) * ny + iy) * nz + iz;
                let id_xm = ((ix - 1) * ny + iy) * nz + iz;
                let id_yp = (ix * ny + (iy + 1)) * nz + iz;
                let id_zp = (ix * ny + iy) * nz + (iz + 1);
                let id_zm = (ix * ny + iy) * nz + (iz - 1);

                let pxp = if solid[id_xp] { p_c } else { p_src[id_xp] };
                let pxm = if solid[id_xm] { p_c } else { p_src[id_xm] };
                let pyp = if solid[id_yp] { p_c } else { p_src[id_yp] };
                let pym = if iy == 0 {
                    p_c
                } else {
                    let id_ym = (ix * ny + (iy - 1)) * nz + iz;
                    if solid[id_ym] { p_c } else { p_src[id_ym] }
                };
                let pzp = if solid[id_zp] { p_c } else { p_src[id_zp] };
                let pzm = if solid[id_zm] { p_c } else { p_src[id_zm] };

                let dpx = (pxp - pxm) * inv_2dx;
                let dpy = if iy == 0 {
                    (pyp - p_c) * inv_dx
                } else {
                    (pyp - pym) * inv_2dx
                };
                let dpz = (pzp - pzm) * inv_2dx;

                v.x -= dpx;
                v.y -= dpy;
                v.z -= dpz;

                // Ràng buộc không xuyên tường theo pháp tuyến ngay sát bề mặt tường rắn
                if solid[id_xp] && v.x > 0.0 {
                    v.x = 0.0;
                }
                if solid[id_xm] && v.x < 0.0 {
                    v.x = 0.0;
                }
                if solid[id_yp] && v.y > 0.0 {
                    v.y = 0.0;
                }
                if (iy == 0 || solid[(ix * ny + (iy - 1)) * nz + iz]) && v.y < 0.0 {
                    v.y = 0.0;
                }
                if solid[id_zp] && v.z > 0.0 {
                    v.z = 0.0;
                }
                if solid[id_zm] && v.z < 0.0 {
                    v.z = 0.0;
                }
            });

            // Đo sai số phân kỳ RMS sau chiếu áp suất (kiểm chứng bảo toàn khối lượng ∇·u ≈ 0)
            let vel_after = &self.vel;
            let (sq_sum, count) = (1..nx - 1)
                .into_par_iter()
                .map(|ix| {
                    let mut s = 0.0_f64;
                    let mut c = 0usize;
                    for iy in 1..ny - 1 {
                        for iz in 1..nz - 1 {
                            let id = (ix * ny + iy) * nz + iz;
                            if solid[id] {
                                continue;
                            }
                            let vc = vel_after[id];
                            let fx_p = {
                                let nid = ((ix + 1) * ny + iy) * nz + iz;
                                if solid[nid] { 0.0 } else { 0.5 * (vc.x + vel_after[nid].x) }
                            };
                            let fx_m = {
                                let nid = ((ix - 1) * ny + iy) * nz + iz;
                                if solid[nid] { 0.0 } else { 0.5 * (vc.x + vel_after[nid].x) }
                            };
                            let fy_p = {
                                let nid = (ix * ny + (iy + 1)) * nz + iz;
                                if solid[nid] { 0.0 } else { 0.5 * (vc.y + vel_after[nid].y) }
                            };
                            let fy_m = {
                                let nid = (ix * ny + (iy - 1)) * nz + iz;
                                if solid[nid] { 0.0 } else { 0.5 * (vc.y + vel_after[nid].y) }
                            };
                            let fz_p = {
                                let nid = (ix * ny + iy) * nz + (iz + 1);
                                if solid[nid] { 0.0 } else { 0.5 * (vc.z + vel_after[nid].z) }
                            };
                            let fz_m = {
                                let nid = (ix * ny + iy) * nz + (iz - 1);
                                if solid[nid] { 0.0 } else { 0.5 * (vc.z + vel_after[nid].z) }
                            };
                            let d = ((fx_p - fx_m + fy_p - fy_m + fz_p - fz_m) * inv_dx) as f64;
                            s += d * d;
                            c += 1;
                        }
                    }
                    (s, c)
                })
                .reduce(|| (0.0, 0), |a, b| (a.0 + b.0, a.1 + b.1));
            self.last_divergence_rms = if count > 0 {
                (sq_sum / count as f64).sqrt() as Real
            } else {
                0.0
            };
        }
    }
}
