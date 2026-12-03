import pytest
import skill_win_lan_wol_scanner as mod

def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_lan_wol_scanner"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    assert "build_wol_magic_packet" in actions
    assert "parse_arp_table" in actions
    assert "send_wol_packet" in actions

def test_unknown_action():
    res = mod.execute_action("invalid_action")
    assert not res["ok"]

def test_build_wol_magic_packet_happy():
    packet = mod.build_wol_magic_packet("00-11-22-33-44-55")
    assert isinstance(packet, bytes)
    assert len(packet) == 102
    assert packet[:6] == b'\xff' * 6
    assert packet[6:12] == b'\x00\x11\x22\x33\x44\x55'

def test_build_wol_magic_packet_invalid():
    with pytest.raises(ValueError):
        mod.build_wol_magic_packet("INVALID-MAC")

def test_parse_arp_table():
    raw_arp = """
Interface: 192.168.1.5 --- 0x2
  Internet Address     Physical Address     Type
  192.168.1.1          aa-bb-cc-dd-ee-ff     dynamic
  192.168.1.100        12:34:56:78:9a:bc     static
"""
    result = mod.parse_arp_table(raw_arp)
    assert result["192.168.1.1"] == "aa-bb-cc-dd-ee-ff"
    assert result["192.168.1.100"] == "12:34:56:78:9a:bc"

def test_send_wol_packet_dry_run(monkeypatch):
    called = []
    def mock_send(packet, ip, port):
        called.append((packet, ip, port))
        return len(packet)
    monkeypatch.setattr(mod, "_send_udp", mock_send)
    
    res = mod.send_wol_packet("00-11-22-33-44-55", dry_run=True)
    assert res["ok"]
    assert res["dry_run"] is True
    assert len(called) == 0

def test_send_wol_packet_actual(monkeypatch):
    called = []
    def mock_send(packet, ip, port):
        called.append((packet, ip, port))
        return len(packet)
    monkeypatch.setattr(mod, "_send_udp", mock_send)
    
    res = mod.send_wol_packet("001122334455", dry_run=False)
    assert res["ok"]
    assert res["dry_run"] is False
    assert len(called) == 1
    assert called[0][1] == "255.255.255.255"
    assert called[0][2] == 9
