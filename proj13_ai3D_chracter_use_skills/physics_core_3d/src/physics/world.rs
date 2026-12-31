use crossbeam::channel::Receiver;
use rapier3d::prelude::*;
use std::collections::HashMap;

use crate::physics::environment::{Environment, MapPreset};
use crate::physics::material::MaterialSpec;
use crate::physics::robotics::drone::QuadcopterDrone;
use crate::physics::robotics::duck_loader::MicroDuckConfig;
use crate::physics::robotics::duck_rocket::MicroDuckRocket;
use crate::physics::robotics::rocket::RocketHopper;
use crate::physics::solvers;
use crate::physics::solvers::cfd_grid::CfdGrid3D;
use crate::physics::solvers::fem_structure::FemStructureSystem;
use crate::physics::solvers::fluid::SphFluid;
use crate::physics::solvers::room_hvac::RoomHvacSystem;
use crate::physics::solvers::soft_body::XpbdSoftBody;
use crate::physics::solvers::thermo_pressure::RocketThermoSystem;
use crate::physics::solvers::wheel::RollingWheel;

pub struct BodyMeta {
    pub name: String,
    pub is_glass: bool,
    pub radius: Real,
    pub material: MaterialSpec,
    pub is_broken: bool,
    pub prev_linvel: Vector<Real>,
    pub acceleration: Vector<Real>,

    // Day du 6 luc tac dung len qua bong + luc thuy dong luc SPH
    pub gravity_force: Vector<Real>,
    pub drag_force: Vector<Real>,
    pub buoyancy_force: Vector<Real>,
    pub magnus_force: Vector<Real>,
    pub normal_force: Vector<Real>,
    pub friction_force: Vector<Real>,
    /// Giu gia tri cuc dai trong 1 frame hien thi (8 substep) de mui ten khong bi mat khi nay
    pub display_normal_force: Vector<Real>,
    pub display_friction_force: Vector<Real>,
    pub fluid_force: Vector<Real>,
    pub local_wind: Vector<Real>,

    pub is_on_ground: bool,
    pub reynolds: Real,
    pub drag_coeff: Real,
    pub effective_restitution: Real,

    // Tich luy ton thuong moi & thong ke Weibull
    pub damage: Real,
    pub weibull_fail_prob: Real,
    pub last_damage_time: Real,

    pub kinetic_energy_j: Real,
    pub potential_energy_j: Real,
    pub last_contact_force: Real,
    pub max_impact_force: Real,
    pub max_impact_impulse: Real,
    pub max_tensile_stress_pa: Real,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PrimitiveShape {
    Cube,
    Sphere,
    TrianglePrism,
    Cylinder,
}

impl PrimitiveShape {
    pub fn label(&self) -> &'static str {
        match self {
            PrimitiveShape::Cube => "Vuông",
            PrimitiveShape::Sphere => "Tròn",
            PrimitiveShape::TrianglePrism => "Tam giác",
            PrimitiveShape::Cylinder => "Trụ",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PrimitiveMaterial {
    Wood,
    Rubber,
    Steel,
    Glass,
    Foam,
}

impl PrimitiveMaterial {
    pub fn label(&self) -> &'static str {
        match self {
            PrimitiveMaterial::Wood => "Gỗ (650)",
            PrimitiveMaterial::Rubber => "Cao su (1100)",
            PrimitiveMaterial::Steel => "Thép (7800)",
            PrimitiveMaterial::Glass => "Thủy tinh (2500)",
            PrimitiveMaterial::Foam => "Xốp (120)",
        }
    }

    /// (density kg/m^3, restitution, friction)
    pub fn props(&self) -> (Real, Real, Real) {
        match self {
            PrimitiveMaterial::Wood => (650.0, 0.35, 0.65),
            PrimitiveMaterial::Rubber => (1100.0, 0.78, 0.85),
            PrimitiveMaterial::Steel => (7800.0, 0.25, 0.45),
            PrimitiveMaterial::Glass => (2500.0, 0.45, 0.25),
            PrimitiveMaterial::Foam => (120.0, 0.52, 0.70),
        }
    }
}

#[derive(Clone, Debug)]
pub struct SandboxSpawn {
    pub handle: RigidBodyHandle,
    pub shape: PrimitiveShape,
    pub material: PrimitiveMaterial,
    pub size: Real,
    pub is_static: bool,
}

#[derive(Clone, Debug)]
pub struct SandboxBodyInfo {
    pub handle: RigidBodyHandle,
    pub shape: PrimitiveShape,
    pub material: PrimitiveMaterial,
    pub size: Real,
    pub is_static: bool,
}

/// He lo xo – giam chan (Hooke + Kelvin–Voigt) noi 2 vat the hoac treo 1 vat vao diem neo co dinh trong khong gian:
///   F = k * (L - L0) + c * dL/dt
/// Co nguong dut day / gay lo xo that (`max_tension_n`)!
#[derive(Clone, Debug)]
pub struct SandboxSpring {
    pub body_a: RigidBodyHandle,
    pub body_b: Option<RigidBodyHandle>,
    pub anchor_world: Vector<Real>,
    pub rest_length_m: Real,
    pub stiffness_k: Real,
    pub damping_c: Real,
    pub max_tension_n: Real,
    pub broken: bool,
    pub current_force_n: Real,
}

#[derive(Clone, Debug)]
pub struct ShardSpawn {
    pub handle: RigidBodyHandle,
    pub half_extents: Vector<Real>,
}

#[derive(Clone, Debug)]
pub struct ImpactRecord {
    pub time: Real,
    pub body_name: String,
    pub is_glass: bool,
    /// Vi tri chinh xac cua diem tiep xuc tren be mat san/tuong
    pub point: Vector<Real>,
    /// Tam qua bong tai thoi diem va cham
    pub ball_center: Vector<Real>,
    /// Vector phap tuyen don vi huong tu mat tiep xuc vao tam bong (+Y voi san, -X voi tuong)
    pub surface_normal: Vector<Real>,
    /// Trong luc F_g tac dung len bong tai thoi diem cham
    pub gravity_force: Vector<Real>,
    /// Van toc lao toi ngay truoc va cham (de ve huong lao xuong / tac dung luc vao san)
    pub incoming_vel: Vector<Real>,
    pub hertz_force_n: Real,
    pub friction_force_n: Real,
    pub friction_dir: Vector<Real>,
    pub wind_drag_force: Vector<Real>,
    pub contact_duration_s: Real,
    pub tensile_stress_pa: Real,
    pub damage_after: Real,
    pub effective_e: Real,
    pub impulse: Real,
    pub impact_speed: Real,
    pub caused_fracture: bool,
}

/// Bang can bang bao toan nang luong he kin (Joule):
/// E_initial = K + U + Q_impact + Q_friction + W_aero + E_fracture + W_fluid
#[derive(Clone, Debug, Default)]
pub struct EnergyLedger {
    pub initial_total_j: Real,
    pub kinetic_j: Real,
    pub potential_j: Real,
    pub aero_work_j: Real,
    pub friction_heat_j: Real,
    pub impact_heat_j: Real,
    pub fracture_surface_j: Real,
    pub fluid_dissipation_j: Real,
}

impl EnergyLedger {
    pub fn mechanical_j(&self) -> Real {
        self.kinetic_j + self.potential_j
    }

    pub fn accounted_total_j(&self) -> Real {
        self.kinetic_j
            + self.potential_j
            + self.aero_work_j
            + self.friction_heat_j
            + self.impact_heat_j
            + self.fracture_surface_j
            + self.fluid_dissipation_j
    }

