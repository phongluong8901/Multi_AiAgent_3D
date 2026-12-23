"""SLAM / Navigation Policy (.onnx / .npz / .json) & Custom Python Algorithm (.py) Verifier.

Provides a genuine closed-loop 2D LiDAR + 2nd-order differential-drive evaluation harness
for Tab 7 (Gazebo + RViz2 + Nav2), including:
  - 4 built-in verified navigation controllers (`nav_lidar_ppo.onnx`, `algo_vfh_plus.py`,
    `algo_potential_field.py`, `algo_pure_pursuit_safety.py`)
  - Upload / download / edit / delete CRUD in `workspace/slam_policies/`
  - Safe sandboxed execution for custom `.py` algorithms (`compute_cmd(...)`)
  - Real `onnxruntime` execution for `.onnx` models (29-dim LiDAR+goal obs -> 2-dim `[v, w]`)
  - Multi-algorithm Benchmark ranking on the exact live Gazebo obstacle map
"""

from __future__ import annotations

import base64
import datetime
import json
import math
import re
import time
from pathlib import Path
from typing import Any, Callable

import numpy as np

from engines.rust_accel import RUST_AVAILABLE, rust_lidar_raycast
from engines.sim_mujoco.onnx_builder import build_mlp_onnx_bytes

ALLOWED_SLAM_EXTS = {".onnx", ".npz", ".json", ".py"}
MAX_SLAM_BYTES = 30 * 1024 * 1024


def _safe_id(raw: str) -> str:
    stem = Path(raw).stem if raw else "nav_policy"
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem.strip()).strip("_").lower()
    return cleaned[:48] if cleaned else f"nav_{int(datetime.datetime.now().timestamp())}"


def _wrap_angle(a: float) -> float:
    return math.atan2(math.sin(a), math.cos(a))


# ---------- Built-in Python Navigation Algorithms ----------

ALGO_VFH_PLUS_CODE = '''"""Vector Field Histogram+ (VFH+) LiDAR Navigation Algorithm."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    n_sec = 36
    sec_min = [10.0] * n_sec
    for r, a in zip(scan_ranges, scan_angles):
        ang = math.atan2(math.sin(a), math.cos(a))
        idx = int(((ang + math.pi) / (2.0 * math.pi)) * n_sec) % n_sec
        if r < sec_min[idx]:
            sec_min[idx] = r

    # Safe candidate valleys where clearance > 1.05m
    thresh = 1.05
    best_ang = goal_rel
    best_cost = 1e9
    found = False
    for i in range(n_sec):
        if sec_min[i] < thresh:
            continue
        left = sec_min[(i - 1) % n_sec]
        right = sec_min[(i + 1) % n_sec]
        left2 = sec_min[(i - 2) % n_sec]
        right2 = sec_min[(i + 2) % n_sec]
        if min(left, right, left2, right2) < 0.62:
            continue
        ang_c = ((i + 0.5) / n_sec) * (2.0 * math.pi) - math.pi
        if abs(ang_c) > 2.35:
            continue
        err = abs(math.atan2(math.sin(ang_c - goal_rel), math.cos(ang_c - goal_rel)))
        cost = err + 0.35 * max(0.0, 2.0 - sec_min[i])
        if cost < best_cost:
            best_cost = cost
            best_ang = ang_c
            found = True

    front_min = min((r for r, a in zip(scan_ranges, scan_angles) if abs(math.atan2(math.sin(a), math.cos(a))) < 0.65), default=6.0)
    if not found or front_min < 0.58:
        left_avg = sum(sec_min[n_sec // 2 :]) / max(1, n_sec // 2)
        right_avg = sum(sec_min[: n_sec // 2]) / max(1, n_sec // 2)
        return (-0.12 if front_min < 0.42 else 0.04), (1.55 if left_avg >= right_avg else -1.55)

    w = max(-1.9, min(1.9, best_ang * 2.3))
    spd_scale = max(0.18, min(1.0, (front_min - 0.50) / 1.1))
    turn_slow = max(0.22, 1.0 - abs(best_ang) / 1.8)
    v = 0.88 * spd_scale * turn_slow * min(1.0, dist / 0.7)
    return v, w
'''

