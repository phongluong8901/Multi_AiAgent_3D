"""MuJoCo Dynamics Simulator, 4-Block Locomotion Engine, Sensors, Voltage Sag & Sizing."""

from __future__ import annotations

import math
import re
from collections import deque
from pathlib import Path
from typing import Any

import numpy as np

from plugins.controllers.diff_drive import DiffDriveController
from plugins.controllers.ik_quadruped import QuadrupedIKController
from plugins.controllers.mecanum import MecanumController
from plugins.controllers.onnx_runner import ONNXPolicyController

from .aero_tunnel import compute_wind_tunnel_analysis
from .mjcf_exporter import assembly_to_mjcf, inject_hazards_into_worldbody


def _load_microduck_model_with_hazards(
    scene_xml: Path,
    hazards: list[dict[str, Any]] | None,
    surface_friction: float,
    mujoco_mod: Any,
) -> tuple[Any, list[dict[str, Any]]]:
    """Load MicroDuck MJCF scene XML, safely injecting hazards into <worldbody> while keeping <include> paths valid."""
    if not hazards:
        return mujoco_mod.MjModel.from_xml_path(str(scene_xml)), []
    import tempfile
    from xml.etree import ElementTree as ET

    root = ET.parse(str(scene_xml)).getroot()
    for inc in root.findall("include"):
        fn = inc.attrib.get("file", "")
        if fn and not Path(fn).is_absolute():
            inc.attrib["file"] = str((scene_xml.parent / fn).resolve())
    wb = root.find("worldbody")
    if wb is None:
        wb = ET.SubElement(root, "worldbody")
    h_cat = inject_hazards_into_worldbody(wb, hazards, surface_friction=surface_friction)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            suffix="_haz.xml",
            dir=str(scene_xml.parent),
            delete=False,
        ) as tf:
            tmp_path = Path(tf.name)
            tf.write(ET.tostring(root, encoding="unicode"))
        model = mujoco_mod.MjModel.from_xml_path(str(tmp_path))
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
    return model, h_cat


def compute_impact_failure_assessment(
    *,
    peak_impact_force_n: float,
    peak_accel_g: float,
    total_mass_kg: float,
    hazards: list[dict[str, Any]] | None,
    body_peak_force_n: dict[str, tuple[str, float]],
    material: dict[str, Any] | None = None,
    shell_wall_mm: float = 2.5,
    drop_height_m: float = 0.0,
) -> dict[str, Any]:
    """Evaluate local impact stress, delamination risk & structural failure verdict from MuJoCo shocks."""
    mat = material or {}
    mat_name = str(mat.get("name") or mat.get("id") or "PETG_Tough")
    yield_xy = max(5.0, float(mat.get("yield_xy_mpa", 42.0)))
    yield_z = max(3.0, float(mat.get("yield_z_mpa", 20.0)))
    wall = max(0.8, min(12.0, float(shell_wall_mm or 2.5)))

    pot_energy_j = max(0.0, float(total_mass_kg)) * 9.81 * max(0.0, float(drop_height_m))
    for hz in (hazards or []):
        if isinstance(hz, dict) and str(hz.get("kind", "")).startswith("falling"):
            m_h = max(0.05, float(hz.get("mass_kg", 1.0)))
            pos_raw = hz.get("pos_mm") or [0.0, 0.0, 450.0]
            h_m = max(0.0, (float(pos_raw[2]) if len(pos_raw) > 2 else 450.0) / 1000.0)
            pot_energy_j += m_h * 9.81 * h_m
    impulse_energy_j = 0.5 * max(0.0, peak_impact_force_n) * 0.008
    impact_energy_j = max(pot_energy_j, impulse_energy_j)

    contact_area_mm2 = max(14.0, 5.5 * wall * wall)
    est_stress_mpa = (max(0.0, peak_impact_force_n) / contact_area_mm2) * 1.45
    sf_xy = yield_xy / max(0.05, est_stress_mpa)
    sf_z = yield_z / max(0.05, est_stress_mpa)

    if sf_xy < 0.55 or peak_accel_g > 35.0:
        damage_level = "FRACTURE_DESTROYED"
        verdict = (
            f"NGUY CƠ PHÁ HỦY / GÃY VỠ ({mat_name}, thành {wall:.1f}mm): "
            f"Ứng suất va đập {est_stress_mpa:.1f} MPa vượt xa giới hạn chảy XY ({yield_xy:.0f} MPa). "
            "Cần tăng bề dày vỏ lên >= 4.0mm, thêm gân tăng cứng hoặc chuyển sang PETG-CF / Nhôm."
        )
    elif sf_xy < 1.0 or sf_z < 0.75 or peak_accel_g > 18.0:
        damage_level = "CRACK_DELAMINATION"
        verdict = (
            f"NGUY CƠ NỨT / TÁCH LỚP IN Z ({mat_name}, thành {wall:.1f}mm): "
            f"SF_Z = {sf_z:.2f}x dưới ngưỡng an toàn trước cú sốc {peak_accel_g:.1f}g. "
            "Nên xoay hướng in XY chịu uốn chính, tăng bề dày thành hoặc thêm đệm cao su giảm chấn."
        )
    elif sf_z < 1.35 or peak_accel_g > 10.0:
        damage_level = "PLASTIC_DEFORMATION"
        verdict = (
            f"BIẾN DẠNG DẺO CỤC BỘ ({mat_name}, thành {wall:.1f}mm): "
            f"Vỏ có thể móp/lún nhẹ tại điểm tiếp xúc (SF_XY={sf_xy:.2f}x, SF_Z={sf_z:.2f}x). "
            "Khuyến nghị bo góc fillet lớn và chạy lại FEM 3D ở Tab 2."
        )
    else:
        damage_level = "SAFE"
        verdict = (
            f"NGUYÊN VẸN ({mat_name}, thành {wall:.1f}mm): "
            f"Vỏ chịu tốt tải va đập {peak_impact_force_n:.1f} N (SF_XY={sf_xy:.2f}x, SF_Z={sf_z:.2f}x)."
        )

    damaged_parts: list[dict[str, Any]] = []
    for bid_str, (bname, pf) in sorted(body_peak_force_n.items(), key=lambda kv: kv[1][1], reverse=True)[:8]:
        st = (pf / contact_area_mm2) * 1.45
        p_sf_xy = yield_xy / max(0.05, st)
        p_sf_z = yield_z / max(0.05, st)
        if p_sf_xy < 0.55:
            p_status = "FRACTURE"
        elif p_sf_xy < 1.0 or p_sf_z < 0.75:
            p_status = "CRACK"
        elif p_sf_z < 1.35:
            p_status = "WARN"
        else:
            p_status = "SAFE"
        damaged_parts.append(
            {
                "body_id": bid_str,
                "name": bname,
                "peak_force_n": round(pf, 2),
                "estimated_stress_mpa": round(st, 2),
                "status": p_status,
            }
        )

    return {
        "material_name": mat_name,
        "shell_wall_mm": round(wall, 2),
        "peak_impact_force_n": round(peak_impact_force_n, 2),
        "peak_accel_g": round(peak_accel_g, 1),
        "impact_energy_j": round(impact_energy_j, 3),
        "effective_contact_area_mm2": round(contact_area_mm2, 1),
        "estimated_impact_stress_mpa": round(est_stress_mpa, 2),
        "yield_xy_mpa": round(yield_xy, 1),
        "yield_z_mpa": round(yield_z, 1),
        "safety_factor_xy": round(sf_xy, 2),
        "safety_factor_z": round(sf_z, 2),
        "damage_level": damage_level,
        "damaged_parts": damaged_parts,
        "verdict_vi": verdict,
    }


