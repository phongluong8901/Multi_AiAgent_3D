import json
import os
import sys
import ast
import ssl
import socket
import threading
import time
import urllib.parse
import base64
import hashlib
import hmac
import struct
import select
import platform
import psutil

TOOL_SCHEMA = {
    "name": "skill_win_remote_worker_client",
    "description": "kết nối máy Windows làm worker từ xa qua Reverse WebSocket về master hub, gửi heartbeat báo RAM CPU, nhận lệnh exec_task",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_worker_payload",
                    "validate_worker_config",
                    "generate_worker_client_script"
                ]
            },
            "msg_type": {
                "type": "string"
            },
            "node_id": {
                "type": "string"
            },
            "payload": {
                "type": "string"
            },
            "hub_url": {
                "type": "string"
            },
            "api_key_env": {
                "type": "string"
            },
            "output_path": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "config": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action="", **kwargs):
    return run_skill(action=action, **kwargs)

def run_skill(action="", **kwargs):
    if action == "build_worker_payload":
        return build_worker_payload(**kwargs)
    elif action == "validate_worker_config":
        return validate_worker_config(**kwargs)
    elif action == "generate_worker_client_script":
        return generate_worker_client_script(**kwargs)
    else:
        return {"ok": False}

def build_worker_payload(msg_type="", node_id="", payload={}):
    try:
        data = {
            "type": msg_type,
            "node_id": node_id,
            "payload": payload
        }
        payload_json = json.dumps(data)
        return {"ok": True, "payload_json": payload_json}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def validate_worker_config(config={}):
    required_keys = ["node_id", "hub_ws_url", "api_key"]
    for key in required_keys:
        if key not in config or not config[key]:
            return {"ok": False, "error": "Missing or invalid %s" % key}
    return {"ok": True}

def generate_worker_client_script(hub_url="", node_id="", api_key_env="", output_path="", dry_run=False):
    try:
        script_template = """
import json
import ssl
import socket
import threading
import time
import urllib.parse
import base64
import hashlib
import hmac
import struct
import select
import platform
import psutil

NODE_ID = "%(node_id)s"
HUB_URL = "%(hub_url)s"
API_KEY_ENV = "%(api_key_env)s"

def get_api_key():
    return os.getenv(API_KEY_ENV, "")

def build_handshake_request():
    key = base64.b64encode(os.urandom(16)).decode('utf-8')
    headers = [
        "GET /ws HTTP/1.1",
        "Host: " + urllib.parse.urlparse(HUB_URL).netloc,
        "Upgrade: websocket",
        "Connection: Upgrade",
        "Sec-WebSocket-Key: " + key,
        "Sec-WebSocket-Version: 13",
        "Authorization: Bearer " + get_api_key()
    ]
    return "\\r\\n".join(headers) + "\\r\\n\\r\\n"

def parse_handshake_response(response):
    lines = response.split("\\r\\n")
    if lines[0].strip() != "HTTP/1.1 101 Switching Protocols":
        raise Exception("Invalid handshake response")
    for line in lines[1:]:
        if line.startswith("Sec-WebSocket-Accept:"):
            accept_key = line.split(": ")[1].strip()
            expected_key = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode('utf-8')).digest()).decode('utf-8')
            if accept_key != expected_key:
                raise Exception("Invalid Sec-WebSocket-Accept")
    return True

def send_message(sock, message):
    message_bytes = message.encode('utf-8')
    length = len(message_bytes)
    header = bytearray()
    header.append(0x81)
    if length <= 125:
        header.append(length)
    elif length <= 65535:
        header.append(126)
        header.extend(struct.pack(">H", length))
    else:
        header.append(127)
        header.extend(struct.pack(">Q", length))
    sock.sendall(header + message_bytes)

def receive_message(sock):
    header = sock.recv(2)
    if not header:
        return None
    opcode = header[0] & 0x0F
    if opcode == 0x08:
        return None
    length = header[1] & 0x7F
    if length == 126:
        length = struct.unpack(">H", sock.recv(2))[0]
    elif length == 127:
        length = struct.unpack(">Q", sock.recv(8))[0]
    payload = sock.recv(length)
    return payload.decode('utf-8')

def heartbeat(sock):
    while True:
        cpu_usage = psutil.cpu_percent(interval=1)
        memory_usage = psutil.virtual_memory().percent
        payload = {
            "type": "heartbeat",
            "node_id": NODE_ID,
            "payload": {
                "cpu": cpu_usage,
                "memory": memory_usage
            }
        }
        send_message(sock, json.dumps(payload))
        time.sleep(30)

def main():
    parsed_url = urllib.parse.urlparse(HUB_URL)
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.connect((parsed_url.hostname, parsed_url.port or 443))
    if parsed_url.scheme == "wss":
        context = ssl.create_default_context()
        sock = context.wrap_socket(sock, server_hostname=parsed_url.hostname)
    handshake_request = build_handshake_request()
    sock.sendall(handshake_request.encode('utf-8'))
    response = sock.recv(1024).decode('utf-8')
    parse_handshake_response(response)
    threading.Thread(target=heartbeat, args=(sock,), daemon=True).start()
    while True:
        message = receive_message(sock)
        if not message:
            break
        data = json.loads(message)
        if data["type"] == "exec_task":
            # Execute task logic here
            pass

if __name__ == "__main__":
    main()
"""
        script_content = script_template % {
            "node_id": node_id,
            "hub_url": hub_url,
            "api_key_env": api_key_env
        }
        if dry_run:
            return {"ok": True, "dry_run": True, "script_content": script_content}
        parent_dir = os.path.dirname(output_path)
        if parent_dir:
            os.makedirs(parent_dir, exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(script_content)
        return {"ok": True}
    except Exception as e:
        return {"ok": False, "error": str(e)}
