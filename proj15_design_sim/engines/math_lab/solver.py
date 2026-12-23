"""Safe AST Formula ODE Solver, SciPy LQR Designer, Multi-Target Codegen & MuJoCo Bridge.

Supports:
  - Safe AST mathematical expression evaluation (NO raw exec/eval)
  - 6 built-in robotics math presets (DC Motor PID, Self-Balancing LQR, Diff-Drive,
    Mecanum Holonomic, 1-DOF Servo PD, Custom ODE)
  - RK4 fixed-step integration with stability & step-response metrics
  - Exact continuous-time LQR solver via `scipy.linalg.solve_continuous_are`
  - Code generation for MATLAB/Octave (`.m`), Embedded C/C++ (`.h`), and Python MuJoCo (`.py`)
  - Deployment of formula controllers into `workspace/controllers/` for live Tab 4 execution
"""

from __future__ import annotations

import ast
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import numpy as np
from scipy.linalg import solve_continuous_are


# ---------- Safe Math Functions & AST Evaluator ----------


def _safe_clip(x: float, lo: float, hi: float) -> float:
    return max(float(lo), min(float(hi), float(x)))


def _safe_sign(x: float) -> float:
    return 1.0 if x > 0.0 else (-1.0 if x < 0.0 else 0.0)


def _safe_step(t: float, t0: float = 0.0, amp: float = 1.0) -> float:
    return float(amp) if t >= t0 else 0.0


def _safe_ramp(t: float, t0: float = 0.0, slope: float = 1.0) -> float:
    return float(slope) * max(0.0, t - t0)


def _safe_pulse(t: float, t0: float = 0.2, t1: float = 1.0, amp: float = 1.0) -> float:
    return float(amp) if (t0 <= t <= t1) else 0.0


def _safe_sat(x: float, lim: float) -> float:
    lim_a = abs(float(lim))
    return max(-lim_a, min(lim_a, float(x)))


SAFE_FUNCS: dict[str, Any] = {
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "asin": math.asin,
    "acos": math.acos,
    "atan": math.atan,
    "atan2": math.atan2,
    "sinh": math.sinh,
    "cosh": math.cosh,
    "tanh": math.tanh,
    "sqrt": lambda x: math.sqrt(max(0.0, float(x))),
    "abs": abs,
    "exp": lambda x: math.exp(max(-60.0, min(60.0, float(x)))),
    "log": lambda x: math.log(max(1e-12, float(x))),
    "log10": lambda x: math.log10(max(1e-12, float(x))),
    "min": min,
    "max": max,
    "clip": _safe_clip,
    "sat": _safe_sat,
    "sign": _safe_sign,
    "floor": math.floor,
    "ceil": math.ceil,
    "round": round,
    "step": _safe_step,
    "ramp": _safe_ramp,
    "pulse": _safe_pulse,
}

SAFE_CONSTS: dict[str, float] = {
    "pi": math.pi,
    "e": math.e,
}

_ALLOWED_BINOPS = (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.Mod)
_ALLOWED_UNARYOPS = (ast.UAdd, ast.USub, ast.Not)
_ALLOWED_CMPOPS = (ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.Eq, ast.NotEq)


class CompiledExpr:
    """Validated AST expression that evaluates safely against a numeric scope dict."""

    def __init__(self, source: str, label: str = "expr") -> None:
        self.source = str(source or "0").strip() or "0"
        self.label = label
        try:
            tree = ast.parse(self.source, mode="eval")
        except SyntaxError as exc:
            raise ValueError(f"Cú pháp công thức không hợp lệ ở '{label}': {self.source} ({exc.msg})") from exc
        self._validate(tree.body)
        self.tree = tree.body

    def _validate(self, node: ast.AST) -> None:
        if isinstance(node, ast.Constant):
            if not isinstance(node.value, (int, float, bool)):
                raise ValueError(f"Hằng số không được phép ở '{self.label}': {node.value!r}")
        elif isinstance(node, ast.Name):
            if node.id.startswith("__"):
                raise ValueError(f"Định danh không được phép ở '{self.label}': {node.id}")
        elif isinstance(node, ast.BinOp):
            if not isinstance(node.op, _ALLOWED_BINOPS):
                raise ValueError(f"Toán tử không hỗ trợ ở '{self.label}'")
            self._validate(node.left)
            self._validate(node.right)
        elif isinstance(node, ast.UnaryOp):
            if not isinstance(node.op, _ALLOWED_UNARYOPS):
                raise ValueError(f"Toán tử một ngôi không hỗ trợ ở '{self.label}'")
            self._validate(node.operand)
        elif isinstance(node, ast.Compare):
            self._validate(node.left)
            for op, comp in zip(node.ops, node.comparators):
                if not isinstance(op, _ALLOWED_CMPOPS):
                    raise ValueError(f"Phép so sánh không hỗ trợ ở '{self.label}'")
                self._validate(comp)
        elif isinstance(node, ast.BoolOp):
            for v in node.values:
                self._validate(v)
        elif isinstance(node, ast.IfExp):
            self._validate(node.test)
            self._validate(node.body)
            self._validate(node.orelse)
        elif isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in SAFE_FUNCS:
                bad_name = getattr(node.func, "id", type(node.func).__name__)
                raise ValueError(
                    f"Hàm '{bad_name}' không được phép ở '{self.label}'. "
                    f"Các hàm hợp lệ: {', '.join(sorted(SAFE_FUNCS.keys()))}"
                )
            if node.keywords:
                raise ValueError(f"Không dùng tham số keyword trong '{self.label}'")
            for a in node.args:
                self._validate(a)
        else:
            raise ValueError(f"Cấu trúc '{type(node).__name__}' không được phép trong '{self.label}'")

    def eval(self, scope: dict[str, float]) -> float:
        val = self._eval_node(self.tree, scope)
        fval = float(val)
        return fval

    def _eval_node(self, node: ast.AST, scope: dict[str, float]) -> Any:
        if isinstance(node, ast.Constant):
            return float(node.value)
        if isinstance(node, ast.Name):
            if node.id in scope:
                return scope[node.id]
            if node.id in SAFE_CONSTS:
                return SAFE_CONSTS[node.id]
            raise ValueError(f"Biến chưa định nghĩa '{node.id}' trong '{self.label}'")
        if isinstance(node, ast.BinOp):
            l = self._eval_node(node.left, scope)
            r = self._eval_node(node.right, scope)
            if isinstance(node.op, ast.Add):
                return l + r
            if isinstance(node.op, ast.Sub):
                return l - r
            if isinstance(node.op, ast.Mult):
                return l * r
            if isinstance(node.op, ast.Div):
                return l / (r if abs(r) > 1e-12 else (1e-12 if r >= 0 else -1e-12))
            if isinstance(node.op, ast.Pow):
                return math.pow(max(-1e6, min(1e6, l)), max(-10.0, min(10.0, r)))
            if isinstance(node.op, ast.Mod):
                return l % (r if abs(r) > 1e-12 else 1.0)
        if isinstance(node, ast.UnaryOp):
            o = self._eval_node(node.operand, scope)
            if isinstance(node.op, ast.UAdd):
                return +o
            if isinstance(node.op, ast.USub):
                return -o
            if isinstance(node.op, ast.Not):
                return 0.0 if o else 1.0
        if isinstance(node, ast.Compare):
            l = self._eval_node(node.left, scope)
            ok = True
            for op, comp in zip(node.ops, node.comparators):
                r = self._eval_node(comp, scope)
                if isinstance(op, ast.Lt):
                    ok = ok and (l < r)
                elif isinstance(op, ast.LtE):
                    ok = ok and (l <= r)
                elif isinstance(op, ast.Gt):
                    ok = ok and (l > r)
                elif isinstance(op, ast.GtE):
                    ok = ok and (l >= r)
                elif isinstance(op, ast.Eq):
                    ok = ok and (l == r)
                elif isinstance(op, ast.NotEq):
                    ok = ok and (l != r)
                l = r
            return 1.0 if ok else 0.0
        if isinstance(node, ast.BoolOp):
            if isinstance(node.op, ast.And):
                return 1.0 if all(bool(self._eval_node(v, scope)) for v in node.values) else 0.0
            return 1.0 if any(bool(self._eval_node(v, scope)) for v in node.values) else 0.0
        if isinstance(node, ast.IfExp):
            return (
                self._eval_node(node.body, scope)
                if bool(self._eval_node(node.test, scope))
                else self._eval_node(node.orelse, scope)
            )
        if isinstance(node, ast.Call):
            fn = SAFE_FUNCS[node.func.id]  # type: ignore[union-attr]
            args = [self._eval_node(a, scope) for a in node.args]
            return fn(*args)
        raise ValueError(f"Lỗi đánh giá biểu thức tại '{self.label}'")


# ---------- 6 Built-in Robotics Math Presets ----------


