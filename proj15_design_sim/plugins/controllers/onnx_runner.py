"""External Locomotion Policy Runner Plugin (.onnx / .npz / .json Colab weights).

Supports:
  - `.onnx` via real `onnxruntime` (PyTorch / JAX / MuJoCo Playground / microduck_rl)
  - `.npz` zero-dependency NumPy MLP weights (`w0, b0, w1, b1, ...`)
  - `.json` zero-dependency JSON MLP weights (`{"layers": [{"w": ..., "b": ..., "act": ...}]}`)

Strict real-data contract:
  - Whenever `model_path` is explicitly provided and `strict=True` (default), any missing file,
    missing runtime, corrupt model, or inference failure raises `RuntimeError` immediately rather
    than silently substituting sinusoidal waves.
  - When `model_path` is `None` (no external policy selected), uses explicit open-loop modes:
    `stand_hold_cpg` (around official `STAND` ctrl) or `open_loop_cpg`.
"""

from __future__ import annotations

import json
import math
import re
import time
from pathlib import Path
from typing import Any

import numpy as np


def _apply_activation(x: np.ndarray, name: str) -> np.ndarray:
    act = (name or "linear").lower().strip()
    if act == "tanh":
        return np.tanh(x)
    if act == "relu":
        return np.maximum(0.0, x)
    if act == "elu":
        return np.where(x >= 0.0, x, np.exp(np.clip(x, -20.0, 20.0)) - 1.0)
    if act == "silu" or act == "swish":
        sig = 1.0 / (1.0 + np.exp(-np.clip(x, -20.0, 20.0)))
        return x * sig
    return x


def _projected_gravity(quat_wxyz: list[float] | np.ndarray) -> list[float]:
    if len(quat_wxyz) < 4:
        return [0.0, 0.0, -1.0]
    w, x, y, z = float(quat_wxyz[0]), float(quat_wxyz[1]), float(quat_wxyz[2]), float(quat_wxyz[3])
    gx = 2.0 * (w * y - x * z)
    gy = -2.0 * (w * x + y * z)
    gz = -(1.0 - 2.0 * (x * x + y * y))
    return [gx, gy, gz]


