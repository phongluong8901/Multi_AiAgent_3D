use rapier3d::prelude::*;
use rayon::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::Environment;
use crate::physics::solvers::soft_body::XpbdSoftBody;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SphSolverMode {
    /// Divergence-Free SPH (Bender & Koschier): 2-stage Constant Density + Divergence-Free projection
    Dfsph,
    /// Weakly Compressible SPH (classic Tait/linear EoS) for side-by-side comparison
    Wcsph,
}

impl SphSolverMode {
    pub fn label(&self) -> &'static str {
        match self {
            SphSolverMode::Dfsph => "DFSPH (Bất nén · Chuẩn)",
            SphSolverMode::Wcsph => "WCSPH (Cổ điển)",
        }
    }
}

#[derive(Clone, Debug)]
pub struct FluidParticle {
    pub pos: Vector<Real>,
    pub vel: Vector<Real>,
    pub density: Real,
    pub pressure: Real,
}

/// Bo giai chat long 3D DFSPH / WCSPH (Smoothed Particle Hydrodynamics) tang toc da luong Rayon
/// + Flat Uniform Spatial Grid O(N) (khong cap phat HashMap moi frame), ho tro 2.000+ hat nuoc
/// va tuong tac 2 chieu FSI on dinh voi vat ran (Rapier) & bong mem (XPBD).
pub struct SphFluid {
    pub enabled: bool,
    pub solver_mode: SphSolverMode,
    pub particles: Vec<FluidParticle>,
    pub pool_min: Vector<Real>,
    pub pool_max: Vector<Real>,
    pub smoothing_h: Real,
    pub rest_density: Real,
    pub particle_mass: Real,
    pub particle_spacing: Real,
    pub stiffness: Real,
    pub viscosity: Real,
    pub surface_tension: Real,
    pub max_density_iters: usize,
    pub max_div_iters: usize,
    pub fluid_drag_energy_j: Real,

    // Telemetry chuan ky su cho DFSPH / WCSPH
    pub last_density_iters: usize,
    pub last_div_iters: usize,
    pub avg_density_err_pct: Real,
    pub max_div_v: Real,
    pub pressure_rms_pa: Real,

    // Bo nho tai su dung cho Flat Uniform Grid (O(N), khong cap phat moi frame)
    grid_origin: Vector<Real>,
    grid_dims: [usize; 3],
    cell_counts: Vec<usize>,
    cell_offsets: Vec<usize>,
    cell_cursor: Vec<usize>,
    sorted_indices: Vec<usize>,
    densities_buf: Vec<(Real, Real)>,
    accels_buf: Vec<Vector<Real>>,
    alpha_buf: Vec<Real>,
    kappa_buf: Vec<Real>,
    delta_v_buf: Vec<Vector<Real>>,
}

impl SphFluid {
    /// Khoi tao be nuoc SPH mac dinh voi 2.016 hat nuoc (18 x 8 x 14) chay song song da luong
    pub fn new(enabled: bool) -> Self {
        Self::with_grid(enabled, 18, 8, 14)
    }

    pub fn with_grid(enabled: bool, nx: usize, ny: usize, nz: usize) -> Self {
        let pool_min = vector![2.8, 0.0, -1.45];
        let pool_max = vector![6.6, 1.65, 1.45];

        let usable_x = (pool_max.x - pool_min.x) - 0.24;
        let usable_z = (pool_max.z - pool_min.z) - 0.24;
        let spacing_x = usable_x / (nx.max(1) as Real);
        let spacing_z = usable_z / (nz.max(1) as Real);
        let spacing = spacing_x.min(spacing_z).clamp(0.10, 0.40);
        let spacing_y = spacing * 0.86;
        let smoothing_h: Real = spacing * 1.45;
        let rest_density: Real = 1000.0;

        let mut particles = Vec::new();
        if enabled {
            particles.reserve(nx * ny * nz);
            let start_x = pool_min.x + 0.14;
            let start_y = pool_min.y + 0.08;
            let start_z = pool_min.z + 0.14;

            for ix in 0..nx {
                for iy in 0..ny {
                    for iz in 0..nz {
                        let jitter =
                            ((ix * 17 + iy * 31 + iz * 13) % 7) as Real * 0.0025 - 0.0075;
                        particles.push(FluidParticle {
                            pos: vector![
                                (start_x + ix as Real * spacing + jitter)
                                    .clamp(pool_min.x + 0.06, pool_max.x - 0.06),
                                start_y + iy as Real * spacing_y,
                                (start_z + iz as Real * spacing - jitter)
                                    .clamp(pool_min.z + 0.06, pool_max.z - 0.06)
                            ],
                            vel: vector![0.0, 0.0, 0.0],
                            density: rest_density,
                            pressure: 0.0,
                        });
                    }
                }
            }
        }

        // Khoi luong moi hat khop mat do nuoc 1000 kg/m^3 theo the tich o luoi
        let particle_mass = rest_density * spacing * spacing * spacing_y * 0.78;

        // Kich thuoc Flat Grid bao quanh be nuoc (co them bien tren de chua tia nuoc ban cao)
        let margin = smoothing_h * 2.0;
        let grid_origin = vector![
            pool_min.x - margin,
            pool_min.y - margin,
            pool_min.z - margin
        ];
        let span_x = (pool_max.x - pool_min.x) + margin * 2.0;
        let span_y = (pool_max.y - pool_min.y) + 2.2 + margin * 2.0;
        let span_z = (pool_max.z - pool_min.z) + margin * 2.0;
        let gx = ((span_x / smoothing_h).ceil() as usize).max(4);
        let gy = ((span_y / smoothing_h).ceil() as usize).max(4);
        let gz = ((span_z / smoothing_h).ceil() as usize).max(4);
        let total_cells = gx * gy * gz;
        let n = particles.len();

        Self {
            enabled,
            solver_mode: SphSolverMode::Dfsph,
            particles,
            pool_min,
            pool_max,
            smoothing_h,
            rest_density,
            particle_mass,
            particle_spacing: spacing,
            stiffness: 26.0,
            viscosity: 2.2,
            surface_tension: 0.18,
            max_density_iters: 6,
            max_div_iters: 4,
            fluid_drag_energy_j: 0.0,
            last_density_iters: 0,
            last_div_iters: 0,
            avg_density_err_pct: 0.0,
            max_div_v: 0.0,
            pressure_rms_pa: 0.0,
            grid_origin,
            grid_dims: [gx, gy, gz],
            cell_counts: vec![0; total_cells],
            cell_offsets: vec![0; total_cells + 1],
            cell_cursor: vec![0; total_cells],
            sorted_indices: vec![0; n],
            densities_buf: vec![(rest_density, 0.0); n],
            accels_buf: vec![vector![0.0, 0.0, 0.0]; n],
            alpha_buf: vec![0.0; n],
            kappa_buf: vec![0.0; n],
            delta_v_buf: vec![vector![0.0, 0.0, 0.0]; n],
        }
    }

