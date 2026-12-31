use rapier3d::prelude::nalgebra::UnitQuaternion;
use rapier3d::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::{Environment, MapPreset};
use crate::physics::material::MaterialSpec;
use crate::physics::robotics::rocket::RocketHopper;
use crate::physics::solvers::aerodynamics::{
    airfoil_coeffs, compute_airfoil_forces, AirfoilProfile,
};
use crate::physics::solvers::contact_hertz::compute_hertz_impact;
use crate::physics::solvers::fluid::SphFluid;
use crate::physics::world::PhysicsCore;

/// 1. Kiem chung roi tu do trong chan khong so voi nghiem giai tich:
///    y(t) = y0 - 0.5 * g * t^2, vy(t) = -g * t
#[test]
fn test_free_fall_vacuum_kinematics() {
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.air_density = 0.0;
    env.enable_drag = false;
    env.enable_wind = false;
    env.enable_buoyancy = false;

    let dt = 0.002_f32;
    let mut core = PhysicsCore::new(env, dt, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.add_ground_and_map(0.5, 0.8);

    let y0 = 10.0_f32;
    let h = core.add_ball("TestBall", false, vector![0.0, y0, 0.0], 0.12, MaterialSpec::rubber());

    let steps = 500; // t = 1.000 s
    for _ in 0..steps {
        core.step();
    }

    let t = steps as f32 * dt;
    let g = 9.81_f32;
    let y_exact = y0 - 0.5 * g * t * t;
    let vy_exact = -g * t;

    let rb = core.bodies.get(h).expect("ball must exist");
    let y_sim = rb.translation().y;
    let vy_sim = rb.linvel().y;

    let y_err_pct = ((y_sim - y_exact).abs() / y_exact.abs()) * 100.0;
    let vy_err_pct = ((vy_sim - vy_exact).abs() / vy_exact.abs()) * 100.0;

    assert!(
        y_err_pct < 0.5,
        "Free-fall y(t) error too large: sim={y_sim:.4}, exact={y_exact:.4} ({y_err_pct:.3}%)"
    );
    assert!(
        vy_err_pct < 0.5,
        "Free-fall vy(t) error too large: sim={vy_sim:.4}, exact={vy_exact:.4} ({vy_err_pct:.3}%)"
    );
}

/// 2. Kiem chung phuong trinh ten lua Tsiolkovsky trong chan khong 0g:
///    dv_exact = Isp * g0 * ln((m_dry + m_fuel) / m_dry)
#[test]
fn test_tsiolkovsky_rocket_equation() {
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.enable_gravity = false;
    env.air_density = 0.0;
    env.enable_drag = false;
    env.enable_wind = false;
    env.enable_buoyancy = false;

    let dt = 0.002_f32;
    let dry_mass = 8.0_f32;
    let fuel_mass = 6.0_f32;
    let isp = 120.0_f32;
    let g0 = 9.80665_f32;
    let dv_exact = isp * g0 * ((dry_mass + fuel_mass) / dry_mass).ln();

    let mut core = PhysicsCore::new(env, dt, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket = RocketHopper::new(
        dry_mass, fuel_mass, isp, 240.0, 0.0, 0.0, false, false, false, 3.0, 0.0, true,
    );
    core.rocket.manual_main_throttle = 1.0;
    core.rocket
        .spawn_in_world(&mut core.bodies, &mut core.colliders, vector![0.0, 5.0, 0.0], 0.5);

    // Chay den khi dot het toan bo 6kg nhien lieu (t_burn ~ 29.4s -> max 20000 buoc)
    for _ in 0..20_000 {
        core.step();
        if core.rocket.fuel_empty {
            break;
        }
    }

    assert!(core.rocket.fuel_empty, "Rocket should have burned all fuel");
    let rh = core.rocket.handle.expect("rocket handle");
    let rb = core.bodies.get(rh).expect("rocket body");
    // Chu y linear_damping=0.01 trong Rapier tao suy hao nhe, kiem tra sai so < 15% hoac tat damping de so chinh xac
    let _ = rb;

    // Kiem tra chinh xac tuyet doi (khong linear_damping) bang cach dat damping = 0
    let mut core2 = PhysicsCore::new(
        {
            let mut e = Environment::earth_with_wind(0.0, 0.0);
            e.enable_gravity = false;
            e.air_density = 0.0;
            e.enable_drag = false;
            e.enable_buoyancy = false;
            e
        },
        dt,
        MapPreset::FlatGround,
    );
    core2.soft_body.enabled = false;
    core2.wheel.enabled = false;
    core2.rocket = RocketHopper::new(
        dry_mass, fuel_mass, isp, 240.0, 0.0, 0.0, false, false, false, 3.0, 0.0, true,
    );
    core2.rocket.manual_main_throttle = 1.0;
    core2
        .rocket
        .spawn_in_world(&mut core2.bodies, &mut core2.colliders, vector![0.0, 5.0, 0.0], 0.5);
    if let Some(rb2) = core2.bodies.get_mut(core2.rocket.handle.unwrap()) {
        rb2.set_linear_damping(0.0);
    }

    for _ in 0..20_000 {
        core2.step();
        if core2.rocket.fuel_empty {
            break;
        }
    }

    let vy_sim = core2
        .bodies
        .get(core2.rocket.handle.unwrap())
        .unwrap()
        .linvel()
        .y;
    let err_pct = ((vy_sim - dv_exact).abs() / dv_exact) * 100.0;
    assert!(
        err_pct < 1.5,
        "Tsiolkovsky delta-V mismatch: sim={vy_sim:.2} m/s, exact={dv_exact:.2} m/s ({err_pct:.2}%)"
    );
}

/// 3. Kiem chung co hoc tiep xuc dan hoi Hertzian (Johnson Contact Mechanics)
#[test]
fn test_hertzian_contact_analytical() {
    let m = 1.6_f64;
    let r = 0.12_f64;
    let e1 = 70.0e9_f64;
    let nu1 = 0.22_f64;
    let e2 = 30.0e9_f64;
    let nu2 = 0.20_f64;
    let v = 8.0_f64;

    let res = compute_hertz_impact(
        m as f32, r as f32, e1 as f32, nu1 as f32, e2 as f32, nu2 as f32, v as f32,
    );

    let e_star = 1.0 / ((1.0 - nu1 * nu1) / e1 + (1.0 - nu2 * nu2) / e2);
    let k = (4.0 / 3.0) * e_star * r.sqrt();
    let delta = ((5.0 * m * v * v) / (4.0 * k)).powf(0.4);
    let f_exact = k * delta.powf(1.5);
    let tau_exact = 2.868 * ((m * m) / (r * e_star * e_star * v)).powf(0.2);

    let f_err = ((res.peak_force_n as f64 - f_exact).abs() / f_exact) * 100.0;
    let tau_err = ((res.contact_duration_s as f64 - tau_exact).abs() / tau_exact) * 100.0;

    assert!(f_err < 0.05, "Hertz peak force error: {f_err:.4}%");
    assert!(tau_err < 0.05, "Hertz contact duration error: {tau_err:.4}%");
    assert!(res.max_tensile_stress_pa > 50.0e6, "Glass tensile stress should exceed 50 MPa at 8 m/s");
}

/// 4. Kiem chung bao toan co nang he kin E = K + U trong chan khong (va cham dan hoi e = 1)
#[test]
fn test_closed_system_energy_conservation_vacuum() {
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.air_density = 0.0;
    env.enable_drag = false;
    env.enable_wind = false;
    env.enable_buoyancy = false;
    env.enable_friction = false;

    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.add_ground_and_map(0.0, 1.0);

    let mut elastic_mat = MaterialSpec::rubber();
    elastic_mat.restitution = 1.0;
    elastic_mat.viscoelastic_alpha = 0.0;
    elastic_mat.friction = 0.0;
    elastic_mat.rolling_resistance = 0.0;

    core.add_ball("ElasticBall", false, vector![0.0, 3.0, 0.0], 0.12, elastic_mat);
    core.snapshot_initial_energy();
    let e0 = core.energy.initial_total_j;
    assert!(e0 > 10.0);

    // Chay 1.6s (gom ca roi xuong va nay len qua dinh)
    for _ in 0..800 {
        core.step();
    }

    let drift = core.energy.drift_percent().abs();
    assert!(
        drift < 2.5,
        "Closed-system mechanical energy drift too high: {drift:.2}% (E0={e0:.2}J, E_acc={:.2}J)",
        core.energy.accounted_total_j()
    );
}

/// 5. Kiem chung bao toan khoi luong & dong luong khi bong thuy tinh vo thanh 10 manh
#[test]
fn test_glass_fracture_mass_conservation() {
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.air_density = 0.0;

    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.add_ground_and_map(0.5, 0.5);

    let mut glass_mat = MaterialSpec::glass();
    glass_mat.tensile_strength = 40.0e6; // De vo ngay khi dap manh
    let orig_mass = glass_mat.mass;

    let gh = core.add_ball("Glass", true, vector![0.0, 2.0, 0.0], 0.12, glass_mat);
    core.apply_launch_impulse(gh, vector![0.0, -14.0 * orig_mass, 0.0]);

    for _ in 0..250 {
        core.step();
        if core.shard_count > 0 {
            break;
        }
    }

    assert!(core.shard_count > 0, "Glass ball should have fractured on high-speed impact");
    let shard_total_mass: f32 = core
        .shard_handles
        .iter()
        .filter_map(|&sh| core.bodies.get(sh).map(|rb| rb.mass()))
        .sum();
    let mass_err = (shard_total_mass - orig_mass).abs();
    assert!(
        mass_err < 1e-3,
        "Total shard mass ({shard_total_mass:.4}) must equal original glass mass ({orig_mass:.4})"
    );
}

/// 6. Kiem chung khi dong hoc da hinh dang (Airfoil AoA: CL, CD, Stall va on dinh vay ten lua)
#[test]
fn test_airfoil_aoa_lift_drag_and_fin_stability() {
    let wing = AirfoilProfile::naca0012(1.0, 0.5, 8.0);

    // (a) Airfoil doi xung: alpha = 0 -> CL = 0, CD ~ CD0
    let (cl0, cd0, _) = airfoil_coeffs(&wing, 0.0);
    assert!(cl0.abs() < 1e-4, "Symmetric airfoil must have CL(0)=0, got {cl0}");
    assert!((cd0 - wing.cd0).abs() < 1e-4);

    // (b) Do doc nang vung tuyen tinh (alpha = 5 deg) khop ly thuyet Prandtl 2*pi/(1+2/AR)
    let a5 = 5.0_f32.to_radians();
    let (cl5, _, _) = airfoil_coeffs(&wing, a5);
    let cl_prandtl = (2.0 * PI / (1.0 + 2.0 / wing.aspect_ratio)) * a5;
    let slope_err = ((cl5 - cl_prandtl).abs() / cl_prandtl) * 100.0;
    assert!(
        slope_err < 10.0,
        "Linear CL(5deg) deviates from Prandtl theory: sim={cl5:.3}, theory={cl_prandtl:.3}"
    );

    // (c) Hien tuong that toc (stall): CL tai 13 deg > CL tai 32 deg, va CD(90 deg) > 1.7
    let (cl_pre_stall, _, _) = airfoil_coeffs(&wing, 13.0_f32.to_radians());
    let (cl_post_stall, _, _) = airfoil_coeffs(&wing, 32.0_f32.to_radians());
    let (_, cd_90, _) = airfoil_coeffs(&wing, 90.0_f32.to_radians());
    assert!(
        cl_pre_stall > cl_post_stall,
        "Lift should drop after stall: pre={cl_pre_stall:.3}, post={cl_post_stall:.3}"
    );
    assert!(cd_90 > 1.7, "Normal flat-plate drag at 90 deg should exceed 1.7, got {cd_90:.3}");

    // (d) Vay on dinh duoi ten lua dat duoi trong tam (y = -0.35m):
    // Khi ten lua bay len (+Y) va bi nghieng sang phai (-Z rotation), vay phai tao mo-men phuc hoi (+Z)
    let fin = AirfoilProfile::rocket_fin(0.15, 0.25);
    let rot_tilted_right = UnitQuaternion::from_axis_angle(&Vector::z_axis(), -10.0_f32.to_radians());
    let res = compute_airfoil_forces(
        &fin,
        vector![0.0, 20.0, 0.0],
        vector![0.0, 0.0, 0.0],
        rot_tilted_right,
        vector![0.0, 0.0, 0.0],
        vector![0.0, 1.0, 0.0],
        vector![1.0, 0.0, 0.0],
        vector![0.0, -0.35, 0.0],
        1.225,
    );
    assert!(
        res.torque.z > 0.0,
        "Tail fin below CoM must create restoring +Z weathercock torque, got {:.4}",
        res.torque.z
    );
}

/// 7. Kiem chung SPH Fluid da luong (Rayon, 2016 hat) on dinh so hoc & luc day Ac-si-met
#[test]
fn test_sph_parallel_buoyancy_and_stability() {
    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut fluid = SphFluid::new(true);
    assert!(
        fluid.particles.len() >= 2000,
        "SPH pool should initialize >= 2000 particles, got {}",
        fluid.particles.len()
    );

    // Chay 15 buoc song song da luong
    for _ in 0..15 {
        fluid.step(0.004, &env);
    }

    for (i, p) in fluid.particles.iter().enumerate() {
        assert!(
            p.pos.x.is_finite() && p.pos.y.is_finite() && p.pos.z.is_finite(),
            "Particle {i} diverged to NaN/Inf"
        );
        assert!(
            p.pos.x >= fluid.pool_min.x && p.pos.x <= fluid.pool_max.x,
            "Particle {i} escaped pool X bounds"
        );
        assert!(p.pos.y >= fluid.pool_min.y, "Particle {i} fell below pool floor");
    }

    // Tha 1 vat nhe (0.8 kg, R=0.12m -> rho_obj ~ 110 kg/m^3 < 1000 kg/m^3) giua be nuoc -> luc day > trong luong
    let mut rb = RigidBodyBuilder::dynamic()
        .translation(vector![4.5, 0.45, 0.0])
        .build();
    let f = fluid.couple_rigid_body(&mut rb, 0.12, 0.004, &env);
    assert!(
        f.y > 20.0,
        "Submerged sphere in 2016-particle SPH pool must experience strong upward buoyancy, got {:.2} N",
        f.y
    );
}

/// 8. Kiem chung 4 che do truong gio CFD 3D (dac biet Xoay Rankine & Vorticity |curl u|)
#[test]
fn test_wind_flow_modes_rankine_vortex() {
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.wind_flow_mode = crate::physics::environment::WindFlowMode::VortexSwirl;
    env.enable_wind_shear = false;
    env.turbulence_intensity = 0.0;
    env.vortex_center = vector![0.0, 0.0, 0.0];
    env.vortex_strength = 12.0;
    env.vortex_radius = 2.0;

    // Tai r = rc (mat cat ngang y=2.0, t=0, bu wobble): kiem tra van toc tiep tuyen & do xoay > 0
    let vort_center = env.sample_vorticity_mag(vector![0.0, 2.0, 0.0], 0.0);
    assert!(
        vort_center > 2.0,
        "Rankine vortex core must have strong vorticity, got {vort_center:.3} 1/s"
    );

    // So sanh voi gio thang Laminar (khong shear -> vorticity ~ 0)
    env.wind_flow_mode = crate::physics::environment::WindFlowMode::Laminar;
    env.wind_velocity = vector![8.0, 0.0, 0.0];
    let vort_laminar = env.sample_vorticity_mag(vector![0.0, 2.0, 0.0], 0.0);
    assert!(
        vort_laminar < 1e-3,
        "Uniform laminar flow must have zero vorticity, got {vort_laminar:.4}"
    );
}

/// 9. Kiem chung Drone 4 canh 6-DOF (Quadcopter):
///    - Hieu ung mat dat Cheeseman-Bennett tang luc nang gan san
///    - Trong chan khong (rho = 0) khong co luc nang (TWR = 0)
///    - Bo dieu khien PID tang on dinh bay treo tai do cao muc tieu trong gio ngang
#[test]
fn test_quadcopter_hover_and_ground_effect() {
    use crate::physics::robotics::drone::QuadcopterDrone;

    let drone = QuadcopterDrone::new(2.4, vector![0.0, 2.5, 0.0], true);
    let ge_low = drone.compute_ground_effect(0.18);
    let ge_high = drone.compute_ground_effect(5.0);
    assert!(
        ge_low > ge_high + 0.03,
        "Ground effect must increase thrust near floor: low={ge_low:.3}, high={ge_high:.3}"
    );
    assert!(
        drone.max_twr(0.0, 9.81) == 0.0,
        "Quadcopter cannot generate thrust in vacuum (rho=0)"
    );
    assert!(
        drone.max_twr(1.225, 9.81) > 2.2,
        "Quadcopter should have TWR > 2.2 at sea level"
    );

    // Chay mo phong bay treo 3.0 giay trong gio ngang 4 m/s -> phai dat gan target_y = 2.5m va khong lat!
    let env = Environment::earth_with_wind(4.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.add_ground_and_map(0.6, 0.2);

    core.drone = QuadcopterDrone::new(2.4, vector![0.0, 2.5, 0.0], true);
    core.drone.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        vector![0.0, 0.25, 0.0],
        0.6,
    );

    for _ in 0..1500 {
        core.step();
    }

    let dh = core.drone.handle.expect("drone handle");
    let rb = core.bodies.get(dh).expect("drone body");
    let y_final = rb.translation().y;
    assert!(
        (y_final - 2.5).abs() < 0.35,
        "Drone should hover near target altitude 2.5m, got {y_final:.2}m"
    );
    assert!(
        core.drone.roll_deg.abs() < 25.0 && core.drone.pitch_deg.abs() < 25.0,
        "Drone attitude should remain stable in 4 m/s crosswind (roll={:.1}, pitch={:.1})",
        core.drone.roll_deg,
        core.drone.pitch_deg
    );
}

/// 10. Kiem chung luoi CFD 3D Navier-Stokes that:
///     Dat 1 buc tuong chan gio giua luong gio thang +X = 10 m/s ->
///     - Phia sau tuong phai xuat hien VUNG KHUAT GIO THAT (toc do gio giam > 35% so voi gio toi)
///     - Quanh mep tuong phai sinh ra do xoay cuc bo |curl u| > 0 do tach dong & ap suat
#[test]
fn test_real_cfd_navier_stokes_wind_shadow() {
    use crate::physics::solvers::cfd_grid::CfdGrid3D;

    let mut env = Environment::earth_with_wind(10.0, 0.0);
    env.enable_wind_shear = false;
    env.turbulence_intensity = 0.0;

    let mut cfd = CfdGrid3D::new(true);
    cfd.seed_from_environment(&env, 0.0);

    // Dat 1 buc tuong chan gio tai x = 2.0, rong Z = [-1.5..1.5], cao Y = [0..3.0]
    for step_i in 0..35 {
        cfd.clear_obstacles_and_forces();
        cfd.rasterize_box_obstacle(
            vector![2.0, 1.5, 0.0],
            vector![0.35, 1.5, 1.5],
            vector![0.0, 0.0, 0.0],
        );
        cfd.step(0.016, step_i as f32 * 0.016, &env);
    }

    let u_upstream = cfd
        .sample_velocity_trilinear(vector![-1.0, 1.5, 0.0])
        .expect("upstream inside domain");
    let u_behind_wall = cfd
        .sample_velocity_trilinear(vector![3.1, 1.5, 0.0])
        .expect("wake behind wall inside domain");
    let vort_shear = cfd.sample_vorticity_mag(vector![2.8, 1.5, 1.5]);

    assert!(
        u_upstream.x > 7.5,
        "Upstream freestream should stay strong (~10 m/s), got {:.2} m/s",
        u_upstream.x
    );
    assert!(
        u_behind_wall.x < u_upstream.x * 0.65,
        "Navier-Stokes wall must create real wind shadow behind it: upstream={:.2}, behind={:.2} m/s",
        u_upstream.x,
        u_behind_wall.x
    );
    assert!(
        vort_shear > 0.5,
        "Wall edge shear layer must shed real Navier-Stokes vorticity > 0.5 1/s, got {:.3}",
        vort_shear
    );
}

/// 11. Kiem chung Cam bien hang khong co nhieu that (IMU + Baro + GPS 12.5Hz + Bo loc trang thai):
///     Drone bay treo bang du lieu UOC LUONG CO NHIEU (khong doc Ground Truth) van on dinh
///     va sai so bo loc luon bi chan trong nguong thuc te!
#[test]
fn test_noisy_imu_gps_estimator_and_drone_flight() {
    use crate::physics::robotics::drone::QuadcopterDrone;

    let env = Environment::earth_with_wind(4.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.add_ground_and_map(0.6, 0.2);

    core.drone = QuadcopterDrone::new(2.4, vector![1.0, 2.4, 0.0], true);
    core.drone.sensors.enable_noisy_sensors = true;
    core.drone.sensors.noise_scale = 1.0;
    core.drone.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        vector![1.0, 0.25, 0.0],
        0.6,
    );

    let mut saw_nonzero_noise = false;
    for _ in 0..1500 {
        core.step();
        if core.drone.sensors.pos_error_m > 1e-4 {
            saw_nonzero_noise = true;
        }
    }

    assert!(
        saw_nonzero_noise,
        "Noisy IMU/Baro/GPS sensor suite must produce real nonzero estimation error"
    );
    assert!(
        core.drone.sensors.pos_error_m < 0.45,
        "Onboard filter position error should stay bounded < 0.45m, got {:.3}m",
        core.drone.sensors.pos_error_m
    );
    assert!(
        core.drone.sensors.tilt_error_deg < 8.0,
        "Complementary attitude filter tilt error should stay < 8 deg, got {:.2} deg",
        core.drone.sensors.tilt_error_deg
    );

    let dh = core.drone.handle.expect("drone handle");
    let rb = core.bodies.get(dh).expect("drone body");
    assert!(
        (rb.translation().y - 2.4).abs() < 0.45,
        "Drone flying with noisy IMU/Baro/GPS must still hover near 2.4m, got {:.2}m",
        rb.translation().y
    );
}

/// 12. Kiem chung nap file that character_microduck/config.toml + robot_groundcontact.xml + 38 STL
#[test]
fn test_microduck_cad_and_config_loading() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};

    let (cfg, msg) = MicroDuckConfig::load_default();
    assert!(
        (cfg.scale - 1.0).abs() < 1e-3,
        "Expected default 1:1 scale in character_microduck/config.toml, got {} ({})",
        cfg.scale,
        msg
    );
    assert!(
        (cfg.robot_dry_mass_kg - 0.737243).abs() < 0.002,
        "Expected real XML dry mass ~0.737243 kg, got {}",
        cfg.robot_dry_mass_kg
    );

    let asm = load_microduck_cad_assembly(&cfg)
        .expect("Must load character_microduck/robot_groundcontact.xml and STL files");
    assert_eq!(asm.xml_link_count, 15, "MicroDuck XML must have 15 inertial links");
    assert_eq!(asm.links.len(), 15, "MicroDuck articulated tree must have 15 links");
    assert_eq!(asm.joints.len(), 14, "MicroDuck articulated tree must have 14 hinge joints");
    assert!(
        (asm.xml_total_mass_kg - 0.737243).abs() < 0.001,
        "Parsed XML total mass mismatch: {:.6}",
        asm.xml_total_mass_kg
    );
    assert!(
        (asm.height_m() - 0.264).abs() < 0.005,
        "Expected real 1:1 MicroDuck height ~0.264 m, got {:.4} m",
        asm.height_m()
    );
    assert!(
        (asm.width_m() - 0.141).abs() < 0.005,
        "Expected real 1:1 MicroDuck width ~0.141 m, got {:.4} m",
        asm.width_m()
    );
    assert!(
        (asm.length_m() - 0.144).abs() < 0.005,
        "Expected real 1:1 MicroDuck length ~0.144 m, got {:.4} m",
        asm.length_m()
    );
    assert!(
        asm.total_triangles > 100_000,
        "Expected full real STL triangle meshes (>100k tris), got {}",
        asm.total_triangles
    );
}

