use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::io::Write;
use std::net::TcpStream;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn extract_query_param(raw_path: &str, key: &str) -> Option<String> {
    let (_, qs) = raw_path.split_once('?')?;
    for pair in qs.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        if k == key {
            return Some(v.replace('+', " "));
        }
    }
    None
}

pub fn extract_app_id_from_referer(referer: Option<&str>) -> Option<String> {
    let r = referer?;
    let idx = r.find("/apps/")?;
    let tail = &r[idx + 6..];
    let raw_id = tail.split(|c| c == '/' || c == '?' || c == '#').next()?;
    let clean = crate::backend::live_web_apps::sanitize_app_id(raw_id);
    if clean.is_empty() {
        None
    } else {
        Some(clean)
    }
}

pub fn validate_public_https_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 2048
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("URL khong hop le hoac qua dai.".to_string());
    }
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("HTTPS://"))
        .ok_or_else(|| "Chi cho phep proxy URL HTTPS cong khai hop le.".to_string())?;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return Err("Host URL khong hop le.".to_string());
    }
    let host_raw = if authority.starts_with('[') {
        authority
            .split(']')
            .next()
            .unwrap_or("")
            .trim_start_matches('[')
    } else {
        authority.split(':').next().unwrap_or("")
    };
    let host = host_raw.to_ascii_lowercase();
    if host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || host.ends_with(".internal")
        || host == "::1"
        || host.starts_with("127.")
        || host.starts_with("10.")
        || host.starts_with("192.168.")
        || host.starts_with("169.254.")
        || host.starts_with("0.")
        || host.starts_with("fe80")
        || host.starts_with("fc")
        || host.starts_with("fd")
    {
        return Err("Khong cho phep proxy toi dia chi noi bo hoac localhost.".to_string());
    }
    let octets: Vec<u8> = host
        .split('.')
        .filter_map(|p| p.parse::<u8>().ok())
        .collect();
    if octets.len() == 4 {
        if (octets[0] == 172 && (16..=31).contains(&octets[1]))
            || (octets[0] == 100 && (64..=127).contains(&octets[1]))
        {
            return Err("Khong cho phep proxy toi dai IP rieng hoac CGNAT.".to_string());
        }
    }
    Ok(trimmed.to_string())
}

#[derive(Clone, Debug)]
pub struct LiveAppDbEvent {
    pub seq: u64,
    pub app_id: String,
    pub data_json: String,
    pub client_id: String,
}

pub struct LiveAppDbBus {
    pub events: Mutex<VecDeque<LiveAppDbEvent>>,
    pub next_seq: AtomicU64,
    pub notify: Condvar,
}

impl LiveAppDbBus {
    pub fn new() -> Self {
        Self {
            events: Mutex::new(VecDeque::with_capacity(64)),
            next_seq: AtomicU64::new(0),
            notify: Condvar::new(),
        }
    }

    pub fn push(&self, app_id: String, data_json: String, client_id: String) {
        let seq = self.next_seq.fetch_add(1, Ordering::SeqCst) + 1;
        if let Ok(mut guard) = self.events.lock() {
            if guard.len() >= 64 {
                guard.pop_front();
            }
            guard.push_back(LiveAppDbEvent {
                seq,
                app_id,
                data_json,
                client_id,
            });
        }
        self.notify.notify_all();
    }
}

static LIVE_APP_DB_BUS: OnceLock<Arc<LiveAppDbBus>> = OnceLock::new();

pub fn live_app_db_bus() -> &'static Arc<LiveAppDbBus> {
    LIVE_APP_DB_BUS.get_or_init(|| Arc::new(LiveAppDbBus::new()))
}

pub fn send_http_response(
    stream: &mut TcpStream,
    status_line: &str,
    content_type: &str,
    body: &str,
) {
    let bytes = body.as_bytes();
    let header = format!(
        "HTTP/1.1 {status_line}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Duck-Pin, X-Duck-Client, X-Duck-App-Token, X-Duck-App-Id\r\nConnection: close\r\n\r\n",
        bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(bytes);
    let _ = stream.flush();
}

#[derive(Clone, Debug, Serialize)]
pub struct LiveAppJobRecord {
    pub job_id: String,
    pub kind: String,
    pub target: String,
    pub status: String,
    pub progress_msg: String,
    pub created_at_ms: u64,
    pub finished_at_ms: Option<u64>,
    pub result: Option<serde_json::Value>,
    pub error: Option<String>,
}

pub struct LiveAppJobStore {
    pub jobs: Mutex<HashMap<String, LiveAppJobRecord>>,
    pub seq: AtomicU64,
    pub notify: Condvar,
}

impl LiveAppJobStore {
    pub fn new() -> Self {
        Self {
            jobs: Mutex::new(HashMap::new()),
            seq: AtomicU64::new(1),
            notify: Condvar::new(),
        }
    }

    fn now_ms() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0)
    }

    pub fn create_job(&self, kind: &str, target: &str) -> LiveAppJobRecord {
        let n = self.seq.fetch_add(1, Ordering::SeqCst);
        let now = Self::now_ms();
        let rec = LiveAppJobRecord {
            job_id: format!("job_{now}_{n}"),
            kind: kind.to_string(),
            target: target.to_string(),
            status: "running".to_string(),
            progress_msg: "Đang khởi chạy tác vụ nền...".to_string(),
            created_at_ms: now,
            finished_at_ms: None,
            result: None,
            error: None,
        };
        let mut guard = self.jobs.lock().unwrap_or_else(|e| e.into_inner());
        if guard.len() >= 48 {
            if let Some(oldest_id) = guard
                .values()
                .min_by_key(|r| r.created_at_ms)
                .map(|r| r.job_id.clone())
            {
                guard.remove(&oldest_id);
            }
        }
        guard.insert(rec.job_id.clone(), rec.clone());
        self.notify.notify_all();
        rec
    }

    pub fn finish_job(
        &self,
        job_id: &str,
        ok: bool,
        result: Option<serde_json::Value>,
        error: Option<String>,
    ) {
        let now = Self::now_ms();
        let mut guard = self.jobs.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(rec) = guard.get_mut(job_id) {
            rec.status = if ok { "done".to_string() } else { "error".to_string() };
            rec.progress_msg = if ok {
                "Hoàn tất tác vụ.".to_string()
            } else {
                error.clone().unwrap_or_else(|| "Tác vụ thất bại.".to_string())
            };
            rec.finished_at_ms = Some(now);
            rec.result = result;
            rec.error = error;
        }
        self.notify.notify_all();
    }

    pub fn get_job(&self, job_id: &str) -> Option<LiveAppJobRecord> {
        let guard = self.jobs.lock().unwrap_or_else(|e| e.into_inner());
        guard.get(job_id).cloned()
    }
}