    pub fn drift_percent(&self) -> Real {
        if self.initial_total_j.abs() < 1e-3 {
            0.0
        } else {
            ((self.accounted_total_j() - self.initial_total_j) / self.initial_total_j) * 100.0
        }
    }
}

pub struct PhysicsCore {
    pub env: Environment,
    pub map_preset: MapPreset,
    pub wall_x: Option<Real>,
    pipeline: PhysicsPipeline,
    integration_params: IntegrationParameters,
    island_manager: IslandManager,
    broad_phase: DefaultBroadPhase,
    narrow_phase: NarrowPhase,
    pub bodies: RigidBodySet,
    pub colliders: ColliderSet,
    ground_collider: Option<ColliderHandle>,
    room_collider_handles: Vec<ColliderHandle>,
    last_room_collider_ver: u64,
    last_room_collider_enabled: bool,
    pub impulse_joints: ImpulseJointSet,
    pub multibody_joints: MultibodyJointSet,
    ccd_solver: CCDSolver,
    event_handler: ChannelEventCollector,
    contact_force_recv: Receiver<ContactForceEvent>,
    pub meta: HashMap<RigidBodyHandle, BodyMeta>,
    pub sandbox_bodies: Vec<SandboxBodyInfo>,
    pub pending_sandbox_spawns: Vec<SandboxSpawn>,
    pub springs: Vec<SandboxSpring>,
    pub shard_handles: Vec<RigidBodyHandle>,
    pub pending_shards: Vec<ShardSpawn>,
    pub impacts: Vec<ImpactRecord>,
    pub shard_count: usize,
    pub soft_body: XpbdSoftBody,
    pub fluid: SphFluid,
    pub cfd: CfdGrid3D,
    pub room: RoomHvacSystem,
    pub thermo: RocketThermoSystem,
    pub fem: FemStructureSystem,
    pub wheel: RollingWheel,
    pub rocket: RocketHopper,
    pub drone: QuadcopterDrone,
    pub duck: MicroDuckRocket,
    pub energy: EnergyLedger,
    step_counter: u64,
    pub time: Real,
}

impl PhysicsCore {
    pub fn new(env: Environment, dt: Real, map_preset: MapPreset) -> Self {
        let mut integration_params = IntegrationParameters::default();
        integration_params.dt = dt;

        let (collision_send, _collision_recv) = crossbeam::channel::unbounded();
        let (contact_force_send, contact_force_recv) = crossbeam::channel::unbounded();
        let event_handler = ChannelEventCollector::new(collision_send, contact_force_send);

        let wall_x = if map_preset.has_wall() {
            Some(7.2)
        } else {
            None
        };

        let soft_body = XpbdSoftBody::new(
            vector![0.0, 4.0, 0.0],
            0.14,
            0.9,
            vector![0.0, 0.0, 0.0],
            220.0,
            0.18,
            0.25,
            true,
        );
        let fluid = SphFluid::new(map_preset.has_water());
        let mut cfd = CfdGrid3D::new(true);
        cfd.seed_from_environment(&env, 0.0);
        let wheel = RollingWheel::new(
            vector![-2.2, 0.32, -1.15],
            0.32,
            12.0,
            28.0,
            0.0,
            1.0,
            true,
        );
        let rocket = RocketHopper::new(
            8.0, 6.0, 100.0, 240.0, 85.0, 0.0, true, true, true, 3.5, 2.5, false,
        );
        let drone = QuadcopterDrone::new(2.4, vector![2.2, 2.8, 0.0], false);
        let duck = MicroDuckRocket::from_config(MicroDuckConfig::default(), None, false);

        Self {
            env,
            map_preset,
            wall_x,
            pipeline: PhysicsPipeline::new(),
            integration_params,
            island_manager: IslandManager::new(),
            broad_phase: DefaultBroadPhase::new(),
            narrow_phase: NarrowPhase::new(),
            bodies: RigidBodySet::new(),
            colliders: ColliderSet::new(),
            ground_collider: None,
            room_collider_handles: Vec::new(),
            last_room_collider_ver: 0,
            last_room_collider_enabled: false,
            impulse_joints: ImpulseJointSet::new(),
            multibody_joints: MultibodyJointSet::new(),
            ccd_solver: CCDSolver::new(),
            event_handler,
            contact_force_recv,
            meta: HashMap::new(),
            sandbox_bodies: Vec::new(),
            pending_sandbox_spawns: Vec::new(),
            springs: Vec::new(),
            shard_handles: Vec::new(),
            pending_shards: Vec::new(),
            impacts: Vec::new(),
            shard_count: 0,
            soft_body,
            fluid,
            cfd,
            room: RoomHvacSystem::default(),
            thermo: RocketThermoSystem::default(),
            fem: FemStructureSystem::new(false),
            wheel,
            rocket,
            drone,
            duck,
            energy: EnergyLedger::default(),
            step_counter: 0,
            time: 0.0,
        }
    }

    pub fn dt(&self) -> Real {
        self.integration_params.dt
    }

    pub fn add_ground_and_map(&mut self, friction: Real, restitution: Real) {
        let eff_friction = if self.env.enable_friction {
            friction
        } else {
            0.0
        };
        let ground = ColliderBuilder::cuboid(100.0, 0.1, 100.0)
            .translation(vector![0.0, -0.1, 0.0])
            .friction(eff_friction)
            .restitution(restitution)
            .restitution_combine_rule(CoefficientCombineRule::Multiply)
            .build();
        let handle = self.colliders.insert(ground);
        self.ground_collider = Some(handle);

        // Tuong chan be tong (cho map TargetWall & CombinedArena)
        if let Some(wx) = self.wall_x {
            let wall = ColliderBuilder::cuboid(0.15, 2.2, 2.6)
                .translation(vector![wx + 0.15, 2.2, 0.0])
                .friction(eff_friction)
                .restitution(restitution)
                .restitution_combine_rule(CoefficientCombineRule::Multiply)
                .build();
            self.colliders.insert(wall);
        }

        // Thanh be kinh cho ho nuoc SPH (de bong cham thanh be chan thuc, ho mieng tren de roi vao nuoc)
        if self.map_preset.has_water() {
            let pmin = self.fluid.pool_min;
            let pmax = self.fluid.pool_max;
            let mid_x = (pmin.x + pmax.x) * 0.5;
            let mid_z = (pmin.z + pmax.z) * 0.5;
            let half_x = (pmax.x - pmin.x) * 0.5;
            let half_z = (pmax.z - pmin.z) * 0.5;
            let wall_h = (pmax.y - pmin.y) * 0.5;
            let thick = 0.05;

            let tank_walls = [
                (vector![pmin.x - thick, wall_h, mid_z], vector![thick, wall_h, half_z + thick]),
                (vector![pmax.x + thick, wall_h, mid_z], vector![thick, wall_h, half_z + thick]),
                (vector![mid_x, wall_h, pmin.z - thick], vector![half_x, wall_h, thick]),
                (vector![mid_x, wall_h, pmax.z + thick], vector![half_x, wall_h, thick]),
            ];
            for (pos, he) in tank_walls {
                let col = ColliderBuilder::cuboid(he.x, he.y, he.z)
                    .translation(pos)
                    .friction(eff_friction * 0.6)
                    .restitution(restitution * 0.85)
                    .restitution_combine_rule(CoefficientCombineRule::Multiply)
                    .build();
                self.colliders.insert(col);
            }
        }
    }

    pub fn update_ground(&mut self, friction: Real, restitution: Real) {
        let eff_friction = if self.env.enable_friction {
            friction
        } else {
            0.0
        };
        if let Some(ch) = self.ground_collider {
            if let Some(col) = self.colliders.get_mut(ch) {
                col.set_friction(eff_friction);
                col.set_restitution(restitution);
            }
        }
    }

    fn sphere_mass_props(mass: Real, radius: Real, is_hollow: bool) -> MassProperties {
        let m = mass.max(0.01);
        let factor = if is_hollow { 2.0 / 3.0 } else { 2.0 / 5.0 };
        let inertia = factor * m * radius * radius;
        MassProperties::new(
            point![0.0, 0.0, 0.0],
            m,
            vector![inertia, inertia, inertia],
        )
    }

