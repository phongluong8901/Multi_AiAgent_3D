from pathlib import Path
import skill_code_fast_search as m


def test_grep_and_ignores(tmp_path: Path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.py").write_text("def hello_duck():\n    return 'quack'\n", encoding="utf-8")
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "skip.js").write_text("hello_duck()\n", encoding="utf-8")

    res = m.execute("grep", root_dir=str(tmp_path), pattern="hello_duck")
    assert res["ok"] is True
    assert len(res["hits"]) == 1
    assert res["hits"][0]["file"] == "src/main.py"
    assert res["hits"][0]["line"] == 1


def test_find_files_and_symbol(tmp_path: Path):
    (tmp_path / "a.ts").write_text("export function computeScore() { return 1; }\nconst x = computeScore();\n", encoding="utf-8")
    (tmp_path / "b.txt").write_text("ignored\n", encoding="utf-8")

    files_res = m.execute("find_files", root_dir=str(tmp_path), name_pattern="*.ts")
    assert files_res["ok"] is True
    assert files_res["files"] == ["a.ts"]

    sym_res = m.execute("find_symbol", root_dir=str(tmp_path), symbol="computeScore")
    assert sym_res["ok"] is True
    assert sym_res["definitions"] >= 1
    assert len(sym_res["hits"]) >= 2
