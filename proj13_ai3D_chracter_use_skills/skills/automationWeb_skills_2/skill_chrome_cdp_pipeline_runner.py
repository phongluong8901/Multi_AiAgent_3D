import math
import time
from typing import List, Dict, Any, Union

TOOL_SCHEMA = {
    "name": "skill_chrome_cdp_pipeline_runner",
    "description": "Orchestrate multi-step Chrome DevTools Protocol (CDP) JSON-RPC pipelines safely.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "compile_cdp_pipeline",
                    "parse_cdp_responses",
                    "plan_retry_backoff",
                    "simulate_pipeline_dry_run"
                ]
            },
            "steps": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "method": {"type": "string"},
                        "params": {"type": "object"},
                        "sessionId": {"type": "string"}
                    },
                    "required": ["method", "params"]
                }
            },
            "expected_ids": {
                "type": "array",
                "items": {"type": "integer"}
            },
            "responses": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "integer"},
                        "result": {"type": "object"},
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "integer"},
                                "message": {"type": "string"}
                            }
                        }
                    },
                    "required": ["id"]
                }
            },
            "attempt": {"type": "integer"},
            "base_delay_ms": {"type": "integer"},
            "max_retries": {"type": "integer"},
            "cap_ms": {"type": "integer"},
            "dry_run": {"type": "boolean"}
        },
        "required": ["action"]
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "compile_cdp_pipeline":
        return compile_cdp_pipeline(kwargs.get("steps", []))
    elif action == "parse_cdp_responses":
        return parse_cdp_responses(kwargs.get("expected_ids", []), kwargs.get("responses", []))
    elif action == "plan_retry_backoff":
        return plan_retry_backoff(
            kwargs.get("attempt", 0),
            kwargs.get("base_delay_ms", 100),
            kwargs.get("max_retries", 3),
            kwargs.get("cap_ms", 1000)
        )
    elif action == "simulate_pipeline_dry_run":
        return simulate_pipeline_dry_run(kwargs.get("steps", []), kwargs.get("dry_run", True))
    else:
        return {'ok': False, 'error': 'Unknown action'}

def compile_cdp_pipeline(steps: List[Dict[str, Any]]) -> dict:
    if not isinstance(steps, list):
        return {'ok': False, 'error': 'Invalid steps input'}
    
    packets = []
    for index, step in enumerate(steps, start=1):
        packet = {
            "id": index,
            "method": step["method"],
            "params": step["params"]
        }
        if "sessionId" in step:
            packet["sessionId"] = step["sessionId"]
        packets.append(packet)
    
    return {'ok': True, 'packets': packets}

def parse_cdp_responses(expected_ids: List[int], responses: List[Dict[str, Any]]) -> dict:
    if not isinstance(expected_ids, list) or not isinstance(responses, list):
        return {'ok': False, 'error': 'Invalid input'}
    
    succeeded = []
    failed = []
    unmatched = []
    response_ids = set()
    
    expected_set = set(expected_ids)
    
    for response in responses:
        rid = response["id"]
        response_ids.add(rid)
        
        # If the response id is one of the expected IDs, categorize into succeeded/failed
        if rid in expected_set:
            if "result" in response:
                succeeded.append(response)
            elif "error" in response:
                failed.append(response)
            else:
                unmatched.append(response)
        else:
            unmatched.append(response)
    
    missing_ids = list(expected_set - response_ids)
    
    return {
        'ok': True,
        'succeeded': succeeded,
        'failed': failed,
        'unmatched': unmatched,
        'missing_ids': missing_ids
    }

def plan_retry_backoff(attempt: int, base_delay_ms: int, max_retries: int, cap_ms: int) -> dict:
    if not isinstance(attempt, int) or not isinstance(base_delay_ms, int) or not isinstance(max_retries, int) or not isinstance(cap_ms, int):
        return {'ok': False, 'error': 'Invalid input'}
    
    if attempt > max_retries:
        return {'ok': True, 'should_retry': False, 'delay_ms': 0}
    
    delay_ms = min(base_delay_ms * (2 ** (attempt - 1)), cap_ms)
    
    return {'ok': True, 'should_retry': True, 'delay_ms': delay_ms}

def simulate_pipeline_dry_run(steps: List[Dict[str, Any]], dry_run: bool) -> dict:
    if not dry_run:
        return {'ok': False, 'error': 'dry_run=True is required'}
    
    if not isinstance(steps, list):
        return {'ok': False, 'error': 'Invalid steps input'}
    
    execution_plan = []
    for index, step in enumerate(steps):
        simulated_packet = {
            "id": index + 1,
            "method": step["method"],
            "params": step.get("params", {})
        }
        if "sessionId" in step:
            simulated_packet["sessionId"] = step["sessionId"]
        execution_plan.append({
            "step_index": index,
            "method": step["method"],
            "simulated_packet": simulated_packet
        })
    
    return {'ok': True, 'dry_run': True, 'execution_plan': execution_plan}
