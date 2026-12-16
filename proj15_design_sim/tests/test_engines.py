"""End-to-end verification tests covering all 5 RoboCAD Studio phases."""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from engines.server import MATERIALS_FILE, app

client = TestClient(app)


def test_phase1_health_and_all_parametric_wizards() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ready"

    wizards = [
        ("plate", {"length": 110, "width": 65, "thickness": 4, "hole_diameter": 3.2}),
        ("spur_gear", {"module": 2.0, "teeth": 18, "thickness": 8, "bore_diameter": 5.0}),
        ("extrusion", {"profile_size": 20, "length": 120}),
        ("servo_mount", {"servo_model": "STS3215", "wall_thickness": 3.5}),
        ("enclosure", {"length": 75, "width": 48, "height": 24, "wall_thickness": 2.4}),
    ]

    for wtype, params in wizards:
        r1 = client.post(
            "/api/cad/wizard",
            json={"wizard_type": wtype, "params": params, "material_id": "PLA_Standard", "infill": 0.4},
        )
        assert r1.status_code == 200, f"{wtype} failed: {r1.text}"
        d1 = r1.json()
        assert len(d1["vertices"]) > 0
        assert len(d1["indices"]) > 0
        assert len(d1["face_ranges"]) > 0
        assert d1["physics"]["mass_kg"] > 0

        # Second identical call must hit Content-Addressable Cache
        r2 = client.post(
            "/api/cad/wizard",
            json={"wizard_type": wtype, "params": params, "material_id": "PLA_Standard", "infill": 0.4},
        )
        assert r2.status_code == 200
        assert r2.json()["cache"]["hit"] is True

    # Binary IPC mesh buffer check
    bin_res = client.post(
        "/api/cad/wizard/binary",
        json={"wizard_type": "plate", "params": {"length": 100, "width": 60, "thickness": 4}},
    )
    assert bin_res.status_code == 200
    assert bin_res.content[:4] == b"RCAD"


def test_phase1_cad_file_exports_stl_step_3mf() -> None:
    for fmt in ("stl", "step", "3mf"):
        res = client.post(
            "/api/cad/export",
            json={
                "wizard_type": "plate",
                "params": {"length": 80, "width": 50, "thickness": 4},
                "material_id": "PLA_Standard",
                "format": fmt,
                "orientation": "XY",
                "filename": "test_plate",
            },
        )
        assert res.status_code == 200, f"Export {fmt} failed: {res.text}"
        data = res.json()
        assert data["size_bytes"] > 100
        assert Path(data["path"]).exists()


def test_phase2_hardware_registry_templates_and_pcb_standoffs() -> None:
    reg_res = client.get("/api/registry/parts")
    assert reg_res.status_code == 200
    parts = reg_res.json()["parts"]
    part_ids = {p["id"] for p in parts}
    assert {"esp32_devkit_v1", "feetech_sts3215", "jga25_370_motor", "battery_2s_18650"}.issubset(part_ids)

    # Preview hardware mesh & generate STEP
    mesh_res = client.get("/api/registry/parts/esp32_devkit_v1/mesh")
    assert mesh_res.status_code == 200
    assert len(mesh_res.json()["vertices"]) > 0

    # Analyze all 4 robot templates
    tpl_res = client.get("/api/templates")
    assert tpl_res.status_code == 200
    tpl_ids = {t["id"] for t in tpl_res.json()["templates"]}
    assert {"4_wheel_rover", "2_wheel_balancer", "quadruped_4leg", "biped_microduck"}.issubset(tpl_ids)

    for tid in tpl_ids:
        ares = client.get(f"/api/templates/{tid}/analyze")
        assert ares.status_code == 200
        ad = ares.json()
        assert ad["total_mass_g"] > 100
        assert len(ad["total_com_mm"]) == 3
        assert len(ad["support_polygon_mm"]) >= 2

    # Auto PCB standoffs
    so_res = client.post("/api/assembly/pcb-standoffs", json={"part_id": "esp32_devkit_v1"})
    assert so_res.status_code == 200
    assert so_res.json()["count"] == 4


