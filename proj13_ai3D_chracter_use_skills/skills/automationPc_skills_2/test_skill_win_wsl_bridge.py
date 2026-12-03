"""Tests for skill_win_wsl_bridge skill module."""

import pytest
import skill_win_wsl_bridge as mod


class TestSkillSchema:
    """Validate OpenAI/Gemini JSON schema compliance and metadata."""

    def test_schema_structure(self):
        schema = getattr(mod, "TOOL_SCHEMA", None)
        assert schema is not None, "TOOL_SCHEMA must be defined in the module"
        assert schema.get("name") == "skill_win_wsl_bridge"

        params = schema.get("parameters", {})
        assert params.get("type") == "object"
        assert "action" in params.get("required", [])

        action_enum = params["properties"]["action"]["enum"]
        required_actions = [
            "convert_win_wsl_path",
            "parse_wsl_list_output",
            "run_wsl_command",
        ]
        for act in required_actions:
            assert act in action_enum, f"Action '{act}' missing from schema enum"

    def test_schema_vietnamese_keywords(self):
        schema = getattr(mod, "TOOL_SCHEMA", {})
        desc = schema.get("description", "")
        keywords = [
            "cầu nối điều khiển WSL2 Ubuntu từ Windows",
            "chuyển đổi đường dẫn Windows sang Linux wslpath",
            "liệt kê distro và chạy lệnh trong WSL",
        ]
        for kw in keywords:
            assert kw in desc, f"Description missing Vietnamese keyword: '{kw}'"


class TestUnknownAction:
    """Test standard error handling for unsupported actions."""

    def test_unknown_action_returns_error(self):
        result = mod.execute(action="non_existent_action")
        assert isinstance(result, dict)
        assert result.get("ok") is False
        assert "error" in result or "message" in result


class TestConvertWinWslPath:
    """Test Windows <-> WSL path conversion helper and action."""

    def test_win_to_wsl_standard(self):
        win_path = r"C:\Users\TestUser\documents\file.txt"
        res = mod.convert_win_wsl_path(win_path, to_wsl=True)
        assert res["ok"] is True
        assert res["path"] == "/mnt/c/Users/TestUser/documents/file.txt"

    def test_win_to_wsl_with_spaces_and_lowercase_drive(self):
        win_path = r"d:\My Documents\Projects\Sub Folder\script.py"
        res = mod.convert_win_wsl_path(win_path, to_wsl=True)
        assert res["ok"] is True
        assert res["path"] == "/mnt/d/My Documents/Projects/Sub Folder/script.py"

    def test_wsl_to_win_standard(self):
        wsl_path = "/mnt/c/Users/TestUser/documents/file.txt"
        res = mod.convert_win_wsl_path(wsl_path, to_wsl=False)
        assert res["ok"] is True
        assert res["path"] == r"C:\Users\TestUser\documents\file.txt"

    def test_wsl_to_win_with_spaces(self):
        wsl_path = "/mnt/e/Data Files/Archive 2023/report.pdf"
        res = mod.convert_win_wsl_path(wsl_path, to_wsl=False)
        assert res["ok"] is True
        assert res["path"] == r"E:\Data Files\Archive 2023\report.pdf"

    def test_invalid_wsl_path_conversion(self):
        wsl_path = "/usr/local/bin/python3"
        res = mod.convert_win_wsl_path(wsl_path, to_wsl=False)
        assert res["ok"] is False
        assert "error" in res

    def test_execute_dispatcher_convert_path(self):
        res = mod.execute(
            action="convert_win_wsl_path",
            path=r"C:\Windows\System32",
            to_wsl=True,
        )
        assert res["ok"] is True
        assert res["path"] == "/mnt/c/Windows/System32"


class TestParseWslListOutput:
    """Test parsing raw text output from `wsl --list --verbose`."""

    def test_parse_standard_verbose_output(self):
        raw_output = (
            "  NAME            STATE           VERSION\n"
            "* Ubuntu          Running         2\n"
            "  docker-desktop  Stopped         2\n"
            "  Debian          Running         1\n"
        )
        res = mod.parse_wsl_list_output(raw_output)
        assert res["ok"] is True
        distros = res["distros"]
        assert len(distros) == 3

        ubuntu = next(d for d in distros if d["name"] == "Ubuntu")
        assert ubuntu["is_default"] is True
        assert ubuntu["state"] == "Running"
        assert str(ubuntu["version"]) == "2"

        debian = next(d for d in distros if d["name"] == "Debian")
        assert debian["is_default"] is False
        assert debian["state"] == "Running"
        assert str(debian["version"]) == "1"

    def test_parse_utf16_null_byte_artifacts(self):
        # Windows command outputs sometimes contain null bytes or trailing spaces
        raw_output = "\x00  NAME\x00            STATE\x00           VERSION\x00\r\n* Ubuntu\x00          Running\x00         2\x00\r\n"
        res = mod.parse_wsl_list_output(raw_output)
        assert res["ok"] is True
        assert len(res["distros"]) == 1
        assert res["distros"][0]["name"] == "Ubuntu"

    def test_parse_empty_output(self):
        res = mod.parse_wsl_list_output("")
        assert res["ok"] is True
        assert res["distros"] == []


class TestRunWslCommand:
    """Test WSL command generation and execution mock functionality."""

    def test_run_command_dry_run_default(self):
        res = mod.run_wsl_command(command="ls -la /mnt/c", distro="Ubuntu")
        assert res["ok"] is True
        assert res.get("dry_run") is True
        assert "command" in res
        cmd_str = (
            " ".join(res["command"])
            if isinstance(res["command"], list)
            else res["command"]
        )
        assert "wsl" in cmd_str
        assert "Ubuntu" in cmd_str
        assert "ls -la /mnt/c" in cmd_str

    def test_run_command_execution_success(self, monkeypatch):
        executed_cmd = []

        def mock_run_cmd(cmd: list[str]) -> tuple[int, str, str]:
            executed_cmd.append(cmd)
            return (0, "file1.txt\nfile2.txt", "")

        monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

        res = mod.run_wsl_command(
            command="ls /tmp", distro="Debian", dry_run=False
        )

        assert res["ok"] is True
        assert res.get("returncode") == 0
        assert "file1.txt" in res.get("stdout", "")
        assert len(executed_cmd) == 1
        assert "-d" in executed_cmd[0]
        assert "Debian" in executed_cmd[0]

    def test_run_command_execution_failure(self, monkeypatch):
        def mock_run_cmd(cmd: list[str]) -> tuple[int, str, str]:
            return (1, "", "bash: invalid_cmd: command not found")

        monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

        res = mod.run_wsl_command(
            command="invalid_cmd", distro="Ubuntu", dry_run=False
        )

        assert res["ok"] is False
        assert res.get("returncode") == 1
        assert "command not found" in res.get("stderr", "")

    def test_execute_dispatcher_run_wsl_command(self, monkeypatch):
        def mock_run_cmd(cmd: list[str]) -> tuple[int, str, str]:
            return (0, "uname linux", "")

        monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

        res = mod.execute(
            action="run_wsl_command",
            command="uname -a",
            distro="Ubuntu",
            dry_run=False,
        )

        assert res["ok"] is True
        assert "uname linux" in res.get("stdout", "")
