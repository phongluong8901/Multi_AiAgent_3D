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


def test_tab1_v3_iso_fasteners_dfm_and_2d_dxf_cutting() -> None:
    import ezdxf

    # 1. Standards catalog endpoint
    std_res = client.get("/api/cad/standards")
    assert std_res.status_code == 200
    std = std_res.json()
    assert "M3" in std["iso_metric_fasteners"]
    assert "laser_cut" in std["manufacturing_processes"]

    # 2. Plate with ISO M3 Heat-Set Insert + Weight Reduction + 3D Fasteners + 2D Drawing
    p_res = client.post(
        "/api/cad/wizard",
        json={
            "wizard_type": "plate",
            "params": {
                "length": 110,
                "width": 65,
                "thickness": 6.0,
                "hole_pattern": "grid_6",
                "weight_reduction": True,
                "edge_margin_mm": 9.0,
            },
            "material_id": "PLA_Standard",
            "process": "3d_print_fdm",
            "use_iso_holes": True,
            "thread_size": "M3",
            "hole_fit": "heat_set_insert",
            "apply_tolerance": True,
        },
    )
    assert p_res.status_code == 200, p_res.text
    pd = p_res.json()
    assert pd["hole_spec"]["thread_size"] == "M3"
    assert pd["hole_spec"]["hole_fit"] == "heat_set_insert"
    assert abs(pd["hole_spec"]["final_hole_d_mm"] - 4.2) < 0.05  # 4.0mm + 0.2mm PLA tolerance
    assert len(pd["fasteners"]["placements"]) == 12  # 6 bolts + 6 brass inserts
    assert pd["fasteners"]["total_fastener_mass_g"] > 4.0
    assert pd["dfm_report"]["overall"] == "PASS"
    assert len(pd["drawing_2d"]["holes"]) == 6
    assert len(pd["drawing_2d"]["inner_loops"]) >= 1  # weight reduction cutout

    # 3. L-Bracket + Standalone ISO Fastener 3D Preview
    lb_res = client.post(
        "/api/cad/wizard",
        json={
            "wizard_type": "l_bracket",
            "params": {"base_length": 70, "upright_height": 50, "width": 36, "thickness": 4.0, "gusset": True},
            "material_id": "Aluminum_6061_T6",
            "process": "cnc_3axis",
            "thread_size": "M4",
            "hole_fit": "clearance_normal",
        },
    )
    assert lb_res.status_code == 200, lb_res.text
    assert len(lb_res.json()["vertices"]) > 0

    for ftype in ("shcs_bolt", "hex_nut", "flat_washer", "heat_set_insert", "hex_standoff"):
        fp_res = client.post(
            "/api/cad/wizard",
            json={
                "wizard_type": "fastener_preview",
                "params": {"fastener_type": ftype, "thread_size": "M3", "fastener_length": 12.0},
                "material_id": "Stainless_Steel_304",
                "process": "cnc_3axis",
            },
        )
        assert fp_res.status_code == 200, f"{ftype} failed: {fp_res.text}"
        assert len(fp_res.json()["vertices"]) > 0

    # 4. Laser-Cut 2D DXF Export verified via ezdxf
    dxf_res = client.post(
        "/api/cad/export",
        json={
            "wizard_type": "plate",
            "params": {"length": 100, "width": 60, "thickness": 3.0, "weight_reduction": True},
            "material_id": "Acrylic_PMMA_Laser",
            "process": "laser_cut",
            "format": "dxf",
            "thread_size": "M3",
            "hole_fit": "clearance_normal",
            "kerf_mm": 0.15,
            "filename": "test_laser_plate",
        },
    )
    assert dxf_res.status_code == 200, dxf_res.text
    dxf_path = Path(dxf_res.json()["path"])
    assert dxf_path.exists()
    doc = ezdxf.readfile(str(dxf_path))
    msp = doc.modelspace()
    circles = list(msp.query("CIRCLE"))
    polylines = list(msp.query("LWPOLYLINE"))
    assert len(circles) == 4
    assert len(polylines) >= 2  # outer contour + inner weight-reduction cutout


