//! RoboCAD Studio v7.2 — Zero-Dependency Multi-Threaded Rust Native Compute Core.
//!
//! Exports a clean C ABI loaded by `engines/rust_accel.py` via `ctypes`:
//!   1. `robocad_rust_info`   — ABI version & available hardware parallelism
//!   2. `lbm_d2q9_solve_f64`  — Multi-threaded LBM D2Q9 Navier-Stokes CFD solver
//!   3. `pcb_astar_route_i32` — Flat-array 2-layer obstacle-avoiding PCB A* router
//!   4. `lidar_raycast_f64`   — High-throughput 2D LiDAR ray-segment batch raycaster

use std::cmp::Ordering;
use std::collections::BinaryHeap;
use std::slice;
use std::thread;

const ABI_VERSION: i32 = 720;

const CX: [i32; 9] = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const CY: [i32; 9] = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const OPP: [usize; 9] = [0, 3, 4, 1, 2, 7, 8, 5, 6];
const W: [f64; 9] = [
    4.0 / 9.0,
    1.0 / 9.0,
    1.0 / 9.0,
    1.0 / 9.0,
    1.0 / 9.0,
    1.0 / 36.0,
    1.0 / 36.0,
    1.0 / 36.0,
    1.0 / 36.0,
];

#[no_mangle]
pub extern "C" fn robocad_rust_info(out_threads: *mut i32) -> i32 {
    let threads = thread::available_parallelism()
        .map(|n| n.get() as i32)
        .unwrap_or(1);
    if !out_threads.is_null() {
        unsafe {
            *out_threads = threads;
        }
    }
    ABI_VERSION
}

#[inline(always)]
fn feq_i(i: usize, rho: f64, ux: f64, uy: f64) -> f64 {
    let cu = (CX[i] as f64) * ux + (CY[i] as f64) * uy;
    let usq = ux * ux + uy * uy;
    W[i] * rho * (1.0 + 3.0 * cu + 4.5 * cu * cu - 1.5 * usq)
}

