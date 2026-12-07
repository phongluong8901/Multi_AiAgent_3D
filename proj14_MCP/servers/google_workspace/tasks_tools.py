from typing import Any
from googleapiclient.discovery import build
from auth import get_creds


def register_tasks_tools(mcp):
    @mcp.tool()
    def list_task_lists() -> list[dict]:
        """Liet ke tat ca danh sach cong viec (Task Lists) trong Google Tasks."""
        service = build("tasks", "v1", credentials=get_creds())
        res = service.tasklists().list(maxResults=50).execute()
        return [
            {
                "id": tl.get("id", ""),
                "title": tl.get("title", ""),
                "updated": tl.get("updated", ""),
            }
            for tl in res.get("items", [])
        ]

    @mcp.tool()
    def list_tasks(
        tasklist_id: str = "@default",
        show_completed: bool = False,
        max_results: int = 20,
    ) -> list[dict]:
        """Xem danh sach cac dau viec trong mot Google Task List (mac dinh la '@default')."""
        service = build("tasks", "v1", credentials=get_creds())
        res = (
            service.tasks()
            .list(
                tasklist=tasklist_id,
                showCompleted=show_completed,
                showHidden=show_completed,
                maxResults=max_results,
            )
            .execute()
        )
        return [
            {
                "id": t.get("id", ""),
                "title": t.get("title", ""),
                "notes": t.get("notes", ""),
                "status": t.get("status", ""),
                "due": t.get("due", ""),
                "updated": t.get("updated", ""),
            }
            for t in res.get("items", [])
        ]

    @mcp.tool()
    def create_task(
        title: str,
        notes: str = "",
        due: str = "",
        tasklist_id: str = "@default",
    ) -> dict:
        """Tao cong viec moi trong Google Tasks. Tham so due (tuy chon) dung RFC 3339 (VD: '2026-12-10T00:00:00Z')."""
        service = build("tasks", "v1", credentials=get_creds())
        body: dict[str, Any] = {"title": title}
        if notes:
            body["notes"] = notes
        if due:
            body["due"] = due
        created = service.tasks().insert(tasklist=tasklist_id, body=body).execute()
        return {
            "id": created.get("id", ""),
            "title": created.get("title", ""),
            "status": created.get("status", ""),
            "due": created.get("due", ""),
        }

    @mcp.tool()
    def complete_task(task_id: str, tasklist_id: str = "@default") -> dict:
        """Danh dau hoan thanh mot cong viec trong Google Tasks theo task_id."""
        service = build("tasks", "v1", credentials=get_creds())
        updated = (
            service.tasks()
            .patch(tasklist=tasklist_id, task=task_id, body={"status": "completed"})
            .execute()
        )
        return {
            "id": updated.get("id", ""),
            "title": updated.get("title", ""),
            "status": updated.get("status", ""),
        }

    @mcp.tool()
    def delete_task(task_id: str, tasklist_id: str = "@default") -> str:
        """Xoa mot cong viec khoi Google Tasks theo task_id."""
        service = build("tasks", "v1", credentials=get_creds())
        service.tasks().delete(tasklist=tasklist_id, task=task_id).execute()
        return f"Da xoa cong viec {task_id}."
