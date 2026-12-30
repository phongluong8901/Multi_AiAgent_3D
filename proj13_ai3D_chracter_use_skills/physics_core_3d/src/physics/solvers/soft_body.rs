use rapier3d::prelude::*;
use std::f32::consts::PI;

use crate::physics::environment::Environment;

#[derive(Clone, Debug)]
struct DistanceConstraint {
    i: usize,
    j: usize,
    rest_len: Real,
    initial_len: Real,
}

#[derive(Clone, Debug)]
struct VolumeConstraint {
    t: [usize; 4],
    rest_vol: Real,
}

/// Vat the bien dang dan hoi - deo 3D su dung XPBD (Extended Position-Based Dynamics)
/// gom 13 hat (1 tam + 12 dinh khoi 20 mat), 42 rang buoc khoang cach dan hoi-deo
/// va 20 rang buoc bao toan the tich tu dien.
pub struct XpbdSoftBody {
    pub enabled: bool,
    pub positions: Vec<Vector<Real>>,
    pub prev_positions: Vec<Vector<Real>>,
    pub velocities: Vec<Vector<Real>>,
    pub inv_masses: Vec<Real>,
    pub triangles: Vec<[usize; 3]>,
    dist_constraints: Vec<DistanceConstraint>,
    vol_constraints: Vec<VolumeConstraint>,

    pub radius: Real,
    pub total_mass: Real,
    /// Do cung dan hoi (compliance = 1 / stiffness)
    pub stiffness: Real,
    /// Nguong bien dang deo (strain > yield_strain -> bien dang vinh vien mot phan)
    pub plastic_yield_strain: Real,
    /// Ty le luu bien dang deo (0 = dan hoi hoan toan, 0.5 = deo nhieu)
    pub plasticity: Real,
    pub friction: Real,

    pub max_deformation: Real,
    pub plastic_strain_avg: Real,
    pub last_drag_force: Vector<Real>,
}

impl XpbdSoftBody {
    pub fn new(
        center: Vector<Real>,
        radius: Real,
        total_mass: Real,
        initial_vel: Vector<Real>,
        stiffness: Real,
        plastic_yield_strain: Real,
        plasticity: Real,
        enabled: bool,
    ) -> Self {
        let phi = (1.0 + 5.0_f32.sqrt()) * 0.5;
        let raw_verts: [(Real, Real, Real); 12] = [
            (-1.0, phi, 0.0),
            (1.0, phi, 0.0),
            (-1.0, -phi, 0.0),
            (1.0, -phi, 0.0),
            (0.0, -1.0, phi),
            (0.0, 1.0, phi),
            (0.0, -1.0, -phi),
            (0.0, 1.0, -phi),
            (phi, 0.0, -1.0),
            (phi, 0.0, 1.0),
            (-phi, 0.0, -1.0),
            (-phi, 0.0, 1.0),
        ];

        let mut positions = Vec::with_capacity(13);
        positions.push(center); // index 0: tam khoi cau
        for (x, y, z) in raw_verts {
            let dir = vector![x, y, z].normalize();
            positions.push(center + dir * radius);
        }

        let n = positions.len();
        let node_mass = (total_mass / n as Real).max(0.005);
        let inv_masses = vec![1.0 / node_mass; n];
        let velocities = vec![initial_vel; n];
        let prev_positions = positions.clone();

        // 20 mat tam giac cua icosahedron (chi so +1 vi 0 la tam)
        let raw_faces: [[usize; 3]; 20] = [
            [1, 12, 6],
            [1, 6, 2],
            [1, 2, 8],
            [1, 8, 11],
            [1, 11, 12],
            [2, 6, 10],
            [6, 12, 5],
            [12, 11, 3],
            [11, 8, 7],
            [8, 2, 9],
            [4, 10, 5],
            [4, 5, 3],
            [4, 3, 7],
            [4, 7, 9],
            [4, 9, 10],
            [5, 10, 6],
            [3, 5, 12],
            [7, 3, 11],
            [9, 7, 8],
            [10, 9, 2],
        ];

        let mut triangles = Vec::with_capacity(20);
        let mut vol_constraints = Vec::with_capacity(20);
        for mut f in raw_faces {
            let v0 = positions[f[0]];
            let v1 = positions[f[1]];
            let v2 = positions[f[2]];
            let normal = (v1 - v0).cross(&(v2 - v0));
            if normal.dot(&(v0 - center)) < 0.0 {
                f.swap(1, 2);
            }
            triangles.push(f);

            let t = [0, f[0], f[1], f[2]];
            let rest_vol = Self::signed_tet_volume(&positions, t).abs().max(1e-6);
            vol_constraints.push(VolumeConstraint { t, rest_vol });
        }

        // Thu thap 30 canh be mat + 12 thanh huong tam (khong trung lap)
        let mut edges: Vec<(usize, usize)> = Vec::new();
        for f in &triangles {
            for &(a, b) in &[(f[0], f[1]), (f[1], f[2]), (f[2], f[0])] {
                let pair = if a < b { (a, b) } else { (b, a) };
                if !edges.contains(&pair) {
                    edges.push(pair);
                }
            }
        }
        for i in 1..13 {
            edges.push((0, i));
        }

        let dist_constraints = edges
            .into_iter()
            .map(|(i, j)| {
                let len = (positions[j] - positions[i]).norm();
                DistanceConstraint {
                    i,
                    j,
                    rest_len: len,
                    initial_len: len,
                }
            })
            .collect();

        Self {
            enabled,
            positions,
            prev_positions,
            velocities,
            inv_masses,
            triangles,
            dist_constraints,
            vol_constraints,
            radius,
            total_mass,
            stiffness,
            plastic_yield_strain,
            plasticity,
            friction: 0.72,
            max_deformation: 0.0,
            plastic_strain_avg: 0.0,
            last_drag_force: vector![0.0, 0.0, 0.0],
        }
    }

