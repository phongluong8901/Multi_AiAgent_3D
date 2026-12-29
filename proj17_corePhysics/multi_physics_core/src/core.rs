use crossbeam::channel::Receiver;
use rapier3d::prelude::*;
use std::collections::HashMap;
use std::f32::consts::PI;

use crate::environment::Environment;
use crate::material::MaterialSpec;

/// Thông tin mở rộng mà Rapier không tự quản lý (vật liệu, bán kính để tính gió, trạng thái vỡ)
pub struct BodyMeta {
    pub name: String,
    pub radius: Real,
    pub material: MaterialSpec,
    pub is_broken: bool,
    pub max_impact_force: Real,
}

pub struct PhysicsCore {
    pub env: Environment,

    // Các thành phần nội bộ của Rapier3D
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

    // Kênh nhận sự kiện lực va chạm từ Rapier
    event_handler: ChannelEventCollector,
    contact_force_recv: Receiver<ContactForceEvent>,

    // Bảng lưu thông tin mở rộng theo từng vật thể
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

    /// Tạo mặt đất cố định tại y = 0
    pub fn add_ground(&mut self, friction: Real, restitution: Real) {
        let ground = ColliderBuilder::cuboid(100.0, 0.1, 100.0)
            .translation(vector![0.0, -0.1, 0.0])
            .friction(friction)
            .restitution(restitution)
            .build();
        self.colliders.insert(ground);
    }

    /// Tạo một quả bóng động có đầy đủ thông số vật liệu
    pub fn add_ball(
        &mut self,
        name: &str,
        pos: Vector<Real>,
        radius: Real,
        material: MaterialSpec,
    ) -> RigidBodyHandle {
        let rb = RigidBodyBuilder::dynamic()
            .translation(pos)
            .ccd_enabled(true) // Chống xuyên vật thể khi bay nhanh
            .build();
        let rb_handle = self.bodies.insert(rb);

        let collider = ColliderBuilder::ball(radius)
            .density(material.density)
            .restitution(material.restitution)
            .friction(material.friction)
            // Bật sự kiện đo lực va chạm để kiểm tra vỡ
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
            },
        );

        rb_handle
    }

    /// Ném vật thể bằng một xung lực (Impulse = N.s)
    pub fn throw_body(&mut self, handle: RigidBodyHandle, impulse: Vector<Real>) {
        if let Some(rb) = self.bodies.get_mut(handle) {
            rb.apply_impulse(impulse, true);
        }
    }

    /// Chạy 1 bước mô phỏng
    pub fn step(&mut self) {
        // 1. MODULE KHÍ ĐỘNG HỌC: Tính lực cản không khí & gió, bơm vào Rapier
        if self.env.air_density > 0.0 {
            for (handle, meta) in &self.meta {
                if meta.is_broken {
                    continue;
                }
                if let Some(rb) = self.bodies.get_mut(*handle) {
                    let v_rel = rb.linvel() - self.env.wind_velocity;
                    let speed = v_rel.norm();
                    if speed > 0.0001 {
                        let area = PI * meta.radius * meta.radius;
                        let f_drag = -0.5
                            * self.env.air_density
                            * meta.material.drag_coeff
                            * area
                            * speed
                            * v_rel;
                        // Bơm lực cản vào vật thể trong bước hiện tại
                        rb.reset_forces(true);
                        rb.add_force(f_drag, true);
                    }
                }
            }
        }

        // 2. MODULE VẬT RẮN: Cho Rapier3D giải va chạm, trọng lực, ma sát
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

        // 3. MODULE PHÁ HỦY: Đọc lực va chạm từ Rapier để kiểm tra vỡ
        while let Ok(event) = self.contact_force_recv.try_recv() {
            let force_mag = event.total_force_magnitude;

            // Tìm vật thể liên quan đến 2 collider va chạm
            for col_handle in [event.collider1, event.collider2] {
                if let Some(col) = self.colliders.get(col_handle) {
                    if let Some(rb_handle) = col.parent() {
                        if let Some(meta) = self.meta.get_mut(&rb_handle) {
                            if !meta.is_broken && force_mag > meta.material.fracture_force {
                                meta.is_broken = true;
                                println!(
                                    "\n[t = {:.3}s] >>> {} ĐÃ VỠ! ({}) <<<\n   -> Lực va chạm: {:.1} N (Vượt ngưỡng {:.1} N)\n",
                                    self.time, meta.name, meta.material.name, force_mag, meta.material.fracture_force
                                );
                                // Sau này bạn có thể thay vật thể này bằng 5-10 mảnh vỡ con ở đây
                                if let Some(rb) = self.bodies.get_mut(rb_handle) {
                                    rb.set_linvel(vector![0.0, 0.0, 0.0], true);
                                    rb.set_angvel(vector![0.0, 0.0, 0.0], true);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
