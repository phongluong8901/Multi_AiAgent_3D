"""MuJoCo Dynamics Simulator, Battery Voltage Sag, Shock Load & Component Sizing."""

from __future__ import annotations

import math
from collections import deque
from typing import Any

import numpy as np

from plugins.controllers.diff_drive import DiffDriveController
from plugins.controllers.ik_quadruped import QuadrupedIKController
from plugins.controllers.mecanum import MecanumController
from plugins.controllers.onnx_runner import ONNXPolicyController

from .mjcf_exporter import assembly_to_mjcf


def _build_controller(controller_name: str, onnx_path: str | None = None) -> Any:
    cname = controller_name.lower().strip()
    if cname == "mecanum":
        return MecanumController()
    if cname == "ik_quadruped":
        return QuadrupedIKController()
    if cname == "onnx_runner":
        return ONNXPolicyController(model_path=onnx_path)
    return DiffDriveController()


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
) -> dict[str, Any]:
    """Run MuJoCo physics simulation with actuator limits, voltage sag & BOM sizing."""
    ctrl_key = controller_name or assembly.get("default_controller", "diff_drive")
    controller = _build_controller(ctrl_key, onnx_path=onnx_model_path)

    xml_str, actuated_joints = assembly_to_mjcf(
        assembly=assembly,
        hardware_registry=hardware_registry,
        gravity_z=gravity_z,
        surface_friction=surface_friction,
        air_density=air_density,
        drop_height_m=drop_height_m,
    )

    battery_id = assembly.get("battery_id", "battery_2s_18650")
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

    # Base electronics draw (ESP32 + regulators)
    base_electronics_a = 0.22
    joint_names = [j["joint_name"] for j in actuated_joints]

    duration_s = max(0.3, min(10.0, float(duration_s)))
    dt = 0.002
    steps = int(duration_s / dt)
    sample_stride = max(1, steps // 100)

    solver_backend = "mujoco"
    time_series: list[dict[str, Any]] = []
    torque_samples: dict[str, list[float]] = {jn: [] for jn in joint_names}
    rpm_samples: dict[str, list[float]] = {jn: [] for jn in joint_names}
    power_samples: list[float] = []
    current_samples: list[float] = []
    voltage_samples: list[float] = []
    peak_contact_force_n = 0.0
    final_displacement_m = 0.0

    # Control delay buffers (real actuator latency)
    delay_buffers: dict[str, deque[float]] = {}
    for j in actuated_joints:
        delay_steps = max(1, int(round(j["control_delay_ms"] / (dt * 1000.0))))
        delay_buffers[j["joint_name"]] = deque([0.0] * delay_steps, maxlen=delay_steps)

    try:
        import mujoco  # type: ignore

        model = mujoco.MjModel.from_xml_string(xml_str)
        data = mujoco.MjData(model)
        mujoco.mj_forward(model, data)

        start_xy = (float(data.qpos[0]), float(data.qpos[1])) if len(data.qpos) >= 2 else (0.0, 0.0)
        joint_qvel_addr = {}
        for j in actuated_joints:
            jid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_JOINT, j["joint_name"])
            joint_qvel_addr[j["joint_name"]] = int(model.jnt_dofadr[jid]) if jid >= 0 else 0

        for step in range(steps):
            t = step * dt
            state = {"qpos": data.qpos.tolist(), "qvel": data.qvel.tolist()}
            targets = controller.compute_targets(t, joint_names, state)

            # Apply control delay & voltage sag derating
            prev_v = voltage_samples[-1] if voltage_samples else v_oc
            voltage_scale = max(0.45, min(1.0, prev_v / max(1.0, v_oc)))

            for idx, j in enumerate(actuated_joints):
                jn = j["joint_name"]
                buf = delay_buffers[jn]
                delayed_cmd = buf[0]
                buf.append(float(targets.get(jn, 0.0)))
                if idx < model.nu:
                    data.ctrl[idx] = delayed_cmd * voltage_scale

            mujoco.mj_step(model, data)

            # Extract actuator torques, angular speeds, current draw & contact shock force
            total_current_a = base_electronics_a
            total_power_w = 0.0
            step_peak_torque = 0.0

            for idx, j in enumerate(actuated_joints):
                jn = j["joint_name"]
                tau = abs(float(data.actuator_force[idx])) if idx < len(data.actuator_force) else 0.0
                dof_adr = joint_qvel_addr[jn]
                omega = abs(float(data.qvel[dof_adr])) if dof_adr < len(data.qvel) else 0.0
                rpm = omega * 60.0 / (2.0 * math.pi)

                stall = max(0.05, j["stall_torque_nm"])
                load_ratio = min(1.2, tau / stall)
                i_act = j["idle_current_a"] + load_ratio * (j["stall_current_a"] - j["idle_current_a"])
                total_current_a += i_act
                mech_power = (tau * omega) / max(0.25, j["gear_efficiency"])
                total_power_w += max(mech_power, i_act * prev_v * 0.5)
                step_peak_torque = max(step_peak_torque, tau)

                torque_samples[jn].append(tau)
                rpm_samples[jn].append(rpm)

            # Battery voltage sag: V = V_oc - I * R_int
            v_bat = max(0.0, v_oc - total_current_a * r_int)
            voltage_samples.append(v_bat)
            current_samples.append(total_current_a)
            power_samples.append(total_power_w)

            # Contact / Shock reaction force magnitude
            if data.ncon > 0:
                c_force = np.zeros(6, dtype=np.float64)
                step_contact_n = 0.0
                for ci in range(data.ncon):
                    mujoco.mj_contactForce(model, data, ci, c_force)
                    step_contact_n += float(np.linalg.norm(c_force[:3]))
                peak_contact_force_n = max(peak_contact_force_n, step_contact_n)

            if step % sample_stride == 0:
                z_height = float(data.qpos[2]) if len(data.qpos) >= 3 else 0.0
                time_series.append(
                    {
                        "t_s": round(t, 3),
                        "voltage_v": round(v_bat, 3),
                        "current_a": round(total_current_a, 3),
                        "power_w": round(total_power_w, 2),
                        "peak_torque_nm": round(step_peak_torque, 4),
                        "chassis_z_mm": round(z_height * 1000.0, 2),
                    }
                )

        if len(data.qpos) >= 2:
            final_displacement_m = math.hypot(
                float(data.qpos[0]) - start_xy[0],
                float(data.qpos[1]) - start_xy[1],
            )
    except Exception:
        # Analytical fallback if MuJoCo fails to initialize
        solver_backend = "analytical_fallback"
        total_mass = sum(
            float(
                p.get(
                    "mass_kg",
                    hardware_registry.get(p.get("hardware_id", ""), {})
                    .get("physics", {})
                    .get("mass_kg", 0.05),
                )
            )
            for p in assembly.get("parts", [])
        )
        weight_n = max(1.0, total_mass * abs(gravity_z))
        impact_mult = 1.0 + math.sqrt(2.0 * abs(gravity_z) * max(0.0, drop_height_m)) * 3.5
        peak_contact_force_n = weight_n * impact_mult

        for step in range(0, steps, sample_stride):
            t = step * dt
            total_current_a = base_electronics_a
            step_peak_torque = 0.0
            for j in actuated_joints:
                jn = j["joint_name"]
                tau = min(
                    j["stall_torque_nm"],
                    (weight_n * 0.035 / max(1, len(actuated_joints)))
                    * (1.0 + 0.35 * abs(math.sin(4.0 * t))),
                )
                rpm = min(j["no_load_rpm"], 45.0 * (1.0 - tau / max(0.1, j["stall_torque_nm"])))
                torque_samples[jn].append(tau)
                rpm_samples[jn].append(rpm)
                load_ratio = tau / max(0.05, j["stall_torque_nm"])
                total_current_a += j["idle_current_a"] + load_ratio * j["stall_current_a"]
                step_peak_torque = max(step_peak_torque, tau)

            v_bat = max(0.0, v_oc - total_current_a * r_int)
            p_w = v_bat * total_current_a
            voltage_samples.append(v_bat)
            current_samples.append(total_current_a)
            power_samples.append(p_w)
            time_series.append(
                {
                    "t_s": round(t, 3),
                    "voltage_v": round(v_bat, 3),
                    "current_a": round(total_current_a, 3),
                    "power_w": round(p_w, 2),
                    "peak_torque_nm": round(step_peak_torque, 4),
                    "chassis_z_mm": round(45.0 + max(0.0, drop_height_m * 1000.0 * math.exp(-8.0 * t)), 2),
                }
            )
        final_displacement_m = 0.35 * duration_s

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
    est_runtime_min = (cap_mah / 1000.0) / max(0.05, avg_current) * 60.0 * 0.85  # 85% usable capacity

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
        "mjcf_xml": xml_str,
    }