/// Multi-threaded 2D Lattice-Boltzmann (D2Q9 BGK) Navier-Stokes CFD solver.
/// Layout: row-major `[y * nx + x]`, distributions `[y * nx * 9 + x * 9 + i]`.
/// Returns 0 on success, negative on invalid arguments.
#[no_mangle]
pub extern "C" fn lbm_d2q9_solve_f64(
    nx_i: i32,
    ny_i: i32,
    steps_i: i32,
    u_in: f64,
    tau: f64,
    obs_ptr: *const u8,
    out_speed_ptr: *mut f64,
    out_cp_ptr: *mut f64,
    out_vort_ptr: *mut f64,
    out_cd_ptr: *mut f64,
    out_cl_ptr: *mut f64,
) -> i32 {
    if nx_i < 16 || ny_i < 12 || steps_i < 1 {
        return -1;
    }
    if obs_ptr.is_null()
        || out_speed_ptr.is_null()
        || out_cp_ptr.is_null()
        || out_vort_ptr.is_null()
        || out_cd_ptr.is_null()
        || out_cl_ptr.is_null()
    {
        return -2;
    }

    let nx = nx_i as usize;
    let ny = ny_i as usize;
    let steps = steps_i as usize;
    let n_cells = nx * ny;
    let row_stride = nx * 9;
    let omega = 1.0 / tau.max(0.54);
    let u_safe = u_in.max(1e-4).min(0.14);

    let obs = unsafe { slice::from_raw_parts(obs_ptr, n_cells) };
    let out_speed = unsafe { slice::from_raw_parts_mut(out_speed_ptr, n_cells) };
    let out_cp = unsafe { slice::from_raw_parts_mut(out_cp_ptr, n_cells) };
    let out_vort = unsafe { slice::from_raw_parts_mut(out_vort_ptr, n_cells) };

    let mut f_curr = vec![0.0f64; n_cells * 9];
    let mut f_next = vec![0.0f64; n_cells * 9];

    // Initialize equilibrium uniform flow with slight vertical perturbation for vortex shedding
    for y in 0..ny {
        let pert = 0.002 * (2.0 * std::f64::consts::PI * (y as f64) / (ny as f64)).sin();
        for x in 0..nx {
            let ci = y * nx + x;
            let (ux0, uy0) = if obs[ci] != 0 { (0.0, 0.0) } else { (u_safe, pert) };
            let base = ci * 9;
            for i in 0..9 {
                f_curr[base + i] = feq_i(i, 1.0, ux0, uy0);
            }
        }
    }

    let n_threads = thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1)
        .min(8)
        .max(1);
    let rows_per_chunk = (ny + n_threads - 1) / n_threads;

    let mut drag_acc = 0.0f64;
    let mut lift_acc = 0.0f64;
    let mut avg_samples = 0usize;
    let sample_start = steps.saturating_sub(40);

    // Pull-scheme LBM D2Q9: single cache-hot loop for small/medium grids (avoids OS thread-spawn overhead)
    // and multi-threaded row-chunking for large grids (>= 25k cells).
    for step in 0..steps {
        let collect_forces = step >= sample_start;
        let step_forces: (f64, f64) = if n_threads > 1 && n_cells >= 25_000 {
            thread::scope(|s| {
                let f_read = &f_curr;
                let mut handles = Vec::with_capacity(n_threads);
                for (t_idx, next_chunk) in f_next.chunks_mut(rows_per_chunk * row_stride).enumerate() {
                    let y0 = t_idx * rows_per_chunk;
                    let chunk_rows = next_chunk.len() / row_stride;
                    handles.push(s.spawn(move || {
                        let mut fx_local = 0.0f64;
                        let mut fy_local = 0.0f64;
                        for dy in 0..chunk_rows {
                            let y = y0 + dy;
                            let out_row = &mut next_chunk[dy * row_stride..(dy + 1) * row_stride];
                            for x in 0..nx {
                                let ci = y * nx + x;
                                // Pull pre-streamed populations
                                let mut g = [0.0f64; 9];
                                for i in 0..9 {
                                    let px_i = x as i32 - CX[i];
                                    let py_i = y as i32 - CY[i];
                                    let px = if px_i < 0 {
                                        0
                                    } else if px_i >= nx_i {
                                        nx - 2
                                    } else {
                                        px_i as usize
                                    };
                                    let py = if py_i < 0 {
                                        0
                                    } else if py_i >= ny_i {
                                        ny - 1
                                    } else {
                                        py_i as usize
                                    };
                                    g[i] = f_read[(py * nx + px) * 9 + i];
                                }

                                // Bounce-back on solid obstacle cells
                                if obs[ci] != 0 {
                                    let out_base = x * 9;
                                    out_row[out_base] = g[0];
                                    for i in 1..9 {
                                        let opp = OPP[i];
                                        out_row[out_base + i] = g[opp];
                                        if collect_forces {
                                            fx_local += g[i] * (CX[i] as f64) - g[opp] * (CX[opp] as f64);
                                            fy_local += g[i] * (CY[i] as f64) - g[opp] * (CY[opp] as f64);
                                        }
                                    }
                                    continue;
                                }

                                // Macroscopic rho, ux, uy
                                let rho = g[0] + g[1] + g[2] + g[3] + g[4] + g[5] + g[6] + g[7] + g[8];
                                let (rho_v, ux, uy) = if x == 0 {
                                    let r_in = (g[0] + g[2] + g[4] + 2.0 * (g[3] + g[6] + g[7]))
                                        / (1.0 - u_safe).max(1e-6);
                                    (r_in, u_safe, 0.0)
                                } else {
                                    let r_s = rho.max(0.2);
                                    let vx = (g[1] - g[3] + g[5] - g[6] - g[7] + g[8]) / r_s;
                                    let vy = (g[2] - g[4] + g[5] + g[6] - g[7] - g[8]) / r_s;
                                    (rho, vx, vy)
                                };

                                // BGK collision
                                let out_base = x * 9;
                                for i in 0..9 {
                                    let feq = feq_i(i, rho_v, ux, uy);
                                    out_row[out_base + i] = g[i] - omega * (g[i] - feq);
                                }
                            }
                        }
                        (fx_local, fy_local)
                    }));
                }
                let mut fx_sum = 0.0f64;
                let mut fy_sum = 0.0f64;
                for h in handles {
                    if let Ok((fx, fy)) = h.join() {
                        fx_sum += fx;
                        fy_sum += fy;
                    }
                }
                (fx_sum, fy_sum)
            })
        } else {
            let mut fx_sum = 0.0f64;
            let mut fy_sum = 0.0f64;
            for y in 0..ny {
                for x in 0..nx {
                    let ci = y * nx + x;
                    let mut g = [0.0f64; 9];
                    for i in 0..9 {
                        let px = (x as i32 - CX[i]).clamp(0, nx_i - 1) as usize;
                        let py = (y as i32 - CY[i]).clamp(0, ny_i - 1) as usize;
                        g[i] = f_curr[(py * nx + px) * 9 + i];
                    }
                    let base = ci * 9;
                    if obs[ci] != 0 {
                        f_next[base] = g[0];
                        for i in 1..9 {
                            let opp = OPP[i];
                            f_next[base + i] = g[opp];
                            if collect_forces {
                                fx_sum += g[i] * (CX[i] as f64) - g[opp] * (CX[opp] as f64);
                                fy_sum += g[i] * (CY[i] as f64) - g[opp] * (CY[opp] as f64);
                            }
                        }
                        continue;
                    }
                    let rho = (g[0] + g[1] + g[2] + g[3] + g[4] + g[5] + g[6] + g[7] + g[8]).max(0.2);
                    let (rho_v, ux, uy) = if x == 0 {
                        (
                            (g[0] + g[2] + g[4] + 2.0 * (g[3] + g[6] + g[7])) / (1.0 - u_safe).max(1e-6),
                            u_safe,
                            0.0,
                        )
                    } else {
                        (
                            rho,
                            (g[1] - g[3] + g[5] - g[6] - g[7] + g[8]) / rho,
                            (g[2] - g[4] + g[5] + g[6] - g[7] - g[8]) / rho,
                        )
                    };
                    for i in 0..9 {
                        f_next[base + i] = g[i] - omega * (g[i] - feq_i(i, rho_v, ux, uy));
                    }
                }
            }
            (fx_sum, fy_sum)
        };

        // Top / Bottom free-slip walls on f_next
        for x in 0..nx {
            let b_bot = x * 9;
            f_next[b_bot + 2] = f_next[b_bot + 4];
            f_next[b_bot + 5] = f_next[b_bot + 8];
            f_next[b_bot + 6] = f_next[b_bot + 7];
            let b_top = ((ny - 1) * nx + x) * 9;
            f_next[b_top + 4] = f_next[b_top + 2];
            f_next[b_top + 7] = f_next[b_top + 6];
            f_next[b_top + 8] = f_next[b_top + 5];
        }

        if collect_forces {
            drag_acc += step_forces.0.abs();
            lift_acc += step_forces.1;
            avg_samples += 1;
        }
        std::mem::swap(&mut f_curr, &mut f_next);
    }

    // Compute final macroscopic ux, uy, rho, speed, Cp & vorticity
    let mut ux_arr = vec![0.0f64; n_cells];
    let mut uy_arr = vec![0.0f64; n_cells];
    let p_inf = 1.0 / 3.0;
    let q_lat = (0.5 * u_safe * u_safe).max(1e-8);

    for ci in 0..n_cells {
        if obs[ci] != 0 {
            out_speed[ci] = 0.0;
            out_cp[ci] = 0.0;
            continue;
        }
        let b = ci * 9;
        let g0 = f_curr[b];
        let g1 = f_curr[b + 1];
        let g2 = f_curr[b + 2];
        let g3 = f_curr[b + 3];
        let g4 = f_curr[b + 4];
        let g5 = f_curr[b + 5];
        let g6 = f_curr[b + 6];
        let g7 = f_curr[b + 7];
        let g8 = f_curr[b + 8];
        let rho = (g0 + g1 + g2 + g3 + g4 + g5 + g6 + g7 + g8).max(0.2);
        let vx = (g1 - g3 + g5 - g6 - g7 + g8) / rho;
        let vy = (g2 - g4 + g5 + g6 - g7 - g8) / rho;
        ux_arr[ci] = vx;
        uy_arr[ci] = vy;
        out_speed[ci] = ((vx * vx + vy * vy).sqrt() / u_safe).min(3.0);
        out_cp[ci] = (((rho - 1.0) * p_inf) / q_lat).clamp(-2.2, 1.5);
    }

    for y in 0..ny {
        let ym = y.saturating_sub(1);
        let yp = (y + 1).min(ny - 1);
        let dy_span = ((yp - ym) as f64).max(1.0);
        for x in 0..nx {
            let ci = y * nx + x;
            if obs[ci] != 0 {
                out_vort[ci] = 0.0;
                continue;
            }
            let xm = x.saturating_sub(1);
            let xp = (x + 1).min(nx - 1);
            let dx_span = ((xp - xm) as f64).max(1.0);
            let duy_dx = (uy_arr[y * nx + xp] - uy_arr[y * nx + xm]) / dx_span;
            let dux_dy = (ux_arr[yp * nx + x] - ux_arr[ym * nx + x]) / dy_span;
            out_vort[ci] = (((duy_dx - dux_dy) / u_safe) * 4.0).clamp(-3.0, 3.0);
        }
    }

    let mut obs_h_max = 2usize;
    for x in 0..nx {
        let mut h = 0usize;
        for y in 0..ny {
            if obs[y * nx + x] != 0 {
                h += 1;
            }
        }
        if h > obs_h_max {
            obs_h_max = h;
        }
    }

    let (cd, cl) = if avg_samples > 0 {
        let denom = (0.5 * u_safe * u_safe * (obs_h_max as f64)).max(1e-6);
        let raw_cd = (drag_acc / (avg_samples as f64)) / denom;
        let raw_cl = (lift_acc / (avg_samples as f64)) / denom;
        ((raw_cd * 0.22).clamp(0.25, 2.4), (raw_cl * 0.12).clamp(-1.2, 1.2))
    } else {
        (0.85, 0.0)
    };

    unsafe {
        *out_cd_ptr = cd;
        *out_cl_ptr = cl;
    }
    0
}

