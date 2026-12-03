import pytest
import skill_chrome_device_viewport_emulator as mod


def test_tool_schema_contract():
    """Validates that TOOL_SCHEMA adheres to the required contract and actions."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_chrome_device_viewport_emulator"

    parameters = schema.get("parameters", {})
    assert parameters.get("type") == "object"
    assert "action" in parameters.get("required", [])

    action_prop = parameters.get("properties", {}).get("action", {})
    enum_actions = action_prop.get("enum", [])

    required_actions = [
        "get_device_preset",
        "build_emulation_cdp_commands",
        "build_network_throttle_profile",
        "validate_geo_timezone",
    ]
    for act in required_actions:
        assert act in enum_actions


def test_execute_unknown_action():
    """Validates that an unknown action returns a dictionary with 'ok': False."""
    res = mod.execute(action="invalid_xyz")
    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_get_device_preset_action():
    """Tests retrieving device presets (e.g. iPhone, Desktop)."""
    res = mod.execute(action="get_device_preset", device_name="iPhone 13")
    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert "preset" in res or "device" in res

    # Test edge case: unknown device
    res_err = mod.execute(action="get_device_preset", device_name="UnknownDeviceXYZ")
    assert isinstance(res_err, dict)
    assert res_err.get("ok") is False


def test_build_emulation_cdp_commands_action():
    """Tests building CDP emulation commands for device metrics, user agent, and geo."""
    res = mod.execute(
        action="build_emulation_cdp_commands",
        device_name="Pixel 5",
        latitude=37.4219999,
        longitude=-122.084,
    )
    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert "commands" in res
    assert isinstance(res["commands"], list)


def test_build_network_throttle_profile_action():
    """Tests building network throttling profiles (offline, slow_3g, fast_3g, 4g)."""
    for profile_name in ["offline", "slow_3g", "fast_3g", "4g"]:
        res = mod.execute(action="build_network_throttle_profile", profile=profile_name)
        assert isinstance(res, dict)
        assert res.get("ok") is True
        assert "throttle_profile" in res or "conditions" in res

    # Test edge case: invalid network profile
    res_err = mod.execute(action="build_network_throttle_profile", profile="quantum_speed")
    assert isinstance(res_err, dict)
    assert res_err.get("ok") is False


def test_validate_geo_timezone_action():
    """Tests latitude, longitude, and timezone validation logic."""
    # Valid coordinates and timezone
    res = mod.execute(
        action="validate_geo_timezone",
        latitude=40.7128,
        longitude=-74.0060,
        timezone="America/New_York",
    )
    assert isinstance(res, dict)
    assert res.get("ok") is True

    # Invalid latitude/longitude (out of bounds)
    res_err = mod.execute(
        action="validate_geo_timezone",
        latitude=999.0,
        longitude=-74.0060,
        timezone="America/New_York",
    )
    assert isinstance(res_err, dict)
    assert res_err.get("ok") is False
