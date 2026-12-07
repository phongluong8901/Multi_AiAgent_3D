import os
from typing import Any
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import column_index_from_string, get_column_letter


def _parse_val(val: str) -> Any:
    s = val.strip()
    if s.startswith("="):
        return s
    try:
        if "." in s:
            return float(s)
        return int(s)
    except ValueError:
        return val


def _get_sheet(wb, sheet_name: str = ""):
    if sheet_name and sheet_name in wb.sheetnames:
        return wb[sheet_name]
    if sheet_name:
        raise ValueError(f"Khong tim thay sheet '{sheet_name}'. Cac sheet hien co: {wb.sheetnames}")
    return wb.active


def register_excel_tools(mcp):
    @mcp.tool()
    def excel_create_workbook(file_path: str, sheet_names: list[str] | None = None) -> dict:
        """Tao file Excel (.xlsx) moi kem danh sach ten cac sheet ban dau."""
        dst = os.path.abspath(os.path.expanduser(file_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        wb = Workbook()
        names = [n for n in (sheet_names or ["Sheet1"]) if n.strip()]
        wb.active.title = names[0][:31]
        for extra in names[1:]:
            wb.create_sheet(title=extra[:31])
        wb.save(dst)
        return {"file_path": dst, "sheets": wb.sheetnames}

    @mcp.tool()
    def excel_get_workbook_info(file_path: str) -> dict:
        """Xem thong tin tong quan file Excel: danh sach sheet, so dong/cot, vung du lieu."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target, data_only=True)
        try:
            sheets = []
            for name in wb.sheetnames:
                ws = wb[name]
                sheets.append({
                    "name": name,
                    "max_row": ws.max_row,
                    "max_column": ws.max_column,
                    "dimensions": ws.dimensions,
                })
            return {"file_path": target, "sheet_count": len(sheets), "sheets": sheets}
        finally:
            wb.close()

    @mcp.tool()
    def excel_add_sheet(file_path: str, sheet_name: str) -> dict:
        """Them mot sheet moi vao file Excel hien co."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            wb.create_sheet(title=sheet_name[:31])
            wb.save(target)
            return {"file_path": target, "sheets": wb.sheetnames}
        finally:
            wb.close()

    @mcp.tool()
    def excel_rename_sheet(file_path: str, old_name: str, new_name: str) -> dict:
        """Doi ten mot sheet trong file Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, old_name)
            ws.title = new_name[:31]
            wb.save(target)
            return {"file_path": target, "sheets": wb.sheetnames}
        finally:
            wb.close()

    @mcp.tool()
    def excel_delete_sheet(file_path: str, sheet_name: str) -> dict:
        """Xoa mot sheet khoi file Excel (phai con it nhat 1 sheet)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            if len(wb.sheetnames) <= 1:
                raise ValueError("Khong the xoa sheet duy nhat con lai trong workbook.")
            ws = _get_sheet(wb, sheet_name)
            wb.remove(ws)
            wb.save(target)
            return {"file_path": target, "sheets": wb.sheetnames}
        finally:
            wb.close()

    @mcp.tool()
    def excel_copy_sheet(file_path: str, source_sheet: str, new_name: str) -> dict:
        """Nhan ban (copy) mot sheet sang sheet moi trong cung file Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            src = _get_sheet(wb, source_sheet)
            copied = wb.copy_worksheet(src)
            copied.title = new_name[:31]
            wb.save(target)
            return {"file_path": target, "sheets": wb.sheetnames}
        finally:
            wb.close()

    @mcp.tool()
    def excel_read_range(file_path: str, sheet_name: str = "", cell_range: str = "A1:J30") -> list[list[Any]]:
        """Doc du lieu trong mot vung o chi dinh (VD: 'A1:F20') cua file Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target, data_only=True)
        try:
            ws = _get_sheet(wb, sheet_name)
            cells = ws[cell_range]
            if not isinstance(cells, tuple):
                return [[cells.value]]
            if cells and not isinstance(cells[0], tuple):
                return [[c.value for c in cells]]
            return [[c.value for c in row] for row in cells]
        finally:
            wb.close()

    @mcp.tool()
    def excel_read_sheet_as_records(file_path: str, sheet_name: str = "", max_rows: int = 100) -> list[dict]:
        """Doc sheet Excel thanh danh sach object [{cot: gia_tri}] dung dong 1 lam tieu de."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target, data_only=True, read_only=True)
        try:
            ws = _get_sheet(wb, sheet_name)
            it = ws.iter_rows(values_only=True)
            headers = [str(h) if h is not None else f"col_{i+1}" for i, h in enumerate(next(it, ()))]
            records = []
            for idx, row in enumerate(it):
                if idx >= max_rows:
                    break
                if any(v is not None for v in row):
                    records.append({headers[i]: (row[i] if i < len(row) else None) for i in range(len(headers))})
            return records
        finally:
            wb.close()

    @mcp.tool()
    def excel_write_cell(file_path: str, cell: str, value: str, sheet_name: str = "") -> str:
        """Ghi gia tri hoac cong thuc vao mot o cu the (VD: cell='B2')."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws[cell] = _parse_val(value)
            wb.save(target)
            return f"Da ghi gia tri vao {ws.title}!{cell}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_write_range(file_path: str, start_cell: str, rows: list[list[str]], sheet_name: str = "") -> str:
        """Ghi mang du lieu 2 chieu vao Excel bat dau tu o start_cell (VD: 'A1')."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            anchor = ws[start_cell]
            r0, c0 = anchor.row, anchor.column
            for ri, row in enumerate(rows):
                for ci, val in enumerate(row):
                    ws.cell(row=r0 + ri, column=c0 + ci, value=_parse_val(str(val)))
            wb.save(target)
            return f"Da ghi {len(rows)} dong bat dau tu {ws.title}!{start_cell}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_append_rows(file_path: str, rows: list[list[str]], sheet_name: str = "") -> str:
        """Them mot hoac nhieu dong moi vao cuoi sheet Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            for row in rows:
                ws.append([_parse_val(str(v)) for v in row])
            wb.save(target)
            return f"Da them {len(rows)} dong vao cuoi sheet '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_insert_rows(file_path: str, row_index: int, amount: int = 1, sheet_name: str = "") -> str:
        """Chen N dong trong tai vi tri row_index (1-based) trong sheet Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.insert_rows(idx=row_index, amount=max(1, amount))
            wb.save(target)
            return f"Da chen {amount} dong tai dong {row_index} cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_delete_rows(file_path: str, row_index: int, amount: int = 1, sheet_name: str = "") -> str:
        """Xoa N dong bat dau tu row_index (1-based) trong sheet Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.delete_rows(idx=row_index, amount=max(1, amount))
            wb.save(target)
            return f"Da xoa {amount} dong tu dong {row_index} cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_insert_cols(file_path: str, col_index: int, amount: int = 1, sheet_name: str = "") -> str:
        """Chen N cot trong tai vi tri col_index (1-based) trong sheet Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.insert_cols(idx=col_index, amount=max(1, amount))
            wb.save(target)
            return f"Da chen {amount} cot tai cot {col_index} cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_delete_cols(file_path: str, col_index: int, amount: int = 1, sheet_name: str = "") -> str:
        """Xoa N cot bat dau tu col_index (1-based) trong sheet Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.delete_cols(idx=col_index, amount=max(1, amount))
            wb.save(target)
            return f"Da xoa {amount} cot tu cot {col_index} cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_find_and_replace(file_path: str, find_text: str, replace_text: str, sheet_name: str = "") -> str:
        """Tim va thay the chuoi trong 1 sheet hoac toan bo workbook (neu de trong sheet_name)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            sheets = [_get_sheet(wb, sheet_name)] if sheet_name else [wb[n] for n in wb.sheetnames]
            replaced = 0
            for ws in sheets:
                for row in ws.iter_rows():
                    for cell in row:
                        if isinstance(cell.value, str) and find_text in cell.value:
                            cell.value = cell.value.replace(find_text, replace_text)
                            replaced += 1
            wb.save(target)
            return f"Da thay the {replaced} o trong {target}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_search_cells(
        file_path: str,
        keyword: str,
        sheet_name: str = "",
        max_matches: int = 50,
    ) -> list[dict]:
        """Tim tat ca cac o chua tu khoa kem toa do (Sheet!B4) va gia tri."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target, data_only=True, read_only=True)
        try:
            sheets = [_get_sheet(wb, sheet_name)] if sheet_name else [wb[n] for n in wb.sheetnames]
            kw = keyword.lower()
            matches = []
            for ws in sheets:
                for r_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
                    for c_idx, val in enumerate(row, start=1):
                        if val is not None and kw in str(val).lower():
                            coord = f"{get_column_letter(c_idx)}{r_idx}"
                            matches.append({"sheet": ws.title, "cell": coord, "value": val})
                            if len(matches) >= max_matches:
                                return matches
            return matches
        finally:
            wb.close()

    @mcp.tool()
    def excel_set_formula(file_path: str, cell: str, formula: str, sheet_name: str = "") -> str:
        """Gan cong thuc Excel vao mot o (VD: '=SUM(B2:B20)')."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            expr = formula.strip()
            if not expr.startswith("="):
                expr = "=" + expr
            ws[cell] = expr
            wb.save(target)
            return f"Da gan cong thuc {expr} tai {ws.title}!{cell}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_style_header_row(
        file_path: str,
        sheet_name: str = "",
        bg_hex: str = "1E3A8A",
        font_hex: str = "FFFFFF",
    ) -> str:
        """Dinh dang dong tieu de (dong 1): in dam, to mau nen, mau chu, can giua."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            fill = PatternFill(start_color=bg_hex.lstrip("#"), end_color=bg_hex.lstrip("#"), fill_type="solid")
            font = Font(bold=True, color=font_hex.lstrip("#"))
            align = Alignment(horizontal="center", vertical="center")
            for cell in ws[1]:
                cell.fill = fill
                cell.font = font
                cell.alignment = align
            wb.save(target)
            return f"Da dinh dang dong tieu de cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_auto_fit_columns(file_path: str, sheet_name: str = "") -> str:
        """Tu dong can chinh do rong tat ca cac cot khop voi noi dung trong sheet."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            for col in ws.columns:
                col_letter = get_column_letter(col[0].column)
                max_len = max((len(str(c.value)) for c in col if c.value is not None), default=8)
                ws.column_dimensions[col_letter].width = min(max_len + 4, 60)
            wb.save(target)
            return f"Da auto-fit do rong cot cho '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_freeze_panes(file_path: str, cell: str = "A2", sheet_name: str = "") -> str:
        """Co dinh dong/cot (Freeze Panes, mac dinh 'A2' de co dinh dong tieu de)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.freeze_panes = cell
            wb.save(target)
            return f"Da bat Freeze Panes tai {ws.title}!{cell}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_add_autofilter(file_path: str, sheet_name: str = "") -> str:
        """Bat bo loc AutoFilter cho toan bo vung du lieu cua sheet."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            ws.auto_filter.ref = ws.dimensions
            wb.save(target)
            return f"Da bat AutoFilter cho vung {ws.dimensions} cua '{ws.title}'."
        finally:
            wb.close()

    @mcp.tool()
    def excel_merge_or_unmerge_cells(
        file_path: str,
        cell_range: str,
        action: str = "merge",
        sheet_name: str = "",
    ) -> str:
        """Gop ('merge') hoac tach ('unmerge') mot vung o trong Excel."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            if action.strip().lower() == "unmerge":
                ws.unmerge_cells(cell_range)
                msg = f"Da tach vung o {ws.title}!{cell_range}."
            else:
                ws.merge_cells(cell_range)
                msg = f"Da gop vung o {ws.title}!{cell_range}."
            wb.save(target)
            return msg
        finally:
            wb.close()

    @mcp.tool()
    def excel_sort_sheet(
        file_path: str,
        sort_column: int = 1,
        descending: bool = False,
        has_header: bool = True,
        sheet_name: str = "",
    ) -> str:
        """Sap xep toan bo cac dong trong sheet theo so thu tu cot (1-based)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        wb = load_workbook(target)
        try:
            ws = _get_sheet(wb, sheet_name)
            all_rows = [list(r) for r in ws.iter_rows(values_only=True)]
            if not all_rows:
                return "Sheet dang rong."
            header = all_rows[0] if has_header else None
            body = all_rows[1:] if has_header else all_rows
            col_idx = max(0, sort_column - 1)

            def sort_key(r):
                v = r[col_idx] if col_idx < len(r) else None
                if v is None:
                    return (2, 0.0, "")
                try:
                    return (0, float(v), "")
                except (TypeError, ValueError):
                    return (1, 0.0, str(v).lower())

            body.sort(key=sort_key, reverse=descending)
            ws.delete_rows(1, ws.max_row)
            if header is not None:
                ws.append(header)
            for row in body:
                ws.append(row)
            wb.save(target)
            return f"Da sap xep {len(body)} dong cua '{ws.title}' theo cot {sort_column}."
        finally:
            wb.close()

    @mcp.tool()
    def excel_merge_workbooks(input_files: list[str], output_file: str) -> dict:
        """Gop nhieu file Excel (.xlsx) thanh 1 workbook duy nhat (moi sheet thanh 1 tab)."""
        if not input_files:
            raise ValueError("Danh sach input_files khong duoc de trong.")
        dst = os.path.abspath(os.path.expanduser(output_file))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        out_wb = Workbook()
        first_used = False
        for fpath in input_files:
            full = os.path.abspath(os.path.expanduser(fpath))
            base = os.path.splitext(os.path.basename(full))[0]
            in_wb = load_workbook(full, data_only=True)
            try:
                for sname in in_wb.sheetnames:
                    title = f"{base}_{sname}"[:31]
                    if not first_used:
                        ws_out = out_wb.active
                        ws_out.title = title
                        first_used = True
                    else:
                        ws_out = out_wb.create_sheet(title=title)
                    for row in in_wb[sname].iter_rows(values_only=True):
                        ws_out.append(list(row))
            finally:
                in_wb.close()
        out_wb.save(dst)
        return {"output_file": dst, "total_sheets": len(out_wb.sheetnames), "sheets": out_wb.sheetnames}
