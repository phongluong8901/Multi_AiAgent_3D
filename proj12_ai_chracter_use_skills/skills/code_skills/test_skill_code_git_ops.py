import subprocess
from pathlib import Path
import skill_code_git_ops as m


def test_git_ops_status_log_and_dry_commit(tmp_path: Path):
    subprocess.run(["git", "init"], cwd=str(tmp_path), check=True, capture_output=True)
    subprocess.run(["git", "config", "user.email", "duck@example.com"], cwd=str(tmp_path), check=True, capture_output=True)
    subprocess.run(["git", "config", "user.name", "Duck"], cwd=str(tmp_path), check=True, capture_output=True)
    (tmp_path / "README.md").write_text("# Test\n", encoding="utf-8")
    subprocess.run(["git", "add", "."], cwd=str(tmp_path), check=True, capture_output=True)
    subprocess.run(["git", "commit", "-m", "init"], cwd=str(tmp_path), check=True, capture_output=True)
    (tmp_path / "README.md").write_text("# Updated\n", encoding="utf-8")

    st = m.execute("status", repo_dir=str(tmp_path))
    assert st["ok"] is True
    assert st["counts"]["modified"] == 1

    df = m.execute("diff_summary", repo_dir=str(tmp_path))
    assert df["ok"] is True
    assert "Updated" in df["diff"]

    lg = m.execute("recent_log", repo_dir=str(tmp_path), limit=5)
    assert lg["ok"] is True
    assert len(lg["commits"]) == 1

    cm = m.execute("commit", repo_dir=str(tmp_path), message="feat: update", add_all=True, dry_run=True)
    assert cm["ok"] is True
    assert cm["dry_run"] is True
