//! Cấp quyền đọc một lần cho đúng tệp vừa được thả từ hệ điều hành.
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Default)]
pub struct EnglishDrop(Mutex<Option<(PathBuf, String, Instant)>>);

impl EnglishDrop {
    pub fn remember(&self, path: &std::path::Path, window: &str) {
        if let Ok(mut slot) = self.0.lock() {
            *slot = Some((path.to_owned(), window.to_owned(), Instant::now()));
        }
    }
}

#[tauri::command]
pub async fn english_read_drop(
    window: tauri::Window,
    state: tauri::State<'_, EnglishDrop>,
    path: PathBuf,
) -> Result<tauri::ipc::Response, String> {
    let valid = state
        .0
        .lock()
        .map_err(|_| "Tệp đang bận")?
        .take()
        .is_some_and(|(file, label, time)| {
            window.label() == label && file == path && time.elapsed() < Duration::from_secs(10)
        });
    if !valid {
        return Err("Hãy thả lại tệp hoặc dùng nút chọn tệp.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        const MAX: u64 = 25 * 1024 * 1024;
        let meta = std::fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
        if !meta.is_file() || meta.len() > MAX {
            return Err("Chọn một tệp thông thường, tối đa 25 MB.".to_string());
        }
        let mut bytes = Vec::with_capacity(meta.len() as usize);
        std::fs::File::open(&path)
            .map_err(|e| e.to_string())?
            .take(MAX + 1)
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        if bytes.len() as u64 > MAX {
            return Err("Tệp quá lớn.".to_string());
        }
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}
