use bevy::prelude::*;
use rapier3d::prelude::*;

use crate::physics::environment::{Environment, MapPreset, WindFlowMode};
use crate::physics::material::MaterialSpec;
use crate::physics::robotics::drone::QuadcopterDrone;
use crate::physics::robotics::duck_loader::{
    load_microduck_cad_assembly, DuckCadAssembly, MicroDuckConfig,
};
use crate::physics::robotics::duck_rocket::{
    DuckControlMode, MicroDuckRocket, DUCK_NUM_JOINTS,
};
use crate::physics::robotics::rocket::RocketHopper;
use crate::physics::solvers::soft_body::XpbdSoftBody;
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
pub struct MicroDuckBootPodEntity {
    pub side: i8,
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
    Settings,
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
    FullSandbox,
}

impl ExperimentPreset {
    pub const ALL: [ExperimentPreset; 12] = [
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
            ExperimentPreset::SphWaterPool => "6. Hồ nước SPH (2.016 hạt)",
            ExperimentPreset::PacejkaWheelLab => "7. Bánh xe Pacejka",
            ExperimentPreset::RocketHopper => "8. Khối Tên lửa (Bay & AoA)",
            ExperimentPreset::QuadcopterWindLab => "9. Drone 4 cánh (Hầm gió CFD)",
            ExperimentPreset::MicroDuckJetpack => "10. Vịt MicroDuck (14 Khớp + 4 Tên lửa)",
            ExperimentPreset::FullSandbox => "11. Tổng hợp (Tất cả)",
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
                "CAD 1:1 (15 link, 14 khớp PID XL330) + 2 tên lửa chân gắn thẳng vào bàn chân & 2 tên lửa lưng — bẻ khớp chân để lái bay!"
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

    // Khí quyển & trường gió CFD 3D (Thẳng / Nhiễu Dryden / Xoáy Rankine / Cắt tầng)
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
    pub duck_failed_thruster: Option<usize>,
    pub duck_failed_joint: Option<usize>,
    pub duck_manual_targets_deg: [f32; DUCK_NUM_JOINTS],
    pub duck_head_yaw_deg: f32,
    pub duck_head_pitch_deg: f32,
    pub duck_head_roll_deg: f32,
    /// Lenh giu nut tu Bo dieu khien RC tren man hinh (cong hop voi ban phim WASD/U-J/Q-E)
    pub duck_ui_cmd_fwd: f32,
    pub duck_ui_cmd_right: f32,
    pub duck_ui_cmd_turn: f32,
    pub duck_ui_cmd_alt: f32,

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
            show_wind_mask: true,
            show_cfd_streamlines: true,
            show_rotor_downwash: true,
            show_impacts: true,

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
            duck_failed_thruster: None,
            duck_failed_joint: None,
            duck_manual_targets_deg: [0.0; DUCK_NUM_JOINTS],
            duck_head_yaw_deg: 0.0,
            duck_head_pitch_deg: 0.0,
            duck_head_roll_deg: 0.0,
            duck_ui_cmd_fwd: 0.0,
            duck_ui_cmd_right: 0.0,
            duck_ui_cmd_turn: 0.0,
            duck_ui_cmd_alt: 0.0,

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
        };
        state.reset();
        state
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
                self.show_wind_mask = false;
                self.show_no_force_line = false;
                self.show_custom_trajectory = false;
                self.show_throw_vector = false;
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
                self.map_preset = MapPreset::FlatGround;
                self.is_vacuum = false;
                self.enable_rubber = false;
                self.enable_glass = false;
                self.enable_soft_body = false;
                self.enable_wheel = false;
                self.enable_rocket = false;
                self.enable_drone = false;
                self.enable_duck = true;
                let (cfg, msg) = MicroDuckConfig::load_default();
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
                self.duck_mode = DuckControlMode::JetpackFlight;
                self.duck_manual_boot = 0.0;
                self.duck_manual_back = 0.0;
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

    fn build_env(&self) -> Environment {
        let raw_w =
            Self::dir_from_angles(self.wind_azimuth_deg, self.wind_elevation_deg) * self.wind_speed;
        Environment {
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
            ground_youngs_modulus: 30.0e9,
            ground_poisson_ratio: 0.20,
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

        self.world.update_body_material(
            self.rubber_handle,
            self.rubber_mass,
            self.is_hollow_balls,
            self.rubber_restitution,
            self.rubber_friction,
            self.surface_roughness,
            25.0e6,
        );
        self.world.update_body_material(
            self.glass_handle,
            self.glass_mass,
            self.is_hollow_balls,
            self.glass_restitution,
            self.glass_friction,
            self.surface_roughness,
            self.glass_uts_mpa * 1.0e6,
        );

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

        // Dong bo truc tiep thong so Ten lua (luc duoi/ngang, PID, ga thu cong, khoi luong)
        self.world.rocket.enabled = self.enable_rocket;
        self.world.rocket.dry_mass = self.rocket_dry_mass;
        self.world.rocket.isp_seconds = self.rocket_isp;
        self.world.rocket.main_max_thrust = self.rocket_main_thrust;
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
        self.world.duck.manual_boot_throttle = self.duck_manual_boot;
        self.world.duck.manual_back_throttle = self.duck_manual_back;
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

        if !self.is_running && self.world.time == 0.0 {
            self.world.rocket.fuel_mass = self.rocket_fuel_mass;
            self.world.rocket.initial_fuel_mass = self.rocket_fuel_mass.max(0.01);
            self.world.rocket.fuel_empty = self.rocket_fuel_mass <= 0.0;
            self.world.duck.fuel_mass = self.duck_cfg.fuel_mass_kg.max(0.0);
            self.world.duck.initial_fuel_mass = self.duck_cfg.fuel_mass_kg.max(0.001);
            self.world.duck.fuel_empty = self.duck_cfg.fuel_mass_kg <= 1e-5;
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
        self.world.cfd.seed_from_environment(&self.world.env, 0.0);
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
            });
        }
    }

    pub fn reset(&mut self) {
        let env = self.build_env();

        self.world = PhysicsCore::new(env, 0.002, self.map_preset);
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
        self.world.duck.manual_boot_throttle = self.duck_manual_boot;
        self.world.duck.manual_back_throttle = self.duck_manual_back;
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
        self.world.cfd.seed_from_environment(&self.world.env, 0.0);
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
}
