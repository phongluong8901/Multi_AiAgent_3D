use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::State;

use crate::backend::cloud_hub::sha256_bytes;
use crate::backend::cognitive_memory::{
    cog_record_tool_outcome, cosine_sim_128, embed_text_128, normalize_vi_ascii,
    read_antipatterns_for_tools, tokenize_vi_set, tool_cache_get_db, tool_cache_put_db,
};
use crate::backend::llm::read_env_value;
use crate::backend::memory::MemoryState;
use crate::backend::telemetry::apply_no_window;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PackParamSpec {
    pub name: String,
    pub param_type: String,
    pub required: bool,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub enum_values: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PackSkillEntry {
    pub tool_name: String,
    pub pack: String,
    pub module_name: String,
    pub description: String,
    pub risk_level: String,
    pub kind: String, // "schema_execute" | "class_method"
    #[serde(default)]
    pub class_name: String,
    #[serde(default)]
    pub method_name: String,
    #[serde(default)]
    pub params: Vec<PackParamSpec>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
struct CachedPackManifest {
    skills_root: String,
    file_count: usize,
    max_mtime_sec: u64,
    entries: Vec<PackSkillEntry>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct SkillHealthStats {
    pub runs: u32,
    pub avg_ms: f64,
    pub consecutive_failures: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RoutedPackSkill {
    pub tool_name: String,
    pub pack: String,
    pub module_name: String,
    pub description: String,
    pub risk_level: String,
    pub score: f64,
    pub params: Vec<PackParamSpec>,
    #[serde(default)]
    pub antipattern_hint: String,
    #[serde(default)]
    pub avg_ms: u64,
    #[serde(default)]
    pub consecutive_failures: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PackRouteResult {
    pub total_indexed: usize,
    pub sub_goals: Vec<String>,
    pub routed: Vec<RoutedPackSkill>,
    pub prompt_block: String,
    pub python_available: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PackExecResult {
    pub ok: bool,
    pub tool_name: String,
    pub pack: String,
    pub mem_ref: String,
    pub duration_ms: u64,
    pub summary_text: String,
    pub data_json: String,
    pub created_files: Vec<String>,
    pub error: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PipelineStepInput {
    pub tool: String,
    #[serde(default)]
    pub args_json: String,
    #[serde(default)]
    pub save_as: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PackCatalogSummary {
    pub skills_root: String,
    pub python_exe: String,
    pub total_tools: usize,
    pub packs: HashMap<String, usize>,
    pub working_memory_keys: Vec<String>,
    pub entries: Vec<PackSkillEntry>,
    #[serde(default)]
    pub health_stats: HashMap<String, SkillHealthStats>,
}

struct PackAdapterInner {
    skills_root: Option<PathBuf>,
    outputs_dir: PathBuf,
    manifest_cache_path: PathBuf,
    python_exe: Option<PathBuf>,
    entries: Vec<PackSkillEntry>,
    working_memory: HashMap<String, serde_json::Value>,
    mem_seq: usize,
    health_stats: HashMap<String, SkillHealthStats>,
}

fn record_skill_health(
    pack_state: &SkillPackState,
    tool_name: &str,
    ok: bool,
    duration_ms: u64,
) {
    if let Ok(mut guard) = pack_state.inner.lock() {
        let st = guard.health_stats.entry(tool_name.to_string()).or_default();
        st.runs = st.runs.saturating_add(1);
        let alpha = if st.runs <= 1 { 1.0 } else { 0.35 };
        st.avg_ms = st.avg_ms * (1.0 - alpha) + (duration_ms as f64) * alpha;
        if ok {
            st.consecutive_failures = 0;
        } else {
            st.consecutive_failures = st.consecutive_failures.saturating_add(1);
        }
    }
}

#[derive(Clone)]
pub struct SkillPackState {
    inner: Arc<Mutex<PackAdapterInner>>,
}

fn is_valid_skills_root(p: &Path) -> bool {
    if !p.is_dir() {
        return false;
    }
    p.join("skill_contract.py").exists()
        || p.join("search_skills").is_dir()
        || p.join("automationPc_skills").is_dir()
        || p.join("code_skills").is_dir()
        || p.join("new_skills").is_dir()
        || p.join("auto_skills").is_dir()
}

fn find_skills_root() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    // Trong `tauri dev` (debug), ưu tiên thư mục gốc proj12/skills thay vì bản copy tạm trong target/debug/skills
    if cfg!(debug_assertions) {
        if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            candidates.push(app_root.join("skills"));
            if let Some(proj12_root) = app_root.parent() {
                candidates.push(proj12_root.join("skills"));
                if let Some(ws_root) = proj12_root.parent() {
                    candidates.push(ws_root.join("proj11_AI_use_Skills").join("skills"));
                }
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("skills"));
            candidates.push(dir.join("_up_").join("skills"));
            candidates.push(dir.join("resources").join("skills"));
            if let Some(p) = dir.parent() {
                candidates.push(p.join("skills"));
            }
        }
    }
    if !cfg!(debug_assertions) {
        if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            candidates.push(app_root.join("skills"));
            if let Some(proj12_root) = app_root.parent() {
                candidates.push(proj12_root.join("skills"));
                if let Some(ws_root) = proj12_root.parent() {
                    candidates.push(ws_root.join("proj11_AI_use_Skills").join("skills"));
                }
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("skills"));
        if let Some(p) = cwd.parent() {
            candidates.push(p.join("skills"));
            if let Some(gp) = p.parent() {
                candidates.push(gp.join("skills"));
            }
        }
    }
    candidates.into_iter().find(|p| is_valid_skills_root(p))
}

fn find_python_exe(skills_root: Option<&Path>) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    // Bản release (.exe): ưu tiên Python Embeddable đóng gói kèm bộ cài đặt
    #[cfg(not(debug_assertions))]
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("python_embed").join("python.exe"));
            candidates.push(dir.join("resources").join("python_embed").join("python.exe"));
        }
    }
    if let Some(sr) = skills_root {
        if let Some(proj_root) = sr.parent() {
            candidates.push(proj_root.join(".venv").join("Scripts").join("python.exe"));
            if let Some(ws_root) = proj_root.parent() {
                candidates.push(
                    ws_root
                        .join("proj11_AI_use_Skills")
                        .join(".venv")
                        .join("Scripts")
                        .join("python.exe"),
                );
                candidates.push(ws_root.join(".venv").join("Scripts").join("python.exe"));
            }
        }
    }
    if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        if let Some(dev_proj12) = app_root.parent() {
            candidates.push(dev_proj12.join(".venv").join("Scripts").join("python.exe"));
            if let Some(dev_ws) = dev_proj12.parent() {
                candidates.push(
                    dev_ws
                        .join("proj11_AI_use_Skills")
                        .join(".venv")
                        .join("Scripts")
                        .join("python.exe"),
                );
                candidates.push(dev_ws.join(".venv").join("Scripts").join("python.exe"));
            }
        }
        candidates.push(
            app_root
                .join("src-tauri")
                .join("resources")
                .join("python_embed")
                .join("python.exe"),
        );
    }
    for cand in candidates {
        if cand.is_file() {
            return Some(cand);
        }
    }

    let mut cmd = Command::new("where.exe");
    cmd.arg("python");
    apply_no_window(&mut cmd);
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let p = PathBuf::from(line.trim());
                if p.is_file() && !line.contains("WindowsApps") {
                    return Some(p);
                }
            }
        }
    }
    None
}

fn scan_skills_fingerprint(skills_root: &Path) -> (usize, u64) {
    let mut count = 0usize;
    let mut max_mtime = 0u64;
    let Ok(packs) = std::fs::read_dir(skills_root) else {
        return (0, 0);
    };
    for pack_ent in packs.flatten() {
        let p = pack_ent.path();
        if !p.is_dir() {
            continue;
        }
        let name = pack_ent.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || name.starts_with('_') {
            continue;
        }
        if let Ok(files) = std::fs::read_dir(&p) {
            for f in files.flatten() {
                let fname = f.file_name().to_string_lossy().to_string();
                if fname.starts_with("skill_") && fname.ends_with(".py") {
                    count += 1;
                    if let Ok(meta) = f.metadata() {
                        if let Ok(mod_t) = meta.modified() {
                            if let Ok(dur) = mod_t.duration_since(UNIX_EPOCH) {
                                max_mtime = max_mtime.max(dur.as_secs());
                            }
                        }
                    }
                }
            }
        }
    }
    (count, max_mtime)
}

const PYTHON_INTROSPECT_SCRIPT: &str = r#"
import importlib.util, inspect, json, os, sys
from pathlib import Path

skills_root = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(skills_root))
entries = []

def map_ann(ann):
    s = str(ann).lower()
    if "bool" in s: return "boolean"
    if "int" in s: return "integer"
    if "float" in s: return "number"
    if "list" in s or "sequence" in s: return "array"
    if "dict" in s: return "object"
    return "string"

for pack_dir in sorted(d for d in skills_root.iterdir() if d.is_dir() and not d.name.startswith((".", "_"))):
    pack_name = pack_dir.name
    if str(pack_dir) not in sys.path:
        sys.path.insert(0, str(pack_dir))
    for fp in sorted(pack_dir.glob("skill_*.py")):
        mod_name = fp.stem
        mkey = f"duck_scan_{pack_name}_{mod_name}"
        try:
            spec = importlib.util.spec_from_file_location(mkey, fp)
            mod = importlib.util.module_from_spec(spec)
            sys.modules[mkey] = mod
            spec.loader.exec_module(mod)
        except Exception:
            continue

        tschema = getattr(mod, "TOOL_SCHEMA", None)
        exec_fn = getattr(mod, "execute", None)
        if isinstance(tschema, dict) and callable(exec_fn):
            raw_name = str(tschema.get("name") or mod_name).replace("skill_", "")
            tname = f"{raw_name}__execute"
            desc = (str(tschema.get("description") or f"Execute {mod_name}").strip().splitlines() or [""])[0][:110]
            risk = str(tschema.get("risk_level") or "safe").strip().lower()
            p_obj = tschema.get("parameters") or {}
            props = p_obj.get("properties") if isinstance(p_obj, dict) else None
            if props is None and isinstance(p_obj, dict):
                props = {k: v for k, v in p_obj.items() if k not in ("type", "required", "properties")}
            req_set = set(p_obj.get("required") or []) if isinstance(p_obj, dict) else set()
            params = []
            for pk, pv in (props or {}).items():
                if isinstance(pv, dict):
                    ptype = str(pv.get("type") or "string")
                    pdesc = str(pv.get("description") or "")[:80]
                    enums = [str(x) for x in (pv.get("enum") or [])][:30]
                    is_req = bool(pk in req_set or pv.get("required") is True)
                else:
                    ptype, pdesc, enums, is_req = "string", "", [], (pk in req_set)
                params.append({"name": pk, "param_type": ptype, "required": is_req, "description": pdesc, "enum_values": enums})
            entries.append({
                "tool_name": tname, "pack": pack_name, "module_name": mod_name,
                "description": desc, "risk_level": risk, "kind": "schema_execute",
                "class_name": "", "method_name": "execute", "params": params
            })
            continue

        for cls_name, cls_obj in inspect.getmembers(mod, inspect.isclass):
            if cls_obj.__module__ != mkey or cls_name.startswith("_"):
                continue
            for m_name, method in inspect.getmembers(cls_obj, predicate=inspect.isfunction):
                if m_name.startswith("_") or m_name not in cls_obj.__dict__:
                    continue
                tname = f"{mod_name.replace('skill_', '')}__{m_name}"
                sig = inspect.signature(method)
                params = []
                for pname, p in sig.parameters.items():
                    if pname == "self" or p.kind in (inspect.Parameter.VAR_POSITIONAL, inspect.Parameter.VAR_KEYWORD):
                        continue
                    has_def = p.default is not inspect._empty
                    params.append({
                        "name": pname,
                        "param_type": map_ann(p.annotation),
                        "required": not has_def,
                        "description": f"default={p.default}" if has_def else "",
                        "enum_values": [],
                    })
                doc = inspect.getdoc(method) or inspect.getdoc(cls_obj) or f"Call {cls_name}.{m_name}"
                desc = (doc.strip().splitlines() or [""])[0][:110]
                entries.append({
                    "tool_name": tname, "pack": pack_name, "module_name": mod_name,
                    "description": desc, "risk_level": "safe", "kind": "class_method",
                    "class_name": cls_name, "method_name": m_name, "params": params
                })

