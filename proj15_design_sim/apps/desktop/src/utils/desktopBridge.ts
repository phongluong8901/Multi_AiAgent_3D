/**
 * Desktop & Web Runtime Bridge for RoboCAD Studio.
 *
 * - In Native PC Desktop mode (hosted directly by embedded FastAPI on 127.0.0.1:<port>),
 *   API calls are same-origin (""), eliminating CORS preflights and supporting any dynamic port.
 * - In Web Dev mode (Vite on 127.0.0.1:1420), API calls target http://127.0.0.1:18472.
 * - File exports automatically open a native Windows Save File dialog when running in
 *   the pywebview desktop window, and fall back to browser blob download on the web.
 */

interface PyWebViewDesktopApi {
  get_runtime_info: () => Promise<{
    mode: string;
    engine: string;
    port: number;
    workspace: string;
  }>;
  open_folder: (relPath?: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  save_file_base64: (
    filename: string,
    contentBase64: string
  ) => Promise<{ ok: boolean; cancelled?: boolean; path?: string; size_bytes?: number }>;
}

declare global {
  interface Window {
    pywebview?: {
      api?: PyWebViewDesktopApi;
    };
  }
}

export function resolveApiBase(): string {
  if (typeof window === "undefined") return "http://127.0.0.1:18472";
  const { protocol, hostname, port } = window.location;
  // When served directly by embedded FastAPI sidecar (PC Desktop App or direct 18472),
  // use same-origin so it works seamlessly on 18472 or any fallback ephemeral port.
  if (
    (protocol === "http:" || protocol === "https:") &&
    (hostname === "127.0.0.1" || hostname === "localhost") &&
    port !== "1420" &&
    port !== "5173" &&
    port !== "4173"
  ) {
    return "";
  }
  return "http://127.0.0.1:18472";
}

export const API_BASE = resolveApiBase();

export function isNativeDesktopApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.pywebview?.api ||
      (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  );
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

/**
 * Save a generated Blob via native Windows Save Dialog in PC App mode,
 * or standard browser download in Web mode.
 */
export async function saveExportBlob(
  blob: Blob,
  filename: string
): Promise<{ saved: boolean; cancelled?: boolean; path?: string }> {
  const api = typeof window !== "undefined" ? window.pywebview?.api : undefined;
  if (api?.save_file_base64) {
    try {
      const b64 = await blobToBase64(blob);
      const res = await api.save_file_base64(filename, b64);
      if (res.cancelled) return { saved: false, cancelled: true };
      if (res.ok) return { saved: true, path: res.path };
    } catch {
      // Fall through to browser download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { saved: true };
}

export async function openWorkspaceFolder(
  relPath: string = "workspace/exports"
): Promise<{ ok: boolean; path?: string }> {
  const api = typeof window !== "undefined" ? window.pywebview?.api : undefined;
  if (!api?.open_folder) return { ok: false };
  try {
    return await api.open_folder(relPath);
  } catch {
    return { ok: false };
  }
}
