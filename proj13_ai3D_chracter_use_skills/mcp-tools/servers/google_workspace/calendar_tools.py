from datetime import datetime, timedelta
from typing import Any
from googleapiclient.discovery import build
from auth import get_creds


def _local_now() -> datetime:
    return datetime.now().astimezone()


def register_calendar_tools(mcp):
    @mcp.tool()
    def list_calendar_events(
        time_min: str = "",
        time_max: str = "",
        max_results: int = 15,
        calendar_id: str = "primary",
    ) -> list[dict]:
        """Xem danh sach su kien trong Google Calendar (mac dinh tu hien tai tro di). time_min/time_max dung dinh dang ISO 8601."""
        service = build("calendar", "v3", credentials=get_creds())
        params: dict[str, Any] = {
            "calendarId": calendar_id,
            "timeMin": time_min.strip() or _local_now().isoformat(),
            "maxResults": max_results,
            "singleEvents": True,
            "orderBy": "startTime",
        }
        if time_max.strip():
            params["timeMax"] = time_max.strip()
        res = service.events().list(**params).execute()
        events = []
        for e in res.get("items", []):
            start = e.get("start", {}).get("dateTime") or e.get("start", {}).get("date", "")
            end = e.get("end", {}).get("dateTime") or e.get("end", {}).get("date", "")
            events.append({
                "id": e.get("id", ""),
                "summary": e.get("summary", "(Khong co tieu de)"),
                "start": start,
                "end": end,
                "location": e.get("location", ""),
                "description": e.get("description", ""),
                "html_link": e.get("htmlLink", ""),
            })
        return events

    @mcp.tool()
    def get_today_schedule(calendar_id: str = "primary") -> list[dict]:
        """Xem nhanh toan bo lich hen trong ngay hom nay theo mui gio may tinh."""
        now = _local_now()
        start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
        end_of_day = start_of_day + timedelta(days=1)
        return list_calendar_events(
            time_min=start_of_day.isoformat(),
            time_max=end_of_day.isoformat(),
            max_results=50,
            calendar_id=calendar_id,
        )

    @mcp.tool()
    def create_calendar_event(
        summary: str,
        start_time: str,
        end_time: str,
        description: str = "",
        location: str = "",
        attendees: list[str] | None = None,
        calendar_id: str = "primary",
    ) -> dict:
        """Tao su kien/lich hen moi tren Google Calendar. start_time va end_time dung ISO 8601 (VD: '2026-12-08T09:00:00+07:00')."""
        service = build("calendar", "v3", credentials=get_creds())
        body: dict[str, Any] = {
            "summary": summary,
            "start": {"dateTime": start_time},
            "end": {"dateTime": end_time},
        }
        if description:
            body["description"] = description
        if location:
            body["location"] = location
        if attendees:
            body["attendees"] = [{"email": email} for email in attendees]
        created = service.events().insert(calendarId=calendar_id, body=body).execute()
        return {
            "id": created.get("id", ""),
            "summary": created.get("summary", ""),
            "start": created.get("start", {}).get("dateTime", ""),
            "end": created.get("end", {}).get("dateTime", ""),
            "html_link": created.get("htmlLink", ""),
        }

    @mcp.tool()
    def update_calendar_event(
        event_id: str,
        summary: str = "",
        start_time: str = "",
        end_time: str = "",
        description: str = "",
        location: str = "",
        calendar_id: str = "primary",
    ) -> dict:
        """Cap nhat thong tin (tieu de, gio bat dau/ket thuc, mo ta, dia diem) cua mot su kien theo event_id."""
        service = build("calendar", "v3", credentials=get_creds())
        event = service.events().get(calendarId=calendar_id, eventId=event_id).execute()
        if summary:
            event["summary"] = summary
        if start_time:
            event["start"] = {"dateTime": start_time}
        if end_time:
            event["end"] = {"dateTime": end_time}
        if description:
            event["description"] = description
        if location:
            event["location"] = location
        updated = service.events().update(calendarId=calendar_id, eventId=event_id, body=event).execute()
        return {
            "id": updated.get("id", ""),
            "summary": updated.get("summary", ""),
            "start": updated.get("start", {}).get("dateTime", ""),
            "end": updated.get("end", {}).get("dateTime", ""),
            "html_link": updated.get("htmlLink", ""),
        }

    @mcp.tool()
    def delete_calendar_event(event_id: str, calendar_id: str = "primary") -> str:
        """Xoa mot su kien/lich hen trong Google Calendar theo event_id."""
        service = build("calendar", "v3", credentials=get_creds())
        service.events().delete(calendarId=calendar_id, eventId=event_id).execute()
        return f"Da xoa su kien {event_id} khoi Google Calendar."

    @mcp.tool()
    def check_calendar_freebusy(time_min: str, time_max: str, calendar_id: str = "primary") -> dict:
        """Kiem tra cac khung gio da ban trong khoang time_min -> time_max (ISO 8601) de tim khung gio trong."""
        service = build("calendar", "v3", credentials=get_creds())
        body = {
            "timeMin": time_min,
            "timeMax": time_max,
            "items": [{"id": calendar_id}],
        }
        res = service.freebusy().query(body=body).execute()
        busy_slots = res.get("calendars", {}).get(calendar_id, {}).get("busy", [])
        return {
            "calendar_id": calendar_id,
            "time_min": time_min,
            "time_max": time_max,
            "busy_slots": busy_slots,
        }
