use crossbeam::channel::Receiver;
use rapier3d::prelude::*;
use std::collections::HashMap;

use crate::physics::world::BodyMeta;

/// Đọc sự kiện lực va chạm từ Rapier để kiểm tra ngưỡng vỡ
pub fn check_fractures(
    current_time: Real,
    contact_force_recv: &Receiver<ContactForceEvent>,
    colliders: &ColliderSet,
    bodies: &mut RigidBodySet,
    meta_map: &mut HashMap<RigidBodyHandle, BodyMeta>,
) {
    while let Ok(event) = contact_force_recv.try_recv() {
        let force_mag = event.total_force_magnitude;

        for col_handle in [event.collider1, event.collider2] {
            if let Some(col) = colliders.get(col_handle) {
                if let Some(rb_handle) = col.parent() {
                    if let Some(meta) = meta_map.get_mut(&rb_handle) {
                        if force_mag > meta.max_impact_force {
                            meta.max_impact_force = force_mag;
                        }

                        if !meta.is_broken && force_mag > meta.material.fracture_force {
                            meta.is_broken = true;
                            println!(
                                "[t = {:.3}s] >>> {} DA VO! ({:.1} N > {:.1} N)",
                                current_time, meta.name, force_mag, meta.material.fracture_force
                            );
                            if let Some(rb) = bodies.get_mut(rb_handle) {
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