    #[inline]
    fn cell_coords(&self, p: Vector<Real>) -> (usize, usize, usize) {
        let inv_h = 1.0 / self.smoothing_h;
        let cx = (((p.x - self.grid_origin.x) * inv_h).floor() as isize)
            .clamp(0, (self.grid_dims[0] - 1) as isize) as usize;
        let cy = (((p.y - self.grid_origin.y) * inv_h).floor() as isize)
            .clamp(0, (self.grid_dims[1] - 1) as isize) as usize;
        let cz = (((p.z - self.grid_origin.z) * inv_h).floor() as isize)
            .clamp(0, (self.grid_dims[2] - 1) as isize) as usize;
        (cx, cy, cz)
    }

    #[inline]
    fn flat_cell(cx: usize, cy: usize, cz: usize, dims: [usize; 3]) -> usize {
        (cx * dims[1] + cy) * dims[2] + cz
    }

    fn rebuild_spatial_grid(&mut self) {
        let dims = self.grid_dims;
        let n = self.particles.len();
        self.cell_counts.fill(0);

        for p in &self.particles {
            let (cx, cy, cz) = self.cell_coords(p.pos);
            let cid = Self::flat_cell(cx, cy, cz, dims);
            self.cell_counts[cid] += 1;
        }

        let mut sum = 0usize;
        for cid in 0..self.cell_counts.len() {
            self.cell_offsets[cid] = sum;
            self.cell_cursor[cid] = sum;
            sum += self.cell_counts[cid];
        }
        self.cell_offsets[self.cell_counts.len()] = sum;

        if self.sorted_indices.len() != n {
            self.sorted_indices.resize(n, 0);
        }
        for (idx, p) in self.particles.iter().enumerate() {
            let (cx, cy, cz) = self.cell_coords(p.pos);
            let cid = Self::flat_cell(cx, cy, cz, dims);
            let dst = self.cell_cursor[cid];
            self.sorted_indices[dst] = idx;
            self.cell_cursor[cid] = dst + 1;
        }
    }

    /// Cap nhat 1 buoc SPH da luong (Rayon): chon giua DFSPH (Bender & Koschier) hoac WCSPH co dien.
    pub fn step(&mut self, dt: Real, env: &Environment) {
        if !self.enabled || self.particles.is_empty() {
            return;
        }
        match self.solver_mode {
            SphSolverMode::Dfsph => self.step_dfsph(dt, env),
            SphSolverMode::Wcsph => self.step_wcsph(dt, env),
        }
    }

