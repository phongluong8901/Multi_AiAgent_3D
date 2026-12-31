use bevy::prelude::*;
use rapier3d::prelude::*;

use crate::physics::environment::{
    Environment, GroundSurface, MapPreset, PlanetAtmosphere, WindFlowMode,
};
use crate::physics::material::MaterialSpec;
use crate::physics::robotics::desktop_sync::{
    compass_deg_to_sim_azimuth_deg, export_desktop_physics_profile, load_desktop_inbound_sync,
    run_wind_calibration_sweep, sim_azimuth_deg_to_compass_deg, DesktopPhysicsProfile,
    WindCalibrationMetrics,
};
use crate::physics::robotics::drone::QuadcopterDrone;
use crate::physics::robotics::duck_loader::{
    load_microduck_cad_assembly, DuckCadAssembly, MicroDuckConfig,
};
use crate::physics::robotics::duck_rocket::{
    DuckControlMode, MicroDuckRocket, DUCK_NUM_JOINTS,
};
use crate::physics::robotics::flight_clip::{save_flight_clip, FlightClip, FlightClipFrame};
use crate::physics::robotics::rocket::RocketHopper;
use crate::physics::robotics::velstand::discover_onnx_policies;
use crate::physics::solvers::cfd_grid::CfdGridQuality;
use crate::physics::solvers::room_hvac::RoomPreset;
use crate::physics::solvers::soft_body::XpbdSoftBody;
use crate::physics::solvers::thermo_pressure::RocketThermoPreset;
use crate::physics::solvers::wheel::RollingWheel;
use crate::physics::world::{PhysicsCore, PrimitiveMaterial, PrimitiveShape};

pub const BALL_RADIUS: f32 = 0.12;
const MAX_TRAIL_POINTS: usize = 600;
const MAX_PLOT_SAMPLES: usize = 240;

#[derive(Component)]
pub struct PhysicsBodyLink {
    pub handle: RigidBodyHandle,
    pub is_glass: bool,
}

#[derive(Component)]
pub struct ShardLink {
    pub handle: RigidBodyHandle,
}

#[derive(Component)]
pub struct SoftBodyMeshMarker;

#[derive(Component)]
pub struct FluidParticleEntity {
    pub index: usize,
}

#[derive(Component)]
pub struct MapPropEntity;

#[derive(Component)]
pub struct GroundFloorEntity;

#[derive(Component)]
pub struct ShallowWaterSurfaceEntity;

#[derive(Component)]
pub struct WheelRootEntity;

#[derive(Component)]
pub struct SandboxBodyEntity {
    pub handle: RigidBodyHandle,
}

#[derive(Component)]
pub struct RocketRootEntity;

#[derive(Component)]
pub struct RocketMainFlameEntity;

#[derive(Component)]
pub struct RocketSideLeftFlameEntity;

#[derive(Component)]
pub struct RocketSideRightFlameEntity;

#[derive(Component)]
pub struct DroneRootEntity;

#[derive(Component)]
pub struct DroneRotorEntity {
    pub index: usize,
}

#[derive(Component)]
pub struct MicroDuckLinkEntity {
    pub link_idx: usize,
}

#[derive(Component)]
pub struct MicroDuckBackPodEntity {
    pub side: i8,
}

#[derive(Component)]
pub struct MicroDuckBackGroupEntity;

#[derive(Component)]
pub struct MicroDuckBootGroupEntity;

#[derive(Component)]
pub struct MicroDuckBootPodEntity {
    pub side: i8,
}

#[derive(Component)]
pub struct MicroDuckBambooRootEntity;

#[derive(Component)]
pub struct MicroDuckBambooBladeEntity;

#[derive(Component)]
pub struct MicroDuckBambooLowerBladeEntity;

#[derive(Component)]
pub struct MicroDuckBambooBlurDiscEntity;

#[derive(Component)]
pub struct MicroDuckWingsRootEntity;

#[derive(Component)]
pub struct MicroDuckWingInnerEntity {
    pub side: i8,
}

#[derive(Component)]
pub struct MicroDuckWingOuterEntity {
    pub side: i8,
}

#[derive(Component)]
pub struct MicroDuckParachuteRootEntity;

#[derive(Component)]
pub struct NasaIngenuityRootEntity;

#[derive(Component)]
pub struct NasaIngenuityUpperRotorEntity;

#[derive(Component)]
pub struct NasaIngenuityLowerRotorEntity;

#[derive(Component)]
pub struct SingleHeliRootEntity;

#[derive(Component)]
pub struct SingleHeliMainRotorEntity;

#[derive(Component)]
pub struct SingleHeliTailRotorEntity;

#[derive(Component)]
pub struct FixedWingUavRootEntity;

#[derive(Component)]
pub struct FixedWingUavPropEntity;

#[derive(Component)]
pub struct RoomWallVisualEntity;

#[derive(Component)]
pub struct RoomFanVisualEntity;

#[derive(Component)]
pub struct RoomFanBladesEntity {
    pub fan_id: u32,
}

#[derive(Component)]
pub struct RoomFanHeadEntity {
    pub fan_id: u32,
}

#[derive(Component)]
pub struct RocketNozzleThermalEntity;

#[derive(Component)]
pub struct RocketNoseThermalEntity;

#[derive(Component)]
pub struct RoomHeatmapPlaneEntity;

#[derive(Component)]
pub struct RoomHeatmapVerticalEntity;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CfdHeatmapField {
    Off,
    Temperature,
    Speed,
    Pressure,
    Humidity,
    Vorticity,
    PmvComfort,
    DraftRisk,
    Co2Ppm,
    AgeOfAir,
}

impl CfdHeatmapField {
    pub const ALL: [CfdHeatmapField; 10] = [
        CfdHeatmapField::Off,
        CfdHeatmapField::Temperature,
        CfdHeatmapField::Speed,
        CfdHeatmapField::Pressure,
        CfdHeatmapField::Humidity,
        CfdHeatmapField::Vorticity,
        CfdHeatmapField::PmvComfort,
        CfdHeatmapField::DraftRisk,
        CfdHeatmapField::Co2Ppm,
        CfdHeatmapField::AgeOfAir,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            CfdHeatmapField::Off => "Tắt",
            CfdHeatmapField::Temperature => "Nhiệt độ (°C)",
            CfdHeatmapField::Speed => "Tốc độ (m/s)",
            CfdHeatmapField::Pressure => "Áp suất ΔP (Pa)",
            CfdHeatmapField::Humidity => "Độ ẩm RH (%)",
            CfdHeatmapField::Vorticity => "Độ xoáy (1/s)",
            CfdHeatmapField::PmvComfort => "Tiện nghi PMV",
            CfdHeatmapField::DraftRisk => "Gió lùa DR%",
            CfdHeatmapField::Co2Ppm => "CO₂ / Khói (ppm)",
            CfdHeatmapField::AgeOfAir => "Tuổi khí (s)",
        }
    }
}

