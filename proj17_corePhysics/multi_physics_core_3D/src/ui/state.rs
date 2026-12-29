use bevy::prelude::*;
use rapier3d::prelude::*;

use crate::physics::environment::Environment;
use crate::physics::material::MaterialSpec;
use crate::physics::world::PhysicsCore;

/// Component gắn lên Mesh 3D của Bevy để biết nó tương ứng với vật thể nào trong Rapier
#[derive(Component)]
pub struct PhysicsBodyLink {
    pub handle: RigidBodyHandle,
    pub is_glass: bool,
}

/// Lưu toàn bộ trạng thái mô phỏng (dùng NonSend trong Bevy để tránh lỗi Sync của Rapier)
pub struct SimState {
    pub world: PhysicsCore,
    pub rubber_handle: RigidBodyHandle,
    pub glass_handle: RigidBodyHandle,

    pub is_running: bool,
    pub is_vacuum: bool,
    pub gravity_y: f32,
    pub air_density: f32,
    pub wind_x: f32,
    pub wind_z: f32,
    pub start_height: f32,
    pub throw_x: f32,
    pub throw_y: f32,

    pub glass_restitution: f32,
    pub glass_friction: f32,
    pub glass_fracture_force: f32,
}

impl SimState {
    pub fn new() -> Self {
        let mut state = Self {
            world: PhysicsCore::new(Environment::earth_with_wind(-5.0, 0.0), 0.002),
            rubber_handle: RigidBodyHandle::invalid(),
            glass_handle: RigidBodyHandle::invalid(),
            is_running: false,
            is_vacuum: false,
            gravity_y: -9.81,
            air_density: 1.225,
            wind_x: -5.0,
            wind_z: 0.0,
            start_height: 5.0,
            throw_x: 4.0,
            throw_y: 1.5,
            glass_restitution: 0.55,
            glass_friction: 0.2,
            glass_fracture_force: 150.0,
        };
        state.reset();
        state
    }

    pub fn reset(&mut self) {
        let env = Environment {
            gravity: vector![0.0, self.gravity_y, 0.0],
            air_density: if self.is_vacuum {
                0.0
            } else {
                self.air_density
            },
            wind_velocity: if self.is_vacuum {
                vector![0.0, 0.0, 0.0]
            } else {
                vector![self.wind_x, 0.0, self.wind_z]
            },
        };

        self.world = PhysicsCore::new(env, 0.002);
        self.world.add_ground(0.6, 0.5);

        let mut glass_mat = MaterialSpec::glass();
        glass_mat.restitution = self.glass_restitution;
        glass_mat.friction = self.glass_friction;
        glass_mat.fracture_force = self.glass_fracture_force;

        self.rubber_handle = self.world.add_ball(
            "Cao su",
            vector![0.0, self.start_height, -0.6],
            0.2,
            MaterialSpec::rubber(),
        );

        self.glass_handle = self.world.add_ball(
            "Thuy tinh",
            vector![0.0, self.start_height, 0.6],
            0.2,
            glass_mat,
        );

        self.world
            .throw_body(self.rubber_handle, vector![self.throw_x, self.throw_y, 0.0]);
        self.world
            .throw_body(self.glass_handle, vector![self.throw_x, self.throw_y, 0.0]);
    }
}