print(json.dumps(entries, ensure_ascii=False))
"#;

fn introspect_via_python(python_exe: &Path, skills_root: &Path) -> Result<Vec<PackSkillEntry>, String> {
    let mut cmd = Command::new(python_exe);
    cmd.args(["-c", PYTHON_INTROSPECT_SCRIPT, &skills_root.to_string_lossy()])
        .env("PYTHONIOENCODING", "utf-8")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);
    let out = cmd
        .output()
        .map_err(|e| format!("Không thể chạy Python quét kho skills: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let last_line = stdout
        .lines()
        .rev()
        .find(|l| l.trim_start().starts_with('['))
        .ok_or_else(|| {
            format!(
                "Python introspector không trả về danh sách JSON ({})",
                String::from_utf8_lossy(&out.stderr).chars().take(180).collect::<String>()
            )
        })?;
    serde_json::from_str::<Vec<PackSkillEntry>>(last_line.trim())
        .map_err(|e| format!("Lỗi đọc JSON kho skills: {e}"))
}

fn fallback_static_scan(skills_root: &Path) -> Vec<PackSkillEntry> {
    let mut entries = Vec::new();
    let Ok(packs) = std::fs::read_dir(skills_root) else {
        return entries;
    };
    for pack_ent in packs.flatten() {
        let p = pack_ent.path();
        if !p.is_dir() {
            continue;
        }
        let pack_name = pack_ent.file_name().to_string_lossy().to_string();
        if pack_name.starts_with('.') || pack_name.starts_with('_') {
            continue;
        }
        let Ok(files) = std::fs::read_dir(&p) else {
            continue;
        };
        for f in files.flatten() {
            let fname = f.file_name().to_string_lossy().to_string();
            if !fname.starts_with("skill_") || !fname.ends_with(".py") {
                continue;
            }
            let mod_name = fname.trim_end_matches(".py").to_string();
            let base = mod_name.trim_start_matches("skill_");
            let code = std::fs::read_to_string(f.path()).unwrap_or_default();
            let first_doc = code
                .lines()
                .find(|l| l.trim().starts_with("\"\"\""))
                .map(|l| l.trim().trim_matches('"').trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("Skill module {mod_name}"));
            entries.push(PackSkillEntry {
                tool_name: format!("{base}__execute"),
                pack: pack_name.clone(),
                module_name: mod_name,
                description: first_doc.chars().take(100).collect(),
                risk_level: "safe".to_string(),
                kind: "schema_execute".to_string(),
                class_name: String::new(),
                method_name: "execute".to_string(),
                params: Vec::new(),
            });
        }
    }
    entries
}

fn load_or_build_manifest(
    skills_root: Option<&Path>,
    python_exe: Option<&Path>,
    cache_path: &Path,
) -> Vec<PackSkillEntry> {
    let Some(sr) = skills_root else {
        return Vec::new();
    };
    let (file_count, max_mtime_sec) = scan_skills_fingerprint(sr);
    let sr_str = sr.to_string_lossy().to_string();

    if let Ok(raw) = std::fs::read_to_string(cache_path) {
        if let Ok(cached) = serde_json::from_str::<CachedPackManifest>(&raw) {
            if cached.skills_root == sr_str
                && cached.file_count == file_count
                && cached.max_mtime_sec == max_mtime_sec
                && !cached.entries.is_empty()
            {
                return cached.entries;
            }
        }
    }

    let entries = if let Some(py) = python_exe {
        introspect_via_python(py, sr).unwrap_or_else(|_| fallback_static_scan(sr))
    } else {
        fallback_static_scan(sr)
    };

    if !entries.is_empty() {
        if let Some(parent) = cache_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let manifest = CachedPackManifest {
            skills_root: sr_str,
            file_count,
            max_mtime_sec,
            entries: entries.clone(),
        };
        if let Ok(js) = serde_json::to_string(&manifest) {
            let _ = std::fs::write(cache_path, js.as_bytes());
        }
    }
    entries
}

impl SkillPackState {
    pub fn new(app_data_dir: Option<PathBuf>) -> Self {
        let skills_root = find_skills_root();
        let python_exe = find_python_exe(skills_root.as_deref());
        let base_data_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(|r| r.join("data"))
            .or(app_data_dir)
            .unwrap_or_else(|| PathBuf::from("data"));
        let _ = std::fs::create_dir_all(&base_data_dir);

        let outputs_dir = skills_root
            .as_ref()
            .and_then(|sr| sr.parent().map(|p| p.join("outputs")))
            .unwrap_or_else(|| base_data_dir.join("outputs"));
        let _ = std::fs::create_dir_all(&outputs_dir);

        let manifest_cache_path = base_data_dir.join("proj11_skills_manifest.json");
        let entries = load_or_build_manifest(
            skills_root.as_deref(),
            python_exe.as_deref(),
            &manifest_cache_path,
        );

        Self {
            inner: Arc::new(Mutex::new(PackAdapterInner {
                skills_root,
                outputs_dir,
                manifest_cache_path,
                python_exe,
                entries,
                working_memory: HashMap::new(),
                mem_seq: 0,
                health_stats: HashMap::new(),
            })),
        }
    }
}

// ============================================================================
// Sub-Goal Multi-Cluster BM25 + Domain Hints + OS-Affinity Router (Pure Rust)
// ============================================================================

fn split_sub_goals(query: &str) -> Vec<String> {
    let norm = normalize_vi_ascii(query);
    let mut chunks = vec![norm];
    for sep in [" sau do ", " roi ", " tiep theo ", "; "] {
        let mut next = Vec::new();
        for ch in chunks {
            for part in ch.split(sep) {
                let t = part.trim();
                if t.len() >= 3 {
                    next.push(t.to_string());
                }
            }
        }
        chunks = next;
    }
    chunks.truncate(4);
    if chunks.is_empty() {
        vec![normalize_vi_ascii(query)]
    } else {
        chunks
    }
}

fn has_linux_context(norm_query: &str) -> bool {
    [
        "linux", "ubuntu", "debian", "wsl", "systemd", "systemctl", "nginx", "ufw",
        "crontab", "journalctl", "journald", "sshd", "tailscale", "wireguard", "chmod",
        "chown", "rsync", "lsblk", "ttyusb", "i2c",
    ]
    .iter()
    .any(|kw| norm_query.contains(kw))
}

fn domain_hint_bonus(tool_prefix: &str, norm_goal: &str) -> f64 {
    let hints: &[(&str, &[&str], f64)] = &[
        ("datetime_client", &["may gio", "thoi gian", "thuoi gian", "hom nay", "thu may", "ngay thang", "timezone"], 5.5),
        ("calculator", &["tinh toan", "phan tram", "bao nhieu", "cong tru", "calculate"], 4.8),
        ("gmail_imap_smtp", &["gmail", "hop thu", "inbox", "doc mail", "gui mail", "email"], 5.2),
        ("browser_cdp_controller", &["chrome", "cdp", "9222", "gmail", "auto login", "dang nhap web"], 5.0),
        ("google_workspace_web", &["google sheet", "gg sheet", "google doc", "google drive", "sheets.new"], 5.8),
        ("zalo_desktop", &["zalo", "nhan zalo", "gui tin zalo"], 5.5),
        ("chart_visualizer", &["bieu do", "do thi", "ve chart", "plot", "matplotlib"], 5.0),
        ("smart_file_ops", &["tim file", "doi ten hang loat", "recycle bin", "sap xep thu muc", "file o desktop", "desktop"], 4.4),
        ("document_analyzer", &["pdf", "xlsx", "excel", "csv", "bang du lieu", "phan tich file", "file doanh thu", "doanh thu", "doc file"], 5.0),
        ("report_exporter", &["xuat file", "bao cao", "export", "tao file excel"], 4.5),
        ("binance_crypto_client", &["btc", "eth", "sol", "crypto", "binance", "coin"], 4.8),
        ("frankfurter_forex_client", &["ty gia", "usd", "vnd", "eur", "jpy", "ngoai te", "forex"], 5.0),
        ("vn_finance_client", &["gia vang", "sjc", "ty gia vcb", "vietcombank", "co phieu", "chung khoan", "vnindex", "vn30", "tai chinh vn", "vang sjc"], 5.5),
        ("vn_calendar_utility", &["lich am", "am lich", "ngay am", "can chi", "ngay le", "tet nguyen dan", "lich van nien", "trung thu", "gio to"], 5.6),
        ("media_metadata_client", &["phim", "movie", "tv show", "lich chieu", "podcast", "sach", "book", "openlibrary", "tvmaze"], 5.2),
        ("dictionary_language_client", &["tu dien", "dictionary", "tra tu", "phien am", "ipa", "dong nghia", "synonym", "dich tieng anh", "hoc tu vung", "flashcard"], 5.3),
        ("sports_schedule_client", &["bong da", "football", "soccer", "ngoai hang anh", "premier league", "champions league", "la liga", "lich thi dau", "bang xep hang", "ty so"], 5.5),
        ("recipe_nutrition_client", &["cong thuc nau an", "mon an", "recipe", "dinh duong", "calo", "calories", "nutrition", "thuc don", "meal"], 5.3),
        ("rss_feed_reader", &["rss", "tin tuc", "bao chi", "vnexpress", "doc bao", "feed", "news"], 5.2),
        ("hacker_news_api_client", &["hacker news", "hackernews", "hn", "tin cong nghe", "tech news"], 5.2),
        ("wikipedia_api_client", &["wikipedia", "wiki", "bach khoa", "tra cuu kien thuc"], 5.2),
        ("huggingface_api_client", &["huggingface", "hugging face", "hf model", "mo hinh ai"], 5.2),
        ("pypi_api_client", &["pypi", "python package", "thu vien python", "pip"], 5.0),
        ("ip_geolocation_client", &["ip geolocation", "tra cuu ip", "dinh vi ip", "dia chi ip", "ip lookup", "public ip"], 5.2),
        ("openstreetmap_api_client", &["openstreetmap", "osm", "toa do", "ban do", "tim dia diem", "geocode"], 5.0),
        ("qr_barcode_utility", &["qr code", "ma qr", "tao qr", "barcode", "wifi qr", "vcard"], 5.0),
        ("open_meteo_weather_client", &["thoi tiet", "weather", "nhiet do", "do am", "du bao mua", "du bao thoi tiet", "ap suat", "chi so uv"], 5.4),
        ("system_monitor", &["hieu nang", "phan cung", "giam sat he thong", "cpu", "ram", "psutil", "tien trinh"], 5.0),
        ("network_wifi_manager", &["wifi", "wi-fi", "mang", "ip", "ping", "ssid", "ket noi mang"], 4.8),
        ("bluetooth_usb_devices", &["bluetooth", "usb", "thiet bi", "may in", "o cung ngoai"], 4.8),
        ("daily_pc_briefing", &["tong quan pc", "kiem tra may", "suc khoe may", "briefing"], 4.6),
        ("http_api_tester", &["test api", "kiem tra api", "health check", "ping web", "uptime"], 4.8),
        ("arxiv_api_client", &["arxiv", "bai bao khoa hoc", "paper", "preprint"], 5.0),
        ("github_api_client", &["github", "repository", "repo", "open source"], 4.6),
        ("docker_local_manager", &["docker", "container", "compose"], 5.2),
        ("office_com_excel", &["excel", "com excel", "sheet"], 4.2),
        ("youtube_web_controller", &["youtube", "phu de youtube", "transcript"], 4.5),
        ("xskt_scraper", &["xo so", "xskt", "ket qua xo so", "xsmb", "xsmn", "xsmt", "vietlott", "loto", "so xo"], 5.5),
        ("zingmp3_crawler", &["zingmp3", "zing mp3", "bxh nhac"], 5.5),
        ("code_repo_context", &["repo map", "cau truc repo", "so do code", "outline", "doc file code", "ngu canh code", "tom tat code"], 5.0),
        ("code_fast_search", &["grep", "tim code", "tim ham", "search code", "find symbol", "tim file code"], 5.0),
        ("code_patch_editor", &["patch", "sua code", "diff apply", "sua file code", "cap nhat code"], 5.0),
        ("code_template_library", &["mau code", "template", "boilerplate", "scaffold", "tim mau", "khoi tao du an", "starter", "duckui"], 5.0),
        ("code_quality_verify", &["lint", "syntax", "kiem tra cu phap", "pytest", "chay test", "unit test", "audit code", "bao mat code"], 5.0),
        ("code_shell_runner", &["chay lenh", "detect stack", "kiem tra port", "npm run", "build project"], 4.8),
        ("code_git_ops", &["git status", "git diff", "git log", "commit", "branch"], 4.8),
        ("win_acl_symlink_ops", &["icacls", "acl", "symlink", "mklink", "phan quyen file", "attrib"], 4.8),
        ("win_cmd_batch_orchestrator", &["batch", ".bat", "cmd step", "chay lenh cmd"], 4.6),
        ("win_defender_exclusions", &["defender", "windows defender", "exclusion", "quet virus"], 5.0),
        ("win_desktop_control_macros", &["macro", "click toa do", "desktop macro"], 4.6),
        ("win_drive_smb_mount", &["smb", "map o dia", "net use", "mount iso", "chia se thu muc"], 5.0),
        ("win_env_path_manager", &["bien moi truong", "env var", "path windows", "setx"], 5.0),
        ("win_event_log_auditor", &["event log", "event viewer", "nhat ky loi windows", "crash log", "bsod"], 5.0),
        ("win_file_crud_pro", &["tao cay thu muc", "batch rename", "doi ten hang loat", "soft delete", "patch file"], 4.6),
        ("win_file_lock_resolver", &["file lock", "file bi khoa", "khong xoa duoc file", "handle lock"], 5.2),
        ("win_firewall_port_guard", &["firewall", "tuong lua", "mo cong", "chan cong", "port owner", "netstat"], 5.2),
        ("win_hardware_health_probe", &["smart disk", "nvidia-smi", "nhiet do gpu", "suc khoe o cung", "hardware health"], 5.0),
        ("win_hosts_proxy_manager", &["file hosts", "etc/hosts", "hosts windows", "proxy windows"], 5.2),
        ("win_lan_wol_scanner", &["wake on lan", "wol", "arp", "quet mang lan", "thiet bi mang lan"], 5.2),
        ("win_network_diagnostics_pro", &["ipconfig", "ping", "tracert", "kiem tra mang", "network diag"], 4.8),
        ("win_powershell_pipeline_pro", &["powershell", "cim query", "get-ciminstance", "ps pipeline"], 4.6),
        ("win_process_watchdog", &["watchdog", "giam sat tien trinh", "tu dong khoi dong lai app", "tasklist"], 4.8),
        ("win_registry_crud_safe", &["registry", "regedit", "hklm", "hkcu", "reg export"], 5.2),
        ("win_remote_worker_client", &["remote worker", "may tram", "worker client"], 4.8),
        ("win_task_automation_crud", &["schtasks", "task scheduler", "hen gio chay", "lich trinh windows"], 5.0),
        ("win_trigger_rule_engine", &["trigger rule", "luat tu dong", "rule engine"], 4.6),
        ("win_user_session_control", &["user session", "khoa may", "logoff", "whoami", "phien dang nhap"], 4.8),
        ("win_virtual_desktop_snap", &["virtual desktop", "man hinh ao", "chia cua so", "snap window"], 5.0),
        ("win_vpn_tailscale_control", &["tailscale", "vpn", "ket noi vpn", "ngat vpn"], 5.2),
        ("win_wsl_bridge", &["wsl", "ubuntu wsl", "wslpath", "chay lenh wsl"], 5.2),
        ("chrome_auth_session_vault", &["storage_state", "chrome cookie", "session vault", "luu phien dang nhap"], 5.0),
        ("chrome_bookmarks_history_query", &["bookmark chrome", "lich su chrome", "chrome history", "dau trang chrome"], 5.2),
        ("chrome_canvas_vision_driver", &["canvas web", "webgl", "flutter web", "tradingview"], 5.0),
        ("chrome_cdp_pipeline_runner", &["cdp pipeline", "devtools pipeline", "chuoi lenh cdp"], 4.8),
        ("chrome_cdp_session_bridge", &["cdp", "chrome devtools", "remote debugging", "9222", "ket noi chrome"], 5.2),
        ("chrome_console_error_auditor", &["console error", "loi console chrome", "exception web", "runtime exception"], 5.0),
        ("chrome_device_viewport_emulator", &["viewport", "gia lap mobile", "user-agent", "responsive chrome"], 4.8),
        ("chrome_dialog_target_router", &["iframe", "popup chrome", "js dialog", "alert confirm prompt"], 4.8),
        ("chrome_extension_manager", &["chrome extension", "tien ich chrome", "manifest mv3", "manifest.json chrome"], 5.0),
        ("chrome_har_perf_analyzer", &["har file", ".har", "phan tich har", "waterfall mang"], 5.2),
        ("chrome_react_interaction_builder", &["react input", "nextjs dom", "runtime.evaluate", "dien form react"], 4.8),
        ("chrome_stealth_humanizer", &["stealth chrome", "chong bot", "fingerprint", "humanizer"], 4.8),
        ("web_api_endpoint_extractor", &["xhr", "fetch api", "tim api an", "trich xuat api web"], 5.0),
        ("web_auth_handover_checkpoint", &["hitl", "webauthn", "passkey", "ban giao dang nhap", "checkpoint auth"], 4.8),
        ("web_auth_waf_detector", &["waf", "cloudflare block", "session expired", "het phien dang nhap"], 5.0),
        ("web_form_state_recorder", &["form macro", "ghi thao tac web", "macro trinh duyet"], 4.8),
        ("web_graphql_ws_monitor", &["graphql", "websocket", "sse traffic", "giam sat graphql"], 5.0),
        ("web_markdown_article_clipper", &["html sang markdown", "clip bai viet", "article clipper", "trich bai bao"], 5.0),
        ("web_monitor_alert_scheduler", &["theo doi trang web", "web monitor", "canh bao thay doi web"], 5.0),
        ("web_nextjs_spa_state_extractor", &["__next_data__", "nextjs state", "nuxt state", "remix state", "hydrated state"], 5.2),
        ("web_oauth_callback_listener", &["oauth2", "oidc", "pkce", "oauth callback"], 5.0),
        ("web_synthetic_check_engine", &["synthetic check", "kiem thu web tu dong", "web assertion"], 4.8),
        ("web_totp_mfa_helper", &["totp", "mfa", "ma 2fa", "otp 6 so", "authenticator"], 5.2),
        ("web_virtual_list_merger", &["virtual list", "infinite scroll", "gop danh sach ao"], 4.8),
        ("web_visual_diff_comparator", &["visual diff", "so sanh dom", "dom snapshot", "khac biet giao dien"], 5.0),
        ("web_vitals_ssl_sla_auditor", &["web vitals", "ssl cert", "chung chi ssl", "sla web", "bao mat web"], 5.2),
        ("web_search", &["tim kiem", "search", "tin moi", "tra cuu"], 2.2),
    ];
    for (prefix, kws, boost) in hints {
        if tool_prefix.contains(prefix) && kws.iter().any(|k| norm_goal.contains(k)) {
            return *boost;
        }
    }
    0.0
}

/// Intra-Tool Dynamic Schema Slicing: trim mega-skill action enums (>= 5) to query-relevant actions
fn slice_params_for_query(params: &[PackParamSpec], q_tokens: &HashSet<String>) -> Vec<PackParamSpec> {
    params
        .iter()
        .map(|p| {
            if p.name == "action" && p.enum_values.len() >= 6 && !q_tokens.is_empty() {
                let mut matched: Vec<String> = p
                    .enum_values
                    .iter()
                    .filter(|act| {
                        let act_toks = tokenize_vi_set(act);
                        !q_tokens.is_disjoint(&act_toks)
                    })
                    .cloned()
                    .collect();
                if matched.len() >= 2 {
                    for fallback in &p.enum_values {
                        if matched.len() >= 6 {
                            break;
                        }
                        if !matched.contains(fallback) {
                            matched.push(fallback.clone());
                        }
                    }
                    let mut cloned = p.clone();
                    cloned.enum_values = matched;
                    return cloned;
                }
            }
            p.clone()
        })
        .collect()
}

pub fn route_entries_bm25(
    entries: &[PackSkillEntry],
    query: &str,
    top_k: usize,
) -> (Vec<String>, Vec<(f64, PackSkillEntry)>) {
    if entries.is_empty() || query.trim().is_empty() {
        return (Vec::new(), Vec::new());
    }
    let full_norm = normalize_vi_ascii(query);
    let linux_ok = has_linux_context(&full_norm);
    let sub_goals = split_sub_goals(query);

    // Pre-tokenize documents, compute IDF, and build 128-dim Hybrid Semantic Vectors
    let n_docs = entries.len() as f64;
    let mut df: HashMap<String, usize> = HashMap::new();
    let mut doc_tokens: Vec<HashSet<String>> = Vec::with_capacity(entries.len());
    let mut doc_vecs: Vec<[f32; 128]> = Vec::with_capacity(entries.len());

    for e in entries {
        let param_names: Vec<&str> = e.params.iter().map(|p| p.name.as_str()).collect();
        let enum_txt: Vec<String> = e
            .params
            .iter()
            .flat_map(|p| p.enum_values.iter().cloned())
            .collect();
        let corpus = format!(
            "{} {} {} {} {} {}",
            e.tool_name.replace("__", " ").replace('_', " "),
            e.pack,
            e.module_name,
            e.description,
            param_names.join(" "),
            enum_txt.join(" ")
        );
        let toks = tokenize_vi_set(&corpus);
        for t in &toks {
            *df.entry(t.clone()).or_insert(0) += 1;
        }
        doc_tokens.push(toks);
        doc_vecs.push(embed_text_128(&corpus));
    }

    let per_goal_quota = (top_k.max(4) / sub_goals.len().max(1)).max(2);
    let mut best_scores: HashMap<String, f64> = HashMap::new();

    for goal in &sub_goals {
        let g_toks = tokenize_vi_set(goal);
        let g_vec = embed_text_128(goal);
        let mut goal_ranked: Vec<(usize, f64)> = Vec::new();

        for (idx, e) in entries.iter().enumerate() {
            // OS-Affinity Guard: suppress linux_* skills on Windows unless query explicitly mentions Linux/DevOps
            if (e.pack == "automationLinux_skills" || e.module_name.starts_with("skill_linux_")) && !linux_ok {
                continue;
            }
            let prefix = e.tool_name.split("__").next().unwrap_or(&e.tool_name);
            let mut score = domain_hint_bonus(prefix, goal);

            for qt in &g_toks {
                if doc_tokens[idx].contains(qt) {
                    let doc_freq = (*df.get(qt).unwrap_or(&1)) as f64;
                    let idf = ((n_docs - doc_freq + 0.5) / (doc_freq + 0.5) + 1.0).ln();
                    score += idf * 1.65;
                }
            }
            // Hybrid Semantic Vector Cosine Boost (bridges bilingual synonyms even with 0 keyword overlap)
            let sem_sim = cosine_sim_128(&g_vec, &doc_vecs[idx]).max(0.0) as f64;
            if sem_sim >= 0.24 {
                score += sem_sim * 5.2;
            }
            if score > 0.4 && e.pack == "auto_skills" {
                score += 1.8;
            } else if score > 0.4
                && (e.pack == "automationPc_skills_2" || e.pack == "automationWeb_skills_2")
            {
                // Prefer newer v2 automation packs over overlapping v1 packs
                score += 0.55;
            }
            if score > 0.4 {
                goal_ranked.push((idx, score));
            }
        }

        goal_ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        for (rank_pos, (idx, sc)) in goal_ranked.into_iter().take(per_goal_quota + 2).enumerate() {
            let bonus = if rank_pos < per_goal_quota { 0.8 } else { 0.0 };
            let entry_sc = best_scores.entry(entries[idx].tool_name.clone()).or_insert(0.0);
            if sc + bonus > *entry_sc {
                *entry_sc = sc + bonus;
            }
        }
    }

    let mut combined: Vec<(f64, PackSkillEntry)> = entries
        .iter()
        .filter_map(|e| best_scores.get(&e.tool_name).map(|sc| (*sc, e.clone())))
        .collect();
    combined.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));

    // Deduplicate overlapping v1/v2 PC & Web automation tools by canonical function stem
    let mut seen_stems: HashSet<String> = HashSet::new();
    let mut deduped: Vec<(f64, PackSkillEntry)> = Vec::with_capacity(combined.len());
    for (sc, entry) in combined {
        let is_pc_or_web = entry.pack.starts_with("automationPc_skills")
            || entry.pack.starts_with("automationWeb_skills");
        if is_pc_or_web {
            let family = if entry.pack.starts_with("automationPc_skills") { "pc" } else { "web" };
            let fn_part = entry
                .tool_name
                .split("__")
                .last()
                .unwrap_or(&entry.tool_name);
            let stem_fn = fn_part
                .trim_end_matches("_v2")
                .trim_end_matches("_v1")
                .to_lowercase();
            let dedup_key = format!("{}:{}", family, stem_fn);
            if !seen_stems.insert(dedup_key) {
                continue;
            }
        }
        deduped.push((sc, entry));
    }
    deduped.truncate(top_k.clamp(2, 14));
    (sub_goals, deduped)
}

