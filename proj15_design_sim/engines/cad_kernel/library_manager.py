"""Editable Mechanical Fastener, Accessory & Material Library Manager.

Persists user edits, newly created items, and deletions directly to:
  - `library/fasteners/fastener_catalog.json`
  - `library/materials/3d_print_profiles.json`
Also builds real OpenCascade B-Rep 3D solids for any library accessory item.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import build123d as bd


def load_fastener_catalog(catalog_path: Path) -> list[dict[str, Any]]:
    if not catalog_path.exists():
        return []
    return json.loads(catalog_path.read_text(encoding="utf-8"))


def save_fastener_catalog(catalog_path: Path, items: list[dict[str, Any]]) -> None:
    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")


def upsert_fastener_item(catalog_path: Path, item: dict[str, Any]) -> dict[str, Any]:
    items = load_fastener_catalog(catalog_path)
    item_id = str(item.get("id", "")).strip()
    if not item_id:
        raise ValueError("Mã phụ kiện (id) không được để trống")

    normalized = {
        "id": item_id,
        "name": str(item.get("name", item_id)),
        "category": str(item.get("category", "bolt")),
        "shape": str(item.get("shape", "shcs_bolt")),
        "standard": str(item.get("standard", "Custom")),
        "thread_size": str(item.get("thread_size", "M3")),
        "nominal_d_mm": float(item.get("nominal_d_mm", 3.0)),
        "length_mm": float(item.get("length_mm", 10.0)),
        "head_d_mm": float(item.get("head_d_mm", 5.5)),
        "head_h_mm": float(item.get("head_h_mm", 3.0)),
        "hole_clearance_mm": float(item.get("hole_clearance_mm", 3.4)),
        "hole_tap_mm": float(item.get("hole_tap_mm", 2.5)) if item.get("hole_tap_mm") is not None else None,
        "hole_counterbore_d_mm": float(item.get("hole_counterbore_d_mm", 6.2))
        if item.get("hole_counterbore_d_mm") is not None
        else None,
        "hole_counterbore_depth_mm": float(item.get("hole_counterbore_depth_mm", 3.3))
        if item.get("hole_counterbore_depth_mm") is not None
        else None,
        "mass_g": float(item.get("mass_g", 1.0)),
        "unit_price_usd": float(item.get("unit_price_usd", 0.05)),
        "color": str(item.get("color", "#94a3b8")),
        "notes": str(item.get("notes", "")),
    }

    idx = next((i for i, existing in enumerate(items) if existing.get("id") == item_id), None)
    if idx is not None:
        items[idx] = normalized
    else:
        items.append(normalized)
    save_fastener_catalog(catalog_path, items)
    return normalized


def delete_fastener_item(catalog_path: Path, item_id: str) -> bool:
    items = load_fastener_catalog(catalog_path)
    filtered = [it for it in items if it.get("id") != item_id]
    if len(filtered) == len(items):
        return False
    save_fastener_catalog(catalog_path, filtered)
    return True


def upsert_material_profile(
    materials_path: Path, material_id: str, profile: dict[str, Any]
) -> dict[str, Any]:
    materials = json.loads(materials_path.read_text(encoding="utf-8"))
    mid = material_id.strip()
    if not mid:
        raise ValueError("Mã vật liệu không được để trống")

    normalized = {
        "category": str(profile.get("category", "3d_print_plastic")),
        "processes": list(profile.get("processes", ["3d_print_fdm"])),
        "density_g_cm3": float(profile.get("density_g_cm3", 1.24)),
        "E_xy_mpa": float(profile.get("E_xy_mpa", 3000.0)),
        "E_z_mpa": float(profile.get("E_z_mpa", 1800.0)),
        "yield_xy_mpa": float(profile.get("yield_xy_mpa", 45.0)),
        "yield_z_mpa": float(profile.get("yield_z_mpa", 22.0)),
        "fatigue_limit_mpa": float(profile.get("fatigue_limit_mpa", 14.0)),
        "tg_celsius": float(profile.get("tg_celsius", 60.0)),
        "thermal_conductivity_w_mk": float(profile.get("thermal_conductivity_w_mk", 0.15)),
        "friction_sliding": float(profile.get("friction_sliding", 0.35)),
        "tolerance_hole_mm": float(profile.get("tolerance_hole_mm", 0.2)),
        "kerf_mm": float(profile.get("kerf_mm", 0.0)),
        "calibration_mass_factor": float(profile.get("calibration_mass_factor", 1.0)),
        "cost_per_kg_usd": float(profile.get("cost_per_kg_usd", 20.0)),
    }
    materials[mid] = normalized
    materials_path.write_text(json.dumps(materials, indent=2, ensure_ascii=False), encoding="utf-8")
    return normalized


def delete_material_profile(materials_path: Path, material_id: str) -> bool:
    materials = json.loads(materials_path.read_text(encoding="utf-8"))
    if material_id not in materials or len(materials) <= 1:
        return False
    del materials[material_id]
    materials_path.write_text(json.dumps(materials, indent=2, ensure_ascii=False), encoding="utf-8")
    return True


def build_library_accessory_shape(item: dict[str, Any]) -> bd.Part:
    """Build a real 3D OpenCascade B-Rep model for any item in the editable library."""
    shape_type = str(item.get("shape", "shcs_bolt")).lower()
    nom_d = max(1.0, float(item.get("nominal_d_mm", 3.0)))
    head_d = max(nom_d, float(item.get("head_d_mm", 5.5)))
    head_h = max(0.4, float(item.get("head_h_mm", 3.0)))
    length = max(1.0, float(item.get("length_mm", 10.0)))

    with bd.BuildPart() as builder:
        if shape_type == "hex_nut":
            with bd.BuildSketch():
                bd.RegularPolygon(radius=head_d / 2.0, side_count=6)
            bd.extrude(amount=head_h / 2.0, both=True)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "flat_washer":
            bd.Cylinder(radius=head_d / 2.0, height=max(0.5, head_h))
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "t_nut":
            bd.Box(length, head_d, head_h * 0.55)
            with bd.Locations((0, 0, head_h * 0.45)):
                bd.Box(length, head_d * 0.58, head_h * 0.55)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "heat_set_insert":
            bd.Cylinder(radius=head_d / 2.0, height=length)
            with bd.Locations((0, 0, 0)):
                bd.Cylinder(radius=head_d / 2.0 + 0.15, height=length * 0.22, mode=bd.Mode.SUBTRACT)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "hex_standoff":
            with bd.BuildSketch():
                bd.RegularPolygon(radius=head_d / 2.0, side_count=6)
            bd.extrude(amount=length / 2.0, both=True)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "bearing":
            bd.Cylinder(radius=head_d / 2.0, height=length)
            # Inner race recess grooves on both sides
            ring_r_out = head_d * 0.41
            ring_r_in = nom_d * 0.65
            if ring_r_out > ring_r_in + 0.6:
                for sign in (-1.0, 1.0):
                    with bd.Locations((0, 0, sign * (length / 2.0 - 0.35))):
                        bd.Cylinder(radius=ring_r_out, height=0.8, mode=bd.Mode.SUBTRACT)
                        bd.Cylinder(radius=ring_r_in, height=0.8)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "coupler":
            bd.Cylinder(radius=head_d / 2.0, height=length)
            bd.Hole(radius=nom_d / 2.0)
            # Relief slots for flexible coupler look
            for zoff in (-3.0, 0.0, 3.0):
                with bd.Locations((head_d * 0.22, 0, zoff)):
                    bd.Box(head_d * 0.6, head_d * 1.1, 1.0, mode=bd.Mode.SUBTRACT)
        elif shape_type == "pulley":
            # Flanged GT2 timing pulley
            bd.Cylinder(radius=head_d / 2.0, height=length)
            with bd.Locations((0, 0, 0)):
                bd.Cylinder(radius=head_d / 2.0 + 1.0, height=length * 0.45, mode=bd.Mode.SUBTRACT)
            with bd.Locations((0, 0, 0)):
                bd.Cylinder(radius=max(nom_d / 2.0 + 1.5, head_d * 0.38), height=length * 0.48)
            bd.Hole(radius=nom_d / 2.0)
        elif shape_type == "fhcs_bolt":
            # 90-deg flat countersunk head
            with bd.Locations((0, 0, -head_h / 2.0)):
                bd.Cone(bottom_radius=nom_d / 2.0, top_radius=head_d / 2.0, height=head_h)
            with bd.Locations((0, 0, -head_h - (length - head_h) / 2.0)):
                bd.Cylinder(radius=nom_d / 2.0, height=max(1.0, length - head_h))
        elif shape_type == "bhcs_bolt":
            # Low-profile button head
            with bd.Locations((0, 0, head_h / 2.0)):
                bd.Cylinder(radius=head_d / 2.0, height=head_h)
            with bd.Locations((0, 0, -length / 2.0)):
                bd.Cylinder(radius=nom_d / 2.0, height=length)
        else:
            # ISO 4762 SHCS Bolt
            with bd.Locations((0, 0, head_h / 2.0)):
                bd.Cylinder(radius=head_d / 2.0, height=head_h)
            socket_r = (nom_d * 0.82) / math.sqrt(3.0)
            with bd.BuildSketch(bd.Plane.XY.offset(head_h)):
                bd.RegularPolygon(radius=socket_r, side_count=6)
            bd.extrude(amount=-head_h * 0.55, mode=bd.Mode.SUBTRACT)
            with bd.Locations((0, 0, -length / 2.0)):
                bd.Cylinder(radius=nom_d / 2.0, height=length)

    return builder.part