def _safe_body_id(raw: str, fallback: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", str(raw or "")).strip("_")
    return cleaned[:40] if cleaned else fallback


def _extract_frame_forces(
    model: Any,
    data: Any,
    mujoco_mod: Any,
    total_mass_kg: float,
    z_shift_mm: float = 0.0,
    joint_info: list[tuple[str, int, int, float]] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[int, tuple[float, float]]]:
    """Extract REAL MuJoCo contact force vectors, per-joint torque loads & per-body stress ratios.

    joint_info entries: (joint_name, actuator_idx, joint_id_or_minus1, stall_torque_nm)
    Returns (contact_vectors, joint_forces, body_load_by_bid).
    """
    contact_vectors: list[dict[str, Any]] = []
    body_force_n: dict[int, float] = {}
    body_load: dict[int, float] = {}

    if data.ncon > 0:
        c_force = np.zeros(6, dtype=np.float64)
        for ci in range(data.ncon):
            con = data.contact[ci]
            mujoco_mod.mj_contactForce(model, data, ci, c_force)
            # Contact frame rows: [normal, tangent1, tangent2] in world coordinates
            frame = np.asarray(con.frame, dtype=np.float64).reshape(3, 3)
            f_world = frame.T @ np.asarray(c_force[:3], dtype=np.float64)
            mag = float(np.linalg.norm(f_world))
            if mag < 0.25:
                continue
            pos = con.pos
            contact_vectors.append(
                {
                    "pos_mm": [
                        round(float(pos[0]) * 1000.0, 1),
                        round(float(pos[1]) * 1000.0, 1),
                        round(float(pos[2]) * 1000.0 + z_shift_mm, 1),
                    ],
                    "force_n": [
                        round(float(f_world[0]), 2),
                        round(float(f_world[1]), 2),
                        round(float(f_world[2]), 2),
                    ],
                    "mag_n": round(mag, 2),
                }
            )
            for gid in (int(con.geom1), int(con.geom2)):
                bid = int(model.geom_bodyid[gid])
                if bid > 0:
                    body_force_n[bid] = body_force_n.get(bid, 0.0) + mag

    contact_vectors.sort(key=lambda v: v["mag_n"], reverse=True)
    contact_vectors = contact_vectors[:12]

    joint_forces: list[dict[str, Any]] = []
    for jn, ai, jid, stall in (joint_info or []):
        tau = abs(float(data.actuator_force[ai])) if ai < len(data.actuator_force) else 0.0
        ratio = min(1.0, tau / max(0.05, float(stall)))
        if jid >= 0:
            anc = data.xanchor[jid]
            pos_mm = [
                round(float(anc[0]) * 1000.0, 1),
                round(float(anc[1]) * 1000.0, 1),
                round(float(anc[2]) * 1000.0 + z_shift_mm, 1),
            ]
            cbid = int(model.jnt_bodyid[jid])
            if cbid > 0:
                body_load[cbid] = max(body_load.get(cbid, 0.0), ratio)
                pbid = int(model.body_parentid[cbid])
                if pbid > 0:
                    body_load[pbid] = max(body_load.get(pbid, 0.0), ratio * 0.55)
        else:
            pos_mm = [0.0, 0.0, round(z_shift_mm, 1)]
        joint_forces.append(
            {
                "joint_name": jn,
                "pos_mm": pos_mm,
                "torque_nm": round(tau, 4),
                "load_ratio": round(ratio, 3),
            }
        )

    weight_ref = max(2.0, float(total_mass_kg) * 9.81 * 1.4)
    body_load_by_bid: dict[int, tuple[float, float]] = {}
    all_bids = set(body_force_n.keys()) | set(body_load.keys())
    for bid in all_bids:
        fn = body_force_n.get(bid, 0.0)
        c_ratio = min(1.0, fn / weight_ref)
        comb = max(body_load.get(bid, 0.0), c_ratio)
        body_load_by_bid[bid] = (round(comb, 3), round(fn, 2))

    return contact_vectors, joint_forces, body_load_by_bid


def scene_items_to_sim_assembly(
    scene_items: list[dict[str, Any]],
    hardware_registry: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Convert Tab 3 AssemblySceneItem[] into a runnable MuJoCo assembly dictionary."""
    if not scene_items:
        return {
            "id": "tab3_empty",
            "name": "Tab 3 Empty Assembly",
            "default_controller": "diff_drive",
            "battery_id": "battery_2s_18650",
            "parts": [
                {
                    "id": "chassis_default",
                    "name": "Khung mặc định",
                    "role": "chassis",
                    "color": "#38bdf8",
                    "pos_mm": [0.0, 0.0, 42.0],
                    "dimensions_mm": {"length": 180.0, "width": 120.0, "height": 6.0},
                    "mass_kg": 0.15,
                }
            ],
            "mates": [],
        }

    # Normalize parts with unique safe IDs
    norm_items: list[dict[str, Any]] = []
    used_ids: set[str] = set()
    for idx, it in enumerate(scene_items):
        base_id = _safe_body_id(it.get("uid") or it.get("ref_id") or f"part_{idx}", f"part_{idx}")
        pid = base_id
        suffix = 1
        while pid in used_ids:
            suffix += 1
            pid = f"{base_id}_{suffix}"
        used_ids.add(pid)

        source = str(it.get("source") or "hardware")
        ref_id = str(it.get("ref_id") or "")
        hw = hardware_registry.get(ref_id, {}) if source == "hardware" else {}
        cat = str(it.get("category") or hw.get("category") or ("custom_part" if source == "custom_part" else "component")).lower()
        name = str(it.get("name") or hw.get("name") or ref_id or pid)
        dims = it.get("dimensions_mm") or hw.get("dimensions_mm") or {"length": 40.0, "width": 30.0, "height": 15.0}
        pos_raw = it.get("pos_mm") or [0.0, 0.0, 30.0]
        pos = [
            float(pos_raw[0]) if len(pos_raw) > 0 else 0.0,
            float(pos_raw[1]) if len(pos_raw) > 1 else 0.0,
            float(pos_raw[2]) if len(pos_raw) > 2 else 30.0,
        ]
        mass_g = it.get("mass_g")
        if mass_g is not None and float(mass_g) > 0:
            mass_kg = max(0.005, float(mass_g) / 1000.0)
        else:
            mass_kg = max(0.005, float((hw.get("physics") or {}).get("mass_kg", 0.03)))

        is_caster = "caster" in ref_id.lower() or "caster" in name.lower()
        role = "wheel" if (cat == "wheel" and not is_caster) else cat
        norm_items.append(
            {
                "id": pid,
                "uid": str(it.get("uid") or pid),
                "source": source,
                "hardware_id": ref_id if source == "hardware" else "",
                "name": name,
                "role": role,
                "category": cat,
                "is_caster": is_caster,
                "color": str(it.get("color") or "#64748b"),
                "pos_mm": pos,
                "dimensions_mm": {
                    "length": max(4.0, float(dims.get("length", 40.0))),
                    "width": max(4.0, float(dims.get("width", 30.0))),
                    "height": max(3.0, float(dims.get("height", 15.0))),
                },
                "mass_kg": mass_kg,
            }
        )

    # Identify root chassis (largest custom_part footprint, else frame/chassis, else largest part)
    def footprint(p: dict[str, Any]) -> float:
        d = p["dimensions_mm"]
        return d["length"] * d["width"]

    custom_parts = [p for p in norm_items if p["source"] == "custom_part"]
    frame_parts = [p for p in norm_items if p["category"] in ("frame", "chassis", "body")]
    non_wheel_parts = [p for p in norm_items if p["role"] != "wheel"]
    if custom_parts:
        root = max(custom_parts, key=footprint)
    elif frame_parts:
        root = max(frame_parts, key=footprint)
    elif non_wheel_parts:
        root = max(non_wheel_parts, key=footprint)
    else:
        root = norm_items[0]

    # Ensure spawn clearance above floor plane (z=0)
    drive_wheels = [p for p in norm_items if p["role"] == "wheel"]
    min_z_all = min(p["pos_mm"][2] - p["dimensions_mm"]["height"] * 0.5 for p in norm_items)
    wheel_r_max = max((p["dimensions_mm"]["length"] * 0.5 for p in drive_wheels), default=0.0)
    z_lift = 0.0
    if min_z_all < 0.0:
        z_lift = -min_z_all + 2.0
    elif drive_wheels and root["pos_mm"][2] < wheel_r_max:
        z_lift = max(0.0, wheel_r_max + 8.0 - root["pos_mm"][2])
    if z_lift > 0.0:
        for p in norm_items:
            p["pos_mm"] = [p["pos_mm"][0], p["pos_mm"][1], round(p["pos_mm"][2] + z_lift, 2)]

    # Detect battery
    bat_item = next((p for p in norm_items if p["category"] == "battery" and p["hardware_id"] in hardware_registry), None)
    battery_id = bat_item["hardware_id"] if bat_item else "battery_2s_18650"

    # Detect motors and servo actuators
    motors = [p for p in norm_items if p["category"] == "motor" and p["hardware_id"] in hardware_registry]
    servos = [p for p in norm_items if p["category"] == "actuator" and p["id"] != root["id"]]

    mates: list[dict[str, Any]] = []
    if drive_wheels:
        is_mecanum = any("mecanum" in p["hardware_id"].lower() or "mecanum" in p["name"].lower() for p in drive_wheels)
        default_ctrl = "mecanum" if is_mecanum else "diff_drive"
        for p in norm_items:
            if p["id"] == root["id"]:
                continue
            if p["role"] == "wheel":
                # Pair wheel with nearest motor hardware profile for torque/RPM/current sizing
                nearest_motor_id = "jga25_370_motor"
                if motors:
                    wx, wy, wz = p["pos_mm"]
                    nearest = min(
                        motors,
                        key=lambda m: (m["pos_mm"][0] - wx) ** 2 + (m["pos_mm"][1] - wy) ** 2 + (m["pos_mm"][2] - wz) ** 2,
                    )
                    nearest_motor_id = nearest["hardware_id"]
                px, py, _ = p["pos_mm"]
                rx, ry, _ = root["pos_mm"]
                tag = "fl" if (px >= rx and py >= ry) else ("fr" if (px >= rx and py < ry) else ("bl" if py >= ry else "br"))
                mates.append(
                    {
                        "id": f"j_{tag}_{p['id']}",
                        "parent": root["id"],
                        "child": p["id"],
                        "joint_type": "continuous",
                        "axis": [0, 1, 0],
                        "actuator_hardware_id": nearest_motor_id,
                    }
                )
            else:
                mates.append({"id": f"m_{p['id']}", "parent": root["id"], "child": p["id"], "joint_type": "fixed"})
    elif len(servos) >= 2:
        all_names = " ".join(p["name"].lower() for p in norm_items)
        default_ctrl = "ik_quadruped" if (len(servos) >= 8 or "quad" in all_names or "orion" in all_names) else "onnx_runner"
        act_set = {p["id"] for p in servos[:12]}
        for p in norm_items:
            if p["id"] == root["id"]:
                continue
            if p["id"] in act_set:
                mates.append(
                    {
                        "id": f"j_servo_{p['id']}",
                        "parent": root["id"],
                        "child": p["id"],
                        "joint_type": "revolute",
                        "axis": [0, 1, 0],
                        "limit_min_deg": -45.0,
                        "limit_max_deg": 45.0,
                        "actuator_hardware_id": p["hardware_id"] if p["hardware_id"] in hardware_registry else "feetech_sts3215",
                    }
                )
            else:
                mates.append({"id": f"m_{p['id']}", "parent": root["id"], "child": p["id"], "joint_type": "fixed"})
    else:
        default_ctrl = "diff_drive"
        for p in norm_items:
            if p["id"] != root["id"]:
                mates.append({"id": f"m_{p['id']}", "parent": root["id"], "child": p["id"], "joint_type": "fixed"})

    # Keep root first in parts list
    ordered_parts = [root] + [p for p in norm_items if p["id"] != root["id"]]

    # Descriptive Vietnamese robot identity name
    combined_txt = " ".join(f"{p['hardware_id']} {p['name']} {p['uid']}".lower() for p in norm_items)
    if "microduck" in combined_txt:
        asm_name = f"Cụm Tab 3: MicroDuck ({len(ordered_parts)} chi tiết)"
    elif "orion" in combined_txt:
        asm_name = f"Cụm Tab 3: Orion Quadruped ({len(ordered_parts)} chi tiết)"
    elif drive_wheels and default_ctrl == "mecanum":
        asm_name = f"Cụm Tab 3: Rover Mecanum ({len(ordered_parts)} chi tiết)"
    elif drive_wheels:
        asm_name = f"Cụm Tab 3: Rover vi sai ({len(ordered_parts)} chi tiết)"
    elif len(servos) >= 2:
        asm_name = f"Cụm Tab 3: Robot chân ({len(ordered_parts)} chi tiết)"
    else:
        asm_name = f"Cụm lắp ghép Tab 3 ({len(ordered_parts)} chi tiết)"

    return {
        "id": "tab3_live_assembly",
        "name": asm_name,
        "default_controller": default_ctrl,
        "battery_id": battery_id,
        "parts": ordered_parts,
        "mates": mates,
    }


def _build_controller(
    controller_name: str,
    onnx_path: str | None = None,
    control_config: dict[str, Any] | None = None,
    custom_controller: dict[str, Any] | None = None,
    policy_meta: dict[str, Any] | None = None,
    default_ctrl: list[float] | None = None,
) -> Any:
    if custom_controller is not None:
        from engines.math_lab.solver import FormulaSimController

        return FormulaSimController(custom_controller)
    cc = control_config or {}
    pm = policy_meta or {}
    cname = controller_name.lower().strip()
    if cname == "mecanum":
        return MecanumController(
            vx_mps=float(cc.get("target_linear_mps", 0.35)),
            vy_mps=float(cc.get("target_lateral_mps", 0.20)),
            wz_rps=float(cc.get("target_angular_rps", 0.15)),
        )
    if cname == "ik_quadruped":
        return QuadrupedIKController(
            gait_freq_hz=max(0.2, min(5.0, float(cc.get("gait_freq_hz", 1.6)))),
            stride_mm=max(5.0, min(120.0, float(cc.get("stride_mm", 32.0)))),
            step_height_mm=max(2.0, min(60.0, float(cc.get("step_height_mm", 18.0)))),
        )
    if cname == "onnx_runner":
        resolved_path = pm.get("path") or onnx_path
        action_scale = float(cc.get("action_scale") or pm.get("action_scale") or 0.25)
        control_hz = float(cc.get("control_hz") or pm.get("control_hz") or 50.0)
        obs_mode = str(cc.get("obs_mode") or pm.get("obs_mode") or "auto")
        return ONNXPolicyController(
            model_path=str(resolved_path) if resolved_path else None,
            gait_freq_hz=max(0.2, min(5.0, float(cc.get("gait_freq_hz", 1.8)))),
            action_scale=action_scale,
            control_hz=control_hz,
            obs_mode=obs_mode,
            default_ctrl=default_ctrl,
            command_vel=(
                float(cc.get("target_linear_mps", 0.25)),
                float(cc.get("target_lateral_mps", 0.0)),
                float(cc.get("target_angular_rps", 0.0)),
            ),
        )
    return DiffDriveController(
        target_linear_mps=float(cc.get("target_linear_mps", 0.45)),
        target_angular_rps=float(cc.get("target_angular_rps", 0.2)),
    )


def _quat_tilt_deg(qw: float, qx: float, qy: float, qz: float) -> float:
    # Angle between body local +Z and world +Z
    z_world = 1.0 - 2.0 * (qx * qx + qy * qy)
    z_clamped = max(-1.0, min(1.0, z_world))
    return math.degrees(math.acos(z_clamped))


def _read_mujoco_sensor(model: Any, data: Any, sensor_name: str, expected_dim: int) -> list[float] | None:
    """Read real physics sensor values directly from MuJoCo data.sensordata."""
    import mujoco  # type: ignore

    sid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_SENSOR, sensor_name)
    if sid < 0:
        return None
    adr = int(model.sensor_adr[sid])
    dim = int(model.sensor_dim[sid])
    if dim < expected_dim or adr + expected_dim > len(data.sensordata):
        return None
    return [float(data.sensordata[adr + i]) for i in range(expected_dim)]


def _rotate_vec_by_quat_wxyz(vec: list[float], quat_wxyz: list[float]) -> tuple[float, float, float]:
    w, x, y, z = float(quat_wxyz[0]), float(quat_wxyz[1]), float(quat_wxyz[2]), float(quat_wxyz[3])
    vx, vy, vz = float(vec[0]), float(vec[1]), float(vec[2])
    # q * v * q^-1
    tx = 2.0 * (y * vz - z * vy)
    ty = 2.0 * (z * vx - x * vz)
    tz = 2.0 * (x * vy - y * vx)
    rx = vx + w * tx + (y * tz - z * ty)
    ry = vy + w * ty + (z * tx - x * tz)
    rz = vz + w * tz + (x * ty - y * tx)
    return (rx, ry, rz)


def run_mujoco_simulation(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
    controller_name: str | None = None,
    duration_s: float = 2.0,
    gravity_z: float = -9.81,
    surface_friction: float = 0.85,
    air_density: float = 1.225,
    drop_height_m: float = 0.0,
    onnx_model_path: str | None = None,
    weight_config: dict[str, Any] | None = None,
    actuator_config: dict[str, Any] | None = None,
    sensor_config: dict[str, Any] | None = None,
    control_config: dict[str, Any] | None = None,
    custom_controller: dict[str, Any] | None = None,
    policy_meta: dict[str, Any] | None = None,
    hazards: list[dict[str, Any]] | None = None,
    impact_material: dict[str, Any] | None = None,
    shell_wall_mm: float = 2.5,
    wind_mps: list[float] | None = None,
    drag_coeff: float = 0.85,
) -> dict[str, Any]:
    """Run MuJoCo 4-Block physics simulation with sensors, voltage sag, trajectory & BOM sizing."""
    wc = weight_config or {}
    ac = actuator_config or {}
    sc = sensor_config or {}
    cc = control_config or {}

    if custom_controller is not None:
        ctrl_key = f"mathlab:{custom_controller.get('id', 'custom')}"
    else:
        ctrl_key = controller_name or ("onnx_runner" if policy_meta else assembly.get("default_controller", "diff_drive"))
    controller = _build_controller(
        ctrl_key,
        onnx_path=onnx_model_path,
        control_config=cc,
        custom_controller=custom_controller,
        policy_meta=policy_meta,
    )
    policy_runtime_info = controller.runtime_info() if hasattr(controller, "runtime_info") else None
    kp_scale = float(cc.get("kp_scale", 1.0))

    hazard_catalog: list[dict[str, Any]] = []
    xml_str, actuated_joints = assembly_to_mjcf(
        assembly=assembly,
        hardware_registry=hardware_registry,
        gravity_z=gravity_z,
        surface_friction=surface_friction,
        air_density=air_density,
        drop_height_m=drop_height_m,
        weight_config=wc,
        actuator_config=ac,
        kp_scale=kp_scale,
        hazards=hazards,
        hazard_catalog_out=hazard_catalog,
    )

    bat_override = str(ac.get("battery_id_override") or "").strip()
    battery_id = bat_override if (bat_override and bat_override in hardware_registry) else assembly.get("battery_id", "battery_2s_18650")
    bat_hw = hardware_registry.get(battery_id, {})
    bat_prof = bat_hw.get(
        "battery_profile",
        {
            "nominal_voltage_v": 7.4,
            "full_voltage_v": 8.4,
            "cutoff_voltage_v": 6.4,
            "capacity_mah": 2600,
            "internal_resistance_ohm": 0.085,
            "max_continuous_a": 15.0,
        },
    )

    v_oc = float(bat_prof.get("nominal_voltage_v", 7.4))
    v_cutoff = float(bat_prof.get("cutoff_voltage_v", 6.4))
    r_int = float(bat_prof.get("internal_resistance_ohm", 0.085))
    cap_mah = float(bat_prof.get("capacity_mah", 2600.0))

    # Sensor noise configuration (Block 3)
    rng = np.random.default_rng(int(sc.get("seed", 42)))
    encoder_ppr = max(16.0, float(sc.get("encoder_ppr", 400.0)))
    wheel_slip_ratio = max(0.0, min(0.6, float(sc.get("wheel_slip_ratio", 0.03))))
    imu_accel_noise = max(0.0, float(sc.get("imu_accel_noise_std", 0.12)))
    imu_gyro_noise = max(0.0, float(sc.get("imu_gyro_noise_std", 0.015)))
    imu_gyro_bias = float(sc.get("imu_gyro_bias_rps", 0.008))
    enable_contact_sensor = bool(sc.get("enable_contact_sensor", True))

    # Build body catalog for 3D locomotion replay
    body_catalog: list[dict[str, Any]] = []
    total_mass_kg = float(wc.get("payload_kg", 0.0))
    mass_scale = max(0.2, min(5.0, float(wc.get("mass_scale", 1.0))))
    for p in assembly.get("parts", []):
        hw = hardware_registry.get(p.get("hardware_id", ""), {})
        dims = p.get("dimensions_mm") or hw.get("dimensions_mm") or {"length": 40.0, "width": 30.0, "height": 15.0}
        m_part = max(0.005, float(p.get("mass_kg", (hw.get("physics") or {}).get("mass_kg", 0.05)))) * mass_scale
        total_mass_kg += m_part
        role = str(p.get("role") or hw.get("category") or "structure")
        body_catalog.append(
            {
                "id": p["id"],
                "uid": str(p.get("uid") or p["id"]),
                "hardware_id": str(p.get("hardware_id") or ""),
                "name": str(p.get("name") or p["id"]),
                "role": role,
                "color": str(p.get("color") or "#64748b"),
                "dims_mm": [
                    round(max(4.0, float(dims.get("length", 40.0))), 2),
                    round(max(4.0, float(dims.get("width", 30.0))), 2),
                    round(max(3.0, float(dims.get("height", 15.0))), 2),
                ],
            }
        )

    base_electronics_a = 0.22
    joint_names = [j["joint_name"] for j in actuated_joints]
    duration_s = max(0.3, min(10.0, float(duration_s)))
    dt = 0.002
    steps = int(duration_s / dt)
    sample_stride = max(1, steps // 80)

    solver_backend = "mujoco"
    time_series: list[dict[str, Any]] = []
    trajectory_frames: list[dict[str, Any]] = []
    sensor_telemetry: list[dict[str, Any]] = []
    joint_tracking: list[dict[str, Any]] = []
    joint_qpos_addr: dict[str, int] = {}
    torque_samples: dict[str, list[float]] = {jn: [] for jn in joint_names}
    rpm_samples: dict[str, list[float]] = {jn: [] for jn in joint_names}
    power_samples: list[float] = []
    current_samples: list[float] = []
    voltage_samples: list[float] = []
    peak_contact_force_n = 0.0
    peak_accel_g = 0.0
    body_peak_force_n: dict[str, tuple[str, float]] = {}
    prev_root_vel: np.ndarray | None = None
    final_displacement_m = 0.0
    max_tilt_deg = 0.0
    if hazard_catalog:
        body_catalog.extend(hazard_catalog)

    # Control delay buffers (real actuator latency)
    delay_buffers: dict[str, deque[float]] = {}
    for j in actuated_joints:
        delay_steps = max(1, int(round(j["control_delay_ms"] / (dt * 1000.0))))
        delay_buffers[j["joint_name"]] = deque([0.0] * delay_steps, maxlen=delay_steps)

    # Odometry drift tracking (real MuJoCo velocity/wheel integration + sensor noise)
    est_x_m = 0.0
    est_y_m = 0.0
    prev_true_xy = (0.0, 0.0)
    prev_sample_t = 0.0

    import mujoco  # type: ignore

    try:
        model = mujoco.MjModel.from_xml_string(xml_str)
        data = mujoco.MjData(model)
        mujoco.mj_forward(model, data)
    except Exception as exc:
        raise RuntimeError(f"Lỗi biên dịch mô hình MJCF trong MuJoCo: {exc}") from exc

    start_xy = (float(data.qpos[0]), float(data.qpos[1])) if len(data.qpos) >= 2 else (0.0, 0.0)
    prev_true_xy = start_xy
    joint_qvel_addr: dict[str, int] = {}
    for j in actuated_joints:
        jid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_JOINT, j["joint_name"])
        joint_qvel_addr[j["joint_name"]] = int(model.jnt_dofadr[jid]) if jid >= 0 else 0
        joint_qpos_addr[j["joint_name"]] = int(model.jnt_qposadr[jid]) if jid >= 0 else 0

    body_ids: list[tuple[str, int]] = []
    for bc in body_catalog:
        bid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, bc["id"])
        if bid >= 0:
            body_ids.append((bc["id"], bid))
    joint_info_sim: list[tuple[str, int, int, float]] = [
        (
            j["joint_name"],
            idx,
            int(mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_JOINT, j["joint_name"])),
            float(j["stall_torque_nm"]),
        )
        for idx, j in enumerate(actuated_joints)
    ]
    total_mass_sim_kg = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 0.5
    wind_vec = np.array(
        [
            float(wind_mps[0]) if wind_mps and len(wind_mps) > 0 else 0.0,
            float(wind_mps[1]) if wind_mps and len(wind_mps) > 1 else 0.0,
            float(wind_mps[2]) if wind_mps and len(wind_mps) > 2 else 0.0,
        ],
        dtype=np.float64,
    )
    eff_cd = max(0.0, min(2.5, float(drag_coeff)))
    root_bid = 1 if model.nbody > 1 else 0
    peak_aero_drag_n = 0.0
    ref_area_m2 = max(0.015, min(0.6, 0.04 * (total_mass_sim_kg ** 0.5)))

    for step in range(steps):
        t = step * dt
        state = {"qpos": data.qpos.tolist(), "qvel": data.qvel.tolist()}
        targets = controller.compute_targets(t, joint_names, state)

        prev_v = voltage_samples[-1] if voltage_samples else v_oc
        voltage_scale = max(0.45, min(1.0, prev_v / max(1.0, v_oc)))

        for idx, j in enumerate(actuated_joints):
            jn = j["joint_name"]
            buf = delay_buffers[jn]
            delayed_cmd = buf[0]
            buf.append(float(targets.get(jn, 0.0)))
            if idx < model.nu:
                data.ctrl[idx] = delayed_cmd * voltage_scale

        # Quadratic aerodynamic wind/drag force: F = -0.5 * rho * Cd * A * |v_rel| * v_rel
        if root_bid > 0 and (float(np.linalg.norm(wind_vec)) > 1e-4 or eff_cd > 0.0):
            v_body = np.array(data.qvel[:3], dtype=np.float64) if len(data.qvel) >= 3 else np.zeros(3)
            v_rel = v_body - wind_vec
            speed_rel = float(np.linalg.norm(v_rel))
            if speed_rel > 1e-4:
                f_aero = -0.5 * float(air_density) * eff_cd * ref_area_m2 * speed_rel * v_rel
                data.xfrc_applied[root_bid, :3] = f_aero
                f_mag = float(np.linalg.norm(f_aero))
                if f_mag > peak_aero_drag_n:
                    peak_aero_drag_n = f_mag

        mujoco.mj_step(model, data)

        total_current_a = base_electronics_a
        total_power_w = 0.0
        step_peak_torque = 0.0
        step_rpm_sum = 0.0

        for idx, j in enumerate(actuated_joints):
            jn = j["joint_name"]
            tau = abs(float(data.actuator_force[idx])) if idx < len(data.actuator_force) else 0.0
            dof_adr = joint_qvel_addr[jn]
            omega = abs(float(data.qvel[dof_adr])) if dof_adr < len(data.qvel) else 0.0
            rpm = omega * 60.0 / (2.0 * math.pi)
            step_rpm_sum += rpm

            stall = max(0.05, j["stall_torque_nm"])
            load_ratio = min(1.2, tau / stall)
            i_act = j["idle_current_a"] + load_ratio * (j["stall_current_a"] - j["idle_current_a"])
            total_current_a += i_act
            mech_power = (tau * omega) / max(0.25, j["gear_efficiency"])
            total_power_w += max(mech_power, i_act * prev_v * 0.5)
            step_peak_torque = max(step_peak_torque, tau)

            torque_samples[jn].append(tau)
            rpm_samples[jn].append(rpm)

        v_bat = max(0.0, v_oc - total_current_a * r_int)
        voltage_samples.append(v_bat)
        current_samples.append(total_current_a)
        power_samples.append(total_power_w)

        step_contact_n = 0.0
        if data.ncon > 0:
            c_force = np.zeros(6, dtype=np.float64)
            for ci in range(data.ncon):
                mujoco.mj_contactForce(model, data, ci, c_force)
                f_mag = float(np.linalg.norm(c_force[:3]))
                step_contact_n += f_mag
                if f_mag > 0.5:
                    con = data.contact[ci]
                    for gid_c in (int(con.geom1), int(con.geom2)):
                        bid_c = int(model.geom_bodyid[gid_c])
                        if bid_c > 0:
                            bn_c = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid_c) or f"body_{bid_c}"
                            if not bn_c.startswith("haz_"):
                                prev_pf = body_peak_force_n.get(bn_c, (bn_c, 0.0))[1]
                                if f_mag > prev_pf:
                                    body_peak_force_n[bn_c] = (bn_c, f_mag)
            peak_contact_force_n = max(peak_contact_force_n, step_contact_n)

        if len(data.qvel) >= 3:
            cur_v = np.asarray(data.qvel[:3], dtype=np.float64)
            if prev_root_vel is not None:
                a_mag = float(np.linalg.norm(cur_v - prev_root_vel)) / dt
                peak_accel_g = max(peak_accel_g, min(120.0, a_mag / 9.81))
            prev_root_vel = cur_v.copy()
        if total_mass_sim_kg > 0.01:
            peak_accel_g = max(peak_accel_g, min(120.0, step_contact_n / (total_mass_sim_kg * 9.81)))

        if step % sample_stride == 0:
            root_pos_m = data.qpos[:3] if len(data.qpos) >= 3 else np.zeros(3)
            root_quat = data.qpos[3:7] if len(data.qpos) >= 7 else np.array([1.0, 0.0, 0.0, 0.0])
            max_tilt_deg = max(max_tilt_deg, _quat_tilt_deg(float(root_quat[0]), float(root_quat[1]), float(root_quat[2]), float(root_quat[3])))

            time_series.append(
                {
                    "t_s": round(t, 3),
                    "voltage_v": round(v_bat, 3),
                    "current_a": round(total_current_a, 3),
                    "power_w": round(total_power_w, 2),
                    "peak_torque_nm": round(step_peak_torque, 4),
                    "chassis_z_mm": round(float(root_pos_m[2]) * 1000.0, 2),
                }
            )

            c_vecs, j_forces, b_loads = _extract_frame_forces(
                model,
                data,
                mujoco,
                total_mass_sim_kg,
                z_shift_mm=0.0,
                joint_info=joint_info_sim,
            )
            bodies_pose = [
                {
                    "id": bname,
                    "pos_mm": [
                        round(float(data.xpos[bid][0]) * 1000.0, 2),
                        round(float(data.xpos[bid][1]) * 1000.0, 2),
                        round(float(data.xpos[bid][2]) * 1000.0, 2),
                    ],
                    "quat": [
                        round(float(data.xquat[bid][0]), 5),
                        round(float(data.xquat[bid][1]), 5),
                        round(float(data.xquat[bid][2]), 5),
                        round(float(data.xquat[bid][3]), 5),
                    ],
                    "load_ratio": b_loads.get(bid, (0.0, 0.0))[0],
                    "force_n": b_loads.get(bid, (0.0, 0.0))[1],
                }
                for bname, bid in body_ids
            ]
            trajectory_frames.append(
                {
                    "t_s": round(t, 3),
                    "root_pos_mm": [
                        round(float(root_pos_m[0]) * 1000.0, 2),
                        round(float(root_pos_m[1]) * 1000.0, 2),
                        round(float(root_pos_m[2]) * 1000.0, 2),
                    ],
                    "root_quat": [
                        round(float(root_quat[0]), 5),
                        round(float(root_quat[1]), 5),
                        round(float(root_quat[2]), 5),
                        round(float(root_quat[3]), 5),
                    ],
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "contact_vectors": c_vecs,
                    "joint_forces": j_forces,
                    "bodies": bodies_pose,
                }
            )

            # Block 3: REAL MuJoCo <sensor> data.sensordata + optional configured noise
            raw_acc = _read_mujoco_sensor(model, data, "imu_accel", 3) or [0.0, 0.0, -gravity_z]
            raw_gyro = _read_mujoco_sensor(model, data, "imu_gyro", 3) or [
                0.0,
                0.0,
                float(data.qvel[5]) if len(data.qvel) >= 6 else 0.0,
            ]
            raw_lin_vel = _read_mujoco_sensor(model, data, "imu_lin_vel", 3)
            raw_quat = _read_mujoco_sensor(model, data, "imu_quat", 4) or [
                float(v) for v in root_quat.tolist()
            ]
            dt_s = max(1e-3, t - prev_sample_t) if step > 0 else sample_stride * dt
            prev_sample_t = t

            imu_ax = float(raw_acc[0] + rng.normal(0.0, imu_accel_noise))
            imu_ay = float(raw_acc[1] + rng.normal(0.0, imu_accel_noise))
            imu_az = float(raw_acc[2] + rng.normal(0.0, imu_accel_noise))
            imu_gz = float(raw_gyro[2] + imu_gyro_bias + rng.normal(0.0, imu_gyro_noise))

            true_x = float(root_pos_m[0]) - start_xy[0]
            true_y = float(root_pos_m[1]) - start_xy[1]
            if raw_lin_vel is not None:
                wx, wy, _ = _rotate_vec_by_quat_wxyz(raw_lin_vel, raw_quat)
                dx = wx * dt_s
                dy = wy * dt_s
            else:
                dx = float(root_pos_m[0]) - prev_true_xy[0]
                dy = float(root_pos_m[1]) - prev_true_xy[1]
            prev_true_xy = (float(root_pos_m[0]), float(root_pos_m[1]))
            slip_scale = max(0.35, 1.0 - wheel_slip_ratio + float(rng.normal(0.0, wheel_slip_ratio * 0.5 + 0.005)))
            quant_m = (2.0 * math.pi * 0.0325) / encoder_ppr
            est_x_m += round((dx * slip_scale) / max(1e-5, quant_m)) * quant_m
            est_y_m += round((dy * slip_scale + abs(dx) * imu_gyro_bias * 0.25) / max(1e-5, quant_m)) * quant_m

            avg_rpm = step_rpm_sum / max(1, len(actuated_joints))
            sensor_telemetry.append(
                {
                    "t_s": round(t, 3),
                    "imu_ax": round(imu_ax, 3),
                    "imu_ay": round(imu_ay, 3),
                    "imu_az": round(imu_az, 3),
                    "imu_gz": round(imu_gz, 4),
                    "true_x_m": round(true_x, 4),
                    "true_y_m": round(true_y, 4),
                    "est_x_m": round(est_x_m, 4),
                    "est_y_m": round(est_y_m, 4),
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "encoder_rpm_avg": round(avg_rpm, 1),
                }
            )
            jt_map: dict[str, dict[str, float]] = {}
            for idx, j in enumerate(actuated_joints[:16]):
                jn = j["joint_name"]
                qa = joint_qpos_addr.get(jn, 0)
                va = joint_qvel_addr.get(jn, 0)
                actual_val = float(data.qvel[va]) if j["joint_type"] == "continuous" else float(data.qpos[qa])
                target_val = float(data.ctrl[idx]) if idx < model.nu else 0.0
                jt_map[jn] = {
                    "actual": round(actual_val, 4),
                    "target": round(target_val, 4),
                }
            joint_tracking.append({"t_s": round(t, 3), "joints": jt_map})

    if len(data.qpos) >= 2:
        final_displacement_m = math.hypot(
            float(data.qpos[0]) - start_xy[0],
            float(data.qpos[1]) - start_xy[1],
        )

    # Aggregate actuator sizing & BOM table
    actuator_metrics: list[dict[str, Any]] = []
    for j in actuated_joints:
        jn = j["joint_name"]
        taus = torque_samples.get(jn) or [0.0]
        rpms = rpm_samples.get(jn) or [0.0]
        peak_t = max(taus)
        rms_t = math.sqrt(sum(x * x for x in taus) / len(taus))
        peak_rpm = max(rpms)
        utilization = peak_t / max(0.05, j["stall_torque_nm"])
        actuator_metrics.append(
            {
                "joint_name": jn,
                "hardware_id": j["hardware_id"],
                "hardware_name": j["hardware_name"],
                "peak_torque_nm": round(peak_t, 4),
                "rms_torque_nm": round(rms_t, 4),
                "rated_stall_nm": round(j["stall_torque_nm"], 3),
                "utilization_pct": round(utilization * 100.0, 1),
                "peak_rpm": round(peak_rpm, 1),
                "rated_rpm": round(j["no_load_rpm"], 1),
                "status": "OVERLOAD" if utilization > 0.85 else ("MARGINAL" if utilization > 0.65 else "OK"),
                "unit_price_usd": j["unit_price_usd"],
            }
        )

    min_v = min(voltage_samples) if voltage_samples else v_oc
    avg_current = sum(current_samples) / len(current_samples) if current_samples else base_electronics_a
    peak_current = max(current_samples) if current_samples else base_electronics_a
    avg_power = sum(power_samples) / len(power_samples) if power_samples else 0.0
    peak_power = max(power_samples) if power_samples else 0.0
    est_runtime_min = (cap_mah / 1000.0) / max(0.05, avg_current) * 60.0 * 0.85

    odom_drift_mm = 0.0
    if sensor_telemetry:
        last_s = sensor_telemetry[-1]
        odom_drift_mm = math.hypot(last_s["true_x_m"] - last_s["est_x_m"], last_s["true_y_m"] - last_s["est_y_m"]) * 1000.0

    # Engineering advisories (Vietnamese, zero emojis)
    advisories: list[str] = []
    overloaded = [a["joint_name"] for a in actuator_metrics if a["status"] == "OVERLOAD"]
    if overloaded:
        advisories.append(f"Cảnh báo quá tải mô-men tại khớp: {', '.join(overloaded[:4])} (>85% stall torque). Nên tăng cấp động cơ hoặc giảm tải trọng.")
    if min_v <= v_cutoff:
        advisories.append(f"Nguy cơ sụt áp (Brownout): điện áp tối thiểu {min_v:.2f}V <= ngưỡng cắt {v_cutoff:.2f}V. Nên dùng pin nội trở thấp hơn hoặc tụ bù.")
    weight_n = max(1.0, total_mass_kg * abs(gravity_z))
    if peak_contact_force_n > 3.0 * weight_n:
        advisories.append(f"Lực va đập đỉnh cao ({peak_contact_force_n:.1f} N > 3x trọng lượng) — khuyến nghị kiểm tra ứng suất khung ở Tab FEA.")
    if odom_drift_mm > 60.0:
        advisories.append(f"Sai số Odometry đáng kể ({odom_drift_mm:.0f} mm) do trượt bánh/nhiễu — nên kết hợp IMU hoặc LiDAR SLAM.")
    if not advisories:
        advisories.append("Tất cả thông số động cơ, pin và ổn định khung nằm trong ngưỡng an toàn.")

    # Build consolidated procurement BOM
    bom_counts: dict[str, dict[str, Any]] = {}
    for p in assembly.get("parts", []):
        hw_id = p.get("hardware_id")
        if hw_id and hw_id in hardware_registry:
            hw = hardware_registry[hw_id]
            entry = bom_counts.setdefault(
                hw_id,
                {
                    "id": hw_id,
                    "name": hw.get("name", hw_id),
                    "category": hw.get("category", "component"),
                    "qty": 0,
                    "unit_price_usd": float(hw.get("unit_price_usd", 5.0)),
                    "unit_mass_g": round(float(hw.get("physics", {}).get("mass_kg", 0.05)) * 1000.0, 1),
                },
            )
            entry["qty"] += 1

    bom_items = []
    total_bom_usd = 0.0
    for item in bom_counts.values():
        subtotal = round(item["qty"] * item["unit_price_usd"], 2)
        total_bom_usd += subtotal
        bom_items.append({**item, "subtotal_usd": subtotal})

    return {
        "solver_backend": solver_backend,
        "controller": ctrl_key,
        "duration_s": duration_s,
        "drop_height_m": drop_height_m,
        "displacement_m": round(final_displacement_m, 4),
        "peak_shock_force_n": round(peak_contact_force_n, 2),
        "battery": {
            "battery_id": battery_id,
            "nominal_voltage_v": v_oc,
            "min_voltage_v": round(min_v, 3),
            "voltage_sag_v": round(v_oc - min_v, 3),
            "cutoff_voltage_v": v_cutoff,
            "brownout_risk": min_v <= v_cutoff,
            "avg_current_a": round(avg_current, 3),
            "peak_current_a": round(peak_current, 3),
            "avg_power_w": round(avg_power, 2),
            "peak_power_w": round(peak_power, 2),
            "estimated_runtime_min": round(est_runtime_min, 1),
        },
        "actuators": actuator_metrics,
        "bom": {
            "items": bom_items,
            "total_estimated_usd": round(total_bom_usd, 2),
        },
        "time_series": time_series,
        "body_catalog": body_catalog,
        "trajectory_frames": trajectory_frames,
        "sensor_telemetry": sensor_telemetry,
        "joint_tracking": joint_tracking,
        "sim_summary": {
            "robot_name": str(assembly.get("name") or assembly.get("id") or "Robot"),
            "robot_id": str(assembly.get("id") or "custom"),
            "part_count": len(body_catalog),
            "total_mass_kg": round(total_mass_kg, 3),
            "payload_kg": round(float(wc.get("payload_kg", 0.0)), 3),
            "actuator_count": len(actuator_metrics),
            "avg_speed_mps": round(final_displacement_m / max(0.1, duration_s), 3),
            "max_tilt_deg": round(max_tilt_deg, 1),
            "odom_drift_mm": round(odom_drift_mm, 1),
            "peak_aero_drag_n": round(peak_aero_drag_n, 3),
            "wind_mps": [round(float(x), 2) for x in wind_vec.tolist()],
            "drag_coeff": round(eff_cd, 2),
            "aero_report": compute_wind_tunnel_analysis(
                dims_mm=[240.0, 180.0, 120.0],
                mass_kg=total_mass_sim_kg,
                wind_mps=wind_vec.tolist(),
                robot_speed_mps=final_displacement_m / max(0.1, duration_s),
                air_density=air_density,
                drag_coeff=eff_cd,
                include_streamlines=False,
            ),
            "advisories": advisories,
        },
        "policy_runtime_info": controller.runtime_info() if hasattr(controller, "runtime_info") else policy_runtime_info,
        "impact_assessment": compute_impact_failure_assessment(
            peak_impact_force_n=peak_contact_force_n,
            peak_accel_g=peak_accel_g,
            total_mass_kg=total_mass_sim_kg,
            hazards=hazards,
            body_peak_force_n=body_peak_force_n,
            material=impact_material,
            shell_wall_mm=shell_wall_mm,
            drop_height_m=drop_height_m,
        ),
        "mjcf_xml": xml_str,
    }


def run_native_mjcf_simulation(
    base_dir: Path,
    template_id: str = "microduck_official",
    pose: str = "STAND",
    duration_s: float = 2.0,
    gravity_z: float = -9.81,
    surface_friction: float = 0.85,
    drop_height_m: float = 0.0,
    onnx_model_path: str | None = None,
    policy_meta: dict[str, Any] | None = None,
    weight_config: dict[str, Any] | None = None,
    actuator_config: dict[str, Any] | None = None,
    sensor_config: dict[str, Any] | None = None,
    control_config: dict[str, Any] | None = None,
    custom_controller: dict[str, Any] | None = None,
    hazards: list[dict[str, Any]] | None = None,
    impact_material: dict[str, Any] | None = None,
    shell_wall_mm: float = 2.5,
) -> dict[str, Any]:
    """Run authentic MuJoCo 4.1.0 physics directly on official MicroDuck MJCF + STL meshes."""
    import mujoco  # type: ignore

    scene_xml = base_dir / "library" / "templates" / "microduck" / "scene_walk.xml"
    if not scene_xml.is_file():
        raise FileNotFoundError(f"Không tìm thấy scene_walk.xml tại {scene_xml}")

    wc = weight_config or {}
    ac = actuator_config or {}
    sc = sensor_config or {}
    cc = control_config or {}

    model, md_hazard_catalog = _load_microduck_model_with_hazards(scene_xml, hazards, surface_friction, mujoco)
    data = mujoco.MjData(model)

    # Apply environment and 4-Block scaling
    model.opt.gravity[2] = float(gravity_z)
    mass_scale = max(0.2, min(5.0, float(wc.get("mass_scale", 1.0))))
    payload_kg = max(0.0, min(10.0, float(wc.get("payload_kg", 0.0))))
    if abs(mass_scale - 1.0) > 1e-4:
        model.body_mass[1:] *= mass_scale
    if payload_kg > 1e-4 and model.nbody > 1:
        model.body_mass[1] += payload_kg

    torque_scale = max(0.2, min(5.0, float(ac.get("torque_scale", 1.0))))
    kp_scale = max(0.2, min(5.0, float(cc.get("kp_scale", 1.0))))
    for ai in range(model.nu):
        model.actuator_forcerange[ai, 0] *= torque_scale
        model.actuator_forcerange[ai, 1] *= torque_scale
        model.actuator_gainprm[ai, 0] *= kp_scale

    # Floor friction override
    floor_gid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_GEOM, "floor")
    if floor_gid >= 0:
        model.geom_friction[floor_gid, 0] = float(surface_friction)

    # Reset to official STAND keyframe
    key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, pose.upper())
    if key_id < 0:
        key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, "STAND")
    if key_id >= 0:
        mujoco.mj_resetDataKeyframe(model, data, key_id)
    if drop_height_m > 0.0 and len(data.qpos) >= 3:
        data.qpos[2] += float(drop_height_m)
    mujoco.mj_forward(model, data)

    stand_ctrl = [float(v) for v in data.ctrl.tolist()]
    act_names = [
        mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_ACTUATOR, i) or f"act_{i}"
        for i in range(model.nu)
    ]

    # Collect visual STL geoms matching mjcf_loader.py UID convention exactly!
    visual_gids: list[int] = []
    mesh_centers_mm: dict[int, np.ndarray] = {}
    mesh_dims_mm: dict[int, tuple[float, float, float]] = {}
    body_catalog: list[dict[str, Any]] = []
    for gid in range(model.ngeom):
        if int(model.geom_type[gid]) == int(mujoco.mjtGeom.mjGEOM_MESH) and int(model.geom_group[gid]) == 2:
            mid = int(model.geom_dataid[gid])
            if mid < 0:
                continue
            mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
            if mid not in mesh_centers_mm:
                vadr = int(model.mesh_vertadr[mid])
                vnum = int(model.mesh_vertnum[mid])
                verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
                vmin = verts_mm.min(axis=0)
                vmax = verts_mm.max(axis=0)
                mesh_centers_mm[mid] = 0.5 * (vmin + vmax)
                d = vmax - vmin
                mesh_dims_mm[mid] = (round(float(d[0]), 1), round(float(d[1]), 1), round(float(d[2]), 1))

            matid = int(model.geom_matid[gid])
            rgba = model.mat_rgba[matid] if matid >= 0 else model.geom_rgba[gid]
            r = max(0, min(255, int(round(float(rgba[0]) * 255.0))))
            g = max(0, min(255, int(round(float(rgba[1]) * 255.0))))
            b = max(0, min(255, int(round(float(rgba[2]) * 255.0))))
            uid = f"md_g{gid}_{mname[:18]}"
            visual_gids.append(gid)
            body_catalog.append(
                {
                    "id": uid,
                    "uid": uid,
                    "hardware_id": f"mjcf_microduck_{mname}",
                    "name": mname,
                    "role": "actuator" if mname.startswith("xl330_") else "frame",
                    "color": f"#{r:02x}{g:02x}{b:02x}",
                    "dims_mm": list(mesh_dims_mm[mid]),
                }
            )

    # Shift Z so feet start flush with ground plane at z = 0
    z_shift_mm = 0.0
    if visual_gids:
        gmin_z = 1e9
        for gid in visual_gids:
            mid = int(model.geom_dataid[gid])
            vadr = int(model.mesh_vertadr[mid])
            vnum = int(model.mesh_vertnum[mid])
            verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
            rot = data.geom_xmat[gid].reshape(3, 3)
            pos_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0
            wverts = (verts_mm @ rot.T) + pos_mm
            gmin_z = min(gmin_z, float(wverts[:, 2].min()))
        z_shift_mm = -gmin_z

    # Controller setup (Colab Policy / MathLab / Stable STAND CPG)
    if custom_controller is not None:
        from engines.math_lab.solver import FormulaSimController

        ctrl_key = f"mathlab:{custom_controller.get('id', 'custom')}"
        controller: Any = FormulaSimController(custom_controller)
    else:
        ctrl_key = "onnx_runner"
        controller = _build_controller(
            "onnx_runner",
            onnx_path=onnx_model_path,
            control_config={**cc, "obs_mode": cc.get("obs_mode") or (policy_meta or {}).get("obs_mode") or "microduck_rl"},
            policy_meta=policy_meta,
            default_ctrl=stand_ctrl,
        )
    policy_runtime_info = controller.runtime_info() if hasattr(controller, "runtime_info") else None

    dt = float(model.opt.timestep)
    duration_s = max(0.3, min(8.0, float(duration_s)))
    steps = int(duration_s / dt)
    sample_stride = max(1, steps // 70)

    # Sony NP-F550 7.4V 3200mAh battery spec
    v_oc = 7.4
    v_cutoff = 6.2
    r_int = 0.065
    cap_mah = 3200.0
    base_electronics_a = 0.35

    rng = np.random.default_rng(int(sc.get("seed", 42)))
    imu_accel_noise = max(0.0, float(sc.get("imu_accel_noise_std", 0.12)))
    imu_gyro_noise = max(0.0, float(sc.get("imu_gyro_noise_std", 0.015)))
    imu_gyro_bias = float(sc.get("imu_gyro_bias_rps", 0.008))
    enable_contact_sensor = bool(sc.get("enable_contact_sensor", True))

    torque_samples: dict[str, list[float]] = {an: [] for an in act_names}
    rpm_samples: dict[str, list[float]] = {an: [] for an in act_names}
    time_series: list[dict[str, Any]] = []
    trajectory_frames: list[dict[str, Any]] = []
    sensor_telemetry: list[dict[str, Any]] = []
    joint_tracking: list[dict[str, Any]] = []
    voltage_samples: list[float] = []
    current_samples: list[float] = []
    power_samples: list[float] = []
    peak_contact_force_n = 0.0
    peak_accel_g = 0.0
    body_peak_force_n: dict[str, tuple[str, float]] = {}
    prev_root_vel: np.ndarray | None = None
    total_mass_sim_kg = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 0.5
    max_tilt_deg = 0.0
    start_xy = (float(data.qpos[0]), float(data.qpos[1])) if len(data.qpos) >= 2 else (0.0, 0.0)
    est_x_m = 0.0
    est_y_m = 0.0
    prev_sample_t = 0.0

    def _mat_to_wxyz(mat9: np.ndarray) -> list[float]:
        q = np.zeros(4, dtype=np.float64)
        mujoco.mju_mat2Quat(q, mat9)
        return [round(float(q[0]), 5), round(float(q[1]), 5), round(float(q[2]), 5), round(float(q[3]), 5)]

    act_dof_adr: list[int] = []
    act_qpos_adr: list[int] = []
    for ai in range(model.nu):
        jid = int(model.actuator_trnid[ai, 0])
        act_dof_adr.append(int(model.jnt_dofadr[jid]) if jid >= 0 else 0)
        act_qpos_adr.append(int(model.jnt_qposadr[jid]) if jid >= 0 else 0)

    for step in range(steps):
        t = step * dt
        state = {"qpos": data.qpos.tolist(), "qvel": data.qvel.tolist()}
        targets = controller.compute_targets(t, act_names, state)
        for ai, an in enumerate(act_names):
            data.ctrl[ai] = float(targets.get(an, stand_ctrl[ai]))

        mujoco.mj_step(model, data)

        total_current_a = base_electronics_a
        total_power_w = 0.0
        step_peak_t = 0.0
        step_rpm_sum = 0.0
        for ai, an in enumerate(act_names):
            tau = abs(float(data.actuator_force[ai]))
            stall = max(0.05, abs(float(model.actuator_forcerange[ai, 1])))
            omega = abs(float(data.qvel[act_dof_adr[ai]])) if act_dof_adr[ai] < len(data.qvel) else 0.0
            rpm = omega * 60.0 / (2.0 * math.pi)
            step_rpm_sum += rpm
            load_r = min(1.2, tau / stall)
            i_act = 0.04 + load_r * 1.45
            total_current_a += i_act
            total_power_w += max((tau * omega) / 0.72, i_act * v_oc * 0.45)
            step_peak_t = max(step_peak_t, tau)
            torque_samples[an].append(tau)
            rpm_samples[an].append(rpm)

        v_bat = max(0.0, v_oc - total_current_a * r_int)
        voltage_samples.append(v_bat)
        current_samples.append(total_current_a)
        power_samples.append(total_power_w)

        step_contact_n = 0.0
        if data.ncon > 0:
            c_force = np.zeros(6, dtype=np.float64)
            for ci in range(data.ncon):
                mujoco.mj_contactForce(model, data, ci, c_force)
                f_mag = float(np.linalg.norm(c_force[:3]))
                step_contact_n += f_mag
                if f_mag > 0.5:
                    con = data.contact[ci]
                    for gid_c in (int(con.geom1), int(con.geom2)):
                        bid_c = int(model.geom_bodyid[gid_c])
                        if bid_c > 0:
                            bn_c = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid_c) or f"body_{bid_c}"
                            if not bn_c.startswith("haz_"):
                                prev_pf = body_peak_force_n.get(bn_c, (bn_c, 0.0))[1]
                                if f_mag > prev_pf:
                                    body_peak_force_n[bn_c] = (bn_c, f_mag)
            peak_contact_force_n = max(peak_contact_force_n, step_contact_n)

        if len(data.qvel) >= 3:
            cur_v = np.asarray(data.qvel[:3], dtype=np.float64)
            if prev_root_vel is not None:
                a_mag = float(np.linalg.norm(cur_v - prev_root_vel)) / dt
                peak_accel_g = max(peak_accel_g, min(120.0, a_mag / 9.81))
            prev_root_vel = cur_v.copy()
        if total_mass_sim_kg > 0.01:
            peak_accel_g = max(peak_accel_g, min(120.0, step_contact_n / (total_mass_sim_kg * 9.81)))

        if step % sample_stride == 0:
            rpos = data.qpos[:3]
            rquat = data.qpos[3:7]
            tilt = _quat_tilt_deg(float(rquat[0]), float(rquat[1]), float(rquat[2]), float(rquat[3]))
            max_tilt_deg = max(max_tilt_deg, tilt)

            time_series.append(
                {
                    "t_s": round(t, 3),
                    "voltage_v": round(v_bat, 3),
                    "current_a": round(total_current_a, 3),
                    "power_w": round(total_power_w, 2),
                    "peak_torque_nm": round(step_peak_t, 4),
                    "chassis_z_mm": round(float(rpos[2]) * 1000.0 + z_shift_mm, 2),
                }
            )

            md_jinfo = [
                (an, ai, int(model.actuator_trnid[ai, 0]), max(0.05, abs(float(model.actuator_forcerange[ai, 1]))))
                for ai, an in enumerate(act_names)
            ]
            md_mass = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 0.5
            c_vecs_m, j_forces_m, b_loads_m = _extract_frame_forces(
                model,
                data,
                mujoco,
                md_mass,
                z_shift_mm=z_shift_mm,
                joint_info=md_jinfo,
            )
            bodies_pose = []
            for gid, bc in zip(visual_gids, body_catalog):
                mid = int(model.geom_dataid[gid])
                bid_g = int(model.geom_bodyid[gid])
                rot = data.geom_xmat[gid].reshape(3, 3)
                raw_pos_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0
                wc_mm = raw_pos_mm + (rot @ mesh_centers_mm[mid])
                wc_mm[2] += z_shift_mm
                bodies_pose.append(
                    {
                        "id": bc["id"],
                        "pos_mm": [round(float(wc_mm[0]), 2), round(float(wc_mm[1]), 2), round(float(wc_mm[2]), 2)],
                        "quat": _mat_to_wxyz(data.geom_xmat[gid]),
                        "load_ratio": b_loads_m.get(bid_g, (0.0, 0.0))[0],
                        "force_n": b_loads_m.get(bid_g, (0.0, 0.0))[1],
                    }
                )

            trajectory_frames.append(
                {
                    "t_s": round(t, 3),
                    "root_pos_mm": [round(float(rpos[0]) * 1000.0, 2), round(float(rpos[1]) * 1000.0, 2), round(float(rpos[2]) * 1000.0 + z_shift_mm, 2)],
                    "root_quat": [round(float(rquat[0]), 5), round(float(rquat[1]), 5), round(float(rquat[2]), 5), round(float(rquat[3]), 5)],
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "contact_vectors": c_vecs_m,
                    "joint_forces": j_forces_m,
                    "bodies": bodies_pose + [
                        {
                            "id": hc["id"],
                            "pos_mm": [
                                round(float(data.xpos[hbid][0]) * 1000.0, 2),
                                round(float(data.xpos[hbid][1]) * 1000.0, 2),
                                round(float(data.xpos[hbid][2]) * 1000.0 + z_shift_mm, 2),
                            ],
                            "quat": [
                                round(float(data.xquat[hbid][0]), 5),
                                round(float(data.xquat[hbid][1]), 5),
                                round(float(data.xquat[hbid][2]), 5),
                                round(float(data.xquat[hbid][3]), 5),
                            ],
                            "load_ratio": 0.0,
                            "force_n": 0.0,
                        }
                        for hc in md_hazard_catalog
                        for hbid in [int(mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, hc["id"]))]
                        if hbid > 0
                    ],
                }
            )

            tx = float(rpos[0]) - start_xy[0]
            ty = float(rpos[1]) - start_xy[1]
            # Read REAL MicroDuck built-in MuJoCo <sensor> data from data.sensordata
            raw_acc = _read_mujoco_sensor(model, data, "imu_accel", 3) or [0.0, 0.0, -gravity_z]
            raw_gyro = _read_mujoco_sensor(model, data, "imu_ang_vel", 3) or [
                0.0,
                0.0,
                float(data.qvel[5]) if len(data.qvel) >= 6 else 0.0,
            ]
            raw_lin_vel = _read_mujoco_sensor(model, data, "imu_lin_vel", 3)
            raw_quat = _read_mujoco_sensor(model, data, "orientation", 4) or [
                float(rquat[0]),
                float(rquat[1]),
                float(rquat[2]),
                float(rquat[3]),
            ]
            dt_s = max(1e-3, t - prev_sample_t) if step > 0 else sample_stride * dt
            prev_sample_t = t
            if raw_lin_vel is not None:
                wx, wy, _ = _rotate_vec_by_quat_wxyz(raw_lin_vel, raw_quat)
                est_x_m += wx * dt_s
                est_y_m += wy * dt_s + abs(wx) * imu_gyro_bias * dt_s

            sensor_telemetry.append(
                {
                    "t_s": round(t, 3),
                    "imu_ax": round(float(raw_acc[0] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_ay": round(float(raw_acc[1] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_az": round(float(raw_acc[2] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_gz": round(float(raw_gyro[2] + imu_gyro_bias + rng.normal(0.0, imu_gyro_noise)), 4),
                    "true_x_m": round(tx, 4),
                    "true_y_m": round(ty, 4),
                    "est_x_m": round(est_x_m, 4),
                    "est_y_m": round(est_y_m, 4),
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "encoder_rpm_avg": round(step_rpm_sum / max(1, model.nu), 1),
                }
            )
            jt_map_md: dict[str, dict[str, float]] = {}
            for ai, an in enumerate(act_names[:16]):
                qa = act_qpos_adr[ai]
                actual_val = float(data.qpos[qa]) if qa < len(data.qpos) else 0.0
                jt_map_md[an] = {
                    "actual": round(actual_val, 4),
                    "target": round(float(data.ctrl[ai]), 4),
                }
            joint_tracking.append({"t_s": round(t, 3), "joints": jt_map_md})

    final_disp = math.hypot(float(data.qpos[0]) - start_xy[0], float(data.qpos[1]) - start_xy[1])
    total_mass_kg = float(np.sum(model.body_mass[1:]))
    actuator_metrics: list[dict[str, Any]] = []
    for ai, an in enumerate(act_names):
        taus = torque_samples[an] or [0.0]
        rpms = rpm_samples[an] or [0.0]
        peak_t = max(taus)
        rms_t = math.sqrt(sum(x * x for x in taus) / len(taus))
        stall = max(0.05, abs(float(model.actuator_forcerange[ai, 1])))
        util = peak_t / stall
        actuator_metrics.append(
            {
                "joint_name": an,
                "hardware_id": "xl330_m288",
                "hardware_name": "Dynamixel XL330 (Official MicroDuck)",
                "peak_torque_nm": round(peak_t, 4),
                "rms_torque_nm": round(rms_t, 4),
                "rated_stall_nm": round(stall, 3),
                "utilization_pct": round(util * 100.0, 1),
                "peak_rpm": round(max(rpms), 1),
                "rated_rpm": 103.0,
                "status": "OVERLOAD" if util > 0.85 else ("MARGINAL" if util > 0.65 else "OK"),
                "unit_price_usd": 26.9,
            }
        )

    min_v = min(voltage_samples) if voltage_samples else v_oc
    avg_i = sum(current_samples) / max(1, len(current_samples))
    peak_i = max(current_samples) if current_samples else base_electronics_a
    avg_p = sum(power_samples) / max(1, len(power_samples))
    peak_p = max(power_samples) if power_samples else 0.0
    runtime_min = (cap_mah / 1000.0) / max(0.05, avg_i) * 60.0 * 0.85

    advisories: list[str] = [
        f"Đang chạy trực tiếp trên file MJCF thật MicroDuck (15 khớp Dynamixel XL330, {len(body_catalog)} STL)."
    ]
    if policy_runtime_info:
        advisories.append(
            f"Bộ điều khiển locomotion: {policy_runtime_info['mode']} (tần số {policy_runtime_info['control_hz']} Hz, scale {policy_runtime_info['action_scale']})."
        )
        if policy_runtime_info.get("warning"):
            advisories.append(str(policy_runtime_info["warning"]))
    if max_tilt_deg > 35.0:
        advisories.append(
            f"Độ nghiêng cực đại cao ({max_tilt_deg:.1f} độ). Hãy nạp locomotion policy đã huấn luyện trên Colab (.onnx / .npz / .json) để robot giữ thăng bằng khi bước đi."
        )
    else:
        advisories.append(f"MicroDuck đứng vững ổn định (độ nghiêng tối đa {max_tilt_deg:.1f} độ).")

    return {
        "solver_backend": "mujoco",
        "controller": f"microduck:{policy_runtime_info['mode'] if policy_runtime_info else ctrl_key}",
        "duration_s": duration_s,
        "drop_height_m": drop_height_m,
        "displacement_m": round(final_disp, 4),
        "peak_shock_force_n": round(peak_contact_force_n, 2),
        "battery": {
            "battery_id": "np_f550_3200mah",
            "nominal_voltage_v": v_oc,
            "min_voltage_v": round(min_v, 3),
            "voltage_sag_v": round(v_oc - min_v, 3),
            "cutoff_voltage_v": v_cutoff,
            "brownout_risk": min_v <= v_cutoff,
            "avg_current_a": round(avg_i, 3),
            "peak_current_a": round(peak_i, 3),
            "avg_power_w": round(avg_p, 2),
            "peak_power_w": round(peak_p, 2),
            "estimated_runtime_min": round(runtime_min, 1),
        },
        "actuators": actuator_metrics,
        "bom": {
            "items": [
                {
                    "id": "xl330_m288",
                    "name": "Servo Dynamixel XL330",
                    "category": "actuator",
                    "qty": model.nu,
                    "unit_mass_g": 18.0,
                    "unit_price_usd": 25.0,
                    "subtotal_usd": round(model.nu * 25.0, 2),
                },
                {
                    "id": "np_f550_3200mah",
                    "name": "Pin Sony NP-F550 7.4V 3200mAh",
                    "category": "battery",
                    "qty": 1,
                    "unit_mass_g": 100.0,
                    "unit_price_usd": 18.0,
                    "subtotal_usd": 18.0,
                },
            ],
            "total_estimated_usd": round(model.nu * 25.0 + 18.0, 2),
        },
        "time_series": time_series,
        "body_catalog": body_catalog + md_hazard_catalog,
        "trajectory_frames": trajectory_frames,
        "sensor_telemetry": sensor_telemetry,
        "joint_tracking": joint_tracking,
        "sim_summary": {
            "robot_name": f"MicroDuck Official 15-DOF (MJCF thật, {pose.upper()})",
            "robot_id": template_id,
            "part_count": len(body_catalog),
            "total_mass_kg": round(total_mass_kg, 3),
            "payload_kg": round(payload_kg, 3),
            "actuator_count": model.nu,
            "avg_speed_mps": round(final_disp / max(0.1, duration_s), 3),
            "max_tilt_deg": round(max_tilt_deg, 1),
            "odom_drift_mm": 0.0,
            "advisories": advisories,
        },
        "policy_runtime_info": controller.runtime_info() if hasattr(controller, "runtime_info") else policy_runtime_info,
        "impact_assessment": compute_impact_failure_assessment(
            peak_impact_force_n=peak_contact_force_n,
            peak_accel_g=max(peak_accel_g, min(120.0, peak_contact_force_n / max(0.2, total_mass_kg * 9.81))),
            total_mass_kg=total_mass_kg,
            hazards=hazards,
            body_peak_force_n=body_peak_force_n or {"trunk": ("MicroDuck Trunk", peak_contact_force_n)},
            material=impact_material,
            shell_wall_mm=shell_wall_mm,
            drop_height_m=drop_height_m,
        ),
        "mjcf_xml": scene_xml.read_text(encoding="utf-8")[:12000],
    }


def run_native_orion_simulation(
    base_dir: Path,
    template_id: str = "orion_quadruped",
    duration_s: float = 1.8,
    gravity_z: float = -9.81,
    surface_friction: float = 0.85,
    drop_height_m: float = 0.0,
    onnx_model_path: str | None = None,
    policy_meta: dict[str, Any] | None = None,
    weight_config: dict[str, Any] | None = None,
    actuator_config: dict[str, Any] | None = None,
    sensor_config: dict[str, Any] | None = None,
    control_config: dict[str, Any] | None = None,
    custom_controller: dict[str, Any] | None = None,
    hazards: list[dict[str, Any]] | None = None,
    impact_material: dict[str, Any] | None = None,
    shell_wall_mm: float = 2.5,
) -> dict[str, Any]:
    """Run authentic MuJoCo 4.1.0 physics directly on AshishA26/Orion-Quadruped URDF + 12 revolute joints + STL meshes."""
    import tempfile
    from xml.etree import ElementTree as ET
    import mujoco  # type: ignore

    urdf_path = (base_dir / "library" / "templates" / "orion_quadruped" / "orion_urdf_rl.urdf").resolve()
    if not urdf_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy orion_urdf_rl.urdf tại {urdf_path}")
    meshes_dir = urdf_path.parent / "meshes"

    wc = weight_config or {}
    ac = actuator_config or {}
    sc = sensor_config or {}
    cc = control_config or {}

    urdf_root = ET.fromstring(urdf_path.read_text(encoding="utf-8"))
    seen_j: set[str] = set()
    for j in list(urdf_root.findall("joint")):
        n = j.attrib.get("name", "")
        if n in seen_j:
            urdf_root.remove(j)
        else:
            seen_j.add(n)
    for m_el in urdf_root.findall(".//mesh"):
        fn = m_el.attrib.get("filename", "").split("/")[-1]
        m_el.attrib["filename"] = fn

    mj_el = ET.Element("mujoco")
    ET.SubElement(
        mj_el,
        "compiler",
        meshdir=str(meshes_dir),
        balanceinertia="true",
        discardvisual="false",
        fusestatic="false",
    )
    urdf_root.insert(0, mj_el)

    with tempfile.TemporaryDirectory() as tmpd:
        tmp_urdf = Path(tmpd) / "orion_clean.urdf"
        tmp_urdf.write_text(ET.tostring(urdf_root, encoding="unicode"), encoding="utf-8")
        raw_model = mujoco.MjModel.from_xml_path(str(tmp_urdf))
        tmp_mjcf = Path(tmpd) / "orion_mjcf.xml"
        mujoco.mj_saveLastXML(str(tmp_mjcf), raw_model)
        mjcf_root = ET.fromstring(tmp_mjcf.read_text(encoding="utf-8"))

    opt_el = mjcf_root.find("option")
    if opt_el is None:
        opt_el = ET.SubElement(mjcf_root, "option")
    opt_el.attrib["timestep"] = "0.002"
    opt_el.attrib["gravity"] = f"0 0 {gravity_z:.3f}"

    wb = mjcf_root.find("worldbody")
    if wb is None:
        raise RuntimeError("Không tìm thấy <worldbody> khi chuyển đổi URDF Orion sang MJCF.")
    ET.SubElement(
        wb,
        "geom",
        name="floor",
        type="plane",
        size="6 6 0.05",
        friction=f"{surface_friction:.3f} 0.02 0.002",
        rgba="0.15 0.18 0.24 1",
    )

    orion_hazard_catalog = inject_hazards_into_worldbody(wb, hazards, surface_friction=surface_friction)
    chassis_body = wb.find("body")
    if chassis_body is not None:
        chassis_body.attrib["pos"] = f"0 0 {0.34 + max(0.0, drop_height_m):.4f}"
        ET.SubElement(chassis_body, "freejoint", name="orion_root_freejoint")
        ET.SubElement(chassis_body, "site", name="imu_site", pos="0 0 0", size="0.005")

    act_el = mjcf_root.find("actuator")
    if act_el is None:
        act_el = ET.SubElement(mjcf_root, "actuator")
    torque_scale = max(0.2, min(5.0, float(ac.get("torque_scale", 1.0))))
    kp_val = 28.0 * max(0.2, min(5.0, float(cc.get("kp_scale", 1.0))))
    stall_nm = 3.5 * torque_scale

    rev_joint_names = [
        mujoco.mj_id2name(raw_model, mujoco.mjtObj.mjOBJ_JOINT, i) or f"j_{i}"
        for i in range(raw_model.njnt)
    ]
    for jn in rev_joint_names:
        ET.SubElement(
            act_el,
            "position",
            name=f"act_{jn}",
            joint=jn,
            kp=f"{kp_val:.3f}",
            forcerange=f"{-stall_nm:.3f} {stall_nm:.3f}",
        )

    sen_el = mjcf_root.find("sensor")
    if sen_el is None:
        sen_el = ET.SubElement(mjcf_root, "sensor")
    ET.SubElement(sen_el, "accelerometer", name="imu_accel", site="imu_site")
    ET.SubElement(sen_el, "gyro", name="imu_gyro", site="imu_site")
    ET.SubElement(sen_el, "velocimeter", name="imu_lin_vel", site="imu_site")
    ET.SubElement(sen_el, "framequat", name="imu_quat", objtype="site", objname="imu_site")

    comp_el = mjcf_root.find("compiler")
    if comp_el is None:
        comp_el = ET.SubElement(mjcf_root, "compiler")
    comp_el.attrib["meshdir"] = str(meshes_dir)
    comp_el.attrib["angle"] = "radian"

    mjcf_xml_str = ET.tostring(mjcf_root, encoding="unicode")
    model = mujoco.MjModel.from_xml_string(mjcf_xml_str)
    data = mujoco.MjData(model)

    mass_scale = max(0.2, min(5.0, float(wc.get("mass_scale", 1.0))))
    payload_kg = max(0.0, min(15.0, float(wc.get("payload_kg", 0.0))))
    if abs(mass_scale - 1.0) > 1e-4:
        model.body_mass[1:] *= mass_scale
    if payload_kg > 1e-4 and model.nbody > 1:
        model.body_mass[1] += payload_kg

    stand_ctrl: list[float] = []
    act_names = [mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_ACTUATOR, i) or f"act_{i}" for i in range(model.nu)]
    act_dof_adr: list[int] = []
    act_qpos_adr: list[int] = []
    for ai, an in enumerate(act_names):
        jid = int(model.actuator_trnid[ai, 0])
        act_dof_adr.append(int(model.jnt_dofadr[jid]) if jid >= 0 else 0)
        act_qpos_adr.append(int(model.jnt_qposadr[jid]) if jid >= 0 else 0)
        low = an.lower()
        target = 0.0
        if low.endswith("_joint_2"):
            target = 0.45
        elif low.endswith("_joint_3"):
            target = -0.90
        stand_ctrl.append(target)
        data.ctrl[ai] = target
        if jid >= 0 and act_qpos_adr[ai] < len(data.qpos):
            data.qpos[act_qpos_adr[ai]] = target
    mujoco.mj_forward(model, data)

    if custom_controller is not None:
        from engines.math_lab.solver import FormulaSimController

        ctrl_key = f"mathlab:{custom_controller.get('id', 'custom')}"
        controller: Any = FormulaSimController(custom_controller)
    elif policy_meta or onnx_model_path:
        ctrl_key = "onnx_runner"
        controller = _build_controller(
            "onnx_runner",
            onnx_path=onnx_model_path,
            control_config=cc,
            policy_meta=policy_meta,
            default_ctrl=stand_ctrl,
        )
    else:
        ctrl_key = "ik_quadruped"
        controller = _build_controller("ik_quadruped", control_config=cc)
    policy_runtime_info = controller.runtime_info() if hasattr(controller, "runtime_info") else None

    body_catalog: list[dict[str, Any]] = []
    body_ids: list[tuple[str, int]] = []
    for bid in range(1, model.nbody):
        bname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid) or f"link_{bid}"
        body_ids.append((bname, bid))
        haz_meta = next((hc for hc in orion_hazard_catalog if hc["id"] == bname), None)
        if haz_meta:
            body_catalog.append(haz_meta)
        else:
            body_catalog.append(
                {
                    "id": bname,
                    "uid": bname,
                    "hardware_id": "",
                    "name": bname,
                    "role": "chassis" if bid == 1 else "link",
                    "color": "#64748b" if bid == 1 else "#38bdf8",
                    "dims_mm": [180.0, 120.0, 50.0] if bid == 1 else [40.0, 35.0, 90.0],
                }
            )

    dt = float(model.opt.timestep)
    duration_s = max(0.3, min(8.0, float(duration_s)))
    steps = int(duration_s / dt)
    sample_stride = max(1, steps // 70)

    v_oc, v_cutoff, r_int, cap_mah = 11.1, 9.6, 0.045, 2200.0
    base_electronics_a = 0.45
    rng = np.random.default_rng(int(sc.get("seed", 42)))
    imu_accel_noise = max(0.0, float(sc.get("imu_accel_noise_std", 0.1)))
    imu_gyro_noise = max(0.0, float(sc.get("imu_gyro_noise_std", 0.012)))
    imu_gyro_bias = float(sc.get("imu_gyro_bias_rps", 0.005))
    enable_contact_sensor = bool(sc.get("enable_contact_sensor", True))

    torque_samples: dict[str, list[float]] = {an: [] for an in act_names}
    rpm_samples: dict[str, list[float]] = {an: [] for an in act_names}
    time_series: list[dict[str, Any]] = []
    trajectory_frames: list[dict[str, Any]] = []
    sensor_telemetry: list[dict[str, Any]] = []
    joint_tracking_o: list[dict[str, Any]] = []
    voltage_samples: list[float] = []
    current_samples: list[float] = []
    power_samples: list[float] = []
    peak_contact_force_n = 0.0
    peak_accel_g = 0.0
    body_peak_force_n: dict[str, tuple[str, float]] = {}
    prev_root_vel: np.ndarray | None = None
    total_mass_sim_kg = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 1.2
    max_tilt_deg = 0.0
    start_xy = (float(data.qpos[0]), float(data.qpos[1]))
    est_x_m = 0.0
    est_y_m = 0.0
    prev_sample_t = 0.0

    for step in range(steps):
        t = step * dt
        state = {"qpos": data.qpos.tolist(), "qvel": data.qvel.tolist()}
        targets = controller.compute_targets(t, act_names, state)
        for ai, an in enumerate(act_names):
            raw_tgt = float(targets.get(an, stand_ctrl[ai]))
            if ctrl_key == "ik_quadruped":
                data.ctrl[ai] = stand_ctrl[ai] + 0.18 * raw_tgt
            else:
                data.ctrl[ai] = raw_tgt

        mujoco.mj_step(model, data)

        total_i = base_electronics_a
        total_p = 0.0
        step_peak_t = 0.0
        step_rpm_sum = 0.0
        for ai, an in enumerate(act_names):
            tau = abs(float(data.actuator_force[ai]))
            omega = abs(float(data.qvel[act_dof_adr[ai]])) if act_dof_adr[ai] < len(data.qvel) else 0.0
            rpm = omega * 60.0 / (2.0 * math.pi)
            step_rpm_sum += rpm
            load_r = min(1.2, tau / max(0.05, stall_nm))
            i_act = 0.06 + load_r * 2.2
            total_i += i_act
            total_p += max((tau * omega) / 0.78, i_act * v_oc * 0.4)
            step_peak_t = max(step_peak_t, tau)
            torque_samples[an].append(tau)
            rpm_samples[an].append(rpm)

        v_bat = max(0.0, v_oc - total_i * r_int)
        voltage_samples.append(v_bat)
        current_samples.append(total_i)
        power_samples.append(total_p)

        step_contact_n = 0.0
        if data.ncon > 0:
            c_force = np.zeros(6, dtype=np.float64)
            for ci in range(data.ncon):
                mujoco.mj_contactForce(model, data, ci, c_force)
                f_mag = float(np.linalg.norm(c_force[:3]))
                step_contact_n += f_mag
                if f_mag > 0.5:
                    con = data.contact[ci]
                    for gid_c in (int(con.geom1), int(con.geom2)):
                        bid_c = int(model.geom_bodyid[gid_c])
                        if bid_c > 0:
                            bn_c = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid_c) or f"body_{bid_c}"
                            if not bn_c.startswith("haz_"):
                                prev_pf = body_peak_force_n.get(bn_c, (bn_c, 0.0))[1]
                                if f_mag > prev_pf:
                                    body_peak_force_n[bn_c] = (bn_c, f_mag)
            peak_contact_force_n = max(peak_contact_force_n, step_contact_n)

        if len(data.qvel) >= 3:
            cur_v = np.asarray(data.qvel[:3], dtype=np.float64)
            if prev_root_vel is not None:
                a_mag = float(np.linalg.norm(cur_v - prev_root_vel)) / dt
                peak_accel_g = max(peak_accel_g, min(120.0, a_mag / 9.81))
            prev_root_vel = cur_v.copy()
        if total_mass_sim_kg > 0.01:
            peak_accel_g = max(peak_accel_g, min(120.0, step_contact_n / (total_mass_sim_kg * 9.81)))

        if step % sample_stride == 0:
            rpos = data.qpos[:3]
            rquat = data.qpos[3:7]
            max_tilt_deg = max(max_tilt_deg, _quat_tilt_deg(float(rquat[0]), float(rquat[1]), float(rquat[2]), float(rquat[3])))
            time_series.append(
                {
                    "t_s": round(t, 3),
                    "voltage_v": round(v_bat, 3),
                    "current_a": round(total_i, 3),
                    "power_w": round(total_p, 2),
                    "peak_torque_nm": round(step_peak_t, 4),
                    "chassis_z_mm": round(float(rpos[2]) * 1000.0, 2),
                }
            )
            or_jinfo = [
                (an, ai, int(model.actuator_trnid[ai, 0]), max(0.05, abs(float(model.actuator_forcerange[ai, 1]))))
                for ai, an in enumerate(act_names)
            ]
            or_mass = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 1.2
            c_vecs_o, j_forces_o, b_loads_o = _extract_frame_forces(
                model,
                data,
                mujoco,
                or_mass,
                z_shift_mm=0.0,
                joint_info=or_jinfo,
            )
            trajectory_frames.append(
                {
                    "t_s": round(t, 3),
                    "root_pos_mm": [round(float(rpos[0]) * 1000.0, 2), round(float(rpos[1]) * 1000.0, 2), round(float(rpos[2]) * 1000.0, 2)],
                    "root_quat": [round(float(rquat[0]), 5), round(float(rquat[1]), 5), round(float(rquat[2]), 5), round(float(rquat[3]), 5)],
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "contact_vectors": c_vecs_o,
                    "joint_forces": j_forces_o,
                    "bodies": [
                        {
                            "id": bn,
                            "pos_mm": [round(float(data.xpos[bid][0]) * 1000.0, 2), round(float(data.xpos[bid][1]) * 1000.0, 2), round(float(data.xpos[bid][2]) * 1000.0, 2)],
                            "quat": [round(float(data.xquat[bid][0]), 5), round(float(data.xquat[bid][1]), 5), round(float(data.xquat[bid][2]), 5), round(float(data.xquat[bid][3]), 5)],
                            "load_ratio": b_loads_o.get(bid, (0.0, 0.0))[0],
                            "force_n": b_loads_o.get(bid, (0.0, 0.0))[1],
                        }
                        for bn, bid in body_ids
                    ],
                }
            )

            raw_acc = _read_mujoco_sensor(model, data, "imu_accel", 3) or [0.0, 0.0, -gravity_z]
            raw_gyro = _read_mujoco_sensor(model, data, "imu_gyro", 3) or [0.0, 0.0, 0.0]
            raw_lin_vel = _read_mujoco_sensor(model, data, "imu_lin_vel", 3)
            raw_quat = _read_mujoco_sensor(model, data, "imu_quat", 4) or [float(v) for v in rquat.tolist()]
            dt_s = max(1e-3, t - prev_sample_t) if step > 0 else sample_stride * dt
            prev_sample_t = t
            if raw_lin_vel is not None:
                wx, wy, _ = _rotate_vec_by_quat_wxyz(raw_lin_vel, raw_quat)
                est_x_m += wx * dt_s
                est_y_m += wy * dt_s

            sensor_telemetry.append(
                {
                    "t_s": round(t, 3),
                    "imu_ax": round(float(raw_acc[0] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_ay": round(float(raw_acc[1] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_az": round(float(raw_acc[2] + rng.normal(0.0, imu_accel_noise)), 3),
                    "imu_gz": round(float(raw_gyro[2] + imu_gyro_bias + rng.normal(0.0, imu_gyro_noise)), 4),
                    "true_x_m": round(float(rpos[0]) - start_xy[0], 4),
                    "true_y_m": round(float(rpos[1]) - start_xy[1], 4),
                    "est_x_m": round(est_x_m, 4),
                    "est_y_m": round(est_y_m, 4),
                    "contact_force_n": round(step_contact_n if enable_contact_sensor else 0.0, 2),
                    "encoder_rpm_avg": round(step_rpm_sum / max(1, model.nu), 1),
                }
            )
            jt_map: dict[str, dict[str, float]] = {}
            for ai, an in enumerate(act_names):
                qa = act_qpos_adr[ai]
                jt_map[an] = {
                    "actual": round(float(data.qpos[qa]) if qa < len(data.qpos) else 0.0, 4),
                    "target": round(float(data.ctrl[ai]), 4),
                }
            joint_tracking_o.append({"t_s": round(t, 3), "joints": jt_map})

    final_disp = math.hypot(float(data.qpos[0]) - start_xy[0], float(data.qpos[1]) - start_xy[1])
    total_mass_kg = float(np.sum(model.body_mass[1:]))
    actuator_metrics = []
    for ai, an in enumerate(act_names):
        taus = torque_samples[an] or [0.0]
        rpms = rpm_samples[an] or [0.0]
        peak_t = max(taus)
        rms_t = math.sqrt(sum(x * x for x in taus) / len(taus))
        util = peak_t / max(0.05, stall_nm)
        actuator_metrics.append(
            {
                "joint_name": an,
                "hardware_id": "feetech_sts3215",
                "hardware_name": "Orion Leg Actuator (12-DOF URDF)",
                "peak_torque_nm": round(peak_t, 4),
                "rms_torque_nm": round(rms_t, 4),
                "rated_stall_nm": round(stall_nm, 3),
                "utilization_pct": round(util * 100.0, 1),
                "peak_rpm": round(max(rpms), 1),
                "rated_rpm": 65.0,
                "status": "OVERLOAD" if util > 0.85 else ("MARGINAL" if util > 0.65 else "OK"),
                "unit_price_usd": 22.0,
            }
        )

    min_v = min(voltage_samples) if voltage_samples else v_oc
    avg_i = sum(current_samples) / max(1, len(current_samples))
    peak_i = max(current_samples) if current_samples else base_electronics_a
    runtime_min = (cap_mah / 1000.0) / max(0.05, avg_i) * 60.0 * 0.85
    advisories = [
        f"Đang chạy trực tiếp trên file URDF thật Orion-Quadruped (12 khớp revolute, {total_mass_kg:.2f} kg, dữ liệu IMU thật từ data.sensordata)."
    ]
    if max_tilt_deg > 35.0:
        advisories.append(f"Góc nghiêng thân cao ({max_tilt_deg:.1f} độ) — nạp RL policy Colab để tối ưu dáng đi trot.")

    return {
        "solver_backend": "mujoco",
        "controller": f"orion:{ctrl_key}",
        "duration_s": duration_s,
        "drop_height_m": drop_height_m,
        "displacement_m": round(final_disp, 4),
        "peak_shock_force_n": round(peak_contact_force_n, 2),
        "battery": {
            "battery_id": "lipo_3s_2200mah",
            "nominal_voltage_v": v_oc,
            "min_voltage_v": round(min_v, 3),
            "voltage_sag_v": round(v_oc - min_v, 3),
            "cutoff_voltage_v": v_cutoff,
            "brownout_risk": min_v <= v_cutoff,
            "avg_current_a": round(avg_i, 3),
            "peak_current_a": round(peak_i, 3),
            "avg_power_w": round(sum(power_samples) / max(1, len(power_samples)), 2),
            "peak_power_w": round(max(power_samples) if power_samples else 0.0, 2),
            "estimated_runtime_min": round(runtime_min, 1),
        },
        "actuators": actuator_metrics,
        "bom": {
            "items": [
                {
                    "id": "feetech_sts3215",
                    "name": "Orion Leg Servo (12-DOF)",
                    "category": "actuator",
                    "qty": model.nu,
                    "unit_mass_g": 55.0,
                    "unit_price_usd": 22.0,
                    "subtotal_usd": round(model.nu * 22.0, 2),
                },
                {
                    "id": "lipo_3s_2200mah",
                    "name": "Pin LiPo 3S 11.1V 2200mAh",
                    "category": "battery",
                    "qty": 1,
                    "unit_mass_g": 180.0,
                    "unit_price_usd": 24.0,
                    "subtotal_usd": 24.0,
                },
            ],
            "total_estimated_usd": round(model.nu * 22.0 + 24.0, 2),
        },
        "time_series": time_series,
        "body_catalog": body_catalog,
        "trajectory_frames": trajectory_frames,
        "sensor_telemetry": sensor_telemetry,
        "joint_tracking": joint_tracking_o,
        "sim_summary": {
            "robot_name": "Orion Quadruped Official 12-DOF (URDF thật)",
            "robot_id": template_id,
            "part_count": len(body_catalog),
            "total_mass_kg": round(total_mass_kg, 3),
            "payload_kg": round(payload_kg, 3),
            "actuator_count": model.nu,
            "avg_speed_mps": round(final_disp / max(0.1, duration_s), 3),
            "max_tilt_deg": round(max_tilt_deg, 1),
            "odom_drift_mm": 0.0,
            "advisories": advisories,
        },
        "policy_runtime_info": controller.runtime_info() if hasattr(controller, "runtime_info") else policy_runtime_info,
        "impact_assessment": compute_impact_failure_assessment(
            peak_impact_force_n=peak_contact_force_n,
            peak_accel_g=max(peak_accel_g, min(120.0, peak_contact_force_n / max(0.3, total_mass_kg * 9.81))),
            total_mass_kg=total_mass_kg,
            hazards=hazards,
            body_peak_force_n=body_peak_force_n or {"orion_base": ("Orion Body", peak_contact_force_n)},
            material=impact_material,
            shell_wall_mm=shell_wall_mm,
            drop_height_m=drop_height_m,
        ),
        "mjcf_xml": mjcf_xml_str[:12000],
    }


def run_domain_randomization_sweep(
    base_dir: Path,
    templates_dir: Path,
    hardware_registry: dict[str, Any],
    template_id: str | None = None,
    scene_items: list[dict[str, Any]] | None = None,
    controller_name: str | None = None,
    policy_meta: dict[str, Any] | None = None,
    custom_controller: dict[str, Any] | None = None,
    duration_s: float = 1.0,
) -> dict[str, Any]:
    """Run a 5-scenario physical domain randomization sweep to evaluate controller/policy robustness."""
    from engines.assembly_engine.mate_system import load_robot_templates

    dur = max(0.4, min(2.5, float(duration_s or 1.0)))
    scenarios = [
        {"id": "nominal", "label": "Chuẩn (Nominal)", "friction": 0.85, "payload_kg": 0.0, "delay_ms": 0.0, "torque_scale": 1.0},
        {"id": "low_friction", "label": "Sàn trơn (mu=0.45)", "friction": 0.45, "payload_kg": 0.0, "delay_ms": 0.0, "torque_scale": 1.0},
        {"id": "payload", "label": "Thêm tải (+0.25kg)", "friction": 0.85, "payload_kg": 0.25, "delay_ms": 0.0, "torque_scale": 1.0},
        {"id": "latency", "label": "Trễ tín hiệu (+25ms)", "friction": 0.85, "payload_kg": 0.0, "delay_ms": 25.0, "torque_scale": 1.0},
        {"id": "weak_motor", "label": "Yếu động cơ (80%)", "friction": 0.85, "payload_kg": 0.0, "delay_ms": 0.0, "torque_scale": 0.8},
    ]

    has_microduck = template_id == "microduck_official" or (
        bool(scene_items)
        and any(
            it.get("mjcfSourceTemplateId") == "microduck_official"
            or str(it.get("ref_id") or "").startswith("mjcf_microduck_")
            for it in (scene_items or [])
        )
    )
    has_orion = template_id == "orion_quadruped" or (
        bool(scene_items)
        and any(it.get("mjcfSourceTemplateId") == "orion_quadruped" for it in (scene_items or []))
    )

    assembly = None
    if not has_microduck and not has_orion:
        if scene_items and len(scene_items) > 0:
            assembly = scene_items_to_sim_assembly(scene_items, hardware_registry)
        else:
            templates = load_robot_templates(templates_dir)
            tid = template_id or "4_wheel_rover"
            if tid not in templates:
                raise FileNotFoundError(f"Không tìm thấy template: {tid}")
            assembly = templates[tid]

    results: list[dict[str, Any]] = []
    passed_count = 0
    for sc in scenarios:
        w_cfg = {"mass_scale": 1.0, "payload_kg": sc["payload_kg"], "com_offset_mm": [0, 0, 0]}
        a_cfg: dict[str, Any] = {"torque_scale": sc["torque_scale"], "speed_scale": 1.0, "damping_scale": 1.0}
        if sc["delay_ms"] > 0.0:
            a_cfg["control_delay_ms_override"] = sc["delay_ms"]

        if has_microduck:
            sim_res = run_native_mjcf_simulation(
                base_dir=base_dir,
                template_id="microduck_official",
                pose="STAND",
                duration_s=dur,
                surface_friction=sc["friction"],
                policy_meta=policy_meta,
                weight_config=w_cfg,
                actuator_config=a_cfg,
                custom_controller=custom_controller,
            )
        elif has_orion:
            sim_res = run_native_orion_simulation(
                base_dir=base_dir,
                template_id="orion_quadruped",
                duration_s=dur,
                surface_friction=sc["friction"],
                policy_meta=policy_meta,
                weight_config=w_cfg,
                actuator_config=a_cfg,
                custom_controller=custom_controller,
            )
        else:
            sim_res = run_mujoco_simulation(
                assembly=assembly,
                hardware_registry=hardware_registry,
                controller_name=controller_name,
                duration_s=dur,
                surface_friction=sc["friction"],
                weight_config=w_cfg,
                actuator_config=a_cfg,
                custom_controller=custom_controller,
                policy_meta=policy_meta,
            )

        max_tilt = float((sim_res.get("sim_summary") or {}).get("max_tilt_deg", 0.0))
        brownout = bool((sim_res.get("battery") or {}).get("brownout_risk", False))
        disp_m = float(sim_res.get("displacement_m", 0.0))
        peak_tau = max((float(pt.get("peak_torque_nm", 0.0)) for pt in (sim_res.get("time_series") or [])), default=0.0)
        passed = (max_tilt < 45.0) and (not brownout)
        if passed:
            passed_count += 1
        results.append(
            {
                "id": sc["id"],
                "label": sc["label"],
                "friction": sc["friction"],
                "payload_kg": sc["payload_kg"],
                "delay_ms": sc["delay_ms"],
                "torque_scale": sc["torque_scale"],
                "displacement_m": round(disp_m, 3),
                "max_tilt_deg": round(max_tilt, 1),
                "peak_torque_nm": round(peak_tau, 3),
                "brownout_risk": brownout,
                "passed": passed,
            }
        )

    total = len(results)
    rate = round(100.0 * passed_count / max(1, total), 1)
    verdict = "ROBUST" if rate >= 80.0 else ("MARGINAL" if rate >= 60.0 else "UNSTABLE")
    return {
        "robot_id": "microduck_official" if has_microduck else ("orion_quadruped" if has_orion else (template_id or "tab3_live")),
        "duration_s": dur,
        "total_count": total,
        "passed_count": passed_count,
        "pass_rate_pct": rate,
        "verdict": verdict,
        "scenarios": results,
    }


class LiveMuJoCoSession:
    """Real-time interactive MuJoCo stepping session backing WS /ws/sim/live.

    Supports live WASD drive commands, external perturbation wrenches via
    data.xfrc_applied[root_bid, :3], pause/resume/reset, and per-frame thermal force maps.
    """

    def __init__(
        self,
        *,
        base_dir: Path,
        templates_dir: Path,
        template_id: str,
        scene_items: list[dict[str, Any]] | None,
        hardware_registry: dict[str, dict[str, Any]],
        controller_name: str | None = None,
        gravity_z: float = -9.81,
        surface_friction: float = 0.85,
        air_density: float = 1.225,
        weight_config: dict[str, Any] | None = None,
        actuator_config: dict[str, Any] | None = None,
        control_config: dict[str, Any] | None = None,
        hazards: list[dict[str, Any]] | None = None,
        material: dict[str, Any] | None = None,
        shell_wall_mm: float = 2.5,
    ) -> None:
        import mujoco  # type: ignore
        import tempfile
        import xml.etree.ElementTree as ET
        from engines.assembly_engine.mate_system import load_robot_templates

        self.mujoco = mujoco
        self.impact_material = material or {}
        self.shell_wall_mm = max(0.8, min(12.0, float(shell_wall_mm or 2.5)))
        self.hazards_cfg: list[dict[str, Any]] = list(hazards or [])
        self.live_peak_contact_n = 0.0
        self.live_peak_accel_g = 0.0
        self.live_body_peak_force_n: dict[str, tuple[str, float]] = {}
        self._drop_ball_name = "haz_live_drop_ball"
        self._drop_ball_spec: dict[str, Any] = {
            "id": "live_drop_ball",
            "name": "Bi thép thả trực tiếp",
            "kind": "falling_sphere",
            "pos_mm": [0.0, 0.0, -5000.0],
            "dims_mm": [76.0, 76.0, 76.0],
            "mass_kg": 1.5,
            "color": "#ef4444",
        }
        all_hazards = [self._drop_ball_spec] + self.hazards_cfg
        wc = weight_config or {}
        ac = actuator_config or {}
        cc = control_config or {}
        self.v_oc = 7.4
        self.r_int = 0.085
        self.z_shift_mm = 0.0
        self.visual_gids: list[int] = []
        self.mesh_centers_mm: dict[int, np.ndarray] = {}
        self.body_catalog: list[dict[str, Any]] = []
        self.body_ids: list[tuple[str, int]] = []
        self.joint_info_sim: list[tuple[str, int, int, float]] = []
        self.act_names: list[str] = []
        self.default_ctrl: list[float] = []
        self.mode = "generic"

        has_microduck = template_id == "microduck_official" or (
            bool(scene_items)
            and any(
                it.get("mjcfSourceTemplateId") == "microduck_official"
                or str(it.get("ref_id") or "").startswith("mjcf_microduck_")
                for it in (scene_items or [])
            )
        )
        has_orion = template_id == "orion_quadruped" or (
            bool(scene_items)
            and any(it.get("mjcfSourceTemplateId") == "orion_quadruped" for it in (scene_items or []))
        )

        mass_scale = max(0.2, min(5.0, float(wc.get("mass_scale", 1.0))))
        payload_kg = max(0.0, min(15.0, float(wc.get("payload_kg", 0.0))))
        torque_scale = max(0.2, min(5.0, float(ac.get("torque_scale", 1.0))))
        kp_scale = max(0.2, min(5.0, float(cc.get("kp_scale", 1.0))))

        if has_microduck:
            self.mode = "microduck_official"
            self.robot_name = "MicroDuck Official 15-DOF (Live)"
            scene_xml = base_dir / "library" / "templates" / "microduck" / "scene_walk.xml"
            if not scene_xml.is_file():
                raise FileNotFoundError(f"Không tìm thấy scene_walk.xml tại {scene_xml}")
            model = mujoco.MjModel.from_xml_path(str(scene_xml))
            data = mujoco.MjData(model)
            model.opt.gravity[2] = float(gravity_z)
            if abs(mass_scale - 1.0) > 1e-4:
                model.body_mass[1:] *= mass_scale
            if payload_kg > 1e-4 and model.nbody > 1:
                model.body_mass[1] += payload_kg
            for ai in range(model.nu):
                model.actuator_forcerange[ai, 0] *= torque_scale
                model.actuator_forcerange[ai, 1] *= torque_scale
                model.actuator_gainprm[ai, 0] *= kp_scale
            floor_gid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_GEOM, "floor")
            if floor_gid >= 0:
                model.geom_friction[floor_gid, 0] = float(surface_friction)
            key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, "STAND")
            if key_id >= 0:
                mujoco.mj_resetDataKeyframe(model, data, key_id)
            mujoco.mj_forward(model, data)
            self.default_ctrl = [float(v) for v in data.ctrl.tolist()]
            self.act_names = [mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_ACTUATOR, i) or f"act_{i}" for i in range(model.nu)]
            mesh_dims_mm: dict[int, tuple[float, float, float]] = {}
            for gid in range(model.ngeom):
                if int(model.geom_type[gid]) == int(mujoco.mjtGeom.mjGEOM_MESH) and int(model.geom_group[gid]) == 2:
                    mid = int(model.geom_dataid[gid])
                    if mid < 0:
                        continue
                    mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
                    if mid not in self.mesh_centers_mm:
                        vadr = int(model.mesh_vertadr[mid])
                        vnum = int(model.mesh_vertnum[mid])
                        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
                        vmin = verts_mm.min(axis=0)
                        vmax = verts_mm.max(axis=0)
                        self.mesh_centers_mm[mid] = 0.5 * (vmin + vmax)
                        d = vmax - vmin
                        mesh_dims_mm[mid] = (round(float(d[0]), 1), round(float(d[1]), 1), round(float(d[2]), 1))
                    matid = int(model.geom_matid[gid])
                    rgba = model.mat_rgba[matid] if matid >= 0 else model.geom_rgba[gid]
                    rgb = [max(0, min(255, int(round(float(rgba[k]) * 255.0)))) for k in range(3)]
                    uid = f"md_g{gid}_{mname[:18]}"
                    self.visual_gids.append(gid)
                    self.body_catalog.append(
                        {
                            "id": uid,
                            "uid": uid,
                            "hardware_id": f"mjcf_microduck_{mname}",
                            "name": mname,
                            "role": "actuator" if mname.startswith("xl330_") else "frame",
                            "color": f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}",
                            "dims_mm": list(mesh_dims_mm[mid]),
                        }
                    )
            if self.visual_gids:
                gmin_z = 1e9
                for gid in self.visual_gids:
                    mid = int(model.geom_dataid[gid])
                    vadr = int(model.mesh_vertadr[mid])
                    vnum = int(model.mesh_vertnum[mid])
                    verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
                    wverts = (verts_mm @ data.geom_xmat[gid].reshape(3, 3).T) + data.geom_xpos[gid].astype(np.float64) * 1000.0
                    gmin_z = min(gmin_z, float(wverts[:, 2].min()))
                self.z_shift_mm = -gmin_z
            self.joint_info_sim = [
                (an, i, int(model.actuator_trnid[i, 0]), max(0.2, float(abs(model.actuator_forcerange[i, 1])) or 0.5))
                for i, an in enumerate(self.act_names)
            ]
            self.ctrl_kind = "legged"
            self.controller: Any = None
            self.init_key_id = key_id

        elif has_orion:
            self.mode = "orion_quadruped"
            self.robot_name = "Orion Quadruped 12-DOF (Live)"
            urdf_path = (base_dir / "library" / "templates" / "orion_quadruped" / "orion_urdf_rl.urdf").resolve()
            if not urdf_path.is_file():
                raise FileNotFoundError(f"Không tìm thấy orion_urdf_rl.urdf tại {urdf_path}")
            meshes_dir = urdf_path.parent / "meshes"
            urdf_root = ET.fromstring(urdf_path.read_text(encoding="utf-8"))
            seen_j: set[str] = set()
            for j in list(urdf_root.findall("joint")):
                n = j.attrib.get("name", "")
                if n in seen_j:
                    urdf_root.remove(j)
                else:
                    seen_j.add(n)
            for m_el in urdf_root.findall(".//mesh"):
                m_el.attrib["filename"] = m_el.attrib.get("filename", "").split("/")[-1]
            mj_el = ET.Element("mujoco")
            ET.SubElement(mj_el, "compiler", meshdir=str(meshes_dir), balanceinertia="true", discardvisual="false", fusestatic="false")
            urdf_root.insert(0, mj_el)
            with tempfile.TemporaryDirectory() as tmpd:
                tmp_urdf = Path(tmpd) / "orion_clean.urdf"
                tmp_urdf.write_text(ET.tostring(urdf_root, encoding="unicode"), encoding="utf-8")
                raw_model = mujoco.MjModel.from_xml_path(str(tmp_urdf))
                tmp_mjcf = Path(tmpd) / "orion_mjcf.xml"
                mujoco.mj_saveLastXML(str(tmp_mjcf), raw_model)
                mjcf_root = ET.fromstring(tmp_mjcf.read_text(encoding="utf-8"))
            opt_el = mjcf_root.find("option") or ET.SubElement(mjcf_root, "option")
            opt_el.attrib["timestep"] = "0.002"
            opt_el.attrib["gravity"] = f"0 0 {gravity_z:.3f}"
            wb = mjcf_root.find("worldbody")
            if wb is None:
                raise RuntimeError("Không tìm thấy <worldbody> khi nạp Orion.")
            ET.SubElement(wb, "geom", name="floor", type="plane", size="6 6 0.05", friction=f"{surface_friction:.3f} 0.02 0.002", rgba="0.15 0.18 0.24 1")
            orion_hazard_catalog = inject_hazards_into_worldbody(wb, all_hazards, surface_friction=surface_friction)
            chassis_body = wb.find("body")
            if chassis_body is not None:
                chassis_body.attrib["pos"] = "0 0 0.34"
                ET.SubElement(chassis_body, "freejoint", name="orion_root_freejoint")
            act_el = mjcf_root.find("actuator") or ET.SubElement(mjcf_root, "actuator")
            kp_val = 28.0 * kp_scale
            stall_nm = 3.5 * torque_scale
            for i in range(raw_model.njnt):
                jn = mujoco.mj_id2name(raw_model, mujoco.mjtObj.mjOBJ_JOINT, i) or f"j_{i}"
                ET.SubElement(act_el, "position", name=f"act_{jn}", joint=jn, kp=f"{kp_val:.3f}", forcerange=f"{-stall_nm:.3f} {stall_nm:.3f}")
            comp_el = mjcf_root.find("compiler") or ET.SubElement(mjcf_root, "compiler")
            comp_el.attrib["meshdir"] = str(meshes_dir)
            comp_el.attrib["angle"] = "radian"
            model = mujoco.MjModel.from_xml_string(ET.tostring(mjcf_root, encoding="unicode"))
            data = mujoco.MjData(model)
            if abs(mass_scale - 1.0) > 1e-4:
                model.body_mass[1:] *= mass_scale
            if payload_kg > 1e-4 and model.nbody > 1:
                model.body_mass[1] += payload_kg
            self.act_names = [mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_ACTUATOR, i) or f"act_{i}" for i in range(model.nu)]
            for ai, an in enumerate(self.act_names):
                jid = int(model.actuator_trnid[ai, 0])
                low = an.lower()
                tgt = 0.45 if low.endswith("_joint_2") else (-0.90 if low.endswith("_joint_3") else 0.0)
                self.default_ctrl.append(tgt)
                data.ctrl[ai] = tgt
                if jid >= 0:
                    data.qpos[int(model.jnt_qposadr[jid])] = tgt
            mujoco.mj_forward(model, data)
            for bid in range(1, model.nbody):
                bname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid) or f"link_{bid}"
                self.body_ids.append((bname, bid))
                hm = next((hc for hc in orion_hazard_catalog if hc["id"] == bname), None)
                if hm:
                    self.body_catalog.append(hm)
                else:
                    self.body_catalog.append({"id": bname, "uid": bname, "hardware_id": "", "name": bname, "role": "chassis" if bid == 1 else "frame", "color": "#38bdf8" if bid == 1 else "#64748b", "dims_mm": [110.0, 75.0, 35.0] if bid == 1 else [42.0, 42.0, 85.0]})
            self.joint_info_sim = [(an, i, int(model.actuator_trnid[i, 0]), stall_nm) for i, an in enumerate(self.act_names)]
            self.ctrl_kind = "quadruped"
            self.controller = _build_controller("ik_quadruped", control_config=cc)
            self.init_key_id = -1
        else:
            self.mode = "generic"
            if scene_items and len(scene_items) > 0:
                assembly = scene_items_to_sim_assembly(scene_items, hardware_registry)
            else:
                templates = load_robot_templates(templates_dir)
                tid = template_id if template_id in templates else "4_wheel_rover"
                assembly = templates[tid]
            self.robot_name = str(assembly.get("name") or template_id)
            self.ctrl_kind = controller_name or str(assembly.get("default_controller") or "diff_drive")
            self.controller = _build_controller(self.ctrl_kind, control_config=cc)
            live_haz_cat: list[dict[str, Any]] = []
            xml_str, actuated_joints = assembly_to_mjcf(
                assembly=assembly,
                hardware_registry=hardware_registry,
                gravity_z=gravity_z,
                surface_friction=surface_friction,
                air_density=air_density,
                drop_height_m=0.0,
                weight_config=wc,
                actuator_config=ac,
                kp_scale=kp_scale,
                hazards=all_hazards,
                hazard_catalog_out=live_haz_cat,
            )
            model = mujoco.MjModel.from_xml_string(xml_str)
            data = mujoco.MjData(model)
            dbid_init = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, self._drop_ball_name)
            if dbid_init > 0:
                jadr = int(model.body_jntadr[dbid_init])
                if jadr >= 0:
                    qa = int(model.jnt_qposadr[jadr])
                    data.qpos[qa : qa + 3] = [0.0, 0.0, -5.0]
            mujoco.mj_forward(model, data)
            bat_id = str(ac.get("battery_id_override") or assembly.get("battery_id") or "battery_2s_18650")
            bat_prof = (hardware_registry.get(bat_id) or {}).get("battery_profile") or {}
            self.v_oc = float(bat_prof.get("nominal_voltage_v", 7.4))
            self.r_int = float(bat_prof.get("internal_resistance_ohm", 0.085))
            for p in assembly.get("parts", []):
                hw = hardware_registry.get(p.get("hardware_id", ""), {})
                dims = p.get("dimensions_mm") or hw.get("dimensions_mm") or {"length": 40.0, "width": 30.0, "height": 15.0}
                self.body_catalog.append(
                    {
                        "id": p["id"],
                        "uid": str(p.get("uid") or p["id"]),
                        "hardware_id": str(p.get("hardware_id") or ""),
                        "name": str(p.get("name") or p["id"]),
                        "role": str(p.get("role") or hw.get("category") or "structure"),
                        "color": str(p.get("color") or "#64748b"),
                        "dims_mm": [
                            round(max(4.0, float(dims.get("length", 40.0))), 2),
                            round(max(4.0, float(dims.get("width", 30.0))), 2),
                            round(max(3.0, float(dims.get("height", 15.0))), 2),
                        ],
                    }
                )
            self.body_catalog.extend(live_haz_cat)
            for bc in self.body_catalog:
                bid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, bc["id"])
                if bid >= 0:
                    self.body_ids.append((bc["id"], bid))
            self.act_names = [j["joint_name"] for j in actuated_joints]
            self.default_ctrl = [0.0] * len(self.act_names)
            self.joint_info_sim = [
                (j["joint_name"], idx, int(mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_JOINT, j["joint_name"])), float(j["stall_torque_nm"]))
                for idx, j in enumerate(actuated_joints)
            ]
            self.init_key_id = -1

        self.model = model
        self.data = data
        self.dt = float(model.opt.timestep)
        self.total_mass_kg = float(np.sum(model.body_mass[1:])) if model.nbody > 1 else 0.5
        self.root_bid = 1 if model.nbody > 1 else 0
        for jid in range(model.njnt):
            if int(model.jnt_type[jid]) == int(mujoco.mjtJoint.mjJNT_FREE):
                self.root_bid = int(model.jnt_bodyid[jid])
                break

        self.init_qpos = np.array(data.qpos, dtype=np.float64, copy=True)
        self.init_qvel = np.array(data.qvel, dtype=np.float64, copy=True)
        self.init_ctrl = np.array(data.ctrl, dtype=np.float64, copy=True)

        self.drive_vx = 0.0
        self.drive_vy = 0.0
        self.drive_wz = 0.0
        self.has_manual_drive = False
        self.push_force = np.zeros(3, dtype=np.float64)
        self.push_steps_left = 0
        self.paused = False
        self.sim_time = 0.0
        self.step_count = 0
        self.drop_active = False
        self.drop_bid = int(mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, self._drop_ball_name))

    def trigger_drop(self, mass_kg: float = 1.5, height_mm: float = 650.0) -> None:
        """Teleport the live steel drop ball directly above the robot and release it under gravity."""
        if self.drop_bid <= 0:
            return
        m_val = max(0.1, min(50.0, float(mass_kg)))
        h_m = max(0.15, min(3.0, float(height_mm) / 1000.0))
        self.model.body_mass[self.drop_bid] = m_val
        jadr = int(self.model.body_jntadr[self.drop_bid])
        if jadr >= 0:
            qa = int(self.model.jnt_qposadr[jadr])
            da = int(self.model.jnt_dofadr[jadr])
            rx = float(self.data.xpos[self.root_bid][0])
            ry = float(self.data.xpos[self.root_bid][1])
            rz = float(self.data.xpos[self.root_bid][2])
            self.data.qpos[qa : qa + 3] = [rx, ry, rz + h_m]
            self.data.qpos[qa + 3 : qa + 7] = [1.0, 0.0, 0.0, 0.0]
            self.data.qvel[da : da + 6] = 0.0
        self.mujoco.mj_forward(self.model, self.data)
        self.drop_active = True
        self._drop_ball_spec["mass_kg"] = m_val
        self._drop_ball_spec["pos_mm"] = [0.0, 0.0, float(height_mm)]

    def set_drive_cmd(self, vx: float, vy: float, wz: float) -> None:
        self.drive_vx = max(-2.0, min(2.0, float(vx)))
        self.drive_vy = max(-2.0, min(2.0, float(vy)))
        self.drive_wz = max(-4.0, min(4.0, float(wz)))
        self.has_manual_drive = True

    def apply_push(self, fx: float, fy: float, fz: float, duration_s: float = 0.16) -> None:
        self.push_force = np.array(
            [
                max(-200.0, min(200.0, float(fx))),
                max(-200.0, min(200.0, float(fy))),
                max(-200.0, min(200.0, float(fz))),
            ],
            dtype=np.float64,
        )
        self.push_steps_left = max(1, int(round(max(0.02, min(1.5, float(duration_s))) / max(1e-4, self.dt))))

    def reset(self) -> None:
        self.mujoco.mj_resetData(self.model, self.data)
        if self.init_key_id >= 0:
            self.mujoco.mj_resetDataKeyframe(self.model, self.data, self.init_key_id)
        else:
            self.data.qpos[:] = self.init_qpos
            self.data.qvel[:] = self.init_qvel
            self.data.ctrl[:] = self.init_ctrl
        self.data.xfrc_applied[:] = 0.0
        self.mujoco.mj_forward(self.model, self.data)
        self.drive_vx = 0.0
        self.drive_vy = 0.0
        self.drive_wz = 0.0
        self.has_manual_drive = False
        self.push_force[:] = 0.0
        self.push_steps_left = 0
        self.sim_time = 0.0
        self.step_count = 0
        self.drop_active = False
        self.live_peak_contact_n = 0.0
        self.live_peak_accel_g = 0.0
        self.live_body_peak_force_n = {}

    def _compute_live_ctrl(self) -> list[float]:
        n = self.model.nu
        if n == 0:
            return []
        if self.mode == "microduck_official":
            out = list(self.default_ctrl)
            if self.has_manual_drive and (abs(self.drive_vx) > 0.02 or abs(self.drive_wz) > 0.02):
                amp = min(0.28, abs(self.drive_vx) * 0.45 + abs(self.drive_wz) * 0.08)
                sgn = 1.0 if self.drive_vx >= 0 else -1.0
                ph = 2.0 * math.pi * 1.8 * self.sim_time
                for i, an in enumerate(self.act_names):
                    low = an.lower()
                    if "hip_pitch" in low:
                        side = 1.0 if "left" in low else -1.0
                        out[i] += sgn * amp * math.sin(ph if side > 0 else ph + math.pi)
                    elif "knee" in low:
                        side = 1.0 if "left" in low else -1.0
                        out[i] += amp * 0.55 * max(0.0, math.sin(ph if side > 0 else ph + math.pi))
                    elif "hip_yaw" in low:
                        out[i] += self.drive_wz * 0.09 * math.sin(ph)
            return out

        if self.mode == "orion_quadruped":
            if self.has_manual_drive and abs(self.drive_vx) < 0.02 and abs(self.drive_wz) < 0.02:
                return list(self.default_ctrl)
            state = {"qpos": self.data.qpos.tolist(), "qvel": self.data.qvel.tolist()}
            targets = self.controller.compute_targets(self.sim_time, self.act_names, state) if self.controller else {}
            scale = 1.0 if not self.has_manual_drive else max(0.25, min(1.5, abs(self.drive_vx) * 2.0 + abs(self.drive_wz) * 0.4))
            out = []
            for i, an in enumerate(self.act_names):
                base = self.default_ctrl[i]
                tgt = float(targets.get(an, base))
                out.append(base + (tgt - base) * scale)
            return out

        if self.has_manual_drive:
            if self.ctrl_kind == "mecanum":
                r = 0.03
                k = 0.145
                w_fl = (self.drive_vx - self.drive_vy - k * self.drive_wz) / r
                w_fr = (self.drive_vx + self.drive_vy + k * self.drive_wz) / r
                w_bl = (self.drive_vx + self.drive_vy - k * self.drive_wz) / r
                w_br = (self.drive_vx - self.drive_vy + k * self.drive_wz) / r
                out = []
                for an in self.act_names:
                    low = an.lower()
                    if "fl" in low:
                        out.append(w_fl)
                    elif "fr" in low:
                        out.append(w_fr)
                    elif "bl" in low:
                        out.append(w_bl)
                    else:
                        out.append(w_br)
                return out
            if self.ctrl_kind in ("diff_drive", "balance"):
                r = 0.0325
                half_track = 0.085
                wl = (self.drive_vx - self.drive_wz * half_track) / r
                wr = (self.drive_vx + self.drive_wz * half_track) / r
                out = []
                for an in self.act_names:
                    low = an.lower()
                    if "left" in low or "_l" in low or "fl" in low or "bl" in low:
                        out.append(wl)
                    else:
                        out.append(wr)
                return out
            # Legged generic manual modulation
            if abs(self.drive_vx) < 0.02 and abs(self.drive_wz) < 0.02:
                return [0.0] * n
            state = {"qpos": self.data.qpos.tolist(), "qvel": self.data.qvel.tolist()}
            targets = self.controller.compute_targets(self.sim_time, self.act_names, state) if self.controller else {}
            gain = max(-1.5, min(1.5, self.drive_vx * 2.0))
            return [float(targets.get(an, 0.0)) * gain for an in self.act_names]

        state = {"qpos": self.data.qpos.tolist(), "qvel": self.data.qvel.tolist()}
        targets = self.controller.compute_targets(self.sim_time, self.act_names, state) if self.controller else {}
        return [float(targets.get(an, 0.0)) for an in self.act_names]

    def step_chunk(self, n_steps: int = 20) -> dict[str, Any]:
        mujoco = self.mujoco
        if not self.paused:
            for _ in range(max(1, min(60, int(n_steps)))):
                ctrls = self._compute_live_ctrl()
                for i in range(min(self.model.nu, len(ctrls))):
                    self.data.ctrl[i] = ctrls[i]
                if self.push_steps_left > 0 and self.root_bid > 0:
                    self.data.xfrc_applied[self.root_bid, :3] = self.push_force
                    self.push_steps_left -= 1
                elif self.root_bid > 0:
                    self.data.xfrc_applied[self.root_bid, :3] = 0.0
                mujoco.mj_step(self.model, self.data)
                self.sim_time += self.dt
                self.step_count += 1

        c_vecs, j_forces, body_load = _extract_frame_forces(
            self.model,
            self.data,
            mujoco,
            self.total_mass_kg,
            z_shift_mm=self.z_shift_mm,
            joint_info=self.joint_info_sim,
        )
        peak_contact_n = max((v["mag_n"] for v in c_vecs), default=0.0)
        if peak_contact_n > self.live_peak_contact_n:
            self.live_peak_contact_n = peak_contact_n
        cur_g = min(120.0, peak_contact_n / max(0.25, self.total_mass_kg * 9.81))
        if cur_g > self.live_peak_accel_g:
            self.live_peak_accel_g = cur_g
        peak_torque_nm = max((j["torque_nm"] for j in j_forces), default=0.0)
        live_imp = compute_impact_failure_assessment(
            peak_impact_force_n=self.live_peak_contact_n,
            peak_accel_g=self.live_peak_accel_g,
            total_mass_kg=self.total_mass_kg,
            hazards=([self._drop_ball_spec] if self.drop_active else []) + self.hazards_cfg,
            body_peak_force_n=self.live_body_peak_force_n,
            material=self.impact_material,
            shell_wall_mm=self.shell_wall_mm,
            drop_height_m=0.0,
        )
        total_current_a = 0.28 + sum(j["load_ratio"] * 1.4 for j in j_forces) * 0.5
        voltage_v = max(0.0, self.v_oc - total_current_a * self.r_int)

        root_pos = [
            round(float(self.data.xpos[self.root_bid][0]) * 1000.0, 1),
            round(float(self.data.xpos[self.root_bid][1]) * 1000.0, 1),
            round(float(self.data.xpos[self.root_bid][2]) * 1000.0 + self.z_shift_mm, 1),
        ]
        rq = self.data.xquat[self.root_bid]
        w, x, y, z = float(rq[0]), float(rq[1]), float(rq[2]), float(rq[3])
        r22 = 1.0 - 2.0 * (x * x + y * y)
        tilt_deg = math.degrees(math.acos(max(-1.0, min(1.0, r22))))

        bodies: list[dict[str, Any]] = []
        if self.mode == "microduck_official":
            quat_buf = np.zeros(4, dtype=np.float64)
            for gid, bc in zip(self.visual_gids, self.body_catalog):
                mid = int(self.model.geom_dataid[gid])
                bid = int(self.model.geom_bodyid[gid])
                lr, _ = body_load.get(bid, (0.0, 0.0))
                rot = self.data.geom_xmat[gid].reshape(3, 3)
                pos_mm = (self.data.geom_xpos[gid].astype(np.float64) * 1000.0) + (rot @ self.mesh_centers_mm[mid])
                mujoco.mju_mat2Quat(quat_buf, self.data.geom_xmat[gid])
                bodies.append(
                    {
                        "id": bc["id"],
                        "pos_mm": [round(float(pos_mm[0]), 1), round(float(pos_mm[1]), 1), round(float(pos_mm[2]) + self.z_shift_mm, 1)],
                        "quat": [round(float(q), 4) for q in quat_buf.tolist()],
                        "load_ratio": lr,
                    }
                )
        else:
            for bname, bid in self.body_ids:
                lr, _ = body_load.get(bid, (0.0, 0.0))
                p = self.data.xpos[bid]
                q = self.data.xquat[bid]
                bodies.append(
                    {
                        "id": bname,
                        "pos_mm": [round(float(p[0]) * 1000.0, 1), round(float(p[1]) * 1000.0, 1), round(float(p[2]) * 1000.0 + self.z_shift_mm, 1)],
                        "quat": [round(float(q[0]), 4), round(float(q[1]), 4), round(float(q[2]), 4), round(float(q[3]), 4)],
                        "load_ratio": lr,
                    }
                )

        return {
            "frame": {
                "t_s": round(self.sim_time, 3),
                "root_pos_mm": root_pos,
                "contact_force_n": round(peak_contact_n, 2),
                "bodies": bodies,
                "contact_vectors": c_vecs,
                "joint_forces": j_forces,
            },
            "stats": {
                "t_s": round(self.sim_time, 2),
                "voltage_v": round(voltage_v, 2),
                "peak_torque_nm": round(peak_torque_nm, 3),
                "max_tilt_deg": round(tilt_deg, 1),
                "contact_force_n": round(peak_contact_n, 2),
                "push_active": self.push_steps_left > 0,
                "paused": self.paused,
                "vx": round(self.drive_vx, 2),
                "vy": round(self.drive_vy, 2),
                "wz": round(self.drive_wz, 2),
                "drop_active": self.drop_active,
                "damage_level": live_imp["damage_level"],
                "peak_impact_force_n": live_imp["peak_impact_force_n"],
                "peak_accel_g": live_imp["peak_accel_g"],
            },
        }
