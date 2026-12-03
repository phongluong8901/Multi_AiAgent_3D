import pytest
import skill_chrome_react_interaction_builder as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA adheres to the required contract and strict naming."""
    assert mod.TOOL_SCHEMA['name'] == 'skill_chrome_react_interaction_builder'
    
    params = mod.TOOL_SCHEMA.get('parameters', {})
    assert params.get('type') == 'object'
    
    required_props = params.get('required', [])
    assert 'action' in required_props
    
    properties = params.get('properties', {})
    assert 'action' in properties
    
    action_enum = properties['action'].get('enum', [])
    expected_actions = [
        'build_controlled_input_js',
        'build_hydration_wait_js',
        'build_portal_finder_js',
        'build_state_dispatch_cdp'
    ]
    for act in expected_actions:
        assert act in action_enum


def test_execute_unknown_action():
    """Verify that executing an unknown action returns an error dictionary."""
    result = mod.execute(action='invalid_xyz')
    assert isinstance(result, dict)
    assert result.get('ok') is False


def test_build_controlled_input_js():
    """Test generating JS snippet for setting controlled input/textarea values."""
    result = mod.execute(
        action='build_controlled_input_js',
        selector='#username',
        value='test_user'
    )
    assert isinstance(result, dict)
    assert result.get('ok') is True
    assert 'script' in result
    script = result['script']
    assert '#username' in script
    assert 'test_user' in script
    assert 'HTMLInputElement.prototype.value' in script


def test_build_hydration_wait_js():
    """Test generating JS probe for React hydration readiness."""
    result = mod.execute(
        action='build_hydration_wait_js'
    )
    assert isinstance(result, dict)
    assert result.get('ok') is True
    assert 'script' in result
    script = result['script']
    assert '__reactFiber$' in script or '__reactProps$' in script or 'readyState' in script


def test_build_portal_finder_js():
    """Test generating JS snippet to find open modals/dropdowns in React Portals."""
    result = mod.execute(
        action='build_portal_finder_js'
    )
    assert isinstance(result, dict)
    assert result.get('ok') is True
    assert 'script' in result
    script = result['script']
    assert '[role=dialog]' in script or '[data-radix-portal]' in script


def test_build_state_dispatch_cdp():
    """Test wrapping a JS snippet into a valid CDP Runtime.evaluate JSON-RPC payload."""
    result = mod.execute(
        action='build_state_dispatch_cdp',
        expression='console.log("hello")'
    )
    assert isinstance(result, dict)
    assert result.get('ok') is True
    assert 'payload' in result
    payload = result['payload']
    assert isinstance(payload, dict)
    assert payload.get('method') == 'Runtime.evaluate'
    assert 'params' in payload
    assert payload['params'].get('expression') == 'console.log("hello")'
