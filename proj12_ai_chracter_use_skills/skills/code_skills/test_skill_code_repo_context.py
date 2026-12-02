from pathlib import Path
import skill_code_repo_context as m


def test_repo_map_ignores_node_modules_and_target(tmp_path: Path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.ts").write_text("export function runApp() {}\n", encoding="utf-8")
    (tmp_path / "node_modules" / "pkg").mkdir(parents=True)
    (tmp_path / "node_modules" / "pkg" / "index.js").write_text("x", encoding="utf-8")
    (tmp_path / "target" / "debug").mkdir(parents=True)
    (tmp_path / "target" / "debug" / "bin.exe").write_text("x", encoding="utf-8")

    res = m.execute("repo_map", root_dir=str(tmp_path))
    assert res["ok"] is True
    assert "app.ts" in res["tree"]
    assert "node_modules" not in res["tree"]
    assert "target" not in res["tree"]


def test_extract_outline_py_and_ts(tmp_path: Path):
    py_file = tmp_path / "demo.py"
    py_file.write_text("class Auth:\n    pass\n\ndef verify(token):\n    return True\n", encoding="utf-8")
    out_py = m.execute("extract_outline", file_path=str(py_file))
    assert out_py["ok"] is True
    names_py = [s["name"] for s in out_py["symbols"]]
    assert "Auth" in names_py and any("verify(token)" in n for n in names_py)

    ts_file = tmp_path / "demo.ts"
    ts_file.write_text("export interface User { id: string }\nexport async function fetchUser() {}\n", encoding="utf-8")
    out_ts = m.execute("extract_outline", file_path=str(ts_file))
    assert out_ts["ok"] is True
    assert [s["name"] for s in out_ts["symbols"]] == ["User", "fetchUser"]


def test_read_slice_and_pack_context(tmp_path: Path):
    f = tmp_path / "auth_service.py"
    f.write_text("\n".join(f"line_{i} = {i}" for i in range(1, 20)), encoding="utf-8")
    sl = m.execute("read_slice", file_path=str(f), start_line=3, end_line=5, workspace_root=str(tmp_path))
    assert sl["ok"] is True
    assert "3: line_3 = 3" in sl["content"]

    blocked = m.execute("read_slice", file_path=str(f), workspace_root=str(tmp_path / "sub"))
    assert blocked["ok"] is False

    ctx = m.execute("pack_relevant_context", root_dir=str(tmp_path), query="line_10", max_chars=900)
    assert ctx["ok"] is True
    assert ctx["chars_used"] <= 950
    assert "auth_service.py" in ctx["context"]
