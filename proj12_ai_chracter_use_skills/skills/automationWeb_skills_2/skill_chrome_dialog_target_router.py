import json

TOOL_SCHEMA = {
    "name": "skill_chrome_dialog_target_router",
    "description": "Route Chrome cross-origin iframes, popups, JS dialogs, and native OS dialogs.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_frame_and_targets",
                    "build_attach_target_cdp",
                    "build_js_dialog_handler_cdp",
                    "build_os_dialog_handoff",
                ],
            },
            "frame_tree": {"type": "object"},
            "targets": {"type": "array"},
            "filter_keyword": {"type": "string"},
            "target_id": {"type": "string"},
            "flatten": {"type": "boolean"},
            "accept": {"type": "boolean"},
            "prompt_text": {"type": "string"},
            "dialog_type": {"type": "string"},
            "file_path": {"type": "string"},
            "dry_run": {"type": "boolean"},
        },
        "required": ["action"],
    },
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "parse_frame_and_targets":
        return parse_frame_and_targets(**kwargs)
    elif action == "build_attach_target_cdp":
        return build_attach_target_cdp(**kwargs)
    elif action == "build_js_dialog_handler_cdp":
        return build_js_dialog_handler_cdp(**kwargs)
    elif action == "build_os_dialog_handoff":
        return build_os_dialog_handoff(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}

def parse_frame_and_targets(frame_tree=None, targets=None, filter_keyword=""):
    frame_tree = frame_tree or {}
    targets = targets or []
    matches = []

    def search_frames(node):
        if not node:
            return
        frame_obj = node.get('frame', node)
        url = frame_obj.get('url', '')
        if filter_keyword in url or filter_keyword in frame_obj.get('id', '') or filter_keyword in frame_obj.get('name', ''):
            matches.append(node)
        for child in node.get('childFrames', []):
            search_frames(child)

    search_frames(frame_tree)

    for target in targets:
        t_url = target.get('url', '')
        t_title = target.get('title', '')
        if filter_keyword in t_url or filter_keyword in t_title or filter_keyword in target.get('targetId', ''):
            matches.append(target)
    
    return {'ok': True, 'matches': matches}

def build_attach_target_cdp(target_id, flatten=True, **kwargs):
    command = {
        "method": "Target.attachToTarget",
        "params": {
            "targetId": target_id,
            "flatten": flatten,
        },
    }
    return {'ok': True, 'command': command}

def build_js_dialog_handler_cdp(accept, prompt_text=None, **kwargs):
    params = {"accept": accept}
    if prompt_text is not None:
        params["promptText"] = prompt_text
    command = {
        "method": "Page.handleJavaScriptDialog",
        "params": params,
    }
    return {'ok': True, 'command': command}

def build_os_dialog_handoff(dialog_type, file_path, dry_run=True, **kwargs):
    handoff_task = {
        "dialog_type": dialog_type,
        "file_path": file_path,
        "dry_run": dry_run,
    }
    return {'ok': True, 'handoff_task': handoff_task}
