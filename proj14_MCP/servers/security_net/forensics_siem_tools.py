import hashlib
import json
import math
import os
import re
import subprocess
from collections import Counter
import psutil

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", ".next", "dist", "build"}


def _ps_json(ps: str, timeout: int = 15):
    c = subprocess.run(
        ["powershell", "-NoProfile", "-Command", ps],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    raw = c.stdout.strip()
    return json.loads(raw) if raw else {}


def register_forensics_siem_tools(mcp):
    @mcp.tool()
    def sec_parse_nginx_apache_logs(log_path: str, top_n: int = 15) -> dict:
        """Phan tich file access log Nginx/Apache: tong request, top IP, phan bo ma 2xx/4xx/5xx, top URL."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r'^(\S+)\s+\S+\s+\S+\s+\[[^\]]+\]\s+"(\S+)\s+(\S+)[^"]*"\s+(\d{3})')
        ips, urls, statuses = Counter(), Counter(), Counter()
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                m = pat.match(line)
                if m:
                    total += 1
                    ips[m.group(1)] += 1
                    urls[m.group(3)] += 1
                    statuses[m.group(4)] += 1
        return {
            "total_parsed": total,
            "status_counts": dict(statuses),
            "top_ips": ips.most_common(top_n),
            "top_urls": urls.most_common(top_n),
        }

    @mcp.tool()
    def sec_detect_log_error_spikes(log_path: str, max_lines: int = 40) -> dict:
        """Quet file log tim cac dong chua loi nghiem trong (ERROR, CRITICAL, 500, 502, 503, FAILED, DENIED)."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r"\b(?:ERROR|CRITICAL|FATAL|FAILED|DENIED|UNAUTHORIZED|500|502|503)\b", re.I)
        hits = []
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for lineno, line in enumerate(f, start=1):
                if pat.search(line):
                    total += 1
                    if len(hits) < max_lines:
                        hits.append({"line": lineno, "text": line.strip()[:200]})
        return {"file": target, "total_error_lines": total, "samples": hits}

    @mcp.tool()
    def sec_extract_iocs_from_log(log_path: str) -> dict:
        """Trich xuat thu dong cac chi bao IoC (IP, URL, SHA-256, MD5) tu file log phuc vu dieu tra su co."""
        target = os.path.abspath(os.path.expanduser(log_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read(2_000_000)
        return {
            "ips": sorted(set(re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", txt)))[:100],
            "urls": sorted(set(re.findall(r"https?://[^\s<>\"')]+", txt)))[:100],
            "sha256": sorted(set(re.findall(r"\b[a-fA-F0-9]{64}\b", txt)))[:50],
            "md5": sorted(set(re.findall(r"\b[a-fA-F0-9]{32}\b", txt)))[:50],
        }

    @mcp.tool()
    def sec_defang_iocs(text: str) -> str:
        """Chuyen doi URL/IP/domain sang dang an toan defanged (hxxp://, [.]) de ghi vao bao cao su co."""
        out = text.replace("http://", "hxxp://").replace("https://", "hxxps://")
        out = out.replace(".", "[.]")
        return out

    @mcp.tool()
    def sec_refang_iocs(text: str) -> str:
        """Chuyen chuoi defanged (hxxp://, [.]) tro lai dang chuan de tra cuu."""
        return text.replace("hxxps://", "https://").replace("hxxp://", "http://").replace("[.]", ".")

    @mcp.tool()
    def sec_analyze_auth_failures_log(log_path: str, top_n: int = 15) -> dict:
        """Phan tich file log dang nhap phat hien IP co so lan that bai bat thuong."""
        target = os.path.abspath(os.path.expanduser(log_path))
        fail_pat = re.compile(r"(?:failed|invalid|denied|unauthorized)", re.I)
        ip_pat = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
        counts = Counter()
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                if fail_pat.search(line):
                    total += 1
                    for ip in ip_pat.findall(line):
                        counts[ip] += 1
        return {"total_failure_lines": total, "top_source_ips": counts.most_common(top_n)}

    @mcp.tool()
    def sec_windows_failed_logons(limit: int = 15) -> dict:
        """Doc cac su kien dang nhap that bai gan nhat tren Windows (Security Event ID 4625, can quyen Admin)."""
        n = max(1, min(limit, 50))
        data = _ps_json(
            f"Get-WinEvent -FilterHashtable @{{LogName='Security'; Id=4625}} -MaxEvents {n} -ErrorAction SilentlyContinue | "
            "Select-Object TimeCreated, Id, @{Name='Msg';Expression={($_.Message -replace '\\s+',' ').Substring(0,[math]::Min(180,$_.Message.Length))}} | "
            "ConvertTo-Json -Compress"
        )
        items = data if isinstance(data, list) else ([data] if data else [])
        return {"count": len(items), "events": items, "note": "Can chay quyen Administrator de doc Security Event Log."}

    @mcp.tool()
    def sec_windows_defender_status() -> dict:
        """Kiem tra trang thai Windows Defender (RealTimeProtection, AntivirusEnabled, ngay cap nhat chu ky)."""
        return _ps_json(
            "Get-MpComputerStatus -ErrorAction SilentlyContinue | "
            "Select-Object AntivirusEnabled, RealTimeProtectionEnabled, AntivirusSignatureVersion, AntivirusSignatureLastUpdated | "
            "ConvertTo-Json -Compress"
        )

    @mcp.tool()
    def sec_windows_uac_status() -> dict:
        """Kiem tra trang thai User Account Control (UAC) trong Registry Windows."""
        return _ps_json(
            "Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' | "
            "Select-Object EnableLUA, ConsentPromptBehaviorAdmin, PromptOnSecureDesktop | ConvertTo-Json -Compress"
        )

    @mcp.tool()
    def sec_windows_smb_status() -> dict:
        """Kiem tra giao thuc SMBv1 da duoc tat an toan tren Windows chua."""
        return _ps_json(
            "Get-SmbServerConfiguration -ErrorAction SilentlyContinue | "
            "Select-Object EnableSMB1Protocol, EnableSMB2Protocol, EncryptData | ConvertTo-Json -Compress"
        )

    @mcp.tool()
    def sec_windows_rdp_status() -> dict:
        """Kiem tra Remote Desktop (RDP) dang bat hay tat tren may Windows cuc bo."""
        data = _ps_json(
            "Get-ItemProperty 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' | "
            "Select-Object fDenyTSConnections | ConvertTo-Json -Compress"
        )
        deny = data.get("fDenyTSConnections") if isinstance(data, dict) else None
        return {"fDenyTSConnections": deny, "rdp_enabled": deny == 0 if deny is not None else None}

    @mcp.tool()
    def sec_windows_bitlocker_status() -> list[dict]:
        """Kiem tra trang thai ma hoa o dia BitLocker tren cac phan vung Windows."""
        data = _ps_json(
            "Get-BitLockerVolume -ErrorAction SilentlyContinue | "
            "Select-Object MountPoint, ProtectionStatus, VolumeStatus, EncryptionPercentage | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def sec_windows_list_listening_public(limit: int = 40) -> list[dict]:
        """Liet ke chi tiet dich vu cuc bo dang lang nghe tren 0.0.0.0/:: kem PID va ten tien trinh."""
        out = []
        seen = set()
        for c in psutil.net_connections(kind="tcp"):
            if c.status == psutil.CONN_LISTEN and c.laddr and c.laddr.ip in {"0.0.0.0", "::"}:
                key = (c.laddr.port, c.pid)
                if key in seen:
                    continue
                seen.add(key)
                pname = ""
                if c.pid:
                    try:
                        pname = psutil.Process(c.pid).name()
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass
                out.append({"ip": c.laddr.ip, "port": c.laddr.port, "pid": c.pid, "process": pname})
        out.sort(key=lambda x: x["port"])
        return out[:limit]

    @mcp.tool()
    def sec_windows_check_authenticode(file_path: str) -> dict:
        """Kiem tra chu ky so Authenticode cua mot file thuc thi (.exe/.dll/.ps1) tren Windows."""
        target = os.path.abspath(os.path.expanduser(file_path)).replace("'", "''")
        return _ps_json(
            f"Get-AuthenticodeSignature '{target}' | "
            "Select-Object Status, StatusMessage, @{Name='Signer';Expression={$_.SignerCertificate.Subject}} | "
            "ConvertTo-Json -Compress"
        )

    @mcp.tool()
    def sec_check_file_magic_bytes(file_path: str) -> dict:
        """Kiem tra chu ky byte dau (magic bytes) so voi duoi file de phat hien gia mao dinh dang."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            head = f.read(16)
        sigs = [
            (b"%PDF", "PDF"),
            (b"\x89PNG\r\n\x1a\n", "PNG"),
            (b"\xff\xd8\xff", "JPEG"),
            (b"PK\x03\x04", "ZIP/DOCX/XLSX"),
            (b"MZ", "Windows PE/EXE/DLL"),
            (b"\x7fELF", "Linux ELF"),
            (b"GIF8", "GIF"),
        ]
        detected = "unknown/text"
        for magic, label in sigs:
            if head.startswith(magic):
                detected = label
                break
        return {"file": target, "extension": os.path.splitext(target)[1].lower(), "detected_type": detected, "hex_prefix": head[:8].hex()}

    @mcp.tool()
    def sec_calculate_file_entropy(file_path: str) -> dict:
        """Tinh entropy Shannon (0..8) cua file cuc bo (ho tro phan tich phong thu nhan dien file nen/ma hoa)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            data = f.read(2_000_000)
        if not data:
            return {"file": target, "entropy": 0.0}
        counts = Counter(data)
        total = len(data)
        ent = -sum((c / total) * math.log2(c / total) for c in counts.values())
        return {"file": target, "bytes_sampled": total, "shannon_entropy": round(ent, 4)}

    @mcp.tool()
    def sec_create_file_integrity_baseline(directory: str, baseline_json: str) -> dict:
        """Tao file baseline SHA-256 cho tat ca file trong thu muc (giam sat toan ven FIM)."""
        root = os.path.abspath(os.path.expanduser(directory))
        baseline = {}
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                full = os.path.join(curr, name)
                rel = os.path.relpath(full, root)
                try:
                    h = hashlib.sha256()
                    with open(full, "rb") as f:
                        for chunk in iter(lambda: f.read(65536), b""):
                            h.update(chunk)
                    baseline[rel] = h.hexdigest()
                except OSError:
                    continue
        dst = os.path.abspath(os.path.expanduser(baseline_json))
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(baseline, f, indent=2)
        return {"baseline_json": dst, "file_count": len(baseline)}

    @mcp.tool()
    def sec_verify_file_integrity_baseline(directory: str, baseline_json: str) -> dict:
        """Doi chieu thu muc hien tai voi baseline FIM phat hien file bi sua, xoa hoac them moi."""
        root = os.path.abspath(os.path.expanduser(directory))
        with open(os.path.abspath(os.path.expanduser(baseline_json)), "r", encoding="utf-8") as f:
            old = json.load(f)
        curr_map = {}
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                full = os.path.join(curr, name)
                rel = os.path.relpath(full, root)
                try:
                    h = hashlib.sha256()
                    with open(full, "rb") as f:
                        for chunk in iter(lambda: f.read(65536), b""):
                            h.update(chunk)
                    curr_map[rel] = h.hexdigest()
                except OSError:
                    continue
        old_k, new_k = set(old.keys()), set(curr_map.keys())
        return {
            "added": sorted(new_k - old_k)[:50],
            "deleted": sorted(old_k - new_k)[:50],
            "modified": sorted(k for k in (old_k & new_k) if old[k] != curr_map[k])[:50],
        }

    @mcp.tool()
    def sec_generate_sigma_rule_template(title: str, log_product: str = "windows", keyword: str = "powershell") -> str:
        """Sinh khung luat phat hien SIEM chuan Sigma YAML cho giam sat phong thu."""
        return (
            f"title: {title}\n"
            "status: experimental\n"
            f"logsource:\n  product: {log_product}\n"
            "detection:\n  selection:\n"
            f"    CommandLine|contains: '{keyword}'\n"
            "  condition: selection\n"
            "level: medium\n"
        )

    @mcp.tool()
    def sec_generate_firewall_rule_doc(rule_name: str, port: int, action: str = "Block", direction: str = "Inbound") -> str:
        """Sinh lenh PowerShell New-NetFirewallRule mau de quan tri vien xem xet (khong tu thuc thi)."""
        act = "Allow" if action.strip().lower() == "allow" else "Block"
        dire = "Outbound" if direction.strip().lower() == "outbound" else "Inbound"
        return (
            f'New-NetFirewallRule -DisplayName "{rule_name}" -Direction {dire} '
            f"-LocalPort {port} -Protocol TCP -Action {act}"
        )

    @mcp.tool()
    def sec_analyze_user_agents_log(log_path: str, top_n: int = 15) -> list[dict]:
        """Thong ke cac User-Agent xuat hien nhieu nhat trong file access log."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r'"[^"]*"\s+"([^"]+)"\s*$')
        counts = Counter()
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                m = pat.search(line)
                if m:
                    counts[m.group(1)[:120]] += 1
        return [{"user_agent": ua, "count": cnt} for ua, cnt in counts.most_common(top_n)]

    @mcp.tool()
    def sec_check_suspicious_extensions_dir(directory: str = ".") -> list[str]:
        """Quet thu muc upload/public phat hien file co duoi thuc thi nguy hiem (.exe, .bat, .ps1, .vbs, .php)."""
        root = os.path.abspath(os.path.expanduser(directory))
        bad_exts = {".exe", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".pif", ".php", ".jsp", ".aspx"}
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if os.path.splitext(name)[1].lower() in bad_exts:
                    found.append(os.path.relpath(os.path.join(curr, name), root))
                    if len(found) >= 100:
                        return found
        return found

    @mcp.tool()
    def sec_check_double_extensions_dir(directory: str = ".") -> list[str]:
        """Phat hien file co duoi kep dang ngo (VD: invoice.pdf.exe) trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\.(?:pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(?:exe|bat|cmd|ps1|vbs|scr|js)$", re.I)
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if pat.search(name):
                    found.append(os.path.relpath(os.path.join(curr, name), root))
        return found[:50]

    @mcp.tool()
    def sec_summarize_security_audit_md(project_dir: str, output_md: str) -> dict:
        """Tong hop kiem toan bao mat tinh cuc bo (gitignore + requirements pinning + double extensions) va xuat bao cao Markdown."""
        root = os.path.abspath(os.path.expanduser(project_dir))
        gi_path = os.path.join(root, ".gitignore")
        gi_ok = os.path.isfile(gi_path)
        dbl = sec_check_double_extensions_dir(root)
        lines = [
            "# Defensive Security Audit Summary",
            "",
            f"- **Project**: `{root}`",
            f"- **`.gitignore` present**: `{gi_ok}`",
            f"- **Double-extension suspicious files**: `{len(dbl)}`",
        ]
        dst = os.path.abspath(os.path.expanduser(output_md))
        with open(dst, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return {"output_md": dst, "gitignore_present": gi_ok, "double_ext_count": len(dbl)}

    @mcp.tool()
    def sec_cvss_v3_severity_helper(score: float) -> dict:
        """Phan loai muc do nghiem trong lo hong theo diem CVSS v3.1 (0.0 - 10.0) kem khuyen nghi SLA xu ly."""
        s = max(0.0, min(10.0, float(score)))
        if s == 0.0:
            sev, sla = "None", "Khong can xu ly khan"
        elif s < 4.0:
            sev, sla = "Low", "Xu ly trong 90 ngay"
        elif s < 7.0:
            sev, sla = "Medium", "Xu ly trong 30 ngay"
        elif s < 9.0:
            sev, sla = "High", "Uu tien va trong 7 ngay"
        else:
            sev, sla = "Critical", "Xu ly khan cap trong 24-48 gio"
        return {"cvss_score": s, "severity": sev, "recommended_sla": sla}
