use crossbeam::channel::Receiver;
use rapier3d::prelude::*;
use std::collections::HashMap;
use std::f32::consts::{PI, TAU};

use crate::physics::environment::Environment;
use crate::physics::solvers::contact_hertz::compute_hertz_impact;
use crate::physics::world::{BodyMeta, ImpactRecord, ShardSpawn};

const MAX_IMPACT_RECORDS: usize = 30;
const IMPACT_MERGE_WINDOW: Real = 0.05;

struct PendingFracture {
    origin: Vector<Real>,
    post_vel: Vector<Real>,
    normal_impact_speed: Real,
    total_mass: Real,
    radius: Real,
    friction: Real,
    restitution: Real,
}

/// Phan tich va cham Hertz + Tich luy ton thuong moi (Damage Accumulation + Weibull):
/// - Tra ve nang luong be mat nut vo Griffith (J) tieu ton trong buoc dt
pub fn check_fractures(
    current_time: Real,
    dt: Real,
    env: &Environment,
    contact_force_recv: &Receiver<ContactForceEvent>,
    colliders: &mut ColliderSet,
    bodies: &mut RigidBodySet,
    meta_map: &mut HashMap<RigidBodyHandle, BodyMeta>,
    pending_shards: &mut Vec<ShardSpawn>,
    impacts: &mut Vec<ImpactRecord>,
) -> Real {
    let mut newly_broken: Vec<PendingFracture> = Vec::new();
    let mut fracture_energy_j: Real = 0.0;

    while let Ok(event) = contact_force_recv.try_recv() {
        let impulse_mag = event.total_force_magnitude * dt;
        let col_pairs = [
            (event.collider1, event.collider2),
            (event.collider2, event.collider1),
        ];

        for (col_handle, other_handle) in col_pairs {
            let Some(parent_handle) = colliders.get(col_handle).and_then(|c| c.parent()) else {
                continue;
            };
            let Some(meta) = meta_map.get_mut(&parent_handle) else {
                continue;
            };

            let (pos, post_vel, angvel, body_mass) = match bodies.get(parent_handle) {
                Some(rb) => (*rb.translation(), *rb.linvel(), *rb.angvel(), rb.mass()),
                None => continue,
            };

            let other_is_static = colliders
                .get(other_handle)
                .and_then(|c| c.parent())
                .is_none();

            // Xac dinh chinh xac phap tuyen be mat huong TU mat tiep xuc VAO tam bong
            let mut surface_normal = event
                .total_force
                .try_normalize(1e-5)
                .unwrap_or(vector![0.0, 1.0, 0.0]);
            if other_is_static {
                if pos.y <= meta.radius + 0.06 {
                    // Va cham mat san y = 0 -> phan luc thang dung huong len +Y
                    surface_normal = vector![0.0, 1.0, 0.0];
                } else if surface_normal.dot(&meta.prev_linvel) > 0.0 {
                    // Dam bao phap tuyen luon nguoc chieu lao toi cua bong (day bong bat ra)
                    surface_normal = -surface_normal;
                }
            } else if surface_normal.dot(&meta.prev_linvel) > 0.0 {
                surface_normal = -surface_normal;
            }

            // Van toc phap tuyen truoc va cham (huong vao be mat)
            let v_normal = (-meta.prev_linvel.dot(&surface_normal)).max(0.0);

            // Phan luc phap tuyen tuc thoi tac dung len bong (luon theo chieu +surface_normal)
            let normal_react_mag = event.total_force.dot(&surface_normal).abs();
            if normal_react_mag > meta.normal_force.norm() {
                meta.normal_force = surface_normal * normal_react_mag;
            }

            // Tinh van toc truot tai CHINH DIEM TIEP XUC (tinh ca xoay: v_patch = v + omega x (-R*n))
            let r_contact = -surface_normal * meta.radius;
            let v_patch = meta.prev_linvel + angvel.cross(&r_contact);
            let v_tang = v_patch - surface_normal * v_patch.dot(&surface_normal);
            let v_tang_mag = v_tang.norm();
            let friction_dir = if v_tang_mag > 1e-4 {
                -(v_tang / v_tang_mag)
            } else {
                vector![0.0, 0.0, 0.0]
            };

            // Thanh phan ma sat tiep tuyen tu Rapier
            let f_tang = event.total_force - surface_normal * event.total_force.dot(&surface_normal);
            let tang_mag = f_tang.norm();
            if env.enable_friction && tang_mag > meta.friction_force.norm() && v_tang_mag > 1e-4 {
                meta.friction_force = friction_dir * tang_mag;
            }

            let hertz = compute_hertz_impact(
                body_mass,
                meta.radius,
                meta.material.youngs_modulus,
                meta.material.poisson_ratio,
                env.ground_youngs_modulus,
                env.ground_poisson_ratio,
                v_normal,
            );

            let hertz_friction_n = if env.enable_friction && v_tang_mag > 0.04 {
                let mu = meta.material.friction;
                (mu * hertz.peak_force_n).min(tang_mag.max(mu * hertz.peak_force_n * 0.35))
            } else {
                0.0
            };

            meta.last_contact_force = hertz.peak_force_n;
            if hertz.peak_force_n > meta.max_impact_force {
                meta.max_impact_force = hertz.peak_force_n;
            }
            if impulse_mag > meta.max_impact_impulse {
                meta.max_impact_impulse = impulse_mag;
            }
            if hertz.max_tensile_stress_pa > meta.max_tensile_stress_pa {
                meta.max_tensile_stress_pa = hertz.max_tensile_stress_pa;
            }

            // Tich luy ton thuong moi & thong ke Weibull (chi cong 1 lan moi cu nay >= 50ms)
            let is_new_bounce = (current_time - meta.last_damage_time) >= IMPACT_MERGE_WINDOW;
            let uts_eff = (meta.material.tensile_strength * (1.0 - meta.damage)).max(1.0e6);
            let stress_ratio = (hertz.max_tensile_stress_pa / uts_eff).max(0.0);
            let weibull_prob = 1.0 - (-(stress_ratio.powf(meta.material.weibull_modulus))).exp();
            meta.weibull_fail_prob = meta.weibull_fail_prob.max(weibull_prob);

            if !meta.is_broken && v_normal > 0.25 && is_new_bounce && stress_ratio > 0.35 {
                meta.last_damage_time = current_time;
                // Phat trien vi nut duoi nguong (Miner / Paris fatigue)
                let delta_d =
                    0.45 * stress_ratio.powf((meta.material.weibull_modulus * 0.5).max(1.5));
                meta.damage = (meta.damage + delta_d).min(1.0);
            }

            // Vo khi ung suat vuot UTS hieu dung (da giam do ton thuong D) hoac D >= 1.0
            let uts_eff_after = (meta.material.tensile_strength * (1.0 - meta.damage)).max(1.0e6);
            let mut caused_fracture = false;
            if !meta.is_broken
                && v_normal > 0.25
                && (hertz.max_tensile_stress_pa >= uts_eff_after || meta.damage >= 1.0)
            {
                meta.is_broken = true;
                meta.damage = 1.0;
                caused_fracture = true;

                // Nang luong be mat nut vo Griffith: E_s = 2 * gamma_s * A_crack
                let crack_area = 4.0 * PI * meta.radius * meta.radius * 2.5;
                let e_griffith = 2.0 * meta.material.fracture_surface_energy * crack_area;
                fracture_energy_j += e_griffith;

                println!(
                    "[t = {:.3}s] >>> {} DA VO! (s={:.1} MPa >= UTS_eff={:.1} MPa | D=100% | F={:.1} kN)",
                    current_time,
                    meta.name,
                    hertz.max_tensile_stress_pa * 1e-6,
                    uts_eff * 1e-6,
                    hertz.peak_force_n * 1e-3,
                );

                if let Some(rb) = bodies.get_mut(parent_handle) {
                    rb.set_enabled(false);
                }

                newly_broken.push(PendingFracture {
                    origin: pos,
                    post_vel,
                    normal_impact_speed: v_normal,
                    total_mass: body_mass,
                    radius: meta.radius,
                    friction: meta.material.friction,
                    restitution: meta.effective_restitution,
                });
            }

            if (impulse_mag > 0.25 && v_normal > 0.2) || caused_fracture {
                let mut contact_point = pos - surface_normal * meta.radius;
                if surface_normal.y > 0.9 {
                    contact_point.y = contact_point.y.max(0.0);
                }
                let should_merge = impacts.last().map_or(false, |last| {
                    last.body_name == meta.name
                        && (current_time - last.time).abs() < IMPACT_MERGE_WINDOW
                });

                if should_merge {
                    if let Some(last) = impacts.last_mut() {
                        if hertz.peak_force_n > last.hertz_force_n {
                            last.hertz_force_n = hertz.peak_force_n;
                            last.friction_force_n = hertz_friction_n;
                            last.friction_dir = friction_dir;
                            last.wind_drag_force = meta.drag_force;
                            last.gravity_force = meta.gravity_force;
                            last.incoming_vel = meta.prev_linvel;
                            last.surface_normal = surface_normal;
                            last.ball_center = pos;
                            last.contact_duration_s = hertz.contact_duration_s;
                            last.tensile_stress_pa = hertz.max_tensile_stress_pa;
                            last.damage_after = meta.damage;
                            last.effective_e = meta.effective_restitution;
                            last.point = contact_point;
                        }
                        if impulse_mag > last.impulse {
                            last.impulse = impulse_mag;
                        }
                        if caused_fracture {
                            last.caused_fracture = true;
                        }
                    }
                } else {
                    if impacts.len() >= MAX_IMPACT_RECORDS {
                        impacts.remove(0);
                    }
                    impacts.push(ImpactRecord {
                        time: current_time,
                        body_name: meta.name.clone(),
                        is_glass: meta.is_glass,
                        point: contact_point,
                        ball_center: pos,
                        surface_normal,
                        gravity_force: meta.gravity_force,
                        incoming_vel: meta.prev_linvel,
                        hertz_force_n: hertz.peak_force_n,
                        friction_force_n: hertz_friction_n,
                        friction_dir,
                        wind_drag_force: meta.drag_force,
                        contact_duration_s: hertz.contact_duration_s,
                        tensile_stress_pa: hertz.max_tensile_stress_pa,
                        damage_after: meta.damage,
                        effective_e: meta.effective_restitution,
                        impulse: impulse_mag,
                        impact_speed: v_normal,
                        caused_fracture,
                    });
                }
            }
        }
    }

    // Sinh 10 manh vo bao toan tong khoi luong & dong luong ngang
    for frac in newly_broken {
        let shard_count = 10usize;
        let shard_mass = (frac.total_mass / shard_count as Real).max(0.01);
        let e = frac.restitution.clamp(0.0, 0.95);
        let energy_burst_speed = frac.normal_impact_speed * (0.15 * (1.0 - e * e)).sqrt();
        let radial_speed = energy_burst_speed.clamp(0.4, 4.5);

        for i in 0..shard_count {
            let angle = (i as Real / shard_count as Real) * TAU + 0.3;
            let hx = frac.radius * 0.30;
            let hy = frac.radius * 0.20;
            let hz = frac.radius * 0.26;
            let box_volume = 8.0 * hx * hy * hz;
            let shard_density = (shard_mass / box_volume.max(1e-6)).max(10.0);

            let radial_dir = vector![angle.cos(), 0.0, angle.sin()];
            let up_factor: Real = if i % 2 == 0 { 0.65 } else { 0.35 };

            let mut spawn_pos = frac.origin + radial_dir * (frac.radius * 0.45);
            spawn_pos.y = (frac.origin.y + (up_factor - 0.3) * frac.radius).max(hy + 0.015);

            let shard_vel = vector![
                frac.post_vel.x + radial_dir.x * radial_speed,
                (frac.post_vel.y.abs() * 0.35 + radial_speed * up_factor).max(0.2),
                frac.post_vel.z + radial_dir.z * radial_speed
            ];
            let shard_angvel = vector![
                angle.sin() * 6.0,
                if i % 2 == 0 { 5.0 } else { -5.0 },
                angle.cos() * 6.0
            ];

            let rb = RigidBodyBuilder::dynamic()
                .translation(spawn_pos)
                .linvel(shard_vel)
                .angvel(shard_angvel)
                .linear_damping(0.0)
                .angular_damping(0.25)
                .ccd_enabled(true)
                .build();
            let shard_handle = bodies.insert(rb);

            let collider = ColliderBuilder::cuboid(hx, hy, hz)
                .density(shard_density)
                .restitution(frac.restitution * 0.4)
                .restitution_combine_rule(CoefficientCombineRule::Multiply)
                .friction(if env.enable_friction {
                    frac.friction.max(0.4)
                } else {
                    0.0
                })
                .build();
            colliders.insert_with_parent(collider, shard_handle, bodies);

            pending_shards.push(ShardSpawn {
                handle: shard_handle,
                half_extents: vector![hx, hy, hz],
            });
        }
    }

    fracture_energy_j
}
