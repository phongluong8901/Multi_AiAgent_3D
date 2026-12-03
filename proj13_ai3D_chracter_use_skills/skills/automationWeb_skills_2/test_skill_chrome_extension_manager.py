import json
import skill_chrome_extension_manager as mod


def test_tool_schema_contract():
    sc = mod.TOOL_SCHEMA
    assert sc["name"] == "skill_chrome_extension_manager"
    assert sc["parameters"]["type"] == "object"
    assert "action" in sc["parameters"]["required"]
    enum = sc["parameters"]["properties"]["action"]["enum"]
    for act in ("audit_manifest_json", "list_unpacked_extensions", "build_load_extension_flags", "check_risky_permissions"):
        assert act in enum


def test_unknown_action():
    assert mod.execute(action="bad_action")["ok"] is False


def test_check_risky_permissions_and_audit():
    manifest = json.dumps(
        {
            "manifest_version": 3,
            "name": "DevHelper",
            "version": "1.2.0",
            "permissions": ["cookies", "tabs", "storage"],
            "host_permissions": ["<all_urls>"],
        }
    )
    res = mod.execute(action="audit_manifest_json", raw_json=manifest)
    assert res["ok"] is True
    assert res["manifest_version"] == 3
    assert res["risk_audit"]["high_risk"] is True
    assert "cookies" in res["risk_audit"]["high_risk_permissions"]


def test_list_unpacked_extensions(tmp_path):
    ext = tmp_path / "my_ext"
    ext.mkdir()
    (ext / "manifest.json").write_text(
        json.dumps({"manifest_version": 3, "name": "MyExt", "version": "0.1"}), encoding="utf-8"
    )
    res = mod.execute(action="list_unpacked_extensions", root_dir=str(tmp_path))
    assert res["ok"] is True
    assert res["count"] == 1
    assert res["extensions"][0]["name"] == "MyExt"


def test_build_load_extension_flags():
    res = mod.execute(
        action="build_load_extension_flags",
        extension_paths=["/ext/a", "/ext/b"],
        disable_others=True,
    )
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "--load-extension=/ext/a,/ext/b" in res["flags"]
    assert "--disable-extensions-except=/ext/a,/ext/b" in res["flags"]
