use crate::ui::camera::OrbitCamera;
use crate::ui::state::{PhysicsBodyLink, SimState};
use bevy::prelude::*;

#[derive(Resource)]
pub struct BallMaterials {
    pub rubber: Handle<StandardMaterial>,
    pub glass_ok: Handle<StandardMaterial>,
    pub glass_broken: Handle<StandardMaterial>,
}

/// Dựng cảnh 3D ban đầu: mặt đất, ánh sáng, camera, 2 quả bóng
pub fn setup_scene(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    sim: NonSend<SimState>,
) {
    // Mặt đất
    commands.spawn(PbrBundle {
        mesh: meshes.add(Plane3d::default().mesh().size(60.0, 60.0)),
        material: materials.add(Color::srgb(0.16, 0.18, 0.21)),
        ..default()
    });

    // Ánh sáng mặt trời có đổ bóng
    commands.spawn(DirectionalLightBundle {
        directional_light: DirectionalLight {
            illuminance: 12_000.0,
            shadows_enabled: true,
            ..default()
        },
        transform: Transform::from_xyz(8.0, 14.0, 8.0).looking_at(Vec3::ZERO, Vec3::Y),
        ..default()
    });

    // Camera 3D
    commands.spawn((
        Camera3dBundle {
            transform: Transform::from_xyz(3.0, 5.0, 12.0)
                .looking_at(Vec3::new(3.0, 1.5, 0.0), Vec3::Y),
            ..default()
        },
        OrbitCamera {
            focus: Vec3::new(3.0, 1.5, 0.0),
            distance: 13.0,
            yaw: 0.0,
            pitch: 0.25,
        },
    ));

    // Vật liệu cho bóng
    let rubber_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.25, 0.80, 0.45),
        perceptual_roughness: 0.7,
        ..default()
    });
    let glass_ok_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.35, 0.75, 1.0),
        perceptual_roughness: 0.15,
        metallic: 0.1,
        ..default()
    });
    let glass_broken_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.25, 0.25),
        perceptual_roughness: 0.9,
        ..default()
    });

    let sphere_mesh = meshes.add(Sphere::new(0.2));

    // Bóng cao su
    commands.spawn((
        PbrBundle {
            mesh: sphere_mesh.clone(),
            material: rubber_mat.clone(),
            transform: Transform::from_xyz(0.0, sim.start_height, -0.6),
            ..default()
        },
        PhysicsBodyLink {
            handle: sim.rubber_handle,
            is_glass: false,
        },
    ));

    // Bóng thủy tinh
    commands.spawn((
        PbrBundle {
            mesh: sphere_mesh,
            material: glass_ok_mat.clone(),
            transform: Transform::from_xyz(0.0, sim.start_height, 0.6),
            ..default()
        },
        PhysicsBodyLink {
            handle: sim.glass_handle,
            is_glass: true,
        },
    ));

    commands.insert_resource(BallMaterials {
        rubber: rubber_mat,
        glass_ok: glass_ok_mat,
        glass_broken: glass_broken_mat,
    });
}

/// Chạy bước vật lý và đồng bộ vị trí + góc xoay từ Rapier3D sang Bevy 3D
pub fn step_and_sync_physics(
    mut sim: NonSendMut<SimState>,
    ball_mats: Res<BallMaterials>,
    mut query: Query<(
        &mut PhysicsBodyLink,
        &mut Transform,
        &mut Handle<StandardMaterial>,
    )>,
) {
    if sim.is_running {
        for _ in 0..8 {
            sim.world.step();
        }
    }

    for (mut link, mut transform, mut mat_handle) in query.iter_mut() {
        // Cập nhật lại handle mới nhất sau khi Reset
        link.handle = if link.is_glass {
            sim.glass_handle
        } else {
            sim.rubber_handle
        };

        if let Some(rb) = sim.world.bodies.get(link.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            transform.translation = Vec3::new(t.x, t.y, t.z);
            transform.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
        }

        // Nếu bóng thủy tinh vỡ -> đổi màu sang đỏ
        if link.is_glass {
            let broken = sim
                .world
                .meta
                .get(&link.handle)
                .map(|m| m.is_broken)
                .unwrap_or(false);
            *mat_handle = if broken {
                ball_mats.glass_broken.clone()
            } else {
                ball_mats.glass_ok.clone()
            };
        }
    }
}
