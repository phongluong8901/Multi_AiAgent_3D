import re
from html.parser import HTMLParser
import json

TOOL_SCHEMA = {
    'name': 'skill_web_nextjs_spa_state_extractor',
    'description': 'Extract hydrated state directly from modern React/Next.js/Nuxt/Remix HTML',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'extract_next_data',
                    'extract_rsc_payloads',
                    'extract_json_ld',
                    'detect_spa_framework'
                ]
            },
            'html': {
                'type': 'string'
            }
        },
        'required': ['action']
    }
}

class NextDataParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.next_data = None
        self._gathering = False
        self._content_chunks = []

    def handle_starttag(self, tag, attrs):
        if tag == 'script' and dict(attrs).get('id') == '__NEXT_DATA__':
            self._gathering = True
            self._content_chunks = []

    def handle_data(self, data):
        if self._gathering:
            self._content_chunks.append(data)

    def handle_endtag(self, tag):
        if tag == 'script' and self._gathering:
            self._gathering = False
            raw_content = "".join(self._content_chunks)
            try:
                self.next_data = json.loads(raw_content)
            except json.JSONDecodeError:
                self.next_data = None

class RSCPayloadParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.payloads = []

    def handle_script(self, script):
        matches = re.findall(r'self\.__next_f\.push\((\[.*?\])\);', script, re.DOTALL)
        for match in matches:
            try:
                payload = json.loads(match)
                self.payloads.append(payload[1])
            except (json.JSONDecodeError, IndexError):
                continue

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            self.script_content = ''

    def handle_data(self, data):
        if hasattr(self, 'script_content'):
            self.script_content += data

    def handle_endtag(self, tag):
        if tag == 'script' and hasattr(self, 'script_content'):
            self.handle_script(self.script_content)
            del self.script_content

class JSONLDParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.json_ld = []

    def handle_starttag(self, tag, attrs):
        if tag == 'script' and dict(attrs).get('type') == 'application/ld+json':
            self.json_ld_content = ''

    def handle_data(self, data):
        if hasattr(self, 'json_ld_content'):
            self.json_ld_content += data

    def handle_endtag(self, tag):
        if tag == 'script' and hasattr(self, 'json_ld_content'):
            try:
                self.json_ld.append(json.loads(self.json_ld_content))
            except json.JSONDecodeError:
                pass
            del self.json_ld_content

def detect_spa_framework(html):
    frameworks = set()
    if '__NEXT_DATA__' in html:
        frameworks.add('Next.js')
    if '__nuxt' in html:
        frameworks.add('Nuxt')
    if 'react' in html or 'vite' in html:
        frameworks.add('React/Vite')
    if 'remix' in html:
        frameworks.add('Remix')
    if 'sveltekit' in html:
        frameworks.add('SvelteKit')
    return frameworks

def execute(action: str = '', **kwargs) -> dict:
    html = kwargs.get('html', '')
    if action == 'extract_next_data':
        parser = NextDataParser()
        parser.feed(html)
        if parser.next_data is not None:
            return {'ok': True, 'data': parser.next_data}
        else:
            return {'ok': False, 'error': 'Next.js data not found'}
    elif action == 'extract_rsc_payloads':
        parser = RSCPayloadParser()
        parser.feed(html)
        if parser.payloads:
            return {'ok': True, 'payloads': parser.payloads}
        else:
            return {'ok': False, 'error': 'RSC payloads not found'}
    elif action == 'extract_json_ld':
        parser = JSONLDParser()
        parser.feed(html)
        if parser.json_ld:
            return {'ok': True, 'json_ld': parser.json_ld}
        else:
            return {'ok': False, 'error': 'JSON-LD not found'}
    elif action == 'detect_spa_framework':
        frameworks = detect_spa_framework(html)
        if frameworks:
            return {'ok': True, 'frameworks': list(frameworks)}
        else:
            return {'ok': False, 'error': 'No SPA framework detected'}
    else:
        return {'ok': False, 'error': 'Unknown action'}
