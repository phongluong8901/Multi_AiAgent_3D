use bevy::core_pipeline::bloom::BloomSettings;
use bevy::core_pipeline::tonemapping::Tonemapping;
use bevy::prelude::*;
use bevy::render::mesh::{Indices, PrimitiveTopology};
use bevy::render::render_asset::RenderAssetUsages;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use bevy::render::texture::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor};
use rapier3d::prelude::{nalgebra, vector};
use std::f32::consts::{FRAC_PI_2, FRAC_PI_3, PI, TAU};

use crate::physics::environment::{GroundSurface, WindFlowMode};
use crate::physics::solvers::aerodynamics::sphere_drag_coeff;
use crate::physics::solvers::room_hvac::{FanKind, RoomWallSide};
use crate::physics::solvers::soft_body::XpbdSoftBody;
use crate::physics::solvers::thermo_pressure::NozzleExpansionState;
use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};
use crate::ui::camera::{OrbitCamera, GIZMO_AXIS_LEN};
use crate::ui::state::{
    AirTracer, CfdHeatmapField, DroneRootEntity, DroneRotorEntity, FixedWingUavPropEntity,
    FixedWingUavRootEntity, FluidParticleEntity, FlyingVehicleKind, FxParticle, FxParticleEntity,
    GizmoAxis, GroundFloorEntity, MapPropEntity, MicroDuckBackGroupEntity, MicroDuckBackPodEntity,
    MicroDuckBambooBladeEntity, MicroDuckBambooBlurDiscEntity, MicroDuckBambooLowerBladeEntity,
    MicroDuckBambooRootEntity, MicroDuckBootGroupEntity, MicroDuckBootPodEntity,
    MicroDuckFlameEntity, MicroDuckLinkEntity, MicroDuckParachuteRootEntity,
    MicroDuckWingInnerEntity, MicroDuckWingOuterEntity, MicroDuckWingsRootEntity,
    NasaIngenuityLowerRotorEntity, NasaIngenuityRootEntity, NasaIngenuityUpperRotorEntity,
    PhysicsBodyLink, RocketMainFlameEntity, RocketNoseThermalEntity, RocketNozzleThermalEntity,
    RocketRootEntity, RocketSideLeftFlameEntity, RocketSideRightFlameEntity, RoomFanBladesEntity,
    RoomFanHeadEntity, RoomFanVisualEntity, RoomFloorStyle, RoomHeatmapPlaneEntity,
    RoomHeatmapVerticalEntity, RoomWallVisualEntity, SandboxBodyEntity, SelectedObject,
    ShallowWaterSurfaceEntity, ShardLink, SimState, SingleHeliMainRotorEntity,
    SingleHeliRootEntity, SingleHeliTailRotorEntity, SoftBodyMeshMarker, WheelRootEntity,
    BALL_RADIUS,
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
    pub floor_concrete_mat: Handle<StandardMaterial>,
    pub floor_water_bed_mat: Handle<StandardMaterial>,
    pub floor_ice_mat: Handle<StandardMaterial>,
    pub floor_grass_mat: Handle<StandardMaterial>,
    pub floor_sand_mat: Handle<StandardMaterial>,
    pub floor_wet_asphalt_mat: Handle<StandardMaterial>,
    pub heatmap_image: Handle<Image>,
    pub heatmap_image_v: Handle<Image>,
    pub last_ground_surface: GroundSurface,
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

/// Tao texture be mat san theo dia hinh (procedural 256x256/512x512 RGBA8, lap 1m x 1m co luoi nhe)
fn create_surface_texture(images: &mut Assets<Image>, surface: GroundSurface) -> Handle<Image> {
    if surface == GroundSurface::Concrete {
        return create_studio_grid_texture(images);
    }

    let size = 256usize;
    let mut data = vec![0u8; size * size * 4];

    for y in 0..size {
        for x in 0..size {
            let u = x as f32 / size as f32;
            let v = y as f32 / size as f32;

            let d_major_x = u.min(1.0 - u) * size as f32;
            let d_major_y = v.min(1.0 - v) * size as f32;
            let d_major = d_major_x.min(d_major_y);
            let major_a = (1.0 - ((d_major - 0.8) / 1.8).clamp(0.0, 1.0)) * 0.42;

            // Nhieu hat xac dinh (khong lap nham chan, khong phu thuoc RNG)
            let h1 = ((x.wrapping_mul(374761393) ^ y.wrapping_mul(668265263))
                .wrapping_mul(1274126177)
                >> 24) as f32
                / 255.0;
            let wave1 = (u * TAU * 3.0 + (v * TAU * 2.0).sin() * 0.7).sin() * 0.5 + 0.5;
            let wave2 = ((u + v) * TAU * 4.0).cos() * 0.5 + 0.5;
            let checker = (((u * 2.0).floor() as i32 + (v * 2.0).floor() as i32) & 1) == 0;

            let (mut r, mut g, mut b, gr, gg, gb) = match surface {
                GroundSurface::ShallowWater => {
                    // Đáy hồ xanh ngọc sáng rõ có vân khúc xạ ánh sáng (caustics)
                    let c = wave1 * 0.55 + wave2 * 0.45;
                    (
                        20.0 + c * 30.0 + h1 * 8.0,
                        115.0 + c * 48.0 + h1 * 12.0,
                        162.0 + c * 46.0 + h1 * 14.0,
                        110.0,
                        206.0,
                        236.0,
                    )
                }
                GroundSurface::SlipperyIce => {
                    // Mặt băng xanh trắng sáng trong có vết trượt băng
                    let streak = ((u * TAU * 2.0 - v * TAU * 5.0).sin() * 0.5 + 0.5).powf(3.0);
                    let base = if checker { 196.0 } else { 208.0 };
                    (
                        base + streak * 26.0 + h1 * 6.0,
                        (base + 32.0 + streak * 18.0).min(252.0),
                        (base + 48.0 + streak * 10.0).min(255.0),
                        235.0,
                        248.0,
                        255.0,
                    )
                }
                GroundSurface::GrassTurf => {
                    // Thảm cỏ xanh lục đậm tươi tự nhiên với sọc cắt cỏ rõ rệt
                    let stripe = if checker { 1.0 } else { 0.88 };
                    let blade = h1 * 26.0 + wave1 * 12.0;
                    (
                        (38.0 + blade * 0.60) * stripe,
                        (142.0 + blade * 1.25) * stripe,
                        (52.0 + blade * 0.50) * stripe,
                        92.0,
                        196.0,
                        96.0,
                    )
                }
                GroundSurface::SandMud => {
                    // Cát vàng óng gợn sóng gió sa mạc
                    let ripple = (v * TAU * 5.0 + (u * TAU * 2.0).sin() * 0.6).sin() * 0.5 + 0.5;
                    (
                        198.0 + ripple * 26.0 + h1 * 14.0,
                        162.0 + ripple * 22.0 + h1 * 12.0,
                        96.0 + ripple * 16.0 + h1 * 10.0,
                        228.0,
                        196.0,
                        136.0,
                    )
                }
                GroundSurface::WetAsphalt => {
                    // Nhựa đường ướt xanh đen có vệt vũng nước phản chiếu
                    let puddle = (wave1 * wave2).powf(1.5);
                    (
                        22.0 + h1 * 10.0 + puddle * 14.0,
                        28.0 + h1 * 12.0 + puddle * 22.0,
                        38.0 + h1 * 14.0 + puddle * 36.0,
                        72.0,
                        98.0,
                        128.0,
                    )
                }
                GroundSurface::Concrete => (36.0, 42.0, 52.0, 98.0, 124.0, 156.0),
            };

            r += (gr - r) * major_a;
            g += (gg - g) * major_a;
            b += (gb - b) * major_a;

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

    // Vat lieu cho 6 loai dia hinh be mat san (Be tong / San nuoc / Bang tron / Co mem / Cat bun / Nhua uot)
    let floor_mesh = meshes.add(build_tiled_floor_mesh(120.0));
    let floor_concrete_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(&mut images, GroundSurface::Concrete)),
        perceptual_roughness: 0.42,
        metallic: 0.08,
        reflectance: 0.55,
        ..default()
    });
    let floor_water_bed_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(
            &mut images,
            GroundSurface::ShallowWater,
        )),
        perceptual_roughness: 0.55,
        metallic: 0.05,
        reflectance: 0.45,
        ..default()
    });
    let floor_ice_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(
            &mut images,
            GroundSurface::SlipperyIce,
        )),
        perceptual_roughness: 0.07,
        metallic: 0.14,
        reflectance: 0.94,
        ..default()
    });
    let floor_grass_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(&mut images, GroundSurface::GrassTurf)),
        perceptual_roughness: 0.90,
        metallic: 0.0,
        reflectance: 0.18,
        ..default()
    });
    let floor_sand_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(&mut images, GroundSurface::SandMud)),
        perceptual_roughness: 0.95,
        metallic: 0.0,
        reflectance: 0.12,
        ..default()
    });
    let floor_wet_asphalt_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(create_surface_texture(
            &mut images,
            GroundSurface::WetAsphalt,
        )),
        perceptual_roughness: 0.16,
        metallic: 0.12,
        reflectance: 0.86,
        ..default()
    });

    // San chinh (tu dong doi vat lieu khi nguoi dung chon dia hinh)
    commands.spawn((
        PbrBundle {
            mesh: floor_mesh.clone(),
            material: floor_concrete_mat.clone(),
            ..default()
        },
        GroundFloorEntity,
    ));

    // Mat nuoc trong suot phan chieu (chi hien thi khi chon dia hinh San Nuoc nong 24cm)
    let shallow_water_surface_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(0.08, 0.56, 0.82, 0.46),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 0.06,
        metallic: 0.15,
        reflectance: 0.92,
        ..default()
    });
    let water_depth_init = sim.ground_surface.spec().water_depth_m;
    commands.spawn((
        PbrBundle {
            mesh: floor_mesh,
            material: shallow_water_surface_mat,
            transform: Transform::from_xyz(0.0, water_depth_init.max(0.24), 0.0),
            visibility: if water_depth_init > 0.0 {
                Visibility::Visible
            } else {
                Visibility::Hidden
            },
            ..default()
        },
        ShallowWaterSurfaceEntity,
    ));

    // Anh sang 3 diem: Key light dung 1-Cascade Shadow (giam 4x GPU shadow pass -> muot hon han!) + Cool Rim/Fill light
    commands.spawn(DirectionalLightBundle {
        directional_light: DirectionalLight {
            color: Color::srgb(1.0, 0.96, 0.90),
            illuminance: 13_500.0,
            shadows_enabled: true,
            ..default()
        },
        cascade_shadow_config: bevy::pbr::CascadeShadowConfigBuilder {
            num_cascades: 1,
            maximum_distance: 34.0,
            ..default()
        }
        .into(),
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
            // Mui chop khi dong hoc tren dinh ten lua (phat sang nhiet khi Max-Q / toc do cao!)
            let rk_nose_thermal_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.86, 0.88, 0.92),
                metallic: 0.35,
                perceptual_roughness: 0.30,
                emissive: LinearRgba::BLACK,
                ..default()
            });
            parent.spawn((
                PbrBundle {
                    mesh: meshes.add(Cone {
                        radius: 0.28,
                        height: 0.38,
                    }),
                    material: rk_nose_thermal_mat,
                    transform: Transform::from_xyz(0.0, 0.64, 0.0),
                    ..default()
                },
                RocketNoseThermalEntity,
            ));
            // Loa phut De Laval chinh (phat sang do/cam/vang trang theo nhiet do vach Bartz `nozzle_wall_temp_k`!)
            let rk_nozzle_thermal_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.22, 0.24, 0.28),
                metallic: 0.82,
                perceptual_roughness: 0.32,
                emissive: LinearRgba::BLACK,
                ..default()
            });
            parent.spawn((
                PbrBundle {
                    mesh: rk_main_nozzle_mesh,
                    material: rk_nozzle_thermal_mat,
                    transform: Transform::from_xyz(0.0, -0.52, 0.0),
                    ..default()
                },
                RocketNozzleThermalEntity,
            ));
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

    // Vat lieu & mesh cho CHONG CHONG TRE (Doraemon-style gan dinh dau `jaw_soft`, ti le 1:1 met)
    let dk_bamboo_gold_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.80, 0.08),
        emissive: LinearRgba::rgb(0.32, 0.22, 0.01),
        perceptual_roughness: 0.26,
        metallic: 0.45,
        ..default()
    });
    let dk_bamboo_blade_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.99, 0.88, 0.28),
        emissive: LinearRgba::rgb(0.36, 0.24, 0.02),
        perceptual_roughness: 0.30,
        metallic: 0.32,
        ..default()
    });
    let dk_bamboo_blur_mat = materials.add(StandardMaterial {
        base_color: Color::srgba(1.0, 0.94, 0.54, 0.26),
        emissive: LinearRgba::rgb(0.45, 0.38, 0.12),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });
    let dk_wing_gold_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.75, 0.14),
        perceptual_roughness: 0.34,
        metallic: 0.16,
        ..default()
    });

    let bamboo_cup_mesh = meshes.add(Sphere::new(0.0124));
    let bamboo_rim_mesh = meshes.add(Cylinder::new(0.0126, 0.0026));
    let bamboo_shaft_mesh = meshes.add(Cylinder::new(0.0021, 0.024));
    let bamboo_hub_mesh = meshes.add(Sphere::new(0.0042));
    let bamboo_arm_mesh = meshes.add(Cuboid::new(0.031, 0.0022, 0.0076));
    let bamboo_tip_mesh = meshes.add(Sphere::new(0.0038));
    let bamboo_blur_mesh = meshes.add(Cylinder::new(0.035, 0.0014));

    // Mesh cho CANH ROBOT CAM 2 dot (BDX Side Wings gan 2 ben suon `trunk_base`, ti le 1:1 met)
    let wing_bridge_mesh = meshes.add(Cuboid::new(0.0056, 0.0092, 0.064));
    let wing_bridge_cap_mesh = meshes.add(Cuboid::new(0.0068, 0.0112, 0.028));
    let wing_bridge_led_mesh = meshes.add(Cuboid::new(0.0020, 0.0026, 0.015));
    let wing_shoulder_drum_mesh = meshes.add(Cylinder::new(0.0052, 0.0072));
    let wing_shoulder_cap_mesh = meshes.add(Cylinder::new(0.0025, 0.0080));
    let wing_inner_shell_mesh = meshes.add(Cuboid::new(0.026, 0.024, 0.0062));
    let wing_inner_trim_mesh = meshes.add(Cuboid::new(0.017, 0.0072, 0.0026));
    let wing_inner_led_mesh = meshes.add(Cuboid::new(0.0042, 0.0084, 0.0022));
    let wing_mid_joint_mesh = meshes.add(Cuboid::new(0.014, 0.0044, 0.0054));
    let wing_outer_blade_mesh = meshes.add(Cuboid::new(0.022, 0.022, 0.0046));
    let wing_outer_gold_mesh = meshes.add(Cuboid::new(0.016, 0.0062, 0.0048));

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

                    // 2. Neu la `trunk_base` (link 0): gan cum 2 ten lua doi sau lung (Back Jetpack) + Canh Robot Cam 2 ben suon
                    if link_idx == 0 {
                        let bx = sim.duck_cfg.back_offset_x_m;
                        let by = sim.duck_cfg.back_offset_y_m;
                        let bz = sim.duck_cfg.back_half_spacing_z_m;
                        let tilt_rad = sim.duck_cfg.back_tilt_deg.to_radians();
                        parent
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_rotation(q_rest_inv),
                                    visibility: if sim.duck_cfg.back_enabled {
                                        Visibility::Inherited
                                    } else {
                                        Visibility::Hidden
                                    },
                                    ..default()
                                },
                                MicroDuckBackGroupEntity,
                            ))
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

                        // 2b. Cum CANH ROBOT CAM 2 dot (BDX Side Wings) gan 2 ben suon `trunk_base`
                        let wx = sim.duck_cfg.wings_offset_x_m;
                        let wy = sim.duck_cfg.wings_offset_y_m;
                        let wz = sim.duck_cfg.wings_half_spacing_z_m;
                        parent
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_rotation(q_rest_inv),
                                    visibility: if sim.duck_cfg.wings_enabled {
                                        Visibility::Inherited
                                    } else {
                                        Visibility::Hidden
                                    },
                                    ..default()
                                },
                                MicroDuckWingsRootEntity,
                            ))
                            .with_children(|up| {
                                // Dai cau noi sau lung om sat 2 khop vai
                                up.spawn(PbrBundle {
                                    mesh: wing_bridge_mesh.clone(),
                                    material: dk_titanium_mat.clone(),
                                    transform: Transform::from_xyz(-0.047, wy, 0.0),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: wing_bridge_cap_mesh.clone(),
                                    material: dk_shell_mat.clone(),
                                    transform: Transform::from_xyz(-0.050, wy, 0.0),
                                    ..default()
                                });
                                up.spawn(PbrBundle {
                                    mesh: wing_bridge_led_mesh.clone(),
                                    material: dk_led_cyan_mat.clone(),
                                    transform: Transform::from_xyz(-0.054, wy, 0.0),
                                    ..default()
                                });

                                // 2 ben canh Trai (-1 -> -Z) va Phai (+1 -> +Z) — gon dep, KHONG co duoi!
                                for side in [-1_i8, 1_i8] {
                                    let sf = side as f32;
                                    up.spawn((
                                        SpatialBundle {
                                            transform: Transform::from_xyz(wx, wy, sf * wz),
                                            ..default()
                                        },
                                        MicroDuckWingInnerEntity { side },
                                    ))
                                    .with_children(|w_in| {
                                        w_in.spawn(PbrBundle {
                                            mesh: wing_shoulder_drum_mesh.clone(),
                                            material: dk_titanium_mat.clone(),
                                            transform: Transform::from_rotation(
                                                Quat::from_rotation_x(FRAC_PI_2),
                                            ),
                                            ..default()
                                        });
                                        w_in.spawn(PbrBundle {
                                            mesh: wing_shoulder_cap_mesh.clone(),
                                            material: dk_chrome_mat.clone(),
                                            transform: Transform::from_rotation(
                                                Quat::from_rotation_x(FRAC_PI_2),
                                            ),
                                            ..default()
                                        });
                                        w_in.spawn(PbrBundle {
                                            mesh: wing_inner_shell_mesh.clone(),
                                            material: dk_shell_mat.clone(),
                                            transform: Transform::from_xyz(
                                                -0.002,
                                                -0.012,
                                                sf * 0.0042,
                                            ),
                                            ..default()
                                        });
                                        w_in.spawn(PbrBundle {
                                            mesh: wing_inner_trim_mesh.clone(),
                                            material: dk_accent_mat.clone(),
                                            transform: Transform::from_xyz(
                                                -0.001,
                                                -0.007,
                                                sf * 0.0076,
                                            ),
                                            ..default()
                                        });
                                        w_in.spawn(PbrBundle {
                                            mesh: wing_inner_led_mesh.clone(),
                                            material: dk_led_cyan_mat.clone(),
                                            transform: Transform::from_xyz(
                                                0.004,
                                                -0.015,
                                                sf * 0.0078,
                                            ),
                                            ..default()
                                        });

                                        w_in.spawn((
                                            SpatialBundle {
                                                transform: Transform::from_xyz(
                                                    -0.002,
                                                    -0.024,
                                                    sf * 0.004,
                                                ),
                                                ..default()
                                            },
                                            MicroDuckWingOuterEntity { side },
                                        ))
                                        .with_children(|w_out| {
                                            w_out.spawn(PbrBundle {
                                                mesh: wing_mid_joint_mesh.clone(),
                                                material: dk_titanium_mat.clone(),
                                                ..default()
                                            });
                                            w_out.spawn(PbrBundle {
                                                mesh: wing_outer_blade_mesh.clone(),
                                                material: dk_accent_mat.clone(),
                                                transform: Transform::from_xyz(0.0, -0.012, 0.0),
                                                ..default()
                                            });
                                            w_out.spawn(PbrBundle {
                                                mesh: wing_outer_gold_mesh.clone(),
                                                material: dk_wing_gold_mat.clone(),
                                                transform: Transform::from_xyz(-0.002, -0.024, 0.0),
                                                ..default()
                                            });
                                        });
                                    });
                                }
                            });
                    }

                    // 2c. Neu la dau `jaw_soft`: gan CHONG CHONG TRE (Doraemon-style) TRUC TIEP len dinh dau!
                    if link.name == "jaw_soft" {
                        let cx = sim.duck_cfg.bamboo_offset_x_m;
                        let cy = sim.duck_cfg.bamboo_offset_y_m;
                        parent
                            .spawn(SpatialBundle {
                                transform: Transform::from_rotation(q_rest_inv),
                                ..default()
                            })
                            .with_children(|up| {
                                up.spawn((
                                    SpatialBundle {
                                        transform: Transform::from_xyz(cx, cy, 0.0),
                                        visibility: if sim.duck_cfg.bamboo_enabled {
                                            Visibility::Inherited
                                        } else {
                                            Visibility::Hidden
                                        },
                                        ..default()
                                    },
                                    MicroDuckBambooRootEntity,
                                ))
                                .with_children(|bc| {
                                    bc.spawn(PbrBundle {
                                        mesh: bamboo_cup_mesh.clone(),
                                        material: dk_bamboo_gold_mat.clone(),
                                        transform: Transform::from_xyz(0.0, 0.001, 0.0)
                                            .with_scale(Vec3::new(1.0, 0.56, 1.0)),
                                        ..default()
                                    });
                                    bc.spawn(PbrBundle {
                                        mesh: bamboo_rim_mesh.clone(),
                                        material: dk_accent_mat.clone(),
                                        transform: Transform::from_xyz(0.0, 0.0012, 0.0),
                                        ..default()
                                    });
                                    bc.spawn(PbrBundle {
                                        mesh: bamboo_shaft_mesh.clone(),
                                        material: dk_chrome_mat.clone(),
                                        transform: Transform::from_xyz(0.0, 0.019, 0.0),
                                        ..default()
                                    });
                                    bc.spawn((
                                        SpatialBundle {
                                            transform: Transform::from_xyz(0.0, 0.032, 0.0),
                                            ..default()
                                        },
                                        MicroDuckBambooBladeEntity,
                                    ))
                                    .with_children(|blades| {
                                        blades.spawn(PbrBundle {
                                            mesh: bamboo_hub_mesh.clone(),
                                            material: dk_accent_mat.clone(),
                                            ..default()
                                        });
                                        for side in [-1.0_f32, 1.0_f32] {
                                            blades.spawn(PbrBundle {
                                                mesh: bamboo_arm_mesh.clone(),
                                                material: dk_bamboo_blade_mat.clone(),
                                                transform: Transform::from_xyz(
                                                    side * 0.016,
                                                    0.0,
                                                    0.0,
                                                )
                                                .with_rotation(Quat::from_rotation_x(side * 0.16)),
                                                ..default()
                                            });
                                            blades.spawn(PbrBundle {
                                                mesh: bamboo_tip_mesh.clone(),
                                                material: dk_accent_mat.clone(),
                                                transform: Transform::from_xyz(
                                                    side * 0.0315,
                                                    0.0,
                                                    0.0,
                                                )
                                                .with_scale(Vec3::new(1.1, 0.35, 0.95)),
                                                ..default()
                                            });
                                        }
                                        blades.spawn((
                                            PbrBundle {
                                                mesh: bamboo_blur_mesh.clone(),
                                                material: dk_bamboo_blur_mat.clone(),
                                                transform: Transform::from_xyz(0.0, 0.0005, 0.0),
                                                visibility: Visibility::Hidden,
                                                ..default()
                                            },
                                            MicroDuckBambooBlurDiscEntity,
                                        ));
                                    });
                                    // Tang canh dong truc thu 2 (quay nguoc chieu triet mo-men phan luc Yaw!)
                                    bc.spawn((
                                        SpatialBundle {
                                            transform: Transform::from_xyz(0.0, 0.022, 0.0),
                                            visibility: if sim.duck_cfg.bamboo_coaxial {
                                                Visibility::Inherited
                                            } else {
                                                Visibility::Hidden
                                            },
                                            ..default()
                                        },
                                        MicroDuckBambooLowerBladeEntity,
                                    ))
                                    .with_children(|blades| {
                                        blades.spawn(PbrBundle {
                                            mesh: bamboo_hub_mesh.clone(),
                                            material: dk_titanium_mat.clone(),
                                            ..default()
                                        });
                                        for side in [-1.0_f32, 1.0_f32] {
                                            blades.spawn(PbrBundle {
                                                mesh: bamboo_arm_mesh.clone(),
                                                material: dk_bamboo_blade_mat.clone(),
                                                transform: Transform::from_xyz(
                                                    side * 0.016,
                                                    0.0,
                                                    0.0,
                                                )
                                                .with_rotation(Quat::from_rotation_x(-side * 0.16)),
                                                ..default()
                                            });
                                            blades.spawn(PbrBundle {
                                                mesh: bamboo_tip_mesh.clone(),
                                                material: dk_wing_gold_mat.clone(),
                                                transform: Transform::from_xyz(
                                                    side * 0.0315,
                                                    0.0,
                                                    0.0,
                                                )
                                                .with_scale(Vec3::new(1.1, 0.35, 0.95)),
                                                ..default()
                                            });
                                        }
                                    });
                                });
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
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_rotation(q_rest_inv),
                                    visibility: if sim.duck_cfg.boot_enabled {
                                        Visibility::Inherited
                                    } else {
                                        Visibility::Hidden
                                    },
                                    ..default()
                                },
                                MicroDuckBootGroupEntity,
                            ))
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

    // DU CUU HO 3D CHUAN HANG KHONG (12 mui vom cong phong mem + cua thong khi dinh + 12 day Kevlar manh):
    // Tach rieng thanh top-level entity de vom du luon huong thang theo truc thang dung / gio (khong bi cung do theo lung vit!)
    {
        let chute_orange_mat = materials.add(StandardMaterial {
            base_color: Color::srgb(0.95, 0.28, 0.08),
            perceptual_roughness: 0.34,
            metallic: 0.04,
            ..default()
        });
        let chute_white_mat = materials.add(StandardMaterial {
            base_color: Color::srgb(0.97, 0.98, 1.0),
            perceptual_roughness: 0.32,
            metallic: 0.03,
            ..default()
        });
        let chute_trim_mat = materials.add(StandardMaterial {
            base_color: Color::srgb(0.14, 0.16, 0.21),
            perceptual_roughness: 0.48,
            metallic: 0.30,
            ..default()
        });
        let chute_cord_mat = materials.add(StandardMaterial {
            base_color: Color::srgb(0.84, 0.86, 0.90),
            perceptual_roughness: 0.55,
            metallic: 0.10,
            ..default()
        });

        let chute_even_mesh = meshes.add(build_parachute_dome_mesh(true, 12));
        let chute_odd_mesh = meshes.add(build_parachute_dome_mesh(false, 12));
        let vent_ring_mesh = meshes.add(Torus::new(0.011, 0.082));
        let harness_ring_mesh = meshes.add(Torus::new(0.004, 0.012));
        let base_r = 0.58_f32;
        let y_skirt = 0.58_f32;
        let h_dome = 0.27_f32;

        commands
            .spawn((
                SpatialBundle {
                    visibility: Visibility::Hidden,
                    ..default()
                },
                MicroDuckParachuteRootEntity,
            ))
            .with_children(|ch| {
                // 6 mui cam + 6 mui trang xen ke (2 mat trong/ngoai bong muot)
                ch.spawn(PbrBundle {
                    mesh: chute_even_mesh,
                    material: chute_orange_mat,
                    ..default()
                });
                ch.spawn(PbrBundle {
                    mesh: chute_odd_mesh,
                    material: chute_white_mat,
                    ..default()
                });

                // Vanh thong khi dinh vom du (Apex Vent)
                ch.spawn(PbrBundle {
                    mesh: vent_ring_mesh,
                    material: chute_trim_mat.clone(),
                    transform: Transform::from_xyz(0.0, y_skirt + h_dome * 0.985, 0.0),
                    ..default()
                });

                // 2 dai riser ngan noi tu lung vit len 2 vong gom day trai/phai
                for side in [-1.0_f32, 1.0_f32] {
                    let p0 = Vec3::new(0.0, 0.0, side * 0.018);
                    let p1 = Vec3::new(0.0, 0.068, side * 0.026);
                    let diff = p1 - p0;
                    let len = diff.length();
                    ch.spawn(PbrBundle {
                        mesh: meshes.add(Cylinder::new(0.0028, len)),
                        material: chute_trim_mat.clone(),
                        transform: Transform::from_translation((p0 + p1) * 0.5)
                            .with_rotation(Quat::from_rotation_arc(Vec3::Y, diff / len)),
                        ..default()
                    });
                    ch.spawn(PbrBundle {
                        mesh: harness_ring_mesh.clone(),
                        material: chute_trim_mat.clone(),
                        transform: Transform::from_translation(p1)
                            .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                        ..default()
                    });
                }

                // 12 soi day treo Kevlar manh tu 2 vong gom day len 12 duong may mep du
                for g in 0..12 {
                    let phi = g as f32 * TAU / 12.0;
                    let top = Vec3::new(base_r * phi.cos(), y_skirt + 0.004, base_r * phi.sin());
                    let side = if top.z >= 0.0 { 1.0_f32 } else { -1.0_f32 };
                    let bot = Vec3::new(0.0, 0.068, side * 0.026);
                    let diff = top - bot;
                    let len = diff.length().max(0.05);
                    ch.spawn(PbrBundle {
                        mesh: meshes.add(Cylinder::new(0.0014, len)),
                        material: chute_cord_mat.clone(),
                        transform: Transform::from_translation((bot + top) * 0.5)
                            .with_rotation(Quat::from_rotation_arc(Vec3::Y, diff / len)),
                        ..default()
                    });
                }
            });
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

    // Tao texture Heatmap CFD 2D dong (64x48 RGBA8) + mat phang cat 3D hien thi lien tuc trong phong
    let hm_w = 64u32;
    let hm_h = 48u32;
    let mut hm_img = Image::new(
        Extent3d {
            width: hm_w,
            height: hm_h,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        vec![0u8; (hm_w * hm_h * 4) as usize],
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD,
    );
    hm_img.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::ClampToEdge,
        address_mode_v: ImageAddressMode::ClampToEdge,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        ..default()
    });
    let heatmap_image = images.add(hm_img.clone());
    let heatmap_image_v = images.add(hm_img);
    let heatmap_mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(heatmap_image.clone()),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        cull_mode: None,
        ..default()
    });
    let heatmap_mat_v = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(heatmap_image_v.clone()),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        cull_mode: None,
        ..default()
    });
    let hm_mesh = meshes.add(Plane3d::default().mesh().size(1.0, 1.0));
    commands.spawn((
        PbrBundle {
            mesh: hm_mesh.clone(),
            material: heatmap_mat,
            visibility: Visibility::Hidden,
            ..default()
        },
        RoomHeatmapPlaneEntity,
    ));
    commands.spawn((
        PbrBundle {
            mesh: hm_mesh,
            material: heatmap_mat_v,
            visibility: Visibility::Hidden,
            ..default()
        },
        RoomHeatmapVerticalEntity,
    ));

    // =========================================================================
    // 3 MÔ HÌNH 3D CHUYÊN BIỆT CHO TAB "VẬT THỂ BAY":
    // 1. Trực thăng Sao Hỏa NASA Ingenuity (Đồng trục 2 tầng + Tấm pin mặt trời + 4 chân carbon)
    // 2. Trực thăng 1 cánh + Đuôi chống mô-men (Thân khí động + Càng trượt + Cần đuôi + Quạt đuôi)
    // 3. UAV Cánh bằng Prandtl (Thân composite + Cánh chính sải dài + Đuôi chữ T + Cánh quạt đẩy)
    // =========================================================================
    let mat_gold_foil = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.72, 0.22),
        metallic: 0.85,
        perceptual_roughness: 0.28,
        ..default()
    });
    let mat_solar_panel = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.16, 0.36),
        metallic: 0.65,
        perceptual_roughness: 0.18,
        ..default()
    });
    let mat_carbon = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.16, 0.20),
        metallic: 0.35,
        perceptual_roughness: 0.42,
        ..default()
    });
    let mat_heli_body = materials.add(StandardMaterial {
        base_color: Color::srgb(0.88, 0.26, 0.12),
        metallic: 0.35,
        perceptual_roughness: 0.32,
        ..default()
    });
    let mat_heli_glass = materials.add(StandardMaterial {
        base_color: Color::srgba(0.14, 0.32, 0.48, 0.82),
        metallic: 0.2,
        perceptual_roughness: 0.08,
        alpha_mode: AlphaMode::Blend,
        ..default()
    });
    let mat_uav_white = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.94, 0.97),
        metallic: 0.15,
        perceptual_roughness: 0.30,
        ..default()
    });
    let mat_uav_accent = materials.add(StandardMaterial {
        base_color: Color::srgb(0.12, 0.62, 0.92),
        metallic: 0.25,
        perceptual_roughness: 0.28,
        ..default()
    });

    // 1. NASA Ingenuity Coaxial Helicopter
    commands
        .spawn((
            SpatialBundle {
                visibility: Visibility::Hidden,
                ..default()
            },
            NasaIngenuityRootEntity,
        ))
        .with_children(|parent| {
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.18, 0.16, 0.18)),
                material: mat_gold_foil.clone(),
                transform: Transform::from_xyz(0.0, 0.04, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cylinder::new(0.015, 0.34)),
                material: mat_carbon.clone(),
                transform: Transform::from_xyz(0.0, 0.22, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.42, 0.014, 0.18)),
                material: mat_solar_panel.clone(),
                transform: Transform::from_xyz(0.0, 0.40, 0.0),
                ..default()
            });
            for i in 0..4 {
                let ang = (i as f32 + 0.5) * std::f32::consts::FRAC_PI_2;
                let dir = Vec3::new(ang.cos(), 0.0, ang.sin());
                let rot_leg = Quat::from_rotation_y(-ang) * Quat::from_rotation_z(0.55);
                parent.spawn(PbrBundle {
                    mesh: meshes.add(Cylinder::new(0.009, 0.32)),
                    material: mat_carbon.clone(),
                    transform: Transform {
                        translation: dir * 0.13 + Vec3::new(0.0, -0.06, 0.0),
                        rotation: rot_leg,
                        ..default()
                    },
                    ..default()
                });
                parent.spawn(PbrBundle {
                    mesh: meshes.add(Cylinder::new(0.026, 0.012)),
                    material: mat_gold_foil.clone(),
                    transform: Transform::from_xyz(dir.x * 0.21, -0.18, dir.z * 0.21),
                    ..default()
                });
            }
            parent
                .spawn((
                    SpatialBundle {
                        transform: Transform::from_xyz(0.0, 0.33, 0.0),
                        ..default()
                    },
                    NasaIngenuityUpperRotorEntity,
                ))
                .with_children(|r| {
                    r.spawn(PbrBundle {
                        mesh: meshes.add(Cuboid::new(0.68, 0.009, 0.048)),
                        material: mat_carbon.clone(),
                        ..default()
                    });
                });
            parent
                .spawn((
                    SpatialBundle {
                        transform: Transform::from_xyz(0.0, 0.25, 0.0),
                        ..default()
                    },
                    NasaIngenuityLowerRotorEntity,
                ))
                .with_children(|r| {
                    r.spawn(PbrBundle {
                        mesh: meshes.add(Cuboid::new(0.68, 0.009, 0.048)),
                        material: mat_carbon.clone(),
                        ..default()
                    });
                });
        });

    // 2. Single-Rotor Helicopter (1 cánh chính + Cần đuôi + Quạt đuôi)
    commands
        .spawn((
            SpatialBundle {
                visibility: Visibility::Hidden,
                ..default()
            },
            SingleHeliRootEntity,
        ))
        .with_children(|parent| {
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.46, 0.22, 0.22)),
                material: mat_heli_body.clone(),
                transform: Transform::from_xyz(0.02, 0.06, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Sphere::new(0.12)),
                material: mat_heli_glass.clone(),
                transform: Transform::from_xyz(0.24, 0.08, 0.0).with_scale(Vec3::new(1.15, 0.88, 0.86)),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.58, 0.055, 0.055)),
                material: mat_heli_body.clone(),
                transform: Transform::from_xyz(-0.46, 0.10, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.10, 0.22, 0.024)),
                material: mat_heli_body.clone(),
                transform: Transform::from_xyz(-0.74, 0.16, 0.0),
                ..default()
            });
            for side in [-1.0_f32, 1.0] {
                parent.spawn(PbrBundle {
                    mesh: meshes.add(Cuboid::new(0.54, 0.018, 0.018)),
                    material: mat_carbon.clone(),
                    transform: Transform::from_xyz(0.04, -0.14, side * 0.14),
                    ..default()
                });
                for x_st in [-0.10_f32, 0.14] {
                    parent.spawn(PbrBundle {
                        mesh: meshes.add(Cylinder::new(0.009, 0.14)),
                        material: mat_carbon.clone(),
                        transform: Transform::from_xyz(x_st, -0.07, side * 0.12),
                        ..default()
                    });
                }
            }
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cylinder::new(0.018, 0.16)),
                material: mat_carbon.clone(),
                transform: Transform::from_xyz(0.0, 0.22, 0.0),
                ..default()
            });
            parent
                .spawn((
                    SpatialBundle {
                        transform: Transform::from_xyz(0.0, 0.30, 0.0),
                        ..default()
                    },
                    SingleHeliMainRotorEntity,
                ))
                .with_children(|r| {
                    r.spawn(PbrBundle {
                        mesh: meshes.add(Cuboid::new(0.76, 0.010, 0.052)),
                        material: mat_carbon.clone(),
                        ..default()
                    });
                });
            parent
                .spawn((
                    SpatialBundle {
                        transform: Transform::from_xyz(-0.75, 0.18, 0.045),
                        ..default()
                    },
                    SingleHeliTailRotorEntity,
                ))
                .with_children(|r| {
                    r.spawn(PbrBundle {
                        mesh: meshes.add(Cuboid::new(0.022, 0.20, 0.010)),
                        material: mat_gold_foil.clone(),
                        ..default()
                    });
                });
        });

    // 3. Fixed-Wing UAV (Máy bay cánh bằng sải rộng + Đuôi chữ T + Quạt đẩy)
    commands
        .spawn((
            SpatialBundle {
                visibility: Visibility::Hidden,
                ..default()
            },
            FixedWingUavRootEntity,
        ))
        .with_children(|parent| {
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.78, 0.11, 0.12)),
                material: mat_uav_white.clone(),
                transform: Transform::from_xyz(0.0, 0.02, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Sphere::new(0.068)),
                material: mat_uav_accent.clone(),
                transform: Transform::from_xyz(0.41, 0.02, 0.0).with_scale(Vec3::new(1.3, 0.85, 0.85)),
                ..default()
            });
            for side in [-1.0_f32, 1.0] {
                parent.spawn(PbrBundle {
                    mesh: meshes.add(Cuboid::new(0.18, 0.016, 0.62)),
                    material: mat_uav_white.clone(),
                    transform: Transform {
                        translation: Vec3::new(0.06, 0.075, side * 0.34),
                        rotation: Quat::from_rotation_x(-side * 0.08),
                        ..default()
                    },
                    ..default()
                });
                parent.spawn(PbrBundle {
                    mesh: meshes.add(Cuboid::new(0.14, 0.07, 0.016)),
                    material: mat_uav_accent.clone(),
                    transform: Transform::from_xyz(0.05, 0.12, side * 0.64),
                    ..default()
                });
            }
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.11, 0.014, 0.38)),
                material: mat_uav_accent.clone(),
                transform: Transform::from_xyz(-0.37, 0.14, 0.0),
                ..default()
            });
            parent.spawn(PbrBundle {
                mesh: meshes.add(Cuboid::new(0.13, 0.16, 0.016)),
                material: mat_uav_white.clone(),
                transform: Transform::from_xyz(-0.36, 0.10, 0.0),
                ..default()
            });
            parent
                .spawn((
                    SpatialBundle {
                        transform: Transform::from_xyz(-0.42, 0.02, 0.0),
                        ..default()
                    },
                    FixedWingUavPropEntity,
                ))
                .with_children(|r| {
                    r.spawn(PbrBundle {
                        mesh: meshes.add(Cuboid::new(0.012, 0.24, 0.026)),
                        material: mat_carbon.clone(),
                        ..default()
                    });
                });
        });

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
        floor_concrete_mat,
        floor_water_bed_mat,
        floor_ice_mat,
        floor_grass_mat,
        floor_sand_mat,
        floor_wet_asphalt_mat,
        heatmap_image,
        heatmap_image_v,
        last_ground_surface: sim.ground_surface,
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

    // Cap nhat pha dao dong rieng 3D cho FEM Modal Analysis (ngay ca khi dang Pause de soi Mode 1/2/3!)
    let raw_dt = time.delta_seconds();
    if raw_dt > 1e-4 {
        let inst_fps = (1.0 / raw_dt).clamp(1.0, 240.0);
        sim.live_fps = sim.live_fps * 0.90 + inst_fps * 0.10;
        sim.live_frame_ms = sim.live_frame_ms * 0.90 + (raw_dt * 1000.0) * 0.10;
    }
    let vis_dt = raw_dt.min(0.033);
    sim.world.fem.step_modal_phase(vis_dt);

    if sim.replay.scrubbing {
        sim.is_running = false;
        if let Some(frame) = sim.replay.current_frame().cloned() {
            sim.world.apply_replay_frame(&frame);
        }
    } else if sim.is_running {
        let dt = sim.world.dt();
        let frame_dt = vis_dt * sim.time_scale;
        // Gioi han tich luy toi da 0.024s (<= 12 buoc/frame) de giu UI & xoay camera luon muot, khong bi giat!
        sim.accumulator = (sim.accumulator + frame_dt).min(dt * 12.0);

        if sim.accumulator >= dt {
            sim.world.begin_render_frame();
        }
        let mut steps = 0usize;
        while sim.accumulator >= dt && steps < 12 {
            sim.world.step();
            sim.sample_flight_clip_step(dt);
            sim.accumulator -= dt;
            steps += 1;
            if steps % 3 == 0 {
                sim.record_trails();
            }
        }
        let s = &mut *sim;
        s.replay.capture_if_due(&s.world, 0.025);
    } else if sim.step_once_requested {
        sim.step_once_requested = false;
        sim.world.begin_render_frame();
        for _ in 0..8 {
            sim.world.step();
        }
        sim.record_trails();
        let s = &mut *sim;
        s.replay.capture_if_due(&s.world, 0.001);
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
    if sim.wind_speed < 0.25
        && !sim.gust_enabled
        && !sim.thermal_enabled
        && sim.wind_flow_mode != WindFlowMode::VortexSwirl
    {
        return;
    }

    let t = sim.world.time;
    let xs = [-2.0_f32, 1.0, 4.0, 7.0, 10.0];
    let ys = [0.45_f32, 2.0, 4.0];
    let zs = [-2.0_f32, 0.0, 2.0];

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
        ground_surface: sim.ground_surface,
        ground_youngs_modulus: sim.world.env.ground_youngs_modulus,
        ground_poisson_ratio: sim.world.env.ground_poisson_ratio,
        enable_gravity: use_gravity,
        enable_drag: use_drag,
        enable_wind: use_wind,
        enable_magnus: use_magnus,
        enable_buoyancy: use_buoyancy,
        enable_friction: use_friction,
        ..sim.world.env.clone()
    };
    if !use_wind {
        sample_env.enable_wind = false;
    }

    let dt = 0.014_f32;
    let max_steps = 400usize; // ~5.6 giay, 2x nhanh hon moi frame ma giu nguyen do chinh xac!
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
    if sim.world.fem.enabled {
        draw_fem_structure_gizmos(&mut gizmos, &sim);
    }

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

        // Vong muc tieu bay khi dang o che do Bay ten lua, Chong chong tre, Vo canh hoac Nhay du
        if matches!(
            dk.mode,
            crate::physics::robotics::duck_rocket::DuckControlMode::JetpackFlight
                | crate::physics::robotics::duck_rocket::DuckControlMode::BambooCopterFlight
                | crate::physics::robotics::duck_rocket::DuckControlMode::WingFlapFlight
                | crate::physics::robotics::duck_rocket::DuckControlMode::ParachuteGlide
        ) && (dk.cfg.enable_altitude_hold || dk.cfg.enable_position_hold)
        {
            let tx = if dk.cfg.enable_position_hold {
                dk.cfg.target_x_m
            } else {
                com.x
            };
            let ty = if dk.mode == crate::physics::robotics::duck_rocket::DuckControlMode::ParachuteGlide {
                0.02
            } else if dk.cfg.enable_altitude_hold {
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
                (0.22 * s).max(0.14),
                Color::srgba(1.0, 0.56, 0.16, 0.72),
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

            // Vector luc nang CHONG CHONG TRE + vong downwash duoi canh quat
            if dk.cfg.bamboo_enabled && dk.bamboo_thrust_n > 0.08 {
                let bp = Vec3::new(
                    dk.bamboo_world_pos.x,
                    dk.bamboo_world_pos.y,
                    dk.bamboo_world_pos.z,
                );
                let bf = Vec3::new(
                    dk.bamboo_world_force.x,
                    dk.bamboo_world_force.y,
                    dk.bamboo_world_force.z,
                );
                let arrow = scale_force_vis(bf, 0.14 * s, 0.52 * s);
                gizmos.arrow(bp, bp + arrow, Color::srgb(0.99, 0.86, 0.22));

                let dw = Vec3::new(
                    dk.bamboo_world_downwash_dir.x,
                    dk.bamboo_world_downwash_dir.y,
                    dk.bamboo_world_downwash_dir.z,
                )
                .normalize_or_zero();
                let r_eff = (dk.cfg.bamboo_rotor_radius_m * s).max(0.03);
                for ring in 0..2 {
                    let ph = ((sim.world.time * 4.5 + ring as f32 * 0.5) % 1.0).clamp(0.0, 1.0);
                    let rpos = bp + dw * (0.04 * s + ph * 0.26 * s);
                    let alpha = (1.0 - ph) * 0.48 * dk.bamboo_throttle.clamp(0.2, 1.0);
                    draw_surface_ring(
                        &mut gizmos,
                        rpos,
                        dw,
                        r_eff * (0.8 + ph * 0.55),
                        Color::srgba(1.0, 0.90, 0.35, alpha),
                    );
                }
            }

            // 2 vector luc nang khi dong hoc Airfoil cua CANH ROBOT CAM (xanh la ngoc)
            if dk.cfg.wings_enabled {
                for (cp, lf) in [
                    (dk.wings_left_cp_world, dk.wings_left_lift_vec),
                    (dk.wings_right_cp_world, dk.wings_right_lift_vec),
                ] {
                    let fv = Vec3::new(lf.x, lf.y, lf.z);
                    if fv.length() > 0.04 {
                        let p = Vec3::new(cp.x, cp.y, cp.z);
                        let arrow = scale_force_vis(fv, 0.10 * s, 0.42 * s);
                        gizmos.arrow(p, p + arrow, Color::srgb(0.22, 0.95, 0.56));
                    }
                }
            }

            // Vector luc can & luon cua DU KHI DONG HOC (F_du - mau cam cuu ho ruc ro)
            if dk.parachute_deploy_frac > 0.05 {
                let pf = Vec3::new(
                    dk.parachute_force_vec.x,
                    dk.parachute_force_vec.y,
                    dk.parachute_force_vec.z,
                );
                if pf.length() > 0.05 {
                    let pp = Vec3::new(
                        dk.parachute_world_pos.x,
                        dk.parachute_world_pos.y,
                        dk.parachute_world_pos.z,
                    );
                    let arrow = scale_force_vis(pf, 0.14 * s, 0.58 * s);
                    gizmos.arrow(pp, pp + arrow, Color::srgb(1.0, 0.42, 0.10));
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

/// Dong bo vi tri & goc xoay thuc te cua 15 link MicroDuck + 4 ong ten lua
pub fn sync_duck_visuals_system(
    sim: NonSend<SimState>,
    mut group_queries: ParamSet<(
        Query<(&MicroDuckLinkEntity, &mut Transform, &mut Visibility)>,
        Query<(&MicroDuckBackPodEntity, &mut Transform)>,
        Query<(&MicroDuckBootPodEntity, &mut Transform)>,
        Query<(&MicroDuckFlameEntity, &mut Transform, &mut Visibility)>,
        Query<&mut Visibility, With<MicroDuckBackGroupEntity>>,
        Query<&mut Visibility, With<MicroDuckBootGroupEntity>>,
    )>,
) {
    let dk = &sim.world.duck;
    let s = dk.cfg.scale.max(0.25);
    let show_duck_mesh = dk.enabled && !sim.uses_custom_aircraft_mesh();

    for (link_ent, mut tf, mut vis) in group_queries.p0().iter_mut() {
        *vis = if show_duck_mesh {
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
    for (pod, mut tf) in group_queries.p1().iter_mut() {
        tf.translation = Vec3::new(
            dk.cfg.back_offset_x_m,
            dk.cfg.back_offset_y_m,
            pod.side as f32 * dk.cfg.back_half_spacing_z_m,
        );
        tf.rotation = Quat::from_rotation_z(-back_tilt);
    }

    let boot_tilt = dk.cfg.boot_tilt_deg.to_radians();
    for (pod, mut tf) in group_queries.p2().iter_mut() {
        tf.translation = Vec3::new(
            dk.cfg.boot_offset_x_m,
            dk.cfg.boot_offset_y_m,
            pod.side as f32 * dk.cfg.boot_outward_z_m,
        );
        tf.rotation = Quat::from_rotation_z(-boot_tilt);
    }

    let flicker_a = 0.86 + 0.28 * (sim.world.time * 58.0).sin().abs();
    let flicker_b = 0.88 + 0.24 * (sim.world.time * 73.0 + 1.3).cos().abs();
    for (fl, mut tf, mut vis) in group_queries.p3().iter_mut() {
        let th = if show_duck_mesh && !dk.fuel_empty && fl.index < 4 {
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

    // Bat/tat hien thi cum 2 ten lua lung & 2 ten lua chan theo cong tac config
    for mut vis in group_queries.p4().iter_mut() {
        *vis = if show_duck_mesh && dk.cfg.back_enabled {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
    }
    for mut vis in group_queries.p5().iter_mut() {
        *vis = if show_duck_mesh && dk.cfg.boot_enabled {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
    }
}

/// Đồng bộ 3 mô hình 3D chuyên biệt (Trực thăng NASA Đồng trục, Trực thăng 1 cánh, UAV Cánh bằng) theo đúng trạng thái vật lý 6-DOF thật!
pub fn sync_custom_aircraft_visuals_system(
    sim: NonSend<SimState>,
    mut queries: ParamSet<(
        Query<(&mut Transform, &mut Visibility), With<NasaIngenuityRootEntity>>,
        Query<&mut Transform, With<NasaIngenuityUpperRotorEntity>>,
        Query<&mut Transform, With<NasaIngenuityLowerRotorEntity>>,
        Query<(&mut Transform, &mut Visibility), With<SingleHeliRootEntity>>,
        Query<&mut Transform, With<SingleHeliMainRotorEntity>>,
        Query<&mut Transform, With<SingleHeliTailRotorEntity>>,
        Query<(&mut Transform, &mut Visibility), With<FixedWingUavRootEntity>>,
        Query<&mut Transform, With<FixedWingUavPropEntity>>,
    )>,
) {
    let dk = &sim.world.duck;
    let custom_active = sim.uses_custom_aircraft_mesh();
    let pos = dk
        .handle
        .and_then(|h| sim.world.bodies.get(h))
        .map(|rb| {
            let t = rb.translation();
            Vec3::new(t.x, t.y, t.z)
        })
        .unwrap_or(Vec3::new(0.0, 0.25, 0.0));
    // QUAN TRỌNG: Dùng link_upright_rot(0) để khử góc xoay rest của trunk_base (MuJoCo Z-up -> Bevy +X mũi, +Y lên, +Z phải)!
    let rot = dk
        .link_upright_rot(0, &sim.world.bodies)
        .map(|q| Quat::from_xyzw(q.i, q.j, q.k, q.w))
        .unwrap_or(Quat::IDENTITY);

    let show_nasa = custom_active && sim.flying_vehicle == FlyingVehicleKind::NasaIngenuityCoaxial;
    let show_heli = custom_active && sim.flying_vehicle == FlyingVehicleKind::SingleRotorHelicopter;
    let show_uav = custom_active && sim.flying_vehicle == FlyingVehicleKind::FixedWingUav;

    for (mut tf, mut vis) in queries.p0().iter_mut() {
        *vis = if show_nasa { Visibility::Visible } else { Visibility::Hidden };
        tf.translation = pos;
        tf.rotation = rot;
    }
    let nasa_r_scale = (dk.cfg.bamboo_rotor_radius_m / 0.34).clamp(0.45, 2.2);
    for mut tf in queries.p1().iter_mut() {
        tf.rotation = Quat::from_rotation_y(dk.bamboo_angle_rad);
        tf.scale = Vec3::new(nasa_r_scale, 1.0, 1.0);
    }
    for mut tf in queries.p2().iter_mut() {
        tf.rotation = Quat::from_rotation_y(dk.bamboo_lower_angle_rad);
        tf.scale = Vec3::new(nasa_r_scale, 1.0, 1.0);
    }

    for (mut tf, mut vis) in queries.p3().iter_mut() {
        *vis = if show_heli { Visibility::Visible } else { Visibility::Hidden };
        tf.translation = pos;
        tf.rotation = rot;
    }
    let heli_r_scale = (dk.cfg.bamboo_rotor_radius_m / 0.38).clamp(0.50, 2.2);
    for mut tf in queries.p4().iter_mut() {
        tf.rotation = Quat::from_rotation_y(dk.bamboo_angle_rad);
        tf.scale = Vec3::new(heli_r_scale, 1.0, 1.0);
    }
    for mut tf in queries.p5().iter_mut() {
        tf.rotation = Quat::from_rotation_z(dk.bamboo_angle_rad * 4.5);
    }

    for (mut tf, mut vis) in queries.p6().iter_mut() {
        *vis = if show_uav { Visibility::Visible } else { Visibility::Hidden };
        tf.translation = pos;
        tf.rotation = rot;
        let span_s = (dk.cfg.wings_aspect_ratio / 5.2).clamp(0.65, 1.85);
        tf.scale = Vec3::new(1.0, 1.0, span_s);
    }
    for mut tf in queries.p7().iter_mut() {
        let spin = sim.world.time * if dk.cfg.back_enabled { 48.0 } else { 14.0 };
        tf.rotation = Quat::from_rotation_x(spin);
    }
}

/// Dong bo hien thi & chuyen dong Chong chong tre (1 canh / dong truc 2 tang) + Canh vit gon (KHONG duoi!)
pub fn sync_duck_accessories_visuals_system(
    sim: NonSend<SimState>,
    mut acc_queries: ParamSet<(
        Query<(&mut Transform, &mut Visibility), With<MicroDuckBambooRootEntity>>,
        Query<(&mut Transform, &mut Visibility), With<MicroDuckBambooBladeEntity>>,
        Query<(&mut Transform, &mut Visibility), With<MicroDuckBambooLowerBladeEntity>>,
        Query<&mut Visibility, With<MicroDuckBambooBlurDiscEntity>>,
        Query<&mut Visibility, With<MicroDuckWingsRootEntity>>,
        Query<(&MicroDuckWingInnerEntity, &mut Transform)>,
        Query<(&MicroDuckWingOuterEntity, &mut Transform)>,
    )>,
) {
    let dk = &sim.world.duck;
    let show_duck_acc = dk.enabled && !sim.uses_custom_aircraft_mesh();

    // Dong bo CHONG CHONG TRE (vi tri dinh dau + goc quay 1 hoac 2 tang dong truc + ti le sai canh that!)
    for (mut tf, mut vis) in acc_queries.p0().iter_mut() {
        *vis = if show_duck_acc && dk.cfg.bamboo_enabled {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
        tf.translation = Vec3::new(dk.cfg.bamboo_offset_x_m, dk.cfg.bamboo_offset_y_m, 0.0);
    }
    let rotor_vis_scale = (dk.cfg.bamboo_rotor_radius_m / 0.035).clamp(0.75, 4.8);
    for (mut tf, _vis) in acc_queries.p1().iter_mut() {
        tf.rotation = Quat::from_rotation_y(dk.bamboo_angle_rad);
        tf.scale = Vec3::new(rotor_vis_scale, 1.0, rotor_vis_scale);
    }
    for (mut tf, mut vis) in acc_queries.p2().iter_mut() {
        *vis = if dk.cfg.bamboo_enabled && dk.cfg.bamboo_coaxial {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
        tf.rotation = Quat::from_rotation_y(dk.bamboo_lower_angle_rad);
        tf.scale = Vec3::new(rotor_vis_scale, 1.0, rotor_vis_scale);
    }
    for mut vis in acc_queries.p3().iter_mut() {
        *vis = if dk.cfg.bamboo_enabled && dk.bamboo_rpm > 1200.0 {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
    }

    // Dong bo CANH VIT GON (ty le gon dep khop voi than MicroDuck, dap ham roi & gap co tay nhip nang!)
    for mut vis in acc_queries.p4().iter_mut() {
        *vis = if show_duck_acc && dk.cfg.wings_enabled {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
    }
    let spread_rad = dk.wings_current_spread_deg.to_radians();
    let dihedral_rad = dk.cfg.wings_dihedral_deg.to_radians();
    let spread_frac = (dk.wings_current_spread_deg / 85.0).clamp(0.0, 1.0);
    let phys_span_each =
        (dk.cfg.wings_area_each_m2 / dk.cfg.wings_chord_m.max(0.04)).clamp(0.08, 0.55);
    let wing_len_scale = (phys_span_each / 0.072).clamp(1.0, 5.2);
    let wing_chord_scale = (dk.cfg.wings_chord_m / 0.036).clamp(1.0, 3.6);

    for (w_in, mut tf) in acc_queries.p5().iter_mut() {
        let sf = w_in.side as f32;
        let flap_side = if w_in.side < 0 {
            dk.wings_left_flap_rad
        } else {
            dk.wings_right_flap_rad
        };
        let pitch_side = if w_in.side < 0 {
            dk.wings_left_pitch_rad
        } else {
            dk.wings_right_pitch_rad
        };
        tf.translation = Vec3::new(
            dk.cfg.wings_offset_x_m,
            dk.cfg.wings_offset_y_m,
            sf * dk.cfg.wings_half_spacing_z_m,
        );
        let roll_open = -sf * (spread_rad + dihedral_rad * spread_frac + flap_side);
        let pitch_inc = (pitch_side * spread_frac).clamp(-0.45, 0.65);
        // Xoay pitch/feathering quanh truc doc sai canh (-Y) truoc, sau do mo canh theo truc X (khong xoay Z lam canh quat ngang!)
        tf.rotation = Quat::from_rotation_x(roll_open) * Quat::from_rotation_y(-sf * pitch_inc);
        tf.scale = Vec3::new(wing_chord_scale, wing_len_scale, 1.0);
    }
    for (w_out, mut tf) in acc_queries.p6().iter_mut() {
        let sf = w_out.side as f32;
        let outer_fold = sf * ((1.0 - spread_frac) * 0.28 + dk.wings_outer_fold_rad);
        tf.rotation = Quat::from_rotation_x(outer_fold);
    }
}

/// Tao luoi 3D vom du 12 mui cong phong mem tu nhien (2 mat trong/ngoai, mep du uon luon & cua thong khi dinh)
fn build_parachute_dome_mesh(even_gores: bool, num_gores: usize) -> Mesh {
    let base_r = 0.58_f32;
    let y_skirt = 0.58_f32;
    let h_dome = 0.27_f32;
    let u_steps: usize = 10;
    let v_steps: usize = 6;

    let mut positions: Vec<[f32; 3]> = Vec::new();
    let mut normals: Vec<[f32; 3]> = Vec::new();
    let mut uvs: Vec<[f32; 2]> = Vec::new();
    let mut indices: Vec<u32> = Vec::new();

    let eval_pt = |phi0: f32, dphi: f32, u: f32, v: f32| -> Vec3 {
        let theta = 0.145 + u * (FRAC_PI_2 - 0.145);
        let r_base = base_r * theta.sin();
        let y_base = y_skirt + h_dome * theta.cos();
        let pillow = (PI * v).sin() * (PI * u).sin().powf(0.70);
        let r = r_base * (1.0 + 0.058 * pillow);
        let skirt_arch = 0.022 * (PI * v).sin() * u.powf(1.6);
        let y = y_base + skirt_arch + 0.018 * pillow;
        let phi = phi0 + v * dphi;
        Vec3::new(r * phi.cos(), y, r * phi.sin())
    };

    let dphi = TAU / num_gores as f32;
    for g in 0..num_gores {
        if (g % 2 == 0) != even_gores {
            continue;
        }
        let phi0 = g as f32 * dphi;
        let mut grid_p = vec![vec![Vec3::ZERO; v_steps + 1]; u_steps + 1];
        let mut grid_n = vec![vec![Vec3::Y; v_steps + 1]; u_steps + 1];

        for iu in 0..=u_steps {
            let u = iu as f32 / u_steps as f32;
            for iv in 0..=v_steps {
                let v = iv as f32 / v_steps as f32;
                grid_p[iu][iv] = eval_pt(phi0, dphi, u, v);
            }
        }
        for iu in 0..=u_steps {
            for iv in 0..=v_steps {
                let p_u0 = grid_p[iu.saturating_sub(1)][iv];
                let p_u1 = grid_p[(iu + 1).min(u_steps)][iv];
                let p_v0 = grid_p[iu][iv.saturating_sub(1)];
                let p_v1 = grid_p[iu][(iv + 1).min(v_steps)];
                let du = p_u1 - p_u0;
                let dv = p_v1 - p_v0;
                let mut n = dv.cross(du).normalize_or_zero();
                let p = grid_p[iu][iv];
                let radial_out = Vec3::new(p.x, (p.y - y_skirt + 0.08).max(0.05), p.z);
                if n.dot(radial_out) < 0.0 {
                    n = -n;
                }
                grid_n[iu][iv] = if n.length_squared() > 0.1 { n } else { Vec3::Y };
            }
        }

        // 1. Mat ngoai (Outer shell) + 2. Mat trong (Inner shell lech vao trong 2.5mm de sang dep tu ben duoi!)
        for shell in 0..2 {
            let base_idx = positions.len() as u32;
            let flip = shell == 1;
            let offset = if flip { -0.0025 } else { 0.0 };
            for iu in 0..=u_steps {
                let u = iu as f32 / u_steps as f32;
                for iv in 0..=v_steps {
                    let v = iv as f32 / v_steps as f32;
                    let n_out = grid_n[iu][iv];
                    let p = grid_p[iu][iv] + n_out * offset;
                    let n = if flip { -n_out } else { n_out };
                    positions.push([p.x, p.y, p.z]);
                    normals.push([n.x, n.y, n.z]);
                    uvs.push([v, u]);
                }
            }
            let row = (v_steps + 1) as u32;
            for iu in 0..u_steps as u32 {
                for iv in 0..v_steps as u32 {
                    let i00 = base_idx + iu * row + iv;
                    let i10 = base_idx + (iu + 1) * row + iv;
                    let i01 = base_idx + iu * row + (iv + 1);
                    let i11 = base_idx + (iu + 1) * row + (iv + 1);
                    if !flip {
                        indices.extend_from_slice(&[i00, i01, i11, i00, i11, i10]);
                    } else {
                        indices.extend_from_slice(&[i00, i11, i01, i00, i10, i11]);
                    }
                }
            }
        }
    }

    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default());
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uvs);
    mesh.insert_indices(Indices::U32(indices));
    mesh
}

/// Dong bo hien thi, vi tri neo lung trong world-space, do phong vom du va goc nghieng lai mem mai (KHONG gan cung theo lung vit!)
pub fn sync_duck_parachute_visuals_system(
    sim: NonSend<SimState>,
    mut chute_q: Query<(&mut Transform, &mut Visibility), With<MicroDuckParachuteRootEntity>>,
) {
    let dk = &sim.world.duck;
    let frac = dk.parachute_deploy_frac.clamp(0.0, 1.0);
    let show = dk.enabled && dk.cfg.parachute_enabled && frac > 0.02;

    let Some(dh) = dk.handle else {
        for (_, mut vis) in chute_q.iter_mut() {
            *vis = Visibility::Hidden;
        }
        return;
    };
    let Some(rb) = sim.world.bodies.get(dh) else {
        return;
    };

    let s = dk.cfg.scale.max(0.25);
    let tp = rb.translation();
    let tr = rb.rotation();
    let q_body = Quat::from_xyzw(tr.i, tr.j, tr.k, tr.w);
    let q_up = q_body * Quat::from_rotation_x(FRAC_PI_2);
    let harness_world = Vec3::new(tp.x, tp.y, tp.z) + q_up * Vec3::new(-0.02 * s, 0.038 * s, 0.0);

    // Huong ngang Yaw cua vit trong khong gian the gioi
    let fwd_w = q_up * Vec3::X;
    let yaw = (-fwd_w.z).atan2(fwd_w.x);
    let breath = 1.0 + 0.018 * (sim.world.time * 4.5).sin() * frac;
    let sway_bank = 0.025 * (sim.world.time * 2.1).sin() * frac;
    let sway_pitch = 0.020 * (sim.world.time * 1.7 + 0.8).cos() * frac;

    for (mut tf, mut vis) in chute_q.iter_mut() {
        *vis = if show {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if show {
            let r_scale = (dk.cfg.parachute_radius_m / 0.58).clamp(0.40, 2.40) * s;
            let l_scale = (dk.cfg.parachute_line_length_m / 0.58).clamp(0.45, 2.40) * s;
            let inflate_y = (frac * 1.45).clamp(0.14, 1.0);
            let inflate_xz = (0.14 + 0.86 * frac.powf(0.85)).clamp(0.14, 1.0) * breath;
            tf.translation = harness_world;
            tf.scale = Vec3::new(r_scale * inflate_xz, l_scale * inflate_y, r_scale * inflate_xz);
            tf.rotation = Quat::from_rotation_y(yaw)
                * Quat::from_rotation_x(dk.parachute_canopy_bank_rad * 0.75 + sway_bank)
                * Quat::from_rotation_z(dk.parachute_canopy_pitch_rad * 0.75 + sway_pitch);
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

        // Hiển thị 3D Cột khí nóng bốc lên (Thermal Updraft Column — vòng xoắn cam ấm đi lên)
        if sim.thermal_enabled && sim.enable_wind && !sim.is_vacuum {
            let tc = Vec3::new(sim.thermal_center_x, 0.0, sim.thermal_center_z);
            let rt = sim.thermal_radius_m.max(0.5);
            let phase = (sim.world.time * 0.85).fract();
            for k in 0..5 {
                let y = 0.3 + ((k as f32 + phase) / 5.0) * 6.0;
                let alpha = (1.0 - y / 6.8).clamp(0.12, 0.55);
                draw_ground_ring(
                    gizmos,
                    Vec3::new(tc.x, y, tc.z),
                    rt * (0.75 + 0.04 * y),
                    Color::srgba(1.0, 0.58, 0.16, alpha),
                );
            }
            for s in 0..4 {
                let ang = s as f32 * std::f32::consts::FRAC_PI_2 + sim.world.time * 0.7;
                let base = Vec3::new(tc.x + ang.cos() * rt * 0.45, 0.4, tc.z + ang.sin() * rt * 0.45);
                gizmos.arrow(base, base + Vec3::Y * 2.2, Color::srgba(1.0, 0.65, 0.20, 0.55));
            }
        }

        // Hiển thị 3D Mặt sóng Gió giật 1-Cosine (Discrete Aviation Gust Wavefront)
        if sim.gust_enabled && sim.enable_wind && !sim.is_vacuum {
            let dt_g = sim.world.time - sim.gust_trigger_time;
            let dm = sim.gust_length_m.max(0.5);
            let wv = sim.gust_wave_speed_mps.max(1.0);
            let front_d = dt_g * wv;
            if front_d >= -8.0 && front_d - 2.0 * dm <= 12.0 {
                let az = sim.gust_azimuth_deg.to_radians();
                let dir = Vec3::new(az.cos(), 0.0, az.sin());
                let perp = Vec3::new(-dir.z, 0.0, dir.x);
                let peak_center = dir * (front_d - dm);
                let gust_col = Color::srgba(0.25, 0.92, 1.0, 0.68);
                for h_i in 0..4 {
                    let y = 0.6 + h_i as f32 * 1.15;
                    let p_l = Vec3::new(peak_center.x, y, peak_center.z) - perp * 5.0;
                    let p_r = Vec3::new(peak_center.x, y, peak_center.z) + perp * 5.0;
                    gizmos.line(p_l, p_r, gust_col);
                    for a_i in -2..=2 {
                        let org = Vec3::new(peak_center.x, y, peak_center.z) + perp * (a_i as f32 * 2.0);
                        gizmos.arrow(org - dir * 0.8, org + dir * 0.9, gust_col);
                    }
                }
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

        // Chỉ vẽ lưới khói hầm gió khi có vật thể khí động hoặc đang chạy mô phỏng (tránh 1500 lệnh CFD/frame khi cảnh trống!)
        let has_aero_subject = sim.world.duck.enabled
            || sim.world.drone.enabled
            || sim.world.rocket.enabled
            || sim.enable_rubber
            || sim.enable_glass
            || !sim.world.sandbox_bodies.is_empty();
        if !has_aero_subject && !sim.is_running {
            return;
        }

        // Lưới vòi phun khói hầm gió (Wind-Tunnel Smoke Rake) gọn nhẹ: 3x4 = 12 dòng x 16 đoạn (4x mượt hơn!)
        let mut seeds: Vec<Vec3> = Vec::with_capacity(16);
        let offsets_y = [-0.65_f32, 0.0, 0.65];
        let offsets_s = [-0.90_f32, -0.30, 0.30, 0.90];
        for &dy in &offsets_y {
            for &ds in &offsets_s {
                let p = center + upwind_dir * 2.8 + side_dir * ds + Vec3::Y * dy;
                if p.y > 0.12 {
                    seeds.push(p);
                }
            }
        }

        let step_len = 0.36_f32;
        for seed in seeds {
            let mut p = seed;
            for seg in 0..16 {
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
                let wave = (seg as f32 * 0.45 - sim.world.time * 6.0).sin() * 0.5 + 0.5;
                let alpha = 0.28 + 0.56 * wave;
                let col = cfd_fusion_color(sp2, w2, alpha);
                if seg == 3 || seg == 12 {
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

    // Vong song nuoc lan toa quanh cac vat the dang cham mat San Nuoc nong (24cm)
    let water_depth = sim.ground_surface.spec().water_depth_m;
    if water_depth > 0.0 {
        let mut ripple_sources: Vec<(Vec3, f32)> = Vec::new();
        for (h, meta) in &sim.world.meta {
            if !meta.is_broken {
                if let Some(rb) = sim.world.bodies.get(*h) {
                    if rb.is_enabled() {
                        let p = rb.translation();
                        if p.y - meta.radius < water_depth {
                            ripple_sources.push((Vec3::new(p.x, water_depth + 0.008, p.z), meta.radius));
                        }
                    }
                }
            }
        }
        for sb in &sim.world.sandbox_bodies {
            if let Some(rb) = sim.world.bodies.get(sb.handle) {
                let p = rb.translation();
                if p.y - sb.size * 0.5 < water_depth {
                    ripple_sources.push((Vec3::new(p.x, water_depth + 0.008, p.z), sb.size * 0.5));
                }
            }
        }
        if sim.world.wheel.enabled && sim.world.wheel.pos.y - sim.world.wheel.radius < water_depth {
            let p = sim.world.wheel.pos;
            ripple_sources.push((Vec3::new(p.x, water_depth + 0.008, p.z), sim.world.wheel.radius));
        }
        for (src, r) in ripple_sources {
            for ring in 0..2 {
                let ph = ((sim.world.time * 1.4 + ring as f32 * 0.5) % 1.0).clamp(0.0, 1.0);
                let rad = r * (0.95 + ph * 2.2);
                let alpha = (1.0 - ph) * 0.65;
                draw_surface_ring(gizmos, src, Vec3::Y, rad, Color::srgba(0.65, 0.94, 1.0, alpha));
            }
        }
    }

    // Truc quan hoa Lo xo - Giam chan Sandbox (Hooke + Kelvin-Voigt)
    draw_sandbox_spring_gizmos(gizmos, sim);
    // Truc quan hoa CFD 3D cho Phong Kin/Ho + Quat tran & Quat cay + Dau do 3D + Nguon nhiet
    draw_room_hvac_cfd_gizmos(gizmos, sim);
    // Truc quan hoa Ap suat, Nhiet do, Van xa & Dau do 3D
    draw_thermo_pressure_gizmos(gizmos, sim);
}

fn draw_sandbox_spring_gizmos(gizmos: &mut Gizmos, sim: &SimState) {
    for sp in &sim.world.springs {
        if sp.broken {
            continue;
        }
        let Some(pa) = sim
            .world
            .bodies
            .get(sp.body_a)
            .map(|rb| *rb.translation())
        else {
            continue;
        };
        let pb = if let Some(hb) = sp.body_b {
            let Some(rb) = sim.world.bodies.get(hb) else {
                continue;
            };
            *rb.translation()
        } else {
            sp.anchor_world
        };
        let a = Vec3::new(pa.x, pa.y, pa.z);
        let b = Vec3::new(pb.x, pb.y, pb.z);
        let diff = b - a;
        let len = diff.length();
        if len < 1e-4 {
            continue;
        }
        let dir = diff / len;
        let ref_u = if dir.y.abs() > 0.9 { Vec3::X } else { Vec3::Y };
        let u = dir.cross(ref_u).normalize();
        let v = dir.cross(u).normalize();

        let load_frac = (sp.current_force_n.abs() / sp.max_tension_n.max(10.0)).clamp(0.0, 1.0);
        let col = if load_frac < 0.35 {
            Color::srgb(0.28, 0.88, 0.96)
        } else if load_frac < 0.72 {
            Color::srgb(0.96, 0.82, 0.24)
        } else {
            Color::srgb(1.0, 0.28, 0.18)
        };

        // Ve lo xo xoan oc 3D 10 vong
        let turns = 10usize;
        let segs = turns * 6;
        let radius = 0.065_f32;
        let mut prev = a;
        for i in 1..=segs {
            let frac = i as f32 / segs as f32;
            let env = (frac * 8.0).min(1.0) * ((1.0 - frac) * 8.0).min(1.0);
            let ang = frac * turns as f32 * TAU;
            let pt = a + dir * (frac * len) + (u * ang.cos() + v * ang.sin()) * (radius * env);
            gizmos.line(prev, pt, col);
            prev = pt;
        }
        // Ve diem neo co dinh neu khong noi voi body B
        if sp.body_b.is_none() {
            draw_surface_ring(gizmos, b, Vec3::Y, 0.08, Color::srgb(0.92, 0.94, 0.98));
        }
    }
}

fn draw_thermo_pressure_gizmos(gizmos: &mut Gizmos, sim: &SimState) {
    let th = &sim.world.thermo;
    let rk = &sim.world.rocket;
    if !th.enabled || !rk.enabled {
        return;
    }
    let Some(rh) = rk.handle else {
        return;
    };
    let Some(rb) = sim.world.bodies.get(rh) else {
        return;
    };
    let tp = rb.translation();
    let tr = rb.rotation();
    let pos = Vec3::new(tp.x, tp.y, tp.z);
    let rot = Quat::from_xyzw(tr.i, tr.j, tr.k, tr.w);
    let up = rot * Vec3::Y;
    let down = -up;
    let nozzle_exit = pos + down * 0.62;

    // 1. Truc quan luong phuot sieu thanh De Laval (Mach Diamonds khi Pe < Pa hoac Xoe chuong chan khong khi Pe > Pa!)
    if th.show_mach_diamonds && th.live_throttle > 0.05 {
        let th_s = th.live_throttle.clamp(0.15, 1.0);
        match th.expansion_state {
            NozzleExpansionState::OverExpanded | NozzleExpansionState::FlowSeparation => {
                // Mach Diamonds: 5 nut song xung kich kim cuong theo buoc song Pack L_cell = 1.306*De*sqrt(Me^2-1)!
                let pack_scaled = (th.shock_cell_wavelength_m * 3.8).clamp(0.24, 0.62);
                let shock_spacing = pack_scaled * (0.72 + 0.35 * th_s);
                let shimmer = 1.0 + 0.08 * (sim.world.time * 42.0).sin();
                for k in 0..5 {
                    let dist = 0.22 + k as f32 * shock_spacing;
                    let p_center = nozzle_exit + down * dist;
                    let fade = 1.0 - k as f32 * 0.16;
                    let rad = (0.14 - k as f32 * 0.015).max(0.05) * shimmer;
                    let col = if th.expansion_state == NozzleExpansionState::FlowSeparation {
                        Color::srgba(1.0, 0.35, 0.18, 0.85 * fade)
                    } else {
                        Color::srgba(1.0, 0.82, 0.42, 0.92 * fade)
                    };
                    draw_surface_ring(gizmos, p_center, down, rad, col);
                    // Hinh thoi kim cuong (2 vong hep kep giua nut song xung kich)
                    let p_prev = nozzle_exit + down * (dist - shock_spacing * 0.45);
                    let p_next = nozzle_exit + down * (dist + shock_spacing * 0.45);
                    let side1 = (rot * Vec3::X) * rad;
                    let side2 = (rot * Vec3::Z) * rad;
                    let d_col = Color::srgba(0.98, 0.92, 0.72, 0.65 * fade);
                    gizmos.line(p_prev, p_center + side1, d_col);
                    gizmos.line(p_prev, p_center - side1, d_col);
                    gizmos.line(p_center + side1, p_next, d_col);
                    gizmos.line(p_center - side1, p_next, d_col);
                    gizmos.line(p_prev, p_center + side2, d_col);
                    gizmos.line(p_prev, p_center - side2, d_col);
                    gizmos.line(p_center + side2, p_next, d_col);
                    gizmos.line(p_center - side2, p_next, d_col);
                }
            }
            NozzleExpansionState::UnderExpanded => {
                // Gian no chan khong / tang cao (Pe >> Pa): luong lua xoe hinh chuong rong tim-xanh-cam!
                let flare_factor = (th.pe_over_pa.ln().max(0.3) * 0.35).clamp(0.25, 1.45);
                for k in 0..6 {
                    let ph = ((sim.world.time * 3.8 + k as f32 / 6.0) % 1.0).clamp(0.0, 1.0);
                    let dist = 0.14 + ph * (2.2 * th_s);
                    let rad = 0.16 + ph.powf(0.85) * flare_factor;
                    let col = Color::srgba(
                        0.72 + 0.25 * (1.0 - ph),
                        0.58 * (1.0 - ph * 0.5),
                        0.98,
                        (1.0 - ph) * 0.72,
                    );
                    draw_surface_ring(gizmos, nozzle_exit + down * dist, down, rad, col);
                }
            }
            NozzleExpansionState::IdealExpanded => {
                for k in 0..4 {
                    let ph = ((sim.world.time * 4.2 + k as f32 * 0.25) % 1.0).clamp(0.0, 1.0);
                    let p_c = nozzle_exit + down * (0.18 + ph * 1.7 * th_s);
                    draw_surface_ring(
                        gizmos,
                        p_c,
                        down,
                        0.18 + ph * 0.06,
                        Color::srgba(0.38, 0.92, 1.0, (1.0 - ph) * 0.72),
                    );
                }
            }
            NozzleExpansionState::Off => {}
        }
    }

    // 2. Canh bao nong chay thung loa phut
    if th.nozzle_melted {
        draw_surface_ring(
            gizmos,
            nozzle_exit,
            down,
            0.34 + 0.05 * (sim.world.time * 14.0).sin().abs(),
            Color::srgb(1.0, 0.22, 0.12),
        );
    }

    // 3. Song nen & nhiet khi dong hoc quanh mui ten lua khi bay nhanh (Max-Q / Stagnation)
    if th.nose_temp_k > 340.0 || th.dynamic_pressure_kpa > 1.5 {
        let nose_tip = pos + up * 0.85;
        let intensity = ((th.nose_temp_k - 320.0) / 700.0).clamp(0.15, 1.0);
        for k in 0..3 {
            let d = 0.06 + k as f32 * 0.14;
            let rad = 0.10 + k as f32 * 0.16;
            draw_surface_ring(
                gizmos,
                nose_tip - up * d,
                up,
                rad,
                Color::srgba(1.0, 0.55 - 0.35 * intensity, 0.15, 0.72 * intensity),
            );
        }
    }
}

/// Bang mau CFD 5 nac chuan khoa hoc (Deep Blue -> Cyan -> Emerald -> Yellow -> Orange-Red)
/// theo thang van toc thuc te cua luong khi trong phong (0 .. max_ref m/s)
fn room_speed_color(speed: f32, max_ref: f32, alpha: f32) -> Color {
    let t = (speed / max_ref.max(1.2)).clamp(0.0, 1.0);
    if t < 0.25 {
        let u = t / 0.25;
        Color::srgba(0.10 + 0.04 * u, 0.36 + 0.50 * u, 0.98, alpha)
    } else if t < 0.50 {
        let u = (t - 0.25) / 0.25;
        Color::srgba(0.14 + 0.06 * u, 0.86 + 0.08 * u, 0.98 - 0.46 * u, alpha)
    } else if t < 0.75 {
        let u = (t - 0.50) / 0.25;
        Color::srgba(0.20 + 0.78 * u, 0.94 - 0.04 * u, 0.52 - 0.38 * u, alpha)
    } else {
        let u = (t - 0.75) / 0.25;
        Color::srgba(0.98 + 0.02 * u, 0.90 - 0.64 * u, 0.14 - 0.06 * u, alpha)
    }
}

/// Bang mau nhiet do CFD 5 nac (Xanh bang -> Cyan -> Xanh la -> Vang cam -> Do nong)
/// tu dong co gian theo khoang nhiet thuc te `[t_lo .. t_hi]` trong phong & ngoai troi!
fn room_thermal_color_range(temp_c: f32, t_lo: f32, t_hi: f32, alpha: f32) -> Color {
    let span = (t_hi - t_lo).max(4.0);
    let t = ((temp_c - t_lo) / span).clamp(0.0, 1.0);
    if t < 0.25 {
        let u = t / 0.25;
        Color::srgba(0.08 + 0.06 * u, 0.34 + 0.54 * u, 0.99, alpha)
    } else if t < 0.50 {
        let u = (t - 0.25) / 0.25;
        Color::srgba(0.14 + 0.12 * u, 0.88 + 0.06 * u, 0.99 - 0.55 * u, alpha)
    } else if t < 0.75 {
        let u = (t - 0.50) / 0.25;
        Color::srgba(0.26 + 0.72 * u, 0.94 - 0.10 * u, 0.44 - 0.30 * u, alpha)
    } else {
        let u = (t - 0.75) / 0.25;
        Color::srgba(0.98 + 0.02 * u, 0.84 - 0.62 * u, 0.14 - 0.06 * u, alpha)
    }
}

fn room_thermal_color(temp_c: f32, alpha: f32) -> Color {
    room_thermal_color_range(temp_c, 17.0, 34.0, alpha)
}

fn draw_room_hvac_cfd_gizmos(gizmos: &mut Gizmos, sim: &SimState) {
    let rm = &sim.world.room;
    if !rm.enabled {
        return;
    }
    let x0 = rm.min_x();
    let x1 = rm.max_x();
    let z0 = rm.min_z();
    let z1 = rm.max_z();
    let h = rm.height_y;

    // Thang chuan hoa mau dong theo gia tri CFD thuc trong phong de phan tach ro vung manh/yeu & nong/lanh!
    let speed_ref = (rm.metrics.max_speed_mps * 0.85).clamp(1.6, 3.6);
    let mut t_lo = rm.outdoor_temp_c.min(rm.indoor_init_temp_c).min(rm.metrics.min_temp_c);
    let mut t_hi = rm.outdoor_temp_c.max(rm.indoor_init_temp_c).max(rm.metrics.max_temp_c);
    for f in &rm.fans {
        if f.enabled && f.kind == FanKind::AirConditioner {
            t_lo = t_lo.min(f.set_temp_c);
            t_hi = t_hi.max(f.set_temp_c);
        }
    }
    if t_hi - t_lo < 6.0 {
        let mid = 0.5 * (t_lo + t_hi);
        t_lo = mid - 3.0;
        t_hi = mid + 3.0;
    }

    // 1. Khung kien truc phong (Net dam voi tuong kin, mo voi bien ho)
    let closed_col = Color::srgba(0.45, 0.74, 0.96, 0.55);
    let open_col = Color::srgba(0.35, 0.52, 0.68, 0.22);
    let corners_bot = [
        Vec3::new(x0, 0.015, z0),
        Vec3::new(x1, 0.015, z0),
        Vec3::new(x1, 0.015, z1),
        Vec3::new(x0, 0.015, z1),
    ];
    let corners_top = [
        Vec3::new(x0, h, z0),
        Vec3::new(x1, h, z0),
        Vec3::new(x1, h, z1),
        Vec3::new(x0, h, z1),
    ];
    let edge_closed = [rm.wall_north, rm.wall_east, rm.wall_south, rm.wall_west];
    for i in 0..4 {
        let j = (i + 1) % 4;
        let col = if edge_closed[i] { closed_col } else { open_col };
        gizmos.line(corners_bot[i], corners_bot[j], col);
        gizmos.line(
            corners_top[i],
            corners_top[j],
            if edge_closed[i] || rm.has_ceiling {
                closed_col
            } else {
                open_col
            },
        );
        gizmos.line(corners_bot[i], corners_top[i], col);
    }

    // Khung cua so / cua di dang mo (mau xanh ngoc sang de de nhin luong thong gio)
    let open_frame_col = Color::srgba(0.22, 0.96, 0.78, 0.90);
    for op in &rm.openings {
        if !op.is_open {
            continue;
        }
        let wall_on = match op.side {
            RoomWallSide::West => rm.wall_west,
            RoomWallSide::East => rm.wall_east,
            RoomWallSide::North => rm.wall_north,
            RoomWallSide::South => rm.wall_south,
        };
        if !wall_on {
            continue;
        }
        let (p0, p1, p2, p3) = match op.side {
            RoomWallSide::West | RoomWallSide::East => {
                let fx = if op.side == RoomWallSide::West { x0 } else { x1 };
                let cz = z0 + op.u_center.clamp(0.1, 0.9) * (z1 - z0);
                let hw = (op.width_m * 0.5).clamp(0.15, (z1 - z0) * 0.42);
                let za = (cz - hw).max(z0 + 0.05);
                let zb = (cz + hw).min(z1 - 0.05);
                let ya = op.bottom_y_m.clamp(0.0, h - 0.2);
                let yb = op.top_y_m.clamp(ya + 0.2, h);
                (
                    Vec3::new(fx, ya, za),
                    Vec3::new(fx, ya, zb),
                    Vec3::new(fx, yb, zb),
                    Vec3::new(fx, yb, za),
                )
            }
            RoomWallSide::North | RoomWallSide::South => {
                let fz = if op.side == RoomWallSide::North { z0 } else { z1 };
                let cx = x0 + op.u_center.clamp(0.1, 0.9) * (x1 - x0);
                let hw = (op.width_m * 0.5).clamp(0.15, (x1 - x0) * 0.42);
                let xa = (cx - hw).max(x0 + 0.05);
                let xb = (cx + hw).min(x1 - 0.05);
                let ya = op.bottom_y_m.clamp(0.0, h - 0.2);
                let yb = op.top_y_m.clamp(ya + 0.2, h);
                (
                    Vec3::new(xa, ya, fz),
                    Vec3::new(xb, ya, fz),
                    Vec3::new(xb, yb, fz),
                    Vec3::new(xa, yb, fz),
                )
            }
        };
        gizmos.line(p0, p1, open_frame_col);
        gizmos.line(p1, p2, open_frame_col);
        gizmos.line(p2, p3, open_frame_col);
        gizmos.line(p3, p0, open_frame_col);
    }

    // Vong luong thoi phia truoc moi Quat & Dieu hoa (truc quan vung hut/thoi)
    for fan in &rm.fans {
        if !fan.enabled || fan.rpm <= 1.0 {
            continue;
        }
        let c = fan.rotor_center(h, rm.has_ceiling);
        let d = fan.blow_direction();
        let c3 = Vec3::new(c.x, c.y, c.z);
        let d3 = Vec3::new(d.x, d.y, d.z);
        match fan.kind {
            FanKind::Ceiling | FanKind::Standing => {
                let col = if fan.kind == FanKind::Ceiling {
                    Color::srgba(0.28, 0.88, 1.0, 0.42)
                } else {
                    Color::srgba(0.25, 0.98, 0.68, 0.45)
                };
                for k in 0..2 {
                    let ph = ((sim.world.time * 2.2 + k as f32 * 0.5) % 1.0).clamp(0.0, 1.0);
                    let ring_p = c3 + d3 * (0.12 + ph * 0.95);
                    let rad = fan.radius_m * (0.85 + ph * 0.35);
                    draw_surface_ring(gizmos, ring_p, d3, rad, col.with_alpha((1.0 - ph) * 0.45));
                }
            }
            FanKind::AirConditioner => {
                let yaw = fan.yaw_deg.to_radians();
                let lat = Vec3::new(-yaw.sin(), 0.0, yaw.cos());
                let ac_col = room_thermal_color(fan.set_temp_c, 0.72);
                for k in 0..3 {
                    let ph = ((sim.world.time * 1.9 + k as f32 * 0.33) % 1.0).clamp(0.0, 1.0);
                    let base_p = c3 + d3 * (0.14 + ph * 1.15);
                    let hw = fan.radius_m * (0.85 + ph * 0.25);
                    gizmos.line(
                        base_p - lat * hw,
                        base_p + lat * hw,
                        ac_col.with_alpha((1.0 - ph) * 0.68),
                    );
                }
            }
            FanKind::ExhaustHood => {
                let col = Color::srgba(0.96, 0.72, 0.24, 0.55);
                for k in 0..2 {
                    let ph = ((sim.world.time * 2.4 + k as f32 * 0.5) % 1.0).clamp(0.0, 1.0);
                    // Vong hut di TU DUOI LEN mieng hut mui
                    let ring_p = c3 - Vec3::Y * (0.75 * (1.0 - ph));
                    let rad = fan.radius_m * (1.25 - ph * 0.45);
                    draw_surface_ring(gizmos, ring_p, Vec3::Y, rad, col.with_alpha(ph * 0.52));
                }
            }
        }
    }

    // 1b. Chùm ánh nắng hình nón qua cửa sổ kính + Bản đồ nhiệt tỏa tròn trên sàn (Lõi Đỏ-Cam cực nóng -> Vàng -> Nhạt dần!)
    if rm.solar_enabled {
        let irr_w = rm.current_solar_irradiance_w_m2();
        let heat_intensity = (irr_w / 750.0).clamp(0.25, 1.0);
        for (patch_p, patch_r, solar_w) in rm.solar_floor_patches() {
            if solar_w < 5.0 {
                continue;
            }
            let p3 = Vec3::new(patch_p.x, 0.035, patch_p.z);
            // 4 vòng nhiệt đồng tâm trên mặt sàn thể hiện rõ gradient nhiệt vùng chiếu nắng (Lõi nóng đỏ cam -> Viền vàng ấm)
            let rings = [
                (0.28, Color::srgba(1.0, 0.24, 0.08, 0.88 * heat_intensity)),
                (0.55, Color::srgba(1.0, 0.52, 0.12, 0.78 * heat_intensity)),
                (0.82, Color::srgba(1.0, 0.76, 0.20, 0.62 * heat_intensity)),
                (1.05, Color::srgba(1.0, 0.90, 0.42, 0.36 * heat_intensity)),
            ];
            for (frac, col) in rings {
                draw_surface_ring(gizmos, p3, Vec3::Y, patch_r * frac, col);
            }
            // Vẽ chùm tia nắng 4 cạnh hình lăng trụ xiên từ khung cửa sổ đón nắng chiếu xuống đúng tâm vùng nóng trên sàn
            let (w_c, w_u, w_v) = match rm.solar_wall {
                RoomWallSide::East => (Vec3::new(rm.max_x(), 1.65, patch_p.z), Vec3::Z * 0.55, Vec3::Y * 0.55),
                RoomWallSide::West => (Vec3::new(rm.min_x(), 1.65, patch_p.z), Vec3::Z * 0.55, Vec3::Y * 0.55),
                RoomWallSide::North => (Vec3::new(patch_p.x, 1.65, rm.min_z()), Vec3::X * 0.55, Vec3::Y * 0.55),
                RoomWallSide::South => (Vec3::new(patch_p.x, 1.65, rm.max_z()), Vec3::X * 0.55, Vec3::Y * 0.55),
            };
            let f_u = if w_u.x.abs() > 0.1 { Vec3::X } else { Vec3::Z } * (patch_r * 0.65);
            let f_v = if w_u.x.abs() > 0.1 { Vec3::Z } else { Vec3::X } * (patch_r * 0.65);
            let ray_col = Color::srgba(1.0, 0.84, 0.30, 0.38 * heat_intensity);
            let win_corners = [
                w_c - w_u + w_v,
                w_c + w_u + w_v,
                w_c + w_u - w_v,
                w_c - w_u - w_v,
            ];
            let floor_corners = [
                p3 - f_u - f_v,
                p3 + f_u - f_v,
                p3 + f_u + f_v,
                p3 - f_u + f_v,
            ];
            for k in 0..4 {
                gizmos.line(win_corners[k], win_corners[(k + 1) % 4], Color::srgba(1.0, 0.88, 0.36, 0.72));
                gizmos.line(win_corners[k], floor_corners[k], ray_col);
            }
            // Mũi tên hướng chiếu nắng ở trục giữa chùm tia
            let mid_ray = w_c.lerp(p3, 0.55);
            let ray_dir = (p3 - w_c).normalize_or_zero();
            gizmos.arrow(mid_ray - ray_dir * 0.35, mid_ray + ray_dir * 0.35, Color::srgba(1.0, 0.86, 0.24, 0.88));
        }
    }

    // 2. Duong dong 3D lien tuc (Streamlines) xuat phat truc tiep tu tung Quat tran, Quat cay & Dieu hoa!
    if sim.room_show_fan_streamlines && !sim.is_vacuum {
        let dmin = sim.world.cfd.domain_min();
        let dmax = sim.world.cfd.domain_max();
        let step_len = 0.22_f32;
        for fan in &rm.fans {
            if !fan.enabled || fan.rpm <= 1.0 {
                continue;
            }
            let c = fan.rotor_center(h, rm.has_ceiling);
            let d = fan.blow_direction();
            let ref_u = if d.y.abs() > 0.9 {
                vector![1.0, 0.0, 0.0]
            } else {
                vector![0.0, 1.0, 0.0]
            };
            let ua = d.cross(&ref_u).normalize();
            let va = d.cross(&ua).normalize();

            let mut seeds: Vec<Vec3> = Vec::with_capacity(18);
            match fan.kind {
                FanKind::Ceiling => {
                    for ring in 0..2 {
                        let n_ring = if ring == 0 { 12 } else { 6 };
                        let r_ring = fan.radius_m * if ring == 0 { 0.72 } else { 0.34 };
                        for k in 0..n_ring {
                            let ang = k as f32 * TAU / n_ring as f32 + ring as f32 * 0.26;
                            let sp = c + (ua * ang.cos() + va * ang.sin()) * r_ring + d * 0.12;
                            seeds.push(Vec3::new(sp.x, sp.y.max(0.08), sp.z));
                        }
                    }
                }
                FanKind::Standing => {
                    for k in 0..10 {
                        let ang = k as f32 * TAU / 10.0;
                        let r_ring = fan.radius_m * 0.65;
                        let sp = c + (ua * ang.cos() + va * ang.sin()) * r_ring + d * 0.16;
                        seeds.push(Vec3::new(sp.x, sp.y.max(0.08), sp.z));
                    }
                    let center_seed = c + d * 0.16;
                    seeds.push(Vec3::new(center_seed.x, center_seed.y.max(0.08), center_seed.z));
                }
                FanKind::AirConditioner => {
                    let yaw = fan.yaw_deg.to_radians();
                    let lat = vector![-yaw.sin(), 0.0, yaw.cos()];
                    for s_idx in 0..6 {
                        let frac = -0.82 + (s_idx as f32 / 5.0) * 1.64;
                        for dy in [-0.05_f32, 0.05] {
                            let sp = c + lat * (frac * fan.radius_m) + vector![0.0, dy, 0.0] + d * 0.18;
                            seeds.push(Vec3::new(sp.x, sp.y.max(0.08), sp.z));
                        }
                    }
                }
                FanKind::ExhaustHood => {
                    for k in 0..8 {
                        let ang = k as f32 * TAU / 8.0;
                        let r_ring = fan.radius_m * 1.05;
                        let sp = c + vector![ang.cos() * r_ring, -0.65, ang.sin() * r_ring];
                        seeds.push(Vec3::new(sp.x, sp.y.max(0.12), sp.z));
                    }
                }
            }

            for seed in seeds {
                let mut p = seed;
                for seg in 0..18 {
                    let pv = vector![p.x, p.y, p.z];
                    let Some(v1) = sim.world.cfd.sample_velocity_trilinear(pv) else {
                        break;
                    };
                    let sp1 = v1.norm();
                    if sp1 < 0.10 {
                        break;
                    }
                    let dt_s = step_len / sp1.max(0.5);
                    let p_mid = pv + v1 * (dt_s * 0.5);
                    let v2 = sim.world.cfd.sample_velocity_trilinear(p_mid).unwrap_or(v1);
                    let sp2 = v2.norm();
                    if sp2 < 0.10 {
                        break;
                    }
                    let p_next = p + Vec3::new(v2.x, v2.y, v2.z) * dt_s;
                    if p_next.x < dmin.x + 0.08
                        || p_next.x > dmax.x - 0.08
                        || p_next.y < 0.03
                        || p_next.y > dmax.y - 0.08
                        || p_next.z < dmin.z + 0.08
                        || p_next.z > dmax.z - 0.08
                    {
                        break;
                    }
                    let pulse = (seg as f32 * 0.45 - sim.world.time * 7.5).sin() * 0.5 + 0.5;
                    let fade = 1.0 - (seg as f32 / 18.0) * 0.55;
                    let alpha = (0.24 + 0.58 * pulse) * fade;
                    let col = if sim.room_color_by_temp {
                        let tc = sim.world.cfd.sample_temperature_trilinear(p_mid);
                        room_thermal_color_range(tc, t_lo, t_hi, alpha)
                    } else {
                        room_speed_color(sp2, speed_ref, alpha)
                    };
                    if seg % 4 == 2 {
                        gizmos.arrow(p, p_next, col);
                    } else {
                        gizmos.line(p, p_next, col);
                    }
                    p = p_next;
                }
            }
        }
    }

    // 2b. Duong dong 3D qua CUA SO & CUA DI dang mo (truc quan dong doi luu nhiet 2 chieu: tren ra / duoi vao & thong gio cheo!)
    if sim.room_show_window_streamlines && !sim.is_vacuum {
        let dmin = sim.world.cfd.domain_min();
        let dmax = sim.world.cfd.domain_max();
        let step_len = 0.18_f32;
        for op in &rm.openings {
            let Some((pmin, pmax, n_out)) = rm.opening_world_bounds(op) else {
                continue;
            };
            let along_z = n_out.x.abs() > 0.5;
            let span_u = if along_z { pmax.z - pmin.z } else { pmax.x - pmin.x };
            let span_y = (pmax.y - pmin.y).max(0.2);

            for iu in 0..2usize {
                let fu = (iu as f32 + 0.5) / 2.0;
                for iy in 0..3usize {
                    let fy = (iy as f32 + 0.5) / 3.0;
                    let py = pmin.y + fy * span_y;
                    let seed = if along_z {
                        Vec3::new(pmin.x, py, pmin.z + fu * span_u)
                    } else {
                        Vec3::new(pmin.x + fu * span_u, py, pmin.z)
                    };
                    let seed_v = sim.world.cfd.sample_velocity_trilinear(vector![seed.x, seed.y, seed.z]);
                    let seed_vn = seed_v.map(|v| v.dot(&n_out)).unwrap_or(0.0);
                    let is_outflow = seed_vn > 0.0;
                    for dir_sign in [1.0_f32, -1.0_f32] {
                        let mut p = seed;
                        for seg in 0..14 {
                            let pv = vector![p.x, p.y, p.z];
                            if sim.world.cfd.is_solid_at(pv) {
                                break;
                            }
                            let Some(v1) = sim.world.cfd.sample_velocity_trilinear(pv) else {
                                break;
                            };
                            let sp1 = v1.norm();
                            if sp1 < 0.04 {
                                break;
                            }
                            let dt_s = step_len / sp1.max(0.32);
                            let p_mid = pv + v1 * (dir_sign * dt_s * 0.5);
                            let v2 = sim.world.cfd.sample_velocity_trilinear(p_mid).unwrap_or(v1);
                            let sp2 = v2.norm();
                            if sp2 < 0.04 {
                                break;
                            }
                            let p_next = p + Vec3::new(v2.x, v2.y, v2.z) * (dir_sign * dt_s);
                            let next_v = vector![p_next.x, p_next.y, p_next.z];
                            if sim.world.cfd.is_solid_at(next_v)
                                || p_next.x < dmin.x + 0.08
                                || p_next.x > dmax.x - 0.08
                                || p_next.y < 0.03
                                || p_next.y > dmax.y - 0.08
                                || p_next.z < dmin.z + 0.08
                                || p_next.z > dmax.z - 0.08
                            {
                                break;
                            }
                            let fade = 1.0 - (seg as f32 / 14.0) * 0.52;
                            let pulse =
                                (seg as f32 * 0.55 - dir_sign * sim.world.time * 6.5).sin() * 0.5
                                    + 0.5;
                            let alpha = (0.38 + 0.56 * pulse) * fade;
                            // Dòng khí liền mạch xuyên qua cửa sổ có gắn mũi tên trực tiếp:
                            // Xanh Cyan = Khí đi VÀO phòng | Cam Đỏ = Khí thoát RA ngoài!
                            let col = if sim.room_color_by_temp {
                                let tc = sim.world.cfd.sample_temperature_trilinear(p_mid);
                                room_thermal_color_range(tc, t_lo, t_hi, alpha)
                            } else if is_outflow {
                                Color::srgba(1.0, 0.42, 0.16, alpha)
                            } else {
                                Color::srgba(0.14, 0.88, 1.0, alpha)
                            };
                            if seg % 3 == 1 {
                                if dir_sign > 0.0 {
                                    gizmos.arrow(p, p_next, col);
                                } else {
                                    gizmos.arrow(p_next, p, col);
                                }
                            } else {
                                gizmos.line(p, p_next, col);
                            }
                            p = p_next;
                        }
                    }
                }
            }
        }
    }

    // 3. Dai hat dong khi 3D mem mai (multi-point ribbon trails troi thuc theo Navier-Stokes 3D!)
    if sim.room_show_tracers && !sim.is_vacuum {
        for tr in &sim.room_tracers {
            let life = (tr.age / tr.max_age.max(0.1)).clamp(0.0, 1.0);
            let fade = (life * 5.0).min(1.0) * ((1.0 - life) * 2.8).min(1.0);
            if tr.speed < 0.06 {
                continue;
            }
            for s_idx in 0..4 {
                let a = tr.trail[s_idx];
                let b = tr.trail[s_idx + 1];
                let seg_len = a.distance(b);
                if seg_len > 0.002 && seg_len < 0.85 {
                    let tail_w = (s_idx + 1) as f32 / 4.0;
                    let alpha = (0.22 + 0.68 * fade * tail_w).clamp(0.08, 0.94);
                    let col = if sim.room_color_by_temp {
                        room_thermal_color_range(tr.temp_c, t_lo, t_hi, alpha)
                    } else {
                        room_speed_color(tr.speed, speed_ref, alpha)
                    };
                    if s_idx == 3 && tr.speed > 0.28 {
                        gizmos.arrow(a, b, col);
                    } else {
                        gizmos.line(a, b, col);
                    }
                }
            }
        }
    }

    // 4. Luoi mui ten gio & nhiet do 3D PHU KHAP TOAN PHONG (2 tang cao do: Vung ngoi + Tang luu thong tren cao!)
    if sim.room_show_slice_vectors && !sim.is_vacuum {
        let sy = sim.room_slice_y_m.clamp(0.18, (h - 0.18).max(0.4));
        let sc = Color::srgba(0.95, 0.78, 0.32, 0.25);
        gizmos.line(Vec3::new(x0, sy, z0), Vec3::new(x1, sy, z0), sc);
        gizmos.line(Vec3::new(x1, sy, z0), Vec3::new(x1, sy, z1), sc);
        gizmos.line(Vec3::new(x1, sy, z1), Vec3::new(x0, sy, z1), sc);
        gizmos.line(Vec3::new(x0, sy, z1), Vec3::new(x0, sy, z0), sc);

        let upper_y = (h - 0.52).clamp(1.75, (h - 0.20).max(1.75));
        let layers: [(f32, f32, usize, usize); 2] = [
            (
                sy,
                0.92,
                ((rm.length_x / 0.58).round() as usize).clamp(6, 13),
                ((rm.width_z / 0.58).round() as usize).clamp(5, 10),
            ),
            (
                upper_y,
                0.62,
                ((rm.length_x / 0.85).round() as usize).clamp(5, 9),
                ((rm.width_z / 0.85).round() as usize).clamp(4, 7),
            ),
        ];

        for (layer_idx, &(ly, layer_alpha, nx_s, nz_s)) in layers.iter().enumerate() {
            if layer_idx == 1 && (ly - sy).abs() < 0.45 {
                continue;
            }
            for ix in 0..nx_s {
                let px = x0 + (ix as f32 + 0.5) / nx_s as f32 * rm.length_x;
                for iz in 0..nz_s {
                    let pz = z0 + (iz as f32 + 0.5) / nz_s as f32 * rm.width_z;
                    let pv = vector![px, ly, pz];
                    if sim.world.cfd.is_solid_at(pv) {
                        continue;
                    }
                    if let Some(v) = sim.world.cfd.sample_velocity_trilinear(pv) {
                        let sp = v.norm();
                        if sp > 0.04 {
                            let p0 = Vec3::new(px, ly, pz);
                            let dir = Vec3::new(v.x, v.y, v.z) / sp;
                            let arrow_len = (0.14 + sp * 0.16).clamp(0.15, 0.52);
                            let col = if sim.room_color_by_temp {
                                let tc = sim.world.cfd.sample_temperature_trilinear(pv);
                                room_thermal_color_range(tc, t_lo, t_hi, layer_alpha)
                            } else {
                                room_speed_color(sp, speed_ref, layer_alpha)
                            };
                            gizmos.arrow(p0, p0 + dir * arrow_len, col);
                        }
                    }
                }
            }
        }
    }

    // 5. Lat cat DUNG X-Y qua truc giua phong (soi ro vong tuan hoan doi luu: tran -> san -> cuon len tuong!)
    if sim.room_show_vertical_slice && !sim.is_vacuum {
        let sz = rm.center_z;
        let nx_v = ((rm.length_x / 0.48).round() as usize).clamp(7, 18);
        let ny_v = ((h / 0.42).round() as usize).clamp(5, 10);
        for ix in 0..nx_v {
            let px = x0 + (ix as f32 + 0.5) / nx_v as f32 * rm.length_x;
            for iy in 0..ny_v {
                let py = 0.18 + (iy as f32 + 0.5) / ny_v as f32 * (h - 0.30).max(0.5);
                let pv = vector![px, py, sz];
                if let Some(v) = sim.world.cfd.sample_velocity_trilinear(pv) {
                    let sp = v.norm();
                    if sp > 0.10 {
                        let p0 = Vec3::new(px, py, sz);
                        let dir = Vec3::new(v.x, v.y, v.z) / sp;
                        let arrow_len = (sp * 0.14).clamp(0.09, 0.44);
                        let col = if sim.room_color_by_temp {
                            let tc = sim.world.cfd.sample_temperature_trilinear(pv);
                            room_thermal_color_range(tc, t_lo, t_hi, 0.80)
                        } else {
                            room_speed_color(sp, speed_ref, 0.72)
                        };
                        gizmos.arrow(p0, p0 + dir * arrow_len, col);
                    }
                }
            }
        }
    }

    // 6. Ve Nguon nhiet (Bep / May suoi / Cua nang) voi vong nhiet doi luu boc len trong 3D!
    for hs in &rm.heat_sources {
        if !hs.enabled {
            continue;
        }
        let base_p = Vec3::new(hs.pos_x, hs.height_y.clamp(0.15, h - 0.2), hs.pos_z);
        let intensity = (hs.power_watts / 2000.0).clamp(0.3, 1.2);
        draw_surface_ring(
            gizmos,
            base_p,
            Vec3::Y,
            hs.radius_m * 0.72,
            Color::srgba(1.0, 0.36, 0.12, 0.92),
        );
        for k in 0..3 {
            let ph = ((sim.world.time * 1.6 + k as f32 * 0.33) % 1.0).clamp(0.0, 1.0);
            let rp = base_p + Vec3::Y * (ph * 1.35 * intensity);
            let rad = hs.radius_m * (0.55 + ph * 0.55);
            draw_surface_ring(
                gizmos,
                rp,
                Vec3::Y,
                rad,
                Color::srgba(1.0, 0.58 - 0.32 * ph, 0.14, (1.0 - ph) * 0.78),
            );
        }
    }

    // 7. Ve Dau do diem 3D (Virtual Anemometer / Pitot / Thermocouple Probes)
    for pr in &sim.air_probes {
        if !pr.enabled {
            continue;
        }
        let p = pr.pos;
        let col = Color::srgb(0.98, 0.88, 0.28);
        let s = 0.12_f32;
        gizmos.line(p - Vec3::X * s, p + Vec3::X * s, col);
        gizmos.line(p - Vec3::Y * s, p + Vec3::Y * s, col);
        gizmos.line(p - Vec3::Z * s, p + Vec3::Z * s, col);
        draw_surface_ring(gizmos, p, Vec3::Y, 0.14, Color::srgba(1.0, 0.92, 0.38, 0.85));
        if pr.live_speed_mps > 0.05 {
            let dir = pr.live_vel / pr.live_speed_mps;
            let len = (pr.live_speed_mps * 0.22).clamp(0.16, 0.85);
            gizmos.arrow(p, p + dir * len, Color::srgb(0.24, 0.96, 1.0));
        }
    }
}

/// Dong bo hinh khoi 3D cua Phong Kin/Ho, Tuong ve tay, Quat tran/Quat cay & hat dong khi CFD 3D
pub fn sync_room_hvac_visuals_system(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut sim: NonSendMut<SimState>,
    time: Res<Time>,
    wall_q: Query<Entity, With<RoomWallVisualEntity>>,
    fan_root_q: Query<Entity, With<RoomFanVisualEntity>>,
    mut fan_q: ParamSet<(
        Query<(&RoomFanBladesEntity, &mut Transform)>,
        Query<(&RoomFanHeadEntity, &mut Transform)>,
    )>,
) {
    // 1. Dung lai tuong phong, san phong & vach ngan ve tay chi khi cau hinh thay doi (0ms/frame khi chay!)
    let geo_ver = sim.world.room.geometry_version;
    let xray = sim.room_xray_walls;
    let fl_style = sim.room_floor_style;
    let fl_surf = sim.ground_surface;
    if geo_ver != sim.last_room_geo_version
        || xray != sim.last_room_xray_walls
        || fl_style != sim.last_room_floor_style
        || fl_surf != sim.last_room_floor_surface
    {
        sim.last_room_geo_version = geo_ver;
        sim.last_room_xray_walls = xray;
        sim.last_room_floor_style = fl_style;
        sim.last_room_floor_surface = fl_surf;
        for e in wall_q.iter() {
            commands.entity(e).despawn_recursive();
        }
        if sim.world.room.enabled {
            let wall_alpha = if xray { 0.20 } else { 0.82 };
            let ceil_alpha = if xray { 0.11 } else { 0.55 };
            let wall_mat = materials.add(StandardMaterial {
                base_color: Color::srgba(0.62, 0.74, 0.88, wall_alpha),
                alpha_mode: AlphaMode::Blend,
                perceptual_roughness: 0.45,
                metallic: 0.08,
                ..default()
            });
            let ceil_mat = materials.add(StandardMaterial {
                base_color: Color::srgba(0.76, 0.84, 0.94, ceil_alpha),
                alpha_mode: AlphaMode::Blend,
                perceptual_roughness: 0.55,
                metallic: 0.05,
                ..default()
            });
            let drawn_mat = materials.add(StandardMaterial {
                base_color: Color::srgba(0.92, 0.66, 0.34, if xray { 0.36 } else { 0.86 }),
                alpha_mode: AlphaMode::Blend,
                perceptual_roughness: 0.48,
                metallic: 0.08,
                ..default()
            });
            // Mau san phong dong bo sac net theo tab Dia hinh (MT) hoac vat lieu noi that da chon!
            let (floor_col, floor_rough, floor_metal) = match fl_style {
                RoomFloorStyle::MatchGroundSurface => match fl_surf {
                    GroundSurface::Concrete => (Color::srgba(0.30, 0.37, 0.47, 0.26), 0.48, 0.06),
                    GroundSurface::ShallowWater => (Color::srgba(0.16, 0.66, 0.84, 0.24), 0.14, 0.10),
                    GroundSurface::SlipperyIce => (Color::srgba(0.72, 0.88, 0.98, 0.32), 0.08, 0.12),
                    GroundSurface::GrassTurf => (Color::srgba(0.28, 0.62, 0.34, 0.26), 0.88, 0.0),
                    GroundSurface::SandMud => (Color::srgba(0.74, 0.60, 0.38, 0.30), 0.92, 0.0),
                    GroundSurface::WetAsphalt => (Color::srgba(0.24, 0.30, 0.40, 0.30), 0.20, 0.10),
                },
                RoomFloorStyle::WarmOakWood => (Color::srgba(0.58, 0.43, 0.28, 0.88), 0.56, 0.02),
                RoomFloorStyle::LightCeramicTile => (Color::srgba(0.78, 0.82, 0.87, 0.84), 0.28, 0.04),
                RoomFloorStyle::StudioSlate => (Color::srgba(0.22, 0.27, 0.35, 0.72), 0.50, 0.06),
            };
            let floor_mat = materials.add(StandardMaterial {
                base_color: floor_col,
                alpha_mode: AlphaMode::Blend,
                perceptual_roughness: floor_rough,
                metallic: floor_metal,
                ..default()
            });

            let rm = &sim.world.room;
            // Tam san phong danh dau dien tich dong bo mau voi tab
            commands.spawn((
                PbrBundle {
                    mesh: meshes.add(Cuboid::new(rm.length_x, 0.008, rm.width_z)),
                    material: floor_mat,
                    transform: Transform::from_xyz(rm.center_x, 0.004, rm.center_z),
                    ..default()
                },
                RoomWallVisualEntity,
            ));

            // 4 tuong bao (da khoet cua so/cua di) + Tran nha
            let boxes = rm.solid_wall_boxes();
            let ceil_y_thresh = rm.height_y - 0.02;
            for (c, half) in boxes {
                let is_ceil = c.y >= ceil_y_thresh;
                commands.spawn((
                    PbrBundle {
                        mesh: meshes.add(Cuboid::new(half.x * 2.0, half.y * 2.0, half.z * 2.0)),
                        material: if is_ceil {
                            ceil_mat.clone()
                        } else {
                            wall_mat.clone()
                        },
                        transform: Transform::from_xyz(c.x, c.y, c.z),
                        ..default()
                    },
                    RoomWallVisualEntity,
                ));
            }

            // Vach ngan ve tay tuy y goc, tuy chinh chieu cao `height_m` & cao do chan `bottom_y_m`
            for w in &rm.drawn_walls {
                let dx = w.x1 - w.x0;
                let dz = w.z1 - w.z0;
                let len = (dx * dx + dz * dz).sqrt().max(0.1);
                let cx = 0.5 * (w.x0 + w.x1);
                let cz = 0.5 * (w.z0 + w.z1);
                let yaw = (-dz).atan2(dx);
                let y_mid = w.bottom_y_m + w.height_m * 0.5;
                commands.spawn((
                    PbrBundle {
                        mesh: meshes.add(Cuboid::new(len, w.height_m, w.thickness_m.max(0.08))),
                        material: drawn_mat.clone(),
                        transform: Transform::from_xyz(cx, y_mid, cz)
                            .with_rotation(Quat::from_rotation_y(yaw)),
                        ..default()
                    },
                    RoomWallVisualEntity,
                ));
            }

            // Do noi that can gio 3D (Giuong, Tu quan ao, Ban lam viec, Vach lung)
            for item in &rm.furniture {
                if !item.enabled {
                    continue;
                }
                let f_alpha = if xray { 0.72 } else { 0.96 };
                let f_mat = materials.add(StandardMaterial {
                    base_color: Color::srgba(
                        item.color_rgb[0],
                        item.color_rgb[1],
                        item.color_rgb[2],
                        f_alpha,
                    ),
                    alpha_mode: if xray { AlphaMode::Blend } else { AlphaMode::Opaque },
                    perceptual_roughness: 0.62,
                    metallic: 0.06,
                    ..default()
                });
                commands.spawn((
                    PbrBundle {
                        mesh: meshes.add(Cuboid::new(item.size_x, item.size_y, item.size_z)),
                        material: f_mat,
                        transform: Transform::from_xyz(
                            item.pos_x,
                            item.size_y * 0.5,
                            item.pos_z,
                        )
                        .with_rotation(Quat::from_rotation_y(-item.yaw_deg.to_radians())),
                        ..default()
                    },
                    RoomWallVisualEntity,
                ));
            }
        }
    }

    // 2. Dung lai 3D Quat tran & Quat cay khi them/xoa/doi vi tri quat
    let fan_ver = sim.world.room.fan_layout_version;
    if fan_ver != sim.last_room_fan_version {
        sim.last_room_fan_version = fan_ver;
        for e in fan_root_q.iter() {
            commands.entity(e).despawn_recursive();
        }
        if sim.world.room.enabled {
            let body_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.22, 0.25, 0.31),
                metallic: 0.65,
                perceptual_roughness: 0.28,
                ..default()
            });
            let chrome_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.84, 0.87, 0.92),
                metallic: 0.88,
                perceptual_roughness: 0.16,
                ..default()
            });
            let ceil_blade_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.88, 0.72, 0.48),
                metallic: 0.18,
                perceptual_roughness: 0.35,
                ..default()
            });
            let stand_blade_mat = materials.add(StandardMaterial {
                base_color: Color::srgb(0.18, 0.78, 0.92),
                metallic: 0.15,
                perceptual_roughness: 0.28,
                ..default()
            });
            let cage_mat = materials.add(StandardMaterial {
                base_color: Color::srgba(0.75, 0.80, 0.88, 0.75),
                alpha_mode: AlphaMode::Blend,
                metallic: 0.75,
                perceptual_roughness: 0.25,
                ..default()
            });

            let rm = &sim.world.room;
            let room_h = rm.height_y;
            let has_ceil = rm.has_ceiling;

            for fan in &rm.fans {
                let c = fan.rotor_center(room_h, has_ceil);
                let r = fan.radius_m.clamp(0.12, 1.20);
                match fan.kind {
                    FanKind::Ceiling => {
                        let rod_top = if has_ceil { room_h } else { c.y + 0.36 };
                        let rod_len = (rod_top - c.y).max(0.12);
                        commands
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_xyz(c.x, c.y, c.z),
                                    ..default()
                                },
                                RoomFanVisualEntity,
                            ))
                            .with_children(|p| {
                                // Ty treo tran + de chup tran
                                p.spawn(PbrBundle {
                                    mesh: meshes.add(Cylinder::new(0.018, rod_len)),
                                    material: chrome_mat.clone(),
                                    transform: Transform::from_xyz(0.0, rod_len * 0.5, 0.0),
                                    ..default()
                                });
                                p.spawn(PbrBundle {
                                    mesh: meshes.add(Cylinder::new(0.075, 0.045)),
                                    material: body_mat.clone(),
                                    transform: Transform::from_xyz(0.0, rod_len - 0.02, 0.0),
                                    ..default()
                                });
                                // Bau dong co quat tran
                                p.spawn(PbrBundle {
                                    mesh: meshes.add(Cylinder::new(0.12, 0.075)),
                                    material: body_mat.clone(),
                                    ..default()
                                });
                                // 4 canh quat tran xoay quanh truc Y
                                p.spawn((
                                    SpatialBundle::default(),
                                    RoomFanBladesEntity { fan_id: fan.id },
                                ))
                                .with_children(|b| {
                                    let blade_mesh = meshes.add(Cuboid::new(r * 0.88, 0.010, r * 0.22));
                                    for k in 0..4 {
                                        let ang = k as f32 * FRAC_PI_2;
                                        let rot = Quat::from_rotation_y(ang)
                                            * Quat::from_rotation_x(0.20);
                                        let pos = Quat::from_rotation_y(ang)
                                            * Vec3::new(r * 0.54, 0.0, 0.0);
                                        b.spawn(PbrBundle {
                                            mesh: blade_mesh.clone(),
                                            material: ceil_blade_mat.clone(),
                                            transform: Transform::from_translation(pos)
                                                .with_rotation(rot),
                                            ..default()
                                        });
                                    }
                                });
                            });
                    }
                    FanKind::Standing => {
                        let pole_h = c.y.max(0.55);
                        commands
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_xyz(c.x, 0.0, c.z),
                                    ..default()
                                },
                                RoomFanVisualEntity,
                            ))
                            .with_children(|p| {
                                // De quat tron + than tru
                                p.spawn(PbrBundle {
                                    mesh: meshes.add(Cylinder::new(0.22, 0.036)),
                                    material: body_mat.clone(),
                                    transform: Transform::from_xyz(0.0, 0.018, 0.0),
                                    ..default()
                                });
                                p.spawn(PbrBundle {
                                    mesh: meshes.add(Cylinder::new(0.022, pole_h)),
                                    material: chrome_mat.clone(),
                                    transform: Transform::from_xyz(0.0, pole_h * 0.5, 0.0),
                                    ..default()
                                });

                                // Dau quat cay xoay theo tuoc nang `live_yaw_deg` & goc ngang `tilt_deg`
                                p.spawn((
                                    SpatialBundle {
                                        transform: Transform::from_xyz(0.0, pole_h, 0.0),
                                        ..default()
                                    },
                                    RoomFanHeadEntity { fan_id: fan.id },
                                ))
                                .with_children(|hd| {
                                    // Bau motor phia sau
                                    hd.spawn(PbrBundle {
                                        mesh: meshes.add(Cylinder::new(0.068, 0.14)),
                                        material: body_mat.clone(),
                                        transform: Transform::from_xyz(-0.075, 0.0, 0.0)
                                            .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                                        ..default()
                                    });
                                    // Vanh long bao ve (Torus vuong goc truc +X)
                                    hd.spawn(PbrBundle {
                                        mesh: meshes.add(Torus::new(0.008, r + 0.03)),
                                        material: cage_mat.clone(),
                                        transform: Transform::from_xyz(0.03, 0.0, 0.0)
                                            .with_rotation(Quat::from_rotation_z(FRAC_PI_2)),
                                        ..default()
                                    });
                                    // 3 canh quat cay xoay quanh truc X (thoi theo +X local)
                                    hd.spawn((
                                        SpatialBundle {
                                            transform: Transform::from_xyz(0.03, 0.0, 0.0),
                                            ..default()
                                        },
                                        RoomFanBladesEntity { fan_id: fan.id },
                                    ))
                                    .with_children(|b| {
                                        b.spawn(PbrBundle {
                                            mesh: meshes.add(Sphere::new(0.038)),
                                            material: body_mat.clone(),
                                            ..default()
                                        });
                                        let blade_mesh =
                                            meshes.add(Cuboid::new(0.009, r * 0.86, r * 0.44));
                                        for k in 0..3 {
                                            let ang = k as f32 * TAU / 3.0;
                                            let rot = Quat::from_rotation_x(ang)
                                                * Quat::from_rotation_y(0.36);
                                            let pos = Quat::from_rotation_x(ang)
                                                * Vec3::new(0.0, r * 0.50, 0.0);
                                            b.spawn(PbrBundle {
                                                mesh: blade_mesh.clone(),
                                                material: stand_blade_mat.clone(),
                                                transform: Transform::from_translation(pos)
                                                    .with_rotation(rot),
                                                ..default()
                                            });
                                        }
                                    });
                                });
                            });
                    }
                    FanKind::AirConditioner => {
                        let ac_white_mat = materials.add(StandardMaterial {
                            base_color: Color::srgb(0.94, 0.96, 0.98),
                            perceptual_roughness: 0.24,
                            metallic: 0.08,
                            ..default()
                        });
                        let ac_led_mat = materials.add(StandardMaterial {
                            base_color: if fan.set_temp_c <= sim.temperature_c {
                                Color::srgb(0.18, 0.85, 1.0)
                            } else {
                                Color::srgb(1.0, 0.48, 0.18)
                            },
                            emissive: if fan.set_temp_c <= sim.temperature_c {
                                LinearRgba::new(0.2, 1.4, 2.2, 1.0)
                            } else {
                                LinearRgba::new(2.0, 0.7, 0.15, 1.0)
                            },
                            ..default()
                        });
                        let width = (r * 2.0).clamp(0.65, 1.35);
                        let yaw_q = Quat::from_rotation_y(-fan.yaw_deg.to_radians());
                        commands
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_xyz(c.x, c.y, c.z)
                                        .with_rotation(yaw_q),
                                    ..default()
                                },
                                RoomFanVisualEntity,
                            ))
                            .with_children(|ac| {
                                // Than dan lanh treo tuong mau trang bong (thoi ve +X local)
                                ac.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(0.22, 0.28, width)),
                                    material: ac_white_mat.clone(),
                                    ..default()
                                });
                                // Luoi hut khi mat tren
                                ac.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(0.14, 0.015, width * 0.86)),
                                    material: body_mat.clone(),
                                    transform: Transform::from_xyz(-0.01, 0.142, 0.0),
                                    ..default()
                                });
                                // Khe den LED nhiet do mat truoc
                                ac.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(0.010, 0.022, 0.14)),
                                    material: ac_led_mat,
                                    transform: Transform::from_xyz(0.112, 0.04, width * 0.28),
                                    ..default()
                                });
                                // Khe thoi gio phia duoi + Canh vay dao gio len/xuong (`RoomFanHeadEntity`)
                                ac.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(0.04, 0.055, width * 0.88)),
                                    material: body_mat.clone(),
                                    transform: Transform::from_xyz(0.095, -0.105, 0.0),
                                    ..default()
                                });
                                ac.spawn((
                                    SpatialBundle {
                                        transform: Transform::from_xyz(0.112, -0.125, 0.0),
                                        ..default()
                                    },
                                    RoomFanHeadEntity { fan_id: fan.id },
                                ))
                                .with_children(|vane| {
                                    vane.spawn(PbrBundle {
                                        mesh: meshes.add(Cuboid::new(0.075, 0.010, width * 0.86)),
                                        material: ac_white_mat,
                                        transform: Transform::from_xyz(0.032, 0.0, 0.0),
                                        ..default()
                                    });
                                });
                            });
                    }
                    FanKind::ExhaustHood => {
                        let steel_mat = materials.add(StandardMaterial {
                            base_color: Color::srgb(0.76, 0.80, 0.85),
                            metallic: 0.78,
                            perceptual_roughness: 0.28,
                            ..default()
                        });
                        let duct_h = (rm.height_y - c.y).clamp(0.25, 1.8);
                        commands
                            .spawn((
                                SpatialBundle {
                                    transform: Transform::from_xyz(c.x, c.y, c.z),
                                    ..default()
                                },
                                RoomFanVisualEntity,
                            ))
                            .with_children(|hood| {
                                // Chup hut mui inox
                                hood.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(
                                        fan.radius_m * 2.1,
                                        0.16,
                                        fan.radius_m * 1.6,
                                    )),
                                    material: steel_mat.clone(),
                                    transform: Transform::from_xyz(0.0, 0.0, 0.0),
                                    ..default()
                                });
                                // Ong dan khi len tran
                                hood.spawn(PbrBundle {
                                    mesh: meshes.add(Cuboid::new(0.26, duct_h, 0.24)),
                                    material: steel_mat,
                                    transform: Transform::from_xyz(0.0, duct_h * 0.5 + 0.08, 0.0),
                                    ..default()
                                });
                                // Canh quat hut quay ben trong mieng hut
                                hood.spawn((
                                    SpatialBundle {
                                        transform: Transform::from_xyz(0.0, -0.05, 0.0),
                                        ..default()
                                    },
                                    RoomFanBladesEntity { fan_id: fan.id },
                                ))
                                .with_children(|bl| {
                                    for k in 0..4 {
                                        let ang = k as f32 * FRAC_PI_2;
                                        bl.spawn(PbrBundle {
                                            mesh: meshes.add(Cuboid::new(
                                                fan.radius_m * 0.85,
                                                0.014,
                                                0.06,
                                            )),
                                            material: body_mat.clone(),
                                            transform: Transform::from_rotation(
                                                Quat::from_rotation_y(ang),
                                            ),
                                            ..default()
                                        });
                                    }
                                });
                            });
                    }
                }
            }
        }
    }

    // 3. Dong bo goc quay canh quat, tuoc nang quat cay & canh vay dao gio dieu hoa moi frame
    if sim.world.room.enabled {
        let rm = &sim.world.room;
        for (bl, mut tf) in fan_q.p0().iter_mut() {
            if let Some(fan) = rm.fans.iter().find(|f| f.id == bl.fan_id) {
                tf.rotation = match fan.kind {
                    FanKind::Ceiling | FanKind::ExhaustHood => {
                        Quat::from_rotation_y(fan.blade_angle_rad)
                    }
                    FanKind::Standing => Quat::from_rotation_x(fan.blade_angle_rad),
                    FanKind::AirConditioner => Quat::IDENTITY,
                };
            }
        }
        for (hd, mut tf) in fan_q.p1().iter_mut() {
            if let Some(fan) = rm.fans.iter().find(|f| f.id == hd.fan_id) {
                match fan.kind {
                    FanKind::Standing => {
                        let yaw = -fan.live_yaw_deg.to_radians();
                        let tilt = fan.tilt_deg.to_radians();
                        tf.rotation = Quat::from_rotation_y(yaw) * Quat::from_rotation_z(tilt);
                    }
                    FanKind::AirConditioner => {
                        tf.rotation = Quat::from_rotation_z(fan.live_tilt_deg.to_radians());
                    }
                    FanKind::Ceiling | FanKind::ExhaustHood => {}
                }
            }
        }

        // 4. Cap nhat cac dai hat dong khi 3D (Air Tracers voi 5 diem đuôi uon luon theo Navier-Stokes 3D!)
        let target_count = sim.room_tracer_count.clamp(120, 1400);
        if sim.room_tracers.len() > target_count {
            sim.room_tracers.truncate(target_count);
        }
        let next_rand = |state: &mut u64| -> f32 {
            *state = state
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            ((*state >> 40) as f32) / ((1u32 << 24) as f32)
        };

        let spawn_tracer = |rng: &mut u64, rm: &crate::physics::solvers::room_hvac::RoomHvacSystem| -> AirTracer {
            let active_fans: Vec<&crate::physics::solvers::room_hvac::FanUnit> = rm
                .fans
                .iter()
                .filter(|f| f.enabled && f.rpm > 1.0)
                .collect();
            let open_bounds: Vec<(
                rapier3d::prelude::Vector<f32>,
                rapier3d::prelude::Vector<f32>,
                rapier3d::prelude::Vector<f32>,
            )> = rm
                .openings
                .iter()
                .filter_map(|op| rm.opening_world_bounds(op))
                .collect();
            let pick = next_rand(rng);
            let fan_share = if active_fans.is_empty() {
                0.0
            } else if open_bounds.is_empty() {
                0.62
            } else {
                0.44
            };
            let win_share = if open_bounds.is_empty() {
                0.0
            } else if active_fans.is_empty() {
                0.65
            } else {
                0.32
            };

            let pos = if pick < fan_share {
                let fi = ((next_rand(rng) * active_fans.len() as f32) as usize)
                    .min(active_fans.len() - 1);
                let fan = active_fans[fi];
                let c = fan.rotor_center(rm.height_y, rm.has_ceiling);
                let d = fan.blow_direction();
                let r = fan.radius_m * (0.20 + 0.78 * next_rand(rng).sqrt());
                let ang = next_rand(rng) * TAU;
                let ref_u = if d.y.abs() > 0.9 {
                    vector![1.0, 0.0, 0.0]
                } else {
                    vector![0.0, 1.0, 0.0]
                };
                let ua = d.cross(&ref_u).normalize();
                let va = d.cross(&ua).normalize();
                let p = if fan.kind == FanKind::AirConditioner {
                    let yaw = fan.yaw_deg.to_radians();
                    let lat = vector![-yaw.sin(), 0.0, yaw.cos()];
                    let s_lat = (next_rand(rng) * 2.0 - 1.0) * fan.radius_m * 0.85;
                    c + lat * s_lat + d * (0.14 + 0.18 * next_rand(rng))
                } else {
                    c + (ua * ang.cos() + va * ang.sin()) * r + d * (0.10 + 0.22 * next_rand(rng))
                };
                Vec3::new(p.x, p.y.max(0.08), p.z)
            } else if pick < fan_share + win_share {
                let oi = ((next_rand(rng) * open_bounds.len() as f32) as usize)
                    .min(open_bounds.len() - 1);
                let (pmin, pmax, n_out) = open_bounds[oi];
                let fu = next_rand(rng);
                let fy = next_rand(rng);
                let offset_n = (next_rand(rng) * 2.0 - 1.0) * 0.55;
                let p = vector![
                    pmin.x + fu * (pmax.x - pmin.x),
                    pmin.y + fy * (pmax.y - pmin.y),
                    pmin.z + fu * (pmax.z - pmin.z)
                ] + n_out * offset_n;
                Vec3::new(p.x, p.y.max(0.08), p.z)
            } else {
                let x = rm.min_x() + 0.18 + next_rand(rng) * (rm.length_x - 0.36).max(0.5);
                let y = 0.18 + next_rand(rng) * (rm.height_y - 0.35).max(0.5);
                let z = rm.min_z() + 0.18 + next_rand(rng) * (rm.width_z - 0.36).max(0.5);
                Vec3::new(x, y, z)
            };
            AirTracer {
                pos,
                trail: [pos; 5],
                age: 0.0,
                max_age: 1.6 + next_rand(rng) * 2.4,
                speed: 0.0,
                temp_c: rm.indoor_init_temp_c,
            }
        };

        let dt_vis = (time.delta_seconds() * sim.time_scale).min(0.04);
        if sim.room_tracers.len() < target_count {
            let mut rng = sim.tracer_rng;
            let need = target_count - sim.room_tracers.len();
            let mut added = Vec::with_capacity(need);
            for _ in 0..need {
                let mut t = spawn_tracer(&mut rng, &sim.world.room);
                t.age = next_rand(&mut rng) * t.max_age;
                added.push(t);
            }
            sim.tracer_rng = rng;
            sim.room_tracers.extend(added);
        }

        if sim.is_running && !sim.is_vacuum {
            let mut rng = sim.tracer_rng;
            let dmin = sim.world.cfd.domain_min();
            let dmax = sim.world.cfd.domain_max();
            let mut tracers = std::mem::take(&mut sim.room_tracers);
            for tr in &mut tracers {
                tr.age += dt_vis;
                let p = vector![tr.pos.x, tr.pos.y, tr.pos.z];
                let v1 = sim
                    .world
                    .cfd
                    .sample_velocity_trilinear(p)
                    .unwrap_or_else(|| vector![0.0, 0.0, 0.0]);
                let p_mid = p + v1 * (dt_vis * 0.5);
                let v2 = sim
                    .world
                    .cfd
                    .sample_velocity_trilinear(p_mid)
                    .unwrap_or(v1);
                let sp = v2.norm();
                tr.speed = sp;
                tr.temp_c = sim.world.cfd.sample_temperature_trilinear(p_mid);
                tr.pos += Vec3::new(v2.x, v2.y, v2.z) * dt_vis;
                tr.pos.y = tr.pos.y.max(0.06);

                // Cap nhat mang 5 diem đuôi uon cong muot
                for k in 0..4 {
                    tr.trail[k] = tr.trail[k + 1];
                }
                tr.trail[4] = tr.pos;

                let hit_wall = sim
                    .world
                    .cfd
                    .is_solid_at(vector![tr.pos.x, tr.pos.y, tr.pos.z]);
                let out = hit_wall
                    || tr.pos.x < dmin.x + 0.1
                    || tr.pos.x > dmax.x - 0.1
                    || tr.pos.y > dmax.y - 0.1
                    || tr.pos.z < dmin.z + 0.1
                    || tr.pos.z > dmax.z - 0.1;
                if tr.age >= tr.max_age || out {
                    *tr = spawn_tracer(&mut rng, &sim.world.room);
                }
            }
            sim.room_tracers = tracers;
            sim.tracer_rng = rng;
        }
    }
}