/// Đầu dò điểm 3D ảo (Virtual Anemometer / Pitot Tube / Thermocouple / Hygrometer / IAQ / ASHRAE PMV)
#[derive(Clone, Debug)]
pub struct AirProbe {
    pub name: String,
    pub enabled: bool,
    pub pos: Vec3,
    pub live_vel: Vec3,
    pub live_speed_mps: f32,
    pub live_temp_c: f32,
    pub live_rh_pct: f32,
    pub live_dp_pa: f32,
    pub live_vorticity: f32,
    pub live_pmv: f32,
    pub live_ppd_pct: f32,
    pub live_dr_pct: f32,
    pub live_co2_ppm: f32,
    pub live_age_s: f32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoomSketchTool {
    DrawWall,
    ToggleWall,
    AddWindow,
    PlaceCeilingFan,
    PlaceStandingFan,
    PlaceAc,
    PlaceHeater,
    Erase,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoomFloorStyle {
    MatchGroundSurface,
    WarmOakWood,
    LightCeramicTile,
    StudioSlate,
}

impl RoomFloorStyle {
    pub const ALL: [RoomFloorStyle; 4] = [
        RoomFloorStyle::MatchGroundSurface,
        RoomFloorStyle::WarmOakWood,
        RoomFloorStyle::LightCeramicTile,
        RoomFloorStyle::StudioSlate,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            RoomFloorStyle::MatchGroundSurface => "Đồng bộ sàn tab MT",
            RoomFloorStyle::WarmOakWood => "Sàn gỗ ấm",
            RoomFloorStyle::LightCeramicTile => "Gạch men sáng",
            RoomFloorStyle::StudioSlate => "Đá xám Studio",
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct AirTracer {
    pub pos: Vec3,
    pub trail: [Vec3; 5],
    pub age: f32,
    pub max_age: f32,
    pub speed: f32,
    pub temp_c: f32,
}

#[derive(Component)]
pub struct MicroDuckFlameEntity {
    pub index: usize,
    pub is_inner: bool,
}

#[derive(Clone, Debug)]
pub struct SavedSandboxBlock {
    pub shape: PrimitiveShape,
    pub material: PrimitiveMaterial,
    pub pos: [f32; 3],
    pub size: f32,
    pub is_static: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SelectedObject {
    None,
    RubberBall,
    GlassBall,
    SoftBody,
    Wheel,
    Rocket,
    Drone,
    MicroDuck,
    SandboxBlock(RigidBodyHandle),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WorkspaceSection {
    Scenarios,
    Objects,
    Environment,
    RoomVentilation,
    ThermoPressure, // Tab "Vật thể bay" (8 thiết bị bay có tham số vật lý riêng)
    MicroDuck,      // Tab riêng cho MicroDuck 14-DOF Research Lab
    FemStructure,
    LabSuite,
    Settings,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FlyingVehicleKind {
    RocketHopper,
    QuadcopterDrone,
    NasaIngenuityCoaxial,
    SingleRotorHelicopter,
    FixedWingUav,
    MicroDuckJetpack,
    MicroDuckWings,
    MicroDuckCopter,
}

impl FlyingVehicleKind {
    pub const ALL: [FlyingVehicleKind; 8] = [
        FlyingVehicleKind::RocketHopper,
        FlyingVehicleKind::QuadcopterDrone,
        FlyingVehicleKind::NasaIngenuityCoaxial,
        FlyingVehicleKind::SingleRotorHelicopter,
        FlyingVehicleKind::FixedWingUav,
        FlyingVehicleKind::MicroDuckJetpack,
        FlyingVehicleKind::MicroDuckWings,
        FlyingVehicleKind::MicroDuckCopter,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            FlyingVehicleKind::RocketHopper => "1. Tên lửa Hopper + De Laval",
            FlyingVehicleKind::QuadcopterDrone => "2. Drone 4 cánh (Quadcopter)",
            FlyingVehicleKind::NasaIngenuityCoaxial => "3. Trực thăng NASA Đồng trục",
            FlyingVehicleKind::SingleRotorHelicopter => "4. Trực thăng 1 cánh + Đuôi",
            FlyingVehicleKind::FixedWingUav => "5. UAV Cánh bằng (Prandtl)",
            FlyingVehicleKind::MicroDuckJetpack => "6. MicroDuck Tên lửa (4 TVC)",
            FlyingVehicleKind::MicroDuckWings => "7. MicroDuck Vỗ cánh",
            FlyingVehicleKind::MicroDuckCopter => "8. MicroDuck Chong chóng",
        }
    }

    pub fn short_label(&self) -> &'static str {
        match self {
            FlyingVehicleKind::RocketHopper => "Tên lửa",
            FlyingVehicleKind::QuadcopterDrone => "Drone 4 cánh",
            FlyingVehicleKind::NasaIngenuityCoaxial => "NASA Đồng trục",
            FlyingVehicleKind::SingleRotorHelicopter => "Trực thăng",
            FlyingVehicleKind::FixedWingUav => "UAV Cánh bằng",
            FlyingVehicleKind::MicroDuckJetpack => "Duck Tên lửa",
            FlyingVehicleKind::MicroDuckWings => "Duck Vỗ cánh",
            FlyingVehicleKind::MicroDuckCopter => "Duck Chong chóng",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FemSubTab {
    GeometryMaterial,
    LoadsCoupling,
    DiagramsModal,
    OptimizeDfsph,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RightPanelMode {
    Inspector,
    Analytics,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GizmoAxis {
    X,
    Y,
    Z,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MouseTool {
    SelectGizmo,
    GrabThrow,
    PlaceBlock,
}

#[derive(Clone, Copy, Debug)]
pub struct FxParticle {
    pub pos: Vec3,
    pub vel: Vec3,
    pub age: f32,
    pub max_age: f32,
    pub size: f32,
    pub is_spark: bool,
}

#[derive(Component)]
pub struct FxParticleEntity {
    pub slot: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LeftTab {
    Scenarios,
    Sandbox,
    Controls,
    Environment,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RightTab {
    Overview,
    Plots,
    Impacts,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CameraPreset {
    DefaultOverview,
    Side2D,
    TopDown,
    WaterPoolClose,
    WheelTrack,
    MicroDuckClose,
    RoomHvacOverview,
    ThermoLabClose,
    FemLabClose,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExperimentPreset {
    EmptySandbox,
    ProjectileWind,
    VacuumGalileo,
    HertzGlassFracture,
    MagnusCurve,
    XpbdSoftBodyLab,
    SphWaterPool,
    PacejkaWheelLab,
    RocketHopper,
    QuadcopterWindLab,
    MicroDuckJetpack,
    MicroDuckBambooCopter,
    MicroDuckWingsGlider,
    RoomFansCfd,
    ThermoPressureLab,
    FemStructureLab,
    FullSandbox,
}

impl ExperimentPreset {
    pub const ALL: [ExperimentPreset; 17] = [
        ExperimentPreset::EmptySandbox,
        ExperimentPreset::ProjectileWind,
        ExperimentPreset::VacuumGalileo,
        ExperimentPreset::HertzGlassFracture,
        ExperimentPreset::MagnusCurve,
        ExperimentPreset::XpbdSoftBodyLab,
        ExperimentPreset::SphWaterPool,
        ExperimentPreset::PacejkaWheelLab,
        ExperimentPreset::RocketHopper,
        ExperimentPreset::QuadcopterWindLab,
        ExperimentPreset::MicroDuckJetpack,
        ExperimentPreset::MicroDuckBambooCopter,
        ExperimentPreset::MicroDuckWingsGlider,
        ExperimentPreset::RoomFansCfd,
        ExperimentPreset::ThermoPressureLab,
        ExperimentPreset::FemStructureLab,
        ExperimentPreset::FullSandbox,
    ];

    pub fn title(&self) -> &'static str {
        match self {
            ExperimentPreset::EmptySandbox => "0. Trang trống (Sandbox)",
            ExperimentPreset::ProjectileWind => "1. Ném xiên & Gió 3D",
            ExperimentPreset::VacuumGalileo => "2. Chân không Galileo",
            ExperimentPreset::HertzGlassFracture => "3. Vỡ Thủy tinh & Mỏi",
            ExperimentPreset::MagnusCurve => "4. Xoáy bóng Magnus",
            ExperimentPreset::XpbdSoftBodyLab => "5. Bóng mềm XPBD",
            ExperimentPreset::SphWaterPool => "6. Hồ nước DFSPH (2.016 hạt)",
            ExperimentPreset::PacejkaWheelLab => "7. Bánh xe Pacejka",
            ExperimentPreset::RocketHopper => "8. Khối Tên lửa (Bay & AoA)",
            ExperimentPreset::QuadcopterWindLab => "9. Drone 4 cánh (Hầm gió CFD)",
            ExperimentPreset::MicroDuckJetpack => "10. MicroDuck · 4 Tên lửa",
            ExperimentPreset::MicroDuckBambooCopter => "11. MicroDuck · Chong chóng tre",
            ExperimentPreset::MicroDuckWingsGlider => "12. MicroDuck · Cánh Robot Cam",
            ExperimentPreset::RoomFansCfd => "13. Phòng & Quạt (CFD Kín/Hở)",
            ExperimentPreset::ThermoPressureLab => "14. Tên lửa · Áp suất & Nhiệt De Laval",
            ExperimentPreset::FemStructureLab => "15. Kết cấu FEM · Dầm/Khung & Von Mises",
            ExperimentPreset::FullSandbox => "16. Tổng hợp (Tất cả)",
        }
    }

    pub fn desc(&self) -> &'static str {
        match self {
            ExperimentPreset::EmptySandbox => {
                "Sàn phẳng sạch không vật thể — tự do tạo khối, chọn Gizmo 3D hoặc bật Drone / Tên lửa"
            }
            ExperimentPreset::ProjectileWind => {
                "So sánh cao su & thủy tinh dưới lớp biên gió Shear + nhiễu loạn 3D"
            }
            ExperimentPreset::VacuumGalileo => {
                "Kiểm chứng bảo toàn cơ năng E = K + U và quỹ đạo parabol chân không (rho = 0)"
            }
            ExperimentPreset::HertzGlassFracture => {
                "Ném đập tường bê tông, đo ứng suất Hertz & rạn nứt mỏi Weibull"
            }
            ExperimentPreset::MagnusCurve => {
                "Bóng xoáy ngang wy = 50 rad/s tự bẻ cong quỹ đạo trong không khí"
            }
            ExperimentPreset::XpbdSoftBodyLab => {
                "Thả & ném bóng mềm biến dạng đàn hồi–dẻo bảo toàn thể tích"
            }
            ExperimentPreset::SphWaterPool => {
                "Bể nước 2.016 hạt SPH đa luồng (Rayon): cao su nổi, thủy tinh chìm, sóng & bọt nước"
            }
            ExperimentPreset::PacejkaWheelLab => {
                "Thử nghiệm ga, phanh gấp, đốt lốp (tia lửa) & tỷ lệ trượt dọc Pacejka"
            }
            ExperimentPreset::RocketHopper => {
                "Khối 6-DOF có tên lửa dưới + ngang, vây ổn định AoA, dòng khí CFD & PID"
            }
            ExperimentPreset::QuadcopterWindLab => {
                "Drone 4 cánh 6-DOF (M1–M4) bay trong gió thẳng 1 hướng: tách dòng, xoáy Kármán & downwash cánh quạt"
            }
            ExperimentPreset::MicroDuckJetpack => {
                "CAD 1:1 (15 link, 14 khớp PID XL330) + 4 tên lửa (2 chân + 2 lưng) — đứng PID rồi bấm Cất cánh"
            }
            ExperimentPreset::MicroDuckBambooCopter => {
                "Bài toán riêng Chong chóng tre trên đỉnh đầu (tắt 4 tên lửa) — kiểm chứng lực nâng theo ρ, Ground Effect & lái RC"
            }
            ExperimentPreset::MicroDuckWingsGlider => {
                "Cánh vịt gọn (không đuôi) chuyên đập cánh hãm rơi & điều hướng hạ cánh — hoặc ghép với Tên lửa / Chong chóng"
            }
            ExperimentPreset::RoomFansCfd => {
                "Mô phỏng khí động học Navier-Stokes 3D cho Quạt trần & Quạt cây trong phòng kín, phòng có cửa sổ hoặc không gian tự vẽ"
            }
            ExperimentPreset::ThermoPressureLab => {
                "Mô phỏng áp suất buồng đốt Pc, loa phụt siêu thanh De Laval (Mach Diamonds / Xòe chuông), truyền nhiệt vách Bartz, làm mát tái sinh & Max-Q trên Tên lửa"
            }
            ExperimentPreset::FemStructureLab => {
                "Phân tích phần tử hữu hạn (FEM Timoshenko f64) cho Dầm công-xôn, Dầm gối đơn, Khung cổng & Cầu dàn Pratt: độ võng, bản đồ ứng suất Von Mises, hệ số an toàn & phá hủy vật liệu"
            }
            ExperimentPreset::FullSandbox => {
                "Bật toàn bộ: Drone, Tên lửa, 2 bóng cứng, XPBD, bánh xe, hồ nước SPH & tường chắn"
            }
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct PlotSample {
    pub t: f32,
    pub rubber_y: f32,
    pub glass_y: f32,
    pub soft_y: f32,
    pub rubber_v: f32,
    pub glass_v: f32,
    pub energy_k: f32,
    pub energy_u: f32,
    pub energy_total: f32,
    pub wheel_vx: f32,
    pub wheel_vrim: f32,
    pub wheel_slip_pct: f32,
    pub rocket_y: f32,
    pub rocket_fuel: f32,
    pub rocket_thrust: f32,
    pub drone_y: f32,
    pub drone_power_w: f32,
    pub duck_y: f32,
    pub duck_rms_err_deg: f32,
    pub duck_torque_nm: f32,
    pub duck_thrust_n: f32,
    // Do thi lich su Phong CFD & Dau do 3D
    pub room_avg_t: f32,
    pub room_min_t: f32,
    pub room_max_t: f32,
    pub room_ach: f32,
    pub room_avg_rh: f32,
    pub room_dp_pa: f32,
    pub probe0_speed: f32,
    pub probe0_temp: f32,
    // Do thi lich su Nhiet - Ap suat Ten lua De Laval
    pub rocket_pc_bar: f32,
    pub rocket_wall_in_k: f32,
    pub rocket_wall_out_k: f32,
    pub rocket_thermal_stress_mpa: f32,
    pub rocket_max_q_kpa: f32,
}

pub struct SimState {
    pub world: PhysicsCore,
    pub rubber_handle: RigidBodyHandle,
    pub glass_handle: RigidBodyHandle,

    pub rubber_trail: Vec<Vec3>,
    pub glass_trail: Vec<Vec3>,
    pub soft_trail: Vec<Vec3>,
    pub rocket_trail: Vec<Vec3>,
    pub drone_trail: Vec<Vec3>,
    pub duck_trail: Vec<Vec3>,
    pub wheel_skid_marks: Vec<(Vec3, Vec3)>,
    last_skid_pos: Option<Vec3>,
    pub plot_history: Vec<PlotSample>,
    last_plot_time: f32,

    // UI Studio Shell (Activity Rail + Collapsible Drawers)
    pub ui_theme_applied: bool,
    pub left_tab: LeftTab,
    pub right_tab: RightTab,
    pub active_experiment: ExperimentPreset,
    pub active_section: Option<WorkspaceSection>,
    pub right_panel_open: bool,
    pub right_panel_mode: RightPanelMode,
    pub show_left_panel: bool,
    pub show_right_panel: bool,
    pub show_scenarios_drawer: bool,
    pub show_env_drawer: bool,
    pub show_analytics_drawer: bool,
    pub map_preset: MapPreset,
    pub ground_surface: GroundSurface,

    // Chon vat the 3D & Transform Gizmo (keo truc X/Y/Z)
    pub mouse_tool: MouseTool,
    pub selected_object: SelectedObject,
    pub active_gizmo_axis: Option<GizmoAxis>,
    pub hovered_gizmo_axis: Option<GizmoAxis>,
    pub gizmo_drag_start_obj_pos: Vec3,
    pub gizmo_drag_start_param: f32,

    // He thong hat 3D (khoi dong co ten lua, tia lua va cham / dot lop)
    pub fx_particles: Vec<FxParticle>,
    pub last_impact_fx_count: usize,
    pub is_running: bool,
    pub step_once_requested: bool,
    pub is_vacuum: bool,
    pub time_scale: f32,
    pub accumulator: f32,
    pub reset_generation: u64,
    pub camera_preset_request: Option<CameraPreset>,

    // Bat/tat tung doi tuong vat ly de lam sach tung bai toan
    pub enable_rubber: bool,
    pub enable_glass: bool,
    pub enable_soft_body: bool,
    pub enable_wheel: bool,
    pub enable_rocket: bool,
    pub enable_drone: bool,
    pub enable_duck: bool,

    // Cong tac bat/tat tung luc vat ly
    pub enable_gravity: bool,
    pub enable_drag: bool,
    pub enable_wind: bool,
    pub enable_magnus: bool,
    pub enable_buoyancy: bool,
    pub enable_friction: bool,

    // Lop hien thi 3D & cac duong quy dao tham chieu + mask gio 3D
    pub show_grid: bool,
    pub show_trails: bool,
    pub show_no_force_line: bool,
    pub show_custom_trajectory: bool,
    /// true: Custom Quy dao tu dong tinh theo cac luc dang chon; false: chon bo luc rieng de so sanh
    pub custom_traj_follow_live: bool,
    pub custom_traj_gravity: bool,
    pub custom_traj_drag: bool,
    pub custom_traj_wind: bool,
    pub custom_traj_magnus: bool,
    pub custom_traj_buoyancy: bool,
    pub custom_traj_friction: bool,
    pub custom_traj_max_bounces: usize,
    pub show_vectors: bool,
    pub show_force_labels: bool,
    pub show_throw_vector: bool,
    pub show_wind_mask: bool,
    pub show_cfd_streamlines: bool,
    pub show_rotor_downwash: bool,
    pub show_impacts: bool,

    // Khí quyển đa hành tinh ISA & trường gió 3D (Shear, 3D Curl, 1-Cosine Gust, Thermals, Orbital J2)
    pub planet: PlanetAtmosphere,
    pub gravity_y: f32,
    pub temperature_c: f32,
    pub air_density: f32,
    pub wind_flow_mode: WindFlowMode,
    pub wind_speed: f32,
    pub wind_azimuth_deg: f32,
    pub wind_elevation_deg: f32,
    pub enable_wind_shear: bool,
    pub turbulence_intensity: f32,
    pub vortex_strength: f32,
    pub vortex_radius: f32,
    pub gust_enabled: bool,
    pub gust_amplitude_mps: f32,
    pub gust_length_m: f32,
    pub gust_trigger_time: f32,
    pub gust_azimuth_deg: f32,
    pub gust_wave_speed_mps: f32,
    pub thermal_enabled: bool,
    pub thermal_center_x: f32,
    pub thermal_center_z: f32,
    pub thermal_max_updraft_mps: f32,
    pub thermal_radius_m: f32,
    pub enable_orbital_gravity: bool,
    pub orbital_latitude_deg: f32,
    pub orbital_altitude_offset_km: f32,
    /// Bật bộ giải lưới 3D Navier–Stokes CFD thực (tương tác 2 chiều tường chắn gió & xoáy Kármán)
    pub enable_cfd_solver: bool,
    /// Bật cảm biến hàng không có nhiễu thật (IMU + Baro + GPS 12.5Hz + Bộ lọc) cho Drone & Tên lửa
    pub enable_noisy_sensors: bool,
    pub sensor_noise_scale: f32,
    pub ground_restitution: f32,
    pub ground_friction: f32,

    // Thong so nem bang LUC + huong 3D + xoay Magnus
    pub start_height: f32,
    pub throw_force: f32,
    pub throw_duration: f32,
    pub throw_azimuth_deg: f32,
    pub throw_elevation_deg: f32,
    pub spin_y_rad_s: f32,
    pub spin_z_rad_s: f32,

    // Thong so 2 bong cung
    pub is_hollow_balls: bool,
    pub surface_roughness: f32,
    pub rubber_mass: f32,
    pub rubber_restitution: f32,
    pub rubber_friction: f32,

    pub glass_mass: f32,
    pub glass_restitution: f32,
    pub glass_friction: f32,
    pub glass_uts_mpa: f32,

    // Thong so Bong Mem XPBD (Dan hoi - Deo)
    pub soft_mass: f32,
    pub soft_stiffness: f32,
    pub soft_yield_strain: f32,
    pub soft_plasticity: f32,

    // Thong so Banh xe lan Pacejka
    pub wheel_radius: f32,
    pub wheel_mass: f32,
    pub wheel_drive_torque: f32,
    pub wheel_brake_torque: f32,
    pub wheel_grip_mu: f32,
    pub wheel_drop_height: f32,

    // Thong so Khoi Robot Ten lua (Rocket Hopper)
    pub rocket_dry_mass: f32,
    pub rocket_fuel_mass: f32,
    pub rocket_isp: f32,
    pub rocket_main_thrust: f32,
    pub rocket_side_thrust: f32,
    pub rocket_side_lever_y: f32,
    pub rocket_attitude_pid: bool,
    pub rocket_altitude_hold: bool,
    pub rocket_position_hold_x: bool,
    pub rocket_target_alt: f32,
    pub rocket_target_x: f32,
    pub rocket_manual_main: f32,
    pub rocket_manual_side: f32,

    // Thông số Drone 4 cánh 6-DOF (Quadcopter)
    pub drone_mass: f32,
    pub drone_pos_hold: bool,
    pub drone_alt_hold: bool,
    pub drone_ground_effect: bool,
    pub drone_target_x: f32,
    pub drone_target_y: f32,
    pub drone_target_z: f32,
    pub drone_target_yaw_deg: f32,
    pub drone_failed_motor: Option<usize>,

    // Thông số MicroDuck CAD 1:1 — 15 link / 14 khớp PID + 2 tên lửa chân + 2 tên lửa lưng
    pub duck_cad: Option<DuckCadAssembly>,
    pub duck_cfg: MicroDuckConfig,
    pub duck_status_msg: String,
    pub duck_mode: DuckControlMode,
    pub duck_manual_boot: f32,
    pub duck_manual_back: f32,
    pub duck_manual_bamboo: f32,
    pub duck_failed_thruster: Option<usize>,
    pub duck_failed_joint: Option<usize>,
    pub duck_manual_targets_deg: [f32; DUCK_NUM_JOINTS],
    pub duck_head_yaw_deg: f32,
    pub duck_head_pitch_deg: f32,
    pub duck_head_roll_deg: f32,
    /// Lenh giu nut tu Bo dieu khien RC tren man hinh (cong hop voi ban phim WASD/U-J/Q-E)
    pub duck_walk_until: f32,
    pub duck_ui_cmd_fwd: f32,
    pub duck_ui_cmd_right: f32,
    pub duck_ui_cmd_turn: f32,
    pub duck_ui_cmd_alt: f32,
    /// Trim điều khiển bay 2 chiều thực cho UAV Cánh bằng / Trực thăng 1 cánh / NASA Ingenuity
    pub flight_pitch_trim: f32,
    pub flight_roll_trim: f32,
    pub flight_yaw_trim: f32,
    pub flight_throttle_trim: f32,
    pub duck_follow_camera: bool,
    pub duck_onnx_policies: Vec<String>,
    pub duck_onnx_policy: String,
    pub duck_last_wind_cal: WindCalibrationMetrics,
    pub duck_sync_banner: String,
    pub flight_clip_recording: bool,
    pub flight_clip_name: String,
    pub flight_clip_frames: Vec<FlightClipFrame>,
    pub flight_clip_origin_bevy: Vector<f32>,
    pub flight_clip_elapsed_s: f32,
    pub flight_clip_sample_acc_s: f32,
    pub flight_clip_status: String,

    // Gazebo Sandbox: Chon khoi, dat khoi, cam keo & nem bang chuot trai
    pub spawn_shape: PrimitiveShape,
    pub spawn_material: PrimitiveMaterial,
    pub spawn_size: f32,
    pub spawn_is_static: bool,
    pub place_mode_active: bool,
    pub continuous_place: bool,
    pub ghost_place_pos: Option<Vec3>,
    pub grabbed_body: Option<RigidBodyHandle>,
    pub grab_distance: f32,
    pub grab_target_pos: Option<Vec3>,
    pub hovered_body: Option<RigidBodyHandle>,
    pub clear_sandbox_requested: bool,
    /// Luu bo cuc cac khoi da dung de giu nguyen & khoi phuc khi bam Nem lai (R)
    pub saved_sandbox_blocks: Vec<SavedSandboxBlock>,

    // Mo phong Khong gian Phong Kin/Ho & Quat tran / Quat cay (CFD 3D)
    pub room_show_thermal_panel: bool,
    pub room_floor_style: RoomFloorStyle,
    pub room_cfd_quality: CfdGridQuality,
    pub room_heatmap_field: CfdHeatmapField,
    pub room_heatmap_dual: bool,
    pub flying_vehicle: FlyingVehicleKind,
    pub fem_sub_tab: FemSubTab,

    // Gói 8 — Phòng thí nghiệm Tự động (Quét tham số, Bảng kiểm nghiệm giải tích & Tua thời gian Replay)
    pub sweep_kind: crate::physics::lab_suite::ParameterSweepKind,
    pub sweep_start: f32,
    pub sweep_end: f32,
    pub sweep_steps: usize,
    pub sweep_result: Option<crate::physics::lab_suite::ParameterSweepResult>,
    pub benchmark_result: Option<crate::physics::lab_suite::BenchmarkSuiteResult>,
    pub replay: crate::physics::lab_suite::ReplayBuffer,
    pub show_replay_bar: bool,
    // Giam sat hieu nang thoi gian thuc (FPS / frame ms) & tiet luu heatmap tranh lag
    pub live_fps: f32,
    pub live_frame_ms: f32,
    pub heatmap_frame_div: u32,
    pub room_heatmap_vertical: bool,
    pub room_heatmap_alpha: f32,
    pub room_show_colorbar: bool,
    pub fem_show_moment_3d: bool,
    pub air_probes: Vec<AirProbe>,
    pub room_undo_stack: Vec<crate::physics::solvers::room_hvac::RoomHvacSystem>,
    pub room_redo_stack: Vec<crate::physics::solvers::room_hvac::RoomHvacSystem>,
    pub io_status_msg: String,

    // Thong so Lo xo - Giam chan Sandbox (Hooke + Kelvin-Voigt)
    pub spring_stiffness_k: f32,
    pub spring_damping_c: f32,
    pub spring_max_tension_n: f32,

    pub room_sketch_tool: RoomSketchTool,
    pub room_sketch_drag_start: Option<[f32; 2]>,
    pub room_draw_wall_height_m: f32,
    pub room_xray_walls: bool,
    pub room_show_tracers: bool,
    pub room_tracer_count: usize,
    pub room_show_fan_streamlines: bool,
    pub room_show_window_streamlines: bool,
    pub room_show_slice_vectors: bool,
    pub room_show_vertical_slice: bool,
    pub room_color_by_temp: bool,
    pub room_slice_y_m: f32,
    pub room_tracers: Vec<AirTracer>,
    pub last_room_geo_version: u64,
    pub last_room_fan_version: u64,
    pub last_room_xray_walls: bool,
    pub last_room_floor_style: RoomFloorStyle,
    pub last_room_floor_surface: GroundSurface,
    pub tracer_rng: u64,
}

impl SimState {
    pub fn new() -> Self {
        let (duck_cfg, cfg_msg) = MicroDuckConfig::load_default();
        let (duck_cad, cad_msg) = match load_microduck_cad_assembly(&duck_cfg) {
            Ok(asm) => {
                let msg = format!(
                    "{} | CAD: {} mesh, {} tam giac, {:.4} kg",
                    cfg_msg, asm.loaded_geom_count, asm.total_triangles, asm.xml_total_mass_kg
                );
                (Some(asm), msg)
            }
            Err(e) => (None, format!("{} | [WARN] CAD STL: {}", cfg_msg, e)),
        };

        let mut state = Self {
            world: PhysicsCore::new(
                Environment::earth_with_wind(-8.0, 0.0),
                0.002,
                MapPreset::FlatGround,
            ),
            rubber_handle: RigidBodyHandle::invalid(),
            glass_handle: RigidBodyHandle::invalid(),
            rubber_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            glass_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            soft_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            rocket_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            drone_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            duck_trail: Vec::with_capacity(MAX_TRAIL_POINTS),
            wheel_skid_marks: Vec::new(),
            last_skid_pos: None,
            plot_history: Vec::with_capacity(MAX_PLOT_SAMPLES),
            last_plot_time: -1.0,

            ui_theme_applied: false,
            left_tab: LeftTab::Scenarios,
            right_tab: RightTab::Overview,
            active_experiment: ExperimentPreset::ProjectileWind,
            active_section: Some(WorkspaceSection::Objects),
            right_panel_open: false,
            right_panel_mode: RightPanelMode::Inspector,
            show_left_panel: false,
            show_right_panel: false,
            show_scenarios_drawer: false,
            show_env_drawer: false,
            show_analytics_drawer: false,
            map_preset: MapPreset::FlatGround,
            ground_surface: GroundSurface::Concrete,
            mouse_tool: MouseTool::SelectGizmo,
            selected_object: SelectedObject::None,
            active_gizmo_axis: None,
            hovered_gizmo_axis: None,
            gizmo_drag_start_obj_pos: Vec3::ZERO,
            gizmo_drag_start_param: 0.0,
            fx_particles: Vec::with_capacity(256),
            last_impact_fx_count: 0,
            is_running: false,
            step_once_requested: false,
            is_vacuum: false,
            time_scale: 1.0,
            accumulator: 0.0,
            reset_generation: 0,
            camera_preset_request: None,

            enable_rubber: true,
            enable_glass: true,
            enable_soft_body: false,
            enable_wheel: false,
            enable_rocket: false,
            enable_drone: false,
            enable_duck: false,

            enable_gravity: true,
            enable_drag: true,
            enable_wind: true,
            enable_magnus: true,
            enable_buoyancy: true,
            enable_friction: true,

            show_grid: true,
            show_trails: true,
            show_no_force_line: true,
            show_custom_trajectory: true,
            custom_traj_follow_live: true,
            custom_traj_gravity: true,
            custom_traj_drag: false,
            custom_traj_wind: false,
            custom_traj_magnus: false,
            custom_traj_buoyancy: false,
            custom_traj_friction: true,
            custom_traj_max_bounces: 5,
            show_vectors: true,
            show_force_labels: true,
            show_throw_vector: true,
            show_wind_mask: false,
            show_cfd_streamlines: false,
            show_rotor_downwash: true,
            show_impacts: true,

            planet: PlanetAtmosphere::Earth,
            gravity_y: -9.81,
            temperature_c: 20.0,
            air_density: 1.225,
            wind_flow_mode: WindFlowMode::Laminar,
            wind_speed: 8.0,
            wind_azimuth_deg: 180.0,
            wind_elevation_deg: 0.0,
            enable_wind_shear: false,
            turbulence_intensity: 0.0,
            vortex_strength: 10.5,
            vortex_radius: 1.8,
            gust_enabled: false,
            gust_amplitude_mps: 12.0,
            gust_length_m: 4.5,
            gust_trigger_time: -100.0,
            gust_azimuth_deg: 90.0,
            gust_wave_speed_mps: 8.0,
            thermal_enabled: false,
            thermal_center_x: 1.5,
            thermal_center_z: 0.0,
            thermal_max_updraft_mps: 4.5,
            thermal_radius_m: 2.8,
            enable_orbital_gravity: false,
            orbital_latitude_deg: 21.0,
            orbital_altitude_offset_km: 0.0,
            enable_cfd_solver: true,
            enable_noisy_sensors: true,
            sensor_noise_scale: 1.0,
            ground_restitution: 0.78,
            ground_friction: 0.75,

            start_height: 4.0,
            throw_force: 55.0,
            throw_duration: 0.15,
            throw_azimuth_deg: 0.0,
            throw_elevation_deg: 25.0,
            spin_y_rad_s: 0.0,
            spin_z_rad_s: 0.0,

            is_hollow_balls: true,
            surface_roughness: 0.002,
            rubber_mass: 0.8,
            rubber_restitution: 0.76,
            rubber_friction: 0.75,

            glass_mass: 1.6,
            glass_restitution: 0.55,
            glass_friction: 0.25,
            glass_uts_mpa: 160.0,

            soft_mass: 0.9,
            soft_stiffness: 220.0,
            soft_yield_strain: 0.16,
            soft_plasticity: 0.30,

            wheel_radius: 0.32,
            wheel_mass: 12.0,
            wheel_drive_torque: 32.0,
            wheel_brake_torque: 0.0,
            wheel_grip_mu: 1.0,
            wheel_drop_height: 0.32,

            rocket_dry_mass: 8.0,
            rocket_fuel_mass: 6.0,
            rocket_isp: 100.0,
            rocket_main_thrust: 240.0,
            rocket_side_thrust: 85.0,
            rocket_side_lever_y: 0.0,
            rocket_attitude_pid: true,
            rocket_altitude_hold: true,
            rocket_position_hold_x: true,
            rocket_target_alt: 3.5,
            rocket_target_x: 2.5,
            rocket_manual_main: 0.0,
            rocket_manual_side: 0.0,

            drone_mass: 2.4,
            drone_pos_hold: true,
            drone_alt_hold: true,
            drone_ground_effect: true,
            drone_target_x: 2.2,
            drone_target_y: 2.6,
            drone_target_z: 0.0,
            drone_target_yaw_deg: 0.0,
            drone_failed_motor: None,

            duck_cad,
            duck_cfg,
            duck_status_msg: cad_msg,
            duck_mode: DuckControlMode::JetpackFlight,
            duck_manual_boot: 0.0,
            duck_manual_back: 0.0,
            duck_manual_bamboo: 0.0,
            duck_failed_thruster: None,
            duck_failed_joint: None,
            duck_manual_targets_deg: [0.0; DUCK_NUM_JOINTS],
            duck_head_yaw_deg: 0.0,
            duck_head_pitch_deg: 0.0,
            duck_head_roll_deg: 0.0,
            duck_walk_until: 0.0,
            duck_ui_cmd_fwd: 0.0,
            duck_ui_cmd_right: 0.0,
            duck_ui_cmd_turn: 0.0,
            duck_ui_cmd_alt: 0.0,
            flight_pitch_trim: 0.0,
            flight_roll_trim: 0.0,
            flight_yaw_trim: 0.0,
            flight_throttle_trim: 0.55,
            duck_follow_camera: true,
            duck_onnx_policies: discover_onnx_policies(),
            duck_onnx_policy: "velstand".to_string(),
            duck_last_wind_cal: WindCalibrationMetrics::default(),
            duck_sync_banner: "Sẵn sàng kiểm nghiệm gió & xuất desktop_physics_profile.json"
                .to_string(),
            flight_clip_recording: false,
            flight_clip_name: "maneuver_01".to_string(),
            flight_clip_frames: Vec::new(),
            flight_clip_origin_bevy: vector![0.0, 0.138, 0.0],
            flight_clip_elapsed_s: 0.0,
            flight_clip_sample_acc_s: 0.0,
            flight_clip_status: "Chưa ghi clip bay thật (50 Hz Rapier3D)".to_string(),

            spawn_shape: PrimitiveShape::Cube,
            spawn_material: PrimitiveMaterial::Wood,
            spawn_size: 0.42,
            spawn_is_static: false,
            place_mode_active: false,
            continuous_place: true,
            ghost_place_pos: None,
            grabbed_body: None,
            grab_distance: 6.0,
            grab_target_pos: None,
            hovered_body: None,
            clear_sandbox_requested: false,
            saved_sandbox_blocks: Vec::new(),

            room_show_thermal_panel: true,
            room_floor_style: RoomFloorStyle::MatchGroundSurface,
            room_cfd_quality: CfdGridQuality::Standard,
            room_heatmap_field: CfdHeatmapField::Off,
            room_heatmap_dual: false,
            flying_vehicle: FlyingVehicleKind::RocketHopper,
            fem_sub_tab: FemSubTab::GeometryMaterial,

            sweep_kind: crate::physics::lab_suite::ParameterSweepKind::FemLoadVsDeflection,
            sweep_start: 0.0,
            sweep_end: 160.0,
            sweep_steps: 17,
            sweep_result: None,
            benchmark_result: None,
            replay: crate::physics::lab_suite::ReplayBuffer::default(),
            show_replay_bar: true,
            live_fps: 60.0,
            live_frame_ms: 16.6,
            heatmap_frame_div: 0,
            room_heatmap_vertical: false,
            room_heatmap_alpha: 0.58,
            room_show_colorbar: true,
            fem_show_moment_3d: true,
            air_probes: vec![AirProbe {
                name: "Đầu dò #1 (Giữa phòng)".to_string(),
                enabled: true,
                pos: Vec3::new(2.4, 1.25, 0.0),
                live_vel: Vec3::ZERO,
                live_speed_mps: 0.0,
                live_temp_c: 26.0,
                live_rh_pct: 60.0,
                live_dp_pa: 0.0,
                live_vorticity: 0.0,
                live_pmv: 0.0,
                live_ppd_pct: 5.0,
                live_dr_pct: 0.0,
                live_co2_ppm: 420.0,
                live_age_s: 0.0,
            }],
            room_undo_stack: Vec::new(),
            room_redo_stack: Vec::new(),
            io_status_msg: String::new(),

            spring_stiffness_k: 120.0,
            spring_damping_c: 4.5,
            spring_max_tension_n: 350.0,

            room_sketch_tool: RoomSketchTool::DrawWall,
            room_sketch_drag_start: None,
            room_draw_wall_height_m: 2.0,
            room_xray_walls: true,
            room_show_tracers: true,
            room_tracer_count: 320,
            room_show_fan_streamlines: true,
            room_show_window_streamlines: true,
            room_show_slice_vectors: true,
            room_show_vertical_slice: false,
            room_color_by_temp: false,
            room_slice_y_m: 1.15,
            room_tracers: Vec::with_capacity(800),
            last_room_geo_version: 0,
            last_room_fan_version: 0,
            last_room_xray_walls: true,
            last_room_floor_style: RoomFloorStyle::MatchGroundSurface,
            last_room_floor_surface: GroundSurface::Concrete,
            tracer_rng: 0x9E37_79B9_7F4A_7C15,
        };
        // Mặc định khởi động vào Trang trống (sạch sẽ, nhẹ FPS, không chồng chất vật thể!)
        state.apply_experiment(ExperimentPreset::EmptySandbox);
        state.active_section = Some(WorkspaceSection::Scenarios);
        state
    }

    /// Xóa sạch các mô-đun đối tượng cũ trước khi mở tab/bài toán mới để KHÔNG BAO GIỜ bị lưu hình chồng chéo giữa các tab!
    pub fn clear_all_scene_modules(&mut self) {
        self.is_running = false;
        self.replay.scrubbing = false;
        self.enable_rubber = false;
        self.enable_glass = false;
        self.enable_soft_body = false;
        self.enable_wheel = false;
        self.enable_rocket = false;
        self.enable_drone = false;
        self.enable_duck = false;
        self.world.fluid.enabled = false;
        self.world.room.enabled = false;
        self.world.room.bump_geometry();
        self.world.room.bump_fans();
        self.world.thermo.enabled = false;
        self.world.fem.enabled = false;
        self.map_preset = MapPreset::FlatGround;
        self.selected_object = SelectedObject::None;
        self.active_gizmo_axis = None;
    }

    /// Kích hoạt 1 trong 8 Thiết bị bay với thông số vật lý thực riêng biệt (xóa sạch vật thể cũ)
    pub fn apply_flying_vehicle(&mut self, kind: FlyingVehicleKind) {
        self.clear_all_scene_modules();
        self.flying_vehicle = kind;
        self.flight_pitch_trim = 0.0;
        self.flight_roll_trim = 0.0;
        self.flight_yaw_trim = 0.0;
        self.flight_throttle_trim = 0.55;
        self.is_vacuum = false;
        self.gravity_y = -9.81;
        self.air_density = 1.225;
        self.enable_gravity = true;
        self.enable_drag = true;
        self.enable_wind = true;
        self.show_vectors = true;
        self.show_trails = true;
        self.show_rotor_downwash = true;

        match kind {
            FlyingVehicleKind::RocketHopper => {
                self.enable_rocket = true;
                self.world.thermo.enabled = true;
                self.world.thermo.couple_to_rocket_thrust = true;
                self.rocket_dry_mass = 8.0;
                self.rocket_fuel_mass = 6.0;
                self.rocket_target_alt = 4.2;
                self.rocket_target_x = 1.5;
                self.selected_object = SelectedObject::Rocket;
                self.camera_preset_request = Some(CameraPreset::ThermoLabClose);
            }
            FlyingVehicleKind::QuadcopterDrone => {
                self.enable_drone = true;
                self.drone_mass = 2.4;
                self.drone_alt_hold = true;
                self.drone_pos_hold = true;
                self.drone_ground_effect = true;
                self.drone_target_x = 1.5;
                self.drone_target_y = 2.6;
                self.drone_target_z = 0.0;
                self.selected_object = SelectedObject::Drone;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            FlyingVehicleKind::NasaIngenuityCoaxial => {
                // Trực thăng đồng trục NASA Ingenuity (m=1.8 kg, 2 tầng cánh 1.2m ngược chiều, g_Mars hoặc Trái đất!)
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = false;
                self.duck_cfg.back_enabled = false;
                self.duck_cfg.wings_enabled = false;
                self.duck_cfg.bamboo_enabled = true;
                self.duck_cfg.bamboo_coaxial = true;
                self.duck_cfg.bamboo_rotor_radius_m = 0.24;
                self.duck_cfg.bamboo_max_rpm = 12500.0;
                self.duck_cfg.bamboo_ground_effect = true;
                self.duck_cfg.enable_altitude_hold = true;
                self.duck_cfg.enable_position_hold = true;
                self.duck_cfg.spawn_y_m = 0.20;
                self.duck_cfg.target_y_m = 2.4;
                self.duck_mode = DuckControlMode::BambooCopterFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            FlyingVehicleKind::SingleRotorHelicopter => {
                // Trực thăng đơn cánh: mô-men phản lực xoay Yaw rõ rệt từ cánh quạt đơn!
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = false;
                self.duck_cfg.back_enabled = false;
                self.duck_cfg.wings_enabled = false;
                self.duck_cfg.bamboo_enabled = true;
                self.duck_cfg.bamboo_coaxial = false;
                self.duck_cfg.bamboo_rotor_radius_m = 0.21;
                self.duck_cfg.bamboo_max_rpm = 14000.0;
                self.duck_cfg.bamboo_ground_effect = true;
                self.duck_cfg.enable_altitude_hold = true;
                self.duck_cfg.enable_position_hold = true;
                self.duck_cfg.spawn_y_m = 0.20;
                self.duck_cfg.target_y_m = 2.0;
                self.duck_mode = DuckControlMode::BambooCopterFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            FlyingVehicleKind::FixedWingUav => {
                // UAV Cánh bằng Prandtl Airfoil: cần tốc độ gió đối lưu / lực đẩy ngang để sinh lực nâng C_L(α)
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = false;
                self.duck_cfg.back_enabled = true;
                self.duck_cfg.bamboo_enabled = false;
                self.duck_cfg.wings_enabled = true;
                self.duck_cfg.wings_auto_spread = false;
                self.duck_cfg.wings_spread_deg = 90.0;
                self.duck_cfg.wings_enable_flap = false;
                self.duck_cfg.wings_area_each_m2 = 0.055;
                self.duck_cfg.wings_chord_m = 0.11;
                self.duck_cfg.wings_aspect_ratio = 5.2;
                self.duck_cfg.wings_incidence_deg = 10.0;
                self.duck_cfg.wings_dihedral_deg = 8.0;
                self.duck_cfg.spawn_y_m = 3.2;
                self.wind_speed = 11.0;
                self.wind_azimuth_deg = 180.0;
                self.duck_mode = DuckControlMode::WingFlapFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            FlyingVehicleKind::MicroDuckJetpack => {
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = true;
                self.duck_cfg.back_enabled = true;
                self.duck_cfg.bamboo_enabled = false;
                self.duck_cfg.wings_enabled = false;
                self.duck_cfg.enable_altitude_hold = true;
                self.duck_cfg.enable_position_hold = true;
                self.duck_cfg.spawn_y_m = 0.16;
                self.duck_cfg.target_y_m = 1.6;
                self.duck_mode = DuckControlMode::JetpackFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            FlyingVehicleKind::MicroDuckWings => {
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = false;
                self.duck_cfg.back_enabled = false;
                self.duck_cfg.bamboo_enabled = false;
                self.duck_cfg.wings_enabled = true;
                self.duck_cfg.wings_auto_spread = false;
                self.duck_cfg.wings_spread_deg = 85.0;
                self.duck_cfg.wings_enable_flap = true;
                self.duck_cfg.wings_flap_hz = 7.2;
                self.duck_cfg.wings_flap_amp_deg = 40.0;
                self.duck_cfg.spawn_y_m = 4.2;
                self.duck_mode = DuckControlMode::WingFlapFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            FlyingVehicleKind::MicroDuckCopter => {
                self.enable_duck = true;
                self.duck_cfg.boot_enabled = false;
                self.duck_cfg.back_enabled = false;
                self.duck_cfg.wings_enabled = false;
                self.duck_cfg.bamboo_enabled = true;
                self.duck_cfg.bamboo_coaxial = true;
                self.duck_cfg.bamboo_rotor_radius_m = 0.145;
                self.duck_cfg.bamboo_max_rpm = 8500.0;
                self.duck_cfg.enable_altitude_hold = true;
                self.duck_cfg.enable_position_hold = true;
                self.duck_cfg.spawn_y_m = 0.16;
                self.duck_cfg.target_y_m = 1.4;
                self.duck_mode = DuckControlMode::BambooCopterFlight;
                self.selected_object = SelectedObject::MicroDuck;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
        }
        self.reset();
        self.is_running = true;
    }

    pub fn start_onnx_walk(&mut self) {
        self.duck_mode = DuckControlMode::OnnxWalk;
        self.world.duck.mode = self.duck_mode;
        if self.duck_onnx_policy != "velstand" {
            let _ = self.world.duck.set_onnx_policy(&self.duck_onnx_policy);
        }
        self.duck_manual_boot = 0.0;
        self.duck_manual_back = 0.0;
        self.duck_manual_bamboo = 0.0;
        self.world.duck.manual_boot_throttle = 0.0;
        self.world.duck.manual_back_throttle = 0.0;
        self.world.duck.manual_bamboo_throttle = 0.0;
        self.selected_object = SelectedObject::MicroDuck;
        self.is_running = true;
        self.duck_walk_until = self.world.time + 2.0;
        self.world.duck.cmd_forward = 1.0;
        self.world.duck.cmd_right = 0.0;
        self.world.duck.cmd_turn = 0.0;
    }

    pub fn onnx_walk_input(&mut self, forward: f32, turn: f32) {
        let fwd = (forward + self.duck_ui_cmd_fwd).clamp(-1.0, 1.0);
        let yaw = (turn + self.duck_ui_cmd_turn).clamp(-1.0, 1.0);
        if fwd != 0.0 || yaw != 0.0 || self.world.time >= self.duck_walk_until {
            self.duck_walk_until = 0.0;
        }
        self.world.duck.cmd_forward = if self.duck_walk_until > 0.0 { 1.0 } else { fwd };
        self.world.duck.cmd_turn = yaw;
    }

    /// Nap cau hinh chuan cho tung bai toan vat ly chi voi 1 click
    pub fn apply_experiment(&mut self, preset: ExperimentPreset) {
        self.active_experiment = preset;
        self.is_running = false;
        self.time_scale = 1.0;

        // Dua ve nen tang sach truoc khi ap dung preset
        self.gravity_y = -9.81;
        self.temperature_c = 20.0;
        self.air_density = 1.225;
        self.enable_gravity = true;
        self.enable_drag = true;
        self.enable_wind = true;
        self.enable_magnus = true;
        self.enable_buoyancy = true;
        self.enable_friction = true;
        self.spin_y_rad_s = 0.0;
        self.spin_z_rad_s = 0.0;
        self.glass_uts_mpa = 160.0;
        self.show_throw_vector = true;
        self.enable_rocket = false;
        self.enable_drone = false;
        self.enable_duck = false;
        self.world.room.enabled = false;
        self.world.room.bump_geometry();
        self.world.room.bump_fans();
        self.world.thermo.enabled = false;
        self.world.fem.enabled = false;
        self.world.fluid.enabled = false;
        self.wind_flow_mode = WindFlowMode::Laminar;
        self.enable_wind_shear = false;
        self.turbulence_intensity = 0.0;
        self.show_cfd_streamlines = true;
        self.show_rotor_downwash = true;
        self.selected_object = SelectedObject::None;
        self.active_gizmo_axis = None;
        self.show_scenarios_drawer = false;

        match preset {
            ExperimentPreset::EmptySandbox => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.wind_speed = 0.0;
                self.turbulence_intensity = 0.0;
                self.show_wind_mask = true;
                self.show_no_force_line = true;
                self.show_custom_trajectory = true;
                self.show_throw_vector = true;
                self.show_trails = true;
                self.show_vectors = true;
                self.show_impacts = true;
                self.saved_sandbox_blocks.clear();
                self.clear_sandbox_requested = true;
                self.left_tab = LeftTab::Sandbox;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::ProjectileWind => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = true;
                self.enable_glass = true;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.wind_speed = 10.0;
                self.wind_azimuth_deg = 180.0;
                self.wind_elevation_deg = 0.0;
                self.enable_wind_shear = true;
                self.turbulence_intensity = 0.25;
                self.start_height = 4.0;
                self.throw_force = 55.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 25.0;
                self.show_wind_mask = true;
                self.show_no_force_line = true;
                self.show_custom_trajectory = true;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::VacuumGalileo => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = true;
                self.enable_rubber = true;
                self.enable_glass = true;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.rubber_mass = 1.0;
                self.glass_mass = 1.0;
                self.start_height = 4.5;
                self.throw_force = 45.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 25.0;
                self.show_wind_mask = false;
                self.show_no_force_line = true;
                self.show_custom_trajectory = true;
                self.camera_preset_request = Some(CameraPreset::Side2D);
            }
            ExperimentPreset::HertzGlassFracture => {
                self.map_preset = MapPreset::TargetWall;
                self.is_vacuum = false;
                self.enable_rubber = true;
                self.enable_glass = true;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.wind_speed = 0.0;
                self.turbulence_intensity = 0.0;
                self.start_height = 2.8;
                self.throw_force = 95.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 12.0;
                self.glass_uts_mpa = 155.0;
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = true;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::MagnusCurve => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = true;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.wind_speed = 0.0;
                self.turbulence_intensity = 0.0;
                self.start_height = 3.2;
                self.throw_force = 65.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 18.0;
                self.spin_y_rad_s = 50.0;
                self.spin_z_rad_s = 15.0;
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = true;
                self.camera_preset_request = Some(CameraPreset::TopDown);
            }
            ExperimentPreset::XpbdSoftBodyLab => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = true;
                self.enable_wheel = false;
                self.wind_speed = 3.0;
                self.turbulence_intensity = 0.1;
                self.start_height = 3.5;
                self.throw_force = 35.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 15.0;
                self.soft_stiffness = 140.0;
                self.soft_yield_strain = 0.12;
                self.soft_plasticity = 0.40;
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = true;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::SphWaterPool => {
                self.map_preset = MapPreset::SphWaterPool;
                self.is_vacuum = false;
                self.enable_rubber = true;
                self.enable_glass = true;
                self.enable_soft_body = true;
                self.enable_wheel = false;
                self.wind_speed = 2.0;
                self.turbulence_intensity = 0.1;
                self.rubber_mass = 0.55;
                self.glass_mass = 2.2;
                self.start_height = 3.6;
                self.throw_force = 48.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 22.0;
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.camera_preset_request = Some(CameraPreset::WaterPoolClose);
            }
            ExperimentPreset::PacejkaWheelLab => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = true;
                self.wind_speed = 4.0;
                self.turbulence_intensity = 0.1;
                self.wheel_radius = 0.36;
                self.wheel_mass = 14.0;
                self.wheel_drive_torque = 42.0;
                self.wheel_brake_torque = 0.0;
                self.wheel_grip_mu = 0.95;
                self.wheel_drop_height = 0.36;
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.left_tab = LeftTab::Controls;
                self.selected_object = SelectedObject::Wheel;
                self.camera_preset_request = Some(CameraPreset::WheelTrack);
            }
            ExperimentPreset::RocketHopper => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = true;
                self.wind_speed = 6.0;
                self.turbulence_intensity = 0.25;
                self.rocket_dry_mass = 8.0;
                self.rocket_fuel_mass = 6.0;
                self.rocket_isp = 100.0;
                self.rocket_main_thrust = 240.0;
                self.rocket_side_thrust = 85.0;
                self.rocket_side_lever_y = 0.0;
                self.rocket_attitude_pid = true;
                self.rocket_altitude_hold = true;
                self.rocket_position_hold_x = true;
                self.rocket_target_alt = 3.5;
                self.rocket_target_x = 2.8;
                self.rocket_manual_main = 0.0;
                self.rocket_manual_side = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.wind_flow_mode = WindFlowMode::Laminar;
                self.wind_speed = 9.0;
                self.wind_azimuth_deg = 180.0;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.left_tab = LeftTab::Controls;
                self.selected_object = SelectedObject::Rocket;
                self.right_panel_open = true;
                self.right_panel_mode = RightPanelMode::Inspector;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::QuadcopterWindLab => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = true;
                self.wind_flow_mode = WindFlowMode::Laminar;
                self.wind_speed = 8.5;
                self.wind_azimuth_deg = 180.0;
                self.wind_elevation_deg = 0.0;
                self.enable_wind_shear = false;
                self.turbulence_intensity = 0.0;
                self.drone_mass = 2.4;
                self.drone_pos_hold = true;
                self.drone_alt_hold = true;
                self.drone_ground_effect = true;
                self.drone_target_x = 2.2;
                self.drone_target_y = 2.4;
                self.drone_target_z = 0.0;
                self.drone_target_yaw_deg = 0.0;
                self.drone_failed_motor = None;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = true;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.selected_object = SelectedObject::Drone;
                self.right_panel_open = true;
                self.right_panel_mode = RightPanelMode::Inspector;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
            ExperimentPreset::MicroDuckJetpack => {
                self.flying_vehicle = FlyingVehicleKind::MicroDuckJetpack;
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = true;
                let (mut cfg, msg) = MicroDuckConfig::load_default();
                cfg.boot_enabled = true;
                cfg.back_enabled = true;
                cfg.bamboo_enabled = false;
                cfg.wings_enabled = false;
                cfg.spawn_y_m = 0.138;
                cfg.target_x_m = 0.0;
                cfg.target_y_m = 1.0;
                cfg.target_z_m = 0.0;
                self.duck_cfg = cfg;
                if let Some(ref asm) = self.duck_cad {
                    self.duck_status_msg = format!(
                        "{} | CAD 1:1: {:.3}m, {:.4}kg ({} tris)",
                        msg,
                        asm.height_m(),
                        asm.xml_total_mass_kg,
                        asm.total_triangles
                    );
                } else {
                    self.duck_status_msg = msg;
                }
                // Bat dau o che do Dung can bang PID 2 chan tai cho (khong tu phong len khi vua bam Chay);
                // nguoi dung chu dong bam "Cat canh treo PID" hoac giu phim U de kich hoat 4 ten lua bay!
                self.duck_mode = DuckControlMode::BalanceStand;
                self.duck_follow_camera = true;
                self.duck_manual_boot = 0.0;
                self.duck_manual_back = 0.0;
                self.duck_manual_bamboo = 0.0;
                self.duck_failed_thruster = None;
                self.duck_failed_joint = None;
                self.duck_manual_targets_deg = [0.0; DUCK_NUM_JOINTS];
                self.duck_head_yaw_deg = 0.0;
                self.duck_head_pitch_deg = 0.0;
                self.duck_head_roll_deg = 0.0;
                self.wind_flow_mode = WindFlowMode::Laminar;
                self.wind_speed = 2.5;
                self.wind_azimuth_deg = 180.0;
                self.wind_elevation_deg = 0.0;
                self.enable_wind_shear = false;
                self.turbulence_intensity = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.selected_object = SelectedObject::MicroDuck;
                self.right_panel_open = true;
                self.right_panel_mode = RightPanelMode::Inspector;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            ExperimentPreset::MicroDuckBambooCopter => {
                self.flying_vehicle = FlyingVehicleKind::MicroDuckCopter;
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = true;
                let (mut cfg, msg) = MicroDuckConfig::load_default();
                cfg.boot_enabled = false;
                cfg.back_enabled = false;
                cfg.bamboo_enabled = true;
                cfg.wings_enabled = false;
                cfg.spawn_y_m = 0.138;
                cfg.target_x_m = 0.0;
                cfg.target_y_m = 1.0;
                cfg.target_z_m = 0.0;
                self.duck_cfg = cfg;
                if let Some(ref asm) = self.duck_cad {
                    self.duck_status_msg = format!(
                        "Bài toán Chong chóng tre | {:.3}m, {:.3}kg | {}",
                        asm.height_m(),
                        self.duck_cfg.robot_dry_mass_kg + self.duck_cfg.bamboo_mass_kg,
                        msg
                    );
                } else {
                    self.duck_status_msg = msg;
                }
                self.duck_mode = DuckControlMode::BalanceStand;
                self.duck_follow_camera = true;
                self.duck_manual_boot = 0.0;
                self.duck_manual_back = 0.0;
                self.duck_manual_bamboo = 0.0;
                self.duck_failed_thruster = None;
                self.duck_failed_joint = None;
                self.duck_manual_targets_deg = [0.0; DUCK_NUM_JOINTS];
                self.duck_head_yaw_deg = 0.0;
                self.duck_head_pitch_deg = 0.0;
                self.duck_head_roll_deg = 0.0;
                self.wind_flow_mode = WindFlowMode::Laminar;
                self.wind_speed = 2.0;
                self.wind_azimuth_deg = 180.0;
                self.wind_elevation_deg = 0.0;
                self.enable_wind_shear = false;
                self.turbulence_intensity = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.selected_object = SelectedObject::MicroDuck;
                self.right_panel_open = true;
                self.right_panel_mode = RightPanelMode::Inspector;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            ExperimentPreset::MicroDuckWingsGlider => {
                self.flying_vehicle = FlyingVehicleKind::MicroDuckWings;
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = true;
                let (mut cfg, msg) = MicroDuckConfig::load_default();
                cfg.boot_enabled = false;
                cfg.back_enabled = false;
                cfg.bamboo_enabled = false;
                cfg.wings_enabled = true;
                cfg.wings_auto_spread = false;
                cfg.wings_spread_deg = 85.0;
                cfg.wings_enable_flap = true;
                cfg.wings_area_each_m2 = 0.026;
                cfg.wings_chord_m = 0.090;
                cfg.wings_aspect_ratio = 3.2;
                cfg.wings_dihedral_deg = 14.0;
                cfg.wings_flap_hz = 7.2;
                cfg.wings_flap_amp_deg = 40.0;
                cfg.parachute_enabled = false;
                cfg.spawn_y_m = 4.5;
                cfg.target_x_m = 0.0;
                cfg.target_y_m = 0.0;
                cfg.target_z_m = 0.0;
                cfg.enable_position_hold = false;
                self.duck_cfg = cfg;
                if self.duck_cad.is_some() {
                    self.duck_status_msg = format!(
                        "Bài toán Cánh vịt gọn hãm rơi & lái hạ cánh (0.6m, không đuôi) | {:.3}kg | {}",
                        self.duck_cfg.robot_dry_mass_kg + self.duck_cfg.wings_mass_kg,
                        msg
                    );
                } else {
                    self.duck_status_msg = msg;
                }
                self.duck_mode = DuckControlMode::WingFlapFlight;
                self.duck_follow_camera = true;
                self.duck_manual_boot = 0.0;
                self.duck_manual_back = 0.0;
                self.duck_manual_bamboo = 0.0;
                self.duck_failed_thruster = None;
                self.duck_failed_joint = None;
                self.duck_manual_targets_deg = [0.0; DUCK_NUM_JOINTS];
                self.duck_head_yaw_deg = 0.0;
                self.duck_head_pitch_deg = 0.0;
                self.duck_head_roll_deg = 0.0;
                self.wind_flow_mode = WindFlowMode::Laminar;
                self.wind_speed = 2.0;
                self.wind_azimuth_deg = 180.0;
                self.wind_elevation_deg = 0.0;
                self.enable_wind_shear = false;
                self.turbulence_intensity = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.selected_object = SelectedObject::MicroDuck;
                self.right_panel_open = true;
                self.right_panel_mode = RightPanelMode::Inspector;
                self.camera_preset_request = Some(CameraPreset::MicroDuckClose);
            }
            ExperimentPreset::RoomFansCfd => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = false;
                self.enable_cfd_solver = true;
                self.enable_wind = true;
                self.wind_speed = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = false;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.room_xray_walls = true;
                self.room_show_tracers = true;
                self.room_show_slice_vectors = true;
                self.room_slice_y_m = 1.15;
                self.world.room.apply_preset(RoomPreset::ClosedCeilingFan);
                self.active_section = Some(WorkspaceSection::RoomVentilation);
                self.right_panel_open = false;
                self.camera_preset_request = Some(CameraPreset::RoomHvacOverview);
            }
            ExperimentPreset::ThermoPressureLab => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = true;
                self.enable_drone = false;
                self.enable_duck = false;
                self.enable_cfd_solver = true;
                self.enable_wind = true;
                self.wind_speed = 2.5;
                self.wind_azimuth_deg = 180.0;
                self.temperature_c = 20.0;
                self.rocket_dry_mass = 8.0;
                self.rocket_fuel_mass = 8.0;
                self.rocket_attitude_pid = true;
                self.rocket_altitude_hold = true;
                self.rocket_position_hold_x = true;
                self.rocket_target_alt = 3.2;
                self.rocket_target_x = 0.8;
                self.rocket_manual_main = 0.0;
                self.rocket_manual_side = 0.0;
                self.show_wind_mask = false;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                let env_tmp = self.build_env();
                self.world
                    .thermo
                    .apply_preset(RocketThermoPreset::SeaLevelMachDiamonds, &env_tmp);
                self.active_section = Some(WorkspaceSection::ThermoPressure);
                self.selected_object = SelectedObject::Rocket;
                self.right_panel_open = false;
                self.camera_preset_request = Some(CameraPreset::ThermoLabClose);
            }
            ExperimentPreset::FemStructureLab => {
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = false;
                self.enable_cfd_solver = false;
                self.world.room.enabled = false;
                self.world.thermo.enabled = false;
                self.world.fem.enabled = true;
                self.world.fem.rebuild_mesh_and_solve(self.gravity_y.abs() as f64);
                self.show_wind_mask = false;
                self.show_cfd_streamlines = false;
                self.show_rotor_downwash = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
                self.active_section = Some(WorkspaceSection::FemStructure);
                self.selected_object = SelectedObject::None;
                self.right_panel_open = false;
                self.camera_preset_request = Some(CameraPreset::FemLabClose);
            }
            ExperimentPreset::FullSandbox => {
                self.map_preset = MapPreset::CombinedArena;
                self.is_vacuum = false;
                self.enable_rubber = true;
                self.enable_glass = true;
                self.enable_soft_body = true;
                self.enable_wheel = true;
                self.enable_rocket = true;
                self.enable_drone = true;
                self.enable_duck = true;
                self.show_cfd_streamlines = true;
                self.show_rotor_downwash = true;
                self.wind_speed = 8.0;
                self.turbulence_intensity = 0.25;
                self.start_height = 4.0;
                self.throw_force = 55.0;
                self.throw_duration = 0.15;
                self.throw_elevation_deg = 25.0;
                self.wheel_drive_torque = 35.0;
                self.wheel_brake_torque = 0.0;
                self.show_wind_mask = true;
                self.show_throw_vector = true;
                self.camera_preset_request = Some(CameraPreset::DefaultOverview);
            }
        }

        self.reset();
    }

    pub fn dir_from_angles(azimuth_deg: f32, elevation_deg: f32) -> Vec3 {
        let az = azimuth_deg.to_radians();
        let el = elevation_deg.to_radians();
        Vec3::new(el.cos() * az.cos(), el.sin(), el.cos() * az.sin())
    }

    pub fn wind_vector(&self) -> Vec3 {
        if self.is_vacuum || !self.enable_wind {
            Vec3::ZERO
        } else {
            Self::dir_from_angles(self.wind_azimuth_deg, self.wind_elevation_deg) * self.wind_speed
        }
    }

    pub fn throw_force_vector(&self) -> Vec3 {
        Self::dir_from_angles(self.throw_azimuth_deg, self.throw_elevation_deg) * self.throw_force
    }

    pub fn throw_impulse_vector(&self) -> Vec3 {
        self.throw_force_vector() * self.throw_duration
    }

    pub fn apply_ground_surface(&mut self, surface: GroundSurface) {
        let spec = surface.spec();
        self.ground_surface = surface;
        self.ground_friction = spec.friction;
        self.ground_restitution = spec.restitution;
        self.wheel_grip_mu = spec.wheel_grip_mu;
        self.world.env.apply_surface_material(surface);
        self.sync_live_params();
    }

    /// Trả về true khi phương tiện bay hiện tại là UAV / Trực thăng riêng (ẩn CAD MicroDuck, hiện mô hình 3D máy bay thật!)
    pub fn uses_custom_aircraft_mesh(&self) -> bool {
        self.enable_duck
            && matches!(
                self.flying_vehicle,
                FlyingVehicleKind::NasaIngenuityCoaxial
                    | FlyingVehicleKind::SingleRotorHelicopter
                    | FlyingVehicleKind::FixedWingUav
            )
    }

    pub fn apply_planet(&mut self, planet: PlanetAtmosphere) {
        self.planet = planet;
        let sp = planet.spec();
        self.enable_gravity = true;
        self.gravity_y = -sp.g0;
        self.temperature_c = sp.t0_ref_k - 273.15;
        self.air_density = sp.rho0_ref;
        self.is_vacuum = planet == PlanetAtmosphere::Moon;
    }

    fn build_env(&self) -> Environment {
        let raw_w =
            Self::dir_from_angles(self.wind_azimuth_deg, self.wind_elevation_deg) * self.wind_speed;
        let surf_spec = self.ground_surface.spec();
        Environment {
            planet: self.planet,
            gravity: vector![0.0, self.gravity_y, 0.0],
            air_density: if self.is_vacuum {
                0.0
            } else {
                self.air_density
            },
            temperature_c: self.temperature_c,
            wind_velocity: vector![raw_w.x, raw_w.y, raw_w.z],
            wind_flow_mode: self.wind_flow_mode,
            enable_wind_shear: self.enable_wind_shear,
            turbulence_intensity: self.turbulence_intensity,
            vortex_center: vector![2.2, 0.0, 0.0],
            vortex_strength: self.vortex_strength,
            vortex_radius: self.vortex_radius,
            gust_enabled: self.gust_enabled,
            gust_amplitude_mps: self.gust_amplitude_mps,
            gust_length_m: self.gust_length_m,
            gust_trigger_time: self.gust_trigger_time,
            gust_azimuth_deg: self.gust_azimuth_deg,
            gust_wave_speed_mps: self.gust_wave_speed_mps,
            thermal_enabled: self.thermal_enabled,
            thermal_center: vector![self.thermal_center_x, 0.0, self.thermal_center_z],
            thermal_max_updraft_mps: self.thermal_max_updraft_mps,
            thermal_radius_m: self.thermal_radius_m,
            thermal_ceiling_m: 35.0,
            enable_orbital_gravity: self.enable_orbital_gravity,
            orbital_latitude_deg: self.orbital_latitude_deg,
            orbital_altitude_offset_m: self.orbital_altitude_offset_km.max(0.0) * 1000.0,
            ground_surface: self.ground_surface,
            ground_youngs_modulus: surf_spec.youngs_modulus_pa,
            ground_poisson_ratio: surf_spec.poisson_ratio,
            enable_gravity: self.enable_gravity,
            enable_drag: self.enable_drag && !self.is_vacuum,
            enable_wind: self.enable_wind && !self.is_vacuum,
            enable_magnus: self.enable_magnus && !self.is_vacuum,
            enable_buoyancy: self.enable_buoyancy && !self.is_vacuum,
            enable_friction: self.enable_friction,
        }
    }

    pub fn sync_live_params(&mut self) {
        self.world.env = self.build_env();
        self.world.cfd.enabled = self.enable_cfd_solver && !self.is_vacuum;
        self.world.drone.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.drone.sensors.noise_scale = self.sensor_noise_scale;
        self.world.rocket.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.rocket.sensors.noise_scale = self.sensor_noise_scale;
        self.world.duck.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.duck.sensors.noise_scale = self.sensor_noise_scale;
        self.world
            .update_ground(self.ground_friction, self.ground_restitution);

        if self.enable_rubber {
            self.world.update_body_material(
                self.rubber_handle,
                self.rubber_mass,
                self.is_hollow_balls,
                self.rubber_restitution,
                self.rubber_friction,
                self.surface_roughness,
                25.0e6,
            );
        }
        if self.enable_glass {
            self.world.update_body_material(
                self.glass_handle,
                self.glass_mass,
                self.is_hollow_balls,
                self.glass_restitution,
                self.glass_friction,
                self.surface_roughness,
                self.glass_uts_mpa * 1.0e6,
            );
        }

        // Bat/tat truc tiep RigidBody cua 2 qua bong (khi chua vo)
        if let Some(rb) = self.world.bodies.get_mut(self.rubber_handle) {
            rb.set_enabled(self.enable_rubber);
        }
        let glass_broken = self
            .world
            .meta
            .get(&self.glass_handle)
            .map(|m| m.is_broken)
            .unwrap_or(false);
        if let Some(rb) = self.world.bodies.get_mut(self.glass_handle) {
            rb.set_enabled(self.enable_glass && !glass_broken);
        }

        self.world.soft_body.enabled = self.enable_soft_body;
        self.world.soft_body.stiffness = self.soft_stiffness;
        self.world.soft_body.plastic_yield_strain = self.soft_yield_strain;
        self.world.soft_body.plasticity = self.soft_plasticity;

        self.world.wheel.enabled = self.enable_wheel;
        self.world.wheel.mass = self.wheel_mass;
        self.world.wheel.drive_torque = self.wheel_drive_torque;
        self.world.wheel.brake_torque = self.wheel_brake_torque;
        self.world.wheel.tire_grip_mu = self.wheel_grip_mu;

        // Dong bo truc tiep thong so Ten lua (neu dang bat Nhiet-Ap suat De Laval -> dong co quyet dinh luc day & Isp!)
        self.world.rocket.enabled = self.enable_rocket;
        self.world.rocket.dry_mass = self.rocket_dry_mass;
        if self.world.thermo.enabled && self.world.thermo.couple_to_rocket_thrust {
            self.rocket_main_thrust = self.world.rocket.main_max_thrust;
            self.rocket_isp = self.world.rocket.isp_seconds;
        } else {
            self.world.rocket.isp_seconds = self.rocket_isp;
            self.world.rocket.main_max_thrust = self.rocket_main_thrust;
        }
        self.world.rocket.side_max_thrust = self.rocket_side_thrust;
        self.world.rocket.side_lever_arm_y = self.rocket_side_lever_y;
        self.world.rocket.enable_attitude_pid = self.rocket_attitude_pid;
        self.world.rocket.enable_altitude_hold = self.rocket_altitude_hold;
        self.world.rocket.enable_position_hold_x = self.rocket_position_hold_x;
        self.world.rocket.target_altitude = self.rocket_target_alt;
        self.world.rocket.target_x = self.rocket_target_x;
        self.world.rocket.manual_main_throttle = self.rocket_manual_main;
        self.world.rocket.manual_side_throttle = self.rocket_manual_side;
        if let Some(rh) = self.world.rocket.handle {
            if let Some(rb) = self.world.bodies.get_mut(rh) {
                rb.set_enabled(self.enable_rocket);
            }
        }

        // Dong bo thong so Drone 4 canh (Quadcopter)
        self.world.drone.enabled = self.enable_drone;
        self.world.drone.mass = self.drone_mass;
        self.world.drone.enable_position_hold = self.drone_pos_hold;
        self.world.drone.enable_altitude_hold = self.drone_alt_hold;
        self.world.drone.enable_ground_effect = self.drone_ground_effect;
        self.world.drone.target_pos = vector![
            self.drone_target_x,
            self.drone_target_y,
            self.drone_target_z
        ];
        self.world.drone.target_yaw_deg = self.drone_target_yaw_deg;
        self.world.drone.failed_motor = self.drone_failed_motor;
        if let Some(dh) = self.world.drone.handle {
            if let Some(rb) = self.world.bodies.get_mut(dh) {
                rb.set_enabled(self.enable_drone);
            }
        }

        // Dong bo thong so MicroDuck 14 khop PID + 4 ten lua (2 chan + 2 lung)
        self.world.duck.cfg = self.duck_cfg.clone();
        self.world.duck.mode = self.duck_mode;
        if self.duck_onnx_policy != "velstand" {
            let _ = self.world.duck.set_onnx_policy(&self.duck_onnx_policy);
        }
        self.world.duck.manual_boot_throttle = self.duck_manual_boot;
        self.world.duck.manual_back_throttle = self.duck_manual_back;
        self.world.duck.manual_bamboo_throttle = self.duck_manual_bamboo;
        self.world.duck.failed_thruster = self.duck_failed_thruster;
        self.world.duck.failed_joint = self.duck_failed_joint;
        self.world.duck.head_target_yaw_deg = self.duck_head_yaw_deg;
        self.world.duck.head_target_pitch_deg = self.duck_head_pitch_deg;
        self.world.duck.head_target_roll_deg = self.duck_head_roll_deg;
        for (i, j) in self.world.duck.joints.iter_mut().enumerate() {
            if i < DUCK_NUM_JOINTS {
                j.manual_target_rad = self.duck_manual_targets_deg[i].to_radians();
            }
        }
        self.world
            .duck
            .set_enabled_in_world(&mut self.world.bodies, self.enable_duck);
        self.world.duck.update_foot_friction(
            &self.world.bodies,
            &mut self.world.colliders,
            self.ground_friction,
        );

        if !self.is_running && self.world.time == 0.0 {
            self.world.rocket.fuel_mass = self.rocket_fuel_mass;
            self.world.rocket.initial_fuel_mass = self.rocket_fuel_mass.max(0.01);
            self.world.rocket.fuel_empty = self.rocket_fuel_mass <= 0.0;
            self.world.duck.fuel_mass = self.duck_cfg.fuel_mass_kg.max(0.0);
            self.world.duck.initial_fuel_mass = self.duck_cfg.fuel_mass_kg.max(0.001);
            self.world.duck.fuel_empty = self.duck_cfg.fuel_mass_kg <= 1e-5;
            self.world.duck.battery_energy_wh = self.duck_cfg.battery_capacity_wh.max(0.1);
            self.world.duck.initial_battery_wh = self.duck_cfg.battery_capacity_wh.max(0.1);
            self.world.duck.battery_empty = false;
            if self.duck_mode == DuckControlMode::ParachuteGlide && self.duck_cfg.parachute_enabled {
                self.world.duck.parachute_deployed = true;
                self.world.duck.parachute_deploy_frac = 0.35;
            } else {
                self.world.duck.parachute_deployed = false;
                self.world.duck.parachute_deploy_frac = 0.0;
            }
            let j = self.throw_impulse_vector();
            let impulse = vector![j.x, j.y, j.z];
            let spin = vector![0.0, self.spin_y_rad_s, self.spin_z_rad_s];

            if let Some(rb) = self.world.bodies.get_mut(self.rubber_handle) {
                rb.set_translation(vector![0.0, self.start_height, -0.65], true);
            }
            if let Some(rb) = self.world.bodies.get_mut(self.glass_handle) {
                rb.set_translation(vector![0.0, self.start_height, 0.65], true);
            }
            self.world.apply_launch_impulse(self.rubber_handle, impulse);
            self.world.apply_launch_impulse(self.glass_handle, impulse);
            self.world.set_initial_spin(self.rubber_handle, spin);
            self.world.set_initial_spin(self.glass_handle, spin);

            let soft_v0 = impulse / self.soft_mass.max(0.05);
            self.world.soft_body = XpbdSoftBody::new(
                vector![0.0, self.start_height, 0.0],
                BALL_RADIUS * 1.15,
                self.soft_mass,
                soft_v0,
                self.soft_stiffness,
                self.soft_yield_strain,
                self.soft_plasticity,
                self.enable_soft_body,
            );
            self.world.wheel = RollingWheel::new(
                vector![-2.2, self.wheel_drop_height.max(self.wheel_radius), -1.15],
                self.wheel_radius,
                self.wheel_mass,
                self.wheel_drive_torque,
                self.wheel_brake_torque,
                self.wheel_grip_mu,
                self.enable_wheel,
            );
            self.world.cfd.enabled = self.enable_cfd_solver && !self.is_vacuum;
            if self.world.cfd.quality != self.room_cfd_quality {
                self.world
                    .cfd
                    .set_quality(self.room_cfd_quality, &self.world.env, 0.0);
            }
            self.world.seed_cfd_for_scene();
            self.world.drone.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
            self.world.drone.sensors.noise_scale = self.sensor_noise_scale;
            self.world.rocket.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
            self.world.rocket.sensors.noise_scale = self.sensor_noise_scale;
            self.world.duck.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
            self.world.duck.sensors.noise_scale = self.sensor_noise_scale;
            self.world.refresh_static_preview_forces();
            self.world.snapshot_initial_energy();
        }
    }

    pub fn record_trails(&mut self) {
        if self.enable_rubber {
            if let Some(rb) = self.world.bodies.get(self.rubber_handle) {
                let t = rb.translation();
                let pos = Vec3::new(t.x, t.y, t.z);
                if self
                    .rubber_trail
                    .last()
                    .map(|p| p.distance_squared(pos) > 0.0025)
                    .unwrap_or(true)
                {
                    if self.rubber_trail.len() >= MAX_TRAIL_POINTS {
                        self.rubber_trail.remove(0);
                    }
                    self.rubber_trail.push(pos);
                }
            }
        }

        let glass_broken = self
            .world
            .meta
            .get(&self.glass_handle)
            .map(|m| m.is_broken)
            .unwrap_or(false);
        if self.enable_glass && !glass_broken {
            if let Some(rb) = self.world.bodies.get(self.glass_handle) {
                let t = rb.translation();
                let pos = Vec3::new(t.x, t.y, t.z);
                if self
                    .glass_trail
                    .last()
                    .map(|p| p.distance_squared(pos) > 0.0025)
                    .unwrap_or(true)
                {
                    if self.glass_trail.len() >= MAX_TRAIL_POINTS {
                        self.glass_trail.remove(0);
                    }
                    self.glass_trail.push(pos);
                }
            }
        }

        if self.world.soft_body.enabled {
            let c = self.world.soft_body.center();
            let pos = Vec3::new(c.x, c.y, c.z);
            if self
                .soft_trail
                .last()
                .map(|p| p.distance_squared(pos) > 0.0025)
                .unwrap_or(true)
            {
                if self.soft_trail.len() >= MAX_TRAIL_POINTS {
                    self.soft_trail.remove(0);
                }
                self.soft_trail.push(pos);
            }
        }

        if self.world.rocket.enabled {
            if let Some(rh) = self.world.rocket.handle {
                if let Some(rb) = self.world.bodies.get(rh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);
                    if self
                        .rocket_trail
                        .last()
                        .map(|p| p.distance_squared(pos) > 0.004)
                        .unwrap_or(true)
                    {
                        if self.rocket_trail.len() >= MAX_TRAIL_POINTS {
                            self.rocket_trail.remove(0);
                        }
                        self.rocket_trail.push(pos);
                    }
                }
            }
        }

        if self.world.drone.enabled {
            if let Some(dh) = self.world.drone.handle {
                if let Some(rb) = self.world.bodies.get(dh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);
                    if self
                        .drone_trail
                        .last()
                        .map(|p| p.distance_squared(pos) > 0.004)
                        .unwrap_or(true)
                    {
                        if self.drone_trail.len() >= MAX_TRAIL_POINTS {
                            self.drone_trail.remove(0);
                        }
                        self.drone_trail.push(pos);
                    }
                }
            }
        }

        if self.world.duck.enabled {
            if let Some(dh) = self.world.duck.handle {
                if let Some(rb) = self.world.bodies.get(dh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);
                    if self
                        .duck_trail
                        .last()
                        .map(|p| p.distance_squared(pos) > 0.0012)
                        .unwrap_or(true)
                    {
                        if self.duck_trail.len() >= MAX_TRAIL_POINTS {
                            self.duck_trail.remove(0);
                        }
                        self.duck_trail.push(pos);
                    }
                }
            }
        }

        if self.world.wheel.enabled && self.world.wheel.is_on_ground && self.world.wheel.is_slipping
        {
            let p = self.world.wheel.pos;
            let ground_pt = Vec3::new(p.x, 0.012, p.z);
            if let Some(prev) = self.last_skid_pos {
                if prev.distance_squared(ground_pt) > 0.004 && prev.distance(ground_pt) < 0.8 {
                    if self.wheel_skid_marks.len() > 350 {
                        self.wheel_skid_marks.remove(0);
                    }
                    self.wheel_skid_marks.push((prev, ground_pt));
                    self.last_skid_pos = Some(ground_pt);
                }
            } else {
                self.last_skid_pos = Some(ground_pt);
            }
        } else {
            self.last_skid_pos = None;
        }

        // Ghi mau do thi thoi gian thuc moi 0.025s (~40Hz)
        if self.world.time - self.last_plot_time >= 0.025 {
            self.last_plot_time = self.world.time;
            let (ry, rv) = self
                .world
                .bodies
                .get(self.rubber_handle)
                .map(|rb| (rb.translation().y, rb.linvel().norm()))
                .unwrap_or((0.0, 0.0));
            let (gy, gv) = self
                .world
                .bodies
                .get(self.glass_handle)
                .map(|rb| (rb.translation().y, rb.linvel().norm()))
                .unwrap_or((0.0, 0.0));
            let wh = &self.world.wheel;
            let rocket_y = self
                .world
                .rocket
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| rb.translation().y)
                .unwrap_or(0.0);
            let drone_y = self
                .world
                .drone
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| rb.translation().y)
                .unwrap_or(0.0);
            let duck_y = self
                .world
                .duck
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| rb.translation().y)
                .unwrap_or(0.0);

            if self.plot_history.len() >= MAX_PLOT_SAMPLES {
                self.plot_history.remove(0);
            }
            let (p0_sp, p0_t) = self
                .air_probes
                .first()
                .filter(|p| p.enabled)
                .map(|p| (p.live_speed_mps, p.live_temp_c))
                .unwrap_or((0.0, self.world.room.metrics.avg_temp_c));
            self.plot_history.push(PlotSample {
                t: self.world.time,
                rubber_y: ry,
                glass_y: gy,
                soft_y: self.world.soft_body.center().y,
                rubber_v: rv,
                glass_v: gv,
                energy_k: self.world.energy.kinetic_j,
                energy_u: self.world.energy.potential_j,
                energy_total: self.world.energy.mechanical_j(),
                wheel_vx: wh.vel.x,
                wheel_vrim: wh.omega * wh.radius,
                wheel_slip_pct: wh.slip_ratio * 100.0,
                rocket_y,
                rocket_fuel: self.world.rocket.fuel_mass,
                rocket_thrust: self.world.rocket.current_main_thrust_n,
                drone_y,
                drone_power_w: self.world.drone.power_watts,
                duck_y,
                duck_rms_err_deg: self.world.duck.joint_rms_error_deg,
                duck_torque_nm: self.world.duck.total_joint_torque_nm,
                duck_thrust_n: self.world.duck.thruster_thrust_n.iter().sum(),
                room_avg_t: self.world.room.metrics.avg_temp_c,
                room_min_t: self.world.room.metrics.min_temp_c,
                room_max_t: self.world.room.metrics.max_temp_c,
                room_ach: self.world.room.metrics.ach_per_hour,
                room_avg_rh: self.world.room.metrics.avg_rh_pct,
                room_dp_pa: self.world.room.metrics.indoor_avg_dp_pa,
                probe0_speed: p0_sp,
                probe0_temp: p0_t,
                rocket_pc_bar: self.world.thermo.live_chamber_pressure_bar,
                rocket_wall_in_k: self.world.thermo.nozzle_wall_temp_k,
                rocket_wall_out_k: self.world.thermo.nozzle_outer_wall_temp_k,
                rocket_thermal_stress_mpa: self.world.thermo.thermal_stress_mpa,
                rocket_max_q_kpa: self.world.thermo.dynamic_pressure_kpa,
            });
        }
    }

    pub fn reset(&mut self) {
        self.duck_walk_until = 0.0;
        self.replay.clear();
        let env = self.build_env();
        let saved_room = self.world.room.clone();
        let saved_thermo = self.world.thermo.clone();
        let saved_fem = self.world.fem.clone();
        let saved_sph_mode = self.world.fluid.solver_mode;
        let saved_sph_tension = self.world.fluid.surface_tension;
        let saved_sph_d_iters = self.world.fluid.max_density_iters;
        let saved_sph_v_iters = self.world.fluid.max_div_iters;

        self.world = PhysicsCore::new(env, 0.002, self.map_preset);
        self.world.room = saved_room;
        self.world.room.bump_geometry();
        self.world.room.bump_fans();
        self.world.thermo = saved_thermo;
        self.world.thermo.reset_thermal_state(&self.world.env);
        self.world.fem = saved_fem;
        if self.world.fem.enabled {
            self.world.fem.rebuild_mesh_and_solve(self.gravity_y.abs() as f64);
        }
        self.world.fluid.solver_mode = saved_sph_mode;
        self.world.fluid.surface_tension = saved_sph_tension;
        self.world.fluid.max_density_iters = saved_sph_d_iters;
        self.world.fluid.max_div_iters = saved_sph_v_iters;
        self.room_tracers.clear();
        self.world
            .add_ground_and_map(self.ground_friction, self.ground_restitution);

        let mut rubber_mat = MaterialSpec::rubber();
        rubber_mat.mass = self.rubber_mass;
        rubber_mat.is_hollow = self.is_hollow_balls;
        rubber_mat.restitution = self.rubber_restitution;
        rubber_mat.friction = self.rubber_friction;
        rubber_mat.surface_roughness = self.surface_roughness;

        let mut glass_mat = MaterialSpec::glass();
        glass_mat.mass = self.glass_mass;
        glass_mat.is_hollow = self.is_hollow_balls;
        glass_mat.restitution = self.glass_restitution;
        glass_mat.friction = self.glass_friction;
        glass_mat.surface_roughness = self.surface_roughness;
        glass_mat.tensile_strength = self.glass_uts_mpa * 1.0e6;

        self.rubber_handle = self.world.add_ball(
            "Cao su",
            false,
            vector![0.0, self.start_height, -0.65],
            BALL_RADIUS,
            rubber_mat,
        );

        self.glass_handle = self.world.add_ball(
            "Thuy tinh",
            true,
            vector![0.0, self.start_height, 0.65],
            BALL_RADIUS,
            glass_mat,
        );

        if let Some(rb) = self.world.bodies.get_mut(self.rubber_handle) {
            rb.set_enabled(self.enable_rubber);
        }
        if let Some(rb) = self.world.bodies.get_mut(self.glass_handle) {
            rb.set_enabled(self.enable_glass);
        }

        let j = self.throw_impulse_vector();
        let impulse = vector![j.x, j.y, j.z];
        let spin = vector![0.0, self.spin_y_rad_s, self.spin_z_rad_s];
        self.world.apply_launch_impulse(self.rubber_handle, impulse);
        self.world.apply_launch_impulse(self.glass_handle, impulse);
        self.world.set_initial_spin(self.rubber_handle, spin);
        self.world.set_initial_spin(self.glass_handle, spin);

        let soft_v0 = impulse / self.soft_mass.max(0.05);
        self.world.soft_body = XpbdSoftBody::new(
            vector![0.0, self.start_height, 0.0],
            BALL_RADIUS * 1.15,
            self.soft_mass,
            soft_v0,
            self.soft_stiffness,
            self.soft_yield_strain,
            self.soft_plasticity,
            self.enable_soft_body,
        );
        self.world.wheel = RollingWheel::new(
            vector![-2.2, self.wheel_drop_height.max(self.wheel_radius), -1.15],
            self.wheel_radius,
            self.wheel_mass,
            self.wheel_drive_torque,
            self.wheel_brake_torque,
            self.wheel_grip_mu,
            self.enable_wheel,
        );

        self.world.rocket = RocketHopper::new(
            self.rocket_dry_mass,
            self.rocket_fuel_mass,
            self.rocket_isp,
            self.rocket_main_thrust,
            self.rocket_side_thrust,
            self.rocket_side_lever_y,
            self.rocket_attitude_pid,
            self.rocket_altitude_hold,
            self.rocket_position_hold_x,
            self.rocket_target_alt,
            self.rocket_target_x,
            self.enable_rocket,
        );
        self.world.rocket.manual_main_throttle = self.rocket_manual_main;
        self.world.rocket.manual_side_throttle = self.rocket_manual_side;
        self.world.rocket.spawn_in_world(
            &mut self.world.bodies,
            &mut self.world.colliders,
            vector![0.8, 0.46, 0.0],
            self.ground_friction,
        );

        self.world.drone = QuadcopterDrone::new(
            self.drone_mass,
            vector![
                self.drone_target_x,
                self.drone_target_y,
                self.drone_target_z
            ],
            self.enable_drone,
        );
        self.world.drone.enable_position_hold = self.drone_pos_hold;
        self.world.drone.enable_altitude_hold = self.drone_alt_hold;
        self.world.drone.enable_ground_effect = self.drone_ground_effect;
        self.world.drone.target_yaw_deg = self.drone_target_yaw_deg;
        self.world.drone.failed_motor = self.drone_failed_motor;
        self.world.drone.spawn_in_world(
            &mut self.world.bodies,
            &mut self.world.colliders,
            vector![1.6, 0.14, 0.0],
            self.ground_friction,
        );

        self.world.duck = MicroDuckRocket::from_config(
            self.duck_cfg.clone(),
            self.duck_cad.as_ref(),
            self.enable_duck,
        );
        self.world.duck.mode = self.duck_mode;
        if self.duck_onnx_policy != "velstand" {
            let _ = self.world.duck.set_onnx_policy(&self.duck_onnx_policy);
        }
        if self.duck_mode == DuckControlMode::ParachuteGlide && self.duck_cfg.parachute_enabled {
            self.world.duck.parachute_deployed = true;
            self.world.duck.parachute_deploy_frac = 0.35;
        }
        self.world.duck.manual_boot_throttle = self.duck_manual_boot;
        self.world.duck.manual_back_throttle = self.duck_manual_back;
        self.world.duck.manual_bamboo_throttle = self.duck_manual_bamboo;
        self.world.duck.failed_thruster = self.duck_failed_thruster;
        self.world.duck.failed_joint = self.duck_failed_joint;
        self.world.duck.head_target_yaw_deg = self.duck_head_yaw_deg;
        self.world.duck.head_target_pitch_deg = self.duck_head_pitch_deg;
        self.world.duck.head_target_roll_deg = self.duck_head_roll_deg;
        for (i, j) in self.world.duck.joints.iter_mut().enumerate() {
            if i < DUCK_NUM_JOINTS {
                j.manual_target_rad = self.duck_manual_targets_deg[i].to_radians();
            }
        }
        self.world.duck.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.duck.sensors.noise_scale = self.sensor_noise_scale;
        self.world.duck.spawn_in_world(
            &mut self.world.bodies,
            &mut self.world.colliders,
            &mut self.world.multibody_joints,
            self.ground_friction,
        );

        // Khoi phuc toan bo cac khoi da dung truoc do de khong bi mat khi bam Nem lai (R)
        let saved = self.saved_sandbox_blocks.clone();
        for blk in saved {
            self.world.spawn_sandbox_object(
                blk.shape,
                blk.material,
                vector![blk.pos[0], blk.pos[1], blk.pos[2]],
                blk.size,
                blk.is_static,
            );
        }

        self.world.cfd.enabled = self.enable_cfd_solver && !self.is_vacuum;
        if self.world.cfd.quality != self.room_cfd_quality {
            self.world
                .cfd
                .set_quality(self.room_cfd_quality, &self.world.env, 0.0);
        }
        self.world.seed_cfd_for_scene();
        self.room_tracers.clear();
        self.world.drone.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.drone.sensors.noise_scale = self.sensor_noise_scale;
        self.world.rocket.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.rocket.sensors.noise_scale = self.sensor_noise_scale;
        self.world.duck.sensors.enable_noisy_sensors = self.enable_noisy_sensors;
        self.world.duck.sensors.noise_scale = self.sensor_noise_scale;
        self.world.refresh_static_preview_forces();
        self.world.snapshot_initial_energy();

        self.rubber_trail.clear();
        self.glass_trail.clear();
        self.soft_trail.clear();
        self.rocket_trail.clear();
        self.drone_trail.clear();
        self.duck_trail.clear();
        self.wheel_skid_marks.clear();
        self.last_skid_pos = None;
        self.plot_history.clear();
        self.last_plot_time = -1.0;
        self.grabbed_body = None;
        self.grab_target_pos = None;
        self.hovered_body = None;
        self.active_gizmo_axis = None;
        self.hovered_gizmo_axis = None;
        self.fx_particles.clear();
        self.last_impact_fx_count = 0;
        self.accumulator = 0.0;
        self.reset_generation = self.reset_generation.wrapping_add(1);
    }

    /// Lay tam vi tri 3D cua vat the dang duoc chon (de ve 3D Transform Gizmo)
    pub fn selected_object_position(&self) -> Option<Vec3> {
        match self.selected_object {
            SelectedObject::None => None,
            SelectedObject::RubberBall if self.enable_rubber => self
                .world
                .bodies
                .get(self.rubber_handle)
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y, t.z)
                }),
            SelectedObject::GlassBall if self.enable_glass => {
                let broken = self
                    .world
                    .meta
                    .get(&self.glass_handle)
                    .map(|m| m.is_broken)
                    .unwrap_or(false);
                if broken {
                    None
                } else {
                    self.world.bodies.get(self.glass_handle).map(|rb| {
                        let t = rb.translation();
                        Vec3::new(t.x, t.y, t.z)
                    })
                }
            }
            SelectedObject::SoftBody if self.enable_soft_body => {
                let c = self.world.soft_body.center();
                Some(Vec3::new(c.x, c.y, c.z))
            }
            SelectedObject::Wheel if self.enable_wheel => {
                let p = self.world.wheel.pos;
                Some(Vec3::new(p.x, p.y, p.z))
            }
            SelectedObject::Rocket if self.enable_rocket => self
                .world
                .rocket
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y, t.z)
                }),
            SelectedObject::Drone if self.enable_drone => self
                .world
                .drone
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y, t.z)
                }),
            SelectedObject::MicroDuck if self.enable_duck => self
                .world
                .duck
                .handle
                .and_then(|h| self.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y, t.z)
                }),
            SelectedObject::SandboxBlock(h) => self.world.bodies.get(h).map(|rb| {
                let t = rb.translation();
                Vec3::new(t.x, t.y, t.z)
            }),
            _ => None,
        }
    }

    /// Dich chuyen vat the dang chon toi vi tri 3D moi (khi keo truc Gizmo X/Y/Z)
    pub fn set_selected_object_position(&mut self, mut pos: Vec3) {
        match self.selected_object {
            SelectedObject::RubberBall => {
                pos.y = pos.y.max(BALL_RADIUS + 0.01);
                if !self.is_running && self.world.time == 0.0 {
                    self.start_height = pos.y.clamp(0.5, 10.0);
                }
                if let Some(rb) = self.world.bodies.get_mut(self.rubber_handle) {
                    rb.set_translation(vector![pos.x, pos.y, pos.z], true);
                    rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                }
            }
            SelectedObject::GlassBall => {
                pos.y = pos.y.max(BALL_RADIUS + 0.01);
                if !self.is_running && self.world.time == 0.0 {
                    self.start_height = pos.y.clamp(0.5, 10.0);
                }
                if let Some(rb) = self.world.bodies.get_mut(self.glass_handle) {
                    rb.set_translation(vector![pos.x, pos.y, pos.z], true);
                    rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                }
            }
            SelectedObject::SoftBody => {
                pos.y = pos.y.max(BALL_RADIUS * 1.2 + 0.01);
                let cur = self.world.soft_body.center();
                let delta = vector![pos.x - cur.x, pos.y - cur.y, pos.z - cur.z];
                for p in &mut self.world.soft_body.positions {
                    *p += delta;
                }
                for v in &mut self.world.soft_body.velocities {
                    *v = vector![0.0, 0.0, 0.0];
                }
            }
            SelectedObject::Wheel => {
                pos.y = pos.y.max(self.wheel_radius);
                if !self.is_running && self.world.time == 0.0 {
                    self.wheel_drop_height = pos.y.clamp(0.2, 3.0);
                }
                self.world.wheel.pos = vector![pos.x, pos.y, pos.z];
                self.world.wheel.vel = vector![0.0, 0.0, 0.0];
            }
            SelectedObject::Rocket => {
                pos.y = pos.y.max(0.46);
                if let Some(rh) = self.world.rocket.handle {
                    if let Some(rb) = self.world.bodies.get_mut(rh) {
                        rb.set_translation(vector![pos.x, pos.y, pos.z], true);
                        rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                    }
                }
            }
            SelectedObject::Drone => {
                pos.y = pos.y.max(0.12);
                if let Some(dh) = self.world.drone.handle {
                    if let Some(rb) = self.world.bodies.get_mut(dh) {
                        rb.set_translation(vector![pos.x, pos.y, pos.z], true);
                        rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                    }
                }
                if !self.is_running {
                    self.drone_target_x = pos.x;
                    self.drone_target_y = pos.y.max(0.5);
                    self.drone_target_z = pos.z;
                }
            }
            SelectedObject::MicroDuck => {
                let min_y = self.world.duck.sole_height_below_trunk() + 0.002;
                pos.y = pos.y.max(min_y);
                if let Some(dh) = self.world.duck.handle {
                    if let Some(cur) = self.world.bodies.get(dh).map(|rb| *rb.translation()) {
                        let delta = vector![pos.x - cur.x, pos.y - cur.y, pos.z - cur.z];
                        self.world
                            .duck
                            .teleport_root_by_delta(&mut self.world.bodies, delta);
                    }
                }
                if !self.is_running {
                    self.duck_cfg.spawn_x_m = pos.x;
                    self.duck_cfg.spawn_y_m = pos.y;
                    self.duck_cfg.spawn_z_m = pos.z;
                    self.duck_cfg.target_x_m = pos.x;
                    self.duck_cfg.target_z_m = pos.z;
                }
            }
            SelectedObject::SandboxBlock(h) => {
                let min_y = self
                    .world
                    .sandbox_bodies
                    .iter()
                    .find(|b| b.handle == h)
                    .map(|b| b.size * 0.5 + 0.01)
                    .unwrap_or(0.2);
                pos.y = pos.y.max(min_y);
                if let Some(rb) = self.world.bodies.get_mut(h) {
                    rb.set_translation(vector![pos.x, pos.y, pos.z], true);
                    rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                    rb.set_angvel(vector![0.0, 0.0, 0.0], true);
                }
                if !self.is_running {
                    self.update_saved_sandbox_pos(h, pos);
                }
            }
            SelectedObject::None => {}
        }
    }

    /// Nap lai file `character_microduck/config.toml` tu o cung & ap dung ngay
    pub fn reload_duck_config(&mut self) {
        let (cfg, msg) = MicroDuckConfig::load_default();
        self.duck_cfg = cfg;
        self.duck_status_msg = msg;
        self.reset();
    }

    /// Luu toan bo thong so MicroDuck dang chinh trong UI ra `character_microduck/config.toml`
    pub fn save_duck_config(&mut self) {
        match self.duck_cfg.save_default() {
            Ok(p) => {
                self.duck_status_msg = format!("[SUCCESS] Da luu {}", p.display());
            }
            Err(e) => {
                self.duck_status_msg = format!("[ERROR] {}", e);
            }
        }
    }

    pub fn select_duck_onnx_policy(&mut self, policy_name: &str) {
        let lower = policy_name.trim().to_ascii_lowercase();
        if lower == "roller" || lower == "roller_crouch" {
            self.duck_cfg.roller_skates_enabled = true;
            self.world.duck.cfg.roller_skates_enabled = true;
            self.world.duck.update_foot_friction(
                &self.world.bodies,
                &mut self.world.colliders,
                self.ground_friction,
            );
        }
        match self.world.duck.set_onnx_policy(policy_name) {
            Ok(msg) => {
                self.duck_onnx_policy = self.world.duck.onnx_policy_name.clone();
                self.duck_status_msg = msg;
            }
            Err(err) => {
                self.duck_status_msg = format!("[ERROR] {err}");
            }
        }
    }

    pub fn replay_duck_onnx_policy(&mut self) {
        let pol = self.duck_onnx_policy.clone();
        self.duck_mode = DuckControlMode::OnnxWalk;
        self.reset();
        self.select_duck_onnx_policy(&pol);
        self.is_running = true;
    }

    pub fn start_flight_clip_recording(&mut self) {
        self.flight_clip_frames.clear();
        self.flight_clip_elapsed_s = 0.0;
        self.flight_clip_sample_acc_s = 0.0;
        self.flight_clip_origin_bevy = self
            .world
            .duck
            .handle
            .and_then(|h| self.world.bodies.get(h))
            .map(|rb| *rb.translation())
            .unwrap_or(vector![
                self.duck_cfg.spawn_x_m,
                self.duck_cfg.spawn_y_m,
                self.duck_cfg.spawn_z_m
            ]);
        self.flight_clip_recording = true;
        self.is_running = true;
        let first = self.world.duck.capture_flight_pose(
            &self.world.bodies,
            0.0,
            self.flight_clip_origin_bevy,
        );
        self.flight_clip_frames.push(first);
        self.flight_clip_status = format!(
            "[REC] Đang ghi clip `{}` (50 Hz Rapier3D)...",
            self.flight_clip_name
        );
    }

    pub fn sample_flight_clip_step(&mut self, dt: f32) {
        if !self.flight_clip_recording || !self.enable_duck {
            return;
        }
        const SAMPLE_DT: f32 = 1.0 / 50.0;
        const MAX_FRAMES: usize = 50 * 45; // tối đa 45 giây
        self.flight_clip_elapsed_s += dt;
        self.flight_clip_sample_acc_s += dt;
        while self.flight_clip_sample_acc_s >= SAMPLE_DT {
            self.flight_clip_sample_acc_s -= SAMPLE_DT;
            let frame = self.world.duck.capture_flight_pose(
                &self.world.bodies,
                self.flight_clip_elapsed_s,
                self.flight_clip_origin_bevy,
            );
            self.flight_clip_frames.push(frame);
            if self.flight_clip_frames.len() >= MAX_FRAMES {
                self.stop_and_save_flight_clip();
                break;
            }
        }
    }

    pub fn stop_and_save_flight_clip(&mut self) {
        self.flight_clip_recording = false;
        if self.flight_clip_frames.len() < 2 {
            self.flight_clip_status =
                "[WARN] Clip quá ngắn (< 2 frame), chưa lưu.".to_string();
            return;
        }
        let clip = FlightClip {
            name: self.flight_clip_name.clone(),
            mode: format!("{:?}", self.duck_mode),
            exported_at_unix_s: 0,
            sample_hz: 50.0,
            gravity_mps2: self.gravity_y.abs().clamp(0.5, 25.0),
            wind_mps: self.wind_speed,
            wind_compass_deg: sim_azimuth_deg_to_compass_deg(self.wind_azimuth_deg),
            back_jetpack: self.duck_cfg.back_enabled,
            boot_thrusters: self.duck_cfg.boot_enabled,
            bamboo_copter: self.duck_cfg.bamboo_enabled,
            mini_wings: self.duck_cfg.wings_enabled,
            parachute: self.duck_cfg.parachute_enabled,
            frames: self.flight_clip_frames.clone(),
        };
        let n = clip.frames.len();
        let dur = clip.frames.last().map(|f| f.t_s).unwrap_or(0.0);
        match save_flight_clip(&clip, None) {
            Ok(path) => {
                self.flight_clip_status = format!(
                    "[SUCCESS] Đã xuất {} frame ({:.1}s) -> {}",
                    n,
                    dur,
                    path.file_name()
                        .and_then(|s| s.to_str())
                        .unwrap_or("clip.duckflight.json")
                );
                self.duck_sync_banner = self.flight_clip_status.clone();
            }
            Err(e) => {
                self.flight_clip_status = format!("[ERROR] {e}");
            }
        }
    }

    pub fn refresh_onnx_policies(&mut self) {
        self.duck_onnx_policies = discover_onnx_policies();
        self.duck_status_msg = format!(
            "[ONNX] Tim thay {} policy tu desktop",
            self.duck_onnx_policies.len()
        );
    }

    /// Dat gio trong phong lab theo dung don vi Desktop (km/h + la ban 8 huong 0=Bac, 90=Dong, 180=Nam, 270=Tay)
    pub fn apply_wind_compass_kmh(&mut self, kmh: f32, compass_deg: f32) {
        self.is_vacuum = false;
        self.enable_wind = true;
        self.enable_drag = true;
        self.wind_speed = (kmh.max(0.0) / 3.6).clamp(0.0, 45.0);
        self.wind_azimuth_deg = compass_deg_to_sim_azimuth_deg(compass_deg);
        self.wind_elevation_deg = 0.0;
        self.duck_sync_banner = format!(
            "[WIND] Da dat gio {:.0} km/h ({:.1} m/s) · La ban {:.0}° -> Azimuth {:.0}°",
            kmh, self.wind_speed, compass_deg, self.wind_azimuth_deg
        );
    }

    /// Nap trang thai gio, phu kien va thong so truyen tu Desktop (`--desktop-sync <json>`)
    pub fn apply_desktop_inbound_sync(&mut self, path: &std::path::Path) {
        let Ok(sync) = load_desktop_inbound_sync(path) else {
            self.duck_sync_banner = format!(
                "[WARN] Khong doc duoc file dong bo desktop: {}",
                path.display()
            );
            return;
        };

        if let Some(g) = sync.gravity_mps2 {
            self.gravity_y = -g.abs().clamp(0.5, 25.0);
        }
        if let Some(m) = sync.duck_dry_mass_kg {
            self.duck_cfg.robot_dry_mass_kg = m.clamp(0.2, 5.0);
        }
        if let Some(mu) = sync.surface_mu {
            self.ground_friction = mu.clamp(0.04, 1.4);
        }
        if let Some(crr) = sync.desktop_crr {
            self.duck_cfg.roller_skates_crr = crr.clamp(0.004, 0.2);
        }
        if let Some(v) = sync.back_jetpack {
            self.duck_cfg.back_enabled = v;
        }
        if let Some(v) = sync.boot_thrusters {
            self.duck_cfg.boot_enabled = v;
        }
        if let Some(v) = sync.bamboo_copter {
            self.duck_cfg.bamboo_enabled = v;
        }
        if let Some(v) = sync.mini_wings {
            self.duck_cfg.wings_enabled = v;
        }
        if let Some(v) = sync.parachute {
            self.duck_cfg.parachute_enabled = v;
        }
        if let Some(v) = sync.roller_skates {
            self.duck_cfg.roller_skates_enabled = v;
        }
        if let Some(v) = sync.back_jet_thrust_each_n {
            self.duck_cfg.back_max_thrust_each_n = v.clamp(0.5, 25.0);
        }
        if let Some(v) = sync.boot_jet_thrust_each_n {
            self.duck_cfg.boot_max_thrust_each_n = v.clamp(0.5, 25.0);
        }
        if let Some(v) = sync.copter_rotor_radius_m {
            self.duck_cfg.bamboo_rotor_radius_m = v.clamp(0.06, 0.35);
        }
        if let Some(v) = sync.copter_max_rpm {
            self.duck_cfg.bamboo_max_rpm = v.clamp(2500.0, 14000.0);
        }
        if let Some(v) = sync.wing_area_each_m2 {
            self.duck_cfg.wings_area_each_m2 = v.clamp(0.006, 0.12);
        }
        if let Some(v) = sync.parachute_radius_m {
            self.duck_cfg.parachute_radius_m = v.clamp(0.20, 1.30);
        }
        if let Some(v) = sync.parachute_cd {
            self.duck_cfg.parachute_cd = v.clamp(0.5, 2.5);
        }
        if let Some(kmh) = sync.wind_kmh {
            let dir = sync.wind_dir_deg.unwrap_or(90.0);
            self.apply_wind_compass_kmh(kmh, dir);
            self.wind_flow_mode = WindFlowMode::TurbulentDryden;
            self.turbulence_intensity = 0.25;
        }

        if let Some(pol) = sync.onnx_policy {
            self.duck_onnx_policy = pol;
        }
        if sync.start_in_onnx == Some(true) {
            self.duck_mode = DuckControlMode::OnnxWalk;
        }
        self.enable_duck = true;
        self.selected_object = SelectedObject::MicroDuck;
        self.reset();
        if self.duck_mode == DuckControlMode::OnnxWalk {
            let pol = self.duck_onnx_policy.clone();
            self.select_duck_onnx_policy(&pol);
        }
        self.duck_sync_banner = format!(
            "[SYNC] Da nhan boi canh tu Desktop (Gio {:.1} m/s · Patin={} · Policy={})",
            self.wind_speed, self.duck_cfg.roller_skates_enabled, self.duck_onnx_policy
        );
    }

    fn build_desktop_profile(&self) -> DesktopPhysicsProfile {
        let surf_spec = self.ground_surface.spec();
        DesktopPhysicsProfile {
            exported_at_unix_s: 0,
            source_surface: self.ground_surface.label().to_string(),
            source_policy: self.duck_onnx_policy.clone(),
            gravity_mps2: self.gravity_y.abs().clamp(0.5, 25.0),
            desktop_crr: if self.duck_cfg.roller_skates_enabled {
                self.duck_cfg.roller_skates_crr
            } else {
                surf_spec.rolling_resistance_crr.clamp(0.004, 0.12)
            },
            window_crr: (surf_spec.rolling_resistance_crr * 2.2).clamp(0.018, 0.16),
            surface_mu: self.ground_friction.clamp(0.06, 1.40),
            air_drag_scale: if self.enable_drag && !self.is_vacuum {
                1.0
            } else {
                0.0
            },
            wind_scale: if self.enable_wind && !self.is_vacuum {
                1.0
            } else {
                0.0
            },
            duck_cfg: self.duck_cfg.clone(),
            wind_cal: self.duck_last_wind_cal.clone(),
        }
    }

    /// Chay quet gio Rapier3D that (Patin / Taskbar / Cua so / Chong gio) va xuat ra `desktop_physics_profile.json`
    pub fn run_wind_calibration_and_export_desktop(&mut self) {
        let cal = run_wind_calibration_sweep(
            &self.duck_cfg,
            self.duck_cad.as_ref(),
            self.gravity_y,
            self.wind_speed,
            self.wind_azimuth_deg,
            self.wind_flow_mode,
        );
        self.duck_last_wind_cal = cal;
        let _ = self.duck_cfg.save_default();
        let profile = self.build_desktop_profile();
        match export_desktop_physics_profile(&profile) {
            Ok(p) => {
                self.duck_sync_banner = format!(
                    "[SUCCESS] Da quet gio & xuat profile -> {}",
                    p.display()
                );
                self.duck_status_msg = self.duck_last_wind_cal.calibration_notes.clone();
            }
            Err(e) => {
                self.duck_sync_banner = format!("[ERROR] {e}");
            }
        }
    }

    /// Xuat nhanh profile hien tai (giu ket qua do gio gan nhat) ra `desktop_physics_profile.json`
    pub fn export_desktop_profile_quick(&mut self) {
        self.duck_last_wind_cal.measured_wind_speed_mps = self.wind_speed;
        self.duck_last_wind_cal.measured_wind_azimuth_deg = self.wind_azimuth_deg;
        let _ = self.duck_cfg.save_default();
        let profile = self.build_desktop_profile();
        match export_desktop_physics_profile(&profile) {
            Ok(p) => {
                self.duck_sync_banner = format!("[SUCCESS] Da xuat nhanh -> {}", p.display());
            }
            Err(e) => {
                self.duck_sync_banner = format!("[ERROR] {e}");
            }
        }
    }

    /// Sinh 1 hat hieu ung (khoi dong co ten lua hoac tia lua va cham)
    pub fn emit_fx_particle(&mut self, p: FxParticle) {
        if self.fx_particles.len() >= 192 {
            self.fx_particles.remove(0);
        }
        self.fx_particles.push(p);
    }

    /// Them 1 khoi Sandbox va luu vao bo cuc (giu nguyen khi dung truoc luc nem hoac bam Reset)
    pub fn add_sandbox_block(
        &mut self,
        shape: PrimitiveShape,
        material: PrimitiveMaterial,
        pos: Vector<f32>,
        size: f32,
        is_static: bool,
    ) {
        self.world
            .spawn_sandbox_object(shape, material, pos, size, is_static);
        self.saved_sandbox_blocks.push(SavedSandboxBlock {
            shape,
            material,
            pos: [pos.x, pos.y, pos.z],
            size,
            is_static,
        });
    }

    /// Cap nhat vi tri da luu cua khoi khi nguoi dung keo xep luc dang Tam dung
    pub fn update_saved_sandbox_pos(&mut self, handle: RigidBodyHandle, pos: Vec3) {
        if let Some(idx) = self
            .world
            .sandbox_bodies
            .iter()
            .position(|b| b.handle == handle)
        {
            if let Some(saved) = self.saved_sandbox_blocks.get_mut(idx) {
                saved.pos = [pos.x, pos.y, pos.z];
            }
        }
    }

    /// Xay nhanh thap 6 khoi hinh vuong de thu nem bong / cam nem vao
    pub fn spawn_pyramid_stack(&mut self) {
        let s = self.spawn_size.clamp(0.32, 0.55);
        let gap = 0.02;
        let base_x = 3.5;
        let base_z = 0.0;
        let mat = self.spawn_material;

        // Tang 1: 3 khoi
        for i in -1..=1 {
            self.add_sandbox_block(
                PrimitiveShape::Cube,
                mat,
                vector![base_x, s * 0.5 + 0.005, base_z + i as f32 * (s + gap)],
                s,
                false,
            );
        }
        // Tang 2: 2 khoi
        for i in 0..2 {
            let z_off = (i as f32 - 0.5) * (s + gap);
            self.add_sandbox_block(
                PrimitiveShape::Cube,
                mat,
                vector![base_x, s * 1.5 + 0.01, base_z + z_off],
                s,
                false,
            );
        }
        // Tang 3: 1 dinh tam giac
        self.add_sandbox_block(
            PrimitiveShape::TrianglePrism,
            mat,
            vector![base_x, s * 2.5 + 0.015, base_z],
            s,
            false,
        );
    }

    /// Xep nhanh hang 6 khoi tru/vuong de thu hieu ung day chuyen
    pub fn spawn_domino_row(&mut self) {
        let s = 0.38;
        let mat = self.spawn_material;
        for i in 0..6 {
            self.add_sandbox_block(
                PrimitiveShape::Cylinder,
                mat,
                vector![1.8 + i as f32 * 0.52, s * 0.5 + 0.005, 0.0],
                s,
                false,
            );
        }
    }

    /// Xay nhanh Con lac lo xo (khoi nang treo bang lo xo - giam chan vao diem neo y=4.2m)
    pub fn spawn_spring_pendulum(&mut self) {
        let anchor = vector![2.4, 4.2, 0.0];
        let start = vector![3.6, 2.4, 0.0];
        let h = self.world.spawn_sandbox_object(
            PrimitiveShape::Sphere,
            PrimitiveMaterial::Steel,
            start,
            0.36,
            false,
        );
        self.saved_sandbox_blocks.push(SavedSandboxBlock {
            shape: PrimitiveShape::Sphere,
            material: PrimitiveMaterial::Steel,
            pos: [start.x, start.y, start.z],
            size: 0.36,
            is_static: false,
        });
        self.world.add_spring(
            h,
            None,
            anchor,
            1.65,
            self.spring_stiffness_k.max(120.0),
            self.spring_damping_c,
            self.spring_max_tension_n.max(800.0),
        );
        self.selected_object = SelectedObject::SandboxBlock(h);
    }

    /// Xay nhanh Cau treo dan hoi 4 nhip (2 tru co dinh + 4 khoi go noi bang 5 lo xo Hooke - Kelvin-Voigt)
    pub fn spawn_elastic_bridge(&mut self) {
        let y = 2.2_f32;
        let p_left = vector![0.2, y, 0.0];
        let p_right = vector![4.7, y, 0.0];
        let mut handles = Vec::with_capacity(4);
        for i in 0..4 {
            let x = 1.1 + i as f32 * 0.9;
            let h = self.world.spawn_sandbox_object(
                PrimitiveShape::Cube,
                PrimitiveMaterial::Wood,
                vector![x, y, 0.0],
                0.38,
                false,
            );
            self.saved_sandbox_blocks.push(SavedSandboxBlock {
                shape: PrimitiveShape::Cube,
                material: PrimitiveMaterial::Wood,
                pos: [x, y, 0.0],
                size: 0.38,
                is_static: false,
            });
            handles.push(h);
        }
        let k = self.spring_stiffness_k.max(160.0);
        let c = self.spring_damping_c.max(6.0);
        let max_t = self.spring_max_tension_n.max(600.0);
        self.world.add_spring(handles[0], None, p_left, 0.85, k, c, max_t);
        for pair in handles.windows(2) {
            self.world
                .add_spring(pair[0], Some(pair[1]), vector![0.0, 0.0, 0.0], 0.85, k, c, max_t);
        }
        self.world
            .add_spring(handles[3], None, p_right, 0.85, k, c, max_t);
    }

    /// Treo vat the dang chon (hoac bong Cao su) bang 1 lo xo vao diem phia tren +1.8m
    pub fn attach_spring_to_selected(&mut self) {
        let target_h = match self.selected_object {
            SelectedObject::SandboxBlock(h) => Some(h),
            SelectedObject::RubberBall => Some(self.rubber_handle),
            SelectedObject::GlassBall => Some(self.glass_handle),
            _ => self.world.sandbox_bodies.last().map(|b| b.handle),
        };
        if let Some(h) = target_h {
            if let Some(pos) = self.world.bodies.get(h).map(|rb| *rb.translation()) {
                let anchor = pos + vector![0.0, 1.8, 0.0];
                self.world.add_spring(
                    h,
                    None,
                    anchor,
                    1.3,
                    self.spring_stiffness_k,
                    self.spring_damping_c,
                    self.spring_max_tension_n,
                );
            }
        }
    }

    /// Luu ban sao phong vao ngan xep Undo (toi da 20 buoc)
    pub fn push_room_undo(&mut self) {
        if self.room_undo_stack.len() >= 20 {
            self.room_undo_stack.remove(0);
        }
        self.room_undo_stack.push(self.world.room.clone());
        self.room_redo_stack.clear();
    }

    pub fn undo_room(&mut self) {
        if let Some(prev) = self.room_undo_stack.pop() {
            self.room_redo_stack.push(self.world.room.clone());
            self.world.room = prev;
            self.world.room.bump_geometry();
            self.world.room.bump_fans();
        }
    }

    pub fn redo_room(&mut self) {
        if let Some(next) = self.room_redo_stack.pop() {
            self.room_undo_stack.push(self.world.room.clone());
            self.world.room = next;
            self.world.room.bump_geometry();
            self.world.room.bump_fans();
        }
    }

    /// Cap nhat gia tri thuc tu luoi CFD 3D cho tat ca Dau do diem 3D (Air Probes)
    pub fn update_air_probes(&mut self) {
        if !self.world.cfd.enabled || self.is_vacuum {
            for pr in &mut self.air_probes {
                pr.live_vel = Vec3::ZERO;
                pr.live_speed_mps = 0.0;
                pr.live_dp_pa = 0.0;
                pr.live_vorticity = 0.0;
            }
            return;
        }
        let rho_ref = crate::physics::solvers::cfd_grid::moist_air_density(
            self.world.cfd.ambient_temp_c,
            self.world.cfd.ambient_rh_pct,
            crate::physics::solvers::cfd_grid::P_ATM_STANDARD_PA,
        );
        for pr in &mut self.air_probes {
            if !pr.enabled {
                continue;
            }
            let p = vector![pr.pos.x, pr.pos.y, pr.pos.z];
            let v = self
                .world
                .cfd
                .sample_velocity_trilinear(p)
                .unwrap_or(vector![0.0, 0.0, 0.0]);
            pr.live_vel = Vec3::new(v.x, v.y, v.z);
            pr.live_speed_mps = pr.live_vel.length();
            pr.live_temp_c = self.world.cfd.sample_temperature_trilinear(p);
            pr.live_rh_pct = self.world.cfd.sample_humidity_trilinear(p);
            pr.live_dp_pa = self.world.cfd.sample_gauge_pressure_pa(p, rho_ref);
            pr.live_vorticity = self.world.cfd.sample_vorticity_mag(p);
            pr.live_co2_ppm = self.world.cfd.sample_co2_trilinear(p);
            pr.live_age_s = self.world.cfd.sample_age_of_air_trilinear(p);
            let (pmv, ppd) = crate::physics::solvers::room_hvac::compute_pmv_ppd(
                pr.live_temp_c,
                pr.live_temp_c,
                pr.live_speed_mps,
                pr.live_rh_pct,
                self.world.room.occupant_met,
                self.world.room.occupant_clo,
            );
            let tu_est = (25.0 + pr.live_vorticity * 4.5).clamp(15.0, 55.0);
            pr.live_pmv = pmv;
            pr.live_ppd_pct = ppd;
            pr.live_dr_pct = crate::physics::solvers::room_hvac::compute_draft_rating(
                pr.live_temp_c,
                pr.live_speed_mps,
                tu_est,
            );
        }
    }

    /// Xuat toan bo bang lich su do dac (`plot_history`) ra file CSV chuan Excel/Python tai `exports/telemetry.csv`
    pub fn export_telemetry_csv(&mut self) {
        let dir = std::path::Path::new("exports");
        if let Err(e) = std::fs::create_dir_all(dir) {
            self.io_status_msg = format!("[ERROR] Khong tao duoc thu muc exports: {}", e);
            return;
        }
        let path = dir.join("telemetry.csv");
        let mut out = String::from(
            "t_s,rubber_y,glass_y,energy_k_j,energy_u_j,room_avg_t_c,room_min_t_c,room_max_t_c,room_ach,room_rh_pct,room_dp_pa,probe0_v_mps,probe0_t_c,rocket_pc_bar,rocket_thrust_n,rocket_wall_in_k,rocket_wall_out_k,rocket_thermal_stress_mpa,rocket_max_q_kpa\n",
        );
        for s in &self.plot_history {
            out.push_str(&format!(
                "{:.4},{:.4},{:.4},{:.4},{:.4},{:.3},{:.3},{:.3},{:.2},{:.2},{:.3},{:.3},{:.3},{:.2},{:.2},{:.2},{:.2},{:.2},{:.3}\n",
                s.t,
                s.rubber_y,
                s.glass_y,
                s.energy_k,
                s.energy_u,
                s.room_avg_t,
                s.room_min_t,
                s.room_max_t,
                s.room_ach,
                s.room_avg_rh,
                s.room_dp_pa,
                s.probe0_speed,
                s.probe0_temp,
                s.rocket_pc_bar,
                s.rocket_thrust,
                s.rocket_wall_in_k,
                s.rocket_wall_out_k,
                s.rocket_thermal_stress_mpa,
                s.rocket_max_q_kpa
            ));
        }
        match std::fs::write(&path, out) {
            Ok(_) => {
                self.io_status_msg = format!(
                    "[SUCCESS] Da xuat {} mau ra {}",
                    self.plot_history.len(),
                    path.display()
                );
            }
            Err(e) => {
                self.io_status_msg = format!("[ERROR] Loi ghi CSV: {}", e);
            }
        }
    }

    /// Luu bo cuc Phong custom (kich thuoc, 4 tuong, nhiet/am, cua so, vach ve tay, quat, nguon nhiet) ra `exports/room_layout.txt`
    pub fn save_room_layout_file(&mut self) {
        let dir = std::path::Path::new("exports");
        if let Err(e) = std::fs::create_dir_all(dir) {
            self.io_status_msg = format!("[ERROR] {}", e);
            return;
        }
        let path = dir.join("room_layout.txt");
        let rm = &self.world.room;
        let mut s = String::new();
        s.push_str(&format!(
            "ROOM {:.3} {:.3} {:.3} {} {} {} {} {} {:.2} {:.2} {:.2} {:.2} {:.3}\n",
            rm.length_x,
            rm.width_z,
            rm.height_y,
            rm.wall_west as u8,
            rm.wall_east as u8,
            rm.wall_north as u8,
            rm.wall_south as u8,
            rm.has_ceiling as u8,
            rm.indoor_init_temp_c,
            rm.outdoor_temp_c,
            rm.indoor_init_rh_pct,
            rm.outdoor_rh_pct,
            rm.wall_u_value_w_m2k
        ));
        for op in &rm.openings {
            let side_id = match op.side {
                crate::physics::solvers::room_hvac::RoomWallSide::West => 0,
                crate::physics::solvers::room_hvac::RoomWallSide::East => 1,
                crate::physics::solvers::room_hvac::RoomWallSide::North => 2,
                crate::physics::solvers::room_hvac::RoomWallSide::South => 3,
            };
            s.push_str(&format!(
                "OPENING {} {:.3} {:.3} {:.3} {:.3} {} {} {:.3}\n",
                side_id,
                op.u_center,
                op.width_m,
                op.bottom_y_m,
                op.top_y_m,
                op.is_open as u8,
                op.is_door as u8,
                op.open_fraction
            ));
        }
        for w in &rm.drawn_walls {
            s.push_str(&format!(
                "WALL {:.3} {:.3} {:.3} {:.3} {:.3} {:.3} {:.3}\n",
                w.x0, w.z0, w.x1, w.z1, w.bottom_y_m, w.height_m, w.thickness_m
            ));
        }
        for f in &rm.fans {
            let kind_id = match f.kind {
                crate::physics::solvers::room_hvac::FanKind::Ceiling => 0,
                crate::physics::solvers::room_hvac::FanKind::Standing => 1,
                crate::physics::solvers::room_hvac::FanKind::AirConditioner => 2,
                crate::physics::solvers::room_hvac::FanKind::ExhaustHood => 3,
            };
            s.push_str(&format!(
                "FAN {} {} {:.3} {:.3} {:.3} {:.3} {:.1} {} {:.2} {:.1} {:.1} {}\n",
                kind_id,
                f.enabled as u8,
                f.pos_x,
                f.pos_z,
                f.mount_height_m,
                f.radius_m,
                f.rpm,
                f.reverse_flow as u8,
                f.set_temp_c,
                f.yaw_deg,
                f.tilt_deg,
                f.oscillate as u8
            ));
        }
        for hs in &rm.heat_sources {
            s.push_str(&format!(
                "HEAT {} {:.3} {:.3} {:.3} {:.1} {:.3} {:.2}\n",
                hs.enabled as u8,
                hs.pos_x,
                hs.pos_z,
                hs.height_y,
                hs.power_watts,
                hs.radius_m,
                hs.co2_emission_lpm
            ));
        }
        for it in &rm.furniture {
            let kind_id = match it.kind {
                crate::physics::solvers::room_hvac::FurnitureKind::Bed => 0,
                crate::physics::solvers::room_hvac::FurnitureKind::Wardrobe => 1,
                crate::physics::solvers::room_hvac::FurnitureKind::Desk => 2,
                crate::physics::solvers::room_hvac::FurnitureKind::Partition => 3,
                crate::physics::solvers::room_hvac::FurnitureKind::CustomBox => 4,
            };
            s.push_str(&format!(
                "FURNITURE {} {} {:.3} {:.3} {:.3} {:.3} {:.3} {:.1}\n",
                kind_id,
                it.enabled as u8,
                it.pos_x,
                it.pos_z,
                it.size_x,
                it.size_y,
                it.size_z,
                it.yaw_deg
            ));
        }
        match std::fs::write(&path, s) {
            Ok(_) => self.io_status_msg = format!("[SUCCESS] Da luu phong vao {}", path.display()),
            Err(e) => self.io_status_msg = format!("[ERROR] {}", e),
        }
    }

    /// Nap lai bo cuc Phong custom tu `exports/room_layout.txt`
    pub fn load_room_layout_file(&mut self) {
        let path = std::path::Path::new("exports").join("room_layout.txt");
        let Ok(txt) = std::fs::read_to_string(&path) else {
            self.io_status_msg = format!("[WARN] Chua co file {}", path.display());
            return;
        };
        self.push_room_undo();
        self.world.room.enabled = true;
        self.world.room.openings.clear();
        self.world.room.drawn_walls.clear();
        self.world.room.furniture.clear();
        self.world.room.fans.clear();
        self.world.room.heat_sources.clear();

        for line in txt.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.is_empty() {
                continue;
            }
            let pf = |i: usize, def: f32| -> f32 {
                parts.get(i).and_then(|s| s.parse::<f32>().ok()).unwrap_or(def)
            };
            let pu = |i: usize, def: u8| -> u8 {
                parts.get(i).and_then(|s| s.parse::<u8>().ok()).unwrap_or(def)
            };
            match parts[0] {
                "ROOM" => {
                    self.world.room.length_x = pf(1, 6.0);
                    self.world.room.width_z = pf(2, 4.8);
                    self.world.room.height_y = pf(3, 3.2);
                    self.world.room.wall_west = pu(4, 1) != 0;
                    self.world.room.wall_east = pu(5, 1) != 0;
                    self.world.room.wall_north = pu(6, 1) != 0;
                    self.world.room.wall_south = pu(7, 1) != 0;
                    self.world.room.has_ceiling = pu(8, 1) != 0;
                    self.world.room.indoor_init_temp_c = pf(9, 28.0);
                    self.world.room.outdoor_temp_c = pf(10, 24.0);
                    self.world.room.indoor_init_rh_pct = pf(11, 65.0);
                    self.world.room.outdoor_rh_pct = pf(12, 60.0);
                    self.world.room.wall_u_value_w_m2k = pf(13, 0.0);
                }
                "OPENING" => {
                    let side = match pu(1, 0) {
                        0 => crate::physics::solvers::room_hvac::RoomWallSide::West,
                        1 => crate::physics::solvers::room_hvac::RoomWallSide::East,
                        2 => crate::physics::solvers::room_hvac::RoomWallSide::North,
                        _ => crate::physics::solvers::room_hvac::RoomWallSide::South,
                    };
                    self.world
                        .room
                        .openings
                        .push(crate::physics::solvers::room_hvac::RoomOpening {
                            side,
                            u_center: pf(2, 0.5),
                            width_m: pf(3, 1.3),
                            bottom_y_m: pf(4, 0.9),
                            top_y_m: pf(5, 2.2),
                            is_open: pu(6, 1) != 0,
                            is_door: pu(7, 0) != 0,
                            open_fraction: pf(8, 1.0),
                        });
                }
                "WALL" => {
                    self.world.room.drawn_walls.push(
                        crate::physics::solvers::room_hvac::DrawnWallSegment {
                            x0: pf(1, 0.0),
                            z0: pf(2, 0.0),
                            x1: pf(3, 1.0),
                            z1: pf(4, 0.0),
                            bottom_y_m: pf(5, 0.0),
                            height_m: pf(6, 2.2),
                            thickness_m: pf(7, 0.14),
                        },
                    );
                }
                "FAN" => {
                    let k = pu(1, 0);
                    let x = pf(3, 2.4);
                    let z = pf(4, 0.0);
                    let yaw = pf(10, 0.0);
                    let id = match k {
                        0 => self.world.room.add_ceiling_fan(x, z),
                        1 => self.world.room.add_standing_fan(x, z, yaw),
                        2 => self.world.room.add_ac_unit(x, z, yaw),
                        _ => self.world.room.add_exhaust_hood(x, z),
                    };
                    if let Some(f) = self.world.room.fans.iter_mut().find(|f| f.id == id) {
                        f.enabled = pu(2, 1) != 0;
                        f.mount_height_m = pf(5, f.mount_height_m);
                        f.radius_m = pf(6, f.radius_m);
                        f.rpm = pf(7, f.rpm);
                        f.reverse_flow = pu(8, 0) != 0;
                        f.set_temp_c = pf(9, f.set_temp_c);
                        f.tilt_deg = pf(11, f.tilt_deg);
                        f.oscillate = pu(12, 0) != 0;
                    }
                }
                "HEAT" => {
                    let id = self.world.room.add_heat_and_co2_source(
                        pf(2, 2.4),
                        pf(3, 0.0),
                        pf(5, 1500.0),
                        pf(7, 0.0),
                        "Nguồn nhiệt",
                    );
                    if let Some(hs) = self.world.room.heat_sources.iter_mut().find(|h| h.id == id) {
                        hs.enabled = pu(1, 1) != 0;
                        hs.height_y = pf(4, 0.65);
                        hs.radius_m = pf(6, 0.36);
                    }
                }
                "FURNITURE" => {
                    let kind = match pu(1, 4) {
                        0 => crate::physics::solvers::room_hvac::FurnitureKind::Bed,
                        1 => crate::physics::solvers::room_hvac::FurnitureKind::Wardrobe,
                        2 => crate::physics::solvers::room_hvac::FurnitureKind::Desk,
                        3 => crate::physics::solvers::room_hvac::FurnitureKind::Partition,
                        _ => crate::physics::solvers::room_hvac::FurnitureKind::CustomBox,
                    };
                    let id = self
                        .world
                        .room
                        .add_furniture(kind, pf(3, 2.4), pf(4, 0.0), pf(8, 0.0));
                    if let Some(it) = self.world.room.furniture.iter_mut().find(|f| f.id == id) {
                        it.enabled = pu(2, 1) != 0;
                        it.size_x = pf(5, it.size_x);
                        it.size_y = pf(6, it.size_y);
                        it.size_z = pf(7, it.size_z);
                    }
                }
                _ => {}
            }
        }
        self.world.room.bump_geometry();
        self.world.room.bump_fans();
        self.world.seed_cfd_for_scene();
        self.io_status_msg = format!("[SUCCESS] Da nap phong tu {}", path.display());
    }
}

#[test]
fn onnx_walk_in_jetpack_scene() {
    let mut sim = SimState::new();
    sim.apply_experiment(ExperimentPreset::MicroDuckJetpack);
    assert!(!sim.is_running);
    assert!(sim.duck_cfg.boot_enabled && sim.duck_cfg.back_enabled);
    let handle = sim.world.duck.handle.unwrap();
    let start = sim.world.bodies[handle].translation().x;
    sim.start_onnx_walk();
    assert!(sim.is_running);
    for _ in 0..155 {
        sim.sync_live_params();
        sim.onnx_walk_input(0., 0.);
        sim.world.begin_render_frame();
        for _ in 0..8 {
            sim.world.step();
            assert!(!sim.world.duck.is_fallen);
        }
    }
    let distance = sim.world.bodies[handle].translation().x - start;
    eprintln!("Jetpack ONNX demo: {distance:.3} m, wind {:.1} m/s", sim.wind_speed);
    assert!(distance > 0.05);
    assert_eq!(sim.world.duck.cmd_forward, 0.);
    sim.start_onnx_walk();
    sim.onnx_walk_input(-1., 0.);
    assert_eq!(sim.world.duck.cmd_forward, -1.);
    sim.onnx_walk_input(0., 0.);
    assert_eq!(sim.world.duck.cmd_forward, 0.);
    sim.duck_ui_cmd_turn = 1.;
    sim.onnx_walk_input(0., 0.);
    assert_eq!(sim.world.duck.cmd_turn, 1.);
}
