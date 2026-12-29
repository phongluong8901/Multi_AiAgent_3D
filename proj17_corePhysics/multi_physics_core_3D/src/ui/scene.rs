use bevy::core_pipeline::bloom::BloomSettings;
use bevy::core_pipeline::tonemapping::Tonemapping;
use bevy::prelude::*;
use bevy::render::mesh::PrimitiveTopology;
use bevy::render::render_asset::RenderAssetUsages;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use bevy::render::texture::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor};
use rapier3d::prelude::{nalgebra, vector};
use std::f32::consts::{FRAC_PI_2, FRAC_PI_3, PI, TAU};

use crate::physics::environment::WindFlowMode;
use crate::physics::solvers::aerodynamics::sphere_drag_coeff;
use crate::physics::solvers::soft_body::XpbdSoftBody;
use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};
use crate::ui::camera::{OrbitCamera, GIZMO_AXIS_LEN};
use crate::ui::state::{
    DroneRootEntity, DroneRotorEntity, FluidParticleEntity, FxParticle, FxParticleEntity,
    GizmoAxis, MapPropEntity, MicroDuckBackPodEntity, MicroDuckBootPodEntity,
    MicroDuckFlameEntity, MicroDuckLinkEntity, PhysicsBodyLink, RocketMainFlameEntity,
    RocketRootEntity, RocketSideLeftFlameEntity, RocketSideRightFlameEntity, SandboxBodyEntity,
    SelectedObject, ShardLink, SimState, SoftBodyMeshMarker, WheelRootEntity, BALL_RADIUS,
};

const MAX_FX_PARTICLES: usize = 192;

#[derive(Resource)]
pub struct SceneAssets {
    pub glass_shard_mesh: Handle<Mesh>,
    pub glass_shard_mat: Handle<StandardMaterial>,
    pub soft_body_mesh: Handle<Mesh>,
    pub fluid_sphere_mesh: Handle<Mesh>,
    pub fluid_calm_mat: Handle<StandardMaterial>,
    pub fluid_splash_mat: Handle<StandardMaterial>,
    pub fx_smoke_mat: Handle<StandardMaterial>,
    pub fx_spark_mat: Handle<StandardMaterial>,
    pub wall_mat: Handle<StandardMaterial>,
    pub tank_glass_mat: Handle<StandardMaterial>,
    pub prim_cube_mesh: Handle<Mesh>,
    pub prim_sphere_mesh: Handle<Mesh>,
    pub prim_prism_mesh: Handle<Mesh>,
    pub prim_cylinder_mesh: Handle<Mesh>,
    pub mat_wood: Handle<StandardMaterial>,
    pub mat_rubber: Handle<StandardMaterial>,
    pub mat_steel: Handle<StandardMaterial>,
    pub mat_glass: Handle<StandardMaterial>,
    pub mat_foam: Handle<StandardMaterial>,
    pub mat_static_block: Handle<StandardMaterial>,
    pub last_reset_generation: u64,
}

/// Tao texture san luoi chong rang cua (procedural 512x512 RGBA8, repeat + anisotropic filtering)
/// moi o lon 1m x 1m voi 4 o phu 0.25m, cho cam giac studio CAD/Isaac Sim sac net.
fn create_studio_grid_texture(images: &mut Assets<Image>) -> Handle<Image> {
    let size = 512usize;
    let mut data = vec![0u8; size * size * 4];

    for y in 0..size {
        for x in 0..size {
            let u = x as f32 / size as f32;
            let v = y as f32 / size as f32;

            // Khoang cach toi duong luoi chinh (1.0m) va luoi phu (0.25m)
            let d_major_x = u.min(1.0 - u) * size as f32;
            let d_major_y = v.min(1.0 - v) * size as f32;
            let d_major = d_major_x.min(d_major_y);

            let sub_u = (u * 4.0).fract();
            let sub_v = (v * 4.0).fract();
            let d_minor_x = sub_u.min(1.0 - sub_u) * (size as f32 / 4.0);
            let d_minor_y = sub_v.min(1.0 - sub_v) * (size as f32 / 4.0);
            let d_minor = d_minor_x.min(d_minor_y);

            // Nen da phiến toi co checker nhe giua cac o 0.5m
            let checker = (((u * 2.0).floor() as i32 + (v * 2.0).floor() as i32) & 1) == 0;
            let mut r = if checker { 27.0_f32 } else { 31.0_f32 };
            let mut g = if checker { 32.0_f32 } else { 36.0_f32 };
            let mut b = if checker { 41.0_f32 } else { 46.0_f32 };

            // Duong luoi phu muot (anti-aliased smoothstep)
            let minor_a = (1.0 - ((d_minor - 0.6) / 1.4).clamp(0.0, 1.0)) * 0.32;
            r += (72.0 - r) * minor_a;
            g += (86.0 - g) * minor_a;
            b += (108.0 - b) * minor_a;

            // Duong luoi chinh 1m sac net
            let major_a = (1.0 - ((d_major - 1.2) / 2.2).clamp(0.0, 1.0)) * 0.68;
            r += (98.0 - r) * major_a;
            g += (124.0 - g) * major_a;
            b += (156.0 - b) * major_a;

            let idx = (y * size + x) * 4;
            data[idx] = r.clamp(0.0, 255.0) as u8;
            data[idx + 1] = g.clamp(0.0, 255.0) as u8;
            data[idx + 2] = b.clamp(0.0, 255.0) as u8;
            data[idx + 3] = 255;
        }
    }

    let mut image = Image::new(
        Extent3d {
            width: size as u32,
            height: size as u32,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    image.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::Repeat,
        address_mode_v: ImageAddressMode::Repeat,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        mipmap_filter: ImageFilterMode::Linear,
        anisotropy_clamp: 16,
        ..default()
    });
    images.add(image)
}

/// Xay dung san phang 120m x 120m co UV lap lai 120 lan (1 tile = 1m x 1m chinh xac)
fn build_tiled_floor_mesh(size: f32) -> Mesh {
    let h = size * 0.5;
    let uv = size;
    let positions = vec![
        [-h, 0.0, -h],
        [-h, 0.0, h],
        [h, 0.0, h],
        [h, 0.0, -h],
    ];
    let normals = vec![[0.0, 1.0, 0.0]; 4];
    let uvs = vec![[0.0, 0.0], [0.0, uv], [uv, uv], [uv, 0.0]];
    let indices = bevy::render::mesh::Indices::U32(vec![0, 1, 2, 0, 2, 3]);

    let mut mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uvs);
    mesh.insert_indices(indices);
    mesh
}

/// Xay dung vom troi gradient (Sky Dome) chuyen mau tu chan troi sang dinh troi muot ma
fn build_sky_dome_mesh(radius: f32) -> Mesh {
    let rings = 20usize;
    let sectors = 32usize;
    let mut positions = Vec::new();
    let mut normals = Vec::new();
    let mut colors = Vec::new();
    let mut indices = Vec::new();

    for r in 0..=rings {
        let v = r as f32 / rings as f32;
        let phi = v * PI; // 0 (top) .. PI (bottom)
        let y_dir = phi.cos();
        let sin_phi = phi.sin();

        // Gradient tu dinh troi (xanh dem sau) -> chan troi (xam xanh am) -> duoi san
        let t = ((y_dir + 0.08) / 1.08).clamp(0.0, 1.0);
        let horizon = [0.105_f32, 0.145, 0.215];
        let zenith = [0.025_f32, 0.042, 0.078];
        let blend = t.powf(0.55);
        let col = [
            horizon[0] + (zenith[0] - horizon[0]) * blend,
            horizon[1] + (zenith[1] - horizon[1]) * blend,
            horizon[2] + (zenith[2] - horizon[2]) * blend,
            1.0,
        ];

        for s in 0..=sectors {
            let u = s as f32 / sectors as f32;
            let theta = u * TAU;
            let x = sin_phi * theta.cos();
            let z = sin_phi * theta.sin();
            positions.push([x * radius, y_dir * radius, z * radius]);
            normals.push([-x, -y_dir, -z]);
            colors.push(col);
        }
    }

    let stride = (sectors + 1) as u32;
    for r in 0..rings as u32 {
        for s in 0..sectors as u32 {
            let a = r * stride + s;
            let b = (r + 1) * stride + s;
            let c = (r + 1) * stride + (s + 1);
            let d = r * stride + (s + 1);
            // Winding quay vao ben trong qua cau
            indices.extend_from_slice(&[a, d, b, b, d, c]);
        }
    }

    let mut mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    mesh.insert_indices(bevy::render::mesh::Indices::U32(indices));
    mesh
}

/// Xay dung Mesh 3D lang tru tam giac deu (unit size 1.0) khop 100% voi Rapier convex_hull
fn build_unit_triangle_prism_mesh() -> Mesh {
    let h = 0.5_f32;
    let v = [
        Vec3::new(-h, -h, -h), // 0: truoc-trai-duoi
        Vec3::new(h, -h, -h),  // 1: truoc-phai-duoi
        Vec3::new(0.0, h, -h), // 2: truoc-dinh
        Vec3::new(-h, -h, h),  // 3: sau-trai-duoi
        Vec3::new(h, -h, h),   // 4: sau-phai-duoi
        Vec3::new(0.0, h, h),  // 5: sau-dinh
    ];

    let faces: [[usize; 3]; 8] = [
        // 2 mat tam giac truoc (-Z) va sau (+Z)
        [0, 2, 1],
        [3, 4, 5],
        // Mat day (-Y)
        [0, 1, 4],
        [0, 4, 3],
        // Mat nghieng trai
        [0, 3, 5],
        [0, 5, 2],
        // Mat nghieng phai
        [1, 2, 5],
        [1, 5, 4],
    ];

    let mut positions = Vec::with_capacity(24);
    let mut normals = Vec::with_capacity(24);
    for [a, b, c] in faces {
        let n = (v[b] - v[a]).cross(v[c] - v[a]).normalize_or_zero();
        let na = [n.x, n.y, n.z];
        for idx in [a, b, c] {
            positions.push([v[idx].x, v[idx].y, v[idx].z]);
            normals.push(na);
        }
    }

    let mut mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh
}

/// Quy doi do lon luc (N) sang chieu dai mui ten 3D theo thang logarit:
/// dam bao ca luc nho (Ac-si-met, ma sat lan) van nhin ro ben ngoai vat the va luc lon khong bi tran man hinh
pub fn scale_force_vis(f: Vec3, min_len: f32, max_len: f32) -> Vec3 {
    let mag = f.length();
    if mag < 1e-4 {
        return Vec3::ZERO;
    }
    let len = (min_len + (1.0 + mag).ln() * 0.34).clamp(min_len, max_len);
    (f / mag) * len
}

/// Giu mui ten luon nam phia tren mat dat (y >= 0.04) de khong bi san che khuat:
/// neu mui ten chi xuong duoi san, dich len tren sao cho dau mui ten cham sat mat san tu phia tren
pub fn above_ground_arrow(anchor: Vec3, delta: Vec3) -> (Vec3, Vec3) {
    let mut start = anchor;
    let mut end = anchor + delta;
    let min_y = start.y.min(end.y);
    if min_y < 0.04 {
        let lift = 0.04 - min_y;
        start.y += lift;
        end.y += lift;
    }
    (start, end)
}

fn build_soft_body_buffers(sb: &XpbdSoftBody) -> (Vec<[f32; 3]>, Vec<[f32; 3]>) {
    let mut positions = Vec::with_capacity(sb.triangles.len() * 3);
    let mut normals = Vec::with_capacity(sb.triangles.len() * 3);

    for &[i0, i1, i2] in &sb.triangles {
        let p0 = sb.positions[i0];
        let p1 = sb.positions[i1];
        let p2 = sb.positions[i2];
        let v0 = Vec3::new(p0.x, p0.y, p0.z);
        let v1 = Vec3::new(p1.x, p1.y, p1.z);
        let v2 = Vec3::new(p2.x, p2.y, p2.z);
        let n = (v1 - v0).cross(v2 - v0).normalize_or_zero();
        let n_arr = [n.x, n.y, n.z];

        positions.push([v0.x, v0.y, v0.z]);
        positions.push([v1.x, v1.y, v1.z]);
        positions.push([v2.x, v2.y, v2.z]);
        normals.push(n_arr);
        normals.push(n_arr);
        normals.push(n_arr);
    }

    (positions, normals)
}

fn spawn_map_and_fluid_entities(
    commands: &mut Commands,
    meshes: &mut ResMut<Assets<Mesh>>,
    assets: &SceneAssets,
    sim: &SimState,
) {
    // 1. Tuong chan be tong cho map TargetWall & CombinedArena
    if let Some(wx) = sim.world.wall_x {
        commands.spawn((
            PbrBundle {
                mesh: meshes.add(Cuboid::new(0.30, 4.4, 5.2)),
                material: assets.wall_mat.clone(),
                transform: Transform::from_xyz(wx + 0.15, 2.2, 0.0),
                ..default()
            },
            MapPropEntity,
        ));
    }

    // 2. Be nuoc kinh trong suot + cac hat nuoc SPH
    if sim.world.fluid.enabled {
        let pmin = sim.world.fluid.pool_min;
        let pmax = sim.world.fluid.pool_max;
        let mid_x = (pmin.x + pmax.x) * 0.5;
        let mid_z = (pmin.z + pmax.z) * 0.5;
        let sx = pmax.x - pmin.x;
        let sy = pmax.y - pmin.y;
        let sz = pmax.z - pmin.z;
        let thick = 0.06;

        let walls = [
            (Vec3::new(pmin.x - thick * 0.5, sy * 0.5, mid_z), Vec3::new(thick, sy, sz + thick * 2.0)),
            (Vec3::new(pmax.x + thick * 0.5, sy * 0.5, mid_z), Vec3::new(thick, sy, sz + thick * 2.0)),
            (Vec3::new(mid_x, sy * 0.5, pmin.z - thick * 0.5), Vec3::new(sx, sy, thick)),
            (Vec3::new(mid_x, sy * 0.5, pmax.z + thick * 0.5), Vec3::new(sx, sy, thick)),
        ];
        for (pos, size) in walls {
            commands.spawn((
                PbrBundle {
                    mesh: meshes.add(Cuboid::new(size.x, size.y, size.z)),
                    material: assets.tank_glass_mat.clone(),
                    transform: Transform::from_translation(pos),
                    ..default()
                },
                MapPropEntity,
            ));
        }

        // Hat nuoc SPH 3D
        for (index, p) in sim.world.fluid.particles.iter().enumerate() {
            commands.spawn((
                PbrBundle {
                    mesh: assets.fluid_sphere_mesh.clone(),
                    material: assets.fluid_calm_mat.clone(),
                    transform: Transform::from_xyz(p.pos.x, p.pos.y, p.pos.z),
                    ..default()
                },
                FluidParticleEntity { index },
            ));
        }
    }
}

