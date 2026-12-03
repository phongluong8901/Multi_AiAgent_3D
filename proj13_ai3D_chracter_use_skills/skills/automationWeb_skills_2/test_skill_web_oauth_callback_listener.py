import hmac
import pytest
import skill_web_oauth_callback_listener as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA adheres to the required contract and structure."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_web_oauth_callback_listener"

    parameters = schema.get("parameters", {})
    assert parameters.get("type") == "object"

    required = parameters.get("required", [])
    assert "action" in required

    properties = parameters.get("properties", {})
    action_prop = properties.get("action", {})
    enum_actions = action_prop.get("enum", [])

    expected_actions = [
        "generate_pkce_pair",
        "build_authorize_url",
        "parse_callback_url",
        "verify_state_nonce",
    ]
    for act in expected_actions:
        assert act in enum_actions


def test_unknown_action():
    """Verify that an unknown action returns an error dictionary with ok=False."""
    res = mod.execute(action="invalid_xyz")
    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res


def test_generate_pkce_pair():
    """Test generating a valid PKCE code_verifier and S256 code_challenge."""
    res = mod.execute(action="generate_pkce_pair")
    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert "code_verifier" in res
    assert "code_challenge" in res
    assert "code_challenge_method" in res
    assert res["code_challenge_method"] == "S256"
    assert len(res["code_verifier"]) >= 43
    assert len(res["code_challenge"]) > 0


def test_build_authorize_url():
    """Test constructing a valid OAuth2 authorization URL with query parameters."""
    auth_endpoint = "https://example.com/oauth/authorize"
    client_id = "test_client_id"
    redirect_uri = "http://localhost:8080/callback"
    state = "secure_random_state"
    code_challenge = "E9Melhoa2OwvFrGMTJguCHivQKS1SwKl_dGr_Jm583E"

    res = mod.execute(
        action="build_authorize_url",
        auth_endpoint=auth_endpoint,
        client_id=client_id,
        redirect_uri=redirect_uri,
        state=state,
        code_challenge=code_challenge,
        code_challenge_method="S256",
        scope="openid profile email",
    )

    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert "authorize_url" in res
    url = res["authorize_url"]
    assert auth_endpoint in url
    assert f"client_id={client_id}" in url
    assert f"state={state}" in url
    assert f"code_challenge={code_challenge}" in url


def test_parse_callback_url_success():
    """Test parsing a successful OAuth2/OIDC redirect callback URL."""
    callback_url = (
        "http://localhost:8080/callback?code=AUTH_CODE_123&state=secure_random_state"
    )

    res = mod.execute(action="parse_callback_url", callback_url=callback_url)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert res.get("code") == "AUTH_CODE_123"
    assert res.get("state") == "secure_random_state"
    assert res.get("error") is None


def test_parse_callback_url_error():
    """Test parsing an OAuth2 callback URL that returns an error response."""
    callback_url = "http://localhost:8080/callback?error=access_denied&error_description=User+denied+access&state=secure_random_state"

    res = mod.execute(action="parse_callback_url", callback_url=callback_url)

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert res.get("error") == "access_denied"
    assert "User denied access" in res.get("error_description", "")
    assert res.get("state") == "secure_random_state"


def test_verify_state_nonce():
    """Test state validation using constant-time comparison (hmac.compare_digest)."""
    expected_state = "secret_state_nonce_xyz"
    received_state = "secret_state_nonce_xyz"

    res = mod.execute(
        action="verify_state_nonce",
        expected_state=expected_state,
        received_state=received_state,
    )

    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert res.get("valid") is True

    # Test mismatch
    res_fail = mod.execute(
        action="verify_state_nonce",
        expected_state=expected_state,
        received_state="wrong_state",
    )
    assert isinstance(res_fail, dict)
    assert res_fail.get("ok") is True
    assert res_fail.get("valid") is False
