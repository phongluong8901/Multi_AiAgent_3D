from pathlib import Path
import sys
import skill_code_shell_runner as m


def test_detect_stack_node_and_rust(tmp_path: Path):
    (tmp_path / "package.json").write_text(
        '{"scripts":{"dev":"vite"},"dependencies":{"react":"18.0.0"},"devDependencies":{"vite":"5.0.0","typescript":"5.0.0"}}',
        encoding="utf-8",
    )
    (tmp_path / "Cargo.toml").write_text('[package]\nname = "duck-core"\n', encoding="utf-8")
    res = m.execute("detect_stack", root_dir=str(tmp_path))
    assert res["ok"] is True
    assert "react" in res["stacks"] and "vite" in res["stacks"] and "rust" in res["stacks"]
    assert res["cargo_package"] == "duck-core"


def test_run_cmd_blocks_destructive_and_caps_output(tmp_path: Path):
    blk = m.execute("run_cmd", command="rm -rf /", cwd=str(tmp_path))
    assert blk["ok"] is False
    assert blk["blocked"] is True

    ok = m.execute(
        "run_cmd",
        command=f'"{sys.executable}" -c "print(\'x\'*1200)"',
        cwd=str(tmp_path),
        max_output_chars=450,
    )
    assert ok["ok"] is True
    assert len(ok["stdout"]) <= 520
    assert "cắt" in ok["stdout"]