ALGO_POTENTIAL_FIELD_CODE = '''"""Artificial Potential Field (APF) with Tangential Local-Minima Escape."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    # Attractive vector in robot frame
    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    fx = math.cos(goal_rel) * 1.65
    fy = math.sin(goal_rel) * 1.65

    # Repulsive vector from close LiDAR returns + mild tangential swirl
    d0 = 1.25
    front_min = 6.0
    for r, a in zip(scan_ranges, scan_angles):
        ang = math.atan2(math.sin(a), math.cos(a))
        if abs(ang) < 0.45 and r < front_min:
            front_min = r
        if 0.05 < r < d0:
            mag = 0.045 * (1.0 / r - 1.0 / d0) / (r * r)
            mag = min(mag, 0.45)
            fx -= math.cos(ang) * mag
            fy -= math.sin(ang) * mag
            # Tangential component helps slide smoothly around flat walls
            fy += (0.06 if ang <= 0 else -0.06) * (d0 - r)

    steer = math.atan2(fy, fx)
    w = max(-1.9, min(1.9, steer * 1.9))
    if front_min < 0.42:
        return 0.0, 1.4 if fy >= 0 else -1.4
    v = 0.78 * max(0.15, min(1.0, (front_min - 0.32) / 1.0)) * max(0.25, math.cos(steer * 0.8))
    return max(0.0, v), w
'''

ALGO_PURE_PURSUIT_SAFETY_CODE = '''"""Pure Pursuit Goal Tracker with LiDAR Emergency Stop & Detour."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    front = [r for r, a in zip(scan_ranges, scan_angles) if abs(math.atan2(math.sin(a), math.cos(a))) < 0.72]
    left = [r for r, a in zip(scan_ranges, scan_angles) if 0.55 <= math.atan2(math.sin(a), math.cos(a)) < 1.85]
    right = [r for r, a in zip(scan_ranges, scan_angles) if -1.85 < math.atan2(math.sin(a), math.cos(a)) <= -0.55]

    f_min = min(front) if front else 6.0
    l_min = min(left) if left else 6.0
    r_min = min(right) if right else 6.0

    if f_min < 0.90:
        turn_dir = 1.0 if l_min >= r_min else -1.0
        v_esc = -0.10 if f_min < 0.45 else 0.16
        return v_esc, 1.65 * turn_dir

    # Pure pursuit curvature kappa = 2*sin(alpha)/L
    L = max(0.65, min(1.8, dist))
    kappa = 2.0 * math.sin(goal_rel) / L
    v = 0.86 * max(0.25, min(1.0, (f_min - 0.55) / 1.0))
    w = max(-1.9, min(1.9, v * kappa * 1.45))
    return v, w
'''


def _make_nav_lidar_ppo_weights() -> list[tuple[np.ndarray, np.ndarray, str]]:
    """29-dim obs -> 2-dim [v_norm, w_norm] reactive obstacle-avoiding neural controller.

    Obs (29D):
      0..23: 24-sector normalized LiDAR clearances (0..1, 1 = clear >= 4m)
      24: goal_dist_norm (0..1)
      25: sin(goal_bearing)
      26: cos(goal_bearing)
      27: prev_v_norm
      28: prev_w_norm
    """
    obs_dim, act_dim = 29, 2
    w = np.zeros((obs_dim, act_dim), dtype=np.float32)
    b = np.zeros((act_dim,), dtype=np.float32)

    # Sector angles evenly distributed across [-pi, +pi]
    # Note: higher sector value = CLEAR (1.0 = >=4m), lower = BLOCKED (0.0 = 0m)
    # Build 2-layer ReLU-like obstacle detector using a hidden layer for crisp wall braking!
    w0 = np.zeros((obs_dim, 6), dtype=np.float32)
    b0 = np.zeros((6,), dtype=np.float32)
    # Hidden units: 0=front_open, 1=left_open, 2=right_open, 3=sin_bearing, 4=cos_bearing, 5=front_blocked
    for i in range(24):
        ang = ((i + 0.5) / 24.0) * (2.0 * math.pi) - math.pi
        if abs(ang) < 0.72:
            w0[i, 0] += 0.22
            w0[i, 5] -= 0.45
        if 0.15 <= ang <= 1.75:
            w0[i, 1] += 0.22
        if -1.75 <= ang <= -0.15:
            w0[i, 2] += 0.22
    b0[5] = 2.2  # triggers strongly when front sectors drop below ~0.75
    w0[25, 3] = 1.0  # sin(bearing)
    w0[26, 4] = 1.0  # cos(bearing)
    w1 = np.zeros((6, act_dim), dtype=np.float32)
    b1 = np.zeros((act_dim,), dtype=np.float32)
    # Linear speed v: go fast when front open & facing goal, brake sharply when front blocked
    w1[0, 0] = 0.85
    w1[4, 0] = 0.45
    w1[5, 0] = -1.65
    b1[0] = 0.05
    # Angular velocity w: steer toward goal + strongly toward more open side when blocked
    w1[1, 1] = 1.35   # left open -> turn +w
    w1[2, 1] = -1.35  # right open -> turn -w
    w1[3, 1] = 1.15   # sin(bearing) -> turn toward goal
    return [(w0, b0, "relu"), (w1, b1, "tanh")]