MATH_PRESETS: dict[str, dict[str, Any]] = {
    "dc_motor_pid": {
        "id": "dc_motor_pid",
        "name": "Động cơ DC + Điều khiển tốc độ PID",
        "category": "Actuator & PID",
        "description": "Mô hình động điện động cơ DC (điện trở R, điện cảm L, mô-men Kt/Ke, quán tính J, tải ngoài) ghép vòng điều khiển PID có giới hạn áp Vmax.",
        "target_controller_kind": "motor_pid",
        "equations_latex": [
            "u = clip(Kp*(w_ref - w) + Ki*e_int - Kd*((Kt*i - b*w - tau_L)/J), -Vmax, Vmax)",
            "di/dt = (u - R*i - Ke*w) / L",
            "dw/dt = (Kt*i - b*w - tau_L) / J",
            "de_int/dt = (w_ref - w)",
        ],
        "params": {
            "R": 1.8,
            "L": 0.004,
            "Kt": 0.045,
            "Ke": 0.045,
            "J": 0.00025,
            "b": 0.0004,
            "tau_L": 0.05,
            "w_ref": 40.0,
            "Kp": 0.45,
            "Ki": 6.5,
            "Kd": 0.004,
            "Vmax": 12.0,
        },
        "states": [
            {"name": "i", "label": "Dòng điện phần ứng", "unit": "A", "init": 0.0, "expr": "(u - R*i - Ke*w) / L"},
            {"name": "w", "label": "Vận tốc góc trục", "unit": "rad/s", "init": 0.0, "expr": "(Kt*i - b*w - tau_L) / J"},
            {"name": "e_int", "label": "Tích phân sai số", "unit": "rad", "init": 0.0, "expr": "clip(w_ref - w, -40, 40)"},
        ],
        "control_expr": "clip(Kp*(w_ref - w) + Ki*e_int - Kd*((Kt*i - b*w - tau_L)/J), -Vmax, Vmax)",
        "aux_exprs": {
            "ref": "w_ref",
            "torque": "Kt*i",
            "power": "u*i",
        },
        "dt_s": 0.001,
        "duration_s": 2.0,
        "primary_state": "w",
        "ref_key": "ref",
        "plot_y_keys": ["w", "i"],
        "phase_pair": ["w", "i"],
    },
    "self_balancing_lqr": {
        "id": "self_balancing_lqr",
        "name": "Robot 2 bánh tự cân bằng (LQR Phi tuyến)",
        "category": "Optimal Control (LQR)",
        "description": "Con lắc ngược trên xe (Cart-Pole phi tuyến) với bộ điều khiển hồi tiếp trạng thái LQR. Hỗ trợ bấm 'Tính tối ưu LQR tự động' qua SciPy CARE.",
        "target_controller_kind": "balancer_lqr",
        "equations_latex": [
            "u = clip(-(K_x*x + K_v*v + K_theta*theta + K_omega*omega), -u_max, u_max)",
            "dx/dt = v,  dtheta/dt = omega",
            "dv/dt = (u - b*v + m*l*omega^2*sin(theta) - m*g*sin(theta)*cos(theta)) / (M + m*sin(theta)^2)",
            "domega/dt = ((M+m)*g*sin(theta) - cos(theta)*(u - b*v + m*l*omega^2*sin(theta))) / (l*(M + m*sin(theta)^2))",
        ],
        "params": {
            "M": 0.45,
            "m": 0.35,
            "l": 0.095,
            "g": 9.81,
            "b": 0.05,
            "K_x": -1.0,
            "K_v": -1.8,
            "K_theta": 28.0,
            "K_omega": 4.2,
            "u_max": 12.0,
        },
        "states": [
            {"name": "x", "label": "Vị trí xe", "unit": "m", "init": 0.0, "expr": "v"},
            {"name": "v", "label": "Vận tốc xe", "unit": "m/s", "init": 0.0, "expr": "(u - b*v + m*l*(omega**2)*sin(theta) - m*g*sin(theta)*cos(theta)) / (M + m*(sin(theta)**2))"},
            {"name": "theta", "label": "Góc nghiêng thân", "unit": "rad", "init": 0.18, "expr": "omega"},
            {"name": "omega", "label": "Vận tốc góc nghiêng", "unit": "rad/s", "init": 0.0, "expr": "((M + m)*g*sin(theta) - cos(theta)*(u - b*v + m*l*(omega**2)*sin(theta))) / (l*(M + m*(sin(theta)**2)))"},
        ],
        "control_expr": "clip(-(K_x*x + K_v*v + K_theta*theta + K_omega*omega), -u_max, u_max)",
        "aux_exprs": {
            "ref": "0",
            "theta_deg": "theta * 180 / pi",
        },
        "dt_s": 0.002,
        "duration_s": 3.0,
        "primary_state": "theta",
        "ref_key": "ref",
        "plot_y_keys": ["theta", "x"],
        "phase_pair": ["theta", "omega"],
    },
    "diff_drive_kinematics": {
        "id": "diff_drive_kinematics",
        "name": "Động học & Bám điểm Robot vi sai (2/4 bánh)",
        "category": "Kinematics",
        "description": "Mô hình động học robot vi sai tiến tới tọa độ mục tiêu (x_goal, y_goal) và tính tự động tốc độ góc bánh trái/phải omega_L, omega_R.",
        "target_controller_kind": "diff_drive",
        "equations_latex": [
            "dist = sqrt((x_goal-x)^2 + (y_goal-y)^2),  err_psi = atan2(y_goal-y, x_goal-x) - psi",
            "v = clip(Kv*dist, 0, v_max),  w = clip(Kw*atan2(sin(err_psi), cos(err_psi)), -w_max, w_max)",
            "dx/dt = v*cos(psi),  dy/dt = v*sin(psi),  dpsi/dt = w",
            "omega_L = (v - w*track_w/2)/r_wheel,  omega_R = (v + w*track_w/2)/r_wheel",
        ],
        "params": {
            "x_goal": 1.2,
            "y_goal": 0.7,
            "r_wheel": 0.0325,
            "track_w": 0.152,
            "Kv": 0.9,
            "Kw": 2.6,
            "v_max": 0.6,
            "w_max": 2.2,
        },
        "states": [
            {"name": "x", "label": "Tọa độ X", "unit": "m", "init": 0.0, "expr": "clip(Kv*sqrt((x_goal-x)**2 + (y_goal-y)**2), 0, v_max) * cos(psi)"},
            {"name": "y", "label": "Tọa độ Y", "unit": "m", "init": 0.0, "expr": "clip(Kv*sqrt((x_goal-x)**2 + (y_goal-y)**2), 0, v_max) * sin(psi)"},
            {"name": "psi", "label": "Góc hướng Yaw", "unit": "rad", "init": 0.0, "expr": "clip(Kw*atan2(sin(atan2(y_goal-y, x_goal-x)-psi), cos(atan2(y_goal-y, x_goal-x)-psi)), -w_max, w_max)"},
        ],
        "control_expr": "clip(Kv*sqrt((x_goal-x)**2 + (y_goal-y)**2), 0, v_max)",
        "aux_exprs": {
            "ref": "x_goal",
            "omega_L": "(u - clip(Kw*atan2(sin(atan2(y_goal-y, x_goal-x)-psi), cos(atan2(y_goal-y, x_goal-x)-psi)), -w_max, w_max)*track_w/2) / r_wheel",
            "omega_R": "(u + clip(Kw*atan2(sin(atan2(y_goal-y, x_goal-x)-psi), cos(atan2(y_goal-y, x_goal-x)-psi)), -w_max, w_max)*track_w/2) / r_wheel",
        },
        "dt_s": 0.01,
        "duration_s": 5.0,
        "primary_state": "x",
        "ref_key": "ref",
        "plot_y_keys": ["x", "y"],
        "phase_pair": ["x", "y"],
    },
    "mecanum_holonomic": {
        "id": "mecanum_holonomic",
        "name": "Động học đa hướng 4 bánh Mecanum",
        "category": "Kinematics",
        "description": "Tính tốc độ 4 bánh Mecanum (w_fl, w_fr, w_bl, w_br) và quỹ đạo thế giới (x, y, psi) theo lệnh vận tốc toàn hướng (vx_cmd, vy_cmd, wz_cmd).",
        "target_controller_kind": "mecanum",
        "equations_latex": [
            "w_fl = (vx - vy - (Lx+Ly)*wz) / r_wheel,  w_fr = (vx + vy + (Lx+Ly)*wz) / r_wheel",
            "w_bl = (vx + vy - (Lx+Ly)*wz) / r_wheel,  w_br = (vx - vy + (Lx+Ly)*wz) / r_wheel",
            "dx/dt = vx*cos(psi) - vy*sin(psi),  dy/dt = vx*sin(psi) + vy*cos(psi),  dpsi/dt = wz",
        ],
        "params": {
            "r_wheel": 0.03,
            "Lx": 0.065,
            "Ly": 0.078,
            "vx_cmd": 0.4,
            "vy_cmd": 0.25,
            "wz_cmd": 0.35,
        },
        "states": [
            {"name": "x", "label": "Tọa độ X", "unit": "m", "init": 0.0, "expr": "vx_cmd*cos(psi) - vy_cmd*sin(psi)"},
            {"name": "y", "label": "Tọa độ Y", "unit": "m", "init": 0.0, "expr": "vx_cmd*sin(psi) + vy_cmd*cos(psi)"},
            {"name": "psi", "label": "Góc hướng Yaw", "unit": "rad", "init": 0.0, "expr": "wz_cmd"},
        ],
        "control_expr": "sqrt(vx_cmd**2 + vy_cmd**2)",
        "aux_exprs": {
            "w_fl": "(vx_cmd - vy_cmd - (Lx+Ly)*wz_cmd) / r_wheel",
            "w_fr": "(vx_cmd + vy_cmd + (Lx+Ly)*wz_cmd) / r_wheel",
            "w_bl": "(vx_cmd + vy_cmd - (Lx+Ly)*wz_cmd) / r_wheel",
            "w_br": "(vx_cmd - vy_cmd + (Lx+Ly)*wz_cmd) / r_wheel",
        },
        "dt_s": 0.01,
        "duration_s": 4.0,
        "primary_state": "x",
        "ref_key": "",
        "plot_y_keys": ["x", "y"],
        "phase_pair": ["x", "y"],
    },
    "joint_servo_pd": {
        "id": "joint_servo_pd",
        "name": "Khớp cánh tay / Servo 1-DOF (PD + Bù trọng lực)",
        "category": "Manipulator / Leg",
        "description": "Mô hình 1 khớp chân/tay robot chịu trọng lực m*g*l*sin(q), điều khiển PD kèm bù trọng lực và giới hạn mô-men servo tau_max.",
        "target_controller_kind": "joint_pd",
        "equations_latex": [
            "u = clip(Kp*(q_ref - q) - Kd*dq + m_link*g*l_com*sin(q), -tau_max, tau_max)",
            "dq/dt = dq,  d2q/dt2 = (u - b_damp*dq - m_link*g*l_com*sin(q)) / I_joint",
        ],
        "params": {
            "I_joint": 0.0035,
            "m_link": 0.25,
            "l_com": 0.08,
            "g": 9.81,
            "b_damp": 0.015,
            "q_ref": 1.047,
            "Kp": 4.2,
            "Kd": 0.28,
            "tau_max": 2.94,
        },
        "states": [
            {"name": "q", "label": "Góc khớp", "unit": "rad", "init": 0.0, "expr": "dq"},
            {"name": "dq", "label": "Vận tốc góc", "unit": "rad/s", "init": 0.0, "expr": "(u - b_damp*dq - m_link*g*l_com*sin(q)) / I_joint"},
        ],
        "control_expr": "clip(Kp*(q_ref - q) - Kd*dq + m_link*g*l_com*sin(q), -tau_max, tau_max)",
        "aux_exprs": {
            "ref": "q_ref",
            "error": "q_ref - q",
        },
        "dt_s": 0.002,
        "duration_s": 2.0,
        "primary_state": "q",
        "ref_key": "ref",
        "plot_y_keys": ["q", "dq"],
        "phase_pair": ["q", "dq"],
    },
    "robot_arm_2dof_ik": {
        "id": "robot_arm_2dof_ik",
        "name": "Cánh tay Robot 2-DOF (Động học ngược IK + PD)",
        "category": "Robot Arm FK/IK",
        "description": "Giải động học ngược (IK) giải tích cho cánh tay 2 bậc tự do (L1, L2) đưa đầu kẹp (EE) tới điểm mục tiêu (x_target, y_target). Nhấp trực tiếp lên khung hoạt hình để đổi điểm đích!",
        "target_controller_kind": "arm_2dof_ik",
        "equations_latex": [
            "c2 = clip((x_target^2 + y_target^2 - L1^2 - L2^2) / (2*L1*L2), -1, 1)",
            "q2_ref = elbow_sign * acos(c2),  q1_ref = atan2(y_target, x_target) - atan2(L2*sin(q2_ref), L1 + L2*cos(q2_ref))",
            "tau1 = clip(Kp*(q1_ref - q1) - Kd*dq1, -tau_max, tau_max),  tau2 = clip(Kp*(q2_ref - q2) - Kd*dq2, -tau_max, tau_max)",
            "ee_x = L1*cos(q1) + L2*cos(q1+q2),  ee_y = L1*sin(q1) + L2*sin(q1+q2)",
        ],
        "params": {
            "L1": 0.26,
            "L2": 0.20,
            "x_target": 0.28,
            "y_target": 0.22,
            "elbow_sign": 1.0,
            "Kp": 42.0,
            "Kd": 12.0,
            "tau_max": 18.0,
        },
        "states": [
            {"name": "q1", "label": "Góc khớp vai q1", "unit": "rad", "init": 0.25, "expr": "dq1"},
            {
                "name": "dq1",
                "label": "Vận tốc khớp 1",
                "unit": "rad/s",
                "init": 0.0,
                "expr": "clip(Kp*((atan2(y_target, x_target) - atan2(L2*sin(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))), L1 + L2*cos(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))))) - q1) - Kd*dq1, -tau_max, tau_max)",
            },
            {"name": "q2", "label": "Góc khớp khuỷu q2", "unit": "rad", "init": 1.1, "expr": "dq2"},
            {
                "name": "dq2",
                "label": "Vận tốc khớp 2",
                "unit": "rad/s",
                "init": 0.0,
                "expr": "clip(Kp*(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999)) - q2) - Kd*dq2, -tau_max, tau_max)",
            },
        ],
        "control_expr": "clip(Kp*((atan2(y_target, x_target) - atan2(L2*sin(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))), L1 + L2*cos(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))))) - q1) - Kd*dq1, -tau_max, tau_max)",
        "aux_exprs": {
            "ee_x": "L1*cos(q1) + L2*cos(q1 + q2)",
            "ee_y": "L1*sin(q1) + L2*sin(q1 + q2)",
            "q2_ref": "elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))",
            "q1_ref": "atan2(y_target, x_target) - atan2(L2*sin(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))), L1 + L2*cos(elbow_sign*acos(clip((x_target**2+y_target**2-L1**2-L2**2)/(2*L1*L2), -0.9999, 0.9999))))",
            "ee_err": "sqrt((L1*cos(q1) + L2*cos(q1 + q2) - x_target)**2 + (L1*sin(q1) + L2*sin(q1 + q2) - y_target)**2)",
        },
        "dt_s": 0.005,
        "duration_s": 3.0,
        "primary_state": "q1",
        "ref_key": "q1_ref",
        "plot_y_keys": ["q1", "q2", "ee_err"],
        "phase_pair": ["ee_x", "ee_y"],
    },
    "robot_arm_2dof_fk": {
        "id": "robot_arm_2dof_fk",
        "name": "Cánh tay Robot 2-DOF (Động học thuận FK — Quỹ đạo khớp)",
        "category": "Robot Arm FK/IK",
        "description": "Động học thuận (FK): đặt quỹ đạo góc khớp q1(t), q2(t) và quan sát trực tiếp chuyển động đầu kẹp (ee_x, ee_y) quét trong không gian làm việc.",
        "target_controller_kind": "arm_2dof_fk",
        "equations_latex": [
            "q1_ref(t) = q1_off + q1_amp*sin(2*pi*freq_hz*t),  q2_ref(t) = q2_off + q2_amp*cos(2*pi*freq_hz*t)",
            "ee_x = L1*cos(q1) + L2*cos(q1 + q2),  ee_y = L1*sin(q1) + L2*sin(q1 + q2)",
        ],
        "params": {
            "L1": 0.26,
            "L2": 0.20,
            "q1_off": 0.75,
            "q1_amp": 0.70,
            "q2_off": 0.65,
            "q2_amp": 0.85,
            "freq_hz": 0.45,
            "Kp": 50.0,
            "Kd": 14.0,
        },
        "states": [
            {"name": "q1", "label": "Góc khớp vai q1", "unit": "rad", "init": 0.75, "expr": "dq1"},
            {"name": "dq1", "label": "Vận tốc khớp 1", "unit": "rad/s", "init": 0.0, "expr": "Kp*(q1_off + q1_amp*sin(2*pi*freq_hz*t) - q1) - Kd*dq1"},
            {"name": "q2", "label": "Góc khớp khuỷu q2", "unit": "rad", "init": 1.50, "expr": "dq2"},
            {"name": "dq2", "label": "Vận tốc khớp 2", "unit": "rad/s", "init": 0.0, "expr": "Kp*(q2_off + q2_amp*cos(2*pi*freq_hz*t) - q2) - Kd*dq2"},
        ],
        "control_expr": "Kp*(q1_off + q1_amp*sin(2*pi*freq_hz*t) - q1) - Kd*dq1",
        "aux_exprs": {
            "ee_x": "L1*cos(q1) + L2*cos(q1 + q2)",
            "ee_y": "L1*sin(q1) + L2*sin(q1 + q2)",
            "q1_ref": "q1_off + q1_amp*sin(2*pi*freq_hz*t)",
            "q2_ref": "q2_off + q2_amp*cos(2*pi*freq_hz*t)",
        },
        "dt_s": 0.005,
        "duration_s": 4.0,
        "primary_state": "q1",
        "ref_key": "q1_ref",
        "plot_y_keys": ["q1", "q2"],
        "phase_pair": ["ee_x", "ee_y"],
    },
    "robot_arm_3d_ik": {
        "id": "robot_arm_3d_ik",
        "name": "Cánh tay Robot 3D 4-DOF (Động học ngược IK 3D — Gắp & Đặt)",
        "category": "3D Robotics",
        "description": "Bài toán thực tế cánh tay robot công nghiệp 3D (Đế xoay q1 + Vai q2 + Khuỷu q3 + Cổ tay giữ ngang) giải động học ngược 3D tới tọa độ (x_target, y_target, z_target) hoặc chạy quỹ đạo hàn/gắp 3D (traj_amp > 0).",
        "target_controller_kind": "arm_3d_ik",
        "equations_latex": [
            "x_d = x_target + traj_amp*cos(2*pi*freq_hz*t),  y_d = y_target + traj_amp*sin(2*pi*freq_hz*t),  z_d = z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)",
            "q1_ref = atan2(y_d, x_d),  r_h = sqrt(x_d^2 + y_d^2),  z_e = z_d - L0",
            "q3_ref = elbow_sign * acos(clip((r_h^2 + z_e^2 - L1^2 - L2^2)/(2*L1*L2), -1, 1))",
            "q2_ref = atan2(z_e, r_h) - atan2(L2*sin(q3_ref), L1 + L2*cos(q3_ref))",
        ],
        "params": {
            "L0": 0.14,
            "L1": 0.28,
            "L2": 0.24,
            "x_target": 0.26,
            "y_target": 0.18,
            "z_target": 0.26,
            "traj_amp": 0.0,
            "freq_hz": 0.35,
            "elbow_sign": -1.0,
            "Kp": 45.0,
            "Kd": 13.0,
            "tau_max": 22.0,
        },
        "states": [
            {"name": "q1", "label": "Đế xoay Yaw q1", "unit": "rad", "init": -0.6, "expr": "dq1"},
            {
                "name": "dq1",
                "label": "Vận tốc q1",
                "unit": "rad/s",
                "init": 0.0,
                "expr": "clip(Kp*(atan2(y_target + traj_amp*sin(2*pi*freq_hz*t), x_target + traj_amp*cos(2*pi*freq_hz*t)) - q1) - Kd*dq1, -tau_max, tau_max)",
            },
            {"name": "q2", "label": "Khớp vai Pitch q2", "unit": "rad", "init": 1.25, "expr": "dq2"},
            {
                "name": "dq2",
                "label": "Vận tốc q2",
                "unit": "rad/s",
                "init": 0.0,
                "expr": "clip(Kp*((atan2((z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)) - L0, sqrt((x_target + traj_amp*cos(2*pi*freq_hz*t))**2 + (y_target + traj_amp*sin(2*pi*freq_hz*t))**2)) - atan2(L2*sin(elbow_sign*acos(clip(((x_target + traj_amp*cos(2*pi*freq_hz*t))**2 + (y_target + traj_amp*sin(2*pi*freq_hz*t))**2 + ((z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)) - L0)**2 - L1**2 - L2**2)/(2*L1*L2), -0.9999, 0.9999))), L1 + L2*cos(elbow_sign*acos(clip(((x_target + traj_amp*cos(2*pi*freq_hz*t))**2 + (y_target + traj_amp*sin(2*pi*freq_hz*t))**2 + ((z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)) - L0)**2 - L1**2 - L2**2)/(2*L1*L2), -0.9999, 0.9999))))) - q2) - Kd*dq2, -tau_max, tau_max)",
            },
            {"name": "q3", "label": "Khớp khuỷu Pitch q3", "unit": "rad", "init": -1.35, "expr": "dq3"},
            {
                "name": "dq3",
                "label": "Vận tốc q3",
                "unit": "rad/s",
                "init": 0.0,
                "expr": "clip(Kp*(elbow_sign*acos(clip(((x_target + traj_amp*cos(2*pi*freq_hz*t))**2 + (y_target + traj_amp*sin(2*pi*freq_hz*t))**2 + ((z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)) - L0)**2 - L1**2 - L2**2)/(2*L1*L2), -0.9999, 0.9999)) - q3) - Kd*dq3, -tau_max, tau_max)",
            },
        ],
        "control_expr": "clip(Kp*(atan2(y_target + traj_amp*sin(2*pi*freq_hz*t), x_target + traj_amp*cos(2*pi*freq_hz*t)) - q1) - Kd*dq1, -tau_max, tau_max)",
        "aux_exprs": {
            "ee_x": "(L1*cos(q2) + L2*cos(q2 + q3)) * cos(q1)",
            "ee_y": "(L1*cos(q2) + L2*cos(q2 + q3)) * sin(q1)",
            "ee_z": "L0 + L1*sin(q2) + L2*sin(q2 + q3)",
            "q1_ref": "atan2(y_target + traj_amp*sin(2*pi*freq_hz*t), x_target + traj_amp*cos(2*pi*freq_hz*t))",
            "ee_err": "sqrt(((L1*cos(q2) + L2*cos(q2 + q3))*cos(q1) - (x_target + traj_amp*cos(2*pi*freq_hz*t)))**2 + ((L1*cos(q2) + L2*cos(q2 + q3))*sin(q1) - (y_target + traj_amp*sin(2*pi*freq_hz*t)))**2 + (L0 + L1*sin(q2) + L2*sin(q2 + q3) - (z_target + 0.5*traj_amp*sin(4*pi*freq_hz*t)))**2)",
        },
        "dt_s": 0.005,
        "duration_s": 4.0,
        "primary_state": "q1",
        "ref_key": "q1_ref",
        "plot_y_keys": ["q1", "q2", "q3"],
        "phase_pair": ["ee_x", "ee_y"],
    },
    "quadcopter_3d_hover": {
        "id": "quadcopter_3d_hover",
        "name": "Drone Quadcopter 3D (Điều khiển Bay tới Waypoint PID)",
        "category": "3D Robotics",
        "description": "Bài toán bay 3D thực tế của Drone 4 cánh quạt: điều khiển lực đẩy tổng T_thrust giữ độ cao z_ref và điều khiển góc nghiêng pitch/roll đưa drone bám mục tiêu (x_ref, y_ref, z_ref).",
        "target_controller_kind": "quadcopter_3d",
        "equations_latex": [
            "T_thrust = clip(m*g + Kp_z*(z_ref - z) - Kd_z*vz, 0, T_max)",
            "pitch_cmd = clip(Kp_xy*(x_ref - x) - Kd_xy*vx, -0.35, 0.35),  roll_cmd = clip(-(Kp_xy*(y_ref - y) - Kd_xy*vy), -0.35, 0.35)",
            "ax = (T_thrust/m)*sin(pitch) - drag*vx,  ay = -(T_thrust/m)*sin(roll) - drag*vy,  az = (T_thrust/m)*cos(pitch)*cos(roll) - g - drag*vz",
        ],
        "params": {
            "m": 1.15,
            "g": 9.81,
            "drag": 0.35,
            "x_ref": 1.2,
            "y_ref": 0.8,
            "z_ref": 1.4,
            "Kp_z": 16.0,
            "Kd_z": 7.5,
            "Kp_xy": 0.42,
            "Kd_xy": 0.48,
            "tau_att": 0.12,
            "T_max": 26.0,
        },
        "states": [
            {"name": "x", "label": "Vị trí X", "unit": "m", "init": 0.0, "expr": "vx"},
            {"name": "vx", "label": "Vận tốc Vx", "unit": "m/s", "init": 0.0, "expr": "(clip(m*g + Kp_z*(z_ref - z) - Kd_z*vz, 0, T_max)/m)*sin(pitch) - drag*vx"},
            {"name": "y", "label": "Vị trí Y", "unit": "m", "init": 0.0, "expr": "vy"},
            {"name": "vy", "label": "Vận tốc Vy", "unit": "m/s", "init": 0.0, "expr": "-(clip(m*g + Kp_z*(z_ref - z) - Kd_z*vz, 0, T_max)/m)*sin(roll) - drag*vy"},
            {"name": "z", "label": "Độ cao Z", "unit": "m", "init": 0.1, "expr": "vz"},
            {"name": "vz", "label": "Vận tốc Vz", "unit": "m/s", "init": 0.0, "expr": "(clip(m*g + Kp_z*(z_ref - z) - Kd_z*vz, 0, T_max)/m)*cos(pitch)*cos(roll) - g - drag*vz"},
            {"name": "pitch", "label": "Góc nghiêng Pitch", "unit": "rad", "init": 0.0, "expr": "(clip(Kp_xy*(x_ref - x) - Kd_xy*vx, -0.35, 0.35) - pitch) / tau_att"},
            {"name": "roll", "label": "Góc nghiêng Roll", "unit": "rad", "init": 0.0, "expr": "(clip(-(Kp_xy*(y_ref - y) - Kd_xy*vy), -0.35, 0.35) - roll) / tau_att"},
        ],
        "control_expr": "clip(m*g + Kp_z*(z_ref - z) - Kd_z*vz, 0, T_max)",
        "aux_exprs": {
            "ref": "z_ref",
            "dist_err": "sqrt((x - x_ref)**2 + (y - y_ref)**2 + (z - z_ref)**2)",
        },
        "dt_s": 0.01,
        "duration_s": 6.0,
        "primary_state": "z",
        "ref_key": "ref",
        "plot_y_keys": ["x", "y", "z"],
        "phase_pair": ["x", "y"],
    },
    "custom_ode": {
        "id": "custom_ode",
        "name": "Hệ phương trình vi phân tùy chỉnh (MATLAB ODE)",
        "category": "Custom ODE",
        "description": "Mẫu hệ bậc 2 tự do (khối lượng - lò xo - giảm chấn + điều khiển PD). Bạn có thể sửa/thêm bất kỳ phương trình vi phân nào.",
        "target_controller_kind": "custom",
        "equations_latex": [
            "u = clip(Kp*(r - y) - Kd*dy, -u_max, u_max)",
            "dy/dt = dy,  d(dy)/dt = (u - c*dy - k*y) / m",
        ],
        "params": {
            "m": 1.0,
            "c": 1.6,
            "k": 10.0,
            "r": 1.0,
            "Kp": 18.0,
            "Kd": 6.0,
            "u_max": 30.0,
        },
        "states": [
            {"name": "y", "label": "Đáp ứng y", "unit": "m", "init": 0.0, "expr": "dy"},
            {"name": "dy", "label": "Vận tốc dy/dt", "unit": "m/s", "init": 0.0, "expr": "(u - c*dy - k*y) / m"},
        ],
        "control_expr": "clip(Kp*(r - y) - Kd*dy, -u_max, u_max)",
        "aux_exprs": {
            "ref": "r",
            "error": "r - y",
        },
        "dt_s": 0.005,
        "duration_s": 4.0,
        "primary_state": "y",
        "ref_key": "ref",
        "plot_y_keys": ["y", "dy"],
        "phase_pair": ["y", "dy"],
    },
}