    fn compute_density_and_alpha(&mut self) {
        let h = self.smoothing_h;
        let h2 = h * h;
        let poly6_coeff = 315.0 / (64.0 * PI * h.powi(9));
        let spiky_grad_coeff = -45.0 / (PI * h.powi(6));
        let dims = self.grid_dims;
        let origin = self.grid_origin;
        let inv_h = 1.0 / h;
        let pmass = self.particle_mass;
        let rho0 = self.rest_density;
        let n = self.particles.len();

        if self.densities_buf.len() != n {
            self.densities_buf.resize(n, (rho0, 0.0));
        }
        if self.alpha_buf.len() != n {
            self.alpha_buf.resize(n, 0.0);
        }

        let particles = &self.particles;
        let offsets = &self.cell_offsets;
        let sorted = &self.sorted_indices;

        self.densities_buf
            .par_iter_mut()
            .zip(self.alpha_buf.par_iter_mut())
            .enumerate()
            .for_each(|(i, (dens_out, alpha_out))| {
                let pi = particles[i].pos;
                let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                    .clamp(0, (dims[0] - 1) as isize) as usize;
                let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                    .clamp(0, (dims[1] - 1) as isize) as usize;
                let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                    .clamp(0, (dims[2] - 1) as isize) as usize;

                let x0 = cx.saturating_sub(1);
                let x1 = (cx + 1).min(dims[0] - 1);
                let y0 = cy.saturating_sub(1);
                let y1 = (cy + 1).min(dims[1] - 1);
                let z0 = cz.saturating_sub(1);
                let z1 = (cz + 1).min(dims[2] - 1);

                let mut rho = 0.0_f32;
                let mut sum_grad = vector![0.0, 0.0, 0.0];
                let mut sum_grad_sq = 0.0_f32;

                for nx in x0..=x1 {
                    for ny in y0..=y1 {
                        for nz in z0..=z1 {
                            let cid = (nx * dims[1] + ny) * dims[2] + nz;
                            let start = offsets[cid];
                            let end = offsets[cid + 1];
                            for &j in &sorted[start..end] {
                                let r_vec = pi - particles[j].pos;
                                let r2 = r_vec.norm_squared();
                                if r2 < h2 {
                                    let diff = h2 - r2;
                                    rho += pmass * poly6_coeff * diff * diff * diff;
                                    if i != j && r2 > 1e-8 {
                                        let r = r2.sqrt();
                                        let hr = h - r;
                                        let g_w = (r_vec / r) * (pmass * spiky_grad_coeff * hr * hr);
                                        sum_grad += g_w;
                                        sum_grad_sq += g_w.norm_squared();
                                    }
                                }
                            }
                        }
                    }
                }

                let rho_clamped = rho.max(rho0 * 0.65);
                let denom = (sum_grad.norm_squared() + sum_grad_sq).max(1e4);
                *dens_out = (rho_clamped, 0.0);
                *alpha_out = (rho_clamped / denom).min(1.0e-3);
            });

        for i in 0..n {
            self.particles[i].density = self.densities_buf[i].0;
        }
    }

    fn apply_dfsph_pressure_impulse(&mut self, dt: Real) {
        let h = self.smoothing_h;
        let h2 = h * h;
        let spiky_grad_coeff = -45.0 / (PI * h.powi(6));
        let dims = self.grid_dims;
        let origin = self.grid_origin;
        let inv_h = 1.0 / h;
        let pmass = self.particle_mass;
        let n = self.particles.len();

        if self.delta_v_buf.len() != n {
            self.delta_v_buf.resize(n, vector![0.0, 0.0, 0.0]);
        }

        {
            let particles = &self.particles;
            let offsets = &self.cell_offsets;
            let sorted = &self.sorted_indices;
            let kappa = &self.kappa_buf;

            self.delta_v_buf
                .par_iter_mut()
                .enumerate()
                .for_each(|(i, dv_out)| {
                    let pi = particles[i].pos;
                    let ki = kappa[i] / particles[i].density.max(100.0);
                    let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                        .clamp(0, (dims[0] - 1) as isize) as usize;
                    let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                        .clamp(0, (dims[1] - 1) as isize) as usize;
                    let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                        .clamp(0, (dims[2] - 1) as isize) as usize;

                    let x0 = cx.saturating_sub(1);
                    let x1 = (cx + 1).min(dims[0] - 1);
                    let y0 = cy.saturating_sub(1);
                    let y1 = (cy + 1).min(dims[1] - 1);
                    let z0 = cz.saturating_sub(1);
                    let z1 = (cz + 1).min(dims[2] - 1);

                    let mut sum = vector![0.0, 0.0, 0.0];
                    for nx in x0..=x1 {
                        for ny in y0..=y1 {
                            for nz in z0..=z1 {
                                let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                let start = offsets[cid];
                                let end = offsets[cid + 1];
                                for &j in &sorted[start..end] {
                                    if i == j {
                                        continue;
                                    }
                                    let kj = kappa[j] / particles[j].density.max(100.0);
                                    let k_sum = ki + kj;
                                    if k_sum <= 1e-12 {
                                        continue;
                                    }
                                    let r_vec = pi - particles[j].pos;
                                    let r2 = r_vec.norm_squared();
                                    if r2 > 1e-8 && r2 < h2 {
                                        let r = r2.sqrt();
                                        let hr = h - r;
                                        let grad_w = (r_vec / r) * (spiky_grad_coeff * hr * hr);
                                        sum += grad_w * (pmass * k_sum);
                                    }
                                }
                            }
                        }
                    }

                    let mut dv = -sum * dt;
                    let max_dv = 1.6_f32;
                    let nrm = dv.norm();
                    if nrm > max_dv {
                        dv *= max_dv / nrm;
                    }
                    *dv_out = dv;
                });
        }

        self.particles
            .par_iter_mut()
            .zip(self.delta_v_buf.par_iter())
            .for_each(|(p, &dv)| {
                p.vel += dv;
                let sp = p.vel.norm();
                if sp > 12.0 {
                    p.vel *= 12.0 / sp;
                }
            });
    }

