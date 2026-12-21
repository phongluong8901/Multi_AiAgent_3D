"""RoboCAD Studio MathLab: Formula-based ODE simulation, LQR design & code generation."""

from .solver import (
    MATH_PRESETS,
    FormulaSimController,
    generate_math_code,
    list_deployed_controllers,
    load_deployed_controller,
    run_math_simulation,
    save_deployed_controller,
)

__all__ = [
    "MATH_PRESETS",
    "FormulaSimController",
    "run_math_simulation",
    "generate_math_code",
    "save_deployed_controller",
    "list_deployed_controllers",
    "load_deployed_controller",
]