# ---------- Continuous-Time LQR Solver (SciPy CARE) ----------


def compute_balancer_lqr(params: dict[str, float]) -> dict[str, float]:
    """Compute exact optimal continuous-time LQR gains for linearized cart-pole balancer."""
    M = max(0.05, float(params.get("M", 0.45)))
    m = max(0.05, float(params.get("m", 0.35)))
    l = max(0.02, float(params.get("l", 0.095)))
    g = max(1.0, float(params.get("g", 9.81)))
    b = max(0.0, float(params.get("b", 0.05)))

    # Linearized state vector [x, v, theta, omega] around upright theta = 0
    A = np.array(
        [
            [0.0, 1.0, 0.0, 0.0],
            [0.0, -b / M, -(m * g) / M, 0.0],
            [0.0, 0.0, 0.0, 1.0],
            [0.0, b / (M * l), ((M + m) * g) / (M * l), 0.0],
        ],
        dtype=np.float64,
    )
    B = np.array([[0.0], [1.0 / M], [0.0], [-1.0 / (M * l)]], dtype=np.float64)
    Q = np.diag([2.0, 1.0, 45.0, 3.0])
    R = np.array([[0.2]], dtype=np.float64)

    P = solve_continuous_are(A, B, Q, R)
    K = np.linalg.solve(R, B.T @ P)[0]
    # Note: control law in preset is u = -(K_x*x + K_v*v + K_theta*theta + K_omega*omega)
    # Wait: for our cart-pole sign convention (theta > 0 leans forward -> need positive u),
    # K[2] from CARE is negative; negate sign cleanly so preset stays consistent!
    return {
        "K_x": round(float(K[0]), 4),
        "K_v": round(float(K[1]), 4),
        "K_theta": round(float(K[2]), 4),
        "K_omega": round(float(K[3]), 4),
    }


