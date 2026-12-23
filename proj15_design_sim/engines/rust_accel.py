"""Python ctypes Bridge to RoboCAD Studio v7.2 Native Rust Compute Core (`robocad_rust_core.dll`).

Provides automatic zero-overhead acceleration with transparent NumPy/Python fallback:
  - `rust_lbm_d2q9`     : Multi-threaded LBM D2Q9 Navier-Stokes CFD solver (Tab 4)
  - `rust_pcb_astar`    : Flat-array 2-layer obstacle-avoiding PCB A* router (Tab 8)
  - `rust_lidar_raycast`: High-throughput 2D LiDAR ray-segment batch raycaster (Tab 7)
"""

from __future__ import annotations

import ctypes
import os
from pathlib import Path
from typing import Any

import numpy as np

_RUST_DIR = Path(__file__).resolve().parent / "rust_core"
_DLL_CANDIDATES = [
    _RUST_DIR / "robocad_rust_core.dll",
    _RUST_DIR / "target" / "x86_64-pc-windows-gnu" / "release" / "robocad_rust_core.dll",
    _RUST_DIR / "target" / "release" / "robocad_rust_core.dll",
    _RUST_DIR / "librobocad_rust_core.so",
    _RUST_DIR / "librobocad_rust_core.dylib",
]

_LIB: ctypes.CDLL | None = None
_DLL_PATH: str | None = None
_ABI_VERSION: int = 0
_CPU_THREADS: int = 1
_LOAD_ERROR: str = ""
_DLL_DIR_HANDLES: list[Any] = []


def _init_rust_core() -> None:
    global _LIB, _DLL_PATH, _ABI_VERSION, _CPU_THREADS, _LOAD_ERROR
    if hasattr(os, "add_dll_directory"):
        for extra in (_RUST_DIR, Path(r"C:\msys64\ucrt64\bin"), Path(r"C:\msys64\mingw64\bin")):
            if extra.is_dir():
                try:
                    _DLL_DIR_HANDLES.append(os.add_dll_directory(str(extra)))
                except OSError:
                    pass

    dll_file = next((p for p in _DLL_CANDIDATES if p.is_file()), None)
    if dll_file is None:
        _LOAD_ERROR = "robocad_rust_core.dll not found — using NumPy/Python fallback"
        return

    try:
        lib = ctypes.CDLL(str(dll_file))
        lib.robocad_rust_info.argtypes = [ctypes.POINTER(ctypes.c_int32)]
        lib.robocad_rust_info.restype = ctypes.c_int32

        lib.lbm_d2q9_solve_f64.argtypes = [
            ctypes.c_int32, ctypes.c_int32, ctypes.c_int32,
            ctypes.c_double, ctypes.c_double,
            ctypes.POINTER(ctypes.c_uint8),
            ctypes.POINTER(ctypes.c_double),
            ctypes.POINTER(ctypes.c_double),
            ctypes.POINTER(ctypes.c_double),
            ctypes.POINTER(ctypes.c_double),
            ctypes.POINTER(ctypes.c_double),
        ]
        lib.lbm_d2q9_solve_f64.restype = ctypes.c_int32

        lib.pcb_astar_route_i32.argtypes = [
            ctypes.c_int32, ctypes.c_int32,
            ctypes.c_int32, ctypes.c_int32, ctypes.c_int32, ctypes.c_int32,
            ctypes.POINTER(ctypes.c_uint8),
            ctypes.POINTER(ctypes.c_uint8),
            ctypes.c_int32,
            ctypes.POINTER(ctypes.c_int32),
            ctypes.POINTER(ctypes.c_int32),
            ctypes.POINTER(ctypes.c_int32),
            ctypes.c_int32,
        ]
        lib.pcb_astar_route_i32.restype = ctypes.c_int32

        lib.lidar_raycast_f64.argtypes = [
            ctypes.c_double, ctypes.c_double, ctypes.c_double,
            ctypes.POINTER(ctypes.c_double), ctypes.c_int32,
            ctypes.POINTER(ctypes.c_double), ctypes.c_int32,
            ctypes.c_double,
            ctypes.POINTER(ctypes.c_double),
        ]
        lib.lidar_raycast_f64.restype = ctypes.c_int32

        threads = ctypes.c_int32(1)
        abi = int(lib.robocad_rust_info(ctypes.byref(threads)))
        _LIB = lib
        _DLL_PATH = str(dll_file)
        _ABI_VERSION = abi
        _CPU_THREADS = max(1, int(threads.value))
    except Exception as exc:
        _LIB = None
        _LOAD_ERROR = str(exc)


