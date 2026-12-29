use rapier3d::prelude::*;
use std::collections::HashMap;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::world::BodyMeta;

/// Tính lực cản không khí & gió, sau đó bơm lực vào từng vật thể
pub fn apply_drag(
    env: &Environment,
    bodies: &mut RigidBodySet,
    meta_map: &HashMap<RigidBodyHandle, BodyMeta>,
) {
    if env.air_density <= 0.0 {
        return;
    }

    for (handle, meta) in meta_map {
        if meta.is_broken {
            continue;
        }
        if let Some(rb) = bodies.get_mut(*handle) {
            let v_rel = rb.linvel() - env.wind_velocity;
            let speed = v_rel.norm();
            if speed > 0.0001 {
                let area = PI * meta.radius * meta.radius;
                let f_drag =
                    -0.5 * env.air_density * meta.material.drag_coeff * area * speed * v_rel;
                rb.reset_forces(true);
                rb.add_force(f_drag, true);
            }
        }
    }
}
