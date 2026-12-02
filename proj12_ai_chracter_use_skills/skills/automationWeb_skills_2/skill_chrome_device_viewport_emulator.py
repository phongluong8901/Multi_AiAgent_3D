import json
from typing import Any, Dict, List, Optional

TOOL_SCHEMA = {
    "name": "skill_chrome_device_viewport_emulator",
    "description": "Provides mobile/tablet/desktop viewport & User-Agent presets and network throttling profiles.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "get_device_preset",
                    "build_emulation_cdp_commands",
                    "build_network_throttle_profile",
                    "validate_geo_timezone"
                ]
            },
            "device_name": {"type": "string"},
            "profile": {"type": "string"},
            "latitude": {"type": "number"},
            "longitude": {"type": "number"},
            "timezone": {"type": "string"}
        },
        "required": ["action"]
    }
}

DEVICE_PRESETS = {
    "iPhone 13": {
        "userAgent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
        "viewport": {"width": 414, "height": 896, "deviceScaleFactor": 3, "isMobile": True, "hasTouch": True, "isLandscape": False}
    },
    "Pixel 5": {
        "userAgent": "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.61 Mobile Safari/537.36",
        "viewport": {"width": 411, "height": 915, "deviceScaleFactor": 2.625, "isMobile": True, "hasTouch": True, "isLandscape": False}
    },
    "iPad": {
        "userAgent": "Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
        "viewport": {"width": 834, "height": 1194, "deviceScaleFactor": 2, "isMobile": True, "hasTouch": True, "isLandscape": False}
    },
    "Desktop": {
        "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.61 Safari/537.36",
        "viewport": {"width": 1280, "height": 800, "deviceScaleFactor": 1, "isMobile": False, "hasTouch": False, "isLandscape": True}
    }
}

NETWORK_PROFILES = {
    "offline": {"offline": True, "latency": 0, "downloadThroughput": 0, "uploadThroughput": 0},
    "slow_3g": {"offline": False, "latency": 500, "downloadThroughput": 500 * 1024 / 8, "uploadThroughput": 500 * 1024 / 8},
    "fast_3g": {"offline": False, "latency": 150, "downloadThroughput": 1.5 * 1024 * 1024 / 8, "uploadThroughput": 750 * 1024 / 8},
    "4g": {"offline": False, "latency": 20, "downloadThroughput": 4 * 1024 * 1024 / 8, "uploadThroughput": 3 * 1024 * 1024 / 8}
}

TIMEZONES = {
    "America/New_York": "America/New_York",
    "Europe/London": "Europe/London",
    "Asia/Tokyo": "Asia/Tokyo",
    # Add more timezones as needed
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "get_device_preset":
        device_name = kwargs.get("device_name")
        if device_name in DEVICE_PRESETS:
            return {"ok": True, "preset": DEVICE_PRESETS[device_name]}
        else:
            return {"ok": False, "error": f"Unknown device: {device_name}"}

    elif action == "build_emulation_cdp_commands":
        device_name = kwargs.get("device_name")
        latitude = kwargs.get("latitude")
        longitude = kwargs.get("longitude")
        if device_name not in DEVICE_PRESETS:
            return {"ok": False, "error": f"Unknown device: {device_name}"}
        if latitude is None or longitude is None:
            return {"ok": False, "error": "Latitude and longitude are required"}

        preset = DEVICE_PRESETS[device_name]
        commands = [
            {
                "method": "Emulation.setDeviceMetricsOverride",
                "params": preset["viewport"]
            },
            {
                "method": "Emulation.setUserAgentOverride",
                "params": {"userAgent": preset["userAgent"]}
            },
            {
                "method": "Emulation.setGeolocationOverride",
                "params": {"latitude": latitude, "longitude": longitude}
            }
        ]
        return {"ok": True, "commands": commands}

    elif action == "build_network_throttle_profile":
        profile = kwargs.get("profile")
        if profile in NETWORK_PROFILES:
            return {"ok": True, "throttle_profile": NETWORK_PROFILES[profile]}
        else:
            return {"ok": False, "error": f"Unknown network profile: {profile}"}

    elif action == "validate_geo_timezone":
        latitude = kwargs.get("latitude")
        longitude = kwargs.get("longitude")
        timezone = kwargs.get("timezone")
        if not (-90 <= latitude <= 90):
            return {"ok": False, "error": "Latitude must be between -90 and 90"}
        if not (-180 <= longitude <= 180):
            return {"ok": False, "error": "Longitude must be between -180 and 180"}
        if timezone not in TIMEZONES:
            return {"ok": False, "error": f"Unknown timezone: {timezone}"}
        return {"ok": True}

    else:
        return {"ok": False, "error": f"Unknown action: {action}"}