    /// Divergence-Free SPH (Bender & Koschier 2015/2017):
    /// 1) Non-pressure forces (gravity + viscosity + cohesion surface tension)
    /// 2) Constant Density projection (`rho* -> rho0`)
    /// 3) Position advection + boundary reflection
    /// 4) Divergence-Free velocity projection (`Drho/Dt -> 0`)
    fn step_dfsph(&mut self, dt: Real, env: &Environment) {
        let safe_dt = dt.clamp(1e-4, 0.012);
        self.rebuild_spatial_grid();
        self.compute_density_and_alpha();

        let h = self.smoothing_h;
        let h2 = h * h;
        let spiky_grad_coeff = -45.0 / (PI * h.powi(6));
        let visc_lap_coeff = 45.0 / (PI * h.powi(6));
        let dims = self.grid_dims;
        let origin = self.grid_origin;
        let inv_h = 1.0 / h;
        let pmass = self.particle_mass;
        let rho0 = self.rest_density;
        let visc = self.viscosity;
        let tension = self.surface_tension;
        let eff_g = env.effective_gravity();
        let n = self.particles.len();

        if self.accels_buf.len() != n {
            self.accels_buf.resize(n, vector![0.0, 0.0, 0.0]);
        }
        if self.kappa_buf.len() != n {
            self.kappa_buf.resize(n, 0.0);
        }

        // 1. Non-pressure accelerations: gravity + viscosity + gentle cohesion surface tension
        {
            let particles = &self.particles;
            let offsets = &self.cell_offsets;
            let sorted = &self.sorted_indices;

            self.accels_buf
                .par_iter_mut()
                .enumerate()
                .for_each(|(i, acc_out)| {
                    let pi = particles[i].pos;
                    let vi = particles[i].vel;
                    let rho_i = particles[i].density;

                    let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                        .clamp(0, (dims[0] - 1) as isize) as usize;
                    let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                        .clamp(0, (dims[1] - 1) as isize) as usize;
                    let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                        .clamp(0, (dims[2] - 1) as isize) as usize;

                    let x0 = cx.saturating_sub(1);
                    let x1 = (cx + 1).min(dims[0] - 1);
                    let y0 = cy.saturating_sub(1);
                    let y1 = (cy + 1).min(dims[1] - 1);
                    let z0 = cz.saturating_sub(1);
                    let z1 = (cz + 1).min(dims[2] - 1);

                    let mut f_visc = vector![0.0, 0.0, 0.0];
                    let mut f_cohesion = vector![0.0, 0.0, 0.0];

                    for nx in x0..=x1 {
                        for ny in y0..=y1 {
                            for nz in z0..=z1 {
                                let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                let start = offsets[cid];
                                let end = offsets[cid + 1];
                                for &j in &sorted[start..end] {
                                    if i == j {
                                        continue;
                                    }
                                    let r_vec = pi - particles[j].pos;
                                    let r2 = r_vec.norm_squared();
                                    if r2 > 1e-8 && r2 < h2 {
                                        let r = r2.sqrt();
                                        let hr = h - r;
                                        let lap_w = visc_lap_coeff * hr;
                                        f_visc += (particles[j].vel - vi)
                                            * (visc * pmass / particles[j].density * lap_w);
                                        if tension > 1e-4 && r > h * 0.45 {
                                            let w_coh = (h - r) / h;
                                            f_cohesion -= (r_vec / r) * (tension * w_coh * w_coh);
                                        }
                                    }
                                }
                            }
                        }
                    }

                    *acc_out = eff_g + f_visc / rho_i + f_cohesion;
                });
        }

        // Predict intermediate velocities v* = v + dt * a_non_p
        self.particles
            .par_iter_mut()
            .zip(self.accels_buf.par_iter())
            .for_each(|(p, &acc)| {
                p.vel += acc * safe_dt;
                p.pressure = 0.0;
            });

        // 2. Constant Density Solver (DFSPH Loop 1: enforce rho* <= rho0)
        let mut dens_iters = 0usize;
        let mut avg_err_pct = 0.0_f32;
        let mut p_sq_sum = 0.0_f32;
        let inv_dt2 = 1.0 / (safe_dt * safe_dt);
        let max_d_iters = self.max_density_iters.clamp(1, 16);

        for iter in 0..max_d_iters {
            dens_iters = iter + 1;
            {
                let particles = &self.particles;
                let offsets = &self.cell_offsets;
                let sorted = &self.sorted_indices;
                let alphas = &self.alpha_buf;

                self.kappa_buf
                    .par_iter_mut()
                    .enumerate()
                    .for_each(|(i, k_out)| {
                        let pi = particles[i].pos;
                        let vi = particles[i].vel;
                        let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                            .clamp(0, (dims[0] - 1) as isize) as usize;
                        let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                            .clamp(0, (dims[1] - 1) as isize) as usize;
                        let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                            .clamp(0, (dims[2] - 1) as isize) as usize;

                        let x0 = cx.saturating_sub(1);
                        let x1 = (cx + 1).min(dims[0] - 1);
                        let y0 = cy.saturating_sub(1);
                        let y1 = (cy + 1).min(dims[1] - 1);
                        let z0 = cz.saturating_sub(1);
                        let z1 = (cz + 1).min(dims[2] - 1);

                        let mut drho_dt = 0.0_f32;
                        for nx in x0..=x1 {
                            for ny in y0..=y1 {
                                for nz in z0..=z1 {
                                    let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                    let start = offsets[cid];
                                    let end = offsets[cid + 1];
                                    for &j in &sorted[start..end] {
                                        if i == j {
                                            continue;
                                        }
                                        let r_vec = pi - particles[j].pos;
                                        let r2 = r_vec.norm_squared();
                                        if r2 > 1e-8 && r2 < h2 {
                                            let r = r2.sqrt();
                                            let hr = h - r;
                                            let grad_w = (r_vec / r) * (spiky_grad_coeff * hr * hr);
                                            drho_dt += pmass * (vi - particles[j].vel).dot(&grad_w);
                                        }
                                    }
                                }
                            }
                        }

                        let rho_star = particles[i].density + safe_dt * drho_dt;
                        let excess = (rho_star - rho0).max(0.0);
                        // Relaxation factor 0.55 keeps Jacobi DFSPH rock-stable across dt
                        *k_out = (0.55 * excess * alphas[i] * inv_dt2).min(45_000.0);
                    });
            }

            let mut err_sum = 0.0_f32;
            p_sq_sum = 0.0;
            for i in 0..n {
                let k = self.kappa_buf[i];
                self.particles[i].pressure += k;
                p_sq_sum += k * k;
                let excess = (self.particles[i].density - rho0).max(0.0);
                err_sum += excess / rho0;
            }
            avg_err_pct = (err_sum / n.max(1) as f32) * 100.0;

            self.apply_dfsph_pressure_impulse(safe_dt);
            if iter >= 1 && avg_err_pct < 0.25 {
                break;
            }
        }

        // 3. Advect positions + tank walls
        let pool_min = self.pool_min;
        let pool_max = self.pool_max;
        let wall_bounce = 0.18_f32;
        let pad = 0.055_f32;

        self.particles.par_iter_mut().for_each(|p| {
            p.pos += p.vel * safe_dt;
            if p.pos.y < pool_min.y + pad {
                p.pos.y = pool_min.y + pad;
                if p.vel.y < 0.0 {
                    p.vel.y = -p.vel.y * wall_bounce;
                }
                p.vel.x *= 0.985;
                p.vel.z *= 0.985;
            }
            if p.pos.x < pool_min.x + pad {
                p.pos.x = pool_min.x + pad;
                if p.vel.x < 0.0 {
                    p.vel.x = -p.vel.x * wall_bounce;
                }
            } else if p.pos.x > pool_max.x - pad {
                p.pos.x = pool_max.x - pad;
                if p.vel.x > 0.0 {
                    p.vel.x = -p.vel.x * wall_bounce;
                }
            }
            if p.pos.z < pool_min.z + pad {
                p.pos.z = pool_min.z + pad;
                if p.vel.z < 0.0 {
                    p.vel.z = -p.vel.z * wall_bounce;
                }
            } else if p.pos.z > pool_max.z - pad {
                p.pos.z = pool_max.z - pad;
                if p.vel.z > 0.0 {
                    p.vel.z = -p.vel.z * wall_bounce;
                }
            }
        });

        // 4. Divergence-Free Velocity Solver (DFSPH Loop 2: enforce Drho/Dt = 0 at new positions!)
        self.rebuild_spatial_grid();
        self.compute_density_and_alpha();

        let mut div_iters = 0usize;
        let mut max_div_v = 0.0_f32;
        let inv_dt = 1.0 / safe_dt;
        let max_v_iters = self.max_div_iters.clamp(1, 12);

        for iter in 0..max_v_iters {
            div_iters = iter + 1;
            {
                let particles = &self.particles;
                let offsets = &self.cell_offsets;
                let sorted = &self.sorted_indices;
                let alphas = &self.alpha_buf;

                self.kappa_buf
                    .par_iter_mut()
                    .enumerate()
                    .for_each(|(i, kv_out)| {
                        // Only enforce divergence-free on compressed/interior particles to keep free surface smooth
                        if particles[i].density < rho0 * 0.90 {
                            *kv_out = 0.0;
                            return;
                        }
                        let pi = particles[i].pos;
                        let vi = particles[i].vel;
                        let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                            .clamp(0, (dims[0] - 1) as isize) as usize;
                        let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                            .clamp(0, (dims[1] - 1) as isize) as usize;
                        let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                            .clamp(0, (dims[2] - 1) as isize) as usize;

                        let x0 = cx.saturating_sub(1);
                        let x1 = (cx + 1).min(dims[0] - 1);
                        let y0 = cy.saturating_sub(1);
                        let y1 = (cy + 1).min(dims[1] - 1);
                        let z0 = cz.saturating_sub(1);
                        let z1 = (cz + 1).min(dims[2] - 1);

                        let mut drho_dt = 0.0_f32;
                        for nx in x0..=x1 {
                            for ny in y0..=y1 {
                                for nz in z0..=z1 {
                                    let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                    let start = offsets[cid];
                                    let end = offsets[cid + 1];
                                    for &j in &sorted[start..end] {
                                        if i == j {
                                            continue;
                                        }
                                        let r_vec = pi - particles[j].pos;
                                        let r2 = r_vec.norm_squared();
                                        if r2 > 1e-8 && r2 < h2 {
                                            let r = r2.sqrt();
                                            let hr = h - r;
                                            let grad_w = (r_vec / r) * (spiky_grad_coeff * hr * hr);
                                            drho_dt += pmass * (vi - particles[j].vel).dot(&grad_w);
                                        }
                                    }
                                }
                            }
                        }

                        let pos_div = drho_dt.max(0.0);
                        *kv_out = (0.50 * pos_div * alphas[i] * inv_dt).min(30_000.0);
                    });
            }

            let mut sum_kv = 0.0_f32;
            max_div_v = 0.0;
            for &kv in &self.kappa_buf {
                sum_kv += kv;
                if kv > max_div_v {
                    max_div_v = kv;
                }
            }
            self.apply_dfsph_pressure_impulse(safe_dt);
            if sum_kv / (n.max(1) as f32) < 0.08 {
                break;
            }
        }

        self.last_density_iters = dens_iters;
        self.last_div_iters = div_iters;
        self.avg_density_err_pct = avg_err_pct;
        self.max_div_v = max_div_v / rho0;
        self.pressure_rms_pa = (p_sq_sum / n.max(1) as f32).sqrt();
    }