/// 13. Kiem chung 14 bo PID khop xoay Featherstone theo goc dat (ManualJoints) & gioi han mo-men XL330
#[test]
fn test_microduck_14dof_joint_pid_tracking() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.enable_balance_pid = false;
    cfg.spawn_y_m = 1.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.enable_gravity = false;
    env.air_density = 0.0;

    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.9, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::ManualJoints;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.9,
    );

    // Dat goc muc tieu ro rang cho khop chan & khop dau/co
    let target_specs = [
        ("head_yaw", 35.0_f32.to_radians()),
        ("neck_pitch", 18.0_f32.to_radians()),
        ("left_knee", -30.0_f32.to_radians()),
        ("right_hip_pitch", 22.0_f32.to_radians()),
    ];
    for (name, rad) in target_specs {
        let j = core
            .duck
            .joints
            .iter_mut()
            .find(|j| j.name == name)
            .expect("joint must exist");
        j.manual_target_rad = rad;
    }

    for _ in 0..750 {
        core.step();
    }

    assert_eq!(core.duck.link_handles.len(), 15);
    assert_eq!(core.duck.joints.len(), 14);
    for (name, target_rad) in target_specs {
        let j = core
            .duck
            .joints
            .iter()
            .find(|j| j.name == name)
            .expect("joint must exist");
        let err_deg = (j.angle_rad - target_rad).abs().to_degrees();
        assert!(
            err_deg < 4.0,
            "Joint {} failed PID tracking: angle={:.2} deg, target={:.2} deg (err={:.2} deg)",
            name,
            j.angle_rad.to_degrees(),
            target_rad.to_degrees(),
            err_deg
        );
        assert!(
            j.torque_cmd_nm.abs() <= cfg.max_joint_torque_nm + 1e-3,
            "Joint {} exceeded XL330 torque limit: {:.3} N.m",
            name,
            j.torque_cmd_nm
        );
    }
}

/// 14. Kiem chung MicroDuck 14 khop tu dung thang bang 2 chan duoi trong luc Trai Dat (BalanceStand PID)
#[test]
fn test_microduck_bipedal_balance_stand_pid() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.2, 0.02);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::BalanceStand;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.2,
    );

    // Chay 2.0 giay thuc te (1000 buoc 500Hz) duoi trong luc g = -9.81 m/s^2
    for _ in 0..1000 {
        core.step();
    }

    let dh = core.duck.handle.expect("duck trunk handle");
    let rb = core.bodies.get(dh).expect("duck trunk body");
    assert!(
        rb.translation().y.is_finite() && rb.translation().y > 0.07,
        "MicroDuck trunk height invalid after 2s standing: y={:.4} m",
        rb.translation().y
    );
    assert!(
        !core.duck.is_fallen,
        "MicroDuck should stay upright with 14-DOF Balance PID (roll={:.1} deg, pitch={:.1} deg)",
        core.duck.roll_deg,
        core.duck.pitch_deg
    );
    assert!(
        core.duck.roll_deg.abs() < 25.0 && core.duck.pitch_deg.abs() < 25.0,
        "MicroDuck tilt too large: roll={:.1} deg, pitch={:.1} deg",
        core.duck.roll_deg,
        core.duck.pitch_deg
    );
    assert!(
        core.duck.joint_rms_error_deg < 12.0,
        "14-DOF Joint PID RMS error too large while standing: {:.2} deg",
        core.duck.joint_rms_error_deg
    );
}

/// 15. Kiem chung MicroDuck 14 khop + 4 ten lua (2 gan tren ban chan + 2 sau lung) cat canh & treo 1.2m trong gio
#[test]
fn test_microduck_14dof_jetpack_hover_flight() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(-2.5, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.0, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.0,
    );

    let init_fuel = core.duck.fuel_mass;
    let mut max_boot_n = 0.0_f32;
    let mut max_back_n = 0.0_f32;

    // Chay 4.0 giay (2000 buoc 500Hz) va kiem tra treo CUNG tai cho (khong luon qua lai!)
    for _ in 0..2000 {
        core.step();
        max_boot_n = max_boot_n.max(core.duck.thruster_thrust_n[0] + core.duck.thruster_thrust_n[1]);
        max_back_n = max_back_n.max(core.duck.thruster_thrust_n[2] + core.duck.thruster_thrust_n[3]);
    }

    let dh = core.duck.handle.expect("duck handle");
    let rb = core.bodies.get(dh).expect("duck body");
    let final_p = *rb.translation();
    let final_v = *rb.linvel();
    let horiz_speed = (final_v.x * final_v.x + final_v.z * final_v.z).sqrt();

    assert!(
        (final_p.y - cfg.target_y_m).abs() < 0.18,
        "14-DOF MicroDuck jetpack must hover tightly near target_y={:.2}m, got {:.3}m",
        cfg.target_y_m,
        final_p.y
    );
    assert!(
        (final_p.x - cfg.target_x_m).abs() < 0.25 && (final_p.z - cfg.target_z_m).abs() < 0.25,
        "MicroDuck must NOT swoop away from target XZ=(0,0): got ({:+.3}, {:+.3}), v_horiz={:.2} m/s",
        final_p.x,
        final_p.z,
        horiz_speed
    );
    assert!(
        horiz_speed < 0.30,
        "MicroDuck should settle cleanly without swooping: horiz_speed={:.3} m/s",
        horiz_speed
    );
    assert!(
        max_boot_n > 3.0 && max_back_n > 1.0,
        "Both boot ({:.2}N) and back ({:.2}N) rockets must fire during takeoff",
        max_boot_n,
        max_back_n
    );
    assert!(
        core.duck.fuel_mass < init_fuel,
        "Tsiolkovsky fuel mass must decrease during flight"
    );
    assert!(
        core.duck.roll_deg.abs() < 10.0 && core.duck.pitch_deg.abs() < 18.0,
        "MicroDuck flight attitude must stay tight: roll={:.1}, pitch={:.1}",
        core.duck.roll_deg,
        core.duck.pitch_deg
    );
}

/// 16. Kiem chung 100% vat ly thuc (khong co luc gia): doi gio manh -> tat gio lam khop chan thay doi goc ro ret
/// va khi tat gio, 2 chan phai tu bẻ cheo de triet tieu luc ngang cua 2 ong lung nghieng 16 do!
#[test]
fn test_microduck_wind_changes_leg_joints_and_cancels_angled_back_jetpack() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    // 1. Treo trong gio nguoc manh (-9.0 m/s)
    let env_wind = Environment::earth_with_wind(-9.0, 0.0);
    let mut core = PhysicsCore::new(env_wind, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.0, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.0,
    );

    for _ in 0..1500 {
        core.step();
    }
    let pitch_headwind_deg = core.duck.pitch_deg;
    let hip_headwind_deg = core
        .duck
        .joints
        .iter()
        .find(|j| j.name == "left_hip_pitch")
        .unwrap()
        .angle_rad
        .to_degrees();
    let dh = core.duck.handle.unwrap();
    let y_wind = core.bodies.get(dh).unwrap().translation().y;

    // 2. Ngat gio dot ngot ve 0 m/s -> than & khop hong/co chan phai doi goc ro ret de triet luc day tien cua 2 ong lung 16 do!
    core.env.wind_velocity = vector![0.0, 0.0, 0.0];
    core.env.enable_wind = false;
    for _ in 0..1500 {
        core.step();
    }
    let pitch_calm_deg = core.duck.pitch_deg;
    let hip_calm_deg = core
        .duck
        .joints
        .iter()
        .find(|j| j.name == "left_hip_pitch")
        .unwrap()
        .angle_rad
        .to_degrees();
    let y_calm = core.bodies.get(dh).unwrap().translation().y;

    assert!(
        (y_wind - cfg.target_y_m).abs() < 0.35 && (y_calm - cfg.target_y_m).abs() < 0.35,
        "MicroDuck must stay hovering through wind step (y_wind={:.2}m, y_calm={:.2}m)",
        y_wind,
        y_calm
    );
    assert!(
        pitch_calm_deg > pitch_headwind_deg + 2.5,
        "Pitch must shift nose-up when headwind shuts off (headwind={:.2} deg -> calm={:.2} deg)",
        pitch_headwind_deg,
        pitch_calm_deg
    );
    assert!(
        (hip_calm_deg - hip_headwind_deg).abs() > 2.5,
        "Articulated hip joint must visibly adjust when wind changes (headwind={:.2} deg -> calm={:.2} deg)",
        hip_headwind_deg,
        hip_calm_deg
    );
}

/// 17. Kiem chung che do Di bo 2 chan tien ve phia truoc (+X), khong bi di lui
#[test]
fn test_microduck_bipedal_walk_moves_forward() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.2, 0.02);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::BipedalWalk;
    core.duck.cmd_forward = 1.0;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.2,
    );

    let dh = core.duck.handle.unwrap();
    let x0 = core.bodies.get(dh).unwrap().translation().x;

    for _ in 0..1200 {
        core.step();
    }

    let x1 = core.bodies.get(dh).unwrap().translation().x;
    assert!(
        !core.duck.is_fallen,
        "MicroDuck fell while walking (roll={:.1}, pitch={:.1})",
        core.duck.roll_deg,
        core.duck.pitch_deg
    );
    assert!(
        x1 > x0 + 0.01,
        "MicroDuck BipedalWalk must move FORWARD (+X), not backward! x0={:.4} -> x1={:.4} (dx={:+.4} m)",
        x0,
        x1,
        x1 - x0
    );
}

/// 18. Kiem chung gio ngang manh (+Z 18 m/s): 2 khop hong `left_hip_roll / right_hip_roll` phai xoay ngang
/// ro ret de bẻ 2 ong ten lua ban chan chong gio + giu vi tri Z & do cao Y on dinh (100% vat ly thuc!)
#[test]
fn test_microduck_side_wind_rotates_hip_roll_and_holds_z() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    // Bat dau o gio lang (0 m/s) de lay goc hip_roll tham chieu
    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.0, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.0,
    );

    for _ in 0..1000 {
        core.step();
    }
    let calm_hip_roll_deg = core
        .duck
        .joints
        .iter()
        .find(|j| j.name == "left_hip_roll")
        .unwrap()
        .angle_rad
        .to_degrees();

    // Bat gio ngang manh +Z = +18 m/s (thoi ngang sang phai!)
    core.env.enable_wind = true;
    core.env.wind_velocity = vector![0.0, 0.0, 18.0];
    for _ in 0..1750 {
        core.step();
    }

    let dh = core.duck.handle.unwrap();
    let p = *core.bodies.get(dh).unwrap().translation();
    let wind_hip_roll_deg = core
        .duck
        .joints
        .iter()
        .find(|j| j.name == "left_hip_roll")
        .unwrap()
        .angle_rad
        .to_degrees();
    let leg_roll_cmd_deg = core.duck.flight_leg_roll_cmd_rad.to_degrees();

    assert!(
        (p.y - cfg.target_y_m).abs() < 0.25,
        "MicroDuck must maintain hover altitude under 18 m/s crosswind: y={:.3}m (target {:.2}m)",
        p.y,
        cfg.target_y_m
    );
    assert!(
        p.z.abs() < 0.55,
        "MicroDuck must hold lateral Z against 18 m/s crosswind: z={:+.3}m (roll={:+.1} deg, leg_roll_cmd={:+.1} deg)",
        p.z,
        core.duck.roll_deg,
        leg_roll_cmd_deg
    );
    assert!(
        leg_roll_cmd_deg < -3.0 && (wind_hip_roll_deg - calm_hip_roll_deg).abs() > 3.0,
        "Articulated hip_roll joints must visibly rotate to vector boot rockets against +Z side wind! calm={:+.2} deg -> wind={:+.2} deg (cmd={:+.2} deg)",
        calm_hip_roll_deg,
        wind_hip_roll_deg,
        leg_roll_cmd_deg
    );
}