/// Dong bo vat lieu san 3D va mat nuoc trong suot ngay lap tuc khi nguoi dung doi loai dia hinh
pub fn sync_ground_surface_visuals_system(
    sim: NonSend<SimState>,
    mut assets: ResMut<SceneAssets>,
    mut floor_q: Query<&mut Handle<StandardMaterial>, With<GroundFloorEntity>>,
    mut water_q: Query<
        (&mut Transform, &mut Visibility),
        (With<ShallowWaterSurfaceEntity>, Without<GroundFloorEntity>),
    >,
) {
    if sim.ground_surface != assets.last_ground_surface {
        let new_mat = match sim.ground_surface {
            GroundSurface::Concrete => assets.floor_concrete_mat.clone(),
            GroundSurface::ShallowWater => assets.floor_water_bed_mat.clone(),
            GroundSurface::SlipperyIce => assets.floor_ice_mat.clone(),
            GroundSurface::GrassTurf => assets.floor_grass_mat.clone(),
            GroundSurface::SandMud => assets.floor_sand_mat.clone(),
            GroundSurface::WetAsphalt => assets.floor_wet_asphalt_mat.clone(),
        };
        for mut mat_handle in floor_q.iter_mut() {
            *mat_handle = new_mat.clone();
        }
        assets.last_ground_surface = sim.ground_surface;
    }

    let depth = sim.ground_surface.spec().water_depth_m;
    for (mut tf, mut vis) in water_q.iter_mut() {
        if depth > 0.0 {
            *vis = Visibility::Visible;
            let bob = (sim.world.time * 2.6).sin() * 0.004;
            tf.translation.y = depth + bob;
        } else {
            *vis = Visibility::Hidden;
        }
    }
}

