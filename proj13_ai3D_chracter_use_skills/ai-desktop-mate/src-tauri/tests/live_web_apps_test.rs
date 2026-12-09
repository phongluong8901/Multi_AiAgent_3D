use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use ai_desktop_mate_lib::backend::live_web_apps::{
    list_live_apps_in_root, load_manifest, migrate_legacy_live_apps, resolve_live_apps_root_from,
    save_manifest, LiveWebAppRecord,
};

struct TempDirGuard(PathBuf);

impl TempDirGuard {
    fn new(label: &str) -> Self {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "duck_live_web_test_{}_{}_{}",
            label,
            std::process::id(),
            nanos
        ));
        let _ = std::fs::create_dir_all(&dir);
        Self(dir)
    }
}

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[test]
fn test_resolve_live_apps_root_prefers_existing_outputs_live_web() {
    let tmp = TempDirGuard::new("prefer_existing");
    let ws = tmp.0.join("repo");
    let existing = ws.join("outputs_live_web");
    std::fs::create_dir_all(&existing).unwrap();

    let skills_ws = tmp.0.join("other_skills_ws");
    let fallback = tmp.0.join("appdata").join("outputs_live_web");

    let resolved = resolve_live_apps_root_from(
        None,
        vec![tmp.0.join("missing"), ws],
        Some(skills_ws),
        fallback,
    );
    assert_eq!(resolved, existing);
}

#[test]
fn test_resolve_live_apps_root_creates_in_skills_workspace() {
    let tmp = TempDirGuard::new("skills_ws");
    let skills_ws = tmp.0.join("proj_ws");
    std::fs::create_dir_all(skills_ws.join("skills")).unwrap();
    let fallback = tmp.0.join("appdata").join("outputs_live_web");

    let resolved = resolve_live_apps_root_from(
        None,
        vec![tmp.0.join("no_outputs_here")],
        Some(skills_ws.clone()),
        fallback,
    );
    assert_eq!(resolved, skills_ws.join("outputs_live_web"));
    assert!(resolved.is_dir());
}

#[test]
fn test_migrate_legacy_live_apps_copies_once_without_overwrite() {
    let tmp = TempDirGuard::new("migrate");
    let legacy = tmp.0.join("legacy_live_apps");
    let target = tmp.0.join("outputs_live_web");
    std::fs::create_dir_all(&legacy).unwrap();
    std::fs::create_dir_all(&target).unwrap();

    let app1_legacy = legacy.join("app_1_demo");
    std::fs::create_dir_all(app1_legacy.join("history")).unwrap();
    std::fs::write(
        app1_legacy.join("index.html"),
        "<html><title>Legacy Demo</title></html>",
    )
    .unwrap();
    std::fs::write(app1_legacy.join("data.json"), "{\"count\":3}").unwrap();
    std::fs::write(
        app1_legacy.join("history").join("v_1.html"),
        "<html>old</html>",
    )
    .unwrap();

    let app2_legacy = legacy.join("app_2_keep");
    std::fs::create_dir_all(&app2_legacy).unwrap();
    std::fs::write(app2_legacy.join("index.html"), "<html>legacy-v1</html>").unwrap();

    let app2_target = target.join("app_2_keep");
    std::fs::create_dir_all(&app2_target).unwrap();
    std::fs::write(app2_target.join("index.html"), "<html>target-newer</html>").unwrap();

    let legacy_records = vec![
        LiveWebAppRecord {
            id: "app_1_demo".to_string(),
            title: "Demo App".to_string(),
            summary: "Demo summary".to_string(),
            accent_color: "#38bdf8".to_string(),
            created_at_ms: 12345,
            url: "http://127.0.0.1:8080/apps/app_1_demo".to_string(),
            lan_url: String::new(),
            file_path: app1_legacy.join("index.html").to_string_lossy().to_string(),
        },
        LiveWebAppRecord {
            id: "app_2_keep".to_string(),
            title: "Keep App".to_string(),
            summary: "Keep".to_string(),
            accent_color: "#34d399".to_string(),
            created_at_ms: 12346,
            url: "http://127.0.0.1:8080/apps/app_2_keep".to_string(),
            lan_url: String::new(),
            file_path: app2_legacy.join("index.html").to_string_lossy().to_string(),
        },
    ];
    save_manifest(&legacy, &legacy_records).unwrap();

    migrate_legacy_live_apps(&legacy, &target);

    assert_eq!(
        std::fs::read_to_string(target.join("app_1_demo").join("index.html")).unwrap(),
        "<html><title>Legacy Demo</title></html>"
    );
    assert_eq!(
        std::fs::read_to_string(target.join("app_1_demo").join("data.json")).unwrap(),
        "{\"count\":3}"
    );
    assert_eq!(
        std::fs::read_to_string(target.join("app_1_demo").join("history").join("v_1.html"))
            .unwrap(),
        "<html>old</html>"
    );
    assert_eq!(
        std::fs::read_to_string(target.join("app_2_keep").join("index.html")).unwrap(),
        "<html>target-newer</html>"
    );

    let migrated_manifest = load_manifest(&target);
    assert_eq!(migrated_manifest.len(), 2);
    assert_eq!(
        migrated_manifest[0].file_path,
        target
            .join("app_1_demo")
            .join("index.html")
            .to_string_lossy()
            .to_string()
    );

    std::fs::remove_dir_all(target.join("app_1_demo")).unwrap();
    migrate_legacy_live_apps(&legacy, &target);
    assert!(!target.join("app_1_demo").exists());
}

#[test]
fn test_list_live_apps_in_root_discovers_manual_folder() {
    let tmp = TempDirGuard::new("list_discover");
    let root = tmp.0.join("outputs_live_web");
    std::fs::create_dir_all(&root).unwrap();

    let app1 = root.join("app_100_weather");
    std::fs::create_dir_all(&app1).unwrap();
    std::fs::write(app1.join("index.html"), "<html><title>Weather</title></html>").unwrap();

    let manual = root.join("custom_dashboard");
    std::fs::create_dir_all(&manual).unwrap();
    std::fs::write(
        manual.join("index.html"),
        "<html><title>Manual Board</title></html>",
    )
    .unwrap();

    save_manifest(
        &root,
        &[
            LiveWebAppRecord {
                id: "app_100_weather".to_string(),
                title: "Weather Live".to_string(),
                summary: "Forecast".to_string(),
                accent_color: "#38bdf8".to_string(),
                created_at_ms: 999,
                url: String::new(),
                lan_url: String::new(),
                file_path: String::new(),
            },
            LiveWebAppRecord {
                id: "missing_app".to_string(),
                title: "Missing".to_string(),
                summary: String::new(),
                accent_color: "#38bdf8".to_string(),
                created_at_ms: 100,
                url: String::new(),
                lan_url: String::new(),
                file_path: String::new(),
            },
        ],
    )
    .unwrap();

    let listed = list_live_apps_in_root(&root, "192.168.1.10", 4567);
    assert_eq!(listed.len(), 2);
    assert_eq!(listed[0].id, "app_100_weather");
    assert_eq!(listed[0].title, "Weather Live");
    assert_eq!(listed[0].url, "http://127.0.0.1:4567/apps/app_100_weather");
    assert_eq!(
        listed[0].lan_url,
        "http://192.168.1.10:4567/apps/app_100_weather"
    );

    assert_eq!(listed[1].id, "custom_dashboard");
    assert_eq!(listed[1].title, "Manual Board");
    assert_eq!(
        listed[1].file_path,
        manual.join("index.html").to_string_lossy().to_string()
    );
}