// ---------- Kernel 2: Flat-Array 2-Layer PCB Grid A* Router ----------

#[derive(Copy, Clone)]
struct AStarNode {
    f: f32,
    g: f32,
    idx: usize,
}

impl PartialEq for AStarNode {
    fn eq(&self, other: &Self) -> bool {
        self.f == other.f && self.idx == other.idx
    }
}
impl Eq for AStarNode {}

impl Ord for AStarNode {
    fn cmp(&self, other: &Self) -> Ordering {
        other.f.partial_cmp(&self.f).unwrap_or(Ordering::Equal)
    }
}
impl PartialOrd for AStarNode {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Returns path length (> 0) if found, 0 if no path, negative on invalid pointers.
#[no_mangle]
pub extern "C" fn pcb_astar_route_i32(
    max_x_i: i32,
    max_y_i: i32,
    gx1_i: i32,
    gy1_i: i32,
    gx2_i: i32,
    gy2_i: i32,
    occ_f_ptr: *const u8,
    occ_b_ptr: *const u8,
    max_expansions_i: i32,
    out_x_ptr: *mut i32,
    out_y_ptr: *mut i32,
    out_layer_ptr: *mut i32,
    max_out_len_i: i32,
) -> i32 {
    if max_x_i < 4 || max_y_i < 4 || max_out_len_i < 4 {
        return -1;
    }
    if occ_f_ptr.is_null()
        || occ_b_ptr.is_null()
        || out_x_ptr.is_null()
        || out_y_ptr.is_null()
        || out_layer_ptr.is_null()
    {
        return -2;
    }

    let w = max_x_i as usize;
    let h = max_y_i as usize;
    let n_xy = w * h;
    let n_states = n_xy * 2;
    let occ_f = unsafe { slice::from_raw_parts(occ_f_ptr, n_xy) };
    let occ_b = unsafe { slice::from_raw_parts(occ_b_ptr, n_xy) };

    let gx1 = gx1_i.clamp(1, max_x_i - 2) as usize;
    let gy1 = gy1_i.clamp(1, max_y_i - 2) as usize;
    let gx2 = gx2_i.clamp(1, max_x_i - 2) as usize;
    let gy2 = gy2_i.clamp(1, max_y_i - 2) as usize;
    let max_exp = max_expansions_i.max(100) as usize;

    let encode = |x: usize, y: usize, l: usize| -> usize { l * n_xy + y * w + x };
    let start = encode(gx1, gy1, 0);

    let mut g_score = vec![f32::INFINITY; n_states];
    let mut came_from = vec![-1i32; n_states];
    let mut heap = BinaryHeap::with_capacity(256);

    g_score[start] = 0.0;
    let h0 = ((gx2 as i32 - gx1 as i32).abs() + (gy2 as i32 - gy1 as i32).abs()) as f32;
    heap.push(AStarNode { f: h0, g: 0.0, idx: start });

    let mut found: Option<usize> = None;
    let mut expansions = 0usize;
    let dirs: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];