#[tauri::command]
pub fn pack_get_catalog(pack_state: State<'_, SkillPackState>) -> Result<PackCatalogSummary, String> {
    let guard = pack_state.inner.lock().map_err(|e| e.to_string())?;
    let mut packs: HashMap<String, usize> = HashMap::new();
    for e in &guard.entries {
        *packs.entry(e.pack.clone()).or_insert(0) += 1;
    }
    let mut wm_keys: Vec<String> = guard.working_memory.keys().cloned().collect();
    wm_keys.sort();
    Ok(PackCatalogSummary {
        skills_root: guard
            .skills_root
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        python_exe: guard
            .python_exe
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        total_tools: guard.entries.len(),
        packs,
        working_memory_keys: wm_keys,
        entries: guard.entries.clone(),
        health_stats: guard.health_stats.clone(),
    })
}

#[tauri::command]
pub fn pack_reload_catalog(pack_state: State<'_, SkillPackState>) -> Result<PackCatalogSummary, String> {
    reset_warm_python_worker();
    let mut guard = pack_state.inner.lock().map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&guard.manifest_cache_path);
    guard.skills_root = find_skills_root();
    guard.python_exe = find_python_exe(guard.skills_root.as_deref());
    guard.entries = load_or_build_manifest(
        guard.skills_root.as_deref(),
        guard.python_exe.as_deref(),
        &guard.manifest_cache_path,
    );
    drop(guard);
    pack_get_catalog(pack_state)
}