    fn signed_tet_volume(pos: &[Vector<Real>], t: [usize; 4]) -> Real {
        let e1 = pos[t[1]] - pos[t[0]];
        let e2 = pos[t[2]] - pos[t[0]];
        let e3 = pos[t[3]] - pos[t[0]];
        e1.dot(&e2.cross(&e3)) / 6.0
    }

    pub fn center(&self) -> Vector<Real> {
        let sum = self
            .positions
            .iter()
            .fold(vector![0.0, 0.0, 0.0], |acc, p| acc + *p);
        sum / self.positions.len() as Real
    }

    pub fn average_velocity(&self) -> Vector<Real> {
        let sum = self
            .velocities
            .iter()
            .fold(vector![0.0, 0.0, 0.0], |acc, v| acc + *v);
        sum / self.velocities.len() as Real
    }

    pub fn kinetic_energy(&self) -> Real {
        let mut ke = 0.0;
        for i in 0..self.positions.len() {
            let m = 1.0 / self.inv_masses[i];
            ke += 0.5 * m * self.velocities[i].norm_squared();
        }
        ke
    }

    pub fn potential_energy(&self, g_mag: Real) -> Real {
        let mut pe = 0.0;
        for i in 0..self.positions.len() {
            let m = 1.0 / self.inv_masses[i];
            pe += m * g_mag * self.positions[i].y.max(0.0);
        }
        pe
    }

