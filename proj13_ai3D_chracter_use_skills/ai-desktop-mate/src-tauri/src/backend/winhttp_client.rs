#![cfg(windows)]

use std::ffi::c_void;
use std::os::raw::c_char;
use std::sync::OnceLock;

#[link(name = "kernel32")]
unsafe extern "system" {
    fn LoadLibraryA(lp_lib_file_name: *const c_char) -> *mut c_void;
    fn GetProcAddress(h_module: *mut c_void, lp_proc_name: *const c_char) -> *mut c_void;
}

type HInternet = *mut c_void;

const WINHTTP_ACCESS_TYPE_DEFAULT_PROXY: u32 = 0;
const WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY: u32 = 4;
const WINHTTP_FLAG_SECURE: u32 = 0x0080_0000;
const WINHTTP_ADDREQ_FLAG_ADD: u32 = 0x2000_0000;
const WINHTTP_ADDREQ_FLAG_REPLACE: u32 = 0x8000_0000;

type FnWinHttpOpen = unsafe extern "system" fn(
    *const u16, u32, *const u16, *const u16, u32,
) -> HInternet;
type FnWinHttpConnect = unsafe extern "system" fn(
    HInternet, *const u16, u16, u32,
) -> HInternet;
type FnWinHttpOpenRequest = unsafe extern "system" fn(
    HInternet, *const u16, *const u16, *const u16, *const u16, *const *const u16, u32,
) -> HInternet;
type FnWinHttpAddRequestHeaders = unsafe extern "system" fn(
    HInternet, *const u16, u32, u32,
) -> i32;
type FnWinHttpSendRequest = unsafe extern "system" fn(
    HInternet, *const u16, u32, *const c_void, u32, u32, usize,
) -> i32;
type FnWinHttpReceiveResponse = unsafe extern "system" fn(HInternet, *mut c_void) -> i32;
type FnWinHttpQueryDataAvailable = unsafe extern "system" fn(HInternet, *mut u32) -> i32;
type FnWinHttpReadData = unsafe extern "system" fn(HInternet, *mut c_void, u32, *mut u32) -> i32;
type FnWinHttpSetTimeouts = unsafe extern "system" fn(HInternet, i32, i32, i32, i32) -> i32;
type FnWinHttpCloseHandle = unsafe extern "system" fn(HInternet) -> i32;

pub struct WinHttpClient {
    session: usize,
    connect: FnWinHttpConnect,
    open_request: FnWinHttpOpenRequest,
    add_headers: FnWinHttpAddRequestHeaders,
    send_request: FnWinHttpSendRequest,
    receive_response: FnWinHttpReceiveResponse,
    query_available: FnWinHttpQueryDataAvailable,
    read_data: FnWinHttpReadData,
    set_timeouts: FnWinHttpSetTimeouts,
    close_handle: FnWinHttpCloseHandle,
}

unsafe impl Send for WinHttpClient {}
unsafe impl Sync for WinHttpClient {}

static CLIENT: OnceLock<Option<WinHttpClient>> = OnceLock::new();

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

struct ParsedUrl {
    host: String,
    port: u16,
    path_and_query: String,
    is_https: bool,
}

fn parse_url(url: &str) -> Result<ParsedUrl, String> {
    let trimmed = url.trim();
    let (is_https, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        (true, r)
    } else if let Some(r) = trimmed.strip_prefix("http://") {
        (false, r)
    } else {
        return Err(format!("URL không hợp lệ: {trimmed}"));
    };
    let (authority, path_and_query) = match rest.find('/') {
        Some(i) => (&rest[..i], rest[i..].to_string()),
        None => (rest, "/".to_string()),
    };
    let (host, port) = match authority.rfind(':') {
        Some(i) => {
            if let Ok(p) = authority[i + 1..].parse::<u16>() {
                (authority[..i].to_string(), p)
            } else {
                (authority.to_string(), if is_https { 443 } else { 80 })
            }
        }
        None => (authority.to_string(), if is_https { 443 } else { 80 }),
    };
    if host.is_empty() {
        return Err(format!("Thiếu host trong URL: {trimmed}"));
    }
    Ok(ParsedUrl {
        host,
        port,
        path_and_query,
        is_https,
    })
}