/// Dung canh 3D studio: vom troi gradient, fog chieu sau, san luoi chong rang cua, anh sang 3 diem, HDR Bloom
pub fn setup_scene(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut images: ResMut<Assets<Image>>,
    sim: NonSend<SimState>,
) {
    commands.insert_resource(ClearColor(Color::srgb(0.06, 0.085, 0.13)));
    commands.insert_resource(AmbientLight {
        color: Color::srgb(0.84, 0.90, 1.0),
        brightness: 320.0,
    });

    // Vom troi gradient (Sky Dome)
    commands.spawn(PbrBundle {
        mesh: meshes.add(build_sky_dome_mesh(135.0)),
        material: materials.add(StandardMaterial {
            base_color: Color::WHITE,
            unlit: true,
            ..default()
        }),
        ..default()
    });

    // San luoi chong rang cua + phan xa nhe
    let grid_tex = create_studio_grid_texture(&mut images);
    commands.spawn(PbrBundle {
        mesh: meshes.add(build_tiled_floor_mesh(120.0)),
        material: materials.add(StandardMaterial {
            base_color: Color::WHITE,
            base_color_texture: Some(grid_tex),
            perceptual_roughness: 0.42,
            metallic: 0.08,
            reflectance: 0.55,
            ..default()
        }),
        ..default()
    });

    // Anh sang 3 diem: Key light am co do bong mem + Cool Rim/Fill light
    commands.spawn(DirectionalLightBundle {
        directional_light: DirectionalLight {
            color: Color::srgb(1.0, 0.96, 0.90),
            illuminance: 13_500.0,
            shadows_enabled: true,
            ..default()
        },
        transform: Transform::from_xyz(11.0, 19.0, 11.0)
            .looking_at(Vec3::new(3.5, 0.0, 0.0), Vec3::Y),
        ..default()
    });
    commands.spawn(DirectionalLightBundle {
        directional_light: DirectionalLight {
            color: Color::srgb(0.55, 0.76, 1.0),
            illuminance: 3_600.0,
            shadows_enabled: false,
            ..default()
        },
        transform: Transform::from_xyz(-12.0, 10.0, -10.0)
            .looking_at(Vec3::new(3.0, 1.0, 0.0), Vec3::Y),
        ..default()
    });

    // Camera 3D HDR + Bloom + Distance Fog muot chan troi
    let orbit = OrbitCamera::default();
    let rot = Quat::from_euler(EulerRot::YXZ, orbit.yaw, -orbit.pitch, 0.0);
    let cam_pos = orbit.focus + rot * Vec3::new(0.0, 0.0, orbit.distance);
    commands.spawn((
        Camera3dBundle {
            camera: Camera {
                hdr: true,
                ..default()
            },
            tonemapping: Tonemapping::TonyMcMapface,
            transform: Transform::from_translation(cam_pos).looking_at(orbit.focus, Vec3::Y),
            ..default()
        },
        BloomSettings {
            intensity: 0.28,
            low_frequency_boost: 0.65,
            ..BloomSettings::NATURAL
        },
        FogSettings {
            color: Color::srgba(0.095, 0.135, 0.20, 1.0),
            falloff: FogFalloff::Linear {
                start: 28.0,
                end: 92.0,
            },
            ..default()
        },
        orbit,
    ));

    // Vat lieu cho bong, manh vo, XPBD, nuoc SPH va map
    let rubber_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.22, 0.82, 0.45),
        perceptual_roughness: 0.72,
        ..default()
    });
    let glass_ok_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.42, 0.84, 1.0, 0.68),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.08,
        metallic: 0.1,
        ..default()
    });
    let glass_shard_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.62, 0.90, 1.0, 0.88),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.06,
        metallic: 0.15,
        ..default()
    });
    let soft_body_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.46, 0.34),
        perceptual_roughness: 0.35,
        ..default()
    });
    let fluid_calm_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.14, 0.56, 0.95, 0.78),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.12,
        ..default()
    });
    let fluid_splash_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.55, 0.90, 1.0, 0.90),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.08,
        ..default()
    });
    let wall_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.32, 0.35, 0.40),
        perceptual_roughness: 0.90,
        ..default()
    });
    let tank_glass_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.65, 0.85, 0.98, 0.16),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.10,
        ..default()
    });
    let mat_wood = materials.add(StandardMaterial {
        base_color: Color::srgb(0.76, 0.54, 0.32),
        perceptual_roughness: 0.78,
        ..default()
    });
    let mat_rubber = materials.add(StandardMaterial {
        base_color: Color::srgb(0.20, 0.76, 0.44),
        perceptual_roughness: 0.72,
        ..default()
    });
    let mat_steel = materials.add(StandardMaterial {
        base_color: Color::srgb(0.68, 0.72, 0.78),
        metallic: 0.85,
        perceptual_roughness: 0.25,
        ..default()
    });
    let mat_glass = materials.add(StandardMaterial {
        base_color: Color::srgba(0.45, 0.86, 1.0, 0.65),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.08,
        metallic: 0.1,
        ..default()
    });
    let mat_foam = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.82, 0.34),
        perceptual_roughness: 0.92,
        ..default()
    });
    let mat_static_block = materials.add(StandardMaterial {
        base_color: Color::srgb(0.30, 0.34, 0.40),
        perceptual_roughness: 0.88,
        ..default()
    });

    let sphere_mesh = meshes.add(Sphere::new(BALL_RADIUS));
    let shard_mesh = meshes.add(Cuboid::new(2.0, 2.0, 2.0));
    // Icosphere low-poly (chi 80 tam giac) giup 2.016 hat nuoc SPH render muot 60+ FPS
    let fluid_sphere_mesh = meshes.add(Sphere::new(0.078).mesh().ico(1).unwrap());
    let fx_particle_mesh = meshes.add(Sphere::new(0.09).mesh().ico(1).unwrap());
    let fx_smoke_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.76, 0.80, 0.86, 0.42),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.95,
        ..default()
    });
    let fx_spark_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.82, 0.32),
        emissive: LinearRgba::rgb(9.0, 4.2, 0.6),
        unlit: true,
        ..default()
    });
    let prim_cube_mesh = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let prim_sphere_mesh = meshes.add(Sphere::new(0.5));
    let prim_prism_mesh = meshes.add(build_unit_triangle_prism_mesh());
    let prim_cylinder_mesh = meshes.add(Cylinder::new(0.5, 1.0));

    // Mesh dong cho bong mem XPBD
    let (sb_pos, sb_norm) = build_soft_body_buffers(&sim.world.soft_body);
    let mut sb_mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    sb_mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, sb_pos);
    sb_mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, sb_norm);
    let soft_body_mesh = meshes.add(sb_mesh);

    // Bong cao su
    commands.spawn((
        PbrBundle {
            mesh: sphere_mesh.clone(),
            material: rubber_mat,
            transform: Transform::from_xyz(0.0, sim.start_height, -0.65),
            ..default()
        },
        PhysicsBodyLink {
            handle: sim.rubber_handle,
            is_glass: false,
        },
    ));

    // Bong thuy tinh
    commands.spawn((
        PbrBundle {
            mesh: sphere_mesh,
            material: glass_ok_mat,
            transform: Transform::from_xyz(0.0, sim.start_height, 0.65),
            ..default()
        },
        PhysicsBodyLink {
            handle: sim.glass_handle,
            is_glass: true,
        },
    ));

    // Bong mem XPBD (giua Z = 0)
    commands.spawn((
        PbrBundle {
            mesh: soft_body_mesh.clone(),
            material: soft_body_mat,
            visibility: if sim.enable_soft_body {
                Visibility::Visible
            } else {
                Visibility::Hidden
            },
            ..default()
        },
        SoftBodyMeshMarker,
    ));

    // Banh xe 3D (lop cao su + mam kim loai + 3 nan hoa + diem danh dau de nhin ro do xoay/truot)
    let tire_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.10, 0.11, 0.13),
        perceptual_roughness: 0.88,
        ..default()
    });
    let rim_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.76, 0.80, 0.86),
        metallic: 0.78,
        perceptual_roughness: 0.25,
        ..default()
    });
    let spoke_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.28, 0.32, 0.38),
        metallic: 0.65,
        perceptual_roughness: 0.35,
        ..default()
    });
    let marker_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.76, 0.18),
        perceptual_roughness: 0.3,
        ..default()
    });

    let tire_mesh = meshes.add(Cylinder::new(1.0, 0.18));
    let rim_mesh = meshes.add(Cylinder::new(0.62, 0.19));
    let spoke_mesh = meshes.add(Cuboid::new(1.22, 0.10, 0.20));
    let marker_mesh = meshes.add(Cuboid::new(0.22, 0.16, 0.21));

    let wh = &sim.world.wheel;
    commands
        .spawn((
            SpatialBundle {
                transform: Transform {
                    translation: Vec3::new(wh.pos.x, wh.pos.y, wh.pos.z),
                    rotation: Quat::from_rotation_z(-wh.angle_rad),
                    scale: Vec3::new(wh.radius, wh.radius, 1.0),
                },
                visibility: if wh.enabled {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                },
                ..default()
            },
            WheelRootEntity,
        ))
        .with_children(|parent| {
            // Lop cao su ngoai
            parent.spawn(PbrBundle {
                mesh: tire_mesh,
                material: tire_mat,
                transform: Transform::from_rotation(Quat::from_rotation_x(FRAC_PI_2)),
                ..default()
            });
            // Mam hop kim trong
            parent.spawn(PbrBundle {
                mesh: rim_mesh,
                material: rim_mat,
                transform: Transform::from_rotation(Quat::from_rotation_x(FRAC_PI_2)),
                ..default()
            });
            // 3 nan hoa xuyen tam (0, 60, 120 deg)
            for k in 0..3 {
                parent.spawn(PbrBundle {
                    mesh: spoke_mesh.clone(),
                    material: spoke_mat.clone(),
                    transform: Transform::from_rotation(Quat::from_rotation_z(
                        k as f32 * FRAC_PI_3,
                    )),
                    ..default()
                });
            }
            // Diem danh dau vang tren vanh lop de nhin ro goc quay & truot
            parent.spawn(PbrBundle {
                mesh: marker_mesh,
                material: marker_mat,
                transform: Transform::from_xyz(0.76, 0.0, 0.0),
                ..default()
            });
        });

    // Khoi Robot Ten lua 3D (Than + Dai cam + Ong xa duoi + 2 ong xa ngang + 3 ngon lua phan luc)
    let rk_body_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.86, 0.89, 0.94),
        metallic: 0.45,
        perceptual_roughness: 0.35,
        ..default()
    });
    let rk_band_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.42, 0.14),
        perceptual_roughness: 0.45,
        ..default()
    });
    let rk_nozzle_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.20, 0.24),
        metallic: 0.85,
        perceptual_roughness: 0.30,
        ..default()
    });
    let main_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.65, 0.15),
        emissive: LinearRgba::rgb(6.5, 2.4, 0.35),
        unlit: true,
        ..default()
    });
    let side_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.35, 0.88, 1.0),
        emissive: LinearRgba::rgb(0.7, 3.8, 6.2),
        unlit: true,
        ..default()
    });

    let rk_body_mesh = meshes.add(Cuboid::new(0.56, 0.90, 0.56));
    let rk_band_mesh = meshes.add(Cuboid::new(0.58, 0.14, 0.58));
    let rk_main_nozzle_mesh = meshes.add(Cylinder::new(0.14, 0.18));
    let rk_side_nozzle_mesh = meshes.add(Cylinder::new(0.075, 0.14));
    let rk_main_flame_mesh = meshes.add(Cylinder::new(0.11, 0.70));
    let rk_side_flame_mesh = meshes.add(Cylinder::new(0.055, 0.48));

    let rk_pos = sim
        .world
        .rocket
        .handle
        .and_then(|h| sim.world.bodies.get(h))
        .map(|rb| {
            let t = rb.translation();
            Vec3::new(t.x, t.y, t.z)
        })
        .unwrap_or(Vec3::new(0.8, 0.46, 0.0));

    commands
        .spawn((
            SpatialBundle {
                transform: Transform::from_translation(rk_pos),
                visibility: if sim.world.rocket.enabled {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                },
                ..default()
            },
            RocketRootEntity,
        ))
        .with_children(|parent| {
            // Than khoi ten lua
            parent.spawn(PbrBundle {
                mesh: rk_body_mesh,
                material: rk_body_mat,
                ..default()
            });
            // Dai cam hang khong
            parent.spawn(PbrBundle {
                mesh: rk_band_mesh,
                material: rk_band_mat,
                transform: Transform::from_xyz(0.0, 0.20, 0.0),
                ..default()
            });
            // Ong xa ten lua duoi
            parent.spawn(PbrBundle {
                mesh: rk_main_nozzle_mesh,
                material: rk_nozzle_mat.clone(),
                transform: Transform::from_xyz(0.0, -0.52, 0.0),
                ..default()
            });
            // 2 ong xa ten lua ngang (-X va +X)
            parent.spawn(PbrBundle {
                mesh: rk_side_nozzle_mesh.clone(),
                material: rk_nozzle_mat.clone(),
                transform: Transform::from_xyz(-0.33, 0.0, 0.0)
                    .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: rk_side_nozzle_mesh,
                material: rk_nozzle_mat.clone(),
                transform: Transform::from_xyz(0.33, 0.0, 0.0)
                    .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                ..default()
            });
            // 4 vay on dinh khi dong (AoA tail fins)
            let fin_mesh = meshes.add(Cuboid::new(0.24, 0.28, 0.035));
            for k in 0..4 {
                let angle = k as f32 * FRAC_PI_2;
                let dir_x = angle.cos();
                let dir_z = angle.sin();
                parent.spawn(PbrBundle {
                    mesh: fin_mesh.clone(),
                    material: rk_nozzle_mat.clone(),
                    transform: Transform::from_xyz(dir_x * 0.36, -0.32, dir_z * 0.36)
                        .with_rotation(Quat::from_rotation_y(-angle)),
                    ..default()
                });
            }
            // Ngon lua ten lua duoi (phun xuong -Y)
            parent.spawn((
                PbrBundle {
                    mesh: rk_main_flame_mesh,
                    material: main_flame_mat,
                    transform: Transform::from_xyz(0.0, -0.92, 0.0),
                    visibility: Visibility::Hidden,
                    ..default()
                },
                RocketMainFlameEntity,
            ));
            // Ngon lua ten lua ngang trai (-X, phun sang trai de day sang phai +X)
            parent.spawn((
                PbrBundle {
                    mesh: rk_side_flame_mesh.clone(),
                    material: side_flame_mat.clone(),
                    transform: Transform::from_xyz(-0.62, 0.0, 0.0)
                        .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                    visibility: Visibility::Hidden,
                    ..default()
                },
                RocketSideLeftFlameEntity,
            ));
            // Ngon lua ten lua ngang phai (+X, phun sang phai de day sang trai -X)
            parent.spawn((
                PbrBundle {
                    mesh: rk_side_flame_mesh,
                    material: side_flame_mat,
                    transform: Transform::from_xyz(0.62, 0.0, 0.0)
                        .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                    visibility: Visibility::Hidden,
                    ..default()
                },
                RocketSideRightFlameEntity,
            ));
        });

    // Drone 4 cánh chữ X (Quadcopter 6-DOF): thân carbon + mũi cam phát sáng + 4 tay đòn + 4 cánh quạt quay
    let dr_carbon_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.16, 0.20),
        metallic: 0.35,
        perceptual_roughness: 0.38,
        ..default()
    });
    let dr_canopy_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.24, 0.30, 0.40),
        metallic: 0.55,
        perceptual_roughness: 0.25,
        ..default()
    });
    let dr_nose_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.48, 0.10),
        emissive: LinearRgba::rgb(4.5, 1.6, 0.2),
        unlit: true,
        ..default()
    });
    let dr_motor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.70, 0.75, 0.82),
        metallic: 0.85,
        perceptual_roughness: 0.24,
        ..default()
    });
    let dr_blade_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.86, 0.90, 0.96),
        perceptual_roughness: 0.35,
        ..default()
    });
    let dr_disk_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.35, 0.82, 1.0, 0.16),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });

    let dr_body_mesh = meshes.add(Cuboid::new(0.24, 0.075, 0.22));
    let dr_canopy_mesh = meshes.add(Cuboid::new(0.16, 0.045, 0.15));
    let dr_nose_mesh = meshes.add(Cuboid::new(0.06, 0.035, 0.14));
    let dr_arm_mesh = meshes.add(Cuboid::new(0.70, 0.026, 0.036));
    let dr_motor_mesh = meshes.add(Cylinder::new(0.032, 0.048));
    let dr_blade_mesh = meshes.add(Cuboid::new(0.28, 0.008, 0.026));
    let dr_disk_mesh = meshes.add(Cylinder::new(0.145, 0.004));

    let dr_pos = sim
        .world
        .drone
        .handle
        .and_then(|h| sim.world.bodies.get(h))
        .map(|rb| {
            let t = rb.translation();
            Vec3::new(t.x, t.y, t.z)
        })
        .unwrap_or(Vec3::new(1.6, 0.14, 0.0));
    let dr_layout = sim.world.drone.rotor_layout();

    commands
        .spawn((
            SpatialBundle {
                transform: Transform::from_translation(dr_pos),
                visibility: if sim.world.drone.enabled {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                },
                ..default()
            },
            DroneRootEntity,
        ))
        .with_children(|parent| {
            parent.spawn(PbrBundle {
                mesh: dr_body_mesh,
                material: dr_carbon_mat.clone(),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: dr_canopy_mesh,
                material: dr_canopy_mat,
                transform: Transform::from_xyz(0.0, 0.05, 0.0),
                ..default()
            });
            // Đèn mũi cam phát sáng (+X là hướng mũi trước)
            parent.spawn(PbrBundle {
                mesh: dr_nose_mesh,
                material: dr_nose_mat,
                transform: Transform::from_xyz(0.13, 0.015, 0.0),
                ..default()
            });
            // 2 thanh tay đòn chữ X (±45 độ)
            parent.spawn(PbrBundle {
                mesh: dr_arm_mesh.clone(),
                material: dr_carbon_mat.clone(),
                transform: Transform::from_rotation(Quat::from_rotation_y(std::f32::consts::FRAC_PI_4)),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: dr_arm_mesh,
                material: dr_carbon_mat,
                transform: Transform::from_rotation(Quat::from_rotation_y(-std::f32::consts::FRAC_PI_4)),
                ..default()
            });
            // 4 motor + 4 cánh quạt quay độc lập M0..M3
            for (idx, (offset, _spin)) in dr_layout.iter().enumerate() {
                parent.spawn(PbrBundle {
                    mesh: dr_motor_mesh.clone(),
                    material: dr_motor_mat.clone(),
                    transform: Transform::from_xyz(offset.x, offset.y - 0.02, offset.z),
                    ..default()
                });
                parent
                    .spawn((
                        SpatialBundle {
                            transform: Transform::from_xyz(offset.x, offset.y + 0.012, offset.z),
                            ..default()
                        },
                        DroneRotorEntity { index: idx },
                    ))
                    .with_children(|rp| {
                        rp.spawn(PbrBundle {
                            mesh: dr_blade_mesh.clone(),
                            material: dr_blade_mat.clone(),
                            ..default()
                        });
                        rp.spawn(PbrBundle {
                            mesh: dr_disk_mesh.clone(),
                            material: dr_disk_mat.clone(),
                            ..default()
                        });
                    });
            }
        });

    // Pool 192 hat hieu ung 3D (khoi dong co ten lua, tia lua va cham / dot lop)
    // MicroDuck 3D CAD that 15 link / 14 khop xoay (nap tu character_microduck/robot_groundcontact.xml + assets/*.stl)
    // + 2 ten lua doi sau lung gan tren `trunk_base` + 2 ten lua chan gan TRUC TIEP tren `ankle_left` & `ankle_right`
    // (xoay theo 10 khop chan PID!)
    let dk_scale = sim.duck_cfg.scale.max(0.25);
    let dk_vis = if sim.world.duck.enabled {
        Visibility::Visible
    } else {
        Visibility::Hidden
    };

    let dk_shell_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.94, 0.95, 0.96),
        perceptual_roughness: 0.38,
        metallic: 0.14,
        ..default()
    });
    let dk_accent_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.45, 0.09),
        emissive: LinearRgba::rgb(0.18, 0.07, 0.01),
        perceptual_roughness: 0.32,
        metallic: 0.28,
        ..default()
    });
    let dk_titanium_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.12, 0.14, 0.19),
        perceptual_roughness: 0.42,
        metallic: 0.56,
        ..default()
    });
    let dk_iron_red_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.86, 0.15, 0.15),
        emissive: LinearRgba::rgb(0.16, 0.02, 0.02),
        perceptual_roughness: 0.28,
        metallic: 0.62,
        ..default()
    });
    let dk_chrome_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.80, 0.84, 0.89),
        perceptual_roughness: 0.20,
        metallic: 0.88,
        ..default()
    });
    let dk_led_cyan_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.22, 0.74, 0.98),
        emissive: LinearRgba::rgb(0.6, 3.2, 5.2),
        unlit: true,
        ..default()
    });
    let dk_back_outer_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.98, 0.48, 0.10, 0.88),
        emissive: LinearRgba::rgb(7.2, 2.6, 0.35),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });
    let dk_back_inner_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.88, 0.95, 1.0, 0.95),
        emissive: LinearRgba::rgb(3.5, 6.2, 9.0),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });
    let dk_boot_outer_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.22, 0.78, 1.0, 0.86),
        emissive: LinearRgba::rgb(0.8, 4.6, 8.2),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });
    let dk_boot_inner_flame_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.94, 0.98, 1.0, 0.96),
        emissive: LinearRgba::rgb(5.5, 7.2, 9.5),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });

    let back_harness_mesh = meshes.add(Cuboid::new(0.010, 0.028, 0.044));
    let back_core_mesh = meshes.add(Cuboid::new(0.008, 0.020, 0.028));
    let back_led_mesh = meshes.add(Cuboid::new(0.003, 0.004, 0.015));
    let back_pipe_mesh = meshes.add(Cylinder::new(0.0028, 0.040));
    let back_pod_body_mesh = meshes.add(Cylinder::new(0.0082, 0.030));
    let back_pod_nose_mesh = meshes.add(Sphere::new(0.0082));
    let back_pod_band_mesh = meshes.add(Cylinder::new(0.0089, 0.0028));
    let back_pod_fin_mesh = meshes.add(Cuboid::new(0.0076, 0.015, 0.0026));
    let back_pod_nozzle_mesh = meshes.add(Cylinder::new(0.0072, 0.0095));
    let back_outer_flame_mesh = meshes.add(Cone {
        radius: 0.0076,
        height: 0.052,
    });
    let back_inner_flame_mesh = meshes.add(Cone {
        radius: 0.0040,
        height: 0.034,
    });

    let boot_strap_mesh = meshes.add(Cuboid::new(0.018, 0.006, 0.024));
    let boot_bracket_mesh = meshes.add(Cuboid::new(0.011, 0.0055, 0.014));
    let boot_pod_body_mesh = meshes.add(Cylinder::new(0.0063, 0.0185));
    let boot_pod_cap_mesh = meshes.add(Sphere::new(0.0063));
    let boot_pod_ring_mesh = meshes.add(Cylinder::new(0.0069, 0.0024));
    let boot_pod_fin_mesh = meshes.add(Cuboid::new(0.0056, 0.011, 0.0024));
    let boot_pod_nozzle_mesh = meshes.add(Cylinder::new(0.0060, 0.0076));
    let boot_core_mesh = meshes.add(Cylinder::new(0.0052, 0.0014));
    let boot_outer_flame_mesh = meshes.add(Cone {
        radius: 0.0072,
        height: 0.056,
    });
    let boot_inner_flame_mesh = meshes.add(Cone {
        radius: 0.0036,
        height: 0.036,
    });

    if let Some(ref cad) = sim.duck_cad {
        for (link_idx, link) in cad.links.iter().enumerate() {
            let (pos, rot) = sim
                .world
                .duck
                .link_handles
                .get(link_idx)
                .and_then(|h| sim.world.bodies.get(*h))
                .map(|rb| {
                    let t = rb.translation();
                    let r = rb.rotation();
                    (Vec3::new(t.x, t.y, t.z), Quat::from_xyzw(r.i, r.j, r.k, r.w))
                })
                .unwrap_or((Vec3::ZERO, Quat::IDENTITY));

            let q_rest_inv = Quat::from_xyzw(
                link.rest_world_quat_bevy[0],
                link.rest_world_quat_bevy[1],
                link.rest_world_quat_bevy[2],
                link.rest_world_quat_bevy[3],
            )
            .inverse();

            commands
                .spawn((
                    SpatialBundle {
                        transform: Transform {
                            translation: pos,
                            rotation: rot,
                            scale: Vec3::splat(dk_scale),
                        },
                        visibility: dk_vis,
                        ..default()
                    },
                    MicroDuckLinkEntity { link_idx },
                ))
                .with_children(|parent| {
                    // 1. Luoi STL that cua rieng link nay
                    for grp in &link.mesh_groups {
                        if grp.positions.is_empty() {
                            continue;
                        }
                        let mut m = Mesh::new(
                            PrimitiveTopology::TriangleList,
                            RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
                        );
                        m.insert_attribute(Mesh::ATTRIBUTE_POSITION, grp.positions.clone());
                        m.insert_attribute(Mesh::ATTRIBUTE_NORMAL, grp.normals.clone());
                        let mat = materials.add(StandardMaterial {
                            base_color: Color::srgba(
                                grp.rgba[0],
                                grp.rgba[1],
                                grp.rgba[2],
                                grp.rgba[3],
                            ),
                            metallic: grp.metallic,
                            perceptual_roughness: grp.roughness,
                            emissive: if grp.emissive_amber {
                                LinearRgba::rgb(1.4, 0.85, 0.08)
                            } else {
                                LinearRgba::BLACK
                            },
                            ..default()
                        });
                        parent.spawn(PbrBundle {
                            mesh: meshes.add(m),
                            material: mat,
                            ..default()
                        });
                    }

                    // 2. Neu la `trunk_base` (link 0): gan cum 2 ten lua doi sau lung (Back Jetpack)
                    if link_idx == 0 {
                        let bx = sim.duck_cfg.back_offset_x_m;
                        let by = sim.duck_cfg.back_offset_y_m;
                        let bz = sim.duck_cfg.back_half_spacing_z_m;
                        let tilt_rad = sim.duck_cfg.back_tilt_deg.to_radians();
                        parent
                            .spawn(SpatialBundle {
                                transform: Transform::from_rotation(q_rest_inv),
                                ..default()
                            })
                            .with_children(|up| {
                                up.spawn(PbrBundle {
                                    mesh: back_harness_mesh.clone(),
                                    material: dk_titanium_mat.clone(),
                                    transform: Transform::from_xyz(bx + 0.011, by, 0.0),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: back_core_mesh.clone(),
                                    material: dk_shell_mat.clone(),
                                    transform: Transform::from_xyz(bx + 0.006, by + 0.001, 0.0),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: back_led_mesh.clone(),
                                    material: dk_led_cyan_mat.clone(),
                                    transform: Transform::from_xyz(bx + 0.001, by + 0.002, 0.0),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: back_pipe_mesh.clone(),
                                    material: dk_chrome_mat.clone(),
                                    transform: Transform::from_xyz(bx + 0.003, by + 0.007, 0.0)
                                        .with_rotation(Quat::from_rotation_x(FRAC_PI_2)),
                                    ..default()
                                });

                                for (side, flame_idx) in [(-1_i8, 2usize), (1_i8, 3usize)] {
                                    let s_f = side as f32;
                                    up.spawn((
                                        SpatialBundle {
                                            transform: Transform::from_xyz(bx, by, s_f * bz)
                                                .with_rotation(Quat::from_rotation_z(-tilt_rad)),
                                            ..default()
                                        },
                                        MicroDuckBackPodEntity { side },
                                    ))
                                    .with_children(|pod| {
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_body_mesh.clone(),
                                            material: dk_shell_mat.clone(),
                                            ..default()
                                        });
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_nose_mesh.clone(),
                                            material: dk_accent_mat.clone(),
                                            transform: Transform::from_xyz(0.0, 0.015, 0.0),
                                            ..default()
                                        });
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_band_mesh.clone(),
                                            material: dk_titanium_mat.clone(),
                                            transform: Transform::from_xyz(0.0, 0.008, 0.0),
                                            ..default()
                                        });
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_band_mesh.clone(),
                                            material: dk_accent_mat.clone(),
                                            transform: Transform::from_xyz(0.0, -0.008, 0.0),
                                            ..default()
                                        });
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_fin_mesh.clone(),
                                            material: dk_accent_mat.clone(),
                                            transform: Transform::from_xyz(-0.002, -0.004, s_f * 0.009),
                                            ..default()
                                        });
                                        pod.spawn(PbrBundle {
                                            mesh: back_pod_nozzle_mesh.clone(),
                                            material: dk_chrome_mat.clone(),
                                            transform: Transform::from_xyz(0.0, -0.019, 0.0),
                                            ..default()
                                        });
                                        pod.spawn((
                                            PbrBundle {
                                                mesh: back_outer_flame_mesh.clone(),
                                                material: dk_back_outer_flame_mat.clone(),
                                                transform: Transform::from_xyz(0.0, -0.049, 0.0)
                                                    .with_rotation(Quat::from_rotation_x(PI)),
                                                visibility: Visibility::Hidden,
                                                ..default()
                                            },
                                            MicroDuckFlameEntity {
                                                index: flame_idx,
                                                is_inner: false,
                                            },
                                        ));
                                        pod.spawn((
                                            PbrBundle {
                                                mesh: back_inner_flame_mesh.clone(),
                                                material: dk_back_inner_flame_mat.clone(),
                                                transform: Transform::from_xyz(0.0, -0.040, 0.0)
                                                    .with_rotation(Quat::from_rotation_x(PI)),
                                                visibility: Visibility::Hidden,
                                                ..default()
                                            },
                                            MicroDuckFlameEntity {
                                                index: flame_idx,
                                                is_inner: true,
                                            },
                                        ));
                                    });
                                }
                            });
                    }

                    // 3. Neu la `ankle_left` hoac `ankle_right`: gan ong ten lua chan TRUC TIEP vao ban chan!
                    if link.is_foot {
                        let (side, flame_idx) = if link.name == "ankle_left" {
                            (-1_i8, 0usize)
                        } else {
                            (1_i8, 1usize)
                        };
                        let s_f = side as f32;
                        let fx = sim.duck_cfg.boot_offset_x_m;
                        let fy = sim.duck_cfg.boot_offset_y_m;
                        let fz = sim.duck_cfg.boot_outward_z_m;
                        let tilt_rad = sim.duck_cfg.boot_tilt_deg.to_radians();

                        parent
                            .spawn(SpatialBundle {
                                transform: Transform::from_rotation(q_rest_inv),
                                ..default()
                            })
                            .with_children(|up| {
                                up.spawn(PbrBundle {
                                    mesh: boot_strap_mesh.clone(),
                                    material: dk_titanium_mat.clone(),
                                    transform: Transform::from_xyz(fx, fy, s_f * (fz - 0.018)),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: boot_bracket_mesh.clone(),
                                    material: dk_chrome_mat.clone(),
                                    transform: Transform::from_xyz(fx, fy, s_f * (fz - 0.008)),
                                    ..default()
                                });
                                up.spawn((
                                    SpatialBundle {
                                        transform: Transform::from_xyz(fx, fy, s_f * fz)
                                            .with_rotation(Quat::from_rotation_z(-tilt_rad)),
                                        ..default()
                                    },
                                    MicroDuckBootPodEntity { side },
                                ))
                                .with_children(|pod| {
                                    pod.spawn(PbrBundle {
                                        mesh: boot_pod_body_mesh.clone(),
                                        material: dk_iron_red_mat.clone(),
                                        ..default()
                                    });
                                    pod.spawn(PbrBundle {
                                        mesh: boot_pod_cap_mesh.clone(),
                                        material: dk_accent_mat.clone(),
                                        transform: Transform::from_xyz(0.0, 0.0092, 0.0),
                                        ..default()
                                    });
                                    pod.spawn(PbrBundle {
                                        mesh: boot_pod_ring_mesh.clone(),
                                        material: dk_titanium_mat.clone(),
                                        transform: Transform::from_xyz(0.0, 0.002, 0.0),
                                        ..default()
                                    });
                                    pod.spawn(PbrBundle {
                                        mesh: boot_pod_fin_mesh.clone(),
                                        material: dk_accent_mat.clone(),
                                        transform: Transform::from_xyz(-0.001, 0.0, s_f * 0.0068),
                                        ..default()
                                    });
                                    pod.spawn(PbrBundle {
                                        mesh: boot_pod_nozzle_mesh.clone(),
                                        material: dk_chrome_mat.clone(),
                                        transform: Transform::from_xyz(0.0, -0.0115, 0.0),
                                        ..default()
                                    });
                                    pod.spawn(PbrBundle {
                                        mesh: boot_core_mesh.clone(),
                                        material: dk_led_cyan_mat.clone(),
                                        transform: Transform::from_xyz(0.0, -0.0155, 0.0),
                                        ..default()
                                    });
                                    pod.spawn((
                                        PbrBundle {
                                            mesh: boot_outer_flame_mesh.clone(),
                                            material: dk_boot_outer_flame_mat.clone(),
                                            transform: Transform::from_xyz(0.0, -0.044, 0.0)
                                                .with_rotation(Quat::from_rotation_x(PI)),
                                            visibility: Visibility::Hidden,
                                            ..default()
                                        },
                                        MicroDuckFlameEntity {
                                            index: flame_idx,
                                            is_inner: false,
                                        },
                                    ));
                                    pod.spawn((
                                        PbrBundle {
                                            mesh: boot_inner_flame_mesh.clone(),
                                            material: dk_boot_inner_flame_mat.clone(),
                                            transform: Transform::from_xyz(0.0, -0.034, 0.0)
                                                .with_rotation(Quat::from_rotation_x(PI)),
                                            visibility: Visibility::Hidden,
                                            ..default()
                                        },
                                        MicroDuckFlameEntity {
                                            index: flame_idx,
                                            is_inner: true,
                                        },
                                    ));
                                });
                            });
                    }
                });
        }
    } else {
        commands.spawn((
            PbrBundle {
                mesh: meshes.add(Cuboid::new(0.11, 0.25, 0.12)),
                material: dk_shell_mat,
                transform: Transform::from_xyz(
                    sim.duck_cfg.spawn_x_m,
                    sim.duck_cfg.spawn_y_m,
                    sim.duck_cfg.spawn_z_m,
                )
                .with_scale(Vec3::splat(dk_scale)),
                visibility: dk_vis,
                ..default()
            },
            MicroDuckLinkEntity { link_idx: 0 },
        ));
    }

    // Pool 192 hat hieu ung 3D (khoi dong co ten lua, tia lua va cham / dot lop)
    for slot in 0..MAX_FX_PARTICLES {
        commands.spawn((
            PbrBundle {
                mesh: fx_particle_mesh.clone(),
                material: fx_smoke_mat.clone(),
                visibility: Visibility::Hidden,
                ..default()
            },
            FxParticleEntity { slot },
        ));
    }

    let assets = SceneAssets {
        glass_shard_mesh: shard_mesh,
        glass_shard_mat,
        soft_body_mesh,
        fluid_sphere_mesh,
        fluid_calm_mat,
        fluid_splash_mat,
        fx_smoke_mat,
        fx_spark_mat,
        wall_mat,
        tank_glass_mat,
        prim_cube_mesh,
        prim_sphere_mesh,
        prim_prism_mesh,
        prim_cylinder_mesh,
        mat_wood,
        mat_rubber,
        mat_steel,
        mat_glass,
        mat_foam,
        mat_static_block,
        last_reset_generation: sim.reset_generation,
    };

    spawn_map_and_fluid_entities(&mut commands, &mut meshes, &assets, &sim);
    commands.insert_resource(assets);
}

