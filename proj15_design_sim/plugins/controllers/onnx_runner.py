"""ONNX RL Policy Runner Plugin for Biped/MicroDuck and Quadruped locomotion."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np


class ONNXPolicyController:
    name = "onnx_runner"

    def __init__(self, model_path: str | None = None, gait_freq_hz: float = 1.8) -> None:
        self.model_path = model_path
        self.gait_freq_hz = gait_freq_hz
        self._session = None
        self.mode = "cpg_fallback"

        if model_path and Path(model_path).exists():
            try:
                import onnxruntime as ort  # type: ignore

                self._session = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
                self.mode = "onnxruntime"
            except Exception:
                self._session = None
                self.mode = "cpg_fallback"

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        if self._session is not None:
            try:
                inp = self._session.get_inputs()[0]
                obs_dim = inp.shape[-1] if isinstance(inp.shape[-1], int) else len(joint_names) * 2
                qpos = list(state.get("qpos", []))
                qvel = list(state.get("qvel", []))
                raw_obs = (qpos + qvel + [0.0] * obs_dim)[:obs_dim]
                obs = np.asarray([raw_obs], dtype=np.float32)
                action = self._session.run(None, {inp.name: obs})[0][0]
                return {
                    jn: float(action[i]) if i < len(action) else 0.0
                    for i, jn in enumerate(joint_names)
                }
            except Exception:
                pass

        # Smooth bipedal/legged CPG sinusoidal walking policy fallback
        omega = 2.0 * math.pi * self.gait_freq_hz
        targets: dict[str, float] = {}
        for idx, jn in enumerate(joint_names):
            low = jn.lower()
            side_phase = 0.0 if ("_l" in low or "left" in low or "fl" in low) else math.pi
            if "knee" in low:
                targets[jn] = -0.35 + 0.25 * math.sin(omega * t + side_phase + math.pi / 2.0)
            else:
                targets[jn] = 0.30 * math.sin(omega * t + side_phase + 0.1 * idx)
        return targets
