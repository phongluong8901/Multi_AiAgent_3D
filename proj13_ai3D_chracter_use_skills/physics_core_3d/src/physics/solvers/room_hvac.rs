use rapier3d::prelude::*;
use std::f32::consts::{PI, TAU};

use crate::physics::solvers::cfd_grid::{
    dew_point_c, humidity_ratio_kg_kg, moist_air_density, saturation_vapor_pressure_pa, CfdGrid3D,
    CP_AIR_J_KG_K, P_ATM_STANDARD_PA,
};

/// Tính chỉ số tiện nghi nhiệt chuẩn quốc tế ASHRAE 55 / ISO 7730 (Fanger PMV & PPD).
/// - `ta_c`: nhiệt độ không khí (°C)
/// - `tr_c`: nhiệt độ bức xạ trung bình Mean Radiant Temp (°C)
/// - `vel_mps`: vận tốc gió tương đối (m/s)
/// - `rh_pct`: độ ẩm tương đối (0..100%)
/// - `met`: mức trao đổi chất (1.0 = nghỉ ngơi, 1.1 = ngồi làm việc, 1.6 = đi lại nhẹ)
/// - `clo`: độ dày quần áo (0.5 = đồ mùa hè, 1.0 = vest công sở / thu đông)
/// Trả về `(pmv [-3..+3], ppd_pct [5..100])`.
pub fn compute_pmv_ppd(
    ta_c: Real,
    tr_c: Real,
    vel_mps: Real,
    rh_pct: Real,
    met: Real,
    clo: Real,
) -> (Real, Real) {
    let ta = ta_c.clamp(-10.0, 55.0) as f64;
    let tr = tr_c.clamp(-10.0, 65.0) as f64;
    let v = vel_mps.clamp(0.0, 5.0) as f64;
    let rh = rh_pct.clamp(5.0, 100.0) as f64;
    let pa = (rh * 0.01) * (saturation_vapor_pressure_pa(ta_c) as f64); // Pa
    let m = (met.clamp(0.7, 3.0) as f64) * 58.15; // W/m^2
    let w = 0.0_f64;
    let mw = m - w;
    let icl = (clo.clamp(0.15, 2.0) as f64) * 0.155; // m^2·K/W
    let fcl = if icl <= 0.078 {
        1.0 + 1.290 * icl
    } else {
        1.05 + 0.645 * icl
    };
    let hcf = 12.1 * v.sqrt();
    let taa = ta + 273.15;
    let tra = tr + 273.15;

    // Giải lặp phương trình cân bằng nhiệt bề mặt quần áo t_cl (ISO 7730 Phụ lục D)
    let mut tcl = taa + (35.5 - ta) / (3.5 * icl + 0.1);
    let p1 = icl * fcl;
    let p2 = p1 * 3.96;
    let p3 = p1 * 100.0;
    let p4 = p1 * taa;
    let p5 = 308.7 - 0.028 * mw + p2 * (tra / 100.0).powi(4);

    let mut hc = hcf;
    for _ in 0..12 {
        let hcn = 2.38 * (tcl - taa).abs().powf(0.25);
        hc = hcf.max(hcn);
        let tcl_next = (p5 + p4 * hc - p2 * (tcl / 100.0).powi(4)) / (100.0 + p3 * hc) * 100.0;
        let diff = (tcl_next - tcl).abs();
        tcl = 0.5 * (tcl + tcl_next);
        if diff < 1e-4 {
            break;
        }
    }
    let tcl_c = tcl - 273.15;

    let hl1 = 3.05e-3 * (5733.0 - 6.99 * mw - pa);
    let hl2 = if mw > 58.15 { 0.42 * (mw - 58.15) } else { 0.0 };
    let hl3 = 1.7e-5 * m * (5867.0 - pa);
    let hl4 = 0.0014 * m * (34.0 - ta);
    let hl5 = 3.96e-8 * fcl * ((tcl_c + 273.15).powi(4) - tra.powi(4));
    let hl6 = fcl * hc * (tcl_c - ta);

    let ts = 0.303 * (-0.036 * m).exp() + 0.028;
    let pmv = (ts * (mw - hl1 - hl2 - hl3 - hl4 - hl5 - hl6)).clamp(-3.0, 3.0);
    let ppd = (100.0 - 95.0 * (-0.03353 * pmv.powi(4) - 0.2179 * pmv.powi(2)).exp()).clamp(5.0, 100.0);
    (pmv as Real, ppd as Real)
}

