from pathlib import Path
import skill_code_patch_editor as m


def test_patch_blocks_fuzzy_and_rollback(tmp_path: Path):
    fp = tmp_path / "sample.py"
    orig = "def greet():\n    return 'old'\n"
    fp.write_text(orig, encoding="utf-8")

    blocks = "<<<<<<< SEARCH\n  return 'old'\n=======\n    return 'new'\n>>>>>>> REPLACE"
    res = m.execute("patch_blocks", file_path=str(fp), blocks_text=blocks, dry_run=False, backup=True)
    assert res["ok"] is True
    assert res["applied_blocks"] == 1
    assert "'new'" in fp.read_text(encoding="utf-8")
    assert "+    return 'new'" in res["diff"]

    rb = m.execute("rollback", file_path=str(fp))
    assert rb["ok"] is True
    assert fp.read_text(encoding="utf-8") == orig


def test_patch_blocks_rejects_ambiguous_match(tmp_path: Path):
    fp = tmp_path / "dup.py"
    fp.write_text("x = 1\nx = 1\n", encoding="utf-8")
    res = m.execute("patch_blocks", file_path=str(fp), old_text="x = 1", new_text="x = 2")
    assert res["ok"] is False
    assert "2" in res["error"]


def test_patch_lines_and_write_file(tmp_path: Path):
    fp = tmp_path / "sub" / "notes.txt"
    w = m.execute("write_file", file_path=str(fp), content="a\nb\nc\n", dry_run=False)
    assert w["ok"] is True
    pl = m.execute("patch_lines", file_path=str(fp), start_line=2, end_line=2, new_content="B2", backup=False)
    assert pl["ok"] is True
    assert fp.read_text(encoding="utf-8") == "a\nB2\nc\n"