    while let Some(cur) = heap.pop() {
        expansions += 1;
        if expansions > max_exp {
            break;
        }
        if cur.g > g_score[cur.idx] + 1e-4 {
            continue;
        }
        let cl = cur.idx / n_xy;
        let rem = cur.idx % n_xy;
        let cy = rem / w;
        let cx = rem % w;
        if cx == gx2 && cy == gy2 {
            found = Some(cur.idx);
            break;
        }

        for &(dx, dy) in &dirs {
            let nx_i = cx as i32 + dx;
            let ny_i = cy as i32 + dy;
            if nx_i < 1 || nx_i >= max_x_i - 1 || ny_i < 1 || ny_i >= max_y_i - 1 {
                continue;
            }
            let nx = nx_i as usize;
            let ny = ny_i as usize;
            let is_end = (nx == gx2 && ny == gy2) || (nx == gx1 && ny == gy1);
            if !is_end {
                let xy = ny * w + nx;
                if (cl == 0 && occ_f[xy] != 0) || (cl == 1 && occ_b[xy] != 0) {
                    continue;
                }
            }
            let dir_bias = if (cl == 0 && dy == 0) || (cl == 1 && dx == 0) { 0.0f32 } else { 0.35f32 };
            let ng = cur.g + 1.0 + dir_bias;
            let nxt = encode(nx, ny, cl);
            if ng < g_score[nxt] {
                g_score[nxt] = ng;
                came_from[nxt] = cur.idx as i32;
                let hh = ((gx2 as i32 - nx_i).abs() + (gy2 as i32 - ny_i).abs()) as f32;
                heap.push(AStarNode { f: ng + hh, g: ng, idx: nxt });
            }
        }

        // Layer-change via
        let nl = 1 - cl;
        let xy = cy * w + cx;
        let is_end = (cx == gx2 && cy == gy2) || (cx == gx1 && cy == gy1);
        let blocked = if nl == 1 { occ_b[xy] != 0 } else { occ_f[xy] != 0 };
        if is_end || !blocked {
            let ng = cur.g + 3.2;
            let nxt = encode(cx, cy, nl);
            if ng < g_score[nxt] {
                g_score[nxt] = ng;
                came_from[nxt] = cur.idx as i32;
                let hh = ((gx2 as i32 - cx as i32).abs() + (gy2 as i32 - cy as i32).abs()) as f32;
                heap.push(AStarNode { f: ng + hh, g: ng, idx: nxt });
            }
        }
    }

