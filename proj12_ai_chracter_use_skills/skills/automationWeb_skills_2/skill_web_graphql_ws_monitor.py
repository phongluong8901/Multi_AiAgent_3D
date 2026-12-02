TOOL_SCHEMA = {
    'name': 'skill_web_graphql_ws_monitor',
    'description': 'Monitor modern SPA GraphQL & WebSocket/SSE traffic: parse GraphQL request/response pairs (operationName, query type query/mutation/subscription, variables, HTTP status), detect hidden business/auth errors inside GraphQL JSON `errors[]` even when HTTP status is 200 OK, filter WebSocket/SSE frames by direction (in/out), event/topic keyword, or JSON field match, and summarize stream throughput, message types, and error frames.',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'parse_graphql_exchange',
                    'detect_graphql_errors',
                    'filter_ws_frames',
                    'summarize_realtime_stream'
                ]
            },
            'request': {'type': 'object'},
            'response': {'type': 'object'},
            'http_status': {'type': 'integer'},
            'frames': {'type': 'array', 'items': {'type': 'object'}},
            'direction': {'type': 'string'},
            'keyword': {'type': 'string'}
        },
        'required': ['action']
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == 'parse_graphql_exchange':
        request = kwargs.get('request', {})
        response = kwargs.get('response', {})
        http_status = kwargs.get('http_status', 0)
        
        operation_name = request.get('operationName', '')
        query = request.get('query', '')
        variables = request.get('variables', {})
        
        query_type = 'query' if 'query ' in query else 'mutation' if 'mutation ' in query else 'subscription'
        
        return {
            'ok': True,
            'operation_name': operation_name,
            'query_type': query_type,
            'variables': variables,
            'http_status': http_status,
            'parsed_data': response.get('data', {})
        }
    
    elif action == 'detect_graphql_errors':
        response = kwargs.get('response', {})
        http_status = kwargs.get('http_status', 0)
        
        errors = response.get('errors', [])
        has_errors = len(errors) > 0
        
        return {
            'ok': True,
            'has_errors': has_errors,
            'errors': errors,
            'http_status': http_status
        }
    
    elif action == 'filter_ws_frames':
        frames = kwargs.get('frames', [])
        direction = kwargs.get('direction', '')
        keyword = kwargs.get('keyword', '')
        
        filtered_frames = [
            frame for frame in frames
            if (direction == '' or frame.get('direction', '') == direction) and
               (keyword == '' or keyword in str(frame.get('payload', '')))
        ]
        
        return {
            'ok': True,
            'filtered_frames': filtered_frames
        }
    
    elif action == 'summarize_realtime_stream':
        frames = kwargs.get('frames', [])
        
        total_frames = len(frames)
        inbound_count = sum(1 for frame in frames if frame.get('direction') == 'in')
        outbound_count = sum(1 for frame in frames if frame.get('direction') == 'out')
        error_count = sum(1 for frame in frames if frame.get('type') == 'error')
        message_types = set(frame.get('type') for frame in frames)
        
        return {
            'ok': True,
            'summary': {
                'total_frames': total_frames,
                'inbound_count': inbound_count,
                'outbound_count': outbound_count,
                'error_count': error_count,
                'message_types': list(message_types)
            }
        }
    
    else:
        return {'ok': False, 'error': 'Unknown action'}