    pub fn add_ball(
        &mut self,
        name: &str,
        is_glass: bool,
        pos: Vector<Real>,
        radius: Real,
        material: MaterialSpec,
    ) -> RigidBodyHandle {
        let rb = RigidBodyBuilder::dynamic()
            .translation(pos)
            .linear_damping(0.0)
            .angular_damping(0.0)
            .ccd_enabled(true)
            .build();
        let rb_handle = self.bodies.insert(rb);

        let mprops = Self::sphere_mass_props(material.mass, radius, material.is_hollow);
        let eff_friction = if self.env.enable_friction {
            material.friction
        } else {
            0.0
        };
        let initial_e = material.restitution;
        let collider = ColliderBuilder::ball(radius)
            .mass_properties(mprops)
            .restitution(initial_e)
            .restitution_combine_rule(CoefficientCombineRule::Multiply)
            .friction(eff_friction)
            .active_events(ActiveEvents::CONTACT_FORCE_EVENTS)
            .contact_force_event_threshold(1.0)
            .build();

        self.colliders
            .insert_with_parent(collider, rb_handle, &mut self.bodies);

        let g_force = material.mass * self.env.effective_gravity();
        self.meta.insert(
            rb_handle,
            BodyMeta {
                name: name.to_string(),
                is_glass,
                radius,
                material,
                is_broken: false,
                prev_linvel: vector![0.0, 0.0, 0.0],
                acceleration: vector![0.0, 0.0, 0.0],
                gravity_force: g_force,
                drag_force: vector![0.0, 0.0, 0.0],
                buoyancy_force: vector![0.0, 0.0, 0.0],
                magnus_force: vector![0.0, 0.0, 0.0],
                normal_force: vector![0.0, 0.0, 0.0],
                friction_force: vector![0.0, 0.0, 0.0],
                display_normal_force: vector![0.0, 0.0, 0.0],
                display_friction_force: vector![0.0, 0.0, 0.0],
                fluid_force: vector![0.0, 0.0, 0.0],
                local_wind: vector![0.0, 0.0, 0.0],
                is_on_ground: false,
                reynolds: 0.0,
                drag_coeff: 0.0,
                effective_restitution: initial_e,
                damage: 0.0,
                weibull_fail_prob: 0.0,
                last_damage_time: -1.0,
                kinetic_energy_j: 0.0,
                potential_energy_j: 0.0,
                last_contact_force: 0.0,
                max_impact_force: 0.0,
                max_impact_impulse: 0.0,
                max_tensile_stress_pa: 0.0,
            },
        );

        self.update_body_energies();
        rb_handle
    }

    pub fn apply_launch_impulse(&mut self, handle: RigidBodyHandle, impulse: Vector<Real>) {
        if let Some(rb) = self.bodies.get_mut(handle) {
            rb.set_linvel(vector![0.0, 0.0, 0.0], true);
            rb.apply_impulse(impulse, true);
        }
        self.update_body_energies();
    }

    pub fn set_initial_spin(&mut self, handle: RigidBodyHandle, angvel: Vector<Real>) {
        if let Some(rb) = self.bodies.get_mut(handle) {
            rb.set_angvel(angvel, true);
        }
        self.update_body_energies();
    }

    pub fn update_body_material(
        &mut self,
        handle: RigidBodyHandle,
        mass: Real,
        is_hollow: bool,
        restitution: Real,
        friction: Real,
        surface_roughness: Real,
        tensile_strength_pa: Real,
    ) {
        let radius = if let Some(meta) = self.meta.get_mut(&handle) {
            meta.material.mass = mass;
            meta.material.is_hollow = is_hollow;
            meta.material.restitution = restitution;
            meta.material.friction = friction;
            meta.material.surface_roughness = surface_roughness;
            meta.material.tensile_strength = tensile_strength_pa;
            meta.radius
        } else {
            return;
        };

        let mprops = Self::sphere_mass_props(mass, radius, is_hollow);
        let eff_friction = if self.env.enable_friction {
            friction
        } else {
            0.0
        };
        if let Some(rb) = self.bodies.get(handle) {
            let col_handles: Vec<ColliderHandle> = rb.colliders().to_vec();
            for ch in col_handles {
                if let Some(col) = self.colliders.get_mut(ch) {
                    col.set_mass_properties(mprops);
                    col.set_restitution(restitution);
                    col.set_friction(eff_friction);
                }
            }
        }
        if let Some(rb) = self.bodies.get_mut(handle) {
            rb.recompute_mass_properties_from_colliders(&self.colliders);
        }
    }

    pub fn body_mass(&self, handle: RigidBodyHandle) -> Real {
        self.bodies.get(handle).map(|rb| rb.mass()).unwrap_or(0.0)
    }

    /// Tao khoi hinh co ban kieu Gazebo (Vuong, Tron, Tam giac lang tru, Tru) vao Rapier3D
    pub fn spawn_sandbox_object(
        &mut self,
        shape: PrimitiveShape,
        material: PrimitiveMaterial,
        pos: Vector<Real>,
        size: Real,
        is_static: bool,
    ) -> RigidBodyHandle {
        let s = size.clamp(0.12, 1.2);
        let half = s * 0.5;
        let (density, restitution, friction) = material.props();
        let eff_friction = if self.env.enable_friction {
            friction
        } else {
            0.0
        };

        let rb = if is_static {
            RigidBodyBuilder::fixed().translation(pos).build()
        } else {
            RigidBodyBuilder::dynamic()
                .translation(pos)
                .linear_damping(0.02)
                .angular_damping(0.08)
                .ccd_enabled(true)
                .build()
        };
        let handle = self.bodies.insert(rb);

        let col_builder = match shape {
            PrimitiveShape::Cube => ColliderBuilder::cuboid(half, half, half),
            PrimitiveShape::Sphere => ColliderBuilder::ball(half),
            PrimitiveShape::Cylinder => ColliderBuilder::cylinder(half, half),
            PrimitiveShape::TrianglePrism => {
                // Lang tru tam giac deu nam doc theo truc Z, mat day nam phang tai y = -half
                let verts = [
                    point![-half, -half, -half],
                    point![half, -half, -half],
                    point![0.0, half, -half],
                    point![-half, -half, half],
                    point![half, -half, half],
                    point![0.0, half, half],
                ];
                ColliderBuilder::convex_hull(&verts)
                    .unwrap_or_else(|| ColliderBuilder::cuboid(half, half, half))
            }
        };

        let collider = col_builder
            .density(density)
            .restitution(restitution)
            .restitution_combine_rule(CoefficientCombineRule::Multiply)
            .friction(eff_friction)
            .build();
        self.colliders
            .insert_with_parent(collider, handle, &mut self.bodies);

        let info = SandboxBodyInfo {
            handle,
            shape,
            material,
            size: s,
            is_static,
        };
        self.sandbox_bodies.push(info);
        self.pending_sandbox_spawns.push(SandboxSpawn {
            handle,
            shape,
            material,
            size: s,
            is_static,
        });

        handle
    }

    /// Xoa toan bo cac khoi Sandbox khoi the gioi vat ly
    pub fn clear_sandbox_objects(&mut self) {
        let to_remove: Vec<RigidBodyHandle> = self.sandbox_bodies.iter().map(|b| b.handle).collect();
        for h in to_remove {
            self.bodies.remove(
                h,
                &mut self.island_manager,
                &mut self.colliders,
                &mut self.impulse_joints,
                &mut self.multibody_joints,
                true,
            );
        }
        self.sandbox_bodies.clear();
        self.pending_sandbox_spawns.clear();
    }

    /// Goi 1 lan dau moi frame hien thi truoc vong lap substep de giu dinh luc cham N va Fms
    pub fn begin_render_frame(&mut self) {
        for meta in self.meta.values_mut() {
            meta.display_normal_force = vector![0.0, 0.0, 0.0];
            meta.display_friction_force = vector![0.0, 0.0, 0.0];
        }
    }

    /// Tinh truoc cac luc tinh (Fg, Fb, Fd tu gio) ngay tai t = 0 truoc khi bam Chay
    pub fn refresh_static_preview_forces(&mut self) {
        let _ = solvers::aerodynamics::apply_aerodynamics(
            &self.env,
            &self.cfd,
            self.time,
            self.integration_params.dt,
            &mut self.bodies,
            &mut self.meta,
        );
        for meta in self.meta.values_mut() {
            meta.display_normal_force = meta.normal_force;
            meta.display_friction_force = meta.friction_force;
        }
        // Cap nhat trong luc tinh cho banh xe tai t = 0
        if self.wheel.enabled {
            let eff_g = self.env.effective_gravity();
            if self.wheel.pos.y <= self.wheel.radius + 0.01 {
                self.wheel.is_on_ground = true;
                self.wheel.normal_force_n = self.wheel.mass * (-eff_g.y).max(0.0);
            } else {
                self.wheel.is_on_ground = false;
                self.wheel.normal_force_n = 0.0;
            }
        }
        if self.rocket.enabled {
            let eff_g = self.env.effective_gravity();
            self.rocket.current_gravity_vec = self.rocket.total_mass() * eff_g;
            self.rocket.sync_mass_to_rapier(&mut self.bodies, &mut self.colliders);
        }
        if self.drone.enabled {
            let eff_g = self.env.effective_gravity();
            self.drone.current_gravity_vec = self.drone.mass * eff_g;
            self.drone.sync_mass_to_rapier(&mut self.bodies, &mut self.colliders);
        }
        if self.duck.enabled {
            let eff_g = self.env.effective_gravity();
            self.duck.current_gravity_vec = self.duck.total_mass() * eff_g;
        }
    }