#[tauri::command]
pub fn pack_route_skills(
    pack_state: State<'_, SkillPackState>,
    mem_state: State<'_, MemoryState>,
    query: String,
    top_k: Option<usize>,
) -> Result<PackRouteResult, String> {
    let guard = pack_state.inner.lock().map_err(|e| e.to_string())?;
    let total_indexed = guard.entries.len();
    let python_available = guard.python_exe.is_some();
    let k = top_k.unwrap_or(6).clamp(2, 12);

    let (sub_goals, mut ranked) = route_entries_bm25(&guard.entries, &query, k);
    // Apply health penalty for skills failing repeatedly so broken skills rank lower automatically
    for (score, entry) in &mut ranked {
        if let Some(st) = guard.health_stats.get(&entry.tool_name) {
            if st.consecutive_failures >= 2 {
                let penalty = (st.consecutive_failures as f64 * 1.1).min(3.5);
                *score = (*score - penalty).max(0.1);
            }
        }
    }
    ranked.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let q_tokens = tokenize_vi_set(&query);
    let tool_names: Vec<String> = ranked.iter().map(|(_, e)| e.tool_name.clone()).collect();

    let mut antipattern_map: HashMap<String, String> = HashMap::new();
    if let Ok(mguard) = mem_state.inner.lock() {
        if let Some(db) = mguard.as_ref() {
            for ap in read_antipatterns_for_tools(db, &tool_names) {
                antipattern_map
                    .entry(ap.tool_name.clone())
                    .or_insert(ap.lesson);
            }
        }
    }

    let mut routed = Vec::new();
    let mut prompt_lines = Vec::new();
    if !ranked.is_empty() && python_available {
        prompt_lines.push(format!(
            "KHO SKILL PROJ11 ({} tools san sang - da dinh tuyen BM25 Top-{} sat nhat voi yeu cau):",
            total_indexed,
            ranked.len()
        ));
    }

    for (score, entry) in ranked {
        let sliced_params = slice_params_for_query(&entry.params, &q_tokens);
        let ap_hint = antipattern_map.get(&entry.tool_name).cloned().unwrap_or_default();

        if python_available {
            let p_desc: Vec<String> = sliced_params
                .iter()
                .take(8)
                .map(|p| {
                    let req = if p.required { "*" } else { "" };
                    if !p.enum_values.is_empty() {
                        format!("{}{}:[{}]", p.name, req, p.enum_values.join("|"))
                    } else {
                        format!("{}{}:{}", p.name, req, p.param_type)
                    }
                })
                .collect();
            let mut line = format!(
                "- `{}` ({}): {} | Params: {{{}}}",
                entry.tool_name,
                entry.pack,
                entry.description,
                p_desc.join(", ")
            );
            if !ap_hint.is_empty() {
                line.push_str(&format!(" | [LUU Y: {}]", ap_hint));
            }
            prompt_lines.push(line);
        }

        let health = guard.health_stats.get(&entry.tool_name);
        let avg_ms = health.map(|h| h.avg_ms.round() as u64).unwrap_or(0);
        let consecutive_failures = health.map(|h| h.consecutive_failures).unwrap_or(0);
        routed.push(RoutedPackSkill {
            tool_name: entry.tool_name,
            pack: entry.pack,
            module_name: entry.module_name,
            description: entry.description,
            risk_level: entry.risk_level,
            score: (score * 100.0).round() / 100.0,
            params: sliced_params,
            antipattern_hint: ap_hint,
            avg_ms,
            consecutive_failures,
        });
    }

    if !routed.is_empty() && python_available {
        if !guard.working_memory.is_empty() {
            let mut keys: Vec<&String> = guard.working_memory.keys().collect();
            keys.sort();
            prompt_lines.push(format!(
                "Working Memory dang luu: {} (co the truyen thang \"$mem_1\" vao tham so buoc sau).",
                keys.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")
            ));
        }
        prompt_lines.push(
            "Cach goi Skill Pack: [TOOL:pack_skill:{\"tool\":\"<tool_name>\",\"args\":{...}}] hoac chay chuoi nhieu buoc: [TOOL:pack_pipeline:{\"steps\":[{\"tool\":\"...\",\"args\":{...}}]}] hoac tim them tu 209 tools: [TOOL:discover_tools:{\"query\":\"...\"}]".to_string(),
        );
    }

    Ok(PackRouteResult {
        total_indexed,
        sub_goals,
        routed,
        prompt_block: if prompt_lines.is_empty() {
            String::new()
        } else {
            format!("\n{}", prompt_lines.join("\n"))
        },
        python_available,
    })
}

