import json
import os
import re
from pathlib import Path
from typing import Any


def register_wd_nextjs_react_tools(mcp):
    @mcp.tool()
    def wd_rx_nextjs_layout_tsx(title: str = "My App", description: str = "Built with Next.js") -> str:
        """Sinh file app/layout.tsx chuan Next.js App Router kem Metadata."""
        return f'''import type {{ Metadata }} from "next";
import "./globals.css";

export const metadata: Metadata = {{
  title: "{title}",
  description: "{description}",
}};

export default function RootLayout({{ children }}: {{ children: React.ReactNode }}) {{
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{{children}}</body>
    </html>
  );
}}'''

    @mcp.tool()
    def wd_rx_nextjs_page_tsx(heading: str = "Dashboard") -> str:
        """Sinh file app/page.tsx Server Component gon sach."""
        return f'''export default async function Page() {{
  return (
    <main className="max-w-6xl mx-auto p-6 space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{heading}</h1>
    </main>
  );
}}'''

    @mcp.tool()
    def wd_rx_nextjs_loading_tsx() -> str:
        """Sinh file app/loading.tsx cho Suspense loading state."""
        return '''export default function Loading() {
  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4 animate-pulse">
      <div className="h-8 w-48 bg-slate-200 rounded" />
      <div className="grid md:grid-cols-3 gap-4"><div className="h-32 bg-slate-200 rounded-xl" /><div className="h-32 bg-slate-200 rounded-xl" /><div className="h-32 bg-slate-200 rounded-xl" /></div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_rx_nextjs_error_tsx() -> str:
        """Sinh file app/error.tsx Client Error Boundary chuan Next.js."""
        return '''"use client";
export default function ErrorBoundary({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="max-w-md mx-auto my-20 p-6 rounded-xl border border-rose-200 bg-rose-50 text-center space-y-3">
      <h2 className="text-lg font-semibold text-rose-900">Something went wrong</h2>
      <p className="text-sm text-rose-700">{error.message}</p>
      <button onClick={reset} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm">Try again</button>
    </div>
  );
}'''

    @mcp.tool()
    def wd_rx_nextjs_not_found_tsx() -> str:
        """Sinh file app/not-found.tsx trang 404 chuyen nghiep."""
        return '''import Link from "next/link";
export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 space-y-3">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link href="/" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm">Back to home</Link>
    </div>
  );
}'''

    @mcp.tool()
    def wd_rx_nextjs_api_route_ts(resource: str = "items") -> str:
        """Sinh Next.js Route Handler app/api/<resource>/route.ts (GET + POST)."""
        return f'''import {{ NextRequest, NextResponse }} from "next/server";

export async function GET() {{
  return NextResponse.json({{ resource: "{resource}", data: [] }});
}}

export async function POST(req: NextRequest) {{
  const body = await req.json();
  return NextResponse.json({{ created: true, data: body }}, {{ status: 201 }});
}}'''

    @mcp.tool()
    def wd_rx_nextjs_server_action_ts(action_name: str = "createItem") -> str:
        """Sinh Next.js Server Action ('use server') kem revalidatePath."""
        return f'''"use server";
import {{ revalidatePath }} from "next/cache";

export async function {action_name}(formData: FormData) {{
  const title = String(formData.get("title") || "").trim();
  if (!title) return {{ error: "Title is required" }};
  revalidatePath("/");
  return {{ ok: true, title }};
}}'''

    @mcp.tool()
    def wd_rx_nextjs_middleware_ts(protected_prefix: str = "/dashboard") -> str:
        """Sinh Next.js middleware.ts bao ve route can dang nhap."""
        return f'''import {{ NextResponse }} from "next/server";
import type {{ NextRequest }} from "next/server";

export function middleware(request: NextRequest) {{
  const token = request.cookies.get("session")?.value;
  if (request.nextUrl.pathname.startsWith("{protected_prefix}") && !token) {{
    return NextResponse.redirect(new URL("/login", request.url));
  }}
  return NextResponse.next();
}}
export const config = {{ matcher: ["{protected_prefix}/:path*"] }};'''

    @mcp.tool()
    def wd_rx_zustand_store_ts(store_name: str = "useAppStore") -> str:
        """Sinh Zustand TypeScript store gon nhe cho state management."""
        return f'''import {{ create }} from "zustand";

interface AppState {{
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}}

