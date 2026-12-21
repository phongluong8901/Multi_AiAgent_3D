"""Real ROS2 URDF (RViz2) and Gazebo Harmonic/Ignition SDF 1.9 Exporters.

Generates standards-compliant:
  - URDF XML (`<robot>`) ready for ROS2 `robot_state_publisher` & RViz2
  - Gazebo SDF 1.9 Model XML (`<sdf version="1.9"><model>`) with IMU sensor
  - Gazebo SDF 1.9 World XML (`<sdf version="1.9"><world>`) extruded from Tab 7 maps
"""

from __future__ import annotations

import math
import re
from typing import Any
from xml.etree import ElementTree as ET


def _safe_name(raw: str, fallback: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", str(raw or "")).strip("_")
    return cleaned[:48] if cleaned else fallback


def _fmt(vals: list[float]) -> str:
    return " ".join(f"{v:.5f}" for v in vals)


def _hex_to_rgba_str(color_hex: str) -> str:
    c = (color_hex or "#64748b").strip().lstrip("#")
    if len(c) == 6:
        try:
            r = int(c[0:2], 16) / 255.0
            g = int(c[2:4], 16) / 255.0
            b = int(c[4:6], 16) / 255.0
            return f"{r:.3f} {g:.3f} {b:.3f} 1.0"
        except ValueError:
            pass
    return "0.392 0.455 0.545 1.0"


def _box_inertia(mass: float, lx: float, ly: float, lz: float) -> tuple[float, float, float]:
    ixx = max(1e-6, mass * (ly * ly + lz * lz) / 12.0)
    iyy = max(1e-6, mass * (lx * lx + lz * lz) / 12.0)
    izz = max(1e-6, mass * (lx * lx + ly * ly) / 12.0)
    return (ixx, iyy, izz)


def _cyl_inertia(mass: float, radius: float, length: float) -> tuple[float, float, float]:
    # Wheel axis along Y
    iyy = max(1e-6, 0.5 * mass * radius * radius)
    ixx = max(1e-6, mass * (3.0 * radius * radius + length * length) / 12.0)
    return (ixx, iyy, ixx)


def _normalize_tree(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
) -> tuple[str, dict[str, dict[str, Any]], list[dict[str, Any]]]:
    parts: dict[str, dict[str, Any]] = {}
    for p in assembly.get("parts", []):
        pid = _safe_name(p.get("id", ""), "link")
        hw = hardware_registry.get(p.get("hardware_id", ""), {})
        dims = p.get("dimensions_mm") or hw.get("dimensions_mm") or {"length": 40.0, "width": 30.0, "height": 15.0}
        pos_mm = p.get("pos_mm") or [0.0, 0.0, 40.0]
        parts[pid] = {
            "id": pid,
            "name": str(p.get("name") or pid),
            "role": str(p.get("role") or hw.get("category") or "structure").lower(),
            "color": str(p.get("color") or "#64748b"),
            "hardware_id": str(p.get("hardware_id") or ""),
            "pos_m": [float(pos_mm[0]) / 1000.0, float(pos_mm[1]) / 1000.0, float(pos_mm[2]) / 1000.0],
            "dims_m": [
                max(0.004, float(dims.get("length", 40.0)) / 1000.0),
                max(0.004, float(dims.get("width", 30.0)) / 1000.0),
                max(0.004, float(dims.get("height", 15.0)) / 1000.0),
            ],
            "mass_kg": max(0.005, float(p.get("mass_kg", (hw.get("physics") or {}).get("mass_kg", 0.05)))),
        }

    mates_raw = assembly.get("mates", [])
    mates: list[dict[str, Any]] = []
    child_ids: set[str] = set()
    for m in mates_raw:
        par = _safe_name(m.get("parent", ""), "")
        chd = _safe_name(m.get("child", ""), "")
        if par in parts and chd in parts and par != chd and chd not in child_ids:
            child_ids.add(chd)
            mates.append({**m, "parent": par, "child": chd})

    roots = [pid for pid in parts if pid not in child_ids]
    root_id = roots[0] if roots else (next(iter(parts)) if parts else "base_link")

    # Attach any unmated links rigidly to root so URDF/SDF kinematic tree stays connected
    for pid in parts:
        if pid != root_id and pid not in child_ids:
            mates.append(
                {
                    "id": f"fixed_{pid}",
                    "parent": root_id,
                    "child": pid,
                    "joint_type": "fixed",
                }
            )
            child_ids.add(pid)
    return root_id, parts, mates


def export_urdf_xml(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
) -> str:
    """Export valid ROS2 / RViz2 URDF XML with real link masses, inertias, limits & materials."""
    robot_name = _safe_name(assembly.get("id") or assembly.get("name") or "robocad_robot", "robocad_robot")
    root_id, parts, mates = _normalize_tree(assembly, hardware_registry)

    robot = ET.Element("robot", name=robot_name)
    ET.SubElement(robot, "link", name="base_footprint")
    root_pos = parts[root_id]["pos_m"] if root_id in parts else [0.0, 0.0, 0.05]
    bf_j = ET.SubElement(robot, "joint", name="base_footprint_to_root", type="fixed")
    ET.SubElement(bf_j, "parent", link="base_footprint")
    ET.SubElement(bf_j, "child", link=root_id)
    ET.SubElement(bf_j, "origin", xyz=_fmt([0.0, 0.0, root_pos[2]]), rpy="0 0 0")

    for pid, p in parts.items():
        lx, ly, lz = p["dims_m"]
        mass = p["mass_kg"]
        link = ET.SubElement(robot, "link", name=pid)

        inertial = ET.SubElement(link, "inertial")
        ET.SubElement(inertial, "origin", xyz="0 0 0", rpy="0 0 0")
        ET.SubElement(inertial, "mass", value=f"{mass:.5f}")
        if p["role"] == "wheel":
            ixx, iyy, izz = _cyl_inertia(mass, lx * 0.5, ly)
        else:
            ixx, iyy, izz = _box_inertia(mass, lx, ly, lz)
        ET.SubElement(
            inertial,
            "inertia",
            ixx=f"{ixx:.7f}",
            ixy="0.0",
            ixz="0.0",
            iyy=f"{iyy:.7f}",
            iyz="0.0",
            izz=f"{izz:.7f}",
        )

        for tag in ("visual", "collision"):
            node = ET.SubElement(link, tag)
            if p["role"] == "wheel":
                ET.SubElement(node, "origin", xyz="0 0 0", rpy="1.5708 0 0")
                geom = ET.SubElement(node, "geometry")
                ET.SubElement(geom, "cylinder", radius=f"{lx * 0.5:.5f}", length=f"{ly:.5f}")
            else:
                ET.SubElement(node, "origin", xyz="0 0 0", rpy="0 0 0")
                geom = ET.SubElement(node, "geometry")
                ET.SubElement(geom, "box", size=_fmt([lx, ly, lz]))
            if tag == "visual":
                mat = ET.SubElement(node, "material", name=f"mat_{pid}")
                ET.SubElement(mat, "color", rgba=_hex_to_rgba_str(p["color"]))

    for m in mates:
        par = m["parent"]
        chd = m["child"]
        jname = _safe_name(m.get("id") or f"j_{chd}", f"j_{chd}")
        jtype_raw = str(m.get("joint_type") or "fixed").lower()
        jtype = jtype_raw if jtype_raw in ("fixed", "revolute", "continuous", "prismatic") else "fixed"
        rel = [parts[chd]["pos_m"][i] - parts[par]["pos_m"][i] for i in range(3)]
        joint = ET.SubElement(robot, "joint", name=jname, type=jtype)
        ET.SubElement(joint, "parent", link=par)
        ET.SubElement(joint, "child", link=chd)
        ET.SubElement(joint, "origin", xyz=_fmt(rel), rpy="0 0 0")
        if jtype != "fixed":
            axis = [float(v) for v in (m.get("axis") or [0.0, 1.0, 0.0])]
            ET.SubElement(joint, "axis", xyz=_fmt(axis))
            act_hw = hardware_registry.get(m.get("actuator_hardware_id") or parts[chd]["hardware_id"], {})
            act_prof = act_hw.get("actuator_profile") or {}
            effort = float(act_prof.get("stall_torque_nm", 1.5))
            vel_rad_s = float(act_prof.get("no_load_rpm", 60.0)) * (2.0 * math.pi / 60.0)
            limit_attrs = {"effort": f"{effort:.3f}", "velocity": f"{vel_rad_s:.3f}"}
            if jtype == "revolute":
                limit_attrs["lower"] = f"{math.radians(float(m.get('limit_min_deg', -60.0))):.4f}"
                limit_attrs["upper"] = f"{math.radians(float(m.get('limit_max_deg', 60.0))):.4f}"
            elif jtype == "prismatic":
                limit_attrs["lower"] = "-0.1"
                limit_attrs["upper"] = "0.1"
            ET.SubElement(joint, "limit", **limit_attrs)

    ET.indent(robot, space="  ")
    return '<?xml version="1.0"?>\n' + ET.tostring(robot, encoding="unicode")


def export_gazebo_sdf_xml(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]],
) -> str:
    """Export valid Gazebo Harmonic/Ignition SDF 1.9 model XML with IMU sensor."""
    model_name = _safe_name(assembly.get("id") or assembly.get("name") or "robocad_robot", "robocad_robot")
    root_id, parts, mates = _normalize_tree(assembly, hardware_registry)

    sdf = ET.Element("sdf", version="1.9")
    model = ET.SubElement(sdf, "model", name=model_name)
    ET.SubElement(model, "static").text = "false"

    for pid, p in parts.items():
        lx, ly, lz = p["dims_m"]
        mass = p["mass_kg"]
        px, py, pz = p["pos_m"]
        link = ET.SubElement(model, "link", name=pid)
        ET.SubElement(link, "pose").text = f"{px:.5f} {py:.5f} {pz:.5f} 0 0 0"

        inertial = ET.SubElement(link, "inertial")
        ET.SubElement(inertial, "mass").text = f"{mass:.5f}"
        inertia = ET.SubElement(inertial, "inertia")
        if p["role"] == "wheel":
            ixx, iyy, izz = _cyl_inertia(mass, lx * 0.5, ly)
        else:
            ixx, iyy, izz = _box_inertia(mass, lx, ly, lz)
        ET.SubElement(inertia, "ixx").text = f"{ixx:.7f}"
        ET.SubElement(inertia, "iyy").text = f"{iyy:.7f}"
        ET.SubElement(inertia, "izz").text = f"{izz:.7f}"

        for tag in ("collision", "visual"):
            node = ET.SubElement(link, tag, name=f"{pid}_{tag}")
            if p["role"] == "wheel":
                ET.SubElement(node, "pose").text = "0 0 0 1.5708 0 0"
                geom = ET.SubElement(node, "geometry")
                cyl = ET.SubElement(geom, "cylinder")
                ET.SubElement(cyl, "radius").text = f"{lx * 0.5:.5f}"
                ET.SubElement(cyl, "length").text = f"{ly:.5f}"
            else:
                geom = ET.SubElement(node, "geometry")
                box = ET.SubElement(geom, "box")
                ET.SubElement(box, "size").text = _fmt([lx, ly, lz])
            if tag == "visual":
                mat = ET.SubElement(node, "material")
                rgba = _hex_to_rgba_str(p["color"])
                ET.SubElement(mat, "ambient").text = rgba
                ET.SubElement(mat, "diffuse").text = rgba

        if pid == root_id:
            sensor = ET.SubElement(link, "sensor", name="imu_sensor", type="imu")
            ET.SubElement(sensor, "always_on").text = "1"
            ET.SubElement(sensor, "update_rate").text = "100"
            ET.SubElement(sensor, "topic").text = "/imu"

    for m in mates:
        jname = _safe_name(m.get("id") or f"j_{m['child']}", f"j_{m['child']}")
        jtype_raw = str(m.get("joint_type") or "fixed").lower()
        sdf_type = "revolute" if jtype_raw in ("revolute", "continuous") else ("prismatic" if jtype_raw == "prismatic" else "fixed")
        joint = ET.SubElement(model, "joint", name=jname, type=sdf_type)
        ET.SubElement(joint, "parent").text = m["parent"]
        ET.SubElement(joint, "child").text = m["child"]
        if sdf_type != "fixed":
            axis_el = ET.SubElement(joint, "axis")
            axis = [float(v) for v in (m.get("axis") or [0.0, 1.0, 0.0])]
            ET.SubElement(axis_el, "xyz").text = _fmt(axis)
            lim = ET.SubElement(axis_el, "limit")
            if jtype_raw == "continuous":
                ET.SubElement(lim, "lower").text = "-1e16"
                ET.SubElement(lim, "upper").text = "1e16"
            elif sdf_type == "revolute":
                ET.SubElement(lim, "lower").text = f"{math.radians(float(m.get('limit_min_deg', -60.0))):.4f}"
                ET.SubElement(lim, "upper").text = f"{math.radians(float(m.get('limit_max_deg', 60.0))):.4f}"

    ET.indent(sdf, space="  ")
    return '<?xml version="1.0"?>\n' + ET.tostring(sdf, encoding="unicode")