def test_tab1_freeform_cad_sketch_and_feature_tree() -> None:
    import ezdxf

    # Build a multi-feature custom rover chassis from 2D sketches (Rect + Slot + Polygon + ISO Holes)
    payload = {
        "sketches": [
            {
                "id": "sk_base",
                "name": "Base Chassis",
                "entities": [
                    {"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 140, "height": 90, "corner_radius": 8},
                    {"id": "s1", "type": "slot", "op": "cut", "x": 0, "y": 0, "length": 40, "height": 12, "rotation_deg": 0},
                    {"id": "h1", "type": "iso_hole", "op": "cut", "x": 55, "y": 32, "thread_size": "M3", "hole_fit": "clearance_normal"},
                    {"id": "h2", "type": "iso_hole", "op": "cut", "x": -55, "y": 32, "thread_size": "M3", "hole_fit": "clearance_normal"},
                    {"id": "h3", "type": "iso_hole", "op": "cut", "x": 55, "y": -32, "thread_size": "M3", "hole_fit": "clearance_normal"},
                    {"id": "h4", "type": "iso_hole", "op": "cut", "x": -55, "y": -32, "thread_size": "M3", "hole_fit": "clearance_normal"},
                ],
            },
            {
                "id": "sk_boss",
                "name": "Sensor Pedestal",
                "entities": [
                    {"id": "c1", "type": "circle", "op": "add", "x": 35, "y": 0, "radius": 14},
                    {"id": "hc1", "type": "iso_hole", "op": "cut", "x": 35, "y": 0, "thread_size": "M3", "hole_fit": "heat_set_insert"},
                ],
            },
            {
                "id": "sk_cut",
                "name": "Polygon Pocket",
                "entities": [
                    {"id": "p1", "type": "polygon", "op": "cut", "points": [[-45, -12], [-25, -12], [-25, 12], [-45, 12]]},
                ],
            },
        ],
        "features": [
            {"id": "f1", "type": "extrude_boss", "sketch_id": "sk_base", "height_mm": 5.0, "symmetric": True, "apply_sketch_cuts": True},
            {"id": "f2", "type": "extrude_boss", "sketch_id": "sk_boss", "height_mm": 8.0, "z_offset_mm": 2.5, "symmetric": False, "apply_sketch_cuts": True},
            {"id": "f3", "type": "extrude_cut", "sketch_id": "sk_cut", "through_all": True},
            {
                "id": "f4",
                "type": "hole_wizard",
                "thread_size": "M4",
                "hole_fit": "countersink",
                "through_all": True,
                "points": [[-50, 0], [10, 28]],
            },
        ],
        "material_id": "PA_CF_Carbon",
        "process": "3d_print_fdm",
    }

    res = client.post("/api/cad/build-model", json=payload)
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data["vertices"]) > 0
    assert data["physics"]["mass_kg"] > 0.02
    assert all(entry["status"] == "OK" for entry in data["feature_log"])
    assert len(data["fasteners"]["placements"]) >= 14  # 4 M3 + 1 M3 insert + 2 M4 countersink (with bolts & nuts)
    assert data["fasteners"]["total_fastener_mass_g"] > 6.0

    # Test Shell + Chamfer custom enclosure
    shell_res = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {"id": "sk_box", "name": "Box", "entities": [{"id": "b1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 50, "corner_radius": 5}]}
            ],
            "features": [
                {"id": "f_ext", "type": "extrude_boss", "sketch_id": "sk_box", "height_mm": 22.0},
                {"id": "f_sh", "type": "shell", "wall_thickness_mm": 2.4},
            ],
            "material_id": "PETG_Tough",
        },
    )
    assert shell_res.status_code == 200, shell_res.text
    assert all(entry["status"] == "OK" for entry in shell_res.json()["feature_log"])

    # Export custom model to DXF and STEP
    for fmt in ("dxf", "step"):
        ex_res = client.post("/api/cad/export-model", json={**payload, "format": fmt, "filename": "test_custom_chassis"})
        assert ex_res.status_code == 200, ex_res.text
        out_p = Path(ex_res.json()["path"])
        assert out_p.exists()
        assert ex_res.json()["size_bytes"] > 200
        if fmt == "dxf":
            doc = ezdxf.readfile(str(out_p))
            assert len(list(doc.modelspace().query("LWPOLYLINE"))) >= 1


