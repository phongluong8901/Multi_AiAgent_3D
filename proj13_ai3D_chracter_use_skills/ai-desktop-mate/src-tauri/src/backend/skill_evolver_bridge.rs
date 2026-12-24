use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, UNIX_EPOCH};
use std::sync::{LazyLock, Mutex};
use std::collections::HashSet;
use std::io::Read;
use tauri::State;

use crate::backend::llm_router::{ask_9router_ref, RouterState};
use crate::backend::skill_pack_adapter::{pack_reload_catalog, SkillPackState};
use crate::backend::telemetry::apply_no_window;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct EditableSkillFileInfo {
    pub pack: String,
    pub module_name: String,
    pub has_test: bool,
    pub active_version: String,
    pub version_count: usize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SkillVersionEntry {
    pub version: String,
    pub created_at: String,
    pub source: String,
    pub note: String,
    pub is_active: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SkillSourcePayload {
    pub pack: String,
    pub module_name: String,
    pub version: String,
    pub active_version: String,
    pub skill_code: String,
    pub test_code: String,
    pub versions: Vec<SkillVersionEntry>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SkillEvolutionPayload {
    pub ok: bool,
    pub pack: String,
    pub module_name: String,
    pub version: String,
    pub rounds_used: usize,
    pub skill_code: String,
    pub test_code: String,
    pub pytest_output: String,
    pub logs: Vec<String>,
    pub versions: Vec<SkillVersionEntry>,
    pub total_tools_after_reload: usize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct WorkspaceOutputFile {
    pub name: String,
    pub path: String,
    pub ext: String,
    pub size_kb: f64,
    pub modified_sec: u64,
    pub is_image: bool,
}

pub(crate) fn resolve_skills_workspace_root() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    // Trong `tauri dev` (debug), ưu tiên thư mục gốc proj12/skills thay vì bản copy tạm trong target/debug/skills
    if cfg!(debug_assertions) {
        if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            if let Some(proj12) = app_root.parent() {
                candidates.push(proj12.to_path_buf());
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.to_path_buf());
            candidates.push(dir.join("_up_"));
            candidates.push(dir.join("resources"));
            if let Some(p) = dir.parent() {
                candidates.push(p.to_path_buf());
            }
        }
    }
    if !cfg!(debug_assertions) {
        if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            if let Some(proj12) = app_root.parent() {
                candidates.push(proj12.to_path_buf());
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.clone());
        if let Some(p) = cwd.parent() {
            candidates.push(p.to_path_buf());
        }
    }
    candidates
        .into_iter()
        .find(|p| p.join("skills").is_dir())
}

fn resolve_proj12_root() -> Option<PathBuf> {
    resolve_skills_workspace_root()
}

fn resolve_python_for_proj12(proj12_root: &Path) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    #[cfg(not(debug_assertions))]
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("python_embed").join("python.exe"));
            candidates.push(dir.join("resources").join("python_embed").join("python.exe"));
        }
    }
    candidates.push(proj12_root.join(".venv").join("Scripts").join("python.exe"));
    if let Some(ws) = proj12_root.parent() {
        candidates.push(
            ws.join("proj11_AI_use_Skills")
                .join(".venv")
                .join("Scripts")
                .join("python.exe"),
        );
        candidates.push(ws.join(".venv").join("Scripts").join("python.exe"));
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
    for c in candidates {
        if c.is_file() {
            return Some(c);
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

fn sanitize_mod_name(raw: &str) -> String {
    let mut slug = String::new();
    let mut prev_u = false;
    for ch in raw.trim().to_ascii_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
            prev_u = false;
        } else if !prev_u && !slug.is_empty() {
            slug.push('_');
            prev_u = true;
        }
    }
    while slug.ends_with('_') {
        slug.pop();
    }
    if slug.is_empty() {
        return "skill_custom_auto".to_string();
    }
    if slug.starts_with("skill_") {
        slug
    } else {
        format!("skill_{slug}")
    }
}

fn read_versions_manifest(proj12_root: &Path, pack: &str, mod_name: &str) -> (String, Vec<SkillVersionEntry>) {
    let mpath = proj12_root
        .join("data")
        .join("skill_versions")
        .join(pack)
        .join(mod_name)
        .join("manifest.json");
    let Ok(raw) = std::fs::read_to_string(&mpath) else {
        return (String::new(), Vec::new());
    };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return (String::new(), Vec::new());
    };
    let active = v["active_version"].as_str().unwrap_or("").to_string();
    let mut list = Vec::new();
    if let Some(arr) = v["versions"].as_array() {
        for item in arr {
            let ver = item["version"].as_str().unwrap_or("").to_string();
            if ver.is_empty() {
                continue;
            }
            list.push(SkillVersionEntry {
                is_active: ver == active,
                version: ver,
                created_at: item["created_at"].as_str().unwrap_or("").to_string(),
                source: item["source"].as_str().unwrap_or("").to_string(),
                note: item["note"].as_str().unwrap_or("").to_string(),
            });
        }
    }
    (active, list)
}

#[tauri::command]
pub fn evolver_list_skills() -> Result<Vec<EditableSkillFileInfo>, String> {
    let root = resolve_proj12_root().ok_or("Không tìm thấy thư mục gốc proj12 (agent_runtime + skills).")?;
    let skills_dir = root.join("skills");
    let mut items = Vec::new();

    let Ok(packs) = std::fs::read_dir(&skills_dir) else {
        return Ok(items);
    };
    for p_ent in packs.flatten() {
        let p_path = p_ent.path();
        if !p_path.is_dir() {
            continue;
        }
        let pack_name = p_ent.file_name().to_string_lossy().to_string();
        if pack_name.starts_with('.') || pack_name.starts_with('_') {
            continue;
        }
        let Ok(files) = std::fs::read_dir(&p_path) else {
            continue;
        };
        for f_ent in files.flatten() {
            let fname = f_ent.file_name().to_string_lossy().to_string();
            if !fname.starts_with("skill_") || !fname.ends_with(".py") {
                continue;
            }
            let mod_name = fname.trim_end_matches(".py").to_string();
            let has_test = p_path.join(format!("test_{mod_name}.py")).is_file();
            let (active_ver, vers) = read_versions_manifest(&root, &pack_name, &mod_name);
            items.push(EditableSkillFileInfo {
                pack: pack_name.clone(),
                module_name: mod_name,
                has_test,
                active_version: active_ver,
                version_count: vers.len(),
            });
        }
    }

    // Sort auto_skills first so newly evolved skills appear right at the top
    items.sort_by(|a, b| {
        let a_auto = a.pack == "auto_skills";
        let b_auto = b.pack == "auto_skills";
        b_auto
            .cmp(&a_auto)
            .then_with(|| a.pack.cmp(&b.pack))
            .then_with(|| a.module_name.cmp(&b.module_name))
    });
    Ok(items)
}