pub fn get_client() -> Option<&'static WinHttpClient> {
    CLIENT
        .get_or_init(|| unsafe {
            let hmod = LoadLibraryA(b"winhttp.dll\0".as_ptr() as *const c_char);
            if hmod.is_null() {
                return None;
            }
            macro_rules! sym {
                ($name:literal, $ty:ty) => {{
                    let p = GetProcAddress(hmod, concat!($name, "\0").as_ptr() as *const c_char);
                    if p.is_null() {
                        return None;
                    }
                    std::mem::transmute::<*mut c_void, $ty>(p)
                }};
            }
            let open = sym!("WinHttpOpen", FnWinHttpOpen);
            let connect = sym!("WinHttpConnect", FnWinHttpConnect);
            let open_request = sym!("WinHttpOpenRequest", FnWinHttpOpenRequest);
            let add_headers = sym!("WinHttpAddRequestHeaders", FnWinHttpAddRequestHeaders);
            let send_request = sym!("WinHttpSendRequest", FnWinHttpSendRequest);
            let receive_response = sym!("WinHttpReceiveResponse", FnWinHttpReceiveResponse);
            let query_available = sym!("WinHttpQueryDataAvailable", FnWinHttpQueryDataAvailable);
            let read_data = sym!("WinHttpReadData", FnWinHttpReadData);
            let set_timeouts = sym!("WinHttpSetTimeouts", FnWinHttpSetTimeouts);
            let close_handle = sym!("WinHttpCloseHandle", FnWinHttpCloseHandle);

            let ua = to_wide("DuckAIManager/2.0");
            let mut session = open(
                ua.as_ptr(),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                std::ptr::null(),
                std::ptr::null(),
                0,
            );
            if session.is_null() {
                session = open(
                    ua.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    std::ptr::null(),
                    std::ptr::null(),
                    0,
                );
            }
            if session.is_null() {
                return None;
            }
            Some(WinHttpClient {
                session: session as usize,
                connect,
                open_request,
                add_headers,
                send_request,
                receive_response,
                query_available,
                read_data,
                set_timeouts,
                close_handle,
            })
        })
        .as_ref()
}

pub fn is_available() -> bool {
    get_client().is_some()
}

struct HandleGuard {
    h: HInternet,
    close: FnWinHttpCloseHandle,
}

impl Drop for HandleGuard {
    fn drop(&mut self) {
        if !self.h.is_null() {
            unsafe {
                (self.close)(self.h);
            }
        }
    }
}