def test_solidworks_multiplane_revolve_regular_polygon_and_side_holes() -> None:
    # 1. Multi-plane L-bracket (XY base + YZ upright wall + regular_polygon hex pocket + right-face M4 side holes)
    mp_res = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {
                    "id": "sk_floor",
                    "name": "Base XY",
                    "entities": [
                        {"id": "b1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 70, "height": 40, "corner_radius": 4},
                        {"id": "hex1", "type": "regular_polygon", "op": "cut", "x": 15, "y": 0, "radius": 8, "sides": 6},
                    ],
                },
                {
                    "id": "sk_wall",
                    "name": "Wall YZ",
                    "entities": [
                        {"id": "w1", "type": "rect", "op": "add", "x": 0, "y": 24, "width": 40, "height": 48, "corner_radius": 3},
                    ],
                },
            ],
            "features": [
                {"id": "f1", "type": "extrude_boss", "sketch_id": "sk_floor", "plane": "XY", "height_mm": 5.0},
                {"id": "f2", "type": "extrude_boss", "sketch_id": "sk_wall", "plane": "YZ", "height_mm": 5.0, "z_offset_mm": -35.0},
                {"id": "f3", "type": "hole_wizard", "thread_size": "M4", "hole_fit": "clearance_normal", "face": "right", "through_all": True, "points": [[-10, 30], [10, 30]]},
            ],
            "material_id": "Aluminum_6061_T6",
            "process": "cnc_3axis",
        },
    )
    assert mp_res.status_code == 200, mp_res.text
    mp_data = mp_res.json()
    assert all(entry["status"] == "OK" for entry in mp_data["feature_log"]), mp_data["feature_log"]
    assert mp_data["physics"]["dimensions_mm"][2] > 40.0  # upright Z height verified

    # 2. Revolve Boss (360-deg pulley around Z axis)
    rev_res = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {
                    "id": "sk_pulley",
                    "name": "Pulley Profile",
                    "entities": [
                        {
                            "id": "p1",
                            "type": "polygon",
                            "op": "add",
                            "points": [[6, 0], [28, 0], [28, 3], [22, 3], [22, 13], [28, 13], [28, 16], [6, 16]],
                        }
                    ],
                }
            ],
            "features": [
                {"id": "f_rev", "type": "revolve_boss", "sketch_id": "sk_pulley", "angle_deg": 360, "revolve_axis": "Z"}
            ],
            "material_id": "PETG_Tough",
        },
    )
    assert rev_res.status_code == 200, rev_res.text
    rev_data = rev_res.json()
    assert all(entry["status"] == "OK" for entry in rev_data["feature_log"]), rev_data["feature_log"]
    dims = rev_data["physics"]["dimensions_mm"]
    assert abs(dims[0] - 56.0) < 0.5 and abs(dims[1] - 56.0) < 0.5 and abs(dims[2] - 16.0) < 0.5


