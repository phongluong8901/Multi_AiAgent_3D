import json
import html

TOOL_SCHEMA = {
    'name': 'skill_chrome_react_interaction_builder',
    'description': 'Generates safe JavaScript/CDP Runtime.evaluate snippets for React/Next.js controlled UI interactions.',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'build_controlled_input_js',
                    'build_hydration_wait_js',
                    'build_portal_finder_js',
                    'build_state_dispatch_cdp'
                ]
            },
            'selector': {'type': 'string'},
            'value': {'type': 'string'},
            'expression': {'type': 'string'}
        },
        'required': ['action']
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == 'build_controlled_input_js':
        selector = kwargs.get('selector')
        value = kwargs.get('value')
        if not selector or not value:
            return {'ok': False, 'error': 'Missing selector or value'}
        escaped_selector = html.escape(selector)
        escaped_value = html.escape(value)
        script = f"""
        (function() {{
            const element = document.querySelector('{escaped_selector}');
            if (element && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {{
                HTMLInputElement.prototype.value = '{escaped_value}';
                element.dispatchEvent(new Event('input', {{ bubbles: true }}));
                element.dispatchEvent(new Event('change', {{ bubbles: true }}));
            }}
        }})();
        """
        return {'ok': True, 'script': script}
    
    elif action == 'build_hydration_wait_js':
        script = """
        (function() {
            return new Promise((resolve) => {
                const checkHydration = () => {
                    if (document.querySelector('[__reactFiber$]') || document.querySelector('[__reactProps$]') || document.readyState === 'complete') {
                        resolve(true);
                    } else {
                        requestAnimationFrame(checkHydration);
                    }
                };
                checkHydration();
            });
        })();
        """
        return {'ok': True, 'script': script}
    
    elif action == 'build_portal_finder_js':
        script = """
        (function() {
            return Array.from(document.querySelectorAll('[role=dialog], [data-radix-portal]'))
                .map(element => element.outerHTML);
        })();
        """
        return {'ok': True, 'script': script}
    
    elif action == 'build_state_dispatch_cdp':
        expression = kwargs.get('expression')
        if not expression:
            return {'ok': False, 'error': 'Missing expression'}
        payload = {
            'method': 'Runtime.evaluate',
            'params': {
                'expression': expression
            }
        }
        return {'ok': True, 'payload': payload}
    
    else:
        return {'ok': False, 'error': 'Unknown action'}