    /// Cap nhat 1 buoc WCSPH co dien (Poly6 density + linear EoS + Spiky pressure + Viscosity Laplacian)
    fn step_wcsph(&mut self, dt: Real, env: &Environment) {

        self.rebuild_spatial_grid();

        let h = self.smoothing_h;
        let h2 = h * h;
        let poly6_coeff = 315.0 / (64.0 * PI * h.powi(9));
        let spiky_grad_coeff = -45.0 / (PI * h.powi(6));
        let visc_lap_coeff = 45.0 / (PI * h.powi(6));

        let dims = self.grid_dims;
        let origin = self.grid_origin;
        let inv_h = 1.0 / h;
        let pmass = self.particle_mass;
        let rho0 = self.rest_density;
        let stiff = self.stiffness;
        let visc = self.viscosity;

        let n = self.particles.len();
        if self.densities_buf.len() != n {
            self.densities_buf.resize(n, (rho0, 0.0));
        }
        if self.accels_buf.len() != n {
            self.accels_buf.resize(n, vector![0.0, 0.0, 0.0]);
        }

        // 1. Song song (Rayon): tinh mat do & ap suat
        {
            let particles = &self.particles;
            let offsets = &self.cell_offsets;
            let sorted = &self.sorted_indices;

            self.densities_buf
                .par_iter_mut()
                .enumerate()
                .for_each(|(i, out)| {
                    let pi = particles[i].pos;
                    let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                        .clamp(0, (dims[0] - 1) as isize) as usize;
                    let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                        .clamp(0, (dims[1] - 1) as isize) as usize;
                    let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                        .clamp(0, (dims[2] - 1) as isize) as usize;

                    let x0 = cx.saturating_sub(1);
                    let x1 = (cx + 1).min(dims[0] - 1);
                    let y0 = cy.saturating_sub(1);
                    let y1 = (cy + 1).min(dims[1] - 1);
                    let z0 = cz.saturating_sub(1);
                    let z1 = (cz + 1).min(dims[2] - 1);

                    let mut rho = 0.0_f32;
                    for nx in x0..=x1 {
                        for ny in y0..=y1 {
                            for nz in z0..=z1 {
                                let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                let start = offsets[cid];
                                let end = offsets[cid + 1];
                                for &j in &sorted[start..end] {
                                    let r2 = (pi - particles[j].pos).norm_squared();
                                    if r2 < h2 {
                                        let diff = h2 - r2;
                                        rho += pmass * poly6_coeff * diff * diff * diff;
                                    }
                                }
                            }
                        }
                    }

                    let rho_clamped = rho.max(rho0 * 0.55);
                    let pressure = (stiff * (rho_clamped - rho0)).max(0.0);
                    *out = (rho_clamped, pressure);
                });
        }

        let mut err_sum = 0.0_f32;
        let mut p_sq_sum = 0.0_f32;
        for i in 0..n {
            self.particles[i].density = self.densities_buf[i].0;
            self.particles[i].pressure = self.densities_buf[i].1;
            err_sum += (self.particles[i].density - rho0).max(0.0) / rho0;
            p_sq_sum += self.particles[i].pressure * self.particles[i].pressure;
        }
        self.last_density_iters = 1;
        self.last_div_iters = 0;
        self.avg_density_err_pct = (err_sum / n.max(1) as f32) * 100.0;
        self.max_div_v = 0.0;
        self.pressure_rms_pa = (p_sq_sum / n.max(1) as f32).sqrt();

        // 2. Song song (Rayon): tinh luc ap suat + do nhot + trong luc
        let eff_g = env.effective_gravity();
        {
            let particles = &self.particles;
            let offsets = &self.cell_offsets;
            let sorted = &self.sorted_indices;

            self.accels_buf
                .par_iter_mut()
                .enumerate()
                .for_each(|(i, acc_out)| {
                    let pi = particles[i].pos;
                    let vi = particles[i].vel;
                    let rho_i = particles[i].density;
                    let press_i = particles[i].pressure;

                    let cx = (((pi.x - origin.x) * inv_h).floor() as isize)
                        .clamp(0, (dims[0] - 1) as isize) as usize;
                    let cy = (((pi.y - origin.y) * inv_h).floor() as isize)
                        .clamp(0, (dims[1] - 1) as isize) as usize;
                    let cz = (((pi.z - origin.z) * inv_h).floor() as isize)
                        .clamp(0, (dims[2] - 1) as isize) as usize;

                    let x0 = cx.saturating_sub(1);
                    let x1 = (cx + 1).min(dims[0] - 1);
                    let y0 = cy.saturating_sub(1);
                    let y1 = (cy + 1).min(dims[1] - 1);
                    let z0 = cz.saturating_sub(1);
                    let z1 = (cz + 1).min(dims[2] - 1);

                    let mut f_press = vector![0.0, 0.0, 0.0];
                    let mut f_visc = vector![0.0, 0.0, 0.0];

                    for nx in x0..=x1 {
                        for ny in y0..=y1 {
                            for nz in z0..=z1 {
                                let cid = (nx * dims[1] + ny) * dims[2] + nz;
                                let start = offsets[cid];
                                let end = offsets[cid + 1];
                                for &j in &sorted[start..end] {
                                    if i == j {
                                        continue;
                                    }
                                    let r_vec = pi - particles[j].pos;
                                    let r2 = r_vec.norm_squared();
                                    if r2 > 1e-8 && r2 < h2 {
                                        let r = r2.sqrt();
                                        let rho_j = particles[j].density;
                                        let press_j = particles[j].pressure;
                                        let p_avg = (press_i + press_j) * 0.5;
                                        let hr = h - r;
                                        let grad_w = spiky_grad_coeff * hr * hr;
                                        f_press += -(r_vec / r) * (pmass * p_avg / rho_j) * grad_w;

                                        let lap_w = visc_lap_coeff * hr;
                                        f_visc += (particles[j].vel - vi)
                                            * (visc * pmass / rho_j * lap_w);
                                    }
                                }
                            }
                        }
                    }

                    *acc_out = eff_g + (f_press + f_visc) / rho_i;
                });
        }

        // 3. Song song (Rayon): tich phan vi tri + phan xa thanh be nuoc
        let pool_min = self.pool_min;
        let pool_max = self.pool_max;
        let wall_bounce = 0.30_f32;
        let pad = 0.055_f32;

        self.particles
            .par_iter_mut()
            .zip(self.accels_buf.par_iter())
            .for_each(|(p, &acc)| {
                p.vel += acc * dt;
                let sp = p.vel.norm();
                if sp > 13.0 {
                    p.vel *= 13.0 / sp;
                }
                p.pos += p.vel * dt;

                if p.pos.y < pool_min.y + pad {
                    p.pos.y = pool_min.y + pad;
                    if p.vel.y < 0.0 {
                        p.vel.y = -p.vel.y * wall_bounce;
                    }
                    p.vel.x *= 0.985;
                    p.vel.z *= 0.985;
                }
                if p.pos.x < pool_min.x + pad {
                    p.pos.x = pool_min.x + pad;
                    if p.vel.x < 0.0 {
                        p.vel.x = -p.vel.x * wall_bounce;
                    }
                } else if p.pos.x > pool_max.x - pad {
                    p.pos.x = pool_max.x - pad;
                    if p.vel.x > 0.0 {
                        p.vel.x = -p.vel.x * wall_bounce;
                    }
                }
                if p.pos.z < pool_min.z + pad {
                    p.pos.z = pool_min.z + pad;
                    if p.vel.z < 0.0 {
                        p.vel.z = -p.vel.z * wall_bounce;
                    }
                } else if p.pos.z > pool_max.z - pad {
                    p.pos.z = pool_max.z - pad;
                    if p.vel.z > 0.0 {
                        p.vel.z = -p.vel.z * wall_bounce;
                    }
                }
            });
    }

