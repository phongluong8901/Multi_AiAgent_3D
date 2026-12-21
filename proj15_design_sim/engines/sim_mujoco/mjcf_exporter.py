"""Assembly-to-MuJoCo MJCF XML translator.

Converts Mate Connector assemblies (fixed, revolute, prismatic, continuous wheels)
and Smart Hardware Registry actuator profiles into a runnable MuJoCo XML model.
"""

from __future__ import annotations

import math
from typing import Any
from xml.etree import ElementTree as ET


def _fmt(vals: list[float]) -> str:
    return " ".join(f"{v:.5f}" for v in vals)


def inject_hazards_into_worldbody(
    worldbody: ET.Element,
    hazards: list[dict[str, Any]] | None,
    surface_friction: float = 0.85,
) -> list[dict[str, Any]]:
    """Inject real MuJoCo falling objects and rigid obstacles into <worldbody>.

    Returns a catalog of injected hazard bodies for 3D rendering & impact assessment.
    Supported kinds:
      - falling_weight: dynamic freejoint box
      - falling_sphere: dynamic freejoint sphere
      - wall_obstacle: static rigid crash barrier box
      - speed_bump: static rigid floor bump box
    """
    if not hazards:
        return []
    catalog: list[dict[str, Any]] = []
    used_ids: set[str] = set()
    for idx, hz in enumerate(hazards):
        if not isinstance(hz, dict):
            continue
        kind = str(hz.get("kind") or "falling_weight").lower().strip()
        raw_id = str(hz.get("id") or f"hz_{idx + 1}")
        safe_id = "".join(ch if (ch.isalnum() or ch == "_") else "_" for ch in raw_id).strip("_")[:28] or f"hz_{idx + 1}"
        body_name = safe_id if safe_id.startswith("haz_") else f"haz_{safe_id}"
        if body_name in used_ids:
            body_name = f"{body_name}_{idx + 1}"
        used_ids.add(body_name)

        pos_raw = hz.get("pos_mm") or [0.0, 0.0, 450.0]
        px = float(pos_raw[0]) if len(pos_raw) > 0 else 0.0
        py = float(pos_raw[1]) if len(pos_raw) > 1 else 0.0
        pz = float(pos_raw[2]) if len(pos_raw) > 2 else (450.0 if kind.startswith("falling") else 60.0)

        dims_raw = hz.get("dims_mm") or (
            [70.0, 70.0, 70.0]
            if kind == "falling_sphere"
            else ([80.0, 80.0, 80.0] if kind == "falling_weight" else ([40.0, 320.0, 120.0] if kind == "wall_obstacle" else [90.0, 340.0, 26.0]))
        )
        lx = max(10.0, float(dims_raw[0]) if len(dims_raw) > 0 else 70.0)
        ly = max(10.0, float(dims_raw[1]) if len(dims_raw) > 1 else lx)
        lz = max(8.0, float(dims_raw[2]) if len(dims_raw) > 2 else lx)
        mass_kg = max(0.05, min(200.0, float(hz.get("mass_kg", 1.5))))
        name = str(hz.get("name") or f"Vật va đập {idx + 1}")

        is_dynamic = kind in ("falling_weight", "falling_sphere")
        shape = "sphere" if kind == "falling_sphere" else "box"
        if kind == "falling_sphere":
            color = str(hz.get("color") or "#ef4444")
            rgba = "0.93 0.27 0.27 1"
            pos_m = [px / 1000.0, py / 1000.0, pz / 1000.0]
        elif kind == "falling_weight":
            color = str(hz.get("color") or "#f97316")
            rgba = "0.97 0.45 0.09 1"
            pos_m = [px / 1000.0, py / 1000.0, pz / 1000.0]
        elif kind == "speed_bump":
            color = str(hz.get("color") or "#eab308")
            rgba = "0.92 0.70 0.03 1"
            pos_m = [px / 1000.0, py / 1000.0, lz * 0.5 / 1000.0]
        else:
            kind = "wall_obstacle"
            color = str(hz.get("color") or "#d97706")
            rgba = "0.85 0.47 0.02 1"
            pos_m = [px / 1000.0, py / 1000.0, max(lz * 0.5 / 1000.0, pz / 1000.0)]

        b_el = ET.SubElement(worldbody, "body", name=body_name, pos=_fmt(pos_m))
        if is_dynamic:
            ET.SubElement(b_el, "freejoint", name=f"fj_{body_name}")
            if shape == "sphere":
                ET.SubElement(
                    b_el,
                    "geom",
                    name=f"g_{body_name}",
                    type="sphere",
                    size=f"{lx * 0.5 / 1000.0:.4f}",
                    mass=f"{mass_kg:.4f}",
                    friction=f"{surface_friction:.3f} 0.01 0.001",
                    rgba=rgba,
                )
            else:
                ET.SubElement(
                    b_el,
                    "geom",
                    name=f"g_{body_name}",
                    type="box",
                    size=_fmt([lx * 0.5 / 1000.0, ly * 0.5 / 1000.0, lz * 0.5 / 1000.0]),
                    mass=f"{mass_kg:.4f}",
                    friction=f"{surface_friction:.3f} 0.01 0.001",
                    rgba=rgba,
                )
        else:
            ET.SubElement(
                b_el,
                "geom",
                name=f"g_{body_name}",
                type="box",
                size=_fmt([lx * 0.5 / 1000.0, ly * 0.5 / 1000.0, lz * 0.5 / 1000.0]),
                friction=f"{surface_friction:.3f} 0.01 0.001",
                rgba=rgba,
            )

        catalog.append(
            {
                "id": body_name,
                "uid": body_name,
                "hardware_id": "",
                "name": name,
                "role": "hazard_falling" if is_dynamic else "hazard_obstacle",
                "shape": shape,
                "kind": kind,
                "is_dynamic": is_dynamic,
                "color": color,
                "dims_mm": [round(lx, 1), round(ly, 1), round(lz, 1)],
                "mass_kg": round(mass_kg, 3) if is_dynamic else 0.0,
                "drop_z_mm": round(pos_m[2] * 1000.0, 1),
            }
        )
    return catalog