/// Chuyen nhiet do kim loai (K) sang mau phat sang vat den (Blackbody Glow: 650K do tham -> 1100K cam -> 1600K vang trang!)
fn blackbody_emissive(temp_k: f32) -> (Color, LinearRgba) {
    let t = ((temp_k - 550.0) / 1150.0).clamp(0.0, 1.0);
    if t <= 0.01 {
        return (Color::srgb(0.22, 0.24, 0.28), LinearRgba::BLACK);
    }
    let r = (0.35 + 0.65 * t.powf(0.5)).clamp(0.0, 1.0);
    let g = (0.12 + 0.82 * t.powf(1.35)).clamp(0.0, 1.0);
    let b = (0.08 + 0.70 * t.powf(2.6)).clamp(0.0, 1.0);
    let intensity = 4.2 * t * t;
    (
        Color::srgb(r, g, b),
        LinearRgba::new(r * intensity, g * intensity * 0.72, b * intensity * 0.40, 1.0),
    )
}

/// Dong bo phat sang nhiet vat den (Blackbody Glow) tren Loa phut De Laval & Mui chop Ten lua!
pub fn sync_thermo_visuals_system(
    sim: NonSend<SimState>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    nozzle_q: Query<&Handle<StandardMaterial>, With<RocketNozzleThermalEntity>>,
    nose_q: Query<
        &Handle<StandardMaterial>,
        (With<RocketNoseThermalEntity>, Without<RocketNozzleThermalEntity>),
    >,
) {
    let th = &sim.world.thermo;
    let glow_on = th.enabled && th.show_thermal_glow;

    for mat_h in nozzle_q.iter() {
        if let Some(mat) = materials.get_mut(mat_h) {
            if glow_on {
                let (base, em) = blackbody_emissive(th.nozzle_wall_temp_k);
                mat.base_color = base;
                mat.emissive = em;
            } else {
                mat.base_color = Color::srgb(0.22, 0.24, 0.28);
                mat.emissive = LinearRgba::BLACK;
            }
        }
    }

    for mat_h in nose_q.iter() {
        if let Some(mat) = materials.get_mut(mat_h) {
            if glow_on && th.nose_temp_k > 420.0 {
                let (base, em) = blackbody_emissive(th.nose_temp_k);
                mat.base_color = base;
                mat.emissive = em;
            } else {
                mat.base_color = Color::srgb(0.86, 0.88, 0.92);
                mat.emissive = LinearRgba::BLACK;
            }
        }
    }
}