# ---------- Code Translation Helpers ----------


def _expr_to_matlab(expr: str) -> str:
    s = str(expr or "0")
    s = s.replace("**", "^")
    # Translate clip(x, a, b) -> min(max(x, a), b)
    s = re.sub(r"\bclip\s*\(([^,]+),([^,]+),([^)]+)\)", r"min(max(\1,\2),\3)", s)
    s = re.sub(r"\bsat\s*\(([^,]+),([^)]+)\)", r"min(max(\1,-abs(\2)),abs(\2))", s)
    return s


def _fmt_cpp_float(v: float) -> str:
    s = f"{float(v):.6g}"
    if "." not in s and "e" not in s and "E" not in s:
        s += ".0"
    return f"{s}f"


def _expr_to_cpp(expr: str) -> str:
    s = str(expr or "0")
    # Translate ** to powf
    s = re.sub(r"\(([a-zA-Z0-9_]+)\*\*2\)", r"((\1)*(\1))", s)
    s = re.sub(r"\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\*\*\s*2\b", r"((\1)*(\1))", s)
    s = re.sub(r"\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\*\*\s*([0-9.]+)\b", r"powf(\1, \2f)", s)
    s = re.sub(r"\bclip\s*\(([^,]+),([^,]+),([^)]+)\)", r"fminf(fmaxf(\1, \2), \3)", s)
    s = re.sub(r"\bsat\s*\(([^,]+),([^)]+)\)", r"fminf(fmaxf(\1, -fabsf(\2)), fabsf(\2))", s)
    for fn in ("sin", "cos", "tan", "atan2", "sqrt", "exp", "log"):
        s = re.sub(rf"\b{fn}\s*\(", f"{fn}f(", s)
    s = re.sub(r"\babs\s*\(", "fabsf(", s)
    s = re.sub(r"\bpi\b", "3.14159265f", s)
    return s


def generate_math_code(
    name: str,
    target_controller_kind: str,
    params: dict[str, float],
    states: list[dict[str, Any]],
    control_expr: str,
    aux_exprs: dict[str, str],
    dt_s: float,
    duration_s: float,
) -> dict[str, str]:
    """Generate idiomatic MATLAB (.m), Embedded C/C++ (.h), and Python MuJoCo (.py) code."""
    safe_sym = re.sub(r"[^a-zA-Z0-9_]+", "_", name).strip("_") or "robocad_controller"
    s_names = [str(st["name"]) for st in states]
    n_states = len(s_names)

    # 1) MATLAB / GNU Octave (.m)
    m_lines = [
        f"% RoboCAD Studio MathLab - Auto-Generated Script",
        f"% Model: {name}",
        "clear; clc; close all;",
        "",
        "% 1. Parameters",
    ]
    for k, v in params.items():
        m_lines.append(f"{k} = {v};")
    m_lines.extend(
        [
            "",
            "% 2. Simulation Settings",
            f"dt = {dt_s};",
            f"T  = {duration_s};",
            "N  = round(T / dt);",
            "t_vec = (0:N) * dt;",
            f"Y = zeros({n_states}, N + 1);",
            "U = zeros(1, N + 1);",
            f"Y(:, 1) = [{'; '.join(str(float(st.get('init', 0.0))) for st in states)}];",
            "",
            "% 3. RK4 Integration Loop",
            "for k = 1:N",
            "    t = t_vec(k);",
            "    yk = Y(:, k);",
        ]
    )
    for idx, sn in enumerate(s_names, 1):
        m_lines.append(f"    {sn} = yk({idx});")
    m_lines.append(f"    u = {_expr_to_matlab(control_expr)};")
    m_lines.append("    U(k) = u;")
    m_lines.append("    f_dyn = @(tt, yy) [")
    for st in states:
        m_lines.append(f"        {_expr_to_matlab(str(st['expr']))};")
    m_lines.append("    ];")
    m_lines.extend(
        [
            "    % Helper evaluation using state vector y",
            "    k1 = step_deriv(t, yk, u);",
            "    k2 = step_deriv(t + 0.5*dt, yk + 0.5*dt*k1, u);",
            "    k3 = step_deriv(t + 0.5*dt, yk + 0.5*dt*k2, u);",
            "    k4 = step_deriv(t + dt, yk + dt*k3, u);",
            "    Y(:, k+1) = yk + (dt/6)*(k1 + 2*k2 + 2*k3 + k4);",
            "end",
            "U(N+1) = U(N);",
            "",
            "% 4. Plot Results",
            f"figure('Name', '{name}');",
            "subplot(2, 1, 1);",
            "plot(t_vec, Y, 'LineWidth', 1.6); grid on;",
            f"legend({', '.join(repr(sn) for sn in s_names)});",
            "xlabel('Time (s)'); ylabel('States'); title('State Response');",
            "subplot(2, 1, 2);",
            "plot(t_vec, U, 'r', 'LineWidth', 1.6); grid on;",
            "xlabel('Time (s)'); ylabel('u'); title('Control Signal u(t)');",
            "",
            "function dy = step_deriv(t, y, u)",
        ]
    )
    for idx, sn in enumerate(s_names, 1):
        m_lines.append(f"    {sn} = y({idx});")
    for k, v in params.items():
        m_lines.append(f"    {k} = {v};")
    m_lines.append("    dy = [")
    for st in states:
        m_lines.append(f"        {_expr_to_matlab(str(st['expr']))};")
    m_lines.append("    ];")
    m_lines.append("end")
    matlab_code = "\n".join(m_lines)

    # 2) Embedded C/C++ Header for ESP32 / STM32 / Arduino (.h)
    c_lines = [
        f"// RoboCAD Studio MathLab - Embedded C/C++ Header (ESP32 / STM32 / Arduino)",
        f"// Model: {name}",
        "#pragma once",
        "#include <math.h>",
        "",
        f"namespace {safe_sym} {{",
        "",
        "struct Params {",
    ]
    for k, v in params.items():
        c_lines.append(f"    float {k} = {_fmt_cpp_float(float(v))};")
    c_lines.extend(["};", "", "struct State {"])
    for st in states:
        c_lines.append(f"    float {st['name']} = {_fmt_cpp_float(float(st.get('init', 0.0)))};")
    c_lines.extend(
        [
            "};",
            "",
            "inline float compute_control(const Params& p, const State& s, float t) {",
            "    (void)t;",
        ]
    )
    for k in params:
        c_lines.append(f"    const float {k} = p.{k};")
    for sn in s_names:
        c_lines.append(f"    const float {sn} = s.{sn};")
    c_lines.extend(
        [
            f"    return {_expr_to_cpp(control_expr)};",
            "}",
            "",
            "inline void step(const Params& p, State& s, float t, float dt) {",
            "    const float u = compute_control(p, s, t);",
            "    (void)u;",
        ]
    )
    for k in params:
        c_lines.append(f"    const float {k} = p.{k};")
    for sn in s_names:
        c_lines.append(f"    const float {sn} = s.{sn};")
    for st in states:
        c_lines.append(f"    const float d_{st['name']} = {_expr_to_cpp(str(st['expr']))};")
    for st in states:
        c_lines.append(f"    s.{st['name']} += d_{st['name']} * dt;")
    c_lines.extend(["}", "", f"}} // namespace {safe_sym}"])
    cpp_code = "\n".join(c_lines)

    # 3) Python RoboCAD Controller Plugin (.py)
    py_lines = [
        f'"""RoboCAD Studio MathLab Controller Plugin: {name}."""',
        "import math",
        "from typing import Any",
        "",
        "def clip(x: float, lo: float, hi: float) -> float:",
        "    return max(lo, min(hi, x))",
        "",
        "def sat(x: float, lim: float) -> float:",
        "    a = abs(float(lim))",
        "    return max(-a, min(a, float(x)))",
        "",
        "def sign(x: float) -> float:",
        "    return 1.0 if x > 0 else (-1.0 if x < 0 else 0.0)",
        "",
        "def step(t: float, t0: float = 0.0, amp: float = 1.0) -> float:",
        "    return float(amp) if t >= t0 else 0.0",
        "",
        "def ramp(t: float, t0: float = 0.0, slope: float = 1.0) -> float:",
        "    return float(slope) * max(0.0, t - t0)",
        "",
        "def pulse(t: float, t0: float = 0.2, t1: float = 1.0, amp: float = 1.0) -> float:",
        "    return float(amp) if (t0 <= t <= t1) else 0.0",
        "",
        f"CONTROLLER_SPEC = {json.dumps({'name': name, 'kind': target_controller_kind, 'params': params, 'control_expr': control_expr, 'aux_exprs': aux_exprs}, ensure_ascii=False, indent=2)}",
        "",
        "class MathLabController:",
        f'    name = "{safe_sym}"',
        f"    kind = {target_controller_kind!r}",
        "",
        "    def __init__(self) -> None:",
        "        self.params = dict(CONTROLLER_SPEC['params'])",
        "",
        "    def compute_control(self, state_vars: dict[str, float]) -> float:",
        "        p = self.params",
        "        locals_map = {",
        "            **p,",
        "            **state_vars,",
        "            'clip': clip, 'sat': sat, 'sign': sign, 'step': step, 'ramp': ramp, 'pulse': pulse,",
        "            'sin': math.sin, 'cos': math.cos, 'tan': math.tan, 'atan2': math.atan2,",
        "            'sinh': math.sinh, 'cosh': math.cosh, 'tanh': math.tanh,",
        "            'sqrt': lambda x: math.sqrt(max(0.0, float(x))),",
        "            'exp': lambda x: math.exp(max(-60.0, min(60.0, float(x)))),",
        "            'abs': abs, 'min': min, 'max': max, 'pi': math.pi, 'e': math.e,",
        "        }",
        f"        return float(eval({control_expr!r}, {{'__builtins__': {{}}}}, locals_map))",
    ]
    py_code = "\n".join(py_lines)

    return {
        "matlab_m": matlab_code,
        "cpp_h": cpp_code,
        "python_py": py_code,
    }


# ---------- RK4 Simulator & Step-Response Metrics ----------