class ONNXPolicyController:
    name = "onnx_runner"

    def __init__(
        self,
        model_path: str | None = None,
        gait_freq_hz: float = 1.8,
        action_scale: float = 0.25,
        control_hz: float = 50.0,
        obs_mode: str = "auto",
        default_ctrl: list[float] | None = None,
        command_vel: tuple[float, float, float] = (0.25, 0.0, 0.0),
        strict: bool = True,
    ) -> None:
        self.model_path = model_path
        self.gait_freq_hz = max(0.2, min(5.0, float(gait_freq_hz)))
        self.action_scale = max(0.01, min(2.0, float(action_scale)))
        self.control_hz = max(5.0, min(250.0, float(control_hz)))
        self.obs_mode = (obs_mode or "auto").strip().lower()
        self.default_ctrl = [float(v) for v in default_ctrl] if default_ctrl is not None else None
        self.command_vel = [float(command_vel[0]), float(command_vel[1]), float(command_vel[2])]
        self.strict = bool(strict)

        self._session = None
        self._input_name: str | None = None
        self._mlp_layers: list[tuple[np.ndarray, np.ndarray, str]] = []
        self._obs_dim: int | None = None
        self._act_dim: int | None = None
        self._warning: str = ""
        self.mode = "stand_hold_cpg" if self.default_ctrl is not None else "open_loop_cpg"

        self._control_dt = 1.0 / self.control_hz
        self._last_eval_t = -1e9
        self._last_raw_action: np.ndarray | None = None
        self._pitch_int = 0.0
        self._inferences_count = 0
        self._total_infer_ms = 0.0

        if model_path:
            self._load_policy(Path(model_path))

    def _fail_or_warn(self, message: str) -> None:
        if self.strict:
            raise RuntimeError(message)
        self._warning = message

    def _load_policy(self, p: Path) -> None:
        if not p.is_file():
            self._fail_or_warn(f"Không tìm thấy file locomotion policy: {p}")
            return
        ext = p.suffix.lower()
        if ext == ".onnx":
            try:
                import onnxruntime as ort  # type: ignore

                self._session = ort.InferenceSession(str(p), providers=["CPUExecutionProvider"])
                inp = self._session.get_inputs()[0]
                out = self._session.get_outputs()[0]
                self._input_name = inp.name
                self._obs_dim = int(inp.shape[-1]) if inp.shape and isinstance(inp.shape[-1], int) else None
                self._act_dim = int(out.shape[-1]) if out.shape and isinstance(out.shape[-1], int) else None
                self.mode = "onnxruntime"
            except Exception as exc:
                self._session = None
                self._fail_or_warn(f"Không nạp được model ONNX '{p.name}' bằng onnxruntime: {exc}")
            return

        if ext == ".npz":
            try:
                with np.load(str(p), allow_pickle=False) as data:
                    keys = list(data.files)
                    w_keys = sorted(
                        [k for k in keys if re.fullmatch(r"w\d+", k.lower())],
                        key=lambda k: int(k[1:]),
                    )
                    if not w_keys:
                        self._fail_or_warn("File .npz thiếu mảng trọng số w0, b0, w1, b1...")
                        return
                    default_act = "tanh"
                    if "activation" in keys:
                        default_act = str(np.asarray(data["activation"]).reshape(-1)[0])
                    layers: list[tuple[np.ndarray, np.ndarray, str]] = []
                    for i, wk in enumerate(w_keys):
                        idx_num = wk[1:]
                        bk = next((k for k in keys if k.lower() == f"b{idx_num}"), None)
                        w = np.asarray(data[wk], dtype=np.float32)
                        if w.ndim != 2:
                            self._fail_or_warn(f"Ma trận trọng số {wk} trong .npz phải có 2 chiều (in, out).")
                            return
                        b = np.asarray(data[bk], dtype=np.float32) if bk else np.zeros(w.shape[1], dtype=np.float32)
                        act_name = default_act if i < len(w_keys) - 1 else "linear"
                        layers.append((w, b, act_name))
                    self._mlp_layers = layers
                    self._obs_dim = int(layers[0][0].shape[0])
                    self._act_dim = int(layers[-1][0].shape[1])
                    if "action_scale" in keys:
                        self.action_scale = max(0.01, min(2.0, float(np.asarray(data["action_scale"]).reshape(-1)[0])))
                    if "control_hz" in keys:
                        self.control_hz = max(5.0, min(250.0, float(np.asarray(data["control_hz"]).reshape(-1)[0])))
                        self._control_dt = 1.0 / self.control_hz
                    self.mode = "numpy_mlp"
            except RuntimeError:
                raise
            except Exception as exc:
                self._mlp_layers = []
                self._fail_or_warn(f"Lỗi đọc file trọng số .npz '{p.name}': {exc}")
            return

        if ext == ".json":
            try:
                raw = json.loads(p.read_text(encoding="utf-8"))
                raw_layers = raw.get("layers") or []
                layers = []
                for li in raw_layers:
                    w = np.asarray(li["w"], dtype=np.float32)
                    b = np.asarray(li["b"], dtype=np.float32)
                    act_name = str(li.get("act", "tanh"))
                    layers.append((w, b, act_name))
                if not layers:
                    self._fail_or_warn("File .json policy không chứa khóa 'layers' hợp lệ.")
                    return
                self._mlp_layers = layers
                self._obs_dim = int(raw.get("obs_dim") or layers[0][0].shape[0])
                self._act_dim = int(raw.get("act_dim") or layers[-1][0].shape[1])
                if "action_scale" in raw:
                    self.action_scale = max(0.01, min(2.0, float(raw["action_scale"])))
                if "control_hz" in raw:
                    self.control_hz = max(5.0, min(250.0, float(raw["control_hz"])))
                    self._control_dt = 1.0 / self.control_hz
                if "obs_mode" in raw:
                    self.obs_mode = str(raw["obs_mode"]).lower()
                self.mode = "json_mlp"
            except RuntimeError:
                raise
            except Exception as exc:
                self._mlp_layers = []
                self._fail_or_warn(f"Lỗi đọc file trọng số .json '{p.name}': {exc}")
            return

        self._fail_or_warn(f"Định dạng locomotion policy không hỗ trợ: {ext}")

    def runtime_info(self) -> dict[str, Any]:
        avg_ms = (self._total_infer_ms / self._inferences_count) if self._inferences_count > 0 else 0.0
        preview = (
            [round(float(v), 3) for v in self._last_raw_action[:6]]
            if self._last_raw_action is not None
            else []
        )
        return {
            "mode": self.mode,
            "model_path": self.model_path,
            "obs_dim": self._obs_dim,
            "act_dim": self._act_dim,
            "control_hz": round(self.control_hz, 1),
            "action_scale": round(self.action_scale, 3),
            "obs_mode": self.obs_mode,
            "inferences_count": self._inferences_count,
            "avg_inference_ms": round(avg_ms, 4),
            "last_action_preview": preview,
            "warning": self._warning,
        }

    def _build_obs(self, state: dict[str, Any], joint_names: list[str], obs_dim: int, t: float = 0.0) -> np.ndarray:
        qpos = [float(v) for v in state.get("qpos", [])]
        qvel = [float(v) for v in state.get("qvel", [])]
        n_j = len(joint_names)
        phase = 2.0 * math.pi * self.gait_freq_hz * t
        clk_sin, clk_cos = math.sin(phase), math.cos(phase)

        has_free = len(qpos) >= 7 + n_j and len(qvel) >= 6 + n_j
        if self.obs_mode == "balancer_pid":
            quat = qpos[3:7] if len(qpos) >= 7 else [1.0, 0.0, 0.0, 0.0]
            w, x, y, z = quat[0], quat[1], quat[2], quat[3]
            sinp = max(-1.0, min(1.0, 2.0 * (w * y - z * x)))
            pitch = math.asin(sinp)
            roll = math.atan2(2.0 * (w * x + y * z), 1.0 - 2.0 * (x * x + y * y))
            pitch_rate = qvel[4] if len(qvel) >= 5 else 0.0
            yaw_rate = qvel[5] if len(qvel) >= 6 else 0.0
            vx = qvel[0] if len(qvel) >= 1 else 0.0
            vy = qvel[1] if len(qvel) >= 2 else 0.0
            self._pitch_int = max(-2.0, min(2.0, self._pitch_int + pitch * self._control_dt))
            raw = [pitch, pitch_rate, roll, yaw_rate, vx, vy, self.command_vel[0], self.command_vel[2], self._pitch_int, 0.0, 0.0, 0.0]
        elif self.obs_mode == "rover_vel":
            lin_vel = qvel[0:3] if len(qvel) >= 3 else [0.0, 0.0, 0.0]
            gyro = qvel[3:6] if len(qvel) >= 6 else [0.0, 0.0, 0.0]
            raw = lin_vel + gyro + self.command_vel + [0.0, 0.0, 0.0]
        elif self.obs_mode == "qpos_qvel":
            raw = qpos + qvel
        elif has_free:
            quat = qpos[3:7]
            proj_g = _projected_gravity(quat)
            gyro = qvel[3:6]
            lin_vel = qvel[0:3]
            j_pos = qpos[7 : 7 + n_j]
            j_vel = qvel[6 : 6 + n_j]
            if self.default_ctrl is not None and len(self.default_ctrl) >= n_j:
                j_pos_rel = [j_pos[i] - self.default_ctrl[i] for i in range(n_j)]
            else:
                j_pos_rel = j_pos
            prev_act = (
                [float(v) for v in self._last_raw_action[:n_j]]
                if self._last_raw_action is not None
                else [0.0] * n_j
            )
            if self.obs_mode == "microduck_rl":
                # 54 dims: gyro(3)+proj_g(3)+cmd(3)+q_rel(15)+dq(15)+prev_act(13)+clock(2)
                p_list = (j_pos_rel + [0.0] * 15)[:15]
                v_list = (j_vel + [0.0] * 15)[:15]
                a_list = (prev_act + [0.0] * 13)[:13]
                raw = gyro + proj_g + self.command_vel + p_list + v_list + a_list + [clk_sin, clk_cos]
            elif self.obs_mode == "go2_quadruped":
                # 48 dims: lin_vel(3)+gyro(3)+proj_g(3)+cmd(3)+q_rel(12)+dq(12)+prev_act(10)+clock(2)
                p_list = (j_pos_rel + [0.0] * 12)[:12]
                v_list = (j_vel + [0.0] * 12)[:12]
                a_list = (prev_act + [0.0] * 10)[:10]
                raw = lin_vel + gyro + proj_g + self.command_vel + p_list + v_list + a_list + [clk_sin, clk_cos]
            else:
                raw = lin_vel + gyro + proj_g + self.command_vel + j_pos_rel + j_vel + prev_act + [clk_sin, clk_cos]
        else:
            raw = qpos + qvel + self.command_vel + [clk_sin, clk_cos]

        padded = (raw + [0.0] * obs_dim)[:obs_dim]
        return np.asarray(padded, dtype=np.float32)

    def _infer_action(self, obs: np.ndarray) -> np.ndarray | None:
        if self._session is not None and self._input_name is not None:
            out = self._session.run(None, {self._input_name: obs.reshape(1, -1)})[0]
            return np.asarray(out, dtype=np.float32).reshape(-1)
        if self._mlp_layers:
            h = obs.astype(np.float32)
            for w, b, act_name in self._mlp_layers:
                h = h @ w + b
                h = _apply_activation(h, act_name)
            return np.asarray(h, dtype=np.float32).reshape(-1)
        return None

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        has_learned = self._session is not None or bool(self._mlp_layers)
        if has_learned:
            if self._last_raw_action is None or (t - self._last_eval_t) >= self._control_dt - 1e-6:
                try:
                    obs_dim = self._obs_dim or (len(joint_names) * 3 + 9)
                    obs = self._build_obs(state, joint_names, obs_dim, t=t)
                    t0 = time.perf_counter()
                    act = self._infer_action(obs)
                    self._total_infer_ms += (time.perf_counter() - t0) * 1000.0
                    self._inferences_count += 1
                    if act is None:
                        raise RuntimeError("Policy không trả về vector hành động.")
                    self._last_raw_action = np.clip(act, -1.0, 1.0)
                    self._last_eval_t = t
                except Exception as exc:
                    self._fail_or_warn(f"Lỗi suy luận policy ({self.mode}): {exc}")
                    self._session = None
                    self._mlp_layers = []
                    self.mode = "stand_hold_cpg" if self.default_ctrl is not None else "open_loop_cpg"

            if self._last_raw_action is not None:
                targets: dict[str, float] = {}
                for i, jn in enumerate(joint_names):
                    a_val = float(self._last_raw_action[i]) if i < self._last_raw_action.size else 0.0
                    if self.default_ctrl is not None and i < len(self.default_ctrl):
                        targets[jn] = self.default_ctrl[i] + a_val * self.action_scale
                    else:
                        targets[jn] = a_val * max(self.action_scale, 0.5)
                return targets

        # Explicit open-loop modes (only used when NO external policy file is attached)
        if self.default_ctrl is not None and len(self.default_ctrl) == len(joint_names):
            omega = 2.0 * math.pi * self.gait_freq_hz * 0.5
            targets = {}
            for idx, jn in enumerate(joint_names):
                low = jn.lower()
                base = self.default_ctrl[idx]
                if "neck" in low or "head" in low:
                    targets[jn] = base + 0.06 * math.sin(omega * t + 0.4 * idx)
                elif "mouth" in low or "jaw" in low:
                    targets[jn] = base + 0.04 * (0.5 + 0.5 * math.sin(omega * 0.7 * t))
                elif "hip_pitch" in low or "knee" in low or "ankle" in low:
                    targets[jn] = base + 0.012 * math.sin(omega * t)
                else:
                    targets[jn] = base
            return targets

        omega = 2.0 * math.pi * self.gait_freq_hz
        targets = {}
        for idx, jn in enumerate(joint_names):
            low = jn.lower()
            side_phase = 0.0 if ("_l" in low or "left" in low or "fl" in low) else math.pi
            if "knee" in low:
                targets[jn] = -0.35 + 0.25 * math.sin(omega * t + side_phase + math.pi / 2.0)
            else:
                targets[jn] = 0.30 * math.sin(omega * t + side_phase + 0.1 * idx)
        return targets