export const {store_name} = create<AppState>((set) => ({{
  sidebarOpen: true,
  toggleSidebar: () => set((s) => ({{ sidebarOpen: !s.sidebarOpen }})),
  setSidebarOpen: (open) => set({{ sidebarOpen: open }}),
}}));'''

    @mcp.tool()
    def wd_rx_context_provider_tsx(name: str = "Auth") -> str:
        """Sinh React Context + Provider + custom hook use<Name> chuan TypeScript."""
        return f'''"use client";
import {{ createContext, useContext, useState }} from "react";

interface {name}ContextValue {{ user: string | null; setUser: (u: string | null) => void; }}
const {name}Context = createContext<{name}ContextValue | undefined>(undefined);

export function {name}Provider({{ children }}: {{ children: React.ReactNode }}) {{
  const [user, setUser] = useState<string | null>(null);
  return <{name}Context.Provider value={{{{ user, setUser }}}}>{{children}}</{name}Context.Provider>;
}}

export function use{name}() {{
  const ctx = useContext({name}Context);
  if (!ctx) throw new Error("use{name} must be used inside {name}Provider");
  return ctx;
}}'''

    @mcp.tool()
    def wd_rx_hook_debounce_ts() -> str:
        """Sinh custom React hook useDebounce<T> toi uu search input."""
        return '''import { useEffect, useState } from "react";
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const id = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(id); }, [value, delay]);
  return debounced;
}'''

    @mcp.tool()
    def wd_rx_hook_local_storage_ts() -> str:
        """Sinh custom React hook useLocalStorage<T> an toan voi SSR."""
        return '''import { useEffect, useState } from "react";
export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  useEffect(() => { try { const raw = localStorage.getItem(key); if (raw) setValue(JSON.parse(raw)); } catch {} }, [key]);
  const update = (next: T) => { setValue(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch {} };
  return [value, update] as const;
}'''

    @mcp.tool()
    def wd_rx_hook_fetch_ts() -> str:
        """Sinh custom React hook useFetch<T> co AbortController va error state."""
        return '''import { useEffect, useState } from "react";
export function useFetch<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    fetch(url, { signal: ctrl.signal }).then((r) => r.json()).then(setData).catch((e) => { if (e.name !== "AbortError") setError(String(e)); }).finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [url]);
  return { data, loading, error };
}'''

    @mcp.tool()
    def wd_rx_hook_media_query_ts() -> str:
        """Sinh custom React hook useMediaQuery theo doi responsive breakpoint."""
        return '''import { useEffect, useState } from "react";
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}'''

    @mcp.tool()
    def wd_rx_hook_click_outside_ts() -> str:
        """Sinh custom React hook useClickOutside de dong popover/modal."""
        return '''import { useEffect, RefObject } from "react";
export function useClickOutside(ref: RefObject<HTMLElement | null>, handler: () => void) {
  useEffect(() => {
    const listener = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) handler(); };
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [ref, handler]);
}'''

    @mcp.tool()
    def wd_rx_hook_copy_clipboard_ts() -> str:
        """Sinh custom React hook useCopyToClipboard."""
        return '''import { useState } from "react";
export function useCopyToClipboard(resetMs = 1500) {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), resetMs); };
  return { copied, copy };
}'''

    @mcp.tool()
    def wd_rx_hook_pagination_ts() -> str:
        """Sinh custom React hook usePagination quan ly trang va slice du lieu."""
        return '''import { useMemo, useState } from "react";
export function usePagination<T>(items: T[], pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const slice = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);
  return { page, totalPages, slice, setPage };
}'''

    @mcp.tool()
    def wd_rx_hook_toggle_ts() -> str:
        """Sinh custom React hook useToggle gon nhe."""
        return '''import { useCallback, useState } from "react";
export function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = useCallback(() => setOn((v) => !v), []);
  return { on, setOn, toggle };
}'''

    @mcp.tool()
    def wd_rx_hook_keypress_ts() -> str:
        """Sinh custom React hook useKeyPress lang nghe phim tat (VD: Escape)."""
        return '''import { useEffect } from "react";
export function useKeyPress(targetKey: string, handler: () => void) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === targetKey) handler(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [targetKey, handler]);
}'''

    @mcp.tool()
    def wd_rx_zod_schema_ts(model_name: str, fields: dict[str, str]) -> str:
        """Sinh Zod validation schema + inferred TypeScript type tu dictionary {field: string|number|boolean|email}."""
        tmap = {"string": "z.string().min(1)", "number": "z.number()", "boolean": "z.boolean()", "email": "z.string().email()", "url": "z.string().url()"}
        body = "\n  ".join(f"{k}: {tmap.get(v.lower(), 'z.string()')}," for k, v in fields.items())
        return f'''import {{ z }} from "zod";