/// Chay vat ly theo fixed-timestep doc lap FPS, dong bo bong, manh vo, XPBD mesh va hat nuoc SPH
pub fn step_and_sync_physics(
    mut commands: Commands,
    time: Res<Time>,
    mut sim: NonSendMut<SimState>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut assets: ResMut<SceneAssets>,
    mut ball_query: Query<
        (&mut PhysicsBodyLink, &mut Transform, &mut Visibility),
        (
            Without<WheelRootEntity>,
            Without<SandboxBodyEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut shard_query: Query<
        (Entity, &ShardLink, &mut Transform),
        (
            Without<PhysicsBodyLink>,
            Without<FluidParticleEntity>,
            Without<WheelRootEntity>,
            Without<SandboxBodyEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut fluid_query: Query<
        (
            Entity,
            &FluidParticleEntity,
            &mut Transform,
            &mut Handle<StandardMaterial>,
        ),
        (
            Without<PhysicsBodyLink>,
            Without<ShardLink>,
            Without<WheelRootEntity>,
            Without<SandboxBodyEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut soft_vis_query: Query<
        &mut Visibility,
        (
            With<SoftBodyMeshMarker>,
            Without<PhysicsBodyLink>,
            Without<WheelRootEntity>,
            Without<SandboxBodyEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut wheel_query: Query<
        (&mut Transform, &mut Visibility),
        (
            With<WheelRootEntity>,
            Without<PhysicsBodyLink>,
            Without<ShardLink>,
            Without<FluidParticleEntity>,
            Without<SoftBodyMeshMarker>,
            Without<SandboxBodyEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut sandbox_query: Query<
        (Entity, &SandboxBodyEntity, &mut Transform),
        (
            Without<PhysicsBodyLink>,
            Without<ShardLink>,
            Without<FluidParticleEntity>,
            Without<WheelRootEntity>,
            Without<RocketRootEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut rocket_query: Query<
        (&mut Transform, &mut Visibility),
        (
            With<RocketRootEntity>,
            Without<PhysicsBodyLink>,
            Without<ShardLink>,
            Without<FluidParticleEntity>,
            Without<SoftBodyMeshMarker>,
            Without<WheelRootEntity>,
            Without<SandboxBodyEntity>,
            Without<RocketMainFlameEntity>,
            Without<RocketSideLeftFlameEntity>,
            Without<RocketSideRightFlameEntity>,
        ),
    >,
    mut flame_queries: ParamSet<(
        Query<(&mut Transform, &mut Visibility), With<RocketMainFlameEntity>>,
        Query<(&mut Transform, &mut Visibility), With<RocketSideLeftFlameEntity>>,
        Query<(&mut Transform, &mut Visibility), With<RocketSideRightFlameEntity>>,
    )>,
    prop_query: Query<Entity, With<MapPropEntity>>,
) {
    // Neu bam "Xoa tat ca khoi" trong Tab Khoi 3D
    if sim.clear_sandbox_requested {
        sim.clear_sandbox_requested = false;
        sim.world.clear_sandbox_objects();
        sim.saved_sandbox_blocks.clear();
        sim.grabbed_body = None;
        sim.grab_target_pos = None;
        sim.hovered_body = None;
        for (entity, _, _) in sandbox_query.iter() {
            commands.entity(entity).despawn();
        }
    }

    // Neu vua bam Reset hoac doi Map, xoa entity cu va dung lai Map/SPH moi
    if sim.reset_generation != assets.last_reset_generation {
        for (entity, _, _) in shard_query.iter() {
            commands.entity(entity).despawn();
        }
        for (entity, _, _, _) in fluid_query.iter() {
            commands.entity(entity).despawn();
        }
        for (entity, _, _) in sandbox_query.iter() {
            commands.entity(entity).despawn();
        }
        for entity in prop_query.iter() {
            commands.entity(entity).despawn();
        }
        spawn_map_and_fluid_entities(&mut commands, &mut meshes, &assets, &sim);
        assets.last_reset_generation = sim.reset_generation;
    }

    if sim.is_running {
        let dt = sim.world.dt();
        let frame_dt = time.delta_seconds().min(0.05) * sim.time_scale;
        sim.accumulator += frame_dt;

        if sim.accumulator >= dt {
            sim.world.begin_render_frame();
        }
        let mut steps = 0usize;
        while sim.accumulator >= dt && steps < 64 {
            sim.world.step();
            sim.accumulator -= dt;
            steps += 1;
            if steps % 2 == 0 {
                sim.record_trails();
            }
        }
    } else if sim.step_once_requested {
        sim.step_once_requested = false;
        sim.world.begin_render_frame();
        for _ in 0..8 {
            sim.world.step();
        }
        sim.record_trails();
    }

    // Sinh mesh cho manh vo thuy tinh moi
    let new_shards: Vec<_> = sim.world.pending_shards.drain(..).collect();
    for shard in new_shards {
        if let Some(rb) = sim.world.bodies.get(shard.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            commands.spawn((
                PbrBundle {
                    mesh: assets.glass_shard_mesh.clone(),
                    material: assets.glass_shard_mat.clone(),
                    transform: Transform {
                        translation: Vec3::new(t.x, t.y, t.z),
                        rotation: Quat::from_xyzw(r.i, r.j, r.k, r.w),
                        scale: Vec3::new(
                            shard.half_extents.x,
                            shard.half_extents.y,
                            shard.half_extents.z,
                        ),
                    },
                    ..default()
                },
                ShardLink {
                    handle: shard.handle,
                },
            ));
        }
    }

    // Dong bo 2 qua bong cung
    for (mut link, mut transform, mut visibility) in ball_query.iter_mut() {
        link.handle = if link.is_glass {
            sim.glass_handle
        } else {
            sim.rubber_handle
        };

        let enabled_ball = if link.is_glass {
            sim.enable_glass
        } else {
            sim.enable_rubber
        };
        let is_broken = sim
            .world
            .meta
            .get(&link.handle)
            .map(|m| m.is_broken)
            .unwrap_or(false);

        *visibility = if !enabled_ball || (link.is_glass && is_broken) {
            Visibility::Hidden
        } else {
            Visibility::Visible
        };

        if let Some(rb) = sim.world.bodies.get(link.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            transform.translation = Vec3::new(t.x, t.y, t.z);
            transform.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
        }
    }

    // Dong bo cac manh vo
    for (_, shard, mut transform) in shard_query.iter_mut() {
        if let Some(rb) = sim.world.bodies.get(shard.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            transform.translation = Vec3::new(t.x, t.y, t.z);
            transform.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
        }
    }

    // Cap nhat mesh bien dang 3D truc tiep cho Bong Mem XPBD
    for mut vis in soft_vis_query.iter_mut() {
        *vis = if sim.world.soft_body.enabled {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
    }
    if sim.world.soft_body.enabled {
        let (sb_pos, sb_norm) = build_soft_body_buffers(&sim.world.soft_body);
        if let Some(mesh) = meshes.get_mut(&assets.soft_body_mesh) {
            mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, sb_pos);
            mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, sb_norm);
        }
    }

    // Dong bo cac hat nuoc SPH (doi mau bot trang khi ban nhanh)
    if sim.world.fluid.enabled {
        for (_, fp, mut transform, mut mat) in fluid_query.iter_mut() {
            if let Some(p) = sim.world.fluid.particles.get(fp.index) {
                transform.translation = Vec3::new(p.pos.x, p.pos.y, p.pos.z);
                if p.vel.norm() > 2.2 {
                    *mat = assets.fluid_splash_mat.clone();
                } else {
                    *mat = assets.fluid_calm_mat.clone();
                }
            }
        }
    }

    // Sinh mesh 3D cho cac khoi Sandbox (Vuong, Tron, Tam giac, Tru) moi vua tao
    let new_sandbox: Vec<_> = sim.world.pending_sandbox_spawns.drain(..).collect();
    for sp in new_sandbox {
        if let Some(rb) = sim.world.bodies.get(sp.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            let mesh = match sp.shape {
                PrimitiveShape::Cube => assets.prim_cube_mesh.clone(),
                PrimitiveShape::Sphere => assets.prim_sphere_mesh.clone(),
                PrimitiveShape::TrianglePrism => assets.prim_prism_mesh.clone(),
                PrimitiveShape::Cylinder => assets.prim_cylinder_mesh.clone(),
            };
            let mat = if sp.is_static {
                assets.mat_static_block.clone()
            } else {
                match sp.material {
                    PrimitiveMaterial::Wood => assets.mat_wood.clone(),
                    PrimitiveMaterial::Rubber => assets.mat_rubber.clone(),
                    PrimitiveMaterial::Steel => assets.mat_steel.clone(),
                    PrimitiveMaterial::Glass => assets.mat_glass.clone(),
                    PrimitiveMaterial::Foam => assets.mat_foam.clone(),
                }
            };
            commands.spawn((
                PbrBundle {
                    mesh,
                    material: mat,
                    transform: Transform {
                        translation: Vec3::new(t.x, t.y, t.z),
                        rotation: Quat::from_xyzw(r.i, r.j, r.k, r.w),
                        scale: Vec3::splat(sp.size),
                    },
                    ..default()
                },
                SandboxBodyEntity { handle: sp.handle },
            ));
        }
    }

    // Dong bo cac khoi Sandbox
    for (_, sb, mut transform) in sandbox_query.iter_mut() {
        if let Some(rb) = sim.world.bodies.get(sb.handle) {
            let t = rb.translation();
            let r = rb.rotation();
            transform.translation = Vec3::new(t.x, t.y, t.z);
            transform.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
        }
    }

    // Dong bo Banh xe 3D (vi tri + goc xoay omega + ban kinh)
    let wh = &sim.world.wheel;
    for (mut transform, mut vis) in wheel_query.iter_mut() {
        *vis = if wh.enabled {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        transform.translation = Vec3::new(wh.pos.x, wh.pos.y, wh.pos.z);
        transform.rotation = Quat::from_rotation_z(-wh.angle_rad);
        transform.scale = Vec3::new(wh.radius, wh.radius, 1.0);
    }

    // Dong bo Khoi Ten lua 6-DOF + 3 ngon lua phan luc dong
    let rk = &sim.world.rocket;
    for (mut transform, mut vis) in rocket_query.iter_mut() {
        *vis = if rk.enabled {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if let Some(rh) = rk.handle {
            if let Some(rb) = sim.world.bodies.get(rh) {
                let t = rb.translation();
                let r = rb.rotation();
                transform.translation = Vec3::new(t.x, t.y, t.z);
                transform.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
            }
        }
    }

    let flicker = 0.88 + 0.24 * (sim.world.time * 47.0).sin().abs();
    let main_ratio = if rk.enabled && !rk.fuel_empty && rk.main_max_thrust > 1.0 {
        (rk.current_main_thrust_n / rk.main_max_thrust).clamp(0.0, 1.0)
    } else {
        0.0
    };
    for (mut tf, mut vis) in flame_queries.p0().iter_mut() {
        if main_ratio > 0.02 {
            *vis = Visibility::Visible;
            let len_s = (0.35 + main_ratio * 1.15) * flicker;
            tf.scale = Vec3::new(0.75 + main_ratio * 0.4, len_s, 0.75 + main_ratio * 0.4);
            tf.translation = Vec3::new(0.0, -0.58 - 0.35 * len_s, 0.0);
        } else {
            *vis = Visibility::Hidden;
        }
    }

    let side_ratio = if rk.enabled && !rk.fuel_empty && rk.side_max_thrust > 1.0 {
        (rk.current_side_thrust_n / rk.side_max_thrust).clamp(-1.0, 1.0)
    } else {
        0.0
    };
    // Day sang phai (+X) -> ngon lua phun ra tu ong xa TRAI (-X)
    for (mut tf, mut vis) in flame_queries.p1().iter_mut() {
        if side_ratio > 0.03 {
            *vis = Visibility::Visible;
            let len_s = (0.35 + side_ratio * 1.1) * flicker;
            tf.scale = Vec3::new(0.8, len_s, 0.8);
            tf.translation = Vec3::new(-0.38 - 0.24 * len_s, rk.side_lever_arm_y, 0.0);
        } else {
            *vis = Visibility::Hidden;
        }
    }
    // Day sang trai (-X) -> ngon lua phun ra tu ong xa PHAI (+X)
    for (mut tf, mut vis) in flame_queries.p2().iter_mut() {
        if side_ratio < -0.03 {
            *vis = Visibility::Visible;
            let len_s = (0.35 + (-side_ratio) * 1.1) * flicker;
            tf.scale = Vec3::new(0.8, len_s, 0.8);
            tf.translation = Vec3::new(0.38 + 0.24 * len_s, rk.side_lever_arm_y, 0.0);
        } else {
            *vis = Visibility::Hidden;
        }
    }
}

fn draw_surface_ring(gizmos: &mut Gizmos, center: Vec3, normal: Vec3, radius: f32, color: Color) {
    let n = normal.normalize_or_zero();
    let ref_up = if n.y.abs() < 0.9 { Vec3::Y } else { Vec3::X };
    let u = n.cross(ref_up).normalize_or_zero();
    let v = n.cross(u).normalize_or_zero();

    let segments = 18;
    for i in 0..segments {
        let a0 = (i as f32 / segments as f32) * TAU;
        let a1 = ((i + 1) as f32 / segments as f32) * TAU;
        let p0 = center + (u * a0.cos() + v * a0.sin()) * radius;
        let p1 = center + (u * a1.cos() + v * a1.sin()) * radius;
        gizmos.line(p0, p1, color);
    }
}

fn draw_ground_ring(gizmos: &mut Gizmos, center: Vec3, radius: f32, color: Color) {
    draw_surface_ring(gizmos, center, Vec3::Y, radius, color);
}

fn draw_dashed_polyline(gizmos: &mut Gizmos, pts: &[Vec3], color: Color) {
    for (idx, pair) in pts.windows(2).enumerate() {
        if idx % 2 == 0 {
            gizmos.line(pair[0], pair[1], color);
        }
    }
}

/// Lop Mask hien thi truong gio thuc te 3D (Wind Shear + Turbulence) - xem duoc ca khi dung!
fn draw_wind_field_mask(gizmos: &mut Gizmos, sim: &SimState) {
    if !sim.show_wind_mask || sim.is_vacuum || !sim.enable_wind {
        return;
    }

    let t = sim.world.time;
    let xs = [-2.0_f32, 0.0, 2.0, 4.0, 6.0, 8.0, 10.0];
    let ys = [0.4_f32, 1.6, 3.0, 4.5];
    let zs = [-2.2_f32, 0.0, 2.2];

    for &x in &xs {
        for &y in &ys {
            for &z in &zs {
                let p = vector![x, y, z];
                let w = sim
                    .world
                    .cfd
                    .sample_velocity_trilinear(p)
                    .unwrap_or_else(|| sim.world.env.sample_wind_at(p, t));
                let speed = w.norm();
                if speed < 0.15 {
                    continue;
                }
                let start = Vec3::new(x, y, z);
                let arrow_vec = (Vec3::new(w.x, w.y, w.z) * 0.10).clamp_length_max(1.35);

                // To mau theo cuong do gio cuc bo: xanh lam (yeu sat san) -> vang -> do cam (gio giat manh)
                let norm_s = (speed / 16.0).clamp(0.0, 1.0);
                let color = if norm_s < 0.5 {
                    let u = norm_s * 2.0;
                    Color::srgba(0.15 + 0.35 * u, 0.65 + 0.25 * u, 0.95 - 0.35 * u, 0.42)
                } else {
                    let u = (norm_s - 0.5) * 2.0;
                    Color::srgba(0.50 + 0.50 * u, 0.90 - 0.45 * u, 0.60 - 0.45 * u, 0.55)
                };

                gizmos.arrow(start, start + arrow_vec, color);
            }
        }
    }

    // Highlight gio cuc bo ngay tai vi tri cua tung qua bong dang bat
    for (enabled, handle) in [
        (sim.enable_rubber, sim.rubber_handle),
        (sim.enable_glass, sim.glass_handle),
    ] {
        if !enabled {
            continue;
        }
        let Some(meta) = sim.world.meta.get(&handle) else {
            continue;
        };
        if meta.is_broken {
            continue;
        }
        let Some(rb) = sim.world.bodies.get(handle) else {
            continue;
        };
        let p = *rb.translation();
        let w = sim.world.env.sample_wind_at(p, t);
        if w.norm() > 0.15 {
            let start = Vec3::new(p.x, p.y + BALL_RADIUS + 0.06, p.z);
            let arrow_vec = (Vec3::new(w.x, w.y, w.z) * 0.14).clamp_length_max(1.8);
            gizmos.arrow(start, start + arrow_vec, Color::srgb(0.35, 0.95, 1.0));
        }
    }
}

/// Mo phong nhanh quy dao du bao NHIEU NHIP NAY (Custom Quy dao) dua tren dung bo luc dang chon:
/// Trong luc, Can khi Cd(Re), Gio 3D Shear/Turbulence, Magnus, Ac-si-met, Ma sat & Hunt-Crossley e(vn)
fn predict_custom_trajectory(
    sim: &SimState,
    p0: Vec3,
    v0: Vec3,
    mass: f32,
    base_e0: f32,
    visco_alpha: f32,
    ball_friction: f32,
    rolling_crr: f32,
) -> (Vec<Vec3>, Vec<(Vec3, Vec3)>) {
    let use_gravity = if sim.custom_traj_follow_live {
        sim.enable_gravity
    } else {
        sim.custom_traj_gravity
    };
    let use_drag = if sim.custom_traj_follow_live {
        sim.enable_drag && !sim.is_vacuum
    } else {
        sim.custom_traj_drag && sim.air_density > 0.0
    };
    let use_wind = if sim.custom_traj_follow_live {
        sim.enable_wind && !sim.is_vacuum
    } else {
        sim.custom_traj_wind && sim.air_density > 0.0
    };
    let use_magnus = if sim.custom_traj_follow_live {
        sim.enable_magnus && !sim.is_vacuum
    } else {
        sim.custom_traj_magnus && sim.air_density > 0.0
    };
    let use_buoyancy = if sim.custom_traj_follow_live {
        sim.enable_buoyancy && !sim.is_vacuum
    } else {
        sim.custom_traj_buoyancy && sim.air_density > 0.0
    };
    let use_friction = if sim.custom_traj_follow_live {
        sim.enable_friction
    } else {
        sim.custom_traj_friction
    };

    let m = mass.max(0.05);
    let r = BALL_RADIUS;
    let area = PI * r * r;
    let volume = (4.0 / 3.0) * PI * r * r * r;
    let factor = if sim.is_hollow_balls { 2.0 / 3.0 } else { 2.0 / 5.0 };
    let inertia = (factor * m * r * r).max(1e-5);
    let mu_air = sim.world.env.dynamic_viscosity();
    let eff_g = if use_gravity {
        Vec3::new(0.0, sim.gravity_y, 0.0)
    } else {
        Vec3::ZERO
    };

    let mut sample_env = crate::physics::environment::Environment {
        gravity: vector![0.0, sim.gravity_y, 0.0],
        air_density: if sim.custom_traj_follow_live && sim.is_vacuum {
            0.0
        } else {
            sim.air_density
        },
        temperature_c: sim.temperature_c,
        wind_velocity: {
            let rw = SimState::dir_from_angles(sim.wind_azimuth_deg, sim.wind_elevation_deg)
                * sim.wind_speed;
            vector![rw.x, rw.y, rw.z]
        },
        wind_flow_mode: sim.wind_flow_mode,
        enable_wind_shear: sim.enable_wind_shear,
        turbulence_intensity: sim.turbulence_intensity,
        vortex_center: sim.world.env.vortex_center,
        vortex_strength: sim.vortex_strength,
        vortex_radius: sim.vortex_radius,
        ground_youngs_modulus: sim.world.env.ground_youngs_modulus,
        ground_poisson_ratio: sim.world.env.ground_poisson_ratio,
        enable_gravity: use_gravity,
        enable_drag: use_drag,
        enable_wind: use_wind,
        enable_magnus: use_magnus,
        enable_buoyancy: use_buoyancy,
        enable_friction: use_friction,
    };
    if !use_wind {
        sample_env.enable_wind = false;
    }

    let dt = 0.008_f32;
    let max_steps = 800usize; // ~6.4 giay de ve nhieu nhip nay
    let max_bounces = sim.custom_traj_max_bounces.max(1);
    let mu_contact = (ball_friction + sim.ground_friction) * 0.5;

    let mut pos = p0;
    let mut vel = v0;
    let mut omega = Vec3::new(0.0, sim.spin_y_rad_s, sim.spin_z_rad_s);
    let mut bounces = 0usize;
    let mut pts = Vec::with_capacity(280);
    let mut bounce_markers: Vec<(Vec3, Vec3)> = Vec::new();
    pts.push(pos);

    for step in 1..=max_steps {
        let t = step as f32 * dt;
        let mut f_total = m * eff_g;

        let local_rho = sample_env.air_density_at(pos.y);
        if local_rho > 0.0 {
            if use_buoyancy {
                f_total += -local_rho * volume * eff_g;
            }
            let lw = sample_env.sample_wind_at(vector![pos.x, pos.y, pos.z], t);
            let local_wind = Vec3::new(lw.x, lw.y, lw.z);
            let v_rel = vel - local_wind;
            let speed = v_rel.length();

            if speed > 1e-4 {
                let re = (local_rho * speed * (2.0 * r)) / mu_air.max(1e-9);
                let cd = sphere_drag_coeff(re, sim.surface_roughness);

                if use_drag || use_wind {
                    let v_for_force = if use_drag { v_rel } else { -local_wind };
                    let sp = v_for_force.length();
                    if sp > 1e-4 {
                        f_total += -0.5 * local_rho * cd * area * sp * v_for_force;
                    }
                }

                if use_magnus {
                    let omega_mag = omega.length();
                    if omega_mag > 1e-3 {
                        let spin_ratio = (r * omega_mag) / speed;
                        let cl = (spin_ratio / (1.0 + spin_ratio)).min(0.5);
                        let lift_dir = (omega / omega_mag).cross(v_rel);
                        if lift_dir.length() > 1e-5 {
                            f_total += 0.5 * local_rho * area * cl * speed * lift_dir;
                        }
                    }
                }
            }

            if use_drag {
                let omega_mag = omega.length();
                if omega_mag > 1e-4 {
                    let spin_torque = -0.04 * local_rho * r.powi(5) * omega_mag * omega;
                    omega += (spin_torque / inertia) * dt;
                }
            }
        }

        // Ma sat lan khi ap sat mat san
        if use_friction && pos.y <= r + 0.015 && vel.y.abs() < 0.25 && eff_g.y < 0.0 {
            let horiz = Vec3::new(vel.x, 0.0, vel.z);
            let hsp = horiz.length();
            if hsp > 1e-3 {
                let n_mag = m * (-eff_g.y);
                f_total += -(rolling_crr * n_mag) * (horiz / hsp);
            }
        }

        vel += (f_total / m) * dt;
        pos += vel * dt;

        // Xu ly nay cham san (nhieu nhip nay lien tiep!)
        if pos.y <= r {
            pos.y = r;
            let vn = -vel.y;
            if vn > 0.14 {
                bounces += 1;
                bounce_markers.push((Vec3::new(pos.x, 0.015, pos.z), Vec3::Y));
                pts.push(pos);

                let e_ball = (base_e0 * (-visco_alpha * vn).exp()).clamp(0.0, 0.98);
                let e_eff = e_ball * sim.ground_restitution;
                let j_n = m * (1.0 + e_eff) * vn;
                vel.y = vn * e_eff;

                if use_friction {
                    // Xung luc ma sat tiep tuyen theo van toc diem tiep xuc v_patch
                    let v_patch = vel + omega.cross(Vec3::new(0.0, -r, 0.0));
                    let v_tang = Vec3::new(v_patch.x, 0.0, v_patch.z);
                    let vt_mag = v_tang.length();
                    if vt_mag > 1e-4 {
                        let j_stick = vt_mag / (1.0 / m + (r * r) / inertia);
                        let j_t = (mu_contact * j_n).min(j_stick);
                        let t_dir = v_tang / vt_mag;
                        vel -= (j_t / m) * t_dir;
                        omega += Vec3::new(0.0, -r, 0.0).cross(-j_t * t_dir) / inertia;
                    }
                }

                if bounces >= max_bounces {
                    break;
                }
            } else {
                vel.y = 0.0;
                if vel.length() < 0.15 {
                    pts.push(pos);
                    break;
                }
            }
        }

        // Xu ly nay cham tuong chan be tong (neu Map co tuong)
        if let Some(wx) = sim.world.wall_x {
            if pos.x >= wx - r && pos.y < 4.4 && pos.z.abs() < 2.6 && vel.x > 0.0 {
                pos.x = wx - r;
                let vn = vel.x;
                bounces += 1;
                bounce_markers.push((Vec3::new(wx - 0.015, pos.y, pos.z), -Vec3::X));
                pts.push(pos);

                let e_ball = (base_e0 * (-visco_alpha * vn).exp()).clamp(0.0, 0.98);
                let e_eff = e_ball * sim.ground_restitution;
                vel.x = -vn * e_eff;
                if use_friction {
                    vel.y *= (1.0 - mu_contact * 0.25).clamp(0.4, 1.0);
                    vel.z *= (1.0 - mu_contact * 0.25).clamp(0.4, 1.0);
                }

                if bounces >= max_bounces {
                    break;
                }
            }
        }

        if (pos - p0).length() > 30.0 {
            pts.push(pos);
            break;
        }

        if step % 3 == 0 {
            pts.push(pos);
        }
    }

    (pts, bounce_markers)
}

fn draw_reference_trajectories(gizmos: &mut Gizmos, sim: &SimState) {
    let j = sim.throw_impulse_vector();

    let configs = [
        (
            sim.enable_rubber,
            Vec3::new(0.0, sim.start_height, -0.65),
            j / sim.rubber_mass.max(0.01),
            sim.rubber_mass,
            sim.rubber_restitution,
            0.035_f32,
            sim.rubber_friction,
            0.018_f32,
            Color::srgba(0.75, 0.90, 0.80, 0.65),
            Color::srgba(0.95, 0.82, 0.28, 0.85),
        ),
        (
            sim.enable_glass,
            Vec3::new(0.0, sim.start_height, 0.65),
            j / sim.glass_mass.max(0.01),
            sim.glass_mass,
            sim.glass_restitution,
            0.025_f32,
            sim.glass_friction,
            0.004_f32,
            Color::srgba(0.75, 0.84, 0.96, 0.65),
            Color::srgba(1.0, 0.68, 0.20, 0.85),
        ),
    ];

    for (
        enabled,
        p0,
        v0,
        mass,
        e0,
        alpha,
        fric,
        crr,
        no_force_color,
        custom_color,
    ) in configs
    {
        if !enabled {
            continue;
        }
        if sim.show_no_force_line && v0.length() > 0.05 {
            let max_dist = 15.0;
            let step_len = 0.35;
            let dir = v0.normalize();
            let steps = (max_dist / step_len) as usize;
            let mut pts = Vec::with_capacity(steps + 1);
            for i in 0..=steps {
                let p = p0 + dir * (i as f32 * step_len);
                if p.y < BALL_RADIUS {
                    break;
                }
                pts.push(p);
            }
            draw_dashed_polyline(gizmos, &pts, no_force_color);
        }

        if sim.show_custom_trajectory {
            let (pts, markers) =
                predict_custom_trajectory(sim, p0, v0, mass, e0, alpha, fric, crr);
            draw_dashed_polyline(gizmos, &pts, custom_color);
            for (b_pos, b_norm) in markers {
                draw_surface_ring(gizmos, b_pos, b_norm, 0.11, custom_color);
            }
        }
    }
}

pub fn draw_gizmos_system(mut gizmos: Gizmos, sim: NonSend<SimState>) {
    if sim.show_grid {
        // San da co texture luoi chong rang cua 1m/0.25m, chi ve them duong nhan 5m + truc XYZ
        let half = 15;
        let y = 0.008;
        for i in (-half..=half).step_by(5) {
            let f = i as f32;
            let color = Color::srgba(0.36, 0.46, 0.60, 0.35);
            gizmos.line(
                Vec3::new(f, y, -half as f32),
                Vec3::new(f, y, half as f32),
                color,
            );
            gizmos.line(
                Vec3::new(-half as f32, y, f),
                Vec3::new(half as f32, y, f),
                color,
            );
        }

        gizmos.arrow(
            Vec3::new(0.0, 0.015, 0.0),
            Vec3::new(2.0, 0.015, 0.0),
            Color::srgb(0.95, 0.28, 0.28),
        );
        gizmos.arrow(
            Vec3::new(0.0, 0.015, 0.0),
            Vec3::new(0.0, 2.01, 0.0),
            Color::srgb(0.28, 0.92, 0.42),
        );
        gizmos.arrow(
            Vec3::new(0.0, 0.015, 0.0),
            Vec3::new(0.0, 0.015, 2.0),
            Color::srgb(0.30, 0.62, 1.0),
        );
    }

    // Ve khung vien thanh be nuoc SPH de de quan sat
    if sim.world.fluid.enabled {
        let a = sim.world.fluid.pool_min;
        let b = sim.world.fluid.pool_max;
        let rim = Color::srgba(0.45, 0.82, 1.0, 0.7);
        let p00 = Vec3::new(a.x, b.y, a.z);
        let p10 = Vec3::new(b.x, b.y, a.z);
        let p11 = Vec3::new(b.x, b.y, b.z);
        let p01 = Vec3::new(a.x, b.y, b.z);
        gizmos.line(p00, p10, rim);
        gizmos.line(p10, p11, rim);
        gizmos.line(p11, p01, rim);
        gizmos.line(p01, p00, rim);
    }

    // Lop Mask truong gio thuc te 3D (xem duoc ca khi dung)
    draw_wind_field_mask(&mut gizmos, &sim);

    // Mo phong Fusion khi dong hoc CFD: duong dong khi uon quanh than Ten lua / Drone + xoay canh quat
    draw_cfd_flow_fusion(&mut gizmos, &sim);

    // Duong quy dao tham chieu (Khong luc & Chi trong luc)
    draw_reference_trajectories(&mut gizmos, &sim);

    // Mui ten Luc nem F_nem tai diem xuat phat (co vong danh dau diem nem de nhin ro)
    if sim.show_throw_vector {
        let f_throw = sim.throw_force_vector();
        let f_vis = scale_force_vis(f_throw, 0.85, 2.6);
        if f_vis.length() > 0.05 {
            let throw_col = Color::srgb(0.68, 0.48, 1.0);
            if sim.enable_rubber {
                let p_rubber = Vec3::new(0.0, sim.start_height, -0.65);
                draw_surface_ring(&mut gizmos, p_rubber, Vec3::Z, 0.16, throw_col);
                gizmos.arrow(p_rubber, p_rubber + f_vis, throw_col);
            }
            if sim.enable_glass {
                let p_glass = Vec3::new(0.0, sim.start_height, 0.65);
                draw_surface_ring(&mut gizmos, p_glass, Vec3::Z, 0.16, throw_col);
                gizmos.arrow(p_glass, p_glass + f_vis, throw_col);
            }
            if sim.enable_soft_body && !sim.enable_rubber && !sim.enable_glass {
                let p_soft = Vec3::new(0.0, sim.start_height, 0.0);
                draw_surface_ring(&mut gizmos, p_soft, Vec3::Z, 0.18, throw_col);
                gizmos.arrow(p_soft, p_soft + f_vis, throw_col);
            }
        }
    }

    // Day du vector luc, gia toc & van toc tren tung qua bong dang bat
    if sim.show_vectors {
        for (enabled, handle) in [
            (sim.enable_rubber, sim.rubber_handle),
            (sim.enable_glass, sim.glass_handle),
        ] {
            if !enabled {
                continue;
            }
            let Some(meta) = sim.world.meta.get(&handle) else {
                continue;
            };
            if meta.is_broken {
                continue;
            }
            let Some(rb) = sim.world.bodies.get(handle) else {
                continue;
            };
            let t = rb.translation();
            let pos = Vec3::new(t.x, t.y, t.z);

            if meta.is_glass && meta.damage > 0.05 {
                draw_ground_ring(
                    &mut gizmos,
                    pos,
                    BALL_RADIUS * (1.25 + meta.damage * 0.35),
                    Color::srgb(1.0, 0.55 * (1.0 - meta.damage), 0.15),
                );
            }

            // 1. Trong luc Fg (do tham, huong xuong - luon nam tren mat dat)
            let fg = Vec3::new(
                meta.gravity_force.x,
                meta.gravity_force.y,
                meta.gravity_force.z,
            );
            if fg.length() > 0.01 {
                let (s, e) = above_ground_arrow(
                    pos + Vec3::new(0.06, 0.0, 0.0),
                    scale_force_vis(fg, 0.50, 1.5),
                );
                gizmos.arrow(s, e, Color::srgb(0.95, 0.30, 0.30));
            }

            // 2. Phan luc phap tuyen N (xanh lam sang, dung dinh trong frame de khong bi mat khi nay)
            let fn_vec = Vec3::new(
                meta.display_normal_force.x,
                meta.display_normal_force.y,
                meta.display_normal_force.z,
            );
            if fn_vec.length() > 0.05 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(fn_vec, 0.50, 2.0),
                    Color::srgb(0.32, 0.92, 1.0),
                );
            }

            // 3. Luc ma sat lan / truot Fms (cam, tai day bong nguoc chieu chuyen dong)
            let f_ms = Vec3::new(
                meta.display_friction_force.x,
                meta.display_friction_force.y,
                meta.display_friction_force.z,
            );
            if f_ms.length() > 0.005 {
                let contact_base = Vec3::new(pos.x, (pos.y - BALL_RADIUS).max(0.02), pos.z);
                gizmos.arrow(
                    contact_base,
                    contact_base + scale_force_vis(f_ms, 0.45, 1.7),
                    Color::srgb(1.0, 0.52, 0.20),
                );
            }

            // 4. Luc gio & can khong khi Fd (hong tim)
            let fd = Vec3::new(meta.drag_force.x, meta.drag_force.y, meta.drag_force.z);
            if fd.length() > 0.005 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(fd, 0.42, 1.8),
                    Color::srgb(0.95, 0.35, 0.85),
                );
            }

            // 5. Luc day Ac-si-met Fb (xanh bac ha, huong len)
            let fb = Vec3::new(
                meta.buoyancy_force.x,
                meta.buoyancy_force.y,
                meta.buoyancy_force.z,
            );
            if fb.length() > 0.002 {
                let offset = Vec3::new(0.04, 0.0, 0.0);
                gizmos.arrow(
                    pos + offset,
                    pos + offset + scale_force_vis(fb, 0.38, 1.1),
                    Color::srgb(0.45, 0.95, 0.72),
                );
            }

            // 6. Luc Magnus Fm (vang chanh)
            let fm = Vec3::new(
                meta.magnus_force.x,
                meta.magnus_force.y,
                meta.magnus_force.z,
            );
            if fm.length() > 0.005 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(fm, 0.45, 1.8),
                    Color::srgb(0.95, 0.95, 0.25),
                );
            }

            // 7. Luc nuoc SPH F_nuoc (xanh duong dam)
            let f_fl = Vec3::new(meta.fluid_force.x, meta.fluid_force.y, meta.fluid_force.z);
            if f_fl.length() > 0.05 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(f_fl, 0.48, 1.8),
                    Color::srgb(0.20, 0.58, 1.0),
                );
            }

            // 8. Gia toc A (vang cam nhat) & Van toc V (xanh ngoc)
            if sim.is_running || sim.world.time > 0.0 {
                let a = Vec3::new(
                    meta.acceleration.x,
                    meta.acceleration.y,
                    meta.acceleration.z,
                );
                if a.length() > 0.2 {
                    gizmos.arrow(
                        pos,
                        pos + scale_force_vis(a, 0.36, 1.4),
                        Color::srgba(1.0, 0.80, 0.35, 0.85),
                    );
                }

                let v = rb.linvel();
                let v_vis = (Vec3::new(v.x, v.y, v.z) * 0.14).clamp_length_max(2.3);
                if v_vis.length() > 0.06 {
                    gizmos.arrow(pos, pos + v_vis, Color::srgba(0.25, 0.92, 0.72, 0.80));
                }
            }
        }

        // Vector luc tren Bong Mem XPBD (Fg, Fd, V)
        if sim.world.soft_body.enabled {
            let sb = &sim.world.soft_body;
            let c = sb.center();
            let pos = Vec3::new(c.x, c.y, c.z);
            let eff_g = sim.world.env.effective_gravity();
            let fg = Vec3::new(eff_g.x, eff_g.y, eff_g.z) * sb.total_mass;
            if fg.length() > 0.05 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(fg, 0.45, 1.5),
                    Color::srgb(0.92, 0.30, 0.30),
                );
            }
            let fd = Vec3::new(
                sb.last_drag_force.x,
                sb.last_drag_force.y,
                sb.last_drag_force.z,
            );
            if fd.length() > 0.01 {
                gizmos.arrow(
                    pos,
                    pos + scale_force_vis(fd, 0.42, 1.6),
                    Color::srgb(0.95, 0.35, 0.85),
                );
            }
            let v = sb.average_velocity();
            let v_vis = (Vec3::new(v.x, v.y, v.z) * 0.14).clamp_length_max(2.2);
            if v_vis.length() > 0.06 {
                gizmos.arrow(pos, pos + v_vis, Color::srgba(0.25, 0.92, 0.72, 0.80));
            }
        }
    }

    // Vet quy dao thuc te 3D (Cao su, Thuy tinh, XPBD)
    if sim.show_trails {
        for pair in sim.rubber_trail.windows(2) {
            gizmos.line(pair[0], pair[1], Color::srgba(0.28, 0.88, 0.52, 0.92));
        }
        for pair in sim.glass_trail.windows(2) {
            gizmos.line(pair[0], pair[1], Color::srgba(0.38, 0.82, 1.0, 0.92));
        }
        for pair in sim.soft_trail.windows(2) {
            gizmos.line(pair[0], pair[1], Color::srgba(0.95, 0.50, 0.38, 0.85));
        }
        for pair in sim.rocket_trail.windows(2) {
            gizmos.line(pair[0], pair[1], Color::srgba(1.0, 0.68, 0.22, 0.90));
        }
    }

    // Diem cham: Bieu do luc tu do (FBD) dung chieu theo phap tuyen be mat n:
    // - Phan luc N: tu diem cham huong theo +n (+Y voi san, -X voi tuong)
    // - Trong luc Fg: tu tam bong huong thang xuong -Y
    // - Ma sat Fms: tu diem cham, tiep tuyen mat san/tuong, nguoc chieu truot v_patch
    // - Gio / Can khi Fd: tu tam bong theo dung chieu drag_force
    if sim.show_impacts {
        for imp in &sim.world.impacts {
            let normal = Vec3::new(
                imp.surface_normal.x,
                imp.surface_normal.y,
                imp.surface_normal.z,
            )
            .normalize_or_zero();
            let normal = if normal.length_squared() < 0.1 {
                Vec3::Y
            } else {
                normal
            };

            let contact = Vec3::new(imp.point.x, imp.point.y, imp.point.z) + normal * 0.015;
            let ball_center = Vec3::new(imp.ball_center.x, imp.ball_center.y, imp.ball_center.z);
            let ring_color = if imp.caused_fracture {
                Color::srgb(1.0, 0.25, 0.25)
            } else if imp.is_glass {
                Color::srgb(0.38, 0.82, 1.0)
            } else {
                Color::srgb(0.30, 0.90, 0.52)
            };

            let ring_r = (0.14 + imp.impulse * 0.012).clamp(0.14, 0.52);
            draw_surface_ring(&mut gizmos, contact, normal, ring_r, ring_color);
            if imp.caused_fracture {
                draw_surface_ring(&mut gizmos, contact, normal, ring_r * 1.45, ring_color);
            }

            // 1. Phan luc phap tuyen N (huong theo +normal day bong bat ra)
            let rebound_len = (imp.impulse * 0.065).clamp(0.28, 2.0);
            let rebound_color = if imp.caused_fracture {
                Color::srgb(1.0, 0.28, 0.28)
            } else {
                Color::srgb(0.32, 0.92, 1.0)
            };
            gizmos.arrow(contact, contact + normal * rebound_len, rebound_color);

            // 2. Trong luc Fg tai thoi diem va cham (dat ngay ben canh N, chi THANG XUONG cham san, 100% tren mat dat)
            let fg = Vec3::new(
                imp.gravity_force.x,
                imp.gravity_force.y,
                imp.gravity_force.z,
            );
            if fg.length() > 0.05 {
                let side_offset = Vec3::new(0.0, 0.0, 0.08);
                let (s, e) = above_ground_arrow(
                    ball_center + side_offset,
                    scale_force_vis(fg, 0.55, 1.25),
                );
                gizmos.arrow(s, e, Color::srgb(0.95, 0.30, 0.30));
            }

            // 3. Huong lao toi (tu luc nem & roi) cam vao diem cham (tim xanh)
            let vin = Vec3::new(imp.incoming_vel.x, imp.incoming_vel.y, imp.incoming_vel.z);
            if vin.length() > 0.2 {
                let vin_dir = vin.normalize();
                let vin_len = (0.45 + vin.length() * 0.07).clamp(0.55, 1.45);
                let start = contact - vin_dir * vin_len;
                let (s, e) = above_ground_arrow(start, vin_dir * vin_len);
                gizmos.arrow(s, e, Color::srgb(0.68, 0.48, 1.0));
            }

            // 4. Luc ma sat tiep xuc Fms (tai diem cham, tiep tuyen mat tiep xuc, nguoc chieu truot)
            if imp.friction_force_n > 0.5 {
                let fdir = Vec3::new(
                    imp.friction_dir.x,
                    imp.friction_dir.y,
                    imp.friction_dir.z,
                );
                if fdir.length() > 0.01 {
                    let fric_vec = fdir.normalize() * imp.friction_force_n;
                    let (s, e) = above_ground_arrow(
                        contact + normal * 0.03,
                        scale_force_vis(fric_vec, 0.50, 1.45),
                    );
                    gizmos.arrow(s, e, Color::srgb(1.0, 0.52, 0.20));
                }
            }

            // 5. Luc gio / can khong khi Fd tai thoi diem cham (nang len tren san de khong bi che)
            let fw = Vec3::new(
                imp.wind_drag_force.x,
                imp.wind_drag_force.y,
                imp.wind_drag_force.z,
            );
            if fw.length() > 0.005 {
                let (s, e) = above_ground_arrow(
                    ball_center + Vec3::Y * 0.14,
                    scale_force_vis(fw, 0.50, 1.40),
                );
                gizmos.arrow(s, e, Color::srgb(0.95, 0.35, 0.85));
            }
        }
    }

    // Vet truot lop (skid marks) & cac vector luc tai vet tiep xuc banh xe
    for &(a, b) in &sim.wheel_skid_marks {
        gizmos.line(a, b, Color::srgba(0.95, 0.38, 0.18, 0.85));
        gizmos.line(
            a + Vec3::new(0.0, 0.0, 0.06),
            b + Vec3::new(0.0, 0.0, 0.06),
            Color::srgba(0.95, 0.38, 0.18, 0.85),
        );
        gizmos.line(
            a + Vec3::new(0.0, 0.0, -0.06),
            b + Vec3::new(0.0, 0.0, -0.06),
            Color::srgba(0.95, 0.38, 0.18, 0.85),
        );
    }

    if sim.show_vectors && sim.world.wheel.enabled {
        let wh = &sim.world.wheel;
        let hub = Vec3::new(wh.pos.x, wh.pos.y, wh.pos.z);
        let patch = Vec3::new(wh.pos.x, (wh.pos.y - wh.radius).max(0.02), wh.pos.z);

        // 1. Trong luc Fg cua banh xe (do, luon nam phia tren mat duong)
        let eff_g = sim.world.env.effective_gravity();
        let fg = Vec3::new(eff_g.x, eff_g.y, eff_g.z) * wh.mass;
        if fg.length() > 0.5 {
            let (s, e) = above_ground_arrow(
                hub + Vec3::new(0.0, 0.0, 0.14),
                scale_force_vis(fg, 0.55, 1.6),
            );
            gizmos.arrow(s, e, Color::srgb(0.95, 0.30, 0.30));
        }

        // 2. Phan luc phap tuyen Fz tu mat duong len lop (xanh lam)
        if wh.normal_force_n > 1.0 {
            let fz = Vec3::Y * wh.normal_force_n;
            gizmos.arrow(
                patch,
                patch + scale_force_vis(fz, 0.50, 1.8),
                Color::srgb(0.32, 0.92, 1.0),
            );
        }

        // 3. Luc bam / keo / phanh Pacejka Fx tai vet tiep xuc (xanh la = keo, do = phanh)
        if wh.traction_force_x.abs() > 0.5 {
            let fx = Vec3::X * wh.traction_force_x;
            let col = if wh.traction_force_x >= 0.0 {
                Color::srgb(0.30, 0.95, 0.45)
            } else {
                Color::srgb(1.0, 0.30, 0.30)
            };
            gizmos.arrow(
                patch + Vec3::Y * 0.04,
                patch + Vec3::Y * 0.04 + scale_force_vis(fx, 0.50, 2.2),
                col,
            );
        }

        // 4. Ma sat lan F_rr (cam)
        if wh.rolling_res_force_x.abs() > 0.05 {
            let frr = Vec3::X * wh.rolling_res_force_x;
            gizmos.arrow(
                patch + Vec3::Y * 0.09,
                patch + Vec3::Y * 0.09 + scale_force_vis(frr, 0.42, 1.2),
                Color::srgb(1.0, 0.55, 0.20),
            );
        }

        // 5. Luc can gio Fd len banh xe (hong tim)
        let fd = Vec3::new(
            wh.aero_drag_force.x,
            wh.aero_drag_force.y,
            wh.aero_drag_force.z,
        );
        if fd.length() > 0.05 {
            gizmos.arrow(
                hub,
                hub + scale_force_vis(fd, 0.42, 1.4),
                Color::srgb(0.95, 0.35, 0.85),
            );
        }

        // 6. Luc nuoc SPH F_nuoc len banh xe (xanh duong)
        let ff = Vec3::new(wh.fluid_force.x, wh.fluid_force.y, wh.fluid_force.z);
        if ff.length() > 0.1 {
            gizmos.arrow(
                hub,
                hub + scale_force_vis(ff, 0.45, 1.5),
                Color::srgb(0.20, 0.58, 1.0),
            );
        }

        // 7. Van toc V cua banh xe (xanh ngoc)
        let v = Vec3::new(wh.vel.x, wh.vel.y, wh.vel.z);
        if v.length() > 0.1 {
            gizmos.arrow(
                hub + Vec3::Y * (wh.radius + 0.05),
                hub + Vec3::Y * (wh.radius + 0.05) + (v * 0.15).clamp_length_max(2.0),
                Color::srgba(0.25, 0.92, 0.72, 0.85),
            );
        }
    }

    // Vector luc tren Khoi Ten lua 6-DOF (T_duoi, T_ngang, Fg, Fd, V) + Vong muc tieu do cao
    if sim.world.rocket.enabled {
        let rk = &sim.world.rocket;
        if let Some(rh) = rk.handle {
            if let Some(rb) = sim.world.bodies.get(rh) {
                let t = rb.translation();
                let pos = Vec3::new(t.x, t.y, t.z);

                if rk.enable_altitude_hold || rk.enable_position_hold_x {
                    let tx = if rk.enable_position_hold_x {
                        rk.target_x
                    } else {
                        pos.x
                    };
                    let ty = if rk.enable_altitude_hold {
                        rk.target_altitude
                    } else {
                        pos.y
                    };
                    draw_ground_ring(
                        &mut gizmos,
                        Vec3::new(tx, ty, pos.z),
                        0.45,
                        Color::srgba(1.0, 0.82, 0.30, 0.55),
                    );
                }

                if sim.show_vectors {
                    let tm = Vec3::new(
                        rk.current_main_vec.x,
                        rk.current_main_vec.y,
                        rk.current_main_vec.z,
                    );
                    if tm.length() > 1.0 {
                        gizmos.arrow(
                            pos,
                            pos + scale_force_vis(tm, 0.65, 2.4),
                            Color::srgb(1.0, 0.72, 0.18),
                        );
                    }

                    let ts = Vec3::new(
                        rk.current_side_vec.x,
                        rk.current_side_vec.y,
                        rk.current_side_vec.z,
                    );
                    if ts.length() > 1.0 {
                        gizmos.arrow(
                            pos,
                            pos + scale_force_vis(ts, 0.60, 2.1),
                            Color::srgb(0.32, 0.92, 1.0),
                        );
                    }

                    let fg = Vec3::new(
                        rk.current_gravity_vec.x,
                        rk.current_gravity_vec.y,
                        rk.current_gravity_vec.z,
                    );
                    if fg.length() > 0.5 {
                        let (s, e) = above_ground_arrow(
                            pos + Vec3::new(0.0, 0.0, 0.34),
                            scale_force_vis(fg, 0.55, 1.8),
                        );
                        gizmos.arrow(s, e, Color::srgb(0.95, 0.30, 0.30));
                    }

                    let fd = Vec3::new(
                        rk.current_drag_vec.x,
                        rk.current_drag_vec.y,
                        rk.current_drag_vec.z,
                    );
                    if fd.length() > 0.1 {
                        gizmos.arrow(
                            pos,
                            pos + scale_force_vis(fd, 0.50, 1.6),
                            Color::srgb(0.95, 0.35, 0.85),
                        );
                    }

                    let v = rb.linvel();
                    let v_vec = Vec3::new(v.x, v.y, v.z);
                    if v_vec.length() > 0.15 {
                        gizmos.arrow(
                            pos,
                            pos + (v_vec * 0.16).clamp_length_max(2.2),
                            Color::srgba(0.25, 0.92, 0.72, 0.85),
                        );
                    }
                }
            }
        }

        // Quy dao & Vector luc tren Drone 4 canh (4 luc day canh M1..M4 + Fg + Fd + Lift + V)
        if sim.show_trails && sim.enable_drone && sim.drone_trail.len() > 1 {
            gizmos.linestrip(sim.drone_trail.clone(), Color::srgb(0.32, 0.90, 1.0));
        }
        if sim.world.drone.enabled {
            let dr = &sim.world.drone;
            if let Some(dh) = dr.handle {
                if let Some(rb) = sim.world.bodies.get(dh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);

                    // 4 vector luc nang tai tung dong co M0..M3
                    for i in 0..4 {
                        let mpos = Vec3::new(
                            dr.motor_world_positions[i].x,
                            dr.motor_world_positions[i].y,
                            dr.motor_world_positions[i].z,
                        );
                        let tv = Vec3::new(
                            dr.motor_thrust_vecs[i].x,
                            dr.motor_thrust_vecs[i].y,
                            dr.motor_thrust_vecs[i].z,
                        );
                        if tv.length() > 0.2 {
                            let col = if dr.failed_motor == Some(i) {
                                Color::srgb(0.95, 0.25, 0.25)
                            } else {
                                Color::srgb(0.28, 0.92, 1.0)
                            };
                            gizmos.arrow(mpos, mpos + scale_force_vis(tv, 0.28, 1.2), col);
                        }
                    }

                    let fg = Vec3::new(
                        dr.current_gravity_vec.x,
                        dr.current_gravity_vec.y,
                        dr.current_gravity_vec.z,
                    );
                    if fg.length() > 0.5 {
                        let (s, e) = above_ground_arrow(pos, scale_force_vis(fg, 0.45, 1.35));
                        gizmos.arrow(s, e, Color::srgb(0.95, 0.30, 0.30));
                    }

                    let fd = Vec3::new(
                        dr.current_drag_vec.x,
                        dr.current_drag_vec.y,
                        dr.current_drag_vec.z,
                    );
                    if fd.length() > 0.08 {
                        gizmos.arrow(
                            pos,
                            pos + scale_force_vis(fd, 0.42, 1.45),
                            Color::srgb(0.95, 0.35, 0.85),
                        );
                    }

                    let v = rb.linvel();
                    let v_vec = Vec3::new(v.x, v.y, v.z);
                    if v_vec.length() > 0.15 {
                        gizmos.arrow(
                            pos,
                            pos + (v_vec * 0.16).clamp_length_max(1.8),
                            Color::srgba(0.25, 0.95, 0.72, 0.85),
                        );
                    }
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // QUY DAO, TRONG TAM CoM, CHAM SAN 2 BAN CHAN & 14 KHOP MICRODUCK
    // -------------------------------------------------------------------------
    if sim.show_trails && sim.enable_duck && sim.duck_trail.len() > 1 {
        gizmos.linestrip(sim.duck_trail.clone(), Color::srgb(1.0, 0.62, 0.16));
    }
    if sim.world.duck.enabled {
        let dk = &sim.world.duck;
        let s = dk.cfg.scale.max(0.25);
        let com = Vec3::new(dk.com_world_pos.x, dk.com_world_pos.y, dk.com_world_pos.z);
        let com_proj = Vec3::new(com.x, 0.008, com.z);

        // Hinh chieu trong tam CoM xuong mat san (de danh gia vung da giac chan de / can bang 2 chan)
        gizmos.line(com, com_proj, Color::srgba(1.0, 0.78, 0.22, 0.65));
        draw_ground_ring(
            &mut gizmos,
            com_proj,
            (0.018 * s).max(0.012),
            Color::srgba(1.0, 0.78, 0.22, 0.90),
        );

        // Vong trang thai cham san cua ban chan trai & phai
        for (foot_p, in_contact) in [
            (dk.left_foot_pos, dk.left_foot_in_contact),
            (dk.right_foot_pos, dk.right_foot_in_contact),
        ] {
            let col = if in_contact {
                Color::srgba(0.22, 0.92, 0.48, 0.85)
            } else {
                Color::srgba(0.55, 0.65, 0.78, 0.35)
            };
            draw_ground_ring(
                &mut gizmos,
                Vec3::new(foot_p.x, 0.006, foot_p.z),
                (0.036 * s).max(0.022),
                col,
            );
        }

        // Vong muc tieu bay khi dang o che do Bay ten lua
        if dk.mode == crate::physics::robotics::duck_rocket::DuckControlMode::JetpackFlight
            && (dk.cfg.enable_altitude_hold || dk.cfg.enable_position_hold)
        {
            let tx = if dk.cfg.enable_position_hold {
                dk.cfg.target_x_m
            } else {
                com.x
            };
            let ty = if dk.cfg.enable_altitude_hold {
                dk.cfg.target_y_m
            } else {
                com.y
            };
            let tz = if dk.cfg.enable_position_hold {
                dk.cfg.target_z_m
            } else {
                com.z
            };
            draw_ground_ring(
                &mut gizmos,
                Vec3::new(tx, ty, tz),
                (0.18 * s).max(0.12),
                Color::srgba(1.0, 0.72, 0.22, 0.62),
            );
        }

        if sim.show_vectors {
            // 4 vector luc day thuc tai 4 ong ten lua (2 chan cyan xoay theo khop chan + 2 lung cam vang)
            for i in 0..4 {
                let p = Vec3::new(
                    dk.thruster_world_pos[i].x,
                    dk.thruster_world_pos[i].y,
                    dk.thruster_world_pos[i].z,
                );
                let fv = Vec3::new(
                    dk.thruster_world_force[i].x,
                    dk.thruster_world_force[i].y,
                    dk.thruster_world_force[i].z,
                );
                if fv.length() > 0.08 {
                    let col = if dk.failed_thruster == Some(i) {
                        Color::srgb(0.95, 0.25, 0.25)
                    } else if i < 2 {
                        Color::srgb(0.26, 0.90, 1.0)
                    } else {
                        Color::srgb(1.0, 0.64, 0.16)
                    };
                    let arrow = scale_force_vis(fv, 0.12 * s, 0.45 * s);
                    gizmos.arrow(p, p + arrow, col);
                }
            }

            // Hien thi truc xoay 14 khop + mau theo muc tai mo-men PID
            for j in &dk.joints {
                if let Some(&ch) = dk.link_handles.get(j.child_link_idx) {
                    if let Some(rb) = sim.world.bodies.get(ch) {
                        let p = rb.translation();
                        let pos = Vec3::new(p.x, p.y, p.z);
                        let axis_w = rb.rotation() * vector![0.0, 0.0, 1.0];
                        let half_a = Vec3::new(axis_w.x, axis_w.y, axis_w.z) * (0.016 * s);
                        let col = if j.disabled {
                            Color::srgb(0.95, 0.22, 0.22)
                        } else if j.torque_saturated {
                            Color::srgb(1.0, 0.56, 0.14)
                        } else {
                            Color::srgba(0.28, 0.88, 1.0, 0.85)
                        };
                        gizmos.line(pos - half_a, pos + half_a, col);
                    }
                }
            }

            if let Some(dh) = dk.handle {
                if let Some(rb) = sim.world.bodies.get(dh) {
                    let t = rb.translation();
                    let pos = Vec3::new(t.x, t.y, t.z);

                    let fg = Vec3::new(
                        dk.current_gravity_vec.x,
                        dk.current_gravity_vec.y,
                        dk.current_gravity_vec.z,
                    );
                    if fg.length() > 0.1 {
                        let (st, en) =
                            above_ground_arrow(com, scale_force_vis(fg, 0.10 * s, 0.32 * s));
                        gizmos.arrow(st, en, Color::srgb(0.95, 0.30, 0.30));
                    }

                    let fd = Vec3::new(
                        dk.current_drag_vec.x,
                        dk.current_drag_vec.y,
                        dk.current_drag_vec.z,
                    );
                    if fd.length() > 0.02 {
                        gizmos.arrow(
                            pos,
                            pos + scale_force_vis(fd, 0.08 * s, 0.28 * s),
                            Color::srgb(0.95, 0.35, 0.85),
                        );
                    }

                    let v = rb.linvel();
                    let v_vec = Vec3::new(v.x, v.y, v.z);
                    if v_vec.length() > 0.08 {
                        gizmos.arrow(
                            pos,
                            pos + (v_vec * 0.18).clamp_length_max(0.8),
                            Color::srgba(0.25, 0.95, 0.72, 0.85),
                        );
                    }
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // GAZEBO SANDBOX GIZMOS: BONG MA DAT KHOI (GHOST) + VIEN SANG VAT DANG CAM
    // -------------------------------------------------------------------------
    if sim.place_mode_active {
        if let Some(gp) = sim.ghost_place_pos {
            let s = sim.spawn_size;
            let h = s * 0.5;
            let col = Color::srgb(0.32, 0.92, 1.0);
            match sim.spawn_shape {
                PrimitiveShape::Cube => {
                    let c = [
                        gp + Vec3::new(-h, -h, -h),
                        gp + Vec3::new(h, -h, -h),
                        gp + Vec3::new(h, -h, h),
                        gp + Vec3::new(-h, -h, h),
                        gp + Vec3::new(-h, h, -h),
                        gp + Vec3::new(h, h, -h),
                        gp + Vec3::new(h, h, h),
                        gp + Vec3::new(-h, h, h),
                    ];
                    let edges = [
                        (0, 1), (1, 2), (2, 3), (3, 0),
                        (4, 5), (5, 6), (6, 7), (7, 4),
                        (0, 4), (1, 5), (2, 6), (3, 7),
                    ];
                    for (a, b) in edges {
                        gizmos.line(c[a], c[b], col);
                    }
                }
                PrimitiveShape::Sphere => {
                    draw_surface_ring(&mut gizmos, gp, Vec3::Y, h, col);
                    draw_surface_ring(&mut gizmos, gp, Vec3::X, h, col);
                    draw_surface_ring(&mut gizmos, gp, Vec3::Z, h, col);
                }
                PrimitiveShape::Cylinder => {
                    draw_surface_ring(&mut gizmos, gp - Vec3::Y * h, Vec3::Y, h, col);
                    draw_surface_ring(&mut gizmos, gp + Vec3::Y * h, Vec3::Y, h, col);
                    for a in [0.0_f32, FRAC_PI_2, PI, 3.0 * FRAC_PI_2] {
                        let off = Vec3::new(a.cos() * h, 0.0, a.sin() * h);
                        gizmos.line(gp + off - Vec3::Y * h, gp + off + Vec3::Y * h, col);
                    }
                }
                PrimitiveShape::TrianglePrism => {
                    let v = [
                        gp + Vec3::new(-h, -h, -h),
                        gp + Vec3::new(h, -h, -h),
                        gp + Vec3::new(0.0, h, -h),
                        gp + Vec3::new(-h, -h, h),
                        gp + Vec3::new(h, -h, h),
                        gp + Vec3::new(0.0, h, h),
                    ];
                    let edges = [
                        (0, 1), (1, 2), (2, 0),
                        (3, 4), (4, 5), (5, 3),
                        (0, 3), (1, 4), (2, 5),
                    ];
                    for (a, b) in edges {
                        gizmos.line(v[a], v[b], col);
                    }
                }
            }
            draw_ground_ring(&mut gizmos, Vec3::new(gp.x, 0.015, gp.z), h * 1.15, col);
        }
    }

    if let Some(gh) = sim.grabbed_body {
        if let Some(rb) = sim.world.bodies.get(gh) {
            let t = rb.translation();
            let pos = Vec3::new(t.x, t.y, t.z);
            let r = sim
                .world
                .sandbox_bodies
                .iter()
                .find(|b| b.handle == gh)
                .map(|b| b.size * 0.65)
                .unwrap_or(BALL_RADIUS * 1.45);
            let grab_col = Color::srgb(0.30, 0.98, 0.58);
            draw_surface_ring(&mut gizmos, pos, Vec3::Y, r, grab_col);
            draw_surface_ring(&mut gizmos, pos, Vec3::Z, r, grab_col);
            if let Some(target) = sim.grab_target_pos {
                gizmos.arrow(pos, target, grab_col);
            }
        }
    } else if let Some(hh) = sim.hovered_body {
        if let Some(rb) = sim.world.bodies.get(hh) {
            let t = rb.translation();
            let pos = Vec3::new(t.x, t.y, t.z);
            let r = sim
                .world
                .sandbox_bodies
                .iter()
                .find(|b| b.handle == hh)
                .map(|b| b.size * 0.62)
                .unwrap_or(BALL_RADIUS * 1.35);
            draw_surface_ring(&mut gizmos, pos, Vec3::Y, r, Color::srgba(0.75, 0.92, 1.0, 0.75));
        }
    }

    // -------------------------------------------------------------------------
    // 3D TRANSFORM GIZMO (CHON VAT THE -> KEO TRUC X / Y / Z KIEU BLENDER)
    // -------------------------------------------------------------------------
    if let Some(gpos) = sim.selected_object_position() {
        let sel_r = match sim.selected_object {
            SelectedObject::Rocket => 0.62,
            SelectedObject::MicroDuck => (0.16 * sim.world.duck.cfg.scale).max(0.14),
            SelectedObject::Wheel => sim.world.wheel.radius + 0.14,
            SelectedObject::SandboxBlock(h) => sim
                .world
                .sandbox_bodies
                .iter()
                .find(|b| b.handle == h)
                .map(|b| b.size * 0.72)
                .unwrap_or(0.32),
            _ => BALL_RADIUS * 1.65,
        };
        draw_surface_ring(&mut gizmos, gpos, Vec3::Y, sel_r, Color::srgb(0.35, 0.88, 1.0));
        draw_ground_ring(
            &mut gizmos,
            Vec3::new(gpos.x, 0.016, gpos.z),
            sel_r * 0.9,
            Color::srgba(0.35, 0.88, 1.0, 0.45),
        );

        let axes = [
            (
                GizmoAxis::X,
                Vec3::X,
                Color::srgb(0.98, 0.26, 0.28),
                Color::srgb(1.0, 0.78, 0.35),
            ),
            (
                GizmoAxis::Y,
                Vec3::Y,
                Color::srgb(0.24, 0.94, 0.45),
                Color::srgb(1.0, 0.92, 0.35),
            ),
            (
                GizmoAxis::Z,
                Vec3::Z,
                Color::srgb(0.28, 0.62, 1.0),
                Color::srgb(0.55, 0.95, 1.0),
            ),
        ];

        for (axis, dir, base_col, hi_col) in axes {
            let active =
                sim.active_gizmo_axis == Some(axis) || sim.hovered_gizmo_axis == Some(axis);
            let col = if active { hi_col } else { base_col };
            let end = gpos + dir * GIZMO_AXIS_LEN;
            gizmos.arrow(gpos, end, col);
            if active {
                draw_surface_ring(&mut gizmos, end, dir, 0.085, hi_col);
                gizmos.arrow(gpos + dir * 0.04, end + dir * 0.06, hi_col);
            }
        }
    }
}

/// Cap nhat he thong hat 3D (khoi dong co ten lua bay theo gio, tia lua va cham & dot lop)
pub fn update_fx_particles_system(
    time: Res<Time>,
    mut sim: NonSendMut<SimState>,
    assets: Res<SceneAssets>,
    mut fx_query: Query<(&FxParticleEntity, &mut Transform, &mut Visibility, &mut Handle<StandardMaterial>)>,
) {
    let dt = time.delta_seconds().min(0.05) * if sim.is_running { sim.time_scale } else { 0.0 };

    if sim.is_running && dt > 0.0 {
        let t_seed = sim.world.time;

        // 1. Phat tia lua HDR tai cac diem va cham moi
        let cur_impacts = sim.world.impacts.len();
        if cur_impacts > sim.last_impact_fx_count {
            let new_records: Vec<_> = sim.world.impacts[sim.last_impact_fx_count..cur_impacts]
                .iter()
                .map(|imp| {
                    (
                        Vec3::new(imp.point.x, imp.point.y, imp.point.z),
                        Vec3::new(
                            imp.surface_normal.x,
                            imp.surface_normal.y,
                            imp.surface_normal.z,
                        ),
                        imp.impact_speed,
                        imp.caused_fracture,
                    )
                })
                .collect();
            sim.last_impact_fx_count = cur_impacts;

            for (pt, norm, speed, frac) in new_records {
                let count = if frac { 22 } else { 10 };
                let n = norm.normalize_or_zero();
                let u = n.cross(if n.y.abs() < 0.9 { Vec3::Y } else { Vec3::X }).normalize_or_zero();
                let v = n.cross(u).normalize_or_zero();

                for k in 0..count {
                    let ang = (k as f32 / count as f32) * TAU + t_seed * 13.7;
                    let spread = 1.4 + ((k * 37) % 10) as f32 * 0.35;
                    let up_s = (1.5 + speed * 0.35).min(6.5);
                    let vel = n * up_s + (u * ang.cos() + v * ang.sin()) * spread;
                    sim.emit_fx_particle(FxParticle {
                        pos: pt + n * 0.04,
                        vel,
                        age: 0.0,
                        max_age: if frac { 0.75 } else { 0.45 },
                        size: if frac { 0.55 } else { 0.42 },
                        is_spark: true,
                    });
                }
            }
        }

        // 2. Phat khoi dong co ten lua (chinh + ngang) bay tan theo gio 3D
        if sim.world.rocket.enabled && !sim.world.rocket.fuel_empty {
            let rk_data = sim.world.rocket.handle.and_then(|h| {
                sim.world.bodies.get(h).map(|rb| {
                    let t = rb.translation();
                    let r = rb.rotation();
                    (
                        Vec3::new(t.x, t.y, t.z),
                        Quat::from_xyzw(r.i, r.j, r.k, r.w),
                        sim.world.rocket.current_main_thrust_n,
                        sim.world.rocket.current_side_thrust_n,
                    )
                })
            });
            if let Some((pos, rot, main_t, side_t)) = rk_data {
                let down = rot * -Vec3::Y;
                let right = rot * Vec3::X;
                if main_t > 8.0 {
                    for k in 0..2 {
                        let a = t_seed * 29.0 + k as f32 * 3.1;
                        let jitter = Vec3::new(a.cos() * 0.65, 0.0, a.sin() * 0.65);
                        let exhaust_pos = pos + down * 0.72;
                        sim.emit_fx_particle(FxParticle {
                            pos: exhaust_pos,
                            vel: down * 4.8 + jitter,
                            age: 0.0,
                            max_age: 1.1,
                            size: 0.85,
                            is_spark: k == 0 && main_t > 120.0 && ((t_seed * 60.0) as u32 % 3 == 0),
                        });
                    }
                }
                if side_t.abs() > 6.0 {
                    let exhaust_dir = if side_t > 0.0 { -right } else { right };
                    let a = t_seed * 41.0;
                    sim.emit_fx_particle(FxParticle {
                        pos: pos + exhaust_dir * 0.50,
                        vel: exhaust_dir * 4.2 + Vec3::new(0.0, a.sin() * 0.4, a.cos() * 0.4),
                        age: 0.0,
                        max_age: 0.7,
                        size: 0.58,
                        is_spark: false,
                    });
                }
            }
        }

        // 3. Phat khoi lop & tia lua khi banh xe Pacejka dot lop / truot phanh
        if sim.world.wheel.enabled && sim.world.wheel.is_on_ground && sim.world.wheel.is_slipping {
            let p = sim.world.wheel.pos;
            let a = t_seed * 53.0;
            let is_burnout = sim.world.wheel.slip_ratio.abs() > 0.35;
            sim.emit_fx_particle(FxParticle {
                pos: Vec3::new(p.x - 0.10, 0.06, p.z + a.sin() * 0.06),
                vel: Vec3::new(-2.4 + a.cos() * 0.6, 1.3 + a.sin().abs() * 0.9, a.sin() * 0.7),
                age: 0.0,
                max_age: if is_burnout { 0.85 } else { 0.55 },
                size: if is_burnout { 0.72 } else { 0.45 },
                is_spark: is_burnout && ((t_seed * 40.0) as u32 % 4 == 0),
            });
        }

        // 3b. Phat bui mat dat toa tron khi Drone bay thap (Ground Effect Outwash)
        if sim.world.drone.enabled && sim.world.drone.induced_downwash_speed > 1.5 {
            let dw_speed = sim.world.drone.induced_downwash_speed;
            let d_pos = sim
                .world
                .drone
                .handle
                .and_then(|dh| sim.world.bodies.get(dh))
                .map(|rb| {
                    let t = rb.translation();
                    (t.x, t.y, t.z)
                });
            if let Some((tx, ty, tz)) = d_pos {
                if ty < 1.35 {
                    let a = t_seed * 43.0;
                    let r_out = 0.25 + (1.35 - ty) * 0.25;
                    let dir = Vec3::new(a.cos(), 0.0, a.sin());
                    sim.emit_fx_particle(FxParticle {
                        pos: Vec3::new(tx, 0.05, tz) + dir * r_out,
                        vel: dir * (dw_speed * 0.48) + Vec3::Y * 0.35,
                        age: 0.0,
                        max_age: 0.65,
                        size: 0.52,
                        is_spark: false,
                    });
                }
            }
        }

        // 3c. Phat khoi & tia lua phan luc tu 4 ong ten lua cua MicroDuck (2 ong chan xoay theo khop + 2 ong lung)
        if sim.world.duck.enabled && !sim.world.duck.fuel_empty {
            let s = sim.world.duck.cfg.scale.max(0.25);
            let mut emits = Vec::new();
            for i in 0..4 {
                let th = sim.world.duck.thruster_throttle[i];
                if th > 0.06 {
                    let wp = sim.world.duck.thruster_world_pos[i];
                    let ex = sim.world.duck.thruster_world_exhaust_dir[i];
                    emits.push((
                        i,
                        th,
                        Vec3::new(wp.x, wp.y, wp.z),
                        Vec3::new(ex.x, ex.y, ex.z),
                    ));
                }
            }
            for (i, th, wp, ex) in emits {
                if ((t_seed * 75.0) as u32 + i as u32) % 2 == 0 {
                    let a = t_seed * 41.0 + i as f32 * 2.1;
                    let jitter = Vec3::new(a.cos() * 0.22, 0.0, a.sin() * 0.22);
                    sim.emit_fx_particle(FxParticle {
                        pos: wp + ex * (0.032 * s),
                        vel: ex * (2.6 + th * 2.4) + jitter,
                        age: 0.0,
                        max_age: 0.45,
                        size: (0.20 * s).clamp(0.14, 0.55),
                        is_spark: i >= 2 && th > 0.65 && ((t_seed * 50.0) as u32 % 3 == 0),
                    });
                }
            }
        }

        // 4. Cap nhat chuyen dong hat
        let wind_w = sim.wind_vector();
        let g_y = if sim.enable_gravity { sim.gravity_y } else { 0.0 };
        for p in &mut sim.fx_particles {
            p.age += dt;
            if p.is_spark {
                p.vel.y += g_y * dt;
                p.pos += p.vel * dt;
                if p.pos.y < 0.02 {
                    p.pos.y = 0.02;
                    p.vel.y = -p.vel.y * 0.45;
                    p.vel.x *= 0.82;
                    p.vel.z *= 0.82;
                }
            } else {
                p.vel = p.vel.lerp(wind_w * 0.55 + Vec3::Y * 0.9, (dt * 2.5).min(1.0));
                p.pos += p.vel * dt;
                if p.pos.y < 0.06 {
                    p.pos.y = 0.06;
                    p.vel.y = p.vel.y.abs() * 0.4 + 0.3;
                }
            }
        }
        sim.fx_particles.retain(|p| p.age < p.max_age);
    }

    for (fx_ent, mut tf, mut vis, mut mat) in fx_query.iter_mut() {
        if let Some(p) = sim.fx_particles.get(fx_ent.slot) {
            let frac = (p.age / p.max_age).clamp(0.0, 1.0);
            let scale = if p.is_spark {
                p.size * (1.0 - frac * 0.85)
            } else {
                p.size * (0.65 + frac * 2.1) * (1.0 - frac * 0.55)
            };
            tf.translation = p.pos;
            tf.scale = Vec3::splat(scale.max(0.05));
            *vis = Visibility::Visible;
            *mat = if p.is_spark {
                assets.fx_spark_mat.clone()
            } else {
                assets.fx_smoke_mat.clone()
            };
        } else {
            *vis = Visibility::Hidden;
        }
    }
}

/// Đồng bộ vị trí/hướng 6-DOF của Drone 4 cánh & tốc độ quay thực từng cánh quạt M0..M3
pub fn sync_drone_visuals_system(
    sim: NonSend<SimState>,
    mut drone_root_q: Query<(&mut Transform, &mut Visibility), (With<DroneRootEntity>, Without<DroneRotorEntity>)>,
    mut rotor_q: Query<(&DroneRotorEntity, &mut Transform), Without<DroneRootEntity>>,
) {
    let dr = &sim.world.drone;
    for (mut tf, mut vis) in drone_root_q.iter_mut() {
        *vis = if dr.enabled {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if let Some(dh) = dr.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let t = rb.translation();
                let r = rb.rotation();
                tf.translation = Vec3::new(t.x, t.y, t.z);
                tf.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
            }
        }
    }

    for (rotor, mut tf) in rotor_q.iter_mut() {
        if rotor.index < 4 {
            tf.rotation = Quat::from_rotation_y(dr.rotor_angles[rotor.index]);
        }
    }
}

/// Dong bo vi tri & goc xoay thuc te cua 15 link MicroDuck + 2 ong ten lua lung + 2 ong ten lua chan + 4 ngon lua 2 lop
pub fn sync_duck_visuals_system(
    sim: NonSend<SimState>,
    mut link_q: Query<
        (&MicroDuckLinkEntity, &mut Transform, &mut Visibility),
        (
            Without<MicroDuckBackPodEntity>,
            Without<MicroDuckBootPodEntity>,
            Without<MicroDuckFlameEntity>,
        ),
    >,
    mut back_pod_q: Query<
        (&MicroDuckBackPodEntity, &mut Transform),
        (
            Without<MicroDuckLinkEntity>,
            Without<MicroDuckBootPodEntity>,
            Without<MicroDuckFlameEntity>,
        ),
    >,
    mut boot_pod_q: Query<
        (&MicroDuckBootPodEntity, &mut Transform),
        (
            Without<MicroDuckLinkEntity>,
            Without<MicroDuckBackPodEntity>,
            Without<MicroDuckFlameEntity>,
        ),
    >,
    mut flame_q: Query<
        (&MicroDuckFlameEntity, &mut Transform, &mut Visibility),
        (
            Without<MicroDuckLinkEntity>,
            Without<MicroDuckBackPodEntity>,
            Without<MicroDuckBootPodEntity>,
        ),
    >,
) {
    let dk = &sim.world.duck;
    let s = dk.cfg.scale.max(0.25);

    for (link_ent, mut tf, mut vis) in link_q.iter_mut() {
        *vis = if dk.enabled {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        tf.scale = Vec3::splat(s);
        if let Some(&h) = dk.link_handles.get(link_ent.link_idx) {
            if let Some(rb) = sim.world.bodies.get(h) {
                let t = rb.translation();
                let r = rb.rotation();
                tf.translation = Vec3::new(t.x, t.y, t.z);
                tf.rotation = Quat::from_xyzw(r.i, r.j, r.k, r.w);
            }
        }
    }

    let back_tilt = dk.cfg.back_tilt_deg.to_radians();
    for (pod, mut tf) in back_pod_q.iter_mut() {
        tf.translation = Vec3::new(
            dk.cfg.back_offset_x_m,
            dk.cfg.back_offset_y_m,
            pod.side as f32 * dk.cfg.back_half_spacing_z_m,
        );
        tf.rotation = Quat::from_rotation_z(-back_tilt);
    }

    let boot_tilt = dk.cfg.boot_tilt_deg.to_radians();
    for (pod, mut tf) in boot_pod_q.iter_mut() {
        tf.translation = Vec3::new(
            dk.cfg.boot_offset_x_m,
            dk.cfg.boot_offset_y_m,
            pod.side as f32 * dk.cfg.boot_outward_z_m,
        );
        tf.rotation = Quat::from_rotation_z(-boot_tilt);
    }

    let flicker_a = 0.86 + 0.28 * (sim.world.time * 58.0).sin().abs();
    let flicker_b = 0.88 + 0.24 * (sim.world.time * 73.0 + 1.3).cos().abs();
    for (fl, mut tf, mut vis) in flame_q.iter_mut() {
        let th = if dk.enabled && !dk.fuel_empty && fl.index < 4 {
            dk.thruster_throttle[fl.index]
        } else {
            0.0
        };
        if th > 0.02 {
            *vis = Visibility::Visible;
            let flick = if fl.index % 2 == 0 {
                flicker_a
            } else {
                flicker_b
            };
            let len_s = (0.35 + th * 1.35) * flick;
            let rad_s = 0.72 + th * 0.42;
            tf.scale = Vec3::new(rad_s, len_s, rad_s);
            if fl.index < 2 {
                let base_h = if fl.is_inner { 0.036 } else { 0.056 };
                tf.translation = Vec3::new(0.0, -0.0155 - 0.5 * base_h * len_s, 0.0);
            } else {
                let base_h = if fl.is_inner { 0.034 } else { 0.052 };
                tf.translation = Vec3::new(0.0, -0.0235 - 0.5 * base_h * len_s, 0.0);
            }
        } else {
            *vis = Visibility::Hidden;
        }
    }
}

/// Tính nhiễu động khí động học do 1 vật rắn gây ra khi dòng gió thẳng 1 hướng đập vào vật:
/// - Phía trước vật (s < -2.2R): dòng khí hoàn toàn thẳng đều 1 hướng (delta_u = 0)
/// - Quanh thân vật: tách dòng thế năng 3D (potential-flow doublet) + tăng tốc Bernoulli qua vai vật
/// - Phía sau vật (s > 0.2R): vùng hụt vận tốc (wake deficit) + chuỗi xoáy Kármán xen kẽ (Strouhal St = 0.20)
/// Trả về: (delta_velocity, wake_intensity 0..1 để tô màu vùng xoáy & tách dòng)
fn apply_bluff_body_cfd_wake(
    p: Vec3,
    body_pos: Vec3,
    body_vel: Vec3,
    body_radius: f32,
    u_inf: Vec3,
    time: f32,
) -> (Vec3, f32) {
    let r_b = body_radius.max(0.10);
    let rel = p - body_pos;
    // Bỏ qua nhanh nếu quá xa vật
    if rel.length_squared() > (r_b * 10.5).powi(2) {
        return (Vec3::ZERO, 0.0);
    }

    let v_rel = u_inf - body_vel;
    let speed = v_rel.length();
    if speed < 0.25 {
        return (Vec3::ZERO, 0.0);
    }
    let d_hat = v_rel / speed; // Hướng dòng khí chảy TỚI -> SAU vật

    // Phân rã tọa độ dọc dòng (s) và vuông góc dòng (r_perp)
    let s = rel.dot(d_hat); // s < 0: phía trước đón gió | s > 0: phía sau lưng vật (wake)
    let r_perp = rel - d_hat * s;
    let rho_perp = r_perp.length();

    let mut delta_u = Vec3::ZERO;
    let mut intensity = 0.0_f32;

    // 1. Tách dòng thế năng 3D (Doublet) ngay quanh bề mặt vật (s trong [-2.8R, +2.8R])
    let dist = rel.length();
    if dist < r_b * 3.2 && dist > 1e-3 {
        let r_eff = dist.max(r_b * 0.88);
        let r_hat = rel / dist;
        let k = 0.5 * (r_b / r_eff).powi(3);
        let pot = (3.0 * v_rel.dot(r_hat) * r_hat - v_rel) * k;
        // Giữ đường dòng không đâm xuyên vào lõi vật rắn
        let push_out = if dist < r_b * 1.12 {
            r_hat * (speed * (1.12 - dist / r_b) * 1.6)
        } else {
            Vec3::ZERO
        };
        delta_u += pot + push_out;
        intensity = intensity.max((k * 1.6).clamp(0.0, 0.65));
    }

    // 2. Vùng nhiễu động & Chuỗi xoáy Kármán CHỈ XUẤT HIỆN PHÍA SAU VẬT (s > 0.25 * R)
    if s > r_b * 0.25 && s < r_b * 9.5 {
        // Bề rộng đuôi xoáy mở rộng dần về phía sau theo quy luật dòng rối ~ sqrt(s)
        let s_norm = s / r_b;
        let wake_w = r_b * (1.0 + 0.55 * s_norm).sqrt();
        if rho_perp < wake_w * 2.4 {
            let env_perp = (-((rho_perp / wake_w).powi(2))).exp();
            let ramp_in = ((s_norm - 0.25) / 0.75).clamp(0.0, 1.0);
            let decay_out = (-((s_norm - 0.5).max(0.0)) / 6.5).exp();
            let env = ramp_in * decay_out * env_perp;

            // (a) Hụt vận tốc trong lõi đuôi áp suất thấp (Wake velocity deficit)
            let deficit = -d_hat * (speed * 0.54 * env);

            // (b) Chuỗi xoáy Kármán xen kẽ theo tần số Strouhal f_s = St * U / (2R), St ~ 0.20
            let e1 = d_hat
                .cross(if d_hat.y.abs() < 0.9 { Vec3::Y } else { Vec3::X })
                .normalize_or_zero();
            let e2 = d_hat.cross(e1).normalize_or_zero();

            let wavelength = r_b * 4.2;
            let strouhal_freq = 0.20 * speed / (2.0 * r_b);
            let phase = (TAU * s / wavelength) - (TAU * strouhal_freq * time);

            // Dao động xoáy ngang + cuộn xoắn dọc lớp cắt (shear-layer roll-up)
            let sway_1 = phase.sin();
            let sway_2 = (phase + 0.85 + rho_perp / r_b * 0.6).cos();
            let karman_trans = (e1 * sway_1 + e2 * (0.55 * sway_2)) * (speed * 0.52 * env);

            // Cuộn tròn ngược dòng nhẹ ở rìa đuôi xoáy tạo hình cuộn rõ rệt
            let curl_dir = if rho_perp > 1e-3 {
                d_hat.cross(r_perp / rho_perp)
            } else {
                e1
            };
            let karman_curl = curl_dir * (speed * 0.28 * env * (phase * 0.5).sin());

            delta_u += deficit + karman_trans + karman_curl;
            intensity = intensity.max((env * 1.25).clamp(0.0, 1.0));
        }
    }

    (delta_u, intensity)
}

/// Ánh xạ cường độ nhiễu / tốc độ dòng CFD -> màu chuẩn hầm gió:
/// Dòng thẳng chưa chạm vật: Xanh lam dịu | Tách dòng tăng tốc quanh vật: Lục lam -> Xanh ngọc
/// Vùng xoáy Kármán / Downwash sau vật: Vàng -> Cam -> Hồng đỏ
fn cfd_fusion_color(speed: f32, wake_intensity: f32, alpha: f32) -> Color {
    let sp_t = (speed / 16.0).clamp(0.0, 1.0);
    let t = (wake_intensity * 0.80 + sp_t * 0.28).clamp(0.0, 1.0);
    if t < 0.28 {
        // Gió thẳng 1 hướng nguyên bản (chưa chạm vật)
        Color::srgba(0.18, 0.56, 0.96, alpha * 0.72)
    } else if t < 0.56 {
        // Dòng bắt đầu tách & tăng tốc ôm quanh thân vật
        let u = (t - 0.28) / 0.28;
        Color::srgba(0.18 - 0.06 * u, 0.56 + 0.36 * u, 0.96 - 0.26 * u, alpha)
    } else if t < 0.82 {
        // Xoáy Kármán & luồng cánh quạt sau lưng vật
        let u = (t - 0.56) / 0.26;
        Color::srgba(0.12 + 0.86 * u, 0.92 - 0.14 * u, 0.70 - 0.56 * u, alpha)
    } else {
        // Lõi xoáy mạnh / luồng xả năng lượng cao
        let u = (t - 0.82) / 0.18;
        Color::srgba(0.98, 0.78 - 0.52 * u, 0.14 + 0.36 * u, alpha)
    }
}

/// Đọc trực tiếp vận tốc & độ xoáy từ lưới CFD 3D Navier–Stokes thực tế (không còn giả lập 1 chiều!).
/// Khi lưới CFD bật: 100% đường dòng bạn thấy chính là trường khí thật đang đẩy Drone, Tên lửa, Bóng & Khối!
fn sample_fused_cfd_velocity(sim: &SimState, p: Vec3) -> (Vec3, f32) {
    let vp = vector![p.x, p.y, p.z];
    if sim.world.cfd.enabled {
        if let Some(u_cfd) = sim.world.cfd.sample_velocity_trilinear(vp) {
            let vort = sim.world.cfd.sample_vorticity_mag(vp);
            let u_ref = sim.world.env.sample_wind_at(vp, sim.world.time);
            // Cường độ biến dạng dòng thật = độ xoáy Navier-Stokes |∇ × u| + độ lệch so với gió gốc
            let dev = (u_cfd - u_ref).norm() / u_ref.norm().max(2.0);
            let wake_intensity = ((vort / 14.0) * 0.65 + dev * 0.55).clamp(0.0, 1.0);
            return (Vec3::new(u_cfd.x, u_cfd.y, u_cfd.z), wake_intensity);
        }
    }

    // Fallback khi người dùng chủ động tắt bộ giải lưới Navier–Stokes 3D
    let t = sim.world.time;
    let w = sim.world.env.sample_wind_at(vp, t);
    let u_inf = Vec3::new(w.x, w.y, w.z);
    let mut u = u_inf;
    let mut wake_max = 0.0_f32;
    if sim.world.rocket.enabled {
        if let Some(rh) = sim.world.rocket.handle {
            if let Some(rb) = sim.world.bodies.get(rh) {
                let bt = rb.translation();
                let bv = rb.linvel();
                let (du, wi) = apply_bluff_body_cfd_wake(
                    p,
                    Vec3::new(bt.x, bt.y, bt.z),
                    Vec3::new(bv.x, bv.y, bv.z),
                    0.44,
                    u_inf,
                    t,
                );
                u += du;
                wake_max = wake_max.max(wi);
            }
        }
    }
    if sim.world.drone.enabled {
        if let Some(dh) = sim.world.drone.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let bt = rb.translation();
                let bv = rb.linvel();
                let (du, wi) = apply_bluff_body_cfd_wake(
                    p,
                    Vec3::new(bt.x, bt.y, bt.z),
                    Vec3::new(bv.x, bv.y, bv.z),
                    0.32,
                    u_inf,
                    t,
                );
                u += du;
                wake_max = wake_max.max(wi);
            }
        }
    }
    if sim.world.duck.enabled {
        if let Some(dh) = sim.world.duck.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let bt = rb.translation();
                let bv = rb.linvel();
                let (du, wi) = apply_bluff_body_cfd_wake(
                    p,
                    Vec3::new(bt.x, bt.y, bt.z),
                    Vec3::new(bv.x, bv.y, bv.z),
                    (0.14 * sim.world.duck.cfg.scale).max(0.10),
                    u_inf,
                    t,
                );
                u += du;
                wake_max = wake_max.max(wi);
            }
        }
    }
    (u, wake_max)
}

/// Vẽ mô phỏng hầm gió CFD 3D (Đường dòng gió thẳng 1 hướng -> đập vào vật -> tách dòng & xoáy Kármán phía sau)
fn draw_cfd_flow_fusion(gizmos: &mut Gizmos, sim: &SimState) {
    if sim.is_vacuum {
        return;
    }

    if sim.show_cfd_streamlines {
        // Chọn tâm luồng hầm gió bám theo thiết bị bay / vật thể đang bật
        let center = if sim.world.duck.enabled {
            sim.world
                .duck
                .handle
                .and_then(|h| sim.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y.max(0.35), t.z)
                })
                .unwrap_or(Vec3::new(0.0, 0.5, 0.0))
        } else if sim.world.drone.enabled {
            sim.world
                .drone
                .handle
                .and_then(|h| sim.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y.max(0.65), t.z)
                })
                .unwrap_or(Vec3::new(1.6, 1.5, 0.0))
        } else if sim.world.rocket.enabled {
            sim.world
                .rocket
                .handle
                .and_then(|h| sim.world.bodies.get(h))
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y.max(0.95), t.z)
                })
                .unwrap_or(Vec3::new(0.8, 1.2, 0.0))
        } else if sim.enable_rubber {
            sim.world
                .bodies
                .get(sim.rubber_handle)
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y.max(0.8), t.z)
                })
                .unwrap_or(Vec3::new(0.0, 2.5, 0.0))
        } else if let Some(sb) = sim.world.sandbox_bodies.first() {
            sim.world
                .bodies
                .get(sb.handle)
                .map(|rb| {
                    let t = rb.translation();
                    Vec3::new(t.x, t.y.max(0.6), t.z)
                })
                .unwrap_or(Vec3::new(2.2, 1.0, 0.0))
        } else {
            Vec3::new(2.0, 1.5, 0.0)
        };

        // Nếu người dùng chủ động bật chế độ Lốc xoáy cực đoan -> vẽ thêm vòng tâm xoáy
        if sim.wind_flow_mode == WindFlowMode::VortexSwirl && sim.enable_wind {
            let vc = sim.world.env.vortex_center;
            let rc = sim.world.env.vortex_radius;
            for h_idx in 0..4 {
                let y = 0.25 + h_idx as f32 * 1.1;
                let wob_x = (y * 0.35 + sim.world.time * 0.8).sin() * 0.35;
                let wob_z = (y * 0.35 + sim.world.time * 0.8).cos() * 0.35;
                draw_ground_ring(
                    gizmos,
                    Vec3::new(vc.x + wob_x, y, vc.z + wob_z),
                    rc,
                    Color::srgba(0.42, 0.82, 1.0, 0.22),
                );
            }
        }

        // Hướng đón gió 1 chiều sạch sẽ (ngược vector gió môi trường)
        let w_ref = sim.wind_vector();
        let upwind_dir = if w_ref.length() > 0.35 {
            -w_ref.normalize()
        } else {
            Vec3::X
        };
        let side_dir = Vec3::Y
            .cross(upwind_dir)
            .try_normalize()
            .unwrap_or(Vec3::Z);

        // Lưới vòi phun khói hầm gió (Wind-Tunnel Smoke Rake) đặt thẳng hàng phía đón gió
        // -> dòng đi vào thẳng song song 1 hướng, đập vào vật mới tách dòng & cuộn xoáy phía sau!
        let mut seeds: Vec<Vec3> = Vec::with_capacity(30);
        let offsets_y = [-0.85_f32, -0.42, 0.0, 0.42, 0.85];
        let offsets_s = [-1.05_f32, -0.52, 0.0, 0.52, 1.05];
        for &dy in &offsets_y {
            for &ds in &offsets_s {
                let p = center + upwind_dir * 3.0 + side_dir * ds + Vec3::Y * dy;
                if p.y > 0.12 {
                    seeds.push(p);
                }
            }
        }

        // Tích phân RK2 cho mỗi đường khói hầm gió (30 đoạn x 0.24m = ~7.2m từ trước vật -> qua vật -> đuôi xoáy sau vật)
        let step_len = 0.24_f32;
        for seed in seeds {
            let mut p = seed;
            for seg in 0..30 {
                let (v1, _w1) = sample_fused_cfd_velocity(sim, p);
                let sp1 = v1.length();
                if sp1 < 0.20 {
                    break;
                }
                let dt_s = step_len / sp1.max(0.8);
                let p_mid = p + v1 * (dt_s * 0.5);
                let (v2, w2) = sample_fused_cfd_velocity(sim, p_mid);
                let sp2 = v2.length();
                if sp2 < 0.20 {
                    break;
                }
                let mut p_next = p + v2 * dt_s;
                if p_next.y < 0.04 {
                    p_next.y = 0.04;
                }
                let wave = (seg as f32 * 0.38 - sim.world.time * 6.0).sin() * 0.5 + 0.5;
                let alpha = 0.28 + 0.56 * wave;
                let col = cfd_fusion_color(sp2, w2, alpha);
                if seg == 5 || seg == 24 {
                    gizmos.arrow(p, p_next, col);
                } else {
                    gizmos.line(p, p_next, col);
                }
                p = p_next;
            }
        }
    }

    // Vòng xoáy Downwash dưới 4 cánh quạt Drone (tỏa rộng khi gặp hiệu ứng mặt đất!)
    if sim.show_rotor_downwash && sim.world.drone.enabled {
        let dr = &sim.world.drone;
        if let Some(dh) = dr.handle {
            if let Some(rb) = sim.world.bodies.get(dh) {
                let r = rb.rotation();
                let rot = Quat::from_xyzw(r.i, r.j, r.k, r.w);
                let down = rot * -Vec3::Y;

                for i in 0..4 {
                    let thrust = dr.motor_thrust_n[i];
                    if thrust < 0.5 {
                        continue;
                    }
                    let mpos = Vec3::new(
                        dr.motor_world_positions[i].x,
                        dr.motor_world_positions[i].y,
                        dr.motor_world_positions[i].z,
                    );
                    let intensity = (thrust / 8.0).clamp(0.25, 1.3);
                    for ring in 0..3 {
                        let phase = ((sim.world.time * 3.4 + ring as f32 * 0.33 + i as f32 * 0.17)
                            % 1.0)
                            .clamp(0.0, 1.0);
                        let drop = 0.06 + phase * 0.95;
                        let mut ring_pos = mpos + down * drop;
                        let mut radius = dr.rotor_radius * (0.85 + phase * 0.55);
                        if ring_pos.y < 0.04 {
                            let flatten = (0.04 - ring_pos.y).min(0.6);
                            ring_pos.y = 0.03;
                            radius += flatten * 0.65;
                        }
                        let alpha = (1.0 - phase) * 0.55 * intensity.min(1.0);
                        draw_surface_ring(
                            gizmos,
                            ring_pos,
                            down,
                            radius,
                            Color::srgba(0.32, 0.88, 1.0, alpha),
                        );
                    }
                }
            }
        }
    }
}
