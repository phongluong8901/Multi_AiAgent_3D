//! Structural Finite Element Method (FEM) Solver for 2D/3D Beams, Portal Frames & Truss Bridges.
//!
//! Uses double-precision (`f64`) Direct Stiffness Method with Euler-Bernoulli + Timoshenko shear
//! correction (`Phi = 12*E*I / (k_s*G*A*L^2)`), partial-pivoting Gaussian elimination,
//! Von Mises equivalent stress (`sigma_vM = sqrt(sigma_x^2 + 3*tau^2)`), Factor of Safety (`sigma_y / sigma_vM`),
//! and progressive material yielding / fracture redistribution.

use crate::physics::environment::Environment;
use crate::physics::solvers::cfd_grid::CfdGrid3D;
use rapier3d::prelude::*;
use std::f64::consts::PI;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FemMaterial {
    StructuralSteelA36,
    Aluminum6061T6,
    TitaniumTi6Al4V,
    ReinforcedConcrete,
    PineWood,
    CarbonFiberCfrp,
    Custom,
}

#[derive(Clone, Copy, Debug)]
pub struct FemMaterialProps {
    pub youngs_pa: f64,
    pub poisson: f64,
    pub yield_pa: f64,
    pub ultimate_pa: f64,
    pub density_kg_m3: f64,
    /// Hệ số giãn nở nhiệt tuyến tính α (1/K)
    pub alpha_thermal_per_k: f64,
}

impl FemMaterial {
    pub const ALL: [FemMaterial; 7] = [
        FemMaterial::StructuralSteelA36,
        FemMaterial::Aluminum6061T6,
        FemMaterial::TitaniumTi6Al4V,
        FemMaterial::ReinforcedConcrete,
        FemMaterial::PineWood,
        FemMaterial::CarbonFiberCfrp,
        FemMaterial::Custom,
    ];