def test_editable_library_crud_and_empty_model() -> None:
    # 1. Empty model returns clean empty response (no fake 40x40x4 fallback box)
    empty_res = client.post(
        "/api/cad/build-model",
        json={"sketches": [{"id": "sk_1", "name": "Blank", "entities": []}], "features": []},
    )
    assert empty_res.status_code == 200
    assert empty_res.json()["empty"] is True
    assert empty_res.json()["vertices"] == []
    assert empty_res.json()["physics"] is None

    # 2. Fastener & Mechanical Accessory Library listing + 3D mesh previews
    list_res = client.get("/api/library/fasteners")
    assert list_res.status_code == 200
    items = list_res.json()["items"]
    assert len(items) >= 20

    for acc_id in ("bearing_608zz", "pulley_gt2_20t", "tnut_2020_m4", "coupler_5x8", "fhcs_m3x10"):
        mres = client.get(f"/api/library/fasteners/{acc_id}/mesh")
        assert mres.status_code == 200, f"Mesh failed for {acc_id}: {mres.text}"
        assert len(mres.json()["vertices"]) > 0

    # 3. Create, Edit, and Delete a custom accessory in the library
    custom_id = "test_custom_bolt_m3x25"
    try:
        cr = client.post(
            "/api/library/fasteners",
            json={
                "id": custom_id,
                "name": "Custom M3x25 Test Bolt",
                "category": "custom",
                "shape": "shcs_bolt",
                "thread_size": "M3",
                "nominal_d_mm": 3.0,
                "length_mm": 25.0,
                "head_d_mm": 5.5,
                "head_h_mm": 3.0,
                "hole_clearance_mm": 3.4,
                "mass_g": 1.65,
                "unit_price_usd": 0.08,
            },
        )
        assert cr.status_code == 200
        assert cr.json()["item"]["length_mm"] == 25.0

        # Verify persisted & mesh builds
        m_custom = client.get(f"/api/library/fasteners/{custom_id}/mesh")
        assert m_custom.status_code == 200
        assert len(m_custom.json()["vertices"]) > 0
    finally:
        dr = client.delete(f"/api/library/fasteners/{custom_id}")
        assert dr.status_code == 200

    # 4. Create & Delete custom material in the material library
    custom_mat = "Test_PC_Blend"
    try:
        mr = client.post(
            f"/api/library/materials/{custom_mat}",
            json={"category": "3d_print_plastic", "density_g_cm3": 1.2, "yield_xy_mpa": 62, "yield_z_mpa": 30, "tg_celsius": 115},
        )
        assert mr.status_code == 200
        all_mats = client.get("/api/materials").json()
        assert custom_mat in all_mats
        assert all_mats[custom_mat]["tg_celsius"] == 115.0
    finally:
        mdr = client.delete(f"/api/library/materials/{custom_mat}")
        assert mdr.status_code == 200


def test_hardware_boards_motors_library_and_crud() -> None:
    res = client.get("/api/registry/parts")
    assert res.status_code == 200
    parts = {p["id"]: p for p in res.json()["parts"]}
    for required_id in (
        "esp32_devkit_v1",
        "esp32_s3_devkit",
        "luckfox_pico_max",
        "orange_pi_zero3",
        "rpi_zero_2w",
        "lm2596_buck",
        "nema17_stepper",
        "n20_micro_motor",
        "jga25_370_motor",
    ):
        assert required_id in parts, f"Missing hardware part: {required_id}"

    # Verify B-Rep mesh generation for new boards and square NEMA17 stepper
    for mesh_id in ("luckfox_pico_max", "orange_pi_zero3", "nema17_stepper"):
        mres = client.get(f"/api/registry/parts/{mesh_id}/mesh")
        assert mres.status_code == 200, f"Mesh failed for {mesh_id}: {mres.text}"
        assert len(mres.json()["vertices"]) > 0

    # Verify CRUD for adding/removing a custom board
    cid = "test_custom_stm32_board"
    try:
        cr = client.post(
            "/api/registry/parts",
            json={
                "id": cid,
                "name": "STM32F405 Custom Flight Board",
                "category": "board",
                "unit_price_usd": 14.5,
                "dimensions_mm": {"length": 36.0, "width": 36.0, "height": 8.0},
                "physics": {"mass_kg": 0.008, "com_mm": [0, 0, 0]},
                "electrical_thermal": {"heat_dissipation_w": 0.8},
            },
        )
        assert cr.status_code == 200
        assert cr.json()["part"]["dimensions_mm"]["length"] == 36.0
        m_custom = client.get(f"/api/registry/parts/{cid}/mesh")
        assert m_custom.status_code == 200
        assert len(m_custom.json()["vertices"]) > 0
    finally:
        dr = client.delete(f"/api/registry/parts/{cid}")
        assert dr.status_code == 200


