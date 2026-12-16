"""Mecanum 4-Wheel Holonomic Controller Plugin."""

from __future__ import annotations

from typing import Any


class MecanumController:
    name = "mecanum"

    def __init__(
        self,
        wheel_radius_m: float = 0.0325,
        lx_m: float = 0.055,
        ly_m: float = 0.076,
        vx_mps: float = 0.35,
        vy_mps: float = 0.20,
        wz_rps: float = 0.15,
    ) -> None:
        self.r = max(0.01, wheel_radius_m)
        self.k = lx_m + ly_m
        self.vx = vx_mps
        self.vy = vy_mps
        self.wz = wz_rps

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        ramp = min(1.0, t / 0.25)
        vx, vy, wz = self.vx * ramp, self.vy * ramp, self.wz * ramp

        w_fl = (vx - vy - self.k * wz) / self.r
        w_fr = (vx + vy + self.k * wz) / self.r
        w_bl = (vx + vy - self.k * wz) / self.r
        w_br = (vx - vy + self.k * wz) / self.r

        targets: dict[str, float] = {}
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