    /// Cap nhat he so nay phu thuoc van toc va cham e(vn) (Hunt-Crossley / Viscoelastic)
    fn update_velocity_dependent_restitution(&mut self) {
        let handles: Vec<RigidBodyHandle> = self.meta.keys().copied().collect();
        for handle in handles {
            let Some(meta) = self.meta.get_mut(&handle) else {
                continue;
            };
            if meta.is_broken {
                continue;
            }
            let Some(rb) = self.bodies.get(handle) else {
                continue;
            };
            let vel = *rb.linvel();
            let approach_speed = (-vel.y).max(vel.x.abs()).max(0.0);
            let e_vn = meta.material.effective_restitution(approach_speed);
            meta.effective_restitution = e_vn;

            let col_handles: Vec<ColliderHandle> = rb.colliders().to_vec();
            for ch in col_handles {
                if let Some(col) = self.colliders.get_mut(ch) {
                    col.set_restitution(e_vn);
                }
            }
        }
    }

    /// Ma sat lan, giam chan nen mem (co/cat) & phan luc tinh khi cham san, tra ve nhiet ma sat Q_fric (J)
    fn apply_ground_rolling_resistance(&mut self, dt: Real) -> Real {
        use crate::physics::environment::GroundSurface;

        let eff_g = self.env.effective_gravity();
        let g_mag = (-eff_g.y).max(0.0);
        let surf = self.env.ground_surface.spec();
        let is_ice = self.env.ground_surface == GroundSurface::SlipperyIce;
        let mut fric_heat_j: Real = 0.0;

        for (handle, meta) in self.meta.iter_mut() {
            meta.is_on_ground = false;
            meta.normal_force = vector![0.0, 0.0, 0.0];
            meta.friction_force = vector![0.0, 0.0, 0.0];

            if meta.is_broken {
                continue;
            }
            let Some(rb) = self.bodies.get_mut(*handle) else {
                continue;
            };
            if !rb.is_enabled() {
                continue;
            }

            let y = rb.translation().y;
            let vel = *rb.linvel();
            if y <= meta.radius + 0.015 && vel.y.abs() < 0.35 && g_mag > 0.0 {
                meta.is_on_ground = true;
                let normal_mag = rb.mass() * g_mag;
                meta.normal_force = vector![0.0, normal_mag, 0.0];

                if self.env.enable_friction {
                    let c_rr = if is_ice {
                        meta.material
                            .rolling_resistance
                            .min(surf.rolling_resistance_crr)
                    } else {
                        meta.material
                            .rolling_resistance
                            .max(surf.rolling_resistance_crr)
                    };
                    let horiz_vel = vector![vel.x, 0.0, vel.z];
                    let horiz_speed = horiz_vel.norm();
                    if horiz_speed > 1e-4 {
                        let scale = (horiz_speed / 0.08).min(1.0);
                        let mut f_rr = -(c_rr * normal_mag * scale) * (horiz_vel / horiz_speed);
                        // Giam chan nen mem (san co, cat, bun) khi lan tren be mat
                        if surf.surface_damping > 0.0 {
                            f_rr += -surf.surface_damping * rb.mass() * horiz_vel;
                        }
                        rb.add_force(f_rr, true);
                        meta.friction_force = f_rr;
                        fric_heat_j += (-f_rr.dot(&horiz_vel) * dt).max(0.0);
                    }

                    let omega = *rb.angvel();
                    let omega_mag = omega.norm();
                    if omega_mag > 1e-4 {
                        let scale = (omega_mag / 0.4).min(1.0);
                        let tau_rr =
                            -(c_rr * normal_mag * meta.radius * scale) * (omega / omega_mag);
                        rb.add_torque(tau_rr, true);
                        fric_heat_j += (-tau_rr.dot(&omega) * dt).max(0.0);
                    }
                }
            }
        }

        // Giam chan nen mem (co/cat) cho cac khoi Sandbox dong dang cham dat
        if self.env.enable_friction && surf.surface_damping > 0.0 {
            for sb in &self.sandbox_bodies {
                if sb.is_static {
                    continue;
                }
                let Some(rb) = self.bodies.get_mut(sb.handle) else {
                    continue;
                };
                if rb.translation().y <= sb.size * 0.5 + 0.025 {
                    let v = *rb.linvel();
                    let hv = vector![v.x, 0.0, v.z];
                    let f_damp = -surf.surface_damping * rb.mass() * 0.85 * hv;
                    rb.add_force(f_damp, true);
                    fric_heat_j += (-f_damp.dot(&hv) * dt).max(0.0);
                }
            }
        }

        fric_heat_j
    }

