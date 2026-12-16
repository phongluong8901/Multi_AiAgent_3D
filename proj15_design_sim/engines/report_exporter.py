"""A/B Design Snapshot Manager & Automated HTML/PDF Technical Report Exporter."""

from __future__ import annotations

import datetime as dt
import html
import json
import uuid
from pathlib import Path
from typing import Any


def save_snapshot(snapshots_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    snapshots_dir.mkdir(parents=True, exist_ok=True)
    snap_id = payload.get("id") or f"snap_{uuid.uuid4().hex[:8]}"
    record = {
        "id": snap_id,
        "label": payload.get("label", f"Design {snap_id}"),
        "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "material_id": payload.get("material_id", "PLA_Standard"),
        "wizard_type": payload.get("wizard_type", "plate"),
        "params": payload.get("params", {}),
        "mass_g": float(payload.get("mass_g", 0.0)),
        "com_mm": payload.get("com_mm", [0.0, 0.0, 0.0]),
        "peak_torque_nm": float(payload.get("peak_torque_nm", 0.0)),
        "safety_factor": float(payload.get("safety_factor", 0.0)),
        "max_temp_c": float(payload.get("max_temp_c", 25.0)),
        "print_time_min": float(payload.get("print_time_min", 0.0)),
        "estimated_cost_usd": float(payload.get("estimated_cost_usd", 0.0)),
    }
    (snapshots_dir / f"{snap_id}.json").write_text(json.dumps(record, indent=2), encoding="utf-8")
    return record


def list_snapshots(snapshots_dir: Path) -> list[dict[str, Any]]:
    if not snapshots_dir.exists():
        return []
    items: list[dict[str, Any]] = []
    for path in sorted(snapshots_dir.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            items.append(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, json.JSONDecodeError):
            continue
    return items


def compare_snapshots(snapshots_dir: Path, id_a: str, id_b: str) -> dict[str, Any]:
    path_a = snapshots_dir / f"{id_a}.json"
    path_b = snapshots_dir / f"{id_b}.json"
    if not path_a.exists() or not path_b.exists():
        raise FileNotFoundError("One or both snapshot IDs were not found.")

    a = json.loads(path_a.read_text(encoding="utf-8"))
    b = json.loads(path_b.read_text(encoding="utf-8"))

    metrics = [
        ("mass_g", "Mass (g)", "lower"),
        ("safety_factor", "Safety Factor", "higher"),
        ("peak_torque_nm", "Peak Torque (N.m)", "lower"),
        ("max_temp_c", "Peak Temp (C)", "lower"),
        ("print_time_min", "Print Time (min)", "lower"),
        ("estimated_cost_usd", "Est. Cost (USD)", "lower"),
    ]
    rows: list[dict[str, Any]] = []
    for key, label, better in metrics:
        va = float(a.get(key, 0.0))
        vb = float(b.get(key, 0.0))
        delta = round(vb - va, 4)
        pct = round(((vb - va) / va) * 100.0, 1) if abs(va) > 1e-9 else 0.0
        if abs(delta) < 1e-6:
            winner = "TIE"
        elif (better == "lower" and vb < va) or (better == "higher" and vb > va):
            winner = "B"
        else:
            winner = "A"
        rows.append(
            {
                "metric": label,
                "key": key,
                "a": va,
                "b": vb,
                "delta": delta,
                "delta_pct": pct,
                "winner": winner,
            }
        )

    return {"snapshot_a": a, "snapshot_b": b, "comparison": rows}


def _svg_line_chart(
    points: list[tuple[float, float]],
    title: str,
    color: str,
    unit: str,
) -> str:
    w, h = 420, 150
    pad_l, pad_r, pad_t, pad_b = 46, 16, 26, 24
    if not points:
        return f'<svg width="{w}" height="{h}"><text x="20" y="75" fill="#94a3b8">No telemetry data</text></svg>'

    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    xmin, xmax = min(xs), max(xs)
    ymin, ymax = min(ys), max(ys)
    if xmax - xmin < 1e-6:
        xmax = xmin + 1.0
    if ymax - ymin < 1e-6:
        ymax = ymin + 1.0

    coords = []
    for x, y in points:
        sx = pad_l + ((x - xmin) / (xmax - xmin)) * (w - pad_l - pad_r)
        sy = h - pad_b - ((y - ymin) / (ymax - ymin)) * (h - pad_t - pad_b)
        coords.append(f"{sx:.1f},{sy:.1f}")

    return (
        f'<svg viewBox="0 0 {w} {h}" width="100%" style="background:#0f172a;border:1px solid #334155;border-radius:6px">'
        f'<text x="{pad_l}" y="17" fill="#e2e8f0" font-size="11" font-weight="600">{html.escape(title)} ({html.escape(unit)})</text>'
        f'<line x1="{pad_l}" y1="{pad_t}" x2="{pad_l}" y2="{h - pad_b}" stroke="#334155" />'
        f'<line x1="{pad_l}" y1="{h - pad_b}" x2="{w - pad_r}" y2="{h - pad_b}" stroke="#334155" />'
        f'<text x="4" y="{pad_t + 8}" fill="#94a3b8" font-size="9">{ymax:.2f}</text>'
        f'<text x="4" y="{h - pad_b}" fill="#94a3b8" font-size="9">{ymin:.2f}</text>'
        f'<polyline fill="none" stroke="{color}" stroke-width="2" points="{" ".join(coords)}" />'
        f"</svg>"
    )


def generate_html_report(reports_dir: Path, data: dict[str, Any]) -> dict[str, Any]:
    """Generate a standalone, print-to-PDF technical engineering report."""
    reports_dir.mkdir(parents=True, exist_ok=True)
    report_id = f"report_{dt.datetime.now().strftime('%Y%m%d_%H%M%S')}"
    out_path = reports_dir / f"{report_id}.html"

    title = html.escape(str(data.get("title", "RoboCAD Studio Technical Report")))
    cad = data.get("cad_physics") or {}
    fea = data.get("fea") or {}
    sim = data.get("simulation") or {}
    slicer = data.get("slicer") or {}

    ts = sim.get("time_series") or []
    torque_svg = _svg_line_chart(
        [(float(p["t_s"]), float(p["peak_torque_nm"])) for p in ts],
        "Peak Actuator Torque vs Time",
        "#38bdf8",
        "N.m",
    )
    volt_svg = _svg_line_chart(
        [(float(p["t_s"]), float(p["voltage_v"])) for p in ts],
        "Battery Bus Voltage Sag",
        "#22c55e",
        "V",
    )

    bom_rows = ""
    for item in (sim.get("bom") or {}).get("items", []):
        bom_rows += (
            f"<tr><td>{html.escape(str(item.get('name', '')))}</td>"
            f"<td>{html.escape(str(item.get('category', '')))}</td>"
            f"<td>{item.get('qty', 1)}</td>"
            f"<td>{item.get('unit_mass_g', 0)} g</td>"
            f"<td>${item.get('unit_price_usd', 0):.2f}</td>"
            f"<td>${item.get('subtotal_usd', 0):.2f}</td></tr>"
        )
    if not bom_rows:
        bom_rows = '<tr><td colspan="6">Run MuJoCo Simulation to populate BOM sizing table.</td></tr>'

    structural = fea.get("structural") or {}
    thermal = fea.get("thermal") or {}
    fatigue = fea.get("fatigue") or {}
    orient = fea.get("orientation_advisor") or {}
    battery = sim.get("battery") or {}

    html_doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{title}</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 32px; }}
  .container {{ max-width: 980px; margin: 0 auto; }}
  h1 {{ margin: 0 0 6px; font-size: 24px; color: #f8fafc; }}
  h2 {{ margin: 24px 0 10px; font-size: 16px; color: #38bdf8; border-bottom: 1px solid #1e293b; padding-bottom: 6px; }}
  .meta {{ color: #94a3b8; font-size: 12px; margin-bottom: 20px; }}
  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }}
  .card {{ background: #111c33; border: 1px solid #1e293b; border-radius: 8px; padding: 12px; }}
  .card-label {{ font-size: 11px; color: #94a3b8; text-transform: uppercase; }}
  .card-val {{ font-size: 18px; font-weight: 700; margin-top: 4px; color: #f8fafc; }}
  .charts {{ display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }}
  th, td {{ border: 1px solid #1e293b; padding: 8px 10px; text-align: left; }}
  th {{ background: #1e293b; color: #cbd5e1; }}
  @media print {{ body {{ background: #fff; color: #0f172a; }} .card {{ background: #f8fafc; border-color: #cbd5e1; }} .card-val {{ color: #0f172a; }} }}
</style>
</head>
<body>
<div class="container">
  <h1>{title}</h1>
  <div class="meta">Generated by RoboCAD Studio v2.3 | UTC {dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M:%S')}</div>

  <h2>1. CAD Mass & Manufacturing Summary</h2>
  <div class="grid">
    <div class="card"><div class="card-label">Part Mass</div><div class="card-val">{round(float(cad.get('mass_kg', 0)) * 1000.0, 2)} g</div></div>
    <div class="card"><div class="card-label">Slicer Filament</div><div class="card-val">{slicer.get('filament_mass_g', 'N/A')} g</div></div>
    <div class="card"><div class="card-label">Print Time</div><div class="card-val">{slicer.get('estimated_print_time_min', 'N/A')} min</div></div>
    <div class="card"><div class="card-label">Recommended Orient.</div><div class="card-val">{orient.get('recommended', 'XY')}</div></div>
  </div>

  <h2>2. Structural FEA, S-N Fatigue & Thermal Check</h2>
  <div class="grid">
    <div class="card"><div class="card-label">Peak Von Mises</div><div class="card-val">{structural.get('peak_von_mises_mpa', 'N/A')} MPa</div></div>
    <div class="card"><div class="card-label">Safety Factor</div><div class="card-val">{structural.get('safety_factor', 'N/A')}</div></div>
    <div class="card"><div class="card-label">Fatigue Life</div><div class="card-val">{fatigue.get('status', 'N/A')}</div></div>
    <div class="card"><div class="card-label">Peak Temp / Tg</div><div class="card-val">{thermal.get('max_temp_c', 'N/A')} / {thermal.get('tg_celsius', 'N/A')} C</div></div>
  </div>

  <h2>3. MuJoCo Dynamics & Battery Voltage Sag</h2>
  <div class="grid">
    <div class="card"><div class="card-label">Min Bus Voltage</div><div class="card-val">{battery.get('min_voltage_v', 'N/A')} V</div></div>
    <div class="card"><div class="card-label">Peak Current</div><div class="card-val">{battery.get('peak_current_a', 'N/A')} A</div></div>
    <div class="card"><div class="card-label">Est. Runtime</div><div class="card-val">{battery.get('estimated_runtime_min', 'N/A')} min</div></div>
    <div class="card"><div class="card-label">Peak Shock Force</div><div class="card-val">{sim.get('peak_shock_force_n', 'N/A')} N</div></div>
  </div>
  <div class="charts">{torque_svg}{volt_svg}</div>

  <h2>4. Bill of Materials (BOM) & Procurement</h2>
  <table>
    <thead><tr><th>Component</th><th>Category</th><th>Qty</th><th>Unit Mass</th><th>Unit Price</th><th>Subtotal</th></tr></thead>
    <tbody>{bom_rows}</tbody>
  </table>
</div>
</body>
</html>
"""
    out_path.write_text(html_doc, encoding="utf-8")
    return {
        "report_id": report_id,
        "path": str(out_path),
        "html": html_doc,
    }
