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
    import ezdxf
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
    import ezdxf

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

    # Verify clean separated folders & template catalog discovery
    cat_res = client.get("/api/templates/catalog")
    assert cat_res.status_code == 200
    cat_data = cat_res.json()
    assert cat_data["folders"]["custom_projects"] == "workspace/drawings/projects"
    assert cat_data["folders"]["custom_parts"] == "workspace/drawings/parts"
    assert cat_data["folders"]["builtin_templates"] == "library/templates"
    assert cat_data["folders"]["imported_templates"] == "workspace/imported_templates"
    assert any(t["id"] == "microduck_official" for t in cat_data["templates"])

    # Verify Tab 1 & Tab 2 cadParts have ALL 3 orthographic sketches + 3 mid-plane cross-sections
    cad_parts = data["cadParts"]
    assert len(cad_parts) == 16
    assert summary["cad_part_count"] == 16
    for cp in cad_parts:
        assert cp["id"].startswith("md_stl_")
        assert cp["useImportedMesh"] is True
        assert cp["importedMeshKey"] in meshes
        assert len(cp["sketches"]) == 3  # Top XY, Front XZ, Side YZ
        ents = cp["sketches"][0]["entities"]
        assert ents[0]["type"] == "polygon" and len(ents[0]["points"]) >= 4
        assert cp["stlPhysics"]["volume_cm3"] > 0
        assert cp["stlPhysics"]["mass_kg"] > 0
        ortho = cp["stlOrthoViews"]
        for vk in ("top_xy", "front_xz", "side_yz"):
            vd = ortho["views"][vk]
            assert len(vd["outer"]) >= 4
            assert isinstance(vd["section_segments"], list)
        # At least one mid-plane cross-section must produce real triangle-plane intersection segments
        total_sec_segs = sum(len(ortho["views"][vk]["section_segments"]) for vk in ("top_xy", "front_xz", "side_yz"))
        assert total_sec_segs > 20

    # Verify switching to SIT pose changes head height downward
    res_sit = client.get("/api/templates/microduck-official?pose=SIT")
    assert res_sit.status_code == 200
    sit_data = res_sit.json()
    assert sit_data["pose"] == "SIT"
    stand_head = next(it for it in items if it["mesh_key"] == "top_head_shell")
    sit_head = next(it for it in sit_data["assemblyItems"] if it["mesh_key"] == "top_head_shell")
    assert sit_head["pos_mm"][2] < stand_head["pos_mm"][2]
    assert stand_head["mjcfSourceTemplateId"] == "microduck_official"
    assert cad_parts[0]["mjcfSourceTemplateId"] == "microduck_official"

    # Verify generic /api/templates/mjcf/{id} alias works seamlessly
    alias_res = client.get("/api/templates/mjcf/microduck_official?pose=INIT")
    assert alias_res.status_code == 200
    assert alias_res.json()["pose"] == "INIT"

    # Verify manufacturing metrology (visible/hidden edges, 3D isometric view, wall thickness, 3D holes, pitches)
    trunk = next(cp for cp in cad_parts if cp["id"] == "md_stl_trunk_base")
    assert trunk["stlOrthoViews"]["manufacturing"]["hole_count"] >= 4
    assert len(trunk["stlOrthoViews"]["views"]["top_xy"]["visible_edges"]) > 50
    assert len(trunk["stlOrthoViews"]["views"]["top_xy"]["hole_pitches"]) >= 1
    assert len(trunk["stlOrthoViews"]["iso_3d"]["visible_edges"]) > 50

    head = next(cp for cp in cad_parts if cp["id"] == "md_stl_top_head_shell")
    assert 1.0 <= head["stlOrthoViews"]["manufacturing"]["nominal_wall_mm"] <= 3.0
    assert head["stlOrthoViews"]["manufacturing"]["hole_count"] >= 4  # 3D screw bosses detected!
    assert len(head["stlOrthoViews"]["iso_3d"]["visible_edges"]) > 100

    # Verify custom part 4-quadrant technical drawing API (/api/cad/technical-drawing)
    plate_res = client.post(
        "/api/cad/generate-plate",
        json={"length": 90, "width": 60, "thickness": 6, "hole_diameter": 4.2},
    )
    assert plate_res.status_code == 200
    plate_data = plate_res.json()
    td_res = client.post(
        "/api/cad/technical-drawing",
        json={"vertices": plate_data["vertices"], "indices": plate_data["indices"]},
    )
    assert td_res.status_code == 200, td_res.text
    td = td_res.json()
    assert len(td["iso_3d"]["visible_edges"]) > 10
    assert len(td["views"]["top_xy"]["visible_edges"]) > 10
    assert td["manufacturing"]["hole_count"] >= 4

    # Verify live dynamic section slicing at custom Z/Y/X offsets
    sl_res = client.post(
        "/api/templates/slice-section",
        json={
            "template_id": "microduck_official",
            "mesh_key": "top_head_shell__upright",
            "offset_z_mm": 5.0,
            "offset_y_mm": -8.0,
            "offset_x_mm": 10.0,
        },
    )
    assert sl_res.status_code == 200, sl_res.text
    sl = sl_res.json()
    assert sl["top_xy"]["offset_mm"] == 5.0
    assert len(sl["top_xy"]["section_segments"]) > 20
    assert sl["top_xy"]["section_metrics"]["nominal_wall_mm"] is not None

    # Verify real 3-view + 3-section production DXF export readable by ezdxf
    dxf_res = client.post(
        "/api/templates/export-3view-dxf",
        json={
            "template_id": "microduck_official",
            "mesh_key": "trunk_base__upright",
            "part_name": "Trunk_Base_Test",
            "offset_z_mm": 0.0,
            "offset_y_mm": 0.0,
            "offset_x_mm": 0.0,
            "drawing_code": "MD-TEST-01",
        },
    )
    assert dxf_res.status_code == 200, dxf_res.text
    dxf_out = dxf_res.json()
    dxf_file = Path(dxf_out["path"])
    assert dxf_file.exists() and dxf_out["size_bytes"] > 1000
    dxf_doc = ezdxf.readfile(str(dxf_file))
    layer_names = {l.dxf.name for l in dxf_doc.layers}
    assert {"OUTLINE", "HOLES", "SECTION_CUT", "DIMENSIONS", "TITLEBLOCK"}.issubset(layer_names)
    dxf_file.unlink(missing_ok=True)


def test_import_mjcf_template_zip_and_cleanup() -> None:
    """Verify importing a custom MJCF+STL .zip package stores cleanly in workspace/imported_templates/ and extracts 3-view drawings."""
    import base64
    import ezdxf
    import io
    import struct
    import zipfile

    client = TestClient(app)

    # Build a minimal valid binary STL (a 40x30x20mm box in meters: 0.04x0.03x0.02)
    def make_box_stl_bytes(hx: float, hy: float, hz: float) -> bytes:
        v = [
            (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
            (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
        ]
        tris = [
            (0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7),
            (0, 1, 5), (0, 5, 4), (2, 3, 7), (2, 7, 6),
            (0, 4, 7), (0, 7, 3), (1, 2, 6), (1, 6, 5),
        ]
        buf = bytearray(84)
        buf[0:10] = b"TEST_STL__"
        struct.pack_into("<I", buf, 80, len(tris))
        for a, b, c in tris:
            buf.extend(struct.pack("<12fH", 0, 0, 0, *v[a], *v[b], *v[c], 0))
        return bytes(buf)

    xml_content = """<mujoco model="mini_test_bot">
  <compiler angle="radian" meshdir="assets"/>
  <asset>
    <mesh name="chassis_box" file="chassis_box.stl"/>
  </asset>
  <worldbody>
    <body name="base" pos="0 0 0.02">
      <inertial pos="0 0 0" mass="0.15" diaginertia="0.001 0.001 0.001"/>
      <geom type="mesh" mesh="chassis_box" group="2" rgba="0.2 0.6 0.9 1"/>
    </body>
  </worldbody>
</mujoco>"""

    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("scene.xml", xml_content)
        zf.writestr("assets/chassis_box.stl", make_box_stl_bytes(0.02, 0.015, 0.01))

    slug = "pytest_zip_bot"
    try:
        imp_res = client.post(
            "/api/templates/import-zip",
            json={
                "filename": "pytest_zip_bot.zip",
                "name": slug,
                "content_base64": base64.b64encode(zbuf.getvalue()).decode("ascii"),
            },
        )
        assert imp_res.status_code == 200, imp_res.text
        imp_data = imp_res.json()
        assert imp_data["template"]["folder"] == f"workspace/imported_templates/{slug}"
        assert imp_data["summary"]["part_count"] == 1
        assert imp_data["summary"]["cad_part_count"] == 1

        load_res = client.get(f"/api/templates/mjcf/{slug}")
        assert load_res.status_code == 200, load_res.text
        loaded = load_res.json()
        assert loaded["cadParts"][0]["mjcfSourceTemplateId"] == slug
        assert len(loaded["cadParts"][0]["sketches"]) == 3
        assert len(loaded["cadParts"][0]["stlOrthoViews"]["views"]["top_xy"]["section_segments"]) >= 4
    finally:
        client.delete(f"/api/templates/imported/{slug}")


def test_desktop_app_hosting_and_bridge() -> None:
    """Verify FastAPI hosts the built PC desktop bundle and desktop_app.py + pywebview runtime are ready."""
    import importlib
    import re
    import desktop_app

    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "desktop_host" in h.json()["capabilities"]

    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "<div id=\"root\">" in root_res.text

    # Verify referenced JS asset bundle is served directly from /assets/
    m = re.search(r'src="(/assets/[^"]+\.js)"', root_res.text)
    assert m is not None, "Built JS bundle script tag not found in dist/index.html"
    asset_res = client.get(m.group(1))
    assert asset_res.status_code == 200
    assert len(asset_res.content) > 10000

    # Verify pywebview & DesktopBridge runtime
    webview = importlib.import_module("webview")
    assert hasattr(webview, "create_window")
    bridge = desktop_app.DesktopBridge(port=18472)
    info = bridge.get_runtime_info()
    assert info["mode"] == "desktop_pc"
    assert info["port"] == 18472


def test_official_orion_quadruped_urdf_3view_and_dxf() -> None:
    """Verify official AshishA26/Orion-Quadruped URDF+STL loads with shared 3-view, 3-section, hole detection & DXF export."""
    import ezdxf

    client = TestClient(app)

    cat_res = client.get("/api/templates/catalog")
    assert cat_res.status_code == 200
    assert any(t["id"] == "orion_quadruped" for t in cat_res.json()["templates"])

    res = client.get("/api/templates/mjcf/orion_quadruped?pose=STAND")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["template_id"] == "orion_quadruped"
    assert data["pose"] == "STAND"
    assert set(["STAND", "CROUCH", "SIT", "ZERO"]).issubset(set(data["available_poses"]))

    summary = data["summary"]
    assert summary["part_count"] == 21
    assert summary["cad_part_count"] == 13
    assert summary["joint_count"] == 12
    assert summary["wire_count"] == 6
    assert 2000.0 <= summary["total_mass_g"] <= 3500.0

    # Verify Tab 1 4-quadrant drawing & metrology on Orion chassis_link
    chassis = next(cp for cp in data["cadParts"] if cp["id"] == "tpl_stl_chassis_link")
    ortho = chassis["stlOrthoViews"]
    assert ortho["dims_mm"][0] == 400.0
    assert len(ortho["views"]["front_xz"]["visible_edges"]) > 100
    assert len(ortho["iso_3d"]["visible_edges"]) > 100
    assert ortho["manufacturing"]["hole_count"] >= 10
    assert ortho["manufacturing"]["nominal_wall_mm"] is not None

    # Verify pose switch to CROUCH lowers chassis height cleanly
    res_crouch = client.get("/api/templates/mjcf/orion_quadruped?pose=CROUCH")
    assert res_crouch.status_code == 200
    stand_ch = next(it for it in data["assemblyItems"] if it["mesh_key"] == "chassis_link")
    crouch_ch = next(it for it in res_crouch.json()["assemblyItems"] if it["mesh_key"] == "chassis_link")
    assert crouch_ch["pos_mm"][2] < stand_ch["pos_mm"][2]

    # Verify live 3-axis section slicing on Orion chassis
    sl_res = client.post(
        "/api/templates/slice-section",
        json={
            "template_id": "orion_quadruped",
            "mesh_key": "chassis_link__upright",
            "offset_z_mm": 0.0,
            "offset_y_mm": 0.0,
            "offset_x_mm": 0.0,
        },
    )
    assert sl_res.status_code == 200, sl_res.text
    sl = sl_res.json()
    assert len(sl["top_xy"]["section_segments"]) > 50
    assert len(sl["front_xz"]["section_segments"]) > 50
    assert len(sl["side_yz"]["section_segments"]) > 50

    # Verify 1:1 AutoCAD DXF export on Orion femur
    dxf_res = client.post(
        "/api/templates/export-3view-dxf",
        json={
            "template_id": "orion_quadruped",
            "mesh_key": "front_left_link_2__upright",
            "part_name": "Orion_FL_Femur",
            "drawing_code": "ORION-FL2",
        },
    )
    assert dxf_res.status_code == 200, dxf_res.text
    dxf_file = Path(dxf_res.json()["path"])
    assert dxf_file.exists() and dxf_res.json()["size_bytes"] > 1000
    dxf_doc = ezdxf.readfile(str(dxf_file))
    assert {"OUTLINE", "HOLES", "SECTION_CUT", "DIMENSIONS", "TITLEBLOCK"}.issubset(
        {l.dxf.name for l in dxf_doc.layers}
    )
    dxf_file.unlink(missing_ok=True)


def test_solidworks_curved_shell_loft_sweep_dome_and_face_plane() -> None:
    """Verify SolidWorks Sketch-on-Face (CUSTOM plane), Draft, Loft+Shell curved housing, Sweep, Dome & 2D Spline/Ellipse."""
    client = TestClient(app)

    # 1. Base block with Draft -> Sketch-on-Face Boss -> Sketch-on-Face Cut -> Dome Cap
    res1 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {
                    "id": "sk_base",
                    "name": "Base",
                    "entities": [
                        {"id": "e1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 60, "corner_radius": 6}
                    ],
                },
                {
                    "id": "sk_side_boss",
                    "name": "Face Boss",
                    "entities": [{"id": "e2", "type": "ellipse", "op": "add", "x": 0, "y": 0, "rx": 12, "ry": 8}],
                },
                {
                    "id": "sk_side_cut",
                    "name": "Face Cut",
                    "entities": [{"id": "e3", "type": "circle", "op": "cut", "x": 0, "y": 0, "radius": 4}],
                },
            ],
            "features": [
                {"id": "f1", "type": "extrude_boss", "sketch_id": "sk_base", "plane": "XY", "height_mm": 22, "draft_deg": 4},
                {
                    "id": "f2",
                    "type": "extrude_boss",
                    "sketch_id": "sk_side_boss",
                    "plane": "CUSTOM",
                    "custom_origin": [40, 0, 11],
                    "custom_normal": [1, 0, 0],
                    "height_mm": 12,
                },
                {
                    "id": "f3",
                    "type": "extrude_cut",
                    "sketch_id": "sk_side_cut",
                    "plane": "CUSTOM",
                    "custom_origin": [52, 0, 11],
                    "custom_normal": [1, 0, 0],
                    "through_all": False,
                    "depth_mm": 16,
                },
                {"id": "f4", "type": "dome", "dome_height_mm": 14, "dome_face": "top"},
            ],
            "material_id": "PETG_Tough",
        },
    )
    assert res1.status_code == 200, res1.text
    d1 = res1.json()
    assert not d1["empty"]
    assert all(l["status"] == "OK" for l in d1["feature_log"])
    assert any(fm.get("is_planar") is True for fm in d1["face_metadata"])
    assert d1["physics"]["dimensions_mm"][2] > 32.0  # Base 22mm + Dome 14mm

    # 2. Multi-Section Organic Curved Shell (Loft + Shell)
    res2 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [],
            "features": [
                {
                    "id": "fl1",
                    "type": "loft_boss",
                    "loft_axis": "Z",
                    "ruled": False,
                    "loft_sections": [
                        {"shape": "rect", "z_mm": 0, "width_mm": 96, "height_mm": 70, "corner_radius_mm": 14},
                        {"shape": "ellipse", "z_mm": 24, "width_mm": 84, "height_mm": 60},
                        {"shape": "ellipse", "z_mm": 44, "width_mm": 44, "height_mm": 32},
                    ],
                },
                {"id": "fl2", "type": "shell", "wall_thickness_mm": 2.2, "opening": "bottom"},
            ],
            "material_id": "PETG_Tough",
        },
    )
    assert res2.status_code == 200, res2.text
    d2 = res2.json()
    assert not d2["empty"]
    assert all(l["status"] == "OK" for l in d2["feature_log"])
    assert d2["physics"]["volume_cm3"] > 10.0

    # 3. 2D Periodic B-Spline + 3D Curved Path Sweep
    res3 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {
                    "id": "sk_sp",
                    "name": "Spline",
                    "entities": [
                        {
                            "id": "sp1",
                            "type": "spline",
                            "op": "add",
                            "points": [[0, 20], [28, 14], [36, 0], [22, -18], [-22, -18], [-36, 0], [-28, 14]],
                        }
                    ],
                }
            ],
            "features": [
                {"id": "fs1", "type": "extrude_boss", "sketch_id": "sk_sp", "plane": "XY", "height_mm": 8},
                {
                    "id": "fs2",
                    "type": "sweep_boss",
                    "profile_shape": "ellipse",
                    "profile_w_mm": 14,
                    "profile_h_mm": 9,
                    "path_plane": "XZ",
                    "path_points": [[0, 8], [22, 32], [58, 34], [82, 12]],
                },
            ],
            "material_id": "PLA_Standard",
        },
    )
    assert res3.status_code == 200, res3.text
    d3 = res3.json()
    assert not d3["empty"]
    assert all(l["status"] == "OK" for l in d3["feature_log"])

    # 4. Sketch-on-Face works accurately even when Print Orientation is rotated to YZ!
    r_yz0 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {"id": "s0", "name": "B", "entities": [{"id": "e0", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 60}]}
            ],
            "features": [{"id": "f0", "type": "extrude_boss", "sketch_id": "s0", "plane": "XY", "height_mm": 20}],
            "orientation": "YZ",
        },
    )
    assert r_yz0.status_code == 200
    d_yz0 = r_yz0.json()
    right_face = max(d_yz0["face_metadata"], key=lambda fm: fm["center_mm"][0])
    r_yz1 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {"id": "s0", "name": "B", "entities": [{"id": "e0", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 60}]},
                {"id": "s1", "name": "Boss", "entities": [{"id": "e1", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": 8}]},
            ],
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "s0", "plane": "XY", "height_mm": 20},
                {
                    "id": "f1",
                    "type": "extrude_boss",
                    "sketch_id": "s1",
                    "plane": "CUSTOM",
                    "custom_origin": right_face["cad_center_mm"],
                    "custom_normal": right_face["cad_normal"],
                    "height_mm": 12,
                },
            ],
            "orientation": "YZ",
        },
    )
    assert r_yz1.status_code == 200
    dx_yz = r_yz1.json()["physics"]["bbox_max_mm"][0] - d_yz0["physics"]["bbox_max_mm"][0]
    assert abs(dx_yz - 12.0) < 0.15