/// Bang mau 5 nac khoa hoc (0..1 -> [R, G, B, A] u8) cho Mat cat Heatmap CFD 2D lien tuc
fn heatmap_5stop_rgba(t_in: f32, alpha_u8: u8) -> [u8; 4] {
    let t = t_in.clamp(0.0, 1.0);
    let (r, g, b) = if t < 0.25 {
        let u = t / 0.25;
        (0.07 + 0.05 * u, 0.22 + 0.56 * u, 0.95)
    } else if t < 0.50 {
        let u = (t - 0.25) / 0.25;
        (0.12 + 0.14 * u, 0.78 + 0.16 * u, 0.95 - 0.55 * u)
    } else if t < 0.75 {
        let u = (t - 0.50) / 0.25;
        (0.26 + 0.72 * u, 0.94 - 0.12 * u, 0.40 - 0.28 * u)
    } else {
        let u = (t - 0.75) / 0.25;
        (0.98, 0.82 - 0.64 * u, 0.12 - 0.06 * u)
    };
    [
        (r * 255.0).clamp(0.0, 255.0) as u8,
        (g * 255.0).clamp(0.0, 255.0) as u8,
        (b * 255.0).clamp(0.0, 255.0) as u8,
        alpha_u8,
    ]
}

/// Cap nhat Mat cat Heatmap CFD 2D lien tuc (Texture 64x48 RGBA8) & doc gia tri Dau do diem 3D moi frame!
pub fn sync_room_heatmap_and_probes_system(
    mut sim: NonSendMut<SimState>,
    assets: Res<SceneAssets>,
    mut images: ResMut<Assets<Image>>,
    mut hm_q: Query<
        (&mut Transform, &mut Visibility),
        (With<RoomHeatmapPlaneEntity>, Without<RoomHeatmapVerticalEntity>),
    >,
    mut hm_v_q: Query<
        (&mut Transform, &mut Visibility),
        (With<RoomHeatmapVerticalEntity>, Without<RoomHeatmapPlaneEntity>),
    >,
) {
    // 1. Cap nhat Dau do diem 3D tu luoi CFD
    sim.update_air_probes();

    // 2. Cap nhat Mat cat Heatmap 2D lien tuc trong Phong (ho tro 1 hoac 2 mat cat dong thoi!)
    let show = sim.world.room.enabled
        && sim.world.cfd.enabled
        && !sim.is_vacuum
        && sim.room_heatmap_field != CfdHeatmapField::Off;
    let dual = show && sim.room_heatmap_dual;

    let rm_cx = sim.world.room.center_x;
    let rm_cz = sim.world.room.center_z;
    let rm_lx = sim.world.room.length_x;
    let rm_wz = sim.world.room.width_z;
    let rm_hy = sim.world.room.height_y;
    let sy_clamped = sim.room_slice_y_m.clamp(0.15, (rm_hy - 0.12).max(0.4));

    for (mut tf, mut vis) in hm_q.iter_mut() {
        if !show {
            *vis = Visibility::Hidden;
            continue;
        }
        *vis = Visibility::Visible;
        if sim.room_heatmap_vertical && !dual {
            // Mat cat DUNG X-Y qua giua phong (z = center_z)
            tf.translation = Vec3::new(rm_cx, rm_hy * 0.5, rm_cz);
            tf.rotation = Quat::from_rotation_x(FRAC_PI_2);
            tf.scale = Vec3::new(rm_lx, 1.0, rm_hy);
        } else {
            // Mat cat NGANG X-Z tai do cao room_slice_y_m
            tf.translation = Vec3::new(rm_cx, sy_clamped, rm_cz);
            tf.rotation = Quat::IDENTITY;
            tf.scale = Vec3::new(rm_lx, 1.0, rm_wz);
        }
    }

    for (mut tf, mut vis) in hm_v_q.iter_mut() {
        if !dual {
            *vis = Visibility::Hidden;
            continue;
        }
        *vis = Visibility::Visible;
        tf.translation = Vec3::new(rm_cx, rm_hy * 0.5, rm_cz);
        tf.rotation = Quat::from_rotation_x(FRAC_PI_2);
        tf.scale = Vec3::new(rm_lx, 1.0, rm_hy);
    }

    if !show {
        return;
    }

    // Giam tan suat ve lai texture Heatmap 2D + upload GPU xuong ~15 Hz (moi 4 frame 1 lan) -> muot 60+ FPS!
    sim.heatmap_frame_div = sim.heatmap_frame_div.wrapping_add(1);
    if sim.heatmap_frame_div % 4 != 1 {
        return;
    }

    let rm = &sim.world.room;
    let x0 = rm.min_x();
    let z0 = rm.min_z();
    let lx = rm.length_x;
    let wz = rm.width_z;
    let hy = rm.height_y;
    let sy = sy_clamped;
    let field = sim.room_heatmap_field;
    let hm_alpha = (sim.room_heatmap_alpha.clamp(0.15, 0.88) * 255.0) as u8;

    let speed_ref = (rm.metrics.max_speed_mps * 0.85).clamp(1.6, 3.6);
    let mut t_lo = rm.outdoor_temp_c.min(rm.indoor_init_temp_c).min(rm.metrics.min_temp_c);
    let mut t_hi = rm.outdoor_temp_c.max(rm.indoor_init_temp_c).max(rm.metrics.max_temp_c);
    for f in &rm.fans {
        if f.enabled && f.kind == FanKind::AirConditioner {
            t_lo = t_lo.min(f.set_temp_c);
            t_hi = t_hi.max(f.set_temp_c);
        }
    }
    if t_hi - t_lo < 6.0 {
        let mid = 0.5 * (t_lo + t_hi);
        t_lo = mid - 3.0;
        t_hi = mid + 3.0;
    }
    let rho_ref = crate::physics::solvers::cfd_grid::moist_air_density(
        rm.outdoor_temp_c,
        rm.outdoor_rh_pct,
        crate::physics::solvers::cfd_grid::P_ATM_STANDARD_PA,
    );

    let fill_slice = |img: &mut Image, is_vertical: bool| {
        let w = img.width() as usize;
        let h = img.height() as usize;
        if img.data.len() != w * h * 4 {
            return;
        }
        for py in 0..h {
            let v_frac = (py as f32 + 0.5) / h as f32;
            for px in 0..w {
                let u_frac = (px as f32 + 0.5) / w as f32;
                let pos = if is_vertical {
                    vector![x0 + u_frac * lx, (1.0 - v_frac) * hy, rm.center_z]
                } else {
                    vector![x0 + u_frac * lx, sy, z0 + v_frac * wz]
                };
                let idx = (py * w + px) * 4;
                if sim.world.cfd.is_solid_at(pos) {
                    img.data[idx] = 28;
                    img.data[idx + 1] = 34;
                    img.data[idx + 2] = 44;
                    img.data[idx + 3] = 110;
                    continue;
                }
                let norm = match field {
                    CfdHeatmapField::Temperature => {
                        let tc = sim.world.cfd.sample_temperature_trilinear(pos);
                        (tc - t_lo) / (t_hi - t_lo).max(4.0)
                    }
                    CfdHeatmapField::Speed => {
                        let sp = sim
                            .world
                            .cfd
                            .sample_velocity_trilinear(pos)
                            .map(|v| v.norm())
                            .unwrap_or(0.0);
                        sp / speed_ref
                    }
                    CfdHeatmapField::Pressure => {
                        let dp = sim.world.cfd.sample_gauge_pressure_pa(pos, rho_ref);
                        (dp + 4.0) / 8.0
                    }
                    CfdHeatmapField::Humidity => {
                        let rh = sim.world.cfd.sample_humidity_trilinear(pos);
                        (rh - 25.0) / 65.0
                    }
                    CfdHeatmapField::Vorticity => {
                        let vor = sim.world.cfd.sample_vorticity_mag(pos);
                        vor / 8.0
                    }
                    CfdHeatmapField::PmvComfort => {
                        let tc = sim.world.cfd.sample_temperature_trilinear(pos);
                        let rh = sim.world.cfd.sample_humidity_trilinear(pos);
                        let sp = sim
                            .world
                            .cfd
                            .sample_velocity_trilinear(pos)
                            .map(|v| v.norm())
                            .unwrap_or(0.0);
                        let (pmv, _) = crate::physics::solvers::room_hvac::compute_pmv_ppd(
                            tc,
                            tc,
                            sp,
                            rh,
                            rm.occupant_met,
                            rm.occupant_clo,
                        );
                        (pmv + 3.0) / 6.0
                    }
                    CfdHeatmapField::DraftRisk => {
                        let tc = sim.world.cfd.sample_temperature_trilinear(pos);
                        let sp = sim
                            .world
                            .cfd
                            .sample_velocity_trilinear(pos)
                            .map(|v| v.norm())
                            .unwrap_or(0.0);
                        let tu =
                            (25.0 + sim.world.cfd.sample_vorticity_mag(pos) * 4.5).clamp(15.0, 55.0);
                        let dr = crate::physics::solvers::room_hvac::compute_draft_rating(tc, sp, tu);
                        dr / 45.0
                    }
                    CfdHeatmapField::Co2Ppm => {
                        let co2 = sim.world.cfd.sample_co2_trilinear(pos);
                        (co2 - 400.0) / 1600.0
                    }
                    CfdHeatmapField::AgeOfAir => {
                        let age = sim.world.cfd.sample_age_of_air_trilinear(pos);
                        age / 180.0
                    }
                    CfdHeatmapField::Off => 0.0,
                };
                let mut rgba = heatmap_5stop_rgba(norm, hm_alpha);
                // Duong dong muc (contour isolines) nhe moi 20% + vien mong de mat cat Heatmap sac net nhu Ansys!
                let is_border = px == 0 || px + 1 == w || py == 0 || py + 1 == h;
                if is_border {
                    rgba = [220, 236, 255, 210];
                } else {
                    let band = (norm.clamp(0.0, 1.0) * 5.0).fract();
                    if band < 0.045 || band > 0.955 {
                        rgba[0] = (rgba[0] as f32 * 0.62) as u8;
                        rgba[1] = (rgba[1] as f32 * 0.62) as u8;
                        rgba[2] = (rgba[2] as f32 * 0.62) as u8;
                        rgba[3] = (hm_alpha as u16 + 40).min(235) as u8;
                    }
                }
                img.data[idx] = rgba[0];
                img.data[idx + 1] = rgba[1];
                img.data[idx + 2] = rgba[2];
                img.data[idx + 3] = rgba[3];
            }
        }
    };

    if let Some(img) = images.get_mut(&assets.heatmap_image) {
        fill_slice(img, sim.room_heatmap_vertical && !dual);
    }
    if dual {
        if let Some(img_v) = images.get_mut(&assets.heatmap_image_v) {
            fill_slice(img_v, true);
        }
    }
}