    pub const STANDARD_6: [FemMaterial; 6] = [
        FemMaterial::StructuralSteelA36,
        FemMaterial::Aluminum6061T6,
        FemMaterial::TitaniumTi6Al4V,
        FemMaterial::ReinforcedConcrete,
        FemMaterial::PineWood,
        FemMaterial::CarbonFiberCfrp,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            FemMaterial::StructuralSteelA36 => "Thép kết cấu A36 (200 GPa)",
            FemMaterial::Aluminum6061T6 => "Nhôm 6061-T6 (69 GPa)",
            FemMaterial::TitaniumTi6Al4V => "Titan Ti-6Al-4V (114 GPa)",
            FemMaterial::ReinforcedConcrete => "Bê tông cốt thép (30 GPa)",
            FemMaterial::PineWood => "Gỗ thông kết cấu (11 GPa)",
            FemMaterial::CarbonFiberCfrp => "Carbon Fiber CFRP (140 GPa)",
            FemMaterial::Custom => "Vật liệu Tùy chỉnh (Custom E/σy/ρ)",
        }
    }

    pub fn short_name(&self) -> &'static str {
        match self {
            FemMaterial::StructuralSteelA36 => "Thép A36",
            FemMaterial::Aluminum6061T6 => "Nhôm 6061",
            FemMaterial::TitaniumTi6Al4V => "Titan Ti64",
            FemMaterial::ReinforcedConcrete => "Bê tông",
            FemMaterial::PineWood => "Gỗ thông",
            FemMaterial::CarbonFiberCfrp => "Carbon CFRP",
            FemMaterial::Custom => "Custom",
        }
    }

    pub fn props(&self) -> FemMaterialProps {
        match self {
            FemMaterial::StructuralSteelA36 => FemMaterialProps {
                youngs_pa: 200.0e9,
                poisson: 0.30,
                yield_pa: 250.0e6,
                ultimate_pa: 400.0e6,
                density_kg_m3: 7850.0,
                alpha_thermal_per_k: 12.0e-6,
            },
            FemMaterial::Aluminum6061T6 => FemMaterialProps {
                youngs_pa: 69.0e9,
                poisson: 0.33,
                yield_pa: 276.0e6,
                ultimate_pa: 310.0e6,
                density_kg_m3: 2700.0,
                alpha_thermal_per_k: 23.6e-6,
            },
            FemMaterial::TitaniumTi6Al4V => FemMaterialProps {
                youngs_pa: 114.0e9,
                poisson: 0.34,
                yield_pa: 880.0e6,
                ultimate_pa: 950.0e6,
                density_kg_m3: 4430.0,
                alpha_thermal_per_k: 8.6e-6,
            },
            FemMaterial::ReinforcedConcrete => FemMaterialProps {
                youngs_pa: 30.0e9,
                poisson: 0.20,
                yield_pa: 35.0e6,
                ultimate_pa: 45.0e6,
                density_kg_m3: 2400.0,
                alpha_thermal_per_k: 10.0e-6,
            },
            FemMaterial::PineWood => FemMaterialProps {
                youngs_pa: 11.0e9,
                poisson: 0.35,
                yield_pa: 40.0e6,
                ultimate_pa: 52.0e6,
                density_kg_m3: 550.0,
                alpha_thermal_per_k: 5.0e-6,
            },
            FemMaterial::CarbonFiberCfrp => FemMaterialProps {
                youngs_pa: 140.0e9,
                poisson: 0.28,
                yield_pa: 600.0e6,
                ultimate_pa: 700.0e6,
                density_kg_m3: 1600.0,
                alpha_thermal_per_k: 0.5e-6,
            },
            FemMaterial::Custom => FemMaterialProps {
                youngs_pa: 110.0e9,
                poisson: 0.30,
                yield_pa: 320.0e6,
                ultimate_pa: 450.0e6,
                density_kg_m3: 4500.0,
                alpha_thermal_per_k: 12.0e-6,
            },
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FemSectionKind {
    Rectangular,
    IBeam,
    HollowTube,
}

impl FemSectionKind {
    pub const ALL: [FemSectionKind; 3] = [
        FemSectionKind::Rectangular,
        FemSectionKind::IBeam,
        FemSectionKind::HollowTube,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            FemSectionKind::Rectangular => "Chữ nhật đặc (b×h)",
            FemSectionKind::IBeam => "Thép hình chữ I",
            FemSectionKind::HollowTube => "Ống tròn rỗng",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FemStructurePreset {
    CantileverBeam,
    SimplySupportedBeam,
    FixedFixedBeam,
    PortalFrame,
    TwoStoryFrame,
    PrattTrussBridge,
    ParabolicArchBridge,
    TrussTower,
}

impl FemStructurePreset {
    pub const ALL: [FemStructurePreset; 8] = [
        FemStructurePreset::CantileverBeam,
        FemStructurePreset::SimplySupportedBeam,
        FemStructurePreset::FixedFixedBeam,
        FemStructurePreset::PortalFrame,
        FemStructurePreset::TwoStoryFrame,
        FemStructurePreset::PrattTrussBridge,
        FemStructurePreset::ParabolicArchBridge,
        FemStructurePreset::TrussTower,
    ];

    pub fn label(&self) -> &'static str {
        match self {
            FemStructurePreset::CantileverBeam => "1. Dầm công-xôn (1 đầu ngàm)",
            FemStructurePreset::SimplySupportedBeam => "2. Dầm gối đơn (2 đầu tựa)",
            FemStructurePreset::FixedFixedBeam => "3. Dầm ngàm 2 đầu (Siêu tĩnh · Nhiệt)",
            FemStructurePreset::PortalFrame => "4. Khung cổng chịu tải + gió",
            FemStructurePreset::TwoStoryFrame => "5. Khung nhà 2 tầng (Gió bão / Động đất)",
            FemStructurePreset::PrattTrussBridge => "6. Cầu dàn tam giác Pratt",
            FemStructurePreset::ParabolicArchBridge => "7. Cầu vòm Parabol chịu nén",
            FemStructurePreset::TrussTower => "8. Tháp cần trục / Anten chịu gió CFD",
        }
    }
}

#[derive(Clone, Debug)]
pub struct MaterialCompareRow {
    pub material: FemMaterial,
    pub max_deflection_mm: f32,
    pub max_von_mises_mpa: f32,
    pub safety_factor: f32,
    pub mass_kg: f32,
    pub passes_code: bool,
    pub efficiency_score: f32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FemElementState {
    Safe,
    Warning,
    Yielding,
    Fractured,
}

#[derive(Clone, Debug)]
pub struct FemNode {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub fix_x: bool,
    pub fix_y: bool,
    pub fix_rot: bool,
    /// Solved displacements (m, m, rad)
    pub ux: f64,
    pub uy: f64,
    pub rz: f64,
    /// Applied external load (N, N, N*m)
    pub fx_n: f64,
    pub fy_n: f64,
}

#[derive(Clone, Debug)]
pub struct FemElement {
    pub n0: usize,
    pub n1: usize,
    pub length_m: f64,
    pub axial_n: f64,
    pub shear_n: f64,
    pub moment_nm: f64,
    pub normal_stress_pa: f64,
    pub shear_stress_pa: f64,
    pub von_mises_pa: f64,
    pub safety_factor: f64,
    pub state: FemElementState,
    pub stiffness_scale: f64,
    pub broken: bool,
}

#[derive(Clone, Debug)]
pub struct FemSectionProps {
    pub area_m2: f64,
    pub inertia_m4: f64,
    pub half_height_m: f64,
    pub shear_area_m2: f64,
}

/// Một dạng dao động riêng (Eigenmode) từ bài toán trị riêng `(K - ω² M) φ = 0`
#[derive(Clone, Debug)]
pub struct FemModeShape {
    pub mode_index: usize,
    pub freq_hz: f32,
    pub omega_rad_s: f32,
    pub node_ux: Vec<f64>,
    pub node_uy: Vec<f64>,
}

/// Complete 3D-visualized FEM Structural Analysis System (Static + Modal + Buckling + Thermal + CFD Wind).
#[derive(Clone, Debug)]
pub struct FemStructureSystem {
    pub enabled: bool,
    pub preset: FemStructurePreset,
    pub material: FemMaterial,
    pub section_kind: FemSectionKind,
    /// Beam section width (m) & height (m)
    pub section_width_m: f32,
    pub section_height_m: f32,
    /// Span length (m)
    pub span_length_m: f32,
    /// Primary vertical downward point load (kN)
    pub point_load_kn: f32,
    /// Uniform distributed downward load along beam/deck (kN/m)
    pub distributed_load_kn_m: f32,
    /// Lateral wind / seismic horizontal load (kN)
    pub lateral_load_kn: f32,
    /// Optional interactive override for point load span fraction (0.1..=1.0); None = standard default
    pub load_pos_override: Option<f32>,
    /// Active node index currently receiving the primary point load P
    pub point_load_node_idx: usize,
    /// Solved support reactions: (node_idx, Rx_kN, Ry_kN, Mz_kNm)
    pub support_reactions: Vec<(usize, f32, f32, f32)>,
    /// Custom material parameters (used when `material == FemMaterial::Custom`)
    pub custom_youngs_gpa: f32,
    pub custom_yield_mpa: f32,
    pub custom_ultimate_mpa: f32,
    pub custom_density_kg_m3: f32,
    pub custom_alpha_um_mk: f32,
    /// Cached 6-material comparison table
    pub material_comparison: Vec<MaterialCompareRow>,
    /// Include self-weight (`rho * A * L * g`)
    pub include_self_weight: bool,
    /// Allow progressive yielding & fracture when `sigma_vM >= sigma_u`
    pub enable_fracture: bool,
    /// Visual displacement magnification scale (e.g., 15x so mm deflections are clearly visible)
    pub visual_deflection_scale: f32,
    /// World origin in Bevy scene
    pub origin_world: Vector<Real>,

    // Gói 6: Ghép đa vật lý (Nhiệt độ + Gió CFD 3D) & Dao động riêng Modal + Oằn Buckling
    pub enable_thermal_load: bool,
    /// Chênh lệch nhiệt độ đồng đều ΔT (°C) gây giãn nở / ứng suất nén nhiệt bị ngàm
    pub delta_temp_c: f32,
    /// Chênh lệch nhiệt độ mặt trên - mặt dưới (°C) gây uốn cong nhiệt thuần túy
    pub thermal_gradient_c: f32,
    /// Ghép trực tiếp áp suất gió CFD 3D vào các nút kết cấu
    pub couple_cfd_wind: bool,
    pub wind_drag_cd: f32,
    /// Hoạt ảnh dạng dao động riêng 3D (Modal Analysis)
    pub modal_anim_enabled: bool,
    pub modal_active_mode: usize,
    pub modal_anim_amp_m: f32,
    pub modal_phase_rad: f32,

    pub nodes: Vec<FemNode>,
    pub elements: Vec<FemElement>,
    /// Lực gió CFD tích lũy tại từng nút (N)
    pub cfd_node_fx_n: Vec<f64>,
    pub cfd_node_fy_n: Vec<f64>,
    /// Các dạng dao động riêng (Mode 1, 2, 3)
    pub mode_shapes: Vec<FemModeShape>,

    // Summary engineering metrics
    pub max_deflection_mm: f32,
    pub analytical_deflection_mm: f32,
    pub max_von_mises_mpa: f32,
    pub min_safety_factor: f32,
    pub max_bending_moment_knm: f32,
    pub total_mass_kg: f32,
    pub fractured_count: usize,
    pub yielding_count: usize,
    pub collapsed: bool,
    // Gói 6 telemetry
    pub modal_analytical_f1_hz: f32,
    pub buckling_critical_kn: f32,
    pub min_buckling_fos: f32,
    pub buckling_warning: bool,
    pub coupled_wind_force_kn: f32,
    pub vortex_shedding_hz: f32,
    pub resonance_risk: bool,
    pub status_summary: String,
}

impl FemStructureSystem {
    pub fn new(enabled: bool) -> Self {
        let mut s = Self {
            enabled,
            preset: FemStructurePreset::CantileverBeam,
            material: FemMaterial::StructuralSteelA36,
            section_kind: FemSectionKind::IBeam,
            section_width_m: 0.14,
            section_height_m: 0.22,
            span_length_m: 4.0,
            point_load_kn: 18.0,
            distributed_load_kn_m: 0.0,
            lateral_load_kn: 0.0,
            load_pos_override: None,
            point_load_node_idx: 0,
            support_reactions: Vec::new(),
            custom_youngs_gpa: 110.0,
            custom_yield_mpa: 320.0,
            custom_ultimate_mpa: 450.0,
            custom_density_kg_m3: 4500.0,
            custom_alpha_um_mk: 12.0,
            material_comparison: Vec::new(),
            include_self_weight: true,
            enable_fracture: true,
            visual_deflection_scale: 18.0,
            origin_world: vector![-2.0, 0.0, 0.0],
            enable_thermal_load: false,
            delta_temp_c: 0.0,
            thermal_gradient_c: 0.0,
            couple_cfd_wind: false,
            wind_drag_cd: 1.45,
            modal_anim_enabled: false,
            modal_active_mode: 0,
            modal_anim_amp_m: 0.22,
            modal_phase_rad: 0.0,
            nodes: Vec::new(),
            elements: Vec::new(),
            cfd_node_fx_n: Vec::new(),
            cfd_node_fy_n: Vec::new(),
            mode_shapes: Vec::new(),
            max_deflection_mm: 0.0,
            analytical_deflection_mm: 0.0,
            max_von_mises_mpa: 0.0,
            min_safety_factor: 99.0,
            max_bending_moment_knm: 0.0,
            total_mass_kg: 0.0,
            fractured_count: 0,
            yielding_count: 0,
            collapsed: false,
            modal_analytical_f1_hz: 0.0,
            buckling_critical_kn: 0.0,
            min_buckling_fos: 99.0,
            buckling_warning: false,
            coupled_wind_force_kn: 0.0,
            vortex_shedding_hz: 0.0,
            resonance_risk: false,
            status_summary: "Chưa giải FEM".to_string(),
        };
        s.rebuild_mesh_and_solve(9.80665);
        s
    }

    pub fn active_material_props(&self) -> FemMaterialProps {
        if self.material == FemMaterial::Custom {
            let y_mpa = self.custom_yield_mpa.clamp(5.0, 2000.0) as f64;
            let u_mpa = (self.custom_ultimate_mpa as f64).max(y_mpa * 1.05);
            FemMaterialProps {
                youngs_pa: (self.custom_youngs_gpa.clamp(0.5, 500.0) as f64) * 1.0e9,
                poisson: 0.30,
                yield_pa: y_mpa * 1.0e6,
                ultimate_pa: u_mpa * 1.0e6,
                density_kg_m3: self.custom_density_kg_m3.clamp(100.0, 20_000.0) as f64,
                alpha_thermal_per_k: (self.custom_alpha_um_mk.clamp(0.1, 100.0) as f64) * 1.0e-6,
            }
        } else {
            self.material.props()
        }
    }

    /// So sánh tự động cả 6 vật liệu chuẩn trên đúng kết cấu & tải trọng hiện tại để chọn vật liệu tối ưu!
    pub fn compare_all_materials(&mut self, gravity_mps2: f64) {
        let mut rows = Vec::with_capacity(6);
        let limit_mm = (self.span_length_m * 1000.0 / 300.0).max(2.0);
        for mat in FemMaterial::STANDARD_6 {
            let mut probe = self.clone();
            probe.material = mat;
            probe.enable_fracture = false;
            probe.solve(gravity_mps2);
            let passes = probe.min_safety_factor >= 1.5 && probe.max_deflection_mm <= limit_mm;
            // Hiệu suất trọng lượng–độ bền: ưu tiên FoS cao, độ võng nhỏ, khối lượng nhẹ
            let eff = (probe.min_safety_factor.min(10.0) * 10.0)
                / (probe.total_mass_kg.max(5.0) * 0.01 * (1.0 + probe.max_deflection_mm / limit_mm));
            rows.push(MaterialCompareRow {
                material: mat,
                max_deflection_mm: probe.max_deflection_mm,
                max_von_mises_mpa: probe.max_von_mises_mpa,
                safety_factor: probe.min_safety_factor,
                mass_kg: probe.total_mass_kg,
                passes_code: passes,
                efficiency_score: eff,
            });
        }
        rows.sort_by(|a, b| {
            b.passes_code
                .cmp(&a.passes_code)
                .then_with(|| {
                    b.efficiency_score
                        .partial_cmp(&a.efficiency_score)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
        });
        self.material_comparison = rows;
    }

    /// Tự động tối ưu kích thước tiết diện (b, h) nhẹ nhất đạt chuẩn Eurocode/TCVN:
    /// FoS >= 2.0, độ võng <= L/300 và không bị oằn Euler (`FoS_buckling >= 2.0`)!
    pub fn auto_optimize_section(&mut self, gravity_mps2: f64) -> String {
        let limit_mm = (self.span_length_m * 1000.0 / 300.0).max(2.0);
        let old_mass = self.total_mass_kg;
        let mut best: Option<(f32, f32, f32, f32)> = None; // (mass, b, h, fos)

        for ih in 0..22 {
            let h = 0.08 + ih as f32 * 0.022;
            for ib in 0..10 {
                let b = (0.04 + ib as f32 * 0.025).min(h * 0.95);
                let mut probe = self.clone();
                probe.section_width_m = b;
                probe.section_height_m = h;
                probe.enable_fracture = false;
                probe.solve(gravity_mps2);
                if probe.min_safety_factor >= 2.0
                    && probe.min_buckling_fos >= 2.0
                    && probe.max_deflection_mm <= limit_mm
                {
                    let m = probe.total_mass_kg;
                    if best.map(|cur| m < cur.0).unwrap_or(true) {
                        best = Some((m, b, h, probe.min_safety_factor));
                    }
                }
            }
        }

        if let Some((new_mass, b, h, fos)) = best {
            self.section_width_m = b;
            self.section_height_m = h;
            self.rebuild_mesh_and_solve(gravity_mps2);
            let saved = old_mass - new_mass;
            format!(
                "[OPT TIẾT DIỆN] Tối ưu b={:.2}m × h={:.2}m (FoS={:.2}, võng {:.1}mm <= L/300, khối lượng {:.1}kg, chênh {:+.1}kg)",
                b, h, fos, self.max_deflection_mm, new_mass, -saved
            )
        } else {
            "[OPT TIẾT DIỆN] Tải quá lớn cho vật liệu hiện tại — hãy đổi sang Thép A36 / Titan / CFRP hoặc tăng h!".to_string()
        }
    }

    pub fn section_props(&self) -> FemSectionProps {
        let b = (self.section_width_m as f64).clamp(0.02, 1.0);
        let h = (self.section_height_m as f64).clamp(0.02, 1.2);
        match self.section_kind {
            FemSectionKind::Rectangular => {
                let area = b * h;
                let inertia = b * h.powi(3) / 12.0;
                FemSectionProps {
                    area_m2: area,
                    inertia_m4: inertia,
                    half_height_m: h * 0.5,
                    shear_area_m2: area * (5.0 / 6.0),
                }
            }
            FemSectionKind::IBeam => {
                let tf = (h * 0.12).max(0.006);
                let tw = (b * 0.14).max(0.005);
                let hw = (h - 2.0 * tf).max(0.008);
                let area = 2.0 * b * tf + hw * tw;
                let inertia = (b * h.powi(3) - (b - tw) * hw.powi(3)) / 12.0;
                FemSectionProps {
                    area_m2: area,
                    inertia_m4: inertia.max(1e-9),
                    half_height_m: h * 0.5,
                    shear_area_m2: (h * tw).max(1e-5),
                }
            }
            FemSectionKind::HollowTube => {
                let d_out = h;
                let wall = (h * 0.12).max(0.004);
                let d_in = (d_out - 2.0 * wall).max(0.004);
                let area = PI * 0.25 * (d_out * d_out - d_in * d_in);
                let inertia = PI / 64.0 * (d_out.powi(4) - d_in.powi(4));
                FemSectionProps {
                    area_m2: area.max(1e-6),
                    inertia_m4: inertia.max(1e-9),
                    half_height_m: d_out * 0.5,
                    shear_area_m2: (area * 0.5).max(1e-6),
                }
            }
        }
    }

    /// Rebuild nodes & elements for the selected structural preset and solve `K u = F`.
    pub fn rebuild_mesh_and_solve(&mut self, gravity_mps2: f64) {
        self.nodes.clear();
        self.elements.clear();
        self.collapsed = false;
        self.fractured_count = 0;
        self.yielding_count = 0;

        let span = (self.span_length_m as f64).clamp(1.5, 12.0);
        let mk_node = |x: f64, y: f64, fix_x: bool, fix_y: bool, fix_rot: bool| FemNode {
            x,
            y,
            z: 0.0,
            fix_x,
            fix_y,
            fix_rot,
            ux: 0.0,
            uy: 0.0,
            rz: 0.0,
            fx_n: 0.0,
            fy_n: 0.0,
        };

        let add_elem = |nodes: &[FemNode], elems: &mut Vec<FemElement>, n0: usize, n1: usize| {
            let dx = nodes[n1].x - nodes[n0].x;
            let dy = nodes[n1].y - nodes[n0].y;
            let len = dx.hypot(dy).max(1e-5);
            elems.push(FemElement {
                n0,
                n1,
                length_m: len,
                axial_n: 0.0,
                shear_n: 0.0,
                moment_nm: 0.0,
                normal_stress_pa: 0.0,
                shear_stress_pa: 0.0,
                von_mises_pa: 0.0,
                safety_factor: 99.0,
                state: FemElementState::Safe,
                stiffness_scale: 1.0,
                broken: false,
            });
        };

        match self.preset {
            FemStructurePreset::CantileverBeam => {
                self.origin_world = vector![-span as f32 * 0.5, 1.4, 0.0];
                let n_seg = 8usize;
                for i in 0..=n_seg {
                    let x = span * (i as f64 / n_seg as f64);
                    self.nodes.push(mk_node(x, 0.0, i == 0, i == 0, i == 0));
                }
                for i in 0..n_seg {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
            }
            FemStructurePreset::SimplySupportedBeam => {
                self.origin_world = vector![-span as f32 * 0.5, 1.2, 0.0];
                let n_seg = 10usize;
                for i in 0..=n_seg {
                    let x = span * (i as f64 / n_seg as f64);
                    let fix_x = i == 0;
                    let fix_y = i == 0 || i == n_seg;
                    self.nodes.push(mk_node(x, 0.0, fix_x, fix_y, false));
                }
                for i in 0..n_seg {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
            }
            FemStructurePreset::FixedFixedBeam => {
                self.origin_world = vector![-span as f32 * 0.5, 1.3, 0.0];
                let n_seg = 10usize;
                for i in 0..=n_seg {
                    let x = span * (i as f64 / n_seg as f64);
                    let fixed = i == 0 || i == n_seg;
                    self.nodes.push(mk_node(x, 0.0, fixed, fixed, fixed));
                }
                for i in 0..n_seg {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
            }
            FemStructurePreset::PortalFrame => {
                self.origin_world = vector![-span as f32 * 0.5, 0.0, 0.0];
                let h_col = (span * 0.62).clamp(1.6, 4.5);
                // Left column (0 -> 1 -> 2), roof beam (2 -> 3 -> 4 -> 5 -> 6), right column (6 -> 7 -> 8)
                self.nodes.push(mk_node(0.0, 0.0, true, true, true)); // 0 base L
                self.nodes.push(mk_node(0.0, h_col * 0.5, false, false, false)); // 1 mid L
                self.nodes.push(mk_node(0.0, h_col, false, false, false)); // 2 top L
                self.nodes.push(mk_node(span * 0.25, h_col, false, false, false)); // 3
                self.nodes.push(mk_node(span * 0.50, h_col, false, false, false)); // 4 center load
                self.nodes.push(mk_node(span * 0.75, h_col, false, false, false)); // 5
                self.nodes.push(mk_node(span, h_col, false, false, false)); // 6 top R
                self.nodes.push(mk_node(span, h_col * 0.5, false, false, false)); // 7 mid R
                self.nodes.push(mk_node(span, 0.0, true, true, true)); // 8 base R
                for i in 0..8 {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
            }
            FemStructurePreset::TwoStoryFrame => {
                self.origin_world = vector![-span as f32 * 0.5, 0.0, 0.0];
                let h1 = (span * 0.48).clamp(1.5, 3.0);
                let h2 = h1 * 2.0;
                // 0: base L, 1: floor1 L, 2: floor1 mid, 3: floor1 R, 4: base R
                // 5: floor2 L, 6: floor2 mid, 7: floor2 R
                self.nodes.push(mk_node(0.0, 0.0, true, true, true));
                self.nodes.push(mk_node(0.0, h1, false, false, false));
                self.nodes.push(mk_node(span * 0.5, h1, false, false, false));
                self.nodes.push(mk_node(span, h1, false, false, false));
                self.nodes.push(mk_node(span, 0.0, true, true, true));
                self.nodes.push(mk_node(0.0, h2, false, false, false));
                self.nodes.push(mk_node(span * 0.5, h2, false, false, false));
                self.nodes.push(mk_node(span, h2, false, false, false));
                // Columns
                add_elem(&self.nodes, &mut self.elements, 0, 1);
                add_elem(&self.nodes, &mut self.elements, 1, 5);
                add_elem(&self.nodes, &mut self.elements, 4, 3);
                add_elem(&self.nodes, &mut self.elements, 3, 7);
                // Floor 1 beam
                add_elem(&self.nodes, &mut self.elements, 1, 2);
                add_elem(&self.nodes, &mut self.elements, 2, 3);
                // Floor 2 roof beam
                add_elem(&self.nodes, &mut self.elements, 5, 6);
                add_elem(&self.nodes, &mut self.elements, 6, 7);
            }
            FemStructurePreset::PrattTrussBridge => {
                self.origin_world = vector![-span as f32 * 0.5, 0.6, 0.0];
                let bays = 4usize;
                let h_truss = (span * 0.26).clamp(0.75, 2.2);
                // Bottom chord: 0..=4
                for i in 0..=bays {
                    let x = span * (i as f64 / bays as f64);
                    self.nodes
                        .push(mk_node(x, 0.0, i == 0, i == 0 || i == bays, false));
                }
                // Top chord: 5..=7 (at bays 1, 2, 3)
                for i in 1..bays {
                    let x = span * (i as f64 / bays as f64);
                    self.nodes.push(mk_node(x, h_truss, false, false, false));
                }
                // Bottom chord segments
                for i in 0..bays {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
                // Top chord segments
                add_elem(&self.nodes, &mut self.elements, 5, 6);
                add_elem(&self.nodes, &mut self.elements, 6, 7);
                // End inclined posts
                add_elem(&self.nodes, &mut self.elements, 0, 5);
                add_elem(&self.nodes, &mut self.elements, 4, 7);
                // Verticals
                add_elem(&self.nodes, &mut self.elements, 1, 5);
                add_elem(&self.nodes, &mut self.elements, 2, 6);
                add_elem(&self.nodes, &mut self.elements, 3, 7);
                // Pratt diagonals (tension under downward midspan load)
                add_elem(&self.nodes, &mut self.elements, 5, 2);
                add_elem(&self.nodes, &mut self.elements, 7, 2);
            }
            FemStructurePreset::ParabolicArchBridge => {
                self.origin_world = vector![-span as f32 * 0.5, 0.3, 0.0];
                let n_seg = 8usize;
                let rise = (span * 0.28).clamp(0.7, 2.4);
                // Parabolic arch ribs: nodes 0..=8 (pinned at both abutments!)
                for i in 0..=n_seg {
                    let u = i as f64 / n_seg as f64;
                    let x = span * u;
                    let y = 4.0 * rise * u * (1.0 - u);
                    let pinned = i == 0 || i == n_seg;
                    self.nodes.push(mk_node(x, y, pinned, pinned, false));
                }
                for i in 0..n_seg {
                    add_elem(&self.nodes, &mut self.elements, i, i + 1);
                }
            }
            FemStructurePreset::TrussTower => {
                self.origin_world = vector![0.0, 0.0, 0.0];
                let h_tot = (span * 1.10).clamp(2.8, 7.5);
                let w_base = (h_tot * 0.26).clamp(0.7, 1.8);
                let w_top = w_base * 0.42;
                let tiers = 3usize;
                // Left leg nodes: 0, 2, 4, 6; Right leg nodes: 1, 3, 5, 7
                for t in 0..=tiers {
                    let f = t as f64 / tiers as f64;
                    let y = h_tot * f;
                    let hw = 0.5 * (w_base * (1.0 - f) + w_top * f);
                    self.nodes.push(mk_node(-hw, y, t == 0, t == 0, t == 0));
                    self.nodes.push(mk_node(hw, y, t == 0, t == 0, t == 0));
                }
                for t in 0..tiers {
                    let l0 = 2 * t;
                    let r0 = 2 * t + 1;
                    let l1 = 2 * (t + 1);
                    let r1 = 2 * (t + 1) + 1;
                    add_elem(&self.nodes, &mut self.elements, l0, l1);
                    add_elem(&self.nodes, &mut self.elements, r0, r1);
                    add_elem(&self.nodes, &mut self.elements, l1, r1);
                    // Alternating Warren diagonal bracing
                    if t % 2 == 0 {
                        add_elem(&self.nodes, &mut self.elements, l0, r1);
                    } else {
                        add_elem(&self.nodes, &mut self.elements, r0, l1);
                    }
                }
            }
        }

        self.cfd_node_fx_n = vec![0.0; self.nodes.len()];
        self.cfd_node_fy_n = vec![0.0; self.nodes.len()];
        self.solve(gravity_mps2);
        self.compute_modal_analysis();
    }

    /// Cập nhật pha dao động riêng 3D cho hoạt ảnh Modal Analysis (chạy mỗi khung hình)
    pub fn step_modal_phase(&mut self, dt: f32) {
        if !self.enabled || !self.modal_anim_enabled {
            return;
        }
        // Tốc độ hiển thị tỷ lệ mềm với tần số riêng (kẹp 1.2..4.5 Hz thị giác để mắt quan sát rõ dạng dao động!)
        let vis_hz = self
            .mode_shapes
            .get(self.modal_active_mode)
            .map(|m| (m.freq_hz * 0.14).clamp(0.9, 3.8))
            .unwrap_or(1.6);
        self.modal_phase_rad =
            (self.modal_phase_rad + std::f32::consts::TAU * vis_hz * dt) % std::f32::consts::TAU;
    }

    /// Ghép trực tiếp trường gió từ `CfdGrid3D` / `Environment` thành lực khí động đặt lên các nút FEM
    /// đồng thời kiểm tra tần số tách xoáy Kármán (Strouhal) có cộng hưởng với tần số riêng f1 không!
    pub fn update_coupled_cfd_wind(
        &mut self,
        cfd: &CfdGrid3D,
        env: &Environment,
        time: Real,
        gravity_mps2: f64,
    ) {
        if !self.enabled || self.nodes.is_empty() {
            return;
        }
        if self.cfd_node_fx_n.len() != self.nodes.len() {
            self.cfd_node_fx_n = vec![0.0; self.nodes.len()];
            self.cfd_node_fy_n = vec![0.0; self.nodes.len()];
        }
        self.cfd_node_fx_n.fill(0.0);
        self.cfd_node_fy_n.fill(0.0);
        self.coupled_wind_force_kn = 0.0;
        self.vortex_shedding_hz = 0.0;
        self.resonance_risk = false;

        if !self.couple_cfd_wind {
            return;
        }

        let rho = env.air_density.max(0.0) as f64;
        if rho <= 1e-5 {
            self.solve(gravity_mps2);
            return;
        }
        let cd = (self.wind_drag_cd as f64).clamp(0.3, 2.5);
        let h_char = (self.section_height_m as f64).clamp(0.04, 1.0);
        let b_char = (self.section_width_m as f64).clamp(0.04, 1.0);

        let mut total_fx = 0.0_f64;
        let mut total_fy = 0.0_f64;
        let mut speed_sum = 0.0_f64;
        let mut count = 0usize;

        for e in &self.elements {
            let p0 = self.node_world_pos(e.n0, false);
            let p1 = self.node_world_pos(e.n1, false);
            let mid = (p0 + p1) * 0.5;
            let v = if cfd.enabled {
                cfd.sample_velocity_trilinear(mid)
                    .unwrap_or_else(|| env.sample_wind_at(mid, time))
            } else {
                env.sample_wind_at(mid, time)
            };
            let vx = v.x as f64;
            let vy = v.y as f64;
            let vz = v.z as f64;
            let spd = (v.x * v.x + v.y * v.y + v.z * v.z).sqrt() as f64;
            speed_sum += spd;
            count += 1;

            // Diện tích chắn gió hiệu dụng của thanh (chiều dài * chiều cao/rộng tiết diện)
            let area_proj = e.length_m * h_char.max(b_char);
            let q_factor = 0.5 * rho * cd * area_proj * spd;
            // Gồm cả gió dọc mặt phẳng kết cấu (vx) lẫn gió ngang vuông góc mặt phẳng (vz -> quy đổi tải ngang & nhấn Kármán)
            let fx = q_factor * (vx + 0.70 * vz);
            let fy = q_factor * vy - 0.14 * q_factor * vx.hypot(vz);
            self.cfd_node_fx_n[e.n0] += 0.5 * fx;
            self.cfd_node_fx_n[e.n1] += 0.5 * fx;
            self.cfd_node_fy_n[e.n0] += 0.5 * fy;
            self.cfd_node_fy_n[e.n1] += 0.5 * fy;
            total_fx += fx;
            total_fy += fy;
        }

        self.coupled_wind_force_kn = (total_fx.hypot(total_fy) * 1e-3) as f32;

        // Kiểm tra tần số tách xoáy Kármán (Strouhal f_s = St * U / D) so với tần số riêng f1
        if count > 0 {
            let v_avg = speed_sum / count as f64;
            let st = match self.section_kind {
                FemSectionKind::HollowTube => 0.20,
                _ => 0.16,
            };
            let fs = (st * v_avg / h_char) as f32;
            self.vortex_shedding_hz = fs;
            if let Some(m1) = self.mode_shapes.first() {
                if m1.freq_hz > 0.1 && fs > 0.1 {
                    let ratio = fs / m1.freq_hz;
                    self.resonance_risk = (0.78..=1.25).contains(&ratio);
                }
            }
        }

        self.solve(gravity_mps2);
    }

    /// Giải bài toán trị riêng dao động tự do `(K_ff - ω² M_ff) φ = 0` bằng thuật toán Jacobi đối xứng (`f64`)
    /// để tìm 3 tần số riêng thấp nhất (Hz) và 3 dạng dao động 3D (`mode_shapes`).
    pub fn compute_modal_analysis(&mut self) {
        self.mode_shapes.clear();
        self.modal_analytical_f1_hz = 0.0;
        if self.nodes.is_empty() || self.elements.is_empty() {
            return;
        }

        let mat = self.active_material_props();
        let sec = self.section_props();
        let g_shear = mat.youngs_pa / (2.0 * (1.0 + mat.poisson));
        let ndof = self.nodes.len() * 3;

        // 1. Lập ma trận độ cứng toàn cục K & ma trận khối lượng đường chéo M (lumped mass + rotary inertia)
        let mut k_glob = vec![0.0_f64; ndof * ndof];
        let mut m_diag = vec![0.0_f64; ndof];

        for e in &self.elements {
            let n0 = &self.nodes[e.n0];
            let n1 = &self.nodes[e.n1];
            let l = e.length_m;
            let c = (n1.x - n0.x) / l;
            let s = (n1.y - n0.y) / l;
            let scale = if e.broken { 1e-4 } else { e.stiffness_scale };
            let k_loc = timoshenko_frame_k_local(
                mat.youngs_pa * scale,
                g_shear * scale,
                sec.area_m2,
                sec.inertia_m4,
                sec.shear_area_m2,
                l,
            );
            let k_e = transform_k_to_global(&k_loc, c, s);
            let map = [
                3 * e.n0,
                3 * e.n0 + 1,
                3 * e.n0 + 2,
                3 * e.n1,
                3 * e.n1 + 1,
                3 * e.n1 + 2,
            ];
            for r in 0..6 {
                for col in 0..6 {
                    k_glob[map[r] * ndof + map[col]] += k_e[r][col];
                }
            }

            let m_elem = mat.density_kg_m3 * sec.area_m2 * l;
            let m_half = 0.5 * m_elem;
            let i_rot = (m_elem * l * l / 24.0).max(1e-7);
            m_diag[3 * e.n0] += m_half;
            m_diag[3 * e.n0 + 1] += m_half;
            m_diag[3 * e.n0 + 2] += i_rot;
            m_diag[3 * e.n1] += m_half;
            m_diag[3 * e.n1 + 1] += m_half;
            m_diag[3 * e.n1 + 2] += i_rot;
        }

        // 2. Rút gọn về các bậc tự do không bị ngàm (`free_dofs`)
        let mut free_dofs = Vec::new();
        for (i, n) in self.nodes.iter().enumerate() {
            if !n.fix_x {
                free_dofs.push(3 * i);
            }
            if !n.fix_y {
                free_dofs.push(3 * i + 1);
            }
            if !n.fix_rot {
                free_dofs.push(3 * i + 2);
            }
        }
        let nf = free_dofs.len();
        if nf == 0 {
            return;
        }

        // 3. Chuyển về bài toán trị riêng chuẩn đối xứng A = M^{-1/2} K M^{-1/2}
        let mut a = vec![0.0_f64; nf * nf];
        let mut inv_sqrt_m = vec![0.0_f64; nf];
        for i in 0..nf {
            inv_sqrt_m[i] = 1.0 / m_diag[free_dofs[i]].max(1e-9).sqrt();
        }
        for i in 0..nf {
            for j in 0..nf {
                let kij = k_glob[free_dofs[i] * ndof + free_dofs[j]];
                a[i * nf + j] = kij * inv_sqrt_m[i] * inv_sqrt_m[j];
            }
        }
        // Ép đối xứng chính xác do sai số làm tròn
        for i in 0..nf {
            for j in (i + 1)..nf {
                let avg = 0.5 * (a[i * nf + j] + a[j * nf + i]);
                a[i * nf + j] = avg;
                a[j * nf + i] = avg;
            }
        }

        let (eigvals, eigvecs) = jacobi_symmetric_eigen(&mut a, nf, 120);
        let mut order: Vec<usize> = (0..nf)
            .filter(|&i| eigvals[i].is_finite() && eigvals[i] > 1e-4)
            .collect();
        order.sort_by(|&i, &j| {
            eigvals[i]
                .partial_cmp(&eigvals[j])
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        for (mode_idx, &col) in order.iter().take(3).enumerate() {
            let omega = eigvals[col].sqrt();
            let freq_hz = (omega / (2.0 * PI)) as f32;
            let mut node_ux = vec![0.0_f64; self.nodes.len()];
            let mut node_uy = vec![0.0_f64; self.nodes.len()];
            let mut max_amp = 0.0_f64;
            for (fi, &gdof) in free_dofs.iter().enumerate() {
                let phi = eigvecs[fi * nf + col] * inv_sqrt_m[fi];
                let n_idx = gdof / 3;
                match gdof % 3 {
                    0 => {
                        node_ux[n_idx] = phi;
                        max_amp = max_amp.max(phi.abs());
                    }
                    1 => {
                        node_uy[n_idx] = phi;
                        max_amp = max_amp.max(phi.abs());
                    }
                    _ => {}
                }
            }
            if max_amp > 1e-12 {
                for i in 0..self.nodes.len() {
                    node_ux[i] /= max_amp;
                    node_uy[i] /= max_amp;
                }
            }
            self.mode_shapes.push(FemModeShape {
                mode_index: mode_idx + 1,
                freq_hz,
                omega_rad_s: omega as f32,
                node_ux,
                node_uy,
            });
        }
        if self.modal_active_mode >= self.mode_shapes.len() {
            self.modal_active_mode = 0;
        }

        // Tần số riêng lý thuyết Mode 1 Euler-Bernoulli để đối chứng giải tích!
        let l = (self.span_length_m as f64).clamp(1.5, 12.0);
        let ei_over_rhoa = (mat.youngs_pa * sec.inertia_m4 / (mat.density_kg_m3 * sec.area_m2)).sqrt();
        self.modal_analytical_f1_hz = match self.preset {
            FemStructurePreset::CantileverBeam => {
                let beta1_l = 1.875_104_07_f64;
                ((beta1_l * beta1_l) / (2.0 * PI * l * l) * ei_over_rhoa) as f32
            }
            FemStructurePreset::SimplySupportedBeam => {
                ((PI / (2.0 * l * l)) * ei_over_rhoa) as f32
            }
            _ => self.mode_shapes.first().map(|m| m.freq_hz).unwrap_or(0.0),
        };
    }

    /// Assemble & solve `K u = F` with progressive yielding/fracture redistribution.
    pub fn solve(&mut self, gravity_mps2: f64) {
        if self.nodes.is_empty() || self.elements.is_empty() {
            return;
        }
        let mat = self.active_material_props();
        let sec = self.section_props();
        let g_shear = mat.youngs_pa / (2.0 * (1.0 + mat.poisson));
        let g_acc = gravity_mps2.abs().clamp(0.0, 25.0);

        let total_len: f64 = self.elements.iter().map(|e| e.length_m).sum();
        self.total_mass_kg = (total_len * sec.area_m2 * mat.density_kg_m3) as f32;

        // Reset progressive states if fracture disabled
        if !self.enable_fracture {
            for e in &mut self.elements {
                e.broken = false;
                e.stiffness_scale = 1.0;
            }
        }

        let max_passes = if self.enable_fracture { 4 } else { 1 };
        for _pass in 0..max_passes {
            // Reset nodal loads
            for n in &mut self.nodes {
                n.fx_n = 0.0;
                n.fy_n = 0.0;
            }

            // Self-weight lumped equally to element end nodes
            if self.include_self_weight {
                for e in &self.elements {
                    let w_half = 0.5 * mat.density_kg_m3 * sec.area_m2 * e.length_m * g_acc;
                    self.nodes[e.n0].fy_n -= w_half;
                    self.nodes[e.n1].fy_n -= w_half;
                }
            }

            // Tải phân bố đều w (kN/m) quy về tải nút tương đương trên các phần tử ngang/nghiêng
            let w_dist = (self.distributed_load_kn_m as f64) * 1000.0;
            if w_dist.abs() > 1e-3 {
                for e in &self.elements {
                    let dx_horiz = (self.nodes[e.n1].x - self.nodes[e.n0].x).abs();
                    if dx_horiz > 0.05 {
                        let half_f = 0.5 * w_dist * dx_horiz;
                        self.nodes[e.n0].fy_n -= half_f;
                        self.nodes[e.n1].fy_n -= half_f;
                    }
                }
            }

            // Primary external point & lateral loads
            let p_down = (self.point_load_kn as f64) * 1000.0;
            let p_lat = (self.lateral_load_kn as f64) * 1000.0;
            let n_nodes = self.nodes.len();
            match self.preset {
                FemStructurePreset::CantileverBeam => {
                    let idx = if let Some(fr) = self.load_pos_override {
                        (((n_nodes.saturating_sub(1)) as f32 * fr).round() as usize)
                            .clamp(1, n_nodes.saturating_sub(1))
                    } else {
                        n_nodes.saturating_sub(1)
                    };
                    self.point_load_node_idx = idx;
                    if let Some(tip) = self.nodes.get_mut(idx) {
                        tip.fy_n -= p_down;
                        tip.fx_n += p_lat;
                    }
                }
                FemStructurePreset::SimplySupportedBeam | FemStructurePreset::FixedFixedBeam => {
                    let max_i = n_nodes.saturating_sub(2).max(1);
                    let idx = if let Some(fr) = self.load_pos_override {
                        (((n_nodes.saturating_sub(1)) as f32 * fr).round() as usize).clamp(1, max_i)
                    } else {
                        n_nodes / 2
                    };
                    self.point_load_node_idx = idx;
                    self.nodes[idx].fy_n -= p_down;
                    self.nodes[idx].fx_n += p_lat;
                }
                FemStructurePreset::PortalFrame => {
                    let idx = if let Some(fr) = self.load_pos_override {
                        2 + ((4.0 * fr).round() as usize).clamp(1, 3)
                    } else {
                        4
                    };
                    self.point_load_node_idx = idx;
                    self.nodes[idx].fy_n -= p_down;
                    self.nodes[2].fx_n += p_lat;
                }
                FemStructurePreset::TwoStoryFrame => {
                    self.point_load_node_idx = 6;
                    self.nodes[2].fy_n -= p_down * 0.55;
                    self.nodes[6].fy_n -= p_down * 0.45;
                    self.nodes[1].fx_n += p_lat * 0.45;
                    self.nodes[5].fx_n += p_lat * 0.55;
                }
                FemStructurePreset::PrattTrussBridge => {
                    let idx = if let Some(fr) = self.load_pos_override {
                        ((4.0 * fr).round() as usize).clamp(1, 3)
                    } else {
                        2
                    };
                    self.point_load_node_idx = idx;
                    self.nodes[idx].fy_n -= p_down;
                    self.nodes[5].fx_n += p_lat;
                }
                FemStructurePreset::ParabolicArchBridge => {
                    let max_i = n_nodes.saturating_sub(2).max(1);
                    let idx = if let Some(fr) = self.load_pos_override {
                        (((n_nodes.saturating_sub(1)) as f32 * fr).round() as usize).clamp(1, max_i)
                    } else {
                        n_nodes / 2
                    };
                    self.point_load_node_idx = idx;
                    self.nodes[idx].fy_n -= p_down;
                    self.nodes[idx].fx_n += p_lat;
                }
                FemStructurePreset::TrussTower => {
                    let n = self.nodes.len();
                    if n >= 2 {
                        self.point_load_node_idx = n - 1;
                        self.nodes[n - 2].fy_n -= p_down * 0.5;
                        self.nodes[n - 1].fy_n -= p_down * 0.5;
                        self.nodes[n - 2].fx_n += p_lat * 0.5;
                        self.nodes[n - 1].fx_n += p_lat * 0.5;
                    }
                }
            }

            // Cộng tải gió ghép trực tiếp từ lưới CFD 3D
            if self.couple_cfd_wind && self.cfd_node_fx_n.len() == self.nodes.len() {
                for i in 0..self.nodes.len() {
                    self.nodes[i].fx_n += self.cfd_node_fx_n[i];
                    self.nodes[i].fy_n += self.cfd_node_fy_n[i];
                }
            }

            let ndof = self.nodes.len() * 3;
            let mut k_glob = vec![0.0_f64; ndof * ndof];
            let mut f_glob = vec![0.0_f64; ndof];

            for (i, n) in self.nodes.iter().enumerate() {
                f_glob[3 * i] = n.fx_n;
                f_glob[3 * i + 1] = n.fy_n;
            }

            let dt_unif = if self.enable_thermal_load {
                self.delta_temp_c as f64
            } else {
                0.0
            };
            let dt_grad = if self.enable_thermal_load {
                self.thermal_gradient_c as f64
            } else {
                0.0
            };
            let h_sec = (sec.half_height_m * 2.0).max(0.02);

            for e in &self.elements {
                let n0 = &self.nodes[e.n0];
                let n1 = &self.nodes[e.n1];
                let dx = n1.x - n0.x;
                let dy = n1.y - n0.y;
                let l = e.length_m;
                let c = dx / l;
                let s = dy / l;

                let e_eff = mat.youngs_pa * if e.broken { 1e-5 } else { e.stiffness_scale };
                let g_eff = g_shear * if e.broken { 1e-5 } else { e.stiffness_scale };
                let k_loc = timoshenko_frame_k_local(e_eff, g_eff, sec.area_m2, sec.inertia_m4, sec.shear_area_m2, l);
                let k_e = transform_k_to_global(&k_loc, c, s);

                let map = [
                    3 * e.n0,
                    3 * e.n0 + 1,
                    3 * e.n0 + 2,
                    3 * e.n1,
                    3 * e.n1 + 1,
                    3 * e.n1 + 2,
                ];
                for r in 0..6 {
                    for col in 0..6 {
                        k_glob[map[r] * ndof + map[col]] += k_e[r][col];
                    }
                }

                // Tải nút tương đương giãn nở nhiệt: N_th = E*A*α*ΔT & mô-men uốn nhiệt M_th = E*I*α*ΔT_grad/h
                if self.enable_thermal_load && !e.broken {
                    let n_th = e_eff * sec.area_m2 * mat.alpha_thermal_per_k * dt_unif;
                    let m_th = e_eff * sec.inertia_m4 * mat.alpha_thermal_per_k * dt_grad / h_sec;
                    let f_th_loc = [-n_th, 0.0, -m_th, n_th, 0.0, m_th];
                    let f_th_g = transform_f_to_global(&f_th_loc, c, s);
                    for r in 0..6 {
                        f_glob[map[r]] += f_th_g[r];
                    }
                }
            }

            // Lưu bản sao ma trận K & F trước điều kiện biên để tính chính xác Phản lực gối đỡ R = K*u - F!
            let k_orig = k_glob.clone();
            let f_orig = f_glob.clone();

            // Apply Dirichlet supports cleanly (zero row/col, diagonal = 1)
            for (i, n) in self.nodes.iter().enumerate() {
                let fixes = [n.fix_x, n.fix_y, n.fix_rot];
                for d in 0..3 {
                    if fixes[d] {
                        let dof = 3 * i + d;
                        for j in 0..ndof {
                            k_glob[dof * ndof + j] = 0.0;
                            k_glob[j * ndof + dof] = 0.0;
                        }
                        k_glob[dof * ndof + dof] = 1.0;
                        f_glob[dof] = 0.0;
                    }
                }
            }

            let Some(u_sol) = solve_linear_system_f64(&mut k_glob, &mut f_glob, ndof) else {
                self.collapsed = true;
                self.status_summary = "[COLLAPSE] Kết cấu mất ổn định hình học do đứt gãy quá nhiều thanh!".to_string();
                return;
            };

            // Tính chính xác Phản lực gối đỡ tại các nút cố định/ngàm (Rx, Ry kN & Mz kN·m)
            self.support_reactions.clear();
            for (i, n) in self.nodes.iter().enumerate() {
                if n.fix_x || n.fix_y || n.fix_rot {
                    let mut r_vec = [0.0_f64; 3];
                    for d in 0..3 {
                        let dof = 3 * i + d;
                        let mut ku = 0.0_f64;
                        for j in 0..ndof {
                            ku += k_orig[dof * ndof + j] * u_sol[j];
                        }
                        r_vec[d] = ku - f_orig[dof];
                    }
                    self.support_reactions.push((
                        i,
                        (r_vec[0] * 1e-3) as f32,
                        (r_vec[1] * 1e-3) as f32,
                        (r_vec[2] * 1e-3) as f32,
                    ));
                }
            }

            for (i, n) in self.nodes.iter_mut().enumerate() {
                n.ux = u_sol[3 * i].clamp(-5.0, 5.0);
                n.uy = u_sol[3 * i + 1].clamp(-5.0, 5.0);
                n.rz = u_sol[3 * i + 2].clamp(-1.5, 1.5);
            }

            let mut changed_state = false;
            for e in &mut self.elements {
                let n0 = &self.nodes[e.n0];
                let n1 = &self.nodes[e.n1];
                let l = e.length_m;
                let c = (n1.x - n0.x) / l;
                let s = (n1.y - n0.y) / l;

                let u_g = [n0.ux, n0.uy, n0.rz, n1.ux, n1.uy, n1.rz];
                let u_loc = transform_u_to_local(&u_g, c, s);
                let e_eff = mat.youngs_pa * if e.broken { 1e-5 } else { e.stiffness_scale };
                let g_eff = g_shear * if e.broken { 1e-5 } else { e.stiffness_scale };
                let k_loc = timoshenko_frame_k_local(e_eff, g_eff, sec.area_m2, sec.inertia_m4, sec.shear_area_m2, l);

                let mut f_loc = [0.0_f64; 6];
                for r in 0..6 {
                    for col in 0..6 {
                        f_loc[r] += k_loc[r][col] * u_loc[col];
                    }
                }
                if self.enable_thermal_load && !e.broken {
                    let n_th = e_eff * sec.area_m2 * mat.alpha_thermal_per_k * dt_unif;
                    let m_th = e_eff * sec.inertia_m4 * mat.alpha_thermal_per_k * dt_grad / h_sec;
                    let f_th_loc = [-n_th, 0.0, -m_th, n_th, 0.0, m_th];
                    for r in 0..6 {
                        f_loc[r] -= f_th_loc[r];
                    }
                }

                if e.broken {
                    e.axial_n = 0.0;
                    e.shear_n = 0.0;
                    e.moment_nm = 0.0;
                    e.normal_stress_pa = 0.0;
                    e.shear_stress_pa = 0.0;
                    e.von_mises_pa = mat.ultimate_pa;
                    e.safety_factor = 0.0;
                    e.state = FemElementState::Fractured;
                    continue;
                }

                let axial = 0.5 * (f_loc[0].abs() + f_loc[3].abs());
                let shear = 0.5 * (f_loc[1].abs() + f_loc[4].abs());
                let moment = f_loc[2].abs().max(f_loc[5].abs());

                let sigma_x = axial / sec.area_m2 + moment * sec.half_height_m / sec.inertia_m4;
                let tau = match self.section_kind {
                    FemSectionKind::Rectangular => 1.5 * shear / sec.area_m2,
                    _ => shear / sec.shear_area_m2,
                };
                let vm = (sigma_x * sigma_x + 3.0 * tau * tau).sqrt();
                let fos = mat.yield_pa / vm.max(1.0);

                e.axial_n = f_loc[3]; // +tension, -compression
                e.shear_n = shear;
                e.moment_nm = moment;
                e.normal_stress_pa = sigma_x;
                e.shear_stress_pa = tau;
                e.von_mises_pa = vm;
                e.safety_factor = fos;

                if self.enable_fracture && vm >= mat.ultimate_pa {
                    e.broken = true;
                    e.state = FemElementState::Fractured;
                    e.safety_factor = 0.0;
                    changed_state = true;
                } else if vm >= mat.yield_pa {
                    e.state = FemElementState::Yielding;
                    if self.enable_fracture {
                        let new_scale = (mat.yield_pa / vm).clamp(0.18, 0.92);
                        if (new_scale - e.stiffness_scale).abs() > 0.05 {
                            e.stiffness_scale = new_scale;
                            changed_state = true;
                        }
                    }
                } else if vm >= mat.yield_pa * 0.70 {
                    e.state = FemElementState::Warning;
                } else {
                    e.state = FemElementState::Safe;
                }
            }

            if !changed_state {
                break;
            }
        }

        // Compute summary telemetry & analytical reference
        let mut max_disp = 0.0_f64;
        for n in &self.nodes {
            max_disp = max_disp.max(n.ux.hypot(n.uy));
        }
        let mut max_vm = 0.0_f64;
        let mut min_fos = 999.0_f64;
        let mut max_m = 0.0_f64;
        let mut n_broken = 0usize;
        let mut n_yield = 0usize;
        for e in &self.elements {
            max_vm = max_vm.max(e.von_mises_pa);
            min_fos = min_fos.min(e.safety_factor);
            max_m = max_m.max(e.moment_nm);
            if e.broken {
                n_broken += 1;
            } else if e.state == FemElementState::Yielding {
                n_yield += 1;
            }
        }

        self.max_deflection_mm = (max_disp * 1000.0) as f32;
        self.max_von_mises_mpa = (max_vm * 1e-6) as f32;
        self.min_safety_factor = min_fos.min(99.9) as f32;
        self.max_bending_moment_knm = (max_m * 1e-3) as f32;
        self.fractured_count = n_broken;
        self.yielding_count = n_yield;
        self.collapsed = n_broken > 0 && self.max_deflection_mm > 450.0;

        // Kiểm tra mất ổn định dọc trục Euler Buckling: P_cr = pi^2 * E * I / (K * L_eff)^2
        let (k_eff, l_member) = match self.preset {
            FemStructurePreset::CantileverBeam => (2.0_f64, self.span_length_m as f64),
            FemStructurePreset::SimplySupportedBeam => (1.0_f64, self.span_length_m as f64),
            FemStructurePreset::FixedFixedBeam => (0.5_f64, self.span_length_m as f64),
            FemStructurePreset::PortalFrame => (0.75_f64, (self.span_length_m as f64 * 0.62).clamp(1.6, 4.5)),
            FemStructurePreset::TwoStoryFrame => (0.85_f64, (self.span_length_m as f64 * 0.48).clamp(1.5, 3.0)),
            FemStructurePreset::PrattTrussBridge => (1.0_f64, (self.span_length_m as f64 / 4.0).max(0.5)),
            FemStructurePreset::ParabolicArchBridge => (1.0_f64, (self.span_length_m as f64 / 6.0).max(0.5)),
            FemStructurePreset::TrussTower => (1.0_f64, (self.span_length_m as f64 * 0.42).max(0.8)),
        };
        let p_cr_n = (PI * PI * mat.youngs_pa * sec.inertia_m4) / ((k_eff * l_member).powi(2));
        self.buckling_critical_kn = (p_cr_n * 1e-3) as f32;
        let max_comp_n = self
            .elements
            .iter()
            .filter(|e| !e.broken && e.axial_n < -1.0)
            .map(|e| -e.axial_n)
            .fold(0.0_f64, f64::max);
        self.min_buckling_fos = if max_comp_n > 1.0 {
            (p_cr_n / max_comp_n).min(99.9) as f32
        } else {
            99.9
        };
        self.buckling_warning = self.min_buckling_fos < 1.0;

        // Analytical deflection reference (point load + uniform self-weight) for Cantilever & Simply Supported
        let l = (self.span_length_m as f64).clamp(1.5, 12.0);
        let p = (self.point_load_kn as f64) * 1000.0;
        let q = (if self.include_self_weight {
            mat.density_kg_m3 * sec.area_m2 * g_acc
        } else {
            0.0
        }) + (self.distributed_load_kn_m as f64) * 1000.0;
        let ei = mat.youngs_pa * sec.inertia_m4;
        let kga = g_shear * sec.shear_area_m2;
        self.analytical_deflection_mm = match self.preset {
            FemStructurePreset::CantileverBeam => {
                let d_bend = p * l.powi(3) / (3.0 * ei) + q * l.powi(4) / (8.0 * ei);
                let d_shear = p * l / kga + q * l * l / (2.0 * kga);
                ((d_bend + d_shear) * 1000.0) as f32
            }
            FemStructurePreset::SimplySupportedBeam => {
                let d_bend = p * l.powi(3) / (48.0 * ei) + 5.0 * q * l.powi(4) / (384.0 * ei);
                let d_shear = p * l / (4.0 * kga) + q * l * l / (8.0 * kga);
                ((d_bend + d_shear) * 1000.0) as f32
            }
            FemStructurePreset::FixedFixedBeam => {
                let d_bend = p * l.powi(3) / (192.0 * ei) + q * l.powi(4) / (384.0 * ei);
                let d_shear = p * l / (4.0 * kga) + q * l * l / (8.0 * kga);
                ((d_bend + d_shear) * 1000.0) as f32
            }
            _ => self.max_deflection_mm,
        };

        self.status_summary = if n_broken > 0 {
            format!(
                "[PHÁ HỦY] Đứt {n_broken} phần tử! σ_vM max = {:.1} MPa · Võng max = {:.2} mm",
                self.max_von_mises_mpa, self.max_deflection_mm
            )
        } else if self.buckling_warning {
            format!(
                "[OẰN BUCKLING] Lực nén vượt tải tới hạn Euler ({:.1} kN)! FoS_buckling = {:.2}",
                self.buckling_critical_kn, self.min_buckling_fos
            )
        } else if self.resonance_risk {
            format!(
                "[CỘNG HƯỞNG XOÁY] Gió Kármán {:.1} Hz ≈ Mode 1 ({:.1} Hz)! Nguy cơ rung cộng hưởng!",
                self.vortex_shedding_hz,
                self.mode_shapes.first().map(|m| m.freq_hz).unwrap_or(0.0)
            )
        } else if n_yield > 0 {
            format!(
                "[CHẢY DẺO] {n_yield} phần tử vượt giới hạn chảy · FoS = {:.2} · Võng = {:.2} mm",
                self.min_safety_factor, self.max_deflection_mm
            )
        } else {
            format!(
                "[AN TOÀN] FoS = {:.2} · σ_vM = {:.1} MPa · Võng = {:.2} mm",
                self.min_safety_factor, self.max_von_mises_mpa, self.max_deflection_mm
            )
        };
    }

    pub fn node_world_pos(&self, idx: usize, deformed: bool) -> Vector<Real> {
        let n = &self.nodes[idx];
        let (mut dx, mut dy) = if deformed {
            let scale = self.visual_deflection_scale as f64;
            (n.ux * scale, n.uy * scale)
        } else {
            (0.0, 0.0)
        };
        if deformed && self.modal_anim_enabled {
            if let Some(mode) = self.mode_shapes.get(self.modal_active_mode) {
                if idx < mode.node_ux.len() {
                    let s = (self.modal_phase_rad.sin() * self.modal_anim_amp_m) as f64;
                    dx += mode.node_ux[idx] * s;
                    dy += mode.node_uy[idx] * s;
                }
            }
        }
        vector![
            self.origin_world.x + (n.x + dx) as Real,
            self.origin_world.y + (n.y + dy) as Real,
            self.origin_world.z + n.z as Real,
        ]
    }
}

/// Engineering Von Mises stress heatmap color (`ratio = sigma_vM / sigma_yield` in `0..1.2`).
pub fn von_mises_color_rgb(ratio: f32, broken: bool) -> [f32; 3] {
    if broken {
        return [0.75, 0.12, 0.68]; // Fractured magenta
    }
    let t = ratio.clamp(0.0, 1.0);
    if t < 0.25 {
        let u = t / 0.25;
        [0.10, 0.35 + 0.55 * u, 0.95]
    } else if t < 0.50 {
        let u = (t - 0.25) / 0.25;
        [0.10 + 0.12 * u, 0.90, 0.95 - 0.72 * u]
    } else if t < 0.75 {
        let u = (t - 0.50) / 0.25;
        [0.22 + 0.76 * u, 0.90 + 0.05 * u, 0.23 - 0.15 * u]
    } else {
        let u = (t - 0.75) / 0.25;
        [0.98, 0.95 - 0.80 * u, 0.08]
    }
}

fn timoshenko_frame_k_local(e: f64, g: f64, a: f64, iz: f64, a_shear: f64, l: f64) -> [[f64; 6]; 6] {
    let ea_l = e * a / l;
    let phi = (12.0 * e * iz) / (g * a_shear.max(1e-8) * l * l);
    let ei_l3 = (e * iz) / ((1.0 + phi) * l * l * l);
    let k12 = 12.0 * ei_l3;
    let k6 = 6.0 * l * ei_l3;
    let k4 = (4.0 + phi) * l * l * ei_l3;
    let k2 = (2.0 - phi) * l * l * ei_l3;

    [
        [ea_l, 0.0, 0.0, -ea_l, 0.0, 0.0],
        [0.0, k12, k6, 0.0, -k12, k6],
        [0.0, k6, k4, 0.0, -k6, k2],
        [-ea_l, 0.0, 0.0, ea_l, 0.0, 0.0],
        [0.0, -k12, -k6, 0.0, k12, -k6],
        [0.0, k6, k2, 0.0, -k6, k4],
    ]
}

fn transform_k_to_global(k_loc: &[[f64; 6]; 6], c: f64, s: f64) -> [[f64; 6]; 6] {
    let t = [
        [c, s, 0.0, 0.0, 0.0, 0.0],
        [-s, c, 0.0, 0.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, c, s, 0.0],
        [0.0, 0.0, 0.0, -s, c, 0.0],
        [0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
    ];
    let mut tmp = [[0.0_f64; 6]; 6];
    for i in 0..6 {
        for j in 0..6 {
            let mut sum = 0.0;
            for k in 0..6 {
                sum += k_loc[i][k] * t[k][j];
            }
            tmp[i][j] = sum;
        }
    }
    let mut out = [[0.0_f64; 6]; 6];
    for i in 0..6 {
        for j in 0..6 {
            let mut sum = 0.0;
            for k in 0..6 {
                sum += t[k][i] * tmp[k][j];
            }
            out[i][j] = sum;
        }
    }
    out
}

fn transform_u_to_local(u_g: &[f64; 6], c: f64, s: f64) -> [f64; 6] {
    [
        c * u_g[0] + s * u_g[1],
        -s * u_g[0] + c * u_g[1],
        u_g[2],
        c * u_g[3] + s * u_g[4],
        -s * u_g[3] + c * u_g[4],
        u_g[5],
    ]
}

fn transform_f_to_global(f_loc: &[f64; 6], c: f64, s: f64) -> [f64; 6] {
    [
        c * f_loc[0] - s * f_loc[1],
        s * f_loc[0] + c * f_loc[1],
        f_loc[2],
        c * f_loc[3] - s * f_loc[4],
        s * f_loc[3] + c * f_loc[4],
        f_loc[5],
    ]
}

/// Bộ giải trị riêng & vector riêng Jacobi cho ma trận thực đối xứng `n x n` (`f64`).
/// Đảm bảo hội tụ ổn định tuyệt đối cho bài toán Modal Analysis FEM (`n <= 40`).
fn jacobi_symmetric_eigen(a: &mut [f64], n: usize, max_sweeps: usize) -> (Vec<f64>, Vec<f64>) {
    let mut v = vec![0.0_f64; n * n];
    for i in 0..n {
        v[i * n + i] = 1.0;
    }
    for _ in 0..max_sweeps {
        let mut max_off = 0.0_f64;
        for p in 0..n {
            for q in (p + 1)..n {
                let apq = a[p * n + q];
                if apq.abs() > max_off {
                    max_off = apq.abs();
                }
                if apq.abs() < 1e-13 {
                    continue;
                }
                let app = a[p * n + p];
                let aqq = a[q * n + q];
                let tau = (aqq - app) / (2.0 * apq);
                let t = if tau >= 0.0 {
                    1.0 / (tau + (1.0 + tau * tau).sqrt())
                } else {
                    -1.0 / (-tau + (1.0 + tau * tau).sqrt())
                };
                let c = 1.0 / (1.0 + t * t).sqrt();
                let s = t * c;

                a[p * n + p] = app - t * apq;
                a[q * n + q] = aqq + t * apq;
                a[p * n + q] = 0.0;
                a[q * n + p] = 0.0;

                for k in 0..n {
                    if k == p || k == q {
                        continue;
                    }
                    let akp = a[k * n + p];
                    let akq = a[k * n + q];
                    let nkp = c * akp - s * akq;
                    let nkq = s * akp + c * akq;
                    a[k * n + p] = nkp;
                    a[p * n + k] = nkp;
                    a[k * n + q] = nkq;
                    a[q * n + k] = nkq;
                }
                for k in 0..n {
                    let vkp = v[k * n + p];
                    let vkq = v[k * n + q];
                    v[k * n + p] = c * vkp - s * vkq;
                    v[k * n + q] = s * vkp + c * vkq;
                }
            }
        }
        if max_off < 1e-11 {
            break;
        }
    }
    let eigvals = (0..n).map(|i| a[i * n + i]).collect();
    (eigvals, v)
}

fn solve_linear_system_f64(a: &mut [f64], b: &mut [f64], n: usize) -> Option<Vec<f64>> {
    for col in 0..n {
        let mut pivot_row = col;
        let mut pivot_val = a[col * n + col].abs();
        for r in (col + 1)..n {
            let v = a[r * n + col].abs();
            if v > pivot_val {
                pivot_val = v;
                pivot_row = r;
            }
        }
        if pivot_val < 1e-12 || !pivot_val.is_finite() {
            return None;
        }
        if pivot_row != col {
            for j in col..n {
                a.swap(col * n + j, pivot_row * n + j);
            }
            b.swap(col, pivot_row);
        }
        let diag = a[col * n + col];
        for r in (col + 1)..n {
            let factor = a[r * n + col] / diag;
            if factor.abs() < 1e-18 {
                continue;
            }
            for j in col..n {
                a[r * n + j] -= factor * a[col * n + j];
            }
            b[r] -= factor * b[col];
        }
    }

    let mut x = vec![0.0_f64; n];
    for i in (0..n).rev() {
        let mut sum = b[i];
        for j in (i + 1)..n {
            sum -= a[i * n + j] * x[j];
        }
        let diag = a[i * n + i];
        if diag.abs() < 1e-12 {
            return None;
        }
        x[i] = sum / diag;
        if !x[i].is_finite() {
            return None;
        }
    }
    Some(x)
}
