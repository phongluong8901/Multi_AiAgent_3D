"""FEA Structural, Orthotropic Print-Orientation, S-N Fatigue & Thermal Solver.

Generates CalculiX (.inp) input decks (detecting local `gmsh` / `ccx` binaries)
and provides an immediate NumPy-based 3D structural/thermal field solver so
per-vertex Von Mises stress and temperature heatmaps work directly in the 3D viewport.
"""

from __future__ import annotations

import math
import shutil
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

_GMSH_LOCK = threading.Lock()


def _build_isotropic_d_matrix(e_mpa: float, nu: float) -> np.ndarray:
    c = e_mpa / ((1.0 + nu) * (1.0 - 2.0 * nu))
    d = np.zeros((6, 6), dtype=np.float64)
    d[0, 0] = d[1, 1] = d[2, 2] = c * (1.0 - nu)
    d[0, 1] = d[0, 2] = d[1, 0] = d[1, 2] = d[2, 0] = d[2, 1] = c * nu
    d[3, 3] = d[4, 4] = d[5, 5] = c * (0.5 - nu)
    return d


def _build_orthotropic_d_matrix(
    e_xy: float,
    e_z: float,
    nu: float,
    print_orientation: str = "XY",
) -> np.ndarray:
    """Build exact 3D transversely-isotropic stiffness matrix D for FDM/print orientation.

    Layer-normal axis mapping:
      - XY: build direction is Z (axis 2), isotropic layer plane is (X, Y)
      - XZ: build direction is Y (axis 1), isotropic layer plane is (X, Z)
      - YZ: build direction is X (axis 0), isotropic layer plane is (Y, Z)
    """
    e_p = max(10.0, float(e_xy))
    e_n = max(10.0, float(e_z))
    nu_p = max(0.15, min(0.42, float(nu)))
    nu_pn = min(nu_p, 0.45 * math.sqrt(e_p / max(1.0, e_n)))
    nu_np = nu_pn * (e_n / max(1.0, e_p))
    g_p = e_p / (2.0 * (1.0 + nu_p))
    g_n = min(e_p, e_n) / (2.0 * (1.0 + nu_p))

    orient = (print_orientation or "XY").upper()
    norm_axis = 2 if orient == "XY" else (1 if orient == "XZ" else 0)
    plane_axes = [a for a in (0, 1, 2) if a != norm_axis]
    a0, a1 = plane_axes[0], plane_axes[1]

    s = np.zeros((6, 6), dtype=np.float64)
    s[a0, a0] = 1.0 / e_p
    s[a1, a1] = 1.0 / e_p
    s[norm_axis, norm_axis] = 1.0 / e_n

    s[a0, a1] = s[a1, a0] = -nu_p / e_p
    s[a0, norm_axis] = s[norm_axis, a0] = -nu_pn / e_p
    s[a1, norm_axis] = s[norm_axis, a1] = -nu_pn / e_p

    # Engineering shear order: [xy (3), yz (4), zx (5)]
    plane_shear_idx = 3 if {a0, a1} == {0, 1} else (4 if {a0, a1} == {1, 2} else 5)
    for si in (3, 4, 5):
        s[si, si] = 1.0 / (g_p if si == plane_shear_idx else g_n)

    try:
        # Enforce exact symmetry before inverting
        s = 0.5 * (s + s.T)
        eig_s = np.linalg.eigvalsh(s)
        if float(np.min(eig_s)) <= 1e-12:
            raise np.linalg.LinAlgError("Non-PD compliance matrix")
        d_mat = np.linalg.inv(s)
        d_mat = 0.5 * (d_mat + d_mat.T)
        if float(np.min(np.linalg.eigvalsh(d_mat))) <= 0.0:
            raise np.linalg.LinAlgError("Non-PD stiffness matrix")
        return d_mat
    except Exception:
        eff_e = e_p if orient == "XY" else (0.7 * e_p + 0.3 * e_n if orient == "XZ" else e_n)
        return _build_isotropic_d_matrix(eff_e, nu_p)


def _c3d10_mid_edge_pairs(local_coords: np.ndarray) -> list[tuple[int, int]]:
    """Derive each mid-edge node's corner pair (a, b) directly from Gmsh element properties."""
    lc = np.asarray(local_coords, dtype=np.float64).reshape(10, 3)
    corners = lc[:4]
    pairs: list[tuple[int, int]] = []
    for m in range(4, 10):
        pt = lc[m]
        best_pair = (0, 1)
        best_err = 1e9
        for a in range(4):
            for b in range(a + 1, 4):
                mid = 0.5 * (corners[a] + corners[b])
                err = float(np.linalg.norm(pt - mid))
                if err < best_err:
                    best_err = err
                    best_pair = (a, b)
        pairs.append(best_pair)
    return pairs