pub fn post_streaming_cancellable<F, C>(
    url: &str,
    headers: &[(&str, String)],
    payload_bytes: &[u8],
    timeout_ms: i32,
    cancel_check: C,
    mut on_chunk: F,
) -> Result<(), String>
where
    F: FnMut(&[u8]),
    C: Fn() -> bool,
{
    if cancel_check() {
        return Err("USER_ABORTED".to_string());
    }
    let client = get_client().ok_or_else(|| "winhttp.dll không khả dụng".to_string())?;
    let parsed = parse_url(url)?;
    let host_w = to_wide(&parsed.host);
    let method_w = to_wide("POST");
    let path_w = to_wide(&parsed.path_and_query);

    unsafe {
        let h_conn = (client.connect)(client.session as HInternet, host_w.as_ptr(), parsed.port, 0);
        if h_conn.is_null() {
            return Err(format!("WinHttpConnect thất bại tới {}", parsed.host));
        }
        let _conn_guard = HandleGuard {
            h: h_conn,
            close: client.close_handle,
        };

        let flags = if parsed.is_https { WINHTTP_FLAG_SECURE } else { 0 };
        let h_req = (client.open_request)(
            h_conn,
            method_w.as_ptr(),
            path_w.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            std::ptr::null(),
            flags,
        );
        if h_req.is_null() {
            return Err("WinHttpOpenRequest thất bại".to_string());
        }
        let _req_guard = HandleGuard {
            h: h_req,
            close: client.close_handle,
        };

        let recv_timeout_ms = timeout_ms.clamp(8_000, 35_000);
        let _ = (client.set_timeouts)(h_req, 8_000, 8_000, 15_000, recv_timeout_ms);

        let mut hdr_block =
            String::from("Content-Type: application/json\r\nConnection: keep-alive\r\n");
        for (k, v) in headers {
            hdr_block.push_str(k);
            hdr_block.push_str(": ");
            hdr_block.push_str(v);
            hdr_block.push_str("\r\n");
        }
        let hdr_w = to_wide(&hdr_block);
        let _ = (client.add_headers)(
            h_req,
            hdr_w.as_ptr(),
            (hdr_w.len().saturating_sub(1)) as u32,
            WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE,
        );

        if cancel_check() {
            return Err("USER_ABORTED".to_string());
        }

        let body_ptr = if payload_bytes.is_empty() {
            std::ptr::null()
        } else {
            payload_bytes.as_ptr() as *const c_void
        };
        let body_len = payload_bytes.len() as u32;
        let sent = (client.send_request)(
            h_req,
            std::ptr::null(),
            0,
            body_ptr,
            body_len,
            body_len,
            0,
        );
        if sent == 0 {
            return Err("WinHttpSendRequest thất bại (lỗi kết nối mạng hoặc TLS)".to_string());
        }

        if cancel_check() {
            return Err("USER_ABORTED".to_string());
        }

        if (client.receive_response)(h_req, std::ptr::null_mut()) == 0 {
            return Err("WinHttpReceiveResponse thất bại (timeout hoặc mất kết nối)".to_string());
        }

        let mut buf = vec![0u8; 8192];
        loop {
            if cancel_check() {
                return Err("USER_ABORTED".to_string());
            }
            let mut avail: u32 = 0;
            if (client.query_available)(h_req, &mut avail) == 0 {
                return Err("WinHTTP: interrupted response".to_string());
            }
            if avail == 0 {
                break;
            }
            if cancel_check() {
                return Err("USER_ABORTED".to_string());
            }
            let to_read = (avail as usize).min(buf.len()) as u32;
            let mut read: u32 = 0;
            if (client.read_data)(h_req, buf.as_mut_ptr() as *mut c_void, to_read, &mut read) == 0
            {
                return Err("WinHTTP: stream read failed".to_string());
            }
            if read == 0 {
                break;
            }
            on_chunk(&buf[..read as usize]);
        }
    }
    Ok(())
}

pub fn post_streaming<F>(
    url: &str,
    headers: &[(&str, String)],
    payload_bytes: &[u8],
    timeout_ms: i32,
    on_chunk: F,
) -> Result<(), String>
where
    F: FnMut(&[u8]),
{
    post_streaming_cancellable(url, headers, payload_bytes, timeout_ms, || false, on_chunk)
}

pub fn post_bytes_cancellable<C>(
    url: &str,
    headers: &[(&str, String)],
    payload_bytes: &[u8],
    timeout_ms: i32,
    cancel_check: C,
) -> Result<Vec<u8>, String>
where
    C: Fn() -> bool,
{
    let mut out = Vec::with_capacity(4096);
    post_streaming_cancellable(url, headers, payload_bytes, timeout_ms, cancel_check, |chunk| {
        out.extend_from_slice(chunk);
    })?;
    Ok(out)
}

pub fn post_bytes(
    url: &str,
    headers: &[(&str, String)],
    payload_bytes: &[u8],
    timeout_ms: i32,
) -> Result<Vec<u8>, String> {
    post_bytes_cancellable(url, headers, payload_bytes, timeout_ms, || false)
}