/// 0ms Working Memory `$mem_N` Substitution + Fuzzy Synonym Parameter Repair
fn resolve_and_repair_args(
    raw_args: serde_json::Value,
    spec_params: &[PackParamSpec],
    working_mem: &HashMap<String, serde_json::Value>,
) -> serde_json::Value {
    fn subst_mem(val: serde_json::Value, wm: &HashMap<String, serde_json::Value>) -> serde_json::Value {
        match val {
            serde_json::Value::String(s) => {
                let trimmed = s.trim();
                if trimmed.starts_with("$mem_") {
                    if let Some(found) = wm.get(trimmed) {
                        return found.clone();
                    }
                }
                serde_json::Value::String(s)
            }
            serde_json::Value::Array(arr) => {
                serde_json::Value::Array(arr.into_iter().map(|x| subst_mem(x, wm)).collect())
            }
            serde_json::Value::Object(map) => {
                let mut next = serde_json::Map::new();
                for (k, v) in map {
                    next.insert(k, subst_mem(v, wm));
                }
                serde_json::Value::Object(next)
            }
            other => other,
        }
    }

    let substituted = subst_mem(raw_args, working_mem);
    let serde_json::Value::Object(mut obj) = substituted else {
        return serde_json::json!({});
    };

    if spec_params.is_empty() {
        return serde_json::Value::Object(obj);
    }

    let known_names: HashSet<String> = spec_params.iter().map(|p| p.name.clone()).collect();
    let synonyms: &[(&[&str], &[&str])] = &[
        (&["sheet_name", "doc_name", "name", "heading"], &["title"]),
        (&["file_path", "filepath", "filename", "file", "target_path"], &["path", "input_path", "output_path"]),
        (&["q", "keyword", "keywords", "search_query", "term"], &["query"]),
        (&["link", "target_url", "page_url", "uri"], &["url"]),
        (&["max_items", "top_k", "count", "num_results"], &["limit", "max_results"]),
        (&["msg", "body", "content", "text_body"], &["message", "text"]),
        (&["recipient", "email", "receiver"], &["to", "to_email", "contact"]),
    ];

    let keys_snapshot: Vec<String> = obj.keys().cloned().collect();
    for given_key in keys_snapshot {
        if known_names.contains(&given_key) {
            continue;
        }
        let low = given_key.to_ascii_lowercase();
        let mut mapped_target: Option<String> = None;
        for (src_aliases, dst_candidates) in synonyms {
            if src_aliases.contains(&low.as_str()) {
                for cand in *dst_candidates {
                    if known_names.contains(*cand) && !obj.contains_key(*cand) {
                        mapped_target = Some((*cand).to_string());
                        break;
                    }
                }
            }
        }
        if let Some(target_key) = mapped_target {
            if let Some(v) = obj.remove(&given_key) {
                obj.insert(target_key, v);
            }
        }
    }

    serde_json::Value::Object(obj)
}

const PYTHON_WARM_WORKER: &str = r#"
import contextlib, importlib.util, inspect, json, os, sys, traceback
from pathlib import Path

skills_root = Path(sys.argv[1]).resolve()
outputs_dir = Path(sys.argv[2]).resolve()
outputs_dir.mkdir(parents=True, exist_ok=True)
if str(skills_root) not in sys.path:
    sys.path.insert(0, str(skills_root))

mod_cache = {}
orig_stdout = sys.stdout

def run_job(job):
    pack_name = job["pack"]
    mod_name = job["module_name"]
    kind = job["kind"]
    cls_name = job.get("class_name") or ""
    method_name = job.get("method_name") or ""
    args = job.get("args") or {}

    pack_dir = skills_root / pack_name
    if str(pack_dir) not in sys.path:
        sys.path.insert(0, str(pack_dir))

    before_files = {p.name: p.stat().st_mtime for p in outputs_dir.glob("*") if p.is_file()}
    fp = pack_dir / f"{mod_name}.py"
    mtime = fp.stat().st_mtime if fp.exists() else 0.0
    mkey = f"duck_warm_{pack_name}_{mod_name}"

    cached = mod_cache.get(mkey)
    if cached and cached[0] == mtime:
        mod = cached[1]
    else:
        spec = importlib.util.spec_from_file_location(mkey, fp)
        mod = importlib.util.module_from_spec(spec)
        sys.modules[mkey] = mod
        spec.loader.exec_module(mod)
        mod_cache[mkey] = (mtime, mod)

    with contextlib.redirect_stdout(sys.stderr):
        if kind == "schema_execute":
            fn = getattr(mod, "execute")
            sig = inspect.signature(fn)
            has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
            call_args = args if has_varkw else {k: v for k, v in args.items() if k in sig.parameters}
            res = fn(**call_args)
        else:
            cls_ref = getattr(mod, cls_name)
            init_sig = inspect.signature(cls_ref.__init__)
            inst = cls_ref(output_dir=str(outputs_dir)) if "output_dir" in init_sig.parameters else cls_ref()
            fn = getattr(inst, method_name)
            sig = inspect.signature(fn)
            has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
            call_args = args if has_varkw else {k: v for k, v in args.items() if k in sig.parameters}
            res = fn(**call_args)

    created = []
    for p in outputs_dir.glob("*"):
        if p.is_file() and (p.name not in before_files or p.stat().st_mtime > before_files[p.name]):
            created.append(str(p))

    if isinstance(res, str):
        _s = res.strip()
        if (_s.startswith("{") and _s.endswith("}")) or (_s.startswith("[") and _s.endswith("]")):
            try:
                res = json.loads(_s)
            except Exception:
                pass

    if isinstance(res, dict) and "ok" in res:
        ok_flag = bool(res.get("ok"))
        payload = res.get("data", res)
        err_txt = str(res.get("error") or "")
    else:
        ok_flag = True
        payload = res
        err_txt = ""

    return {"ok": ok_flag, "data": payload, "created_files": created, "error": err_txt}

for raw_line in sys.stdin:
    line = raw_line.strip()
    if not line:
        continue
    if line == "__QUIT__":
        break
    try:
        job = json.loads(line)
        out = run_job(job)
    except Exception as exc:
        out = {
            "ok": False,
            "data": None,
            "created_files": [],
            "error": f"{type(exc).__name__}: {exc}",
            "traceback": traceback.format_exc()[-600:],
        }
    orig_stdout.write("__DUCK_WARM_RES__" + json.dumps(out, ensure_ascii=False, default=str) + "\n")
    orig_stdout.flush()
"#;

const SKILL_EXEC_TIMEOUT_SECS: u64 = 28;

struct WarmPythonWorker {
    child: Child,
    stdin: ChildStdin,
    rx: mpsc::Receiver<String>,
    skills_root: PathBuf,
    python_exe: PathBuf,
    last_used: Instant,
}

const WARM_POOL_SIZE: usize = 4;

struct WarmWorkerPoolState {
    idle: Vec<WarmPythonWorker>,
    active: usize,
    generation: u64,
}

static WARM_PY_POOL: OnceLock<Arc<(Mutex<WarmWorkerPoolState>, Condvar)>> = OnceLock::new();

fn warm_py_pool() -> &'static Arc<(Mutex<WarmWorkerPoolState>, Condvar)> {
    WARM_PY_POOL.get_or_init(|| {
        Arc::new((
            Mutex::new(WarmWorkerPoolState {
                idle: Vec::with_capacity(WARM_POOL_SIZE),
                active: 0,
                generation: 0,
            }),
            Condvar::new(),
        ))
    })
}

pub fn reset_warm_python_worker() {
    let pool = warm_py_pool();
    let drained = if let Ok(mut guard) = pool.0.lock() {
        guard.generation = guard.generation.wrapping_add(1);
        std::mem::take(&mut guard.idle)
    } else {
        Vec::new()
    };
    pool.1.notify_all();
    for mut w in drained {
        let _ = w.stdin.write_all(b"__QUIT__\n");
        let _ = w.stdin.flush();
        let _ = w.child.kill();
        let _ = w.child.wait();
    }
}

fn spawn_warm_python_worker(
    python_exe: &Path,
    skills_root: &Path,
    outputs_dir: &Path,
) -> Option<WarmPythonWorker> {
    let mut cmd = Command::new(python_exe);
    cmd.args([
        "-u",
        "-c",
        PYTHON_WARM_WORKER,
        &skills_root.to_string_lossy(),
        &outputs_dir.to_string_lossy(),
    ])
    .current_dir(skills_root.parent().unwrap_or(skills_root))
    .env("PYTHONIOENCODING", "utf-8")
    .env_remove("GEMINI_API_KEY")
    .env_remove("GEMINI_API_KEYS")
    .env_remove("GROQ_API_KEY")
    .env_remove("GROQ_API_KEYS")
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .stderr(Stdio::null());
    for mail_var in ["GMAIL_USER", "GMAIL_APP_PASSWORD"] {
        if let Some(v) = read_env_value(mail_var) {
            cmd.env(mail_var, v);
        }
    }
    apply_no_window(&mut cmd);

    let mut child = cmd.spawn().ok()?;
    let stdin = child.stdin.take()?;
    let child_stdout = child.stdout.take()?;
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || {
        let mut reader = BufReader::new(child_stdout);
        loop {
            let mut buf = String::new();
            match reader.read_line(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    if tx.send(buf).is_err() {
                        break;
                    }
                }
            }
        }
    });
    Some(WarmPythonWorker {
        child,
        stdin,
        rx,
        skills_root: skills_root.to_path_buf(),
        python_exe: python_exe.to_path_buf(),
        last_used: Instant::now(),
    })
}