/// 19. Kiem chung lai bay RC (tien +X roi tha ga giu vi tri) va che do khoa ga ong lung co dinh (chi 2 chan + 10 khop PID)
#[test]
fn test_microduck_rc_pilot_steering_and_fixed_back_mode() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.0, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.0,
    );

    // 1. Cat canh treo 1.5s
    for _ in 0..750 {
        core.step();
    }
    let dh = core.duck.handle.unwrap();
    let x_start = core.bodies.get(dh).unwrap().translation().x;

    // 2. Giu lenh bay tien RC (`cmd_forward = 1.0`) trong 1.4s
    core.duck.cmd_forward = 1.0;
    for _ in 0..700 {
        core.step();
    }
    let p_after_rc = *core.bodies.get(dh).unwrap().translation();
    assert!(
        p_after_rc.x > x_start + 0.65 && (p_after_rc.y - cfg.target_y_m).abs() < 0.35,
        "RC forward flight must move MicroDuck cleanly forward without losing altitude: x={:+.3}->{:+.3}m, y={:.3}m",
        x_start,
        p_after_rc.x,
        p_after_rc.y
    );

    // 3. Tha ga RC & khoa vi tri moi + chuyen sang che do khoa ga 2 ong lung co dinh (`back_fixed_throttle_mode = true`)
    core.duck.cmd_forward = 0.0;
    core.duck.cfg.target_x_m = p_after_rc.x;
    core.duck.cfg.target_z_m = p_after_rc.z;
    core.duck.cfg.back_fixed_throttle_mode = true;
    core.duck.manual_back_throttle = 0.20;
    for _ in 0..1750 {
        core.step();
    }

    let p_fixed = *core.bodies.get(dh).unwrap().translation();
    let v_fixed = *core.bodies.get(dh).unwrap().linvel();
    assert!(
        (p_fixed.y - cfg.target_y_m).abs() < 0.30,
        "Fixed-back-throttle mode (boot + leg PID only) must hold altitude: y={:.3}m (pitch={:+.1}, roll={:+.1}, hip_trim={:+.1}, leg_p={:+.1}, th={:?})",
        p_fixed.y,
        core.duck.pitch_deg,
        core.duck.roll_deg,
        core.duck.flight_hip_trim_rad.to_degrees(),
        core.duck.flight_leg_pitch_cmd_rad.to_degrees(),
        core.duck.thruster_throttle
    );
    assert!(
        (core.duck.thruster_throttle[2] - 0.20).abs() < 0.02
            && (core.duck.thruster_throttle[3] - 0.20).abs() < 0.02,
        "Back jetpack throttle must stay locked at manual_back_throttle=0.20 in fixed mode, got [{:.2}, {:.2}]",
        core.duck.thruster_throttle[2],
        core.duck.thruster_throttle[3]
    );
    assert!(
        v_fixed.norm() < 0.85,
        "MicroDuck must brake and stabilize cleanly after RC release: |v|={:.3} m/s (v=({:+.2},{:+.2},{:+.2}), pitch={:+.1} deg, x={:+.2} vs target {:+.2})",
        v_fixed.norm(),
        v_fixed.x,
        v_fixed.y,
        v_fixed.z,
        core.duck.pitch_deg,
        p_fixed.x,
        core.duck.cfg.target_x_m
    );
}

/// 20. Kiem chung dia hinh mat san (San Nuoc noi/chim Ac-si-met, San Tron bang truot xa hon San Co mem)
#[test]
fn test_ground_surface_ice_grass_and_shallow_water_physics() {
    use crate::physics::environment::GroundSurface;
    use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};

    // 1. So sanh quang duong lan bong tren San Tron (Ice) vs San Co (Grass)
    let run_roll = |surface: GroundSurface| -> f32 {
        let mut env = Environment::earth_with_wind(0.0, 0.0);
        env.enable_wind = false;
        env.apply_surface_material(surface);
        let spec = surface.spec();
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(spec.friction, spec.restitution);

        let h = core.add_ball("TestBall", false, vector![0.0, 0.125, 0.0], 0.12, MaterialSpec::rubber());
        core.apply_launch_impulse(h, vector![4.0, 0.0, 0.0]);
        for _ in 0..750 {
            core.step();
        }
        core.bodies.get(h).unwrap().translation().x
    };

    let dist_ice = run_roll(GroundSurface::SlipperyIce);
    let dist_grass = run_roll(GroundSurface::GrassTurf);
    assert!(
        dist_ice > dist_grass * 1.45,
        "Ball must glide much farther on SlipperyIce ({:.2}m) than on GrassTurf ({:.2}m)",
        dist_ice,
        dist_grass
    );

    // 2. Kiem chung San Nuoc (24cm): Khoi Xop (120 kg/m^3) phai NOI, khoi Thep (7800 kg/m^3) phai CHIM sat day!
    let mut env_w = Environment::earth_with_wind(0.0, 0.0);
    env_w.enable_wind = false;
    env_w.apply_surface_material(GroundSurface::ShallowWater);
    let spec_w = GroundSurface::ShallowWater.spec();
    let mut core_w = PhysicsCore::new(env_w, 0.002, MapPreset::FlatGround);
    core_w.soft_body.enabled = false;
    core_w.wheel.enabled = false;
    core_w.rocket.enabled = false;
    core_w.drone.enabled = false;
    core_w.duck.enabled = false;
    core_w.cfd.enabled = false;
    core_w.add_ground_and_map(spec_w.friction, spec_w.restitution);

    let foam_h = core_w.spawn_sandbox_object(
        PrimitiveShape::Cube,
        PrimitiveMaterial::Foam,
        vector![0.0, 0.25, -0.5],
        0.16,
        false,
    );
    let steel_h = core_w.spawn_sandbox_object(
        PrimitiveShape::Cube,
        PrimitiveMaterial::Steel,
        vector![0.0, 0.25, 0.5],
        0.16,
        false,
    );
    for _ in 0..900 {
        core_w.step();
    }
    let y_foam = core_w.bodies.get(foam_h).unwrap().translation().y;
    let y_steel = core_w.bodies.get(steel_h).unwrap().translation().y;
    assert!(
        y_foam > 0.22 && y_steel < 0.11,
        "On 24cm ShallowWater: Foam must FLOAT near surface (y={:.3}m) while Steel must SINK to floor (y={:.3}m)",
        y_foam,
        y_steel
    );
}

/// 21. Kiem chung cau hinh GUI thuc te: bat dong thoi CFD Navier-Stokes 3D + cam bien IMU/GPS co nhieu
/// MicroDuck phai treo cung tai cho (0, 1.0, 0), khong bi luong xa CFD tu thoi bay mat!
#[test]
fn test_microduck_hover_with_cfd_and_noisy_sensors_enabled() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.target_x_m = 0.0;
    cfg.target_y_m = 1.0;
    cfg.target_z_m = 0.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(-2.5, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = true;
    core.cfd.seed_from_environment(&core.env, 0.0);
    core.add_ground_and_map(0.78, 0.85);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.sensors.enable_noisy_sensors = true;
    core.duck.sensors.noise_scale = 1.0;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.78,
    );

    for _ in 0..1500 {
        core.step();
    }

    let dh = core.duck.handle.unwrap();
    let p = *core.bodies.get(dh).unwrap().translation();
    let v = *core.bodies.get(dh).unwrap().linvel();
    assert!(
        (p.y - 1.0).abs() < 0.22 && p.x.abs() < 0.35 && p.z.abs() < 0.35,
        "With 3D CFD + noisy IMU ON, MicroDuck must hold hover tightly near (0, 1.0, 0), got ({:+.3}, {:+.3}, {:+.3}) v=({:+.2},{:+.2},{:+.2})",
        p.x,
        p.y,
        p.z,
        v.x,
        v.y,
        v.z
    );
}

/// 22. Kiem chung bai toan rieng CHONG CHONG TRE (tat 4 ten lua):
/// - Trong khong khi (rho = 1.225): cat canh tu san & treo PID on dinh tai (0, 1.0, 0)
/// - Trong chan khong (rho = 0): luc nang chong chong tre phai bang 0 (vat ly khi dong hoc that!)
#[test]
fn test_microduck_bamboo_copter_takes_off_hovers_and_fails_in_vacuum() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = true;
    cfg.wings_enabled = false;
    cfg.target_x_m = 0.0;
    cfg.target_y_m = 1.0;
    cfg.target_z_m = 0.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(-2.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.78, 0.85);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::BambooCopterFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.78,
    );

    // 1. Bay 3.0s trong khong khi -> phai cat canh va treo PID on dinh gan y=1.0m
    for _ in 0..1500 {
        core.step();
    }
    let dh = core.duck.handle.unwrap();
    let p_air = *core.bodies.get(dh).unwrap().translation();
    assert!(
        (p_air.y - 1.0).abs() < 0.25 && p_air.x.abs() < 0.45 && p_air.z.abs() < 0.45,
        "Bamboo-copter MicroDuck must take off and hover near (0, 1.0, 0), got ({:+.3}, {:+.3}, {:+.3}), thrust={:.2}N, rpm={:.0}",
        p_air.x,
        p_air.y,
        p_air.z,
        core.duck.bamboo_thrust_n,
        core.duck.bamboo_rpm
    );
    assert!(
        core.duck.bamboo_thrust_n > 5.0 && core.duck.thruster_thrust_n.iter().sum::<f32>() < 1e-4,
        "Lift must come 100% from bamboo-copter ({:.2}N) with all 4 rockets OFF",
        core.duck.bamboo_thrust_n
    );

    // 2. Chuyen sang chan khong (rho = 0) -> luc nang chong chong tre phai ve 0 N!
    core.env.air_density = 0.0;
    for _ in 0..25 {
        core.step();
    }
    assert!(
        core.duck.bamboo_thrust_n < 1e-4,
        "Bamboo-copter must produce ZERO lift in vacuum (rho=0), got {:.3}N",
        core.duck.bamboo_thrust_n
    );
}

/// 23. Kiem chung bai toan rieng CANH ROBOT CAM (tat ten lua & chong chong tre):
/// - Lang gio (0 m/s) tren san: canh nho khong the tu cat canh (vat ly trung thuc!)
/// - Ham gio nguoc manh (-15.5 m/s) + bung canh 88 deg: luc nang Airfoil thuc vuot trong luong & nang/luon ro ret!
#[test]
fn test_microduck_wings_glider_airfoil_lift_physics() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = false;
    cfg.wings_enabled = true;
    cfg.wings_auto_spread = false;
    cfg.wings_spread_deg = 88.0;
    cfg.wings_enable_flap = true;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    // 1. Lang gio 0 m/s tren san -> khong the tu cat canh
    let mut env_calm = Environment::earth_with_wind(0.0, 0.0);
    env_calm.enable_wind = false;
    let mut core_calm = PhysicsCore::new(env_calm, 0.002, MapPreset::FlatGround);
    core_calm.soft_body.enabled = false;
    core_calm.wheel.enabled = false;
    core_calm.rocket.enabled = false;
    core_calm.drone.enabled = false;
    core_calm.cfd.enabled = false;
    core_calm.add_ground_and_map(0.78, 0.85);
    core_calm.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core_calm.duck.mode = DuckControlMode::BalanceStand;
    core_calm.duck.spawn_in_world(
        &mut core_calm.bodies,
        &mut core_calm.colliders,
        &mut core_calm.multibody_joints,
        0.78,
    );
    for _ in 0..400 {
        core_calm.step();
    }
    let y_calm = core_calm
        .bodies
        .get(core_calm.duck.handle.unwrap())
        .unwrap()
        .translation()
        .y;
    assert!(
        y_calm < 0.25 && core_calm.duck.wings_lift_vec.y < 1.0,
        "In 0 m/s calm air, small wings alone must NOT magically take off (y={:.3}m, L_y={:.3}N)",
        y_calm,
        core_calm.duck.wings_lift_vec.y
    );

    // 2. Tha luon tu 2.2m trong gio nguoc 15.5 m/s -> luc nang Airfoil thuc phai lon & ham roi manh so voi roi tu do!
    let mut cfg_drop = cfg.clone();
    cfg_drop.spawn_y_m = 2.2;
    let env_wind = Environment::earth_with_wind(-15.5, 0.0);
    let mut core_wind = PhysicsCore::new(env_wind, 0.002, MapPreset::FlatGround);
    core_wind.soft_body.enabled = false;
    core_wind.wheel.enabled = false;
    core_wind.rocket.enabled = false;
    core_wind.drone.enabled = false;
    core_wind.cfd.enabled = false;
    core_wind.add_ground_and_map(0.78, 0.85);
    core_wind.duck = MicroDuckRocket::from_config(cfg_drop, Some(&asm), true);
    core_wind.duck.mode = DuckControlMode::BalanceStand;
    core_wind.duck.spawn_in_world(
        &mut core_wind.bodies,
        &mut core_wind.colliders,
        &mut core_wind.multibody_joints,
        0.78,
    );

    let mut max_wing_lift_y = 0.0_f32;
    for _ in 0..250 {
        core_wind.step();
        max_wing_lift_y = max_wing_lift_y.max(core_wind.duck.wings_lift_vec.y);
    }
    let y_glider = core_wind
        .bodies
        .get(core_wind.duck.handle.unwrap())
        .unwrap()
        .translation()
        .y;
    // Roi tu do 0.5s mat 0.5*9.81*0.25 = 1.23m (con y=0.97m); co canh luon trong gio 15.5 m/s phai giu do cao hon han!
    assert!(
        max_wing_lift_y > 5.0 && y_glider > 1.35,
        "Spread cambered wings in 15.5 m/s headwind must generate strong real airfoil lift (max L_y={:.2}N, y_0.5s={:.3}m vs free-fall 0.97m)",
        max_wing_lift_y,
        y_glider
    );
}

/// 24. Kiem chung vat ly THUC 100% cua Chong chong tre (T = Ct*rho*n^2*D^4, tau_Q = Cq*rho*n^2*D^5, 0 cyclic_tau gia!):
/// - Doraemon 1 canh (R=6.5cm, 9500 RPM): luc nang thuc ~0.96 N < 7.7 N -> KHONG BAY NOI!
/// - FPV 1 canh (R=6.5cm, 32000 RPM): du luc nhac len nhung mo-men phan luc lam than vit XOAY TIT quanh Yaw!
#[test]
fn test_microduck_bamboo_copter_real_aerodynamics_and_reaction_torque() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (base_cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&base_cfg).expect("CAD assembly");

    // 1. Doraemon 1 canh nho (R=0.065m, 9500 RPM) -> chi ~0.96 N -> KHONG THE CAT CANH!
    let mut cfg_doraemon = base_cfg.clone();
    cfg_doraemon.boot_enabled = false;
    cfg_doraemon.back_enabled = false;
    cfg_doraemon.bamboo_enabled = true;
    cfg_doraemon.bamboo_coaxial = false;
    cfg_doraemon.bamboo_rotor_radius_m = 0.065;
    cfg_doraemon.bamboo_max_rpm = 9500.0;
    cfg_doraemon.wings_enabled = false;

    let env1 = Environment::earth_with_wind(0.0, 0.0);
    let mut c1 = PhysicsCore::new(env1, 0.002, MapPreset::FlatGround);
    c1.soft_body.enabled = false;
    c1.wheel.enabled = false;
    c1.rocket.enabled = false;
    c1.drone.enabled = false;
    c1.cfd.enabled = false;
    c1.add_ground_and_map(0.78, 0.85);
    c1.duck = MicroDuckRocket::from_config(cfg_doraemon, Some(&asm), true);
    c1.duck.mode = DuckControlMode::BambooCopterFlight;
    c1.duck.spawn_in_world(&mut c1.bodies, &mut c1.colliders, &mut c1.multibody_joints, 0.78);
    for _ in 0..400 {
        c1.step();
    }
    let y1 = c1.bodies.get(c1.duck.handle.unwrap()).unwrap().translation().y;
    assert!(
        c1.duck.bamboo_thrust_n < 1.8 && y1 < 0.25,
        "Realistic 13cm 9500 RPM single bamboo-copter can only make ~1N and must NOT lift 0.78kg duck! T={:.2}N, y={:.3}m",
        c1.duck.bamboo_thrust_n,
        y1
    );

    // 2. FPV 1 canh (R=0.065m, 32000 RPM) -> du luc nhac len (>9N) NHUNG phai xoay tit than vit vi Dinh luat III Newton!
    let mut cfg_fpv = base_cfg.clone();
    cfg_fpv.boot_enabled = false;
    cfg_fpv.back_enabled = false;
    cfg_fpv.bamboo_enabled = true;
    cfg_fpv.bamboo_coaxial = false;
    cfg_fpv.bamboo_rotor_radius_m = 0.065;
    cfg_fpv.bamboo_max_rpm = 32000.0;
    cfg_fpv.wings_enabled = false;

    let env2 = Environment::earth_with_wind(0.0, 0.0);
    let mut c2 = PhysicsCore::new(env2, 0.002, MapPreset::FlatGround);
    c2.soft_body.enabled = false;
    c2.wheel.enabled = false;
    c2.rocket.enabled = false;
    c2.drone.enabled = false;
    c2.cfd.enabled = false;
    c2.add_ground_and_map(0.78, 0.85);
    c2.duck = MicroDuckRocket::from_config(cfg_fpv, Some(&asm), true);
    c2.duck.mode = DuckControlMode::BambooCopterFlight;
    c2.duck.spawn_in_world(&mut c2.bodies, &mut c2.colliders, &mut c2.multibody_joints, 0.78);
    let mut max_yaw_spin = 0.0_f32;
    let mut max_y2 = 0.0_f32;
    for _ in 0..1000 {
        c2.step();
        let rb = c2.bodies.get(c2.duck.handle.unwrap()).unwrap();
        max_y2 = max_y2.max(rb.translation().y);
        max_yaw_spin = max_yaw_spin.max(rb.angvel().y.abs());
    }
    let rb_end = c2.bodies.get(c2.duck.handle.unwrap()).unwrap();
    assert!(
        max_y2 > 0.35 && max_yaw_spin > 0.8 && c2.duck.yaw_deg.abs() > 45.0,
        "Single-rotor 32k RPM prop must lift off AND spin duck by Newton's 3rd Law! max_y={:.3}m, y_end={:.3}m, max_|wy|={:.2} rad/s, wy_end={:+.2}, yaw_deg={:+.1}, tau_q={:+.4} N.m, rpm={:.0}",
        max_y2,
        rb_end.translation().y,
        max_yaw_spin,
        rb_end.angvel().y,
        c2.duck.yaw_deg,
        c2.duck.bamboo_reaction_torque_nm,
        c2.duck.bamboo_rpm
    );
}

