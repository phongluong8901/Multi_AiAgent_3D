//! Optional local task summaries. This store never contains screenshots, tool
//! arguments, chat replies or credentials from application configuration.
use serde::{Deserialize, Serialize};
use std::{fs, io, path::PathBuf};

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Summary {
    title: String,
    mode: String,
    engine: String,
    status: String,
    started: u64,
    duration: u64,
    count: u32,
}

fn path() -> io::Result<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA").ok_or(io::ErrorKind::NotFound)?;
    Ok(PathBuf::from(base).join("SkyDuck").join("tasks-v1.json"))
}

fn validate(rows: Vec<Summary>) -> io::Result<Vec<Summary>> {
    if rows.len() > 50
        || rows.iter().any(|r| {
            r.title.chars().count() > 240
                || r.engine.len() > 80
                || !matches!(r.mode.as_str(), "act" | "ask" | "guide")
                || !matches!(r.status.as_str(), "ended" | "error" | "cancelled" | "limit")
        })
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(rows)
}

pub fn load() -> io::Result<Option<Vec<Summary>>> {
    let path = path()?;
    if !path.try_exists()? {
        return Ok(None);
    }
    if fs::metadata(&path)?.len() > 128 * 1024 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(Some(validate(serde_json::from_slice(&fs::read(path)?)?)?))
}

pub fn save(rows: Option<Vec<Summary>>) -> io::Result<()> {
    let path = path()?;
    if let Some(rows) = rows {
        let bytes = serde_json::to_vec(&validate(rows)?)?;
        if bytes.len() > 128 * 1024 {
            return Err(io::ErrorKind::InvalidData.into());
        }
        fs::create_dir_all(path.parent().unwrap())?;
        let tmp = path.with_extension("tmp");
        fs::write(&tmp, bytes)?;
        fs::rename(tmp, path)
    } else if path.try_exists()? {
        fs::remove_file(path)
    } else {
        Ok(())
    }
}

#[test]
fn only_bounded_summaries() {
    let mut row = serde_json::json!({"title":"Đọc tài liệu","mode":"ask","engine":"Auto","started":1,"duration":7,"count":2,"status":"ended"});
    assert!(validate(serde_json::from_value(serde_json::json!([row])).unwrap()).is_ok());
    row["image"] = serde_json::json!("ignored");
    assert!(serde_json::from_value::<Summary>(row).is_err());
}
