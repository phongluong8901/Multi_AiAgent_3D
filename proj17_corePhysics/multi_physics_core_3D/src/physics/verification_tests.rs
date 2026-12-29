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