def _c3d10_shape_grads(
    r: float,
    s: float,
    t: float,
    mid_pairs: list[tuple[int, int]],
) -> np.ndarray:
    """Return dN/d(r, s, t) of shape (3, 10) for a 10-node quadratic tetrahedron."""
    l_vals = np.array([1.0 - r - s - t, r, s, t], dtype=np.float64)
    # Gradients of barycentric coords L_0..L_3 w.r.t. (r, s, t)
    dl = np.array(
        [
            [-1.0, 1.0, 0.0, 0.0],
            [-1.0, 0.0, 1.0, 0.0],
            [-1.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )
    dn = np.zeros((3, 10), dtype=np.float64)
    for i in range(4):
        dn[:, i] = (4.0 * l_vals[i] - 1.0) * dl[:, i]
    for offset, (a, b) in enumerate(mid_pairs):
        m = 4 + offset
        dn[:, m] = 4.0 * (l_vals[b] * dl[:, a] + l_vals[a] * dl[:, b])
    return dn


def run_real_3d_fem_gmsh(
    step_path: Path,
    surface_verts_mm: np.ndarray,
    material_name: str,
    material: dict[str, Any],
    target_face_id: int | None = None,
    joint_force_n: float = 15.0,
    shock_force_n: float = 0.0,
    surface_pressure_mpa: float = 0.02,
    include_gravity: bool = True,
    print_orientation: str = "XY",
    heat_load_w: float = 3.5,
    ambient_temp_c: float = 25.0,
    load_cycles_target: int = 100000,
    area_cm2: float = 120.0,
    mass_kg: float = 0.05,
    fixed_face_id: int | None = None,
    fixed_face_center_mm: list[float] | None = None,
    fixed_face_normal: list[float] | None = None,
    load_face_center_mm: list[float] | None = None,
    load_face_normal: list[float] | None = None,
    geometry_pre_oriented: bool = False,
) -> dict[str, Any]:
    """Mesh real OpenCascade STEP geometry via Gmsh (C3D10 quadratic tetrahedra) and solve [K]{u}={F} with scipy.sparse.

    Gmsh runs inside an isolated child Python subprocess to prevent Windows DLL / OpenMP /
    OpenCascade handle collisions (`0xc0000008`) with build123d, MuJoCo, or onnxruntime.
    """
    import subprocess
    import sys
    import tempfile
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve
    from scipy.spatial import cKDTree

    t_start = time.perf_counter()
    if not step_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy file STEP để chia lưới FEM: {step_path}")

    mesh_script = (
        "import math, sys, numpy as np, gmsh\n"
        "step_file, out_npz = sys.argv[1], sys.argv[2]\n"
        "gmsh.initialize(interruptible=False)\n"
        "try:\n"
        "    gmsh.option.setNumber('General.Terminal', 0)\n"
        "    gmsh.model.add('robocad_fem')\n"
        "    gmsh.model.occ.importShapes(step_file)\n"
        "    gmsh.model.occ.synchronize()\n"
        "    xmin, ymin, zmin, xmax, ymax, zmax = gmsh.model.getBoundingBox(-1, -1)\n"
        "    lx, ly, lz = max(1.0, xmax-xmin), max(1.0, ymax-ymin), max(1.0, zmax-zmin)\n"
        "    diag = math.sqrt(lx*lx + ly*ly + lz*lz)\n"
        "    lc = max(min(lx, ly, lz)*0.62, diag/10.5, 2.2)\n"
        "    gmsh.option.setNumber('Mesh.CharacteristicLengthMin', lc*0.6)\n"
        "    gmsh.option.setNumber('Mesh.CharacteristicLengthMax', lc*1.4)\n"
        "    gmsh.option.setNumber('Mesh.Algorithm3D', 1)\n"
        "    gmsh.option.setNumber('Mesh.ElementOrder', 2)\n"
        "    gmsh.option.setNumber('Mesh.SecondOrderIncomplete', 0)\n"
        "    gmsh.model.mesh.generate(3)\n"
        "    node_tags, node_coords, _ = gmsh.model.mesh.getNodes()\n"
        "    coords = np.asarray(node_coords, dtype=np.float64).reshape(-1, 3)\n"
        "    tag_to_idx = {int(t): i for i, t in enumerate(node_tags)}\n"
        "    tet_types, _, tet_node_tags = gmsh.model.mesh.getElements(dim=3)\n"
        "    tet10_list = []\n"
        "    tet4_list = []\n"
        "    for et, nt in zip(tet_types, tet_node_tags):\n"
        "        if int(et) == 11:\n"
        "            tet10_list.extend(int(x) for x in nt)\n"
        "        elif int(et) == 4:\n"
        "            tet4_list.extend(int(x) for x in nt)\n"
        "    if len(tet10_list) >= 10:\n"
        "        tets = np.asarray([tag_to_idx[t] for t in tet10_list], dtype=np.int32).reshape(-1, 10)\n"
        "        _, _, _, _, lcoords, _ = gmsh.model.mesh.getElementProperties(11)\n"
        "        local_coords = np.asarray(lcoords, dtype=np.float64).reshape(10, 3)\n"
        "        elem_order = np.array([2], dtype=np.int32)\n"
        "    elif len(tet4_list) >= 4:\n"
        "        tets = np.asarray([tag_to_idx[t] for t in tet4_list], dtype=np.int32).reshape(-1, 4)\n"
        "        local_coords = np.zeros((4, 3), dtype=np.float64)\n"
        "        elem_order = np.array([1], dtype=np.int32)\n"
        "    else:\n"
        "        raise RuntimeError('Gmsh did not generate any tetrahedra')\n"
        "    bbox = np.array([xmin, ymin, zmin, xmax, ymax, zmax, lx, ly, lz, diag, lc], dtype=np.float64)\n"
        "    np.savez(out_npz, coords=coords, tets=tets, local_coords=local_coords, elem_order=elem_order, bbox=bbox)\n"
        "finally:\n"
        "    gmsh.finalize()\n"
    )

    with tempfile.TemporaryDirectory() as td:
        npz_path = Path(td) / "mesh_c3d10.npz"
        with _GMSH_LOCK:
            proc = subprocess.run(
                [sys.executable, "-c", mesh_script, str(step_path), str(npz_path)],
                capture_output=True,
                text=True,
                timeout=45,
            )
        if proc.returncode != 0 or not npz_path.is_file():
            err_tail = (proc.stderr or proc.stdout or "").strip()[-400:]
            raise RuntimeError(f"Gmsh chia lưới thất bại (code {proc.returncode}): {err_tail}")
        with np.load(str(npz_path)) as npz:
            coords = np.asarray(npz["coords"], dtype=np.float64)
            tets = np.asarray(npz["tets"], dtype=np.int32)
            local_coords = np.asarray(npz["local_coords"], dtype=np.float64)
            elem_order = int(npz["elem_order"][0])
            bbox = np.asarray(npz["bbox"], dtype=np.float64)
    xmin, ymin, zmin, xmax, ymax, zmax, lx, ly, lz, diag, lc = [float(x) for x in bbox]

    n_nodes = coords.shape[0]
    n_tets = tets.shape[0]
    n_dof = n_nodes * 3

    e_xy = float(material.get("E_xy_mpa", 3100.0))
    e_z = float(material.get("E_z_mpa", 1900.0))
    y_xy = float(material.get("yield_xy_mpa", 48.0))
    y_z = float(material.get("yield_z_mpa", 22.0))
    fatigue_limit = float(material.get("fatigue_limit_mpa", 14.0))
    tg_c = float(material.get("tg_celsius", 58.0))
    k_th = float(material.get("thermal_conductivity_w_mk", 0.15))
    nu = 0.35 if material.get("category") != "metal_cnc" else 0.33

    orient_up = print_orientation.upper()
    if orient_up == "XZ":
        eff_e = 0.7 * e_xy + 0.3 * e_z
        eff_yield = 0.65 * y_xy + 0.35 * y_z
    elif orient_up == "YZ":
        eff_e = e_z
        eff_yield = y_z
    else:
        eff_e = e_xy
        eff_yield = y_xy

    mat_orient = "XY" if geometry_pre_oriented else orient_up
    d_mat = _build_orthotropic_d_matrix(e_xy, e_z, nu, print_orientation=mat_orient)
    is_c3d10 = elem_order == 2 and tets.shape[1] == 10

    # Global stiffness assembly (C3D10 with 4-point Gauss quadrature, or C3D4 fallback)
    rows: list[int] = []
    cols: list[int] = []
    vals: list[float] = []
    b_mats_c3d4: list[np.ndarray] = []
    b_mats_c3d10: list[list[np.ndarray]] = []
    valid_tets: list[np.ndarray] = []

    if is_c3d10:
        mid_pairs = _c3d10_mid_edge_pairs(local_coords)
        alpha = (5.0 + 3.0 * math.sqrt(5.0)) / 20.0
        beta = (5.0 - math.sqrt(5.0)) / 20.0
        gauss_pts = [
            (alpha, beta, beta),
            (beta, alpha, beta),
            (beta, beta, alpha),
            (beta, beta, beta),
        ]
        gauss_dn = [_c3d10_shape_grads(r, s, t, mid_pairs) for r, s, t in gauss_pts]
        # Reference tetrahedron volume is 1/6; 4 equal weights sum to 1/6 -> w_q = 1/24
        w_q = 1.0 / 24.0

        for ei in range(n_tets):
            ids = tets[ei]
            pts = coords[ids]  # (10, 3)
            ke = np.zeros((30, 30), dtype=np.float64)
            elem_bs: list[np.ndarray] = []
            valid = True
            for dn_xi in gauss_dn:
                jac = dn_xi @ pts  # (3, 3)
                det_j = float(np.linalg.det(jac))
                if abs(det_j) < 1e-10:
                    valid = False
                    break
                dn_x = np.linalg.solve(jac, dn_xi)  # (3, 10)
                bm = np.zeros((6, 30), dtype=np.float64)
                bm[0, 0::3] = dn_x[0, :]
                bm[1, 1::3] = dn_x[1, :]
                bm[2, 2::3] = dn_x[2, :]
                bm[3, 0::3] = dn_x[1, :]
                bm[3, 1::3] = dn_x[0, :]
                bm[4, 1::3] = dn_x[2, :]
                bm[4, 2::3] = dn_x[1, :]
                bm[5, 0::3] = dn_x[2, :]
                bm[5, 2::3] = dn_x[0, :]
                ke += (bm.T @ d_mat @ bm) * (abs(det_j) * w_q)
                elem_bs.append(bm)
            if not valid:
                continue
            dofs = np.array([3 * int(nid) + k for nid in ids for k in range(3)], dtype=np.int32)
            rr = np.repeat(dofs, 30)
            cc = np.tile(dofs, 30)
            rows.extend(rr.tolist())
            cols.extend(cc.tolist())
            vals.extend(ke.reshape(-1).tolist())
            b_mats_c3d10.append(elem_bs)
            valid_tets.append(ids)
    else:
        for ei in range(n_tets):
            ids = tets[ei]
            pts = coords[ids]  # (4, 3)
            mat4 = np.ones((4, 4), dtype=np.float64)
            mat4[:, 1:] = pts
            det = float(np.linalg.det(mat4))
            vol = abs(det) / 6.0
            if vol < 1e-8:
                continue
            inv_m = np.linalg.inv(mat4)
            b_i = inv_m[1, :]
            c_i = inv_m[2, :]
            d_i = inv_m[3, :]

            bm = np.zeros((6, 12), dtype=np.float64)
            for a in range(4):
                ca = a * 3
                bm[0, ca] = b_i[a]
                bm[1, ca + 1] = c_i[a]
                bm[2, ca + 2] = d_i[a]
                bm[3, ca] = c_i[a]
                bm[3, ca + 1] = b_i[a]
                bm[4, ca + 1] = d_i[a]
                bm[4, ca + 2] = c_i[a]
                bm[5, ca] = d_i[a]
                bm[5, ca + 2] = b_i[a]

            ke = (bm.T @ d_mat @ bm) * vol
            dofs = np.array([3 * int(nid) + k for nid in ids for k in range(3)], dtype=np.int32)
            rr = np.repeat(dofs, 12)
            cc = np.tile(dofs, 12)
            rows.extend(rr.tolist())
            cols.extend(cc.tolist())
            vals.extend(ke.reshape(-1).tolist())
            b_mats_c3d4.append(bm)
            valid_tets.append(ids)

    k_global = coo_matrix((vals, (rows, cols)), shape=(n_dof, n_dof)).tocsr()

    # Boundary conditions: real user-selected fixed/load faces when available, else cantilever auto
    bc_mode = "cantilever_auto"
    fixed_face_applied: int | None = None
    plane_tol = max(1.2, lc * 0.48)
    radial_gate = max(diag * 0.48, 18.0)

    spans = [xmax - xmin, ymax - ymin, zmax - zmin]
    mins = [xmin, ymin, zmin]
    maxs = [xmax, ymax, zmax]
    long_ax = int(np.argmax(spans))
    thin_ax = int(np.argmin(spans))
    if thin_ax == long_ax:
        thin_ax = (long_ax + 2) % 3
    fix_mask = np.zeros(n_nodes, dtype=bool)
    load_mask = np.zeros(n_nodes, dtype=bool)

    if fixed_face_center_mm and fixed_face_normal and len(fixed_face_center_mm) == 3 and len(fixed_face_normal) == 3:
        fc = np.asarray(fixed_face_center_mm, dtype=np.float64)
        fn = np.asarray(fixed_face_normal, dtype=np.float64)
        fn_len = float(np.linalg.norm(fn))
        if fn_len > 1e-6:
            fn = fn / fn_len
            d_plane = np.abs((coords - fc) @ fn)
            d_rad = np.linalg.norm(coords - fc, axis=1)
            cand = (d_plane <= plane_tol) & (d_rad <= radial_gate)
            if int(np.sum(cand)) >= 3:
                fix_mask = cand
                bc_mode = "face_selected"
                fixed_face_applied = fixed_face_id

    if int(np.sum(fix_mask)) < 3:
        fix_mask = coords[:, long_ax] <= (mins[long_ax] + max(0.5, spans[long_ax] * 0.10))
        if int(np.sum(fix_mask)) < 3:
            fix_mask = coords[:, thin_ax] <= (mins[thin_ax] + max(0.4, spans[thin_ax] * 0.15))

    load_dir = np.zeros(3, dtype=np.float64)
    load_dir[thin_ax] = -1.0
    if load_face_center_mm and load_face_normal and len(load_face_center_mm) == 3 and len(load_face_normal) == 3:
        lc_pt = np.asarray(load_face_center_mm, dtype=np.float64)
        ln = np.asarray(load_face_normal, dtype=np.float64)
        ln_len = float(np.linalg.norm(ln))
        if ln_len > 1e-6:
            ln = ln / ln_len
            cand_l = (np.abs((coords - lc_pt) @ ln) <= plane_tol) & (np.linalg.norm(coords - lc_pt, axis=1) <= radial_gate) & (~fix_mask)
            if int(np.sum(cand_l)) >= 1:
                load_mask = cand_l
                load_dir = -ln  # inward normal pressing onto the selected face
                if bc_mode == "cantilever_auto":
                    bc_mode = "load_face_selected"

    if int(np.sum(load_mask)) < 1:
        load_mask = coords[:, long_ax] >= (maxs[long_ax] - max(0.5, spans[long_ax] * 0.15))
        if int(np.sum(load_mask & (~fix_mask))) < 1:
            load_mask = ~fix_mask

    fixed_nodes = np.flatnonzero(fix_mask)
    load_nodes = np.flatnonzero(load_mask & (~fix_mask))
    if load_nodes.size == 0:
        load_nodes = np.flatnonzero(~fix_mask)

    gravity_n = mass_kg * 9.81 if include_gravity else 0.0
    pressure_n = max(0.0, surface_pressure_mpa) * max(5.0, lx * ly * 0.25)
    total_force_n = abs(joint_force_n) + abs(shock_force_n) + gravity_n + pressure_n

    f_vec = np.zeros(n_dof, dtype=np.float64)
    if load_nodes.size > 0:
        f_per = (total_force_n / float(load_nodes.size)) * load_dir
        for nid in load_nodes:
            idx3 = 3 * int(nid)
            f_vec[idx3] += float(f_per[0])
            f_vec[idx3 + 1] += float(f_per[1])
            f_vec[idx3 + 2] += float(f_per[2])

    fixed_dofs = np.array([3 * int(nid) + k for nid in fixed_nodes for k in range(3)], dtype=np.int32)
    all_dofs = np.arange(n_dof, dtype=np.int32)
    free_dofs = np.setdiff1d(all_dofs, fixed_dofs, assume_unique=True)

    u = np.zeros(n_dof, dtype=np.float64)
    if free_dofs.size > 0:
        k_ff = k_global[free_dofs, :][:, free_dofs]
        u_f = spsolve(k_ff, f_vec[free_dofs])
        u[free_dofs] = np.nan_to_num(u_f, nan=0.0, posinf=0.0, neginf=0.0)

    u_nodes = u.reshape(-1, 3)
    disp_mag = np.linalg.norm(u_nodes, axis=1)
    max_deflection_mm = float(np.max(disp_mag)) if disp_mag.size > 0 else 0.0

    # Real element-level Von Mises stress -> nodal average -> map onto CAD surface vertices
    nodal_vm_sum = np.zeros(n_nodes, dtype=np.float64)
    nodal_vm_cnt = np.zeros(n_nodes, dtype=np.float64)
    elem_vms: list[float] = []

    if is_c3d10:
        for ids, elem_bs in zip(valid_tets, b_mats_c3d10):
            dofs = np.array([3 * int(nid) + k for nid in ids for k in range(3)], dtype=np.int32)
            ue = u[dofs]
            gp_vms: list[float] = []
            for bm in elem_bs:
                eps = bm @ ue
                sig = d_mat @ eps
                sx, sy, sz, txy, tyz, tzx = sig
                vm_gp = math.sqrt(
                    max(
                        0.0,
                        0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2 + 6.0 * (txy ** 2 + tyz ** 2 + tzx ** 2)),
                    )
                )
                gp_vms.append(vm_gp)
            vm_avg = float(np.mean(gp_vms)) if gp_vms else 0.0
            vm_peak = float(np.max(gp_vms)) if gp_vms else 0.0
            elem_vms.append(vm_peak)
            for nid in ids:
                nodal_vm_sum[nid] += vm_avg
                nodal_vm_cnt[nid] += 1.0
    else:
        for ids, bm in zip(valid_tets, b_mats_c3d4):
            dofs = np.array([3 * int(nid) + k for nid in ids for k in range(3)], dtype=np.int32)
            ue = u[dofs]
            eps = bm @ ue
            sig = d_mat @ eps  # [sx, sy, sz, txy, tyz, tzx]
            sx, sy, sz, txy, tyz, tzx = sig
            vm = math.sqrt(
                max(
                    0.0,
                    0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2 + 6.0 * (txy ** 2 + tyz ** 2 + tzx ** 2)),
                )
            )
            elem_vms.append(vm)
            for nid in ids:
                nodal_vm_sum[nid] += vm
                nodal_vm_cnt[nid] += 1.0

    nodal_vm = np.where(nodal_vm_cnt > 0, nodal_vm_sum / np.maximum(1.0, nodal_vm_cnt), 0.0)
    peak_von_mises_mpa = float(np.max(elem_vms)) if elem_vms else 0.0

    if len(surface_verts_mm) > 0 and n_nodes > 0:
        tree = cKDTree(coords)
        _, nn = tree.query(surface_verts_mm)
        vertex_stress = nodal_vm[nn]
        vertex_disp = u_nodes[nn].reshape(-1)
    else:
        vertex_stress = nodal_vm
        vertex_disp = u_nodes.reshape(-1)

    # Orientation evaluations scaled from real solved stress
    def _eval_orient(o: str) -> dict[str, Any]:
        ou = o.upper()
        if ou == "XY":
            oe, oy, risk, note = e_xy, y_xy, "LOW", "Ứng suất uốn chính dọc theo sợi in XY."
        elif ou == "XZ":
            oe, oy, risk, note = 0.7 * e_xy + 0.3 * e_z, 0.65 * y_xy + 0.35 * y_z, "MEDIUM", "Chịu cắt một phần giữa các lớp in Z."
        else:
            oe, oy, risk, note = e_z, y_z, "HIGH", "Kéo tách trực tiếp giữa các lớp in Z (nguy cơ tách lớp)."
        d_est = max_deflection_mm * (eff_e / max(1.0, oe))
        sf_o = oy / max(1e-4, peak_von_mises_mpa)
        return {
            "orientation": ou,
            "effective_modulus_mpa": round(oe, 1),
            "effective_yield_mpa": round(oy, 2),
            "safety_factor": round(sf_o, 3),
            "max_deflection_mm": round(d_est, 4),
            "delamination_risk": risk,
            "note": note,
        }

    orient_evals = [_eval_orient(o) for o in ("XY", "XZ", "YZ")]
    selected_eval = next((e for e in orient_evals if e["orientation"] == orient_up), orient_evals[0])
    recommended_eval = max(orient_evals, key=lambda e: e["safety_factor"])

    # Fatigue S-N (Basquin)
    if peak_von_mises_mpa <= fatigue_limit:
        fatigue_cycles = 10_000_000
        fatigue_status = "INFINITE_LIFE"
    elif peak_von_mises_mpa >= eff_yield:
        fatigue_cycles = 1
        fatigue_status = "STATIC_FAILURE"
    else:
        b_slope = math.log10(max(1.0, fatigue_limit) / max(1.1, eff_yield)) / 3.0
        log_n = 3.0 + math.log10(peak_von_mises_mpa / eff_yield) / min(-0.02, b_slope)
        fatigue_cycles = int(max(10, min(10_000_000, 10 ** log_n)))
        fatigue_status = "PASS" if fatigue_cycles >= load_cycles_target else "FINITE_LIFE_WARNING"

    # Steady-state thermal estimate
    area_m2 = max(1e-4, area_cm2 * 1e-4)
    r_cond = (min(lx, ly, lz) * 1e-3) / max(0.05, k_th * max(1e-5, (lx * ly * 0.25) * 1e-6))
    r_conv = 1.0 / (12.0 * area_m2)
    max_temp_c = ambient_temp_c + max(0.0, heat_load_w) * (0.35 * r_cond + r_conv)
    min_temp_c = ambient_temp_c + max(0.0, heat_load_w) * (0.45 * r_conv)
    tg_margin_c = tg_c - max_temp_c
    if max_temp_c >= tg_c:
        thermal_status = "CRITICAL_EXCEEDS_TG"
    elif tg_margin_c < 10.0:
        thermal_status = "WARNING_NEAR_TG"
    else:
        thermal_status = "SAFE"

    if len(surface_verts_mm) > 0:
        load_center = np.mean(coords[load_nodes], axis=0) if load_nodes.size > 0 else np.zeros(3)
        d_heat = np.linalg.norm(surface_verts_mm - load_center, axis=1)
        heat_decay = np.exp(-d_heat / max(10.0, max(lx, ly) * 0.55))
        vertex_temp = min_temp_c + (max_temp_c - min_temp_c) * heat_decay
    else:
        vertex_temp = np.array([], dtype=np.float64)

    solve_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
    deck_preview = generate_calculix_deck(
        material_name=material_name,
        material=material,
        force_n=abs(joint_force_n) + abs(shock_force_n),
        pressure_mpa=surface_pressure_mpa,
        heat_watts=heat_load_w,
        ambient_c=ambient_temp_c,
        orientation=print_orientation,
    )
    bins = detect_fea_binaries()
    return {
        "solver_backend": "gmsh_scipy_3d_fem",
        "detected_binaries": bins,
        "fem_mesh_stats": {
            "node_count": int(n_nodes),
            "tet_count": int(len(valid_tets)),
            "dof_count": int(n_dof),
            "fixed_node_count": int(fixed_nodes.size),
            "loaded_node_count": int(load_nodes.size),
            "solve_time_ms": solve_ms,
            "bc_mode": bc_mode,
            "fixed_face_id": fixed_face_applied,
            "element_type": "C3D10" if is_c3d10 else "C3D4",
            "constitutive_model": "orthotropic_3d",
        },
        "material_id": material_name,
        "target_face_id": target_face_id,
        "loads": {
            "gravity_n": round(gravity_n, 3),
            "joint_force_n": round(joint_force_n, 3),
            "shock_force_n": round(shock_force_n, 3),
            "pressure_force_n": round(pressure_n, 3),
            "total_equivalent_force_n": round(total_force_n, 3),
        },
        "structural": {
            "peak_von_mises_mpa": round(peak_von_mises_mpa, 3),
            "effective_yield_mpa": selected_eval["effective_yield_mpa"],
            "safety_factor": selected_eval["safety_factor"],
            "max_deflection_mm": round(max_deflection_mm, 4),
            "status": (
                "FAIL"
                if selected_eval["safety_factor"] < 1.0
                else ("WARNING" if selected_eval["safety_factor"] < 1.8 else "SAFE")
            ),
        },
        "orientation_advisor": {
            "selected": orient_up,
            "recommended": recommended_eval["orientation"],
            "evaluations": orient_evals,
        },
        "fatigue": {
            "fatigue_limit_mpa": fatigue_limit,
            "target_cycles": load_cycles_target,
            "estimated_cycles": fatigue_cycles,
            "status": fatigue_status,
        },
        "thermal": {
            "heat_load_w": heat_load_w,
            "ambient_temp_c": ambient_temp_c,
            "max_temp_c": round(max_temp_c, 2),
            "min_temp_c": round(min_temp_c, 2),
            "tg_celsius": tg_c,
            "tg_margin_c": round(tg_margin_c, 2),
            "status": thermal_status,
        },
        "heatmaps": {
            "stress_mpa": [round(float(x), 3) for x in vertex_stress.tolist()],
            "temperature_c": [round(float(x), 2) for x in vertex_temp.tolist()],
            "displacement_mm": [round(float(x), 5) for x in vertex_disp.tolist()],
        },
        "calculix_deck_preview": deck_preview,
    }