#[tauri::command]
pub fn evolver_get_skill_source(
    pack: String,
    module_name: String,
    version: Option<String>,
) -> Result<SkillSourcePayload, String> {
    let root = resolve_proj12_root().ok_or("Không tìm thấy thư mục gốc proj12.")?;
    let pack = validate_evolver_pack(Some(pack))?;
    let clean_pack = pack.as_str();
    let mod_name = sanitize_mod_name(&module_name);
    let (active_ver, versions) = read_versions_manifest(&root, clean_pack, &mod_name);

    let requested_ver = version.unwrap_or_default().trim().to_string();
    let (skill_path, test_path, shown_ver) = if !requested_ver.is_empty() {
        validate_version(&requested_ver, &versions)?;
        let vdir = root
            .join("data")
            .join("skill_versions")
            .join(clean_pack)
            .join(&mod_name)
            .join(&requested_ver);
        (
            vdir.join(format!("{mod_name}.py")),
            vdir.join(format!("test_{mod_name}.py")),
            requested_ver,
        )
    } else {
        let pdir = root.join("skills").join(clean_pack);
        (
            pdir.join(format!("{mod_name}.py")),
            pdir.join(format!("test_{mod_name}.py")),
            active_ver.clone(),
        )
    };

    let skill_code = std::fs::read_to_string(&skill_path).unwrap_or_default();
    let test_code = std::fs::read_to_string(&test_path).unwrap_or_default();

    Ok(SkillSourcePayload {
        pack: clean_pack.to_string(),
        module_name: mod_name,
        version: shown_ver,
        active_version: active_ver,
        skill_code,
        test_code,
        versions,
    })
}

fn extract_python_code_block(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(start) = trimmed.find("```python") {
        let after = &trimmed[start + 9..];
        if let Some(end) = after.find("```") {
            return after[..end].trim().to_string();
        }
    }
    if let Some(start) = trimmed.find("```py") {
        let after = &trimmed[start + 5..];
        if let Some(end) = after.find("```") {
            return after[..end].trim().to_string();
        }
    }
    if let Some(start) = trimmed.find("```") {
        let after = &trimmed[start + 3..];
        let body = after.split_once('\n').map(|(_, b)| b).unwrap_or(after);
        if let Some(end) = body.find("```") {
            return body[..end].trim().to_string();
        }
    }
    trimmed.to_string()
}

fn now_iso_tag() -> String {
    let stamp = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default().as_nanos();
    format!("ts_{stamp}")
}

static EDITING: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(|| Mutex::new(HashSet::new()));

struct SkillEdit(String);

impl SkillEdit {
    fn begin(pack: &str, module: &str) -> Result<Self, String> {
        let key = format!("{pack}/{module}");
        if !EDITING.lock().map_err(|e| e.to_string())?.insert(key.clone()) {
            return Err(format!("Đang kiểm tra hoặc cập nhật {key}."));
        }
        Ok(Self(key))
    }
}

impl Drop for SkillEdit {
    fn drop(&mut self) {
        if let Ok(mut editing) = EDITING.lock() {
            editing.remove(&self.0);
        }
    }
}

fn validate_version(id: &str, versions: &[SkillVersionEntry]) -> Result<(), String> {
    if !id.strip_prefix('v').is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
        || !versions.iter().any(|v| v.version == id) {
        return Err("Không tìm thấy phiên bản trong lịch sử skill.".into());
    }
    Ok(())
}

// File-backed output keeps verbose tests from filling a pipe before the timeout.
fn run_check(cmd: &mut Command, stage: &Path, seconds: u64) -> Result<(bool, String), String> {
    let log = stage.join("check.log");
    let file = std::fs::File::create(&log).map_err(|e| e.to_string())?;
    cmd.stdout(file.try_clone().map_err(|e| e.to_string())?).stderr(file);
    apply_no_window(cmd);
    let mut child = cmd.spawn().map_err(|e| format!("Không chạy được Python: {e}"))?;
    let start = Instant::now();
    let success = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status.success(),
            Ok(None) if start.elapsed() < Duration::from_secs(seconds) => {
                std::thread::sleep(Duration::from_millis(40));
            }
            result => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(match result {
                    Err(e) => e.to_string(),
                    _ => format!("Quá thời gian kiểm tra ({seconds}s)."),
                });
            }
        }
    };
    let mut file = std::fs::File::open(log).map_err(|e| e.to_string())?;
    let mut buf = Vec::new();
    use std::io::{Seek, SeekFrom};
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    file.seek(SeekFrom::Start(len.saturating_sub(32768))).map_err(|e| e.to_string())?;
    file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    Ok((success, String::from_utf8_lossy(&buf).trim().to_string()))
}

