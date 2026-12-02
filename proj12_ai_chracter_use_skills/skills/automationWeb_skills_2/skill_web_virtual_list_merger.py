import hashlib
from typing import List, Dict, Any

TOOL_SCHEMA = {
    "name": "skill_web_virtual_list_merger",
    "description": "Reconstruct full datasets from virtualized React lists/tables by merging ordered batches of item dicts while preserving visual order and removing overlap duplicates.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "merge_viewport_batches",
                    "deduplicate_items",
                    "detect_scroll_end",
                    "compute_coverage_stats"
                ]
            },
            "batches": {
                "type": "array",
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object"
                    }
                }
            },
            "items": {
                "type": "array",
                "items": {
                    "type": "object"
                }
            },
            "key_field": {
                "type": "string"
            },
            "strategy": {
                "type": "string",
                "enum": ["keep_first", "keep_last"]
            },
            "scroll_history": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "batch_items": {
                            "type": "array",
                            "items": {
                                "type": "object"
                            }
                        },
                        "scroll_top": {
                            "type": "integer"
                        }
                    }
                }
            }
        },
        "required": ["action"]
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "merge_viewport_batches":
        return merge_viewport_batches(kwargs.get("batches", []), kwargs.get("key_field", ""))
    elif action == "deduplicate_items":
        return deduplicate_items(kwargs.get("items", []), kwargs.get("key_field", ""), kwargs.get("strategy", "keep_first"))
    elif action == "detect_scroll_end":
        return detect_scroll_end(kwargs.get("scroll_history", []))
    elif action == "compute_coverage_stats":
        return compute_coverage_stats(kwargs.get("batches", []), kwargs.get("key_field", ""))
    else:
        return {'ok': False, 'error': 'Unknown action'}

def merge_viewport_batches(batches: List[List[Dict[str, Any]]], key_field: str) -> dict:
    seen = set()
    merged_items = []
    for batch in batches:
        for item in batch:
            key = item.get(key_field)
            if key not in seen:
                seen.add(key)
                merged_items.append(item)
    return {'ok': True, 'items': merged_items}

def deduplicate_items(items: List[Dict[str, Any]], key_field: str, strategy: str) -> dict:
    if strategy not in ["keep_first", "keep_last"]:
        return {'ok': False, 'error': 'Invalid strategy'}
    
    unique_items = {}
    for item in items:
        key = item.get(key_field)
        if key not in unique_items:
            unique_items[key] = item
        elif strategy == "keep_last":
            unique_items[key] = item
    
    return {'ok': True, 'items': list(unique_items.values())}

def detect_scroll_end(scroll_history: List[Dict[str, Any]]) -> dict:
    if len(scroll_history) < 2:
        return {'ok': True, 'scroll_ended': False}
    
    last_batch = scroll_history[-1]
    second_last_batch = scroll_history[-2]
    
    last_items = last_batch.get("batch_items", [])
    second_last_items = second_last_batch.get("batch_items", [])
    
    last_scroll_top = last_batch.get("scroll_top", 0)
    second_last_scroll_top = second_last_batch.get("scroll_top", 0)
    
    last_keys = {item.get("id") for item in last_items}
    second_last_keys = {item.get("id") for item in second_last_items}
    
    if last_scroll_top == second_last_scroll_top and last_keys == second_last_keys:
        return {'ok': True, 'scroll_ended': True}
    
    return {'ok': True, 'scroll_ended': False}

def compute_coverage_stats(batches: List[List[Dict[str, Any]]], key_field: str) -> dict:
    seen = set()
    total_unique = 0
    duplicates_removed = 0
    batch_count = len(batches)
    growth_per_batch = []
    
    for batch in batches:
        unique_in_batch = set()
        for item in batch:
            key = item.get(key_field)
            if key not in seen:
                seen.add(key)
                unique_in_batch.add(key)
        
        total_unique = len(seen)
        duplicates_removed = sum(1 for item in batch if item.get(key_field) not in unique_in_batch)
        growth_per_batch.append(len(unique_in_batch))
    
    return {
        'ok': True,
        'total_unique': total_unique,
        'duplicates_removed': duplicates_removed,
        'batch_count': batch_count,
        'growth_per_batch': growth_per_batch
    }
