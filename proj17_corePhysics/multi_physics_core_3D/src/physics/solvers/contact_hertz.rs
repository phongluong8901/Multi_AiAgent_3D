use rapier3d::prelude::Real;
use std::f32::consts::PI;

/// Ket qua phan tich co hoc tiep xuc dan hoi Hertz cho hinh cau va cham mat phang
#[derive(Clone, Copy, Debug, Default)]
pub struct HertzImpactResult {
    /// Luc dinh tiep xuc thuc F_peak (N) - doc lap hoan toan voi buoc thoi gian dt
    pub peak_force_n: Real,
    /// Thoi gian tiep xuc thuc tau_c (s)
    pub contact_duration_s: Real,
    /// Do bien dang cuc dai delta_max (m)
    pub max_indentation_m: Real,
    /// Ung suat keo cuc dai tai ria vung tiep xuc sigma_tensile (Pa)
    pub max_tensile_stress_pa: Real,
}

/// Tinh toan co hoc tiep xuc Hertz (Johnson, Contact Mechanics):
/// - Hinh cau: khoi luong `mass` (kg), ban kinh `radius` (m), (e1, nu1)
/// - Mat phang: (e2, nu2)
/// - Van toc phap tuyen truoc va cham: `normal_speed` (m/s)
pub fn compute_hertz_impact(
    mass: Real,
    radius: Real,
    e1: Real,
    nu1: Real,
    e2: Real,
    nu2: Real,
    normal_speed: Real,
) -> HertzImpactResult {
    let vn = normal_speed.abs();
    if mass <= 1e-6 || radius <= 1e-6 || vn <= 1e-4 || e1 <= 1.0 || e2 <= 1.0 {
        return HertzImpactResult::default();
    }

    // 1. Mo-dun dan hoi tuong duong E* (f64 de tranh tran so o bac 10^10)
    let inv_e_star = ((1.0 - (nu1 as f64).powi(2)) / (e1 as f64))
        + ((1.0 - (nu2 as f64).powi(2)) / (e2 as f64));
    let e_star = 1.0 / inv_e_star;

    let r = radius as f64;
    let m = mass as f64;
    let v = vn as f64;

    // 2. Do cung Hertz K = (4/3) * E* * sqrt(R)
    let k = (4.0 / 3.0) * e_star * r.sqrt();

    // 3. Do lun cuc dai delta_max tu bao toan nang luong: 1/2 m v^2 = 2/5 K delta^(5/2)
    let delta_max = ((5.0 * m * v * v) / (4.0 * k)).powf(0.4);

    // 4. Luc tiep xuc dinh thuc F_peak = K * delta_max^(3/2)
    let f_peak = k * delta_max.powf(1.5);

    // 5. Thoi gian tiep xuc thuc tau_c = 2.868 * (m^2 / (R * E*^2 * v))^(1/5)
    let tau_c = 2.868 * ((m * m) / (r * e_star * e_star * v)).powf(0.2);

    // 6. Ban kinh vet tiep xuc a_max va ap suat dinh p0
    let a_max = (r * delta_max).sqrt();
    let p0 = if a_max > 1e-9 {
        (3.0 * f_peak) / (2.0 * (PI as f64) * a_max * a_max)
    } else {
        0.0
    };

    // 7. Ung suat keo huong tam tai ria vung tiep xuc (nguyen nhan gay nut vo thuy tinh)
    let sigma_tensile = ((1.0 - 2.0 * (nu1 as f64)) / 3.0).max(0.0) * p0;

    HertzImpactResult {
        peak_force_n: f_peak as Real,
        contact_duration_s: tau_c as Real,
        max_indentation_m: delta_max as Real,
        max_tensile_stress_pa: sigma_tensile as Real,
    }
}