fn verify_skill_staging_sync(
    root: &Path,
    pack: &str,
    mod_name: &str,
    skill_code: &str,
    test_code: &str,
) -> (bool, String) {
    if skill_code.trim().is_empty() {
        return (false, "[ERROR] Mã skill trống. Giữ nguyên bản đang hoạt động.".into());
    }
    let Some(py) = resolve_python_for_proj12(root) else {
        return (
            false,
            "[ERROR] Không tìm thấy Python (.venv hoặc python trên PATH) để kiểm tra AST/Pytest."
                .to_string(),
        );
    };

    let stage_dir = root
        .join("data")
        .join("skill_staging")
        .join(format!("{mod_name}_{}", now_iso_tag()));
    if let Err(e) = std::fs::create_dir_all(&stage_dir) {
        return (false, format!("[ERROR] Không tạo được thư mục staging: {e}"));
    }

    let skill_file = stage_dir.join(format!("{mod_name}.py"));
    let test_file = stage_dir.join(format!("test_{mod_name}.py"));
    if let Err(e) = std::fs::write(&skill_file, skill_code) {
        let _ = std::fs::remove_dir_all(&stage_dir);
        return (false, format!("[ERROR] Không ghi được file skill staging: {e}"));
    }
    // Đồng thời đặt bản sao trong `stage_dir/<pack>/<mod_name>.py` + `__init__.py`
    // để pytest import kiểu `import skill_x` hay `import auto_skills.skill_x` đều chạy được 100%!
    let clean_pack = if pack.trim().is_empty() { "auto_skills" } else { pack.trim() };
    let stage_pack_dir = stage_dir.join(clean_pack);
    if std::fs::create_dir_all(&stage_pack_dir).is_ok() {
        let _ = std::fs::write(stage_pack_dir.join("__init__.py"), "");
        let _ = std::fs::write(stage_pack_dir.join(format!("{mod_name}.py")), skill_code);
    }

    // 1) AST Syntax Check
    let mut ast_cmd = Command::new(&py);
    ast_cmd
        .args([
            "-c",
            "import ast, sys; tree = ast.parse(open(sys.argv[1], encoding='utf-8-sig').read()); sys.exit(0 if tree.body else 'Empty skill')",
            &skill_file.to_string_lossy(),
        ])
        .env("PYTHONUTF8", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_no_window(&mut ast_cmd);
    let ast_out = match ast_cmd.output() {
        Ok(o) => o,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&stage_dir);
            return (false, format!("[AST ERROR] Không chạy được kiểm tra AST: {e}"));
        }
    };
    if !ast_out.status.success() {
        let err = String::from_utf8_lossy(&ast_out.stderr).trim().to_string();
        let _ = std::fs::remove_dir_all(&stage_dir);
        return (false, format!("[AST SYNTAX ERROR]\n{err}"));
    }

    // 2) Pytest Check (if test_code is provided)
    if test_code.trim().is_empty() {
        let _ = std::fs::remove_dir_all(&stage_dir);
        return (true, "[AST OK] Không có test_code, bỏ qua pytest.".to_string());
    }
    if let Err(e) = std::fs::write(&test_file, test_code) {
        let _ = std::fs::remove_dir_all(&stage_dir);
        return (false, format!("[ERROR] Không ghi được file test staging: {e}"));
    }

    let result = (|| -> Result<(bool, String), String> {
        let active_pack = root.join("skills").join(clean_pack);
        let pythonpath = std::env::join_paths([stage_dir.clone(), root.join("skills"), active_pack])
            .map_err(|e| e.to_string())?;
        let mut cmd = Command::new(&py);
        cmd.args(["-m", "pytest", "-q", "--disable-warnings", "--tb=short"])
            .arg(&test_file)
            .current_dir(&stage_dir)
            .env("PYTHONPATH", pythonpath)
            .env("PYTHONIOENCODING", "utf-8")
            .env("PYTHONUTF8", "1");
        let (ok, output) = run_check(&mut cmd, &stage_dir, 45)?;
        if output.contains("No module named pytest") {
            return Err("Môi trường Python thiếu pytest. Chưa thể xác minh bản vá.".into());
        }
        if ok && !output.lines().last().unwrap_or("").contains(" passed") {
            return Ok((false, format!("[PYTEST] Chưa có kiểm thử nào đạt.\n{output}")));
        }
        Ok((ok, output))
    })();
    let final_res = result.unwrap_or_else(|e| (false, format!("[ENV] {e}")));
    let _ = std::fs::remove_dir_all(&stage_dir);
    final_res
}

fn publish_version(
    pack_dir: &Path,
    versions: &Path,
    module: &str,
    code: &str,
    tests: &str,
    manifest: &serde_json::Value,
) -> Result<(), String> {
    let metadata = serde_json::to_string_pretty(manifest).map_err(|e| e.to_string())?;
    let files = [
        (pack_dir.join(format!("{module}.py")), code),
        (pack_dir.join(format!("test_{module}.py")), tests),
        (versions.join("manifest.json"), metadata.as_str()),
    ];
    let mut previous = Vec::new();
    for (path, _) in &files {
        let content = match std::fs::read(path) {
            Ok(bytes) => Some(bytes),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
            Err(e) => return Err(e.to_string()),
        };
        previous.push(content);
    }
    for (i, (path, content)) in files.iter().enumerate() {
        let tmp = path.with_extension(format!("{}.tmp", now_iso_tag()));
        let write = if i == 1 && content.trim().is_empty() {
            if previous[i].is_some() { std::fs::remove_file(path) } else { Ok(()) }
        } else {
            std::fs::write(&tmp, content).and_then(|_| std::fs::rename(&tmp, path))
        };
        if let Err(error) = write {
            let _ = std::fs::remove_file(&tmp);
            for j in (0..i).rev() {
                let target = &files[j].0;
                if let Some(old) = &previous[j] {
                    std::fs::write(target, old).map_err(|e| format!("{error}. Không khôi phục được: {e}"))?;
                } else if target.exists() {
                    std::fs::remove_file(target).map_err(|e| e.to_string())?;
                }
            }
            return Err(format!("Chưa kích hoạt phiên bản: {error}"));
        }
    }
    Ok(())
}

fn save_version_snapshot(
    root: &Path,
    pack: &str,
    mod_name: &str,
    skill_code: &str,
    test_code: &str,
    source: &str,
    note: &str,
) -> Result<(String, Vec<SkillVersionEntry>), String> {
    let pack_dir = root.join("skills").join(pack);
    std::fs::create_dir_all(&pack_dir).map_err(|e| format!("Không tạo được thư mục pack: {e}"))?;
    let ver_root = root.join("data").join("skill_versions").join(pack).join(mod_name);
    std::fs::create_dir_all(&ver_root)
        .map_err(|e| format!("Không tạo được thư mục skill_versions: {e}"))?;

    let (_, mut existing) = read_versions_manifest(root, pack, mod_name);
    let current = pack_dir.join(format!("{mod_name}.py"));
    if existing.is_empty() && current.is_file() {
        if ver_root.join("manifest.json").exists() {
            return Err("Không đọc được lịch sử phiên bản hiện tại.".into());
        }
        let original = ver_root.join("v0");
        std::fs::create_dir_all(&original).map_err(|e| e.to_string())?;
        std::fs::copy(&current, original.join(format!("{mod_name}.py"))).map_err(|e| e.to_string())?;
        let test_name = format!("test_{mod_name}.py");
        if pack_dir.join(&test_name).exists() {
            std::fs::copy(pack_dir.join(&test_name), original.join(test_name)).map_err(|e| e.to_string())?;
        }
        existing.push(SkillVersionEntry {
            version: "v0".into(), created_at: now_iso_tag(), source: "original".into(),
            note: "Bản gốc trước lần nâng cấp đầu tiên".into(), is_active: false,
        });
    }
    let mut next_num = existing.iter().filter_map(|item| item.version.strip_prefix('v')?.parse::<u64>().ok())
        .max().unwrap_or(0) + 1;
    while ver_root.join(format!("v{next_num}")).exists() {
        next_num += 1;
    }
    let ver_name = format!("v{next_num}");
    let vdir = ver_root.join(&ver_name);
    std::fs::create_dir(&vdir).map_err(|e| format!("Không tạo được thư mục {ver_name}: {e}"))?;
    std::fs::write(vdir.join(format!("{mod_name}.py")), skill_code)
        .map_err(|e| format!("Không lưu snapshot skill: {e}"))?;
    if !test_code.trim().is_empty() {
        std::fs::write(vdir.join(format!("test_{mod_name}.py")), test_code)
            .map_err(|e| format!("Không lưu snapshot test: {e}"))?;
    }

    for item in &mut existing {
        item.is_active = false;
    }
    existing.push(SkillVersionEntry {
        version: ver_name.clone(),
        created_at: now_iso_tag(),
        source: source.to_string(),
        note: note.chars().take(160).collect(),
        is_active: true,
    });

    let manifest_json = serde_json::json!({
        "active_version": ver_name,
        "versions": existing.iter().map(|v| serde_json::json!({
            "version": v.version,
            "created_at": v.created_at,
            "source": v.source,
            "note": v.note,
        })).collect::<Vec<_>>(),
    });
    publish_version(&pack_dir, &ver_root, mod_name, skill_code, test_code, &manifest_json)?;
    Ok((ver_name, existing))
}

