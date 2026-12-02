import json
import collections

TOOL_SCHEMA = {
    "name": "skill_win_event_log_auditor",
    "description": "đọc lọc nhật ký sự kiện Windows Event Viewer System Application crash lỗi driver service để AI chẩn đoán lỗi máy tính",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_event_query_cmd",
                    "parse_win_events_json",
                    "summarize_crash_patterns"
                ]
            },
            "log_name": {
                "type": "string"
            },
            "level": {
                "type": "string"
            },
            "max_events": {
                "type": "integer"
            },
            "raw_json": {
                "type": "string"
            },
            "events": {
                "type": "array"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    action_map = {
        "build_event_query_cmd": build_event_query_cmd,
        "parse_win_events_json": parse_win_events_json,
        "summarize_crash_patterns": summarize_crash_patterns
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}

def build_event_query_cmd(log_name: str = "Application", level: str = "Error", max_events: int = 30) -> dict:
    level_map = {
        "Critical": 1,
        "Error": 2,
        "Warning": 3,
        "Information": 4,
        "Verbose": 5
    }
    level_value = level_map.get(level)
    if level_value is None or max_events <= 0:
        return {"ok": False, "error": "Invalid level or max_events"}
    cmd_template = 'Get-WinEvent -LogName "{log_name}" -FilterXPath "*[System/Level={level}]" -MaxEvents {max_events}'
    cmd = cmd_template.replace("{log_name}", log_name).replace("{level}", str(level_value)).replace("{max_events}", str(max_events))
    return {"ok": True, "command": cmd}

def parse_win_events_json(raw_json: str) -> dict:
    try:
        data = json.loads(raw_json)
        if isinstance(data, dict):
            data = [data]
        events = []
        for event in data:
            parsed_event = {
                "id": event.get("Id"),
                "source": event.get("ProviderName"),
                "level": event.get("LevelDisplayName"),
                "message": event.get("Message")
            }
            events.append(parsed_event)
        return {"ok": True, "events": events}
    except json.JSONDecodeError:
        return {"ok": False, "error": "Malformed JSON"}

def summarize_crash_patterns(events: list) -> dict:
    if not isinstance(events, list):
        return {"ok": False, "error": "Invalid events format"}
    summary = collections.defaultdict(int)
    for event in events:
        key = (event.get("id"), event.get("source"))
        summary[key] += 1
    patterns = [{"id": k[0], "source": k[1], "count": v} for k, v in summary.items()]
    return {"ok": True, "summary": {"total_events": len(events), "patterns": patterns}}
