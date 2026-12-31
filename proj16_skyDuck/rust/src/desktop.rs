//! Runtime discovery and selection. A name is a query, never a shell command.
use crate::app_log::log;
use crate::os_control::{shell_open, OSController};
use crate::screen::{get_foreground_hwnd, get_window_title, restore_foreground_hwnd};
use serde_json::{json, Value};
use std::{
    env,
    path::{Path, PathBuf},
    process::Command,
    sync::{Arc, Mutex, OnceLock},
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, BOOL, HWND, LPARAM},
    System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    },
    UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsHungAppWindow, IsIconic, IsWindowVisible,
        SetForegroundWindow, ShowWindowAsync, SW_RESTORE,
    },
};

#[derive(Clone, Debug)]
struct Window {
    hwnd: isize,
    pid: u32,
    exe: String,
    title: String,
}

fn process(hwnd: isize) -> Option<(u32, String)> {
    unsafe {
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd as HWND, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(handle);
        if ok == 0 {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        Some((pid, Path::new(&path).file_stem()?.to_str()?.to_owned()))
    }
}

impl Window {
    fn read(hwnd: isize) -> Option<Self> {
        if hwnd == 0 || unsafe { IsWindowVisible(hwnd as HWND) } == 0 {
            return None;
        }
        let (pid, exe) = process(hwnd)?;
        let title = get_window_title(hwnd);
        if title.trim().is_empty() {
            return None;
        }
        Some(Self {
            hwnd,
            pid,
            exe,
            title,
        })
    }
    fn valid(&self) -> bool {
        Self::read(self.hwnd)
            .is_some_and(|w| w.pid == self.pid && w.title == self.title && w.exe == self.exe)
    }
    fn summary(&self) -> Value {
        json!({"app":self.exe,"title":self.title.chars().take(160).collect::<String>(),"active":self.hwnd==get_foreground_hwnd()})
    }
}

unsafe extern "system" fn collect(hwnd: HWND, output: LPARAM) -> BOOL {
    let result = &mut *(output as *mut Vec<Window>);
    if let Some(win) = Window::read(hwnd as isize) {
        result.push(win);
    }
    1
}
fn windows() -> Vec<Window> {
    let mut found = Vec::<Window>::new();
    unsafe {
        EnumWindows(Some(collect), (&mut found as *mut Vec<Window>) as LPARAM);
    }
    found
}

// Compatibility names only. Discovery and verification use the same path for every app.
const ALIASES: &[(&str, &str)] = &[
    ("notetab", "notepad"),
    ("calculator", "calc"),
    ("paint", "mspaint"),
    ("google chrome", "chrome"),
    ("edge", "msedge"),
    ("microsoft edge", "msedge"),
    ("vscode", "code"),
    ("visual studio code", "code"),
    ("word", "winword"),
];
fn canonical(name: &str) -> String {
    let s = name
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    s.strip_suffix(".exe").unwrap_or(&s).to_owned()
}
fn executable(name: &str) -> &str {
    ALIASES
        .iter()
        .find_map(|&(a, b)| (name == a).then_some(b))
        .unwrap_or(name)
}
// Use only registered aliases for the second pass. Never open a substring match.
fn shortcut_matches(query: &str, title: &str) -> bool {
    executable(query) == executable(&canonical(title))
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 180
        && !name.starts_with(['.', '-'])
        && !name.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])
        && !name.chars().any(char::is_control)
}
fn same_app(query: &str, exe: &str) -> bool {
    let exe = canonical(exe);
    let q = executable(query);
    !exe.is_empty()
        && (q == exe
            || q.replace(' ', "") == exe.replace(' ', "")
            || q.strip_suffix(" desktop") == Some(exe.as_str())
            || q.strip_suffix(" pc") == Some(exe.as_str()))
}