    /// Thuy dong luc hoc san nuoc nong (ShallowWater): day Ac-si-met theo the tich chiem cho thuc +
    /// luc can thuy dong luc (Form Drag + Stokes Viscosity) + mo-men can quay cho moi vat the ngap nuoc.
    fn apply_shallow_water_hydrodynamics(&mut self, dt: Real) -> Real {
        use std::f32::consts::PI;

        let surf = self.env.ground_surface.spec();
        let depth = surf.water_depth_m;
        if depth <= 0.0 {
            return 0.0;
        }
        let eff_g = self.env.effective_gravity();
        let rho_w = surf.water_density_kg_m3;
        let mu_w = surf.water_viscosity_pa_s;
        let mut diss_j: Real = 0.0;

        // 1. Hai qua bong chuan (tinh chinh xac the tich chom cau ngap nuoc V = pi*h^2*(3R - h)/3)
        for (handle, meta) in self.meta.iter_mut() {
            if meta.is_broken {
                continue;
            }
            let Some(rb) = self.bodies.get_mut(*handle) else {
                continue;
            };
            if !rb.is_enabled() {
                continue;
            }
            let r = meta.radius.max(0.01);
            let y = rb.translation().y;
            let h_sub = (depth - (y - r)).clamp(0.0, 2.0 * r);
            if h_sub <= 1e-5 {
                continue;
            }
            let f_sub = h_sub / (2.0 * r);
            let v_sub = (PI * h_sub * h_sub * (3.0 * r - h_sub)) / 3.0;
            let area_sub = PI * r * r * f_sub;
            let vel = *rb.linvel();
            let sp = vel.norm();

            let f_buoy = if self.env.enable_buoyancy {
                -rho_w * v_sub * eff_g
            } else {
                vector![0.0, 0.0, 0.0]
            };
            let f_drag = if sp > 1e-4 {
                let cd_w = 0.47;
                let form = -0.5 * rho_w * cd_w * area_sub * sp * vel;
                let stokes = -(6.0 * PI * mu_w * r * f_sub) * vel;
                // Giam chan song mat thoang theo phuong dung khi dap mat nuoc
                let wave_y = vector![0.0, -3.2 * rho_w * area_sub * vel.y * (1.0 - f_sub * 0.5), 0.0];
                form + stokes + wave_y
            } else {
                vector![0.0, 0.0, 0.0]
            };
            let f_total = f_buoy + f_drag;
            rb.add_force(f_total, true);

            let omega = *rb.angvel();
            let w_mag = omega.norm();
            if w_mag > 1e-4 {
                let tau_w = -(8.0 * PI * mu_w * r.powi(3) * f_sub + 0.12 * rho_w * r.powi(5) * f_sub * w_mag)
                    * omega;
                rb.add_torque(tau_w, true);
                diss_j += (-tau_w.dot(&omega) * dt).max(0.0);
            }

            meta.fluid_force += f_total;
            diss_j += (-f_drag.dot(&vel) * dt).max(0.0);
        }

        // 2. Cac khoi Sandbox dong (Xop & Go se noi len mat nuoc 24cm, Thep & Thuy tinh se chim!)
        for sb in &self.sandbox_bodies {
            if sb.is_static {
                continue;
            }
            let Some(rb) = self.bodies.get_mut(sb.handle) else {
                continue;
            };
            let s = sb.size.max(0.05);
            let half = s * 0.5;
            let y = rb.translation().y;
            let h_sub = (depth - (y - half)).clamp(0.0, s);
            if h_sub <= 1e-5 {
                continue;
            }
            let f_sub = h_sub / s;
            let full_vol = s * s * s
                * match sb.shape {
                    PrimitiveShape::Sphere => 0.5236,
                    PrimitiveShape::TrianglePrism => 0.5,
                    PrimitiveShape::Cylinder => 0.7854,
                    PrimitiveShape::Cube => 1.0,
                };
            let v_sub = full_vol * f_sub;
            let area_sub = s * s * f_sub;
            let vel = *rb.linvel();
            let sp = vel.norm();

            if self.env.enable_buoyancy {
                rb.add_force(-rho_w * v_sub * eff_g, true);
            }
            if sp > 1e-4 {
                let cd_w = match sb.shape {
                    PrimitiveShape::Sphere => 0.47,
                    PrimitiveShape::Cylinder => 0.82,
                    PrimitiveShape::TrianglePrism => 0.95,
                    PrimitiveShape::Cube => 1.05,
                };
                let f_drag = -0.5 * rho_w * cd_w * area_sub * sp * vel
                    + vector![0.0, -2.6 * rho_w * area_sub * vel.y, 0.0];
                rb.add_force(f_drag, true);
                diss_j += (-f_drag.dot(&vel) * dt).max(0.0);
            }
            let omega = *rb.angvel();
            if omega.norm_squared() > 1e-6 {
                rb.add_torque(-0.18 * rho_w * s.powi(5) * f_sub * omega, true);
            }
        }

        // 3. Manh vo thuy tinh & Robot/Drone/Ten lua khi cham mat nuoc
        let mut extra_handles: Vec<(RigidBodyHandle, Real, Real)> = Vec::new();
        for &sh in &self.shard_handles {
            extra_handles.push((sh, 0.03, 0.00008));
        }
        if self.duck.enabled {
            for &lh in &self.duck.link_handles {
                extra_handles.push((lh, 0.035, 0.00018));
            }
        }
        if self.rocket.enabled {
            if let Some(rh) = self.rocket.handle {
                extra_handles.push((rh, 0.35, 0.14));
            }
        }
        if self.drone.enabled {
            if let Some(dh) = self.drone.handle {
                extra_handles.push((dh, 0.14, 0.012));
            }
        }
        for (h, r_eff, full_vol) in extra_handles {
            let Some(rb) = self.bodies.get_mut(h) else {
                continue;
            };
            if !rb.is_enabled() {
                continue;
            }
            let y = rb.translation().y;
            let h_sub = (depth - (y - r_eff)).clamp(0.0, 2.0 * r_eff);
            if h_sub <= 1e-5 {
                continue;
            }
            let f_sub = h_sub / (2.0 * r_eff);
            if self.env.enable_buoyancy {
                rb.add_force(-rho_w * full_vol * f_sub * eff_g, true);
            }
            let vel = *rb.linvel();
            let sp = vel.norm();
            if sp > 1e-4 {
                let area_sub = PI * r_eff * r_eff * f_sub;
                let f_drag = -0.5 * rho_w * 0.90 * area_sub * sp * vel
                    + vector![0.0, -2.0 * rho_w * area_sub * vel.y, 0.0];
                rb.add_force(f_drag, true);
            }
        }

        diss_j
    }

    /// Dong bo he Collider cung Rapier3D cho 4 tuong phong (da khoet dung cua so/cua di!), tran nha va vach ve tay
    /// -> Bong, khoi Sandbox, Drone & MicroDuck va cham cung THAT voi tuong phong va bay xuyen qua cua mo!
    pub fn sync_room_rigid_colliders(&mut self) {
        let ver = self.room.geometry_version;
        let en = self.room.enabled;
        if ver == self.last_room_collider_ver && en == self.last_room_collider_enabled {
            return;
        }
        self.last_room_collider_ver = ver;
        self.last_room_collider_enabled = en;

        // Xoa cac collider tuong phong cu
        for ch in self.room_collider_handles.drain(..) {
            self.colliders
                .remove(ch, &mut self.island_manager, &mut self.bodies, false);
        }
        if !en {
            return;
        }

        // 1. 4 tuong bao (da khoet cua so / cua di) + tran
        for (center, half) in self.room.solid_wall_boxes() {
            let col = ColliderBuilder::cuboid(half.x.max(0.03), half.y.max(0.03), half.z.max(0.03))
                .translation(center)
                .friction(0.65)
                .restitution(0.35)
                .build();
            let h = self.colliders.insert(col);
            self.room_collider_handles.push(h);
        }

        // 2. Cac vach ngan ve tay tuy goc & chieu cao
        for w in &self.room.drawn_walls {
            let dx = w.x1 - w.x0;
            let dz = w.z1 - w.z0;
            let len = (dx * dx + dz * dz).sqrt();
            if len < 0.15 {
                continue;
            }
            let cx = 0.5 * (w.x0 + w.x1);
            let cz = 0.5 * (w.z0 + w.z1);
            let cy = w.bottom_y_m + w.height_m * 0.5;
            let yaw = (-dz).atan2(dx);
            let iso = Isometry::from_parts(
                Translation::from(vector![cx, cy, cz]),
                nalgebra::UnitQuaternion::from_axis_angle(&Vector::y_axis(), yaw),
            );
            let col = ColliderBuilder::cuboid(
                (len * 0.5).max(0.05),
                (w.height_m * 0.5).max(0.05),
                (w.thickness_m * 0.5).max(0.04),
            )
            .position(iso)
            .friction(0.65)
            .restitution(0.35)
            .build();
            let h = self.colliders.insert(col);
            self.room_collider_handles.push(h);
        }

        // 3. Do noi that can gio (giuong, tu quan ao, ban lam viec, vach lung) — collider vat ly that cho MicroDuck!
        for item in &self.room.furniture {
            if !item.enabled {
                continue;
            }
            let hy = (item.size_y * 0.5).clamp(0.06, self.room.height_y * 0.5);
            let iso = Isometry::from_parts(
                Translation::from(vector![item.pos_x, hy, item.pos_z]),
                nalgebra::UnitQuaternion::from_axis_angle(
                    &Vector::y_axis(),
                    -item.yaw_deg.to_radians(),
                ),
            );
            let col = ColliderBuilder::cuboid(
                (item.size_x * 0.5).max(0.05),
                hy,
                (item.size_z * 0.5).max(0.05),
            )
            .position(iso)
            .friction(0.65)
            .restitution(0.20)
            .build();
            let h = self.colliders.insert(col);
            self.room_collider_handles.push(h);
        }
    }

    /// Khôi phục tức thời tư thế tất cả vật thể 3D & nút kết cấu FEM từ 1 khung hình Replay (Scrubbing Timeline)
    pub fn apply_replay_frame(&mut self, frame: &crate::physics::lab_suite::ReplayFrame) {
        self.time = frame.time_s;
        for &(id, p) in &frame.bodies {
            if let Some(rb) = self.bodies.get_mut(id) {
                let q = nalgebra::UnitQuaternion::from_quaternion(nalgebra::Quaternion::new(
                    p.rot[3], p.rot[0], p.rot[1], p.rot[2],
                ));
                rb.set_position(
                    Isometry::from_parts(Translation::from(vector![p.pos[0], p.pos[1], p.pos[2]]), q),
                    false,
                );
            }
        }
        if self.wheel.enabled {
            self.wheel.pos = vector![frame.wheel_pos[0], frame.wheel_pos[1], frame.wheel_pos[2]];
            self.wheel.angle_rad = frame.wheel_angle_rad;
        }
        if self.fem.enabled && frame.fem_node_disp.len() == self.fem.nodes.len() {
            for (n, d) in self.fem.nodes.iter_mut().zip(frame.fem_node_disp.iter()) {
                n.ux = d[0];
                n.uy = d[1];
                n.rz = d[2];
            }
        }
    }

