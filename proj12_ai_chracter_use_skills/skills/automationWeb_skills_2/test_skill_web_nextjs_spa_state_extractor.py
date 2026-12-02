import pytest
import skill_web_nextjs_spa_state_extractor as mod

def test_tool_schema_contract():
    schema = mod.TOOL_SCHEMA
    assert schema['name'] == 'skill_web_nextjs_spa_state_extractor'
    assert schema['parameters']['type'] == 'object'
    assert 'action' in schema['parameters']['required']
    
    actions = schema['parameters']['properties']['action']['enum']
    expected_actions = [
        'extract_next_data',
        'extract_rsc_payloads',
        'extract_json_ld',
        'detect_spa_framework'
    ]
    for act in expected_actions:
        assert act in actions

def test_execute_unknown_action():
    result = mod.execute(action='invalid_xyz')
    assert isinstance(result, dict)
    assert result['ok'] is False

def test_extract_next_data():
    sample_html = """
    <html>
        <head>
            <script id="__NEXT_DATA__" type="application/json">
                {"props": {"pageProps": {"user": "Alice"}}, "page": "/index", "buildId": "dev-123"}
            </script>
        </head>
        <body></body>
    </html>
    """
    result = mod.execute(action='extract_next_data', html=sample_html)
    assert result['ok'] is True
    assert 'data' in result
    assert result['data']['page'] == '/index'
    assert result['data']['buildId'] == 'dev-123'
    assert result['data']['props']['pageProps']['user'] == 'Alice'

def test_extract_next_data_missing():
    sample_html = "<html><body>No next data here</body></html>"
    result = mod.execute(action='extract_next_data', html=sample_html)
    assert result['ok'] is False
    assert 'error' in result

def test_extract_rsc_payloads():
    sample_html = """
    <html>
        <body>
            <script>
                self.__next_f.push([1, "some rsc chunk data"]);
                self.__next_f.push([1, "another chunk"]);
            </script>
        </body>
    </html>
    """
    result = mod.execute(action='extract_rsc_payloads', html=sample_html)
    assert result['ok'] is True
    assert 'payloads' in result
    assert len(result['payloads']) == 2
    assert "some rsc chunk data" in result['payloads']

def test_extract_json_ld():
    sample_html = """
    <html>
        <head>
            <script type="application/ld+json">
                {"@context": "https://schema.org", "@type": "Organization", "name": "TestCorp"}
            </script>
        </head>
    </html>
    """
    result = mod.execute(action='extract_json_ld', html=sample_html)
    assert result['ok'] is True
    assert 'json_ld' in result
    assert len(result['json_ld']) == 1
    assert result['json_ld'][0]['name'] == 'TestCorp'

def test_detect_spa_framework():
    sample_html = """
    <html>
        <head>
            <script id="__NEXT_DATA__" type="application/json">{}</script>
        </head>
        <body>
            <div id="__nuxt"></div>
        </body>
    </html>
    """
    result = mod.execute(action='detect_spa_framework', html=sample_html)
    assert result['ok'] is True
    assert 'frameworks' in result
    assert 'Next.js' in result['frameworks']
    assert 'Nuxt' in result['frameworks']
