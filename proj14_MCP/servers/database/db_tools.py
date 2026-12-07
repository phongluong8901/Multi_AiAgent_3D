import csv
import os
import re
import shutil
import sqlite3
from typing import Any
from config import get_mysql_config, get_pg_config


def _ensure_read_only(sql: str):
    first = sql.strip().split(None, 1)[0].upper() if sql.strip() else ""
    if first not in {"SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "WITH", "PRAGMA"}:
        raise ValueError("Cong cu chi cho phep truy van doc (SELECT/SHOW/DESCRIBE/EXPLAIN/WITH).")


def _pg_connect(dbname: str = ""):
    import psycopg2

    cfg = get_pg_config()
    if dbname.strip():
        cfg["dbname"] = dbname.strip()
    return psycopg2.connect(connect_timeout=8, **cfg)


def _mysql_connect(database: str = ""):
    import pymysql

    cfg = get_mysql_config()
    if database.strip():
        cfg["database"] = database.strip()
    if not cfg["database"]:
        cfg.pop("database", None)
    return pymysql.connect(connect_timeout=8, **cfg)


def _export_rows_csv(output_csv: str, cols: list[str], rows: list[tuple]) -> str:
    dst = os.path.abspath(os.path.expanduser(output_csv))
    parent = os.path.dirname(dst)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(dst, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow(["" if v is None else str(v) for v in r])
    return dst


def register_database_tools(mcp):
    # --- PostgreSQL (9 tools) ---
    @mcp.tool()
    def db_pg_test_connection(dbname: str = "") -> dict:
        """Kiem tra ket noi toi PostgreSQL va xem phien ban server."""
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT version(), current_database(), current_user;")
                ver, db, user = cur.fetchone()
            return {"connected": True, "database": db, "user": user, "version": ver}
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_list_databases() -> list[str]:
        """Liet ke tat ca database tren PostgreSQL."""
        conn = _pg_connect()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname;")
                return [r[0] for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_list_tables(dbname: str = "", schema: str = "public") -> list[dict]:
        """Liet ke tat ca bang trong mot schema cua PostgreSQL."""
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT table_name, table_type FROM information_schema.tables "
                    "WHERE table_schema = %s ORDER BY table_name;",
                    (schema,),
                )
                return [{"table": r[0], "type": r[1]} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_describe_table(table_name: str, dbname: str = "", schema: str = "public") -> list[dict]:
        """Xem cau truc cot (ten cot, kieu du lieu, nullable, default) cua bang PostgreSQL."""
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT column_name, data_type, is_nullable, column_default "
                    "FROM information_schema.columns WHERE table_schema=%s AND table_name=%s ORDER BY ordinal_position;",
                    (schema, table_name),
                )
                return [{"column": r[0], "type": r[1], "nullable": r[2], "default": r[3]} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_select_query(sql: str, dbname: str = "", max_rows: int = 50) -> dict:
        """Chay truy van doc (SELECT/WITH) tren PostgreSQL va tra ve ket qua JSON."""
        _ensure_read_only(sql)
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(sql)
                cols = [d[0] for d in (cur.description or [])]
                rows = cur.fetchmany(max(1, min(max_rows, 200)))
            return {"columns": cols, "row_count": len(rows), "rows": [[str(v) if v is not None else None for v in r] for r in rows]}
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_explain_query(sql: str, dbname: str = "") -> list[str]:
        """Phan tich ke hoach thuc thi (EXPLAIN) cho mot cau lenh SELECT tren PostgreSQL."""
        _ensure_read_only(sql)
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(f"EXPLAIN {sql}")
                return [r[0] for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_table_sizes(dbname: str = "", schema: str = "public") -> list[dict]:
        """Xem dung luong cua cac bang trong PostgreSQL."""
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) "
                    "FROM pg_catalog.pg_statio_user_tables WHERE schemaname=%s "
                    "ORDER BY pg_total_relation_size(relid) DESC LIMIT 30;",
                    (schema,),
                )
                return [{"table": r[0], "total_size": r[1]} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_list_indexes(table_name: str, dbname: str = "", schema: str = "public") -> list[dict]:
        """Liet ke cac chi muc (indexes) cua mot bang PostgreSQL."""
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname=%s AND tablename=%s;",
                    (schema, table_name),
                )
                return [{"index": r[0], "definition": r[1]} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_pg_export_query_csv(sql: str, output_csv: str, dbname: str = "", max_rows: int = 5000) -> dict:
        """Chay truy van SELECT tren PostgreSQL va xuat ket qua ra file CSV."""
        _ensure_read_only(sql)
        conn = _pg_connect(dbname)
        try:
            with conn.cursor() as cur:
                cur.execute(sql)
                cols = [d[0] for d in (cur.description or [])]
                rows = cur.fetchmany(max(1, min(max_rows, 20000)))
            dst = _export_rows_csv(output_csv, cols, rows)
            return {"output_csv": dst, "rows_exported": len(rows)}
        finally:
            conn.close()

    # --- MySQL (9 tools) ---
    @mcp.tool()
    def db_mysql_test_connection(database: str = "") -> dict:
        """Kiem tra ket noi toi MySQL va xem phien ban server."""
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT VERSION(), DATABASE(), USER();")
                ver, db, user = cur.fetchone()
            return {"connected": True, "database": db, "user": user, "version": ver}
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_list_databases() -> list[str]:
        """Liet ke tat ca database tren MySQL."""
        conn = _mysql_connect()
        try:
            with conn.cursor() as cur:
                cur.execute("SHOW DATABASES;")
                return [r[0] for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_list_tables(database: str = "") -> list[str]:
        """Liet ke tat ca bang trong mot database MySQL."""
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute("SHOW TABLES;")
                return [r[0] for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_describe_table(table_name: str, database: str = "") -> list[dict]:
        """Xem cau truc cot (Field, Type, Null, Key, Default) cua bang MySQL."""
        safe_tbl = re.sub(r"[^a-zA-Z0-9_]", "", table_name)
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(f"DESCRIBE `{safe_tbl}`;")
                return [{"field": r[0], "type": r[1], "null": r[2], "key": r[3], "default": r[4]} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_select_query(sql: str, database: str = "", max_rows: int = 50) -> dict:
        """Chay truy van doc (SELECT/SHOW/DESCRIBE) tren MySQL va tra ve JSON."""
        _ensure_read_only(sql)
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(sql)
                cols = [d[0] for d in (cur.description or [])]
                rows = cur.fetchmany(max(1, min(max_rows, 200)))
            return {"columns": cols, "row_count": len(rows), "rows": [[str(v) if v is not None else None for v in r] for r in rows]}
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_explain_query(sql: str, database: str = "") -> list[dict]:
        """Phan tich ke hoach thuc thi (EXPLAIN) cho cau lenh SELECT tren MySQL."""
        _ensure_read_only(sql)
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(f"EXPLAIN {sql}")
                cols = [d[0] for d in (cur.description or [])]
                return [dict(zip(cols, [str(v) for v in r])) for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_table_sizes(database: str) -> list[dict]:
        """Xem dung luong (MB) va so dong uoc tinh cua cac bang trong database MySQL."""
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT table_name, table_rows, ROUND((data_length + index_length)/1024/1024, 2) AS size_mb "
                    "FROM information_schema.tables WHERE table_schema=%s ORDER BY size_mb DESC LIMIT 30;",
                    (database,),
                )
                return [{"table": r[0], "rows_est": r[1], "size_mb": float(r[2] or 0)} for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_list_indexes(table_name: str, database: str = "") -> list[dict]:
        """Liet ke cac chi muc (indexes) cua mot bang MySQL."""
        safe_tbl = re.sub(r"[^a-zA-Z0-9_]", "", table_name)
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(f"SHOW INDEX FROM `{safe_tbl}`;")
                cols = [d[0] for d in (cur.description or [])]
                return [dict(zip(cols, [str(v) for v in r])) for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_mysql_export_query_csv(sql: str, output_csv: str, database: str = "", max_rows: int = 5000) -> dict:
        """Chay truy van SELECT tren MySQL va xuat ket qua ra file CSV."""
        _ensure_read_only(sql)
        conn = _mysql_connect(database)
        try:
            with conn.cursor() as cur:
                cur.execute(sql)
                cols = [d[0] for d in (cur.description or [])]
                rows = cur.fetchmany(max(1, min(max_rows, 20000)))
            dst = _export_rows_csv(output_csv, cols, rows)
            return {"output_csv": dst, "rows_exported": len(rows)}
        finally:
            conn.close()

    # --- SQLite & SQL Utilities (7 tools) ---
    @mcp.tool()
    def db_sqlite_create_db(db_path: str, schema_sql: str = "") -> dict:
        """Tao file database SQLite moi (tuy chon chay san cau lenh CREATE TABLE)."""
        dst = os.path.abspath(os.path.expanduser(db_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        conn = sqlite3.connect(dst)
        try:
            if schema_sql.strip():
                conn.executescript(schema_sql)
                conn.commit()
            tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
            return {"db_path": dst, "tables": tables}
        finally:
            conn.close()

    @mcp.tool()
    def db_sqlite_execute_write(db_path: str, sql: str) -> dict:
        """Thuc thi cau lenh INSERT/UPDATE/CREATE tren file SQLite cuc bo."""
        target = os.path.abspath(os.path.expanduser(db_path))
        conn = sqlite3.connect(target)
        try:
            cur = conn.execute(sql)
            conn.commit()
            return {"rowcount": cur.rowcount, "lastrowid": cur.lastrowid}
        finally:
            conn.close()

    @mcp.tool()
    def db_sqlite_table_info(db_path: str, table_name: str) -> list[dict]:
        """Xem thong tin cot (PRAGMA table_info) cua mot bang SQLite."""
        target = os.path.abspath(os.path.expanduser(db_path))
        safe_tbl = re.sub(r"[^a-zA-Z0-9_]", "", table_name)
        conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
        try:
            rows = conn.execute(f"PRAGMA table_info('{safe_tbl}')").fetchall()
            return [{"cid": r[0], "name": r[1], "type": r[2], "notnull": bool(r[3]), "default": r[4], "pk": bool(r[5])} for r in rows]
        finally:
            conn.close()

    @mcp.tool()
    def db_sqlite_search_text(db_path: str, table_name: str, column: str, keyword: str, limit: int = 30) -> list[dict]:
        """Tim kiem ban ghi chua tu khoa trong mot cot cua bang SQLite."""
        target = os.path.abspath(os.path.expanduser(db_path))
        safe_tbl = re.sub(r"[^a-zA-Z0-9_]", "", table_name)
        safe_col = re.sub(r"[^a-zA-Z0-9_]", "", column)
        conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
        try:
            cur = conn.execute(f'SELECT * FROM "{safe_tbl}" WHERE "{safe_col}" LIKE ? LIMIT ?', (f"%{keyword}%", limit))
            cols = [d[0] for d in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]
        finally:
            conn.close()

    @mcp.tool()
    def db_sqlite_backup(db_path: str, backup_path: str) -> str:
        """Sao luu an toan file database SQLite sang duong dan backup_path."""
        src = os.path.abspath(os.path.expanduser(db_path))
        dst = os.path.abspath(os.path.expanduser(backup_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        shutil.copy2(src, dst)
        return f"Da sao luu SQLite sang: {dst}"

    @mcp.tool()
    def db_generate_create_table_sql(table_name: str, columns: dict[str, str], dialect: str = "postgresql") -> str:
        """Sinh nhanh cau lenh CREATE TABLE chuan cho PostgreSQL, MySQL hoac SQLite tu dict {cot: kieu}."""
        cols_sql = ",\n  ".join(f"{k} {v}" for k, v in columns.items())
        return f"-- Dialect: {dialect}\nCREATE TABLE IF NOT EXISTS {table_name} (\n  {cols_sql}\n);"

    @mcp.tool()
    def db_format_sql_query(sql: str) -> str:
        """Format dep mot cau lenh SQL (xuong dong cac tu khoa SELECT, FROM, WHERE, GROUP BY, ORDER BY, LIMIT)."""
        s = re.sub(r"\s+", " ", sql.strip())
        for kw in ["SELECT", "FROM", "WHERE", "LEFT JOIN", "INNER JOIN", "JOIN", "GROUP BY", "HAVING", "ORDER BY", "LIMIT"]:
            s = re.sub(rf"\b{kw}\b", f"\n{kw}", s, flags=re.I)
        return s.strip()