    /// Them 1 lo xo – giam chan (Hooke + Kelvin-Voigt) trong Sandbox
    pub fn add_spring(
        &mut self,
        body_a: RigidBodyHandle,
        body_b: Option<RigidBodyHandle>,
        anchor_world: Vector<Real>,
        rest_length_m: Real,
        stiffness_k: Real,
        damping_c: Real,
        max_tension_n: Real,
    ) {
        self.springs.push(SandboxSpring {
            body_a,
            body_b,
            anchor_world,
            rest_length_m: rest_length_m.max(0.05),
            stiffness_k: stiffness_k.max(1.0),
            damping_c: damping_c.max(0.0),
            max_tension_n: max_tension_n.max(10.0),
            broken: false,
            current_force_n: 0.0,
        });
    }

    /// Tinh & ap luc lo xo – giam chan (Hooke + Kelvin-Voigt) cho moi SandboxSpring, kiem tra dut lo xo!
    fn apply_sandbox_springs(&mut self) {
        for sp in &mut self.springs {
            if sp.broken {
                sp.current_force_n = 0.0;
                continue;
            }
            let Some((pa, va)) = self
                .bodies
                .get(sp.body_a)
                .map(|rb| (*rb.translation(), *rb.linvel()))
            else {
                sp.current_force_n = 0.0;
                continue;
            };
            let (pb, vb) = if let Some(hb) = sp.body_b {
                let Some(rb) = self.bodies.get(hb) else {
                    sp.current_force_n = 0.0;
                    continue;
                };
                (*rb.translation(), *rb.linvel())
            } else {
                (sp.anchor_world, vector![0.0, 0.0, 0.0])
            };

            let d = pb - pa;
            let len = d.norm();
            if len < 1e-5 {
                sp.current_force_n = 0.0;
                continue;
            }
            let dir = d / len;
            let ext = len - sp.rest_length_m;
            let rel_v = (vb - va).dot(&dir);
            let f_mag = sp.stiffness_k * ext + sp.damping_c * rel_v;

            if f_mag.abs() > sp.max_tension_n {
                sp.broken = true;
                sp.current_force_n = 0.0;
                continue;
            }
            sp.current_force_n = f_mag;
            let f_vec = dir * f_mag;
            if let Some(ra) = self.bodies.get_mut(sp.body_a) {
                ra.add_force(f_vec, true);
            }
            if let Some(hb) = sp.body_b {
                if let Some(rb) = self.bodies.get_mut(hb) {
                    rb.add_force(-f_vec, true);
                }
            }
        }
    }

    /// Khoi tao luoi CFD 3D dung vat ly cho ca ngoai troi va khong gian trong phong:
    /// khi Phong dang bat, khoi khi BEN TRONG phong bat dau o trang thai tinh (v=0) voi `indoor_init_temp_c` & `indoor_init_rh_pct`,
    /// con BEN NGOAI phong giu gio, nhiet do & do am ngoai troi!
    pub fn seed_cfd_for_scene(&mut self) {
        self.sync_room_rigid_colliders();
        if self.room.enabled {
            self.env.temperature_c = self.room.outdoor_temp_c;
            let peak_y = self.room.height_y
                + if self.room.has_pitched_roof {
                    self.room.roof_ridge_height_m
                } else {
                    0.0
                };
            self.cfd.fit_to_room(
                self.room.min_x(),
                self.room.max_x(),
                peak_y,
                self.room.min_z(),
                self.room.max_z(),
            );
            let rmin = vector![self.room.min_x(), 0.0, self.room.min_z()];
            let rmax = vector![self.room.max_x(), peak_y, self.room.max_z()];
            self.cfd.seed_room_indoor_outdoor(
                rmin,
                rmax,
                self.room.indoor_init_temp_c,
                self.room.outdoor_temp_c,
                self.room.indoor_init_rh_pct,
                self.room.outdoor_rh_pct,
                &self.env,
                self.time,
            );
            let rho_room = if self.env.air_density <= 1e-6 {
                0.0
            } else {
                crate::physics::solvers::cfd_grid::moist_air_density(
                    self.room.outdoor_temp_c,
                    self.room.outdoor_rh_pct,
                    crate::physics::solvers::cfd_grid::P_ATM_STANDARD_PA,
                )
            };
            self.cfd.clear_obstacles_and_forces();
            self.room.apply_to_cfd(&mut self.cfd, rho_room);
            self.room.compute_metrics(&self.cfd);
        } else {
            self.cfd.seed_from_environment(&self.env, self.time);
        }
    }

    pub fn snapshot_initial_energy(&mut self) {
        self.update_body_energies();
        self.energy = EnergyLedger {
            initial_total_j: self.energy.kinetic_j + self.energy.potential_j,
            kinetic_j: self.energy.kinetic_j,
            potential_j: self.energy.potential_j,
            ..Default::default()
        };
    }

    pub fn update_body_energies(&mut self) {
        let g_mag = (-self.env.effective_gravity().y).max(0.0);
        let mut total_k = 0.0;
        let mut total_u = 0.0;

        for (handle, meta) in self.meta.iter_mut() {
            if meta.is_broken {
                meta.kinetic_energy_j = 0.0;
                meta.potential_energy_j = 0.0;
                continue;
            }
            if let Some(rb) = self.bodies.get(*handle) {
                if !rb.is_enabled() {
                    meta.kinetic_energy_j = 0.0;
                    meta.potential_energy_j = 0.0;
                    continue;
                }
                let m = rb.mass();
                let v2 = rb.linvel().norm_squared();
                let factor = if meta.material.is_hollow {
                    2.0 / 3.0
                } else {
                    2.0 / 5.0
                };
                let inertia = factor * m * meta.radius * meta.radius;
                let w2 = rb.angvel().norm_squared();

                meta.kinetic_energy_j = 0.5 * m * v2 + 0.5 * inertia * w2;
                let h = (rb.translation().y - meta.radius).max(0.0);
                meta.potential_energy_j = m * g_mag * h;
                total_k += meta.kinetic_energy_j;
                total_u += meta.potential_energy_j;
            }
        }

        // Cong them dong nang & the nang cua cac manh vo thuy tinh
        for &sh in &self.shard_handles {
            if let Some(rb) = self.bodies.get(sh) {
                let m = rb.mass();
                total_k += 0.5 * m * rb.linvel().norm_squared();
                total_u += m * g_mag * rb.translation().y.max(0.0);
            }
        }

        // Cong them co nang bong mem XPBD
        if self.soft_body.enabled {
            total_k += self.soft_body.kinetic_energy();
            total_u += self.soft_body.potential_energy(g_mag);
        }

        self.energy.kinetic_j = total_k;
        self.energy.potential_j = total_u;
    }