def assembly_to_mjcf(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
    gravity_z: float = -9.81,
    surface_friction: float = 0.85,
    air_density: float = 1.225,
    drop_height_m: float = 0.0,
    weight_config: dict[str, Any] | None = None,
    actuator_config: dict[str, Any] | None = None,
    kp_scale: float = 1.0,
    hazards: list[dict[str, Any]] | None = None,
    hazard_catalog_out: list[dict[str, Any]] | None = None,
) -> tuple[str, list[dict[str, Any]]]:
    """Generate a valid MuJoCo MJCF XML string and list of actuated joint metadata."""
    wc = weight_config or {}
    ac = actuator_config or {}
    mass_scale = max(0.2, min(5.0, float(wc.get("mass_scale", 1.0))))
    payload_kg = max(0.0, min(25.0, float(wc.get("payload_kg", 0.0))))
    com_offset_raw = wc.get("com_offset_mm") or [0.0, 0.0, 0.0]
    com_offset_m = [
        float(com_offset_raw[0]) / 1000.0 if len(com_offset_raw) > 0 else 0.0,
        float(com_offset_raw[1]) / 1000.0 if len(com_offset_raw) > 1 else 0.0,
        float(com_offset_raw[2]) / 1000.0 if len(com_offset_raw) > 2 else 0.0,
    ]
    torque_scale = max(0.2, min(5.0, float(ac.get("torque_scale", 1.0))))
    speed_scale = max(0.2, min(5.0, float(ac.get("speed_scale", 1.0))))
    damping_scale = max(0.1, min(10.0, float(ac.get("damping_scale", 1.0))))
    kp_mult = max(0.2, min(5.0, float(kp_scale)))
    eff_override = ac.get("efficiency_override")
    delay_override = ac.get("control_delay_ms_override")

    parts = {p["id"]: p for p in assembly.get("parts", [])}
    mates = assembly.get("mates", [])

    # Determine root body (chassis or first part)
    child_ids = {m["child"] for m in mates}
    roots = [pid for pid in parts if pid not in child_ids]
    root_id = roots[0] if roots else (next(iter(parts)) if parts else "chassis")

    children_by_parent: dict[str, list[dict[str, Any]]] = {}
    for m in mates:
        children_by_parent.setdefault(m["parent"], []).append(m)

    # Ensure no part in `parts` is orphaned (frozen/overlapping at origin in viewport!)
    # Auto-attach any unmated part rigidly onto root_id with contact disabled.
    attached_children = set(child_ids)
    for pid in parts:
        if pid != root_id and pid not in attached_children:
            children_by_parent.setdefault(root_id, []).append(
                {
                    "id": f"m_auto_{pid}",
                    "parent": root_id,
                    "child": pid,
                    "joint_type": "fixed",
                    "_auto_attached": True,
                }
            )
            attached_children.add(pid)

    mujoco = ET.Element("mujoco", model=assembly.get("id", "robocad_robot"))
    ET.SubElement(
        mujoco,
        "compiler",
        angle="radian",
        coordinate="local",
        inertiafromgeom="true",
    )
    ET.SubElement(
        mujoco,
        "option",
        timestep="0.002",
        gravity=f"0 0 {gravity_z:.3f}",
        density=f"{air_density:.3f}",
        viscosity="0.000018",
    )

    worldbody = ET.SubElement(mujoco, "worldbody")
    ET.SubElement(
        worldbody,
        "geom",
        name="floor",
        type="plane",
        size="5 5 0.05",
        friction=f"{surface_friction:.3f} 0.02 0.002",
        rgba="0.15 0.18 0.24 1",
    )

    actuators_el = ET.SubElement(mujoco, "actuator")
    actuated_joints: list[dict[str, Any]] = []

    def part_world_pos_m(pid: str) -> list[float]:
        pos_mm = parts[pid].get("pos_mm", [0.0, 0.0, 40.0])
        return [float(pos_mm[0]) / 1000.0, float(pos_mm[1]) / 1000.0, float(pos_mm[2]) / 1000.0]

    def part_dims_m(pid: str) -> tuple[float, float, float]:
        p = parts[pid]
        hw = hardware_registry.get(p.get("hardware_id", ""), {})
        dims = p.get("dimensions_mm") or hw.get("dimensions_mm") or {
            "length": 40.0,
            "width": 40.0,
            "height": 20.0,
        }
        return (
            max(0.004, float(dims.get("length", 40.0)) / 1000.0),
            max(0.004, float(dims.get("width", 40.0)) / 1000.0),
            max(0.004, float(dims.get("height", 20.0)) / 1000.0),
        )

    def part_mass(pid: str) -> float:
        p = parts[pid]
        hw = hardware_registry.get(p.get("hardware_id", ""), {})
        base = max(0.005, float(p.get("mass_kg", hw.get("physics", {}).get("mass_kg", 0.05))))
        return max(0.005, base * mass_scale)

    def add_body(
        parent_el: ET.Element,
        pid: str,
        parent_world: list[float],
        mate: dict[str, Any] | None = None,
    ) -> None:
        if pid not in parts:
            return
        p = parts[pid]
        wpos = part_world_pos_m(pid)
        if mate is None:
            # Root body lifted by drop_height_m
            rel_pos = [wpos[0], wpos[1], wpos[2] + max(0.0, drop_height_m)]
        else:
            rel_pos = [wpos[i] - parent_world[i] for i in range(3)]

        body_el = ET.SubElement(parent_el, "body", name=pid, pos=_fmt(rel_pos))

        if mate is None:
            ET.SubElement(body_el, "freejoint", name="root_freejoint")
            ET.SubElement(body_el, "site", name="imu_site", pos="0 0 0", size="0.005")
        else:
            jtype = mate.get("joint_type", "fixed")
            jname = mate.get("id", f"j_{pid}")
            axis = [float(a) for a in mate.get("axis", [0, 1, 0])]
            act_hw_id = mate.get("actuator_hardware_id") or p.get("hardware_id")
            act_hw = hardware_registry.get(act_hw_id or "", {})
            act_prof = act_hw.get("actuator_profile", {})
            mj_cfg = act_prof.get("mujoco", {})

            if jtype in ("revolute", "continuous", "prismatic"):
                mj_type = "slide" if jtype == "prismatic" else "hinge"
                j_damp = float(mj_cfg.get("damping", 0.05)) * damping_scale
                j_attrs = {
                    "name": jname,
                    "type": mj_type,
                    "axis": _fmt(axis),
                    "damping": f"{j_damp:.5f}",
                    "armature": str(mj_cfg.get("armature", 0.002)),
                    "frictionloss": str(mj_cfg.get("frictionloss", 0.03)),
                }
                if jtype == "revolute":
                    lo = math.radians(float(mate.get("limit_min_deg", -60.0)))
                    hi = math.radians(float(mate.get("limit_max_deg", 60.0)))
                    j_attrs["limited"] = "true"
                    j_attrs["range"] = f"{lo:.4f} {hi:.4f}"
                    # Pivot legged links from their upper hip/knee end instead of CoM
                    child_role = str(p.get("role") or "").lower()
                    _, _, child_lz = part_dims_m(pid)
                    if child_role in ("link", "foot", "leg") and rel_pos[2] < -0.01 and child_lz > 0.02:
                        j_attrs["pos"] = f"0 0 {child_lz * 0.45:.5f}"
                ET.SubElement(body_el, "joint", **j_attrs)

                stall = float(act_prof.get("stall_torque_nm", 1.5)) * torque_scale
                no_load_rpm = float(act_prof.get("no_load_rpm", 60.0)) * speed_scale
                gear_eff = (
                    max(0.25, min(0.99, float(eff_override)))
                    if eff_override is not None
                    else float(act_prof.get("gear_efficiency", 0.75))
                )
                delay_ms = (
                    max(0, min(200, int(delay_override)))
                    if delay_override is not None
                    else int(mj_cfg.get("control_delay_ms", 12))
                )
                if jtype == "continuous":
                    kv = float(mj_cfg.get("kp", 0.8)) * kp_mult
                    ET.SubElement(
                        actuators_el,
                        "velocity",
                        name=f"act_{jname}",
                        joint=jname,
                        kv=f"{kv:.4f}",
                        forcerange=f"{-stall:.3f} {stall:.3f}",
                    )
                else:
                    kp = float(mj_cfg.get("kp", 25.0)) * kp_mult
                    ET.SubElement(
                        actuators_el,
                        "position",
                        name=f"act_{jname}",
                        joint=jname,
                        kp=f"{kp:.4f}",
                        forcerange=f"{-stall:.3f} {stall:.3f}",
                    )

                actuated_joints.append(
                    {
                        "joint_name": jname,
                        "actuator_name": f"act_{jname}",
                        "joint_type": jtype,
                        "part_id": pid,
                        "hardware_id": act_hw_id or "generic_actuator",
                        "hardware_name": act_hw.get("name", act_hw_id or "Generic Actuator"),
                        "stall_torque_nm": stall,
                        "no_load_rpm": no_load_rpm,
                        "gear_efficiency": gear_eff,
                        "nominal_voltage_v": float(act_prof.get("nominal_voltage_v", 7.4)),
                        "stall_current_a": float(
                            act_hw.get("electrical_thermal", {}).get("stall_current_a", 2.5)
                        ),
                        "idle_current_a": float(
                            act_hw.get("electrical_thermal", {}).get("idle_current_a", 0.05)
                        ),
                        "control_delay_ms": delay_ms,
                        "unit_price_usd": float(act_hw.get("unit_price_usd", 12.0)),
                    }
                )

        lx, ly, lz = part_dims_m(pid)
        mass = part_mass(pid)
        role = p.get("role", hardware_registry.get(p.get("hardware_id", ""), {}).get("category", "structure"))
        is_auto_attached = bool(mate and mate.get("_auto_attached"))
        no_col_attrs = {"contype": "0", "conaffinity": "0"} if is_auto_attached else {}
        if role == "wheel":
            ET.SubElement(
                body_el,
                "geom",
                name=f"g_{pid}",
                type="cylinder",
                size=f"{lx / 2.0:.4f} {ly / 2.0:.4f}",
                euler="1.5708 0 0",
                mass=f"{mass:.5f}",
                friction=f"{surface_friction:.3f} 0.01 0.001",
                **no_col_attrs,
            )
        else:
            ET.SubElement(
                body_el,
                "geom",
                name=f"g_{pid}",
                type="box",
                size=f"{lx / 2.0:.4f} {ly / 2.0:.4f} {lz / 2.0:.4f}",
                mass=f"{mass:.5f}",
                friction=f"{surface_friction:.3f} 0.01 0.001",
                **no_col_attrs,
            )

        # Apply optional payload mass / CoM offset point mass on the root chassis body
        if mate is None and (payload_kg > 1e-5 or any(abs(v) > 1e-4 for v in com_offset_m)):
            eff_payload = max(0.01, payload_kg) if payload_kg > 1e-5 else 0.02
            ET.SubElement(
                body_el,
                "geom",
                name="g_payload_com",
                type="sphere",
                size="0.008",
                pos=_fmt(com_offset_m),
                mass=f"{eff_payload:.5f}",
                contype="0",
                conaffinity="0",
                rgba="0.95 0.62 0.04 0.85",
            )

        for child_mate in children_by_parent.get(pid, []):
            add_body(body_el, child_mate["child"], wpos, mate=child_mate)

    if root_id in parts:
        add_body(worldbody, root_id, [0.0, 0.0, 0.0], mate=None)

    if hazards:
        h_cat = inject_hazards_into_worldbody(worldbody, hazards, surface_friction=surface_friction)
        if hazard_catalog_out is not None:
            hazard_catalog_out.extend(h_cat)

    # Real MuJoCo physics sensors (read directly from data.sensordata)
    sensors_el = ET.SubElement(mujoco, "sensor")
    ET.SubElement(sensors_el, "accelerometer", name="imu_accel", site="imu_site")
    ET.SubElement(sensors_el, "gyro", name="imu_gyro", site="imu_site")
    ET.SubElement(sensors_el, "velocimeter", name="imu_lin_vel", site="imu_site")
    ET.SubElement(sensors_el, "framequat", name="imu_quat", objtype="site", objname="imu_site")

    ET.indent(mujoco, space="  ")
    xml_str = ET.tostring(mujoco, encoding="unicode")
    return xml_str, actuated_joints