def test_solidworks_phase1_edge_fillet_pattern_boss_and_split() -> None:
    """Verify Phase 1 SolidWorks features: edge_metadata, selective fillet/chamfer, mounting_boss, pattern_3d (linear/circular) & split_body."""
    client = TestClient(app)

    base_sketches = [
        {
            "id": "sk_box",
            "name": "Box",
            "entities": [{"id": "e1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 60}],
        }
    ]

    # 1. Base box returns 12 selectable edges with valid 3D polyline points
    r0 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [{"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 20}],
        },
    )
    assert r0.status_code == 200, r0.text
    d0 = r0.json()
    edges = d0["edge_metadata"]
    assert len(edges) == 12
    assert all(len(e["points"]) >= 2 and len(e["points"][0]) == 3 for e in edges)
    base_vol = d0["physics"]["volume_cm3"]

    # 2. Selective fillet on edge_ids [0, 2] reduces volume cleanly
    r_fil = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 20},
                {"id": "f1", "type": "fillet", "edges": "selected", "edge_ids": [0, 2], "radius_mm": 2.0},
            ],
        },
    )
    assert r_fil.status_code == 200, r_fil.text
    d_fil = r_fil.json()
    assert all(l["status"] == "OK" for l in d_fil["feature_log"]), d_fil["feature_log"]
    assert d_fil["physics"]["volume_cm3"] < base_vol

    # 3. Selective chamfer on edge_ids [1] succeeds
    r_ch = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 20},
                {"id": "f1", "type": "chamfer", "edges": "selected", "edge_ids": [1], "distance_mm": 1.5},
            ],
        },
    )
    assert r_ch.status_code == 200, r_ch.text
    d_ch = r_ch.json()
    assert all(l["status"] == "OK" for l in d_ch["feature_log"]), d_ch["feature_log"]
    assert d_ch["physics"]["volume_cm3"] < base_vol

    # 4. Mounting bosses (4 bosses with inner screw holes) add volume above base plate
    r_plate = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [{"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 4}],
        },
    )
    plate_vol = r_plate.json()["physics"]["volume_cm3"]
    r_boss = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 4},
                {
                    "id": "f1",
                    "type": "mounting_boss",
                    "outer_d_mm": 8.0,
                    "inner_d_mm": 3.0,
                    "height_mm": 14.0,
                    "z_base_mm": 4.0,
                    "points": [[-30, -20], [30, -20], [30, 20], [-30, 20]],
                },
            ],
        },
    )
    assert r_boss.status_code == 200, r_boss.text
    d_boss = r_boss.json()
    assert all(l["status"] == "OK" for l in d_boss["feature_log"]), d_boss["feature_log"]
    assert d_boss["physics"]["volume_cm3"] > plate_vol
    assert abs(d_boss["physics"]["dimensions_mm"][2] - 18.0) < 0.2

    # 5. Circular pattern (4x around Z) and Linear pattern (2x2 XY grid)
    lug_sketches = [
        {
            "id": "sk_lug",
            "name": "Lug",
            "entities": [{"id": "c1", "type": "circle", "op": "add", "x": 20, "y": 0, "radius": 5}],
        }
    ]
    r_circ = client.post(
        "/api/cad/build-model",
        json={
            "sketches": lug_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_lug", "plane": "XY", "height_mm": 10},
                {"id": "f1", "type": "pattern_3d", "pattern_mode": "circular", "pattern_axis": "Z", "count": 4, "angle_span_deg": 360},
            ],
        },
    )
    assert r_circ.status_code == 200, r_circ.text
    d_circ = r_circ.json()
    assert all(l["status"] == "OK" for l in d_circ["feature_log"]), d_circ["feature_log"]
    assert d_circ["physics"]["dimensions_mm"][0] > 45.0
    assert d_circ["physics"]["dimensions_mm"][1] > 45.0

    r_lin = client.post(
        "/api/cad/build-model",
        json={
            "sketches": lug_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_lug", "plane": "XY", "height_mm": 10},
                {
                    "id": "f1",
                    "type": "pattern_3d",
                    "pattern_mode": "linear",
                    "count_x": 2,
                    "count_y": 2,
                    "spacing_x_mm": 30,
                    "spacing_y_mm": 25,
                },
            ],
        },
    )
    assert r_lin.status_code == 200, r_lin.text
    d_lin = r_lin.json()
    assert all(l["status"] == "OK" for l in d_lin["feature_log"]), d_lin["feature_log"]
    assert d_lin["physics"]["dimensions_mm"][0] >= 39.5
    assert d_lin["physics"]["dimensions_mm"][1] >= 34.5

    # 6. Split body along XY at Z=10 keeps upper half (height = 10mm, half volume)
    r_split = client.post(
        "/api/cad/build-model",
        json={
            "sketches": base_sketches,
            "features": [
                {"id": "f0", "type": "extrude_boss", "sketch_id": "sk_box", "plane": "XY", "height_mm": 20},
                {"id": "f1", "type": "split_body", "plane": "XY", "z_offset_mm": 10, "keep": "positive"},
            ],
        },
    )
    assert r_split.status_code == 200, r_split.text
    d_split = r_split.json()
    assert all(l["status"] == "OK" for l in d_split["feature_log"]), d_split["feature_log"]
    assert abs(d_split["physics"]["dimensions_mm"][2] - 10.0) < 0.2
    assert abs(d_split["physics"]["volume_cm3"] - base_vol * 0.5) < 0.5