/// Tính chỉ số gió lùa Draft Rating DR (%) theo chuẩn ISO 7730:
/// DR = (34 - T_a) * (v - 0.05)^0.62 * (0.37 * v * Tu + 3.14)
pub fn compute_draft_rating(ta_c: Real, vel_mps: Real, turbulence_pct: Real) -> Real {
    if vel_mps <= 0.05 || ta_c >= 34.0 {
        return 0.0;
    }
    let v = vel_mps.clamp(0.05, 3.0);
    let tu = turbulence_pct.clamp(10.0, 60.0);
    let dr = (34.0 - ta_c) * (v - 0.05).powf(0.62) * (0.37 * v * tu + 3.14);
    dr.clamp(0.0, 100.0)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WallInsulationPreset {
    Adiabatic,
    InsulatedFoam,
    Brick20cm,
    Brick10cm,
    ThinGlassMetal,
}

impl WallInsulationPreset {
    pub const ALL: [WallInsulationPreset; 5] = [
        WallInsulationPreset::Adiabatic,
        WallInsulationPreset::InsulatedFoam,
        WallInsulationPreset::Brick20cm,
        WallInsulationPreset::Brick10cm,
        WallInsulationPreset::ThinGlassMetal,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            WallInsulationPreset::Adiabatic => "Cách nhiệt tuyệt đối (U=0)",
            WallInsulationPreset::InsulatedFoam => "Tường xốp XPS (U=0.45)",
            WallInsulationPreset::Brick20cm => "Tường gạch 20cm (U=1.65)",
            WallInsulationPreset::Brick10cm => "Tường gạch 10cm (U=2.60)",
            WallInsulationPreset::ThinGlassMetal => "Vách kính/tôn (U=4.80)",
        }
    }

    pub fn u_value(&self) -> Real {
        match self {
            WallInsulationPreset::Adiabatic => 0.0,
            WallInsulationPreset::InsulatedFoam => 0.45,
            WallInsulationPreset::Brick20cm => 1.65,
            WallInsulationPreset::Brick10cm => 2.60,
            WallInsulationPreset::ThinGlassMetal => 4.80,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FurnitureKind {
    Bed,
    Wardrobe,
    Desk,
    Partition,
    CustomBox,
}

impl FurnitureKind {
    pub const ALL: [FurnitureKind; 5] = [
        FurnitureKind::Bed,
        FurnitureKind::Wardrobe,
        FurnitureKind::Desk,
        FurnitureKind::Partition,
        FurnitureKind::CustomBox,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            FurnitureKind::Bed => "Giường ngủ",
            FurnitureKind::Wardrobe => "Tủ quần áo",
            FurnitureKind::Desk => "Bàn làm việc",
            FurnitureKind::Partition => "Vách lửng",
            FurnitureKind::CustomBox => "Khối cản tùy chỉnh",
        }
    }

    pub fn default_size_m(&self) -> (Real, Real, Real) {
        match self {
            FurnitureKind::Bed => (2.05, 0.56, 1.60),
            FurnitureKind::Wardrobe => (0.62, 2.15, 1.65),
            FurnitureKind::Desk => (1.40, 0.76, 0.72),
            FurnitureKind::Partition => (0.16, 1.85, 1.70),
            FurnitureKind::CustomBox => (0.90, 1.00, 0.90),
        }
    }

    pub fn default_color_rgb(&self) -> [f32; 3] {
        match self {
            FurnitureKind::Bed => [0.46, 0.62, 0.78],
            FurnitureKind::Wardrobe => [0.56, 0.40, 0.28],
            FurnitureKind::Desk => [0.68, 0.54, 0.36],
            FurnitureKind::Partition => [0.62, 0.68, 0.74],
            FurnitureKind::CustomBox => [0.52, 0.58, 0.68],
        }
    }
}

#[derive(Clone, Debug)]
pub struct RoomFurnitureItem {
    pub id: u32,
    pub kind: FurnitureKind,
    pub label: String,
    pub enabled: bool,
    pub pos_x: Real,
    pub pos_z: Real,
    pub size_x: Real,
    pub size_y: Real,
    pub size_z: Real,
    pub yaw_deg: Real,
    pub color_rgb: [f32; 3],
}

#[derive(Clone, Debug)]
pub struct RoomLayoutSnapshot {
    pub label: String,
    pub score: Real,
    pub avg_temp_c: Real,
    pub temp_std_dev_c: Real,
    pub avg_pmv: Real,
    pub avg_ppd_pct: Real,
    pub max_draft_risk_pct: Real,
    pub occupied_avg_speed_mps: Real,
    pub avg_co2_ppm: Real,
    pub avg_age_of_air_s: Real,
    pub ach_per_hour: Real,
    pub dead_zone_pct: Real,
    pub total_electric_power_w: Real,
    pub recommended_ac_btu_hr: Real,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoomWallSide {
    West,  // -X
    East,  // +X
    North, // -Z
    South, // +Z
}

impl RoomWallSide {
    pub fn label(&self) -> &'static str {
        match self {
            RoomWallSide::West => "Tường Tây (-X)",
            RoomWallSide::East => "Tường Đông (+X)",
            RoomWallSide::North => "Tường Bắc (-Z)",
            RoomWallSide::South => "Tường Nam (+Z)",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoomPreset {
    ClosedCeilingFan,
    DualCeilingFans,
    AcAndCeilingFan,
    CrossVentStandingFan,
    ThermalWindowStack,
    DualFanRoom,
    OpenSpaceFans,
    // 5 Kịch bản Kỹ sư MEP/HVAC thực tế:
    BedroomAcComfort,
    KitchenSmokeHood,
    OfficeWestSolar,
    ServerDataCenter,
    CleanroomNegPressure,
    // 4 Công trình kiến trúc & công nghiệp nâng cao:
    TwoStoryHouseStairs,
    PitchedRoofHouse,
    FactoryWorkshop,
    MeetingRoomCo2,
}

#[derive(Clone, Debug)]
pub struct RoomDiagnosticItem {
    pub severity: &'static str, // "CRITICAL" | "WARN" | "OK"
    pub title: String,
    pub detail: String,
    pub fix_id: Option<&'static str>,
    pub fix_label: Option<&'static str>,
}

#[derive(Clone, Debug, Default)]
pub struct OpeningFlowTelemetry {
    pub inflow_m3s: Real,
    pub outflow_m3s: Real,
    pub avg_speed_mps: Real,
    pub delta_p_pa: Real,
    pub upper_outflow_mps: Real,
    pub lower_inflow_mps: Real,
}

#[derive(Clone, Debug)]
pub struct RoomOpening {
    pub side: RoomWallSide,
    /// Vi tri tam cua doc theo tuong [0.15 .. 0.85]
    pub u_center: Real,
    pub width_m: Real,
    pub bottom_y_m: Real,
    pub top_y_m: Real,
    pub is_open: bool,
    pub is_door: bool,
    /// Muc do he mo cua [0.10 .. 1.0]: 1.0 = mo toan bo, 0.25 = he 25% -> thu hep tiet dien thong gio that trong CFD!
    pub open_fraction: Real,
}

#[derive(Clone, Debug)]
pub struct RoomHeatSource {
    pub id: u32,
    pub label: String,
    pub enabled: bool,
    pub pos_x: Real,
    pub pos_z: Real,
    pub height_y: Real,
    /// Cong suat nhiet thuc te (Watt): 100 W (nguoi), 600 W (cua nang), 1500 W (bep / may suoi)
    pub power_watts: Real,
    /// Luu luong phat thai CO2 / khoi thuc te (L/phut): 0.30 = 1 nguoi, 1.5..3.0 = bep nau / khoi
    pub co2_emission_lpm: Real,
    pub radius_m: Real,
}

#[derive(Clone, Debug)]
pub struct DrawnWallSegment {
    pub x0: Real,
    pub z0: Real,
    pub x1: Real,
    pub z1: Real,
    pub bottom_y_m: Real,
    pub height_m: Real,
    pub thickness_m: Real,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FanKind {
    Ceiling,
    Standing,
    AirConditioner,
    ExhaustHood,
}

#[derive(Clone, Debug)]
pub struct FanUnit {
    pub id: u32,
    pub kind: FanKind,
    pub enabled: bool,
    pub pos_x: Real,
    pub pos_z: Real,
    /// Do cao tam canh quat (voi quat tran tu tinh theo tran - downrod; voi quat cay la chieu cao tru; voi dieu hoa la cao do treo tuong)
    pub mount_height_m: Real,
    pub radius_m: Real,
    pub rpm: Real,
    /// Quat tran: false = thoi xuong (He), true = hut nguoc len tran (Dong)
    pub reverse_flow: bool,
    /// Dieu hoa: nhiet do cai dat (°C, 16..30°C — lanh < T_phong -> khi chim; am > T_phong -> khi noi)
    pub set_temp_c: Real,
    /// Quat cay / Dieu hoa: goc huong chinh (deg, 0 = +X, 90 = +Z) & goc ngang/cui (deg)
    pub yaw_deg: Real,
    pub tilt_deg: Real,
    /// Quat cay: tuoc nang ngang; Dieu hoa: canh vay dao gio len/xuong!
    pub oscillate: bool,
    pub osc_range_deg: Real,
    pub osc_speed_deg_s: Real,

    // Trang thai dong hoc tuc thoi
    pub blade_angle_rad: Real,
    pub osc_phase_rad: Real,
    pub live_yaw_deg: Real,
    pub live_tilt_deg: Real,
    pub live_airflow_m3s: Real,
    pub live_thrust_n: Real,
}

impl FanUnit {
    pub fn new_ceiling(id: u32, x: Real, z: Real, room_height_y: Real) -> Self {
        Self {
            id,
            kind: FanKind::Ceiling,
            enabled: true,
            pos_x: x,
            pos_z: z,
            mount_height_m: (room_height_y - 0.36).clamp(1.6, 4.8),
            radius_m: 0.68,
            rpm: 280.0,
            reverse_flow: false,
            set_temp_c: 26.0,
            yaw_deg: 0.0,
            tilt_deg: 0.0,
            oscillate: false,
            osc_range_deg: 0.0,
            osc_speed_deg_s: 0.0,
            blade_angle_rad: 0.0,
            osc_phase_rad: 0.0,
            live_yaw_deg: 0.0,
            live_tilt_deg: 0.0,
            live_airflow_m3s: 0.0,
            live_thrust_n: 0.0,
        }
    }

    pub fn new_standing(id: u32, x: Real, z: Real, yaw_deg: Real) -> Self {
        Self {
            id,
            kind: FanKind::Standing,
            enabled: true,
            pos_x: x,
            pos_z: z,
            mount_height_m: 1.18,
            radius_m: 0.24,
            rpm: 1150.0,
            reverse_flow: false,
            set_temp_c: 26.0,
            yaw_deg,
            tilt_deg: 4.0,
            oscillate: true,
            osc_range_deg: 42.0,
            osc_speed_deg_s: 26.0,
            blade_angle_rad: 0.0,
            osc_phase_rad: 0.0,
            live_yaw_deg: yaw_deg,
            live_tilt_deg: 4.0,
            live_airflow_m3s: 0.0,
            live_thrust_n: 0.0,
        }
    }

    pub fn new_ac(id: u32, x: Real, z: Real, yaw_deg: Real, room_height_y: Real) -> Self {
        Self {
            id,
            kind: FanKind::AirConditioner,
            enabled: true,
            pos_x: x,
            pos_z: z,
            mount_height_m: (room_height_y - 0.52).clamp(2.0, 4.2),
            radius_m: 0.44, // Nua chieu rong dan lanh (rong ~0.88m)
            rpm: 1050.0,    // Quat long soc dan lanh (600..1500 RPM)
            reverse_flow: false,
            set_temp_c: 18.0,
            yaw_deg,
            tilt_deg: -24.0, // Huong gio chech xuong phong
            oscillate: true, // Canh vay dao gio len/xuong
            osc_range_deg: 20.0,
            osc_speed_deg_s: 16.0,
            blade_angle_rad: 0.0,
            osc_phase_rad: 0.0,
            live_yaw_deg: yaw_deg,
            live_tilt_deg: -24.0,
            live_airflow_m3s: 0.0,
            live_thrust_n: 0.0,
        }
    }

    pub fn new_exhaust_hood(id: u32, x: Real, z: Real, room_height_y: Real) -> Self {
        Self {
            id,
            kind: FanKind::ExhaustHood,
            enabled: true,
            pos_x: x,
            pos_z: z,
            mount_height_m: (room_height_y - 0.85).clamp(1.65, 2.8),
            radius_m: 0.34,
            rpm: 1350.0,
            reverse_flow: false,
            set_temp_c: 24.0,
            yaw_deg: 0.0,
            tilt_deg: 90.0,
            oscillate: false,
            osc_range_deg: 0.0,
            osc_speed_deg_s: 0.0,
            blade_angle_rad: 0.0,
            osc_phase_rad: 0.0,
            live_yaw_deg: 0.0,
            live_tilt_deg: 90.0,
            live_airflow_m3s: 0.0,
            live_thrust_n: 0.0,
        }
    }

    /// Vector huong thoi gio don vi trong khong gian 3D
    pub fn blow_direction(&self) -> Vector<Real> {
        match self.kind {
            FanKind::Ceiling => {
                if self.reverse_flow {
                    vector![0.0, 1.0, 0.0]
                } else {
                    vector![0.0, -1.0, 0.0]
                }
            }
            FanKind::Standing => {
                let yaw = self.live_yaw_deg.to_radians();
                let tilt = self.tilt_deg.to_radians();
                vector![tilt.cos() * yaw.cos(), tilt.sin(), tilt.cos() * yaw.sin()].normalize()
            }
            FanKind::AirConditioner => {
                let yaw = self.yaw_deg.to_radians();
                let tilt = self.live_tilt_deg.to_radians();
                vector![tilt.cos() * yaw.cos(), tilt.sin(), tilt.cos() * yaw.sin()].normalize()
            }
            FanKind::ExhaustHood => vector![0.0, 1.0, 0.0],
        }
    }

    /// Vi tri tam dia canh quat / cua thoi dieu hoa trong khong gian 3D
    pub fn rotor_center(&self, room_height_y: Real, has_ceiling: bool) -> Vector<Real> {
        match self.kind {
            FanKind::Ceiling => {
                let y = if has_ceiling {
                    (room_height_y - 0.36).clamp(1.6, room_height_y - 0.22)
                } else {
                    self.mount_height_m.clamp(1.8, 4.6)
                };
                vector![self.pos_x, y, self.pos_z]
            }
            FanKind::Standing => {
                let y = self.mount_height_m.clamp(0.55, 2.0);
                vector![self.pos_x, y, self.pos_z]
            }
            FanKind::AirConditioner => {
                let y = self.mount_height_m.clamp(1.6, (room_height_y - 0.24).max(1.8));
                vector![self.pos_x, y, self.pos_z]
            }
            FanKind::ExhaustHood => {
                let y = self.mount_height_m.clamp(1.4, (room_height_y - 0.25).max(1.6));
                vector![self.pos_x, y, self.pos_z]
            }
        }
    }

    /// Cong suat dien tieu thu uoc tinh (W) de so sanh hieu qua nang luong giua cac phuong an bo tri
    pub fn electric_power_watts(&self) -> Real {
        if !self.enabled || self.rpm <= 1.0 {
            return 0.0;
        }
        match self.kind {
            FanKind::Ceiling => (12.0 + 52.0 * (self.rpm / 300.0).powf(2.2)).clamp(8.0, 95.0),
            FanKind::Standing => (10.0 + 42.0 * (self.rpm / 1200.0).powf(2.0)).clamp(8.0, 80.0),
            FanKind::AirConditioner => {
                let blower_w = 25.0 + 45.0 * (self.rpm / 1100.0).powf(1.8);
                let comp_load = ((28.0 - self.set_temp_c).abs() / 10.0).clamp(0.25, 1.35);
                blower_w + 880.0 * comp_load
            }
            FanKind::ExhaustHood => (28.0 + 135.0 * (self.rpm / 1400.0).powf(2.0)).clamp(18.0, 260.0),
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct RoomAirflowMetrics {
    pub avg_speed_mps: Real,
    pub max_speed_mps: Real,
    pub dead_zone_pct: Real,
    pub avg_vorticity: Real,
    pub ventilation_flux_m3s: Real,
    pub window_inflow_m3s: Real,
    pub window_outflow_m3s: Real,
    pub room_volume_m3: Real,
    pub ach_per_hour: Real,
    pub avg_temp_c: Real,
    pub min_temp_c: Real,
    pub max_temp_c: Real,
    pub outdoor_temp_c: Real,
    pub avg_rh_pct: Real,
    pub outdoor_rh_pct: Real,
    pub dew_point_c: Real,
    pub ac_latent_power_w: Real,
    pub ac_condensate_ml_hr: Real,
    pub rho_indoor_kg_m3: Real,
    pub rho_outdoor_kg_m3: Real,
    pub indoor_avg_dp_pa: Real,
    pub stack_pressure_pa: Real,
    pub cfd_divergence_rms: Real,
    // Nâng cấp chuẩn kỹ sư HVAC/MEP:
    // 1. Tiện nghi nhiệt ASHRAE 55 / ISO 7730 (vùng người ngồi y in [0.1..1.8m])
    pub avg_pmv: Real,
    pub avg_ppd_pct: Real,
    pub max_draft_risk_pct: Real,
    pub temp_std_dev_c: Real,
    pub occupied_avg_speed_mps: Real,
    // 2. Chất lượng không khí IAQ (CO2 / Khói & Tuổi không khí Age of Air)
    pub avg_co2_ppm: Real,
    pub max_co2_ppm: Real,
    pub avg_age_of_air_s: Real,
    pub max_age_of_air_s: Real,
    // 3. Tải nhiệt thực tế & Công suất điều hòa khuyến nghị (BTU/h)
    pub solar_gain_load_w: Real,
    pub wall_conduction_load_w: Real,
    pub internal_heat_load_w: Real,
    pub ventilation_load_w: Real,
    pub total_cooling_load_w: Real,
    pub recommended_ac_btu_hr: Real,
    // 4. Năng lượng & Điểm chấm bố cục tự động (0..100)
    pub total_electric_power_w: Real,
    pub layout_score: Real,
    pub opening_flows: Vec<OpeningFlowTelemetry>,
}

/// He thong mo phong Khong gian Phong (Kin / Ho / Ve tuong tuy chinh) + Quat tran & Quat cay
/// tuong tac 100% voi luoi CFD 3D Navier-Stokes (`CfdGrid3D`).
#[derive(Clone, Debug)]
pub struct RoomHvacSystem {
    pub enabled: bool,
    pub center_x: Real,
    pub center_z: Real,
    pub length_x: Real,
    pub width_z: Real,
    pub height_y: Real,
    pub wall_thickness: Real,

    /// Nhiet do & Do am tuong doi ban dau trong nha / ngoai troi (tao chenh lech mat do rho(T,RH) -> chenh ap thuy tinh Stack Effect!)
    pub indoor_init_temp_c: Real,
    pub outdoor_temp_c: Real,
    pub indoor_init_rh_pct: Real,
    pub outdoor_rh_pct: Real,
    /// He so truyen nhiet qua tuong U (W/(m^2*K)): 0.0 = tuong cach nhiet ly tuong, ~1.8 = tuong gach that
    pub wall_u_value_w_m2k: Real,
    /// Cau hinh tien nghi nhiet ASHRAE 55 (Metabolic rate & Clothing clo)
    pub occupant_met: Real,
    pub occupant_clo: Real,
    /// Cau hinh IAQ (CO2 / Khoi)
    pub indoor_init_co2_ppm: Real,
    pub outdoor_co2_ppm: Real,
    /// Cau hinh Buc xa Mat troi qua cua so kinh (Solar Heat Gain)
    pub solar_enabled: bool,
    pub solar_wall: RoomWallSide,
    pub solar_hour: Real,
    pub window_shgc: Real,
    pub solar_peak_irradiance_w_m2: Real,

    pub wall_west: bool,
    pub wall_east: bool,
    pub wall_north: bool,
    pub wall_south: bool,
    pub has_ceiling: bool,
    /// Nhà 2 tầng có sàn ngăn tầng 2 & giếng cầu thang thông tầng cho khí nóng/CO2 bốc lên tầng trên
    pub has_second_floor: bool,
    /// Mái nhà dốc tam giác (Gable Roof) phía trên chiều cao tường
    pub has_pitched_roof: bool,
    pub roof_ridge_height_m: Real,

    pub openings: Vec<RoomOpening>,
    pub drawn_walls: Vec<DrawnWallSegment>,
    pub furniture: Vec<RoomFurnitureItem>,
    pub fans: Vec<FanUnit>,
    pub heat_sources: Vec<RoomHeatSource>,
    pub next_fan_id: u32,
    pub next_heat_id: u32,
    pub next_furniture_id: u32,
    /// Phuong an luu de so sanh A vs B
    pub saved_snapshot_a: Option<RoomLayoutSnapshot>,

    pub metrics: RoomAirflowMetrics,
    pub geometry_version: u64,
    pub fan_layout_version: u64,
}

impl Default for RoomHvacSystem {
    fn default() -> Self {
        let mut sys = Self {
            enabled: false,
            center_x: 2.4,
            center_z: 0.0,
            length_x: 6.0,
            width_z: 4.8,
            height_y: 3.2,
            wall_thickness: 0.16,
            indoor_init_temp_c: 30.0,
            outdoor_temp_c: 22.0,
            indoor_init_rh_pct: 65.0,
            outdoor_rh_pct: 60.0,
            wall_u_value_w_m2k: 1.65,
            occupant_met: 1.1,
            occupant_clo: 0.55,
            indoor_init_co2_ppm: 600.0,
            outdoor_co2_ppm: 420.0,
            solar_enabled: false,
            solar_wall: RoomWallSide::East,
            solar_hour: 14.5,
            window_shgc: 0.72,
            solar_peak_irradiance_w_m2: 820.0,
            wall_west: true,
            wall_east: true,
            wall_north: true,
            wall_south: true,
            has_ceiling: true,
            has_second_floor: false,
            has_pitched_roof: false,
            roof_ridge_height_m: 1.15,
            openings: Vec::new(),
            drawn_walls: Vec::new(),
            furniture: Vec::new(),
            fans: Vec::new(),
            heat_sources: Vec::new(),
            next_fan_id: 1,
            next_heat_id: 1,
            next_furniture_id: 1,
            saved_snapshot_a: None,
            metrics: RoomAirflowMetrics::default(),
            geometry_version: 1,
            fan_layout_version: 1,
        };
        sys.apply_preset(RoomPreset::ClosedCeilingFan);
        sys.enabled = false;
        sys
    }
}

impl RoomHvacSystem {
    pub fn min_x(&self) -> Real {
        self.center_x - self.length_x * 0.5
    }
    pub fn max_x(&self) -> Real {
        self.center_x + self.length_x * 0.5
    }
    pub fn min_z(&self) -> Real {
        self.center_z - self.width_z * 0.5
    }
    pub fn max_z(&self) -> Real {
        self.center_z + self.width_z * 0.5
    }

    pub fn bump_geometry(&mut self) {
        self.geometry_version = self.geometry_version.wrapping_add(1);
    }

    pub fn bump_fans(&mut self) {
        self.fan_layout_version = self.fan_layout_version.wrapping_add(1);
    }

    pub fn add_ceiling_fan(&mut self, x: Real, z: Real) -> u32 {
        let id = self.next_fan_id;
        self.next_fan_id += 1;
        self.fans.push(FanUnit::new_ceiling(id, x, z, self.height_y));
        self.bump_fans();
        id
    }

    /// Tu dong chon vi tri trong hop ly khi nguoi dung bam "+ Quat tran" (khong bi de len nhau!)
    pub fn add_ceiling_fan_auto(&mut self) -> u32 {
        let existing_ceil = self
            .fans
            .iter()
            .filter(|f| f.kind == FanKind::Ceiling)
            .count();
        let dx = (self.length_x * 0.25).clamp(1.1, 2.2);
        let dz = (self.width_z * 0.22).clamp(0.8, 1.5);
        let (x, z) = match existing_ceil {
            0 => (self.center_x, self.center_z),
            1 => {
                // Neu quat #1 dang nam giua, dich quat #1 sang trai va dat quat #2 sang phai cho can doi!
                if let Some(first) = self.fans.iter_mut().find(|f| f.kind == FanKind::Ceiling) {
                    if (first.pos_x - self.center_x).abs() < 0.35 {
                        first.pos_x = self.center_x - dx;
                    }
                }
                (self.center_x + dx, self.center_z)
            }
            2 => (self.center_x, self.center_z - dz),
            3 => (self.center_x, self.center_z + dz),
            _ => (
                self.center_x + ((existing_ceil as Real * 1.13).sin() * dx),
                self.center_z + ((existing_ceil as Real * 1.71).cos() * dz),
            ),
        };
        self.add_ceiling_fan(x, z)
    }

    pub fn add_standing_fan(&mut self, x: Real, z: Real, yaw_deg: Real) -> u32 {
        let id = self.next_fan_id;
        self.next_fan_id += 1;
        self.fans.push(FanUnit::new_standing(id, x, z, yaw_deg));
        self.bump_fans();
        id
    }

    pub fn add_ac_unit(&mut self, x: Real, z: Real, yaw_deg: Real) -> u32 {
        let id = self.next_fan_id;
        self.next_fan_id += 1;
        self.fans.push(FanUnit::new_ac(id, x, z, yaw_deg, self.height_y));
        self.bump_fans();
        id
    }

    /// Tu dong treo Dieu hoa tren tuong Bac (-Z) hoac Tay (-X) huong vao giua phong
    pub fn add_ac_unit_auto(&mut self) -> u32 {
        let existing_ac = self
            .fans
            .iter()
            .filter(|f| f.kind == FanKind::AirConditioner)
            .count();
        let (x, z, yaw) = match existing_ac % 2 {
            0 => (self.center_x, self.min_z() + 0.22, 90.0), // Treo tuong Bac (-Z), thoi ve +Z
            _ => (self.min_x() + 0.22, self.center_z, 0.0),  // Treo tuong Tay (-X), thoi ve +X
        };
        self.add_ac_unit(x, z, yaw)
    }

    pub fn add_exhaust_hood(&mut self, x: Real, z: Real) -> u32 {
        let id = self.next_fan_id;
        self.next_fan_id += 1;
        self.fans.push(FanUnit::new_exhaust_hood(id, x, z, self.height_y));
        self.bump_fans();
        id
    }

    pub fn add_exhaust_hood_auto(&mut self) -> u32 {
        // Dat ngay phia tren nguon nhiet/khoi dau tien neu co, hoac goc Dong-Bac phong
        let (x, z) = if let Some(hs) = self.heat_sources.iter().find(|h| h.enabled) {
            (hs.pos_x, hs.pos_z)
        } else {
            (self.max_x() - 0.85, self.min_z() + 0.85)
        };
        self.add_exhaust_hood(x, z)
    }

    pub fn remove_fan(&mut self, id: u32) {
        let before = self.fans.len();
        self.fans.retain(|f| f.id != id);
        if self.fans.len() != before {
            self.bump_fans();
        }
    }

    pub fn add_heat_source(&mut self, x: Real, z: Real, power_watts: Real, label: &str) -> u32 {
        let co2_lpm = if label.to_ascii_lowercase().contains("người") || label.to_ascii_lowercase().contains("nguoi") {
            0.35
        } else if label.to_ascii_lowercase().contains("bếp") || label.to_ascii_lowercase().contains("khói") {
            1.80
        } else {
            0.0
        };
        self.add_heat_and_co2_source(x, z, power_watts, co2_lpm, label)
    }

    pub fn add_heat_and_co2_source(
        &mut self,
        x: Real,
        z: Real,
        power_watts: Real,
        co2_emission_lpm: Real,
        label: &str,
    ) -> u32 {
        let id = self.next_heat_id;
        self.next_heat_id += 1;
        self.heat_sources.push(RoomHeatSource {
            id,
            label: label.to_string(),
            enabled: true,
            pos_x: x,
            pos_z: z,
            height_y: 0.72,
            power_watts: power_watts.clamp(0.0, 5000.0),
            co2_emission_lpm: co2_emission_lpm.clamp(0.0, 8.0),
            radius_m: 0.36,
        });
        id
    }

    pub fn add_furniture(&mut self, kind: FurnitureKind, x: Real, z: Real, yaw_deg: Real) -> u32 {
        let id = self.next_furniture_id;
        self.next_furniture_id += 1;
        let (sx, sy, sz) = kind.default_size_m();
        self.furniture.push(RoomFurnitureItem {
            id,
            kind,
            label: format!("{} #{}", kind.label(), id),
            enabled: true,
            pos_x: x,
            pos_z: z,
            size_x: sx,
            size_y: sy.min((self.height_y - 0.15).max(0.4)),
            size_z: sz,
            yaw_deg,
            color_rgb: kind.default_color_rgb(),
        });
        self.bump_geometry();
        id
    }

    pub fn add_furniture_auto(&mut self, kind: FurnitureKind) -> u32 {
        let (sx, _, sz) = kind.default_size_m();
        let pad_x = (sx * 0.5 + 0.18).min(self.length_x * 0.38);
        let pad_z = (sz * 0.5 + 0.18).min(self.width_z * 0.38);
        let n = self.furniture.len();
        let (x, z, yaw) = match kind {
            FurnitureKind::Bed => (self.max_x() - pad_x, self.max_z() - pad_z, 0.0),
            FurnitureKind::Wardrobe => (self.min_x() + pad_x, self.max_z() - pad_z, 0.0),
            FurnitureKind::Desk => (self.max_x() - pad_x, self.min_z() + pad_z, 0.0),
            FurnitureKind::Partition => (self.center_x - 0.4, self.center_z + 0.35, 0.0),
            FurnitureKind::CustomBox => (
                self.center_x + ((n as Real * 1.3).sin() * self.length_x * 0.22),
                self.center_z + ((n as Real * 1.9).cos() * self.width_z * 0.22),
                0.0,
            ),
        };
        self.add_furniture(kind, x, z, yaw)
    }

    pub fn remove_furniture(&mut self, id: u32) {
        let before = self.furniture.len();
        self.furniture.retain(|f| f.id != id);
        if self.furniture.len() != before {
            self.bump_geometry();
        }
    }

    // Use the same wall irradiance for the controls, floor plan and thermal solver.
    fn solar_conditions(&self) -> (Real, Real) {
        if !self.enabled || !self.solar_enabled {
            return (0.0, 0.0);
        }
        let h = self.solar_hour.clamp(6.0, 18.0);
        let sin_alt = (((h - 6.0) / 12.0) * PI).sin().clamp(0.0, 1.0);
        if sin_alt < 0.08 {
            return (0.0, 0.0);
        }
        // Cường độ mặt trời trực tiếp trên mặt tường đón nắng (W/m^2) theo giờ & hướng Đông/Tây/Nam/Bắc
        let dir_factor = match self.solar_wall {
            RoomWallSide::East => ((14.0 - h) / 7.5).clamp(0.18, 1.0),
            RoomWallSide::West => ((h - 10.0) / 7.5).clamp(0.18, 1.0),
            RoomWallSide::South => (0.55 + 0.45 * sin_alt).clamp(0.35, 1.0),
            RoomWallSide::North => 0.30,
        };
        let irr_wall = self.solar_peak_irradiance_w_m2.clamp(100.0, 1200.0) * sin_alt * dir_factor;
        (sin_alt, irr_wall)
    }

    pub fn current_solar_irradiance_w_m2(&self) -> Real {
        self.solar_conditions().1
    }

    /// Tính các vùng nắng chiếu qua cửa sổ kính xuống mặt sàn phòng (Solar Heat Gain)
    /// Trả về danh sách `(patch_pos, patch_radius_m, solar_watts)`
    pub fn solar_floor_patches(&self) -> Vec<(Vector<Real>, Real, Real)> {
        let mut out = Vec::new();
        let (sin_alt, irr_wall) = self.solar_conditions();
        if irr_wall == 0.0 {
            return out;
        }
        let shgc = self.window_shgc.clamp(0.10, 0.92);
        let cos_alt = (1.0 - sin_alt * sin_alt).max(0.0).sqrt();
        let cot_alt = (cos_alt / sin_alt.max(0.18)).clamp(0.25, 2.6);

        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();

        let mut matched_window = false;
        for op in &self.openings {
            if op.side != self.solar_wall || op.is_door {
                continue;
            }
            matched_window = true;
            let area = (op.width_m * (op.top_y_m - op.bottom_y_m).max(0.2)).max(0.2);
            let q_w = (irr_wall * area * shgc).clamp(0.0, 3500.0);
            let y_mid = 0.5 * (op.bottom_y_m + op.top_y_m);
            let throw_dist = (y_mid * cot_alt).clamp(0.45, 2.6);
            let (px, pz) = match op.side {
                RoomWallSide::East => (
                    (max_x - throw_dist).clamp(min_x + 0.4, max_x - 0.35),
                    min_z + op.u_center.clamp(0.15, 0.85) * self.width_z,
                ),
                RoomWallSide::West => (
                    (min_x + throw_dist).clamp(min_x + 0.35, max_x - 0.4),
                    min_z + op.u_center.clamp(0.15, 0.85) * self.width_z,
                ),
                RoomWallSide::North => (
                    min_x + op.u_center.clamp(0.15, 0.85) * self.length_x,
                    (min_z + throw_dist).clamp(min_z + 0.35, max_z - 0.4),
                ),
                RoomWallSide::South => (
                    min_x + op.u_center.clamp(0.15, 0.85) * self.length_x,
                    (max_z - throw_dist).clamp(min_z + 0.4, max_z - 0.35),
                ),
            };
            let radius = (0.5 * op.width_m).clamp(0.45, 1.15);
            out.push((vector![px, 0.14, pz], radius, q_w));
        }

        // Nếu tường đón nắng chưa đục cửa sổ riêng, giả định có 1 ô kính chuẩn 1.4x1.2m chiếu nắng vào sàn
        if !matched_window {
            let area = 1.68_f32;
            let q_w = (irr_wall * area * shgc).clamp(0.0, 2600.0);
            let throw_dist = (1.5 * cot_alt).clamp(0.5, 2.4);
            let (px, pz) = match self.solar_wall {
                RoomWallSide::East => ((max_x - throw_dist).clamp(min_x + 0.4, max_x - 0.35), self.center_z),
                RoomWallSide::West => ((min_x + throw_dist).clamp(min_x + 0.35, max_x - 0.4), self.center_z),
                RoomWallSide::North => (self.center_x, (min_z + throw_dist).clamp(min_z + 0.35, max_z - 0.4)),
                RoomWallSide::South => (self.center_x, (max_z - throw_dist).clamp(min_z + 0.4, max_z - 0.35)),
            };
            out.push((vector![px, 0.14, pz], 0.72, q_w));
        }

        out
    }

    /// Gợi ý công suất máy lạnh thương mại chuẩn (BTU/h) & chi phí điện ước tính (kWh/tháng, 8h/ngày)
    pub fn commercial_ac_recommendation(&self) -> (u32, f32) {
        let req = self.metrics.recommended_ac_btu_hr;
        let std_btu = if req <= 9_000.0 {
            9_000
        } else if req <= 12_000.0 {
            12_000
        } else if req <= 18_000.0 {
            18_000
        } else if req <= 24_000.0 {
            24_000
        } else if req <= 36_000.0 {
            36_000
        } else {
            48_000
        };
        let kwh_month = (self.metrics.total_electric_power_w / 1000.0) * 8.0 * 30.0;
        (std_btu, kwh_month)
    }

    /// Bộ Chẩn đoán Kỹ sư MEP/HVAC Tự động: phân tích trường CFD hiện tại và đề xuất sửa lỗi 1-click!
    pub fn diagnose_engineering_issues(&self) -> Vec<RoomDiagnosticItem> {
        let mut out = Vec::new();
        let m = &self.metrics;

        if m.max_draft_risk_pct > 22.0 {
            out.push(RoomDiagnosticItem {
                severity: "CRITICAL",
                title: format!("Gió lùa buốt gáy cao (DR = {:.0}% > 20%)", m.max_draft_risk_pct),
                detail: "Luồng lạnh điều hòa/quạt đang phả trực tiếp quá mạnh vào vùng ngồi.".to_string(),
                fix_id: Some("fix_draft"),
                fix_label: Some("Sửa tự động: Nâng cánh vẫy & giảm tốc gió"),
            });
        }

        if m.avg_co2_ppm > 1000.0 || m.max_co2_ppm > 1350.0 {
            out.push(RoomDiagnosticItem {
                severity: "CRITICAL",
                title: format!("Ngột ngạt CO₂/Khói cao (TB {:.0} / Max {:.0} ppm)", m.avg_co2_ppm, m.max_co2_ppm),
                detail: "Phòng thiếu khí tươi (ASHRAE 62.1 khuyến nghị < 1000 ppm).".to_string(),
                fix_id: Some("fix_iaq"),
                fix_label: Some("Sửa tự động: Mở thông gió chéo + Bật hút mùi"),
            });
        }

        if m.solar_gain_load_w > 450.0 && self.window_shgc > 0.45 {
            out.push(RoomDiagnosticItem {
                severity: "WARN",
                title: format!("Tải bức xạ nắng lớn ({:.0} W · SHGC {:.2})", m.solar_gain_load_w, self.window_shgc),
                detail: "Kính thường đang truyền quá nhiều nhiệt mặt trời xuống sàn phòng.".to_string(),
                fix_id: Some("fix_solar"),
                fix_label: Some("Dán phim cách nhiệt / Kính Low-E (SHGC 0.35)"),
            });
        }

        if m.temp_std_dev_c > 2.2 {
            out.push(RoomDiagnosticItem {
                severity: "WARN",
                title: format!("Phân tầng nhiệt lớn (σ_T = {:.2}°C)", m.temp_std_dev_c),
                detail: "Nhiệt độ phòng không đều giữa trần nóng và sàn lạnh.".to_string(),
                fix_id: Some("fix_strat"),
                fix_label: Some("Bật quạt trần đảo lưu nhẹ (190 RPM)"),
            });
        }

        if m.wall_conduction_load_w > 550.0 && self.wall_u_value_w_m2k > 1.2 {
            out.push(RoomDiagnosticItem {
                severity: "WARN",
                title: format!("Tường hấp thu nhiệt ngoài trời lớn ({:.0} W)", m.wall_conduction_load_w),
                detail: format!("Hệ số U = {:.2} W/m²K làm tăng mạnh tải máy lạnh.", self.wall_u_value_w_m2k),
                fix_id: Some("fix_insulation"),
                fix_label: Some("Ốp cách nhiệt xốp XPS (U = 0.45)"),
            });
        }

        if out.is_empty() {
            out.push(RoomDiagnosticItem {
                severity: "OK",
                title: format!("Bố cục HVAC đạt chuẩn tốt ({:.0}/100 điểm)", m.layout_score),
                detail: format!(
                    "PMV {:+.2} (PPD {:.0}%), CO₂ {:.0} ppm, DR {:.0}%, σ_T {:.2}°C.",
                    m.avg_pmv, m.avg_ppd_pct, m.avg_co2_ppm, m.max_draft_risk_pct, m.temp_std_dev_c
                ),
                fix_id: None,
                fix_label: None,
            });
        }
        out
    }

    /// Thực thi trực tiếp hành động sửa lỗi kỹ thuật từ Chẩn đoán MEP
    pub fn apply_diagnostic_fix(&mut self, fix_id: &str) -> String {
        match fix_id {
            "fix_draft" => {
                for f in &mut self.fans {
                    if f.kind == FanKind::AirConditioner {
                        f.tilt_deg = -12.0;
                        f.oscillate = true;
                        f.osc_range_deg = 14.0;
                        f.rpm = f.rpm.min(880.0);
                        f.set_temp_c = f.set_temp_c.max(22.0);
                    } else if f.kind == FanKind::Standing {
                        f.rpm = f.rpm.min(850.0);
                        f.oscillate = true;
                    }
                }
                self.bump_fans();
                "[MEP FIX] Da nang canh vay dieu hoa (-12°) & giam toc gio de triet gio lua DR%.".to_string()
            }
            "fix_iaq" => {
                for op in self.openings.iter_mut().take(2) {
                    op.is_open = true;
                    op.open_fraction = op.open_fraction.max(0.75);
                }
                if !self.fans.iter().any(|f| f.kind == FanKind::ExhaustHood) {
                    self.add_exhaust_hood_auto();
                } else {
                    for f in &mut self.fans {
                        if f.kind == FanKind::ExhaustHood {
                            f.enabled = true;
                            f.rpm = 1600.0;
                        }
                    }
                }
                self.bump_geometry();
                self.bump_fans();
                "[MEP FIX] Da mo thong gio cheo & kich hoat may hut mui giam CO2/khoi!".to_string()
            }
            "fix_solar" => {
                self.window_shgc = 0.35;
                "[MEP FIX] Da chuyen sang kinh Low-E / phim cach nhiet (SHGC = 0.35).".to_string()
            }
            "fix_strat" => {
                if let Some(cf) = self.fans.iter_mut().find(|f| f.kind == FanKind::Ceiling) {
                    cf.enabled = true;
                    cf.rpm = 190.0;
                } else {
                    let id = self.add_ceiling_fan(self.center_x, self.center_z);
                    if let Some(cf) = self.fans.iter_mut().find(|f| f.id == id) {
                        cf.rpm = 190.0;
                    }
                }
                self.bump_fans();
                "[MEP FIX] Da bat quat tran dao luu nhe 190 RPM giam phan tang nhiet!".to_string()
            }
            "fix_insulation" => {
                self.wall_u_value_w_m2k = 0.45;
                "[MEP FIX] Da nang cap tuong cach nhiet xop XPS (U = 0.45 W/m²K).".to_string()
            }
            _ => String::new(),
        }
    }

    /// Chụp nhanh trạng thái bố cục hiện tại để so sánh Phương án A vs Phương án B
    pub fn capture_layout_snapshot(&self, label: &str) -> RoomLayoutSnapshot {
        let m = &self.metrics;
        RoomLayoutSnapshot {
            label: label.to_string(),
            score: m.layout_score,
            avg_temp_c: m.avg_temp_c,
            temp_std_dev_c: m.temp_std_dev_c,
            avg_pmv: m.avg_pmv,
            avg_ppd_pct: m.avg_ppd_pct,
            max_draft_risk_pct: m.max_draft_risk_pct,
            occupied_avg_speed_mps: m.occupied_avg_speed_mps,
            avg_co2_ppm: m.avg_co2_ppm,
            avg_age_of_air_s: m.avg_age_of_air_s,
            ach_per_hour: m.ach_per_hour,
            dead_zone_pct: m.dead_zone_pct,
            total_electric_power_w: m.total_electric_power_w,
            recommended_ac_btu_hr: m.recommended_ac_btu_hr,
        }
    }

    /// Tự động tư vấn & tối ưu vị trí Quạt trần / Quạt cây / Điều hòa / Máy hút mùi
    /// dựa trên kích thước phòng, cửa mở, nội thất cản gió và vùng nóng/tù khí thực tế trong lưới CFD!
    pub fn auto_optimize_layout(&mut self, cfd: &CfdGrid3D) -> String {
        if !self.enabled {
            return "[WARN] Hay bat mo phong Phong truoc khi toi uu.".to_string();
        }
        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();

        // Tìm tâm vùng nóng / tù khí nhất ở vùng người ngồi (y in [0.4..1.4m]) để ưu tiên xử lý
        let mut hot_x = self.center_x;
        let mut hot_z = self.center_z;
        let mut worst_score = f32::NEG_INFINITY;
        if cfd.enabled {
            for ix in 1..cfd.nx - 1 {
                for iy in 1..cfd.ny - 1 {
                    for iz in 1..cfd.nz - 1 {
                        let c = cfd.cell_center(ix, iy, iz);
                        if c.x < min_x + 0.35
                            || c.x > max_x - 0.35
                            || c.z < min_z + 0.35
                            || c.z > max_z - 0.35
                            || c.y < 0.35
                            || c.y > 1.45
                        {
                            continue;
                        }
                        let id = cfd.idx(ix, iy, iz);
                        if cfd.solid[id] {
                            continue;
                        }
                        let sp = cfd.vel[id].norm();
                        let s = (cfd.temp_c[id] - 24.0) * 1.6
                            + (cfd.co2_ppm[id] - 420.0) * 0.004
                            + (0.35 - sp).max(0.0) * 4.5;
                        if s > worst_score {
                            worst_score = s;
                            hot_x = c.x;
                            hot_z = c.z;
                        }
                    }
                }
            }
        }

        // Helper tránh đặt quạt cây chồng lên đồ nội thất
        let is_clear_of_furniture = |x: Real, z: Real, furn: &[RoomFurnitureItem]| -> bool {
            for it in furn {
                if !it.enabled {
                    continue;
                }
                let hx = it.size_x * 0.55 + 0.30;
                let hz = it.size_z * 0.55 + 0.30;
                if (x - it.pos_x).abs() < hx && (z - it.pos_z).abs() < hz {
                    return false;
                }
            }
            true
        };

        let n_ceil = self.fans.iter().filter(|f| f.kind == FanKind::Ceiling).count();
        let mut ceil_i = 0usize;
        let mut stand_i = 0usize;
        let mut ac_i = 0usize;
        let furn_snap = self.furniture.clone();
        let heat_pos: Option<(Real, Real)> = self
            .heat_sources
            .iter()
            .find(|h| h.enabled && (h.co2_emission_lpm > 0.1 || h.power_watts > 250.0))
            .map(|h| (h.pos_x, h.pos_z));

        for fan in &mut self.fans {
            fan.enabled = true;
            match fan.kind {
                FanKind::Ceiling => {
                    // Chia đều dọc trục dài nhất của phòng để phủ vùng ngồi đều và giảm dead zone!
                    let frac = (ceil_i as Real + 0.5) / n_ceil.max(1) as Real;
                    if self.length_x >= self.width_z {
                        fan.pos_x = min_x + frac * self.length_x;
                        fan.pos_z = self.center_z;
                    } else {
                        fan.pos_x = self.center_x;
                        fan.pos_z = min_z + frac * self.width_z;
                    }
                    fan.rpm = 240.0; // Tối ưu cân bằng gió dễ chịu (không quá lùa gáy DR)
                    fan.reverse_flow = false;
                    ceil_i += 1;
                }
                FanKind::AirConditioner => {
                    // Treo tường dài hướng vào giữa phòng & lệch nhẹ về vùng nóng, góc thổi -16° để tránh phả thẳng đầu!
                    if ac_i % 2 == 0 {
                        fan.pos_x = (0.65 * self.center_x + 0.35 * hot_x).clamp(min_x + 0.8, max_x - 0.8);
                        fan.pos_z = min_z + 0.22;
                        fan.yaw_deg = 90.0;
                    } else {
                        fan.pos_x = min_x + 0.22;
                        fan.pos_z = (0.65 * self.center_z + 0.35 * hot_z).clamp(min_z + 0.8, max_z - 0.8);
                        fan.yaw_deg = 0.0;
                    }
                    fan.mount_height_m = (self.height_y - 0.42).clamp(2.1, 3.6);
                    fan.tilt_deg = -16.0;
                    fan.oscillate = true;
                    fan.osc_range_deg = 16.0;
                    fan.set_temp_c = 22.0;
                    fan.rpm = 980.0;
                    ac_i += 1;
                }
                FanKind::Standing => {
                    // Đặt gần góc thoáng (không đụng nội thất) và chĩa thẳng về vùng nóng/tù khí!
                    let candidates = [
                        (min_x + 0.65, min_z + 0.65),
                        (min_x + 0.65, max_z - 0.65),
                        (max_x - 0.65, min_z + 0.65),
                        (max_x - 0.65, max_z - 0.65),
                    ];
                    let chosen = candidates
                        .iter()
                        .cycle()
                        .skip(stand_i)
                        .take(4)
                        .find(|&&(cx, cz)| is_clear_of_furniture(cx, cz, &furn_snap))
                        .copied()
                        .unwrap_or((min_x + 0.70, self.center_z));
                    fan.pos_x = chosen.0;
                    fan.pos_z = chosen.1;
                    let aim_yaw = (hot_z - fan.pos_z).atan2(hot_x - fan.pos_x).to_degrees();
                    fan.yaw_deg = aim_yaw;
                    fan.oscillate = true;
                    fan.osc_range_deg = 38.0;
                    fan.rpm = 960.0;
                    stand_i += 1;
                }
                FanKind::ExhaustHood => {
                    if let Some((hx, hz)) = heat_pos {
                        fan.pos_x = hx;
                        fan.pos_z = hz;
                    }
                    fan.rpm = 1400.0;
                }
            }
        }

        // Nếu phòng chưa có quạt nào -> tự đặt 1 quạt trần giữa phòng để cải thiện đồng đều nhiệt độ
        if self.fans.is_empty() {
            self.add_ceiling_fan(self.center_x, self.center_z);
        }
        self.bump_fans();
        format!(
            "[OPTIMIZE] Da toi uu {} thiet bi huong vao vung nong/tu khi ({:.1}m, {:.1}m), giam DR & deu nhiet.",
            self.fans.len(),
            hot_x,
            hot_z
        )
    }

    /// Xuất báo cáo kỹ thuật CSV (chỉ số tổng hợp phòng, tải lạnh BTU/h, từng cửa sổ & lát cắt ngang 2D)
    pub fn export_csv_report(
        &self,
        cfd: &CfdGrid3D,
        slice_y: Real,
        path: &std::path::Path,
    ) -> Result<String, String> {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let m = &self.metrics;
        let mut out = String::with_capacity(8192);
        out.push_str("# ROOM_HVAC_CFD_REPORT\n");
        out.push_str("metric,value,unit\n");
        out.push_str(&format!("layout_score,{:.2},pts\n", m.layout_score));
        out.push_str(&format!("avg_temp,{:.3},C\n", m.avg_temp_c));
        out.push_str(&format!("temp_std_dev,{:.3},C\n", m.temp_std_dev_c));
        out.push_str(&format!("avg_rh,{:.2},pct\n", m.avg_rh_pct));
        out.push_str(&format!("dew_point,{:.2},C\n", m.dew_point_c));
        out.push_str(&format!("avg_pmv,{:.3},PMV\n", m.avg_pmv));
        out.push_str(&format!("avg_ppd,{:.2},pct\n", m.avg_ppd_pct));
        out.push_str(&format!("max_draft_risk,{:.2},pct\n", m.max_draft_risk_pct));
        out.push_str(&format!("occupied_avg_speed,{:.3},m/s\n", m.occupied_avg_speed_mps));
        out.push_str(&format!("dead_zone,{:.2},pct\n", m.dead_zone_pct));
        out.push_str(&format!("ach,{:.2},1/h\n", m.ach_per_hour));
        out.push_str(&format!("avg_co2,{:.1},ppm\n", m.avg_co2_ppm));
        out.push_str(&format!("max_co2,{:.1},ppm\n", m.max_co2_ppm));
        out.push_str(&format!("avg_age_of_air,{:.2},s\n", m.avg_age_of_air_s));
        out.push_str(&format!("solar_gain_load,{:.1},W\n", m.solar_gain_load_w));
        out.push_str(&format!("wall_conduction_load,{:.1},W\n", m.wall_conduction_load_w));
        out.push_str(&format!("internal_heat_load,{:.1},W\n", m.internal_heat_load_w));
        out.push_str(&format!("total_cooling_load,{:.1},W\n", m.total_cooling_load_w));
        out.push_str(&format!("recommended_ac,{:.0},BTU/h\n", m.recommended_ac_btu_hr));
        out.push_str(&format!("total_electric_power,{:.1},W\n", m.total_electric_power_w));

        out.push_str("\n# SLICE_2D_DATA\n");
        out.push_str("x_m,y_m,z_m,vx_mps,vy_mps,vz_mps,speed_mps,temp_c,rh_pct,co2_ppm,age_s,pmv,ppd_pct,dr_pct\n");
        let y_eval = slice_y.clamp(0.15, (self.height_y - 0.12).max(0.4));
        let nx_s = 16usize;
        let nz_s = 14usize;
        for ix in 0..nx_s {
            let x = self.min_x() + ((ix as Real + 0.5) / nx_s as Real) * self.length_x;
            for iz in 0..nz_s {
                let z = self.min_z() + ((iz as Real + 0.5) / nz_s as Real) * self.width_z;
                let p = vector![x, y_eval, z];
                if cfd.is_solid_at(p) {
                    continue;
                }
                let v = cfd.sample_velocity_trilinear(p).unwrap_or_else(Vector::zeros);
                let sp = v.norm();
                let tc = cfd.sample_temperature_trilinear(p);
                let rh = cfd.sample_humidity_trilinear(p);
                let co2 = cfd.sample_co2_trilinear(p);
                let age = cfd.sample_age_of_air_trilinear(p);
                let (pmv, ppd) = compute_pmv_ppd(tc, tc, sp, rh, self.occupant_met, self.occupant_clo);
                let dr = compute_draft_rating(tc, sp, 35.0);
                out.push_str(&format!(
                    "{:.3},{:.3},{:.3},{:.3},{:.3},{:.3},{:.3},{:.2},{:.1},{:.0},{:.1},{:.3},{:.1},{:.1}\n",
                    x, y_eval, z, v.x, v.y, v.z, sp, tc, rh, co2, age, pmv, ppd, dr
                ));
            }
        }
        std::fs::write(path, out).map_err(|e| format!("Loi ghi CSV: {}", e))?;
        Ok(format!("[EXPORT] Da xuat bao cao CSV tai {}", path.display()))
    }

    /// Xuất lưới CFD 3D chuẩn VTK ASCII (`STRUCTURED_POINTS`) mở trực tiếp bằng ParaView / VisIt
    pub fn export_vtk_grid(&self, cfd: &CfdGrid3D, path: &std::path::Path) -> Result<String, String> {
        if !cfd.enabled {
            return Err("CFD chua bat".to_string());
        }
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let n_pts = cfd.nx * cfd.ny * cfd.nz;
        let mut out = String::with_capacity(n_pts * 42);
        out.push_str("# vtk DataFile Version 3.0\n");
        out.push_str("MultiPhysicsCore Room HVAC CFD 3D Field\n");
        out.push_str("ASCII\n");
        out.push_str("DATASET STRUCTURED_POINTS\n");
        out.push_str(&format!("DIMENSIONS {} {} {}\n", cfd.nx, cfd.ny, cfd.nz));
        out.push_str(&format!(
            "ORIGIN {:.4} {:.4} {:.4}\n",
            cfd.origin.x, cfd.origin.y, cfd.origin.z
        ));
        out.push_str(&format!("SPACING {:.4} {:.4} {:.4}\n", cfd.dx, cfd.dx, cfd.dx));
        out.push_str(&format!("POINT_DATA {}\n", n_pts));

        // VTK STRUCTURED_POINTS thứ tự lặp: iz (nhanh nhất hay chậm nhất: VTK là ix nhanh nhất -> iy -> iz)
        out.push_str("SCALARS temperature_c float 1\nLOOKUP_TABLE default\n");
        for iz in 0..cfd.nz {
            for iy in 0..cfd.ny {
                for ix in 0..cfd.nx {
                    out.push_str(&format!("{:.2}\n", cfd.temp_c[cfd.idx(ix, iy, iz)]));
                }
            }
        }
        out.push_str("SCALARS co2_ppm float 1\nLOOKUP_TABLE default\n");
        for iz in 0..cfd.nz {
            for iy in 0..cfd.ny {
                for ix in 0..cfd.nx {
                    out.push_str(&format!("{:.1}\n", cfd.co2_ppm[cfd.idx(ix, iy, iz)]));
                }
            }
        }
        out.push_str("SCALARS age_of_air_s float 1\nLOOKUP_TABLE default\n");
        for iz in 0..cfd.nz {
            for iy in 0..cfd.ny {
                for ix in 0..cfd.nx {
                    out.push_str(&format!("{:.1}\n", cfd.age_of_air_s[cfd.idx(ix, iy, iz)]));
                }
            }
        }
        out.push_str("VECTORS velocity_mps float\n");
        for iz in 0..cfd.nz {
            for iy in 0..cfd.ny {
                for ix in 0..cfd.nx {
                    let v = cfd.vel[cfd.idx(ix, iy, iz)];
                    out.push_str(&format!("{:.3} {:.3} {:.3}\n", v.x, v.y, v.z));
                }
            }
        }
        std::fs::write(path, out).map_err(|e| format!("Loi ghi VTK: {}", e))?;
        Ok(format!("[EXPORT] Da xuat luoi 3D VTK ({} o) tai {}", n_pts, path.display()))
    }

    pub fn remove_heat_source(&mut self, id: u32) {
        self.heat_sources.retain(|h| h.id != id);
    }

    /// Duc them 1 o cua so / cua di custom tai vi tri bat ky tren 1 trong 4 buc tuong bao!
    pub fn add_opening_on_wall(&mut self, side: RoomWallSide, u_center: Real, is_door: bool) {
        self.openings.push(RoomOpening {
            side,
            u_center: u_center.clamp(0.15, 0.85),
            width_m: if is_door { 1.05 } else { 1.30 },
            bottom_y_m: if is_door { 0.0 } else { 0.95 },
            top_y_m: if is_door { 2.15 } else { 2.20 },
            is_open: true,
            is_door,
            open_fraction: 1.0,
        });
        self.bump_geometry();
    }

    pub fn remove_opening(&mut self, idx: usize) {
        if idx < self.openings.len() {
            self.openings.remove(idx);
            self.bump_geometry();
        }
    }

    pub fn add_drawn_wall(&mut self, x0: Real, z0: Real, x1: Real, z1: Real) {
        self.add_drawn_wall_with_height(x0, z0, x1, z1, self.height_y);
    }

    pub fn add_drawn_wall_with_height(
        &mut self,
        x0: Real,
        z0: Real,
        x1: Real,
        z1: Real,
        height_m: Real,
    ) {
        let len = ((x1 - x0).powi(2) + (z1 - z0).powi(2)).sqrt();
        if len < 0.25 {
            return;
        }
        self.drawn_walls.push(DrawnWallSegment {
            x0,
            z0,
            x1,
            z1,
            bottom_y_m: 0.0,
            height_m: height_m.clamp(0.3, self.height_y),
            thickness_m: 0.14,
        });
        self.bump_geometry();
    }

    pub fn set_all_closed(&mut self) {
        self.wall_west = true;
        self.wall_east = true;
        self.wall_north = true;
        self.wall_south = true;
        self.has_ceiling = true;
        for op in &mut self.openings {
            op.is_open = false;
        }
        self.bump_geometry();
    }

    pub fn set_all_open(&mut self) {
        self.wall_west = false;
        self.wall_east = false;
        self.wall_north = false;
        self.wall_south = false;
        self.has_ceiling = false;
        self.bump_geometry();
    }

    pub fn apply_preset(&mut self, preset: RoomPreset) {
        self.enabled = true;
        self.center_x = 2.4;
        self.center_z = 0.0;
        self.length_x = 6.0;
        self.width_z = 4.8;
        self.height_y = 3.2;
        self.drawn_walls.clear();
        self.furniture.clear();
        self.fans.clear();
        self.heat_sources.clear();
        self.solar_enabled = false;
        self.indoor_init_rh_pct = 65.0;
        self.outdoor_rh_pct = 60.0;
        self.openings = vec![
            // Cua di o tuong Tay (-X)
            RoomOpening {
                side: RoomWallSide::West,
                u_center: 0.50,
                width_m: 1.10,
                bottom_y_m: 0.0,
                top_y_m: 2.15,
                is_open: false,
                is_door: true,
                open_fraction: 1.0,
            },
            // Cua so o tuong Dong (+X)
            RoomOpening {
                side: RoomWallSide::East,
                u_center: 0.50,
                width_m: 1.50,
                bottom_y_m: 0.95,
                top_y_m: 2.20,
                is_open: false,
                is_door: false,
                open_fraction: 1.0,
            },
            // Cua so phu o tuong Bac (-Z)
            RoomOpening {
                side: RoomWallSide::North,
                u_center: 0.50,
                width_m: 1.40,
                bottom_y_m: 1.00,
                top_y_m: 2.15,
                is_open: false,
                is_door: false,
                open_fraction: 1.0,
            },
        ];

        self.has_second_floor = false;
        self.has_pitched_roof = false;
        self.roof_ridge_height_m = 1.15;

        match preset {
            RoomPreset::ClosedCeilingFan => {
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 28.0;
                self.outdoor_temp_c = 26.0;
                self.add_ceiling_fan(self.center_x, self.center_z);
            }
            RoomPreset::DualCeilingFans => {
                self.length_x = 8.0;
                self.width_z = 5.0;
                self.height_y = 3.4;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 28.0;
                self.outdoor_temp_c = 26.0;
                // 2 quat tran doi xung 2 nua phong tao 2 vong tuan hoan doi luu giao thoa!
                self.add_ceiling_fan(self.center_x - 1.90, self.center_z);
                self.add_ceiling_fan(self.center_x + 1.90, self.center_z);
                // Kem 1 vach ngan lung 1.6m o giua de de thu chinh chieu cao vach ngan!
                self.drawn_walls.push(DrawnWallSegment {
                    x0: self.center_x,
                    z0: self.min_z() + 0.9,
                    x1: self.center_x,
                    z1: self.max_z() - 0.9,
                    bottom_y_m: 0.0,
                    height_m: 1.6,
                    thickness_m: 0.14,
                });
            }
            RoomPreset::AcAndCeilingFan => {
                self.length_x = 6.4;
                self.width_z = 4.8;
                self.height_y = 3.2;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 32.0;
                self.outdoor_temp_c = 34.0;
                // Dieu hoa treo tuong Bac thoi khi lanh 18°C + Quat tran dao luu tron khi deu phong!
                self.add_ac_unit(self.center_x, self.min_z() + 0.22, 90.0);
                self.add_ceiling_fan(self.center_x, self.center_z + 0.25);
            }
            RoomPreset::CrossVentStandingFan => {
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 31.0;
                self.outdoor_temp_c = 22.0;
                // Mo cua di (-X) va cua so (+X) de thong gio cheo
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                }
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                }
                self.add_standing_fan(self.min_x() + 0.95, self.center_z - 0.55, 8.0);
            }
            RoomPreset::ThermalWindowStack => {
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                // Trong nha nong 35°C, ngoai troi mat 18°C, tat het quat & gio = 0:
                // Thuan tuy chenh lech nhiet -> mat do rho -> ap suat thuy tinh Stack Effect day khi nong thoat ra mep tren cua so
                // va hut khi lanh tran vao mep duoi cua so / cua di!
                self.indoor_init_temp_c = 35.0;
                self.outdoor_temp_c = 18.0;
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                    op.width_m = 1.80;
                    op.bottom_y_m = 0.70;
                    op.top_y_m = 2.40;
                }
            }
            RoomPreset::DualFanRoom => {
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                }
                self.add_ceiling_fan(self.center_x + 0.4, self.center_z);
                self.add_standing_fan(self.min_x() + 0.85, self.min_z() + 0.95, 22.0);
                // Them 1 vach ngan lung de quan sat dong khi vong qua vach ngan!
                self.drawn_walls.push(DrawnWallSegment {
                    x0: self.center_x - 0.6,
                    z0: self.max_z(),
                    x1: self.center_x - 0.6,
                    z1: self.center_z + 0.4,
                    bottom_y_m: 0.0,
                    height_m: 2.3,
                    thickness_m: 0.14,
                });
            }
            RoomPreset::OpenSpaceFans => {
                self.wall_west = false;
                self.wall_east = false;
                self.wall_north = false;
                self.wall_south = false;
                self.has_ceiling = false;
                self.add_ceiling_fan(self.center_x, self.center_z);
                self.add_standing_fan(self.center_x - 2.0, self.center_z + 1.1, -18.0);
            }
            RoomPreset::BedroomAcComfort => {
                // Phòng ngủ 4.8x4.2m: Giường đôi + Tủ quần áo + 2 người ngủ (160W + CO2) + Điều hòa
                self.length_x = 5.2;
                self.width_z = 4.4;
                self.height_y = 3.0;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 30.0;
                self.outdoor_temp_c = 33.0;
                self.wall_u_value_w_m2k = 1.65;
                self.occupant_met = 0.85;
                self.occupant_clo = 0.50;
                self.add_furniture(FurnitureKind::Bed, self.max_x() - 1.25, self.max_z() - 1.10, 0.0);
                self.add_furniture(FurnitureKind::Wardrobe, self.min_x() + 0.48, self.max_z() - 1.15, 0.0);
                self.add_heat_and_co2_source(self.max_x() - 1.25, self.max_z() - 1.10, 160.0, 0.55, "2 Người ngủ");
                self.add_ac_unit(self.center_x, self.min_z() + 0.22, 90.0);
            }
            RoomPreset::KitchenSmokeHood => {
                // Bếp nấu + Hút mùi + Thông gió cửa sổ: kiểm nghiệm nồng độ khói/CO2 & hiệu quả máy hút mùi
                self.length_x = 5.6;
                self.width_z = 4.4;
                self.height_y = 3.1;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 29.0;
                self.outdoor_temp_c = 25.0;
                self.indoor_init_co2_ppm = 700.0;
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                    op.open_fraction = 0.75;
                }
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                    op.open_fraction = 0.80;
                }
                self.add_furniture(FurnitureKind::Desk, self.max_x() - 0.90, self.min_z() + 0.65, 0.0);
                self.add_heat_and_co2_source(self.max_x() - 0.90, self.min_z() + 0.70, 2400.0, 2.80, "Bếp nấu + Khói");
                self.add_exhaust_hood(self.max_x() - 0.90, self.min_z() + 0.70);
            }
            RoomPreset::OfficeWestSolar => {
                // Văn phòng 4 người + Nắng chiều tường Tây (SHGC 0.78) + Điều hòa -> đo tải lạnh BTU/h thực!
                self.length_x = 6.6;
                self.width_z = 5.0;
                self.height_y = 3.2;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 30.0;
                self.outdoor_temp_c = 36.0;
                self.wall_u_value_w_m2k = 2.60;
                self.solar_enabled = true;
                self.solar_wall = RoomWallSide::West;
                self.solar_hour = 15.0;
                self.window_shgc = 0.78;
                self.occupant_met = 1.15;
                self.occupant_clo = 0.60;
                // Thêm cửa sổ kính lớn ở tường Tây để nắng chiều chiếu sâu vào bàn làm việc
                self.openings.push(RoomOpening {
                    side: RoomWallSide::West,
                    u_center: 0.68,
                    width_m: 1.80,
                    bottom_y_m: 0.90,
                    top_y_m: 2.35,
                    is_open: false,
                    is_door: false,
                    open_fraction: 1.0,
                });
                self.add_furniture(FurnitureKind::Desk, self.center_x - 1.1, self.center_z - 0.85, 0.0);
                self.add_furniture(FurnitureKind::Desk, self.center_x + 1.1, self.center_z + 0.85, 0.0);
                self.add_heat_and_co2_source(self.center_x - 1.0, self.center_z - 0.8, 480.0, 0.75, "2 Nhân viên + PC");
                self.add_heat_and_co2_source(self.center_x + 1.0, self.center_z + 0.8, 480.0, 0.75, "2 Nhân viên + PC");
                self.add_ac_unit(self.center_x, self.min_z() + 0.22, 90.0);
                self.add_ceiling_fan(self.center_x, self.center_z);
            }
            RoomPreset::ServerDataCenter => {
                // Phòng Server / Data Center: Hot-Aisle / Cold-Aisle Containment (tủ Rack 3600W + vách lửng + ĐH 17°C)
                self.length_x = 6.2;
                self.width_z = 4.6;
                self.height_y = 3.2;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 28.0;
                self.outdoor_temp_c = 34.0;
                self.wall_u_value_w_m2k = 0.45;
                self.add_furniture(FurnitureKind::Wardrobe, self.center_x - 0.4, self.center_z + 0.8, 0.0);
                self.add_furniture(FurnitureKind::Wardrobe, self.center_x + 0.8, self.center_z + 0.8, 0.0);
                self.add_furniture(FurnitureKind::Partition, self.center_x + 0.2, self.center_z - 0.1, 90.0);
                self.add_heat_and_co2_source(self.center_x - 0.4, self.center_z + 0.9, 1800.0, 0.0, "Tủ Server Rack #1");
                self.add_heat_and_co2_source(self.center_x + 0.8, self.center_z + 0.9, 1800.0, 0.0, "Tủ Server Rack #2");
                let ac_id = self.add_ac_unit(self.center_x, self.min_z() + 0.22, 90.0);
                if let Some(f) = self.fans.iter_mut().find(|x| x.id == ac_id) {
                    f.set_temp_c = 17.0;
                    f.rpm = 1450.0;
                }
                self.add_exhaust_hood(self.center_x + 0.2, self.max_z() - 0.65);
            }
            RoomPreset::CleanroomNegPressure => {
                // Phòng sạch / Cách ly áp suất âm: cửa hé 25% + quạt hút mạnh giữ ΔP âm kéo khí vào
                self.length_x = 5.4;
                self.width_z = 4.2;
                self.height_y = 3.0;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 24.0;
                self.outdoor_temp_c = 26.0;
                self.indoor_init_co2_ppm = 1100.0;
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                    op.open_fraction = 0.25;
                }
                self.add_furniture(FurnitureKind::Bed, self.center_x + 0.6, self.center_z, 0.0);
                self.add_heat_and_co2_source(self.center_x + 0.6, self.center_z, 120.0, 0.95, "Nguồn khí cần cách ly");
                let h_id = self.add_exhaust_hood(self.max_x() - 0.75, self.center_z);
                if let Some(f) = self.fans.iter_mut().find(|x| x.id == h_id) {
                    f.rpm = 1750.0;
                }
            }
            RoomPreset::TwoStoryHouseStairs => {
                // Nhà 2 tầng có sàn ngăn tầng 2 + giếng cầu thang thông tầng + mái nhà dốc!
                self.length_x = 6.6;
                self.width_z = 4.6;
                self.height_y = 4.4;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = false;
                self.has_second_floor = true;
                self.has_pitched_roof = true;
                self.roof_ridge_height_m = 1.05;
                self.indoor_init_temp_c = 29.0;
                self.outdoor_temp_c = 25.0;
                self.indoor_init_co2_ppm = 580.0;
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                    op.bottom_y_m = 0.6;
                    op.top_y_m = 1.85;
                    op.open_fraction = 1.0;
                }
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                    op.bottom_y_m = 2.65;
                    op.top_y_m = 3.95;
                    op.open_fraction = 1.0;
                }
                self.add_furniture(FurnitureKind::Desk, self.center_x - 1.2, self.center_z - 0.4, 0.0);
                self.add_heat_and_co2_source(self.center_x - 1.2, self.center_z - 0.4, 1650.0, 1.25, "Bếp & Sinh hoạt Tầng 1");
                self.add_standing_fan(self.min_x() + 0.75, self.center_z + 0.5, -15.0);
                self.add_ac_unit(self.center_x - 0.5, self.min_z() + 0.22, 90.0);
            }
            RoomPreset::PitchedRoofHouse => {
                // Nhà mái dốc tam giác chịu nắng Tây: theo dõi túi khí nóng tích tụ sát đỉnh mái
                self.length_x = 6.2;
                self.width_z = 4.6;
                self.height_y = 3.0;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = false;
                self.has_second_floor = false;
                self.has_pitched_roof = true;
                self.roof_ridge_height_m = 1.25;
                self.indoor_init_temp_c = 31.5;
                self.outdoor_temp_c = 35.5;
                self.solar_enabled = true;
                self.solar_wall = RoomWallSide::West;
                self.solar_hour = 14.5;
                self.window_shgc = 0.75;
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                    op.open_fraction = 0.65;
                }
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                    op.open_fraction = 0.65;
                }
                self.add_furniture(FurnitureKind::Bed, self.center_x + 0.5, self.center_z + 0.7, 0.0);
                self.add_heat_and_co2_source(self.center_x, self.center_z, 320.0, 0.55, "Người trong nhà");
                self.add_ceiling_fan(self.center_x, self.center_z);
            }
            RoomPreset::FactoryWorkshop => {
                // Xưởng sản xuất công nghiệp không gian rộng 15m × 9.6m × 5.0m (+ mái dốc 1.6m = đỉnh 6.6m):
                // Máy phay CNC 3.2kW + Máy tiện 2.6kW + Trạm Hàn/Laser 4.2kW + Phòng PC điều khiển + 3 chụp hút + 2 quạt công nghiệp!
                self.center_x = 2.4;
                self.center_z = 0.0;
                self.length_x = 15.0;
                self.width_z = 9.6;
                self.height_y = 5.0;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = false;
                self.has_pitched_roof = true;
                self.roof_ridge_height_m = 1.6;
                self.indoor_init_temp_c = 30.5;
                self.outdoor_temp_c = 32.0;
                self.indoor_init_co2_ppm = 720.0;
                self.wall_u_value_w_m2k = 2.4;
                if let Some(op) = self.openings.get_mut(0) {
                    op.is_open = true;
                    op.width_m = 3.4;
                    op.bottom_y_m = 0.0;
                    op.top_y_m = 3.5;
                    op.is_door = true;
                    op.open_fraction = 1.0;
                }
                if let Some(op) = self.openings.get_mut(1) {
                    op.is_open = true;
                    op.width_m = 3.2;
                    op.bottom_y_m = 0.0;
                    op.top_y_m = 3.2;
                    op.is_door = true;
                    op.open_fraction = 1.0;
                }
                // Cụm máy gia công bố trí dọc 2 dãy có lối đi rộng ở giữa
                self.add_furniture(FurnitureKind::Wardrobe, self.center_x - 4.2, self.center_z - 2.6, 0.0);
                self.add_furniture(FurnitureKind::Wardrobe, self.center_x, self.center_z - 2.6, 0.0);
                self.add_furniture(FurnitureKind::Wardrobe, self.center_x + 4.2, self.center_z - 2.6, 0.0);
                self.add_furniture(FurnitureKind::Desk, self.center_x - 3.0, self.center_z + 2.8, 0.0);
                self.add_furniture(FurnitureKind::Desk, self.center_x + 2.8, self.center_z + 2.8, 0.0);

                self.add_heat_and_co2_source(self.center_x - 4.2, self.center_z - 2.6, 3200.0, 1.4, "Máy phay CNC 3.2kW");
                self.add_heat_and_co2_source(self.center_x, self.center_z - 2.6, 2600.0, 1.2, "Máy tiện kim loại 2.6kW");
                self.add_heat_and_co2_source(self.center_x + 4.2, self.center_z - 2.6, 4200.0, 2.2, "Trạm Hàn & Laser 4.2kW");
                self.add_heat_and_co2_source(self.center_x - 3.0, self.center_z + 2.8, 920.0, 0.55, "Khu Máy tính CAD/CAM");

                let h1 = self.add_exhaust_hood(self.center_x - 4.2, self.center_z - 2.6);
                let h2 = self.add_exhaust_hood(self.center_x, self.center_z - 2.6);
                let h3 = self.add_exhaust_hood(self.center_x + 4.2, self.center_z - 2.6);
                for f in &mut self.fans {
                    if f.id == h1 || f.id == h2 || f.id == h3 {
                        f.rpm = 1850.0;
                    }
                }
                self.add_standing_fan(self.min_x() + 1.4, self.center_z + 1.6, -10.0);
                self.add_standing_fan(self.center_x + 1.0, self.center_z + 3.4, -40.0);
            }
            RoomPreset::MeetingRoomCo2 => {
                // Phòng họp 8 người: tải CO2 & nội nhiệt cao -> kiểm nghiệm cấp khí tươi ACH & điều hòa
                self.length_x = 5.8;
                self.width_z = 4.4;
                self.height_y = 3.0;
                self.wall_west = true;
                self.wall_east = true;
                self.wall_north = true;
                self.wall_south = true;
                self.has_ceiling = true;
                self.indoor_init_temp_c = 27.5;
                self.outdoor_temp_c = 33.0;
                self.indoor_init_co2_ppm = 1050.0;
                self.add_furniture(FurnitureKind::Desk, self.center_x, self.center_z, 0.0);
                self.add_heat_and_co2_source(self.center_x - 0.8, self.center_z, 520.0, 1.8, "Nhóm họp Trái (4 người)");
                self.add_heat_and_co2_source(self.center_x + 0.8, self.center_z, 520.0, 1.8, "Nhóm họp Phải (4 người)");
                self.add_ac_unit(self.center_x, self.min_z() + 0.22, 90.0);
                self.add_ceiling_fan(self.center_x, self.center_z);
            }
        }
        self.bump_geometry();
        self.bump_fans();
    }

    /// Cap nhat goc quay canh quat & goc tuoc nang cua quat cay theo thoi gian thuc
    pub fn step_kinematics(&mut self, dt: Real) {
        if !self.enabled {
            return;
        }
        for fan in &mut self.fans {
            if !fan.enabled || fan.rpm <= 1.0 {
                continue;
            }
            let omega = (fan.rpm / 60.0) * TAU;
            let sign = if fan.kind == FanKind::Ceiling && fan.reverse_flow {
                -1.0
            } else {
                1.0
            };
            fan.blade_angle_rad = (fan.blade_angle_rad + sign * omega * dt).rem_euclid(TAU);

            if fan.kind == FanKind::Standing {
                if fan.oscillate && fan.osc_range_deg > 1.0 && fan.osc_speed_deg_s > 0.5 {
                    let freq = (fan.osc_speed_deg_s / (4.0 * fan.osc_range_deg)).max(0.02);
                    fan.osc_phase_rad = (fan.osc_phase_rad + TAU * freq * dt).rem_euclid(TAU);
                    fan.live_yaw_deg = fan.yaw_deg + fan.osc_range_deg * fan.osc_phase_rad.sin();
                } else {
                    fan.live_yaw_deg = fan.yaw_deg;
                }
            } else if fan.kind == FanKind::AirConditioner {
                fan.live_yaw_deg = fan.yaw_deg;
                if fan.oscillate && fan.osc_range_deg > 1.0 && fan.osc_speed_deg_s > 0.5 {
                    let freq = (fan.osc_speed_deg_s / (4.0 * fan.osc_range_deg)).max(0.02);
                    fan.osc_phase_rad = (fan.osc_phase_rad + TAU * freq * dt).rem_euclid(TAU);
                    fan.live_tilt_deg =
                        (fan.tilt_deg + fan.osc_range_deg * fan.osc_phase_rad.sin())
                            .clamp(-62.0, 12.0);
                } else {
                    fan.live_tilt_deg = fan.tilt_deg;
                }
            }
        }
    }

    /// Tra ve danh sach cac tam tuong ran (sau khi da khoet cua so & cua di) duoi dang `(center, half_extents)`
    /// dung chung cho ca rasterize CFD 3D lan dung mesh 3D de khop 100%!
    pub fn solid_wall_boxes(&self) -> Vec<(Vector<Real>, Vector<Real>)> {
        let mut boxes = Vec::new();
        if !self.enabled {
            return boxes;
        }
        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();
        let h = self.height_y.max(1.2);
        let ht = self.wall_thickness * 0.5;

        let build_wall = |side: RoomWallSide,
                          enabled: bool,
                          span_min: Real,
                          span_max: Real,
                          fixed_coord: Real,
                          along_x: bool,
                          out: &mut Vec<(Vector<Real>, Vector<Real>)>| {
            if !enabled {
                return;
            }
            let span_len = (span_max - span_min).max(0.2);
            // Lay tat ca cua dang mo tren buc tuong nay (co tinh he so he mo `open_fraction`!)
            let mut ops: Vec<(Real, Real, Real, Real)> = self
                .openings
                .iter()
                .filter(|o| o.side == side && o.is_open && o.open_fraction > 0.04)
                .map(|o| {
                    let c = span_min + o.u_center.clamp(0.1, 0.9) * span_len;
                    let eff_w = o.width_m * o.open_fraction.clamp(0.1, 1.0);
                    let half_w = (eff_w * 0.5).clamp(0.12, span_len * 0.42);
                    let a = (c - half_w).max(span_min + 0.05);
                    let b = (c + half_w).min(span_max - 0.05);
                    let y0 = o.bottom_y_m.clamp(0.0, h - 0.2);
                    let y1 = o.top_y_m.clamp(y0 + 0.2, h);
                    (a, b, y0, y1)
                })
                .collect();
            ops.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

            let push_panel = |u0: Real, u1: Real, y0: Real, y1: Real, out: &mut Vec<(Vector<Real>, Vector<Real>)>| {
                if u1 - u0 < 0.04 || y1 - y0 < 0.04 {
                    return;
                }
                let uc = 0.5 * (u0 + u1);
                let uh = 0.5 * (u1 - u0);
                let yc = 0.5 * (y0 + y1);
                let yh = 0.5 * (y1 - y0);
                if along_x {
                    out.push((vector![uc, yc, fixed_coord], vector![uh, yh, ht]));
                } else {
                    out.push((vector![fixed_coord, yc, uc], vector![ht, yh, uh]));
                }
            };

            let mut cursor = span_min;
            for (a, b, y0, y1) in ops {
                if a > cursor {
                    push_panel(cursor, a, 0.0, h, out);
                }
                // Phan tuong ben duoi cua so
                if y0 > 0.04 {
                    push_panel(a, b, 0.0, y0, out);
                }
                // Phan tuong ben tren cua / cua so
                if h - y1 > 0.04 {
                    push_panel(a, b, y1, h, out);
                }
                cursor = cursor.max(b);
            }
            if span_max > cursor {
                push_panel(cursor, span_max, 0.0, h, out);
            }
        };

        build_wall(RoomWallSide::West, self.wall_west, min_z, max_z, min_x, false, &mut boxes);
        build_wall(RoomWallSide::East, self.wall_east, min_z, max_z, max_x, false, &mut boxes);
        build_wall(RoomWallSide::North, self.wall_north, min_x, max_x, min_z, true, &mut boxes);
        build_wall(RoomWallSide::South, self.wall_south, min_x, max_x, max_z, true, &mut boxes);

        if self.has_second_floor && h >= 3.2 {
            // Sàn ngăn Tầng 2 ở giữa chiều cao (y_floor2 = 0.50 * h) có chừa GIẾNG CẦU THANG mở bên góc Đông-Nam!
            let y_f2 = h * 0.50;
            let slab_ht = 0.08;
            let stair_len = (self.length_x * 0.30).clamp(1.2, 2.2);
            let stair_w = (self.width_z * 0.42).clamp(1.1, 2.0);
            let main_len = (self.length_x - stair_len).max(1.0);
            boxes.push((
                vector![min_x + main_len * 0.5, y_f2, self.center_z],
                vector![main_len * 0.5, slab_ht, self.width_z * 0.5],
            ));
            let north_w = (self.width_z - stair_w).max(0.6);
            boxes.push((
                vector![max_x - stair_len * 0.5, y_f2, min_z + north_w * 0.5],
                vector![stair_len * 0.5, slab_ht, north_w * 0.5],
            ));
            // 6 bậc cầu thang vật lý nối Tầng 1 lên Tầng 2 trong giếng thang (cản gió thực trong CFD!)
            let n_steps = 6usize;
            let step_dx = stair_len / n_steps as Real;
            let step_dy = y_f2 / n_steps as Real;
            let stair_z_c = max_z - stair_w * 0.5;
            for k in 0..n_steps {
                let sx = (max_x - stair_len) + (k as Real + 0.5) * step_dx;
                let sy = (k as Real + 0.5) * step_dy;
                boxes.push((
                    vector![sx, sy, stair_z_c],
                    vector![step_dx * 0.52, 0.055, stair_w * 0.46],
                ));
            }
        }

        if self.has_pitched_roof {
            // Mái nhà dốc tam giác 2 mái (Gable Roof) ghép từ 4 cặp dải mái bậc thang -> vừa kín CFD vừa rõ trong 3D!
            let ridge_h = self.roof_ridge_height_m.clamp(0.5, 1.8);
            let n_tiers = 4usize;
            let half_z = self.width_z * 0.5 + ht;
            let half_x = self.length_x * 0.5 + ht;
            for t in 0..n_tiers {
                let f0 = t as Real / n_tiers as Real;
                let f1 = (t + 1) as Real / n_tiers as Real;
                let y_t = h + 0.5 * (f0 + f1) * ridge_h;
                let z_span = (f1 - f0) * half_z;
                let z_mid = (1.0 - 0.5 * (f0 + f1)) * half_z;
                boxes.push((
                    vector![self.center_x, y_t, self.center_z - z_mid],
                    vector![half_x, ht * 0.85, z_span * 0.58],
                ));
                boxes.push((
                    vector![self.center_x, y_t, self.center_z + z_mid],
                    vector![half_x, ht * 0.85, z_span * 0.58],
                ));
            }
        } else if self.has_ceiling {
            boxes.push((
                vector![self.center_x, h + ht, self.center_z],
                vector![self.length_x * 0.5 + ht, ht, self.width_z * 0.5 + ht],
            ));
        }

        boxes
    }

    /// Nap toan bo tuong phong (kin/ho), vach ngan ve tay & bom dong luong khi dong cua cac quat vao luoi CFD 3D!
    pub fn apply_to_cfd(&mut self, cfd: &mut CfdGrid3D, local_rho: Real) {
        if !self.enabled || !cfd.enabled {
            return;
        }

        // 1. Rasterize 4 tuong bao (da khoet cua so/cua di CHINH XAC KHONG PHINH MEP!) + Tran nha vao luoi Navier-Stokes
        for (center, half) in self.solid_wall_boxes() {
            cfd.rasterize_room_wall_box(center, half);
        }

        // 2. Rasterize cac vach ngan / tuong ve tay bat ky goc nao (co ho tro chieu cao & cao do chan vach!)
        for w in &self.drawn_walls {
            let y0 = w.bottom_y_m.clamp(0.0, self.height_y);
            let y1 = (y0 + w.height_m.clamp(0.25, self.height_y + 1.5)).min(self.height_y + 1.5);
            cfd.rasterize_wall_segment(
                vector![w.x0, 0.0, w.z0],
                vector![w.x1, 0.0, w.z1],
                y0,
                y1,
                w.thickness_m.max(0.14),
            );
        }

        // 2b. Rasterize Do noi that can gio (giuong, tu quan ao, ban lam viec, vach lung) vao luoi CFD 3D!
        for item in &self.furniture {
            if !item.enabled {
                continue;
            }
            let hy = (item.size_y * 0.5).clamp(0.12, self.height_y * 0.5);
            cfd.rasterize_oriented_box_obstacle(
                vector![item.pos_x, hy, item.pos_z],
                vector![(item.size_x * 0.5).max(0.08), hy, (item.size_z * 0.5).max(0.08)],
                item.yaw_deg.to_radians(),
            );
        }

        // 3. Bom dong luong khi dong hoc (Actuator-Disk Momentum + Swirl) cua tung Quat tran & Quat cay
        if local_rho <= 1e-4 {
            for fan in &mut self.fans {
                fan.live_thrust_n = 0.0;
                fan.live_airflow_m3s = 0.0;
            }
            return;
        }

        let room_h = self.height_y;
        let has_ceil = self.has_ceiling;
        for fan in &mut self.fans {
            if !fan.enabled || fan.rpm <= 1.0 {
                fan.live_thrust_n = 0.0;
                fan.live_airflow_m3s = 0.0;
                continue;
            }

            let n_rps = fan.rpm / 60.0;
            let r = fan.radius_m.clamp(0.12, 1.20);
            let d = 2.0 * r;
            let area = PI * r * r;
            let dir = fan.blow_direction();
            let center = fan.rotor_center(room_h, has_ceil);

            // He so luc day khi dong hoc C_T thuc te cua canh quat dan dung:
            // - Quat tran (goc nghieng canh ~11 deg, 280 RPM, D=1.36m): T ~ 9-14 N, Q ~ 2.2-3.5 m^3/s
            // - Quat cay (goc nghieng canh ~22 deg, 1150 RPM, D=0.48m): T ~ 2.5-4.5 N, Q ~ 0.6-1.2 m^3/s
            let ct = match fan.kind {
                FanKind::Ceiling => 0.145_f32,
                FanKind::Standing => 0.22_f32,
                FanKind::AirConditioner => 0.085_f32,
                FanKind::ExhaustHood => 0.18_f32,
            };
            let thrust_n = match fan.kind {
                FanKind::AirConditioner => {
                    // Dan lanh dieu hoa dung quat long soc (cross-flow blower):
                    // o 1050 RPM cho luu luong ~0.32..0.55 m^3/s, luc day ~3.5..6.5 N rong doc khe 0.88m!
                    let rpm_n = (fan.rpm / 1000.0).clamp(0.0, 2.0);
                    (ct * local_rho * 36.0 * rpm_n * rpm_n * (r / 0.44).max(0.5)).clamp(0.0, 18.0)
                }
                FanKind::ExhaustHood => {
                    let rpm_n = (fan.rpm / 1200.0).clamp(0.0, 2.2);
                    (ct * local_rho * 24.0 * rpm_n * rpm_n * (r / 0.34).max(0.5)).clamp(0.0, 16.0)
                }
                _ => (ct * local_rho * n_rps * n_rps * d.powi(4)).clamp(0.0, 48.0),
            };
            let eff_area = if fan.kind == FanKind::AirConditioner {
                (2.0 * r * 0.14).max(0.06)
            } else {
                area
            };
            let v_ind = (thrust_n / (2.0 * local_rho * eff_area).max(1e-4)).sqrt();
            fan.live_thrust_n = thrust_n;
            fan.live_airflow_m3s = eff_area * v_ind;

            // He truc truc giao tren mat phang dia canh quat (u, v vuong goc voi dir)
            let ref_up = if dir.y.abs() > 0.9 {
                vector![1.0, 0.0, 0.0]
            } else {
                vector![0.0, 1.0, 0.0]
            };
            let u_axis = dir.cross(&ref_up).normalize();
            let v_axis = dir.cross(&u_axis).normalize();

            match fan.kind {
                FanKind::Ceiling => {
                    // Phan bo luc day tren vanh khuyen 8 diem quanh sai canh (r = 0.58R) + xoan tiep tuyen nhe!
                    let n_pts = 8usize;
                    let f_each = thrust_n / n_pts as Real;
                    let swirl_ratio = 0.18_f32;
                    let swirl_sign = if fan.reverse_flow { -1.0 } else { 1.0 };
                    for k in 0..n_pts {
                        let ang = k as Real * TAU / n_pts as Real;
                        let radial = u_axis * ang.cos() + v_axis * ang.sin();
                        let tang = (-u_axis * ang.sin() + v_axis * ang.cos()) * swirl_sign;
                        let pt = center + radial * (r * 0.58) + dir * 0.14;
                        let f_vec = (dir + tang * swirl_ratio) * (f_each * 1.35);
                        cfd.inject_momentum_force(pt, f_vec, (r * 0.45).max(0.32), local_rho);
                    }
                }
                FanKind::Standing => {
                    // Tia gio tap trung phia truoc long quat (co hieu ung ong huong luong long quat)
                    let f_vec = dir * (thrust_n * 1.45);
                    cfd.inject_momentum_force(
                        center + dir * 0.22,
                        f_vec,
                        (r * 1.35).max(0.34),
                        local_rho,
                    );
                    cfd.inject_momentum_force(
                        center + dir * 0.52,
                        dir * (thrust_n * 0.75),
                        (r * 1.45).max(0.36),
                        local_rho,
                    );
                    // Luong gio keo theo nhe phia sau long quat (suction intake)
                    cfd.inject_momentum_force(
                        center - dir * 0.22,
                        dir * (thrust_n * 0.45),
                        (r * 1.20).max(0.32),
                        local_rho,
                    );
                }
                FanKind::AirConditioner => {
                    // Dan lanh dieu hoa thoi dai gio ngang rong doc theo khe thoi (3 diem ngang theo chieu rong 2*r)
                    // dong thoi BOM KHI LANH / AM (`set_temp_c`) de Boussinesq lam khi lanh tu chim xuong san!
                    let yaw = fan.yaw_deg.to_radians();
                    let lat = vector![-yaw.sin(), 0.0, yaw.cos()];
                    let f_each = thrust_n / 3.0;
                    for s_lat in [-0.62_f32, 0.0, 0.62] {
                        let slot_p = center + lat * (s_lat * r) + dir * 0.24;
                        cfd.inject_momentum_force(
                            slot_p,
                            dir * (f_each * 1.55),
                            0.34,
                            local_rho,
                        );
                        cfd.inject_temperature_source(slot_p, fan.set_temp_c, 6.5, 0.42);
                        // Tach am tai dan lanh (khi lanh ngung tu hoi nuoc neu T_dan_lanh < T_suong -> ha RH xuong ~44%!)
                        if fan.set_temp_c < self.indoor_init_temp_c {
                            cfd.inject_humidity_target(slot_p, 44.0, 5.0, 0.44);
                        }
                        // Dong luong & khi lanh keo dai them 1 buoc phia truoc cua gio
                        let front_p = center + lat * (s_lat * r) + dir * 0.56;
                        cfd.inject_momentum_force(
                            front_p,
                            dir * (f_each * 0.70),
                            0.36,
                            local_rho,
                        );
                        cfd.inject_temperature_source(front_p, fan.set_temp_c, 3.5, 0.44);
                        if fan.set_temp_c < self.indoor_init_temp_c {
                            cfd.inject_humidity_target(front_p, 46.0, 2.5, 0.46);
                        }
                    }
                    // Cua hut hoi o mat tren dan lanh (keo khi nong tren tran xuong de lam lanh tuan hoan!)
                    cfd.inject_momentum_force(
                        center + vector![0.0, 0.22, 0.0],
                        vector![0.0, -thrust_n * 0.35, 0.0],
                        0.40,
                        local_rho,
                    );
                }
                FanKind::ExhaustHood => {
                    // May hut mui / Quat thong gio hut manh dong khi nong & khoi/CO2 tu phia duoi len ong thoat!
                    cfd.inject_momentum_force(
                        center - vector![0.0, 0.35, 0.0],
                        vector![0.0, thrust_n * 1.50, 0.0],
                        (r * 1.55).max(0.45),
                        local_rho,
                    );
                    cfd.inject_momentum_force(
                        center,
                        vector![0.0, thrust_n * 1.15, 0.0],
                        (r * 1.35).max(0.42),
                        local_rho,
                    );
                    // Loai bo khoi / CO2 & ha nhiet cuc bo tai mieng hut (nhu xa qua ong dan ra ngoai troi!)
                    cfd.inject_co2_sink_target(center, self.outdoor_co2_ppm, 7.5, (r * 1.85).max(0.52));
                    cfd.inject_temperature_source(center + vector![0.0, 0.12, 0.0], self.outdoor_temp_c, 3.0, 0.46);
                }
            }
        }

        // 4. Bom cong suat nhiet thuc te (Watt) & phat thai CO2/khoi (L/phut) cua cac Nguon nhiet/IAQ
        for hs in &self.heat_sources {
            if !hs.enabled {
                continue;
            }
            let p = vector![hs.pos_x, hs.height_y.clamp(0.15, room_h - 0.2), hs.pos_z];
            if hs.power_watts.abs() >= 1.0 {
                cfd.inject_heat_power_watts(p, hs.power_watts, hs.radius_m.max(0.28), local_rho);
            }
            if hs.co2_emission_lpm > 1e-3 {
                cfd.inject_co2_emission_lpm(p, hs.co2_emission_lpm, hs.radius_m.max(0.32));
            }
        }

        // 5. Bom tai buc xa Mat troi qua cua so kinh xuong mang san phong -> doi luu nhiet boc len tran!
        for (patch_p, patch_r, solar_w) in self.solar_floor_patches() {
            if solar_w > 5.0 {
                cfd.inject_heat_power_watts(patch_p, solar_w, patch_r, local_rho);
            }
        }
    }

    /// Tinh toa do khung hinh hoc 3D cua 1 o cua so / cua di:
    /// tra ve `(p_min, p_max, outward_normal)` neu tuong chua cua dang bat & cua dang mo
    pub fn opening_world_bounds(&self, op: &RoomOpening) -> Option<(Vector<Real>, Vector<Real>, Vector<Real>)> {
        if !op.is_open || op.open_fraction <= 0.04 {
            return None;
        }
        let wall_on = match op.side {
            RoomWallSide::West => self.wall_west,
            RoomWallSide::East => self.wall_east,
            RoomWallSide::North => self.wall_north,
            RoomWallSide::South => self.wall_south,
        };
        if !wall_on {
            return None;
        }
        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();
        let h = self.height_y.max(1.2);
        let y0 = op.bottom_y_m.clamp(0.0, h - 0.2);
        let y1 = op.top_y_m.clamp(y0 + 0.2, h);
        let eff_w = op.width_m * op.open_fraction.clamp(0.1, 1.0);

        match op.side {
            RoomWallSide::West | RoomWallSide::East => {
                let fx = if op.side == RoomWallSide::West { min_x } else { max_x };
                let n = if op.side == RoomWallSide::West {
                    vector![-1.0, 0.0, 0.0]
                } else {
                    vector![1.0, 0.0, 0.0]
                };
                let span = (max_z - min_z).max(0.2);
                let cz = min_z + op.u_center.clamp(0.1, 0.9) * span;
                let hw = (eff_w * 0.5).clamp(0.12, span * 0.42);
                let za = (cz - hw).max(min_z + 0.05);
                let zb = (cz + hw).min(max_z - 0.05);
                Some((vector![fx, y0, za], vector![fx, y1, zb], n))
            }
            RoomWallSide::North | RoomWallSide::South => {
                let fz = if op.side == RoomWallSide::North { min_z } else { max_z };
                let n = if op.side == RoomWallSide::North {
                    vector![0.0, 0.0, -1.0]
                } else {
                    vector![0.0, 0.0, 1.0]
                };
                let span = (max_x - min_x).max(0.2);
                let cx = min_x + op.u_center.clamp(0.1, 0.9) * span;
                let hw = (eff_w * 0.5).clamp(0.12, span * 0.42);
                let xa = (cx - hw).max(min_x + 0.05);
                let xb = (cx + hw).min(max_x - 0.05);
                Some((vector![xa, y0, fz], vector![xb, y1, fz], n))
            }
        }
    }

    /// Truyen nhiet dan qua tuong bao theo dinh luat Fourier (q = U * (T_out - T_in)) neu `wall_u_value_w_m2k > 0`
    pub fn apply_wall_thermal_conduction(&self, cfd: &mut CfdGrid3D, dt_cfd: Real) {
        if !self.enabled || !cfd.enabled || self.wall_u_value_w_m2k <= 1e-4 {
            return;
        }
        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();
        let max_y = self.height_y;
        let t_out = cfd.ambient_temp_c;
        let rho_cp_dx = 1.2 * 1005.0 * cfd.dx;
        let k_rate = (self.wall_u_value_w_m2k * dt_cfd / rho_cp_dx).clamp(0.0, 0.08);
        let pad = cfd.dx * 1.15;

        for ix in 1..cfd.nx - 1 {
            for iy in 0..cfd.ny - 1 {
                for iz in 1..cfd.nz - 1 {
                    let id = cfd.idx(ix, iy, iz);
                    if cfd.solid[id] {
                        continue;
                    }
                    let c = cfd.cell_center(ix, iy, iz);
                    if c.x < min_x || c.x > max_x || c.z < min_z || c.z > max_z || c.y > max_y {
                        continue;
                    }
                    let touches_wall = (self.wall_west && (c.x - min_x).abs() < pad)
                        || (self.wall_east && (max_x - c.x).abs() < pad)
                        || (self.wall_north && (c.z - min_z).abs() < pad)
                        || (self.wall_south && (max_z - c.z).abs() < pad)
                        || (self.has_ceiling && (max_y - c.y).abs() < pad);
                    if touches_wall {
                        cfd.temp_c[id] += (t_out - cfd.temp_c[id]) * k_rate;
                    }
                }
            }
        }
    }

    /// Do dac cac chi so khi dong hoc, nhiet do, mat do rho & ap suat thuy tinh/CFD thuc te trong phong va qua tung cua so
    pub fn compute_metrics(&mut self, cfd: &CfdGrid3D) {
        if !self.enabled || !cfd.enabled {
            self.metrics = RoomAirflowMetrics::default();
            return;
        }
        let min_x = self.min_x();
        let max_x = self.max_x();
        let min_z = self.min_z();
        let max_z = self.max_z();
        let max_y = self.height_y;
        let t_out = cfd.ambient_temp_c;
        let rh_out = cfd.ambient_rh_pct;
        let rho_out = moist_air_density(t_out, rh_out, P_ATM_STANDARD_PA);

        let mut sum_v = 0.0_f32;
        let mut max_v = 0.0_f32;
        let mut sum_vort = 0.0_f32;
        let mut sum_temp = 0.0_f32;
        let mut sum_temp_sq = 0.0_f32;
        let mut sum_rh = 0.0_f32;
        let mut sum_dp = 0.0_f32;
        let mut sum_co2 = 0.0_f32;
        let mut max_co2 = 420.0_f32;
        let mut sum_age = 0.0_f32;
        let mut max_age = 0.0_f32;
        let mut sum_pmv = 0.0_f32;
        let mut sum_ppd = 0.0_f32;
        let mut max_dr = 0.0_f32;
        let mut occ_cells = 0usize;
        let mut sum_occ_v = 0.0_f32;
        let mut occ_seat_cells = 0usize;
        let mut min_temp = f32::INFINITY;
        let mut max_temp = f32::NEG_INFINITY;
        let mut dead_cells = 0usize;
        let mut total_cells = 0usize;
        let mut boundary_flux = 0.0_f32;
        let cell_face_area = cfd.dx * cfd.dx;
        let solar_patches = self.solar_floor_patches();
        let solar_load_w: Real = solar_patches.iter().map(|p| p.2).sum();
        let mrt_solar_boost = if solar_load_w > 50.0 {
            (solar_load_w / 1200.0).clamp(0.0, 2.2)
        } else {
            0.0
        };

        for ix in 1..cfd.nx - 1 {
            for iy in 0..cfd.ny - 1 {
                for iz in 1..cfd.nz - 1 {
                    let c = cfd.cell_center(ix, iy, iz);
                    if c.x < min_x || c.x > max_x || c.z < min_z || c.z > max_z || c.y > max_y {
                        continue;
                    }
                    let id = cfd.idx(ix, iy, iz);
                    if cfd.solid[id] {
                        continue;
                    }
                    let v = cfd.vel[id];
                    let sp = v.norm();
                    let tc = cfd.temp_c[id];
                    let rh = cfd.humidity_rh[id];
                    let co2 = cfd.co2_ppm[id];
                    let age = cfd.age_of_air_s[id];
                    sum_v += sp;
                    max_v = max_v.max(sp);
                    sum_vort += cfd.sample_vorticity_mag(c);
                    sum_temp += tc;
                    sum_temp_sq += tc * tc;
                    sum_rh += rh;
                    sum_dp += cfd.sample_gauge_pressure_pa(c, rho_out);
                    sum_co2 += co2;
                    max_co2 = max_co2.max(co2);
                    sum_age += age;
                    max_age = max_age.max(age);
                    min_temp = min_temp.min(tc);
                    max_temp = max_temp.max(tc);
                    if sp < 0.25 {
                        dead_cells += 1;
                    }
                    total_cells += 1;

                    // Vung nguoi ngoi/sinh hoat (0.1..1.8m): tinh PMV, PPD & Draft Rating (lay mau cach 2 o de dat <0.4ms!)
                    if c.y >= 0.10 && c.y <= 1.85 && ((ix + iy + iz) & 1 == 0) {
                        let (pmv, ppd) = compute_pmv_ppd(
                            tc,
                            tc + mrt_solar_boost,
                            sp,
                            rh,
                            self.occupant_met,
                            self.occupant_clo,
                        );
                        let tu_est = (25.0 + cfd.sample_vorticity_mag(c) * 4.5).clamp(15.0, 55.0);
                        let dr = compute_draft_rating(tc, sp, tu_est);
                        sum_pmv += pmv;
                        sum_ppd += ppd;
                        max_dr = max_dr.max(dr);
                        occ_cells += 1;
                        if c.y <= 1.25 {
                            sum_occ_v += sp;
                            occ_seat_cells += 1;
                        }
                    }

                    // Do luu luong khi trao doi qua cac mat bien mo / cua so / cua di
                    let near_w = (c.x - min_x).abs() < cfd.dx * 0.75;
                    let near_e = (max_x - c.x).abs() < cfd.dx * 0.75;
                    let near_n = (c.z - min_z).abs() < cfd.dx * 0.75;
                    let near_s = (max_z - c.z).abs() < cfd.dx * 0.75;
                    let near_top = !self.has_ceiling && (max_y - c.y).abs() < cfd.dx * 0.75;
                    if near_w {
                        boundary_flux += v.x.abs() * cell_face_area;
                    }
                    if near_e {
                        boundary_flux += v.x.abs() * cell_face_area;
                    }
                    if near_n {
                        boundary_flux += v.z.abs() * cell_face_area;
                    }
                    if near_s {
                        boundary_flux += v.z.abs() * cell_face_area;
                    }
                    if near_top {
                        boundary_flux += v.y.abs() * cell_face_area;
                    }
                }
            }
        }

        // Do dac luu luong vao/ra & chenh lech ap suat ΔP = P_in - P_out truc tiep tren tung o cua so / cua di!
        let mut opening_flows = Vec::with_capacity(self.openings.len());
        let mut total_win_in = 0.0_f32;
        let mut total_win_out = 0.0_f32;
        let probe_off = (cfd.dx * 1.4).max(0.28);

        for op in &self.openings {
            let mut tel = OpeningFlowTelemetry::default();
            if let Some((pmin, pmax, n_out)) = self.opening_world_bounds(op) {
                let along_z = n_out.x.abs() > 0.5;
                let span_u = if along_z { pmax.z - pmin.z } else { pmax.x - pmin.x };
                let span_y = (pmax.y - pmin.y).max(0.1);
                let nu = ((span_u / (cfd.dx * 0.85)).round() as usize).clamp(3, 12);
                let ny = ((span_y / (cfd.dx * 0.85)).round() as usize).clamp(3, 12);
                let da = (span_u / nu as Real) * (span_y / ny as Real);
                let y_mid = 0.5 * (pmin.y + pmax.y);

                let mut sum_sp = 0.0_f32;
                let mut sum_dp_op = 0.0_f32;
                let mut sum_up_out = 0.0_f32;
                let mut cnt_up = 0usize;
                let mut sum_lo_in = 0.0_f32;
                let mut cnt_lo = 0usize;
                let mut cnt = 0usize;

                for iu in 0..nu {
                    let fu = (iu as Real + 0.5) / nu as Real;
                    for iy in 0..ny {
                        let fy = (iy as Real + 0.5) / ny as Real;
                        let py = pmin.y + fy * span_y;
                        let pt = if along_z {
                            vector![pmin.x, py, pmin.z + fu * span_u]
                        } else {
                            vector![pmin.x + fu * span_u, py, pmin.z]
                        };
                        if let Some(v) = cfd.sample_velocity_trilinear(pt) {
                            let vn = v.dot(&n_out); // > 0: ra ngoai, < 0: di vao phong
                            if vn > 0.0 {
                                tel.outflow_m3s += vn * da;
                            } else {
                                tel.inflow_m3s += (-vn) * da;
                            }
                            sum_sp += vn.abs();
                            let p_in = cfd.sample_gauge_pressure_pa(pt - n_out * probe_off, rho_out);
                            let p_out = cfd.sample_gauge_pressure_pa(pt + n_out * probe_off, rho_out);
                            sum_dp_op += p_in - p_out;
                            if py >= y_mid {
                                sum_up_out += vn;
                                cnt_up += 1;
                            } else {
                                sum_lo_in += -vn;
                                cnt_lo += 1;
                            }
                            cnt += 1;
                        }
                    }
                }
                if cnt > 0 {
                    tel.avg_speed_mps = sum_sp / cnt as Real;
                    tel.delta_p_pa = sum_dp_op / cnt as Real;
                }
                if cnt_up > 0 {
                    tel.upper_outflow_mps = sum_up_out / cnt_up as Real;
                }
                if cnt_lo > 0 {
                    tel.lower_inflow_mps = sum_lo_in / cnt_lo as Real;
                }
                total_win_in += tel.inflow_m3s;
                total_win_out += tel.outflow_m3s;
            }
            opening_flows.push(tel);
        }

        let avg_temp = if total_cells > 0 {
            sum_temp / total_cells as Real
        } else {
            self.indoor_init_temp_c
        };
        let avg_rh = if total_cells > 0 {
            sum_rh / total_cells as Real
        } else {
            self.indoor_init_rh_pct
        };
        let t_dew = dew_point_c(avg_temp, avg_rh);
        let rho_in = moist_air_density(avg_temp, avg_rh, P_ATM_STANDARD_PA);
        // Tinh cong suat tach am & luong nuoc ngung tu (ml/h) tai dan lanh dieu hoa khi T_coil < T_dew
        let w_in = humidity_ratio_kg_kg(avg_temp, avg_rh, P_ATM_STANDARD_PA);
        let mut ac_latent_w = 0.0_f32;
        let mut ac_cond_ml_hr = 0.0_f32;
        for f in &self.fans {
            if f.enabled && f.kind == FanKind::AirConditioner && f.live_airflow_m3s > 0.01 {
                let t_coil = (f.set_temp_c - 4.0).clamp(6.0, 22.0);
                if t_coil < t_dew {
                    let w_coil = humidity_ratio_kg_kg(t_coil, 95.0, P_ATM_STANDARD_PA);
                    let dw = (w_in - w_coil).max(0.0);
                    let m_air_s = rho_in * f.live_airflow_m3s;
                    let m_water_s = m_air_s * dw; // kg/s nuoc ngung tu
                    ac_latent_w += m_water_s * 2.45e6; // h_fg ~ 2.45 MJ/kg
                    ac_cond_ml_hr += m_water_s * 3.6e6; // 1 kg nuoc = 1000 ml -> * 3600s = 3.6e6 ml/h
                }
            }
        }
        // Ap suat ong khoi thuy tinh ly thuyet (tinh ca chenh nhiet lan chenh am!):
        // ΔP_stack = (rho_out - rho_in) * g * H_room (Pa)
        let stack_dp = (rho_out - rho_in) * 9.81 * self.height_y;

        let vol = (self.length_x * self.width_z * self.height_y).max(1.0);
        // Tinh them luu luong hut cua May hut mui / Quat thong gio vao ACH!
        let exhaust_flux: Real = self
            .fans
            .iter()
            .filter(|f| f.enabled && f.kind == FanKind::ExhaustHood)
            .map(|f| f.live_airflow_m3s)
            .sum();
        let flux_in = if total_win_in > 0.0 || total_win_out > 0.0 {
            0.5 * (total_win_in + total_win_out) + exhaust_flux
        } else {
            boundary_flux * 0.5 + exhaust_flux
        };
        let ach = (flux_in * 3600.0) / vol;

        let temp_var = if total_cells > 1 {
            (sum_temp_sq / total_cells as Real - avg_temp * avg_temp).max(0.0)
        } else {
            0.0
        };
        let temp_std = temp_var.sqrt();
        let avg_pmv = if occ_cells > 0 { sum_pmv / occ_cells as Real } else { 0.0 };
        let avg_ppd = if occ_cells > 0 { sum_ppd / occ_cells as Real } else { 5.0 };
        let occ_speed = if occ_seat_cells > 0 {
            sum_occ_v / occ_seat_cells as Real
        } else {
            0.0
        };
        let avg_co2 = if total_cells > 0 {
            sum_co2 / total_cells as Real
        } else {
            self.outdoor_co2_ppm
        };
        let avg_age = if total_cells > 0 {
            sum_age / total_cells as Real
        } else {
            0.0
        };
        let dead_pct = if total_cells > 0 {
            (dead_cells as Real / total_cells as Real) * 100.0
        } else {
            0.0
        };

        // Tinh tai lanh thuc te (Watt & BTU/h) de chon cong suat dieu hoa chuan MEP!
        let mut wall_area = 0.0_f32;
        if self.wall_west { wall_area += self.width_z * self.height_y; }
        if self.wall_east { wall_area += self.width_z * self.height_y; }
        if self.wall_north { wall_area += self.length_x * self.height_y; }
        if self.wall_south { wall_area += self.length_x * self.height_y; }
        if self.has_ceiling { wall_area += self.length_x * self.width_z; }
        let dt_wall = (t_out - avg_temp).max(0.0);
        let wall_cond_w = self.wall_u_value_w_m2k.max(0.0) * wall_area * dt_wall;
        let internal_w: Real = self
            .heat_sources
            .iter()
            .filter(|h| h.enabled)
            .map(|h| h.power_watts.max(0.0))
            .sum();
        let vent_load_w = (rho_in * CP_AIR_J_KG_K * flux_in * dt_wall).clamp(0.0, 12_000.0);
        let total_cooling_w = (wall_cond_w + solar_load_w + internal_w + vent_load_w + ac_latent_w).max(0.0);
        let recommended_btu = total_cooling_w * 3.41214;

        let total_elec_w: Real = self.fans.iter().map(|f| f.electric_power_watts()).sum();

        // Cham diem tong hop bo cuc phong (0..100):
        // - Tien nghi PPD (40d) + Do deu nhiet sigma_T (20d) + Chong gio lua DR (15d) + IAQ CO2/DeadZone (15d) + Tiet kiem dien (10d)
        let s_ppd = ((100.0 - avg_ppd) / 95.0).clamp(0.0, 1.0) * 40.0;
        let s_uni = (1.0 - (temp_std / 5.0)).clamp(0.0, 1.0) * 20.0;
        let s_dr = (1.0 - (max_dr / 45.0)).clamp(0.0, 1.0) * 15.0;
        let s_iaq = (1.0 - ((avg_co2 - 420.0).max(0.0) / 1400.0) * 0.6 - (dead_pct / 100.0) * 0.4)
            .clamp(0.0, 1.0)
            * 15.0;
        let s_pwr = (1.0 - (total_elec_w / 2200.0)).clamp(0.0, 1.0) * 10.0;
        let layout_score = (s_ppd + s_uni + s_dr + s_iaq + s_pwr).clamp(0.0, 100.0);

        self.metrics = RoomAirflowMetrics {
            avg_speed_mps: if total_cells > 0 {
                sum_v / total_cells as Real
            } else {
                0.0
            },
            max_speed_mps: max_v,
            dead_zone_pct: dead_pct,
            avg_vorticity: if total_cells > 0 {
                sum_vort / total_cells as Real
            } else {
                0.0
            },
            ventilation_flux_m3s: flux_in,
            window_inflow_m3s: total_win_in,
            window_outflow_m3s: total_win_out,
            room_volume_m3: vol,
            ach_per_hour: ach,
            avg_temp_c: avg_temp,
            min_temp_c: if min_temp.is_finite() {
                min_temp
            } else {
                avg_temp
            },
            max_temp_c: if max_temp.is_finite() {
                max_temp
            } else {
                avg_temp
            },
            outdoor_temp_c: t_out,
            avg_rh_pct: avg_rh,
            outdoor_rh_pct: rh_out,
            dew_point_c: t_dew,
            ac_latent_power_w: ac_latent_w,
            ac_condensate_ml_hr: ac_cond_ml_hr,
            rho_indoor_kg_m3: rho_in,
            rho_outdoor_kg_m3: rho_out,
            indoor_avg_dp_pa: if total_cells > 0 {
                sum_dp / total_cells as Real
            } else {
                0.0
            },
            stack_pressure_pa: stack_dp,
            cfd_divergence_rms: cfd.last_divergence_rms,
            avg_pmv,
            avg_ppd_pct: avg_ppd,
            max_draft_risk_pct: max_dr,
            temp_std_dev_c: temp_std,
            occupied_avg_speed_mps: occ_speed,
            avg_co2_ppm: avg_co2,
            max_co2_ppm: max_co2,
            avg_age_of_air_s: avg_age,
            max_age_of_air_s: max_age,
            solar_gain_load_w: solar_load_w,
            wall_conduction_load_w: wall_cond_w,
            internal_heat_load_w: internal_w,
            ventilation_load_w: vent_load_w,
            total_cooling_load_w: total_cooling_w,
            recommended_ac_btu_hr: recommended_btu,
            total_electric_power_w: total_elec_w,
            layout_score,
            opening_flows,
        };
    }
}
