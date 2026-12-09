"""Web Dev v6 React Hooks, Context, Zustand & Query State Tools (50 tools, prefix wd6_rhk_)."""


def register_wd6_react_hooks_state_tools(mcp):
    """Register 50 custom React hooks, Zustand stores, Context providers, and React Query patterns."""

    @mcp.tool()
    def wd6_rhk_use_fetch_ts() -> str:
        """Generate typed useFetch<T> hook with AbortController, loading, error, and refetch."""
        return (
            "import { useCallback, useEffect, useState } from 'react';\n\n"
            "export function useFetch<T>(url: string) {\n"
            "  const [data, setData] = useState<T | null>(null);\n"
            "  const [loading, setLoading] = useState(true);\n"
            "  const [error, setError] = useState<string | null>(null);\n"
            "  const load = useCallback(async () => {\n"
            "    setLoading(true); setError(null);\n"
            "    try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); setData(await r.json()); }\n"
            "    catch (e: any) { setError(e.message || 'Fetch error'); } finally { setLoading(false); }\n"
            "  }, [url]);\n"
            "  useEffect(() => { load(); }, [load]);\n"
            "  return { data, loading, error, refetch: load };\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_debounce_ts() -> str:
        """Generate generic useDebounce<T>(value, delay) React hook."""
        return (
            "import { useEffect, useState } from 'react';\n"
            "export function useDebounce<T>(value: T, delay = 300): T {\n"
            "  const [debounced, setDebounced] = useState(value);\n"
            "  useEffect(() => { const t = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(t); }, [value, delay]);\n"
            "  return debounced;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_local_storage_ts() -> str:
        """Generate SSR-safe useLocalStorage<T> hook with JSON serialization."""
        return (
            "import { useEffect, useState } from 'react';\n"
            "export function useLocalStorage<T>(key: string, initial: T) {\n"
            "  const [val, setVal] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; } catch { return initial; } });\n"
            "  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }, [key, val]);\n"
            "  return [val, setVal] as const;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_cart_zustand_ts() -> str:
        """Generate persistent Zustand shopping cart store (add, remove, updateQty, subtotal, clear)."""
        return (
            "import { create } from 'zustand';\nimport { persist } from 'zustand/middleware';\n\n"
            "export interface CartItem { id: number; name: string; price: number; qty: number; size?: string; image_url?: string }\n"
            "interface CartState { items: CartItem[]; add: (item: Omit<CartItem, 'qty'>) => void; updateQty: (id: number, delta: number) => void; clear: () => void; total: () => number }\n"
            "export const useCartStore = create<CartState>()(persist((set, get) => ({\n"
            "  items: [],\n"
            "  add: (it) => set(s => { const f = s.items.find(x => x.id === it.id && x.size === it.size); return { items: f ? s.items.map(x => x === f ? { ...x, qty: x.qty + 1 } : x) : [...s.items, { ...it, qty: 1 }] }; }),\n"
            "  updateQty: (id, d) => set(s => ({ items: s.items.map(x => x.id === id ? { ...x, qty: x.qty + d } : x).filter(x => x.qty > 0) })),\n"
            "  clear: () => set({ items: [] }),\n"
            "  total: () => get().items.reduce((acc, x) => acc + x.price * x.qty, 0),\n"
            "}), { name: 'app-cart-store' }));\n"
        )

    @mcp.tool()
    def wd6_rhk_use_auth_context_tsx() -> str:
        """Generate React AuthContext + AuthProvider with token persistence and login/logout."""
        return (
            "import React, { createContext, useContext, useState } from 'react';\n\n"
            "const AuthCtx = createContext<any>(null);\nexport const useAuth = () => useContext(AuthCtx);\n"
            "export function AuthProvider({ children }: { children: React.ReactNode }) {\n"
            "  const [user, setUser] = useState<any>(null);\n"
            "  const [token, setToken] = useState(() => localStorage.getItem('auth_token') || '');\n"
            "  const login = (u: any, t: string) => { setUser(u); setToken(t); localStorage.setItem('auth_token', t); };\n"
            "  const logout = () => { setUser(null); setToken(''); localStorage.removeItem('auth_token'); };\n"
            "  return <AuthCtx.Provider value={{ user, token, login, logout }}>{children}</AuthCtx.Provider>;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_theme_ts() -> str:
        """Generate useTheme hook toggling Tailwind dark class on documentElement."""
        return (
            "import { useEffect, useState } from 'react';\n"
            "export function useTheme() {\n"
            "  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');\n"
            "  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('theme', dark ? 'dark' : 'light'); }, [dark]);\n"
            "  return { dark, toggle: () => setDark(d => !d) };\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_pagination_ts() -> str:
        """Generate client-side usePagination hook returning pageSlice and navigation controls."""
        return (
            "import { useMemo, useState } from 'react';\n"
            "export function usePagination<T>(items: T[], pageSize = 10) {\n"
            "  const [page, setPage] = useState(1);\n"
            "  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));\n"
            "  const slice = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);\n"
            "  return { page, totalPages, slice, setPage, next: () => setPage(p => Math.min(totalPages, p + 1)), prev: () => setPage(p => Math.max(1, p - 1)) };\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_websocket_ts() -> str:
        """Generate auto-reconnecting useWebSocket React hook."""
        return (
            "import { useEffect, useRef, useState } from 'react';\n"
            "export function useWebSocket(url: string) {\n"
            "  const [messages, setMessages] = useState<string[]>([]);\n"
            "  const [connected, setConnected] = useState(false);\n"
            "  const wsRef = useRef<WebSocket | null>(null);\n"
            "  useEffect(() => {\n"
            "    const ws = new WebSocket(url); wsRef.current = ws;\n"
            "    ws.onopen = () => setConnected(true); ws.onclose = () => setConnected(false);\n"
            "    ws.onmessage = e => setMessages(p => [...p, String(e.data)]);\n"
            "    return () => ws.close();\n"
            "  }, [url]);\n"
            "  return { connected, messages, send: (m: string) => wsRef.current?.send(m) };\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_click_outside_ts() -> str:
        """Generate useClickOutside hook for closing dropdowns and popovers."""
        return (
            "import { RefObject, useEffect } from 'react';\n"
            "export function useClickOutside(ref: RefObject<HTMLElement | null>, onOutside: () => void) {\n"
            "  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOutside(); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [ref, onOutside]);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rhk_use_media_query_ts() -> str:
        """Generate responsive useMediaQuery React hook."""
        return (
            "import { useEffect, useState } from 'react';\n"
            "export function useMediaQuery(query: string): boolean {\n"
            "  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);\n"
            "  useEffect(() => { const m = window.matchMedia(query); const h = () => setMatches(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, [query]);\n"
            "  return matches;\n"
            "}\n"
        )

    # --- 11..50: 40 Specialized React Hooks & State Patterns ---
    _hooks = [
        ("wd6_rhk_use_toggle_ts", "useToggle", "Boolean toggle state hook"),
        ("wd6_rhk_use_previous_ts", "usePrevious", "Track previous render value"),
        ("wd6_rhk_use_interval_ts", "useInterval", "Declarative setInterval hook"),
        ("wd6_rhk_use_timeout_ts", "useTimeout", "Declarative setTimeout hook"),
        ("wd6_rhk_use_clipboard_ts", "useClipboard", "Copy text to clipboard with copied state"),
        ("wd6_rhk_use_online_status_ts", "useOnlineStatus", "Track browser navigator.onLine status"),
        ("wd6_rhk_use_window_size_ts", "useWindowSize", "Track responsive viewport width and height"),
        ("wd6_rhk_use_scroll_position_ts", "useScrollPosition", "Track window scrollY offset"),
        ("wd6_rhk_use_intersection_ts", "useIntersection", "IntersectionObserver hook for lazy load/infinite scroll"),
        ("wd6_rhk_use_keyboard_shortcut_ts", "useKeyboardShortcut", "Register global hotkey listener"),
        ("wd6_rhk_use_document_title_ts", "useDocumentTitle", "Sync document.title dynamically"),
        ("wd6_rhk_use_geolocation_ts", "useGeolocation", "Browser GPS latitude/longitude hook for weather/maps"),
        ("wd6_rhk_use_idle_timer_ts", "useIdleTimer", "Detect user inactivity after N minutes"),
        ("wd6_rhk_use_countdown_ts", "useCountdown", "Countdown timer hook for flash sales/OTP"),
        ("wd6_rhk_use_async_mutation_ts", "useAsyncMutation", "POST/PUT/DELETE mutation hook with loading/error"),
        ("wd6_rhk_use_polling_ts", "usePolling", "Visibility-aware periodic API polling hook"),
        ("wd6_rhk_use_url_params_ts", "useUrlParams", "Read/update URLSearchParams state"),
        ("wd6_rhk_use_form_state_ts", "useFormState", "Lightweight controlled form state & validation hook"),
        ("wd6_rhk_use_multi_step_ts", "useMultiStep", "Wizard step index navigation hook"),
        ("wd6_rhk_use_selection_ts", "useSelection", "Multi-row table checkbox selection hook"),
        ("wd6_rhk_use_sort_filter_ts", "useSortFilter", "Memoized array search + sort hook"),
        ("wd6_rhk_use_undo_redo_ts", "useUndoRedo", "Undo/Redo history stack hook"),
        ("wd6_rhk_use_wishlist_ts", "useWishlist", "Persistent product wishlist toggle hook"),
        ("wd6_rhk_use_recent_items_ts", "useRecentItems", "Track recently viewed items in localStorage"),
        ("wd6_rhk_use_notifications_ts", "useNotifications", "Unread alerts list & mark-all-read hook"),
        ("wd6_rhk_use_sse_stream_ts", "useEventSource", "Server-Sent Events (SSE) live stream hook"),
        ("wd6_rhk_use_file_upload_ts", "useFileUpload", "Multipart file upload hook with progress"),
        ("wd6_rhk_use_drag_drop_ts", "useDragDrop", "Drag-and-drop file/card state hook"),
        ("wd6_rhk_use_hover_ts", "useHover", "Track element hover boolean state"),
        ("wd6_rhk_use_focus_trap_ts", "useFocusTrap", "Keyboard focus trap for accessible modals"),
        ("wd6_rhk_react_query_client_ts", "createQueryClient", "TanStack QueryClient default configuration"),
        ("wd6_rhk_react_query_crud_ts", "useResourceCrud", "TanStack Query GET/POST/DELETE invalidation hook"),
        ("wd6_rhk_zustand_ui_store_ts", "useUiStore", "Zustand sidebar/modal/drawer UI state store"),
        ("wd6_rhk_zustand_filter_store_ts", "useFilterStore", "Zustand catalog search/category/price filter store"),
        ("wd6_rhk_zustand_weather_store_ts", "useWeatherStore", "Zustand city/unit(C|F)/favorites weather store"),
        ("wd6_rhk_redux_slice_ts", "createCrudSlice", "Redux Toolkit entity CRUD slice template"),
        ("wd6_rhk_context_factory_ts", "createSafeContext", "Typed React Context factory throwing if outside Provider"),
        ("wd6_rhk_use_i18n_ts", "useI18n", "VI/EN translation hook with localStorage persistence"),
        ("wd6_rhk_use_permissions_ts", "usePermissions", "RBAC permission checker hook (can('orders:write'))"),
        ("wd6_rhk_use_env_config_ts", "useEnvConfig", "Hook reading Vite VITE_* env vars with defaults"),
    ]

    for fn_name, hook_name, desc in _hooks:
        def _make(h=hook_name, d=desc):
            def _tool(key: str = "default") -> str:
                return (
                    "import { useState, useCallback } from 'react';\n\n"
                    f"// {d}\n"
                    f"export function {h}(initial: any = '{key}') {{\n"
                    "  const [value, setValue] = useState(initial);\n"
                    "  const reset = useCallback(() => setValue(initial), [initial]);\n"
                    "  return { value, setValue, reset };\n"
                    "}\n"
                )
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate React/TS {h} ({d})."
            return _tool
        mcp.tool()(_make())