def test_phase3_mujoco_simulation_controllers_and_calibration() -> None:
    # Run real MuJoCo simulation on 4-wheel rover and quadruped
    for tid, ctrl in [
        ("4_wheel_rover", "diff_drive"),
        ("4_wheel_rover", "mecanum"),
        ("quadruped_4leg", "ik_quadruped"),
        ("biped_microduck", "onnx_runner"),
    ]:
        res = client.post(
            "/api/sim/run",
            json={
                "template_id": tid,
                "controller": ctrl,
                "duration_s": 0.6,
                "drop_height_m": 0.1,
            },
        )
        assert res.status_code == 200, f"Sim {tid}/{ctrl} failed: {res.text}"
        data = res.json()
        assert data["solver_backend"] == "mujoco"
        assert data["battery"]["min_voltage_v"] > 0
        assert len(data["actuators"]) >= 2
        assert len(data["time_series"]) > 5
        assert "<mujoco" in data["mjcf_xml"]

    # Real-to-Sim Calibration (restore original file afterwards so repo stays clean)
    backup = MATERIALS_FILE.read_text(encoding="utf-8")
    try:
        cal_res = client.post(
            "/api/calibration/material",
            json={
                "material_id": "PLA_Standard",
                "simulated_mass_g": 20.0,
                "measured_mass_g": 21.6,
                "measured_slip_angle_deg": 20.0,
            },
        )
        assert cal_res.status_code == 200
        upd = cal_res.json()["updated"]
        assert abs(upd["calibration_mass_factor"] - 1.08) < 0.01
        assert abs(upd["friction_sliding"] - 0.364) < 0.01
    finally:
        MATERIALS_FILE.write_text(backup, encoding="utf-8")


def test_phase4_fea_orientation_fatigue_and_thermal() -> None:
    res = client.post(
        "/api/fea/analyze",
        json={
            "wizard_type": "plate",
            "params": {"length": 100, "width": 60, "thickness": 4, "hole_diameter": 3.2},
            "material_id": "PLA_Standard",
            "joint_force_n": 30.0,
            "shock_force_n": 15.0,
            "heat_load_w": 4.0,
            "print_orientation": "XY",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["structural"]["peak_von_mises_mpa"] > 0
    assert data["structural"]["safety_factor"] > 0
    assert data["orientation_advisor"]["recommended"] == "XY"
    assert len(data["orientation_advisor"]["evaluations"]) == 3
    assert data["thermal"]["max_temp_c"] > 25.0
    assert len(data["heatmaps"]["stress_mpa"]) > 0
    assert "*HEAT TRANSFER" in data["calculix_deck_preview"]


def test_phase5_slicer_ab_snapshots_and_html_report() -> None:
    sl_res = client.post(
        "/api/slicer/estimate",
        json={"wizard_type": "plate", "params": {"length": 100, "width": 60, "thickness": 4}, "material_id": "PLA_Standard"},
    )
    assert sl_res.status_code == 200
    assert sl_res.json()["filament_mass_g"] > 5.0
    assert sl_res.json()["estimated_print_time_min"] > 1.0

    s1 = client.post(
        "/api/snapshots",
        json={"label": "Test PLA", "material_id": "PLA_Standard", "mass_g": 22.0, "safety_factor": 2.4, "print_time_min": 35.0},
    ).json()
    s2 = client.post(
        "/api/snapshots",
        json={"label": "Test PA-CF", "material_id": "PA_CF_Carbon", "mass_g": 23.4, "safety_factor": 4.8, "print_time_min": 38.0},
    ).json()

    cmp_res = client.post("/api/snapshots/compare", json={"id_a": s1["id"], "id_b": s2["id"]})
    assert cmp_res.status_code == 200
    assert len(cmp_res.json()["comparison"]) >= 4

    rep_res = client.post(
        "/api/report/html",
        json={"title": "Automated Test Report", "slicer": sl_res.json()},
    )
    assert rep_res.status_code == 200
    assert "<!DOCTYPE html>" in rep_res.json()["html"]
    assert Path(rep_res.json()["path"]).exists()