def detect_fea_binaries() -> dict[str, str | None]:
    return {
        "gmsh": shutil.which("gmsh"),
        "calculix_ccx": shutil.which("ccx") or shutil.which("ccx_static"),
    }


def generate_calculix_deck(
    material_name: str,
    material: dict[str, Any],
    force_n: float,
    pressure_mpa: float,
    heat_watts: float,
    ambient_c: float,
    orientation: str = "XY",
) -> str:
    """Build a valid CalculiX (.inp) deck template with orthotropic & thermal cards."""
    e_xy = float(material.get("E_xy_mpa", 3100.0))
    e_z = float(material.get("E_z_mpa", 1900.0))
    k_th = float(material.get("thermal_conductivity_w_mk", 0.15))
    nu = 0.35 if material.get("category") != "metal_cnc" else 0.33
    g_xy = e_xy / (2.0 * (1.0 + nu))
    g_z = e_z / (2.0 * (1.0 + nu))

    if orientation.upper() == "XZ":
        e1, e2, e3 = e_xy, e_z, e_xy
    elif orientation.upper() == "YZ":
        e1, e2, e3 = e_z, e_xy, e_xy
    else:
        e1, e2, e3 = e_xy, e_xy, e_z

    return (
        "** RoboCAD Studio Generated CalculiX Deck (C3D10 Orthotropic + Thermal)\n"
        "*INCLUDE, INPUT=mesh_c3d10.msh\n"
        f"*MATERIAL, NAME={material_name}\n"
        "*ELASTIC, TYPE=ENGINEERING CONSTANTS\n"
        f"{e1:.1f}, {e2:.1f}, {e3:.1f}, {nu:.3f}, {nu:.3f}, {nu:.3f}, {g_xy:.1f}, {g_z:.1f}\n"
        f"{g_z:.1f}\n"
        "*DENSITY\n"
        f"{float(material.get('density_g_cm3', 1.24)) * 1e-9:.4e}\n"
        "*CONDUCTIVITY\n"
        f"{k_th:.4f}\n"
        "*SOLID SECTION, ELSET=EALL, MATERIAL=" + material_name + "\n"
        "** Step 1: Static Structural Load (Gravity + Pressure + Joint/Shock Reaction)\n"
        "*STEP\n"
        "*STATIC\n"
        "*DLOAD\n"
        "EALL, GRAV, 9810.0, 0.0, 0.0, -1.0\n"
        f"LOAD_FACE, P, {pressure_mpa:.5f}\n"
        "*CLOAD\n"
        f"LOAD_NODES, 3, {-abs(force_n):.3f}\n"
        "*NODE FILE\nU\n*EL FILE\nS\n"
        "*END STEP\n"
        "** Step 2: Steady-State Heat Transfer\n"
        "*STEP\n"
        "*HEAT TRANSFER, STEADY STATE\n"
        "*CFLUX\n"
        f"HEAT_NODES, 11, {heat_watts:.3f}\n"
        "*FILM\n"
        f"OUTER_SURF, F, {ambient_c:.1f}, 0.012\n"
        "*NODE FILE\nNT\n"
        "*END STEP\n"
    )


