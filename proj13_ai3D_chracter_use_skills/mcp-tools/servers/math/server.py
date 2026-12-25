"""Công cụ Math Studio dùng chung với chat và Tool Playground."""
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import time
from mcp.server.mcpserver import MCPServer

mcp = MCPServer("math")


@mcp.tool()
def math_symbolic(expression: str, operation: str = "simplify", variable: str = "x") -> dict:
    """Đại số SymPy có dấu nhân *. Chọn simplify, solve, verify, factor, differentiate hoặc integrate."""
    args = dict(expression=expression, operation=operation, variable=variable)
    try:
        proc = subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("math_worker.py"))],
                              input=json.dumps(args), text=True, capture_output=True, timeout=20,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired:
        return {"error": "Quá 20 giây. Hãy chia nhỏ biểu thức."}
    if proc.returncode:
        return {"error": "Không thể chạy bộ đại số. Kiểm tra Python và SymPy."}
    return json.loads(proc.stdout)


def database():
    folder = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share") / "DuckAI"
    folder.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(folder / "math.sqlite3", timeout=3)
    db.execute("""CREATE TABLE IF NOT EXISTS attempts (
        event_id TEXT PRIMARY KEY, topic TEXT NOT NULL, problem TEXT NOT NULL,
        passed INTEGER NOT NULL, seconds INTEGER NOT NULL, hints INTEGER NOT NULL,
        ts INTEGER NOT NULL DEFAULT (unixepoch()))""")
    return db


@mcp.tool()
def math_record_attempt(event_id: str, topic: str, problem: str, passed: bool, seconds: int, hints: int,
                        recorded_at: int | None = None) -> dict:
    """Lưu một lượt làm toán vào SQLite cục bộ. Chỉ lưu mã bài và kết quả, không lưu đề cá nhân."""
    if not all(re.fullmatch(r"[A-Za-z0-9_.:-]{1,128}", v) for v in (event_id, topic, problem)):
        raise ValueError("Mã lượt hoặc bài học không hợp lệ.")
    if not 0 <= seconds <= 86400 or not 0 <= hints <= 3:
        raise ValueError("Thời gian hoặc số gợi ý không hợp lệ.")
    now = int(time.time())
    timestamp = now if recorded_at is None else min(now, recorded_at)
    if timestamp < 0:
        raise ValueError("Thời điểm làm bài không hợp lệ.")
    db = database()
    try:
        with db:
            db.execute("INSERT OR IGNORE INTO attempts(event_id,topic,problem,passed,seconds,hints,ts) VALUES(?,?,?,?,?,?,?)",
                       (event_id, topic, problem, int(passed), seconds, hints, timestamp))
        return {"saved": True}
    finally:
        db.close()


@mcp.tool()
def math_study_summary() -> dict:
    """Phân tích điểm yếu, số bài khác nhau và thời gian luyện toán trong 30 ngày."""
    db = database()
    try:
        db.row_factory = sqlite3.Row
        rows = db.execute("""SELECT topic, count(*) attempts, count(DISTINCT problem) problems,
                       sum(passed) correct, round(avg(passed)*100) accuracy, sum(seconds) seconds,
                       sum(hints>0) helped FROM attempts WHERE ts>=unixepoch()-2592000
                       GROUP BY topic ORDER BY accuracy,attempts DESC""")
        return {"topics": [dict(row) for row in rows]}
    finally:
        db.close()


if __name__ == "__main__":
    mcp.run(transport="stdio")

