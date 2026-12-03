import skill_web_totp_mfa_helper as mod

def test_tool_schema_name():
    assert mod.TOOL_SCHEMA['name'] == 'skill_web_totp_mfa_helper'

def test_tool_schema_parameters_type():
    assert mod.TOOL_SCHEMA['parameters']['type'] == 'object'

def test_tool_schema_required_action():
    assert 'action' in mod.TOOL_SCHEMA['parameters']['required']

def test_tool_schema_action_enum():
    actions = mod.TOOL_SCHEMA['parameters']['properties']['action']['enum']
    expected_actions = ['generate_totp_code', 'parse_otpauth_uri', 'extract_otp_from_text', 'verify_totp_window']
    assert set(actions) == set(expected_actions)

def test_invalid_action():
    result = mod.execute(action='invalid_xyz')
    assert result['ok'] is False

def test_generate_totp_code_happy_path():
    result = mod.execute(action='generate_totp_code', secret='JBSWY3DPEHPK3PXP', digits=6)
    assert result['ok'] is True
    assert 'code' in result
    assert 'remaining_seconds' in result

def test_parse_otpauth_uri_happy_path():
    uri = 'otpauth://totp/Example:alice@google.com?secret=JBSWY3DPEHPK3PXP&issuer=Example'
    result = mod.execute(action='parse_otpauth_uri', uri=uri)
    assert result['ok'] is True
    assert result['issuer'] == 'Example'
    assert result['account'] == 'alice@google.com'
    assert result['secret'] == 'JBSWY3DPEHPK3PXP'
    assert result['digits'] == 6
    assert result['period'] == 30
    assert result['algorithm'] == 'SHA1'

def test_extract_otp_from_text_happy_path():
    text = 'Your verification code is 123456. Do not share it with anyone.'
    result = mod.execute(action='extract_otp_from_text', text=text)
    assert result['ok'] is True
    assert result['code'] == '123456'

def test_verify_totp_window_happy_path():
    secret = 'JBSWY3DPEHPK3PXP'
    code = mod.execute(action='generate_totp_code', secret=secret, digits=6)['code']
    result = mod.execute(action='verify_totp_window', secret=secret, code=code, window=1)
    assert result['ok'] is True