const ALLOWED_EVOLVER_PACKS: &[&str] = &[
    "auto_skills",
    "search_skills",
    "new_skills",
    "code_skills",
    "automationPc_skills",
    "automationPc_skills_2",
    "automationWeb_skills",
    "automationWeb_skills_2",
    "automationLinux_skills",
];

fn validate_evolver_pack(raw: Option<String>) -> Result<String, String> {
    let trimmed = raw.unwrap_or_default().trim().to_string();
    let candidate = if trimmed.is_empty() {
        "auto_skills".to_string()
    } else {
        trimmed
    };
    if candidate.contains('/') || candidate.contains('\\') || candidate.contains("..") {
        return Err(format!("Pack '{candidate}' không hợp lệ (chứa ký tự đường dẫn)."));
    }
    if candidate.eq_ignore_ascii_case("live_web") {
        return Err(
            "Không thể tạo hoặc sửa Python Skill trong pack ảo 'live_web'; hãy dùng Live Web Studio để sửa HTML App.".to_string(),
        );
    }
    if let Some(matched) = ALLOWED_EVOLVER_PACKS.iter().find(|p| **p == candidate) {
        Ok((*matched).to_string())
    } else {
        Err(format!(
            "Pack '{candidate}' không nằm trong danh sách được phép ({}).",
            ALLOWED_EVOLVER_PACKS.join(", ")
        ))
    }
}

fn run_live_smoke_probe_sync(
    root: &Path,
    pack: &str,
    mod_name: &str,
    skill_code: &str,
) -> (bool, String) {
    let Some(py) = resolve_python_for_proj12(root) else {
        return (false, "[ENV] Không tìm thấy Python để chạy Live Smoke Probe.".to_string());
    };
    let stage_dir = root
        .join("data")
        .join("skill_staging")
        .join(format!("smoke_{mod_name}_{}", now_iso_tag()));
    if std::fs::create_dir_all(&stage_dir).is_err() {
        return (false, "[ENV] Không tạo được thư mục staging.".to_string());
    }
    let skill_file = stage_dir.join(format!("{mod_name}.py"));
    if std::fs::write(&skill_file, skill_code).is_err() {
        let _ = std::fs::remove_dir_all(&stage_dir);
        return (false, "[ENV] Không ghi được file smoke staging.".to_string());
    }
    let clean_pack = if pack.trim().is_empty() { "auto_skills" } else { pack.trim() };
    let stage_pack_dir = stage_dir.join(clean_pack);
    if std::fs::create_dir_all(&stage_pack_dir).is_ok() {
        let _ = std::fs::write(stage_pack_dir.join("__init__.py"), "");
        let _ = std::fs::write(stage_pack_dir.join(format!("{mod_name}.py")), skill_code);
    }

    let probe_py = r#"
import importlib, inspect, json, sys, traceback

mod_name = sys.argv[1]
try:
    mod = importlib.import_module(mod_name)
except Exception as exc:
    print(json.dumps({"ok": False, "reason": f"Import error: {type(exc).__name__}: {exc}"}))
    sys.exit(0)

schema = getattr(mod, "TOOL_SCHEMA", None)
if isinstance(schema, dict):
    risk = str(schema.get("risk_level", "safe")).strip().lower()
    if risk not in ("safe", "confirm"):
        print(json.dumps({"ok": False, "reason": f"Invalid TOOL_SCHEMA risk_level={risk!r}; must be 'safe' or 'confirm'."}))
        sys.exit(0)
else:
    risk = "safe"

fn = getattr(mod, "execute", None)
if not callable(fn):
    has_cls = any(not n.startswith("_") and inspect.isclass(getattr(mod, n, None)) for n in dir(mod))
    if has_cls:
        print(json.dumps({"ok": True, "skipped": True, "reason": "Class-based skill import OK"}))
    else:
        print(json.dumps({"ok": False, "reason": "Missing callable execute(...) function"}))
    sys.exit(0)

if risk != "safe":
    print(json.dumps({"ok": True, "skipped": True, "reason": f"risk_level={risk} (schema & import OK)"}))
    sys.exit(0)

params = (schema or {}).get("parameters") or {}
if isinstance(params.get("properties"), dict):
    params = params["properties"]
sig = inspect.signature(fn)
call_args = {}
missing_req = []

if isinstance(params, dict):
    for pname, pspec in params.items():
        if not isinstance(pspec, dict):
            continue
        enums = pspec.get("enum")
        if isinstance(enums, list) and len(enums) > 0:
            call_args[pname] = enums[0]
        elif "default" in pspec:
            call_args[pname] = pspec["default"]

if "action" in sig.parameters and "action" not in call_args:
    p_act = sig.parameters["action"]
    if p_act.default is not inspect._empty:
        call_args["action"] = p_act.default
    else:
        missing_req.append("action")

for name, param in sig.parameters.items():
    if param.default is inspect.Parameter.empty and param.kind not in (param.VAR_KEYWORD, param.VAR_POSITIONAL):
        if name not in call_args and name not in missing_req:
            missing_req.append(name)
if missing_req:
    print(json.dumps({"ok": True, "skipped": True, "reason": f"Missing enum/default for {missing_req} (schema OK)"}))
    sys.exit(0)

try:
    has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
    if "action" in sig.parameters and "action" in call_args:
        act_val = call_args.pop("action")
        kwargs_in = call_args if has_varkw else {k: v for k, v in call_args.items() if k in sig.parameters}
        res = fn(act_val, **kwargs_in)
    else:
        kwargs_in = call_args if has_varkw else {k: v for k, v in call_args.items() if k in sig.parameters}
        res = fn(**kwargs_in)
except Exception as exc:
    tb = traceback.format_exc()[-400:]
    print(json.dumps({"ok": False, "reason": f"Uncaught {type(exc).__name__}: {exc}\n{tb}"}))
    sys.exit(0)

if isinstance(res, str):
    try:
        res = json.loads(res)
    except Exception:
        pass

if res is None or res is False:
    print(json.dumps({"ok": False, "reason": "execute returned no usable result"}))
    sys.exit(0)
if isinstance(res, dict) and (res.get("ok") is False or res.get("success") is False):
    err_str = str(res.get("error") or "")
    low = err_str.lower()
    net_markers = ("timed out", "timeout", "nameresolutionerror", "getaddrinfo", "urlerror", "connectionerror", "temporary failure in name resolution", "network is unreachable", "remotedisconnected")
    if any(m in low for m in net_markers):
        print(json.dumps({"ok": False, "temporary": True, "reason": f"Offline/network transient ({err_str[:120]})"}))
    else:
        print(json.dumps({"ok": False, "reason": f"execute returned ok=False: {err_str[:220]}"}))
    sys.exit(0)

print(json.dumps({"ok": True, "reason": "Live Smoke Probe PASS"}))
"#;

    let mut cmd = Command::new(&py);
    cmd.args(["-c", probe_py, mod_name])
        .current_dir(&stage_dir)
        .env("PYTHONIOENCODING", "utf-8")
        .env("PYTHONUTF8", "1");
    if let Ok(paths) = std::env::join_paths([stage_dir.clone(), root.join("skills")]) {
        cmd.env("PYTHONPATH", paths);
    }
    let result = run_check(&mut cmd, &stage_dir, 10);
    drop(cmd);
    let _ = std::fs::remove_dir_all(&stage_dir);
    match result {
        Err(e) => (false, format!("[ENV] {e}")),
        Ok((false, output)) => (false, format!("[LIVE SMOKE FAIL] {output}")),
        Ok((true, output)) => parse_smoke_result(&output),
    }
}