export const {model_name}Schema = z.object({{
  {body}
}});
export type {model_name} = z.infer<typeof {model_name}Schema>;'''

    @mcp.tool()
    def wd_rx_typed_api_client_ts(base_env: str = "NEXT_PUBLIC_API_URL") -> str:
        """Sinh TypeScript fetch API client co xu ly loi JSON va generic response."""
        return f'''const BASE = process.env.{base_env} || "";
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {{
  const res = await fetch(`${{BASE}}${{path}}`, {{ headers: {{ "Content-Type": "application/json", ...(init?.headers || {{}}) }}, ...init }});
  if (!res.ok) throw new Error(`HTTP ${{res.status}}: ${{await res.text()}}`);
  return res.json() as Promise<T>;
}}'''

    @mcp.tool()
    def wd_rx_tanstack_query_hook_ts(name: str = "Items", endpoint: str = "/api/items") -> str:
        """Sinh React Query (TanStack Query) useQuery + useMutation hook."""
        return f'''import {{ useQuery, useMutation, useQueryClient }} from "@tanstack/react-query";
export function use{name}() {{
  return useQuery({{ queryKey: ["{name.lower()}"], queryFn: () => fetch("{endpoint}").then((r) => r.json()) }});
}}
export function useCreate{name}() {{
  const qc = useQueryClient();
  return useMutation({{
    mutationFn: (payload: unknown) => fetch("{endpoint}", {{ method: "POST", headers: {{ "Content-Type": "application/json" }}, body: JSON.stringify(payload) }}).then((r) => r.json()),
    onSuccess: () => qc.invalidateQueries({{ queryKey: ["{name.lower()}"] }}),
  }});
}}'''

    @mcp.tool()
    def wd_rx_i18n_helper_ts() -> str:
        """Sinh bo helper da ngon ngu (i18n) gon nhe cho React/Next.js."""
        return '''const DICT = { en: { welcome: "Welcome", save: "Save" }, vi: { welcome: "Chao mung", save: "Luu" } } as const;
export type Locale = keyof typeof DICT;
export function t(locale: Locale, key: keyof typeof DICT.en): string { return DICT[locale]?.[key] ?? DICT.en[key]; }'''

    @mcp.tool()
    def wd_rx_next_config_mjs(image_domains: list[str] | None = None) -> str:
        """Sinh file next.config.mjs toi uu images va strict mode."""
        pats = ", ".join(f'{{ protocol: "https", hostname: "{d}" }}' for d in (image_domains or ["images.unsplash.com"]))
        return f'''/** @type {{import('next').NextConfig}} */
const nextConfig = {{
  reactStrictMode: true,
  images: {{ remotePatterns: [{pats}] }},
}};
export default nextConfig;'''

    @mcp.tool()
    def wd_rx_tsconfig_strict_json() -> str:
        """Sinh cau hinh tsconfig.json strict mode chuan Next.js/React hien dai."""
        return json.dumps({
            "compilerOptions": {
                "target": "ES2022", "lib": ["dom", "dom.iterable", "esnext"], "strict": True,
                "noEmit": True, "esModuleInterop": True, "module": "esnext", "moduleResolution": "bundler",
                "resolveJsonModule": True, "isolatedModules": True, "jsx": "preserve", "paths": {"@/*": ["./src/*"]},
            },
            "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
            "exclude": ["node_modules"],
        }, indent=2)

    @mcp.tool()
    def wd_rx_tailwind_config_ts() -> str:
        """Sinh tailwind.config.ts kem darkMode class va container mac dinh."""
        return '''import type { Config } from "tailwindcss";
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}"],
  theme: { extend: { container: { center: true, padding: "1.5rem" } } },
  plugins: [],
};
export default config;'''

    @mcp.tool()
    def wd_rx_cn_utility_ts() -> str:
        """Sinh ham tien ich gop className `cn(...)` (clsx + tailwind-merge)."""
        return '''import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }'''

    @mcp.tool()
    def wd_rx_vite_config_ts(port: int = 5173) -> str:
        """Sinh vite.config.ts voi React plugin va alias '@'."""
        return f'''import {{ defineConfig }} from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