def test_ai_copilot_config_offline_generation_editing_and_assembly(monkeypatch) -> None:
    """Verify multi-provider AI Co-Pilot config masking, offline synthesis, iterative editing, assembly wiring & LLM self-healing."""
    import engines.server as srv
    import engines.ai_copilot.designer as ai_designer

    client = TestClient(app)
    cfg_path = srv.AI_CONFIG_FILE
    backup_text = cfg_path.read_text(encoding="utf-8") if cfg_path.exists() else None

    try:
        # 1. Health advertises ai_copilot capability
        h = client.get("/health")
        assert h.status_code == 200
        assert "ai_copilot" in h.json()["capabilities"]

        # 2. Save config & verify API key is masked (never returned raw)
        secret_key = "AIzaSyTestSecretKey1234567890"
        up_res = client.post(
            "/api/ai/config",
            json={"provider": "gemini", "model": "gemini-2.5-flash", "api_key": secret_key, "max_repair_attempts": 2},
        )
        assert up_res.status_code == 200, up_res.text
        pub = up_res.json()
        assert pub["has_api_key"] is True
        assert secret_key not in str(pub)
        assert pub["api_key_preview"].startswith("AIza") and pub["api_key_preview"].endswith("7890")

        get_res = client.get("/api/ai/config")
        assert get_res.status_code == 200
        assert secret_key not in get_res.text

        # 3. Switch to offline parametric synthesizer & test connection
        off_res = client.post(
            "/api/ai/config",
            json={"provider": "offline", "clear_api_key": True},
        )
        assert off_res.status_code == 200
        assert off_res.json()["provider"] == "offline"
        assert off_res.json()["has_api_key"] is False

        conn_res = client.post("/api/ai/test-connection", json={"provider": "offline"})
        assert conn_res.status_code == 200
        assert conn_res.json()["ok"] is True

        # 4. Single-part parametric enclosure generation compiles cleanly through OpenCascade
        part_res = client.post(
            "/api/ai/design",
            json={
                "prompt": "Thiết kế vỏ hộp ESP32-S3 kích thước 85x45x26mm, thành dày 2.2mm, có 4 trụ vít M3 và bo tròn cạnh",
                "mode": "new_part",
            },
        )
        assert part_res.status_code == 200, part_res.text
        pd = part_res.json()
        assert pd["provider_used"] == "offline"
        assert pd["compile_report"]["all_ok"] is True, pd["compile_report"]
        assert len(pd["parts"]) == 1
        feat_types = {f["type"] for f in pd["parts"][0]["features"]}
        assert "shell" in feat_types and "mounting_boss" in feat_types
        dims = pd["compile_report"]["parts"][0]["dims_mm"]
        assert abs(dims[0] - 85.0) < 0.8 and abs(dims[1] - 45.0) < 0.8 and abs(dims[2] - 26.0) < 0.8

        # 5. Iterative conversational edit adds split_body onto the active part
        edit_res = client.post(
            "/api/ai/design",
            json={
                "prompt": "Tách đôi nắp trên và đế dưới",
                "mode": "edit_current",
                "current_context": {
                    "active_part": pd["parts"][0],
                    "active_part_dims_mm": dims,
                    "assembly_count": 0,
                },
            },
        )
        assert edit_res.status_code == 200, edit_res.text
        ed = edit_res.json()
        assert ed["apply_mode"] == "update_active_part"
        assert ed["compile_report"]["all_ok"] is True, ed["compile_report"]
        assert any(f["type"] == "split_body" for f in ed["parts"][0]["features"])

        # 6. Full multi-part assembly generation (4-wheel Mecanum Rover with ESP32, HC-SR04, 2S battery & wires)
        asm_res = client.post(
            "/api/ai/design",
            json={
                "prompt": "Tạo robot rover 4 bánh mecanum dùng ESP32, cảm biến siêu âm HC-SR04 và pin 2S có nối dây",
                "mode": "new_assembly",
            },
        )
        assert asm_res.status_code == 200, asm_res.text
        ad = asm_res.json()
        assert ad["target_tab"] == "assembly_3d"
        assert ad["compile_report"]["all_ok"] is True, ad["compile_report"]
        assert len(ad["parts"]) >= 1
        assert len(ad["assemblyItems"]) >= 8
        assert len(ad["assemblyWires"]) >= 4
        uids = {it["uid"] for it in ad["assemblyItems"]}
        assert all(w["from_uid"] in uids and w["to_uid"] in uids for w in ad["assemblyWires"])
        hw_ids = {it["ref_id"] for it in ad["assemblyItems"] if it["source"] == "hardware"}
        assert "mecanum_60mm" in hw_ids and "hcsr04_ultrasonic" in hw_ids

        # 6b. Leadscrew ("thiết kế vít me") offline archetype produces shaft + flanged nut and compiles OK
        ls_res = client.post(
            "/api/ai/design",
            json={"prompt": "thiết kế vít me", "mode": "auto"},
        )
        assert ls_res.status_code == 200, ls_res.text
        lsd = ls_res.json()
        assert lsd["compile_report"]["all_ok"] is True, lsd["compile_report"]
        assert len(lsd["parts"]) == 2
        assert any(f["type"] == "revolve_boss" for f in lsd["parts"][0]["features"])

        # 6c. Gemini thinkingConfig injection & automatic HTTP 400 retry fallback
        import httpx as _httpx

        posted_payloads = []

        class FakeResp:
            def __init__(self, status_code, json_data=None, text=""):
                self.status_code = status_code
                self._json = json_data or {}
                self.text = text

            def json(self):
                return self._json

        class FakeClient:
            def __init__(self, *args, **kwargs):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def post(self, url, params=None, json=None, headers=None):
                import copy
                posted_payloads.append(copy.deepcopy(json or {}))
                if len(posted_payloads) == 1:
                    return FakeResp(400, text="Invalid field thinkingConfig not supported")
                return FakeResp(
                    200,
                    json_data={
                        "candidates": [
                            {
                                "content": {
                                    "parts": [{"text": '{"summary":"ok","parts":[]}'}]
                                }
                            }
                        ]
                    },
                )

        monkeypatch.setattr(_httpx, "Client", FakeClient)
        out_fb = ai_designer._call_llm_json(
            {"provider": "gemini", "model": "gemini-3.5-flash", "api_key": "fake_key_123456"},
            "sys",
            [{"role": "user", "content": "hi"}],
        )
        assert out_fb["summary"] == "ok"
        assert len(posted_payloads) == 2
        assert posted_payloads[0]["generationConfig"].get("thinkingConfig") == {"thinkingBudget": 0}
        assert "thinkingConfig" not in posted_payloads[1]["generationConfig"]
        monkeypatch.undo()

        # 7. Closed-loop OpenCascade self-healing: attempt 1 uses huge fillet R=500 -> attempt 2 fixes to R=2.0
        call_counter = {"n": 0}

        def fake_llm_json(cfg, system_prompt, messages):
            call_counter["n"] += 1
            bad_r = 500.0 if call_counter["n"] == 1 else 2.0
            return {
                "summary": "Hộp thử nghiệm tự sửa lỗi",
                "design_notes": ["Kiểm tra vòng lặp tự sửa OpenCascade"],
                "target_tab": "solid_3d",
                "apply_mode": "replace_project",
                "project_name": "ai_heal_test",
                "parts": [
                    {
                        "id": "heal_box",
                        "name": "Hộp kiểm thử",
                        "materialId": "PETG_Tough",
                        "process": "3d_print_fdm",
                        "sketches": [
                            {
                                "id": "sk1",
                                "name": "Base",
                                "entities": [{"id": "e1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40}],
                            }
                        ],
                        "features": [
                            {"id": "f1", "name": "Extrude", "type": "extrude_boss", "sketch_id": "sk1", "plane": "XY", "height_mm": 16},
                            {"id": "f2", "name": "Fillet", "type": "fillet", "edges": "vertical", "radius_mm": bad_r},
                        ],
                    }
                ],
                "assemblyItems": [],
                "assemblyWires": [],
            }

        monkeypatch.setattr(ai_designer, "_call_llm_json", fake_llm_json)
        client.post("/api/ai/config", json={"provider": "gemini", "model": "gemini-2.5-flash", "max_repair_attempts": 2})
        heal_res = client.post("/api/ai/design", json={"prompt": "Tạo hộp bo cạnh", "mode": "new_part"})
        assert heal_res.status_code == 200, heal_res.text
        hd = heal_res.json()
        assert call_counter["n"] == 2
        assert hd["compile_report"]["repairs_performed"] >= 1
        assert hd["compile_report"]["all_ok"] is True
    finally:
        if backup_text is None:
            cfg_path.unlink(missing_ok=True)
        else:
            cfg_path.write_text(backup_text, encoding="utf-8")


def test_tab4_4block_sim_scene_items_sensors_and_trajectory() -> None:
    """Verify Tab 4 4-Block MuJoCo simulator runs directly from Tab 3 scene_items with trajectory, sensors & MJCF export."""
    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "sim_4block" in h.json()["capabilities"]

    scene_items = [
        {"uid": "ch1", "source": "custom_part", "ref_id": "rover_deck", "name": "Khung Rover", "category": "custom_part", "pos_mm": [0, 0, 32], "dimensions_mm": {"length": 180, "width": 128, "height": 5}, "mass_g": 140, "color": "#38bdf8"},
        {"uid": "esp1", "source": "hardware", "ref_id": "esp32_s3_devkit", "name": "ESP32-S3", "category": "board", "pos_mm": [30, 0, 46], "dimensions_mm": {"length": 62.7, "width": 25.4, "height": 13}, "mass_g": 11, "color": "#10b981"},
        {"uid": "bat1", "source": "hardware", "ref_id": "battery_2s_18650", "name": "Pin 2S", "category": "battery", "pos_mm": [-25, 0, 46], "dimensions_mm": {"length": 68, "width": 37, "height": 19}, "mass_g": 98, "color": "#eab308"},
        {"uid": "m_fl", "source": "hardware", "ref_id": "jga25_370_motor", "name": "Motor FL", "category": "motor", "pos_mm": [52, 42, 24], "dimensions_mm": {"length": 54, "width": 25, "height": 25}, "mass_g": 95},
        {"uid": "m_fr", "source": "hardware", "ref_id": "jga25_370_motor", "name": "Motor FR", "category": "motor", "pos_mm": [52, -42, 24], "dimensions_mm": {"length": 54, "width": 25, "height": 25}, "mass_g": 95},
        {"uid": "m_bl", "source": "hardware", "ref_id": "jga25_370_motor", "name": "Motor BL", "category": "motor", "pos_mm": [-52, 42, 24], "dimensions_mm": {"length": 54, "width": 25, "height": 25}, "mass_g": 95},
        {"uid": "m_br", "source": "hardware", "ref_id": "jga25_370_motor", "name": "Motor BR", "category": "motor", "pos_mm": [-52, -42, 24], "dimensions_mm": {"length": 54, "width": 25, "height": 25}, "mass_g": 95},
        {"uid": "w_fl", "source": "hardware", "ref_id": "mecanum_60mm", "name": "Mecanum FL", "category": "wheel", "pos_mm": [52, 78, 30], "dimensions_mm": {"length": 60, "width": 31, "height": 60}, "mass_g": 68},
        {"uid": "w_fr", "source": "hardware", "ref_id": "mecanum_60mm", "name": "Mecanum FR", "category": "wheel", "pos_mm": [52, -78, 30], "dimensions_mm": {"length": 60, "width": 31, "height": 60}, "mass_g": 68},
        {"uid": "w_bl", "source": "hardware", "ref_id": "mecanum_60mm", "name": "Mecanum BL", "category": "wheel", "pos_mm": [-52, 78, 30], "dimensions_mm": {"length": 60, "width": 31, "height": 60}, "mass_g": 68},
        {"uid": "w_br", "source": "hardware", "ref_id": "mecanum_60mm", "name": "Mecanum BR", "category": "wheel", "pos_mm": [-52, -78, 30], "dimensions_mm": {"length": 60, "width": 31, "height": 60}, "mass_g": 68},
    ]

    res = client.post(
        "/api/sim/run",
        json={
            "scene_items": scene_items,
            "duration_s": 1.2,
            "weight_config": {"mass_scale": 1.0, "payload_kg": 0.3, "com_offset_mm": [10, 0, 15]},
            "actuator_config": {"torque_scale": 1.2, "speed_scale": 1.0, "damping_scale": 1.0},
            "sensor_config": {
                "encoder_ppr": 400,
                "wheel_slip_ratio": 0.08,
                "imu_accel_noise_std": 0.1,
                "imu_gyro_noise_std": 0.01,
                "imu_gyro_bias_rps": 0.008,
                "enable_contact_sensor": True,
            },
            "control_config": {
                "target_linear_mps": 0.5,
                "target_lateral_mps": 0.25,
                "target_angular_rps": 0.1,
                "kp_scale": 1.0,
            },
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["solver_backend"] == "mujoco"
    assert len(data["body_catalog"]) >= 6
    assert len(data["trajectory_frames"]) >= 20
    assert len(data["sensor_telemetry"]) >= 20
    assert data["sim_summary"]["total_mass_kg"] > 0.5
    assert data["sim_summary"]["odom_drift_mm"] >= 0.0
    assert len(data["sim_summary"]["advisories"]) >= 1
    sample_frame = data["trajectory_frames"][0]
    assert len(sample_frame["root_pos_mm"]) == 3 and len(sample_frame["root_quat"]) == 4

    # Export MJCF XML and verify file is written cleanly
    exp = client.post("/api/sim/export-mjcf", json={"mjcf_xml": data["mjcf_xml"], "filename": "pytest_tab4_sim"})
    assert exp.status_code == 200, exp.text
    exp_path = Path(exp.json()["path"])
    assert exp_path.exists() and exp.json()["size_bytes"] > 200
    exp_path.unlink(missing_ok=True)


def test_tab5_mathlab_ode_lqr_codegen_and_deploy_to_mujoco() -> None:
    """Verify Tab 5 MathLab safe AST ODE solver, SciPy LQR, codegen (.m/.h/.py), security check, unmated-part fix & Tab 4 deploy."""
    import engines.server as srv

    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "math_lab" in h.json()["capabilities"]

    presets_res = client.get("/api/mathlab/presets")
    assert presets_res.status_code == 200
    presets = {p["id"]: p for p in presets_res.json()["presets"]}
    assert len(presets) >= 6
    assert {"dc_motor_pid", "self_balancing_lqr", "diff_drive_kinematics", "mecanum_holonomic", "joint_servo_pd", "custom_ode"}.issubset(presets.keys())

    # 1. DC Motor PID converges near w_ref and emits valid MATLAB / C++ / Python code
    dc = presets["dc_motor_pid"]
    dc_res = client.post(
        "/api/mathlab/simulate",
        json={
            "name": dc["name"],
            "target_controller_kind": dc["target_controller_kind"],
            "params": dc["params"],
            "states": dc["states"],
            "control_expr": dc["control_expr"],
            "aux_exprs": dc["aux_exprs"],
            "dt_s": dc["dt_s"],
            "duration_s": dc["duration_s"],
            "primary_state": dc["primary_state"],
            "ref_key": dc["ref_key"],
            "plot_y_keys": dc["plot_y_keys"],
            "phase_pair": dc["phase_pair"],
        },
    )
    assert dc_res.status_code == 200, dc_res.text
    dcd = dc_res.json()
    assert dcd["metrics"]["stable"] is True
    assert abs(dcd["metrics"]["final_value"] - dc["params"]["w_ref"]) < 3.0
    assert "RK4 Integration Loop" in dcd["code"]["matlab_m"]
    assert "compute_control" in dcd["code"]["cpp_h"]
    assert "class MathLabController" in dcd["code"]["python_py"]

    # 2. Self-balancing LQR with SciPy CARE auto-tuning stabilizes nonlinear cart-pole
    bal = presets["self_balancing_lqr"]
    bal_res = client.post(
        "/api/mathlab/simulate",
        json={
            "name": bal["name"],
            "target_controller_kind": bal["target_controller_kind"],
            "params": bal["params"],
            "states": bal["states"],
            "control_expr": bal["control_expr"],
            "aux_exprs": bal["aux_exprs"],
            "dt_s": bal["dt_s"],
            "duration_s": bal["duration_s"],
            "primary_state": bal["primary_state"],
            "ref_key": bal["ref_key"],
            "auto_lqr": True,
        },
    )
    assert bal_res.status_code == 200, bal_res.text
    bd = bal_res.json()
    assert bd["metrics"]["lqr_gains"] is not None
    assert len(bd["metrics"]["lqr_gains"]) == 4
    assert bd["metrics"]["stable"] is True
    assert abs(bd["metrics"]["final_value"]) < 0.05

    # 3. Safe AST rejects arbitrary code execution attempts
    bad_res = client.post(
        "/api/mathlab/simulate",
        json={
            "name": "Evil",
            "params": {},
            "states": [{"name": "x", "init": 0, "expr": "0"}],
            "control_expr": "__import__('os').system('echo hi')",
        },
    )
    assert bad_res.status_code == 400

    # 4. Deploy MathLab controller into workspace/controllers/ & run live inside MuJoCo Tab 4
    ctrl_id = "pytest_mathlab_lqr"
    ctrl_file = srv.CONTROLLERS_DIR / f"{ctrl_id}.json"
    try:
        dep_res = client.post(
            "/api/mathlab/deploy-to-sim",
            json={
                "name": ctrl_id,
                "target_controller_kind": "balancer_lqr",
                "params": bd["params"],
                "control_expr": bal["control_expr"],
                "aux_exprs": bal["aux_exprs"],
            },
        )
        assert dep_res.status_code == 200, dep_res.text
        deployed_id = dep_res.json()["controller"]["id"]
        assert any(c["id"] == deployed_id for c in client.get("/api/mathlab/controllers").json()["controllers"])

        sim_res = client.post(
            "/api/sim/run",
            json={
                "template_id": "2_wheel_balancer",
                "custom_controller_id": deployed_id,
                "duration_s": 1.0,
            },
        )
        assert sim_res.status_code == 200, sim_res.text
        sd = sim_res.json()
        assert sd["solver_backend"] == "mujoco"
        assert sd["controller"] == f"mathlab:{deployed_id}"
        assert len(sd["trajectory_frames"]) >= 20
    finally:
        ctrl_file.unlink(missing_ok=True)

    # 5. Export MATLAB .m file cleanly
    exp = client.post(
        "/api/mathlab/export-code",
        json={"code": dcd["code"]["matlab_m"], "filename": "pytest_dc_pid", "ext": "m"},
    )
    assert exp.status_code == 200, exp.text
    exp_path = Path(exp.json()["path"])
    assert exp_path.exists() and exp.json()["size_bytes"] > 200
    exp_path.unlink(missing_ok=True)

    # 6. Verify unmated motors in 4_wheel_rover are auto-attached and present in trajectory bodies
    rov_res = client.post("/api/sim/run", json={"template_id": "4_wheel_rover", "duration_s": 0.6})
    assert rov_res.status_code == 200
    body_ids_frame0 = {b["id"] for b in rov_res.json()["trajectory_frames"][0]["bodies"]}
    for m_id in ("motor_fl", "motor_fr", "motor_bl", "motor_br"):
        assert m_id in body_ids_frame0, f"Unmated motor '{m_id}' missing from MuJoCo frame bodies!"


def test_tab6_auto_sizing_advisor_from_sim_and_mathlab() -> None:
    """Verify Tab 6 Auto Sizing Advisor fuses Tab 4 MuJoCo + Tab 5 MathLab + CAD physics into ranked recommendations."""
    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "sizing_advisor" in h.json()["capabilities"]

    presets = {p["id"]: p for p in client.get("/api/mathlab/presets").json()["presets"]}
    bal = presets["self_balancing_lqr"]
    math_res = client.post(
        "/api/mathlab/simulate",
        json={
            "name": bal["name"],
            "target_controller_kind": bal["target_controller_kind"],
            "params": bal["params"],
            "states": bal["states"],
            "control_expr": bal["control_expr"],
            "aux_exprs": bal["aux_exprs"],
            "dt_s": bal["dt_s"],
            "duration_s": 1.5,
            "auto_lqr": True,
        },
    ).json()
    sim_res = client.post("/api/sim/run", json={"template_id": "4_wheel_rover", "duration_s": 0.8}).json()

    adv_res = client.post(
        "/api/advisor/recommend",
        json={
            "sim_data": sim_res,
            "math_data": math_res,
            "part_physics": {"dimensions_mm": [180, 120, 5], "mass_kg": 0.145},
            "requirements": {"target_safety_factor": 1.6, "target_runtime_min": 30, "ambient_temp_c": 30},
        },
    )
    assert adv_res.status_code == 200, adv_res.text
    ad = adv_res.json()
    src = ad["derived_requirements"]["sources_used"]
    assert src["tab4_sim"] is True and src["tab5_mathlab"] is True and src["tab2_cad"] is True

    for key in ("motors_ranked", "batteries_ranked", "drivers_ranked", "boards_ranked", "materials_ranked"):
        lst = ad[key]
        assert len(lst) >= 2, f"Empty ranking list: {key}"
        scores = [x["score"] for x in lst]
        assert scores == sorted(scores, reverse=True), f"Not sorted descending: {key}"

    bundle = ad["recommended_bundle"]
    assert bundle["motor"] is not None
    assert bundle["battery"] is not None
    assert bundle["board"] is not None
    assert bundle["material"] is not None
    assert bundle["estimated_bom_usd"] > 0

    # High-torque stress check: sg90_micro_servo (0.18 Nm) must be UNDERSIZED for 2.0 Nm demand
    hi_res = client.post(
        "/api/advisor/recommend",
        json={"requirements": {"manual_torque_nm": 2.0, "target_safety_factor": 1.4, "actuator_filter": "actuator"}},
    )
    assert hi_res.status_code == 200
    motors_by_id = {m["id"]: m for m in hi_res.json()["motors_ranked"]}
    assert motors_by_id["sg90_micro_servo"]["verdict"] == "UNDERSIZED"
    assert motors_by_id["feetech_sts3215"]["score"] > motors_by_id["sg90_micro_servo"]["score"]


def test_tab7_slam_raycast_occupancy_grid_and_occlusion() -> None:
    """Verify Tab 7 SLAM Sandbox: presets, 3D self-occlusion, vectorized raycast, Log-Odds grid, ATE, ROS2 preview & map export."""
    import base64
    import numpy as np

    client = TestClient(app)

    h = client.get("/health")
    assert h.status_code == 200
    assert "slam_sandbox" in h.json()["capabilities"]

    presets_res = client.get("/api/slam/presets")
    assert presets_res.status_code == 200
    preset_ids = {p["id"] for p in presets_res.json()["presets"]}
    assert {"office_corridor", "warehouse_maze", "open_arena_obstacles"}.issubset(preset_ids)

    scene_items = [
        {
            "uid": "lidar_1",
            "ref_id": "rplidar_a1",
            "name": "RPLIDAR A1",
            "pos_mm": [0.0, 0.0, 85.0],
            "dimensions_mm": {"length": 55.6, "width": 55.6, "height": 41.3},
            "hidden": False,
        },
        {
            "uid": "bat_1",
            "ref_id": "battery_2s_18650",
            "name": "Pin 2S 18650",
            "pos_mm": [80.0, 0.0, 85.0],
            "dimensions_mm": {"length": 60.0, "width": 40.0, "height": 35.0},
            "hidden": False,
        },
    ]

    run_res = client.post(
        "/api/slam/run",
        json={
            "preset_id": "office_corridor",
            "scene_items": scene_items,
            "num_rays": 180,
            "max_range_m": 6.0,
            "odom_noise_std": 0.04,
            "slip_bias": 0.05,
            "gyro_bias_rps": 0.02,
            "seed": 42,
        },
    )
    assert run_res.status_code == 200, run_res.text
    d = run_res.json()

    occ = d["occlusion"]
    assert occ["lidar_found"] is True
    assert occ["occluded_pct"] > 0.0
    assert len(occ["blocked_sectors"]) >= 1

    assert len(d["frames"]) >= 20
    gw, gh = d["grid_w"], d["grid_h"]
    assert gw > 40 and gh > 40
    raw_cells = base64.b64decode(d["cells_b64"])
    assert len(raw_cells) == gw * gh
    arr = np.frombuffer(raw_cells, dtype=np.uint8)
    assert set(np.unique(arr).tolist()).issubset({0, 1, 2})

    m = d["metrics"]
    assert m["map_coverage_pct"] > 10.0
    assert m["path_length_m"] > 3.0
    assert m["ate_slam_rmse_m"] <= m["ate_odom_rmse_m"] + 0.08, m

    ros = d["ros2_bridge_preview"]
    assert {"scan", "odom", "cmd_vel"}.issubset(set(ros.keys()))

    exp_res = client.post(
        "/api/slam/export-map",
        json={"filename": "pytest_slam_office", "slam_result": d},
    )
    assert exp_res.status_code == 200, exp_res.text
    exp = exp_res.json()
    yp = Path(exp["yaml_path"])
    jp = Path(exp["json_path"])
    try:
        assert yp.exists() and yp.stat().st_size > 50
        assert jp.exists() and jp.stat().st_size > 200
    finally:
        yp.unlink(missing_ok=True)
        jp.unlink(missing_ok=True)


def test_external_colab_policy_upload_and_native_microduck_sim() -> None:
    """Verify uploading Colab .npz/.json locomotion policies & native 15-DOF MicroDuck MuJoCo physics."""
    import base64
    import io
    import json
    import numpy as np

    client = TestClient(app)
    h = client.get("/health")
    assert h.status_code == 200
    caps = h.json()["capabilities"]
    assert "colab_policy_upload" in caps and "ai_full_pipeline" in caps

    # Build a small zero-output-residual .npz policy (obs=48 -> act=15) so STAND pose stays upright
    buf = io.BytesIO()
    np.savez(
        buf,
        w0=np.zeros((48, 32), dtype=np.float32),
        b0=np.zeros((32,), dtype=np.float32),
        w1=np.zeros((32, 15), dtype=np.float32),
        b1=np.zeros((15,), dtype=np.float32),
        activation=np.array(["tanh"]),
        action_scale=np.array([0.25], dtype=np.float32),
        control_hz=np.array([50.0], dtype=np.float32),
    )
    npz_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    json_pol = json.dumps(
        {
            "obs_dim": 48,
            "act_dim": 15,
            "action_scale": 0.2,
            "control_hz": 50,
            "obs_mode": "microduck_rl",
            "layers": [
                {"w": [[0.0] * 15 for _ in range(48)], "b": [0.0] * 15, "act": "tanh"},
            ],
        }
    ).encode("utf-8")
    json_b64 = base64.b64encode(json_pol).decode("ascii")

    npz_id = None
    json_id = None
    try:
        up_npz = client.post(
            "/api/sim/policies/upload",
            json={"filename": "pytest_colab_md.npz", "content_base64": npz_b64, "obs_mode": "microduck_rl"},
        )
        assert up_npz.status_code == 200, up_npz.text
        pm = up_npz.json()["policy"]
        npz_id = pm["id"]
        assert pm["format"] == "npz" and pm["runtime_ready"] is True
        assert pm["obs_dim"] == 48 and pm["act_dim"] == 15

        up_json = client.post(
            "/api/sim/policies/upload",
            json={"filename": "pytest_colab_md.json", "content_base64": json_b64},
        )
        assert up_json.status_code == 200, up_json.text
        json_id = up_json.json()["policy"]["id"]

        lst = client.get("/api/sim/policies").json()["policies"]
        assert any(p["id"] == npz_id for p in lst)
        assert any(p["id"] == json_id for p in lst)

        # Run official 15-DOF MicroDuck MuJoCo directly with uploaded Colab .npz policy
        sim_res = client.post(
            "/api/sim/run",
            json={
                "template_id": "microduck_official",
                "policy_id": npz_id,
                "duration_s": 1.2,
            },
        )
        assert sim_res.status_code == 200, sim_res.text
        sd = sim_res.json()
        assert sd["solver_backend"] == "mujoco"
        assert sd["policy_runtime_info"]["mode"] == "numpy_mlp"
        assert len(sd["actuators"]) == 15
        assert len(sd["body_catalog"]) >= 60
        assert len(sd["trajectory_frames"]) >= 20
        assert sd["peak_shock_force_n"] > 1.0  # Real foot-ground contact in MuJoCo
        # With zero-weight untrained Colab policy and real XL330 kp=0.55, biped tilts honestly
        # and simulator advises user to load a trained RL policy.
        adv_text = " ".join(sd["sim_summary"]["advisories"]).lower()
        assert "colab" in adv_text or "numpy_mlp" in adv_text
    finally:
        if npz_id:
            client.delete(f"/api/sim/policies/{npz_id}")
        if json_id:
            client.delete(f"/api/sim/policies/{json_id}")


def test_ai_full_7tab_pipeline_microduck_and_rover() -> None:
    """Verify 1-Prompt AI Full-Pipeline orchestrates Tabs 1..7 end-to-end for MicroDuck & Mecanum Rover."""
    import engines.server as srv

    client = TestClient(app)
    created_ctrl_ids: list[str] = []

    try:
        # 1. Single prompt: MicroDuck full 7-tab pipeline
        md_res = client.post(
            "/api/ai/pipeline",
            json={"prompt": "Làm cho tôi con microduck đầy đủ 7 Tab"},
        )
        assert md_res.status_code == 200, md_res.text
        md = md_res.json()
        assert md["robot_archetype"] == "microduck"
        assert md["design_source"] == "official_mjcf"
        assert len(md["stages"]) == 7
        assert all(s["status"] in ("PASS", "WARN") for s in md["stages"])
        assert len(md["official_mjcf_payload"]["cadParts"]) == 16
        assert len(md["official_mjcf_payload"]["assemblyItems"]) >= 60
        assert md["sim_result"]["solver_backend"] == "mujoco"
        assert len(md["sim_result"]["actuators"]) == 15
        assert "matlab_m" in md["math_result"]["code"]
        assert md["advisor_result"]["recommended_bundle"]["motor"] is not None
        assert md["slam_result"]["metrics"]["map_coverage_pct"] > 10.0
        if md.get("deployed_controller", {}).get("id"):
            created_ctrl_ids.append(md["deployed_controller"]["id"])

        # 2. Single prompt: Mecanum Rover running SLAM in warehouse maze
        rov_res = client.post(
            "/api/ai/pipeline",
            json={"prompt": "Làm robot rover 4 bánh mecanum chạy SLAM trong kho hàng"},
        )
        assert rov_res.status_code == 200, rov_res.text
        rv = rov_res.json()
        assert rv["robot_archetype"] == "mecanum_rover"
        assert len(rv["stages"]) == 7
        assert rv["slam_result"]["preset_id"] == "warehouse_maze"
        assert rv["slam_result"]["metrics"]["map_coverage_pct"] > 10.0
        assert rv["advisor_result"]["recommended_bundle"]["battery"] is not None
        if rv.get("deployed_controller", {}).get("id"):
            created_ctrl_ids.append(rv["deployed_controller"]["id"])
    finally:
        for cid in created_ctrl_ids:
            (srv.CONTROLLERS_DIR / f"{cid}.json").unlink(missing_ok=True)


def test_real_data_mujoco_sensors_onnx_gazebo_urdf_sdf_and_pgm() -> None:
    """Verify real onnxruntime, strict policy error (no fake fallback), real MuJoCo sensordata, URDF/SDF XML, and binary P5 PGM + Gazebo world SDF."""
    import base64
    import xml.etree.ElementTree as ET
    import onnxruntime as ort

    # 1. Real onnxruntime installed and operational
    assert "CPUExecutionProvider" in ort.get_available_providers()

    client = TestClient(app)
    h = client.get("/health")
    assert h.status_code == 200
    caps = h.json()["capabilities"]
    assert "gazebo_urdf_sdf_export" in caps and "ros2_pgm_map_export" in caps

    # 2. Strict policy error: corrupt .onnx MUST return HTTP 400 (ZERO silent fake fallback)
    bad_b64 = base64.b64encode(b"NOT_A_REAL_ONNX_MODEL").decode("ascii")
    up_bad = client.post(
        "/api/sim/policies/upload",
        json={"filename": "pytest_corrupt.onnx", "content_base64": bad_b64},
    )
    assert up_bad.status_code == 200, up_bad.text
    bad_id = up_bad.json()["policy"]["id"]
    try:
        bad_run = client.post(
            "/api/sim/run",
            json={"template_id": "microduck_official", "policy_id": bad_id, "duration_s": 0.4},
        )
        assert bad_run.status_code == 400, f"Expected HTTP 400 for corrupt ONNX, got {bad_run.status_code}"
    finally:
        client.delete(f"/api/sim/policies/{bad_id}")

    # 3. REAL MuJoCo <sensor> data.sensordata accelerometer reads gravity (~9.81 m/s^2)
    rov = client.post("/api/sim/run", json={"template_id": "4_wheel_rover", "duration_s": 0.6})
    assert rov.status_code == 200, rov.text
    rov_tel = rov.json()["sensor_telemetry"]
    avg_az_rov = sum(p["imu_az"] for p in rov_tel) / len(rov_tel)
    assert 6.0 <= avg_az_rov <= 13.5, f"Unexpected rover imu_az={avg_az_rov}"

    md = client.post("/api/sim/run", json={"template_id": "microduck_official", "duration_s": 0.4})
    assert md.status_code == 200, md.text
    md_tel = md.json()["sensor_telemetry"]
    # Real proper acceleration is 0 in initial free-fall and ~9.81 m/s^2 once feet contact ground!
    grounded = [p["imu_az"] for p in md_tel if p["contact_force_n"] > 1.0]
    assert len(grounded) >= 5, f"Expected grounded samples in MicroDuck sim, got {len(grounded)}"
    avg_az_md = sum(grounded) / len(grounded)
    assert 6.0 <= avg_az_md <= 13.5, f"Unexpected grounded MicroDuck imu_az={avg_az_md}"

    # 4. Real URDF (RViz2) & Gazebo SDF 1.9 exports parse cleanly as valid XML
    urdf_res = client.post(
        "/api/sim/export-gazebo",
        json={"format": "urdf", "filename": "pytest_rover", "template_id": "4_wheel_rover"},
    )
    assert urdf_res.status_code == 200, urdf_res.text
    urdf_path = Path(urdf_res.json()["path"])
    try:
        root_u = ET.fromstring(urdf_path.read_text(encoding="utf-8"))
        assert root_u.tag == "robot"
        assert len(root_u.findall("link")) >= 5
        assert len(root_u.findall("joint")) >= 4
        assert root_u.find(".//inertial/mass") is not None
    finally:
        urdf_path.unlink(missing_ok=True)

    sdf_res = client.post(
        "/api/sim/export-gazebo",
        json={"format": "sdf", "filename": "pytest_rover", "template_id": "4_wheel_rover"},
    )
    assert sdf_res.status_code == 200, sdf_res.text
    sdf_path = Path(sdf_res.json()["path"])
    try:
        root_s = ET.fromstring(sdf_path.read_text(encoding="utf-8"))
        assert root_s.tag == "sdf" and root_s.attrib.get("version") == "1.9"
        assert root_s.find("model") is not None
        assert root_s.find(".//sensor[@type='imu']") is not None
    finally:
        sdf_path.unlink(missing_ok=True)

    # 5. Real ROS2 binary P5 .pgm + .yaml + Gazebo 3D .sdf world export from Tab 7 SLAM
    slam_res = client.post("/api/slam/run", json={"preset_id": "office_corridor", "seed": 42})
    assert slam_res.status_code == 200
    sd = slam_res.json()
    exp = client.post("/api/slam/export-map", json={"filename": "pytest_real_map", "slam_result": sd})
    assert exp.status_code == 200, exp.text
    ed = exp.json()
    p_pgm = Path(ed["pgm_path"])
    p_yaml = Path(ed["yaml_path"])
    p_sdf = Path(ed["sdf_path"])
    p_json = Path(ed["json_path"])
    try:
        pgm_bytes = p_pgm.read_bytes()
        assert pgm_bytes.startswith(b"P5\n")
        # Parse PGM header: P5\nW H\n255\n<pixels>
        lines = pgm_bytes.split(b"\n", 3)
        assert len(lines) == 4
        dims = lines[1].split()
        gw, gh = int(dims[0]), int(dims[1])
        pixels = lines[3]
        assert len(pixels) == gw * gh
        assert set(pixels).issubset({0, 205, 254})
        assert p_pgm.name in p_yaml.read_text(encoding="utf-8")

        w_root = ET.fromstring(p_sdf.read_text(encoding="utf-8"))
        assert w_root.tag == "sdf"
        w_el = w_root.find("world")
        assert w_el is not None and len(w_el.findall("model")) >= 5
    finally:
        for fp in (p_pgm, p_yaml, p_sdf, p_json):
            fp.unlink(missing_ok=True)

    # 6. Tab 6 honest provenance check when called with zero inputs
    adv0 = client.post("/api/advisor/recommend", json={}).json()
    assert adv0["derived_requirements"]["data_provenance"] == "default_baseline"
    assert adv0["derived_requirements"]["has_real_inputs"] is False


def test_bom_excel_xlsx_and_csv_export() -> None:
    """Verify multi-sheet styled Excel (.xlsx) and UTF-8-SIG CSV BOM exports via /api/bom/export."""
    import openpyxl

    client = TestClient(app)
    payload = {
        "filename": "pytest_robocad_bom",
        "format": "xlsx",
        "title": "Pytest BOM Export",
        "parts": [
            {
                "id": "p_base",
                "name": "Khung de chinh",
                "materialId": "PETG_Tough",
                "process": "3d_print_fdm",
                "cadResponse": {"physics": {"mass_kg": 0.085, "dimensions_mm": [120, 80, 4]}},
            }
        ],
        "assembly_items": [
            {
                "uid": "m1",
                "name": "Motor JGA25",
                "category": "motor",
                "source": "hardware",
                "ref_id": "jga25_370",
                "mass_g": 82.0,
                "unit_price_usd": 9.5,
            },
            {
                "uid": "m2",
                "name": "Motor JGA25",
                "category": "motor",
                "source": "hardware",
                "ref_id": "jga25_370",
                "mass_g": 82.0,
                "unit_price_usd": 9.5,
            },
        ],
    }

    r_xlsx = client.post("/api/bom/export", json=payload)
    assert r_xlsx.status_code == 200, r_xlsx.text
    dx = r_xlsx.json()
    px = Path(dx["path"])
    try:
        assert px.exists() and dx["size_bytes"] > 2000
        assert dx["total_cost_usd"] == 19.0
        wb = openpyxl.load_workbook(str(px))
        assert set(["Tong_hop_BOM", "Linh_kien_Hardware", "Chi_tiet_CAD"]).issubset(wb.sheetnames)
    finally:
        px.unlink(missing_ok=True)

    r_csv = client.post("/api/bom/export", json={**payload, "format": "csv"})
    assert r_csv.status_code == 200, r_csv.text
    dc = r_csv.json()
    pc = Path(dc["path"])
    try:
        assert pc.exists()
        raw = pc.read_bytes()
        assert raw.startswith(b"\xef\xbb\xbf")  # UTF-8-SIG BOM for Excel
        text = raw.decode("utf-8-sig")
        assert "Motor JGA25" in text and "Khung de chinh" in text
    finally:
        pc.unlink(missing_ok=True)


def test_trimesh_3d_mesh_collision_hollow_vs_solid() -> None:
    """Verify real 3D mesh-vs-mesh collision detection catches overlapping solids and clears separated ones."""
    client = TestClient(app)

    # Separated boxes (A at x=0, B at x=80, each 40x40x40)
    res_clear = client.post(
        "/api/assembly/mesh-collisions",
        json={
            "tolerance_mm": 0.25,
            "items": [
                {"uid": "a", "name": "Part A", "pos_mm": [0, 0, 20], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 40, "width": 40, "height": 40}},
                {"uid": "b", "name": "Part B", "pos_mm": [80, 0, 20], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 40, "width": 40, "height": 40}},
            ],
        },
    )
    assert res_clear.status_code == 200, res_clear.text
    d0 = res_clear.json()
    assert d0["backend"] == "trimesh_bvh"
    assert d0["collision_count"] == 0

    # Overlapping boxes (A at x=0, B at x=25, overlap=15mm)
    res_hit = client.post(
        "/api/assembly/mesh-collisions",
        json={
            "tolerance_mm": 0.25,
            "items": [
                {"uid": "a", "name": "Part A", "pos_mm": [0, 0, 20], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 40, "width": 40, "height": 40}},
                {"uid": "b", "name": "Part B", "pos_mm": [25, 0, 20], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 40, "width": 40, "height": 40}},
            ],
        },
    )
    assert res_hit.status_code == 200, res_hit.text
    d1 = res_hit.json()
    assert d1["collision_count"] == 1
    assert d1["collisions"][0]["uid_a"] == "a" and d1["collisions"][0]["uid_b"] == "b"


