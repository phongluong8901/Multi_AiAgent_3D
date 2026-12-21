"""Real Procurement BOM Exporter (Excel .xlsx via openpyxl & UTF-8-SIG .csv).

Consolidates hardware components, custom CAD parts, and ISO fasteners into a
multi-sheet styled Excel workbook (or Excel-safe Vietnamese CSV) ready for team
purchasing and Git/PLM archiving.
"""

from __future__ import annotations

import base64
import csv
import datetime
import re
from pathlib import Path
from typing import Any


def _safe_filename(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", (raw or "robocad_bom").strip()).strip("_")
    return cleaned[:64] if cleaned else "robocad_bom"


def _aggregate_bom(
    parts: list[dict[str, Any]],
    assembly_items: list[dict[str, Any]],
    fasteners: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    hw_agg: dict[str, dict[str, Any]] = {}
    for it in assembly_items or []:
        if it.get("source") == "custom_part":
            continue
        key = str(it.get("ref_id") or it.get("name") or "item")
        mass_g = float(it.get("mass_g", 0.0) or 0.0)
        price = float(it.get("unit_price_usd", 0.0) or 0.0)
        entry = hw_agg.setdefault(
            key,
            {
                "part_id": key,
                "name": str(it.get("name") or key),
                "category": str(it.get("category") or "hardware"),
                "qty": 0,
                "unit_mass_g": mass_g,
                "unit_price_usd": price,
                "notes": "",
            },
        )
        entry["qty"] += 1

    hw_rows: list[dict[str, Any]] = []
    for e in sorted(hw_agg.values(), key=lambda r: (r["category"], r["name"])):
        hw_rows.append(
            {
                **e,
                "total_mass_g": round(e["qty"] * e["unit_mass_g"], 2),
                "subtotal_usd": round(e["qty"] * e["unit_price_usd"], 2),
            }
        )

    cad_rows: list[dict[str, Any]] = []
    for p in parts or []:
        phys = (p.get("cadResponse") or {}).get("physics") or p.get("stlPhysics") or {}
        dims = phys.get("dimensions_mm") or [0.0, 0.0, 0.0]
        mass_g = round(float(phys.get("mass_kg", 0.0) or 0.0) * 1000.0, 2)
        cad_rows.append(
            {
                "part_id": str(p.get("id") or "part"),
                "name": str(p.get("name") or "Chi tiết CAD"),
                "category": "custom_cad",
                "material": str(p.get("materialId") or "PLA_Standard"),
                "process": str(p.get("process") or "3d_print_fdm"),
                "dims_str": f"{float(dims[0]):.1f} x {float(dims[1]):.1f} x {float(dims[2]):.1f} mm",
                "qty": 1,
                "unit_mass_g": mass_g,
                "total_mass_g": mass_g,
                "unit_price_usd": 0.0,
                "subtotal_usd": 0.0,
            }
        )

    fast_rows: list[dict[str, Any]] = []
    for f in fasteners or []:
        qty = int(f.get("qty", 1) or 1)
        um = float(f.get("unit_mass_g", 0.0) or 0.0)
        up = float(f.get("unit_price_usd", 0.0) or 0.0)
        fast_rows.append(
            {
                "part_id": str(f.get("standard") or f.get("id") or "fastener"),
                "name": str(f.get("name") or f.get("standard") or "ISO Fastener"),
                "category": "fastener",
                "qty": qty,
                "unit_mass_g": round(um, 2),
                "total_mass_g": round(qty * um, 2),
                "unit_price_usd": round(up, 3),
                "subtotal_usd": round(qty * up, 2),
            }
        )

    return hw_rows, cad_rows, fast_rows


def export_bom_file(
    out_dir: Path,
    filename: str,
    fmt: str,
    parts: list[dict[str, Any]],
    assembly_items: list[dict[str, Any]],
    fasteners: list[dict[str, Any]] | None = None,
    title: str = "RoboCAD Studio — Bill of Materials (BOM)",
) -> dict[str, Any]:
    """Export aggregated BOM to styled multi-sheet Excel (.xlsx) or UTF-8-SIG CSV (.csv)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    safe_name = _safe_filename(filename)
    ext = fmt.lower().strip().lstrip(".")
    if ext not in ("xlsx", "csv"):
        raise ValueError("Định dạng xuất BOM hỗ trợ: 'xlsx' hoặc 'csv'.")

    hw_rows, cad_rows, fast_rows = _aggregate_bom(parts, assembly_items, fasteners)
    all_rows = hw_rows + cad_rows + fast_rows
    total_mass_g = round(sum(r["total_mass_g"] for r in all_rows), 2)
    total_cost_usd = round(sum(r["subtotal_usd"] for r in all_rows), 2)
    total_qty = sum(int(r["qty"]) for r in all_rows)
    ts = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    out_path = out_dir / f"{safe_name}.{ext}"

    if ext == "csv":
        with out_path.open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f)
            writer.writerow(["STT", "Ma linh kien", "Ten chi tiet / Linh kien", "Nhom", "So luong", "KL don vi (g)", "Tong KL (g)", "Don gia (USD)", "Thanh tien (USD)", "Ghi chu"])
            for idx, r in enumerate(all_rows, 1):
                note = f"{r.get('material', '')} | {r.get('dims_str', '')}".strip(" |") if r["category"] == "custom_cad" else ""
                writer.writerow([
                    idx,
                    r["part_id"],
                    r["name"],
                    r["category"],
                    r["qty"],
                    r["unit_mass_g"],
                    r["total_mass_g"],
                    r["unit_price_usd"],
                    r["subtotal_usd"],
                    note,
                ])
            writer.writerow(["", "", "TONG CONG", "", total_qty, "", total_mass_g, "", total_cost_usd, ts])
        return {
            "status": "exported",
            "format": "csv",
            "filename": out_path.name,
            "path": str(out_path),
            "size_bytes": out_path.stat().st_size,
            "item_count": len(all_rows),
            "total_mass_g": total_mass_g,
            "total_cost_usd": total_cost_usd,
            "content_base64": base64.b64encode(out_path.read_bytes()).decode("ascii"),
        }

    # Styled multi-sheet Excel workbook via openpyxl
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    sub_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    total_fill = PatternFill(start_color="E0F2FE", end_color="E0F2FE", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)
    title_font = Font(color="FFFFFF", bold=True, size=13)
    bold_font = Font(bold=True, size=11)

    def _autofit(ws: Any) -> None:
        for col_idx in range(1, ws.max_column + 1):
            letter = get_column_letter(col_idx)
            max_len = 10
            for cell in ws[letter]:
                val = str(cell.value or "")
                max_len = max(max_len, min(48, len(val) + 3))
            ws.column_dimensions[letter].width = max_len

    # Sheet 1: Tong_hop_BOM
    ws_sum = wb.active
    ws_sum.title = "Tong_hop_BOM"
    ws_sum.merge_cells("A1:I1")
    ws_sum["A1"] = title
    ws_sum["A1"].font = title_font
    ws_sum["A1"].fill = header_fill
    ws_sum["A1"].alignment = Alignment(horizontal="left", vertical="center")
    ws_sum.row_dimensions[1].height = 26

    ws_sum["A2"] = f"Thoi gian xuat: {ts}"
    ws_sum["D2"] = f"Tong so muc: {len(all_rows)}"
    ws_sum["F2"] = f"Tong so luong: {total_qty}"

    headers = ["STT", "Ma", "Ten hang muc", "Nhom", "SL", "KL dv (g)", "Tong KL (g)", "Don gia ($)", "Thanh tien ($)"]
    for ci, h in enumerate(headers, 1):
        c = ws_sum.cell(row=4, column=ci, value=h)
        c.fill = sub_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="center")

    for ri, r in enumerate(all_rows, 5):
        ws_sum.cell(row=ri, column=1, value=ri - 4)
        ws_sum.cell(row=ri, column=2, value=r["part_id"])
        ws_sum.cell(row=ri, column=3, value=r["name"])
        ws_sum.cell(row=ri, column=4, value=r["category"])
        ws_sum.cell(row=ri, column=5, value=r["qty"])
        ws_sum.cell(row=ri, column=6, value=r["unit_mass_g"])
        ws_sum.cell(row=ri, column=7, value=r["total_mass_g"])
        ws_sum.cell(row=ri, column=8, value=r["unit_price_usd"])
        ws_sum.cell(row=ri, column=9, value=r["subtotal_usd"])

    tr = 5 + len(all_rows)
    ws_sum.cell(row=tr, column=3, value="TONG CONG").font = bold_font
    ws_sum.cell(row=tr, column=5, value=total_qty).font = bold_font
    ws_sum.cell(row=tr, column=7, value=total_mass_g).font = bold_font
    ws_sum.cell(row=tr, column=9, value=total_cost_usd).font = bold_font
    for ci in range(1, 10):
        ws_sum.cell(row=tr, column=ci).fill = total_fill
    _autofit(ws_sum)

    # Sheet 2: Linh_kien_Hardware
    ws_hw = wb.create_sheet(title="Linh_kien_Hardware")
    hw_headers = ["Ma linh kien", "Ten linh kien", "Nhom", "So luong", "KL don vi (g)", "Tong KL (g)", "Don gia (USD)", "Thanh tien (USD)"]
    for ci, h in enumerate(hw_headers, 1):
        c = ws_hw.cell(row=1, column=ci, value=h)
        c.fill = sub_fill
        c.font = header_font
    for ri, r in enumerate(hw_rows + fast_rows, 2):
        ws_hw.cell(row=ri, column=1, value=r["part_id"])
        ws_hw.cell(row=ri, column=2, value=r["name"])
        ws_hw.cell(row=ri, column=3, value=r["category"])
        ws_hw.cell(row=ri, column=4, value=r["qty"])
        ws_hw.cell(row=ri, column=5, value=r["unit_mass_g"])
        ws_hw.cell(row=ri, column=6, value=r["total_mass_g"])
        ws_hw.cell(row=ri, column=7, value=r["unit_price_usd"])
        ws_hw.cell(row=ri, column=8, value=r["subtotal_usd"])
    _autofit(ws_hw)

    # Sheet 3: Chi_tiet_CAD
    ws_cad = wb.create_sheet(title="Chi_tiet_CAD")
    cad_headers = ["Ma chi tiet", "Ten chi tiet", "Vat lieu", "Cong nghe che tao", "Kich thuoc (mm)", "So luong", "Khoi luong (g)"]
    for ci, h in enumerate(cad_headers, 1):
        c = ws_cad.cell(row=1, column=ci, value=h)
        c.fill = sub_fill
        c.font = header_font
    for ri, r in enumerate(cad_rows, 2):
        ws_cad.cell(row=ri, column=1, value=r["part_id"])
        ws_cad.cell(row=ri, column=2, value=r["name"])
        ws_cad.cell(row=ri, column=3, value=r["material"])
        ws_cad.cell(row=ri, column=4, value=r["process"])
        ws_cad.cell(row=ri, column=5, value=r["dims_str"])
        ws_cad.cell(row=ri, column=6, value=r["qty"])
        ws_cad.cell(row=ri, column=7, value=r["total_mass_g"])
    _autofit(ws_cad)

    wb.save(str(out_path))
    return {
        "status": "exported",
        "format": "xlsx",
        "filename": out_path.name,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
        "item_count": len(all_rows),
        "total_mass_g": total_mass_g,
        "total_cost_usd": total_cost_usd,
        "content_base64": base64.b64encode(out_path.read_bytes()).decode("ascii"),
    }
