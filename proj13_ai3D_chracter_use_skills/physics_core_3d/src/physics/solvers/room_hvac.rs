use rapier3d::prelude::*;
use std::f32::consts::{PI, TAU};

use crate::physics::solvers::cfd_grid::{
    dew_point_c, humidity_ratio_kg_kg, moist_air_density, CfdGrid3D, P_ATM_STANDARD_PA,
};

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

    pub wall_west: bool,
    pub wall_east: bool,
    pub wall_north: bool,
    pub wall_south: bool,
    pub has_ceiling: bool,

    pub openings: Vec<RoomOpening>,
    pub drawn_walls: Vec<DrawnWallSegment>,
    pub fans: Vec<FanUnit>,
    pub heat_sources: Vec<RoomHeatSource>,
    pub next_fan_id: u32,
    pub next_heat_id: u32,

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
            wall_u_value_w_m2k: 0.0,
            wall_west: true,
            wall_east: true,
            wall_north: true,
            wall_south: true,
            has_ceiling: true,
            openings: Vec::new(),
            drawn_walls: Vec::new(),
            fans: Vec::new(),
            heat_sources: Vec::new(),
            next_fan_id: 1,
            next_heat_id: 1,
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

    pub fn remove_fan(&mut self, id: u32) {
        let before = self.fans.len();
        self.fans.retain(|f| f.id != id);
        if self.fans.len() != before {
            self.bump_fans();
        }
    }

    pub fn add_heat_source(&mut self, x: Real, z: Real, power_watts: Real, label: &str) -> u32 {
        let id = self.next_heat_id;
        self.next_heat_id += 1;
        self.heat_sources.push(RoomHeatSource {
            id,
            label: label.to_string(),
            enabled: true,
            pos_x: x,
            pos_z: z,
            height_y: 0.65,
            power_watts: power_watts.clamp(50.0, 5000.0),
            radius_m: 0.36,
        });
        id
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
        self.fans.clear();
        self.heat_sources.clear();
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

        if self.has_ceiling {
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
            };
            let thrust_n = match fan.kind {
                FanKind::AirConditioner => {
                    // Dan lanh dieu hoa dung quat long soc (cross-flow blower):
                    // o 1050 RPM cho luu luong ~0.32..0.55 m^3/s, luc day ~3.5..6.5 N rong doc khe 0.88m!
                    let rpm_n = (fan.rpm / 1000.0).clamp(0.0, 2.0);
                    (ct * local_rho * 36.0 * rpm_n * rpm_n * (r / 0.44).max(0.5)).clamp(0.0, 18.0)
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
            }
        }

        // 4. Bom cong suat nhiet thuc te (Watt) cua cac Nguon nhiet (Bep / May suoi / Nguoi / Cua nang)
        for hs in &self.heat_sources {
            if !hs.enabled || hs.power_watts.abs() < 1.0 {
                continue;
            }
            let p = vector![hs.pos_x, hs.height_y.clamp(0.15, room_h - 0.2), hs.pos_z];
            cfd.inject_heat_power_watts(p, hs.power_watts, hs.radius_m.max(0.28), local_rho);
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
        let mut sum_rh = 0.0_f32;
        let mut sum_dp = 0.0_f32;
        let mut min_temp = f32::INFINITY;
        let mut max_temp = f32::NEG_INFINITY;
        let mut dead_cells = 0usize;
        let mut total_cells = 0usize;
        let mut boundary_flux = 0.0_f32;
        let cell_face_area = cfd.dx * cfd.dx;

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
                    sum_v += sp;
                    max_v = max_v.max(sp);
                    sum_vort += cfd.sample_vorticity_mag(c);
                    sum_temp += tc;
                    sum_rh += cfd.humidity_rh[id];
                    sum_dp += cfd.sample_gauge_pressure_pa(c, rho_out);
                    min_temp = min_temp.min(tc);
                    max_temp = max_temp.max(tc);
                    if sp < 0.25 {
                        dead_cells += 1;
                    }
                    total_cells += 1;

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
        let flux_in = if total_win_in > 0.0 || total_win_out > 0.0 {
            0.5 * (total_win_in + total_win_out)
        } else {
            boundary_flux * 0.5
        };
        self.metrics = RoomAirflowMetrics {
            avg_speed_mps: if total_cells > 0 {
                sum_v / total_cells as Real
            } else {
                0.0
            },
            max_speed_mps: max_v,
            dead_zone_pct: if total_cells > 0 {
                (dead_cells as Real / total_cells as Real) * 100.0
            } else {
                0.0
            },
            avg_vorticity: if total_cells > 0 {
                sum_vort / total_cells as Real
            } else {
                0.0
            },
            ventilation_flux_m3s: flux_in,
            window_inflow_m3s: total_win_in,
            window_outflow_m3s: total_win_out,
            room_volume_m3: vol,
            ach_per_hour: (flux_in * 3600.0) / vol,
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
            opening_flows,
        };
    }
}
