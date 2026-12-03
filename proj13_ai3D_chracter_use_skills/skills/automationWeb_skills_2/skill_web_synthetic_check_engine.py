import json
import statistics

TOOL_SCHEMA = {
    'name': 'skill_web_synthetic_check_engine',
    'description': 'Evaluate multi-step synthetic web monitoring results against assertions and SLA baselines.',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'evaluate_check_assertions',
                    'compare_against_baseline',
                    'build_incident_alert',
                    'summarize_check_history'
                ]
            },
            'steps': {
                'type': 'array',
                'items': {
                    'type': 'object',
                    'properties': {
                        'step_name': {'type': 'string'},
                        'status_code': {'type': 'integer'},
                        'latency_ms': {'type': 'integer'},
                        'body': {'type': 'string'},
                        'json_data': {'type': 'object'},
                        'elements': {'type': 'array', 'items': {'type': 'string'}}
                    },
                    'required': ['step_name']
                }
            },
            'assertions': {
                'type': 'array',
                'items': {
                    'type': 'object',
                    'properties': {
                        'step': {'type': 'string'},
                        'check': {'type': 'string'},
                        'op': {'type': 'string'},
                        'value': {'type': ['string', 'integer']},
                        'path': {'type': 'string'}
                    },
                    'required': ['step', 'check']
                }
            },
            'current_metrics': {
                'type': 'object',
                'properties': {
                    'status_code': {'type': 'integer'},
                    'latency_ms': {'type': 'integer'}
                },
                'required': ['status_code', 'latency_ms']
            },
            'baseline': {
                'type': 'object',
                'properties': {
                    'status_code': {'type': 'integer'},
                    'p95_latency_ms': {'type': 'integer'},
                    'latency_regression_threshold_pct': {'type': 'number'}
                },
                'required': ['status_code', 'p95_latency_ms', 'latency_regression_threshold_pct']
            },
            'title': {'type': 'string'},
            'severity': {'type': 'string'},
            'failed_checks': {
                'type': 'array',
                'items': {
                    'type': 'object',
                    'properties': {
                        'step': {'type': 'string'},
                        'check': {'type': 'string'},
                        'expected': {'type': ['string', 'integer']},
                        'actual': {'type': ['string', 'integer']}
                    },
                    'required': ['step', 'check', 'expected', 'actual']
                }
            },
            'history': {
                'type': 'array',
                'items': {
                    'type': 'object',
                    'properties': {
                        'timestamp': {'type': 'integer'},
                        'success': {'type': 'boolean'},
                        'latency_ms': {'type': 'integer'}
                    },
                    'required': ['timestamp', 'success', 'latency_ms']
                }
            }
        },
        'required': ['action']
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == 'evaluate_check_assertions':
        return evaluate_check_assertions(kwargs.get('steps', []), kwargs.get('assertions', []))
    elif action == 'compare_against_baseline':
        return compare_against_baseline(kwargs.get('current_metrics', {}), kwargs.get('baseline', {}))
    elif action == 'build_incident_alert':
        return build_incident_alert(kwargs.get('title', ''), kwargs.get('severity', ''), kwargs.get('failed_checks', []))
    elif action == 'summarize_check_history':
        return summarize_check_history(kwargs.get('history', []))
    else:
        return {'ok': False, 'error': 'Unknown action'}

def evaluate_check_assertions(steps, assertions):
    results = []
    step_map = {step['step_name']: step for step in steps}
    for assertion in assertions:
        step_name = assertion['step']
        check = assertion['check']
        op = assertion.get('op')
        value = assertion.get('value')
        step = step_map.get(step_name, {})
        passed = False

        if check == 'status_code':
            actual_val = step.get('status_code')
            if op == 'eq' or op is None:
                passed = actual_val == value
            elif op == 'lt':
                passed = actual_val < value
            elif op == 'gt':
                passed = actual_val > value
        elif check == 'latency_ms':
            actual_val = step.get('latency_ms', 0)
            if op == 'lt':
                passed = actual_val < value
            elif op == 'eq' or op is None:
                passed = actual_val == value
            elif op == 'gt':
                passed = actual_val > value
        elif check == 'body_contains':
            passed = value in step.get('body', '')
        elif check == 'json_field':
            path = assertion.get('path', '')
            passed = json_path_value(step.get('json_data', {}), path) == value
        elif check == 'selector_present':
            passed = value in step.get('elements', [])
        else:
            # Generic check fallback if any
            passed = False

        results.append({'step': step_name, 'check': check, 'passed': passed})
    return {'ok': True, 'results': results}

def json_path_value(data, path):
    keys = path.split('.')
    for key in keys:
        if isinstance(data, dict) and key in data:
            data = data[key]
        else:
            return None
    return data

def compare_against_baseline(current_metrics, baseline):
    status_code_match = current_metrics.get('status_code') == baseline.get('status_code')
    p95_latency_ms = baseline.get('p95_latency_ms')
    latency_ms = current_metrics.get('latency_ms')
    latency_threshold = p95_latency_ms * (1 + baseline.get('latency_regression_threshold_pct', 0) / 100)
    latency_regression = latency_ms > latency_threshold
    regression_detected = not status_code_match or latency_regression
    return {'ok': True, 'regression_detected': regression_detected}

def build_incident_alert(title, severity, failed_checks):
    markdown_message = f"**{title}**\n\n"
    for check in failed_checks:
        markdown_message += f"- Step: {check['step']}, Check: {check['check']}, Expected: {check['expected']}, Actual: {check['actual']}\n"
    return {'ok': True, 'payload': {'severity': severity, 'title': title, 'markdown_message': markdown_message}}

def summarize_check_history(history):
    success_count = sum(1 for record in history if record['success'])
    total_count = len(history)
    uptime_pct = (success_count / total_count) * 100 if total_count > 0 else 0
    latencies = [record['latency_ms'] for record in history if record['success']]
    p95_latency_ms = statistics.quantiles(latencies, n=100)[-1] if latencies else 0
    return {'ok': True, 'uptime_pct': uptime_pct, 'p95_latency_ms': p95_latency_ms}