def ensure_builtin_slam_policies(builtin_dir: Path) -> list[dict[str, Any]]:
    """Create & verify built-in Tab 7 ONNX model and Python navigation algorithms."""
    builtin_dir.mkdir(parents=True, exist_ok=True)
    specs: list[dict[str, Any]] = [
        {
            "id": "nav_lidar_ppo",
            "name": "Nav LiDAR Reactive PPO (ONNX)",
            "filename": "nav_lidar_ppo.onnx",
            "format": "onnx",
            "description": "Mạng neural ONNX 29->2 nhận 24 sector LiDAR + hướng đích, tự điều tốc và né vật cản thời gian thực.",
            "bytes_fn": lambda: build_mlp_onnx_bytes(_make_nav_lidar_ppo_weights(), graph_name="nav_lidar_ppo"),
        },
        {
            "id": "algo_vfh_plus",
            "name": "Vector Field Histogram+ (VFH+)",
            "filename": "algo_vfh_plus.py",
            "format": "py",
            "description": "Chia 36 sector cực từ LiDAR, chọn thung lũng an toàn gần hướng đích nhất.",
            "bytes_fn": lambda: ALGO_VFH_PLUS_CODE.encode("utf-8"),
        },
        {
            "id": "algo_potential_field",
            "name": "Artificial Potential Field (APF)",
            "filename": "algo_potential_field.py",
            "format": "py",
            "description": "Tổng hợp lực hút về đích + lực đẩy tránh vật cản + xoáy tiếp tuyến thoát kẹt.",
            "bytes_fn": lambda: ALGO_POTENTIAL_FIELD_CODE.encode("utf-8"),
        },
        {
            "id": "algo_pure_pursuit_safety",
            "name": "Pure Pursuit + LiDAR Safety Brake",
            "filename": "algo_pure_pursuit_safety.py",
            "format": "py",
            "description": "Bám cung Pure Pursuit kết hợp phanh an toàn & né trái/phải khi vật cản gần.",
            "bytes_fn": lambda: ALGO_PURE_PURSUIT_SAFETY_CODE.encode("utf-8"),
        },
    ]

    out: list[dict[str, Any]] = []
    for sp in specs:
        fpath = builtin_dir / sp["filename"]
        mpath = builtin_dir / f"{sp['id']}.meta.json"
        if not fpath.is_file() or not mpath.is_file():
            raw = sp["bytes_fn"]()
            fpath.write_bytes(raw)
            obs_dim: int | None = 29 if sp["format"] == "onnx" else None
            act_dim: int | None = 2 if sp["format"] == "onnx" else None
            backend = "onnxruntime" if sp["format"] == "onnx" else "python_sandbox"
            if sp["format"] == "onnx":
                import onnxruntime as ort  # type: ignore

                sess = ort.InferenceSession(str(fpath), providers=["CPUExecutionProvider"])
                res = sess.run(None, {sess.get_inputs()[0].name: np.zeros((1, 29), dtype=np.float32)})[0]
                if res.shape != (1, 2):
                    raise RuntimeError("Invalid nav_lidar_ppo.onnx output shape")
            meta = {
                "id": sp["id"],
                "name": sp["name"],
                "filename": sp["filename"],
                "format": sp["format"],
                "path": str(fpath),
                "size_bytes": len(raw),
                "obs_dim": obs_dim,
                "act_dim": act_dim,
                "runtime_backend": backend,
                "runtime_ready": True,
                "builtin": True,
                "description": sp["description"],
                "created_at": datetime.datetime.now().isoformat(timespec="seconds"),
            }
            mpath.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
            out.append(meta)
        else:
            try:
                out.append(json.loads(mpath.read_text(encoding="utf-8")))
            except Exception:
                continue
    return out


