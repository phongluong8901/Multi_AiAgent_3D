import os
import re
import socket
import struct

TOOL_SCHEMA = {
    "name": "skill_win_lan_wol_scanner",
    "description": "Gửi gói tin Wake-on-LAN Magic Packet đánh thức máy tính từ xa trong mạng LAN quét IP và địa chỉ MAC nội bộ arp",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_wol_magic_packet",
                    "parse_arp_table",
                    "send_wol_packet"
                ]
            },
            "mac_address": {
                "type": "string"
            },
            "raw_arp": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "build_wol_magic_packet":
        mac_address = kwargs.get("mac_address")
        return build_wol_magic_packet(mac_address)
    elif action == "parse_arp_table":
        raw_arp = kwargs.get("raw_arp")
        return parse_arp_table(raw_arp)
    elif action == "send_wol_packet":
        mac_address = kwargs.get("mac_address")
        dry_run = kwargs.get("dry_run", False)
        return send_wol_packet(mac_address, dry_run)
    else:
        return {"ok": False}

def execute_action(action: str = "", **kwargs) -> dict:
    return execute(action, **kwargs)

def build_wol_magic_packet(mac_address: str) -> bytes:
    try:
        mac_bytes = _validate_and_convert_mac(mac_address)
        packet = b'\xff' * 6 + mac_bytes * 16
        return packet
    except ValueError as e:
        raise ValueError(str(e))

def parse_arp_table(raw_arp: str) -> dict:
    arp_entries = {}
    lines = raw_arp.strip().split('\n')
    for line in lines:
        parts = line.split()
        if len(parts) >= 3 and parts[2] in ["dynamic", "static"]:
            ip_address = parts[0]
            mac_address = parts[1]
            arp_entries[ip_address] = mac_address
    return arp_entries

def send_wol_packet(mac_address: str, dry_run: bool = False) -> dict:
    try:
        mac_bytes = _validate_and_convert_mac(mac_address)
        packet = b'\xff' * 6 + mac_bytes * 16
        if not dry_run:
            _send_udp(packet, "255.255.255.255", 9)
        return {"ok": True, "dry_run": dry_run}
    except ValueError as e:
        return {"ok": False, "error": str(e)}

def _validate_and_convert_mac(mac_address: str) -> bytes:
    mac_pattern = re.compile(r'^([0-9a-fA-F]{2}([-:])){5}([0-9a-fA-F]{2})$|^([0-9a-fA-F]{12})$')
    if not mac_pattern.match(mac_address):
        raise ValueError("Invalid MAC address format")
    if len(mac_address) == 12:
        return bytes.fromhex(mac_address)
    mac_address = mac_address.replace('-', ':')
    return bytes.fromhex(mac_address.replace(':', ''))

def _send_udp(packet: bytes, ip: str, port: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        return sock.sendto(packet, (ip, port))