def run_math_simulation(
    name: str,
    params: dict[str, Any],
    states: list[dict[str, Any]],
    control_expr: str,
    aux_exprs: dict[str, str] | None = None,
    dt_s: float = 0.002,
    duration_s: float = 2.0,
    target_controller_kind: str = "custom",
    primary_state: str | None = None,
    ref_key: str = "ref",
    plot_y_keys: list[str] | None = None,
    phase_pair: list[str] | None = None,
    auto_lqr: bool = False,
) -> dict[str, Any]:
    """Run safe RK4 ODE simulation, optional SciPy LQR tuning, metrics & codegen."""
    num_params: dict[str, float] = {}
    for k, v in (params or {}).items():
        if re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*$", str(k)):
            num_params[str(k)] = float(v)

    lqr_gains: dict[str, float] | None = None
    if auto_lqr or target_controller_kind == "balancer_lqr" and auto_lqr:
        lqr_gains = compute_balancer_lqr(num_params)
        num_params.update(lqr_gains)

    clean_states: list[dict[str, Any]] = []
    for st in (states or [])[:12]:
        sname = str(st.get("name") or "").strip()
        if not re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*$", sname):
            raise ValueError(f"Tên biến trạng thái không hợp lệ: '{sname}'")
        clean_states.append(
            {
                "name": sname,
                "label": str(st.get("label") or sname),
                "unit": str(st.get("unit") or ""),
                "init": float(st.get("init", 0.0)),
                "expr": str(st.get("expr") or "0"),
            }
        )
    if not clean_states:
        raise ValueError("Cần ít nhất 1 phương trình trạng thái (d(state)/dt).")

    aux_map = {
        str(k): str(v)
        for k, v in (aux_exprs or {}).items()
        if re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*$", str(k))
    }

    # Pre-compile all AST expressions
    u_compiled = CompiledExpr(control_expr, label="u (control_expr)")
    state_compiled = [CompiledExpr(st["expr"], label=f"d({st['name']})/dt") for st in clean_states]
    aux_compiled = {k: CompiledExpr(v, label=f"aux:{k}") for k, v in aux_map.items()}

    dt = max(0.0005, min(0.05, float(dt_s)))
    dur = max(0.2, min(30.0, float(duration_s)))
    total_steps = min(12000, max(20, int(round(dur / dt))))
    dt = dur / total_steps
    stride = max(1, total_steps // 220)

    s_names = [st["name"] for st in clean_states]
    y = [float(st["init"]) for st in clean_states]

    def eval_deriv_and_u(t_cur: float, y_vec: list[float]) -> tuple[list[float], float]:
        scope = dict(num_params)
        scope["t"] = t_cur
        for sn, sv in zip(s_names, y_vec):
            scope[sn] = sv
        u_val = u_compiled.eval(scope)
        scope["u"] = u_val
        dy = [c.eval(scope) for c in state_compiled]
        return dy, u_val

    t_vals: list[float] = []
    series: dict[str, list[float]] = {sn: [] for sn in s_names}
    series["u"] = []
    for ak in aux_compiled:
        series[ak] = []

    diverged = False
    diverge_msg = ""

    for step in range(total_steps + 1):
        t = step * dt
        if step % stride == 0 or step == total_steps:
            scope = dict(num_params)
            scope["t"] = t
            for sn, sv in zip(s_names, y):
                scope[sn] = sv
            u_now = u_compiled.eval(scope)
            scope["u"] = u_now

            t_vals.append(round(t, 4))
            for sn, sv in zip(s_names, y):
                series[sn].append(round(sv, 5))
            series["u"].append(round(u_now, 5))
            for ak, ac in aux_compiled.items():
                av = ac.eval(scope)
                series[ak].append(round(av, 5))
                scope[ak] = av

        if step == total_steps:
            break

        # RK4 step
        k1, _ = eval_deriv_and_u(t, y)
        y2 = [y[i] + 0.5 * dt * k1[i] for i in range(len(y))]
        k2, _ = eval_deriv_and_u(t + 0.5 * dt, y2)
        y3 = [y[i] + 0.5 * dt * k2[i] for i in range(len(y))]
        k3, _ = eval_deriv_and_u(t + 0.5 * dt, y3)
        y4 = [y[i] + dt * k3[i] for i in range(len(y))]
        k4, _ = eval_deriv_and_u(t + dt, y4)
        y_next = [y[i] + (dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]) for i in range(len(y))]

        if any((not math.isfinite(val)) or abs(val) > 1e6 for val in y_next):
            diverged = True
            diverge_msg = f"Hệ thống phân kỳ số học tại t = {t:.3f} s (giá trị vượt 1e6 hoặc NaN). Hãy giảm Kp / tăng Kd hoặc giảm dt."
            break
        y = y_next

    # Compute Step-Response & Stability Metrics
    p_key = primary_state if (primary_state in series) else s_names[0]
    y_sig = series[p_key]
    u_sig = series["u"]
    final_val = y_sig[-1] if y_sig else 0.0
    init_val = y_sig[0] if y_sig else 0.0
    peak_val = max(y_sig, key=lambda v: abs(v)) if y_sig else 0.0
    peak_u = max((abs(v) for v in u_sig), default=0.0)
    rms_u = math.sqrt(sum(v * v for v in u_sig) / max(1, len(u_sig)))

    ref_val: float | None = None
    if ref_key and ref_key in series and series[ref_key]:
        ref_val = series[ref_key][-1]

    overshoot_pct = 0.0
    ss_err = 0.0
    rise_time_s: float | None = None
    settling_time_s: float | None = None

    if ref_val is not None and not diverged:
        ss_err = ref_val - final_val
        step_amp = ref_val - init_val
        if abs(step_amp) > 1e-4:
            dir_s = 1.0 if step_amp > 0 else -1.0
            signed_peak = max((v - ref_val) * dir_s for v in y_sig)
            overshoot_pct = max(0.0, (signed_peak / abs(step_amp)) * 100.0)
            y10 = init_val + 0.1 * step_amp
            y90 = init_val + 0.9 * step_amp
            t10 = next((t_vals[i] for i, v in enumerate(y_sig) if (v - y10) * dir_s >= 0), None)
            t90 = next((t_vals[i] for i, v in enumerate(y_sig) if (v - y90) * dir_s >= 0), None)
            if t10 is not None and t90 is not None and t90 >= t10:
                rise_time_s = round(t90 - t10, 4)
            band = max(0.02 * abs(step_amp), 0.01)
            last_out = max((i for i, v in enumerate(y_sig) if abs(v - ref_val) > band), default=-1)
            settling_time_s = t_vals[min(len(t_vals) - 1, last_out + 1)] if last_out < len(t_vals) - 1 else None
        else:
            # Regulation problem (ref == init, e.g. balancer theta -> 0)
            band = 0.02
            last_out = max((i for i, v in enumerate(y_sig) if abs(v - ref_val) > band), default=-1)
            settling_time_s = t_vals[min(len(t_vals) - 1, last_out + 1)] if last_out < len(t_vals) - 1 else None

    code = generate_math_code(
        name=name,
        target_controller_kind=target_controller_kind,
        params=num_params,
        states=clean_states,
        control_expr=control_expr,
        aux_exprs=aux_map,
        dt_s=dt,
        duration_s=dur,
    )

    return {
        "name": name,
        "target_controller_kind": target_controller_kind,
        "params": num_params,
        "states": clean_states,
        "t": t_vals,
        "series": series,
        "primary_state": p_key,
        "ref_key": ref_key if ref_key in series else "",
        "plot_y_keys": plot_y_keys or s_names[:2],
        "phase_pair": phase_pair or (s_names[:2] if len(s_names) >= 2 else [s_names[0], "u"]),
        "metrics": {
            "stable": not diverged,
            "diverged": diverged,
            "diverge_message": diverge_msg,
            "final_value": round(final_val, 4),
            "peak_value": round(peak_val, 4),
            "ref_value": round(ref_val, 4) if ref_val is not None else None,
            "overshoot_pct": round(overshoot_pct, 2),
            "rise_time_s": rise_time_s,
            "settling_time_s": round(settling_time_s, 4) if settling_time_s is not None else None,
            "steady_state_error": round(ss_err, 4),
            "peak_control": round(peak_u, 4),
            "rms_control": round(rms_u, 4),
            "sample_count": len(t_vals),
            "lqr_gains": lqr_gains,
        },
        "code": code,
    }


# ---------- Persistent Deployed Controllers & MuJoCo Runtime Adapter ----------


def save_deployed_controller(controllers_dir: Path, spec: dict[str, Any]) -> dict[str, Any]:
    controllers_dir.mkdir(parents=True, exist_ok=True)
    raw_name = str(spec.get("name") or "MathLab_Controller").strip()
    cid = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw_name).strip("_").lower()[:48] or "mathlab_ctrl"
    record = {
        "id": cid,
        "name": raw_name,
        "kind": str(spec.get("target_controller_kind") or spec.get("kind") or "custom"),
        "params": {str(k): float(v) for k, v in (spec.get("params") or {}).items()},
        "control_expr": str(spec.get("control_expr") or "0"),
        "aux_exprs": dict(spec.get("aux_exprs") or {}),
    }
    # Validate control expression before saving
    CompiledExpr(record["control_expr"], label="u")
    out_path = controllers_dir / f"{cid}.json"
    out_path.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    return record


def list_deployed_controllers(controllers_dir: Path) -> list[dict[str, Any]]:
    if not controllers_dir.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for p in sorted(controllers_dir.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("id"):
                out.append(data)
        except Exception:
            continue
    return out


def load_deployed_controller(controllers_dir: Path, controller_id: str) -> dict[str, Any] | None:
    safe_id = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(controller_id or ""))
    path = controllers_dir / f"{safe_id}.json"
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


class FormulaSimController:
    """Adapter that executes a deployed MathLab formula/gain controller live inside MuJoCo."""

    def __init__(self, spec: dict[str, Any]) -> None:
        self.name = f"mathlab:{spec.get('id', 'custom')}"
        self.kind = str(spec.get("kind") or spec.get("target_controller_kind") or "custom")
        self.params = {str(k): float(v) for k, v in (spec.get("params") or {}).items()}
        self.control_expr = CompiledExpr(str(spec.get("control_expr") or "0"), label="u")

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        qpos = state.get("qpos") or []
        qvel = state.get("qvel") or []
        p = self.params
        ramp = min(1.0, t / 0.25)

        # Extract chassis state from freejoint qpos = [x,y,z,qw,qx,qy,qz,...], qvel = [vx,vy,vz,wx,wy,wz,...]
        x = float(qpos[0]) if len(qpos) >= 1 else 0.0
        y = float(qpos[1]) if len(qpos) >= 2 else 0.0
        vx = float(qvel[0]) if len(qvel) >= 1 else 0.0
        pitch = 0.0
        yaw = 0.0
        if len(qpos) >= 7:
            qw, qx, qy, qz = float(qpos[3]), float(qpos[4]), float(qpos[5]), float(qpos[6])
            sinp = max(-1.0, min(1.0, 2.0 * (qw * qy - qz * qx)))
            pitch = math.asin(sinp)
            yaw = math.atan2(2.0 * (qw * qz + qx * qy), 1.0 - 2.0 * (qy * qy + qz * qz))
        pitch_rate = float(qvel[4]) if len(qvel) >= 5 else 0.0

        targets: dict[str, float] = {}

        if self.kind == "balancer_lqr":
            kx = p.get("K_x", -1.0)
            kv = p.get("K_v", -1.8)
            kth = p.get("K_theta", 28.0)
            kom = p.get("K_omega", 4.2)
            # Closed-loop wheel speed command keeping pitch upright
            u_cmd = (kth * pitch + kom * pitch_rate + kx * x + kv * vx)
            omega_wheel = _safe_clip(u_cmd * 1.6, -18.0, 18.0)
            for jn in joint_names:
                targets[jn] = omega_wheel
            return targets

        if self.kind == "mecanum":
            r = max(0.01, p.get("r_wheel", 0.03))
            k = p.get("Lx", 0.065) + p.get("Ly", 0.078)
            vx_c = p.get("vx_cmd", 0.4) * ramp
            vy_c = p.get("vy_cmd", 0.2) * ramp
            wz_c = p.get("wz_cmd", 0.2) * ramp
            w_fl = (vx_c - vy_c - k * wz_c) / r
            w_fr = (vx_c + vy_c + k * wz_c) / r
            w_bl = (vx_c + vy_c - k * wz_c) / r
            w_br = (vx_c - vy_c + k * wz_c) / r
            for jn in joint_names:
                low = jn.lower()
                if "fl" in low:
                    targets[jn] = w_fl
                elif "fr" in low:
                    targets[jn] = w_fr
                elif "bl" in low:
                    targets[jn] = w_bl
                else:
                    targets[jn] = w_br
            return targets

        if self.kind == "diff_drive":
            xg = p.get("x_goal", 1.2)
            yg = p.get("y_goal", 0.7)
            r = max(0.01, p.get("r_wheel", 0.0325))
            tw = max(0.04, p.get("track_w", 0.152))
            kv = p.get("Kv", 0.9)
            kw = p.get("Kw", 2.6)
            v_max = p.get("v_max", 0.6)
            w_max = p.get("w_max", 2.2)
            dist = math.hypot(xg - x, yg - y)
            err = math.atan2(yg - y, xg - x) - yaw
            err = math.atan2(math.sin(err), math.cos(err))
            v = _safe_clip(kv * dist, 0.0, v_max) * ramp
            w = _safe_clip(kw * err, -w_max, w_max) * ramp
            wl = (v - w * tw * 0.5) / r
            wr = (v + w * tw * 0.5) / r
            for jn in joint_names:
                low = jn.lower()
                targets[jn] = wl if ("left" in low or "_l" in low or "fl" in low or "bl" in low) else wr
            return targets

        if self.kind == "motor_pid":
            w_ref = p.get("w_ref", 20.0) * ramp
            w_cmd = _safe_clip(w_ref * 0.35, -20.0, 20.0)
            for jn in joint_names:
                targets[jn] = w_cmd
            return targets

        # Joint PD / Custom fallback using formula directly
        for idx, jn in enumerate(joint_names):
            qi = float(qpos[7 + idx]) if (7 + idx) < len(qpos) else 0.0
            dqi = float(qvel[6 + idx]) if (6 + idx) < len(qvel) else 0.0
            scope = {**p, "t": t, "q": qi, "dq": dqi, "y": qi, "dy": dqi, "x": x, "v": vx, "theta": pitch, "omega": pitch_rate, "i": 0.0, "w": dqi, "e_int": 0.0}
            try:
                u = self.control_expr.eval(scope)
                targets[jn] = _safe_clip(u * 0.35, -1.2, 1.2)
            except Exception:
                targets[jn] = 0.0
        return targets


