"""Quadruped / Legged Inverse Kinematics & Trot Gait Controller Plugin."""

from __future__ import annotations

import math
from typing import Any


def solve_2dof_leg_ik(
    target_x_mm: float,
    target_z_mm: float,
    l1_mm: float = 65.0,
    l2_mm: float = 65.0,
) -> tuple[float, float]:
    """Planar 2-link analytical IK returning (hip_rad, knee_rad)."""
    dist = math.hypot(target_x_mm, target_z_mm)
    max_reach = max(1e-3, l1_mm + l2_mm - 1.0)
    min_reach = abs(l1_mm - l2_mm) + 1.0
    d = max(min_reach, min(max_reach, dist))

    cos_knee = (d * d - l1_mm * l1_mm - l2_mm * l2_mm) / (2.0 * l1_mm * l2_mm)
    cos_knee = max(-1.0, min(1.0, cos_knee))
    knee = -math.acos(cos_knee)

    alpha = math.atan2(target_x_mm, -target_z_mm)
    beta = math.atan2(l2_mm * math.sin(-knee), l1_mm + l2_mm * math.cos(-knee))
    hip = alpha - beta
    return hip, knee


class QuadrupedIKController:
    name = "ik_quadruped"

    def __init__(
        self,
        gait_freq_hz: float = 1.6,
        stride_mm: float = 32.0,
        step_height_mm: float = 18.0,
        stand_height_mm: float = 105.0,
    ) -> None:
        self.freq = gait_freq_hz
        self.stride_mm = stride_mm
        self.step_height_mm = step_height_mm
        self.stand_height_mm = stand_height_mm

    def compute_targets(self, t: float, joint_names: list[str], state: dict[str, Any]) -> dict[str, float]:
        targets: dict[str, float] = {}
        omega = 2.0 * math.pi * self.freq

        for jn in joint_names:
            low = jn.lower()
            # Diagonal trot pairs: (FL + BR) in phase 0, (FR + BL) in phase pi
            phase_offset = 0.0 if ("fl" in low or "br" in low or "_l" in low) else math.pi
            phase = omega * t + phase_offset
            x_foot = (self.stride_mm / 2.0) * math.sin(phase)
            z_lift = self.step_height_mm * max(0.0, math.cos(phase))
            hip, knee = solve_2dof_leg_ik(x_foot, -(self.stand_height_mm - z_lift))
            targets[jn] = knee if "knee" in low else hip

        return targets