/// Vẽ mô hình kết cấu FEM 3D biến dạng kèm bản đồ màu ứng suất Von Mises, lực tập trung P, tải phân bố w, gió CFD, phản lực gối đỡ & biểu đồ Mô-men 3D!
fn draw_fem_structure_gizmos(gizmos: &mut Gizmos, sim: &SimState) {
    use crate::physics::solvers::fem_structure::von_mises_color_rgb;

    let fem = &sim.world.fem;
    if fem.nodes.is_empty() || fem.elements.is_empty() {
        return;
    }
    let yield_pa = fem.active_material_props().yield_pa.max(1.0);
    let half_h = (fem.section_height_m * 0.5).clamp(0.03, 0.28);
    let half_w = (fem.section_width_m * 0.5).clamp(0.025, 0.22);

    let to_v3 = |v: rapier3d::prelude::Vector<f32>| Vec3::new(v.x, v.y, v.z);

    // 1. Khung tham chiếu chưa biến dạng (nét mảnh xanh xám mờ để thấy rõ độ võng)
    let ghost_col = Color::srgba(0.50, 0.62, 0.78, 0.28);
    for e in &fem.elements {
        let p0 = to_v3(fem.node_world_pos(e.n0, false));
        let p1 = to_v3(fem.node_world_pos(e.n1, false));
        gizmos.line(p0, p1, ghost_col);
    }

    // 2. Các phần tử dầm/thanh biến dạng tô màu theo ứng suất Von Mises (Blue -> Cyan -> Green -> Yellow -> Red -> Magenta khi đứt)
    let max_m_nm = fem
        .elements
        .iter()
        .map(|e| e.moment_nm.abs())
        .fold(1.0_f64, f64::max);
    for e in &fem.elements {
        let p0 = to_v3(fem.node_world_pos(e.n0, true));
        let p1 = to_v3(fem.node_world_pos(e.n1, true));
        let ratio = (e.von_mises_pa / yield_pa) as f32;
        let rgb = von_mises_color_rgb(ratio, e.broken);
        let col = Color::srgb(rgb[0], rgb[1], rgb[2]);

        let dir = (p1 - p0).normalize_or_zero();
        let perp = Vec3::new(-dir.y, dir.x, 0.0).normalize_or_zero() * half_h;
        let depth = Vec3::Z * half_w;

        if e.broken {
            let mid_a = p0.lerp(p1, 0.43);
            let mid_b = p0.lerp(p1, 0.57);
            for s in [-1.0_f32, 1.0] {
                let off = perp * s;
                gizmos.line(p0 + off, mid_a + off, col);
                gizmos.line(mid_b + off, p1 + off, col);
            }
            gizmos.line(p0, mid_a, col);
            gizmos.line(mid_b, p1, col);
        } else {
            gizmos.line(p0, p1, col);
            for sy in [-1.0_f32, 1.0] {
                for sz in [-1.0_f32, 1.0] {
                    let off = perp * sy + depth * sz;
                    gizmos.line(p0 + off, p1 + off, col);
                }
            }
            for pt in [p0, p1] {
                let c00 = pt - perp - depth;
                let c10 = pt + perp - depth;
                let c11 = pt + perp + depth;
                let c01 = pt - perp + depth;
                gizmos.line(c00, c10, col);
                gizmos.line(c10, c11, col);
                gizmos.line(c11, c01, col);
                gizmos.line(c01, c00, col);
            }

            // Hiển thị dải Biểu đồ Mô-men uốn M(x) trực tiếp trong 3D phía sau trục dầm (màu vàng cam trong suốt)
            if sim.fem_show_moment_3d && max_m_nm > 10.0 {
                let m_frac = (e.moment_nm.abs() / max_m_nm) as f32;
                if m_frac > 0.04 {
                    let env_h = m_frac * 0.65;
                    let n_up = Vec3::new(-dir.y, dir.x, 0.0).normalize_or_zero();
                    let m_col = Color::srgba(0.98, 0.64, 0.16, 0.45);
                    let a0 = p0 + depth * 1.4;
                    let a1 = p1 + depth * 1.4;
                    let b0 = a0 + n_up * env_h;
                    let b1 = a1 + n_up * env_h;
                    gizmos.line(b0, b1, m_col);
                    gizmos.line(a0, b0, m_col.with_alpha(0.32));
                    gizmos.line(a1, b1, m_col.with_alpha(0.32));
                }
            }

            // Hiển thị dãy mũi tên Tải phân bố đều w (kN/m) màu vàng cam dọc suốt nhịp phần tử ngang/nghiêng!
            if fem.distributed_load_kn_m > 0.2 {
                let dx_h = (fem.nodes[e.n1].x - fem.nodes[e.n0].x).abs();
                if dx_h > 0.08 {
                    let udl_col = Color::srgba(1.0, 0.78, 0.14, 0.92);
                    let udl_h = (0.34 + (fem.distributed_load_kn_m / 60.0) * 0.42).clamp(0.34, 0.85);
                    let top0 = p0 + Vec3::Y * (half_h + udl_h);
                    let top1 = p1 + Vec3::Y * (half_h + udl_h);
                    gizmos.line(top0, top1, udl_col);
                    let mid = p0.lerp(p1, 0.5);
                    let m_top = mid + Vec3::Y * (half_h + udl_h);
                    let m_bot = mid + Vec3::Y * (half_h + 0.02);
                    gizmos.arrow(m_top, m_bot, udl_col);
                }
            }

            // Hiệu ứng màu nhiệt mặt trên/dưới khi bật Ứng suất Nhiệt!
            if fem.enable_thermal_load && (fem.delta_temp_c.abs() > 1.0 || fem.thermal_gradient_c.abs() > 1.0) {
                let t_top = fem.delta_temp_c + fem.thermal_gradient_c * 0.5;
                let t_bot = fem.delta_temp_c - fem.thermal_gradient_c * 0.5;
                let col_top = if t_top >= 0.0 {
                    Color::srgba(1.0, 0.28, 0.12, 0.82)
                } else {
                    Color::srgba(0.18, 0.72, 1.0, 0.82)
                };
                let col_bot = if t_bot >= 0.0 {
                    Color::srgba(1.0, 0.38, 0.16, 0.82)
                } else {
                    Color::srgba(0.18, 0.72, 1.0, 0.82)
                };
                gizmos.line(p0 + perp * 1.35, p1 + perp * 1.35, col_top);
                gizmos.line(p0 - perp * 1.35, p1 - perp * 1.35, col_bot);
            }
        }
    }

    // 3. Nút phần tử, gối đỡ (ngàm/khớp), mũi tên Tải trọng ngoài (Đỏ/Cyan) & Phản lực gối đỡ (Xanh lá)!
    let sup_col = Color::srgb(0.22, 0.90, 0.55);
    let load_col = Color::srgb(1.0, 0.22, 0.22);
    let lat_col = Color::srgb(0.98, 0.56, 0.14);
    for (i, n) in fem.nodes.iter().enumerate() {
        let p = to_v3(fem.node_world_pos(i, true));
        let is_load_node = i == fem.point_load_node_idx && fem.point_load_kn > 0.2;
        gizmos.sphere(
            p,
            Quat::IDENTITY,
            if is_load_node { 0.062 } else { 0.040 },
            if is_load_node {
                load_col
            } else {
                Color::srgb(0.92, 0.95, 1.0)
            },
        );

        if n.fix_x || n.fix_y || n.fix_rot {
            let tri_l = p + Vec3::new(-0.16, -0.24, 0.0);
            let tri_r = p + Vec3::new(0.16, -0.24, 0.0);
            gizmos.line(p, tri_l, sup_col);
            gizmos.line(p, tri_r, sup_col);
            gizmos.line(tri_l, tri_r, sup_col);
            if n.fix_rot {
                // Ký hiệu ngàm cứng (thanh đứng + gạch chéo)
                gizmos.line(
                    p + Vec3::new(-0.08, -0.28, 0.0),
                    p + Vec3::new(-0.08, 0.28, 0.0),
                    sup_col,
                );
            }
        }

        // Vẽ mũi tên ĐÔI đậm rõ cho Tải tập trung đứng P (đỏ rực) & Tải ngang Fx (cam)
        if fem.point_load_kn > 0.2 && i == fem.point_load_node_idx {
            let plen = (0.55 + (fem.point_load_kn / 80.0).sqrt() * 0.65).clamp(0.55, 1.45);
            let tip = p + Vec3::Y * (half_h + 0.03);
            let tail = tip + Vec3::Y * plen;
            gizmos.arrow(tail, tip, load_col);
            gizmos.arrow(tail + Vec3::X * 0.028, tip + Vec3::X * 0.028, load_col);
            gizmos.arrow(tail - Vec3::X * 0.028, tip - Vec3::X * 0.028, load_col);
        } else if !n.fix_y && n.fy_n < -400.0 && fem.distributed_load_kn_m <= 0.2 {
            // Các nút phụ chịu tải tập trung (ví dụ tầng 1 nhà 2 tầng hoặc đỉnh tháp)
            let f_kn = (-n.fy_n * 1e-3) as f32;
            if f_kn > 2.5 {
                let plen = (0.45 + (f_kn / 80.0).sqrt() * 0.55).clamp(0.45, 1.20);
                let tip = p + Vec3::Y * (half_h + 0.03);
                gizmos.arrow(tip + Vec3::Y * plen, tip, load_col);
                gizmos.arrow(tip + Vec3::new(0.024, plen, 0.0), tip + Vec3::X * 0.024, load_col);
            }
        }
        if !n.fix_x && n.fx_n.abs() > 400.0 {
            let sgn = n.fx_n.signum() as f32;
            let f_kn = (n.fx_n.abs() * 1e-3) as f32;
            let hlen = (0.45 + (f_kn / 60.0).sqrt() * 0.65).clamp(0.45, 1.35);
            let tip = p - Vec3::X * (sgn * (half_w + 0.05));
            let tail = tip - Vec3::X * (sgn * hlen);
            gizmos.arrow(tail, tip, lat_col);
            gizmos.arrow(tail + Vec3::Y * 0.025, tip + Vec3::Y * 0.025, lat_col);
        }

        // Gói 6: Vẽ mũi tên áp suất gió CFD 3D ghép trực tiếp lên từng nút kết cấu (màu cyan đậm)
        if fem.couple_cfd_wind && i < fem.cfd_node_fx_n.len() {
            let wfx = fem.cfd_node_fx_n[i];
            let wfy = fem.cfd_node_fy_n[i];
            let w_mag = wfx.hypot(wfy);
            if w_mag > 2.0 {
                let wdir = Vec3::new(wfx as f32, wfy as f32, 0.0).normalize_or_zero();
                let wlen = (0.32 + (w_mag / 140.0).sqrt() as f32).clamp(0.32, 1.10);
                let c_col = Color::srgb(0.16, 0.90, 1.0);
                gizmos.arrow(p - wdir * wlen, p, c_col);
                gizmos.arrow(p - wdir * wlen + Vec3::Z * 0.025, p + Vec3::Z * 0.025, c_col);
            }
        }
    }

    // 4. Mũi tên Phản lực gối đỡ (Xanh lá hướng lên/ngang ngay bên dưới mỗi gối cố định/ngàm!)
    let react_col = Color::srgb(0.24, 0.96, 0.52);
    for &(ni, rx_kn, ry_kn, _mz) in &fem.support_reactions {
        if ni >= fem.nodes.len() {
            continue;
        }
        let p = to_v3(fem.node_world_pos(ni, true));
        let r_mag = rx_kn.hypot(ry_kn);
        if r_mag > 0.5 {
            let rdir = Vec3::new(rx_kn, ry_kn, 0.0).normalize_or_zero();
            let rlen = (0.42 + (r_mag / 90.0).sqrt() * 0.55).clamp(0.42, 1.15);
            let tip = p - Vec3::Y * 0.25;
            gizmos.arrow(tip - rdir * rlen, tip, react_col);
            gizmos.arrow(tip - rdir * rlen + Vec3::X * 0.024, tip + Vec3::X * 0.024, react_col);
        }
    }
}