fn parse_smoke_result(output: &str) -> (bool, String) {
    let Ok(json) = serde_json::from_str::<serde_json::Value>(output.lines().last().unwrap_or("")) else {
        return (false, "[LIVE SMOKE FAIL] Thiếu kết quả kiểm tra hợp lệ.".into());
    };
    let reason = json["reason"].as_str().unwrap_or("");
    if json["temporary"] == true {
        return (false, format!("[ENV] {reason}"));
    }
    if json["ok"] != true {
        return (false, format!("[LIVE SMOKE FAIL] {reason}"));
    }
    if json["skipped"] == true {
        return (true, format!("[LIVE SMOKE SKIP] {reason}"));
    }
    (true, format!("[LIVE SMOKE PASS] {reason}"))
}

#[tauri::command]
pub async fn evolver_evolve_skill(
    router: State<'_, RouterState>,
    pack_state: State<'_, SkillPackState>,
    mode: String,
    pack: Option<String>,
    module_name: String,
    requirement: String,
    error_context: Option<String>,
    model: Option<String>,
    max_fix_rounds: Option<usize>,
    live_smoke_test: Option<bool>,
) -> Result<SkillEvolutionPayload, String> {
    let root = resolve_skills_workspace_root()
        .ok_or("Không tìm thấy thư mục skills/ của ứng dụng.")?;
    let clean_mod = sanitize_mod_name(&module_name);
    let target_pack = validate_evolver_pack(pack)?;
    let _edit = SkillEdit::begin(&target_pack, &clean_mod)?;
    let is_rewrite = mode.trim() == "rewrite";
    let preferred_model = model.filter(|m| !m.trim().is_empty());
    let max_rounds = max_fix_rounds.unwrap_or(3).clamp(1, 4);
    let do_live_smoke = live_smoke_test.unwrap_or(false);

    let pack_path = root.join("skills").join(&target_pack);
    let source_file = pack_path.join(format!("{clean_mod}.py"));
    if !is_rewrite && source_file.exists() {
        return Err("Tên skill đã tồn tại. Chọn chế độ nâng cấp để giữ lịch sử và kiểm thử.".into());
    }
    let existing_code = if is_rewrite {
        std::fs::read_to_string(&source_file).map_err(|e| format!("Không đọc được skill gốc: {e}"))?
    } else {
        String::new()
    };
    let old_test = pack_path.join(format!("test_{clean_mod}.py"));
    let baseline = if old_test.is_file() {
        std::fs::read_to_string(old_test).map_err(|e| format!("Không đọc được kiểm thử gốc: {e}"))?
    } else {
        String::new()
    };

    let mut logs: Vec<String> = Vec::new();
    logs.push(format!(
        "[RUST-EVOLVER] Bắt đầu {} skill '{target_pack}/{clean_mod}' qua 9Router Native...",
        if is_rewrite { "nâng cấp" } else { "khởi tạo" }
    ));

    let coder_sys = if is_rewrite {
        "Repair the supplied Python module. Preserve its public interface, class names, all public methods, tool name, risk level, data formats and behavior. Keep class-based modules class-based. Output only a complete fenced python code block."
    } else {
        "You are a senior Python tool engineer. Output ONLY one ```python ... ``` code block implementing a clean, self-contained Python 3.11+ skill module with TOOL_SCHEMA dict (name, description, risk_level MUST be strictly 'safe' for read-only/public-API/compute tools or 'confirm' for mutating OS/file/messaging actions — NEVER use 'low', parameters with action enum) and `def execute(action: str, **kwargs) -> dict:` returning `{\"ok\": True, ...}`. Set sensible defaults for optional arguments, include a browser User-Agent header when calling urllib.request.Request, use stdlib first, and avoid backslashes inside f-string expressions."
    };
    let coder_prompt = format!(
        "Add concise Vietnamese docstrings and comments explaining inputs, outputs, side effects and error handling. Keep all existing public names and signatures.\nMode: {}\nModule: {clean_mod}\nPack: {target_pack}\nRequirement:\n{}\n{}\n{}",
        if is_rewrite { "REWRITE/UPGRADE" } else { "CREATE" },
        requirement,
        if !existing_code.is_empty() {
            format!("Existing code:\n```python\n{existing_code}\n```")
        } else {
            String::new()
        },
        error_context
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .map(|e| format!("Error context to fix:\n{e}"))
            .unwrap_or_default()
    );

    let raw_skill = ask_9router_ref(
        router.inner(),
        preferred_model.as_deref(),
        coder_sys,
        &coder_prompt,
        8192,
    )
    .await?;
    let mut skill_code = extract_python_code_block(&raw_skill);
    logs.push(format!("[CODER] Đã sinh mã nguồn ({} ký tự).", skill_code.len()));

    let tester_sys = "You are a Python pytest engineer. Output ONLY one ```python ... ``` code block containing offline deterministic pytest tests (mock network/external calls) importing the skill module directly by its module name (e.g. `import skill_xxx`, NOT `auto_skills.skill_xxx`) and testing the actual public API (class methods or execute) for success and failure. Include meaningful assertions.";
    let tester_prompt = format!(
        "Write pytest file `test_{clean_mod}.py` for module `{clean_mod}` (import directly via `import {clean_mod}`):\n```python\n{skill_code}\n```"
    );
    let raw_test = ask_9router_ref(
        router.inner(),
        preferred_model.as_deref(),
        tester_sys,
        &tester_prompt,
        4096,
    )
    .await?;
    let mut test_code = extract_python_code_block(&raw_test);
    if test_code.trim().is_empty() {
        return Err("AI chưa tạo được kiểm thử. Bản đang dùng vẫn được giữ.".into());
    }
    logs.push(format!("[TESTER] Đã sinh pytest ({} ký tự).", test_code.len()));

    let mut passed = false;
    let mut last_out = String::new();
    let mut rounds_used = 0usize;

    for round in 1..=max_rounds {
        rounds_used = round;
        let root_c = root.clone();
        let pack_c = target_pack.clone();
        let mod_c = clean_mod.clone();
        let sc_c = skill_code.clone();
        let tc_c = test_code.clone();
        let previous = baseline.clone();
        let (ok, out) = tauri::async_runtime::spawn_blocking(move || {
            if !previous.trim().is_empty() && previous != tc_c {
                let (ok, out) = verify_skill_staging_sync(&root_c, &pack_c, &mod_c, &sc_c, &previous);
                if !ok {
                    return (false, format!("[REGRESSION] {out}"));
                }
            }
            verify_skill_staging_sync(&root_c, &pack_c, &mod_c, &sc_c, &tc_c)
        })
        .await
        .map_err(|e| format!("Lỗi chạy verify staging: {e}"))?;

        last_out = out;
        if ok {
            if do_live_smoke {
                let root_s = root.clone();
                let pack_s = target_pack.clone();
                let mod_s = clean_mod.clone();
                let sc_s = skill_code.clone();
                let (smoke_ok, smoke_msg) = tauri::async_runtime::spawn_blocking(move || {
                    run_live_smoke_probe_sync(&root_s, &pack_s, &mod_s, &sc_s)
                })
                .await
                .map_err(|e| format!("Lỗi chạy Live Smoke Probe: {e}"))?;
                logs.push(smoke_msg.clone());
                if !smoke_msg.is_empty() {
                    last_out = format!("{last_out}\n{smoke_msg}");
                }
                if smoke_ok {
                    passed = true;
                    let checks = if smoke_msg.starts_with("[LIVE SMOKE SKIP]") {
                        "AST + pytest, kiểm tra trực tiếp không áp dụng"
                    } else {
                        "AST + pytest + chạy thử"
                    };
                    logs.push(format!("[VERIFY] Vòng {round}/{max_rounds} PASS ({checks})."));
                    break;
                }
                logs.push(format!("[VERIFY] Vòng {round}/{max_rounds} Pytest PASS nhưng Live Smoke FAIL -> gọi Fixer..."));
            } else {
                passed = true;
                logs.push(format!("[VERIFY] Vòng {round}/{max_rounds} PASS."));
                break;
            }
        } else {
            logs.push(format!("[VERIFY] Vòng {round}/{max_rounds} FAIL -> đang gọi Fixer..."));
        }
        if last_out.contains("[ENV]") {
            logs.push("[ENV] Dừng vá mã vì lỗi môi trường kiểm thử.".into());
            break;
        }
        if round < max_rounds {
            let err_in_test = !last_out.starts_with("[REGRESSION]")
                && last_out.contains(&format!("test_{clean_mod}.py"))
                && (last_out.contains("SyntaxError") || last_out.contains("Error collecting"))
                && !last_out.contains(&format!("File \"{clean_mod}.py\""));
            if err_in_test {
                let fix_test_prompt = format!(
                    "Fix the pytest file `test_{clean_mod}.py` so it passes against `{clean_mod}.py` (import directly via `import {clean_mod}`).\nSkill code:\n```python\n{skill_code}\n```\nFailing test:\n```python\n{test_code}\n```\nPytest Error:\n{last_out}\nOutput ONLY the fixed ```python ... ``` block for `test_{clean_mod}.py`."
                );
                if let Ok(fixed_raw) = ask_9router_ref(
                    router.inner(),
                    preferred_model.as_deref(),
                    tester_sys,
                    &fix_test_prompt,
                    4096,
                )
                .await
                {
                    let cand = extract_python_code_block(&fixed_raw);
                    if !cand.trim().is_empty() {
                        test_code = cand;
                    }
                }
            } else {
                let fix_prompt = format!(
                    "Fix the Python skill `{clean_mod}` so AST & pytest pass.\nRequirement: {requirement}\nCurrent skill:\n```python\n{skill_code}\n```\nCurrent test:\n```python\n{test_code}\n```\nPytest/AST Error:\n{last_out}\nOutput ONLY the fixed ```python ... ``` block for `{clean_mod}.py`."
                );
                if let Ok(fixed_raw) = ask_9router_ref(
                    router.inner(),
                    preferred_model.as_deref(),
                    coder_sys,
                    &fix_prompt,
                    8192,
                )
                .await
                {
                    let candidate = extract_python_code_block(&fixed_raw);
                    if !candidate.trim().is_empty() {
                        skill_code = candidate;
                    }
                }
            }
        }
    }

    let mut version = String::new();
    let mut versions = Vec::new();
    let mut total_tools = 0usize;

    if passed {
        if !baseline.trim().is_empty() {
            test_code = baseline;
            logs.push("[REGRESSION] Đã chạy cả bộ test cũ và test AI. Giữ bộ test gốc.".into());
        }
        let (ver, vlist) = save_version_snapshot(
            &root,
            &target_pack,
            &clean_mod,
            &skill_code,
            &test_code,
            if is_rewrite { "ai_rewrite" } else { "ai_create" },
            &requirement,
        )?;
        version = ver;
        versions = vlist;
        total_tools = pack_reload_catalog(pack_state)
            .map_err(|e| format!("Đã lưu {version}, chưa nạp lại danh mục: {e}"))?.total_tools;
        logs.push(format!("[SAVED] Đã lưu {target_pack}/{clean_mod} ({version}) và nạp lại danh mục."));
    }

    Ok(SkillEvolutionPayload {
        ok: passed,
        pack: target_pack,
        module_name: clean_mod,
        version,
        rounds_used,
        skill_code,
        test_code,
        pytest_output: last_out,
        logs,
        versions,
        total_tools_after_reload: total_tools,
    })
}