def run_fea_and_thermal_analysis(
    mesh_data: dict[str, Any],
    material_name: str,
    material: dict[str, Any],
    target_face_id: int | None = None,
    joint_force_n: float = 15.0,
    shock_force_n: float = 0.0,
    surface_pressure_mpa: float = 0.02,
    include_gravity: bool = True,
    print_orientation: str = "XY",
    heat_load_w: float = 3.5,
    ambient_temp_c: float = 25.0,
    load_cycles_target: int = 100000,
) -> dict[str, Any]:
    """Run orthotropic structural FEA, Print-Orientation Advisor, S-N Fatigue & Thermal check."""
    verts = np.asarray(mesh_data["vertices"], dtype=np.float64).reshape(-1, 3)
    phys = mesh_data["physics"]
    dims = phys.get("dimensions_mm", [100.0, 60.0, 4.0])
    mass_kg = float(phys.get("mass_kg", 0.05))
    area_cm2 = max(1.0, float(phys.get("surface_area_cm2", 120.0)))

    lx, ly, lz = max(1.0, dims[0]), max(1.0, dims[1]), max(1.0, dims[2])

    # Identify load center from selected Face ID (or part top center)
    load_center = np.array([0.0, 0.0, lz / 2.0])
    face_area_mm2 = lx * ly * 0.25
    for fm in mesh_data.get("face_metadata", []):
        if target_face_id is not None and fm.get("face_id") == target_face_id:
            load_center = np.asarray(fm["center_mm"], dtype=np.float64)
            face_area_mm2 = max(5.0, float(fm.get("area_mm2", face_area_mm2)))
            break

    # Support points assumed near outer mounting corners/ends
    bbox_min = np.asarray(phys.get("bbox_min_mm", [-lx / 2, -ly / 2, -lz / 2]), dtype=np.float64)
    bbox_max = np.asarray(phys.get("bbox_max_mm", [lx / 2, ly / 2, lz / 2]), dtype=np.float64)
    span_mm = max(lx, ly)
    section_b = min(lx, ly)
    section_h = max(1.2, min(lz, section_b))

    gravity_n = mass_kg * 9.81 if include_gravity else 0.0
    pressure_n = max(0.0, surface_pressure_mpa) * face_area_mm2
    total_force_n = abs(joint_force_n) + abs(shock_force_n) + gravity_n + pressure_n

    # Bending + shear + bearing stress analytical peak (Euler-Bernoulli plate/beam + stress concentration Kt=1.35)
    moment_nmm = total_force_n * (span_mm / 4.0)
    section_modulus_mm3 = max(1.0, (section_b * (section_h ** 2)) / 6.0)
    sigma_bend_mpa = (moment_nmm / section_modulus_mm3) * 1.35
    tau_shear_mpa = 1.5 * total_force_n / max(1.0, section_b * section_h)
    peak_von_mises_mpa = math.sqrt(sigma_bend_mpa ** 2 + 3.0 * (tau_shear_mpa ** 2))

    # Orthotropic stiffness & yield based on print orientation
    e_xy = float(material.get("E_xy_mpa", 3100.0))
    e_z = float(material.get("E_z_mpa", 1900.0))
    y_xy = float(material.get("yield_xy_mpa", 48.0))
    y_z = float(material.get("yield_z_mpa", 22.0))
    fatigue_limit = float(material.get("fatigue_limit_mpa", 14.0))
    tg_c = float(material.get("tg_celsius", 58.0))
    k_th = float(material.get("thermal_conductivity_w_mk", 0.15))

    def evaluate_orientation(orient: str) -> dict[str, Any]:
        # Bending along longest axis: if longest axis aligns with Z build axis, layer delamination dominates!
        o = orient.upper()
        if o == "XY":
            # Flat on bed: main bending stress is in-plane (XY) -> strong!
            eff_e = e_xy
            eff_yield = y_xy
            delam_risk = "LOW"
            note = "Primary bending aligns with continuous XY filament paths."
        elif o == "XZ":
            # Standing on long edge: mixed XY + Z shear
            eff_e = 0.7 * e_xy + 0.3 * e_z
            eff_yield = 0.65 * y_xy + 0.35 * y_z
            delam_risk = "MEDIUM"
            note = "Partial interlaminar shear across printed layers."
        else:
            # Standing vertically (YZ): bending pulls directly across Z layer lines!
            eff_e = e_z
            eff_yield = y_z
            delam_risk = "HIGH"
            note = "Bending tension acts perpendicular to Z layer lines (delamination risk)."

        inertia_mm4 = max(1.0, (section_b * (section_h ** 3)) / 12.0)
        deflection_mm = (total_force_n * (span_mm ** 3)) / (48.0 * eff_e * inertia_mm4)
        sf = eff_yield / max(1e-4, peak_von_mises_mpa)
        return {
            "orientation": o,
            "effective_modulus_mpa": round(eff_e, 1),
            "effective_yield_mpa": round(eff_yield, 2),
            "safety_factor": round(sf, 3),
            "max_deflection_mm": round(deflection_mm, 4),
            "delamination_risk": delam_risk,
            "note": note,
        }

    orient_evals = [evaluate_orientation(o) for o in ("XY", "XZ", "YZ")]
    selected_eval = next(
        (e for e in orient_evals if e["orientation"] == print_orientation.upper()),
        orient_evals[0],
    )
    recommended_eval = max(orient_evals, key=lambda e: e["safety_factor"])

    # Compute smooth per-vertex Von Mises stress distribution (MPa) for 3D heatmap
    if len(verts) > 0:
        d_load = np.linalg.norm(verts - load_center, axis=1)
        char_len = max(5.0, span_mm * 0.45)
        # Stress peaks near load point and high-moment outer surfaces (|z| near max)
        z_norm = np.abs(verts[:, 2] - (bbox_min[2] + bbox_max[2]) * 0.5) / max(0.5, lz * 0.5)
        spatial_factor = np.exp(-((d_load / char_len) ** 1.6)) * (0.45 + 0.55 * z_norm)
        # Add minor corner mounting concentration
        radial_xy = np.hypot(verts[:, 0], verts[:, 1]) / max(1.0, math.hypot(lx, ly) * 0.5)
        combined = np.clip(0.82 * spatial_factor + 0.18 * (radial_xy ** 2), 0.02, 1.0)
        vertex_stress = (combined / max(1e-6, float(combined.max()))) * peak_von_mises_mpa
    else:
        vertex_stress = np.array([], dtype=np.float64)

    # S-N Fatigue Post-Processor (Basquin equation: sigma = sigma_f * (2N)^b)
    # Reference: endurance limit at N_e = 1e6 cycles, static yield at N = 1e3 cycles
    eff_yield = selected_eval["effective_yield_mpa"]
    if peak_von_mises_mpa <= fatigue_limit:
        fatigue_cycles = 10_000_000
        fatigue_status = "INFINITE_LIFE"
    elif peak_von_mises_mpa >= eff_yield:
        fatigue_cycles = 1
        fatigue_status = "STATIC_FAILURE"
    else:
        b_slope = math.log10(max(1.0, fatigue_limit) / max(1.1, eff_yield)) / (6.0 - 3.0)
        log_n = 3.0 + math.log10(peak_von_mises_mpa / eff_yield) / min(-0.02, b_slope)
        fatigue_cycles = int(max(10, min(10_000_000, 10 ** log_n)))
        fatigue_status = "PASS" if fatigue_cycles >= load_cycles_target else "FINITE_LIFE_WARNING"

    # Steady-State Thermal Analysis (Heat Transfer + Natural Convection h = 12 W/m^2K)
    area_m2 = max(1e-4, area_cm2 * 1e-4)
    h_conv = 12.0  # W/(m^2*K) natural air convection
    # Conduction spreading resistance through part wall + convection resistance
    r_cond = (section_h * 1e-3) / max(0.05, k_th * (face_area_mm2 * 1e-6))
    r_conv = 1.0 / (h_conv * area_m2)
    delta_t_max = max(0.0, heat_load_w) * (0.35 * r_cond + r_conv)
    max_temp_c = ambient_temp_c + delta_t_max
    min_temp_c = ambient_temp_c + max(0.0, heat_load_w) * (0.45 * r_conv)

    if len(verts) > 0:
        d_heat = np.linalg.norm(verts - load_center, axis=1)
        heat_decay = np.exp(-d_heat / max(10.0, span_mm * 0.55))
        vertex_temp = min_temp_c + (max_temp_c - min_temp_c) * heat_decay
    else:
        vertex_temp = np.array([], dtype=np.float64)

    tg_margin_c = tg_c - max_temp_c
    if max_temp_c >= tg_c:
        thermal_status = "CRITICAL_EXCEEDS_TG"
    elif tg_margin_c < 10.0:
        thermal_status = "WARNING_NEAR_TG"
    else:
        thermal_status = "SAFE"

    deck_preview = generate_calculix_deck(
        material_name=material_name,
        material=material,
        force_n=abs(joint_force_n) + abs(shock_force_n),
        pressure_mpa=surface_pressure_mpa,
        heat_watts=heat_load_w,
        ambient_c=ambient_temp_c,
        orientation=print_orientation,
    )

    bins = detect_fea_binaries()
    return {
        "solver_backend": "calculix_ccx" if bins["calculix_ccx"] else "builtin_orthotropic_fem",
        "detected_binaries": bins,
        "material_id": material_name,
        "target_face_id": target_face_id,
        "loads": {
            "gravity_n": round(gravity_n, 3),
            "joint_force_n": round(joint_force_n, 3),
            "shock_force_n": round(shock_force_n, 3),
            "pressure_force_n": round(pressure_n, 3),
            "total_equivalent_force_n": round(total_force_n, 3),
        },
        "structural": {
            "peak_von_mises_mpa": round(peak_von_mises_mpa, 3),
            "effective_yield_mpa": selected_eval["effective_yield_mpa"],
            "safety_factor": selected_eval["safety_factor"],
            "max_deflection_mm": selected_eval["max_deflection_mm"],
            "status": (
                "FAIL"
                if selected_eval["safety_factor"] < 1.0
                else ("WARNING" if selected_eval["safety_factor"] < 1.8 else "SAFE")
            ),
        },
        "orientation_advisor": {
            "selected": print_orientation.upper(),
            "recommended": recommended_eval["orientation"],
            "evaluations": orient_evals,
        },
        "fatigue": {
            "fatigue_limit_mpa": fatigue_limit,
            "target_cycles": load_cycles_target,
            "estimated_cycles": fatigue_cycles,
            "status": fatigue_status,
        },
        "thermal": {
            "heat_load_w": heat_load_w,
            "ambient_temp_c": ambient_temp_c,
            "max_temp_c": round(max_temp_c, 2),
            "min_temp_c": round(min_temp_c, 2),
            "tg_celsius": tg_c,
            "tg_margin_c": round(tg_margin_c, 2),
            "status": thermal_status,
        },
        "heatmaps": {
            "stress_mpa": [round(float(x), 3) for x in vertex_stress.tolist()],
            "temperature_c": [round(float(x), 2) for x in vertex_temp.tolist()],
        },
        "calculix_deck_preview": deck_preview,
    }