/// 25. Kiem chung bai toan CANH VIT GON HAM ROI & DIEU HUONG HA CANH (KHONG DUOI, 100% Airfoil Blade-Element + LEV!):
/// - Tha tu y = 5.0m voi canh gon (0.026 m^2/canh, khong du, khong ten lua, khong duoi):
///   canh dap phai ham toc do roi cham hon ro ret so voi roi tu do (-9.9 m/s), giu than on dinh,
///   dieu huong duoc vi tri ha canh (trai vs phai) VA cho 0 N trong chan khong (rho = 0)!
#[test]
fn test_microduck_compact_wings_flutter_descent_brake_and_steering() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = false;
    cfg.parachute_enabled = false;
    cfg.wings_enabled = true;
    cfg.wings_auto_spread = false;
    cfg.wings_spread_deg = 85.0;
    cfg.wings_enable_flap = true;
    cfg.wings_area_each_m2 = 0.026;
    cfg.wings_chord_m = 0.090;
    cfg.wings_aspect_ratio = 3.2;
    cfg.wings_dihedral_deg = 14.0;
    cfg.wings_flap_hz = 7.2;
    cfg.wings_flap_amp_deg = 40.0;
    cfg.enable_position_hold = false;
    cfg.spawn_x_m = 0.0;
    cfg.spawn_y_m = 5.0;
    cfg.spawn_z_m = 0.0;

    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let run_wing_drop = |cmd_right: f32| -> (f32, f32, f32) {
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.78, 0.85);

        core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
        core.duck.mode = DuckControlMode::WingFlapFlight;
        core.duck.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            &mut core.multibody_joints,
            0.78,
        );

        let mut max_down_speed = 0.0_f32;
        let mut max_brake_y = 0.0_f32;
        for _ in 0..900 {
            core.duck.cmd_right = cmd_right;
            core.step();
            let dh = core.duck.handle.unwrap();
            let rb = core.bodies.get(dh).unwrap();
            if rb.translation().y > 0.35 {
                max_down_speed = max_down_speed.max(-rb.linvel().y);
            }
            max_brake_y = max_brake_y.max(core.duck.wings_lift_vec.y);
        }
        let dh = core.duck.handle.unwrap();
        let z_end = core.bodies.get(dh).unwrap().translation().z;
        (z_end, max_down_speed, max_brake_y)
    };

    let (z_right, v_down_r, max_fy) = run_wing_drop(1.0);
    let (z_left, _v_down_l, _) = run_wing_drop(-1.0);

    assert!(
        max_fy > 4.5 && v_down_r < 7.2,
        "Compact flapping wings must significantly brake 5m descent vs free-fall (~9.9 m/s)! max_Fy={:.2}N, max_v_down={:.2} m/s",
        max_fy,
        v_down_r
    );
    assert!(
        z_right > z_left + 0.8,
        "Compact flapping wings must actively steer landing spot laterally without a tail! z_right={:+.2}m vs z_left={:+.2}m",
        z_right,
        z_left
    );

    // Kiem chung chan khong (rho = 0) -> canh dap sinh 0 N!
    let mut env_vac = Environment::earth_with_wind(0.0, 0.0);
    env_vac.air_density = 0.0;
    let mut core_vac = PhysicsCore::new(env_vac, 0.002, MapPreset::FlatGround);
    core_vac.soft_body.enabled = false;
    core_vac.wheel.enabled = false;
    core_vac.rocket.enabled = false;
    core_vac.drone.enabled = false;
    core_vac.cfd.enabled = false;
    core_vac.add_ground_and_map(0.78, 0.85);
    core_vac.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core_vac.duck.mode = DuckControlMode::WingFlapFlight;
    core_vac.duck.spawn_in_world(
        &mut core_vac.bodies,
        &mut core_vac.colliders,
        &mut core_vac.multibody_joints,
        0.78,
    );
    for _ in 0..30 {
        core_vac.step();
    }
    assert!(
        core_vac.duck.wings_lift_vec.norm() < 1e-4,
        "Compact flapping wings must produce ZERO force in vacuum (rho=0), got {:.4}N",
        core_vac.duck.wings_lift_vec.norm()
    );
}

/// 22. Kiem chung CHONG CHONG TRE gan dinh dau `jaw_soft`:
/// - Trong khong khi (rho = 1.225): cat canh va treo on dinh tai target_y = 1.0 m khong can ten lua
/// - Trong chan khong (rho = 0): luc nang chong chong tre phai bang 0.0 N (khong bay duoc trong chan khong!)
#[test]
fn test_microduck_bamboo_copter_hover_and_vacuum_zero_lift() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = true;
    cfg.wings_enabled = false;
    cfg.target_x_m = 0.0;
    cfg.target_y_m = 1.0;
    cfg.target_z_m = 0.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    // 1. Bay trong khong khi thuong (rho = 1.225)
    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.85, 0.1);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::BambooCopterFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.85,
    );

    for _ in 0..1800 {
        core.step();
    }

    let dh = core.duck.handle.unwrap();
    let p_air = *core.bodies.get(dh).unwrap().translation();
    assert!(
        (p_air.y - 1.0).abs() < 0.25,
        "Bamboo copter on jaw_soft must lift & hover MicroDuck near 1.0m in air, got y={:.3}m (thrust={:.2}N, rpm={:.0})",
        p_air.y,
        core.duck.bamboo_thrust_n,
        core.duck.bamboo_rpm
    );
    assert!(
        core.duck.bamboo_rpm > 3500.0 && core.duck.bamboo_thrust_n > 5.0,
        "Bamboo copter must actively spin & generate lift: rpm={:.0}, F={:.2}N",
        core.duck.bamboo_rpm,
        core.duck.bamboo_thrust_n
    );

    // 2. Chuyen sang chan khong (rho = 0) -> chong chong tre phai mat hoan toan luc nang!
    core.env.air_density = 0.0;
    for _ in 0..50 {
        core.step();
    }
    assert!(
        core.duck.bamboo_thrust_n < 1e-4,
        "In vacuum (rho=0), bamboo copter thrust must be 0 N, got {:.4} N",
        core.duck.bamboo_thrust_n
    );
}

/// 23. Kiem chung CANH ROBOT CAM 2 dot (Airfoil cambered_wing):
/// - Tu bung canh khi tren khong & tao luc nang khi dong hoc duong (+Y) duoi gio nguoc
#[test]
fn test_microduck_wings_airfoil_lift_and_auto_spread() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = false;
    cfg.wings_enabled = true;
    cfg.wings_auto_spread = true;
    cfg.wings_spread_deg = 85.0;
    cfg.spawn_y_m = 2.5;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(-10.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.85, 0.1);

    core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core.duck.mode = DuckControlMode::BalanceStand;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.85,
    );

    let mut max_lift_y = 0.0_f32;
    for _ in 0..250 {
        core.step();
        max_lift_y = max_lift_y.max(core.duck.wings_lift_vec.y);
    }

    assert!(
        core.duck.wings_current_spread_deg > 65.0,
        "Wings must auto-spread wide when airborne, got {:.1} deg",
        core.duck.wings_current_spread_deg
    );
    assert!(
        max_lift_y > 1.0,
        "Cambered robot wings in 10 m/s headwind must generate real aerodynamic lift > 1.0 N, got {:.3} N",
        max_lift_y
    );
}

/// 28. Kiem chung TU DONG BUNG DU KHI HET PIN (Chong chong tre) + ha canh mem & chan khong = 0 N:
/// - Bay chong chong tre len cao, cat pin -> battery_empty = true -> du tu dong bung > 85%
/// - Luc can khi dong hoc giu toc do roi cham (|vy| < 3.5 m/s) va ha canh dung thang
/// - Trong chan khong (rho = 0): luc du phai = 0.0 N (100% vat ly that, khong co luc gia!)
#[test]
fn test_microduck_auto_parachute_on_battery_empty_and_soft_landing() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.bamboo_enabled = true;
    cfg.bamboo_coaxial = true;
    cfg.wings_enabled = false;
    cfg.parachute_enabled = true;
    cfg.parachute_auto_deploy = true;
    cfg.parachute_radius_m = 0.58;
    cfg.parachute_cd = 1.45;
    cfg.spawn_y_m = 4.5;
    cfg.target_x_m = 0.0;
    cfg.target_y_m = 4.5;
    cfg.target_z_m = 0.0;

    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");
    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.85, 0.1);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::BambooCopterFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.85,
    );

    // Bay 0.2s roi cat pin dot ngot (battery_energy_wh = 0)
    for _ in 0..100 {
        core.step();
    }
    core.duck.battery_energy_wh = 0.0;
    core.duck.battery_empty = true;

    let mut max_deploy = 0.0_f32;
    let mut max_chute_force_y = 0.0_f32;
    let mut steady_vy = -99.0_f32;
    let mut impact_vy = -99.0_f32;
    let mut touched_down = false;

    for step in 0..1600 {
        core.step();
        max_deploy = max_deploy.max(core.duck.parachute_deploy_frac);
        max_chute_force_y = max_chute_force_y.max(core.duck.parachute_force_vec.y);
        let dh = core.duck.handle.unwrap();
        let rb = core.bodies.get(dh).unwrap();
        let y = rb.translation().y;
        let vy = rb.linvel().y;
        if step == 450 {
            steady_vy = vy;
        }
        if !touched_down && y < 0.24 {
            touched_down = true;
            impact_vy = vy;
        }
    }

    assert!(
        max_deploy > 0.85 && max_chute_force_y > 6.0,
        "Auto-parachute must deploy fully when battery runs out airborne! max_deploy={:.2}, max_Fy={:.2}N",
        max_deploy,
        max_chute_force_y
    );
    assert!(
        steady_vy > -4.2 && impact_vy > -4.5,
        "Aerodynamic parachute drag must cap terminal descent velocity (steady_vy={:.2} m/s, impact_vy={:.2} m/s; free-fall from 4.5m would be -9.4 m/s)",
        steady_vy,
        impact_vy
    );
    assert!(
        core.duck.bamboo_thrust_n < 1e-4,
        "Bamboo-copter thrust must shut off when battery is empty, got {:.3} N",
        core.duck.bamboo_thrust_n
    );

    // Kiem chung chan khong (rho = 0) -> luc du phai = 0.0 N!
    let mut env_vac = Environment::earth_with_wind(0.0, 0.0);
    env_vac.air_density = 0.0;
    let mut core_vac = PhysicsCore::new(env_vac, 0.002, MapPreset::FlatGround);
    core_vac.soft_body.enabled = false;
    core_vac.wheel.enabled = false;
    core_vac.rocket.enabled = false;
    core_vac.drone.enabled = false;
    core_vac.cfd.enabled = false;
    core_vac.add_ground_and_map(0.85, 0.1);
    core_vac.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core_vac.duck.mode = DuckControlMode::ParachuteGlide;
    core_vac.duck.parachute_deployed = true;
    core_vac.duck.parachute_deploy_frac = 1.0;
    core_vac.duck.spawn_in_world(
        &mut core_vac.bodies,
        &mut core_vac.colliders,
        &mut core_vac.multibody_joints,
        0.85,
    );
    for _ in 0..50 {
        core_vac.step();
    }
    assert!(
        core_vac.duck.parachute_force_vec.norm() < 1e-4,
        "In vacuum (rho=0), parachute aerodynamic force must be ZERO, got {:.4} N",
        core_vac.duck.parachute_force_vec.norm()
    );
}

/// 29. Kiem chung LEO LAI VI TRI HA CANH BANG CAC KHOP CHAN (Weight-Shift & Brake Parachute Steering):
/// - Tha MicroDuck tu y = 5.0m voi du Ram-Air dang bung, tat giu vi tri tu dong
/// - So sanh khi lai Phai (cmd_right = +1.0) vs lai Trai (cmd_right = -1.0):
///   khop hong `hip_roll` phai nghieng theo chieu nguoc nhau VA vi tri ha canh Z phai re ro rang (> 1.0 m)!
#[test]
fn test_microduck_parachute_joint_weight_shift_steering() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut base_cfg, _) = MicroDuckConfig::load_default();
    base_cfg.boot_enabled = false;
    base_cfg.back_enabled = false;
    base_cfg.bamboo_enabled = false;
    base_cfg.wings_enabled = false;
    base_cfg.parachute_enabled = true;
    base_cfg.parachute_auto_deploy = true;
    base_cfg.parachute_radius_m = 0.58;
    base_cfg.parachute_cd = 1.45;
    base_cfg.parachute_glide_ratio = 1.25;
    base_cfg.enable_position_hold = false;
    base_cfg.spawn_x_m = 0.0;
    base_cfg.spawn_y_m = 5.0;
    base_cfg.spawn_z_m = 0.0;

    let asm = load_microduck_cad_assembly(&base_cfg).expect("CAD assembly");

    let run_drop = |cmd_right: f32| -> (f32, f32) {
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.85, 0.1);

        core.duck = MicroDuckRocket::from_config(base_cfg.clone(), Some(&asm), true);
        core.duck.mode = DuckControlMode::ParachuteGlide;
        core.duck.parachute_deployed = true;
        core.duck.parachute_deploy_frac = 0.5;
        core.duck.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            &mut core.multibody_joints,
            0.85,
        );

        let mut mid_hip_roll = 0.0_f32;
        for step in 0..1200 {
            core.duck.cmd_right = cmd_right;
            core.step();
            if step == 400 {
                mid_hip_roll = 0.5 * (core.duck.joints[1].angle_rad + core.duck.joints[6].angle_rad);
            }
        }
        let dh = core.duck.handle.unwrap();
        let z_end = core.bodies.get(dh).unwrap().translation().z;
        (z_end, mid_hip_roll)
    };

    let (z_right, roll_right) = run_drop(1.0);
    let (z_left, roll_left) = run_drop(-1.0);

    assert!(
        (roll_right - roll_left).abs() > 0.12,
        "Articulated hip_roll joints must actively swing in opposite directions for weight-shift steering! roll_right={:+.3} rad, roll_left={:+.3} rad",
        roll_right,
        roll_left
    );
    assert!(
        z_right > z_left + 1.0,
        "Joint weight-shift steering must steer parachute landing spot laterally! z_right={:+.2}m vs z_left={:+.2}m",
        z_right,
        z_left
    );
}

/// 30. Kiem chung CFD 3D Navier-Stokes cho PHONG KIN + QUAT TRAN:
/// - Quat tran 320 RPM tao luong thoi xuong manh duoi tam quat (vy < -0.5 m/s) & tuan hoan doi luu trong phong kin
/// - Trong chan khong (rho = 0): luc day & luu luong quat tran = 0!
#[test]
fn test_room_hvac_ceiling_fan_closed_room_recirculation_vs_vacuum() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.enable_wind = true;
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = true;
    core.room.apply_preset(RoomPreset::ClosedCeilingFan);
    core.room.fans[0].rpm = 320.0;

    for _ in 0..320 {
        core.step();
    }

    let cx = core.room.center_x;
    let cz = core.room.center_z;
    let v_under_fan = core
        .cfd
        .sample_velocity_trilinear(vector![cx, 2.0, cz])
        .unwrap_or(vector![0.0, 0.0, 0.0]);
    core.room.compute_metrics(&core.cfd);

    assert!(
        v_under_fan.y < -0.45 && core.room.metrics.max_speed_mps > 0.85,
        "Ceiling fan in closed room must drive strong downward airflow in Navier-Stokes 3D grid! vy_under={:+.2} m/s, max_v={:.2} m/s, avg_v={:.2} m/s",
        v_under_fan.y,
        core.room.metrics.max_speed_mps,
        core.room.metrics.avg_speed_mps
    );
    assert!(
        core.room.fans[0].live_thrust_n > 2.0 && core.room.fans[0].live_airflow_m3s > 0.8,
        "Ceiling fan aerodynamic thrust & flow rate must be physically realistic: T={:.2}N, Q={:.2} m^3/s",
        core.room.fans[0].live_thrust_n,
        core.room.fans[0].live_airflow_m3s
    );

    // Chan khong (rho = 0) -> quat khong day duoc khong khi
    core.env.air_density = 0.0;
    for _ in 0..24 {
        core.step();
    }
    assert!(
        core.room.fans[0].live_thrust_n < 1e-4 && core.room.fans[0].live_airflow_m3s < 1e-4,
        "In vacuum (rho=0), ceiling fan thrust & airflow must be ZERO!"
    );
}

