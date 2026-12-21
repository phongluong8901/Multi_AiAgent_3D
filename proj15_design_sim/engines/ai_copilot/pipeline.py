"""1-Prompt AI Full-Pipeline Orchestrator (Tabs 1 -> 7 End-to-End).

Allows a user to type a single command (e.g. "Lam cho toi con microduck" or
"Tao robot rover 4 banh mecanum chay SLAM trong kho") and automatically
generates/loads and validates outputs across all 7 tabs:
  Tab 1: 2D CAD & 3-View Technical Drawings
  Tab 2: 3D Solid B-Rep / STL Parts
  Tab 3: 3D Assembly & Wiring (+ optional rplidar_a1)
  Tab 4: MuJoCo 4-Block Dynamics Simulation (+ optional uploaded Colab policy)
  Tab 5: MathLab ODE / CARE LQR & Codegen (.m/.h/.py) + auto-deploy to Tab 4
  Tab 6: Auto Sizing Advisor (Motors / Batteries / Boards / Materials)
  Tab 7: 2D Map, LiDAR Self-Occlusion Check & Occupancy Grid SLAM
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from engines.ai_copilot.designer import generate_or_edit_design
from engines.assembly_engine.mate_system import load_robot_templates
from engines.assembly_engine.mjcf_loader import (
    load_generic_mjcf_template,
    load_official_microduck,
)
from engines.cad_kernel.hardware_shapes import load_hardware_registry
from engines.math_lab.solver import (
    MATH_PRESETS,
    run_math_simulation,
    save_deployed_controller,
)
from engines.sim_mujoco.policy_manager import load_policy_meta
from engines.sim_mujoco.simulator import (
    run_mujoco_simulation,
    run_native_mjcf_simulation,
    run_native_orion_simulation,
    scene_items_to_sim_assembly,
)
from engines.sizing_advisor.advisor import recommend_components_and_materials
from engines.slam_sandbox.slam_engine import run_slam_simulation


def _detect_archetype(prompt: str) -> str:
    low = (prompt or "").lower()
    if any(k in low for k in ("microduck", "micro duck", "robot vịt", "robot vit", "biped duck", "con vịt", "con vit")):
        return "microduck"
    if any(k in low for k in ("orion", "quadruped", "4 chân", "4 chan", "chó robot", "cho robot", "robot chó", "robot cho")):
        return "orion_quadruped"
    if any(k in low for k in ("tự cân bằng", "tu can bang", "balancer", "2 bánh", "2 banh", "inverted pendulum")):
        return "balancer_2w"
    if any(k in low for k in ("mecanum", "đa hướng", "da huong", "holonomic")):
        return "mecanum_rover"
    if any(k in low for k in ("rover", "xe robot", "4 bánh", "4 banh", "agv", "slam")):
        return "diff_rover"
    return "custom_cad"


def _detect_slam_preset(prompt: str) -> str:
    low = (prompt or "").lower()
    if any(k in low for k in ("kho", "warehouse", "kệ hàng", "ke hang", "mê cung", "maze")):
        return "warehouse_maze"
    if any(k in low for k in ("sân", "san", "arena", "ngoài trời", "mở", "open")):
        return "open_arena_obstacles"
    return "office_corridor"


def _lite_scene_items_for_slam(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    lite: list[dict[str, Any]] = []
    for it in items:
        lite.append(
            {
                "uid": it.get("uid", ""),
                "ref_id": it.get("ref_id", ""),
                "name": it.get("name", ""),
                "pos_mm": it.get("pos_mm", [0.0, 0.0, 0.0]),
                "dimensions_mm": it.get("dimensions_mm", {"length": 30.0, "width": 30.0, "height": 20.0}),
                "hidden": bool(it.get("hidden", False)),
            }
        )
    return lite


def run_full_7tab_pipeline(
    prompt: str,
    cfg: dict[str, Any],
    materials: dict[str, Any],
    parts_dir: Path,
    base_dir: Path,
    templates_dir: Path,
    controllers_dir: Path,
    policies_dir: Path,
    policy_id: str | None = None,
    history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Execute full 7-tab robotics co-design pipeline from one user prompt."""
    clean_prompt = (prompt or "").strip()
    if not clean_prompt:
        raise ValueError("Hãy nhập mô tả robot hoặc sản phẩm cần tạo xuyên suốt 7 Tab.")

    archetype = _detect_archetype(clean_prompt)
    slam_preset_id = _detect_slam_preset(clean_prompt)
    registry = load_hardware_registry(parts_dir)
    policy_meta = load_policy_meta(policies_dir, policy_id) if policy_id else None

    stages: list[dict[str, Any]] = []
    design_source = "ai_generated"
    ai_provider_used = str(cfg.get("provider") or "offline")
    ai_fallback_reason = ""
    official_payload: dict[str, Any] | None = None
    cad_design: dict[str, Any] | None = None
    project_name = f"pipeline_{archetype}"
    primary_part_physics: dict[str, Any] | None = None
    asm_items_for_downstream: list[dict[str, Any]] = []

    low_prompt = clean_prompt.lower()
    wants_lidar = any(k in low_prompt for k in ("lidar", "slam", "bản đồ", "ban do", "map", "radar"))

    # ---------- Stages 1, 2, 3: CAD 2D + Solid 3D + Assembly 3D ----------
    if archetype == "microduck":
        design_source = "official_mjcf"
        official_payload = load_official_microduck(str(base_dir), pose="STAND")
        project_name = "MicroDuck_Official_7Tab"
        # Optionally add RPLIDAR A1 above MicroDuck's head (~307 mm) if prompt asks for SLAM/LiDAR
        if wants_lidar and "rplidar_a1" in registry:
            hw = registry["rplidar_a1"]
            top_z = max(
                (float(it.get("pos_mm", [0, 0, 100])[2]) + float((it.get("dimensions_mm") or {}).get("height", 20)) * 0.5)
                for it in (official_payload.get("assemblyItems") or [])
            ) if official_payload.get("assemblyItems") else 307.0
            official_payload["assemblyItems"].append(
                {
                    "uid": "md_rplidar_addon",
                    "source": "hardware",
                    "ref_id": "rplidar_a1",
                    "name": "RPLIDAR A1 (Gắn nóc SLAM)",
                    "category": "sensor",
                    "pos_mm": [0.0, 0.0, round(top_z + 28.0, 1)],
                    "rot_deg": [0.0, 0.0, 0.0],
                    "dimensions_mm": hw.get("dimensions_mm", {"length": 55.6, "width": 55.6, "height": 41.3}),
                    "mass_g": 170.0,
                    "heat_w": 0.6,
                    "unit_price_usd": 99.0,
                    "color": "#0ea5e9",
                }
            )
        cad_parts = official_payload.get("cadParts") or []
        asm_items_for_downstream = official_payload.get("assemblyItems") or []
        if cad_parts:
            primary_part_physics = cad_parts[0].get("stlPhysics")
        stages.append(
            {
                "tab_index": 1,
                "tab_id": "cad_2d",
                "title": "Bản vẽ 2D & 3 mặt chiếu",
                "status": "PASS",
                "detail": f"Đã nạp {len(cad_parts)} chi tiết MicroDuck thật kèm 3 mặt chiếu & mặt cắt kỹ thuật.",
            }
        )
        stages.append(
            {
                "tab_index": 2,
                "tab_id": "solid_3d",
                "title": "Khối 3D STL/B-Rep",
                "status": "PASS",
                "detail": f"{len(cad_parts)} chi tiết STL chuẩn Pollen Robotics (giữ nguyên mesh gốc để chỉnh sửa/xuất).",
            }
        )
        stages.append(
            {
                "tab_index": 3,
                "tab_id": "assembly_3d",
                "title": "Lắp ghép 3D & Đi dây",
                "status": "PASS",
                "detail": f"{len(asm_items_for_downstream)} linh kiện STL thật + {len(official_payload.get('assemblyWires') or [])} dây dẫn (tư thế STAND).",
            }
        )
    elif archetype == "orion_quadruped":
        design_source = "official_mjcf"
        official_payload = load_generic_mjcf_template(str(base_dir), "orion_quadruped", pose="STAND")
        project_name = "Orion_Quadruped_7Tab"
        cad_parts = official_payload.get("cadParts") or []
        asm_items_for_downstream = official_payload.get("assemblyItems") or []
        if cad_parts:
            primary_part_physics = cad_parts[0].get("stlPhysics")
        stages.append(
            {
                "tab_index": 1,
                "tab_id": "cad_2d",
                "title": "Bản vẽ 2D & 3 mặt chiếu",
                "status": "PASS",
                "detail": f"Đã nạp {len(cad_parts)} chi tiết Orion Quadruped kèm 3 mặt chiếu sản xuất.",
            }
        )
        stages.append(
            {
                "tab_index": 2,
                "tab_id": "solid_3d",
                "title": "Khối 3D STL/B-Rep",
                "status": "PASS",
                "detail": f"{len(cad_parts)} chi tiết STL thật (gồm chassis_link 400mm & 4 chân 3-DOF).",
            }
        )
        stages.append(
            {
                "tab_index": 3,
                "tab_id": "assembly_3d",
                "title": "Lắp ghép 3D & Đi dây",
                "status": "PASS",
                "detail": f"{len(asm_items_for_downstream)} linh kiện + {len(official_payload.get('assemblyWires') or [])} dây nối (tích hợp LiDAR & Stereo Cam).",
            }
        )
    else:
        # Use configured AI provider; fall back gracefully to offline synthesizer if no API key/connection
        use_cfg = dict(cfg)
        prompt_for_cad = clean_prompt
        if archetype == "mecanum_rover" and "mecanum" not in low_prompt:
            prompt_for_cad += " robot rover 4 bánh mecanum ESP32 pin 2S"
        elif archetype == "diff_rover" and "rover" not in low_prompt:
            prompt_for_cad += " robot rover 4 bánh ESP32 pin 2S"
        try:
            cad_design = generate_or_edit_design(
                prompt=prompt_for_cad,
                cfg=use_cfg,
                materials=materials,
                parts_dir=parts_dir,
                mode="new_assembly" if archetype in ("mecanum_rover", "diff_rover", "balancer_2w") else "auto",
                history=history,
            )
        except Exception as exc:
            ai_fallback_reason = str(exc)
            ai_provider_used = "offline"
            print(f"[WARN] AI provider failed in pipeline ({exc}); falling back to offline parametric synthesizer.")
            off_cfg = {**use_cfg, "provider": "offline"}
            cad_design = generate_or_edit_design(
                prompt=prompt_for_cad,
                cfg=off_cfg,
                materials=materials,
                parts_dir=parts_dir,
                mode="new_assembly" if archetype in ("mecanum_rover", "diff_rover", "balancer_2w") else "auto",
                history=history,
            )

        project_name = str(cad_design.get("project_name") or project_name)
        asm_items_for_downstream = cad_design.get("assemblyItems") or []
        creport = cad_design.get("compile_report") or {}
        part_reps = creport.get("parts") or []
        if part_reps and part_reps[0].get("dims_mm"):
            primary_part_physics = {
                "dimensions_mm": part_reps[0]["dims_mm"],
                "mass_kg": round(float(part_reps[0].get("mass_g", 120.0)) / 1000.0, 4),
            }

        # Auto-mount RPLIDAR A1 when SLAM/LiDAR requested for rover and missing
        has_lidar = any("lidar" in f"{it.get('ref_id', '')} {it.get('name', '')}".lower() for it in asm_items_for_downstream)
        if wants_lidar and not has_lidar and "rplidar_a1" in registry and asm_items_for_downstream:
            hw = registry["rplidar_a1"]
            max_z = max(float(it.get("pos_mm", [0, 0, 40])[2]) + float((it.get("dimensions_mm") or {}).get("height", 20)) * 0.5 for it in asm_items_for_downstream)
            asm_items_for_downstream.append(
                {
                    "uid": "ai_rplidar_top",
                    "source": "hardware",
                    "ref_id": "rplidar_a1",
                    "name": "RPLIDAR A1 (SLAM)",
                    "category": "sensor",
                    "pos_mm": [0.0, 0.0, round(max_z + 25.0, 1)],
                    "rot_deg": [0.0, 0.0, 0.0],
                    "dimensions_mm": hw.get("dimensions_mm", {"length": 55.6, "width": 55.6, "height": 41.3}),
                    "mass_g": 170.0,
                    "heat_w": 0.6,
                    "unit_price_usd": 99.0,
                    "color": "#0ea5e9",
                }
            )
            cad_design["assemblyItems"] = asm_items_for_downstream

        all_ok = bool(creport.get("all_ok", False))
        stages.append(
            {
                "tab_index": 1,
                "tab_id": "cad_2d",
                "title": "Phác thảo & Bản vẽ 2D",
                "status": "PASS" if part_reps else "WARN",
                "detail": f"Đã sinh phác thảo 2D tham số cho {len(cad_design.get('parts') or [])} chi tiết.",
            }
        )
        stages.append(
            {
                "tab_index": 2,
                "tab_id": "solid_3d",
                "title": "Dựng khối 3D OpenCascade",
                "status": "PASS" if all_ok else "WARN",
                "detail": f"Biên dịch B-Rep {len(part_reps)} chi tiết ({'100% OK' if all_ok else 'có cảnh báo'}).",
            }
        )
        stages.append(
            {
                "tab_index": 3,
                "tab_id": "assembly_3d",
                "title": "Lắp ghép 3D & Đi dây",
                "status": "PASS" if asm_items_for_downstream else "WARN",
                "detail": (
                    f"{len(asm_items_for_downstream)} linh kiện & {len(cad_design.get('assemblyWires') or [])} dây điện."
                    if asm_items_for_downstream
                    else "Sản phẩm dạng chi tiết đơn — sẵn sàng ghép linh kiện ở Tab 3."
                ),
            }
        )

    # ---------- Stage 4: Tab 4 MuJoCo 4-Block Dynamics Simulation ----------
    templates = load_robot_templates(templates_dir)
    if archetype == "microduck":
        sim_result = run_native_mjcf_simulation(
            base_dir=base_dir,
            template_id="microduck_official",
            pose="STAND",
            duration_s=1.8,
            policy_meta=policy_meta,
        )
    elif archetype == "orion_quadruped":
        sim_result = run_native_orion_simulation(
            base_dir=base_dir,
            template_id="orion_quadruped",
            duration_s=1.4,
            policy_meta=policy_meta,
        )
    elif archetype == "balancer_2w":
        sim_result = run_mujoco_simulation(
            assembly=templates["2_wheel_balancer"],
            hardware_registry=registry,
            controller_name="onnx_runner" if policy_meta else "diff_drive",
            duration_s=1.5,
            policy_meta=policy_meta,
        )
    elif asm_items_for_downstream:
        asm_dict = scene_items_to_sim_assembly(asm_items_for_downstream, registry)
        sim_result = run_mujoco_simulation(
            assembly=asm_dict,
            hardware_registry=registry,
            controller_name="onnx_runner" if policy_meta else asm_dict.get("default_controller", "diff_drive"),
            duration_s=1.6,
            policy_meta=policy_meta,
        )
    else:
        sim_result = run_mujoco_simulation(
            assembly=templates["4_wheel_rover"],
            hardware_registry=registry,
            controller_name="diff_drive",
            duration_s=1.2,
            policy_meta=policy_meta,
        )

    ss = sim_result.get("sim_summary") or {}
    pri = sim_result.get("policy_runtime_info") or {}
    policy_note = f", policy={pri.get('mode')}" if pri else ""
    stages.append(
        {
            "tab_index": 4,
            "tab_id": "sim_4d",
            "title": "Mô phỏng MuJoCo 4-Block",
            "status": "PASS" if sim_result.get("solver_backend") == "mujoco" else "WARN",
            "detail": f"{sim_result.get('solver_backend')} ({ss.get('actuator_count', 0)} khớp, tilt max {ss.get('max_tilt_deg', 0)}°{policy_note}).",
        }
    )

    # ---------- Stage 5: Tab 5 MathLab Formula ODE / LQR & Codegen ----------
    preset_key = {
        "microduck": "joint_servo_pd",
        "orion_quadruped": "joint_servo_pd",
        "balancer_2w": "self_balancing_lqr",
        "mecanum_rover": "mecanum_holonomic",
        "diff_rover": "diff_drive_kinematics",
    }.get(archetype, "dc_motor_pid")
    mp = MATH_PRESETS[preset_key]
    math_params = dict(mp["params"])
    # Tune MathLab parameters lightly from Tab 4 simulated actuator load if applicable
    act_list = sim_result.get("actuators") or []
    if preset_key == "joint_servo_pd" and act_list:
        peak_t = max(float(a.get("peak_torque_nm", 0.3)) for a in act_list)
        if "tau_max" in math_params:
            math_params["tau_max"] = round(max(0.5, peak_t * 1.4), 2)

    math_result = run_math_simulation(
        name=f"{project_name} — {mp['name']}",
        params=math_params,
        states=mp["states"],
        control_expr=mp["control_expr"],
        aux_exprs=mp["aux_exprs"],
        dt_s=mp["dt_s"],
        duration_s=mp["duration_s"],
        target_controller_kind=mp["target_controller_kind"],
        primary_state=mp["primary_state"],
        ref_key=mp["ref_key"],
        plot_y_keys=mp["plot_y_keys"],
        phase_pair=mp["phase_pair"],
        auto_lqr=(preset_key == "self_balancing_lqr"),
    )
    deployed_ctrl = save_deployed_controller(
        controllers_dir,
        {
            "name": f"AI_{archetype}_{preset_key}",
            "target_controller_kind": mp["target_controller_kind"],
            "params": math_result["params"],
            "control_expr": mp["control_expr"],
            "aux_exprs": mp["aux_exprs"],
        },
    )
    mm = math_result.get("metrics") or {}
    stages.append(
        {
            "tab_index": 5,
            "tab_id": "math_lab",
            "title": "MathLab ODE / LQR & Codegen",
            "status": "PASS" if mm.get("stable") else "WARN",
            "detail": f"Preset {preset_key} — {'Ổn định' if mm.get('stable') else 'Cần chỉnh gain'}, đã sinh code .m/.h/.py & lưu controller.",
        }
    )

    # ---------- Stage 6: Tab 6 Auto Sizing Advisor ----------
    act_filter = "actuator" if archetype in ("microduck", "orion_quadruped") else "all"
    advisor_result = recommend_components_and_materials(
        hardware_registry=registry,
        materials=materials,
        sim_data=sim_result,
        math_data=math_result,
        part_physics=primary_part_physics,
        requirements={
            "target_safety_factor": 1.5,
            "target_runtime_min": 30,
            "ambient_temp_c": 30,
            "actuator_filter": act_filter,
        },
    )
    bundle = advisor_result.get("recommended_bundle") or {}
    stages.append(
        {
            "tab_index": 6,
            "tab_id": "advisor_6",
            "title": "Gợi ý Linh kiện & Vật liệu",
            "status": "PASS" if bundle.get("motor") and bundle.get("material") else "WARN",
            "detail": f"Đề xuất: {(bundle.get('motor') or {}).get('name', '—')} | {(bundle.get('material') or {}).get('id', '—')} | BOM ~${bundle.get('estimated_bom_usd', 0)}.",
        }
    )

    # ---------- Stage 7: Tab 7 Map, Sensor & SLAM Sandbox ----------
    lite_items = _lite_scene_items_for_slam(asm_items_for_downstream)
    has_lidar_item = any(
        "lidar" in f"{it.get('ref_id', '')} {it.get('name', '')}".lower() and not it.get("hidden")
        for it in lite_items
    )
    slam_mount_override: list[float] | None = None
    if not has_lidar_item and lite_items:
        robot_top_z = max(
            float(it["pos_mm"][2]) + float((it.get("dimensions_mm") or {}).get("height", 20.0)) * 0.5
            for it in lite_items
        )
        slam_mount_override = [0.0, 0.0, round(robot_top_z + 25.0, 1)]

    slam_result = run_slam_simulation(
        preset_id=slam_preset_id,
        scene_items=lite_items,
        lidar_mount_mm=slam_mount_override,
        num_rays=180,
        max_range_m=6.0,
        odom_noise_std=0.035,
        slip_bias=0.04,
        gyro_bias_rps=0.015,
        seed=42,
    )
    sm = slam_result.get("metrics") or {}
    socc = slam_result.get("occlusion") or {}
    stages.append(
        {
            "tab_index": 7,
            "tab_id": "slam_7",
            "title": "Bản đồ, LiDAR & SLAM",
            "status": "PASS" if sm.get("map_coverage_pct", 0) > 10.0 else "WARN",
            "detail": f"Map {slam_preset_id}: phủ {sm.get('map_coverage_pct', 0)}%, góc khuất {socc.get('occluded_pct', 0)}%, ATE SLAM {(sm.get('ate_slam_rmse_m', 0) * 100):.1f} cm.",
        }
    )

    summary_lines = [
        f"Đã hoàn tất chạy tự động 7 Tab cho dự án \"{project_name}\" ({archetype}).",
        f"Tab 1-3: {stages[2]['detail']}",
        f"Tab 4: {stages[3]['detail']}",
        f"Tab 5: {stages[4]['detail']}",
        f"Tab 6: {stages[5]['detail']}",
        f"Tab 7: {stages[6]['detail']}",
    ]
    if archetype in ("microduck", "orion_quadruped") and not policy_meta:
        summary_lines.append(
            "Lưu ý Locomotion: Đang dùng chế độ giữ đứng STAND/CPG an toàn. Bạn có thể nạp policy huấn luyện trên Google Colab (.onnx / .npz / .json) ngay trong Tab 4 -> Block 4."
        )

    return {
        "project_name": project_name,
        "robot_archetype": archetype,
        "design_source": design_source,
        "ai_provider_used": ai_provider_used,
        "ai_fallback_reason": ai_fallback_reason,
        "summary": " ".join(summary_lines[:2]),
        "notes": summary_lines[2:],
        "stages": stages,
        "official_mjcf_payload": official_payload,
        "cad_design": cad_design,
        "sim_result": sim_result,
        "math_result": math_result,
        "deployed_controller": deployed_ctrl,
        "advisor_result": advisor_result,
        "slam_result": slam_result,
    }
