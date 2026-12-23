"""Electronic Design Automation (EDA) & PCB Manufacturing Engine for RoboCAD Studio Tab 8."""

from .pcb_engine import (
    PCB_PRESETS,
    build_pcb_from_assembly,
    compute_impedance_ipc2141,
    compute_ipc2221_trace,
    export_pcb_manufacturing_pack,
    list_footprint_catalog,
    route_pcb_2layer,
    run_pcb_erc_drc,
)

__all__ = [
    "PCB_PRESETS",
    "compute_impedance_ipc2141",
    "compute_ipc2221_trace",
    "build_pcb_from_assembly",
    "list_footprint_catalog",
    "route_pcb_2layer",
    "run_pcb_erc_drc",
    "export_pcb_manufacturing_pack",
]