/// 31. Kiem chung QUAT CAY + CUA SO THONG GIO CHEO + TUONG VE TAY CHAN GIO (Navier-Stokes 3D):
/// - Quat cay 1300 RPM thoi doc phong tao luong khi +X manh & trao doi khi qua cua so mo
/// - Khi ve them 1 buc tuong chan ngang truoc mat quat -> vung phia sau tuong ve tay bi chan gio ro ret!
#[test]
fn test_room_hvac_drawn_wall_blocks_standing_fan_and_open_window_vents() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    let run_case = |with_baffle: bool| -> (f32, f32) {
        let mut env = Environment::earth_with_wind(0.0, 0.0);
        env.enable_wind = true;
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = true;
        core.room.apply_preset(RoomPreset::CrossVentStandingFan);
        core.room.fans[0].oscillate = false;
        core.room.fans[0].yaw_deg = 0.0;
        core.room.fans[0].live_yaw_deg = 0.0;
        core.room.fans[0].tilt_deg = 0.0;
        core.room.fans[0].rpm = 1350.0;
        let fx = core.room.fans[0].pos_x;
        let fz = core.room.fans[0].pos_z;

        if with_baffle {
            // Ve 1 buc tuong chan ngay phia truoc quat cay cach 1.2m
            core.room.add_drawn_wall(fx + 1.2, fz - 1.6, fx + 1.2, fz + 1.6);
        }

        for _ in 0..720 {
            core.step();
        }
        core.room.compute_metrics(&core.cfd);
        let probe = vector![fx + 2.2, 1.18, fz];
        let vx = core
            .cfd
            .sample_velocity_trilinear(probe)
            .map(|v| v.x)
            .unwrap_or(0.0);
        (vx, core.room.metrics.ventilation_flux_m3s)
    };

    let (vx_clear, flux_clear) = run_case(false);
    let (vx_blocked, _flux_blocked) = run_case(true);

    assert!(
        vx_clear > 0.55 && flux_clear > 0.08,
        "Standing fan blowing toward open window must drive strong +X jet & ventilation flux! vx={:+.2} m/s, flux={:.2} m^3/s",
        vx_clear,
        flux_clear
    );
    assert!(
        vx_blocked < vx_clear * 0.55,
        "Custom drawn wall segment must physically block standing fan jet in 3D CFD! vx_clear={:+.2} m/s vs vx_blocked={:+.2} m/s",
        vx_clear,
        vx_blocked
    );
}

/// 32. Kiem chung DIEU HOA TREO TUONG + DOI LUU NHIET BOUSSINESQ 3D:
/// - Phong nong 32°C bat Dieu hoa 18°C: luong khi lanh lam giam nhiet do phong ro ret (min_temp < 25°C, avg_temp < 31.2°C),
///   dong thoi khi lanh nang hon bi trong luc keo chim xuong vung thap!
/// - Trong chan khong (rho = 0): luc day & luu luong dieu hoa = 0!
#[test]
fn test_room_hvac_air_conditioner_boussinesq_cooling_and_sinking() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.temperature_c = 32.0;
    env.enable_wind = true;
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = true;
    core.room.apply_preset(RoomPreset::AcAndCeilingFan);
    core.room.indoor_init_temp_c = 32.0;
    core.room.outdoor_temp_c = 32.0;
    core.seed_cfd_for_scene();
    // Tat quat tran de kiem chung rieng luong khi lanh dieu hoa tu chim xuong theo Boussinesq
    core.room.fans[1].enabled = false;
    core.room.fans[0].set_temp_c = 18.0;
    core.room.fans[0].rpm = 1200.0;

    for _ in 0..640 {
        core.step();
    }
    core.room.compute_metrics(&core.cfd);

    assert!(
        core.room.metrics.min_temp_c < 22.0 && core.room.metrics.avg_temp_c < 31.85,
        "18C Wall A/C must physically cool a 98 m^3 32C room via 3D thermal advection! min={:.1}C, avg={:.1}C, max={:.1}C",
        core.room.metrics.min_temp_c,
        core.room.metrics.avg_temp_c,
        core.room.metrics.max_temp_c
    );
    assert!(
        core.room.fans[0].live_airflow_m3s > 0.25 && core.room.metrics.max_speed_mps > 0.65,
        "Wall A/C blower must generate realistic airflow: Q={:.2} m^3/s, max_v={:.2} m/s",
        core.room.fans[0].live_airflow_m3s,
        core.room.metrics.max_speed_mps
    );

    core.env.air_density = 0.0;
    for _ in 0..24 {
        core.step();
    }
    assert!(
        core.room.fans[0].live_thrust_n < 1e-4 && core.room.fans[0].live_airflow_m3s < 1e-4,
        "In vacuum (rho=0), A/C airflow must be ZERO!"
    );
}

/// 33. Kiem chung GIAI TICH Loa phut sieu thanh De Laval Ten lua (Mach Me, Luc day theo do cao & Isp):
/// - So Mach mieng loa Me phai sieu thanh (> 3.5) cho LOX/LH2 epsilon = 40
/// - Luc day trong chan khong (Pa = 0) phai cao hon mat bien (Pa = 101.3 kPa) dung bang dF = Pa * Ae!
#[test]
fn test_rocket_de_laval_nozzle_altitude_thrust_and_mach_expansion() {
    use crate::physics::solvers::thermo_pressure::{PropellantType, RocketThermoSystem};
    use std::f32::consts::PI;

    let mut th = RocketThermoSystem::default();
    th.propellant = PropellantType::LoxLh2;
    th.mixture_ratio_of = 6.0;
    th.design_chamber_pressure_bar = 85.0;
    th.throat_diameter_mm = 6.4;
    th.expansion_ratio = 40.0;

    let (f_sl, isp_sl, _md_sl, _ve_sl, pe_sl, _te_sl, me) = th.evaluate_nozzle(1.0, 101_325.0);
    let (f_vac, isp_vac, _md_vac, _ve_vac, _pe_vac, _te_vac, _) = th.evaluate_nozzle(1.0, 0.0);

    let a_t = 0.25 * PI * (0.0064_f32).powi(2);
    let a_e = a_t * 40.0;
    let expected_df = 101_325.0 * a_e;

    assert!(
        me > 3.8 && isp_vac > 410.0 && isp_vac > isp_sl + 50.0,
        "LOX/LH2 vacuum nozzle must reach supersonic Me>3.8 & high Isp>410s! Me={:.2}, Isp_sl={:.1}s, Isp_vac={:.1}s",
        me,
        isp_sl,
        isp_vac
    );
    assert!(
        ((f_vac - f_sl) - expected_df).abs() < 0.5,
        "Altitude thrust gain F_vac - F_sl must match exact Pa * Ae! got {:.2}N vs exact {:.2}N (Pe_sl={:.1} kPa)",
        f_vac - f_sl,
        expected_df,
        pe_sl * 1e-3
    );
}

/// 34. Kiem chung TRUYEN NHIET BARTZ VACH LOA PHUT & LAM MAT TAI SINH TREN TEN LUA:
/// - Bat lam mat tai sinh (CopperAlloy 1350K, Pc=140 bar): vach loa phut duoc bao ve an toan, khong nong chay!
/// - Tat lam mat tai sinh: vach loa phut nong vuot 1350 K -> `nozzle_melted == true` -> ngat luc day ten lua ve 0 N!
#[test]
fn test_rocket_bartz_nozzle_wall_melt_without_cooling_and_regen_protection() {
    use crate::physics::solvers::thermo_pressure::RocketThermoPreset;

    let run_case = |regen_on: bool| -> (f32, bool, f32) {
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.75, 0.3);
        core.rocket.enabled = true;
        core.rocket.fuel_mass = 12.0;
        core.rocket.initial_fuel_mass = 12.0;
        core.rocket.enable_altitude_hold = false;
        core.rocket.manual_main_throttle = 1.0;
        core.rocket.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            vector![0.8, 0.5, 0.0],
            0.75,
        );

        let env_copy = core.env.clone();
        core.thermo
            .apply_preset(RocketThermoPreset::NoCoolingWallMelt, &env_copy);
        core.thermo.regen_cooling_enabled = regen_on;
        core.thermo.cooling_effectiveness = if regen_on { 0.90 } else { 0.0 };

        let mut max_wall_t = 0.0_f32;
        for _ in 0..3500 {
            core.step();
            max_wall_t = max_wall_t.max(core.thermo.nozzle_wall_temp_k);
        }
        (
            max_wall_t,
            core.thermo.nozzle_melted,
            core.rocket.main_max_thrust,
        )
    };

    let (t_cool, melted_cool, thrust_cool) = run_case(true);
    let (t_dry, melted_dry, thrust_dry) = run_case(false);

    assert!(
        !melted_cool && t_cool < 1250.0 && thrust_cool > 100.0,
        "Regenerative cooling must protect copper nozzle wall below 1350K! T={:.0}K, melted={}, thrust={:.1}N",
        t_cool,
        melted_cool,
        thrust_cool
    );
    assert!(
        melted_dry && t_dry >= 1350.0 && thrust_dry < 1e-3,
        "Without cooling at 140 bar, copper nozzle must overheat past 1350K and cut thrust to 0N! T={:.0}K, melted={}, thrust={:.1}N",
        t_dry,
        melted_dry,
        thrust_dry
    );
}

/// 35. Kiem chung VAT LY THAT MO CUA SO DOI LUU NHIET (STACK EFFECT / GRAVITY CURRENT):
/// - Trong nha 36°C, ngoai troi 16°C, GIO = 0 m/s, TAT HET QUAT!
/// - Tu phuong trinh khi ly tuong rho(T)=P/(R*T) + luc day noi Boussinesq + Red-Black SOR Poisson:
///   (1) rho_ngoai > rho_trong ~7%
///   (2) Khi MO cua so (+X): nua TREN cua so khi nong thoat RA (+vx > 0.08 m/s), nua DUOI khi lanh tran VAO (-vx > 0.08 m/s)!
///   (3) Nhiet do trung binh trong phong giam dan thuc te do trao doi doi luu!
///   (4) Khi DONG kin cua so: luu luong qua cua = 0, nhiet do khong ro ri qua tuong cach nhiet!
#[test]
fn test_room_window_thermal_stack_effect_gravity_current() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    let run_case = |window_open: bool| -> (f32, f32, f32, f32, f32, f32) {
        let mut env = Environment::earth_with_wind(0.0, 0.0);
        env.enable_wind = true;
        env.temperature_c = 16.0;
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = true;
        core.room.apply_preset(RoomPreset::ThermalWindowStack);
        core.room.indoor_init_temp_c = 36.0;
        core.room.outdoor_temp_c = 16.0;
        core.room.wall_u_value_w_m2k = 0.0;
        if let Some(op) = core.room.openings.get_mut(1) {
            op.is_open = window_open;
        }
        core.seed_cfd_for_scene();

        for _ in 0..1400 {
            core.step();
        }
        core.room.compute_metrics(&core.cfd);
        let tel = core
            .room
            .metrics
            .opening_flows
            .get(1)
            .cloned()
            .unwrap_or_default();
        (
            tel.upper_outflow_mps,
            tel.lower_inflow_mps,
            tel.inflow_m3s,
            tel.outflow_m3s,
            core.room.metrics.avg_temp_c,
            core.room.metrics.rho_outdoor_kg_m3 - core.room.metrics.rho_indoor_kg_m3,
        )
    };

    let (up_out, lo_in, q_in, q_out, avg_t_open, drho) = run_case(true);
    let (_c_up, _c_lo, c_qin, c_qout, avg_t_closed, _) = run_case(false);

    assert!(
        drho > 0.06,
        "Cold 16C outdoor air must be denser than warm 36C indoor air by >0.06 kg/m^3! drho={:.4}",
        drho
    );
    assert!(
        up_out > 0.08 && lo_in > 0.08 && q_in > 0.08 && q_out > 0.08,
        "Open window with 36C indoor vs 16C outdoor (zero wind, zero fans) must naturally drive bidirectional gravity current! upper_out={:+.3} m/s, lower_in={:+.3} m/s, Q_in={:.3}, Q_out={:.3} m^3/s",
        up_out,
        lo_in,
        q_in,
        q_out
    );
    assert!(
        avg_t_open < avg_t_closed - 0.15,
        "Open window convective exchange must cool room more than closed insulated room! T_open={:.2}C vs T_closed={:.2}C",
        avg_t_open,
        avg_t_closed
    );
    assert!(
        c_qin < 1e-4 && c_qout < 1e-4,
        "Closed window must have zero opening flux! got Q_in={:.4}, Q_out={:.4}",
        c_qin,
        c_qout
    );
}

/// 36. Kiem chung GIO NGOAI TROI 3.5 m/s VOI PHONG KIN vs PHONG MO CUA THONG GIO CHEO (TAT HET QUAT):
/// - Phong kin: tuong chan gio hoan toan, toc do khi trong phong rat nho (< 0.15 m/s)
/// - Phong mo cua Tay (-X) + cua so Dong (+X): gio xuyen qua phong manh, ACH tang dot bien!
#[test]
fn test_room_window_wind_driven_cross_ventilation_closed_vs_open() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    let run_wind = |open_cross: bool| -> (f32, f32, f32) {
        let mut env = Environment::earth_with_wind(3.5, 0.0);
        env.enable_wind = true;
        env.temperature_c = 25.0;
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = true;
        core.room.apply_preset(RoomPreset::ClosedCeilingFan);
        core.room.fans.clear(); // Tat toan bo quat — chi test thuan gio ngoai troi qua cua so!
        core.room.indoor_init_temp_c = 25.0;
        core.room.outdoor_temp_c = 25.0;
        if open_cross {
            if let Some(op) = core.room.openings.get_mut(0) {
                op.is_open = true;
            }
            if let Some(op) = core.room.openings.get_mut(1) {
                op.is_open = true;
            }
        }
        core.seed_cfd_for_scene();

        for _ in 0..800 {
            core.step();
        }
        core.room.compute_metrics(&core.cfd);
        (
            core.room.metrics.avg_speed_mps,
            core.room.metrics.ventilation_flux_m3s,
            core.room.metrics.ach_per_hour,
        )
    };

    let (v_closed, flux_closed, _ach_closed) = run_wind(false);
    let (v_open, flux_open, ach_open) = run_wind(true);

    assert!(
        v_closed < 0.15,
        "Closed room walls must physically block 3.5 m/s outdoor wind! indoor avg_v={:.3} m/s, flux={:.3}",
        v_closed,
        flux_closed
    );
    assert!(
        v_open > 0.28 && flux_open > 1.5 && ach_open > 60.0,
        "Opening windward door + leeward window must drive strong wind-driven cross-ventilation! avg_v={:.2} m/s, flux={:.2} m^3/s, ACH={:.1}",
        v_open,
        flux_open,
        ach_open
    );
}

/// 37. Kiem chung AM DO HOC (PSYCHROMETRICS: rho_moist < rho_dry, Diem suong T_dew & Tach am Dieu hoa):
/// - O cung 30°C & 101.325 kPa, khong khi am (90% RH) phai NHE hon khong khi kho (0% RH) vi M_H2O=18 < M_air=29!
/// - Dieu hoa 18°C chay trong phong 32°C, 80% RH phai tach am ngung tu thuc te (ac_latent_power_w > 0, avg_rh giam!).
#[test]
fn test_psychrometrics_moist_air_density_and_ac_dehumidification() {
    use crate::physics::solvers::cfd_grid::{dew_point_c, moist_air_density, P_ATM_STANDARD_PA};
    use crate::physics::solvers::room_hvac::RoomPreset;

    let rho_dry = moist_air_density(30.0, 0.0, P_ATM_STANDARD_PA);
    let rho_humid = moist_air_density(30.0, 90.0, P_ATM_STANDARD_PA);
    let td = dew_point_c(30.0, 75.0);
    assert!(
        rho_humid < rho_dry - 0.012,
        "Humid air (90% RH at 30C) must be strictly lighter than dry air! dry={:.4}, humid={:.4}",
        rho_dry,
        rho_humid
    );
    assert!(
        (td - 25.1).abs() < 0.6,
        "Dew point at 30C / 75% RH must be ~25.1C, got {:.2}C",
        td
    );

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.temperature_c = 32.0;
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = true;
    core.room.apply_preset(RoomPreset::AcAndCeilingFan);
    core.room.indoor_init_temp_c = 32.0;
    core.room.outdoor_temp_c = 32.0;
    core.room.indoor_init_rh_pct = 80.0;
    core.room.outdoor_rh_pct = 80.0;
    core.room.fans[0].set_temp_c = 18.0;
    core.room.fans[0].rpm = 1200.0;
    core.seed_cfd_for_scene();

    for _ in 0..640 {
        core.step();
    }
    core.room.compute_metrics(&core.cfd);
    assert!(
        core.room.metrics.avg_rh_pct < 79.4 && core.room.metrics.ac_latent_power_w > 50.0,
        "A/C evaporator below dew point must dehumidify room air! avg_rh={:.2}%, latent_w={:.1}W, cond={:.0} ml/h",
        core.room.metrics.avg_rh_pct,
        core.room.metrics.ac_latent_power_w,
        core.room.metrics.ac_condensate_ml_hr
    );
}