def export_gazebo_world_sdf(
    name: str,
    width_m: float,
    height_m: float,
    obstacles: list[dict[str, Any]],
    wall_height_m: float = 1.6,
) -> str:
    """Export a real Gazebo SDF 1.9 <world> file with all 2D SLAM obstacles extruded in 3D."""
    wname = _safe_name(name, "robocad_world")
    sdf = ET.Element("sdf", version="1.9")
    world = ET.SubElement(sdf, "world", name=wname)

    ET.SubElement(world, "gravity").text = "0 0 -9.81"
    physics = ET.SubElement(world, "physics", name="default_physics", type="ode")
    ET.SubElement(physics, "max_step_size").text = "0.002"
    ET.SubElement(physics, "real_time_factor").text = "1.0"

    light = ET.SubElement(world, "light", type="directional", name="sun")
    ET.SubElement(light, "cast_shadows").text = "true"
    ET.SubElement(light, "pose").text = f"{width_m * 0.5:.2f} {height_m * 0.5:.2f} 10 0 0 0"
    ET.SubElement(light, "diffuse").text = "0.9 0.9 0.9 1"
    ET.SubElement(light, "specular").text = "0.2 0.2 0.2 1"
    ET.SubElement(light, "direction").text = "-0.4 0.2 -0.9"

    # Ground plane
    gp = ET.SubElement(world, "model", name="ground_plane")
    ET.SubElement(gp, "static").text = "true"
    glink = ET.SubElement(gp, "link", name="link")
    for tag in ("collision", "visual"):
        node = ET.SubElement(glink, tag, name=tag)
        plane = ET.SubElement(ET.SubElement(node, "geometry"), "plane")
        ET.SubElement(plane, "normal").text = "0 0 1"
        ET.SubElement(plane, "size").text = f"{max(10.0, width_m * 2.0):.1f} {max(10.0, height_m * 2.0):.1f}"
        if tag == "visual":
            mat = ET.SubElement(node, "material")
            ET.SubElement(mat, "ambient").text = "0.25 0.28 0.34 1"
            ET.SubElement(mat, "diffuse").text = "0.25 0.28 0.34 1"

    # Extrude every wall/obstacle box into a real 3D static Gazebo model
    hz = max(0.3, float(wall_height_m))
    for i, o in enumerate(obstacles):
        ox = float(o.get("x", 0.0))
        oy = float(o.get("y", 0.0))
        ow = max(0.05, float(o.get("w", 0.2)))
        oh = max(0.05, float(o.get("h", 0.2)))
        cx = ox + ow * 0.5
        cy = oy + oh * 0.5
        cz = hz * 0.5
        m_id = _safe_name(str(o.get("id") or f"obs_{i}"), f"obs_{i}")
        m_el = ET.SubElement(world, "model", name=m_id)
        ET.SubElement(m_el, "static").text = "true"
        ET.SubElement(m_el, "pose").text = f"{cx:.4f} {cy:.4f} {cz:.4f} 0 0 0"
        l_el = ET.SubElement(m_el, "link", name="link")
        for tag in ("collision", "visual"):
            node = ET.SubElement(l_el, tag, name=tag)
            box = ET.SubElement(ET.SubElement(node, "geometry"), "box")
            ET.SubElement(box, "size").text = f"{ow:.4f} {oh:.4f} {hz:.4f}"
            if tag == "visual":
                mat = ET.SubElement(node, "material")
                ET.SubElement(mat, "ambient").text = "0.45 0.52 0.62 1"
                ET.SubElement(mat, "diffuse").text = "0.45 0.52 0.62 1"

    ET.indent(sdf, space="  ")
    return '<?xml version="1.0"?>\n' + ET.tostring(sdf, encoding="unicode")