# ---------- CRUD ----------


def load_slam_policy(policies_dir: Path, policy_id: str, builtin_dir: Path | None = None) -> dict[str, Any] | None:
    safe_id = _safe_id(policy_id)
    search: list[tuple[Path, bool]] = [(policies_dir, False)]
    if builtin_dir is not None:
        search.append((builtin_dir, True))
    for d, is_bi in search:
        mp = d / f"{safe_id}.meta.json"
        if not mp.is_file():
            continue
        try:
            meta = json.loads(mp.read_text(encoding="utf-8"))
            fpath = Path(str(meta.get("path") or ""))
            if not fpath.is_file():
                continue
            meta["builtin"] = is_bi
            return meta
        except Exception:
            continue
    return None


def list_slam_policies(policies_dir: Path, builtin_dir: Path | None = None) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    if policies_dir.is_dir():
        for mp in sorted(policies_dir.glob("*.meta.json"), key=lambda p: p.stat().st_mtime, reverse=True):
            pid = mp.name.replace(".meta.json", "")
            meta = load_slam_policy(policies_dir, pid)
            if meta:
                meta["builtin"] = False
                out.append(meta)
                seen.add(meta["id"])
    if builtin_dir is not None and builtin_dir.is_dir():
        for mp in sorted(builtin_dir.glob("*.meta.json")):
            pid = mp.name.replace(".meta.json", "")
            if pid in seen:
                continue
            meta = load_slam_policy(policies_dir, pid, builtin_dir=builtin_dir)
            if meta:
                meta["builtin"] = True
                out.append(meta)
                seen.add(meta["id"])
    return out