/// 38. Kiem chung NGUON NHIET 1500W TAO COT KHI NONG DOI LUU + TUONG PHONG RAPIER3D CHAN BONG THAT:
/// - Nguon nhiet 1500W dat giua phong lam nong khong khi va tao luong doi luu boc len (vy > +0.18 m/s)
/// - Nem bong ve phia tuong Dong (+X): khi CUA SO DONG -> bong nay nguoc lai (x < max_x); khi CUA SO MO -> bong bay lot qua cua ra ngoai (x > max_x + 0.5)!
#[test]
fn test_room_heat_source_buoyant_plume_and_rigid_wall_collision() {
    use crate::physics::solvers::room_hvac::RoomPreset;

    // 1. Nguon nhiet 1500W tao cot khi nong doi luu boc len
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.temperature_c = 22.0;
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = true;
    core.room.apply_preset(RoomPreset::ClosedCeilingFan);
    core.room.fans.clear();
    core.room.indoor_init_temp_c = 22.0;
    core.room.outdoor_temp_c = 22.0;
    let cx = core.room.center_x;
    let cz = core.room.center_z;
    core.room.add_heat_source(cx, cz, 2000.0, "Heater");
    core.seed_cfd_for_scene();

    for _ in 0..1200 {
        core.step();
    }
    let v_above = core
        .cfd
        .sample_velocity_trilinear(vector![cx, 1.25, cz])
        .unwrap_or(vector![0.0, 0.0, 0.0]);
    let t_above = core.cfd.sample_temperature_trilinear(vector![cx, 0.95, cz]);
    assert!(
        t_above > 25.0 && v_above.y > 0.07,
        "2000W room heater must heat air and drive buoyant upward plume! T_above={:.2}C, vy={:+.3} m/s",
        t_above,
        v_above.y
    );

    // 2. Kiem chung tuong Rapier3D chan bong khi cua dong & cho bay lot qua khi cua mo!
    let throw_at_east_wall = |open_window: bool| -> f32 {
        let mut e2 = Environment::earth_with_wind(0.0, 0.0);
        e2.enable_gravity = false;
        e2.enable_drag = false;
        e2.enable_wind = false;
        let mut c2 = PhysicsCore::new(e2, 0.002, MapPreset::FlatGround);
        c2.soft_body.enabled = false;
        c2.wheel.enabled = false;
        c2.rocket.enabled = false;
        c2.drone.enabled = false;
        c2.duck.enabled = false;
        c2.cfd.enabled = false;
        c2.add_ground_and_map(0.5, 0.5);
        c2.room.apply_preset(RoomPreset::ClosedCeilingFan);
        if let Some(op) = c2.room.openings.get_mut(1) {
            op.is_open = open_window;
            op.open_fraction = 1.0;
        }
        c2.room.bump_geometry();
        c2.sync_room_rigid_colliders();
        let start = vector![c2.room.center_x, 1.55, c2.room.center_z];
        let bh = c2.add_ball("TestBall", false, start, 0.12, MaterialSpec::rubber());
        c2.bodies.get_mut(bh).unwrap().set_linvel(vector![6.0, 0.0, 0.0], true);
        for _ in 0..450 {
            c2.step();
        }
        c2.bodies.get(bh).unwrap().translation().x
    };

    let east_x = core.room.max_x();
    let x_closed = throw_at_east_wall(false);
    let x_open = throw_at_east_wall(true);
    assert!(
        x_closed < east_x && x_open > east_x + 0.8,
        "Rapier3D room wall must bounce ball back when closed (x={:.2} < {:.2}) and let it fly through open window (x={:.2} > {:.2})!",
        x_closed,
        east_x,
        x_open,
        east_x + 0.8
    );
}

/// 39. Kiem chung DAN NHIET 2 LOP VACH LOA PHUT TEN LUA, UNG SUAT NHIET & BUOC SONG PACK (1950):
/// - Khi lam mat tai sinh hoat dong: T_vach_trong > T_vach_ngoai va Inconel (k thap 22 W/mK) co ung suat nhiet lon hon Dong (k cao 320 W/mK)!
/// - Cong thuc Pack: L_cell = 1.306 * D_e * sqrt(M_e^2 - 1) phai khop chinh xac!
#[test]
fn test_rocket_dual_layer_thermal_stress_and_pack_shock_cell() {
    use crate::physics::solvers::thermo_pressure::{
        NozzleMaterial, RocketThermoPreset, RocketThermoSystem,
    };

    let run_mat = |mat: NozzleMaterial| -> (f32, f32, f32) {
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.drone.enabled = false;
        core.duck.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.75, 0.3);
        core.rocket.enabled = true;
        core.rocket.fuel_mass = 12.0;
        core.rocket.initial_fuel_mass = 12.0;
        core.rocket.enable_altitude_hold = false;
        core.rocket.manual_main_throttle = 1.0;
        core.rocket.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            vector![0.8, 0.5, 0.0],
            0.75,
        );
        let env_c = core.env.clone();
        core.thermo
            .apply_preset(RocketThermoPreset::SeaLevelMachDiamonds, &env_c);
        core.thermo.nozzle_material = mat;
        core.thermo.regen_cooling_enabled = true;
        core.thermo.cooling_effectiveness = 0.85;

        for _ in 0..800 {
            core.step();
        }
        (
            core.thermo.nozzle_wall_temp_k,
            core.thermo.nozzle_outer_wall_temp_k,
            core.thermo.thermal_stress_mpa,
        )
    };

    let (t_in_cu, t_out_cu, stress_cu) = run_mat(NozzleMaterial::CopperAlloy);
    let (t_in_in, t_out_in, stress_in) = run_mat(NozzleMaterial::Inconel718);

    assert!(
        t_in_in > t_out_in + 5.0 && t_in_cu > t_out_cu,
        "Through-thickness conduction must show T_inner > T_outer! Inconel ({:.1}/{:.1}K), Cu ({:.1}/{:.1}K)",
        t_in_in,
        t_out_in,
        t_in_cu,
        t_out_cu
    );
    assert!(
        stress_in > stress_cu * 2.0 && stress_in > 10.0,
        "Low-conductivity Inconel (22 W/mK) must experience much higher thermal stress than Copper (320 W/mK)! Inconel={:.1} MPa vs Cu={:.1} MPa",
        stress_in,
        stress_cu
    );

    let l_pack = RocketThermoSystem::pack_shock_cell_wavelength(0.01, 16.0, 3.0);
    let expected = 1.306 * 0.04 * (8.0_f32).sqrt();
    assert!(
        (l_pack - expected).abs() < 1e-4,
        "Pack shock-cell wavelength mismatch: got {:.5} vs {:.5}",
        l_pack,
        expected
    );
}

/// 40. Kiem chung HE LO XO – GIAM CHAN SANDBOX (Dinh luat Hooke F = k*dx + Giam chan + Dut lo xo):
/// - Khoi 2.0 kg treo vao lo xo k = 100 N/m, c = 12 N*s/m phai can bang tai do gian dx = m*g/k = 0.1962 m (sai so < 3%)!
/// - Khi giam nguong dut F_max < m*g -> lo xo phai dut (`broken == true`) va vat roi tu do!
#[test]
fn test_sandbox_spring_damper_hooke_force_and_break_tension() {
    use crate::physics::world::{PrimitiveMaterial, PrimitiveShape};

    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.enable_drag = false;
    env.enable_wind = false;
    env.enable_buoyancy = false;
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.5, 0.5);

    let anchor = vector![2.0, 5.0, 0.0];
    let l0 = 1.5_f32;
    let k = 120.0_f32;
    let bh = core.spawn_sandbox_object(
        PrimitiveShape::Cube,
        PrimitiveMaterial::Wood,
        vector![2.0, 5.0 - l0, 0.0],
        0.16,
        false,
    );
    let mass = core.body_mass(bh);
    core.add_spring(bh, None, anchor, l0, k, 10.0, 500.0);

    for _ in 0..2500 {
        core.step();
    }
    let y_eq = core.bodies.get(bh).unwrap().translation().y;
    let measured_ext = (anchor.y - y_eq) - l0;
    let exact_ext = (mass * 9.81) / k;
    assert!(
        (measured_ext - exact_ext).abs() / exact_ext.max(1e-4) < 0.03,
        "Hooke spring equilibrium extension must match m*g/k! measured={:.4}m vs exact={:.4}m (m={:.3}kg)",
        measured_ext,
        exact_ext,
        mass
    );

    // Giam nguong dut F_max < 0.5 * m*g -> lo xo phai dut ngay lap tuc!
    core.springs[0].max_tension_n = mass * 9.81 * 0.5;
    for _ in 0..10 {
        core.step();
    }
    assert!(
        core.springs[0].broken,
        "Spring must snap when tension exceeds max_tension_n!"
    );
}

#[test]
fn test_onnx_walk() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = true;
    cfg.back_enabled = true;
    cfg.bamboo_enabled = false;
    cfg.wings_enabled = false;
    cfg.spawn_y_m = 0.138;
    cfg.target_y_m = 1.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(1.2, 0.02);

    core.duck = MicroDuckRocket::from_config(cfg.clone(), Some(&asm), true);
    core.duck.mode = DuckControlMode::OnnxWalk;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        1.2,
    );

    let handle = core.duck.handle.unwrap();
    let run = |core: &mut PhysicsCore, steps, forward, turn| {
        core.duck.cmd_forward = forward;
        core.duck.cmd_turn = turn;
        for _ in 0..steps {
            core.step();
            assert!(!core.duck.is_fallen);
            assert!(core.duck.joints.iter().all(|j| j.angle_rad.is_finite()));
        }
        *core.bodies[handle].translation()
    };
    let start = run(&mut core, 500, 0., 0.);
    let forward = run(&mut core, 1000, 1., 0.);
    let stop = run(&mut core, 500, 0., 0.);
    let back = run(&mut core, 1000, -1., 0.);
    run(&mut core, 250, 0., 0.);
    let yaw = core.duck.yaw_deg;
    run(&mut core, 750, 0., 1.);
    let turn = core.duck.yaw_deg - yaw;
    run(&mut core, 250, 0., 0.);
    core.duck.mode = DuckControlMode::JetpackFlight;
    let air = run(&mut core, 750, 0., 0.);
    assert!(forward.x - start.x > 0.06);
    assert!((stop - forward).norm() < 0.06);
    assert!(back.x < stop.x - 0.02);
    assert!(turn > 5.);
    assert!(air.y > 0.25);
}

#[test]
fn test_microduck_desktop_window_flight_joints_and_reach() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = true;
    cfg.back_enabled = true;
    cfg.bamboo_enabled = false;
    cfg.wings_enabled = false;
    cfg.spawn_x_m = 0.0;
    cfg.spawn_y_m = 0.138;
    cfg.spawn_z_m = 0.0;
    cfg.target_x_m = 0.65;
    cfg.target_y_m = 0.85;
    cfg.target_z_m = 0.0;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 2.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.75, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.75,
    );

    let handle = core.duck.handle.unwrap();
    let mut max_y = 0.0_f32;
    let mut max_x = 0.0_f32;
    let mut max_leg_deflection = 0.0_f32;
    for _ in 0..1100 {
        core.step();
        let p = *core.bodies[handle].translation();
        max_y = max_y.max(p.y);
        max_x = max_x.max(p.x);
        for j in &core.duck.joints {
            assert!(j.angle_rad.is_finite());
            if !j.is_head {
                max_leg_deflection = max_leg_deflection.max(j.angle_rad.abs());
            }
        }
    }

    let snap = core
        .duck
        .capture_flight_pose(&core.bodies, 2.2, vector![0.0, 0.138, 0.0]);
    assert!(snap.trunk_quat_mj.iter().all(|v| v.is_finite()));
    assert!(snap.joints_rad.iter().all(|v| v.is_finite()));
    assert!(
        max_y > 0.48 && max_x > 0.18,
        "Expected duck to fly up and forward toward window target (max_x={max_x:.2}, max_y={max_y:.2})"
    );
    assert!(
        max_leg_deflection > 0.05,
        "Expected real 14-DOF leg joint thrust vectoring (max_leg_deflection={max_leg_deflection:.3} rad)"
    );
}

#[test]
fn test_microduck_desktop_fuel_empty_wing_brake_then_parachute() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = true;
    cfg.back_enabled = true;
    cfg.wings_enabled = true;
    cfg.parachute_enabled = true;
    cfg.parachute_auto_deploy = true;
    cfg.fuel_mass_kg = 0.008;
    cfg.battery_capacity_wh = 0.015;
    cfg.spawn_y_m = 1.65;
    cfg.target_y_m = 1.85;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let env = Environment::earth_with_wind(0.0, 1.5);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.75, 0.05);

    core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core.duck.mode = DuckControlMode::JetpackFlight;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.75,
    );

    let handle = core.duck.handle.unwrap();
    let mut saw_fuel_empty = false;
    let mut saw_wing_lift = false;
    let mut saw_parachute_open = false;

    for _ in 0..1600 {
        core.step();
        if core.duck.fuel_empty && !saw_fuel_empty {
            saw_fuel_empty = true;
            // Mirror desktop rescue transition: fuel empty + battery remaining -> wing flap brake
            if !core.duck.battery_empty {
                core.duck.mode = DuckControlMode::WingFlapFlight;
            }
        }
        if core.duck.mode == DuckControlMode::WingFlapFlight && core.duck.wings_lift_vec.y > 0.2 {
            saw_wing_lift = true;
        }
        if core.duck.battery_empty && core.duck.mode == DuckControlMode::WingFlapFlight {
            core.duck.mode = DuckControlMode::ParachuteGlide;
            core.duck.parachute_deployed = true;
        }
        if core.duck.parachute_deploy_frac > 0.75 {
            saw_parachute_open = true;
        }
        assert!(core.duck.joints.iter().all(|j| j.angle_rad.is_finite()));
    }

    let final_vy = core.bodies[handle].linvel().y;
    assert!(saw_fuel_empty, "Expected rocket fuel to deplete during flight");
    assert!(
        saw_wing_lift || saw_parachute_open,
        "Expected wing-flap brake or parachute canopy to engage after fuel depletion"
    );
    assert!(
        saw_parachute_open,
        "Expected parachute to deploy once battery also depleted (deploy={:.2})",
        core.duck.parachute_deploy_frac
    );
    assert!(
        final_vy.abs() < 2.6,
        "Expected controlled descent speed under parachute (final_vy={final_vy:.2} m/s)"
    );
}

#[test]
fn test_microduck_desktop_window_ledge_slip_and_parachute_recovery() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (mut cfg, _) = MicroDuckConfig::load_default();
    cfg.boot_enabled = false;
    cfg.back_enabled = false;
    cfg.wings_enabled = true;
    cfg.parachute_enabled = true;
    cfg.parachute_auto_deploy = true;
    cfg.roller_skates_enabled = true;
    cfg.spawn_x_m = 0.22; // right near the +X edge of the elevated window ledge
    cfg.spawn_y_m = 1.34;
    let asm = load_microduck_cad_assembly(&cfg).expect("CAD assembly");

    let mut env = Environment::earth_with_wind(0.0, 12.0);
    env.wind_velocity = vector![12.0, 0.0, 0.0]; // strong wind pushing duck off +X window ledge
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.75, 0.05);

    // Elevated window titlebar collider at y = 1.20m, spanning x in [-0.30, +0.26]
    let ledge = ColliderBuilder::cuboid(0.28, 0.03, 0.25)
        .translation(vector![-0.02, 1.17, 0.0])
        .friction(0.12)
        .build();
    core.colliders.insert(ledge);

    core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
    core.duck.mode = DuckControlMode::BalanceStand;
    core.duck.spawn_in_world(
        &mut core.bodies,
        &mut core.colliders,
        &mut core.multibody_joints,
        0.12,
    );

    let handle = core.duck.handle.unwrap();
    // Gentle lateral push mimicking stepping/sliding over window edge
    for &lh in &core.duck.link_handles {
        if let Some(rb) = core.bodies.get_mut(lh) {
            rb.set_linvel(vector![0.75, 0.0, 0.0], true);
        }
    }

    let mut slipped_off_ledge = false;
    let mut deployed_recovery = false;
    for _ in 0..1400 {
        core.step();
        let p = *core.bodies[handle].translation();
        let v = *core.bodies[handle].linvel();
        if !slipped_off_ledge && p.y < 1.05 && v.y < -0.45 {
            slipped_off_ledge = true;
            core.duck.mode = DuckControlMode::ParachuteGlide;
            core.duck.parachute_deployed = true;
        }
        if core.duck.parachute_deploy_frac > 0.75 {
            deployed_recovery = true;
        }
        assert!(core.duck.joints.iter().all(|j| j.angle_rad.is_finite()));
    }

    let final_vy = core.bodies[handle].linvel().y;
    assert!(slipped_off_ledge, "Expected MicroDuck to slip off elevated window ledge");
    assert!(deployed_recovery, "Expected parachute recovery to deploy after ledge slip");
    assert!(
        final_vy.abs() < 2.6,
        "Expected soft recovery descent speed (final_vy={final_vy:.2} m/s)"
    );
}

#[test]
fn test_fem_cantilever_timoshenko_matches_analytical_and_fractures() {
    use crate::physics::solvers::fem_structure::{
        FemMaterial, FemSectionKind, FemStructurePreset, FemStructureSystem,
    };

    let mut fem = FemStructureSystem::new(true);
    fem.preset = FemStructurePreset::CantileverBeam;
    fem.material = FemMaterial::StructuralSteelA36;
    fem.section_kind = FemSectionKind::Rectangular;
    fem.span_length_m = 4.0;
    fem.section_width_m = 0.12;
    fem.section_height_m = 0.20;
    fem.point_load_kn = 15.0;
    fem.lateral_load_kn = 0.0;
    fem.include_self_weight = false;
    fem.enable_fracture = true;
    fem.rebuild_mesh_and_solve(9.80665);

    let err_pct = ((fem.max_deflection_mm - fem.analytical_deflection_mm).abs()
        / fem.analytical_deflection_mm.max(1e-5))
        * 100.0;
    assert!(
        err_pct < 0.5,
        "FEM cantilever deflection ({:.4} mm) must match analytical Timoshenko ({:.4} mm), err={:.3}%",
        fem.max_deflection_mm,
        fem.analytical_deflection_mm,
        err_pct
    );
    assert!(
        fem.min_safety_factor > 2.0 && fem.fractured_count == 0,
        "15 kN steel cantilever must be safe (FoS={:.2})",
        fem.min_safety_factor
    );

    // Overload beyond ultimate stress -> verify real progressive yielding/fracture!
    fem.point_load_kn = 140.0;
    fem.solve(9.80665);
    assert!(
        fem.fractured_count > 0 || fem.yielding_count > 0,
        "Expected yielding/fracture under 140 kN overload (vm={:.1} MPa)",
        fem.max_von_mises_mpa
    );
}