    /// Tuong tac hai chieu FSI giua chat long SPH va vat ran:
    /// - Luc day Ac-si-met trong nuoc (1000 kg/m^3) + luc can thuy dong luc
    /// - Truyen xung luc phan hoi sang hat nuoc lan can tao song & tia nuoc ban
    pub fn couple_rigid_body(
        &mut self,
        rb: &mut RigidBody,
        radius: Real,
        dt: Real,
        env: &Environment,
    ) -> Vector<Real> {
        if !self.enabled || !rb.is_enabled() {
            return vector![0.0, 0.0, 0.0];
        }

        let pos = *rb.translation();
        let vel = *rb.linvel();
        let interact_r = radius + self.particle_spacing * 0.85;

        if pos.x < self.pool_min.x - interact_r
            || pos.x > self.pool_max.x + interact_r
            || pos.z < self.pool_min.z - interact_r
            || pos.z > self.pool_max.z + interact_r
            || pos.y > self.pool_max.y + 0.9
        {
            return vector![0.0, 0.0, 0.0];
        }

        let mut nearby_count = 0usize;
        let mut avg_fluid_vel = vector![0.0, 0.0, 0.0];
        let mut splash_reaction = vector![0.0, 0.0, 0.0];
        let interact_r2 = interact_r * interact_r;

        for p in &mut self.particles {
            let diff = p.pos - pos;
            let dist2 = diff.norm_squared();
            if dist2 < interact_r2 {
                let dist = dist2.sqrt();
                nearby_count += 1;
                avg_fluid_vel += p.vel;

                let overlap = interact_r - dist;
                let dir = if dist > 1e-4 {
                    diff / dist
                } else {
                    vector![0.0, 1.0, 0.0]
                };

                let v_rel = vel - p.vel;
                let push_speed = (overlap * 16.0 + v_rel.norm() * 0.6).min(10.0);
                let delta_v_fluid = dir * (push_speed * dt * 20.0) + vel * (dt * 4.5);
                p.vel += delta_v_fluid;
                p.pos += dir * (overlap * 0.35);

                splash_reaction -= delta_v_fluid * (self.particle_mass / dt) * 0.02;
            }
        }

        if nearby_count == 0 {
            return vector![0.0, 0.0, 0.0];
        }

        avg_fluid_vel /= nearby_count as Real;
        // Quy chuan ty le ngap theo mat do hat thuc te cua luoi SPH
        let expected_full =
            ((4.0 / 3.0) * PI * interact_r.powi(3) / self.particle_spacing.powi(3)).max(4.0);
        let submergence = (nearby_count as Real / (expected_full * 0.55)).clamp(0.0, 1.0);
        let volume = (4.0 / 3.0) * PI * radius.powi(3);
        let area = PI * radius * radius;
        let eff_g = env.effective_gravity();

        let f_buoy = -self.rest_density * volume * submergence * eff_g;

        let v_rel = vel - avg_fluid_vel;
        let sp = v_rel.norm();
        let f_hydro_drag = if sp > 1e-4 {
            -0.5 * self.rest_density * 0.55 * area * submergence * sp * v_rel
        } else {
            vector![0.0, 0.0, 0.0]
        };

        let total_f = f_buoy + f_hydro_drag + splash_reaction;
        rb.add_force(total_f, true);
        self.fluid_drag_energy_j += (-f_hydro_drag.dot(&vel) * dt).max(0.0);
        total_f
    }