export default defineConfig({{
  plugins: [react()],
  resolve: {{ alias: {{ "@": path.resolve(__dirname, "./src") }} }},
  server: {{ port: {port} }},
}});'''

    @mcp.tool()
    def wd_rx_generate_barrel_index(directory: str) -> str:
        """Tu dong sinh noi dung file barrel index.ts export cac component trong thu muc."""
        root = Path(directory).expanduser().resolve()
        lines = []
        for p in sorted(root.glob("*.tsx")):
            if p.stem != "index":
                lines.append(f'export * from "./{p.stem}";')
        for p in sorted(root.glob("*.ts")):
            if p.stem != "index" and not p.name.endswith(".d.ts"):
                lines.append(f'export * from "./{p.stem}";')
        return "\n".join(lines)

    @mcp.tool()
    def wd_rx_audit_client_vs_server_components(project_dir: str = ".") -> dict[str, Any]:
        """Quet thu muc Next.js phan loai file 'use client' so voi Server Components."""
        root = Path(project_dir).expanduser().resolve()
        client_files, server_files = [], []
        for p in root.rglob("*.tsx"):
            if any(x in p.parts for x in ("node_modules", ".next", "dist")):
                continue
            head = p.read_text(encoding="utf-8", errors="replace")[:200]
            if '"use client"' in head or "'use client'" in head:
                client_files.append(str(p.relative_to(root)))
            else:
                server_files.append(str(p.relative_to(root)))
        return {"client_count": len(client_files), "server_count": len(server_files), "client_files": client_files[:40]}

    @mcp.tool()
    def wd_rx_map_nextjs_app_routes(app_dir: str) -> list[str]:
        """Quet thu muc app/ de liet ke toan bo URL routes cua du an Next.js App Router."""
        root = Path(app_dir).expanduser().resolve()
        routes = []
        for p in root.rglob("page.tsx"):
            rel = p.parent.relative_to(root).as_posix()
            routes.append("/" if rel == "." else "/" + rel)
        return sorted(routes)

    @mcp.tool()
    def wd_rx_extract_react_props(tsx_path: str) -> list[str]:
        """Trich xuat ten cac interface/type Props trong mot file .tsx."""
        txt = Path(tsx_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        return re.findall(r"(?:interface|type)\s+(\w*Props\w*)", txt)

    @mcp.tool()
    def wd_rx_find_react_hooks_usage(project_dir: str = ".") -> dict[str, int]:
        """Thong ke tan suat su dung React hooks (useState, useEffect, useMemo...) trong du an."""
        root = Path(project_dir).expanduser().resolve()
        counts: dict[str, int] = {}
        for p in root.rglob("*.tsx"):
            if "node_modules" in p.parts or ".next" in p.parts:
                continue
            txt = p.read_text(encoding="utf-8", errors="replace")
            for h in re.findall(r"\b(use[A-Z][a-zA-Z0-9]*)\s*\(", txt):
                counts[h] = counts.get(h, 0) + 1
        return dict(sorted(counts.items(), key=lambda x: x[1], reverse=True)[:25])

    @mcp.tool()
    def wd_rx_find_missing_key_props(project_dir: str = ".") -> list[dict[str, Any]]:
        """Phat hien nhanh cac vong lap .map(...) trong JSX co nguy co thieu prop key."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for p in root.rglob("*.tsx"):
            if "node_modules" in p.parts or ".next" in p.parts:
                continue
            for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if ".map(" in ln and "<" in ln and "key=" not in ln:
                    hits.append({"file": str(p.relative_to(root)), "line": idx, "code": ln.strip()[:120]})
                    if len(hits) >= 40:
                        return hits
        return hits

    @mcp.tool()
    def wd_rx_find_dangerously_set_html(project_dir: str = ".") -> list[dict[str, Any]]:
        """Quet cac vi tri dung dangerouslySetInnerHTML trong du an React/Next.js."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for p in list(root.rglob("*.tsx")) + list(root.rglob("*.jsx")):
            if "node_modules" in p.parts or ".next" in p.parts:
                continue
            for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if "dangerouslySetInnerHTML" in ln:
                    hits.append({"file": str(p.relative_to(root)), "line": idx})
        return hits

    @mcp.tool()
    def wd_rx_find_img_tags_in_nextjs(project_dir: str = ".") -> list[dict[str, Any]]:
        """Tim the <img> thuan trong du an Next.js de goi y toi uu sang next/image."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for p in root.rglob("*.tsx"):
            if "node_modules" in p.parts or ".next" in p.parts:
                continue
            for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if "<img " in ln:
                    hits.append({"file": str(p.relative_to(root)), "line": idx})
                    if len(hits) >= 40:
                        return hits
        return hits

    @mcp.tool()
    def wd_rx_generate_metadata_dynamic_ts() -> str:
        """Sinh ham generateMetadata dong cho trang chi tiet Next.js (SEO + OG)."""
        return '''import type { Metadata } from "next";
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const title = params.slug.replace(/-/g, " ");
  return { title, description: `Details for ${title}`, openGraph: { title, type: "article" } };
}'''

    @mcp.tool()
    def wd_rx_generate_sitemap_ts(base_url: str = "https://example.com", routes: list[str] | None = None) -> str:
        """Sinh file app/sitemap.ts chuan Next.js App Router."""
        rs = routes or ["/", "/about", "/pricing", "/docs"]
        arr = ", ".join(f'"{r}"' for r in rs)
        return f'''import type {{ MetadataRoute }} from "next";