enum Selection<'a> {
    One(&'a Window),
    Multiple(Vec<&'a Window>),
    None,
}
fn select<'a>(
    items: &'a [Window],
    query: &str,
    title_allowed: bool,
    active: isize,
) -> Selection<'a> {
    let mut matches = Vec::new();
    let mut best = 0;
    for w in items {
        let title = w.title.to_lowercase();
        let rank = if same_app(query, &w.exe) {
            4
        } else if title_allowed && title == query {
            3
        } else if title_allowed && query.chars().count() >= 3 && title.contains(query) {
            1
        } else {
            continue;
        };
        if rank > best {
            matches.clear();
            best = rank;
        }
        if rank == best {
            matches.push(w);
        }
    }
    match matches.as_slice() {
        [] => Selection::None,
        [w] => Selection::One(w),
        _ => {
            if best == 4 {
                if let Some(w) = matches.iter().find(|w| w.hwnd == active) {
                    return Selection::One(w);
                }
            }
            Selection::Multiple(matches)
        }
    }
}

#[derive(Debug, Clone)]
struct Shortcut {
    name: String,
    path: PathBuf,
}

fn scan(root: &Path, depth: u8, out: &mut Vec<Shortcut>, ctrl: &OSController) {
    use std::os::windows::fs::MetadataExt;
    if depth > 4 || ctrl.stopped() {
        return;
    }
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        if ctrl.stopped() || out.len() >= 4096 {
            break;
        }
        let Ok(info) = entry.metadata() else {
            continue;
        };
        if info.file_attributes() & 0x400 != 0 {
            continue;
        } // skip reparse points
        let path = entry.path();
        if info.is_dir() {
            scan(&path, depth + 1, out, ctrl);
        } else if path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("lnk"))
        {
            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                out.push(Shortcut {
                    name: stem.to_owned(),
                    path,
                });
            }
        }
    }
}
type Cache = Option<(Instant, Arc<Vec<Shortcut>>)>;
fn shortcuts(ctrl: &OSController) -> Arc<Vec<Shortcut>> {
    static INDEX: OnceLock<Mutex<Cache>> = OnceLock::new();
    let cache = INDEX.get_or_init(|| Mutex::new(None));
    if let Ok(guard) = cache.lock() {
        if let Some((time, items)) = &*guard {
            if time.elapsed() < Duration::from_secs(60) {
                return items.clone();
            }
        }
    }
    let mut out = Vec::new();
    for (key, dir) in [
        ("APPDATA", r"Microsoft\Windows\Start Menu\Programs"),
        ("PROGRAMDATA", r"Microsoft\Windows\Start Menu\Programs"),
        ("USERPROFILE", "Desktop"),
        ("PUBLIC", "Desktop"),
    ] {
        if let Some(base) = env::var_os(key) {
            scan(&Path::new(&base).join(dir), 0, &mut out, ctrl);
        }
    }
    let items = Arc::new(out);
    if !ctrl.stopped() {
        if let Ok(mut guard) = cache.lock() {
            *guard = Some((Instant::now(), items.clone()));
        }
    }
    items
}

// Read only a matched shortcut, never execute its target to discover its identity.
fn shortcut_exe(path: &Path) -> Option<String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::{
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
            COINIT_APARTMENTTHREADED, STGM_READ,
        },
        UI::Shell::{IShellLinkW, ShellLink},
    };
    struct Com;
    impl Drop for Com {
        fn drop(&mut self) {
            unsafe {
                CoUninitialize();
            }
        }
    }
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().ok()?;
        let _com = Com;
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
        let file: IPersistFile = link.cast().ok()?;
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
        file.Load(PCWSTR(wide.as_ptr()), STGM_READ).ok()?;
        let mut buf = [0u16; 2048];
        link.GetPath(&mut buf, std::ptr::null_mut(), 0).ok()?;
        let value = String::from_utf16_lossy(&buf[..buf.iter().position(|v| *v == 0)?]);
        let target = Path::new(&value);
        if !target.extension()?.eq_ignore_ascii_case("exe") {
            return None;
        }
        Some(canonical(target.file_stem()?.to_str()?))
    }
}

