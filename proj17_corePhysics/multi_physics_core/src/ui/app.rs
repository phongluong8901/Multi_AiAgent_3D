use eframe::egui;
use rapier3d::prelude::*;

use crate::physics::environment::Environment;
use crate::physics::material::MaterialSpec;
use crate::physics::world::PhysicsCore;
use crate::ui::{controls, viewport};

pub struct PhysicsApp {
    pub world: PhysicsCore,
    pub rubber_handle: RigidBodyHandle,
    pub glass_handle: RigidBodyHandle,
    pub rubber_trail: Vec<egui::Pos2>,
    pub glass_trail: Vec<egui::Pos2>,

    pub is_running: bool,
    pub is_vacuum: bool,
    pub gravity_y: f32,
    pub air_density: f32,
    pub wind_x: f32,
    pub start_height: f32,
    pub throw_x: f32,
    pub throw_y: f32,

    pub glass_restitution: f32,
    pub glass_friction: f32,
    pub glass_fracture_force: f32,
}

impl PhysicsApp {
    pub fn new() -> Self {
        let mut app = Self {
            world: PhysicsCore::new(Environment::earth_with_wind(-5.0, 0.0), 0.002),
            rubber_handle: RigidBodyHandle::invalid(),
            glass_handle: RigidBodyHandle::invalid(),
            rubber_trail: Vec::new(),
            glass_trail: Vec::new(),
            is_running: false,
            is_vacuum: false,
            gravity_y: -9.81,
            air_density: 1.225,
            wind_x: -5.0,
            start_height: 5.0,
            throw_x: 4.0,
            throw_y: 1.5,
            glass_restitution: 0.55,
            glass_friction: 0.2,
            glass_fracture_force: 150.0,
        };
        app.reset_simulation();
        app
    }

    pub fn reset_simulation(&mut self) {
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
                vector![self.wind_x, 0.0, 0.0]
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
            vector![0.0, self.start_height, 0.0],
            0.15,
            MaterialSpec::rubber(),
        );

        self.glass_handle = self.world.add_ball(
            "Thuy tinh",
            vector![0.0, self.start_height, 1.0],
            0.15,
            glass_mat,
        );

        self.world
            .throw_body(self.rubber_handle, vector![self.throw_x, self.throw_y, 0.0]);
        self.world
            .throw_body(self.glass_handle, vector![self.throw_x, self.throw_y, 0.0]);

        self.rubber_trail.clear();
        self.glass_trail.clear();
    }
}

impl eframe::App for PhysicsApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        if self.is_running {
            for _ in 0..8 {
                self.world.step();
            }

            let p1 = self.world.bodies[self.rubber_handle].translation();
            let p2 = self.world.bodies[self.glass_handle].translation();
            self.rubber_trail.push(egui::pos2(p1.x, p1.y));
            self.glass_trail.push(egui::pos2(p2.x, p2.y));

            ctx.request_repaint();
        }

        controls::show_controls(ctx, self);
        viewport::show_viewport(ctx, self);
    }
}