def test_orion_native_12dof_mujoco_and_joint_tracking() -> None:
    """Verify Orion Quadruped 12-DOF native MuJoCo simulation runs cleanly and emits joint_tracking."""
    client = TestClient(app)
    res = client.post(
        "/api/sim/run",
        json={
            "template_id": "orion_quadruped",
            "duration_s": 0.8,
            "gravity_z": -9.81,
            "surface_friction": 0.85,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert "orion" in data["solver_backend"].lower() or "mujoco" in data["solver_backend"].lower()
    assert len(data["trajectory_frames"]) >= 5
    assert len(data["sensor_telemetry"]) >= 5
    jt = data.get("joint_tracking") or []
    assert len(jt) >= 5
    first_joints = jt[0].get("joints") or {}
    assert len(first_joints) >= 8
    sample_val = next(iter(first_joints.values()))
    assert "actual" in sample_val and "target" in sample_val


def test_real_gmsh_scipy_3d_fem_solver() -> None:
    """Verify real 3D tetrahedral FEM via Gmsh + SciPy sparse spsolve on a Tab 2 B-Rep part."""
    client = TestClient(app)
    res = client.post(
        "/api/fea/analyze-part",
        json={
            "sketches": [
                {
                    "id": "sk_1",
                    "name": "Phac thao 1",
                    "plane": "XY",
                    "entities": [
                        {"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 30, "corner_radius": 2, "rotation_deg": 0},
                        {"id": "c1", "type": "circle", "op": "cut", "x": 30, "y": 0, "radius": 3.0},
                    ],
                }
            ],
            "features": [
                {"id": "f1", "name": "Dun khoi 1", "type": "extrude_boss", "sketch_id": "sk_1", "height_mm": 6.0, "apply_sketch_cuts": True, "suppressed": False}
            ],
            "material_id": "PETG_Tough",
            "infill": 0.5,
            "print_orientation": "XY",
            "joint_force_n": 35.0,
            "heat_load_w": 2.0,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["solver_backend"] == "gmsh_scipy_3d_fem"
    stats = data["fem_mesh_stats"]
    assert stats["node_count"] >= 20
    assert stats["tet_count"] >= 20
    assert stats["dof_count"] == stats["node_count"] * 3
    assert data["structural"]["peak_von_mises_mpa"] > 0
    assert data["structural"]["safety_factor"] > 0
    assert data["structural"]["max_deflection_mm"] > 0
    assert data["thermal"]["max_temp_c"] >= 25.0


def test_local_session_token_cookie_and_header_guard(monkeypatch) -> None:
    """Verify session token middleware protects /api/* when enabled and accepts both header and HttpOnly cookie."""
    monkeypatch.setenv("ROBOCAD_SESSION_TOKEN", "test_secret_token_xyz")
    client = TestClient(app)

    # Unauthenticated /api/* must return 401
    r_unauth = client.get("/api/materials")
    assert r_unauth.status_code == 401

    # /health stays open for desktop_app probe
    assert client.get("/health").status_code == 200

    # Header auth succeeds
    r_hdr = client.get("/api/materials", headers={"X-RoboCAD-Token": "test_secret_token_xyz"})
    assert r_hdr.status_code == 200

    # Visiting / sets robocad_session HttpOnly cookie, then /api/* works automatically
    r_idx = client.get("/")
    assert r_idx.status_code == 200
    assert r_idx.cookies.get("robocad_session") == "test_secret_token_xyz"
    r_cookie = client.get("/api/materials")
    assert r_cookie.status_code == 200


def test_bom_export_base64_and_orion_gazebo_urdf_export() -> None:
    """Verify BOM export returns downloadable base64 and Orion URDF/SDF export works without 404."""
    import base64
    import xml.etree.ElementTree as ET

    client = TestClient(app)

    r_bom = client.post(
        "/api/bom/export",
        json={
            "filename": "pytest_b64_bom",
            "format": "xlsx",
            "assembly_items": [
                {"uid": "m1", "name": "Servo STS3215", "category": "actuator", "ref_id": "feetech_sts3215", "mass_g": 55, "unit_price_usd": 20}
            ],
        },
    )
    assert r_bom.status_code == 200, r_bom.text
    db = r_bom.json()
    p_bom = Path(db["path"])
    try:
        assert db["filename"] == "pytest_b64_bom.xlsx"
        raw = base64.b64decode(db["content_base64"])
        assert raw[:2] == b"PK" and len(raw) == db["size_bytes"]
    finally:
        p_bom.unlink(missing_ok=True)

    r_urdf = client.post(
        "/api/sim/export-gazebo",
        json={"format": "urdf", "filename": "pytest_orion", "template_id": "orion_quadruped"},
    )
    assert r_urdf.status_code == 200, r_urdf.text
    p_urdf = Path(r_urdf.json()["path"])
    try:
        root = ET.fromstring(p_urdf.read_text(encoding="utf-8"))
        assert root.tag == "robot"
        joint_names = [j.attrib.get("name") for j in root.findall("joint")]
        assert len(joint_names) == len(set(joint_names))  # deduplicated lid_joint!
    finally:
        p_urdf.unlink(missing_ok=True)

    r_sdf = client.post(
        "/api/sim/export-gazebo",
        json={"format": "sdf", "filename": "pytest_orion_sdf", "template_id": "orion_quadruped"},
    )
    assert r_sdf.status_code == 200, r_sdf.text
    Path(r_sdf.json()["path"]).unlink(missing_ok=True)


def test_fem_3d_face_boundary_conditions_and_heatmap_length() -> None:
    """Verify face-selected FEM boundary conditions match surface vertex count for 3D heatmap."""
    client = TestClient(app)
    sketches = [
        {
            "id": "sk_1",
            "name": "Phac thao 1",
            "plane": "XY",
            "entities": [{"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 70, "height": 28, "corner_radius": 2, "rotation_deg": 0}],
        }
    ]
    features = [
        {"id": "f1", "name": "Dun khoi 1", "type": "extrude_boss", "sketch_id": "sk_1", "height_mm": 6.0, "apply_sketch_cuts": True}
    ]
    r_mod = client.post("/api/cad/build-model", json={"sketches": sketches, "features": features, "material_id": "PETG_Tough"})
    assert r_mod.status_code == 200, r_mod.text
    mod = r_mod.json()
    n_verts = len(mod["vertices"]) // 3
    fmeta = mod.get("face_metadata") or []
    assert len(fmeta) >= 2
    fix_fid = fmeta[0]["face_id"]
    load_fid = fmeta[-1]["face_id"]

    r_fem = client.post(
        "/api/fea/analyze-part",
        json={
            "sketches": sketches,
            "features": features,
            "material_id": "PETG_Tough",
            "joint_force_n": 30.0,
            "heat_load_w": 3.0,
            "fixed_face_id": fix_fid,
            "target_face_id": load_fid,
        },
    )
    assert r_fem.status_code == 200, r_fem.text
    fd = r_fem.json()
    assert fd["solver_backend"] == "gmsh_scipy_3d_fem"
    assert len(fd["heatmaps"]["stress_mpa"]) == n_verts
    assert len(fd["heatmaps"]["temperature_c"]) == n_verts
    assert fd["fem_mesh_stats"]["bc_mode"] in ("face_selected", "load_face_selected", "cantilever_auto")


def test_assembly_full_3d_glb_and_stl_export() -> None:
    """Verify full Tab 3 assembly exports cleanly to binary GLB and binary STL."""
    import base64

    client = TestClient(app)
    items = [
        {"uid": "base", "name": "Khung de", "color": "#38bdf8", "pos_mm": [0, 0, 5], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 100, "width": 60, "height": 10}},
        {"uid": "esp", "name": "ESP32", "color": "#10b981", "pos_mm": [0, 0, 18], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 52, "width": 28, "height": 8}},
    ]
    r_glb = client.post("/api/assembly/export-3d", json={"items": items, "filename": "pytest_asm", "format": "glb"})
    assert r_glb.status_code == 200, r_glb.text
    dg = r_glb.json()
    pg = Path(dg["path"])
    try:
        raw = base64.b64decode(dg["content_base64"])
        assert raw[:4] == b"glTF"
        assert dg["part_count"] == 2
    finally:
        pg.unlink(missing_ok=True)

    r_stl = client.post("/api/assembly/export-3d", json={"items": items, "filename": "pytest_asm", "format": "stl"})
    assert r_stl.status_code == 200, r_stl.text
    ds = r_stl.json()
    ps = Path(ds["path"])
    try:
        assert ds["size_bytes"] > 200 and ds["part_count"] == 2
    finally:
        ps.unlink(missing_ok=True)


def test_sim_domain_randomization_sweep() -> None:
    """Verify 5-scenario Domain Randomization Sweep returns real MuJoCo robustness metrics."""
    client = TestClient(app)
    res = client.post(
        "/api/sim/domain-sweep",
        json={"template_id": "4_wheel_rover", "controller": "diff_drive", "duration_s": 0.6},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["total_count"] == 5
    assert len(data["scenarios"]) == 5
    assert data["verdict"] in ("ROBUST", "MARGINAL", "UNSTABLE")
    assert 0.0 <= data["pass_rate_pct"] <= 100.0


def test_tab4_3d_force_vectors_and_body_load_ratios() -> None:
    """Verify Tab 4 MuJoCo emits real 3D contact force vectors, per-joint torque loads & body load ratios."""
    client = TestClient(app)
    res = client.post(
        "/api/sim/run",
        json={"template_id": "4_wheel_rover", "controller": "diff_drive", "duration_s": 0.8},
    )
    assert res.status_code == 200, res.text
    frames = res.json()["trajectory_frames"]
    assert len(frames) >= 5
    has_vectors = any(len(f.get("contact_vectors") or []) > 0 for f in frames)
    has_joints = any(len(f.get("joint_forces") or []) > 0 for f in frames)
    has_body_load = any(any((b.get("load_ratio") or 0.0) > 0.0 for b in f["bodies"]) for f in frames)
    assert has_vectors, "Expected real 3D contact_vectors during ground contact"
    assert has_joints, "Expected per-joint torque load entries"
    assert has_body_load, "Expected non-zero per-body load_ratio tint values"


def test_tab1_dxf_import_to_sketch_entities() -> None:
    """Verify uploading a valid 2D DXF parses closed contours & holes into Tab 1 SketchEntity dicts."""
    import base64
    import io
    import ezdxf

    doc = ezdxf.new("R2010")
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (100, 0), (100, 60), (0, 60)], close=True)
    msp.add_circle((20, 20), radius=3.2)
    msp.add_circle((80, 40), radius=3.2)
    buf = io.StringIO()
    doc.write(buf)
    b64 = base64.b64encode(buf.getvalue().encode("utf-8")).decode("ascii")

    client = TestClient(app)
    res = client.post("/api/cad/import-dxf", json={"filename": "plate.dxf", "content_base64": b64})
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["entity_count"] == 3
    ops = [e["op"] for e in data["entities"]]
    assert ops.count("add") == 1 and ops.count("cut") == 2


def test_tab2_slicer_part_estimate_and_tab6_fem_integration() -> None:
    """Verify /api/slicer/estimate-part works and Tab 6 consumes real Tab 2 FEM stress/temp."""
    client = TestClient(app)
    sr = client.post(
        "/api/slicer/estimate-part",
        json={
            "volume_cm3": 28.5,
            "surface_area_cm2": 95.0,
            "dimensions_mm": [120.0, 60.0, 12.0],
            "material_id": "PETG_Tough",
            "infill": 0.4,
            "wall_loops": 3,
            "layer_height_mm": 0.2,
        },
    )
    assert sr.status_code == 200, sr.text
    sd = sr.json()
    assert sd["filament_mass_g"] > 0 and sd["estimated_print_time_min"] > 0 and sd["layer_count"] == 60

    adv = client.post(
        "/api/advisor/recommend",
        json={
            "fem_data": {
                "structural": {"peak_von_mises_mpa": 18.4, "safety_factor": 2.4},
                "thermal": {"max_temp_c": 46.5},
            }
        },
    )
    assert adv.status_code == 200, adv.text
    dr = adv.json()["derived_requirements"]
    assert dr["fem_verified"] is True
    assert dr["fem_peak_stress_mpa"] == 18.4
    assert dr["fem_max_temp_c"] == 46.5
    assert dr["has_real_inputs"] is True


def test_tab5_mathlab_bode_and_pid_autotune() -> None:
    """Verify scipy.signal Bode response and ITAE PID Auto-Tune work on the dc_motor_pid preset."""
    client = TestClient(app)
    preset = client.get("/api/mathlab/presets").json()["presets"][0]

    rb = client.post(
        "/api/mathlab/bode",
        json={"target_controller_kind": preset["target_controller_kind"], "params": preset["params"]},
    )
    assert rb.status_code == 200, rb.text
    bd = rb.json()
    assert len(bd["freq_rad_s"]) >= 30 and len(bd["mag_db"]) == len(bd["freq_rad_s"])

    rt = client.post(
        "/api/mathlab/autotune",
        json={
            "name": preset["name"],
            "target_controller_kind": preset["target_controller_kind"],
            "params": preset["params"],
            "states": preset["states"],
            "control_expr": preset["control_expr"],
            "aux_exprs": preset["aux_exprs"],
            "dt_s": 0.002,
            "duration_s": 1.2,
            "primary_state": preset["primary_state"],
            "ref_key": preset["ref_key"],
        },
    )
    assert rt.status_code == 200, rt.text
    td = rt.json()
    assert td["evaluations"] >= 5 and td["itae_after"] <= td["itae_before"] + 1e-6


def test_tab7_astar_path_planner_and_zip_export() -> None:
    """Verify A* global path planner routes around obstacles and export-map produces a valid ROS2 ZIP bundle."""
    import base64
    import io
    import zipfile

    client = TestClient(app)
    rp = client.post(
        "/api/slam/plan-path",
        json={
            "width_m": 8.0,
            "height_m": 6.0,
            "obstacles": [{"x": 3.5, "y": 1.5, "w": 1.0, "h": 3.0}],
            "start_xy": [1.0, 3.0],
            "goal_xy": [7.0, 3.0],
            "resolution_m": 0.15,
            "inflation_m": 0.2,
        },
    )
    assert rp.status_code == 200, rp.text
    pd = rp.json()
    assert pd["found"] is True and len(pd["waypoints"]) >= 3 and pd["path_length_m"] > 6.0

    slam = client.post("/api/slam/run", json={"preset_id": "office_corridor", "seed": 7}).json()
    exp = client.post("/api/slam/export-map", json={"filename": "pytest_zip_map", "slam_result": slam})
    assert exp.status_code == 200, exp.text
    ed = exp.json()
    try:
        zbytes = base64.b64decode(ed["zip_base64"])
        with zipfile.ZipFile(io.BytesIO(zbytes), "r") as zf:
            names = zf.namelist()
            assert any(n.endswith(".pgm") for n in names)
            assert any(n.endswith(".yaml") for n in names)
            assert any(n.endswith(".sdf") for n in names)
            assert any(n.endswith(".json") for n in names)
    finally:
        for key in ("pgm_path", "yaml_path", "sdf_path", "json_path", "zip_path"):
            if ed.get(key):
                Path(ed[key]).unlink(missing_ok=True)


def test_fem_c3d10_orthotropic_and_displacement_field() -> None:
    """Verify v5.0 second-order C3D10 tetrahedral FEM with 3D orthotropic stiffness & displacement vectors."""
    client = TestClient(app)
    base_payload = {
        "sketches": [
            {
                "id": "sk_fem",
                "name": "Bracket",
                "entities": [{"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 20}],
            }
        ],
        "features": [
            {"id": "f1", "name": "Base", "type": "extrude_boss", "sketch_id": "sk_fem", "height_mm": 6}
        ],
        "material_id": "PETG_Tough",
        "joint_force_n": 30.0,
        "heat_load_w": 2.0,
    }
    res_xy = client.post("/api/fea/analyze-part", json={**base_payload, "print_orientation": "XY"})
    assert res_xy.status_code == 200, res_xy.text
    d_xy = res_xy.json()
    stats = d_xy["fem_mesh_stats"]
    assert stats["element_type"] == "C3D10"
    assert stats["constitutive_model"] == "orthotropic_3d"
    n_verts = len(d_xy["heatmaps"]["stress_mpa"])
    assert n_verts > 0
    assert len(d_xy["heatmaps"]["displacement_mm"]) == 3 * n_verts

    res_yz = client.post("/api/fea/analyze-part", json={**base_payload, "print_orientation": "YZ"})
    assert res_yz.status_code == 200, res_yz.text
    d_yz = res_yz.json()
    assert d_yz["structural"]["max_deflection_mm"] != d_xy["structural"]["max_deflection_mm"]
    assert d_yz["structural"]["safety_factor"] < d_xy["structural"]["safety_factor"]


def test_sim_live_websocket_drive_and_push_perturbation() -> None:
    """Verify live interactive MuJoCo WebSocket /ws/sim/live supports init, drive, push, reset & stop."""
    client = TestClient(app)
    with client.websocket_connect("/ws/sim/live") as ws:
        ws.send_json({"template_id": "4_wheel_rover", "controller_name": "diff_drive"})
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert len(init_msg["body_catalog"]) >= 3

        f1 = ws.receive_json()
        assert f1["type"] == "frame"
        assert "bodies" in f1["frame"] and "stats" in f1

        ws.send_json({"cmd": "drive", "vx": 0.5, "vy": 0.0, "wz": 0.3})
        ws.send_json({"cmd": "push", "fx": 20.0, "fy": 5.0, "fz": 0.0, "duration_s": 0.3})
        f2 = ws.receive_json()
        assert f2["type"] == "frame"
        assert f2["stats"]["push_active"] is True
        assert f2["stats"]["vx"] == 0.5

        ws.send_json({"cmd": "reset"})
        f3 = ws.receive_json()
        assert f3["type"] == "frame"
        assert f3["stats"]["t_s"] < 0.2

        ws.send_json({"cmd": "stop"})


def test_mathlab_numerical_jacobian_bode_and_poles() -> None:
    """Verify v5.0 numerical Jacobian linearization computes real Bode & closed-loop poles for custom nonlinear ODE."""
    client = TestClient(app)
    res = client.post(
        "/api/mathlab/bode",
        json={
            "target_controller_kind": "custom",
            "params": {"m": 1.0, "c": 1.4, "k": 8.0, "r": 1.0, "Kp": 18.0, "Kd": 5.5, "u_max": 40.0},
            "states": [
                {"name": "y", "label": "Pos", "unit": "m", "init": 0.0, "expr": "dy"},
                {"name": "dy", "label": "Vel", "unit": "m/s", "init": 0.0, "expr": "(u - c*dy - k*sin(y)) / m"},
            ],
            "control_expr": "clip(Kp*(r - y) - Kd*dy, -u_max, u_max)",
            "primary_state": "y",
            "ref_key": "r",
        },
    )
    assert res.status_code == 200, res.text
    d = res.json()
    assert d["linearization_method"] == "numerical_jacobian"
    assert d["matrix_a_dim"] == 2
    assert len(d["poles"]) == 2
    assert d["system_stable_linear"] is True
    assert len(d["freq_rad_s"]) > 20
    assert len(d["mag_db"]) == len(d["freq_rad_s"])
    assert len(d["phase_deg"]) == len(d["freq_rad_s"])


def test_v5_health_capabilities_and_studio_bundle() -> None:
    """Verify /health reports version 5.0.0 and all five v5.0 capabilities."""
    client = TestClient(app)
    h = client.get("/health")
    assert h.status_code == 200
    data = h.json()
    assert data["version"] == "5.0.0"
    caps = set(data["capabilities"])
    expected = {
        "fem_c3d10_orthotropic",
        "fem_deformed_mesh",
        "sim_live_websocket",
        "mathlab_jacobian_bode",
        "studio_pbr_viewport",
    }
    assert expected.issubset(caps), f"Missing v5.0 capabilities: {expected - caps}"


def test_tab4_falling_weight_and_wall_impact_failure_assessment() -> None:
    """Verify Tab 4 real MuJoCo falling objects, rigid obstacles & structural impact failure report."""
    client = TestClient(app)
    res = client.post(
        "/api/sim/run",
        json={
            "template_id": "4_wheel_rover",
            "controller": "diff_drive",
            "duration_s": 1.2,
            "impact_material_id": "PLA_Standard",
            "shell_wall_mm": 2.0,
            "hazards": [
                {
                    "id": "drop_ball_1",
                    "name": "Bi thep 2.5kg",
                    "kind": "falling_sphere",
                    "pos_mm": [0, 0, 450],
                    "dims_mm": [76, 76, 76],
                    "mass_kg": 2.5,
                },
                {
                    "id": "wall_1",
                    "name": "Tuong chan",
                    "kind": "wall_obstacle",
                    "pos_mm": [280, 0, 70],
                    "dims_mm": [40, 320, 140],
                    "mass_kg": 0.0,
                },
            ],
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    cat_ids = {b["id"] for b in data["body_catalog"]}
    assert "haz_drop_ball_1" in cat_ids
    assert "haz_wall_1" in cat_ids
    assert len(data["trajectory_frames"]) >= 10
    frame_body_ids = {b["id"] for b in data["trajectory_frames"][0]["bodies"]}
    assert "haz_drop_ball_1" in frame_body_ids
    assert "haz_wall_1" in frame_body_ids

    ia = data["impact_assessment"]
    assert ia["peak_impact_force_n"] > 15.0
    assert ia["impact_energy_j"] > 5.0
    assert ia["damage_level"] in {"SAFE", "PLASTIC_DEFORMATION", "CRACK_DELAMINATION", "FRACTURE_DESTROYED"}
    assert "safety_factor_z" in ia and ia["shell_wall_mm"] == 2.0
    assert isinstance(ia["damaged_parts"], list) and len(ia["damaged_parts"]) >= 1


def test_sim_live_websocket_drop_now_impact() -> None:
    """Verify LiveMuJoCoSession supports drop_now projectile release & live impact_assessment stats."""
    client = TestClient(app)
    with client.websocket_connect("/ws/sim/live") as ws:
        ws.send_json(
            {
                "template_id": "4_wheel_rover",
                "controller_name": "diff_drive",
                "impact_material_id": "PLA_Standard",
                "shell_wall_mm": 2.0,
            }
        )
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        cat_ids = {b["id"] for b in init_msg["body_catalog"]}
        assert "haz_live_drop_ball" in cat_ids

        # Drain first steady frame so the WS loop is guaranteed ready for live commands
        f0 = ws.receive_json()
        assert f0["type"] == "frame"

        ws.send_json({"cmd": "drop_now", "mass_kg": 2.0, "height_mm": 500})
        f1 = f0
        for _ in range(5):
            f1 = ws.receive_json()
            if f1["stats"].get("drop_active"):
                break
        assert f1["type"] == "frame"
        assert f1["stats"]["drop_active"] is True
        assert "damage_level" in f1["stats"]
        b1 = next(b for b in f1["frame"]["bodies"] if b["id"] == "haz_live_drop_ball")
        z_start = b1["pos_mm"][2]

        f2 = f1
        for _ in range(4):
            f2 = ws.receive_json()
        b2 = next(b for b in f2["frame"]["bodies"] if b["id"] == "haz_live_drop_ball")
        assert b2["pos_mm"][2] < z_start, f"Drop ball should fall under gravity: {z_start} -> {b2['pos_mm'][2]}"
        ws.send_json({"cmd": "stop"})


def test_tab5_mathlab_sil_code_verification() -> None:
    """Verify Tab 5 SIL code execution for MATLAB (.m), Python (.py), and C++ (.h) + syntax error catching."""
    client = TestClient(app)
    r_pre = client.get("/api/mathlab/presets")
    assert r_pre.status_code == 200
    preset = next(p for p in r_pre.json()["presets"] if p["id"] == "dc_motor_pid")

    sim_payload = {
        "name": preset["name"],
        "target_controller_kind": preset["target_controller_kind"],
        "params": preset["params"],
        "states": preset["states"],
        "control_expr": preset["control_expr"],
        "aux_exprs": preset["aux_exprs"],
        "dt_s": 0.002,
        "duration_s": 0.6,
        "primary_state": preset["primary_state"],
        "ref_key": preset["ref_key"],
    }
    r_sim = client.post("/api/mathlab/simulate", json=sim_payload)
    assert r_sim.status_code == 200, r_sim.text
    code_bundle = r_sim.json()["code"]

    # 1) MATLAB (.m) SIL verification
    r_mat = client.post(
        "/api/mathlab/verify-code",
        json={**sim_payload, "lang": "matlab_m", "code": code_bundle["matlab_m"]},
    )
    assert r_mat.status_code == 200, r_mat.text
    dm = r_mat.json()
    assert dm["status"] == "PASSED", dm
    assert dm["match_pct"] >= 99.0
    assert len(dm["code_y"]) == len(dm["t"])

    # 2) Python (.py) real subprocess SIL verification
    r_py = client.post(
        "/api/mathlab/verify-code",
        json={**sim_payload, "lang": "python_py", "code": code_bundle["python_py"]},
    )
    assert r_py.status_code == 200, r_py.text
    dp = r_py.json()
    assert dp["status"] == "PASSED", dp
    assert dp["match_pct"] >= 99.0

    # 3) C++ (.h) native g++ SIL verification (if g++ available)
    r_cpp = client.post(
        "/api/mathlab/verify-code",
        json={**sim_payload, "lang": "cpp_h", "code": code_bundle["cpp_h"]},
    )
    assert r_cpp.status_code == 200, r_cpp.text
    dc = r_cpp.json()
    assert dc["status"] in ("PASSED", "WARN"), dc
    assert dc["match_pct"] >= 90.0

    # 4) Broken syntax detection
    r_bad = client.post(
        "/api/mathlab/verify-code",
        json={**sim_payload, "lang": "python_py", "code": "def broken(:\n  pass"},
    )
    assert r_bad.status_code == 200
    assert r_bad.json()["status"] == "FAILED"
    assert r_bad.json()["error"]


def test_tab5_robotics_3d_toolbox_ik_rne_and_cpp_firmware_sil() -> None:
    """Verify general N-DOF DH SE(3) FK, 6-DOF DLS IK, Quintic Trajectory, RNEA, 4-target codegen & g++ firmware SIL."""
    client = TestClient(app)

    r_pre = client.get("/api/mathlab/robotics/presets")
    assert r_pre.status_code == 200, r_pre.text
    presets = r_pre.json()["presets"]
    ids = {p["id"] for p in presets}
    assert {"arm_6dof_ur_mini", "arm_4dof_scara", "leg_3dof_quadruped", "leg_5dof_biped"}.issubset(ids)

    # 1) Full 6-DOF pose IK (position + orientation) on UR-Mini
    ur = next(p for p in presets if p["id"] == "arm_6dof_ur_mini")
    r_ik = client.post(
        "/api/mathlab/robotics/ik",
        json={
            "dh_links": ur["dh_links"],
            "target_pos_m": [0.30, 0.14, 0.24],
            "target_rpy_deg": [180.0, 0.0, 25.0],
            "solve_orientation": True,
        },
    )
    assert r_ik.status_code == 200, r_ik.text
    dik = r_ik.json()
    assert dik["converged"] is True, dik
    assert dik["pos_err_mm"] < 1.5, dik
    assert dik["ori_err_deg"] < 2.0, dik
    assert len(dik["joint_positions"]) == 7

    # 1b) Real-time FK endpoint verification (returns 4x4 SE(3) matrix & joint axes)
    r_fk = client.post(
        "/api/mathlab/robotics/fk",
        json={"dh_links": ur["dh_links"], "q_rad": dik["q_rad"]},
    )
    assert r_fk.status_code == 200, r_fk.text
    dfk = r_fk.json()
    assert len(dfk["joint_positions"]) == 7
    assert len(dfk["ee_matrix"]) == 4 and len(dfk["ee_matrix"][0]) == 4
    assert len(dfk["joint_axes"]) == 6

    # 2) Multi-waypoint quintic trajectory + coupled RNEA + 4-target firmware codegen (6-DOF Arm)
    r_plan = client.post(
        "/api/mathlab/robotics/plan",
        json={
            "name": ur["name"],
            "dh_links": ur["dh_links"],
            "waypoints": ur["waypoints"],
            "space": "joint",
            "solve_orientation": True,
            "payload_kg": 0.45,
            "dt_s": 0.05,
        },
    )
    assert r_plan.status_code == 200, r_plan.text
    dp = r_plan.json()
    assert dp["dof"] == 6
    assert dp["summary"]["overall_peak_torque_nm"] > 0.5
    assert set(["esp32_cpp", "stm32_c", "ros2_py", "matlab_m"]).issubset(dp["code"].keys())
    assert "HAL_TIM_PeriodElapsedCallback" in dp["code"]["stm32_c"]
    assert "rclpy" in dp["code"]["ros2_py"]
    assert "rigidBodyTree" in dp["code"]["matlab_m"]
    assert "xTaskCreatePinnedToCore" in dp["code"]["esp32_cpp"]

    # 3) Cartesian 3D trajectory on 3-DOF Quadruped Leg
    leg = next(p for p in presets if p["id"] == "leg_3dof_quadruped")
    r_leg = client.post(
        "/api/mathlab/robotics/plan",
        json={
            "name": leg["name"],
            "dh_links": leg["dh_links"],
            "waypoints": leg["waypoints"],
            "space": "cartesian",
            "solve_orientation": False,
            "payload_kg": 1.2,
            "dt_s": 0.05,
        },
    )
    assert r_leg.status_code == 200, r_leg.text
    assert r_leg.json()["summary"]["overall_peak_torque_nm"] > 0.5

    # 4) Native g++ compilation & SIL verification of generated STM32/C++ MIMO header
    r_fw = client.post(
        "/api/mathlab/robotics/verify-firmware",
        json={
            "stm32_header_code": dp["code"]["stm32_c"],
            "ref_frames": dp["frames"],
        },
    )
    assert r_fw.status_code == 200, r_fw.text
    dfw = r_fw.json()
    assert dfw["status"] == "PASSED", dfw
    assert dfw["max_err_mm"] < 0.5, dfw


def test_v6_gazebo_nav2_overhang_step_collision_and_bundle() -> None:
    """Verify full v6 robotics suite upgrades: Nav2 ZIP, FDM overhang, multi-body STEP, MoveIt avoidance, Tab 3 DH & bundle."""
    import base64
    import io
    import zipfile

    client = TestClient(app)

    # 1) Hardware registry includes real-world pro robotics parts
    hw_res = client.get("/api/registry/parts")
    assert hw_res.status_code == 200, hw_res.text
    raw_parts = hw_res.json().get("parts") or hw_res.json().get("items") or []
    hw_ids = {p["id"] for p in raw_parts} if isinstance(raw_parts, list) else set(raw_parts.keys())
    assert {"dynamixel_xl430_w250", "cubemars_ak60_6", "realsense_d435i", "lipo_4s_5000mah"}.issubset(hw_ids)

    # 2) Tab 7 export includes full ROS2 Nav2 + slam_toolbox + bringup.launch.py
    slam_res = client.post(
        "/api/slam/run",
        json={"preset_id": "office_corridor", "width_m": 6.0, "height_m": 5.0, "num_rays": 90},
    )
    assert slam_res.status_code == 200, slam_res.text
    exp_res = client.post(
        "/api/slam/export-map",
        json={"filename": "pytest_nav2_v6", "slam_result": slam_res.json()},
    )
    assert exp_res.status_code == 200, exp_res.text
    exp_data = exp_res.json()
    assert exp_data.get("nav2_included") is True
    zf = zipfile.ZipFile(io.BytesIO(base64.b64decode(exp_data["zip_base64"])))
    names = set(zf.namelist())
    assert {"nav2_params.yaml", "slam_toolbox_params.yaml", "bringup.launch.py"}.issubset(names)

    # 3) Tab 2 FDM overhang analyzer: flat box resting on bed has 0 overhang; floating roof triggers SUPPORT_NEEDED
    flat_verts = [
        0, 0, 0,  20, 0, 0,  20, 20, 0,  0, 20, 0,
        0, 0, 10, 20, 0, 10, 20, 20, 10, 0, 20, 10,
    ]
    flat_idx = [
        0, 2, 1, 0, 3, 2,  # bottom (z=0)
        4, 5, 6, 4, 6, 7,  # top (z=10)
    ]
    oh_ok = client.post("/api/cad/overhang-analysis", json={"vertices": flat_verts, "indices": flat_idx, "threshold_deg": 45})
    assert oh_ok.status_code == 200 and oh_ok.json()["needs_support"] is False

    roof_verts = [0, 0, 0,  0, 0, 10,  20, 0, 10,  20, 20, 10,  0, 20, 10]
    roof_idx = [1, 3, 2,  1, 4, 3]  # downward-facing roof at z=10
    oh_sup = client.post("/api/cad/overhang-analysis", json={"vertices": roof_verts, "indices": roof_idx, "threshold_deg": 45})
    assert oh_sup.status_code == 200 and oh_sup.json()["needs_support"] is True

    # 4) Tab 3 Multi-body ISO STEP export
    step_res = client.post(
        "/api/assembly/export-step",
        json={
            "filename": "pytest_v6",
            "items": [
                {"uid": "a", "name": "Chassis", "category": "frame", "pos_mm": [0, 0, 10], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 120, "width": 80, "height": 8}},
                {"uid": "b", "name": "Wheel", "category": "wheel", "pos_mm": [40, 45, 20], "rot_deg": [90, 0, 0], "dimensions_mm": {"length": 60, "width": 20, "height": 60}},
            ],
        },
    )
    assert step_res.status_code == 200, step_res.text
    step_bytes = base64.b64decode(step_res.json()["content_base64"])
    assert b"ISO-10303-21" in step_bytes[:128]
    Path(step_res.json()["path"]).unlink(missing_ok=True)

    # 5) Tab 5 MoveIt 3D obstacle avoidance + Tab 3 -> DH extraction
    ur = client.get("/api/mathlab/robotics/presets").json()["presets"][0]
    plan_av = client.post(
        "/api/mathlab/robotics/plan",
        json={
            "name": ur["name"],
            "dh_links": ur["dh_links"],
            "waypoints": [
                {"name": "A", "pos_m": [0.24, 0.08, 0.14], "rpy_deg": [180, 0, 0], "duration_s": 0.0},
                {"name": "B", "pos_m": [0.24, 0.30, 0.14], "rpy_deg": [180, 0, 0], "duration_s": 1.2},
            ],
            "obstacles_3d": [{"name": "Wall", "center_m": [0.24, 0.19, 0.14], "size_m": [0.16, 0.04, 0.22]}],
            "dt_s": 0.05,
        },
    )
    assert plan_av.status_code == 200, plan_av.text
    assert plan_av.json()["avoidance_rerouted"] is True

    dh_res = client.post(
        "/api/mathlab/robotics/from-assembly",
        json={
            "items": [
                {"name": "Base_Servo", "category": "actuator", "pos_mm": [0, 0, 60], "mass_g": 120},
                {"name": "Shoulder_Servo", "category": "actuator", "pos_mm": [160, 0, 120], "mass_g": 180},
                {"name": "Elbow_Servo", "category": "actuator", "pos_mm": [300, 40, 120], "mass_g": 110},
            ]
        },
    )
    assert dh_res.status_code == 200, dh_res.text
    assert len(dh_res.json()["dh_links"]) == 3

    # 6) Unified .robocad.zip project bundle
    b_res = client.post(
        "/api/project/export-bundle",
        json={"project_name": "pytest_bundle", "state_json": {"version": "5.0.0", "tabs": 7}},
    )
    assert b_res.status_code == 200, b_res.text
    bzf = zipfile.ZipFile(io.BytesIO(base64.b64decode(b_res.json()["content_base64"])))
    assert {"project_state.json", "README_MANIFEST.txt"}.issubset(bzf.namelist())
    Path(b_res.json()["path"]).unlink(missing_ok=True)
    for fp_key in ("zip_path", "pgm_path", "yaml_path", "sdf_path", "json_path", "nav2_path", "slam_toolbox_path", "launch_path"):
        if exp_data.get(fp_key):
            Path(exp_data[fp_key]).unlink(missing_ok=True)




















def test_v7_pcb_eda_kalman_dwa_cnc_hil_sensors_gdt() -> None:
    """Verify v6.0 production upgrades: ISO 286 GD&T, CNC CAM, Wind/HIL, Kalman/EKF, Sensors, DWA+Depth & Tab 8 PCB EDA."""
    import base64
    import io
    import zipfile

    client = TestClient(app)

    # 1) Tab 1: ISO 286 GD&T fit calculator
    gdt_res = client.get("/api/cad/iso286-fit", params={"nominal_mm": 8, "fit_code": "H7/k6", "iso2768_grade": "m"})
    assert gdt_res.status_code == 200, gdt_res.text
    gd = gdt_res.json()
    assert gd["hole"]["code"] == "H7" and gd["shaft"]["code"] == "k6"
    assert len(gd["gdt_callouts"]) == 4

    # 2) Tab 2: 3-axis CNC CAM G-code (.nc)
    cnc_res = client.post(
        "/api/cad/cnc-gcode",
        json={"length_mm": 90, "width_mm": 60, "thickness_mm": 4, "tool_dia_mm": 3, "material": "alu_6061", "holes": [{"x_mm": -30, "y_mm": -20, "diameter_mm": 3.2}]},
    )
    assert cnc_res.status_code == 200, cnc_res.text
    cd = cnc_res.json()
    assert "G21" in cd["gcode"] and "M30" in cd["gcode"]
    assert cd["stats"]["num_passes"] >= 2

    # 3) Tab 4: Aerodynamic wind/drag force + HIL Sim-vs-Real CSV compare
    sim_res = client.post(
        "/api/sim/run",
        json={
            "template_id": "4_wheel_rover",
            "duration_s": 0.6,
            "wind_mps": [6.0, 2.0, 0.0],
            "drag_coeff": 0.9,
        },
    )
    assert sim_res.status_code == 200, sim_res.text
    sd = sim_res.json()
    assert sd["sim_summary"]["peak_aero_drag_n"] > 0.0

    hil_res = client.post(
        "/api/sim/hil-compare",
        json={
            "sim_result": sd,
            "csv_text": "t_s,speed_mps,current_a\n0.0,0.0,0.3\n0.2,0.18,0.9\n0.4,0.32,1.1\n0.6,0.40,1.0",
        },
    )
    assert hil_res.status_code == 200, hil_res.text
    assert hil_res.json()["samples_compared"] == 4
    assert "friction_scale" in hil_res.json()["recommended_calibration"]

    # 4) Tab 5: Matrix Kalman & EKF sensor fusion + C++17 codegen
    k_presets = client.get("/api/mathlab/kalman/presets")
    assert k_presets.status_code == 200 and len(k_presets.json()["presets"]) == 3
    for pid in ("imu_attitude_ekf", "mobile_robot_ekf_2d", "motor_velocity_kf"):
        kr = client.post("/api/mathlab/kalman/simulate", json={"preset_id": pid})
        assert kr.status_code == 200, kr.text
        kd = kr.json()
        assert kd["metrics"]["rmse_ekf"] <= kd["metrics"]["rmse_raw"]
        assert "cpp_h" in kd["code"] and "python_py" in kd["code"]

    # 5) Tab 6: Sensor Auto-Ranking
    adv_res = client.post(
        "/api/advisor/recommend",
        json={"requirements": {"mission_profile": "navigation_slam"}},
    )
    assert adv_res.status_code == 200, adv_res.text
    ad = adv_res.json()
    assert len(ad["sensors_ranked"]) >= 3
    assert ad["recommended_bundle"]["sensor"] is not None

    # 6) Tab 7: DWA dynamic obstacle avoidance + RealSense depth matrix
    slam_res = client.post(
        "/api/slam/run",
        json={
            "preset_id": "open_arena_obstacles",
            "width_m": 6.0,
            "height_m": 6.0,
            "num_rays": 90,
            "enable_dwa": True,
            "dynamic_obstacles": [{"id": "d1", "label": "Dyn", "x": 3.0, "y": 1.1, "radius_m": 0.3, "vx": 0.3, "vy": 0.0, "patrol_span_m": 1.0}],
        },
    )
    assert slam_res.status_code == 200, slam_res.text
    sld = slam_res.json()
    assert sld["dwa_summary"]["enabled"] is True
    assert sld["depth_frame"]["rows"] == 18 and sld["depth_frame"]["cols"] == 48

    df_res = client.post(
        "/api/slam/depth-frame",
        json={"robot_pose": [1.5, 1.5, 0.0], "static_obstacles": sld["obstacles"], "cols": 32, "rows": 12},
    )
    assert df_res.status_code == 200 and len(df_res.json()["matrix"]) == 12

    # 7) Tab 8: PCB EDA (IPC-2221 + Auto-Schematic/Route + ERC/DRC + Gerber/KiCad/BOM/CPL ZIP)
    ipc_res = client.post("/api/pcb/ipc2221", json={"current_a": 6.0, "copper_oz": 1.0, "temp_rise_c": 20.0, "length_mm": 60.0})
    assert ipc_res.status_code == 200 and ipc_res.json()["recommended_width_mm"] > 1.0

    pcb_res = client.post("/api/pcb/from-assembly", json={"preset_id": "rover_esp32_dual_motor"})
    assert pcb_res.status_code == 200, pcb_res.text
    pcb_doc = pcb_res.json()
    assert len(pcb_doc["components"]) >= 10
    assert len(pcb_doc["tracks"]) >= 10
    assert len(pcb_doc["vias"]) >= 1
    assert "erc_drc" in pcb_doc

    exp_res = client.post("/api/pcb/export-pack", json={"doc": pcb_doc, "filename": "pytest_pcb_v6"})
    assert exp_res.status_code == 200, exp_res.text
    ed = exp_res.json()
    zf = zipfile.ZipFile(io.BytesIO(base64.b64decode(ed["content_base64"])))
    names = set(zf.namelist())
    assert {
        "gerber/F_Cu.gbr",
        "gerber/B_Cu.gbr",
        "gerber/Edge_Cuts.gbr",
        "gerber/drill.drl",
        "kicad/board.kicad_pcb",
        "kicad/schematic.kicad_sch",
        "pcba/BOM_JLCPCB.csv",
        "pcba/CPL_PickAndPlace.csv",
    }.issubset(names)
    assert b"%FSLAX46Y46*%" in zf.read("gerber/F_Cu.gbr")
    assert b"M48" in zf.read("gerber/drill.drl")
    assert b"(kicad_pcb" in zf.read("kicad/board.kicad_pcb")
    Path(ed["path"]).unlink(missing_ok=True)


def test_v8_tab2_curved_wall_face_extrude_and_3d_to_2d_dxf() -> None:
    """Verify Tab 2 standalone curved_wall spline extrusion, CUSTOM 3D face boss, and universal 3D->2D 3-view+3D DXF export."""
    client = TestClient(app)

    sketches = [
        {
            "id": "sk_curve",
            "name": "Curved Wall XY",
            "plane": "XY",
            "entities": [
                {
                    "id": "cw1",
                    "type": "curved_wall",
                    "op": "add",
                    "points": [[-40, 0], [-15, 22], [15, -18], [40, 12]],
                    "thickness_mm": 5.0,
                }
            ],
        },
        {
            "id": "sk_face_boss",
            "name": "Boss on Custom Face",
            "plane": "CUSTOM",
            "plane_origin": [0, 0, 24],
            "plane_normal": [0, 0, 1],
            "entities": [
                {"id": "c1", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": 8.0}
            ],
        },
    ]
    features = [
        {
            "id": "f1",
            "name": "Extrude Curved Wall",
            "type": "extrude_boss",
            "sketch_id": "sk_curve",
            "plane": "XY",
            "height_mm": 24.0,
            "z_offset_mm": 0.0,
            "symmetric": False,
        },
        {
            "id": "f2",
            "name": "Face Boss",
            "type": "extrude_boss",
            "sketch_id": "sk_face_boss",
            "plane": "CUSTOM",
            "custom_origin": [0, 0, 24],
            "custom_normal": [0, 0, 1],
            "height_mm": 10.0,
            "z_offset_mm": 0.0,
            "symmetric": False,
        },
    ]

    res = client.post(
        "/api/cad/build-model",
        json={"sketches": sketches, "features": features, "material_id": "PETG_Tough", "infill": 0.4},
    )
    assert res.status_code == 200, res.text
    cad = res.json()
    assert not cad.get("empty")
    assert len(cad["vertices"]) >= 30 and len(cad["indices"]) >= 30
    assert cad["physics"]["volume_cm3"] > 1.0
    assert len(cad["face_metadata"]) >= 4

    # 3D -> 2D Technical Drawing (3 orthographic views + isometric 3D)
    td_res = client.post(
        "/api/cad/technical-drawing",
        json={"vertices": cad["vertices"], "indices": cad["indices"]},
    )
    assert td_res.status_code == 200, td_res.text
    td = td_res.json()
    assert {"top_xy", "front_xz", "side_yz"}.issubset(td["views"].keys())
    assert "iso_3d" in td

    # Universal 3D -> 2D 1:1 AutoCAD DXF export
    dxf_res = client.post(
        "/api/cad/export-3view-dxf-mesh",
        json={
            "vertices": cad["vertices"],
            "indices": cad["indices"],
            "part_name": "pytest_curved_wall",
            "drawing_code": "V8-01",
            "tolerance_note": "ISO 2768-mK",
        },
    )
    assert dxf_res.status_code == 200, dxf_res.text
    dx = dxf_res.json()
    assert "VISIBLE_EDGES" in dx["dxf_content"]
    assert "ISO_3D" in dx["dxf_content"]
    assert "TITLEBLOCK" in dx["dxf_content"]
    Path(dx["path"]).unlink(missing_ok=True)


def test_v9_tab4_aerodynamic_wind_tunnel_and_summary() -> None:
    """Verify Tab 4 Wind Tunnel CFD analysis, Reynolds/tip-over metrics, 3D streamlines, and sim_summary.aero_report."""
    client = TestClient(app)

    wt_res = client.post(
        "/api/sim/wind-tunnel",
        json={
            "dims_mm": [260, 190, 130],
            "mass_kg": 1.6,
            "wind_mps": [-14.0, 4.0, 0.0],
            "robot_speed_mps": 0.6,
            "air_density": 1.225,
            "drag_coeff": 0.85,
            "lift_coeff": -0.2,
        },
    )
    assert wt_res.status_code == 200, wt_res.text
    wt = wt_res.json()
    assert wt["reynolds_number"] > 10000
    assert wt["dynamic_pressure_pa"] > 50
    assert wt["drag_force_n"] > 0.5
    assert wt["critical_tip_wind_mps"] > 1.0
    assert len(wt["streamlines"]) == 18

    sim_res = client.post(
        "/api/sim/run",
        json={
            "template_id": "4_wheel_rover",
            "duration_s": 0.5,
            "wind_mps": [-10.0, 0.0, 0.0],
            "drag_coeff": 0.85,
        },
    )
    assert sim_res.status_code == 200, sim_res.text
    aero = sim_res.json()["sim_summary"]["aero_report"]
    assert aero["drag_force_n"] > 0.0 and aero["reynolds_number"] > 5000


def test_v10_tab1_manual_annotations_dxf() -> None:
    """Verify Tab 1 Paperspace manual linear dimensions & ISO 1101 GD&T callouts export into DXF layers."""
    client = TestClient(app)
    cad_res = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [{"id": "s1", "entities": [{"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40}]}],
            "features": [{"id": "f1", "type": "extrude_boss", "sketch_id": "s1", "height_mm": 12}],
        },
    )
    assert cad_res.status_code == 200
    cad = cad_res.json()
    dxf_res = client.post(
        "/api/cad/export-3view-dxf-mesh",
        json={
            "vertices": cad["vertices"],
            "indices": cad["indices"],
            "part_name": "pytest_paperspace",
            "manual_annotations": [
                {"kind": "dim_linear", "viewKey": "front_xz", "p1": [-20, 0], "p2": [20, 0], "label": "H7/g6"},
                {"kind": "gdt_callout", "viewKey": "top_xy", "p1": [0, 0], "label": "[POS | 0.05 | A | B]"},
            ],
        },
    )
    assert dxf_res.status_code == 200, dxf_res.text
    content = dxf_res.json()["dxf_content"]
    assert "MANUAL_DIM" in content
    assert "GDT_CALLOUT" in content
    assert "H7/g6" in content
    Path(dxf_res.json()["path"]).unlink(missing_ok=True)


def test_v10_tab2_rib_revolve_cut_draft_and_involute_gear() -> None:
    """Verify Tab 2 SolidWorks Pro features: draft_angle_deg, rib, revolve_cut, and mathematical ISO involute gear."""
    client = TestClient(app)
    # 1. Extrude with draft + rib + revolve_cut
    res1 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {"id": "s1", "entities": [{"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40}]},
                {"id": "s_cut", "entities": [{"id": "c1", "type": "rect", "op": "add", "x": 16, "y": 6, "width": 3, "height": 3}]},
            ],
            "features": [
                {"id": "f1", "type": "extrude_boss", "sketch_id": "s1", "height_mm": 14, "draft_angle_deg": 3.0},
                {"id": "f2", "type": "rib", "x1_mm": -20, "y1_mm": 0, "x2_mm": 20, "y2_mm": 0, "thickness_mm": 3.5, "height_mm": 12, "z_base_mm": 14, "gusset": True},
                {"id": "f3", "type": "revolve_cut", "sketch_id": "s_cut", "revolve_axis": "Z", "angle_deg": 360},
            ],
        },
    )
    assert res1.status_code == 200, res1.text
    d1 = res1.json()
    assert not d1["empty"]
    assert all(f["status"] == "OK" for f in d1["feature_log"]), d1["feature_log"]

    # 2. Mathematical ISO involute spur gear
    res2 = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [],
            "features": [
                {
                    "id": "g1",
                    "type": "gear_involute",
                    "module_mm": 2.0,
                    "teeth": 16,
                    "pressure_angle_deg": 20,
                    "thickness_mm": 8,
                    "bore_d_mm": 6,
                    "hub_d_mm": 14,
                    "hub_h_mm": 4,
                    "keyway_w_mm": 2.0,
                }
            ],
        },
    )
    assert res2.status_code == 200, res2.text
    d2 = res2.json()
    assert not d2["empty"]
    assert d2["feature_log"][0]["status"] == "OK"
    assert d2["physics"]["dimensions_mm"][0] > 34.0


def test_v10_tab3_multi_constraint_mate_solver() -> None:
    """Verify Tab 3 Gauss-Seidel multi-constraint Mate Solver aligns coincident/concentric/distance/revolute parts."""
    client = TestClient(app)
    res = client.post(
        "/api/assembly/solve-mates",
        json={
            "parts": [
                {"uid": "base", "pos_mm": [0, 0, 0], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 100, "width": 80, "height": 10}},
                {"uid": "cover", "pos_mm": [15, -12, 40], "rot_deg": [0, 0, 0], "dimensions_mm": {"length": 100, "width": 80, "height": 6}},
            ],
            "mates": [
                {"id": "m1", "parentUid": "base", "childUid": "cover", "kind": "concentric", "axis": "Z"},
                {"id": "m2", "parentUid": "base", "childUid": "cover", "kind": "coincident", "axis": "Z", "offset_mm": 0},
            ],
        },
    )
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["residual_mm"] < 0.01
    cover = next(p for p in out["solved_parts"] if p["uid"] == "cover")
    assert abs(cover["pos_mm"][0]) < 0.01 and abs(cover["pos_mm"][1]) < 0.01
    assert abs(cover["pos_mm"][2] - 8.0) < 0.01


def test_v10_tab4_lbm_navier_stokes_cfd_field() -> None:
    """Verify Tab 4 vectorized LBM D2Q9 Navier-Stokes CFD solver returns valid velocity, Cp, vorticity & Cd."""
    client = TestClient(app)
    res = client.post(
        "/api/sim/wind-tunnel",
        json={
            "dims_mm": [240, 180, 120],
            "mass_kg": 1.8,
            "wind_mps": [-12.0, 0.0, 0.0],
            "robot_speed_mps": 0.5,
            "body_profile": "rover",
            "run_lbm_cfd": True,
        },
    )
    assert res.status_code == 200, res.text
    cfd = res.json()["cfd_field"]
    assert cfd is not None
    assert cfd["nx"] == 96 and cfd["ny"] == 40
    assert len(cfd["speed_field"]) == 40 and len(cfd["speed_field"][0]) == 96
    assert 0.2 <= cfd["lbm_cd"] <= 2.5
    assert cfd["max_speed_ratio"] > 0.8


def test_v10_tab6_pareto_frontier_optimizer() -> None:
    """Verify Tab 6 Pareto Frontier optimizer produces non-dominated configs and 4 highlight labels."""
    client = TestClient(app)
    res = client.post(
        "/api/advisor/recommend",
        json={"requirements": {"target_safety_factor": 1.4, "target_runtime_min": 25}},
    )
    assert res.status_code == 200, res.text
    pf = res.json()["pareto_frontier"]
    assert pf["total_evaluated"] >= 4
    assert pf["pareto_count"] >= 1
    assert pf["highlights"]["balanced"] is not None
    assert pf["highlights"]["cheapest"] is not None


def test_v10_tab8_4layer_impedance_and_astar_router() -> None:
    """Verify Tab 8 IPC-2141 impedance calculator, 4-layer Grid A* router & 4-layer Gerber/KiCad export."""
    client = TestClient(app)
    imp = client.post(
        "/api/pcb/impedance",
        json={"target_z_ohm": 90.0, "mode": "diff_microstrip", "layer_count": 4, "copper_oz": 1.0},
    )
    assert imp.status_code == 200, imp.text
    idata = imp.json()
    assert abs(idata["achieved_z_ohm"] - 90.0) < 10.0
    assert idata["recommended_width_mm"] >= 0.1

    pcb = client.post("/api/pcb/from-assembly", json={"preset_id": "rover_esp32_dual_motor"})
    assert pcb.status_code == 200
    doc = pcb.json()
    doc["layer_count"] = 4
    routed = client.post("/api/pcb/route-and-check", json={"doc": doc})
    assert routed.status_code == 200, routed.text
    rdoc = routed.json()
    assert rdoc["layer_count"] == 4
    assert "In1.Cu" in rdoc["layers"] and "In2.Cu" in rdoc["layers"]
    assert len(rdoc["tracks"]) > 10

    exp = client.post("/api/pcb/export-pack", json={"doc": rdoc, "filename": "pytest_4layer"})
    assert exp.status_code == 200, exp.text
    files = exp.json()["files"]
    assert "gerber/In1_Cu_GND.g2l" in files and "gerber/In2_Cu_PWR.g3l" in files
    Path(exp.json()["path"]).unlink(missing_ok=True)


def test_v11_tab4_builtin_onnx_zoo_microduck_balancer_go2() -> None:
    """Verify Tab 4 built-in real .onnx Policy Zoo runs on MicroDuck, 2-Wheel Balancer, Orion/Go2 & Rover."""
    client = TestClient(app)

    pol_res = client.get("/api/sim/policies")
    assert pol_res.status_code == 200, pol_res.text
    pols = pol_res.json()["policies"]
    by_id = {p["id"]: p for p in pols}
    for pid in ("microduck_rl_walk", "balancer_2wheel_pid", "orion_go2_trot", "rover_4wheel_vel_track"):
        assert pid in by_id, f"Missing built-in ONNX policy: {pid}"
        assert by_id[pid]["format"] == "onnx"
        assert by_id[pid]["runtime_ready"] is True
        assert by_id[pid]["builtin"] is True
        # Download endpoint serves real binary ONNX
        dl = client.get(f"/api/sim/policies/{pid}/download")
        assert dl.status_code == 200 and len(dl.content) > 200

    # Run genuine onnxruntime inference inside MuJoCo for all 4 robot archetypes
    for pid, tpl in (
        ("microduck_rl_walk", "microduck_official"),
        ("balancer_2wheel_pid", "2_wheel_balancer"),
        ("orion_go2_trot", "orion_quadruped"),
        ("rover_4wheel_vel_track", "4_wheel_rover"),
    ):
        sim_res = client.post(
            "/api/sim/run",
            json={
                "template_id": tpl,
                "controller": "onnx_runner",
                "policy_id": pid,
                "duration_s": 0.45,
            },
        )
        assert sim_res.status_code == 200, f"{pid}/{tpl}: {sim_res.text}"
        pr = sim_res.json()["policy_runtime_info"]
        assert pr["mode"] == "onnxruntime", pr
        assert pr["inferences_count"] > 0, pr


def test_v11_tab7_slam_onnx_and_python_algorithm_verification() -> None:
    """Verify Tab 7 SLAM built-in .onnx & .py algorithms, custom .py upload/eval/delete & benchmark."""
    client = TestClient(app)

    res = client.get("/api/slam/policies")
    assert res.status_code == 200, res.text
    by_id = {p["id"]: p for p in res.json()["policies"]}
    for pid in ("nav_lidar_ppo", "algo_vfh_plus", "algo_potential_field", "algo_pure_pursuit_safety"):
        assert pid in by_id

    # Download real nav_lidar_ppo.onnx
    dl = client.get("/api/slam/policies/nav_lidar_ppo/download")
    assert dl.status_code == 200 and len(dl.content) > 500

    # Evaluate built-in ONNX reactive policy
    ev_onnx = client.post(
        "/api/slam/evaluate-policy",
        json={
            "policy_id": "nav_lidar_ppo",
            "width_m": 8.0,
            "height_m": 8.0,
            "obstacles": [{"x": 3.0, "y": 3.0, "w": 1.0, "h": 1.0}],
            "start_pose": [1.0, 1.0, 0.4],
            "goal": [6.5, 6.5],
            "max_time_s": 14.0,
        },
    )
    assert ev_onnx.status_code == 200, ev_onnx.text
    assert ev_onnx.json()["runtime_backend"] == "onnxruntime"
    assert len(ev_onnx.json()["frames"]) > 5

    # Upload custom Python navigation algorithm, evaluate it, then delete it
    custom_code = (
        "import math\n"
        "def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):\n"
        "    x, y, yaw = pose\n"
        "    gx, gy = goal\n"
        "    b = math.atan2(math.sin(math.atan2(gy-y, gx-x)-yaw), math.cos(math.atan2(gy-y, gx-x)-yaw))\n"
        "    return 0.65, max(-1.5, min(1.5, b * 2.0))\n"
    )
    up = client.post(
        "/api/slam/policies/upload",
        json={"filename": "pytest_nav.py", "code_text": custom_code, "name": "pytest_nav"},
    )
    assert up.status_code == 200, up.text
    ev_py = client.post(
        "/api/slam/evaluate-policy",
        json={
            "policy_id": "pytest_nav",
            "width_m": 8.0,
            "height_m": 8.0,
            "obstacles": [],
            "start_pose": [1.0, 1.0, 0.0],
            "goal": [4.0, 1.0],
            "max_time_s": 10.0,
        },
    )
    assert ev_py.status_code == 200, ev_py.text
    assert ev_py.json()["metrics"]["goal_reached"] is True
    assert client.delete("/api/slam/policies/pytest_nav").status_code == 200

    # Benchmark all built-in SLAM controllers together
    bench = client.post(
        "/api/slam/benchmark",
        json={
            "width_m": 8.0,
            "height_m": 8.0,
            "obstacles": [{"x": 3.0, "y": 3.0, "w": 1.0, "h": 1.0}],
            "start_pose": [1.0, 1.0, 0.4],
            "goal": [6.5, 6.5],
            "max_time_s": 18.0,
        },
    )
    assert bench.status_code == 200, bench.text
    assert bench.json()["count"] >= 4
    assert bench.json()["rankings"][0]["score_0_100"] >= 70.0


def test_v12_rust_native_acceleration_and_speedup() -> None:
    """Verify Hybrid Rust Native Compute DLL (`robocad_rust_core.dll`) accelerates Tab 4, Tab 7 & Tab 8."""
    client = TestClient(app)

    acc = client.get("/api/system/accel")
    assert acc.status_code == 200, acc.text
    adata = acc.json()
    assert adata["available"] is True, adata
    assert adata["abi_version"] == 720
    assert adata["cpu_threads"] >= 1

    # Tab 4 high-res LBM D2Q9 CFD (160x64 x 240 steps) via multi-threaded Rust
    cfd_res = client.post(
        "/api/sim/wind-tunnel",
        json={
            "dims_mm": [240, 180, 120],
            "mass_kg": 1.8,
            "wind_mps": [-12.0, 0.0, 0.0],
            "robot_speed_mps": 0.5,
            "body_profile": "rover",
            "run_lbm_cfd": True,
            "cfd_resolution": "high",
        },
    )
    assert cfd_res.status_code == 200, cfd_res.text
    cfd = cfd_res.json()["cfd_field"]
    assert cfd["solver_backend"] == "rust_native_mt"
    assert cfd["nx"] == 160 and cfd["ny"] == 64
    assert 0.2 <= cfd["lbm_cd"] <= 2.5

    # Tab 8 PCB A* router via native Rust
    pcb = client.post("/api/pcb/from-assembly", json={"preset_id": "rover_esp32_dual_motor"})
    assert pcb.status_code == 200
    assert pcb.json()["router_backend"] == "rust_astar_native"
    assert len(pcb.json()["tracks"]) > 10

    # Tab 7 SLAM raycaster via native Rust
    ev = client.post(
        "/api/slam/evaluate-policy",
        json={
            "policy_id": "algo_potential_field",
            "width_m": 8.0,
            "height_m": 8.0,
            "obstacles": [{"x": 3.0, "y": 3.0, "w": 1.0, "h": 1.0}],
            "start_pose": [1.0, 1.0, 0.4],
            "goal": [6.5, 6.5],
            "max_time_s": 16.0,
        },
    )
    assert ev.status_code == 200, ev.text
    assert ev.json()["raycast_backend"] == "rust_native"

    # Real benchmark: Rust vs NumPy/Python LBM D2Q9
    bm = client.post("/api/system/benchmark-rust")
    assert bm.status_code == 200, bm.text
    bdata = bm.json()
    assert bdata["rust_available"] is True
    assert bdata["lbm_speedup_x"] > 1.5, bdata
    assert bdata["astar_path_len"] > 50


def test_v13_tab1_2d_boolean_trim_and_tab2_3d_multibody_combine() -> None:
    """Verify Tab 1 OpenCascade 2D Face Boolean/Trim and Tab 2 3D Multi-Body & Boolean Combine."""
    client = TestClient(app)

    # 1. Overlapping 2D rectangles: each 50x40 = 2000 mm^2; overlap = 20x40 = 800 mm^2
    rect_left = {"id": "r1", "type": "rect", "op": "add", "x": -15, "y": 0, "width": 50, "height": 40}
    rect_right = {"id": "r2", "type": "rect", "op": "add", "x": 15, "y": 0, "width": 50, "height": 40}

    def _extruded_vol_cm3(entities: list[dict[str, Any]], h: float = 10.0) -> float:
        r = client.post(
            "/api/cad/build-model",
            json={
                "sketches": [{"id": "sk1", "name": "S", "entities": entities}],
                "features": [{"id": "f1", "type": "extrude_boss", "sketch_id": "sk1", "plane": "XY", "height_mm": h}],
                "material_id": "PLA_Standard",
                "infill": 1.0,
            },
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert not d.get("empty"), d.get("feature_log")
        assert all(l["status"] == "OK" for l in d["feature_log"]), d["feature_log"]
        return float(d["physics"]["volume_cm3"])

    # Union -> 3200 mm^2 * 10 mm = 32.0 cm^3
    u_res = client.post("/api/cad/sketch-boolean", json={"entities": [rect_left, rect_right], "operation": "union"})
    assert u_res.status_code == 200 and u_res.json()["ok"], u_res.text
    assert abs(_extruded_vol_cm3(u_res.json()["entities"]) - 32.0) < 0.6

    # Intersect -> 800 mm^2 * 10 mm = 8.0 cm^3
    i_res = client.post("/api/cad/sketch-boolean", json={"entities": [rect_left, rect_right], "operation": "intersect"})
    assert i_res.status_code == 200 and i_res.json()["ok"], i_res.text
    assert abs(_extruded_vol_cm3(i_res.json()["entities"]) - 8.0) < 0.4

    # Subtract -> 1200 mm^2 * 10 mm = 12.0 cm^3
    s_res = client.post(
        "/api/cad/sketch-boolean",
        json={"entities": [rect_left, rect_right], "operation": "subtract", "target_ids": ["r1", "r2"]},
    )
    assert s_res.status_code == 200 and s_res.json()["ok"], s_res.text
    assert abs(_extruded_vol_cm3(s_res.json()["entities"]) - 12.0) < 0.5

    # XOR (cut overlapping middle!) -> 2400 mm^2 * 10 mm = 24.0 cm^3
    x_res = client.post("/api/cad/sketch-boolean", json={"entities": [rect_left, rect_right], "operation": "xor"})
    assert x_res.status_code == 200 and x_res.json()["ok"], x_res.text
    assert abs(_extruded_vol_cm3(x_res.json()["entities"]) - 24.0) < 0.8

    # Trim middle overlap by clicking [0, 0] -> carves out middle (24.0 cm^3)
    tm_res = client.post(
        "/api/cad/sketch-boolean",
        json={"entities": [rect_left, rect_right], "operation": "trim_region", "click_point": [0, 0]},
    )
    assert tm_res.status_code == 200 and tm_res.json()["ok"], tm_res.text
    assert abs(_extruded_vol_cm3(tm_res.json()["entities"]) - 24.0) < 0.8

    # Trim right protruding wing by clicking [30, 0] -> leaves rect_left (2000 mm^2 -> 20.0 cm^3)
    tw_res = client.post(
        "/api/cad/sketch-boolean",
        json={"entities": [rect_left, rect_right], "operation": "trim_region", "click_point": [30, 0]},
    )
    assert tw_res.status_code == 200 and tw_res.json()["ok"], tw_res.text
    assert abs(_extruded_vol_cm3(tw_res.json()["entities"]) - 20.0) < 0.8

    # 2. Tab 2 SolidWorks 3D orthogonal Intersect (XY extrude & XZ extrude)
    # XY rect: 60x40 extruded z in [0, 40]; XZ rect: centered (0, 20) width 40 height 30 extruded y in [-30, 30]
    # Intersection volume = 40 * 40 * 30 = 48000 mm^3 = 48.0 cm^3
    int_3d = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [
                {"id": "sk_xy", "name": "Top", "entities": [{"id": "e1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40}]},
                {"id": "sk_xz", "name": "Front", "entities": [{"id": "e2", "type": "rect", "op": "add", "x": 0, "y": 20, "width": 40, "height": 30}]},
            ],
            "features": [
                {"id": "f1", "type": "extrude_boss", "sketch_id": "sk_xy", "plane": "XY", "height_mm": 40},
                {"id": "f2", "type": "extrude_boss", "sketch_id": "sk_xz", "plane": "XZ", "height_mm": 60, "symmetric": True, "boolean_op": "intersect"},
            ],
            "material_id": "PLA_Standard",
            "infill": 1.0,
        },
    )
    assert int_3d.status_code == 200, int_3d.text
    id3 = int_3d.json()
    assert not id3.get("empty") and all(l["status"] == "OK" for l in id3["feature_log"]), id3["feature_log"]
    assert abs(float(id3["physics"]["volume_cm3"]) - 48.0) < 1.0

    # 3. Tab 2 Multi-body (new_body) + boolean_combine (subtract & xor)
    # Body1: 50x40x10 = 20 cm^3 centered (-15, 0, 5)
    # Body2: 50x40x10 = 20 cm^3 centered (+15, 0, 5), overlap = 20x40x10 = 8 cm^3
    for cop, expected_cm3 in (("subtract", 12.0), ("xor", 24.0)):
        mb_res = client.post(
            "/api/cad/build-model",
            json={
                "sketches": [
                    {"id": "s_a", "name": "A", "entities": [{"id": "a1", "type": "rect", "op": "add", "x": -15, "y": 0, "width": 50, "height": 40}]},
                    {"id": "s_b", "name": "B", "entities": [{"id": "b1", "type": "rect", "op": "add", "x": 15, "y": 0, "width": 50, "height": 40}]},
                ],
                "features": [
                    {"id": "f_a", "type": "extrude_boss", "sketch_id": "s_a", "plane": "XY", "height_mm": 10, "body_name": "Body1"},
                    {"id": "f_b", "type": "extrude_boss", "sketch_id": "s_b", "plane": "XY", "height_mm": 10, "boolean_op": "new_body", "body_name": "Body2"},
                    {"id": "f_c", "type": "boolean_combine", "combine_op": cop, "target_body": "Body1", "tool_body": "Body2"},
                ],
                "material_id": "PLA_Standard",
                "infill": 1.0,
            },
        )
        assert mb_res.status_code == 200, mb_res.text
        md = mb_res.json()
        assert not md.get("empty") and all(l["status"] == "OK" for l in md["feature_log"]), md["feature_log"]
        assert abs(float(md["physics"]["volume_cm3"]) - expected_cm3) < 0.8


def test_v14_cad_topology_line_arc_trim_extend_regions_helix_convert_entities() -> None:
    """Verify AutoCAD planar topology (BOPAlgo_Splitter), Line/Arc extrusion, Power-Trim, Extend, Regions, Helix, Convert Entities & Cross-Part Combine."""
    client = TestClient(app)

    # 1. Mixed overlapping sketch: rect + circle + open line + 3-pt arc + construction centerline
    mixed_ents = [
        {"id": "r1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40},
        {"id": "c1", "type": "circle", "op": "add", "x": 20, "y": 0, "radius": 25},
        {"id": "l1", "type": "line", "op": "add", "x": -40, "y": 0, "x2": 50, "y2": 0},
        {"id": "a1", "type": "arc", "op": "add", "x": -30, "y": 20, "xm": 0, "ym": 35, "x2": 30, "y2": 20},
        {"id": "cl", "type": "line", "op": "add", "x": 0, "y": -50, "x2": 0, "y2": 50, "construction": True},
    ]
    topo_res = client.post("/api/cad/sketch-topology", json={"entities": mixed_ents})
    assert topo_res.status_code == 200, topo_res.text
    td = topo_res.json()
    assert td["ok"] is True
    assert len(td["intersections"]) >= 4, td
    assert len(td["segments"]) >= 8, td
    assert len(td["regions"]) >= 4, td

    # 2. Power-Trim a single segment (top arch arc at [0, 35])
    trim_res = client.post(
        "/api/cad/sketch-trim-segment",
        json={"entities": mixed_ents, "click_point": [0, 35], "tol_mm": 6.0},
    )
    assert trim_res.status_code == 200 and trim_res.json()["ok"], trim_res.text
    assert trim_res.json()["trimmed_length_mm"] > 10.0

    # 3. AutoCAD Extend open line (-20,0)->(5,0) to vertical line at x=30
    ext_res = client.post(
        "/api/cad/sketch-extend",
        json={
            "entities": [
                {"id": "l_open", "type": "line", "op": "add", "x": -20, "y": 0, "x2": 5, "y2": 0},
                {"id": "l_wall", "type": "line", "op": "add", "x": 30, "y": -25, "x2": 30, "y2": 25},
            ],
            "click_point": [4, 0],
            "tol_mm": 15.0,
        },
    )
    assert ext_res.status_code == 200 and ext_res.json()["ok"], ext_res.text
    extended_l = next(e for e in ext_res.json()["entities"] if e["id"] == "l_open")
    assert abs(extended_l["x2"] - 30.0) < 0.1 and abs(extended_l["y2"] - 0.0) < 0.1

    # 4. Shaded Contour Region keep / delete
    reg_id0 = td["regions"][0]["id"]
    rk_res = client.post(
        "/api/cad/sketch-regions-apply",
        json={"entities": mixed_ents, "region_ids": [reg_id0], "mode": "keep"},
    )
    assert rk_res.status_code == 200 and rk_res.json()["ok"], rk_res.text
    assert rk_res.json()["region_count"] == 1

    # 5. Direct 3D extrusion of a closed D-shape made ONLY of open line + 3-pt arc + ignored construction line
    # Rect 40x20 + semicircle R=20 => area = 800 + 0.5*pi*400 = 1428.32 mm^2 * 10 = 14.28 cm^3
    d_ents = [
        {"id": "d_bot", "type": "line", "op": "add", "x": -20, "y": -20, "x2": 20, "y2": -20},
        {"id": "d_left", "type": "line", "op": "add", "x": -20, "y": -20, "x2": -20, "y2": 0},
        {"id": "d_right", "type": "line", "op": "add", "x": 20, "y": -20, "x2": 20, "y2": 0},
        {"id": "d_arc", "type": "arc", "op": "add", "x": -20, "y": 0, "xm": 0, "ym": 20, "x2": 20, "y2": 0},
        {"id": "d_ref", "type": "line", "op": "add", "x": 0, "y": -30, "x2": 0, "y2": 30, "construction": True},
    ]
    d_build = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [{"id": "sk_d", "name": "D", "entities": d_ents}],
            "features": [{"id": "f_d", "type": "extrude_boss", "sketch_id": "sk_d", "plane": "XY", "height_mm": 10}],
            "material_id": "PLA_Standard",
            "infill": 1.0,
        },
    )
    assert d_build.status_code == 200, d_build.text
    dd = d_build.json()
    assert not dd.get("empty") and all(l["status"] == "OK" for l in dd["feature_log"]), dd["feature_log"]
    assert abs(float(dd["physics"]["volume_cm3"]) - 14.28) < 0.8
    assert len(dd.get("bodies_metadata", [])) == 1

    # 6. SolidWorks Helix/Leadscrew Sweep (trapezoidal TR thread + core shaft)
    hx_build = client.post(
        "/api/cad/build-model",
        json={
            "sketches": [],
            "features": [
                {
                    "id": "f_hx",
                    "type": "helix_sweep",
                    "profile_shape": "trapezoidal",
                    "pitch_mm": 4.0,
                    "height_mm": 20.0,
                    "radius_mm": 6.0,
                    "profile_w_mm": 1.6,
                    "profile_h_mm": 1.5,
                    "add_core_shaft": True,
                }
            ],
            "material_id": "Aluminum_6061_T6",
        },
    )
    assert hx_build.status_code == 200, hx_build.text
    hd = hx_build.json()
    assert not hd.get("empty") and hd["feature_log"][0]["status"] == "OK", hd["feature_log"]
    assert float(hd["physics"]["volume_cm3"]) > 1.8

    # 7. Convert Entities (project 3D top face with M4 hole onto local 2D UV sketch)
    box_sk = [{"id": "sb", "name": "B", "entities": [{"id": "rb", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 60, "height": 40}]}]
    box_ft = [
        {"id": "fb", "type": "extrude_boss", "sketch_id": "sb", "plane": "XY", "height_mm": 10},
        {"id": "fh", "type": "hole_wizard", "thread_size": "M4", "hole_fit": "clearance_normal", "face": "top", "through_all": True, "points": [[0, 0]]},
    ]
    b_res = client.post("/api/cad/build-model", json={"sketches": box_sk, "features": box_ft, "material_id": "PLA_Standard"})
    assert b_res.status_code == 200
    top_face = max(b_res.json()["face_metadata"], key=lambda fm: fm["center_mm"][2])
    conv = client.post(
        "/api/cad/project-face",
        json={
            "sketches": box_sk,
            "features": box_ft,
            "face_id": top_face["face_id"],
            "origin": top_face["center_mm"],
            "normal": top_face["normal"],
        },
    )
    assert conv.status_code == 200 and conv.json()["ok"], conv.text
    assert len(conv.json()["entities"]) >= 2  # outer rect + inner hole loop!

    # 8. Cross-Part 3D Boolean Combine (box 60x40x10 = 24 cm^3 minus cylinder R=10 H=20 offset [0,0,-5] -> pi*1*1 = 3.14 cm^3 => ~20.86 cm^3)
    cp_res = client.post(
        "/api/cad/build-model",
        json={
            "sketches": box_sk,
            "features": [
                {"id": "fb", "type": "extrude_boss", "sketch_id": "sb", "plane": "XY", "height_mm": 10, "body_name": "BasePlate"},
                {
                    "id": "fcp",
                    "type": "boolean_combine",
                    "combine_op": "subtract",
                    "target_body": "BasePlate",
                    "tool_part_payload": {
                        "name": "PinTool",
                        "sketches": [{"id": "sp", "name": "C", "entities": [{"id": "cp", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": 10}]}],
                        "features": [{"id": "fp", "type": "extrude_boss", "sketch_id": "sp", "plane": "XY", "height_mm": 20}],
                        "offset_mm": [0, 0, -5],
                        "rot_deg": [0, 0, 0],
                    },
                },
            ],
            "material_id": "PLA_Standard",
            "infill": 1.0,
        },
    )
    assert cp_res.status_code == 200, cp_res.text
    cpd = cp_res.json()
    assert not cpd.get("empty") and all(l["status"] == "OK" for l in cpd["feature_log"]), cpd["feature_log"]
    assert abs(float(cpd["physics"]["volume_cm3"]) - 20.86) < 0.6
    assert cpd["bodies_metadata"][0]["name"] == "BasePlate"