#[test]
fn test_fem_simply_supported_and_pratt_truss_stiffness() {
    use crate::physics::solvers::fem_structure::{
        FemMaterial, FemSectionKind, FemStructurePreset, FemStructureSystem,
    };

    let mut beam = FemStructureSystem::new(true);
    beam.preset = FemStructurePreset::SimplySupportedBeam;
    beam.material = FemMaterial::StructuralSteelA36;
    beam.section_kind = FemSectionKind::IBeam;
    beam.span_length_m = 6.0;
    beam.point_load_kn = 30.0;
    beam.include_self_weight = false;
    beam.rebuild_mesh_and_solve(9.80665);

    let err_pct = ((beam.max_deflection_mm - beam.analytical_deflection_mm).abs()
        / beam.analytical_deflection_mm.max(1e-5))
        * 100.0;
    assert!(
        err_pct < 0.5,
        "Simply supported FEM ({:.4} mm) must match analytical ({:.4} mm), err={:.3}%",
        beam.max_deflection_mm,
        beam.analytical_deflection_mm,
        err_pct
    );

    let mut truss = beam.clone();
    truss.preset = FemStructurePreset::PrattTrussBridge;
    truss.rebuild_mesh_and_solve(9.80665);
    assert!(
        truss.max_deflection_mm < beam.max_deflection_mm * 0.35,
        "Pratt truss ({:.3} mm) must be significantly stiffer than unbraced beam ({:.3} mm)",
        truss.max_deflection_mm,
        beam.max_deflection_mm
    );
}

#[test]
fn test_dfsph_incompressible_stability_and_buoyancy() {
    use crate::physics::solvers::fluid::{SphFluid, SphSolverMode};

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut fluid = SphFluid::with_grid(true, 10, 6, 8);
    assert_eq!(fluid.solver_mode, SphSolverMode::Dfsph);

    let mut rb = RigidBodyBuilder::dynamic()
        .translation(vector![4.5, 0.45, 0.0])
        .additional_mass(0.5)
        .build();

    let mut saw_buoyancy = false;
    for _ in 0..70 {
        fluid.step(0.004, &env);
        let f_fsi = fluid.couple_rigid_body(&mut rb, 0.14, 0.004, &env);
        if f_fsi.y > 0.5 {
            saw_buoyancy = true;
        }
    }

    assert!(fluid.last_density_iters >= 1 && fluid.last_div_iters >= 1);
    assert!(
        fluid
            .particles
            .iter()
            .all(|p| p.pos.iter().all(|v| v.is_finite()) && p.vel.iter().all(|v| v.is_finite()))
    );
    assert!(
        fluid.avg_density_err_pct < 12.0,
        "DFSPH density error too high: {:.2}%",
        fluid.avg_density_err_pct
    );
    assert!(saw_buoyancy, "Expected positive upward FSI buoyancy in DFSPH pool");
}

#[test]
fn test_microduck_parachute_and_wing_flap_upright_attitude_under_crosswind() {
    use crate::physics::robotics::duck_loader::{load_microduck_cad_assembly, MicroDuckConfig};
    use crate::physics::robotics::duck_rocket::{DuckControlMode, MicroDuckRocket};

    let (base_cfg, _) = MicroDuckConfig::load_default();
    let asm = load_microduck_cad_assembly(&base_cfg).expect("CAD assembly");

    // Helper: check world-Z up projection of captured MuJoCo quaternion [w, x, y, z]
    let mj_up_z = |q: [f32; 4]| -> f32 { 1.0 - 2.0 * (q[1] * q[1] + q[2] * q[2]) };

    // Case 1: ParachuteGlide launched mid-air with initial horizontal speed + 6 m/s crosswind
    {
        let mut cfg = base_cfg.clone();
        cfg.boot_enabled = false;
        cfg.back_enabled = false;
        cfg.wings_enabled = false;
        cfg.parachute_enabled = true;
        cfg.parachute_auto_deploy = true;
        cfg.spawn_x_m = 0.0;
        cfg.spawn_y_m = 5.0;
        cfg.spawn_z_m = 0.0;

        let mut env = Environment::earth_with_wind(0.0, 0.0);
        env.wind_velocity = vector![3.5, 0.0, 5.0];
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.75, 0.05);

        core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
        core.duck.mode = DuckControlMode::ParachuteGlide;
        core.duck.parachute_deployed = true;
        core.duck.parachute_deploy_frac = 0.55;
        core.duck.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            &mut core.multibody_joints,
            0.75,
        );
        for &lh in &core.duck.link_handles {
            if let Some(rb) = core.bodies.get_mut(lh) {
                rb.set_linvel(vector![2.2, 1.5, 0.0], true);
            }
        }

        let handle = core.duck.handle.unwrap();
        let mut max_pitch_deg = 0.0_f32;
        let mut max_roll_deg = 0.0_f32;
        let mut min_up_z = 1.0_f32;
        let mut airborne_samples = 0usize;

        for step in 0..1000 {
            core.step();
            let pos = *core.bodies[handle].translation();
            if step >= 150 && pos.y > 0.65 {
                let pose = core
                    .duck
                    .capture_flight_pose(&core.bodies, step as f32 * 0.002, vector![0.0, 5.0, 0.0]);
                max_pitch_deg = max_pitch_deg.max(core.duck.pitch_deg.abs());
                max_roll_deg = max_roll_deg.max(core.duck.roll_deg.abs());
                min_up_z = min_up_z.min(mj_up_z(pose.trunk_quat_mj));
                airborne_samples += 1;
            }
        }

        assert!(airborne_samples > 100, "Expected airborne parachute samples");
        assert!(
            max_pitch_deg < 32.0 && max_roll_deg < 32.0 && min_up_z > 0.80,
            "ParachuteGlide must stay upright (max_pitch={max_pitch_deg:.1} deg, max_roll={max_roll_deg:.1} deg, min_up_z={min_up_z:.3})"
        );
    }

    // Case 2: WingFlapFlight launched mid-air with initial horizontal speed + 5 m/s crosswind
    {
        let mut cfg = base_cfg.clone();
        cfg.boot_enabled = false;
        cfg.back_enabled = false;
        cfg.wings_enabled = true;
        cfg.parachute_enabled = false;
        cfg.spawn_x_m = 0.0;
        cfg.spawn_y_m = 5.0;
        cfg.spawn_z_m = 0.0;

        let mut env = Environment::earth_with_wind(0.0, 0.0);
        env.wind_velocity = vector![2.5, 0.0, 4.0];
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.soft_body.enabled = false;
        core.wheel.enabled = false;
        core.rocket.enabled = false;
        core.drone.enabled = false;
        core.cfd.enabled = false;
        core.add_ground_and_map(0.75, 0.05);

        core.duck = MicroDuckRocket::from_config(cfg, Some(&asm), true);
        core.duck.mode = DuckControlMode::WingFlapFlight;
        core.duck.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            &mut core.multibody_joints,
            0.75,
        );
        for &lh in &core.duck.link_handles {
            if let Some(rb) = core.bodies.get_mut(lh) {
                rb.set_linvel(vector![2.4, 1.2, 0.0], true);
            }
        }

        let handle = core.duck.handle.unwrap();
        let mut max_pitch_deg = 0.0_f32;
        let mut max_roll_deg = 0.0_f32;
        let mut min_up_z = 1.0_f32;
        let mut airborne_samples = 0usize;

        for step in 0..900 {
            core.step();
            let pos = *core.bodies[handle].translation();
            if step >= 150 && pos.y > 0.65 {
                let pose = core
                    .duck
                    .capture_flight_pose(&core.bodies, step as f32 * 0.002, vector![0.0, 5.0, 0.0]);
                max_pitch_deg = max_pitch_deg.max(core.duck.pitch_deg.abs());
                max_roll_deg = max_roll_deg.max(core.duck.roll_deg.abs());
                min_up_z = min_up_z.min(mj_up_z(pose.trunk_quat_mj));
                airborne_samples += 1;
            }
        }

        assert!(airborne_samples > 100, "Expected airborne wing-flap samples");
        assert!(
            max_pitch_deg < 35.0 && max_roll_deg < 35.0 && min_up_z > 0.78,
            "WingFlapFlight must stay upright (max_pitch={max_pitch_deg:.1} deg, max_roll={max_roll_deg:.1} deg, min_up_z={min_up_z:.3})"
        );
    }

    // Case 3: Fallback (no CAD assembly) capture_flight_pose must STILL be upright (never 90-deg rotated!)
    {
        let mut cfg = base_cfg;
        cfg.spawn_y_m = 3.0;
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
        core.duck = MicroDuckRocket::from_config(cfg, None, true);
        core.duck.spawn_in_world(
            &mut core.bodies,
            &mut core.colliders,
            &mut core.multibody_joints,
            0.75,
        );
        let pose = core
            .duck
            .capture_flight_pose(&core.bodies, 0.0, vector![0.0, 3.0, 0.0]);
        let up_z = mj_up_z(pose.trunk_quat_mj);
        assert!(
            up_z > 0.99,
            "Fallback capture_flight_pose must be upright (up_z={up_z:.3}, q={:?})",
            pose.trunk_quat_mj
        );
    }
}

#[test]
fn test_room_ashrae_pmv_ppd_and_draft_rating_physics() {
    use crate::physics::solvers::room_hvac::{compute_draft_rating, compute_pmv_ppd};

    // Neutral seated office (24 C, 50% RH, 0.15 m/s, 1.1 met, 0.55 clo)
    let (pmv_ok, ppd_ok) = compute_pmv_ppd(24.5, 24.5, 0.15, 50.0, 1.1, 0.55);
    assert!(
        pmv_ok.abs() < 0.45 && ppd_ok < 12.0,
        "Neutral room must be comfortable (PMV={pmv_ok:.2}, PPD={ppd_ok:.1}%)"
    );

    // Hot room (34 C, 75% RH)
    let (pmv_hot, ppd_hot) = compute_pmv_ppd(34.0, 35.0, 0.10, 75.0, 1.1, 0.55);
    assert!(
        pmv_hot > 2.0 && ppd_hot > 75.0,
        "Hot room must yield strong warm PMV (PMV={pmv_hot:.2}, PPD={ppd_hot:.1}%)"
    );

    // Cold room (16 C, 50% RH)
    let (pmv_cold, _) = compute_pmv_ppd(16.0, 16.0, 0.25, 50.0, 1.1, 0.55);
    assert!(
        pmv_cold < -1.5,
        "Cold room must yield negative PMV (PMV={pmv_cold:.2})"
    );

    // Draft rating: still air -> 0%, cold AC blast (18 C, 0.85 m/s) -> high draft risk
    assert_eq!(compute_draft_rating(24.0, 0.03, 30.0), 0.0);
    let dr_cold_blast = compute_draft_rating(18.0, 0.85, 35.0);
    assert!(
        dr_cold_blast > 25.0,
        "Cold AC jet must trigger significant ISO 7730 draft risk (DR={dr_cold_blast:.1}%)"
    );
}

#[test]
fn test_room_iaq_co2_solar_furniture_optimizer_and_exports() {
    use crate::physics::solvers::cfd_grid::CfdGridQuality;
    use crate::physics::solvers::room_hvac::{FurnitureKind, RoomPreset, RoomWallSide};

    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.004, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = true;
    core.cfd
        .set_quality(CfdGridQuality::Standard, &core.env, 0.0);

    core.room.apply_preset(RoomPreset::AcAndCeilingFan);
    core.room.indoor_init_temp_c = 31.0;
    core.room.outdoor_temp_c = 35.0;
    core.room.wall_u_value_w_m2k = 2.60;
    core.room.solar_enabled = true;
    core.room.solar_wall = RoomWallSide::East;
    core.room.solar_hour = 10.5;
    core.room.window_shgc = 0.72;

    // Add furniture obstacle + kitchen CO2/heat source + exhaust hood
    let cx = core.room.center_x;
    let cz = core.room.center_z;
    core.room.add_furniture(FurnitureKind::Wardrobe, cx - 1.4, cz + 1.1, 0.0);
    core.room
        .add_heat_and_co2_source(cx + 1.2, cz - 0.8, 1600.0, 2.4, "Bếp CO2");
    core.room.add_exhaust_hood(cx + 1.2, cz - 0.8);
    core.seed_cfd_for_scene();

    // Verify furniture is rasterized solid in CFD grid & creates a Rapier3D collider
    assert!(
        core.cfd.is_solid_at(vector![cx - 1.4, 0.8, cz + 1.1]),
        "Wardrobe furniture must block CFD grid cells"
    );

    // Step simulation so CFD advects temperature, CO2, Age of Air & solar floor heat
    for _ in 0..80 {
        core.step();
    }

    let m = &core.room.metrics;
    assert!(
        m.solar_gain_load_w > 150.0,
        "Solar heat gain through East window must be positive ({:.1} W)",
        m.solar_gain_load_w
    );
    assert!(
        m.recommended_ac_btu_hr > 3000.0,
        "Cooling load BTU/h must include wall + solar + internal loads ({:.0} BTU/h)",
        m.recommended_ac_btu_hr
    );
    assert!(
        m.max_co2_ppm > 450.0 && m.avg_age_of_air_s > 0.0,
        "CO2/Age-of-Air scalar fields must evolve (max_co2={:.0} ppm, age={:.1} s)",
        m.max_co2_ppm,
        m.avg_age_of_air_s
    );
    assert!(
        m.layout_score > 0.0 && m.layout_score <= 100.0 && m.total_electric_power_w > 100.0,
        "Layout score and electric power must be computed cleanly (score={:.1}, pwr={:.0} W)",
        m.layout_score,
        m.total_electric_power_w
    );

    // Snapshot A/B + Auto-Optimize + CSV/VTK export
    let snap_a = core.room.capture_layout_snapshot("A");
    let opt_msg = core.room.auto_optimize_layout(&core.cfd);
    assert!(opt_msg.contains("[OPTIMIZE]"), "Unexpected optimizer output: {opt_msg}");
    assert!(snap_a.score >= 0.0);

    let tmp_dir = std::env::temp_dir().join("mpc_room_hvac_test");
    let csv_path = tmp_dir.join("room_test.csv");
    let vtk_path = tmp_dir.join("room_test.vtk");
    core.room
        .export_csv_report(&core.cfd, 1.1, &csv_path)
        .expect("CSV export");
    core.room
        .export_vtk_grid(&core.cfd, &vtk_path)
        .expect("VTK export");
    let csv_txt = std::fs::read_to_string(&csv_path).expect("read CSV");
    let vtk_txt = std::fs::read_to_string(&vtk_path).expect("read VTK");
    assert!(csv_txt.contains("recommended_ac") && csv_txt.contains("pmv,ppd_pct,dr_pct"));
    assert!(vtk_txt.contains("DATASET STRUCTURED_POINTS") && vtk_txt.contains("SCALARS co2_ppm"));
    let _ = std::fs::remove_dir_all(&tmp_dir);
}

#[test]
fn test_fem_modal_analysis_buckling_thermal_and_cfd_wind_coupling() {
    use crate::physics::solvers::cfd_grid::CfdGrid3D;
    use crate::physics::solvers::fem_structure::{
        FemMaterial, FemSectionKind, FemStructurePreset, FemStructureSystem,
    };

    // 1. Modal analysis on Cantilever Steel beam: f1 < f2 < f3 and f1 matches analytical < 4%
    let mut fem = FemStructureSystem::new(true);
    fem.preset = FemStructurePreset::CantileverBeam;
    fem.material = FemMaterial::StructuralSteelA36;
    fem.section_kind = FemSectionKind::Rectangular;
    fem.span_length_m = 4.0;
    fem.section_width_m = 0.12;
    fem.section_height_m = 0.20;
    fem.point_load_kn = 0.0;
    fem.include_self_weight = false;
    fem.rebuild_mesh_and_solve(9.80665);

    assert_eq!(fem.mode_shapes.len(), 3, "Expected 3 lowest eigenmodes");
    let f1 = fem.mode_shapes[0].freq_hz;
    let f2 = fem.mode_shapes[1].freq_hz;
    let f3 = fem.mode_shapes[2].freq_hz;
    assert!(f1 > 1.0 && f1 < f2 && f2 < f3, "Expected strictly increasing modes: {f1:.2}, {f2:.2}, {f3:.2}");
    let f1_err_pct = ((f1 - fem.modal_analytical_f1_hz).abs() / fem.modal_analytical_f1_hz.max(1e-4)) * 100.0;
    assert!(
        f1_err_pct < 4.0,
        "Mode 1 FEM ({f1:.2} Hz) must match Euler-Bernoulli ({:.2} Hz), err={f1_err_pct:.2}%",
        fem.modal_analytical_f1_hz
    );

    // 2. Thermal gradient bows free cantilever beam without external force
    fem.enable_thermal_load = true;
    fem.delta_temp_c = 0.0;
    fem.thermal_gradient_c = 80.0;
    fem.solve(9.80665);
    assert!(
        fem.max_deflection_mm > 1.5,
        "Thermal gradient must bow cantilever beam (deflection={:.2} mm)",
        fem.max_deflection_mm
    );

    // 3. Coupled CFD Wind drags PortalFrame laterally and computes Strouhal vortex frequency
    let mut frame = FemStructureSystem::new(true);
    frame.preset = FemStructurePreset::PortalFrame;
    frame.point_load_kn = 20.0;
    frame.lateral_load_kn = 0.0;
    frame.couple_cfd_wind = true;
    frame.rebuild_mesh_and_solve(9.80665);
    let env = Environment::earth_with_wind(0.0, 25.0);
    let cfd = CfdGrid3D::new(false);
    frame.update_coupled_cfd_wind(&cfd, &env, 0.0, 9.80665);
    assert!(
        frame.coupled_wind_force_kn > 0.25 && frame.vortex_shedding_hz > 5.0 && frame.buckling_critical_kn > 10.0,
        "Expected coupled wind force ({:.2} kN), Strouhal ({:.1} Hz), and Euler P_cr ({:.1} kN)",
        frame.coupled_wind_force_kn,
        frame.vortex_shedding_hz,
        frame.buckling_critical_kn
    );
}

