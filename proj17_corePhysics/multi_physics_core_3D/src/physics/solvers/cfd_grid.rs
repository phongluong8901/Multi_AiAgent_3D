use rapier3d::prelude::*;
use rayon::prelude::*;

use crate::physics::environment::Environment;

/// Bộ giải CFD lưới 3D Navier–Stokes không nén (Eulerian Stable Fluids + Vorticity Confinement
/// + Immersed Boundary Method cho vật cản rắn + Bơm động lượng cánh quạt/ống xả)
/// chạy song song đa luồng bằng Rayon.
///
/// Phương trình giải thực tế trên lưới:
///   du/dt + (u . ∇)u = -(1/rho) ∇p + nu ∇²u + f_vorticity + f_thrusters
///   ∇ . u = 0   (chiếu áp suất Poisson đảm bảo dòng tách quanh vật & tạo vùng khuất gió thật!)
pub struct CfdGrid3D {
    pub enabled: bool,
    pub nx: usize,
    pub ny: usize,
    pub nz: usize,
    pub dx: Real,
    pub origin: Vector<Real>,
    pub vorticity_eps: Real,
    pub viscosity_nu: Real,

    // Trường vận tốc 3D hiện tại & đệm tạm
    pub vel: Vec<Vector<Real>>,
    vel_tmp: Vec<Vector<Real>>,
    // Phân kỳ (divergence) & trường áp suất (pressure) cho bước chiếu ∇.u = 0
    div: Vec<Real>,
    pressure: Vec<Real>,
    pressure_tmp: Vec<Real>,
    // Độ xoáy cục bộ ω = ∇ × u cho Vorticity Confinement
    vorticity: Vec<Vector<Real>>,
    vort_mag: Vec<Real>,

    // Mặt nạ vật rắn (Immersed Boundary): true = ô bị vật rắn chiếm chỗ (tường, khối, tên lửa, drone, bóng)
    pub solid: Vec<bool>,
    solid_vel: Vec<Vector<Real>>,
    // Lực thể tích bơm từ cánh quạt Drone / luồng xả Tên lửa (m/s^2)
    body_force: Vec<Vector<Real>>,
}

impl CfdGrid3D {
    /// Khởi tạo lưới CFD 3D phủ không gian thử nghiệm [-3.0..9.0, 0.0..6.0, -3.6..3.6]
    /// Kích thước 40 x 20 x 24 = 19.200 ô (dx = 0.30 m), chạy mượt song song trên đa nhân CPU.
    pub fn new(enabled: bool) -> Self {
        let nx = 40usize;
        let ny = 20usize;
        let nz = 24usize;
        let dx: Real = 0.30;
        let origin = vector![-3.0, 0.0, -3.6];
        let total = nx * ny * nz;

        Self {
            enabled,
            nx,
            ny,
            nz,
            dx,
            origin,
            vorticity_eps: 2.2,
            viscosity_nu: 0.015,
            vel: vec![vector![0.0, 0.0, 0.0]; total],
            vel_tmp: vec![vector![0.0, 0.0, 0.0]; total],
            div: vec![0.0; total],
            pressure: vec![0.0; total],
            pressure_tmp: vec![0.0; total],
            vorticity: vec![vector![0.0, 0.0, 0.0]; total],
            vort_mag: vec![0.0; total],
            solid: vec![false; total],
            solid_vel: vec![vector![0.0, 0.0, 0.0]; total],
            body_force: vec![vector![0.0, 0.0, 0.0]; total],
        }
    }

    #[inline]
    pub fn idx(&self, ix: usize, iy: usize, iz: usize) -> usize {
        (ix * self.ny + iy) * self.nz + iz
    }

    #[inline]
    pub fn cell_center(&self, ix: usize, iy: usize, iz: usize) -> Vector<Real> {
        vector![
            self.origin.x + (ix as Real + 0.5) * self.dx,
            self.origin.y + (iy as Real + 0.5) * self.dx,
            self.origin.z + (iz as Real + 0.5) * self.dx
        ]
    }

    pub fn domain_min(&self) -> Vector<Real> {
        self.origin
    }

    pub fn domain_max(&self) -> Vector<Real> {
        vector![
            self.origin.x + self.nx as Real * self.dx,
            self.origin.y + self.ny as Real * self.dx,
            self.origin.z + self.nz as Real * self.dx
        ]
    }