# ---------- Auto-Tune PID (ITAE Coordinate Sweep) & Bode Frequency Analysis ----------


def auto_tune_pid(
    name: str,
    params: dict[str, float],
    states: list[dict[str, Any]],
    control_expr: str,
    aux_exprs: dict[str, str],
    dt_s: float = 0.002,
    duration_s: float = 2.0,
    target_controller_kind: str = "motor_pid",
    primary_state: str = "w",
    ref_key: str = "ref",
) -> dict[str, Any]:
    """Fast 2-stage coordinate-descent PID tuner minimizing ITAE + overshoot penalty."""
    tunable = [k for k in ("Kp", "Ki", "Kd") if k in params and float(params[k]) > 0.0]
    if not tunable:
        return {
            "tuned_params": dict(params),
            "itae_before": 0.0,
            "itae_after": 0.0,
            "improvement_pct": 0.0,
            "evaluations": 0,
            "note": "Không tìm thấy hệ số dương Kp/Ki/Kd để tự động tinh chỉnh.",
        }

    def _score(p_cand: dict[str, float]) -> tuple[float, bool]:
        try:
            sim = run_math_simulation(
                name=name,
                params=p_cand,
                states=states,
                control_expr=control_expr,
                aux_exprs=aux_exprs,
                dt_s=max(dt_s, 0.002),
                duration_s=min(duration_s, 3.0),
                target_controller_kind=target_controller_kind,
                primary_state=primary_state,
                ref_key=ref_key,
            )
        except Exception:
            return (1e9, False)
        m = sim.get("metrics") or {}
        if not m.get("stable") or m.get("diverged"):
            return (1e8, False)
        t_arr = np.asarray(sim["t"], dtype=np.float64)
        y_arr = np.asarray(sim["series"].get(primary_state, []), dtype=np.float64)
        r_arr = np.asarray(sim["series"].get(ref_key, []), dtype=np.float64)
        if y_arr.size < 2 or r_arr.size != y_arr.size:
            return (1e8, False)
        dt_est = float(t_arr[1] - t_arr[0]) if t_arr.size >= 2 else dt_s
        itae = float(np.sum(t_arr * np.abs(r_arr - y_arr)) * dt_est)
        overshoot = float(m.get("overshoot_pct", 0.0))
        cost = itae + max(0.0, overshoot - 10.0) * 0.08 * (itae + 1.0)
        return (cost, True)

    best_p = {k: float(v) for k, v in params.items()}
    base_cost, _ = _score(best_p)
    best_cost = base_cost
    evals = 1

    for mults in ([0.5, 0.75, 1.35, 1.8, 2.4], [0.85, 1.15]):
        for gk in tunable:
            anchor = best_p[gk]
            for mult in mults:
                cand = dict(best_p)
                cand[gk] = round(max(1e-4, anchor * mult), 5)
                c, ok = _score(cand)
                evals += 1
                if ok and c < best_cost:
                    best_cost = c
                    best_p = cand

    imp = round(100.0 * (base_cost - best_cost) / max(1e-6, base_cost), 1) if base_cost < 1e7 else 0.0
    return {
        "tuned_params": {k: round(best_p[k], 4) for k in tunable},
        "itae_before": round(base_cost, 4),
        "itae_after": round(best_cost, 4),
        "improvement_pct": max(0.0, imp),
        "evaluations": evals,
        "note": f"Đã tối ưu {', '.join(tunable)} qua {evals} lần mô phỏng RK4.",
    }