fn try_execute_via_warm_worker(
    python_exe: &Path,
    skills_root: &Path,
    outputs_dir: &Path,
    entry: &PackSkillEntry,
    repaired_args: &serde_json::Value,
) -> Option<serde_json::Value> {
    let pool = warm_py_pool();
    let deadline = Instant::now() + Duration::from_secs(SKILL_EXEC_TIMEOUT_SECS);
    let mut leased_worker: Option<WarmPythonWorker> = None;
    let worker_gen: u64;

    // 1. Acquire an idle worker or reserve a pool slot under the lock
    {
        let mut guard = pool.0.lock().ok()?;
        loop {
            let mut found: Option<WarmPythonWorker> = None;
            while let Some(mut cand) = guard.idle.pop() {
                let expired = cand.last_used.elapsed().as_secs() > 300;
                let exited = cand.child.try_wait().ok().flatten().is_some();
                let path_changed = cand.skills_root != skills_root || cand.python_exe != python_exe;
                if expired || exited || path_changed {
                    let _ = cand.child.kill();
                    let _ = cand.child.wait();
                } else {
                    found = Some(cand);
                    break;
                }
            }
            if let Some(w) = found {
                guard.active += 1;
                worker_gen = guard.generation;
                leased_worker = Some(w);
                break;
            }
            if guard.active < WARM_POOL_SIZE {
                guard.active += 1;
                worker_gen = guard.generation;
                break;
            }
            let rem = deadline.saturating_duration_since(Instant::now());
            if rem.is_zero() {
                return Some(serde_json::json!({
                    "ok": false,
                    "data": null,
                    "created_files": [],
                    "error": format!("Tất cả {} Python worker đang bận quá {}s.", WARM_POOL_SIZE, SKILL_EXEC_TIMEOUT_SECS)
                }));
            }
            guard = match pool.1.wait_timeout(guard, rem) {
                Ok((g, _)) => g,
                Err(_) => return None,
            };
        }
    }

    // Helper to return or release the pool slot
    let release_slot = |worker_opt: Option<WarmPythonWorker>| {
        let pool_ref = warm_py_pool();
        let mut to_kill = worker_opt;
        if let Ok(mut guard) = pool_ref.0.lock() {
            if let Some(w) = to_kill.take() {
                if guard.generation == worker_gen && guard.idle.len() < WARM_POOL_SIZE {
                    guard.idle.push(w);
                } else {
                    to_kill = Some(w);
                }
            }
            guard.active = guard.active.saturating_sub(1);
        }
        pool_ref.1.notify_one();
        if let Some(mut w) = to_kill {
            let _ = w.child.kill();
            let _ = w.child.wait();
        }
    };

    // 2. Spawn fresh worker outside the pool lock if no idle worker was available
    let mut worker = match leased_worker {
        Some(w) => w,
        None => match spawn_warm_python_worker(python_exe, skills_root, outputs_dir) {
            Some(w) => w,
            None => {
                release_slot(None);
                return None;
            }
        },
    };

    // 3. Execute job in parallel (pool lock is NOT held here!)
    let job_json = serde_json::json!({
        "pack": entry.pack,
        "module_name": entry.module_name,
        "kind": entry.kind,
        "class_name": entry.class_name,
        "method_name": entry.method_name,
        "args": repaired_args,
    })
    .to_string();

    if worker.stdin.write_all(job_json.as_bytes()).is_err()
        || worker.stdin.write_all(b"\n").is_err()
        || worker.stdin.flush().is_err()
    {
        let _ = worker.child.kill();
        let _ = worker.child.wait();
        release_slot(None);
        return None;
    }

    match worker.rx.recv_timeout(Duration::from_secs(SKILL_EXEC_TIMEOUT_SECS)) {
        Ok(line) if !line.is_empty() => {
            worker.last_used = Instant::now();
            let marker = "__DUCK_WARM_RES__";
            if let Some(pos) = line.rfind(marker) {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line[pos + marker.len()..].trim()) {
                    release_slot(Some(worker));
                    return Some(v);
                }
            }
            release_slot(Some(worker));
            None
        }
        Err(mpsc::RecvTimeoutError::Timeout) => {
            let _ = worker.child.kill();
            let _ = worker.child.wait();
            release_slot(None);
            Some(serde_json::json!({
                "ok": false,
                "data": null,
                "created_files": [],
                "error": format!("Skill vượt thời gian chờ ({}s) và đã tự động dừng để tránh treo hệ thống.", SKILL_EXEC_TIMEOUT_SECS)
            }))
        }
        _ => {
            let _ = worker.child.kill();
            let _ = worker.child.wait();
            release_slot(None);
            None
        }
    }
}

fn cache_ttl_for_tool(tool_name: &str, args_json: &str) -> Option<i64> {
    let low = tool_name.to_ascii_lowercase();
    let args_low = args_json.to_ascii_lowercase();
    // Never cache mutating / side-effect tools
    for deny in [
        "send", "delete", "remove", "write", "create", "save", "update", "post", "click",
        "type", "open", "close", "kill", "run_code", "exec", "screenshot", "capture", "chart",
        "plot", "draw", "export", "upload", "download", "append", "set_", "modify",
    ] {
        if low.contains(deny) || args_low.contains(&format!("\"action\":\"{deny}")) {
            return None;
        }
    }
    // Short TTL (180s) for live data lookups
    for live_kw in ["weather", "price", "stock", "gold", "btc", "crypto", "news", "lottery", "search", "web", "fetch"] {
        if low.contains(live_kw) {
            return Some(180);
        }
    }
    // Medium TTL (600s) for static read/info queries
    for read_kw in ["read", "list", "info", "lookup", "wiki", "translate", "get_", "check_", "query", "stats"] {
        if low.contains(read_kw) {
            return Some(600);
        }
    }
    None
}

fn make_tool_cache_key(tool_name: &str, repaired_args: &serde_json::Value) -> String {
    let raw = format!("{}::{}", tool_name.to_ascii_lowercase(), repaired_args);
    let digest = sha256_bytes(raw.as_bytes());
    let hex: String = digest.iter().take(12).map(|b| format!("{b:02x}")).collect();
    format!("tc_{hex}")
}

const PYTHON_EXEC_WRAPPER: &str = r#"
import importlib.util, inspect, json, os, sys, traceback
from pathlib import Path

skills_root = Path(sys.argv[1]).resolve()
pack_name = sys.argv[2]
mod_name = sys.argv[3]
kind = sys.argv[4]
cls_name = sys.argv[5]
method_name = sys.argv[6]
outputs_dir = Path(sys.argv[7]).resolve()
args = json.loads(os.environ.get("DUCK_PACK_ARGS_JSON", "{}") or "{}")

outputs_dir.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(skills_root))
pack_dir = skills_root / pack_name
sys.path.insert(0, str(pack_dir))

before_files = {p.name: p.stat().st_mtime for p in outputs_dir.glob("*") if p.is_file()}

try:
    fp = pack_dir / f"{mod_name}.py"
    mkey = f"duck_exec_{pack_name}_{mod_name}"
    spec = importlib.util.spec_from_file_location(mkey, fp)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[mkey] = mod
    spec.loader.exec_module(mod)

    if kind == "schema_execute":
        fn = getattr(mod, "execute")
        sig = inspect.signature(fn)
        has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
        call_args = args if has_varkw else {k: v for k, v in args.items() if k in sig.parameters}
        res = fn(**call_args)
    else:
        cls_ref = getattr(mod, cls_name)
        init_sig = inspect.signature(cls_ref.__init__)
        inst = cls_ref(output_dir=str(outputs_dir)) if "output_dir" in init_sig.parameters else cls_ref()
        fn = getattr(inst, method_name)
        sig = inspect.signature(fn)
        has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
        call_args = args if has_varkw else {k: v for k, v in args.items() if k in sig.parameters}
        res = fn(**call_args)

    created = []
    for p in outputs_dir.glob("*"):
        if p.is_file() and (p.name not in before_files or p.stat().st_mtime > before_files[p.name]):
            created.append(str(p))

    if isinstance(res, str):
        _s = res.strip()
        if (_s.startswith("{") and _s.endswith("}")) or (_s.startswith("[") and _s.endswith("]")):
            try:
                res = json.loads(_s)
            except Exception:
                pass

    if isinstance(res, dict) and "ok" in res:
        ok_flag = bool(res.get("ok"))
        payload = res.get("data", res)
        err_txt = str(res.get("error") or "")
    else:
        ok_flag = True
        payload = res
        err_txt = ""

    print("__DUCK_PACK_JSON__" + json.dumps({
        "ok": ok_flag,
        "data": payload,
        "created_files": created,
        "error": err_txt
    }, ensure_ascii=False, default=str))
except Exception as exc:
    print("__DUCK_PACK_JSON__" + json.dumps({
        "ok": False,
        "data": None,
        "created_files": [],
        "error": f"{type(exc).__name__}: {exc}",
        "traceback": traceback.format_exc()[-600:]
    }, ensure_ascii=False))
"#;