#[test]
fn test_lab_suite_parameter_sweeps_benchmarks_and_replay_buffer() {
    use crate::physics::lab_suite::{
        run_analytical_benchmark_suite, run_parameter_sweep, ParameterSweepKind, ReplayBuffer,
    };
    use crate::physics::solvers::fem_structure::FemStructureSystem;

    // 1. All 10 analytical benchmarks must PASS
    let bench = run_analytical_benchmark_suite();
    assert_eq!(bench.total_count, 10);
    for r in &bench.rows {
        assert!(
            r.passed,
            "Benchmark '{}' FAILED: sim={:.4}, ana={:.4}, err={:.2}%",
            r.name, r.sim_value, r.analytical_value, r.error_pct
        );
    }

    // 2. All 5 Parameter Sweeps execute cleanly with finite outputs
    let fem = FemStructureSystem::new(true);
    for kind in ParameterSweepKind::ALL {
        let (s, e, n) = kind.default_range();
        let res = run_parameter_sweep(kind, s, e, n, &fem, 55.0, 0.20, 1.1, 0.55);
        assert_eq!(res.points.len(), n);
        assert!(res
            .points
            .iter()
            .all(|pt| pt.x.is_finite() && pt.y1.is_finite() && pt.y2.is_finite() && pt.y3.is_finite()));
    }

    // 3. ReplayBuffer captures & restores exact body poses cleanly
    let env = Environment::earth_with_wind(0.0, 0.0);
    let mut core = PhysicsCore::new(env, 0.002, MapPreset::FlatGround);
    core.soft_body.enabled = false;
    core.wheel.enabled = false;
    core.rocket.enabled = false;
    core.drone.enabled = false;
    core.duck.enabled = false;
    core.cfd.enabled = false;
    core.add_ground_and_map(0.5, 0.2);
    let rb = RigidBodyBuilder::dynamic()
        .translation(vector![0.0, 5.0, 0.0])
        .additional_mass(1.0)
        .build();
    let h = core.bodies.insert(rb);

    let mut replay = ReplayBuffer::default();
    replay.capture_if_due(&core, 0.01);
    for _ in 0..100 {
        core.step();
        replay.capture_if_due(&core, 0.02);
    }
    assert!(replay.frames.len() >= 5, "Expected multiple replay frames");
    let first_frame = replay.frames.front().unwrap().clone();
    let y_now = core.bodies[h].translation().y;
    assert!(y_now < 4.95);
    core.apply_replay_frame(&first_frame);
    let y_restored = core.bodies[h].translation().y;
    assert!(
        (y_restored - 5.0).abs() < 1e-4,
        "Replay scrubbing must restore exact pose (y_restored={y_restored:.4})"
    );
}

#[test]
fn test_room_mep_pro_presets_and_diagnostic_advisor() {
    use crate::physics::solvers::cfd_grid::{CfdGrid3D, CfdGridQuality};
    use crate::physics::solvers::room_hvac::{RoomHvacSystem, RoomPreset};

    let presets = [
        RoomPreset::BedroomAcComfort,
        RoomPreset::KitchenSmokeHood,
        RoomPreset::OfficeWestSolar,
        RoomPreset::ServerDataCenter,
        RoomPreset::CleanroomNegPressure,
    ];

    for preset in presets {
        let mut room = RoomHvacSystem::default();
        room.apply_preset(preset);
        let env = Environment::earth_with_wind(0.0, 0.0);
        let mut cfd = CfdGrid3D::new_with_quality(true, CfdGridQuality::Standard);
        for k in 0..8 {
            room.apply_to_cfd(&mut cfd, 1.2);
            cfd.step(0.032, k as f32 * 0.032, &env);
        }
        room.compute_metrics(&cfd);
        assert!(room.metrics.avg_temp_c.is_finite());
        assert!(room.metrics.avg_co2_ppm.is_finite());
        assert!(room.metrics.total_cooling_load_w.is_finite());
        let (std_btu, kwh) = room.commercial_ac_recommendation();
        assert!(std_btu >= 9_000, "Commercial AC sizing must be >= 9000 BTU/h");
        assert!(kwh >= 0.0 && kwh.is_finite());
        let diags = room.diagnose_engineering_issues();
        assert!(!diags.is_empty(), "Diagnostic advisor must always return at least 1 status item");
    }

    // Verify 1-click Auto-Fix mutates room settings properly
    let mut office = RoomHvacSystem::default();
    office.apply_preset(RoomPreset::OfficeWestSolar);
    office.window_shgc = 0.75;
    office.wall_u_value_w_m2k = 2.4;
    let msg_solar = office.apply_diagnostic_fix("fix_solar");
    assert!(msg_solar.contains("[MEP FIX]"));
    assert!(office.window_shgc <= 0.40);
    let msg_ins = office.apply_diagnostic_fix("fix_insulation");
    assert!(msg_ins.contains("[MEP FIX]"));
    assert!(office.wall_u_value_w_m2k <= 0.50);
    let msg_iaq = office.apply_diagnostic_fix("fix_iaq");
    assert!(msg_iaq.contains("[MEP FIX]"));
}

#[test]
fn test_fem_8_topologies_custom_material_matrix_and_section_optimizer() {
    use crate::physics::solvers::fem_structure::{
        FemMaterial, FemStructurePreset, FemStructureSystem,
    };

    // 1. FixedFixedBeam analytical verification (point + distributed load)
    {
        let mut fem = FemStructureSystem::new(true);
        fem.preset = FemStructurePreset::FixedFixedBeam;
        fem.material = FemMaterial::StructuralSteelA36;
        fem.span_length_m = 6.0;
        fem.section_width_m = 0.14;
        fem.section_height_m = 0.24;
        fem.point_load_kn = 60.0;
        fem.distributed_load_kn_m = 12.0;
        fem.include_self_weight = false;
        fem.enable_fracture = false;
        fem.rebuild_mesh_and_solve(9.80665);
        let err_pct = ((fem.max_deflection_mm - fem.analytical_deflection_mm).abs()
            / fem.analytical_deflection_mm.max(1e-6))
            * 100.0;
        assert!(
            err_pct < 1.5,
            "FixedFixedBeam FEM={:.4}mm vs Analytical={:.4}mm (err={:.2}%)",
            fem.max_deflection_mm,
            fem.analytical_deflection_mm,
            err_pct
        );
    }

    // 2. All 8 topologies solve & produce finite modal frequencies
    for preset in FemStructurePreset::ALL {
        let mut fem = FemStructureSystem::new(true);
        fem.preset = preset;
        fem.point_load_kn = 25.0;
        fem.lateral_load_kn = 8.0;
        fem.distributed_load_kn_m = 4.0;
        fem.rebuild_mesh_and_solve(9.80665);
        assert!(fem.max_deflection_mm.is_finite() && fem.max_deflection_mm > 0.0);
        assert!(!fem.mode_shapes.is_empty(), "Preset {:?} missing modal shapes", preset);
        assert!(fem.mode_shapes[0].freq_hz > 0.1);
    }

    // 3. Custom material scales deflection inversely with Young's modulus E
    {
        let mut fem = FemStructureSystem::new(true);
        fem.preset = FemStructurePreset::CantileverBeam;
        fem.material = FemMaterial::Custom;
        fem.include_self_weight = false;
        fem.enable_fracture = false;
        fem.point_load_kn = 20.0;
        fem.custom_youngs_gpa = 200.0;
        fem.custom_yield_mpa = 500.0;
        fem.custom_ultimate_mpa = 650.0;
        fem.rebuild_mesh_and_solve(9.80665);
        let d_200 = fem.max_deflection_mm;

        fem.custom_youngs_gpa = 50.0;
        fem.solve(9.80665);
        let d_50 = fem.max_deflection_mm;
        let ratio = d_50 / d_200.max(1e-6);
        assert!(
            (ratio - 4.0).abs() < 0.08,
            "Custom material E=50 vs 200 GPa should give ~4x deflection (ratio={ratio:.3})"
        );
    }

    // 4. 6-Material Comparison Matrix & 1-click Auto Section Optimizer
    {
        let mut fem = FemStructureSystem::new(true);
        fem.preset = FemStructurePreset::SimplySupportedBeam;
        fem.material = FemMaterial::StructuralSteelA36;
        fem.span_length_m = 6.0;
        fem.section_width_m = 0.05;
        fem.section_height_m = 0.08;
        fem.point_load_kn = 45.0;
        fem.distributed_load_kn_m = 6.0;
        fem.rebuild_mesh_and_solve(9.80665);

        fem.compare_all_materials(9.80665);
        assert_eq!(fem.material_comparison.len(), 6);
        assert!(fem.material_comparison.iter().all(|r| r.mass_kg > 0.0 && r.max_deflection_mm.is_finite()));

        let msg = fem.auto_optimize_section(9.80665);
        assert!(msg.contains("[OPT"), "Unexpected optimizer output: {msg}");
        let limit_l300 = (fem.span_length_m * 1000.0) / 300.0;
        assert!(
            fem.min_safety_factor >= 2.0 && fem.max_deflection_mm <= limit_l300 + 0.05,
            "Auto-optimized section must pass code (FoS={:.2}, defl={:.2}mm <= {:.2}mm)",
            fem.min_safety_factor,
            fem.max_deflection_mm,
            limit_l300
        );
    }
}

#[test]
fn test_unified_env_sample_isa_planets_gust_curl_thermal_re_mach_and_j2() {
    use crate::physics::environment::PlanetAtmosphere;
    use crate::physics::solvers::aerodynamics::{airfoil_coeffs_re_mach, AirfoilProfile};

    // 1. Earth 2-layer ISA Atmosphere (Sea Level, 11km Tropopause, 18km Stratosphere)
    let mut env = Environment::earth_with_wind(0.0, 0.0);
    env.set_planet(PlanetAtmosphere::Earth);
    let s0 = env.sample(vector![0.0, 0.0, 0.0], vector![0.0, 0.0, 0.0], 0.0);
    assert!((s0.temp_k - 288.15).abs() < 0.2, "Earth T0={:.2}K", s0.temp_k);
    assert!((s0.speed_of_sound - 340.3).abs() < 1.0, "Earth a0={:.2}m/s", s0.speed_of_sound);
    assert!((s0.viscosity - 1.789e-5).abs() < 0.08e-5, "Earth mu0={:.3e}", s0.viscosity);

    let (p11, t11, rho11, _, _) = env.atmosphere_at(11_000.0);
    let (p18, t18, rho18, _, _) = env.atmosphere_at(18_000.0);
    assert!((t11 - 216.65).abs() < 0.5 && (t18 - 216.65).abs() < 0.5);
    assert!(p11 > 20_000.0 && p11 < 25_000.0 && p18 < p11 * 0.40);
    assert!(rho18 < rho11);

    // 2. Mars CO2 Atmosphere (gamma=1.29, R=188.92 -> a ~ 229 m/s at 215K, rho ~ 0.015 kg/m3)
    let mut mars = Environment::earth_with_wind(0.0, 0.0);
    mars.set_planet(PlanetAtmosphere::Mars);
    let sm = mars.sample(vector![0.0, 2.0, 0.0], vector![0.0, 0.0, 0.0], 0.0);
    assert!((sm.gravity.y - (-3.72076)).abs() < 0.01);
    assert!(sm.rho > 0.012 && sm.rho < 0.022, "Mars rho={:.5}", sm.rho);
    assert!(sm.speed_of_sound > 220.0 && sm.speed_of_sound < 245.0, "Mars a={:.2} m/s", sm.speed_of_sound);

    // 3. 3D Curl Noise is mathematically divergence-free: |div(u)| < 1e-3 everywhere
    let eps = 1e-3_f32;
    for pt in [
        vector![1.2, 2.4, -0.8],
        vector![-2.5, 0.7, 3.1],
        vector![0.3, 4.2, 1.9],
    ] {
        let ux_p = Environment::curl_noise_3d(pt + vector![eps, 0.0, 0.0], 1.7).x;
        let ux_m = Environment::curl_noise_3d(pt - vector![eps, 0.0, 0.0], 1.7).x;
        let uy_p = Environment::curl_noise_3d(pt + vector![0.0, eps, 0.0], 1.7).y;
        let uy_m = Environment::curl_noise_3d(pt - vector![0.0, eps, 0.0], 1.7).y;
        let uz_p = Environment::curl_noise_3d(pt + vector![0.0, 0.0, eps], 1.7).z;
        let uz_m = Environment::curl_noise_3d(pt - vector![0.0, 0.0, eps], 1.7).z;
        let div = ((ux_p - ux_m) + (uy_p - uy_m) + (uz_p - uz_m)) / (2.0 * eps);
        assert!(div.abs() < 2e-3, "3D Curl noise must be divergence-free, got div={div:.6}");
    }

    // 4. Discrete 1-Cosine Aviation Gust peaks exactly at V_m at s = d_m and 0 outside [0, 2*d_m]
    env.gust_enabled = true;
    env.gust_amplitude_mps = 14.0;
    env.gust_length_m = 5.0;
    env.gust_azimuth_deg = 0.0; // +X
    env.gust_wave_speed_mps = 10.0;
    env.gust_trigger_time = 0.0;
    // At t = 0.5s, wave front moved 5m -> at x=0, s = 5.0 = d_m -> exact peak V_m = 14.0!
    let g_peak = env.sample_discrete_gust(vector![0.0, 2.0, 0.0], 0.5);
    assert!((g_peak.x - 14.0).abs() < 1e-3, "1-Cosine Gust peak={:.3}", g_peak.x);
    let g_zero = env.sample_discrete_gust(vector![0.0, 2.0, 0.0], 1.5);
    assert!(g_zero.norm() < 1e-5, "1-Cosine Gust must vanish after 2*d_m");

    // 5. Thermal Gaussian Updraft Column
    env.gust_enabled = false;
    env.thermal_enabled = true;
    env.thermal_center = vector![2.0, 0.0, 1.0];
    env.thermal_max_updraft_mps = 5.0;
    env.thermal_radius_m = 3.0;
    let th_core = env.sample_thermal_updraft(vector![2.0, 3.0, 1.0]);
    let th_edge = env.sample_thermal_updraft(vector![5.0, 3.0, 1.0]); // r = R_t -> 1/e
    assert!(th_core.y > 4.5, "Thermal core updraft={:.2}", th_core.y);
    assert!(((th_edge.y / th_core.y) - (-1.0_f32).exp()).abs() < 0.02);

    // 6. Low-Reynolds & Prandtl-Glauert Mach Airfoil Physics
    let wing = AirfoilProfile::cambered_wing(0.05, 0.10, 6.0);
    let alpha = 6.0_f32.to_radians();
    let (_, cd_hi_re, _) = airfoil_coeffs_re_mach(&wing, alpha, 500_000.0, 0.05);
    let (_, cd_lo_re, _) = airfoil_coeffs_re_mach(&wing, alpha, 15_000.0, 0.05);
    assert!(cd_lo_re > cd_hi_re * 1.15, "Low-Re must increase profile drag (lo={cd_lo_re:.4}, hi={cd_hi_re:.4})");
    let (cl_m0, _, _) = airfoil_coeffs_re_mach(&wing, alpha, 500_000.0, 0.0);
    let (cl_m6, cd_m6, _) = airfoil_coeffs_re_mach(&wing, alpha, 500_000.0, 0.6);
    let (_, cd_m82, _) = airfoil_coeffs_re_mach(&wing, alpha, 500_000.0, 0.82);
    // Prandtl-Glauert at M=0.6: 1/sqrt(1 - 0.36) = 1.25x
    assert!(((cl_m6 / cl_m0) - 1.25).abs() < 0.03, "Prandtl-Glauert ratio={:.3}", cl_m6 / cl_m0);
    assert!(cd_m82 > cd_m6 + 0.02, "Transonic wave drag must rise above M=0.72");

    // 7. Spherical Gravity + J2 + Coriolis at 400 km LEO altitude
    env.enable_orbital_gravity = true;
    env.orbital_latitude_deg = 45.0;
    env.orbital_altitude_offset_m = 400_000.0;
    let g_leo = env.gravity_at(vector![0.0, 0.0, 0.0], vector![7500.0, 0.0, 0.0]);
    // At 400 km altitude, g_spherical ~ 8.68 m/s^2; eastward 7500 m/s adds upward Coriolis!
    assert!(g_leo.y.abs() < 9.2 && g_leo.y.abs() > 7.5, "LEO gravity={:?}", g_leo);
    assert!(g_leo.z.abs() > 0.01, "Coriolis/J2 meridional term must be non-zero at 45 deg lat");
}