def test_expanded_datasheet_library_and_real_step_import(tmp_path: Path) -> None:
    import base64
    import build123d as bd

    res = client.get("/api/registry/parts")
    assert res.status_code == 200
    parts = {p["id"]: p for p in res.json()["parts"]}
    assert len(parts) >= 30

    # Verify detailed B-Rep mesh generation across all new categories (boards, sensors, drivers, frames, servos)
    for pid in (
        "rpi_4b_5",
        "jetson_orin_nano",
        "arduino_uno_r3",
        "l298n_driver",
        "rplidar_a1",
        "hcsr04_ultrasonic",
        "alu_2020_150mm",
        "nema17_bracket_l",
        "sg90_micro_servo",
        "nema17_stepper",
        "n20_micro_motor",
    ):
        assert pid in parts, f"Missing library part: {pid}"
        mres = client.get(f"/api/registry/parts/{pid}/mesh")
        assert mres.status_code == 200, f"Mesh failed for {pid}: {mres.text}"
        assert len(mres.json()["vertices"]) > 0

    # Verify exact NEMA 17 square faceplate dimensions (42.3 x 42.3 x 40.0 mm)
    nema = parts["nema17_stepper"]
    assert nema["dimensions_mm"]["length"] == 42.3
    assert nema["dimensions_mm"]["width"] == 42.3
    assert nema["dimensions_mm"]["height"] == 40.0

    # Verify real .STEP external CAD file import & exact OpenCascade bbox auto-measurement
    sample_step = tmp_path / "sample_lidar_module.step"
    with bd.BuildPart() as bp:
        bd.Box(75.0, 45.0, 18.0)
    bd.export_step(bp.part, str(sample_step))
    b64 = base64.b64encode(sample_step.read_bytes()).decode("ascii")

    imp_id = "imp_sample_lidar_module"
    try:
        imp_res = client.post(
            "/api/registry/parts/import-3d",
            json={
                "filename": "sample_lidar_module.step",
                "content_base64": b64,
                "name": "Sample Imported LiDAR STEP",
                "category": "sensor",
                "mass_g": 85.0,
                "heat_w": 1.8,
                "unit_price_usd": 45.0,
            },
        )
        assert imp_res.status_code == 200, imp_res.text
        data = imp_res.json()
        assert data["manifest"]["id"] == imp_id
        assert data["manifest"]["source_type"] == "imported_cad"
        assert abs(data["manifest"]["dimensions_mm"]["length"] - 75.0) < 0.2
        assert abs(data["manifest"]["dimensions_mm"]["width"] - 45.0) < 0.2
        assert abs(data["manifest"]["dimensions_mm"]["height"] - 18.0) < 0.2
        assert len(data["vertices"]) > 0
    finally:
        client.delete(f"/api/registry/parts/{imp_id}")
        step_file = Path("library/parts/step") / f"{imp_id}.step"
        if step_file.exists():
            step_file.unlink()


def test_multi_drawing_projects_storage_crud() -> None:
    p1_id = "test_drawing_chassis_v1"
    p2_id = "test_drawing_bracket_part"
    try:
        r1 = client.post(
            "/api/projects",
            json={
                "id": p1_id,
                "name": "Khung Rover 4 Bánh v1",
                "kind": "project",
                "document": {
                    "unit": "mm",
                    "paperSheet": "A4_L",
                    "titleBlock": {"drawingCode": "RV-01", "drawingTitle": "Khung Rover"},
                    "parts": [{"id": "p1", "name": "Tấm đáy", "sketches": [], "features": []}],
                    "assemblyItems": [],
                },
            },
        )
        assert r1.status_code == 200
        assert r1.json()["id"] == p1_id

        r2 = client.post(
            "/api/projects",
            json={
                "id": p2_id,
                "name": "Gá động cơ đơn",
                "kind": "single_part",
                "document": {
                    "unit": "cm",
                    "parts": [{"id": "p2", "name": "Gá NEMA17", "sketches": [], "features": []}],
                    "assemblyItems": [],
                },
            },
        )
        assert r2.status_code == 200

        lst = client.get("/api/projects").json()["projects"]
        ids = {p["id"] for p in lst}
        assert p1_id in ids and p2_id in ids

        loaded = client.get(f"/api/projects/{p1_id}")
        assert loaded.status_code == 200
        assert loaded.json()["project_name"] == "Khung Rover 4 Bánh v1"
        assert len(loaded.json()["parts"]) == 1
    finally:
        client.delete(f"/api/projects/{p1_id}")
        client.delete(f"/api/projects/{p2_id}")