    let end_idx = match found {
        Some(v) => v,
        None => return 0,
    };

    let mut path_rev = Vec::with_capacity(128);
    let mut cur_i = end_idx as i32;
    while cur_i >= 0 {
        path_rev.push(cur_i as usize);
        if (cur_i as usize) == start {
            break;
        }
        cur_i = came_from[cur_i as usize];
    }
    path_rev.reverse();

    let cap = max_out_len_i as usize;
    let count = path_rev.len().min(cap);
    let out_x = unsafe { slice::from_raw_parts_mut(out_x_ptr, count) };
    let out_y = unsafe { slice::from_raw_parts_mut(out_y_ptr, count) };
    let out_l = unsafe { slice::from_raw_parts_mut(out_layer_ptr, count) };
    for (k, &st) in path_rev.iter().take(count).enumerate() {
        let l = st / n_xy;
        let rem = st % n_xy;
        out_x[k] = (rem % w) as i32;
        out_y[k] = (rem / w) as i32;
        out_l[k] = l as i32;
    }
    count as i32
}

// ---------- Kernel 3: SIMD-Friendly 2D LiDAR Batch Raycaster ----------

#[no_mangle]
pub extern "C" fn lidar_raycast_f64(
    ox: f64,
    oy: f64,
    yaw: f64,
    angles_rel_ptr: *const f64,
    num_rays_i: i32,
    segs_ptr: *const f64,
    num_segs_i: i32,
    max_range_m: f64,
    out_ranges_ptr: *mut f64,
) -> i32 {
    if num_rays_i < 1 || num_segs_i < 0 {
        return -1;
    }
    if angles_rel_ptr.is_null() || out_ranges_ptr.is_null() || (num_segs_i > 0 && segs_ptr.is_null()) {
        return -2;
    }
    let num_rays = num_rays_i as usize;
    let num_segs = num_segs_i as usize;
    let angles = unsafe { slice::from_raw_parts(angles_rel_ptr, num_rays) };
    let segs = if num_segs > 0 {
        unsafe { slice::from_raw_parts(segs_ptr, num_segs * 4) }
    } else {
        &[]
    };
    let out = unsafe { slice::from_raw_parts_mut(out_ranges_ptr, num_rays) };

    for r in 0..num_rays {
        let ang = angles[r] + yaw;
        let dx = ang.cos();
        let dy = ang.sin();
        let mut best = max_range_m;

        for s in 0..num_segs {
            let b = s * 4;
            let x1 = segs[b];
            let y1 = segs[b + 1];
            let sx = segs[b + 2] - x1;
            let sy = segs[b + 3] - y1;
            let denom = dx * sy - dy * sx;
            if denom.abs() <= 1e-8 {
                continue;
            }
            let qx = x1 - ox;
            let qy = y1 - oy;
            let t = (qx * sy - qy * sx) / denom;
            if t < 0.0 || t >= best {
                continue;
            }
            let u = (qx * dy - qy * dx) / denom;
            if u >= 0.0 && u <= 1.0 {
                best = t;
            }
        }
        out[r] = best.clamp(0.05, max_range_m);
    }
    0
}
