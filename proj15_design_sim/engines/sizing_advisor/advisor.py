"""Closed-Loop Component & Material Auto Sizing Advisor (Tab 6).

Fuses live outputs from:
  - Tab 4 (MuJoCo 4-Block Dynamics Simulation): peak/RMS torque, RPM, currents, shock force, mass
  - Tab 5 (MathLab Formula ODE & LQR): peak control effort u, PID/LQR gains, overshoot, settling time
  - Tab 2 (Active CAD Part): part dimensions, mass, volume, surface area

Ranks real hardware from `library/parts/` (Motors/Servos, Batteries, Drivers, Boards)
and all materials in `library/materials/3d_print_profiles.json` quantitatively.
"""

from __future__ import annotations

import math
from typing import Any


def compute_pareto_frontier(
    motors_ranked: list[dict[str, Any]],
    batteries_ranked: list[dict[str, Any]],
    materials_ranked: list[dict[str, Any]],
    actuator_qty: int = 2,
    base_cost_usd: float = 0.0,
    base_mass_g: float = 0.0,
    part_vol_cm3: float = 35.0,
) -> dict[str, Any]:
    """Evaluate top 4 Motor x 4 Battery x 4 Material combos and find true Pareto-optimal frontier.

    Minimizes (total_mass_g, total_cost_usd) while maximizing est_runtime_min.
    """
    m_cands = [m for m in motors_ranked if m.get("verdict") != "UNDERSIZED"][:4] or motors_ranked[:4]
    b_cands = [b for b in batteries_ranked if b.get("verdict") != "UNDERSIZED"][:4] or batteries_ranked[:4]
    mat_cands = [mt for mt in materials_ranked if mt.get("verdict") != "UNDERSIZED"][:4] or materials_ranked[:4]

    points: list[dict[str, Any]] = []
    qty = max(1, int(actuator_qty))
    vol_cm3 = max(5.0, float(part_vol_cm3))

    for mo in m_cands:
        for ba in b_cands:
            for mt in mat_cands:
                # Approximate part mass from material density and part volume
                mat_dens = _safe_float(mt.get("density_g_cm3"), 1.24)
                mat_mass_g = vol_cm3 * mat_dens
                mat_cost_usd = mat_mass_g * (0.08 if "CF" in str(mt.get("id", "")) or "Al" in str(mt.get("id", "")) else 0.03)
                total_mass_g = base_mass_g + qty * _safe_float(mo.get("mass_g"), 40.0) + _safe_float(ba.get("mass_g"), 120.0) + mat_mass_g
                total_cost_usd = base_cost_usd + qty * _safe_float(mo.get("unit_price_usd"), 15.0) + _safe_float(ba.get("unit_price_usd"), 20.0) + mat_cost_usd
                runtime_min = _safe_float(ba.get("est_runtime_min"), 25.0)
                sf_combo = min(_safe_float(mo.get("torque_sf"), 1.5), _safe_float(mt.get("sf_xy"), 2.0))
                points.append({
                    "id": f"{mo.get('id')}__{ba.get('id')}__{mt.get('id')}",
                    "motor_id": mo.get("id"),
                    "motor_name": mo.get("name"),
                    "battery_id": ba.get("id"),
                    "battery_name": ba.get("name"),
                    "material_id": mt.get("id"),
                    "total_mass_g": round(total_mass_g, 1),
                    "total_cost_usd": round(total_cost_usd, 2),
                    "est_runtime_min": round(runtime_min, 1),
                    "safety_factor": round(sf_combo, 2),
                    "pareto_optimal": False,
                    "tag": "",
                })

    # Non-dominated sort: p is dominated if another q has mass<=, cost<=, runtime>= and strictly better in >=1
    for i, p in enumerate(points):
        dominated = False
        for j, q in enumerate(points):
            if i == j:
                continue
            if (
                q["total_mass_g"] <= p["total_mass_g"]
                and q["total_cost_usd"] <= p["total_cost_usd"]
                and q["est_runtime_min"] >= p["est_runtime_min"]
                and (
                    q["total_mass_g"] < p["total_mass_g"]
                    or q["total_cost_usd"] < p["total_cost_usd"]
                    or q["est_runtime_min"] > p["est_runtime_min"]
                )
            ):
                dominated = True
                break
        p["pareto_optimal"] = not dominated

    pareto_pts = [p for p in points if p["pareto_optimal"]]
    highlights: dict[str, dict[str, Any] | None] = {
        "lightest": None,
        "cheapest": None,
        "longest_runtime": None,
        "balanced": None,
    }
    if pareto_pts:
        lightest = min(pareto_pts, key=lambda x: x["total_mass_g"])
        cheapest = min(pareto_pts, key=lambda x: x["total_cost_usd"])
        longest = max(pareto_pts, key=lambda x: x["est_runtime_min"])
        # Normalized utopia distance for balanced pick
        m_min = min(x["total_mass_g"] for x in pareto_pts)
        m_span = max(1.0, max(x["total_mass_g"] for x in pareto_pts) - m_min)
        c_min = min(x["total_cost_usd"] for x in pareto_pts)
        c_span = max(1.0, max(x["total_cost_usd"] for x in pareto_pts) - c_min)
        r_max = max(x["est_runtime_min"] for x in pareto_pts)
        r_span = max(1.0, r_max - min(x["est_runtime_min"] for x in pareto_pts))
        balanced = min(
            pareto_pts,
            key=lambda x: ((x["total_mass_g"] - m_min) / m_span) ** 2
            + ((x["total_cost_usd"] - c_min) / c_span) ** 2
            + ((r_max - x["est_runtime_min"]) / r_span) ** 2,
        )
        lightest["tag"] = "Siêu nhẹ"
        cheapest["tag"] = "Rẻ nhất"
        longest["tag"] = "Chạy lâu nhất"
        balanced["tag"] = "Cân bằng tối ưu"
        highlights = {
            "lightest": lightest,
            "cheapest": cheapest,
            "longest_runtime": longest,
            "balanced": balanced,
        }

    return {
        "total_evaluated": len(points),
        "pareto_count": len(pareto_pts),
        "points": points,
        "highlights": highlights,
    }


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        n = float(val)
        return n if math.isfinite(n) else default
    except Exception:
        return default


