use std::collections::HashMap;
use crossbeam::channel::Receiver;
use rapier3d::prelude::*;

use crate::physics::environment::Environment;
use crate::physics::material::MaterialSpec;
use crate::physics::solvers;

pub struct BodyMeta {
    pub name: String,
    pub radius: Real,
    pub material: MaterialSpec,
    pub is_broken: bool,
    pub max_impact_force: Real,
}

pub struct PhysicsCore {
    pub env: Environment,
    pipeline: PhysicsPipeline,
    integration_params: IntegrationParameters,
    island_manager: IslandManager,
    broad_phase: DefaultBroadPhase,
    narrow_phase: NarrowPhase,
    pub bodies: RigidBodySet,
    pub colliders: ColliderSet,
    impulse_joints: ImpulseJointSet,
    multibody_joints: MultibodyJointSet,
    ccd_solver: CCDSolver,
    event_handler: ChannelEventCollector,
    contact_force_recv: Receiver<ContactForceEvent>,
    pub meta: HashMap<RigidBodyHandle, BodyMeta>,
    pub time: Real,
}

impl PhysicsCore {
    pub fn new(env: Environment, dt: Real) -> Self {
        let mut integration_params = IntegrationParameters::default();
        integration_params.dt = dt;

        let (collision_send, _collision_recv) = crossbeam::channel::unbounded();
        let (contact_force_send, contact_force_recv) = crossbeam::channel::unbounded();
        let event_handler = ChannelEventCollector::new(collision_send, contact_force_send);

        Self {
            env,
            pipeline: PhysicsPipeline::new(),
            integration_params,
            island_manager: IslandManager::new(),
            broad_phase: DefaultBroadPhase::new(),
            narrow_phase: NarrowPhase::new(),
            bodies: RigidBodySet::new(),
            colliders: ColliderSet::new(),
            impulse_joints: ImpulseJointSet::new(),
            multibody_joints: MultibodyJointSet::new(),
            ccd_solver: CCDSolver::new(),
            event_handler,
            contact_force_recv,
            meta: HashMap::new(),
            time: 0.0,
        }
    }

    pub fn add_ground(&mut self, friction: Real, restitution: Real) {
        let ground = ColliderBuilder::cuboid(100.0, 0.1, 100.0)
            .translation(vector![0.0, -0.1, 0.0])
            .friction(friction)
            .restitution(restitution)
            .build();
        self.colliders.insert(ground);
    }

    pub fn add_ball(
        &mut self,
        name: &str,
        pos: Vector<Real>,
        radius: Real,
        material: MaterialSpec,
    ) -> RigidBodyHandle {
        let rb = RigidBodyBuilder::dynamic()
            .translation(pos)
            .ccd_enabled(true)
            .build();
        let rb_handle = self.bodies.insert(rb);

        let collider = ColliderBuilder::ball(radius)
            .density(material.density)
            .restitution(material.restitution)
            .friction(material.friction)
            .active_events(ActiveEvents::CONTACT_FORCE_EVENTS)
            .contact_force_event_threshold(10.0)
            .build();

        self.colliders
            .insert_with_parent(collider, rb_handle, &mut self.bodies);

        self.meta.insert(
            rb_handle,
            BodyMeta {
                name: name.to_string(),
                radius,
                material,
                is_broken: false,
                max_impact_force: 0.0,
            },
        );

        rb_handle
    }

    pub fn throw_body(&mut self, handle: RigidBodyHandle, impulse: Vector<Real>) {
        if let Some(rb) = self.bodies.get_mut(handle) {
            rb.apply_impulse(impulse, true);
        }
    }

    pub fn step(&mut self) {
        // 1. Khí động học (Gió & Lực cản)
        solvers::aerodynamics::apply_drag(&self.env, &mut self.bodies, &self.meta);

        // 2. Vật rắn (Rapier3D)
        self.pipeline.step(
            &self.env.gravity,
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

        self.time += self.integration_params.dt;

        // 3. Kiểm tra phá hủy / nứt vỡ
        solvers::fracture::check_fractures(
            self.time,
            &self.contact_force_recv,
            &self.colliders,
            &mut self.bodies,
            &mut self.meta,
        );
    }
}