export default function sitemap(): MetadataRoute.Sitemap {{
  const base = "{base_url.rstrip('/')}";
  return [{arr}].map((route) => ({{ url: `${{base}}${{route}}`, lastModified: new Date() }}));
}}'''

    @mcp.tool()
    def wd_rx_generate_robots_ts(base_url: str = "https://example.com") -> str:
        """Sinh file app/robots.ts chuan Next.js App Router."""
        return f'''import type {{ MetadataRoute }} from "next";
export default function robots(): MetadataRoute.Robots {{
  return {{ rules: {{ userAgent: "*", allow: "/" }}, sitemap: "{base_url.rstrip('/')}/sitemap.xml" }};
}}'''

    @mcp.tool()
    def wd_rx_generate_form_with_rhf_zod_tsx() -> str:
        """Sinh mau Form chuyen nghiep ket hop react-hook-form + Zod."""
        return '''"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const Schema = z.object({ email: z.string().email(), message: z.string().min(10) });
type FormValues = z.infer<typeof Schema>;

export function ContactForm() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(Schema) });
  return (
    <form onSubmit={handleSubmit(async (d) => console.log(d))} className="space-y-4 max-w-md">
      <div><input {...register("email")} placeholder="Email" className="w-full border rounded-lg px-3 py-2 text-sm" />{errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}</div>
      <div><textarea {...register("message")} placeholder="Message" className="w-full border rounded-lg p-3 text-sm" />{errors.message && <p className="text-xs text-rose-600">{errors.message.message}</p>}</div>
      <button disabled={isSubmitting} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm">Send</button>
    </form>
  );
}'''

    @mcp.tool()
    def wd_rx_env_validation_zod_ts(vars_list: list[str] | None = None) -> str:
        """Sinh file src/env.ts kiem tra bien moi truong bang Zod khi khoi dong app."""
        vs = vars_list or ["DATABASE_URL", "NEXT_PUBLIC_APP_URL"]
        body = "\n  ".join(f"{v}: z.string().min(1)," for v in vs)
        return f'''import {{ z }} from "zod";
const EnvSchema = z.object({{
  {body}
}});
export const env = EnvSchema.parse(process.env);'''

    @mcp.tool()
    def wd_rx_swr_hook_ts(name: str = "Profile", endpoint: str = "/api/profile") -> str:
        """Sinh hook dung SWR cho client data fetching co auto-revalidate."""
        return f'''import useSWR from "swr";
const fetcher = (url: string) => fetch(url).then((r) => r.json());
export function use{name}() {{
  const {{ data, error, isLoading, mutate }} = useSWR("{endpoint}", fetcher);
  return {{ data, error, isLoading, mutate }};
}}'''

    @mcp.tool()
    def wd_rx_error_toast_provider_tsx() -> str:
        """Sinh ToastProvider nhe de hien thong bao toan ung dung React."""
        return '''"use client";