pub fn execute_single_pack_tool_sync(
    pack_state: &SkillPackState,
    tool_name: &str,
    raw_args_json: &str,
    save_as: Option<&str>,
) -> Result<PackExecResult, String> {
    let (skills_root, outputs_dir, python_exe, entry, repaired_args) = {
        let guard = pack_state.inner.lock().map_err(|e| e.to_string())?;
        let sr = guard
            .skills_root
            .clone()
            .ok_or("Không tìm thấy thư mục kho skills/ trong proj12.")?;
        let py = guard
            .python_exe
            .clone()
            .ok_or("Chưa tìm thấy môi trường Python (.venv hoặc python.exe) để chạy kho skills.")?;
        let found = guard
            .entries
            .iter()
            .find(|e| {
                e.tool_name.eq_ignore_ascii_case(tool_name)
                    || e.module_name.eq_ignore_ascii_case(tool_name)
                    || e.tool_name
                        .split("__")
                        .next()
                        .map(|p| p.eq_ignore_ascii_case(tool_name))
                        .unwrap_or(false)
            })
            .cloned()
            .ok_or_else(|| format!("Không tìm thấy skill `{tool_name}` trong kho 209 tools."))?;

        let parsed_args: serde_json::Value = if raw_args_json.trim().is_empty() {
            serde_json::json!({})
        } else {
            serde_json::from_str(raw_args_json.trim()).unwrap_or_else(|_| serde_json::json!({}))
        };
        let repaired = resolve_and_repair_args(parsed_args, &found.params, &guard.working_memory);
        (sr, guard.outputs_dir.clone(), py, found, repaired)
    };

    let t0 = Instant::now();
    // 1. Primary: Persistent Python Warm Worker Daemon (0 cold-start overhead on 2nd+ calls)
    let v: serde_json::Value = if let Some(warm_val) = try_execute_via_warm_worker(
        &python_exe,
        &skills_root,
        &outputs_dir,
        &entry,
        &repaired_args,
    ) {
        warm_val
    } else {
        // 2. Fallback: One-shot isolated subprocess
        let mut cmd = Command::new(&python_exe);
        cmd.args([
            "-c",
            PYTHON_EXEC_WRAPPER,
            &skills_root.to_string_lossy(),
            &entry.pack,
            &entry.module_name,
            &entry.kind,
            &entry.class_name,
            &entry.method_name,
            &outputs_dir.to_string_lossy(),
        ])
        .current_dir(skills_root.parent().unwrap_or(&skills_root))
        .env("PYTHONIOENCODING", "utf-8")
        .env("DUCK_PACK_ARGS_JSON", repaired_args.to_string())
        // Scrub LLM API keys so skills cannot leak them
        .env_remove("GEMINI_API_KEY")
        .env_remove("GEMINI_API_KEYS")
        .env_remove("GROQ_API_KEY")
        .env_remove("GROQ_API_KEYS")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

        // Pass Gmail/Workspace non-LLM env vars if configured in .env
        for mail_var in ["GMAIL_USER", "GMAIL_APP_PASSWORD"] {
            if let Some(v) = read_env_value(mail_var) {
                cmd.env(mail_var, v);
            }
        }
        apply_no_window(&mut cmd);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Lỗi khởi chạy Python cho `{}`: {e}", entry.tool_name))?;
        let mut child_stdout = child.stdout.take();
        let mut child_stderr = child.stderr.take();
        let out_handle = std::thread::spawn(move || {
            let mut s = String::new();
            if let Some(ref mut r) = child_stdout {
                let _ = r.read_to_string(&mut s);
            }
            s
        });
        let err_handle = std::thread::spawn(move || {
            let mut s = String::new();
            if let Some(ref mut r) = child_stderr {
                let _ = r.read_to_string(&mut s);
            }
            s
        });

        let deadline = Instant::now() + Duration::from_secs(SKILL_EXEC_TIMEOUT_SECS);
        let mut timed_out = false;
        loop {
            match child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) => {
                    if Instant::now() >= deadline {
                        timed_out = true;
                        let _ = child.kill();
                        let _ = child.wait();
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(25));
                }
                Err(_) => break,
            }
        }

        let duration_ms = t0.elapsed().as_millis() as u64;
        if timed_out {
            record_skill_health(pack_state, &entry.tool_name, false, duration_ms);
            return Ok(PackExecResult {
                ok: false,
                tool_name: entry.tool_name,
                pack: entry.pack,
                mem_ref: String::new(),
                duration_ms,
                summary_text: String::new(),
                data_json: String::new(),
                created_files: Vec::new(),
                error: format!(
                    "Skill vượt thời gian chờ ({}s) và đã tự động dừng để tránh treo hệ thống.",
                    SKILL_EXEC_TIMEOUT_SECS
                ),
            });
        }
        let stdout = out_handle.join().unwrap_or_default();
        let stderr = err_handle.join().unwrap_or_default();

        let marker = "__DUCK_PACK_JSON__";
        let Some(pos) = stdout.rfind(marker) else {
            record_skill_health(pack_state, &entry.tool_name, false, duration_ms);
            return Ok(PackExecResult {
                ok: false,
                tool_name: entry.tool_name,
                pack: entry.pack,
                mem_ref: String::new(),
                duration_ms,
                summary_text: String::new(),
                data_json: String::new(),
                created_files: Vec::new(),
                error: format!(
                    "Skill kết thúc bất thường: {}",
                    stderr.chars().take(240).collect::<String>()
                ),
            });
        };

        let json_slice = stdout[pos + marker.len()..].trim();
        serde_json::from_str(json_slice)
            .map_err(|e| format!("Phản hồi JSON từ skill lỗi: {e}"))?
    };
    let duration_ms = t0.elapsed().as_millis() as u64;

    let ok = v["ok"].as_bool().unwrap_or(false);
    let data_val = v.get("data").cloned().unwrap_or(serde_json::Value::Null);
    let err_str = v["error"].as_str().unwrap_or("").to_string();
    let created_files: Vec<String> = v["created_files"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();

    let mut mem_ref = String::new();
    if ok && !data_val.is_null() {
        if let Ok(mut guard) = pack_state.inner.lock() {
            guard.mem_seq += 1;
            let auto_key = save_as
                .map(|s| s.trim().to_string())
                .filter(|s| s.starts_with("$mem_"))
                .unwrap_or_else(|| format!("$mem_{}", guard.mem_seq));
            guard.working_memory.insert(auto_key.clone(), data_val.clone());
            mem_ref = auto_key;
        }
    }

    let data_json = serde_json::to_string_pretty(&data_val).unwrap_or_default();
    let preview = if data_json.chars().count() > 520 {
        format!(
            "{}...",
            data_json.chars().take(520).collect::<String>()
        )
    } else {
        data_json.clone()
    };

    let summary_text = if ok {
        let file_note = if created_files.is_empty() {
            String::new()
        } else {
            format!(" | File tạo mới: {}", created_files.join(", "))
        };
        format!(
            "[SKILL PACK `{}` ({}ms, {})] {}{}",
            entry.tool_name, duration_ms, mem_ref, preview, file_note
        )
    } else {
        format!("[SKILL PACK LỖI `{}`] {}", entry.tool_name, err_str)
    };

    record_skill_health(pack_state, &entry.tool_name, ok, duration_ms);

    Ok(PackExecResult {
        ok,
        tool_name: entry.tool_name,
        pack: entry.pack,
        mem_ref,
        duration_ms,
        summary_text,
        data_json,
        created_files,
        error: err_str,
    })
}

pub fn is_web_bridge_safe_skill(entry: &PackSkillEntry) -> bool {
    if !(entry.risk_level.eq_ignore_ascii_case("safe") || entry.risk_level.eq_ignore_ascii_case("low")) {
        return false;
    }
    let mod_low = entry.module_name.to_ascii_lowercase();
    if entry.pack == "search_skills" || entry.pack == "search_skills_2" {
        const BLOCKED_MODULES: &[&str] = &[
            "report_exporter",
            "local_crawl_cache",
            "browser_reader",
            "network_inspector",
            "stealth_fetcher",
            "universal_ingestor",
            "thread_pool",
        ];
        return !BLOCKED_MODULES.iter().any(|b| mod_low.contains(b));
    }
    matches!(
        mod_low.as_str(),
        "skill_calculator"
            | "skill_datetime_client"
            | "skill_xskt_scraper"
            | "skill_zingmp3_crawler"
            | "skill_system_monitor"
            | "skill_network_wifi_manager"
            | "skill_bluetooth_usb_devices"
            | "skill_daily_pc_briefing"
            | "skill_http_api_tester"
            | "skill_provider_model_checker"
            | "skill_win_network_diagnostics_pro"
            | "skill_win_event_log_auditor"
            | "skill_web_vitals_ssl_sla_auditor"
            | "skill_web_link_seo_auditor"
            | "skill_web_sitemap_rss_crawler"
            | "skill_web_markdown_article_clipper"
            | "skill_qr_barcode_utility"
    )
}

pub fn list_safe_web_skills(pack_state: &SkillPackState) -> Vec<serde_json::Value> {
    let Ok(guard) = pack_state.inner.lock() else {
        return Vec::new();
    };
    guard
        .entries
        .iter()
        .filter(|e| is_web_bridge_safe_skill(e))
        .map(|e| {
            let params: Vec<serde_json::Value> = e
                .params
                .iter()
                .map(|p| {
                    serde_json::json!({
                        "name": p.name,
                        "param_type": p.param_type,
                        "required": p.required,
                        "enum_values": p.enum_values,
                    })
                })
                .collect();
            serde_json::json!({
                "tool_name": e.tool_name,
                "pack": e.pack,
                "module_name": e.module_name,
                "description": e.description,
                "params": params,
            })
        })
        .collect()
}

fn web_skill_mem_ttl_secs(tool_name: &str, args_json: &str) -> Option<u64> {
    let low = tool_name.to_ascii_lowercase();
    let args_low = args_json.to_ascii_lowercase();
    for deny in [
        "send", "delete", "remove", "write", "create", "save", "update", "post", "click",
        "type", "open", "close", "kill", "run_code", "exec", "screenshot", "capture", "chart",
        "plot", "draw", "export", "upload", "download", "append", "set_", "modify",
        "system_monitor", "datetime_client", "daily_pc_briefing", "calculator",
    ] {
        if low.contains(deny) || args_low.contains(&format!("\"action\":\"{deny}")) {
            return None;
        }
    }
    for fast_kw in [
        "weather", "open_meteo", "crypto", "binance", "btc", "price", "forex",
        "frankfurter", "xskt", "lottery", "vn_finance", "sports_schedule",
    ] {
        if low.contains(fast_kw) {
            return Some(20);
        }
    }
    for feed_kw in [
        "rss", "news", "hacker_news", "github", "huggingface", "arxiv", "wikipedia",
        "pypi", "openstreetmap", "ip_geolocation", "zingmp3", "web_",
        "vn_calendar", "media_metadata", "dictionary_language", "recipe_nutrition",
    ] {
        if low.contains(feed_kw) {
            return Some(60);
        }
    }
    None
}

type WebSkillMemEntry = (Instant, u64, PackExecResult);
static WEB_SKILL_MEM_CACHE: OnceLock<Mutex<HashMap<String, WebSkillMemEntry>>> = OnceLock::new();

type InflightCell = Arc<(Mutex<Option<Result<PackExecResult, String>>>, Condvar)>;
static WEB_SKILL_INFLIGHT: OnceLock<Mutex<HashMap<String, InflightCell>>> = OnceLock::new();