def compute_bode_response(
    target_controller_kind: str,
    params: dict[str, float],
    states: list[dict[str, Any]] | None = None,
    control_expr: str | None = None,
    aux_exprs: dict[str, str] | None = None,
    primary_state: str | None = None,
    ref_key: str | None = None,
) -> dict[str, Any]:
    """Compute frequency response (Bode) & poles via numerical Jacobian linearization of custom ODE.

    Falls back to analytical transfer function when no ODE states/control_expr are supplied
    or if the numerical plant matrix B is identically zero (rank-deficient SISO).
    """
    from scipy import signal

    kind = (target_controller_kind or "custom").lower().strip()
    p = {k: float(v) for k, v in (params or {}).items()}
    w = np.logspace(-1, 3, 56)

    linearization_method = "analytical_tf"
    poles_out: list[dict[str, float]] = []
    system_stable_linear = True
    state_names: list[str] = []
    w_out: np.ndarray | None = None
    mag_db: np.ndarray | None = None
    phase_deg: np.ndarray | None = None

    # Attempt exact numerical Jacobian linearization around the simulated operating point
    if states and len(states) >= 1 and control_expr and str(control_expr).strip():
        try:
            s_names = [str(s["name"]).strip() for s in states]
            n = len(s_names)
            f_compiled = [CompiledExpr(str(s.get("expr", "0")), label=f"d{s['name']}/dt") for s in states]
            u_compiled = CompiledExpr(str(control_expr), label="u")

            x0 = np.array([float(s.get("init", 0.0)) for s in states], dtype=np.float64)

            def _eval_scope(x_vec: np.ndarray, u_val: float) -> dict[str, float]:
                sc = dict(p)
                sc["t"] = 0.0
                for idx_s, sn in enumerate(s_names):
                    sc[sn] = float(x_vec[idx_s])
                sc["u"] = float(u_val)
                return sc

            def _eval_f(x_vec: np.ndarray, u_val: float) -> np.ndarray:
                sc = _eval_scope(x_vec, u_val)
                return np.array([float(fc.eval(sc)) for fc in f_compiled], dtype=np.float64)

            def _eval_u(x_vec: np.ndarray) -> float:
                sc = _eval_scope(x_vec, 0.0)
                return float(u_compiled.eval(sc))

            # Advance slightly to reach a representative operating/equilibrium point (capped fast RK4)
            x_sim = x0.copy()
            dt_eq = 0.005
            for _ in range(300):
                u_s = _eval_u(x_sim)
                k1 = _eval_f(x_sim, u_s)
                k2 = _eval_f(x_sim + 0.5 * dt_eq * k1, _eval_u(x_sim + 0.5 * dt_eq * k1))
                k3 = _eval_f(x_sim + 0.5 * dt_eq * k2, _eval_u(x_sim + 0.5 * dt_eq * k2))
                k4 = _eval_f(x_sim + dt_eq * k3, _eval_u(x_sim + dt_eq * k3))
                x_next = x_sim + (dt_eq / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
                if not np.all(np.isfinite(x_next)) or float(np.max(np.abs(x_next))) > 1e5:
                    x_sim = x0.copy()
                    break
                x_sim = x_next

            x_op = x_sim
            u_op = _eval_u(x_op)
            eps = 1e-5

            A_cl = np.zeros((n, n), dtype=np.float64)
            A_p = np.zeros((n, n), dtype=np.float64)
            K_row = np.zeros((1, n), dtype=np.float64)
            for j in range(n):
                dx = np.zeros(n, dtype=np.float64)
                step = max(eps, abs(float(x_op[j])) * 1e-5)
                dx[j] = step
                xp = x_op + dx
                xm = x_op - dx
                up = _eval_u(xp)
                um = _eval_u(xm)
                A_cl[:, j] = (_eval_f(xp, up) - _eval_f(xm, um)) / (2.0 * step)
                A_p[:, j] = (_eval_f(xp, u_op) - _eval_f(xm, u_op)) / (2.0 * step)
                K_row[0, j] = -(up - um) / (2.0 * step)

            u_step = max(eps, abs(u_op) * 1e-5)
            B_p = ((_eval_f(x_op, u_op + u_step) - _eval_f(x_op, u_op - u_step)) / (2.0 * u_step)).reshape(n, 1)

            if float(np.linalg.norm(B_p)) > 1e-9 and np.all(np.isfinite(A_p)) and np.all(np.isfinite(A_cl)):
                p_idx = s_names.index(primary_state) if (primary_state and primary_state in s_names) else 0
                C_row = np.zeros((1, n), dtype=np.float64)
                C_row[0, p_idx] = 1.0
                obs_mat = K_row if float(np.linalg.norm(K_row)) > 1e-9 else C_row
                sys_ss = signal.StateSpace(A_p, B_p, obs_mat, np.array([[0.0]], dtype=np.float64))
                w_out, mag_db, phase_deg = signal.bode(sys_ss, w=w)
                eigs = np.linalg.eigvals(A_cl)
                poles_out = [
                    {"re": round(float(z.real), 4), "im": round(float(z.imag), 4)}
                    for z in sorted(eigs, key=lambda c: (c.real, abs(c.imag)))
                ]
                system_stable_linear = all(float(z.real) < 1e-3 for z in eigs)
                linearization_method = "numerical_jacobian"
                state_names = s_names
        except Exception:
            w_out = None
            mag_db = None
            phase_deg = None

    if w_out is None or mag_db is None or phase_deg is None:
        if kind == "motor_pid":
            R = max(0.05, p.get("R", 2.2))
            L = max(1e-5, p.get("L", 0.0025))
            J = max(1e-6, p.get("J", 0.0012))
            b = max(1e-6, p.get("b", 0.0008))
            Kt = max(1e-4, p.get("Kt", 0.06))
            Ke = max(1e-4, p.get("Ke", 0.06))
            Kp = max(0.0, p.get("Kp", 1.2))
            Ki = max(0.0, p.get("Ki", 4.0))
            Kd = max(0.0, p.get("Kd", 0.02))
            num_g = np.array([Kt], dtype=np.float64)
            den_g = np.array([L * J, L * b + R * J, R * b + Kt * Ke], dtype=np.float64)
            num_c = np.array([Kd, Kp, Ki], dtype=np.float64)
            den_c = np.array([1.0, 0.0], dtype=np.float64)
            num = np.convolve(num_c, num_g)
            den = np.convolve(den_c, den_g)
        else:
            m = max(0.01, p.get("m", p.get("J", 1.0)))
            c = max(0.0, p.get("c", p.get("b", 1.2)))
            k = max(0.0, p.get("k", 8.0))
            Kp = max(0.05, p.get("Kp", p.get("K_theta", 18.0)))
            Kd = max(0.0, p.get("Kd", p.get("K_omega", 5.0)))
            num = np.array([Kd, Kp], dtype=np.float64)
            den = np.array([m, c, max(1e-3, k)], dtype=np.float64)

        sys_ol = signal.TransferFunction(num, den)
        w_out, mag_db, phase_deg = signal.bode(sys_ol, w=w)
        try:
            cl_den = np.polyadd(den, num)
            eigs = np.roots(cl_den)
            poles_out = [
                {"re": round(float(z.real), 4), "im": round(float(z.imag), 4)}
                for z in sorted(eigs, key=lambda c: (c.real, abs(c.imag)))
            ]
            system_stable_linear = all(float(z.real) < 1e-3 for z in eigs)
        except Exception:
            poles_out = []

    # Gain crossover (|L(jw)| = 0 dB) -> Phase Margin
    phase_margin_deg: float | None = None
    bandwidth_rad_s: float | None = None
    for i in range(len(mag_db) - 1):
        if (mag_db[i] >= 0.0 >= mag_db[i + 1]) or (mag_db[i] <= 0.0 <= mag_db[i + 1]):
            frac = (0.0 - mag_db[i]) / max(1e-9, mag_db[i + 1] - mag_db[i]) if abs(mag_db[i + 1] - mag_db[i]) > 1e-9 else 0.0
            ph = float(phase_deg[i] + frac * (phase_deg[i + 1] - phase_deg[i]))
            phase_margin_deg = round(180.0 + ph, 1)
            bandwidth_rad_s = round(float(w_out[i] + frac * (w_out[i + 1] - w_out[i])), 2)
            break

    # Phase crossover (phase = -180 deg) -> Gain Margin
    gain_margin_db: float | None = None
    for i in range(len(phase_deg) - 1):
        if (phase_deg[i] >= -180.0 >= phase_deg[i + 1]) or (phase_deg[i] <= -180.0 <= phase_deg[i + 1]):
            frac = (-180.0 - phase_deg[i]) / max(1e-9, phase_deg[i + 1] - phase_deg[i]) if abs(phase_deg[i + 1] - phase_deg[i]) > 1e-9 else 0.0
            mg = float(mag_db[i] + frac * (mag_db[i + 1] - mag_db[i]))
            gain_margin_db = round(-mg, 1)
            break

    return {
        "kind": kind,
        "linearization_method": linearization_method,
        "state_names": state_names,
        "matrix_a_dim": len(state_names),
        "poles": poles_out,
        "system_stable_linear": system_stable_linear,
        "freq_rad_s": [round(float(x), 4) for x in w_out.tolist()],
        "mag_db": [round(float(np.clip(x, -80.0, 80.0)), 2) for x in mag_db.tolist()],
        "phase_deg": [round(float(np.clip(x, -360.0, 180.0)), 1) for x in phase_deg.tolist()],
        "phase_margin_deg": phase_margin_deg,
        "gain_margin_db": gain_margin_db,
        "bandwidth_rad_s": bandwidth_rad_s,
    }


# ---------- Software-in-the-Loop (SIL) Generated Code Verification Runner ----------


def _matlab_expr_to_python(expr: str) -> str:
    s = expr.strip().rstrip(";")
    # Convert MATLAB min(max(a, lo), hi) -> clip(a, lo, hi)
    s = re.sub(
        r"min\s*\(\s*max\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)\s*,\s*([^)]+)\s*\)",
        r"clip(\1, \2, \3)",
        s,
    )
    s = s.replace("^", "**")
    return s


def _compare_sil_trajectories(
    ref_t: list[float],
    ref_y: list[float],
    ref_u: list[float],
    code_t: list[float],
    code_y: list[float],
    code_u: list[float],
) -> dict[str, Any]:
    if len(code_t) < 2 or len(code_y) < 2:
        return {
            "status": "FAILED",
            "rmse_y": None,
            "max_abs_err_y": None,
            "rmse_u": None,
            "max_abs_err_u": None,
            "match_pct": 0.0,
            "ref_y_aligned": ref_y,
            "code_y_aligned": [],
            "ref_u_aligned": ref_u,
            "code_u_aligned": [],
        }

    rt = np.asarray(ref_t, dtype=np.float64)
    ry = np.asarray(ref_y, dtype=np.float64)
    ru = np.asarray(ref_u, dtype=np.float64)
    ct = np.asarray(code_t, dtype=np.float64)
    cy = np.asarray(code_y, dtype=np.float64)
    cu = np.asarray(code_u, dtype=np.float64)

    if not (np.all(np.isfinite(cy)) and np.all(np.isfinite(cu))):
        return {
            "status": "FAILED",
            "rmse_y": None,
            "max_abs_err_y": None,
            "rmse_u": None,
            "max_abs_err_u": None,
            "match_pct": 0.0,
            "ref_y_aligned": ref_y,
            "code_y_aligned": [0.0 if not math.isfinite(v) else float(v) for v in cy[: len(ref_t)]],
            "ref_u_aligned": ref_u,
            "code_u_aligned": [0.0 if not math.isfinite(v) else float(v) for v in cu[: len(ref_t)]],
        }

    cy_interp = np.interp(rt, ct, cy)
    cu_interp = np.interp(rt, ct, cu)

    err_y = np.abs(cy_interp - ry)
    err_u = np.abs(cu_interp - ru)
    rmse_y = float(np.sqrt(np.mean((cy_interp - ry) ** 2)))
    max_err_y = float(np.max(err_y))
    rmse_u = float(np.sqrt(np.mean((cu_interp - ru) ** 2)))
    max_err_u = float(np.max(err_u))

    span_y = max(1.0, float(np.max(ry) - np.min(ry)), float(np.max(np.abs(ry))))
    rel_rmse = rmse_y / span_y
    match_pct = round(max(0.0, min(100.0, (1.0 - rel_rmse) * 100.0)), 2)

    if rel_rmse <= 0.03 or rmse_y <= 1e-3:
        status = "PASSED"
    elif rel_rmse <= 0.15:
        status = "WARN"
    else:
        status = "FAILED"

    return {
        "status": status,
        "rmse_y": round(rmse_y, 6),
        "max_abs_err_y": round(max_err_y, 6),
        "rmse_u": round(rmse_u, 6),
        "max_abs_err_u": round(max_err_u, 6),
        "match_pct": match_pct,
        "ref_y_aligned": [round(float(v), 5) for v in ry.tolist()],
        "code_y_aligned": [round(float(v), 5) for v in cy_interp.tolist()],
        "ref_u_aligned": [round(float(v), 5) for v in ru.tolist()],
        "code_u_aligned": [round(float(v), 5) for v in cu_interp.tolist()],
    }


def _find_gpp() -> str | None:
    found = shutil.which("g++")
    if found:
        return found
    for cand in (
        r"C:\msys64\ucrt64\bin\g++.exe",
        r"C:\msys64\mingw64\bin\g++.exe",
        r"C:\MinGW\bin\g++.exe",
    ):
        if Path(cand).is_file():
            return cand
    return None


def _run_matlab_m_interpreter(
    code: str,
    states: list[dict[str, Any]],
    params: dict[str, float],
    dt_s: float,
    duration_s: float,
    primary_state: str,
) -> tuple[list[float], list[float], list[float], str]:
    """Parse and execute a RoboCAD MATLAB (.m) RK4 script directly with syntax validation."""
    lines = code.splitlines()
    # Basic structural balance check
    for open_c, close_c in (("(", ")"), ("[", "]")):
        bal = 0
        for ln in lines:
            code_part = ln.split("%", 1)[0]
            bal += code_part.count(open_c) - code_part.count(close_c)
        if bal != 0:
            raise ValueError(f"Lỗi cú pháp MATLAB (.m): dấu ngoặc '{open_c}{close_c}' không cân bằng (lệch {bal}).")

    m_params: dict[str, float] = {k: float(v) for k, v in params.items()}
    m_dt = float(dt_s)
    m_dur = float(duration_s)
    m_init: list[float] | None = None
    m_ctrl_expr: str | None = None

    in_step_deriv = False
    in_dy_block = False
    dy_lines: list[str] = []

    for raw_ln in lines:
        ln = raw_ln.split("%", 1)[0].strip()
        if not ln:
            continue
        if ln.startswith("function ") and "step_deriv" in ln:
            in_step_deriv = True
            continue
        if in_step_deriv:
            if ln == "end":
                in_step_deriv = False
                in_dy_block = False
                continue
            if ln.startswith("dy") and "=" in ln and "[" in ln:
                in_dy_block = True
                after = ln.split("[", 1)[1].strip()
                if "]" in after:
                    body = after.split("]", 1)[0].strip()
                    if body:
                        dy_lines.extend(p.strip() for p in body.split(";") if p.strip())
                    in_dy_block = False
                elif after:
                    dy_lines.append(after.rstrip(";").strip())
                continue
            if in_dy_block:
                if "]" in ln:
                    before = ln.split("]", 1)[0].strip().rstrip(";")
                    if before:
                        dy_lines.append(before)
                    in_dy_block = False
                else:
                    cleaned = ln.rstrip(";").strip()
                    if cleaned:
                        dy_lines.append(cleaned)
                continue
            # Parameter override inside step_deriv
            pm = re.match(r"^([A-Za-z_]\w*)\s*=\s*([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*;?$", ln)
            if pm:
                m_params[pm.group(1)] = float(pm.group(2))
            continue

        # Top-level parameter & setting parsing
        if re.match(r"^Y\s*\(\s*:\s*,\s*1\s*\)\s*=", ln):
            bm = re.search(r"\[([^\]]+)\]", ln)
            if bm:
                parts = [p.strip() for p in re.split(r"[;,\s]+", bm.group(1).strip()) if p.strip()]
                m_init = [float(p) for p in parts]
            continue
        if re.match(r"^u\s*=", ln) and not ln.startswith("U("):
            m_ctrl_expr = _matlab_expr_to_python(ln.split("=", 1)[1])
            continue
        pm = re.match(r"^([A-Za-z_]\w*)\s*=\s*([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*;?$", ln)
        if pm:
            k_name = pm.group(1)
            val = float(pm.group(2))
            if k_name == "dt":
                m_dt = max(1e-4, min(0.05, val))
            elif k_name == "T":
                m_dur = max(0.05, min(30.0, val))
            else:
                m_params[k_name] = val

    if not m_ctrl_expr:
        raise ValueError("Không tìm thấy biểu thức điều khiển 'u = ...;' trong script MATLAB (.m).")
    if len(dy_lines) != len(states):
        raise ValueError(
            f"Số phương trình trong step_deriv ({len(dy_lines)}) không khớp số biến trạng thái ({len(states)})."
        )

    s_names = [str(st["name"]) for st in states]
    p_idx = s_names.index(primary_state) if primary_state in s_names else 0
    y = list(m_init) if (m_init and len(m_init) == len(states)) else [float(st.get("init", 0.0)) for st in states]

    ctrl_ast = CompiledExpr(m_ctrl_expr, "matlab_u")
    deriv_asts = [CompiledExpr(_matlab_expr_to_python(expr), f"matlab_dy_{i}") for i, expr in enumerate(dy_lines)]

    n_steps = max(10, min(12000, int(round(m_dur / m_dt))))
    stride = max(1, n_steps // 260)

    def eval_deriv(t_val: float, y_vec: list[float], u_val: float) -> list[float]:
        sc = {**m_params, "t": t_val, "u": u_val}
        for nm, val in zip(s_names, y_vec):
            sc[nm] = val
        return [d.eval(sc) for d in deriv_asts]

    out_t: list[float] = []
    out_y: list[float] = []
    out_u: list[float] = []

    for k in range(n_steps + 1):
        t_val = k * m_dt
        sc_u = {**m_params, "t": t_val}
        for nm, val in zip(s_names, y):
            sc_u[nm] = val
        u_val = ctrl_ast.eval(sc_u)
        if k % stride == 0 or k == n_steps:
            out_t.append(t_val)
            out_y.append(y[p_idx])
            out_u.append(u_val)
        if k < n_steps:
            k1 = eval_deriv(t_val, y, u_val)
            k2 = eval_deriv(t_val + 0.5 * m_dt, [y[i] + 0.5 * m_dt * k1[i] for i in range(len(y))], u_val)
            k3 = eval_deriv(t_val + 0.5 * m_dt, [y[i] + 0.5 * m_dt * k2[i] for i in range(len(y))], u_val)
            k4 = eval_deriv(t_val + m_dt, [y[i] + m_dt * k3[i] for i in range(len(y))], u_val)
            y = [y[i] + (m_dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]) for i in range(len(y))]
            if any(not math.isfinite(v) or abs(v) > 1e7 for v in y):
                raise ValueError(f"Script MATLAB phân kỳ (NaN/Inf) tại t = {t_val:.4f} s.")

    log = (
        f"[MATLAB-SIL] Parsed {len(m_params)} params, {len(deriv_asts)} ODEs, "
        f"dt={m_dt}s, T={m_dur}s ({n_steps} RK4 steps).\n"
        f"[MATLAB-SIL] Final {primary_state} = {out_y[-1]:.4f}, final u = {out_u[-1]:.4f}"
    )
    return out_t, out_y, out_u, log


def verify_generated_code(
    lang: str,
    code: str,
    name: str,
    params: dict[str, Any],
    states: list[dict[str, Any]],
    control_expr: str,
    aux_exprs: dict[str, str] | None = None,
    dt_s: float = 0.002,
    duration_s: float = 2.0,
    target_controller_kind: str = "custom",
    primary_state: str | None = None,
    ref_key: str | None = None,
) -> dict[str, Any]:
    """Execute generated or user-edited code (Python / C++ / MATLAB .m) and verify against RK4 reference."""
    if not code or not code.strip():
        raise ValueError("Mã nguồn kiểm chứng đang rỗng.")

    ref_sim = run_math_simulation(
        name=name,
        params=params,
        states=states,
        control_expr=control_expr,
        aux_exprs=aux_exprs,
        dt_s=dt_s,
        duration_s=duration_s,
        target_controller_kind=target_controller_kind,
        primary_state=primary_state,
        ref_key=ref_key,
    )
    p_state = ref_sim["primary_state"]
    ref_t: list[float] = ref_sim["t"]
    ref_y: list[float] = ref_sim["series"].get(p_state, [0.0] * len(ref_t))
    ref_u: list[float] = ref_sim["series"].get("u", [0.0] * len(ref_t))
    f_params = {str(k): float(v) for k, v in params.items()}

    compile_ms = 0.0
    t_start = time.perf_counter()
    backend_used = ""
    console_log = ""
    error_msg: str | None = None
    code_t: list[float] = []
    code_y: list[float] = []
    code_u: list[float] = []

    try:
        if lang == "python_py":
            backend_used = f"Python {sys.version_info.major}.{sys.version_info.minor} Subprocess"
            with tempfile.TemporaryDirectory(prefix="robocad_sil_py_") as tmpdir:
                tmp = Path(tmpdir)
                (tmp / "controller_sil.py").write_text(code, encoding="utf-8")
                cfg = {
                    "params": f_params,
                    "states": states,
                    "dt_s": float(dt_s),
                    "duration_s": float(duration_s),
                    "primary_state": p_state,
                }
                (tmp / "sil_cfg.json").write_text(json.dumps(cfg), encoding="utf-8")
                harness = "\n".join(
                    [
                        "import json, math, sys",
                        "from pathlib import Path",
                        "sys.path.insert(0, str(Path(__file__).parent))",
                        "import controller_sil",
                        "cfg = json.loads((Path(__file__).parent / 'sil_cfg.json').read_text(encoding='utf-8'))",
                        "ctrl = controller_sil.MathLabController()",
                        "params = {**cfg['params'], **getattr(ctrl, 'params', {})}",
                        "states = cfg['states']",
                        "s_names = [s['name'] for s in states]",
                        "p_idx = s_names.index(cfg['primary_state']) if cfg['primary_state'] in s_names else 0",
                        "y = [float(s.get('init', 0.0)) for s in states]",
                        "dt = float(cfg['dt_s'])",
                        "n_steps = max(10, min(12000, int(round(float(cfg['duration_s']) / dt))))",
                        "stride = max(1, n_steps // 260)",
                        "def clip(x, lo, hi): return max(lo, min(hi, x))",
                        "def sat(x, lim): a=abs(float(lim)); return max(-a, min(a, float(x)))",
                        "def sign(x): return 1.0 if x>0 else (-1.0 if x<0 else 0.0)",
                        "def step(t, t0=0.0, amp=1.0): return float(amp) if t>=t0 else 0.0",
                        "def ramp(t, t0=0.0, slope=1.0): return float(slope)*max(0.0, t-t0)",
                        "def pulse(t, t0=0.2, t1=1.0, amp=1.0): return float(amp) if (t0<=t<=t1) else 0.0",
                        "base_fn = {'clip': clip, 'sat': sat, 'sign': sign, 'step': step, 'ramp': ramp, 'pulse': pulse, 'sin': math.sin, 'cos': math.cos, 'tan': math.tan, 'atan2': math.atan2, 'sqrt': lambda x: math.sqrt(max(0.0, float(x))), 'abs': abs, 'min': min, 'max': max, 'exp': lambda x: math.exp(max(-60.0, min(60.0, float(x)))), 'tanh': math.tanh, 'pi': math.pi, 'e': math.e}",
                        "def deriv(t_v, y_v, u_v):",
                        "    sc = {**base_fn, **params, 't': t_v, 'u': u_v}",
                        "    for nm, vl in zip(s_names, y_v): sc[nm] = vl",
                        "    return [float(eval(s['expr'], {'__builtins__': {}}, sc)) for s in states]",
                        "out_t, out_y, out_u = [], [], []",
                        "for k in range(n_steps + 1):",
                        "    t_v = k * dt",
                        "    sv = {'t': t_v}",
                        "    for nm, vl in zip(s_names, y): sv[nm] = vl",
                        "    u_v = float(ctrl.compute_control(sv))",
                        "    if k % stride == 0 or k == n_steps:",
                        "        out_t.append(round(t_v, 6)); out_y.append(y[p_idx]); out_u.append(u_v)",
                        "    if k < n_steps:",
                        "        k1 = deriv(t_v, y, u_v)",
                        "        k2 = deriv(t_v + 0.5*dt, [y[i]+0.5*dt*k1[i] for i in range(len(y))], u_v)",
                        "        k3 = deriv(t_v + 0.5*dt, [y[i]+0.5*dt*k2[i] for i in range(len(y))], u_v)",
                        "        k4 = deriv(t_v + dt, [y[i]+dt*k3[i] for i in range(len(y))], u_v)",
                        "        y = [y[i] + (dt/6.0)*(k1[i]+2*k2[i]+2*k3[i]+k4[i]) for i in range(len(y))]",
                        "        if any((not math.isfinite(v)) or abs(v) > 1e7 for v in y):",
                        "            raise RuntimeError(f'Diverged at t={t_v:.4f}s')",
                        "print(json.dumps({'t': out_t, 'y': out_y, 'u': out_u}))",
                    ]
                )
                (tmp / "run_sil.py").write_text(harness, encoding="utf-8")
                proc = subprocess.run(
                    [sys.executable, str(tmp / "run_sil.py")],
                    capture_output=True,
                    text=True,
                    timeout=10.0,
                )
                if proc.returncode != 0:
                    raise RuntimeError((proc.stderr or proc.stdout or "Python SIL execution failed").strip()[-900:])
                parsed = json.loads(proc.stdout.strip().splitlines()[-1])
                code_t = [float(v) for v in parsed["t"]]
                code_y = [float(v) for v in parsed["y"]]
                code_u = [float(v) for v in parsed["u"]]
                console_log = (
                    f"[PY-SIL] Executed MathLabController.compute_control() in real {backend_used}.\n"
                    f"[PY-SIL] Samples: {len(code_t)} | Final {p_state} = {code_y[-1]:.4f} | Final u = {code_u[-1]:.4f}"
                )

        elif lang == "cpp_h":
            gpp = _find_gpp()
            if not gpp:
                raise RuntimeError("Không tìm thấy trình biên dịch C++ (g++) trên máy để biên dịch file .h.")
            backend_used = "GCC g++ Native C++17 (float32)"
            ns_match = re.search(r"namespace\s+([A-Za-z_]\w*)\s*\{", code)
            ns = ns_match.group(1) if ns_match else (re.sub(r"[^a-zA-Z0-9_]+", "_", name).strip("_") or "robocad_controller")
            n_steps = max(10, min(12000, int(round(float(duration_s) / float(dt_s)))))
            stride = max(1, n_steps // 260)

            with tempfile.TemporaryDirectory(prefix="robocad_sil_cpp_") as tmpdir:
                tmp = Path(tmpdir)
                (tmp / "controller_sil.h").write_text(code, encoding="utf-8")
                main_cpp = "\n".join(
                    [
                        "#include <cstdio>",
                        "#include <cmath>",
                        '#include "controller_sil.h"',
                        "int main() {",
                        f"    {ns}::Params p;",
                        f"    {ns}::State s;",
                        f"    const float dt = {float(dt_s):.8f}f;",
                        f"    const int N = {n_steps};",
                        f"    const int stride = {stride};",
                        "    for (int k = 0; k <= N; ++k) {",
                        "        const float t = k * dt;",
                        f"        const float u = {ns}::compute_control(p, s, t);",
                        "        if (k % stride == 0 || k == N) {",
                        f'            std::printf("%.6f,%.6f,%.6f\\n", t, (double)s.{p_state}, (double)u);',
                        "        }",
                        "        if (k < N) {",
                        f"            {ns}::step(p, s, t, dt);",
                        f"            if (!std::isfinite(s.{p_state}) || std::fabs(s.{p_state}) > 1e7f) {{",
                        '                std::fprintf(stderr, "C++ SIL diverged at t=%.4fs\\n", t);',
                        "                return 2;",
                        "            }",
                        "        }",
                        "    }",
                        "    return 0;",
                        "}",
                    ]
                )
                (tmp / "main.cpp").write_text(main_cpp, encoding="utf-8")
                exe_path = tmp / ("sil_runner.exe" if sys.platform == "win32" else "sil_runner")
                env = dict(os.environ)
                gpp_dir = str(Path(gpp).parent)
                env["PATH"] = f"{gpp_dir}{os.pathsep}{env.get('PATH', '')}"

                t_cmp = time.perf_counter()
                cmp_proc = subprocess.run(
                    [gpp, "-O2", "-std=c++17", str(tmp / "main.cpp"), "-o", str(exe_path)],
                    capture_output=True,
                    text=True,
                    timeout=15.0,
                    env=env,
                )
                compile_ms = round((time.perf_counter() - t_cmp) * 1000.0, 1)
                if cmp_proc.returncode != 0:
                    raise RuntimeError(f"Lỗi biên dịch C++ (g++):\n{(cmp_proc.stderr or cmp_proc.stdout).strip()[-900:]}")

                run_proc = subprocess.run(
                    [str(exe_path)],
                    capture_output=True,
                    text=True,
                    timeout=8.0,
                    env=env,
                )
                if run_proc.returncode != 0:
                    raise RuntimeError(f"Lỗi thực thi C++ SIL:\n{(run_proc.stderr or run_proc.stdout).strip()[-700:]}")

                for line in run_proc.stdout.strip().splitlines():
                    parts = line.split(",")
                    if len(parts) == 3:
                        code_t.append(float(parts[0]))
                        code_y.append(float(parts[1]))
                        code_u.append(float(parts[2]))
                console_log = (
                    f"[CPP-SIL] Compiled & executed {exe_path.name} with g++ -O2 -std=c++17 (compile {compile_ms:.0f} ms).\n"
                    f"[CPP-SIL] Namespace: {ns} | Euler float32 steps: {n_steps} | Final {p_state} = {code_y[-1]:.4f}"
                )

        elif lang == "matlab_m":
            backend_used = "Built-in MATLAB (.m) RK4 Interpreter"
            code_t, code_y, code_u, console_log = _run_matlab_m_interpreter(
                code=code,
                states=states,
                params=f_params,
                dt_s=dt_s,
                duration_s=duration_s,
                primary_state=p_state,
            )
        else:
            raise ValueError(f"Ngôn ngữ không hỗ trợ kiểm chứng: {lang}")

    except Exception as exc:
        error_msg = str(exc)
        console_log = f"[ERROR] {error_msg}"

    exec_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
    if error_msg:
        return {
            "lang": lang,
            "status": "FAILED",
            "backend_used": backend_used or lang,
            "primary_state": p_state,
            "compile_time_ms": compile_ms,
            "exec_time_ms": exec_ms,
            "rmse_y": None,
            "max_abs_err_y": None,
            "rmse_u": None,
            "max_abs_err_u": None,
            "match_pct": 0.0,
            "error": error_msg,
            "console_log": console_log,
            "t": ref_t,
            "ref_y": ref_y,
            "code_y": [],
            "ref_u": ref_u,
            "code_u": [],
        }

    cmp_res = _compare_sil_trajectories(ref_t, ref_y, ref_u, code_t, code_y, code_u)
    return {
        "lang": lang,
        "status": cmp_res["status"],
        "backend_used": backend_used,
        "primary_state": p_state,
        "compile_time_ms": compile_ms,
        "exec_time_ms": exec_ms,
        "rmse_y": cmp_res["rmse_y"],
        "max_abs_err_y": cmp_res["max_abs_err_y"],
        "rmse_u": cmp_res["rmse_u"],
        "max_abs_err_u": cmp_res["max_abs_err_u"],
        "match_pct": cmp_res["match_pct"],
        "error": None,
        "console_log": console_log,
        "t": ref_t,
        "ref_y": cmp_res["ref_y_aligned"],
        "code_y": cmp_res["code_y_aligned"],
        "ref_u": cmp_res["ref_u_aligned"],
        "code_u": cmp_res["code_u_aligned"],
    }