def test_official_microduck_mjcf_template_and_poses() -> None:
    """Verify official Pollen Robotics MicroDuck MJCF + real STL meshes load accurately across poses."""
    import base64

    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "mjcf_templates" in h.json()["capabilities"]

    res = client.get("/api/templates/microduck-official?pose=STAND")
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["template_id"] == "microduck_official"
    assert data["pose"] == "STAND"
    summary = data["summary"]
    assert summary["part_count"] >= 60
    assert summary["unique_mesh_count"] >= 35
    assert summary["servo_count"] == 15
    assert 750.0 <= summary["total_mass_g"] <= 900.0
    assert 240.0 <= summary["dimensions_mm"]["height"] <= 300.0

    # Verify every assembly item references a valid non-empty binary STL mesh
    meshes = data["meshes"]
    items = data["assemblyItems"]
    assert len(items) == summary["part_count"]
    for it in items:
        assert it["ref_id"].startswith("mjcf_microduck_")
        mk = it["mesh_key"]
        assert mk in meshes
        assert meshes[mk]["vertex_count"] > 10
        assert meshes[mk]["triangle_count"] > 10

    # Decode one real mesh buffer and check exact byte sizes
    sample_mesh = meshes["top_head_shell"]
    vbytes = base64.b64decode(sample_mesh["vertices_b64"])
    ibytes = base64.b64decode(sample_mesh["indices_b64"])
    assert len(vbytes) == sample_mesh["vertex_count"] * 3 * 4
    elem_bytes = 2 if sample_mesh["index_dtype"] == "uint16" else 4
    assert len(ibytes) == sample_mesh["triangle_count"] * 3 * elem_bytes

    # Verify 3D wiring harness connects existing UIDs
    item_uids = {it["uid"] for it in items}
    wires = data["assemblyWires"]
    assert len(wires) >= 12
    for w in wires:
        assert w["from_uid"] in item_uids
        assert w["to_uid"] in item_uids

    # Verify Tab 1 & Tab 2 cadParts are dynamically extracted from official GitHub STL meshes
    cad_parts = data["cadParts"]
    assert len(cad_parts) == 16
    assert summary["cad_part_count"] == 16
    for cp in cad_parts:
        assert cp["id"].startswith("md_stl_")
        assert cp["useImportedMesh"] is True
        assert cp["importedMeshKey"] in meshes
        assert len(cp["sketches"]) == 1
        ents = cp["sketches"][0]["entities"]
        assert ents[0]["type"] == "polygon" and len(ents[0]["points"]) >= 6
        assert cp["stlPhysics"]["volume_cm3"] > 0
        assert cp["stlPhysics"]["mass_kg"] > 0

    # Verify switching to SIT pose changes head height downward
    res_sit = client.get("/api/templates/microduck-official?pose=SIT")
    assert res_sit.status_code == 200
    sit_data = res_sit.json()
    assert sit_data["pose"] == "SIT"
    stand_head = next(it for it in items if it["mesh_key"] == "top_head_shell")
    sit_head = next(it for it in sit_data["assemblyItems"] if it["mesh_key"] == "top_head_shell")
    assert sit_head["pos_mm"][2] < stand_head["pos_mm"][2]








