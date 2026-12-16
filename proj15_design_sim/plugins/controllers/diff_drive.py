"""Differential Drive Controller Plugin for 2-wheel and 4-wheel robots."""

from __future__ import annotations

from typing import Any


class DiffDriveController:
    name = "diff_drive"

    def __init__(
        self,
        wheel_radius_m: float = 0.0325,
        track_width_m: float = 0.152,
        target_linear_mps: float = 0.45,
        target_angular_rps: float = 0.2,
    ) -> None:
        self.wheel_radius_m = max(0.01, wheel_radius_m)
        self.track_width_m = max(0.04, track_width_m)
        self.target_linear_mps = target_linear_mps
        self.target_angular_rps = target_angular_rps

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        # Smooth ramp-up over first 0.25s
        ramp = min(1.0, t / 0.25)
        v = self.target_linear_mps * ramp
        w = self.target_angular_rps * ramp

        v_left = v - (w * self.track_width_m / 2.0)
        v_right = v + (w * self.track_width_m / 2.0)
        omega_left = v_left / self.wheel_radius_m
        omega_right = v_right / self.wheel_radius_m

        targets: dict[str, float] = {}
        for jn in joint_names:
            low = jn.lower()
            if "l" in low.split("_")[-1] or "left" in low or "_fl" in low or "_bl" in low:
                targets[jn] = omega_left
            else:
                targets[jn] = omega_right
        return targets