#[tauri::command]
pub async fn evolver_manual_save(
    pack_state: State<'_, SkillPackState>,
    pack: String,
    module_name: String,
    skill_code: String,
    test_code: String,
) -> Result<SkillEvolutionPayload, String> {
    let root = resolve_skills_workspace_root()
        .ok_or("Không tìm thấy thư mục skills/ của ứng dụng.")?;
    let clean_pack = validate_evolver_pack(Some(pack))?;
    let clean_mod = sanitize_mod_name(&module_name);
    let _edit = SkillEdit::begin(&clean_pack, &clean_mod)?;

    let root_c = root.clone();
    let pack_c = clean_pack.clone();
    let mod_c = clean_mod.clone();
    let sc_c = skill_code.clone();
    let tc_c = test_code.clone();
    let (ok, out) = tauri::async_runtime::spawn_blocking(move || {
        verify_skill_staging_sync(&root_c, &pack_c, &mod_c, &sc_c, &tc_c)
    })
    .await
    .map_err(|e| format!("Lỗi kiểm chứng thủ công Skill: {e}"))?;

    let mut version = String::new();
    let mut versions = Vec::new();
    let mut total_tools = 0usize;
    let mut logs = Vec::new();

    if ok {
        let (ver, vlist) = save_version_snapshot(
            &root,
            &clean_pack,
            &clean_mod,
            &skill_code,
            &test_code,
            "manual_edit",
            "Saved manually from Studio",
        )?;
        version = ver;
        versions = vlist;
        logs.push(format!("[MANUAL] Đã kiểm chứng và lưu {clean_pack}/{clean_mod} ({version})."));
        total_tools = pack_reload_catalog(pack_state)
            .map_err(|e| format!("Đã lưu {version}, chưa nạp lại danh mục: {e}"))?.total_tools;
    } else {
        logs.push("[MANUAL] Không thể lưu vì kiểm tra AST/Pytest thất bại.".to_string());
    }

    Ok(SkillEvolutionPayload {
        ok,
        pack: clean_pack,
        module_name: clean_mod,
        version,
        rounds_used: 1,
        skill_code,
        test_code,
        pytest_output: out,
        logs,
        versions,
        total_tools_after_reload: total_tools,
    })
}

