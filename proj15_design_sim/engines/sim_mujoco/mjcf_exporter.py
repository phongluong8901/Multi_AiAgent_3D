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


def assembly_to_mjcf(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
    gravity_z: float = -9.81,
    surface_friction: float = 0.85,
    air_density: float = 1.225,
    drop_height_m: float = 0.0,
) -> tuple[str, list[dict[str, Any]]]:
    """Generate a valid MuJoCo MJCF XML string and list of actuated joint metadata."""
    parts = {p["id"]: p for p in assembly.get("parts", [])}
    mates = assembly.get("mates", [])

    # Determine root body (chassis or first part)
    child_ids = {m["child"] for m in mates}
    roots = [pid for pid in parts if pid not in child_ids]
    root_id = roots[0] if roots else (next(iter(parts)) if parts else "chassis")

    children_by_parent: dict[str, list[dict[str, Any]]] = {}
    for m in mates:
        children_by_parent.setdefault(m["parent"], []).append(m)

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
        return max(0.005, float(p.get("mass_kg", hw.get("physics", {}).get("mass_kg", 0.05))))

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
                j_attrs = {
                    "name": jname,
                    "type": mj_type,
                    "axis": _fmt(axis),
                    "damping": str(mj_cfg.get("damping", 0.05)),
                    "armature": str(mj_cfg.get("armature", 0.002)),
                    "frictionloss": str(mj_cfg.get("frictionloss", 0.03)),
                }
                if jtype == "revolute":
                    lo = math.radians(float(mate.get("limit_min_deg", -60.0)))
                    hi = math.radians(float(mate.get("limit_max_deg", 60.0)))
                    j_attrs["limited"] = "true"
                    j_attrs["range"] = f"{lo:.4f} {hi:.4f}"
                ET.SubElement(body_el, "joint", **j_attrs)

                stall = float(act_prof.get("stall_torque_nm", 1.5))
                if jtype == "continuous":
                    ET.SubElement(
                        actuators_el,
                        "velocity",
                        name=f"act_{jname}",
                        joint=jname,
                        kv=str(mj_cfg.get("kp", 0.8)),
                        forcerange=f"{-stall:.3f} {stall:.3f}",
                    )
                else:
                    ET.SubElement(
                        actuators_el,
                        "position",
                        name=f"act_{jname}",
                        joint=jname,
                        kp=str(mj_cfg.get("kp", 25.0)),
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
                        "no_load_rpm": float(act_prof.get("no_load_rpm", 60.0)),
                        "gear_efficiency": float(act_prof.get("gear_efficiency", 0.75)),
                        "nominal_voltage_v": float(act_prof.get("nominal_voltage_v", 7.4)),
                        "stall_current_a": float(
                            act_hw.get("electrical_thermal", {}).get("stall_current_a", 2.5)
                        ),
                        "idle_current_a": float(
                            act_hw.get("electrical_thermal", {}).get("idle_current_a", 0.05)
                        ),
                        "control_delay_ms": int(mj_cfg.get("control_delay_ms", 12)),
                        "unit_price_usd": float(act_hw.get("unit_price_usd", 12.0)),
                    }
                )

        lx, ly, lz = part_dims_m(pid)
        mass = part_mass(pid)
        role = p.get("role", hardware_registry.get(p.get("hardware_id", ""), {}).get("category", "structure"))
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
            )

        for child_mate in children_by_parent.get(pid, []):
            add_body(body_el, child_mate["child"], wpos, mate=child_mate)

    if root_id in parts:
        add_body(worldbody, root_id, [0.0, 0.0, 0.0], mate=None)

    ET.indent(mujoco, space="  ")
    xml_str = ET.tostring(mujoco, encoding="unicode")
    return xml_str, actuated_joints