// Registered executable paths allow apps outside conventional install folders.
// Only use the default local executable, never a command line from the registry.
fn registered_binary(exe: &str) -> Option<PathBuf> {
    use windows_sys::Win32::System::Registry::{
        RegGetValueW, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_EXPAND_SZ, RRF_RT_REG_SZ,
    };
    if !valid_name(exe) {
        return None;
    }
    let name = format!("{exe}.exe");
    let key: Vec<_> = format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{name}")
        .encode_utf16()
        .chain([0])
        .collect();
    for hive in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
        let mut buf = [0u16; 2048];
        let mut bytes = std::mem::size_of_val(&buf) as u32;
        let code = unsafe {
            RegGetValueW(
                hive,
                key.as_ptr(),
                std::ptr::null(),
                RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ,
                std::ptr::null_mut(),
                buf.as_mut_ptr().cast(),
                &mut bytes,
            )
        };
        if code != 0 {
            continue;
        }
        let text = String::from_utf16_lossy(&buf[..buf.iter().position(|&x| x == 0)?]);
        let path = PathBuf::from(text.trim().trim_matches('"'));
        if path.is_absolute()
            && !text.trim_matches('"').starts_with(r"\\")
            && path
                .file_name()
                .is_some_and(|file| file.eq_ignore_ascii_case(&name))
            && path.is_file()
        {
            return Some(path);
        }
    }
    None
}