import { createContext, useContext, useState } from "react";
const Ctx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const push = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500); };
  return <Ctx.Provider value={push}>{children}{msg && <div className="fixed bottom-5 right-5 bg-slate-900 text-white px-4 py-2.5 rounded-lg text-sm shadow-lg">{msg}</div>}</Ctx.Provider>;
}
export const useToast = () => useContext(Ctx);'''

    @mcp.tool()
    def wd_rx_count_tsx_components(project_dir: str = ".") -> dict[str, Any]:
        """Thong ke so luong file component .tsx/.jsx va tong dong code frontend."""
        root = Path(project_dir).expanduser().resolve()
        files, lines = 0, 0
        for p in list(root.rglob("*.tsx")) + list(root.rglob("*.jsx")):
            if any(x in p.parts for x in ("node_modules", ".next", "dist")):
                continue
            files += 1
            lines += len(p.read_text(encoding="utf-8", errors="replace").splitlines())
        return {"component_files": files, "total_lines": lines}

    @mcp.tool()
    def wd_rx_check_package_json_deps(project_dir: str = ".") -> dict[str, Any]:
        """Kiem tra nhanh cac thu vien quan trong trong package.json (React, Next, Tailwind, TS, Zod)."""
        pkg_path = Path(project_dir).expanduser().resolve() / "package.json"
        if not pkg_path.is_file():
            return {"error": "package.json not found"}
        pkg = json.loads(pkg_path.read_text(encoding="utf-8"))
        deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
        key_pkgs = ["react", "next", "vite", "tailwindcss", "typescript", "zod", "lucide-react", "zustand", "@tanstack/react-query"]
        return {"name": pkg.get("name"), "detected": {k: deps[k] for k in key_pkgs if k in deps}, "total_deps": len(deps)}

    @mcp.tool()
    def wd_rx_sort_imports_snippet(ts_code: str) -> str:
        """Sap xep lai cac dong import (thu vien ngoai truoc, relative import sau)."""
        lines = ts_code.splitlines()
        ext_imp, rel_imp, rest = [], [], []
        for ln in lines:
            if ln.strip().startswith("import "):
                if '"./' in ln or "'./" in ln or '"../' in ln or "'../" in ln:
                    rel_imp.append(ln)
                else:
                    ext_imp.append(ln)
            else:
                rest.append(ln)
        return "\n".join(sorted(ext_imp) + sorted(rel_imp) + ([""] if (ext_imp or rel_imp) else []) + rest)

    @mcp.tool()
    def wd_rx_generate_db_api_route_ts(resource: str = "products") -> str:
        """Sinh Next.js App Router API route ket noi nguon du lieu that qua BACKEND_API_URL (Zero Mock Data)."""
        return f'''import {{ NextResponse }} from "next/server";

export async function GET() {{
  const baseUrl = process.env.BACKEND_API_URL;
  if (!baseUrl) {{
    return NextResponse.json({{ error: "BACKEND_API_URL is not configured" }}, {{ status: 500 }});
  }}
  const res = await fetch(`${{baseUrl}}/{resource}`, {{ cache: "no-store" }});
  if (!res.ok) {{
    return NextResponse.json({{ error: `Upstream error ${{res.status}}` }}, {{ status: res.status }});
  }}
  const data = await res.json();
  return NextResponse.json(data);
}}'''

    @mcp.tool()
    def wd_rx_protected_route_wrapper_tsx() -> str:
        """Sinh component ProtectedRoute bao ve trang client can xac thuc."""
        return '''"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function ProtectedRoute({ isAuthenticated, children }: { isAuthenticated: boolean; children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => { if (!isAuthenticated) router.replace("/login"); }, [isAuthenticated, router]);
  return isAuthenticated ? <>{children}</> : null;
}'''

    @mcp.tool()
    def wd_rx_infinite_scroll_hook_ts() -> str:
        """Sinh hook useIntersectionObserver cho Infinite Scroll / Lazy Load."""
        return '''import { useEffect, useRef } from "react";
export function useOnVisible(onVisible: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting) onVisible(); });
    io.observe(el);
    return () => io.disconnect();
  }, [onVisible]);
  return ref;
}'''

    @mcp.tool()
    def wd_rx_nextjs_project_checklist() -> list[str]:
        """Tra ve danh sach checklist 12 diem truoc khi deploy Next.js len production."""
        return [
            "Run `npm run typecheck` and `npm run build` with 0 errors",
            "Verify all environment variables in `.env.example` and Zod env validator",
            "Check `metadata`, `sitemap.ts`, `robots.ts` and OpenGraph tags",
            "Replace raw `<img>` with `next/image` where appropriate",
            "Confirm security headers (CSP, HSTS, X-Frame-Options) in `next.config` or proxy",
            "Audit `'use client'` boundaries to minimize client JS bundle",
            "Ensure `loading.tsx`, `error.tsx`, and `not-found.tsx` exist",
            "Test responsive layouts (mobile 390px, tablet 768px, desktop 1440px)",
            "Verify WCAG contrast, alt text, and keyboard navigation",
            "Check API rate limiting, auth middleware, and CORS policy",
            "Remove console.log / debug endpoints",
            "Verify database migrations and backup strategy",
        ]