#[tauri::command]
pub async fn evolver_activate_version(
    pack_state: State<'_, SkillPackState>,
    pack: String,
    module_name: String,
    version: String,
) -> Result<SkillEvolutionPayload, String> {
    let root = resolve_skills_workspace_root()
        .ok_or("Không tìm thấy thư mục skills/ của ứng dụng.")?;
    let clean_pack = validate_evolver_pack(Some(pack))?;
    let clean_mod = sanitize_mod_name(&module_name);
    let _edit = SkillEdit::begin(&clean_pack, &clean_mod)?;
    let clean_ver = version.trim().to_string();

    let ver_root = root
        .join("data")
        .join("skill_versions")
        .join(&clean_pack)
        .join(&clean_mod);
    let (_, mut versions) = read_versions_manifest(&root, &clean_pack, &clean_mod);
    validate_version(&clean_ver, &versions)?;
    let vdir = ver_root.join(&clean_ver);
    let skill_code = std::fs::read_to_string(vdir.join(format!("{clean_mod}.py")))
        .map_err(|e| format!("Không tìm thấy bản {clean_ver} của {clean_mod}: {e}"))?;
    let test_code = std::fs::read_to_string(vdir.join(format!("test_{clean_mod}.py"))).unwrap_or_default();

    let pack_dir = root.join("skills").join(&clean_pack);
    std::fs::create_dir_all(&pack_dir).map_err(|e| e.to_string())?;
    let verify_root = root.clone();
    let verify_mod = clean_mod.clone();
    let verify_pack = clean_pack.clone();
    let candidate = skill_code.clone();
    let tests = test_code.clone();
    let (ok, output) = tauri::async_runtime::spawn_blocking(move || {
        verify_skill_staging_sync(&verify_root, &verify_pack, &verify_mod, &candidate, &tests)
    }).await.map_err(|e| e.to_string())?;
    if !ok {
        return Err(format!("Không thể kích hoạt {clean_ver}: {output}"));
    }

    for v in &mut versions {
        v.is_active = v.version == clean_ver;
    }
    let manifest_json = serde_json::json!({
        "active_version": clean_ver,
        "versions": versions.iter().map(|v| serde_json::json!({
            "version": v.version,
            "created_at": v.created_at,
            "source": v.source,
            "note": v.note,
        })).collect::<Vec<_>>(),
    });
    publish_version(&pack_dir, &ver_root, &clean_mod, &skill_code, &test_code, &manifest_json)?;
    let total_tools = pack_reload_catalog(pack_state)?.total_tools;

    Ok(SkillEvolutionPayload {
        ok: true,
        pack: clean_pack.clone(),
        module_name: clean_mod.clone(),
        version: clean_ver.clone(),
        rounds_used: 0,
        skill_code,
        test_code,
        pytest_output: format!("Activated version {clean_ver}"),
        logs: vec![format!("[VERSION] Đã kích hoạt {clean_pack}/{clean_mod} -> {clean_ver}")],
        versions,
        total_tools_after_reload: total_tools,
    })
}

#[tauri::command]
pub async fn evolver_delete_skill(
    pack_state: State<'_, SkillPackState>,
    pack: String,
    module_name: String,
) -> Result<SkillEvolutionPayload, String> {
    let root = resolve_skills_workspace_root()
        .ok_or("Không tìm thấy thư mục skills/ của ứng dụng.")?;
    let clean_pack = validate_evolver_pack(Some(pack))?;
    let clean_mod = sanitize_mod_name(&module_name);
    let _edit = SkillEdit::begin(&clean_pack, &clean_mod)?;
    let pack_dir = root.join("skills").join(&clean_pack);
    let backup_dir = root
        .join("data")
        .join("skill_backups")
        .join(format!("{clean_pack}_{clean_mod}_{}", now_iso_tag()));
    let _ = std::fs::create_dir_all(&backup_dir);

    let mut deleted = Vec::new();
    for fname in [format!("{clean_mod}.py"), format!("test_{clean_mod}.py")] {
        let fpath = pack_dir.join(&fname);
        if fpath.is_file() {
            let _ = std::fs::copy(&fpath, backup_dir.join(&fname));
            if std::fs::remove_file(&fpath).is_ok() {
                deleted.push(fname);
            }
        }
    }

    let total_tools = pack_reload_catalog(pack_state)
        .map(|c| c.total_tools)
        .unwrap_or(0);

    Ok(SkillEvolutionPayload {
        ok: true,
        pack: clean_pack.clone(),
        module_name: clean_mod.clone(),
        version: String::new(),
        rounds_used: 0,
        skill_code: String::new(),
        test_code: String::new(),
        pytest_output: format!("Deleted {:?} (backup saved).", deleted),
        logs: vec![format!("[DELETE] Đã xóa an toàn {clean_pack}/{clean_mod} (đã sao lưu backup).")],
        versions: Vec::new(),
        total_tools_after_reload: total_tools,
    })
}

// ============================================================================
// Outputs Directory Listing, Inline Image Base64 Loader & File Opener
// ============================================================================

