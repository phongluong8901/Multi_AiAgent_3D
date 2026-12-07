import fnmatch
import os
import shutil
import zipfile
from datetime import datetime


def _format_mtime(ts: float) -> str:
    return datetime.fromtimestamp(ts).isoformat(timespec="seconds")


def register_filesystem_tools(mcp):
    @mcp.tool()
    def pc_list_directory(path: str = ".", max_items: int = 50) -> list[dict]:
        """Liet ke file va thu muc ben trong mot duong dan tren may tinh."""
        target = os.path.abspath(os.path.expanduser(path))
        if not os.path.isdir(target):
            raise FileNotFoundError(f"Khong tim thay thu muc: {target}")
        items = []
        with os.scandir(target) as it:
            for entry in it:
                try:
                    stat = entry.stat()
                    items.append({
                        "name": entry.name,
                        "path": entry.path,
                        "type": "dir" if entry.is_dir() else "file",
                        "size_bytes": 0 if entry.is_dir() else stat.st_size,
                        "modified": _format_mtime(stat.st_mtime),
                    })
                except OSError:
                    continue
                if len(items) >= max_items:
                    break
        items.sort(key=lambda x: (x["type"] != "dir", x["name"].lower()))
        return items

    @mcp.tool()
    def pc_read_text_file(file_path: str, max_chars: int = 15000) -> str:
        """Doc noi dung file van ban (txt, md, py, json, csv, log...) tren may tinh."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            return f.read(max_chars)

    @mcp.tool()
    def pc_write_text_file(file_path: str, content: str, append: bool = False) -> str:
        """Tao moi, ghi de hoac ghi noi (append=True) noi dung vao file van ban tren may tinh."""
        target = os.path.abspath(os.path.expanduser(file_path))
        parent = os.path.dirname(target)
        if parent:
            os.makedirs(parent, exist_ok=True)
        mode = "a" if append else "w"
        with open(target, mode, encoding="utf-8") as f:
            f.write(content)
        action = "ghi noi" if append else "ghi"
        return f"Da {action} {len(content)} ky tu vao {target}."

    @mcp.tool()
    def pc_search_files(directory: str = ".", pattern: str = "*", max_results: int = 30) -> list[dict]:
        """Tim kiem file theo ten/wildcard (VD: '*.pdf', '*bao_cao*') trong thu muc va cac thu muc con."""
        root_dir = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root_dir):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root_dir}")
        skip_dirs = {".git", ".venv", "node_modules", "__pycache__"}
        matches = []
        pattern_lower = pattern.lower()
        for current_root, dirs, files in os.walk(root_dir):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for name in files:
                if fnmatch.fnmatch(name.lower(), pattern_lower):
                    full_path = os.path.join(current_root, name)
                    try:
                        stat = os.stat(full_path)
                        matches.append({
                            "name": name,
                            "path": full_path,
                            "size_bytes": stat.st_size,
                            "modified": _format_mtime(stat.st_mtime),
                        })
                    except OSError:
                        continue
                    if len(matches) >= max_results:
                        return matches
        return matches

    @mcp.tool()
    def pc_get_file_info(file_path: str) -> dict:
        """Xem thong tin chi tiet cua mot file hoac thu muc (kich thuoc, ngay tao, ngay sua)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.exists(target):
            raise FileNotFoundError(f"Khong tim thay: {target}")
        stat = os.stat(target)
        return {
            "path": target,
            "name": os.path.basename(target),
            "type": "dir" if os.path.isdir(target) else "file",
            "size_bytes": stat.st_size,
            "created": _format_mtime(stat.st_ctime),
            "modified": _format_mtime(stat.st_mtime),
        }

    @mcp.tool()
    def pc_read_document(file_path: str, max_chars: int = 15000) -> str:
        """Doc noi dung van ban tu file PDF (.pdf), Word (.docx), hoac Excel (.xlsx) tren may tinh de tom tat/phan tich."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        ext = os.path.splitext(target)[1].lower()

        if ext == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(target)
            pages = []
            for idx, page in enumerate(reader.pages, start=1):
                pages.append(f"--- Trang {idx} ---\n{page.extract_text() or ''}")
            return "\n".join(pages)[:max_chars]

        if ext == ".docx":
            from docx import Document

            doc = Document(target)
            parts = [p.text for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    parts.append(" | ".join(cell.text.strip() for cell in row.cells))
            return "\n".join(parts)[:max_chars]

        if ext in {".xlsx", ".xlsm"}:
            from openpyxl import load_workbook

            wb = load_workbook(target, data_only=True, read_only=True)
            sheets_out = []
            try:
                for name in wb.sheetnames:
                    ws = wb[name]
                    lines = [f"=== Sheet: {name} ==="]
                    for row in ws.iter_rows(values_only=True):
                        if any(v is not None for v in row):
                            lines.append(" | ".join("" if v is None else str(v) for v in row))
                    sheets_out.append("\n".join(lines))
            finally:
                wb.close()
            return "\n\n".join(sheets_out)[:max_chars]

        with open(target, "r", encoding="utf-8", errors="replace") as f:
            return f.read(max_chars)

    @mcp.tool()
    def pc_create_directory(path: str) -> str:
        """Tao thu muc moi tren may tinh (tu dong tao ca thu muc cha neu chua co)."""
        target = os.path.abspath(os.path.expanduser(path))
        os.makedirs(target, exist_ok=True)
        return f"Da tao thu muc: {target}"

    @mcp.tool()
    def pc_move_or_rename(src_path: str, dst_path: str) -> str:
        """Doi ten hoac di chuyen file/thu muc tren may tinh."""
        src = os.path.abspath(os.path.expanduser(src_path))
        dst = os.path.abspath(os.path.expanduser(dst_path))
        if not os.path.exists(src):
            raise FileNotFoundError(f"Khong tim thay nguon: {src}")
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        shutil.move(src, dst)
        return f"Da di chuyen/doi ten: {src} -> {dst}"

    @mcp.tool()
    def pc_copy_path(src_path: str, dst_path: str) -> str:
        """Sao chep file hoac thu muc tren may tinh."""
        src = os.path.abspath(os.path.expanduser(src_path))
        dst = os.path.abspath(os.path.expanduser(dst_path))
        if not os.path.exists(src):
            raise FileNotFoundError(f"Khong tim thay nguon: {src}")
        if os.path.isdir(src):
            shutil.copytree(src, dst, dirs_exist_ok=True)
        else:
            parent = os.path.dirname(dst)
            if parent:
                os.makedirs(parent, exist_ok=True)
            shutil.copy2(src, dst)
        return f"Da sao chep: {src} -> {dst}"

    @mcp.tool()
    def pc_delete_path(path: str) -> str:
        """Xoa mot file hoac thu muc rong tren may tinh (co bao ve khong xoa o dia goc)."""
        target = os.path.abspath(os.path.expanduser(path))
        if not os.path.exists(target):
            raise FileNotFoundError(f"Khong tim thay: {target}")
        if os.path.dirname(target) == target:
            raise ValueError("Khong duoc phep xoa thu muc goc o dia.")
        if os.path.isdir(target):
            os.rmdir(target)
            return f"Da xoa thu muc rong: {target}"
        os.remove(target)
        return f"Da xoa file: {target}"

    @mcp.tool()
    def pc_zip_extract_or_create(action: str, source_path: str, target_path: str) -> str:
        """Nen ('zip') hoac giai nen ('unzip') file .zip tren may tinh."""
        src = os.path.abspath(os.path.expanduser(source_path))
        dst = os.path.abspath(os.path.expanduser(target_path))
        act = action.strip().lower()
        if act == "unzip":
            if not os.path.isfile(src):
                raise FileNotFoundError(f"Khong tim thay file zip: {src}")
            os.makedirs(dst, exist_ok=True)
            with zipfile.ZipFile(src, "r") as zf:
                zf.extractall(dst)
            return f"Da giai nen {src} vao {dst}."
        if act == "zip":
            if not os.path.exists(src):
                raise FileNotFoundError(f"Khong tim thay nguon: {src}")
            parent = os.path.dirname(dst)
            if parent:
                os.makedirs(parent, exist_ok=True)
            with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zf:
                if os.path.isfile(src):
                    zf.write(src, os.path.basename(src))
                else:
                    for curr, _, files in os.walk(src):
                        for name in files:
                            full = os.path.join(curr, name)
                            zf.write(full, os.path.relpath(full, src))
            return f"Da nen {src} thanh {dst}."
        raise ValueError("Tham so action chi chap nhan 'zip' hoac 'unzip'.")