    /// Khởi tạo trường vận tốc đều bằng gió môi trường tại t = 0
    pub fn seed_from_environment(&mut self, env: &Environment, time: Real) {
        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let origin = self.origin;
        self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
            let iz = flat % nz;
            let rem = flat / nz;
            let iy = rem % ny;
            let ix = rem / ny;
            let p = vector![
                origin.x + (ix as Real + 0.5) * dx,
                origin.y + (iy as Real + 0.5) * dx,
                origin.z + (iz as Real + 0.5) * dx
            ];
            *v = env.sample_wind_at(p, time);
        });
        self.pressure.fill(0.0);
        self.solid.fill(false);
        self.body_force.fill(vector![0.0, 0.0, 0.0]);
    }

    /// Xóa mặt nạ vật cản & lực bơm trước mỗi bước cập nhật CFD
    pub fn clear_obstacles_and_forces(&mut self) {
        self.solid.fill(false);
        self.solid_vel.fill(vector![0.0, 0.0, 0.0]);
        self.body_force.fill(vector![0.0, 0.0, 0.0]);
    }

    /// Ghi nhận 1 vật cản hình hộp (tường chắn, khối Sandbox, thân Tên lửa/Drone) vào lưới CFD
    pub fn rasterize_box_obstacle(
        &mut self,
        center: Vector<Real>,
        half_extents: Vector<Real>,
        vel: Vector<Real>,
    ) {
        if !self.enabled {
            return;
        }
        let pad = self.dx * 0.25;
        let min_p = center - half_extents - vector![pad, pad, pad];
        let max_p = center + half_extents + vector![pad, pad, pad];
        let inv_dx = 1.0 / self.dx;

        let ix0 = (((min_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((max_p.x - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((min_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((max_p.y - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((min_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((max_p.z - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        if max_p.x < self.origin.x
            || min_p.x > self.origin.x + self.nx as Real * self.dx
            || max_p.z < self.origin.z
            || min_p.z > self.origin.z + self.nz as Real * self.dx
            || min_p.y > self.origin.y + self.ny as Real * self.dx
        {
            return;
        }

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    self.solid[id] = true;
                    self.solid_vel[id] = vel;
                }
            }
        }
    }

    /// Ghi nhận 1 vật cản hình cầu (quả bóng, bánh xe) vào lưới CFD
    pub fn rasterize_sphere_obstacle(
        &mut self,
        center: Vector<Real>,
        radius: Real,
        vel: Vector<Real>,
    ) {
        if !self.enabled {
            return;
        }
        let r_eff = radius.max(self.dx * 0.65);
        let r2 = r_eff * r_eff;
        let inv_dx = 1.0 / self.dx;

        let ix0 = (((center.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((center.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((center.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((center.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((center.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((center.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let c = self.cell_center(ix, iy, iz);
                    if (c - center).norm_squared() <= r2 {
                        let id = self.idx(ix, iy, iz);
                        self.solid[id] = true;
                        self.solid_vel[id] = vel;
                    }
                }
            }
        }
    }

    /// Bơm động lượng từ cánh quạt Drone hoặc luồng xả Tên lửa vào lưới khí thực tế (2 chiều!)
    /// `force_newton`: lực tác dụng LÊN KHÔNG KHÍ (ngược chiều lực nâng / lực đẩy)
    pub fn inject_momentum_force(
        &mut self,
        pos: Vector<Real>,
        force_newton: Vector<Real>,
        radius: Real,
        local_rho: Real,
    ) {
        if !self.enabled || local_rho <= 1e-4 || force_newton.norm_squared() < 1e-4 {
            return;
        }
        let r_eff = radius.max(self.dx * 0.9);
        let inv_dx = 1.0 / self.dx;
        let cell_vol = self.dx * self.dx * self.dx;
        let cell_air_mass = (local_rho * cell_vol).max(1e-4);

        let ix0 = (((pos.x - r_eff - self.origin.x) * inv_dx).floor() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let ix1 = (((pos.x + r_eff - self.origin.x) * inv_dx).ceil() as isize)
            .clamp(1, (self.nx - 2) as isize) as usize;
        let iy0 = (((pos.y - r_eff - self.origin.y) * inv_dx).floor() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iy1 = (((pos.y + r_eff - self.origin.y) * inv_dx).ceil() as isize)
            .clamp(0, (self.ny - 2) as isize) as usize;
        let iz0 = (((pos.z - r_eff - self.origin.z) * inv_dx).floor() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;
        let iz1 = (((pos.z + r_eff - self.origin.z) * inv_dx).ceil() as isize)
            .clamp(1, (self.nz - 2) as isize) as usize;

        let mut weight_sum = 0.0_f32;
        let mut targets: Vec<(usize, Real)> = Vec::new();
        for ix in ix0..=ix1 {
            for iy in iy0..=iy1 {
                for iz in iz0..=iz1 {
                    let id = self.idx(ix, iy, iz);
                    if self.solid[id] {
                        continue;
                    }
                    let d2 = (self.cell_center(ix, iy, iz) - pos).norm_squared();
                    if d2 <= r_eff * r_eff {
                        let w = (1.0 - d2 / (r_eff * r_eff)).max(0.05);
                        weight_sum += w;
                        targets.push((id, w));
                    }
                }
            }
        }
        if weight_sum <= 1e-5 {
            return;
        }
        // Chuyển lực (N) thành gia tốc khí (m/s^2) có giới hạn ổn định CFL
        let max_acc = 180.0_f32;
        for (id, w) in targets {
            let acc = (force_newton * (w / weight_sum)) / cell_air_mass;
            let mag = acc.norm();
            let clamped = if mag > max_acc {
                acc * (max_acc / mag)
            } else {
                acc
            };
            self.body_force[id] += clamped;
        }
    }

    /// Nội suy tam tuyến tính (trilinear) vận tốc không khí thực tế tại điểm `pos` bất kỳ
    pub fn sample_velocity_trilinear(&self, pos: Vector<Real>) -> Option<Vector<Real>> {
        if !self.enabled {
            return None;
        }
        let fx = (pos.x - self.origin.x) / self.dx - 0.5;
        let fy = (pos.y - self.origin.y) / self.dx - 0.5;
        let fz = (pos.z - self.origin.z) / self.dx - 0.5;

        if fx < 0.0
            || fy < -0.5
            || fz < 0.0
            || fx > (self.nx as Real - 1.0)
            || fy > (self.ny as Real - 1.0)
            || fz > (self.nz as Real - 1.0)
        {
            return None;
        }

        let fx = fx.clamp(0.0, self.nx as Real - 1.001);
        let fy = fy.clamp(0.0, self.ny as Real - 1.001);
        let fz = fz.clamp(0.0, self.nz as Real - 1.001);

        let x0 = fx.floor() as usize;
        let y0 = fy.floor() as usize;
        let z0 = fz.floor() as usize;
        let x1 = (x0 + 1).min(self.nx - 1);
        let y1 = (y0 + 1).min(self.ny - 1);
        let z1 = (z0 + 1).min(self.nz - 1);

        let tx = fx - x0 as Real;
        let ty = fy - y0 as Real;
        let tz = fz - z0 as Real;

        let c000 = self.vel[self.idx(x0, y0, z0)];
        let c100 = self.vel[self.idx(x1, y0, z0)];
        let c010 = self.vel[self.idx(x0, y1, z0)];
        let c110 = self.vel[self.idx(x1, y1, z0)];
        let c001 = self.vel[self.idx(x0, y0, z1)];
        let c101 = self.vel[self.idx(x1, y0, z1)];
        let c011 = self.vel[self.idx(x0, y1, z1)];
        let c111 = self.vel[self.idx(x1, y1, z1)];

        let c00 = c000 * (1.0 - tx) + c100 * tx;
        let c10 = c010 * (1.0 - tx) + c110 * tx;
        let c01 = c001 * (1.0 - tx) + c101 * tx;
        let c11 = c011 * (1.0 - tx) + c111 * tx;

        let c0 = c00 * (1.0 - ty) + c10 * ty;
        let c1 = c01 * (1.0 - ty) + c11 * ty;
        Some(c0 * (1.0 - tz) + c1 * tz)
    }

    /// Nội suy độ xoáy thực tế |∇ × u| (1/s) tại điểm `pos` từ lưới Navier–Stokes
    pub fn sample_vorticity_mag(&self, pos: Vector<Real>) -> Real {
        if !self.enabled {
            return 0.0;
        }
        let fx = ((pos.x - self.origin.x) / self.dx).floor() as isize;
        let fy = ((pos.y - self.origin.y) / self.dx).floor() as isize;
        let fz = ((pos.z - self.origin.z) / self.dx).floor() as isize;
        if fx < 0
            || fy < 0
            || fz < 0
            || fx >= self.nx as isize
            || fy >= self.ny as isize
            || fz >= self.nz as isize
        {
            return 0.0;
        }
        self.vort_mag[self.idx(fx as usize, fy as usize, fz as usize)]
    }

    /// Giải 1 bước phương trình Navier–Stokes 3D song song trên Rayon:
    ///   (1) Bơm động lượng + biên vật rắn
    ///   (2) Vorticity Confinement (giữ xoáy Kármán & xoáy cánh quạt sắc nét)
    ///   (3) Semi-Lagrangian Advection (truyền dòng)
    ///   (4) Biên dòng vào / dòng ra / sàn
    ///   (5) Chiếu áp suất ∇·u = 0 (Jacobi Poisson 14 vòng lặp song song)
    pub fn step(&mut self, dt: Real, time: Real, env: &Environment) {
        if !self.enabled {
            return;
        }
        if env.air_density <= 0.0 {
            self.vel.fill(vector![0.0, 0.0, 0.0]);
            self.vort_mag.fill(0.0);
            return;
        }

        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let dx = self.dx;
        let inv_2dx = 0.5 / dx;
        let origin = self.origin;

        // 1. Áp dụng lực thể tích (cánh quạt Drone / ống xả Tên lửa) & gán vận tốc vật rắn
        {
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let forces = &self.body_force;
            self.vel.par_iter_mut().enumerate().for_each(|(id, v)| {
                if solid[id] {
                    *v = solid_vel[id];
                } else {
                    *v += forces[id] * dt;
                }
            });
        }

        // 2. Tính trường độ xoáy ω = ∇ × u & áp dụng Vorticity Confinement
        {
            let vel = &self.vel;
            let solid = &self.solid;
            self.vorticity
                .par_iter_mut()
                .zip(self.vort_mag.par_iter_mut())
                .enumerate()
                .for_each(|(flat, (w_out, mag_out))| {
                    let iz = flat % nz;
                    let rem = flat / nz;
                    let iy = rem % ny;
                    let ix = rem / ny;

                    if ix == 0
                        || ix == nx - 1
                        || iy == 0
                        || iy == ny - 1
                        || iz == 0
                        || iz == nz - 1
                        || solid[flat]
                    {
                        *w_out = vector![0.0, 0.0, 0.0];
                        *mag_out = 0.0;
                        return;
                    }

                    let vxp = vel[((ix + 1) * ny + iy) * nz + iz];
                    let vxm = vel[((ix - 1) * ny + iy) * nz + iz];
                    let vyp = vel[(ix * ny + (iy + 1)) * nz + iz];
                    let vym = vel[(ix * ny + (iy - 1)) * nz + iz];
                    let vzp = vel[(ix * ny + iy) * nz + (iz + 1)];
                    let vzm = vel[(ix * ny + iy) * nz + (iz - 1)];

                    let wx = (vyp.z - vym.z - (vzp.y - vzm.y)) * inv_2dx;
                    let wy = (vzp.x - vzm.x - (vxp.z - vxm.z)) * inv_2dx;
                    let wz = (vxp.y - vxm.y - (vyp.x - vym.x)) * inv_2dx;
                    let w = vector![wx, wy, wz];
                    *w_out = w;
                    *mag_out = w.norm();
                });

            let vort = &self.vorticity;
            let vmag = &self.vort_mag;
            let eps = self.vorticity_eps;
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;
                if ix <= 1
                    || ix >= nx - 2
                    || iy <= 1
                    || iy >= ny - 2
                    || iz <= 1
                    || iz >= nz - 2
                    || solid[flat]
                {
                    return;
                }
                let gx = (vmag[((ix + 1) * ny + iy) * nz + iz]
                    - vmag[((ix - 1) * ny + iy) * nz + iz])
                    * inv_2dx;
                let gy = (vmag[(ix * ny + (iy + 1)) * nz + iz]
                    - vmag[(ix * ny + (iy - 1)) * nz + iz])
                    * inv_2dx;
                let gz = (vmag[(ix * ny + iy) * nz + (iz + 1)]
                    - vmag[(ix * ny + iy) * nz + (iz - 1)])
                    * inv_2dx;
                let g = vector![gx, gy, gz];
                let gn = g.norm();
                if gn > 1e-5 {
                    let n_hat = g / gn;
                    let f_conf = n_hat.cross(&vort[flat]) * (eps * dx);
                    let f_mag = f_conf.norm();
                    let clamped = if f_mag > 35.0 {
                        f_conf * (35.0 / f_mag)
                    } else {
                        f_conf
                    };
                    *v += clamped * dt;
                }
            });
        }

        // 3. Semi-Lagrangian Advection + Khuếch tán nhớt nhẹ (song song Rayon)
        {
            let vel_src = &self.vel;
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let nu = self.viscosity_nu;
            let inv_dx = 1.0 / dx;

            self.vel_tmp
                .par_iter_mut()
                .enumerate()
                .for_each(|(flat, v_out)| {
                    if solid[flat] {
                        *v_out = solid_vel[flat];
                        return;
                    }
                    let iz = flat % nz;
                    let rem = flat / nz;
                    let iy = rem % ny;
                    let ix = rem / ny;

                    let cur_v = vel_src[flat];
                    // Truy ngược đường dòng theo RK2 (backtrace)
                    let px = (ix as Real + 0.5) - cur_v.x * dt * inv_dx;
                    let py = (iy as Real + 0.5) - cur_v.y * dt * inv_dx;
                    let pz = (iz as Real + 0.5) - cur_v.z * dt * inv_dx;

                    let fx = (px - 0.5).clamp(0.0, nx as Real - 1.001);
                    let fy = (py - 0.5).clamp(0.0, ny as Real - 1.001);
                    let fz = (pz - 0.5).clamp(0.0, nz as Real - 1.001);

                    let x0 = fx.floor() as usize;
                    let y0 = fy.floor() as usize;
                    let z0 = fz.floor() as usize;
                    let x1 = (x0 + 1).min(nx - 1);
                    let y1 = (y0 + 1).min(ny - 1);
                    let z1 = (z0 + 1).min(nz - 1);

                    let tx = fx - x0 as Real;
                    let ty = fy - y0 as Real;
                    let tz = fz - z0 as Real;

                    let s = |a: usize, b: usize, c: usize| vel_src[(a * ny + b) * nz + c];
                    let c00 = s(x0, y0, z0) * (1.0 - tx) + s(x1, y0, z0) * tx;
                    let c10 = s(x0, y1, z0) * (1.0 - tx) + s(x1, y1, z0) * tx;
                    let c01 = s(x0, y0, z1) * (1.0 - tx) + s(x1, y0, z1) * tx;
                    let c11 = s(x0, y1, z1) * (1.0 - tx) + s(x1, y1, z1) * tx;
                    let c0 = c00 * (1.0 - ty) + c10 * ty;
                    let c1 = c01 * (1.0 - ty) + c11 * ty;
                    let mut adv = c0 * (1.0 - tz) + c1 * tz;

                    // Khuếch tán nhớt vật lý nhẹ (Laplacian)
                    if ix > 0 && ix < nx - 1 && iy > 0 && iy < ny - 1 && iz > 0 && iz < nz - 1 {
                        let lap = s(ix + 1, iy, iz)
                            + s(ix - 1, iy, iz)
                            + s(ix, iy + 1, iz)
                            + s(ix, iy - 1, iz)
                            + s(ix, iy, iz + 1)
                            + s(ix, iy, iz - 1)
                            - cur_v * 6.0;
                        adv += lap * (nu * dt * inv_dx * inv_dx).min(0.12);
                    }

                    // Giới hạn an toàn tốc độ khí
                    let sp = adv.norm();
                    if sp > 45.0 {
                        adv *= 45.0 / sp;
                    }
                    *v_out = adv;
                });
            std::mem::swap(&mut self.vel, &mut self.vel_tmp);
        }

        // 4. Điều kiện biên:
        //    - Biên đón gió & biên trên/hông: nạp dòng gió tới từ `env.sample_wind_at`
        //    - Mặt sàn y = 0: không xuyên sàn (v.y = max(0, v.y))
        {
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            let w_ref = env.sample_wind_at(vector![2.0, 2.0, 0.0], time);
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                if solid[flat] {
                    *v = solid_vel[flat];
                    return;
                }
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;

                let is_x_inflow = (ix == 0 && w_ref.x >= -0.2) || (ix == nx - 1 && w_ref.x <= 0.2);
                let is_z_inflow = (iz == 0 && w_ref.z >= -0.2) || (iz == nz - 1 && w_ref.z <= 0.2);
                let is_top = iy == ny - 1;

                if is_x_inflow || is_z_inflow || is_top {
                    let p = vector![
                        origin.x + (ix as Real + 0.5) * dx,
                        origin.y + (iy as Real + 0.5) * dx,
                        origin.z + (iz as Real + 0.5) * dx
                    ];
                    let target = env.sample_wind_at(p, time);
                    // Nạp mượt tại biên để tránh sóng phản xạ giả
                    *v = *v * 0.15 + target * 0.85;
                }
                if iy == 0 && v.y < 0.0 {
                    v.y = 0.0;
                }
            });
        }

        // 5. Chiếu áp suất (Pressure Projection: giải ∇²p = ∇·u rồi u <- u - ∇p)
        //    Đây là bước cốt lõi của Navier–Stokes giúp dòng khí TÁCH QUANH VẬT & TẠO VÙNG KHUẤT GIÓ THẬT!
        {
            let vel = &self.vel;
            let solid = &self.solid;
            self.div.par_iter_mut().enumerate().for_each(|(flat, d_out)| {
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;

                if ix == 0
                    || ix == nx - 1
                    || iy == 0
                    || iy == ny - 1
                    || iz == 0
                    || iz == nz - 1
                    || solid[flat]
                {
                    *d_out = 0.0;
                    return;
                }

                let vxp = vel[((ix + 1) * ny + iy) * nz + iz].x;
                let vxm = vel[((ix - 1) * ny + iy) * nz + iz].x;
                let vyp = vel[(ix * ny + (iy + 1)) * nz + iz].y;
                let vym = vel[(ix * ny + (iy - 1)) * nz + iz].y;
                let vzp = vel[(ix * ny + iy) * nz + (iz + 1)].z;
                let vzm = vel[(ix * ny + iy) * nz + (iz - 1)].z;

                *d_out = (vxp - vxm + vyp - vym + vzp - vzm) * inv_2dx;
            });

            // Khởi tạo nóng áp suất từ bước trước (warm-start) + 14 vòng lặp Jacobi song song
            let dx2 = dx * dx;
            for _ in 0..14 {
                let p_src = &self.pressure;
                let div = &self.div;
                let solid = &self.solid;
                self.pressure_tmp
                    .par_iter_mut()
                    .enumerate()
                    .for_each(|(flat, p_out)| {
                        let iz = flat % nz;
                        let rem = flat / nz;
                        let iy = rem % ny;
                        let ix = rem / ny;
                        if ix == 0
                            || ix == nx - 1
                            || iy == ny - 1
                            || iz == 0
                            || iz == nz - 1
                            || solid[flat]
                        {
                            *p_out = 0.0;
                            return;
                        }
                        let p_c = p_src[flat];
                        let sample_p = |a: usize, b: usize, c: usize| -> Real {
                            let id = (a * ny + b) * nz + c;
                            if solid[id] { p_c } else { p_src[id] }
                        };
                        let pxp = sample_p(ix + 1, iy, iz);
                        let pxm = sample_p(ix - 1, iy, iz);
                        let pyp = sample_p(ix, iy + 1, iz);
                        let pym = if iy == 0 { p_c } else { sample_p(ix, iy - 1, iz) };
                        let pzp = sample_p(ix, iy, iz + 1);
                        let pzm = sample_p(ix, iy, iz - 1);

                        *p_out = (pxp + pxm + pyp + pym + pzp + pzm - div[flat] * dx2) / 6.0;
                    });
                std::mem::swap(&mut self.pressure, &mut self.pressure_tmp);
            }

            // Trừ gradient áp suất u <- u - ∇p
            let p_src = &self.pressure;
            let solid = &self.solid;
            let solid_vel = &self.solid_vel;
            self.vel.par_iter_mut().enumerate().for_each(|(flat, v)| {
                if solid[flat] {
                    *v = solid_vel[flat];
                    return;
                }
                let iz = flat % nz;
                let rem = flat / nz;
                let iy = rem % ny;
                let ix = rem / ny;
                if ix == 0 || ix == nx - 1 || iy == ny - 1 || iz == 0 || iz == nz - 1 {
                    return;
                }
                let p_c = p_src[flat];
                let sp = |a: usize, b: usize, c: usize| -> Real {
                    let id = (a * ny + b) * nz + c;
                    if solid[id] { p_c } else { p_src[id] }
                };
                let dpx = (sp(ix + 1, iy, iz) - sp(ix - 1, iy, iz)) * inv_2dx;
                let dpy = if iy == 0 {
                    (sp(ix, 1, iz) - p_c) / dx
                } else {
                    (sp(ix, iy + 1, iz) - sp(ix, iy - 1, iz)) * inv_2dx
                };
                let dpz = (sp(ix, iy, iz + 1) - sp(ix, iy, iz - 1)) * inv_2dx;

                v.x -= dpx;
                v.y -= dpy;
                v.z -= dpz;
                if iy == 0 && v.y < 0.0 {
                    v.y = 0.0;
                }
            });
        }
    }
}