    pub fn step(&mut self) {
        let dt = self.integration_params.dt;
        let eff_g = self.env.effective_gravity();
        self.step_counter += 1;

        let prev_mech_e = self.energy.mechanical_j();

        for (handle, meta) in self.meta.iter_mut() {
            meta.last_contact_force = 0.0;
            meta.fluid_force = vector![0.0, 0.0, 0.0];
            if let Some(rb) = self.bodies.get(*handle) {
                meta.prev_linvel = *rb.linvel();
            }
        }

        // 1. Khi dong hoc thuc (doc truong gio Navier-Stokes 3D tu luoi CFD thuc te!)
        let aero_work = solvers::aerodynamics::apply_aerodynamics(
            &self.env,
            &self.cfd,
            self.time,
            dt,
            &mut self.bodies,
            &mut self.meta,
        );

        // 1b. Ap dung luc gio tu luoi CFD 3D & day Ac-si-met cho cac khoi Sandbox dong
        for sb in &self.sandbox_bodies {
            if sb.is_static {
                continue;
            }
            let Some(rb) = self.bodies.get_mut(sb.handle) else {
                continue;
            };
            rb.reset_forces(true);
            let pos = *rb.translation();
            let local_rho = self.env.air_density_at(pos.y);
            if local_rho <= 0.0 {
                continue;
            }
            let area = sb.size * sb.size;
            let vol = sb.size * sb.size * sb.size * match sb.shape {
                PrimitiveShape::Sphere => 0.5236,
                PrimitiveShape::TrianglePrism => 0.5,
                PrimitiveShape::Cylinder => 0.7854,
                PrimitiveShape::Cube => 1.0,
            };
            if self.env.enable_buoyancy {
                rb.add_force(-local_rho * vol * eff_g, true);
            }
            if self.env.enable_drag || self.env.enable_wind {
                let lw = self
                    .cfd
                    .sample_velocity_trilinear(pos)
                    .unwrap_or_else(|| self.env.sample_wind_at(pos, self.time));
                let v_rel = if self.env.enable_drag {
                    *rb.linvel() - lw
                } else {
                    -lw
                };
                let sp = v_rel.norm();
                if sp > 1e-4 {
                    let cd = match sb.shape {
                        PrimitiveShape::Sphere => 0.47,
                        PrimitiveShape::Cylinder => 0.82,
                        PrimitiveShape::TrianglePrism => 0.95,
                        PrimitiveShape::Cube => 1.05,
                    };
                    rb.add_force(-0.5 * local_rho * cd * area * sp * v_rel, true);
                }
            }
        }

        // 1c. Dong bo tuong cung Rapier3D cua phong (chi rebuild khi sua tuong/cua) + Luc lo xo giam chan Sandbox!
        self.sync_room_rigid_colliders();
        self.apply_sandbox_springs();

        // 2. Ma sat lan & phan luc tinh khi cham san
        let fric_heat = self.apply_ground_rolling_resistance(dt);

        // 3. Cap nhat he so nay phu thuoc van toc va cham e(vn) (Hunt-Crossley)
        self.update_velocity_dependent_restitution();

        // 4. Tuong tac hai chieu chat long SPH (FSI) voi 2 qua bong & bong mem XPBD
        let prev_fluid_e = self.fluid.fluid_drag_energy_j;
        if self.fluid.enabled {
            let ball_handles: Vec<(RigidBodyHandle, Real)> = self
                .meta
                .iter()
                .filter(|(_, m)| !m.is_broken)
                .map(|(h, m)| (*h, m.radius))
                .collect();
            for (h, r) in ball_handles {
                if let Some(rb) = self.bodies.get_mut(h) {
                    let f_fluid = self.fluid.couple_rigid_body(rb, r, dt, &self.env);
                    if let Some(meta) = self.meta.get_mut(&h) {
                        meta.fluid_force = f_fluid;
                    }
                }
            }
            for sb in &self.sandbox_bodies {
                if !sb.is_static {
                    if let Some(rb) = self.bodies.get_mut(sb.handle) {
                        let _ = self.fluid.couple_rigid_body(rb, sb.size * 0.5, dt, &self.env);
                    }
                }
            }
            self.fluid
                .couple_soft_body(&mut self.soft_body, dt, &self.env);

            // Chay SPH moi 2 buoc vat ly (dt_sph = 0.004s) de luon muot 60+ FPS
            if self.step_counter % 2 == 0 {
                self.fluid.step(dt * 2.0, &self.env);
            }
        }
        // 4b. Thuy dong luc hoc san nuoc nong (khi chon dia hinh San Nuoc toan san)
        let shallow_water_diss = self.apply_shallow_water_hydrodynamics(dt);
        let step_fluid_diss =
            (self.fluid.fluid_drag_energy_j - prev_fluid_e).max(0.0) + shallow_water_diss;

        // 5. Bong mem XPBD, Banh xe Pacejka & Robot Ten lua 6-DOF
        let (soft_aero, soft_fric) = self
            .soft_body
            .step(dt, self.time, &self.env, self.wall_x);
        self.wheel
            .step(dt, self.time, &self.env, &mut self.fluid, self.wall_x);
        self.rocket.step(
            dt,
            self.time,
            &self.env,
            &self.cfd,
            &mut self.bodies,
            &mut self.colliders,
        );
        self.drone.step(
            dt,
            self.time,
            &self.env,
            &self.cfd,
            &mut self.bodies,
            &mut self.colliders,
        );
        self.duck.step(
            dt,
            self.time,
            &self.env,
            &self.cfd,
            &mut self.bodies,
            &mut self.multibody_joints,
        );
        self.room.step_kinematics(dt);
        self.thermo.step(dt, &self.env, &mut self.rocket, &self.bodies);

        // 5b. Giai luoi CFD 3D Navier-Stokes (25 Hz — muot 60+ FPS, khong giat chuot, van chuan on dinh Semi-Lagrangian RK2!)
        let cfd_needed = self.room.enabled
            || self.rocket.enabled
            || self.drone.enabled
            || (self.fem.enabled && self.fem.couple_cfd_wind)
            || !self.sandbox_bodies.is_empty()
            || self.env.wind_velocity.norm_squared() > 0.04;
        if self.cfd.enabled && cfd_needed && self.step_counter % 20 == 0 {
            self.cfd.clear_obstacles_and_forces();

            // Tuong chan be tong
            if let Some(wx) = self.wall_x {
                self.cfd.rasterize_box_obstacle(
                    vector![wx + 0.15, 2.2, 0.0],
                    vector![0.18, 2.2, 2.6],
                    vector![0.0, 0.0, 0.0],
                );
            }
            // Tat ca cac khoi Sandbox 3D (tuong chan gio, thap, chuong ngai vat...)
            for sb in &self.sandbox_bodies {
                if let Some(rb) = self.bodies.get(sb.handle) {
                    let pos = *rb.translation();
                    let vel = *rb.linvel();
                    let h = sb.size * 0.5;
                    self.cfd
                        .rasterize_box_obstacle(pos, vector![h, h, h], vel);
                }
            }
            // 2 qua bong cung
            for (h, meta) in &self.meta {
                if meta.is_broken {
                    continue;
                }
                if let Some(rb) = self.bodies.get(*h) {
                    if rb.is_enabled() {
                        self.cfd.rasterize_sphere_obstacle(
                            *rb.translation(),
                            meta.radius,
                            *rb.linvel(),
                        );
                    }
                }
            }
            // Banh xe Pacejka
            if self.wheel.enabled {
                self.cfd.rasterize_sphere_obstacle(
                    self.wheel.pos,
                    self.wheel.radius,
                    self.wheel.vel,
                );
            }
            // Than Ten lua + bom dong luong luong xa ong duoi & ong ngang vao luoi khi 3D
            if self.rocket.enabled {
                if let Some(rh) = self.rocket.handle {
                    if let Some(rb) = self.bodies.get(rh) {
                        let pos = *rb.translation();
                        let rot = *rb.rotation();
                        let vel = *rb.linvel();
                        self.cfd
                            .rasterize_box_obstacle(pos, self.rocket.half_extents, vel);
                        let local_rho = self.env.air_density_at(pos.y);
                        let down = rot * vector![0.0, -1.0, 0.0];
                        if self.rocket.current_main_thrust_n > 2.0 {
                            self.cfd.inject_momentum_force(
                                pos + down * 0.65,
                                -self.rocket.current_main_vec * 0.65,
                                0.55,
                                local_rho,
                            );
                        }
                        if self.rocket.current_side_thrust_n.abs() > 2.0 {
                            let right = rot * vector![1.0, 0.0, 0.0];
                            let side_off = if self.rocket.current_side_thrust_n > 0.0 {
                                -right * 0.55
                            } else {
                                right * 0.55
                            };
                            self.cfd.inject_momentum_force(
                                pos + side_off,
                                -self.rocket.current_side_vec * 0.65,
                                0.45,
                                local_rho,
                            );
                        }
                    }
                }
            }
            // Than Drone + bom dong luong 4 canh quat (Downwash) truc tiep vao luoi Navier-Stokes!
            if self.drone.enabled {
                if let Some(dh) = self.drone.handle {
                    if let Some(rb) = self.bodies.get(dh) {
                        let pos = *rb.translation();
                        let rot = *rb.rotation();
                        let vel = *rb.linvel();
                        self.cfd.rasterize_box_obstacle(
                            pos,
                            vector![0.24, 0.12, 0.24],
                            vel,
                        );
                        let local_rho = self.env.air_density_at(pos.y);
                        let down = rot * vector![0.0, -1.0, 0.0];
                        for i in 0..4 {
                            if self.drone.motor_thrust_n[i] > 0.3 {
                                self.cfd.inject_momentum_force(
                                    self.drone.motor_world_positions[i] + down * 0.22,
                                    -self.drone.motor_thrust_vecs[i] * 0.85,
                                    0.38,
                                    local_rho,
                                );
                            }
                        }
                    }
                }
            }
            // Than MicroDuck 14 khop + bom dong luong 4 ong ten lua XUONG VUNG KHONG KHI PHIA DUOI loa phuot
            // (cach 0.48m ben duoi ban chan de luong xa khong tu thoi nguoc vao chinh o CFD cua than/dau vit!)
            if self.duck.enabled {
                if let Some(dh) = self.duck.handle {
                    if let Some(rb) = self.bodies.get(dh) {
                        let pos = *rb.translation();
                        let vel = *rb.linvel();
                        self.cfd.rasterize_box_obstacle(
                            pos,
                            self.duck.half_extents_scaled(),
                            vel,
                        );
                        let local_rho = self.env.air_density_at(pos.y);
                        let s = self.duck.cfg.scale.max(0.25);
                        for i in 0..4 {
                            if self.duck.thruster_thrust_n[i] > 0.25 {
                                let ex_dir = self.duck.thruster_world_exhaust_dir[i];
                                let inject_pos =
                                    self.duck.thruster_world_pos[i] + ex_dir * (0.48 * s);
                                if inject_pos.y > 0.05 {
                                    self.cfd.inject_momentum_force(
                                        inject_pos,
                                        -self.duck.thruster_world_force[i] * 0.35,
                                        (0.24 * s).max(0.18),
                                        local_rho,
                                    );
                                }
                            }
                        }
                        // Bom dong luong luong gio xuong (Downwash) cua Chong chong tre vao luoi CFD!
                        if self.duck.cfg.bamboo_enabled && self.duck.bamboo_thrust_n > 0.25 {
                            let dw_pos = self.duck.bamboo_world_pos
                                + self.duck.bamboo_world_downwash_dir * (0.42 * s);
                            if dw_pos.y > 0.05 {
                                self.cfd.inject_momentum_force(
                                    dw_pos,
                                    -self.duck.bamboo_world_force * 0.45,
                                    (0.26 * s).max(0.18),
                                    local_rho,
                                );
                            }
                        }
                    }
                }
            }

            // Phong Kin/Ho + Tuong ve tay + Quat tran & Quat cay bom dong luong khi dong vao luoi CFD 3D!
            if self.room.enabled {
                self.env.temperature_c = self.room.outdoor_temp_c;
                let rho_room = if self.env.air_density <= 1e-6 {
                    0.0
                } else {
                    crate::physics::solvers::cfd_grid::moist_air_density(
                        self.room.outdoor_temp_c,
                        self.room.outdoor_rh_pct,
                        crate::physics::solvers::cfd_grid::P_ATM_STANDARD_PA,
                    )
                };
                self.room.apply_to_cfd(&mut self.cfd, rho_room);
                self.room.apply_wall_thermal_conduction(&mut self.cfd, dt * 20.0);
            }

            self.cfd.step(dt * 20.0, self.time, &self.env);

            if self.room.enabled && self.step_counter % 60 == 0 {
                self.room.compute_metrics(&self.cfd);
            }
            if self.fem.enabled && self.fem.couple_cfd_wind {
                let g_abs = self.env.effective_gravity().y.abs() as f64;
                self.fem
                    .update_coupled_cfd_wind(&self.cfd, &self.env, self.time, g_abs);
            }
        } else if self.fem.enabled && self.fem.couple_cfd_wind && self.step_counter % 20 == 0 {
            let g_abs = self.env.effective_gravity().y.abs() as f64;
            self.fem
                .update_coupled_cfd_wind(&self.cfd, &self.env, self.time, g_abs);
        }

        // Tuong tac nuoc SPH voi Khoi Ten lua & Drone 4 canh
        self.rocket.current_fluid_vec = vector![0.0, 0.0, 0.0];
        if self.fluid.enabled && self.rocket.enabled {
            if let Some(rh) = self.rocket.handle {
                if let Some(rb) = self.bodies.get_mut(rh) {
                    self.rocket.current_fluid_vec =
                        self.fluid.couple_rigid_body(rb, 0.42, dt, &self.env);
                }
            }
        }
        self.drone.current_fluid_vec = vector![0.0, 0.0, 0.0];
        if self.fluid.enabled && self.drone.enabled {
            if let Some(dh) = self.drone.handle {
                if let Some(rb) = self.bodies.get_mut(dh) {
                    self.drone.current_fluid_vec =
                        self.fluid.couple_rigid_body(rb, 0.34, dt, &self.env);
                }
            }
        }
        self.duck.current_fluid_vec = vector![0.0, 0.0, 0.0];
        if self.fluid.enabled && self.duck.enabled {
            if let Some(dh) = self.duck.handle {
                if let Some(rb) = self.bodies.get_mut(dh) {
                    let r_eff = (0.13 * self.duck.cfg.scale).max(0.08);
                    self.duck.current_fluid_vec =
                        self.fluid.couple_rigid_body(rb, r_eff, dt, &self.env);
                }
            }
        }

        // 6. Vat ran (Rapier3D) — chi chay khi thuc su co vat the dong dang bat de giam lag toi da cho Phong CFD & FEM!
        let has_dynamic_rigid = self
            .bodies
            .iter()
            .any(|(_, rb)| rb.is_dynamic() && rb.is_enabled());
        if has_dynamic_rigid {
            self.pipeline.step(
                &eff_g,
                &self.integration_params,
                &mut self.island_manager,
                &mut self.broad_phase,
                &mut self.narrow_phase,
                &mut self.bodies,
                &mut self.colliders,
                &mut self.impulse_joints,
                &mut self.multibody_joints,
                &mut self.ccd_solver,
                None,
                &(),
                &self.event_handler,
            );
        }

        self.time += dt;

        for (handle, meta) in self.meta.iter_mut() {
            if let Some(rb) = self.bodies.get(*handle) {
                if rb.is_enabled() && !meta.is_broken {
                    meta.acceleration = (*rb.linvel() - meta.prev_linvel) / dt;
                } else {
                    meta.acceleration = vector![0.0, 0.0, 0.0];
                }
            }
        }

        // 7. Co hoc tiep xuc Hertz + Tich luy ton thuong Weibull + Sinh manh vo
        let prev_pending = self.pending_shards.len();
        let frac_e = solvers::fracture::check_fractures(
            self.time,
            dt,
            &self.env,
            &self.contact_force_recv,
            &mut self.colliders,
            &mut self.bodies,
            &mut self.meta,
            &mut self.pending_shards,
            &mut self.impacts,
        );
        if self.pending_shards.len() > prev_pending {
            for s in &self.pending_shards[prev_pending..] {
                self.shard_handles.push(s.handle);
            }
            self.shard_count += self.pending_shards.len() - prev_pending;
        }

        // Giu dinh phan luc N va ma sat Fms trong suot frame hien thi (tranh substep sau xoa mat)
        for meta in self.meta.values_mut() {
            if meta.normal_force.norm() > meta.display_normal_force.norm() {
                meta.display_normal_force = meta.normal_force;
            }
            if meta.friction_force.norm() > meta.display_friction_force.norm() {
                meta.display_friction_force = meta.friction_force;
            }
        }

        // 8. Cap nhat Bang can bang bao toan nang luong he kin
        self.update_body_energies();
        let new_mech_e = self.energy.mechanical_j();
        let step_aero = aero_work + soft_aero;
        let step_fric = fric_heat + soft_fric;
        self.energy.aero_work_j += step_aero;
        self.energy.friction_heat_j += step_fric;
        self.energy.fracture_surface_j += frac_e;
        self.energy.fluid_dissipation_j += step_fluid_diss;

        // Phan nang luong co hoc mat di do va cham khong dan hoi -> nhiet va cham Q_impact
        let mech_drop = prev_mech_e - new_mech_e - step_aero - step_fric - frac_e - step_fluid_diss;
        if mech_drop > 0.05 {
            self.energy.impact_heat_j += mech_drop;
        }
    }
}