    pub fn step(
        &mut self,
        dt: Real,
        time: Real,
        env: &Environment,
        wall_x: Option<Real>,
    ) -> (Real, Real) {
        if !self.enabled {
            return (0.0, 0.0);
        }

        let n = self.positions.len();
        let eff_g = env.effective_gravity();
        let center_pos = self.center();
        let local_rho = env.air_density_at(center_pos.y);
        let local_wind = env.sample_wind_at(center_pos, time);

        let mut aero_work = 0.0;
        let mut fric_heat = 0.0;
        let mut total_drag = vector![0.0, 0.0, 0.0];

        // 1. Du doan vi tri (semi-implicit) voi trong luc, khi dong hoc & thuy dong luc san nuoc
        let surf = env.ground_surface.spec();
        let vol_node = ((4.0 / 3.0) * PI * self.radius.powi(3)) / n as Real;
        let area_per_node = (PI * self.radius * self.radius) / n as Real;
        for i in 0..n {
            self.prev_positions[i] = self.positions[i];
            let m = 1.0 / self.inv_masses[i];
            let mut ext_force = m * eff_g;

            if local_rho > 0.0 {
                if env.enable_buoyancy {
                    ext_force += -local_rho * vol_node * eff_g;
                }
                if env.enable_drag || env.enable_wind {
                    let v_rel = if env.enable_drag {
                        self.velocities[i] - local_wind
                    } else {
                        -local_wind
                    };
                    let sp = v_rel.norm();
                    if sp > 1e-4 {
                        let fd = -0.5 * local_rho * 0.47 * area_per_node * sp * v_rel;
                        ext_force += fd;
                        total_drag += fd;
                        aero_work += -fd.dot(&self.velocities[i]) * dt;
                    }
                }
            }

            // Thuy dong luc neu dang o dia hinh San Nuoc nong (ShallowWater)
            if surf.water_depth_m > 0.0 && self.positions[i].y < surf.water_depth_m {
                let sub = ((surf.water_depth_m - self.positions[i].y) / 0.08).clamp(0.0, 1.0);
                if env.enable_buoyancy {
                    ext_force += -surf.water_density_kg_m3 * vol_node * sub * eff_g;
                }
                let sp = self.velocities[i].norm();
                if sp > 1e-4 {
                    let fw = -0.5 * surf.water_density_kg_m3 * 0.65 * area_per_node * sub * sp * self.velocities[i]
                        - 2.2 * m * sub * self.velocities[i];
                    ext_force += fw;
                }
            }

            self.velocities[i] += (ext_force * self.inv_masses[i]) * dt;
            self.positions[i] += self.velocities[i] * dt;
        }
        self.last_drag_force = total_drag;

        // 2. Giai rang buoc XPBD (4 vong lap moi buoc 2ms -> on dinh tuyet doi)
        let alpha_dist = 1.0 / (self.stiffness.max(20.0) * dt * dt);
        let alpha_vol = 1.0 / ((self.stiffness * 8.0).max(150.0) * dt * dt);

        let mut max_strain: Real = 0.0;
        for _iter in 0..4 {
            // 2a. Rang buoc khoang cach dan hoi - deo
            for c in &mut self.dist_constraints {
                let diff = self.positions[c.j] - self.positions[c.i];
                let len = diff.norm();
                if len < 1e-6 {
                    continue;
                }

                // Bien dang deo vinh vien neu vuot nguong plastic_yield_strain
                let strain = (len - c.rest_len).abs() / c.initial_len.max(1e-5);
                if strain > max_strain {
                    max_strain = strain;
                }
                if self.plasticity > 0.0 && strain > self.plastic_yield_strain {
                    let excess = (len - c.rest_len)
                        * (1.0 - self.plastic_yield_strain / strain)
                        * (self.plasticity * 0.15);
                    c.rest_len = (c.rest_len + excess)
                        .clamp(c.initial_len * 0.55, c.initial_len * 1.45);
                }

                let c_val = len - c.rest_len;
                let w_sum = self.inv_masses[c.i] + self.inv_masses[c.j];
                let lambda = -c_val / (w_sum + alpha_dist);
                let corr = (diff / len) * lambda;

                self.positions[c.i] -= corr * self.inv_masses[c.i];
                self.positions[c.j] += corr * self.inv_masses[c.j];
            }

            // 2b. Rang buoc bao toan the tich tu dien (chong xep phang, phinh ngang tu nhien)
            for vc in &self.vol_constraints {
                let [i0, i1, i2, i3] = vc.t;
                let p0 = self.positions[i0];
                let p1 = self.positions[i1];
                let p2 = self.positions[i2];
                let p3 = self.positions[i3];

                let vol = Self::signed_tet_volume(&self.positions, vc.t);
                let c_val = vol - vc.rest_vol;

                let g1 = (p2 - p0).cross(&(p3 - p0)) / 6.0;
                let g2 = (p3 - p0).cross(&(p1 - p0)) / 6.0;
                let g3 = (p1 - p0).cross(&(p2 - p0)) / 6.0;
                let g0 = -(g1 + g2 + g3);

                let denom = self.inv_masses[i0] * g0.norm_squared()
                    + self.inv_masses[i1] * g1.norm_squared()
                    + self.inv_masses[i2] * g2.norm_squared()
                    + self.inv_masses[i3] * g3.norm_squared()
                    + alpha_vol;

                if denom > 1e-10 {
                    let lambda = -c_val / denom;
                    self.positions[i0] += g0 * (lambda * self.inv_masses[i0]);
                    self.positions[i1] += g1 * (lambda * self.inv_masses[i1]);
                    self.positions[i2] += g2 * (lambda * self.inv_masses[i2]);
                    self.positions[i3] += g3 * (lambda * self.inv_masses[i3]);
                }
            }

            // 2c. Va cham mat san & tuong chan (ma sat & do mem theo dia hinh mat san)
            let eff_surf_fric = (self.friction * surf.friction / 0.78).clamp(0.02, 1.0);
            for i in 0..n {
                if self.positions[i].y < 0.01 {
                    self.positions[i].y = 0.01;
                    if env.enable_friction {
                        let dx = self.positions[i].x - self.prev_positions[i].x;
                        let dz = self.positions[i].z - self.prev_positions[i].z;
                        let damp = (1.0 - eff_surf_fric * 0.28 - surf.surface_damping * 0.02)
                            .clamp(0.25, 0.995);
                        self.positions[i].x = self.prev_positions[i].x + dx * damp;
                        self.positions[i].z = self.prev_positions[i].z + dz * damp;
                    }
                }
                if let Some(wx) = wall_x {
                    if self.positions[i].x > wx - 0.02
                        && self.positions[i].y < 4.2
                        && self.positions[i].z.abs() < 2.6
                    {
                        self.positions[i].x = wx - 0.02;
                    }
                }
            }
        }

        // 3. Cap nhat van toc + giam chan noi bo nhe (nhot dan hoi)
        let internal_damp = 0.9992;
        for i in 0..n {
            let v_before = self.velocities[i];
            let v_new = ((self.positions[i] - self.prev_positions[i]) / dt) * internal_damp;
            let m = 1.0 / self.inv_masses[i];
            let ke_loss = 0.5 * m * (v_before.norm_squared() - v_new.norm_squared());
            if ke_loss > 0.0 && self.positions[i].y <= 0.02 {
                fric_heat += ke_loss;
            }
            self.velocities[i] = v_new;
        }

        self.max_deformation = self.max_deformation.max(max_strain);
        let p_sum: Real = self
            .dist_constraints
            .iter()
            .map(|c| (c.rest_len - c.initial_len).abs() / c.initial_len.max(1e-5))
            .sum();
        self.plastic_strain_avg = p_sum / self.dist_constraints.len().max(1) as Real;

        (aero_work, fric_heat)
    }
}