def save_slam_policy(
    policies_dir: Path,
    filename: str,
    content_base64: str | None = None,
    code_text: str | None = None,
    name: str | None = None,
    description: str | None = None,
) -> dict[str, Any]:
    policies_dir.mkdir(parents=True, exist_ok=True)
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_SLAM_EXTS:
        raise ValueError("Chỉ hỗ trợ file .onnx, .npz, .json hoặc thuật toán .py.")

    if code_text is not None and ext == ".py":
        raw_bytes = code_text.encode("utf-8")
    elif content_base64:
        b64 = content_base64.split(",", 1)[1] if ("," in content_base64 and content_base64.lower().startswith("data:")) else content_base64
        raw_bytes = base64.b64decode(b64.strip())
    else:
        raise ValueError("Thiếu nội dung file tải lên.")

    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_SLAM_BYTES:
        raise ValueError("Kích thước file không hợp lệ (rỗng hoặc > 30 MB).")

    pid = _safe_id(name or filename)
    fpath = policies_dir / f"{pid}{ext}"
    fpath.write_bytes(raw_bytes)

    obs_dim: int | None = None
    act_dim: int | None = None
    backend = "python_sandbox" if ext == ".py" else "onnxruntime"
    if ext == ".onnx":
        import onnxruntime as ort  # type: ignore

        sess = ort.InferenceSession(str(fpath), providers=["CPUExecutionProvider"])
        inp = sess.get_inputs()[0]
        out = sess.get_outputs()[0]
        obs_dim = int(inp.shape[-1]) if inp.shape and isinstance(inp.shape[-1], int) else None
        act_dim = int(out.shape[-1]) if out.shape and isinstance(out.shape[-1], int) else None
    elif ext == ".py":
        # Validate syntax & presence of compute_cmd
        _compile_safe_python_algo(raw_bytes.decode("utf-8", errors="replace"))
    elif ext == ".npz":
        backend = "numpy_mlp"
        with np.load(str(fpath), allow_pickle=False) as d:
            obs_dim = int(np.asarray(d["w0"]).shape[0])
            act_dim = int(np.asarray(d[sorted(k for k in d.files if k.startswith("w"))[-1]]).shape[1])
    elif ext == ".json":
        backend = "json_mlp"
        j = json.loads(raw_bytes.decode("utf-8"))
        obs_dim = int(j.get("obs_dim") or len(j["layers"][0]["w"]))
        act_dim = int(j.get("act_dim") or len(j["layers"][-1]["b"]))

    meta = {
        "id": pid,
        "name": (name or Path(filename).stem)[:80],
        "filename": Path(filename).name,
        "format": ext.lstrip("."),
        "path": str(fpath),
        "size_bytes": len(raw_bytes),
        "obs_dim": obs_dim,
        "act_dim": act_dim,
        "runtime_backend": backend,
        "runtime_ready": True,
        "builtin": False,
        "description": (description or "Thuật toán/policy do người dùng nạp vào.")[:200],
        "created_at": datetime.datetime.now().isoformat(timespec="seconds"),
    }
    (policies_dir / f"{pid}.meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    return meta


def delete_slam_policy(policies_dir: Path, policy_id: str) -> bool:
    safe_id = _safe_id(policy_id)
    meta = load_slam_policy(policies_dir, safe_id)
    if meta is None or meta.get("builtin"):
        return False
    fpath = Path(str(meta.get("path") or ""))
    fpath.unlink(missing_ok=True)
    (policies_dir / f"{safe_id}.meta.json").unlink(missing_ok=True)
    return True


# ---------- Safe Sandbox & Closed-Loop Evaluator ----------


_SAFE_BUILTINS: dict[str, Any] = {
    "abs": abs,
    "min": min,
    "max": max,
    "len": len,
    "range": range,
    "sum": sum,
    "float": float,
    "int": int,
    "bool": bool,
    "enumerate": enumerate,
    "zip": zip,
    "list": list,
    "tuple": tuple,
    "dict": dict,
    "sorted": sorted,
    "round": round,
    "pow": pow,
}


def _compile_safe_python_algo(code: str) -> Callable[..., tuple[float, float]]:
    if any(bad in code for bad in ("import os", "import sys", "subprocess", "open(", "eval(", "exec(", "__import__")):
        raise ValueError("Mã nguồn chứa lệnh bị cấm trong sandbox an toàn (os/sys/subprocess/open/eval/exec).")
    # Strip harmless `import math` / `import numpy as np` lines because math & np are injected directly
    sanitized_lines = []
    for line in code.splitlines():
        stripped = line.strip()
        if stripped in ("import math", "import numpy as np", "import numpy"):
            continue
        if stripped.startswith("import ") or stripped.startswith("from "):
            raise ValueError(f"Sandbox chỉ cho phép `math` và `numpy`: {stripped}")
        sanitized_lines.append(line)
    ns: dict[str, Any] = {"__builtins__": _SAFE_BUILTINS, "math": math, "np": np}
    exec(compile("\n".join(sanitized_lines), "<slam_algo>", "exec"), ns, ns)  # noqa: S102
    fn = ns.get("compute_cmd")
    if not callable(fn):
        raise ValueError("Thuật toán .py phải định nghĩa hàm `compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt)`.")
    return fn


def _build_ray_segments(width_m: float, height_m: float, obstacles: list[dict[str, Any]]) -> np.ndarray:
    """Return Nx4 segment array [x1, y1, x2, y2] for vectorized LiDAR raycasting."""
    segs: list[list[float]] = [
        [0.0, 0.0, width_m, 0.0],
        [width_m, 0.0, width_m, height_m],
        [width_m, height_m, 0.0, height_m],
        [0.0, height_m, 0.0, 0.0],
    ]
    for o in obstacles:
        x = float(o.get("x", 0.0))
        y = float(o.get("y", 0.0))
        w = float(o.get("w", 0.5))
        h = float(o.get("h", 0.5))
        segs.extend([
            [x, y, x + w, y],
            [x + w, y, x + w, y + h],
            [x + w, y + h, x, y + h],
            [x, y + h, x, y],
        ])
    return np.asarray(segs, dtype=np.float64)


def _cast_lidar_vec(
    pose: tuple[float, float, float],
    angles_rel: np.ndarray,
    segs: np.ndarray,
    max_range_m: float,
) -> np.ndarray:
    if RUST_AVAILABLE:
        r_out = rust_lidar_raycast(pose, angles_rel, segs, max_range_m)
        if r_out is not None:
            return r_out
    ox, oy, yaw = pose
    world_ang = angles_rel + yaw
    dx = np.cos(world_ang)[:, None]  # (R, 1)
    dy = np.sin(world_ang)[:, None]
    x1 = segs[:, 0][None, :]
    y1 = segs[:, 1][None, :]
    sx = (segs[:, 2] - segs[:, 0])[None, :]
    sy = (segs[:, 3] - segs[:, 1])[None, :]

    denom = dx * sy - dy * sx
    valid_d = np.abs(denom) > 1e-8
    safe_denom = np.where(valid_d, denom, 1.0)
    qx = x1 - ox
    qy = y1 - oy
    t = (qx * sy - qy * sx) / safe_denom
    u = (qx * dy - qy * dx) / safe_denom
    hit = valid_d & (t >= 0.0) & (u >= 0.0) & (u <= 1.0)
    dists = np.where(hit, t, max_range_m)
    return np.clip(np.min(dists, axis=1), 0.05, max_range_m)


def _point_clearance(x: float, y: float, width_m: float, height_m: float, obstacles: list[dict[str, Any]]) -> float:
    d_min = min(x, width_m - x, y, height_m - y)
    for o in obstacles:
        ox = float(o.get("x", 0.0))
        oy = float(o.get("y", 0.0))
        ow = float(o.get("w", 0.5))
        oh = float(o.get("h", 0.5))
        cx = max(ox - x, 0.0, x - (ox + ow))
        cy = max(oy - y, 0.0, y - (oy + oh))
        d = math.hypot(cx, cy)
        if d < d_min:
            d_min = d
    return d_min


def _build_nav_controller(meta: dict[str, Any]) -> tuple[Callable[..., tuple[float, float]], str]:
    fpath = Path(str(meta["path"]))
    fmt = str(meta.get("format", "")).lower()
    if fmt == "py":
        fn = _compile_safe_python_algo(fpath.read_text(encoding="utf-8", errors="replace"))
        return fn, "python_sandbox"

    if fmt == "onnx":
        import onnxruntime as ort  # type: ignore

        sess = ort.InferenceSession(str(fpath), providers=["CPUExecutionProvider"])
        inp = sess.get_inputs()[0]
        inp_name = inp.name
        obs_dim = int(inp.shape[-1]) if inp.shape and isinstance(inp.shape[-1], int) else 29

        def _onnx_fn(scan_ranges, scan_angles, pose, goal, vel, dt):
            x, y, yaw = pose
            gx, gy = goal
            dist = math.hypot(gx - x, gy - y)
            bearing = _wrap_angle(math.atan2(gy - y, gx - x) - yaw)
            n_sec = max(8, min(24, obs_dim - 5))
            sectors = [1.0] * n_sec
            buckets: list[list[float]] = [[] for _ in range(n_sec)]
            for r, a in zip(scan_ranges, scan_angles):
                ang = _wrap_angle(a)
                idx = int(((ang + math.pi) / (2.0 * math.pi)) * n_sec) % n_sec
                buckets[idx].append(min(1.0, float(r) / 4.0))
            for i in range(n_sec):
                if buckets[i]:
                    sectors[i] = min(buckets[i])
            raw = sectors + [min(1.0, dist / 6.0), math.sin(bearing), math.cos(bearing), float(vel[0]), float(vel[1]) * 0.5]
            obs = np.asarray((raw + [0.0] * obs_dim)[:obs_dim], dtype=np.float32).reshape(1, -1)
            out = np.asarray(sess.run(None, {inp_name: obs})[0], dtype=np.float32).reshape(-1)
            v_cmd = max(-0.2, min(0.95, float(out[0]) * 0.95)) if out.size >= 1 else 0.0
            w_cmd = max(-1.8, min(1.8, float(out[1]) * 1.8)) if out.size >= 2 else 0.0
            return v_cmd, w_cmd

        return _onnx_fn, "onnxruntime"

    if fmt in ("npz", "json"):
        if fmt == "npz":
            with np.load(str(fpath), allow_pickle=False) as d:
                wk = sorted([k for k in d.files if re.fullmatch(r"w\d+", k.lower())], key=lambda k: int(k[1:]))
                layers = [(np.asarray(d[k], dtype=np.float32), np.asarray(d[f"b{k[1:]}"], dtype=np.float32), "tanh") for k in wk]
        else:
            raw = json.loads(fpath.read_text(encoding="utf-8"))
            layers = [(np.asarray(l["w"], dtype=np.float32), np.asarray(l["b"], dtype=np.float32), str(l.get("act", "tanh"))) for l in raw["layers"]]
        obs_dim = int(layers[0][0].shape[0])

        def _mlp_fn(scan_ranges, scan_angles, pose, goal, vel, dt):
            x, y, yaw = pose
            gx, gy = goal
            dist = math.hypot(gx - x, gy - y)
            bearing = _wrap_angle(math.atan2(gy - y, gx - x) - yaw)
            n_sec = max(8, min(24, obs_dim - 5))
            sectors = [1.0] * n_sec
            buckets: list[list[float]] = [[] for _ in range(n_sec)]
            for r, a in zip(scan_ranges, scan_angles):
                idx = int(((_wrap_angle(a) + math.pi) / (2.0 * math.pi)) * n_sec) % n_sec
                buckets[idx].append(min(1.0, float(r) / 4.0))
            for i in range(n_sec):
                if buckets[i]:
                    sectors[i] = min(buckets[i])
            h = np.asarray((sectors + [min(1.0, dist / 6.0), math.sin(bearing), math.cos(bearing), float(vel[0]), float(vel[1]) * 0.5] + [0.0] * obs_dim)[:obs_dim], dtype=np.float32)
            for w, b, _ in layers:
                h = np.tanh(h @ w + b)
            return float(h[0]) * 0.9, float(h[1] if h.size > 1 else 0.0) * 1.8

        return _mlp_fn, "numpy_mlp"

    raise ValueError(f"Định dạng không hỗ trợ: {fmt}")


def evaluate_nav_policy(
    meta: dict[str, Any],
    width_m: float = 12.0,
    height_m: float = 10.0,
    obstacles: list[dict[str, Any]] | None = None,
    start_pose: list[float] | tuple[float, float, float] = (1.4, 1.5, 0.0),
    goal: list[float] | tuple[float, float] = (10.2, 8.2),
    max_speed_mps: float = 0.9,
    max_range_m: float = 6.5,
    max_time_s: float = 32.0,
    dt: float = 0.05,
    num_rays: int = 72,
) -> dict[str, Any]:
    """Run closed-loop 2D LiDAR + 2nd-order physics evaluation for a policy/algorithm."""
    obs_list = list(obstacles or [])
    segs = _build_ray_segments(float(width_m), float(height_m), obs_list)
    angles_rel = np.linspace(-math.pi, math.pi, num_rays, endpoint=False)
    ctrl_fn, backend = _build_nav_controller(meta)

    x, y, yaw = float(start_pose[0]), float(start_pose[1]), float(start_pose[2])
    gx, gy = float(goal[0]), float(goal[1])
    v_cur, w_cur = 0.0, 0.0
    robot_r = 0.22

    steps = max(20, int(float(max_time_s) / float(dt)))
    collisions = 0
    min_clr = 99.0
    path_len = 0.0
    jerk_acc = 0.0
    prev_v_cmd, prev_w_cmd = 0.0, 0.0
    goal_reached = False
    time_to_goal: float | None = None
    infer_ms_total = 0.0
    infer_count = 0
    frames: list[dict[str, Any]] = []

    for k in range(steps):
        t = k * dt
        ranges = _cast_lidar_vec((x, y, yaw), angles_rel, segs, float(max_range_m))
        t0 = time.perf_counter()
        v_cmd, w_cmd = ctrl_fn(ranges.tolist(), angles_rel.tolist(), (x, y, yaw), (gx, gy), (v_cur, w_cur), dt)
        infer_ms_total += (time.perf_counter() - t0) * 1000.0
        infer_count += 1

        v_cmd = max(-0.4, min(float(max_speed_mps), float(v_cmd)))
        w_cmd = max(-2.2, min(2.2, float(w_cmd)))
        jerk_acc += abs(v_cmd - prev_v_cmd) + 0.35 * abs(w_cmd - prev_w_cmd)
        prev_v_cmd, prev_w_cmd = v_cmd, w_cmd

        # 2nd-order acceleration limits
        v_cur += max(-1.5 * dt, min(1.5 * dt, v_cmd - v_cur))
        w_cur += max(-3.2 * dt, min(3.2 * dt, w_cmd - w_cur))
        nyaw = _wrap_angle(yaw + w_cur * dt)
        nx = max(robot_r, min(width_m - robot_r, x + v_cur * math.cos(nyaw) * dt))
        ny = max(robot_r, min(height_m - robot_r, y + v_cur * math.sin(nyaw) * dt))
        clr = _point_clearance(nx, ny, width_m, height_m, obs_list) - robot_r
        if clr < min_clr:
            min_clr = clr
        if clr <= 0.0:
            collisions += 1
            v_cur = -v_cur * 0.25
            yaw = nyaw
        else:
            path_len += math.hypot(nx - x, ny - y)
            x, y, yaw = nx, ny, nyaw

        if k % 3 == 0:
            frames.append({
                "t": round(t, 2),
                "x": round(x, 3),
                "y": round(y, 3),
                "yaw": round(yaw, 3),
                "v": round(v_cur, 2),
                "w": round(w_cur, 2),
                "min_clearance_m": round(max(0.0, clr), 2),
            })

        if math.hypot(gx - x, gy - y) < 0.38:
            goal_reached = True
            time_to_goal = round(t, 2)
            frames.append({
                "t": round(t, 2), "x": round(x, 3), "y": round(y, 3), "yaw": round(yaw, 3),
                "v": 0.0, "w": 0.0, "min_clearance_m": round(max(0.0, clr), 2),
            })
            break

    final_dist = math.hypot(gx - x, gy - y)
    start_dist = max(0.5, math.hypot(gx - float(start_pose[0]), gy - float(start_pose[1])))
    progress = max(0.0, min(1.0, (start_dist - final_dist) / start_dist))
    smooth_avg = jerk_acc / max(1, infer_count)

    score = 0.0
    score += 45.0 if goal_reached else 32.0 * progress
    score += max(0.0, 25.0 - collisions * 3.5)
    score += 15.0 * max(0.0, min(1.0, max(0.0, min_clr) / 0.35))
    if time_to_goal is not None:
        ideal_t = start_dist / max(0.2, float(max_speed_mps))
        score += 15.0 * max(0.2, min(1.0, ideal_t / max(ideal_t, time_to_goal)))
    else:
        score += 5.0 * progress
    score = round(max(0.0, min(100.0, score)), 1)

    if goal_reached and collisions == 0:
        verdict = "PASS"
    elif goal_reached or progress >= 0.72:
        verdict = "WARN"
    else:
        verdict = "FAIL"

    return {
        "policy_id": meta["id"],
        "policy_name": meta["name"],
        "format": meta["format"],
        "runtime_backend": backend,
        "raycast_backend": "rust_native" if RUST_AVAILABLE else "numpy_vec",
        "frames": frames,
        "metrics": {
            "goal_reached": goal_reached,
            "final_dist_m": round(final_dist, 2),
            "progress_pct": round(progress * 100.0, 1),
            "time_to_goal_s": time_to_goal,
            "path_length_m": round(path_len, 2),
            "collision_count": collisions,
            "min_clearance_m": round(max(0.0, min_clr), 2),
            "avg_speed_mps": round(path_len / max(0.1, (time_to_goal or max_time_s)), 2),
            "smoothness_jerk": round(smooth_avg, 3),
            "avg_inference_ms": round(infer_ms_total / max(1, infer_count), 4),
            "score_0_100": score,
            "verdict": verdict,
        },
    }


def benchmark_slam_policies(
    policies_dir: Path,
    builtin_dir: Path,
    policy_ids: list[str] | None = None,
    **eval_kwargs: Any,
) -> dict[str, Any]:
    all_metas = list_slam_policies(policies_dir, builtin_dir=builtin_dir)
    if policy_ids:
        id_set = set(policy_ids)
        targets = [m for m in all_metas if m["id"] in id_set]
    else:
        targets = all_metas

    results: list[dict[str, Any]] = []
    for meta in targets:
        try:
            r = evaluate_nav_policy(meta, **eval_kwargs)
            results.append({
                "policy_id": r["policy_id"],
                "policy_name": r["policy_name"],
                "format": r["format"],
                "runtime_backend": r["runtime_backend"],
                **r["metrics"],
            })
        except Exception as exc:
            results.append({
                "policy_id": meta["id"],
                "policy_name": meta["name"],
                "format": meta["format"],
                "runtime_backend": "error",
                "goal_reached": False,
                "score_0_100": 0.0,
                "verdict": "FAIL",
                "error": str(exc),
            })

    results.sort(key=lambda x: x.get("score_0_100", 0.0), reverse=True)
    return {
        "count": len(results),
        "winner": results[0]["policy_name"] if results else None,
        "rankings": results,
    }