#[tauri::command]
pub fn workspace_list_outputs() -> Vec<WorkspaceOutputFile> {
    let mut dirs = Vec::new();
    if let Some(root) = resolve_proj12_root() {
        dirs.push(root.join("outputs"));
    }
    if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        dirs.push(app_root.join("data").join("outputs"));
    }

    let mut seen = std::collections::HashSet::new();
    let mut files = Vec::new();
    for d in dirs {
        let Ok(rd) = std::fs::read_dir(&d) else {
            continue;
        };
        for ent in rd.flatten() {
            let p = ent.path();
            if !p.is_file() {
                continue;
            }
            let full_str = p.to_string_lossy().to_string();
            if !seen.insert(full_str.clone()) {
                continue;
            }
            let name = ent.file_name().to_string_lossy().to_string();
            let ext = p
                .extension()
                .map(|e| e.to_string_lossy().to_ascii_lowercase())
                .unwrap_or_default();
            let meta = ent.metadata().ok();
            let size_kb = meta.as_ref().map(|m| (m.len() as f64) / 1024.0).unwrap_or(0.0);
            let modified_sec = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let is_image = matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg");
            files.push(WorkspaceOutputFile {
                name,
                path: full_str,
                ext,
                size_kb: (size_kb * 10.0).round() / 10.0,
                modified_sec,
                is_image,
            });
        }
    }
    files.sort_by(|a, b| b.modified_sec.cmp(&a.modified_sec));
    files.truncate(60);
    files
}

fn b64_enc_bytes(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
pub fn workspace_read_image_data_url(file_path: String) -> Result<String, String> {
    let p = PathBuf::from(file_path.trim());
    if !p.is_file() {
        return Err(format!("Không tìm thấy file ảnh: {}", file_path));
    }
    let ext = p
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        _ => return Err("Định dạng không phải file ảnh hỗ trợ.".to_string()),
    };
    let bytes = std::fs::read(&p).map_err(|e| format!("Không đọc được ảnh: {e}"))?;
    if bytes.len() > 15 * 1024 * 1024 {
        return Err("Ảnh vượt quá giới hạn 15MB.".to_string());
    }
    Ok(format!("data:{mime};base64,{}", b64_enc_bytes(&bytes)))
}

pub(crate) fn b64_dec_bytes(input: &str) -> Result<Vec<u8>, String> {
    let clean: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if clean.is_empty() || clean.len() % 4 != 0 {
        return Err("Chuỗi base64 ảnh không hợp lệ.".to_string());
    }
    let val = |c: u8| -> Result<u8, String> {
        match c {
            b'A'..=b'Z' => Ok(c - b'A'),
            b'a'..=b'z' => Ok(c - b'a' + 26),
            b'0'..=b'9' => Ok(c - b'0' + 52),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("Ký tự base64 không hợp lệ.".to_string()),
        }
    };
    let mut out = Vec::with_capacity((clean.len() / 4) * 3);
    for chunk in clean.chunks(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        let c = if chunk[2] == b'=' { 0 } else { val(chunk[2])? };
        let d = if chunk[3] == b'=' { 0 } else { val(chunk[3])? };
        let triple = ((a as u32) << 18) | ((b as u32) << 12) | ((c as u32) << 6) | (d as u32);
        out.push(((triple >> 16) & 0xff) as u8);
        if chunk[2] != b'=' {
            out.push(((triple >> 8) & 0xff) as u8);
        }
        if chunk[3] != b'=' {
            out.push((triple & 0xff) as u8);
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn workspace_save_clipboard_image(
    base64_data: String,
    mime_type: String,
) -> Result<String, String> {
    let raw_b64 = base64_data
        .trim()
        .split_once(";base64,")
        .map(|(_, b)| b)
        .unwrap_or_else(|| base64_data.trim());
    let bytes = b64_dec_bytes(raw_b64)?;
    if bytes.is_empty() {
        return Err("Dữ liệu ảnh rỗng.".to_string());
    }
    if bytes.len() > 15 * 1024 * 1024 {
        return Err("Ảnh vượt quá giới hạn 15MB.".to_string());
    }
    let mime_low = mime_type.trim().to_ascii_lowercase();
    let ext = if mime_low.contains("jpeg") || mime_low.contains("jpg") {
        "jpg"
    } else if mime_low.contains("webp") {
        "webp"
    } else if mime_low.contains("gif") {
        "gif"
    } else {
        "png"
    };

    let base_outputs = if let Some(root) = resolve_proj12_root() {
        root.join("outputs")
    } else if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        app_root.join("data").join("outputs")
    } else {
        std::env::temp_dir().join("duck_mate_outputs")
    };
    let upload_dir = base_outputs.join("clipboard_uploads");
    std::fs::create_dir_all(&upload_dir)
        .map_err(|e| format!("Không tạo được thư mục lưu ảnh clipboard: {e}"))?;

    let ts_ms = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let rand_tail = (ts_ms ^ 0x5A17) % 10000;
    let file_path = upload_dir.join(format!("clip_{ts_ms}_{rand_tail}.{ext}"));
    std::fs::write(&file_path, &bytes)
        .map_err(|e| format!("Không ghi được file ảnh clipboard: {e}"))?;
    Ok(file_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn workspace_open_output_file(file_path: String) -> Result<(), String> {
    let p = PathBuf::from(file_path.trim());
    if !p.exists() {
        return Err(format!("File không tồn tại: {}", file_path));
    }
    let mut cmd = Command::new("explorer.exe");
    cmd.arg(&p);
    apply_no_window(&mut cmd);
    cmd.spawn().map_err(|e| format!("Không mở được file: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smoke_requires_evidence() {
        assert!(!parse_smoke_result("").0);
        assert!(!parse_smoke_result(r#"{"ok":false,"temporary":true}"#).0);
        assert!(parse_smoke_result(r#"{"ok":true,"skipped":true}"#).1.contains("SKIP"));
        assert!(parse_smoke_result(r#"{"ok":true}"#).0);
    }

    #[test]
    fn versions_keep_original_and_reject_concurrent_edits() {
        let root = std::env::temp_dir().join(format!("duck_test_{}", now_iso_tag()));
        let pack = root.join("skills/auto_skills");
        std::fs::create_dir_all(&pack).unwrap();
        std::fs::write(pack.join("skill_sample.py"), "old").unwrap();
        let _guard = SkillEdit::begin("auto_skills", "skill_sample").unwrap();
        assert!(SkillEdit::begin("auto_skills", "skill_sample").is_err());
        let (id, history) = save_version_snapshot(&root, "auto_skills", "skill_sample", "new", "", "test", "").unwrap();
        assert_eq!(id, "v1");
        assert!(validate_version("v0", &history).is_ok());
        assert!(validate_version("../v1", &history).is_err());
        assert_eq!(std::fs::read_to_string(root.join("data/skill_versions/auto_skills/skill_sample/v0/skill_sample.py")).unwrap(), "old");
        assert_eq!(std::fs::read_to_string(pack.join("skill_sample.py")).unwrap(), "new");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn evolver_pack_whitelist_blocks_virtual_and_traversal() {
        assert_eq!(validate_evolver_pack(None).unwrap(), "auto_skills");
        assert_eq!(validate_evolver_pack(Some("search_skills".into())).unwrap(), "search_skills");
        assert!(validate_evolver_pack(Some("live_web".into())).is_err());
        assert!(validate_evolver_pack(Some("../etc".into())).is_err());
        assert!(validate_evolver_pack(Some("unknown_pack".into())).is_err());
    }
}