static LIVE_APP_JOB_STORE: OnceLock<Arc<LiveAppJobStore>> = OnceLock::new();

pub fn live_app_job_store() -> &'static Arc<LiveAppJobStore> {
    LIVE_APP_JOB_STORE.get_or_init(|| Arc::new(LiveAppJobStore::new()))
}

const VENDOR_DUCK_CSV_JS: &str = r#"(function(){
window.DuckCSV={
  parse:function(text){
    var rows=[],row=[],cur='',inQ=false,s=String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
    for(var i=0;i<s.length;i++){
      var c=s[i],n=s[i+1];
      if(inQ){if(c==='"'&&n==='"'){cur+='"';i++;}else if(c==='"'){inQ=false;}else{cur+=c;}}
      else{if(c==='"'){inQ=true;}else if(c===','){row.push(cur);cur='';}else if(c==='\n'){row.push(cur);rows.push(row);row=[];cur='';}else{cur+=c;}}
    }
    if(cur.length||row.length){row.push(cur);rows.push(row);}
    return rows.filter(function(r){return r.some(function(x){return String(x).trim()!=='';});});
  },
  stringify:function(rows){
    return (rows||[]).map(function(r){return (r||[]).map(function(v){var t=String(v==null?'':v);return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;}).join(',');}).join('\n');
  },
  download:function(filename,rows){
    var blob=new Blob(['\ufeff'+this.stringify(rows)],{type:'text/csv;charset=utf-8;'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename||'export.csv';a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  }
};
})();"#;

const VENDOR_DUCK_MD_JS: &str = r#"(function(){
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
window.DuckMD={
  render:function(md){
    var lines=String(md||'').replace(/\r\n/g,'\n').split('\n'),out=[],inCode=false;
    for(var i=0;i<lines.length;i++){
      var l=lines[i];
      if(/^```/.test(l)){out.push(inCode?'</code></pre>':'<pre class="dui-code"><code>');inCode=!inCode;continue;}
      if(inCode){out.push(esc(l)+'\n');continue;}
      var h=esc(l)
        .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
        .replace(/`([^`]+)`/g,'<code>$1</code>');
      if(/^###\s+/.test(h))out.push('<h4>'+h.slice(4)+'</h4>');
      else if(/^##\s+/.test(h))out.push('<h3>'+h.slice(3)+'</h3>');
      else if(/^#\s+/.test(h))out.push('<h2>'+h.slice(2)+'</h2>');
      else if(/^[-*]\s+/.test(h))out.push('<div style="padding-left:12px">- '+h.slice(2)+'</div>');
      else if(!h.trim())out.push('<div style="height:6px"></div>');
      else out.push('<p style="margin:4px 0">'+h+'</p>');
    }
    if(inCode)out.push('</code></pre>');
    return out.join('');
  }
};
})();"#;

const VENDOR_DUCK_UTILS_JS: &str = r#"(function(){
window.DuckUtils={
  debounce:function(fn,ms){var t=null;return function(){var a=arguments,c=this;clearTimeout(t);t=setTimeout(function(){fn.apply(c,a);},ms||200);};},
  formatBytes:function(b){var n=Number(b)||0;if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';if(n<1073741824)return (n/1048576).toFixed(1)+' MB';return (n/1073741824).toFixed(2)+' GB';},
  formatDateVi:function(ts){try{return new Date(ts).toLocaleString('vi-VN');}catch(_){return String(ts||'');}},
  downloadText:function(name,text,mime){var b=new Blob([String(text||'')],{type:mime||'text/plain;charset=utf-8'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name||'file.txt';a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);}
};
})();"#;

pub fn get_offline_vendor_asset(name: &str) -> Option<(&'static str, &'static str)> {
    match name.trim() {
        "duck-csv.js" => Some(("application/javascript; charset=utf-8", VENDOR_DUCK_CSV_JS)),
        "duck-md.js" => Some(("application/javascript; charset=utf-8", VENDOR_DUCK_MD_JS)),
        "duck-utils.js" => Some(("application/javascript; charset=utf-8", VENDOR_DUCK_UTILS_JS)),
        _ => None,
    }
}
