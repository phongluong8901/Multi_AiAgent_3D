from pathlib import Path
import skill_code_quality_verify as m


def test_check_syntax_py_json_and_html(tmp_path: Path):
    good_py = tmp_path / "ok.py"
    good_py.write_text("def add(a, b):\n    return a + b\n", encoding="utf-8")
    assert m.execute("check_syntax", file_path=str(good_py))["ok"] is True

    bad_py = tmp_path / "bad.py"
    bad_py.write_text("def broken(:\n    pass\n", encoding="utf-8")
    r_bad = m.execute("check_syntax", file_path=str(bad_py))
    assert r_bad["ok"] is False

    bad_html = tmp_path / "bad.html"
    bad_html.write_text("<html><body><script>window.alert(1);</script></body></html>", encoding="utf-8")
    r_html = m.execute("check_syntax", file_path=str(bad_html))
    assert r_html["ok"] is False

    ok_html = tmp_path / "ok.html"
    ok_html.write_text("<html><body><script>DuckUI.confirmBox('ok');</script></body></html>", encoding="utf-8")
    assert m.execute("check_syntax", file_path=str(ok_html))["ok"] is True


def test_audit_code_detects_secret_and_emoji(tmp_path: Path):
    f = tmp_path / "leak.py"
    f.write_text("KEY = 'sk-1234567890abcdef1234567890'\nMSG = 'hi \U0001F680'\n", encoding="utf-8")
    res = m.execute("audit_code", file_path=str(f))
    assert res["ok"] is True
    assert res["clean"] is False
    types = {item["type"] for item in res["findings"]}
    assert "hardcoded_secret" in types
    assert "emoji" in types