fn web_skill_mem_cache() -> &'static Mutex<HashMap<String, WebSkillMemEntry>> {
    WEB_SKILL_MEM_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn web_skill_inflight() -> &'static Mutex<HashMap<String, InflightCell>> {
    WEB_SKILL_INFLIGHT.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn execute_safe_web_skill_sync(
    pack_state: &SkillPackState,
    mem_state: Option<&MemoryState>,
    tool_name: &str,
    raw_args_json: &str,
    fresh: bool,
) -> Result<(PackExecResult, bool), String> {
    let entry = {
        let guard = pack_state.inner.lock().map_err(|e| e.to_string())?;
        let matches_module_or_prefix = |e: &PackSkillEntry| {
            e.module_name.eq_ignore_ascii_case(tool_name)
                || e.tool_name
                    .split("__")
                    .next()
                    .map(|p| p.eq_ignore_ascii_case(tool_name))
                    .unwrap_or(false)
        };
        guard
            .entries
            .iter()
            .find(|e| e.tool_name.eq_ignore_ascii_case(tool_name))
            .or_else(|| {
                guard
                    .entries
                    .iter()
                    .find(|e| e.kind == "schema_execute" && matches_module_or_prefix(e))
            })
            .or_else(|| guard.entries.iter().find(|e| matches_module_or_prefix(e)))
            .cloned()
            .ok_or_else(|| format!("Không tìm thấy skill `{tool_name}`."))?
    };

    if !is_web_bridge_safe_skill(&entry) {
        return Err(format!(
            "FORBIDDEN: Skill `{}` không nằm trong danh sách read-only an toàn cho Live Web App.",
            entry.tool_name
        ));
    }

    let parsed_args: serde_json::Value = serde_json::from_str(raw_args_json.trim())
        .unwrap_or_else(|_| serde_json::json!({}));
    let dedup_key = make_tool_cache_key(&entry.tool_name, &parsed_args);
    let mem_ttl_opt = web_skill_mem_ttl_secs(&entry.tool_name, raw_args_json);
    let db_ttl_opt = cache_ttl_for_tool(&entry.tool_name, raw_args_json);

    if !fresh {
        // 1. Sub-millisecond in-memory TTL cache hit
        if let Ok(mut guard) = web_skill_mem_cache().lock() {
            guard.retain(|_, (ts, ttl, _)| ts.elapsed().as_secs() < *ttl);
            if let Some((_, _, cached)) = guard.get(&dedup_key) {
                let mut cloned = cached.clone();
                cloned.duration_ms = 0;
                return Ok((cloned, true));
            }
        }
        // 2. Persistent SQLite TTL cache hit
        if db_ttl_opt.is_some() {
            if let Some(ms) = mem_state {
                if let Ok(guard) = ms.inner.lock() {
                    if let Some(db) = guard.as_ref() {
                        if let Some(cached_json) = tool_cache_get_db(db, &dedup_key) {
                            if let Ok(mut cached_res) = serde_json::from_str::<PackExecResult>(&cached_json) {
                                cached_res.duration_ms = 0;
                                if let Some(m_ttl) = mem_ttl_opt {
                                    if let Ok(mut mguard) = web_skill_mem_cache().lock() {
                                        mguard.insert(dedup_key.clone(), (Instant::now(), m_ttl, cached_res.clone()));
                                    }
                                }
                                return Ok((cached_res, true));
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. In-flight single-flight deduplication (unless fresh bypasses or non-cacheable read)
    let mut leader_cell: Option<InflightCell> = None;
    let mut follower_cell: Option<InflightCell> = None;
    if !fresh && (mem_ttl_opt.is_some() || db_ttl_opt.is_some()) {
        if let Ok(mut inf_guard) = web_skill_inflight().lock() {
            if let Some(existing) = inf_guard.get(&dedup_key) {
                follower_cell = Some(Arc::clone(existing));
            } else {
                let cell: InflightCell = Arc::new((Mutex::new(None), Condvar::new()));
                inf_guard.insert(dedup_key.clone(), Arc::clone(&cell));
                leader_cell = Some(cell);
            }
        }
    }

    if let Some(cell) = follower_cell {
        let wait_deadline = Instant::now() + Duration::from_secs(SKILL_EXEC_TIMEOUT_SECS + 2);
        let mut g_opt = cell.0.lock().ok();
        while let Some(g) = g_opt.take() {
            if g.is_some() {
                g_opt = Some(g);
                break;
            }
            let rem = wait_deadline.saturating_duration_since(Instant::now());
            if rem.is_zero() {
                g_opt = Some(g);
                break;
            }
            g_opt = cell.1.wait_timeout(g, rem).ok().map(|(next, _)| next);
        }
        if let Some(ref g) = g_opt {
            if let Some(shared_res) = g.as_ref() {
                return match shared_res {
                    Ok(r) => {
                        let mut cloned = r.clone();
                        cloned.duration_ms = 0;
                        Ok((cloned, true))
                    }
                    Err(e) => Err(e.clone()),
                };
            }
        }
    }

    let exec_res = execute_single_pack_tool_sync(pack_state, &entry.tool_name, raw_args_json, None);

    if let Ok(ref res) = exec_res {
        if res.ok && res.created_files.is_empty() {
            if let Some(m_ttl) = mem_ttl_opt {
                if let Ok(mut mguard) = web_skill_mem_cache().lock() {
                    if mguard.len() >= 128 {
                        mguard.retain(|_, (ts, ttl, _)| ts.elapsed().as_secs() < *ttl);
                        if mguard.len() >= 128 {
                            mguard.clear();
                        }
                    }
                    mguard.insert(dedup_key.clone(), (Instant::now(), m_ttl, res.clone()));
                }
            }
            if let (Some(ms), Some(ttl)) = (mem_state, db_ttl_opt) {
                if let Ok(serialized) = serde_json::to_string(res) {
                    if serialized.len() <= 120_000 {
                        if let Ok(guard) = ms.inner.lock() {
                            if let Some(db) = guard.as_ref() {
                                tool_cache_put_db(db, &dedup_key, &res.tool_name, &serialized, ttl);
                            }
                        }
                    }
                }
            }
        }
    }

    if let Some(cell) = leader_cell {
        if let Ok(mut inf_guard) = web_skill_inflight().lock() {
            inf_guard.remove(&dedup_key);
        }
        if let Ok(mut g) = cell.0.lock() {
            *g = Some(exec_res.clone());
        }
        cell.1.notify_all();
    }

    exec_res.map(|res| (res, false))
}

#[tauri::command]
pub async fn pack_execute_skill(
    pack_state: State<'_, SkillPackState>,
    mem_state: State<'_, MemoryState>,
    tool_name: String,
    args_json: String,
    user_query: Option<String>,
) -> Result<PackExecResult, String> {
    // 1. Check SQLite TTL Tool Cache for deterministic read tools (0ms hit)
    let ttl_opt = cache_ttl_for_tool(&tool_name, &args_json);
    let cache_key_opt = ttl_opt.map(|_| {
        let parsed: serde_json::Value = serde_json::from_str(args_json.trim())
            .unwrap_or_else(|_| serde_json::json!({}));
        make_tool_cache_key(&tool_name, &parsed)
    });

    if let Some(ck) = &cache_key_opt {
        if let Ok(guard) = mem_state.inner.lock() {
            if let Some(db) = guard.as_ref() {
                if let Some(cached_json) = tool_cache_get_db(db, ck) {
                    if let Ok(mut cached_res) = serde_json::from_str::<PackExecResult>(&cached_json) {
                        cached_res.duration_ms = 0;
                        if !cached_res.summary_text.contains("[CACHE HIT]") {
                            cached_res.summary_text =
                                format!("[CACHE HIT] {}", cached_res.summary_text);
                        }
                        return Ok(cached_res);
                    }
                }
            }
        }
    }

    // 2. Execute via Warm Python Worker Daemon (or subprocess fallback) off the async executor
    let pack_clone = pack_state.inner().clone();
    let tn_clone = tool_name.clone();
    let args_clone = args_json.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        execute_single_pack_tool_sync(&pack_clone, &tn_clone, &args_clone, None)
    })
    .await
    .map_err(|e| format!("Lỗi luồng thực thi skill: {e}"))??;

    // 3. Store in SQLite TTL cache if read-only & succeeded without creating new files
    if res.ok && res.created_files.is_empty() {
        if let (Some(ttl), Some(ck)) = (ttl_opt, &cache_key_opt) {
            if let Ok(serialized) = serde_json::to_string(&res) {
                if serialized.len() <= 120_000 {
                    if let Ok(guard) = mem_state.inner.lock() {
                        if let Some(db) = guard.as_ref() {
                            tool_cache_put_db(db, ck, &res.tool_name, &serialized, ttl);
                        }
                    }
                }
            }
        }
    }

    let _ = cog_record_tool_outcome(
        mem_state,
        res.tool_name.clone(),
        res.ok,
        if res.ok { None } else { Some(res.error.clone()) },
        user_query,
    );
    Ok(res)
}

#[tauri::command]
pub async fn pack_execute_pipeline(
    pack_state: State<'_, SkillPackState>,
    mem_state: State<'_, MemoryState>,
    steps: Vec<PipelineStepInput>,
    user_query: Option<String>,
) -> Result<Vec<PackExecResult>, String> {
    if steps.is_empty() {
        return Err("Pipeline cần ít nhất 1 bước tool.".to_string());
    }
    let pack_clone = pack_state.inner().clone();
    let results = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<PackExecResult>, String> {
        let mut out = Vec::with_capacity(steps.len().min(6));
        for step in steps.into_iter().take(6) {
            let save_key = if step.save_as.trim().is_empty() {
                None
            } else {
                Some(step.save_as.as_str())
            };
            let res =
                execute_single_pack_tool_sync(&pack_clone, &step.tool, &step.args_json, save_key)?;
            let ok = res.ok;
            out.push(res);
            if !ok {
                break;
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| format!("Lỗi luồng thực thi pipeline: {e}"))??;
    if let Some(last) = results.last() {
        let _ = cog_record_tool_outcome(
            mem_state,
            last.tool_name.clone(),
            last.ok,
            if last.ok { None } else { Some(last.error.clone()) },
            user_query,
        );
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_bm25_os_affinity_and_subgoal_routing() {
        let sample = vec![
            PackSkillEntry {
                tool_name: "gmail_imap_smtp__execute".to_string(),
                pack: "automationPc_skills".to_string(),
                module_name: "skill_gmail_imap_smtp".to_string(),
                description: "Read and send Gmail inbox via IMAP/SMTP".to_string(),
                risk_level: "safe".to_string(),
                kind: "schema_execute".to_string(),
                class_name: String::new(),
                method_name: "execute".to_string(),
                params: vec![],
            },
            PackSkillEntry {
                tool_name: "google_workspace_web__execute".to_string(),
                pack: "automationWeb_skills".to_string(),
                module_name: "skill_google_workspace_web".to_string(),
                description: "Create Google Sheet and Google Doc on Drive".to_string(),
                risk_level: "safe".to_string(),
                kind: "schema_execute".to_string(),
                class_name: String::new(),
                method_name: "execute".to_string(),
                params: vec![],
            },
            PackSkillEntry {
                tool_name: "linux_systemd_manager__execute".to_string(),
                pack: "automationLinux_skills".to_string(),
                module_name: "skill_linux_systemd_manager".to_string(),
                description: "Check system service units on Linux".to_string(),
                risk_level: "safe".to_string(),
                kind: "schema_execute".to_string(),
                class_name: String::new(),
                method_name: "execute".to_string(),
                params: vec![],
            },
        ];

        let (goals, routed) = route_entries_bm25(
            &sample,
            "đọc mail mới nhất trong gmail rồi tạo google sheet báo cáo",
            4,
        );
        assert_eq!(goals.len(), 2);
        let names: Vec<&str> = routed.iter().map(|(_, e)| e.tool_name.as_str()).collect();
        assert!(names.contains(&"gmail_imap_smtp__execute"));
        assert!(names.contains(&"google_workspace_web__execute"));
        assert!(!names.contains(&"linux_systemd_manager__execute"));
    }

    #[test]
    fn test_working_memory_and_fuzzy_param_repair() {
        let mut wm = HashMap::new();
        wm.insert(
            "$mem_1".to_string(),
            serde_json::json!([["Tháng 1", 120], ["Tháng 2", 180]]),
        );
        let spec = vec![
            PackParamSpec {
                name: "title".to_string(),
                param_type: "string".to_string(),
                required: true,
                description: String::new(),
                enum_values: vec![],
            },
            PackParamSpec {
                name: "rows".to_string(),
                param_type: "array".to_string(),
                required: false,
                description: String::new(),
                enum_values: vec![],
            },
        ];
        let raw = serde_json::json!({
            "sheet_name": "Bao_Cao_Q1",
            "rows": "$mem_1"
        });
        let repaired = resolve_and_repair_args(raw, &spec, &wm);
        assert_eq!(repaired["title"], "Bao_Cao_Q1");
        assert!(repaired["rows"].is_array());
    }
}