def _verdict(score: float, recommended: bool, acceptable: bool) -> str:
    if recommended:
        return "RECOMMENDED"
    if acceptable:
        return "ACCEPTABLE"
    return "UNDERSIZED"


def recommend_components_and_materials(
    hardware_registry: dict[str, dict[str, Any]],
    materials: dict[str, dict[str, Any]],
    sim_data: dict[str, Any] | None = None,
    math_data: dict[str, Any] | None = None,
    part_physics: dict[str, Any] | None = None,
    requirements: dict[str, Any] | None = None,
    fem_data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Fuse Tab 4, Tab 5 & Tab 2 metrics and rank optimal hardware + materials."""
    req = requirements or {}
    target_sf = max(1.0, min(5.0, _safe_float(req.get("target_safety_factor"), 1.6)))
    target_runtime_min = max(5.0, min(300.0, _safe_float(req.get("target_runtime_min"), 30.0)))
    ambient_temp_c = max(0.0, min(70.0, _safe_float(req.get("ambient_temp_c"), 30.0)))
    process_filter = str(req.get("process_filter") or "all").lower().strip()
    actuator_filter = str(req.get("actuator_filter") or "all").lower().strip()

    has_sim = isinstance(sim_data, dict) and bool(sim_data.get("actuators") or sim_data.get("battery"))
    has_math = isinstance(math_data, dict) and bool(math_data.get("params") or math_data.get("metrics"))
    has_cad = isinstance(part_physics, dict) and bool(part_physics.get("dimensions_mm"))

    # 1) Extract Tab 4 (MuJoCo) demands
    sim_torque = 0.0
    sim_rpm = 0.0
    sim_peak_i = 0.0
    sim_avg_i = 0.0
    sim_shock_n = 0.0
    sim_voltage = 0.0
    sim_mass_kg = 0.0
    sim_act_qty = 0
    sim_brownout = False
    if has_sim and sim_data is not None:
        acts = sim_data.get("actuators") or []
        sim_act_qty = len(acts)
        for a in acts:
            sim_torque = max(sim_torque, _safe_float(a.get("peak_torque_nm"), 0.0))
            sim_rpm = max(sim_rpm, _safe_float(a.get("peak_rpm"), 0.0))
        bat = sim_data.get("battery") or {}
        sim_peak_i = _safe_float(bat.get("peak_current_a"), 0.0)
        sim_avg_i = _safe_float(bat.get("avg_current_a"), 0.0)
        sim_voltage = _safe_float(bat.get("nominal_voltage_v"), 0.0)
        sim_brownout = bool(bat.get("brownout_risk", False))
        sim_shock_n = _safe_float(sim_data.get("peak_shock_force_n"), 0.0)
        sim_mass_kg = _safe_float((sim_data.get("sim_summary") or {}).get("total_mass_kg"), 0.0)

    # 2) Extract Tab 5 (MathLab) demands & tuning insights
    math_torque = 0.0
    math_rpm = 0.0
    math_current = 0.0
    math_voltage = 0.0
    math_kind = ""
    control_notes: list[str] = []
    if has_math and math_data is not None:
        math_kind = str(math_data.get("target_controller_kind") or "custom").lower().strip()
        p = math_data.get("params") or {}
        m = math_data.get("metrics") or {}
        peak_u = abs(_safe_float(m.get("peak_control"), 0.0))
        overshoot = _safe_float(m.get("overshoot_pct"), 0.0)
        settling = m.get("settling_time_s")
        stable = bool(m.get("stable", True))
        lqr_gains = m.get("lqr_gains")

        if math_kind == "motor_pid":
            r_ohm = max(0.2, _safe_float(p.get("R"), 1.8))
            kt = max(0.005, _safe_float(p.get("Kt"), 0.045))
            tau_l = _safe_float(p.get("tau_L"), 0.05)
            w_ref = abs(_safe_float(p.get("w_ref"), 40.0))
            vmax = max(3.3, _safe_float(p.get("Vmax"), 12.0))
            math_current = peak_u / r_ohm
            math_torque = max(tau_l, kt * math_current * 0.55)
            math_rpm = w_ref * 60.0 / (2.0 * math.pi)
            math_voltage = vmax
            control_notes.append(
                f"Từ Tab 5 (DC Motor PID): Kp={p.get('Kp', 0)}, Ki={p.get('Ki', 0)}, Kd={p.get('Kd', 0)} "
                f"-> dòng đỉnh ước tính {math_current:.2f} A, mô-men yêu cầu {math_torque:.3f} N.m tại {math_rpm:.0f} RPM."
            )
        elif math_kind == "joint_pd":
            math_torque = max(0.05, peak_u)
            math_rpm = 40.0
            math_voltage = 7.4
            control_notes.append(
                f"Từ Tab 5 (Servo Joint PD): mô-men đỉnh u_max = {peak_u:.3f} N.m -> ưu tiên servo kim loại/bus có stall torque >= {peak_u * target_sf:.2f} N.m."
            )
        elif math_kind == "balancer_lqr":
            math_torque = max(0.12, peak_u * 0.0325 * 0.8)
            math_rpm = 120.0
            math_voltage = 7.4
            gain_str = f"K={lqr_gains}" if lqr_gains else f"K_theta={p.get('K_theta', 28)}, K_omega={p.get('K_omega', 4.2)}"
            control_notes.append(
                f"Từ Tab 5 (LQR Cân bằng): {gain_str} -> cần động cơ độ trễ thấp (<= 10 ms) và vi điều khiển vòng lặp nhanh (ESP32-S3 / STM32 >= 250 Hz)."
            )
        elif math_kind in ("diff_drive", "mecanum"):
            rw = max(0.015, _safe_float(p.get("r_wheel"), 0.0325))
            v_cmd = max(abs(_safe_float(p.get("v_max"), 0.5)), abs(_safe_float(p.get("vx_cmd"), 0.4)))
            est_mass = sim_mass_kg if sim_mass_kg > 0.1 else 0.85
            math_rpm = (v_cmd / rw) * 60.0 / (2.0 * math.pi)
            math_torque = max(0.08, (est_mass * 9.81 * 0.14 * rw) / 2.0)
            math_voltage = 12.0 if math_kind == "mecanum" else 7.4
            control_notes.append(
                f"Từ Tab 5 ({math_kind}): tốc độ mục tiêu {v_cmd:.2f} m/s với bánh R={rw*1000:.1f} mm cần tối thiểu {math_rpm:.0f} RPM."
            )
        else:
            math_torque = max(0.08, peak_u * 0.05)
            math_rpm = 60.0
            control_notes.append(f"Từ Tab 5 (Custom ODE): tín hiệu điều khiển đỉnh |u| = {peak_u:.2f}.")

        if not stable:
            control_notes.append(
                "Cảnh báo từ Tab 5: công thức hiện tại đang PHÂN KỲ — nên chỉnh lại hệ số PID/LQR ổn định trước khi chốt linh kiện thực."
            )
        elif overshoot > 15.0:
            control_notes.append(
                f"Độ vọt lố Tab 5 cao ({overshoot:.1f}% > 15%): khuyến nghị tăng Kd hoặc chọn động cơ có dự trữ mô-men >= {target_sf + 0.2:.1f}x."
            )
        elif settling is not None:
            control_notes.append(
                f"Đáp ứng Tab 5 ổn định, thời gian xác lập Ts = {settling:.3f} s (overshoot {overshoot:.1f}%)."
            )

    if has_sim and sim_brownout:
        control_notes.append(
            "Tab 4 phát hiện nguy cơ sụt áp (Brownout) — ưu tiên chọn pin nội trở thấp (LiPo 3S 30C) hoặc pin dung lượng lớn hơn."
        )

    # 3) Fuse final requirements (with optional manual overrides)
    man_torque = req.get("manual_torque_nm")
    man_rpm = req.get("manual_rpm")
    man_current = req.get("manual_current_a")
    man_shock = req.get("manual_shock_n")
    man_voltage = req.get("manual_voltage_v")

    total_mass_kg = sim_mass_kg if sim_mass_kg > 0.05 else max(0.35, _safe_float((part_physics or {}).get("mass_kg"), 0.15) * 4.0)
    req_torque_nm = (
        max(0.01, _safe_float(man_torque))
        if man_torque is not None and _safe_float(man_torque) > 0
        else max(0.08, sim_torque, math_torque)
    )
    req_rpm = (
        max(5.0, _safe_float(man_rpm))
        if man_rpm is not None and _safe_float(man_rpm) > 0
        else max(35.0, sim_rpm, math_rpm)
    )
    req_voltage_v = (
        max(3.3, _safe_float(man_voltage))
        if man_voltage is not None and _safe_float(man_voltage) > 0
        else max(5.0, sim_voltage, math_voltage, 7.4)
    )
    req_peak_i = (
        max(0.2, _safe_float(man_current))
        if man_current is not None and _safe_float(man_current) > 0
        else max(1.2, sim_peak_i, math_current)
    )
    req_avg_i = max(0.35, sim_avg_i if sim_avg_i > 0 else req_peak_i * 0.35)
    req_shock_n = (
        max(1.0, _safe_float(man_shock))
        if man_shock is not None and _safe_float(man_shock) > 0
        else max(10.0, sim_shock_n, total_mass_kg * 9.81 * 2.2)
    )

    design_torque_nm = req_torque_nm * target_sf
    design_rpm = req_rpm * 1.15

    # Active CAD part geometry for bending stress material ranking
    dims_mm = (part_physics or {}).get("dimensions_mm") or [140.0, 90.0, 4.0]
    lx = max(15.0, _safe_float(dims_mm[0] if len(dims_mm) > 0 else 140.0, 140.0))
    ly = max(15.0, _safe_float(dims_mm[1] if len(dims_mm) > 1 else 90.0, 90.0))
    lz = max(1.5, min(20.0, _safe_float(dims_mm[2] if len(dims_mm) > 2 else 4.0, 4.0)))
    span_mm = max(lx, ly)
    sec_b = min(lx, ly)
    sec_mod = max(1.0, (sec_b * (lz ** 2)) / 6.0)
    sigma_est_mpa = (req_shock_n * (span_mm / 4.0) / sec_mod) * 1.25
    fem_verified = False
    fem_peak_stress_mpa: float | None = None
    fem_max_temp_c: float | None = None
    if isinstance(fem_data, dict):
        f_vm = _safe_float((fem_data.get("structural") or {}).get("peak_von_mises_mpa"), 0.0)
        f_temp = _safe_float((fem_data.get("thermal") or {}).get("max_temp_c"), 0.0)
        if f_vm > 0.0:
            sigma_est_mpa = f_vm
            fem_verified = True
            fem_peak_stress_mpa = round(f_vm, 3)
        if f_temp > 0.0:
            fem_max_temp_c = round(f_temp, 2)

    # 4) Rank Motors & Servos
    motors_ranked: list[dict[str, Any]] = []
    for hid, hw in hardware_registry.items():
        cat = str(hw.get("category") or "").lower()
        if cat not in ("motor", "actuator"):
            continue
        if actuator_filter == "motor" and cat != "motor":
            continue
        if actuator_filter == "actuator" and cat != "actuator":
            continue
        ap = hw.get("actuator_profile") or {}
        et = hw.get("electrical_thermal") or {}
        mj = ap.get("mujoco") or {}
        stall = max(0.05, _safe_float(ap.get("stall_torque_nm"), 0.5))
        rpm_rated = max(10.0, _safe_float(ap.get("no_load_rpm"), 60.0))
        v_nom = max(3.3, _safe_float(ap.get("nominal_voltage_v"), 7.4))
        eff = max(0.3, min(0.98, _safe_float(ap.get("gear_efficiency"), 0.75)))
        delay_ms = _safe_float(mj.get("control_delay_ms"), 10.0)
        mass_g = round(_safe_float((hw.get("physics") or {}).get("mass_kg"), 0.05) * 1000.0, 1)
        price = _safe_float(hw.get("unit_price_usd"), 12.0 if hid == "feetech_sts3215" else 8.0)

        t_sf = stall / max(0.01, req_torque_nm)
        r_ratio = rpm_rated / max(1.0, req_rpm)

        # Score 0..100
        score = 0.0
        if t_sf >= target_sf:
            # Sweet spot 1.6x..4.0x; slight penalty for extreme overkill
            score += 42.0 - max(0.0, min(8.0, (t_sf - 4.0) * 1.2))
        elif t_sf >= 1.0:
            score += 24.0 + 18.0 * ((t_sf - 1.0) / max(0.1, target_sf - 1.0))
        else:
            score += 22.0 * max(0.0, t_sf)

        if r_ratio >= 1.15:
            score += 26.0
        elif r_ratio >= 0.75:
            score += 14.0 + 12.0 * ((r_ratio - 0.75) / 0.4)
        else:
            score += 12.0 * max(0.0, r_ratio / 0.75)

        score += eff * 14.0
        score += max(0.0, 10.0 - delay_ms * 0.35)
        v_diff = abs(v_nom - req_voltage_v)
        score += max(0.0, 8.0 - v_diff * 0.9)
        if math_kind == "balancer_lqr" and cat == "motor":
            score += 6.0
        elif math_kind == "joint_pd" and cat == "actuator":
            score += 6.0
        # Mild mass & cost penalty
        score -= min(10.0, mass_g * 0.02 + price * 0.2)
        score = round(max(0.0, min(100.0, score)), 1)

        is_rec = t_sf >= target_sf and r_ratio >= 1.0
        is_acc = t_sf >= 1.0 and r_ratio >= 0.75
        verdict = _verdict(score, is_rec, is_acc)

        if is_rec:
            reason = f"Đạt dự trữ mô-men {t_sf:.2f}x (>= {target_sf:.1f}x) và tốc độ {r_ratio:.2f}x, trễ {delay_ms:.0f} ms."
        elif is_acc:
            reason = f"Dùng được sát ngưỡng (SF mô-men {t_sf:.2f}x, tốc độ {r_ratio:.2f}x) — ít dư tải."
        else:
            reason = f"Thiếu lực hoặc tốc độ (SF {t_sf:.2f}x, RPM {r_ratio:.2f}x) — nguy cơ quá tải/chậm."

        motors_ranked.append(
            {
                "id": hid,
                "name": str(hw.get("name") or hid),
                "category": cat,
                "stall_torque_nm": round(stall, 3),
                "no_load_rpm": round(rpm_rated, 1),
                "nominal_voltage_v": round(v_nom, 1),
                "gear_efficiency": round(eff, 2),
                "control_delay_ms": round(delay_ms, 0),
                "stall_current_a": round(_safe_float(et.get("stall_current_a"), 1.5), 2),
                "mass_g": mass_g,
                "unit_price_usd": round(price, 2),
                "torque_sf": round(t_sf, 2),
                "speed_ratio": round(r_ratio, 2),
                "score": score,
                "verdict": verdict,
                "reason": reason,
            }
        )
    motors_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 5) Rank Batteries
    batteries_ranked: list[dict[str, Any]] = []
    for hid, hw in hardware_registry.items():
        if str(hw.get("category") or "").lower() != "battery":
            continue
        bp = hw.get("battery_profile") or {}
        v_nom = _safe_float(bp.get("nominal_voltage_v"), 7.4)
        v_cut = _safe_float(bp.get("cutoff_voltage_v"), 6.4)
        cap_mah = _safe_float(bp.get("capacity_mah"), 2200.0)
        r_int = _safe_float(bp.get("internal_resistance_ohm"), 0.08)
        i_max = _safe_float(bp.get("max_continuous_a"), 15.0)
        mass_g = round(_safe_float((hw.get("physics") or {}).get("mass_kg"), 0.12) * 1000.0, 1)
        price = _safe_float(hw.get("unit_price_usd"), 15.0)

        min_v = v_nom - req_peak_i * r_int
        sag_v = req_peak_i * r_int
        runtime_min = (cap_mah / 1000.0) / max(0.15, req_avg_i) * 60.0 * 0.85
        brownout_safe = min_v > v_cut + 0.25
        current_safe = req_peak_i <= i_max * 0.85

        score = 0.0
        if brownout_safe:
            score += 36.0
        elif min_v > v_cut:
            score += 20.0
        if current_safe:
            score += 20.0
        rt_ratio = runtime_min / max(5.0, target_runtime_min)
        score += min(28.0, rt_ratio * 24.0)
        v_match = max(0.0, 14.0 - abs(v_nom - req_voltage_v) * 2.0)
        score += v_match
        score -= min(8.0, mass_g * 0.02 + price * 0.15)
        score = round(max(0.0, min(100.0, score)), 1)

        is_rec = brownout_safe and current_safe and runtime_min >= target_runtime_min * 0.85
        is_acc = min_v > v_cut and req_peak_i <= i_max
        verdict = _verdict(score, is_rec, is_acc)
        reason = (
            f"Sụt áp đỉnh {sag_v:.2f}V (Vmin {min_v:.2f}V vs cắt {v_cut:.1f}V), thời lượng ~{runtime_min:.0f} phút."
        )
        batteries_ranked.append(
            {
                "id": hid,
                "name": str(hw.get("name") or hid),
                "nominal_voltage_v": round(v_nom, 1),
                "cutoff_voltage_v": round(v_cut, 1),
                "capacity_mah": round(cap_mah, 0),
                "internal_resistance_ohm": round(r_int, 3),
                "max_continuous_a": round(i_max, 1),
                "min_voltage_v": round(min_v, 2),
                "voltage_sag_v": round(sag_v, 2),
                "est_runtime_min": round(runtime_min, 1),
                "brownout_safe": brownout_safe,
                "mass_g": mass_g,
                "unit_price_usd": round(price, 2),
                "score": score,
                "verdict": verdict,
                "reason": reason,
            }
        )
    batteries_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 6) Rank Drivers
    drivers_ranked: list[dict[str, Any]] = []
    for hid, hw in hardware_registry.items():
        if str(hw.get("category") or "").lower() != "driver":
            continue
        et = hw.get("electrical_thermal") or {}
        heat_w = _safe_float(et.get("heat_dissipation_w"), 2.5)
        mass_g = round(_safe_float((hw.get("physics") or {}).get("mass_kg"), 0.015) * 1000.0, 1)
        price = _safe_float(hw.get("unit_price_usd"), 3.5)
        is_tb = "tb6612" in hid.lower()
        rated_peak_a = 3.2 if is_tb else 2.5
        score = 68.0 + (18.0 if req_peak_i <= rated_peak_a * 2.0 else 0.0) - heat_w * 3.0 - mass_g * 0.15 - price * 0.5
        if is_tb and req_peak_i <= 4.0:
            score += 8.0
        elif not is_tb and req_peak_i > 4.0:
            score += 6.0
        score = round(max(0.0, min(100.0, score)), 1)
        verdict = _verdict(score, score >= 65.0, score >= 45.0)
        reason = (
            f"MOSFET hiệu suất cao, tỏa nhiệt thấp ({heat_w:.1f}W), gọn nhẹ ({mass_g:.0f}g)."
            if is_tb
            else f"Cầu H công suất bền bỉ, có tản nhiệt sẵn ({heat_w:.1f}W) nhưng sụt áp lớn hơn MOSFET."
        )
        drivers_ranked.append(
            {
                "id": hid,
                "name": str(hw.get("name") or hid),
                "heat_w": round(heat_w, 1),
                "mass_g": mass_g,
                "unit_price_usd": round(price, 2),
                "score": score,
                "verdict": verdict,
                "reason": reason,
            }
        )
    drivers_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 7) Rank Controller Boards
    needs_sbc = math_kind in ("onnx_runner",) or (has_sim and str((sim_data or {}).get("controller", "")) == "onnx_runner")
    needs_fast_mcu = math_kind in ("balancer_lqr", "motor_pid", "joint_pd")
    boards_ranked: list[dict[str, Any]] = []
    for hid, hw in hardware_registry.items():
        if str(hw.get("category") or "").lower() != "board":
            continue
        if "buck" in hid.lower() or "lm2596" in hid.lower():
            continue
        mass_g = round(_safe_float((hw.get("physics") or {}).get("mass_kg"), 0.02) * 1000.0, 1)
        price = _safe_float(hw.get("unit_price_usd"), 10.0)
        is_sbc = hid in ("orange_pi_zero3", "rpi_4b_5", "rpi_zero_2w", "jetson_orin_nano", "luckfox_pico_max")
        is_fast_mcu = hid in ("esp32_s3_devkit", "esp32_devkit_v1", "stm32_bluepill")

        score = 62.0
        if needs_sbc and is_sbc:
            score += 24.0
            reason = "Đủ CPU/RAM chạy ONNX, ROS2, SLAM và giao tiếp ngoại vi tốc độ cao."
        elif needs_fast_mcu and is_fast_mcu:
            score += 24.0
            if hid == "esp32_s3_devkit":
                score += 6.0
            reason = "Xung nhịp cao, PWM/Timer phần cứng ổn định cho vòng lặp PID/LQR >= 250 Hz."
        elif is_fast_mcu:
            score += 18.0
            reason = "Cân bằng tốt giữa hiệu năng, chân I/O, tiêu thụ điện thấp và giá thành."
        elif is_sbc:
            score += 10.0
            reason = "Mạnh cho tác vụ AI/SLAM nhưng tốn nguồn và nặng hơn MCU."
        else:
            score += 6.0
            reason = "Phù hợp điều khiển cơ bản tốc độ thấp, tiết kiệm chi phí."

        score -= min(14.0, price * 0.14 + mass_g * 0.06)
        score = round(max(0.0, min(100.0, score)), 1)
        verdict = _verdict(score, score >= 74.0, score >= 55.0)
        boards_ranked.append(
            {
                "id": hid,
                "name": str(hw.get("name") or hid),
                "is_sbc": is_sbc,
                "mass_g": mass_g,
                "unit_price_usd": round(price, 2),
                "score": score,
                "verdict": verdict,
                "reason": reason,
            }
        )
    boards_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 8) Rank Materials (structural strength vs shock, heat Tg margin, density & cost)
    materials_ranked: list[dict[str, Any]] = []
    for mid, mat in materials.items():
        cat = str(mat.get("category") or "3d_print_plastic")
        if process_filter != "all":
            if process_filter == "3d_print_fdm" and cat != "3d_print_plastic":
                continue
            if process_filter == "sheet_cut" and cat != "sheet_cut":
                continue
            if process_filter == "metal_cnc" and cat != "metal_cnc":
                continue
        density = max(0.3, _safe_float(mat.get("density_g_cm3"), 1.24))
        y_xy = max(1.0, _safe_float(mat.get("yield_xy_mpa"), 45.0))
        y_z = max(1.0, _safe_float(mat.get("yield_z_mpa"), 22.0))
        tg_c = _safe_float(mat.get("tg_celsius"), 60.0)
        cost_kg = _safe_float(mat.get("cost_per_kg_usd"), 22.0)

        sf_xy = y_xy / max(0.2, sigma_est_mpa)
        sf_z = y_z / max(0.2, sigma_est_mpa)
        tg_margin = tg_c - (ambient_temp_c + 15.0)
        spec_strength = y_xy / density

        score = 0.0
        if sf_xy >= target_sf:
            score += 38.0
        elif sf_xy >= 1.1:
            score += 22.0 + 16.0 * ((sf_xy - 1.1) / max(0.1, target_sf - 1.1))
        else:
            score += 20.0 * max(0.0, sf_xy / 1.1)

        if tg_margin >= 15.0:
            score += 20.0
        elif tg_margin >= 5.0:
            score += 12.0
        else:
            score += 4.0

        score += min(22.0, spec_strength * 0.28)
        score += max(0.0, 14.0 - cost_kg * 0.12)
        if cat == "3d_print_plastic" and mid in ("PETG_Tough", "PA_CF_Carbon", "ABS_Pro"):
            score += 4.0
        score = round(max(0.0, min(100.0, score)), 1)

        is_rec = sf_xy >= target_sf and tg_margin >= 15.0 and cat != "elastomer"
        is_acc = sf_xy >= 1.1 and tg_margin >= 5.0
        verdict = _verdict(score, is_rec, is_acc)

        if cat == "elastomer":
            reason = "Vật liệu đàn hồi — dùng cho lốp/đế bám chân, không làm khung chịu uốn chính."
        elif is_rec:
            reason = f"Đạt bền uốn SF XY={sf_xy:.2f} (Z={sf_z:.2f}), biên nhiệt Tg dư {tg_margin:.0f} C."
        elif is_acc:
            reason = f"Chịu lực vừa đủ (SF XY={sf_xy:.2f}, biên nhiệt Tg={tg_margin:.0f} C)."
        else:
            reason = f"Không đủ độ bền/chịu nhiệt (SF XY={sf_xy:.2f}, biên Tg={tg_margin:.0f} C)."

        materials_ranked.append(
            {
                "id": mid,
                "category": cat,
                "density_g_cm3": round(density, 2),
                "yield_xy_mpa": round(y_xy, 1),
                "yield_z_mpa": round(y_z, 1),
                "tg_celsius": round(tg_c, 0),
                "cost_per_kg_usd": round(cost_kg, 1),
                "sf_xy": round(sf_xy, 2),
                "sf_z": round(sf_z, 2),
                "tg_margin_c": round(tg_margin, 1),
                "score": score,
                "verdict": verdict,
                "reason": reason,
            }
        )
    materials_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 8.5) Rank Sensors based on mission_profile & compute budget
    mission_profile = str(req.get("mission_profile") or "navigation_slam").lower().strip()
    sensors_ranked: list[dict[str, Any]] = []
    for hid, hw in hardware_registry.items():
        if str(hw.get("category") or "").lower() != "sensor":
            continue
        mass_g = round(_safe_float((hw.get("physics") or {}).get("mass_kg"), 0.025) * 1000.0, 1)
        price = _safe_float(hw.get("unit_price_usd"), 15.0)
        name_l = f"{hid} {hw.get('name', '')}".lower()

        is_lidar = "lidar" in name_l
        is_depth = "realsense" in name_l or "d435" in name_l
        is_imu = "mpu" in name_l or "imu" in name_l
        is_cam = "camera" in name_l
        is_ultra = "hcsr04" in name_l or "ultrasonic" in name_l

        score = 52.0
        reason = "Cảm biến hỗ trợ bổ sung cho hệ thống."
        if mission_profile == "navigation_slam":
            if is_lidar:
                score = 96.0
                reason = "Tối ưu cho SLAM 2D & Nav2 (360 độ, tầm xa ổn định)."
            elif is_imu:
                score = 86.0
                reason = "Cần thiết để gộp EKF/IMU giảm trôi góc yaw cho SLAM."
            elif is_depth:
                score = 82.0
                reason = "Phát hiện vật cản 3D tầm gần rất tốt (yêu cầu SBC mạnh)."
            elif is_ultra:
                score = 58.0
                reason = "Phù hợp chống va chạm phụ tầm ngắn."
        elif mission_profile == "obstacle_3d_vision":
            if is_depth:
                score = 97.0
                reason = "Tối ưu nhất cho né vật cản 3D RGB-D & Visual Odometry."
            elif is_lidar:
                score = 85.0
                reason = "Kết hợp cực tốt với RGB-D cho bản đồ 360 độ."
            elif is_cam:
                score = 78.0
                reason = "Nhận diện đối tượng / thị giác máy nhẹ, tiết kiệm chi phí."
            elif is_imu:
                score = 74.0
                reason = "Ổn định khung hình và định hướng robot."
        elif mission_profile == "balance_imu":
            if is_imu:
                score = 98.0
                reason = "Bắt buộc cho robot tự cân bằng / chân đi bộ (LQR + EKF)."
            elif is_ultra:
                score = 64.0
                reason = "Cảnh báo vật cản trước mặt siêu nhẹ."
            elif is_lidar:
                score = 60.0
                reason = "Khối lượng lớn hơn với robot cân bằng cỡ nhỏ."
        else:  # low_cost_edu
            if is_imu:
                score = 92.0
                reason = "Rẻ, nhẹ, tương thích trực tiếp ESP32/Arduino qua I2C."
            elif is_ultra:
                score = 88.0
                reason = "Chi phí rất thấp, dễ lập trình né vật cản cơ bản."
            elif is_cam:
                score = 76.0
                reason = "Phù hợp học xử lý ảnh cơ bản trên Raspberry Pi."

        sensors_ranked.append({
            "id": hid,
            "name": str(hw.get("name") or hid),
            "mass_g": mass_g,
            "unit_price_usd": round(price, 2),
            "mission_profile": mission_profile,
            "score": round(score, 1),
            "verdict": _verdict(score, score >= 82.0, score >= 62.0),
            "reason": reason,
        })
    sensors_ranked.sort(key=lambda x: x["score"], reverse=True)

    # 9) Compose Recommended Bundle
    top_motor = motors_ranked[0] if motors_ranked else None
    top_bat = batteries_ranked[0] if batteries_ranked else None
    top_drv = drivers_ranked[0] if drivers_ranked else None
    top_brd = boards_ranked[0] if boards_ranked else None
    top_sen = sensors_ranked[0] if sensors_ranked else None
    top_mat = materials_ranked[0] if materials_ranked else None

    act_qty = sim_act_qty if sim_act_qty > 0 else (2 if math_kind == "balancer_lqr" else (1 if math_kind == "joint_pd" else 4))
    total_usd = 0.0
    total_hw_g = 0.0
    if top_motor:
        total_usd += top_motor["unit_price_usd"] * act_qty
        total_hw_g += top_motor["mass_g"] * act_qty
    if top_bat:
        total_usd += top_bat["unit_price_usd"]
        total_hw_g += top_bat["mass_g"]
    if top_drv and top_motor and top_motor["category"] == "motor":
        total_usd += top_drv["unit_price_usd"]
        total_hw_g += top_drv["mass_g"]
    if top_brd:
        total_usd += top_brd["unit_price_usd"]
        total_hw_g += top_brd["mass_g"]
    if top_sen:
        total_usd += top_sen["unit_price_usd"]
        total_hw_g += top_sen["mass_g"]

    bundle_summary = (
        f"Combo tối ưu đề xuất: {act_qty}x {top_motor['name'] if top_motor else '—'}, "
        f"{top_bat['name'] if top_bat else '—'}, "
        f"{top_brd['name'] if top_brd else '—'}, "
        f"{top_sen['name'] if top_sen else '—'}, "
        f"vật liệu khung {top_mat['id'] if top_mat else '—'}."
    )

    has_manual = any(
        val is not None and _safe_float(val) > 0
        for val in (man_torque, man_rpm, man_current, man_shock, man_voltage)
    )
    if has_sim and has_math:
        data_provenance = "real_sim_and_math"
    elif has_sim:
        data_provenance = "real_sim_only"
    elif has_math:
        data_provenance = "real_math_only"
    elif has_manual:
        data_provenance = "manual_specs"
    else:
        data_provenance = "default_baseline"
        control_notes.insert(
            0,
            "Chưa có dữ liệu thực đo từ Tab 4 (MuJoCo) hoặc Tab 5 (MathLab) — đang dùng mức tham chiếu tối thiểu. Hãy chạy Tab 4/Tab 5 hoặc nhập thông số tay trước khi chốt linh kiện.",
        )

    base_cost_usd = (
        (_safe_float(top_drv.get("unit_price_usd"), 0.0) if (top_drv and top_motor and top_motor["category"] == "motor") else 0.0)
        + (_safe_float(top_brd.get("unit_price_usd"), 0.0) if top_brd else 0.0)
        + (_safe_float(top_sen.get("unit_price_usd"), 0.0) if top_sen else 0.0)
    )
    base_mass_g = (
        (_safe_float(top_drv.get("mass_g"), 0.0) if (top_drv and top_motor and top_motor["category"] == "motor") else 0.0)
        + (_safe_float(top_brd.get("mass_g"), 0.0) if top_brd else 0.0)
        + (_safe_float(top_sen.get("mass_g"), 0.0) if top_sen else 0.0)
    )
    part_vol_cm3 = _safe_float((part_physics or {}).get("volume_cm3"), 35.0)
    pareto_frontier = compute_pareto_frontier(
        motors_ranked=motors_ranked,
        batteries_ranked=batteries_ranked,
        materials_ranked=materials_ranked,
        actuator_qty=act_qty,
        base_cost_usd=base_cost_usd,
        base_mass_g=base_mass_g,
        part_vol_cm3=part_vol_cm3,
    )

    return {
        "derived_requirements": {
            "target_safety_factor": target_sf,
            "target_runtime_min": target_runtime_min,
            "ambient_temp_c": ambient_temp_c,
            "req_torque_nm": round(req_torque_nm, 4),
            "design_torque_nm": round(design_torque_nm, 4),
            "req_rpm": round(req_rpm, 1),
            "design_rpm": round(design_rpm, 1),
            "req_voltage_v": round(req_voltage_v, 1),
            "req_peak_current_a": round(req_peak_i, 2),
            "req_avg_current_a": round(req_avg_i, 2),
            "req_shock_force_n": round(req_shock_n, 1),
            "est_bending_stress_mpa": round(sigma_est_mpa, 2),
            "fem_verified": fem_verified,
            "fem_peak_stress_mpa": fem_peak_stress_mpa,
            "fem_max_temp_c": fem_max_temp_c,
            "total_mass_kg": round(total_mass_kg, 3),
            "data_provenance": "tab2_fem" if fem_verified and data_provenance == "default_baseline" else data_provenance,
            "has_real_inputs": data_provenance != "default_baseline" or fem_verified,
            "sources_used": {
                "tab4_sim": has_sim,
                "tab5_mathlab": has_math,
                "tab2_cad": has_cad,
                "tab2_fem": fem_verified,
            },
        },
        "control_tuning_notes": control_notes or ["Đang dùng giá trị tải tiêu chuẩn — chạy thêm Tab 4 & Tab 5 để hệ thống tự lấy số liệu thực."],
        "motors_ranked": motors_ranked,
        "batteries_ranked": batteries_ranked,
        "drivers_ranked": drivers_ranked,
        "boards_ranked": boards_ranked,
        "sensors_ranked": sensors_ranked,
        "materials_ranked": materials_ranked,
        "recommended_bundle": {
            "actuator_qty": act_qty,
            "motor": top_motor,
            "battery": top_bat,
            "driver": top_drv if (top_motor and top_motor["category"] == "motor") else None,
            "board": top_brd,
            "sensor": top_sen,
            "material": top_mat,
            "estimated_bom_usd": round(total_usd, 2),
            "total_hardware_mass_g": round(total_hw_g, 1),
            "est_runtime_min": top_bat["est_runtime_min"] if top_bat else 0.0,
            "motor_torque_sf": top_motor["torque_sf"] if top_motor else 0.0,
            "material_sf_xy": top_mat["sf_xy"] if top_mat else 0.0,
            "summary": bundle_summary,
        },
        "pareto_frontier": pareto_frontier,
    }