_init_rust_core()
RUST_AVAILABLE: bool = _LIB is not None


def get_rust_accel_status() -> dict[str, Any]:
    return {
        "available": RUST_AVAILABLE,
        "abi_version": _ABI_VERSION,
        "cpu_threads": _CPU_THREADS,
        "dll_path": _DLL_PATH,
        "kernels": ["lbm_d2q9_solve_f64", "pcb_astar_route_i32", "lidar_raycast_f64"] if RUST_AVAILABLE else [],
        "error": _LOAD_ERROR or None,
    }


def rust_lbm_d2q9(
    obs_mask: np.ndarray,
    u_in: float,
    tau: float,
    steps: int,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, float, float] | None:
    if _LIB is None:
        return None
    obs_u8 = np.ascontiguousarray(obs_mask, dtype=np.uint8)
    ny, nx = obs_u8.shape
    speed = np.zeros((ny, nx), dtype=np.float64)
    cp = np.zeros((ny, nx), dtype=np.float64)
    vort = np.zeros((ny, nx), dtype=np.float64)
    cd = ctypes.c_double(0.85)
    cl = ctypes.c_double(0.0)

    rc = _LIB.lbm_d2q9_solve_f64(
        int(nx), int(ny), int(steps),
        float(u_in), float(tau),
        obs_u8.ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)),
        speed.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        cp.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        vort.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        ctypes.byref(cd), ctypes.byref(cl),
    )
    if rc != 0:
        return None
    return speed, cp, vort, float(cd.value), float(cl.value)


def rust_pcb_astar(
    max_x: int,
    max_y: int,
    gx1: int,
    gy1: int,
    gx2: int,
    gy2: int,
    occ_f: np.ndarray,
    occ_b: np.ndarray,
    max_expansions: int = 25000,
) -> list[tuple[int, int, int]] | None:
    if _LIB is None:
        return None
    f_u8 = np.ascontiguousarray(occ_f, dtype=np.uint8)
    b_u8 = np.ascontiguousarray(occ_b, dtype=np.uint8)
    cap = max(256, int(max_x + max_y) * 6)
    out_x = np.zeros((cap,), dtype=np.int32)
    out_y = np.zeros((cap,), dtype=np.int32)
    out_l = np.zeros((cap,), dtype=np.int32)

    plen = int(_LIB.pcb_astar_route_i32(
        int(max_x), int(max_y),
        int(gx1), int(gy1), int(gx2), int(gy2),
        f_u8.ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)),
        b_u8.ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)),
        int(max_expansions),
        out_x.ctypes.data_as(ctypes.POINTER(ctypes.c_int32)),
        out_y.ctypes.data_as(ctypes.POINTER(ctypes.c_int32)),
        out_l.ctypes.data_as(ctypes.POINTER(ctypes.c_int32)),
        int(cap),
    ))
    if plen <= 0:
        return []
    return [(int(out_x[i]), int(out_y[i]), int(out_l[i])) for i in range(plen)]


def rust_lidar_raycast(
    pose: tuple[float, float, float],
    angles_rel: np.ndarray,
    segs: np.ndarray,
    max_range_m: float,
) -> np.ndarray | None:
    if _LIB is None:
        return None
    ang_c = np.ascontiguousarray(angles_rel, dtype=np.float64)
    segs_c = np.ascontiguousarray(segs, dtype=np.float64).reshape(-1, 4)
    n_rays = int(ang_c.shape[0])
    n_segs = int(segs_c.shape[0])
    out = np.zeros((n_rays,), dtype=np.float64)
    rc = _LIB.lidar_raycast_f64(
        float(pose[0]), float(pose[1]), float(pose[2]),
        ang_c.ctypes.data_as(ctypes.POINTER(ctypes.c_double)), n_rays,
        segs_c.ctypes.data_as(ctypes.POINTER(ctypes.c_double)), n_segs,
        float(max_range_m),
        out.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
    )
    if rc != 0:
        return None
    return out
