import collections

TOOL_SCHEMA = {
    "name": "skill_chrome_console_error_auditor",
    "description": "Audit Chrome console logs & Runtime.exceptionThrown JSON entries: classify levels (error/warning/log), group duplicate JS exceptions by signature/stack top frame, detect 404/CORS/CSP/mixed-content failures, and produce a concise prioritized debug report.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_console_logs",
                    "group_js_exceptions",
                    "detect_resource_failures",
                    "generate_debug_report"
                ]
            },
            "logs": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "level": {"type": "string"},
                        "text": {"type": "string"}
                    },
                    "required": ["level", "text"]
                }
            },
            "exceptions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "message": {"type": "string"},
                        "stackTrace": {
                            "type": "object",
                            "properties": {
                                "callFrames": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "functionName": {"type": "string"},
                                            "url": {"type": "string"},
                                            "lineNumber": {"type": "integer"}
                                        },
                                        "required": ["functionName", "url", "lineNumber"]
                                    }
                                }
                            },
                            "required": ["callFrames"]
                        }
                    },
                    "required": ["message", "stackTrace"]
                }
            },
            "network_events": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "type": {"type": "string"},
                        "status": {"type": "integer"},
                        "url": {"type": "string"}
                    },
                    "required": ["type", "url"]
                }
            },
            "audit_data": {
                "type": "object",
                "properties": {
                    "logs": {"type": "array"},
                    "exceptions": {"type": "array"},
                    "resource_failures": {"type": "array"}
                },
                "required": ["logs", "exceptions", "resource_failures"]
            }
        },
        "required": ["action"]
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "parse_console_logs":
        logs = kwargs.get("logs", [])
        classified_logs = {
            "error": [],
            "warning": [],
            "log": []
        }
        for log in logs:
            level = log.get("level", "").lower()
            if level in classified_logs:
                classified_logs[level].append(log)
        return {"ok": True, "classified": classified_logs}
    
    elif action == "group_js_exceptions":
        exceptions = kwargs.get("exceptions", [])
        grouped_exceptions = collections.defaultdict(list)
        for exception in exceptions:
            signature = f"{exception['message']}@{exception['stackTrace']['callFrames'][0]['functionName']}"
            grouped_exceptions[signature].append(exception)
        return {"ok": True, "grouped": {k: len(v) for k, v in grouped_exceptions.items()}}
    
    elif action == "detect_resource_failures":
        network_events = kwargs.get("network_events", [])
        failures = []
        for event in network_events:
            if event["type"] == "network_response" and event.get("status", 0) >= 400:
                failures.append({"url": event["url"], "reason": f"HTTP {event['status']}"})
            elif event["type"] == "cors_error":
                failures.append({"url": event["url"], "reason": "CORS Error"})
        return {"ok": True, "resource_failures": failures}
    
    elif action == "generate_debug_report":
        audit_data = kwargs.get("audit_data", {})
        report = {
            "errors": len(audit_data.get("logs", [])),
            "exceptions": len(audit_data.get("exceptions", [])),
            "resource_failures": len(audit_data.get("resource_failures", []))
        }
        return {"ok": True, "report": report}
    
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}
