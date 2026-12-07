from typing import Any
from googleapiclient.discovery import build
from auth import get_creds


def register_sheets_tools(mcp):
    @mcp.tool()
    def get_spreadsheet_info(spreadsheet_id: str) -> dict:
        """Lay tieu de va danh sach cac tab/sheet (ten, sheet_id, so dong, so cot) cua mot Google Sheet."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .get(
                spreadsheetId=spreadsheet_id,
                fields="spreadsheetId,spreadsheetUrl,properties.title,sheets.properties",
            )
            .execute()
        )
        sheets = []
        for s in res.get("sheets", []):
            props = s.get("properties", {})
            grid = props.get("gridProperties", {})
            sheets.append({
                "sheet_id": props.get("sheetId"),
                "title": props.get("title", ""),
                "row_count": grid.get("rowCount", 0),
                "column_count": grid.get("columnCount", 0),
            })
        return {
            "spreadsheet_id": res.get("spreadsheetId", ""),
            "title": res.get("properties", {}).get("title", ""),
            "url": res.get("spreadsheetUrl", ""),
            "sheets": sheets,
        }

    @mcp.tool()
    def create_spreadsheet(title: str, sheet_names: list[str] | None = None) -> dict:
        """Tao mot file Google Sheet moi (co the chi dinh danh sach ten tab ban dau)."""
        service = build("sheets", "v4", credentials=get_creds())
        body: dict[str, Any] = {"properties": {"title": title}}
        if sheet_names:
            body["sheets"] = [{"properties": {"title": name}} for name in sheet_names]
        res = service.spreadsheets().create(body=body, fields="spreadsheetId,spreadsheetUrl,properties.title").execute()
        return {
            "spreadsheet_id": res.get("spreadsheetId", ""),
            "title": res.get("properties", {}).get("title", ""),
            "url": res.get("spreadsheetUrl", ""),
        }

    @mcp.tool()
    def read_sheet(spreadsheet_id: str, range_name: str = "Sheet1!A1:E20") -> list[list[Any]]:
        """Doc du lieu tu Google Sheet theo ID va vung o (VD: 'Sheet1!A1:E20')."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=spreadsheet_id, range=range_name)
            .execute()
        )
        return res.get("values", [])

    @mcp.tool()
    def update_sheet_values(spreadsheet_id: str, range_name: str, values: list[list[str]]) -> str:
        """Ghi de du lieu (nhieu o hoac nhieu dong) vao mot vung chi dinh trong Google Sheet."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .update(
                spreadsheetId=spreadsheet_id,
                range=range_name,
                valueInputOption="USER_ENTERED",
                body={"values": values},
            )
            .execute()
        )
        return (
            f"Da cap nhat {res.get('updatedCells', 0)} o "
            f"tai vung {res.get('updatedRange', range_name)}."
        )

    @mcp.tool()
    def append_sheet_row(spreadsheet_id: str, range_name: str, values: list[str]) -> str:
        """Them mot dong moi vao cuoi bang trong Google Sheet."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .append(
                spreadsheetId=spreadsheet_id,
                range=range_name,
                valueInputOption="USER_ENTERED",
                body={"values": [values]},
            )
            .execute()
        )
        return f"Da them vao vung: {res.get('updates', {}).get('updatedRange', '')}"

    @mcp.tool()
    def append_sheet_rows(spreadsheet_id: str, range_name: str, rows: list[list[str]]) -> str:
        """Them nhieu dong moi cung luc vao cuoi bang trong Google Sheet."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .append(
                spreadsheetId=spreadsheet_id,
                range=range_name,
                valueInputOption="USER_ENTERED",
                body={"values": rows},
            )
            .execute()
        )
        updates = res.get("updates", {})
        return f"Da them {updates.get('updatedRows', len(rows))} dong vao vung: {updates.get('updatedRange', '')}"

    @mcp.tool()
    def clear_sheet_range(spreadsheet_id: str, range_name: str) -> str:
        """Xoa noi dung du lieu trong mot vung o cua Google Sheet (giu nguyen dinh dang)."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .clear(spreadsheetId=spreadsheet_id, range=range_name, body={})
            .execute()
        )
        return f"Da xoa du lieu tai vung: {res.get('clearedRange', range_name)}"

    @mcp.tool()
    def add_sheet_tab(spreadsheet_id: str, title: str) -> dict:
        """Them mot tab/sheet moi vao file Google Sheet hien co."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .batchUpdate(
                spreadsheetId=spreadsheet_id,
                body={"requests": [{"addSheet": {"properties": {"title": title}}}]},
            )
            .execute()
        )
        props = res["replies"][0]["addSheet"]["properties"]
        return {"sheet_id": props.get("sheetId"), "title": props.get("title", "")}

    @mcp.tool()
    def delete_sheet_tab(spreadsheet_id: str, sheet_id: int) -> str:
        """Xoa mot tab/sheet khoi Google Sheet theo sheet_id (lay sheet_id bang get_spreadsheet_info)."""
        service = build("sheets", "v4", credentials=get_creds())
        service.spreadsheets().batchUpdate(
            spreadsheetId=spreadsheet_id,
            body={"requests": [{"deleteSheet": {"sheetId": sheet_id}}]},
        ).execute()
        return f"Da xoa tab co sheet_id={sheet_id}."

    @mcp.tool()
    def find_in_sheet(spreadsheet_id: str, sheet_name: str, keyword: str, max_matches: int = 20) -> list[dict]:
        """Tim kiem tu khoa trong toan bo du lieu cua mot tab, tra ve vi tri dong/cot va gia tri khop."""
        service = build("sheets", "v4", credentials=get_creds())
        res = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=spreadsheet_id, range=sheet_name)
            .execute()
        )
        kw = keyword.lower()
        matches = []
        for row_idx, row in enumerate(res.get("values", []), start=1):
            for col_idx, cell in enumerate(row, start=1):
                if kw in str(cell).lower():
                    matches.append({
                        "row": row_idx,
                        "column": col_idx,
                        "value": cell,
                        "row_values": row,
                    })
                    if len(matches) >= max_matches:
                        return matches
        return matches
