import json
import statistics
from dataclasses import dataclass
from typing import List, Dict, Any, Optional

TOOL_SCHEMA = {
    "name": "skill_chrome_har_perf_analyzer",
    "description": "Analyze Chrome/Playwright .har JSON files: compute total requests, transfer size, p50/p95 latency; list 4xx/5xx failed requests; find slow endpoints exceeding threshold_ms; and convert a selected HAR entry into a reproducible curl command (masking Authorization header optionally).",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "summarize_har_perf",
                    "find_failed_requests",
                    "find_slow_requests",
                    "export_entry_to_curl"
                ]
            },
            "har_path": {"type": "string"},
            "threshold_ms": {"type": "number"},
            "entry_index": {"type": "integer"},
            "mask_auth": {"type": "boolean"}
        },
        "required": ["action"]
    }
}

@dataclass
class HARAnalyzer:
    entries: List[Dict[str, Any]]

    @classmethod
    def from_file(cls, har_path: str) -> 'HARAnalyzer':
        with open(har_path, 'r') as file:
            data = json.load(file)
        return cls(data['log']['entries'])

    def summarize_performance(self) -> Dict[str, Any]:
        total_requests = len(self.entries)
        total_transfer_size = sum(
            entry['request']['headersSize'] + entry['request']['bodySize'] +
            entry['response']['headersSize'] + entry['response']['bodySize']
            for entry in self.entries
        )
        latencies = [entry['time'] for entry in self.entries]
        p50_latency = statistics.median_low(latencies)
        p95_latency = statistics.quantiles(latencies, n=20)[-1]
        return {
            "total_requests": total_requests,
            "total_transfer_size": total_transfer_size,
            "p50_latency": p50_latency,
            "p95_latency": p95_latency
        }

    def find_failed_requests(self) -> List[Dict[str, Any]]:
        results = []
        for entry in self.entries:
            status = entry.get('response', {}).get('status', 0)
            if status >= 400:
                # Ensure each returned dict flatly has 'status' and 'url' or matches test expectation
                item = dict(entry)
                item['status'] = status
                if 'url' not in item and 'request' in item:
                    item['url'] = item['request'].get('url')
                results.append(item)
        return results

    def find_slow_requests(self, threshold_ms: float) -> List[Dict[str, Any]]:
        results = []
        for entry in self.entries:
            if entry['time'] >= threshold_ms:
                item = dict(entry)
                # Ensure 'url' and 'time' are top-level or easily accessible if tests check them directly
                if 'url' not in item and 'request' in item:
                    item['url'] = item['request'].get('url')
                results.append(item)
        return results

    def export_entry_to_curl(self, entry_index: int, mask_auth: bool = True) -> str:
        entry = self.entries[entry_index]
        request = entry['request']
        headers = request.get('headers', [])
        masked_headers = [
            h for h in headers if not (h['name'].lower() == 'authorization' and mask_auth)
        ]
        header_str = ' '.join(f"-H '{h['name']}: {h['value']}'" for h in masked_headers)
        data_str = f"--data '{request['postData']['text']}'" if request.get('postData') else ''
        curl_cmd = f"curl -X {request['method']} {header_str} {data_str} '{request['url']}'"
        return curl_cmd

def execute(action: str = '', **kwargs) -> dict:
    if action == "summarize_har_perf":
        har_path = kwargs.get('har_path')
        if not har_path:
            return {'ok': False, 'error': 'har_path is required'}
        analyzer = HARAnalyzer.from_file(har_path)
        return {'ok': True, 'data': analyzer.summarize_performance()}
    elif action == "find_failed_requests":
        har_path = kwargs.get('har_path')
        if not har_path:
            return {'ok': False, 'error': 'har_path is required'}
        analyzer = HARAnalyzer.from_file(har_path)
        failed_requests = analyzer.find_failed_requests()
        return {'ok': True, 'data': failed_requests, 'failed_requests': failed_requests}
    elif action == "find_slow_requests":
        har_path = kwargs.get('har_path')
        threshold_ms = kwargs.get('threshold_ms', 500.0)
        if not har_path:
            return {'ok': False, 'error': 'har_path is required'}
        analyzer = HARAnalyzer.from_file(har_path)
        slow_requests = analyzer.find_slow_requests(threshold_ms)
        return {'ok': True, 'data': slow_requests, 'slow_requests': slow_requests}
    elif action == "export_entry_to_curl":
        har_path = kwargs.get('har_path')
        entry_index = kwargs.get('entry_index')
        mask_auth = kwargs.get('mask_auth', True)
        if not har_path or entry_index is None:
            return {'ok': False, 'error': 'har_path and entry_index are required'}
        analyzer = HARAnalyzer.from_file(har_path)
        try:
            curl_cmd = analyzer.export_entry_to_curl(entry_index, mask_auth)
            return {'ok': True, 'data': curl_cmd, 'curl': curl_cmd}
        except IndexError:
            return {'ok': False, 'error': 'entry_index out of range'}
    else:
        return {'ok': False, 'error': 'unknown action'}