fn local_binary(query: &str) -> Option<PathBuf> {
    if !valid_name(query) {
        return None;
    }
    let compact = query.replace(' ', "");
    for (key, sub) in [
        ("LOCALAPPDATA", "Programs"),
        ("LOCALAPPDATA", ""),
        ("ProgramFiles", ""),
        ("ProgramFiles(x86)", ""),
    ] {
        let Some(base) = env::var_os(key) else {
            continue;
        };
        let dir = Path::new(&base).join(sub);
        for name in [query, compact.as_str()] {
            let p = dir.join(name).join(format!("{name}.exe"));
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

fn suggestions(items: &[Shortcut], q: &str) -> Vec<String> {
    let mut list = items
        .iter()
        .filter(|s| canonical(&s.name).contains(q))
        .map(|s| s.name.clone())
        .collect::<Vec<_>>();
    list.sort_by_key(|s| (s.len(), s.to_lowercase()));
    list.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    list.truncate(8);
    list
}

fn activated(w: &Window, method: &str) -> Value {
    json!({"status":"ok","kind":method,"opened":w.exe,"focused":w.title,"active_window":w.title})
}

impl OSController {
    pub(crate) fn find_apps(&self, query: &str) -> Value {
        let q = canonical(query);
        if !valid_name(&q) {
            return json!({"status":"error","reason":"provide_specific_query"});
        }
        let running = windows()
            .into_iter()
            .filter(|w| {
                same_app(&q, &w.exe)
                    || w.exe.to_lowercase().contains(&q)
                    || w.title.to_lowercase().contains(&q)
            })
            .take(8)
            .map(|w| w.summary())
            .collect::<Vec<_>>();
        let apps = suggestions(&shortcuts(self), &q);
        json!({"status":"ok","windows":running,"shortcuts":apps})
    }

    fn activate_window(&self, w: &Window) -> Value {
        if self.stopped() || !w.valid() {
            return json!({"status":"error","reason":"window_changed"});
        }
        if get_foreground_hwnd() == w.hwnd {
            return activated(w, "already_active");
        }
        let h = w.hwnd as HWND;
        for (stage, wait) in [("activate_existing", 120), ("restore_existing", 350)] {
            if self.stopped() || !w.valid() || unsafe { IsHungAppWindow(h) } != 0 {
                break;
            }
            log(format!("[LAUNCH] stage={stage}"));
            if stage == "activate_existing" {
                unsafe {
                    if IsIconic(h) != 0 {
                        ShowWindowAsync(h, SW_RESTORE);
                    }
                    SetForegroundWindow(h);
                }
            } else {
                restore_foreground_hwnd(w.hwnd);
            }
            let until = Instant::now() + Duration::from_millis(wait);
            while !self.stopped() {
                if get_foreground_hwnd() == w.hwnd
                    && process(w.hwnd).is_some_and(|(pid, _)| pid == w.pid)
                {
                    return activated(w, "existing_window");
                }
                if Instant::now() >= until {
                    break;
                }
                thread::sleep(Duration::from_millis(25));
            }
        }
        json!({"status":"error","reason":"window_not_foreground","no_retry":true})
    }

    fn choose(&self, items: &[Window], q: &str, by_title: bool) -> Option<Value> {
        match select(items, q, by_title, get_foreground_hwnd()) {
            Selection::One(w) => Some(self.activate_window(w)),
            Selection::Multiple(ws) => Some(
                json!({"status":"ambiguous","reason":"Select the intended window by its full title. Do not guess.","windows":ws.iter().take(8).map(|w|w.summary()).collect::<Vec<_>>()}),
            ),
            Selection::None => None,
        }
    }

    pub(crate) fn desktop_action(&self, target: &str, focus_only: bool) -> Value {
        let q = if focus_only {
            canonical(target)
        } else {
            canonical(&Self::clean_app_query(target))
        };
        if q.is_empty() || (!focus_only && !valid_name(&q)) {
            return json!({"status":"error","reason":"invalid_app_name"});
        }
        log("[LAUNCH] stage=window_lookup");
        let running = windows();
        if let Some(result) = self.choose(&running, &q, focus_only) {
            return result;
        }
        let exe = executable(&q);
        let local = registered_binary(exe).or_else(|| local_binary(exe));
        log("[LAUNCH] stage=shortcut_lookup");
        let catalog = shortcuts(self);
        let exact_title = catalog.iter().any(|item| canonical(&item.name) == q);
        let mut exact = catalog.iter().filter(|item| {
            if exact_title {
                canonical(&item.name) == q
            } else {
                shortcut_matches(&q, &item.name)
            }
        });
        let link = exact.next();
        if exact.next().is_some() {
            return json!({"status":"ambiguous","reason":"Multiple shortcuts with this exact name. Ask which installation to use."});
        }
        let identity = link.and_then(|l| shortcut_exe(&l.path));
        if let Some(process_name) = &identity {
            if let Some(result) = self.choose(&running, process_name, false) {
                return result;
            }
        }
        if self.stopped() {
            return json!({"status":"aborted"});
        }
        let missing = || json!({"status":"not_found","suggestions":suggestions(&catalog,&q),"reason":"Check find_apps or use another exact name. Never select a partial match without verification."});
        if focus_only {
            return missing();
        }
        // Do not dispatch a fuzzy shortcut, type into Start, or send a raw model string to the shell.
        let mut method = None;
        if let Some(path) = &local {
            log("[LAUNCH] stage=local_exe");
            let mut cmd = Command::new(path);
            if let Some(dir) = path.parent() {
                cmd.current_dir(dir);
            }
            if !self.stopped() && cmd.spawn().is_ok() {
                method = Some("local_exe");
            }
        }
        if method.is_none() && !self.stopped() {
            if let Some(shortcut) = link {
                log("[LAUNCH] stage=shortcut_open");
                if shell_open(&shortcut.path.to_string_lossy()) {
                    method = Some("shortcut");
                }
            }
        }
        // Legacy Windows accessories without an App Paths entry.
        const ACCESSORIES: &[&str] = &[
            "notepad",
            "calc",
            "explorer",
            "cmd",
            "powershell",
            "mspaint",
        ];
        if method.is_none() && !self.stopped() && ACCESSORIES.contains(&exe) {
            log("[LAUNCH] stage=windows_accessory");
            if shell_open(&format!("{exe}.exe")) {
                method = Some("windows_accessory");
            }
        }
        let Some(kind) = method else {
            return missing();
        };
        log("[LAUNCH] stage=verify_foreground");
        let until = Instant::now() + Duration::from_millis(3200);
        while !self.stopped() && Instant::now() < until {
            if let Some(w) = Window::read(get_foreground_hwnd()) {
                if same_app(&q, &w.exe)
                    || (kind == "shortcut"
                        && identity.as_ref().is_some_and(|id| same_app(id, &w.exe)))
                {
                    return activated(&w, kind);
                }
            }
            thread::sleep(Duration::from_millis(40));
        }
        json!({"status":"error","reason":"window_not_foreground","kind":kind,"no_retry":true})
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn w(hwnd: isize, exe: &str, title: &str) -> Window {
        Window {
            hwnd,
            pid: hwnd as u32,
            exe: exe.into(),
            title: title.into(),
        }
    }
    #[test]
    fn unknown_application_wins_over_document_with_same_name() {
        let items = [
            w(1, "Reader", "Quill Studio - help"),
            w(2, "QuillStudio", "Draft"),
        ];
        assert!(matches!(select(&items,"quill studio",true,1),Selection::One(win) if win.hwnd==2));
        assert!(matches!(
            select(&items[..1], "quill studio", false, 1),
            Selection::None
        ));
        assert!(same_app(&canonical("QUILL.exe"), "Quill"));
        assert!(!same_app("quill", "quillbuilder"));
        assert_eq!(
            OSController::clean_app_query("Ứng dụng Apple Notes"),
            "apple notes"
        );
    }
    #[test]
    fn launch_uses_only_explicit_shortcut_aliases() {
        assert!(shortcut_matches("vscode", "Visual Studio Code"));
        assert!(shortcut_matches("edge", "Microsoft Edge"));
        assert!(shortcut_matches("chrome", "Google Chrome"));
        assert!(!shortcut_matches("chrome", "Google Chrome Beta"));
        assert!(!shortcut_matches("code", "Code Editor"));
    }
    #[test]
    fn exact_title_disambiguates_documents() {
        let items = [w(1, "Quill", "Draft A"), w(2, "Quill", "Draft B")];
        assert!(matches!(
            select(&items, "quill", false, 0),
            Selection::Multiple(_)
        ));
        assert!(matches!(
            select(&items, "draft", true, 1),
            Selection::Multiple(_)
        ));
        assert!(matches!(select(&items,"draft b",true,0),Selection::One(win) if win.hwnd==2));
        assert!(matches!(select(&items,"quill",false,1),Selection::One(win) if win.hwnd==1));
    }
    #[test]
    fn suggestions_are_data_not_commands() {
        for bad in [
            r"..\a",
            r"D:\Apps\foo",
            "foo/bar",
            "foo && bad | other",
            "",
            "https://example.org",
        ] {
            assert!(!valid_name(bad));
        }
        let names = ["Demo Plus", "Demo", "Another"].map(|s| Shortcut {
            name: s.into(),
            path: PathBuf::new(),
        });
        assert_eq!(suggestions(&names, "dem"), vec!["Demo", "Demo Plus"]);
    }

    #[test]
    #[ignore = "Needs a Windows desktop and SKYD_TEST_APPS with existing application names"]
    fn desktop_roundtrip() {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .build()
            .unwrap();
        let ctrl = OSController::new(Arc::default());
        let before = get_foreground_hwnd();
        let apps = env::var("SKYD_TEST_APPS").unwrap();
        for app in apps.split(',') {
            let query = canonical(app);
            let catalog = runtime.block_on(crate::launch::dispatch(
                &ctrl,
                "find_apps",
                &json!({"query":app}),
            ));
            let found = catalog["windows"].as_array().is_some_and(|rows| {
                rows.iter()
                    .any(|v| same_app(&query, v["app"].as_str().unwrap_or("")))
            });
            assert!(found, "No existing process for {app}");
            let focused = runtime.block_on(crate::launch::dispatch(
                &ctrl,
                "focus_window",
                &json!({"title":app}),
            ));
            let after = get_foreground_hwnd();
            let verified = process(after).is_some_and(|(_, exe)| same_app(&query, &exe));
            if before != 0 && before != after && verified && get_foreground_hwnd() == after {
                restore_foreground_hwnd(before);
            }
            assert_eq!(focused["status"], "ok", "{app}");
            assert!(verified, "{app}");
            println!("[PASS] {app} foreground verified");
        }
    }
}
