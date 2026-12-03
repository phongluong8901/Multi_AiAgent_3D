import pytest
import skill_chrome_stealth_humanizer as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA is strictly compliant with required architecture rules."""
    assert mod.TOOL_SCHEMA['name'] == 'skill_chrome_stealth_humanizer'
    params = mod.TOOL_SCHEMA.get('parameters', {})
    assert params.get('type') == 'object'
    
    properties = params.get('properties', {})
    assert 'action' in properties
    
    action_prop = properties['action']
    assert 'enum' in action_prop
    
    expected_actions = [
        'generate_bezier_mouse_path',
        'generate_typing_schedule',
        'audit_fingerprint_consistency',
        'sanitize_launch_flags'
    ]
    for act in expected_actions:
        assert act in action_prop['enum']
    
    required = params.get('required', [])
    assert 'action' in required


def test_execute_unknown_action():
    """Verify that an unknown action gracefully returns an error dict with ok=False."""
    result = mod.execute(action='non_existent_action_xyz')
    assert isinstance(result, dict)
    assert result.get('ok') is False
    assert 'error' in result


def test_generate_bezier_mouse_path():
    """Test generating cubic Bezier mouse path points (happy path and edge cases)."""
    # Happy path
    res = mod.execute(
        action='generate_bezier_mouse_path',
        x0=0, y0=0, x1=100, y1=100, steps=10, seed=42
    )
    assert res['ok'] is True
    assert 'points' in res
    assert isinstance(res['points'], list)
    assert len(res['points']) > 0
    # Check point format [x, y]
    for pt in res['points']:
        assert isinstance(pt, list)
        assert len(pt) == 2

    # Edge case: zero steps or negative/same coords
    res_edge = mod.execute(
        action='generate_bezier_mouse_path',
        x0=50, y0=50, x1=50, y1=50, steps=2
    )
    assert res_edge['ok'] is True
    assert len(res_edge['points']) >= 2


def test_generate_typing_schedule():
    """Test generating per-character human typing delay schedules."""
    # Happy path
    res = mod.execute(
        action='generate_typing_schedule',
        text='Hello, world!',
        wpm=60,
        seed=123
    )
    assert res['ok'] is True
    assert 'schedule' in res
    schedule = res['schedule']
    assert isinstance(schedule, list)
    assert len(schedule) == len('Hello, world!')
    
    for item in schedule:
        assert 'char' in item
        assert 'delay_ms' in item
        assert isinstance(item['delay_ms'], (int, float))

    # Edge case: empty string
    res_empty = mod.execute(
        action='generate_typing_schedule',
        text=''
    )
    assert res_empty['ok'] is True
    assert res_empty['schedule'] == []


def test_audit_fingerprint_consistency():
    """Test auditing fingerprint consistency for UA, platform, timezone, viewport, etc."""
    # Mismatched fingerprint: Windows UA with Mac platform and Headless token
    res_mismatch = mod.execute(
        action='audit_fingerprint_consistency',
        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/115.0.0.0 Safari/537.36 HeadlessChrome/115.0.0.0',
        platform='MacIntel',
        timezone='America/New_York',
        accept_language='en-US,en;q=0.9',
        viewport={'width': 1920, 'height': 1080}
    )
    assert res_mismatch['ok'] is True
    assert 'consistent' in res_mismatch
    assert res_mismatch['consistent'] is False
    assert 'mismatches' in res_mismatch
    assert len(res_mismatch['mismatches']) > 0

    # Consistent fingerprint
    res_clean = mod.execute(
        action='audit_fingerprint_consistency',
        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        platform='Win32',
        timezone='America/New_York',
        accept_language='en-US,en;q=0.9',
        viewport={'width': 1920, 'height': 1080}
    )
    assert res_clean['ok'] is True
    assert res_clean['consistent'] is True
    assert len(res_clean['mismatches']) == 0


def test_sanitize_launch_flags():
    """Test sanitizing Chrome CLI launch flags by removing automation leaks."""
    flags = [
        '--enable-automation',
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--start-maximized',
        '--disable-infobars'
    ]
    
    res = mod.execute(
        action='sanitize_launch_flags',
        flags=flags
    )
    assert res['ok'] is True
    assert 'sanitized_flags' in res
    assert 'removed_flags' in res
    assert 'recommendations' in res
    
    sanitized = res['sanitized_flags']
    # '--enable-automation' should be stripped or neutralized
    assert '--enable-automation' not in sanitized
    assert '--disable-blink-features=AutomationControlled' in sanitized

    # Edge case: empty or missing flags list
    res_empty = mod.execute(
        action='sanitize_launch_flags',
        flags=[]
    )
    assert res_empty['ok'] is True
    assert res_empty['sanitized_flags'] == []