    /// Tuong tac hai chieu FSI giua chat long SPH va bong mem XPBD
    pub fn couple_soft_body(&mut self, soft: &mut XpbdSoftBody, dt: Real, env: &Environment) {
        if !self.enabled || !soft.enabled {
            return;
        }
        let c = soft.center();
        if c.x < self.pool_min.x - 0.5
            || c.x > self.pool_max.x + 0.5
            || c.z < self.pool_min.z - 0.5
            || c.z > self.pool_max.z + 0.5
            || c.y > self.pool_max.y + 0.9
        {
            return;
        }

        let interact_r = self.particle_spacing * 1.15;
        let interact_r2 = interact_r * interact_r;
        let eff_g = env.effective_gravity();
        let vol_per_node = ((4.0 / 3.0) * PI * soft.radius.powi(3)) / soft.positions.len() as Real;

        for idx in 0..soft.positions.len() {
            let pos = soft.positions[idx];
            let vel = soft.velocities[idx];
            let mut hits = 0usize;
            for p in &mut self.particles {
                let diff = p.pos - pos;
                let dist2 = diff.norm_squared();
                if dist2 < interact_r2 {
                    let dist = dist2.sqrt();
                    hits += 1;
                    let dir = if dist > 1e-4 {
                        diff / dist
                    } else {
                        vector![0.0, 1.0, 0.0]
                    };
                    p.vel += dir * ((interact_r - dist) * 12.0 * dt * 16.0) + vel * (dt * 3.5);
                }
            }
            if hits > 0 {
                let sub = (hits as Real / 5.0).clamp(0.0, 1.0);
                let f_buoy = -self.rest_density * vol_per_node * sub * eff_g;
                let f_drag = -vel * (1.8 * sub);
                soft.velocities[idx] += (f_buoy + f_drag) * soft.inv_masses[idx] * dt;
            }
        }
    }
}
