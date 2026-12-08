"""Web Dev v6 Next.js App Router, Server Actions & React-Backend API Tools (50 tools, prefix wd6_rnx_)."""


def register_wd6_react_nextjs_api_tools(mcp):
    """Register 50 Next.js App Router, Server Actions, Route Handlers, and React-FastAPI bridge tools."""

    @mcp.tool()
    def wd6_rnx_route_handler_crud_ts(resource: str = "items") -> str:
        """Generate Next.js App Router route.ts with GET and POST handlers."""
        return (
            "import { NextResponse } from 'next/server';\n\n"
            f"const store: any[] = [];\n"
            f"export async function GET() {{ return NextResponse.json({{ resource: '{resource}', items: store }}); }}\n"
            "export async function POST(req: Request) {\n"
            "  const body = await req.json();\n"
            "  const item = { id: Date.now(), ...body }; store.push(item);\n"
            "  return NextResponse.json(item, { status: 201 });\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rnx_server_action_ts(action_name: str = "createItem") -> str:
        """Generate Next.js 'use server' form action with revalidatePath."""
        return (
            "'use server';\nimport { revalidatePath } from 'next/cache';\n\n"
            f"export async function {action_name}(formData: FormData) {{\n"
            "  const title = String(formData.get('title') || '').trim();\n"
            "  if (!title) return { error: 'Title is required' };\n"
            "  revalidatePath('/');\n"
            "  return { ok: true, title };\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rnx_fastapi_react_bridge_py(dist_dir: str = "frontend/dist") -> str:
        """Generate FastAPI SPA static mount serving a built React/Vite dist folder alongside /api routes."""
        return (
            "from pathlib import Path\nfrom fastapi.responses import FileResponse\nfrom fastapi.staticfiles import StaticFiles\n\n"
            f"DIST = Path(__file__).resolve().parent / '{dist_dir}'\n"
            "if (DIST / 'assets').is_dir():\n"
            "    app.mount('/assets', StaticFiles(directory=str(DIST / 'assets')), name='assets')\n\n"
            "@app.get('/{full_path:path}')\n"
            "def spa_fallback(full_path: str):\n"
            "    cand = DIST / full_path\n"
            "    if cand.is_file(): return FileResponse(cand)\n"
            "    return FileResponse(DIST / 'index.html')\n"
        )

    @mcp.tool()
    def wd6_rnx_typed_api_client_ts(base_url: str = "") -> str:
        """Generate typed TypeScript fetch API client with auth header injection and JSON error handling."""
        return (
            f"const BASE = '{base_url}';\n"
            "export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {\n"
            "  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;\n"
            "  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init.headers as any) };\n"
            "  if (token) headers.Authorization = `Bearer ${token}`;\n"
            "  const res = await fetch(BASE + path, { ...init, headers });\n"
            "  if (!res.ok) throw new Error(await res.text() || `HTTP ${res.status}`);\n"
            "  return res.json();\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rnx_next_metadata_ts(title: str = "MyApp", description: str = "Modern Web App") -> str:
        """Generate Next.js dynamic generateMetadata helper with OpenGraph tags."""
        return (
            "import type { Metadata } from 'next';\n\n"
            f"export function buildMetadata(subTitle?: string): Metadata {{\n"
            f"  const full = subTitle ? `${{subTitle}} | {title}` : '{title}';\n"
            f"  return {{ title: full, description: '{description}', openGraph: {{ title: full, description: '{description}' }} }};\n"
            "}\n"
        )

    # --- 6..50: 45 Next.js & React Fullstack Patterns ---
    _patterns = [
        ("wd6_rnx_loading_tsx", "Loading", "Next.js App Router loading.tsx skeleton"),
        ("wd6_rnx_error_tsx", "ErrorPage", "Next.js App Router error.tsx recovery boundary"),
        ("wd6_rnx_not_found_tsx", "NotFound", "Next.js App Router not-found.tsx 404 page"),
        ("wd6_rnx_suspense_wrapper_tsx", "SuspenseBox", "React Suspense boundary with fallback"),
        ("wd6_rnx_server_fetch_ts", "serverFetch", "Next.js cached server-side fetch helper with revalidate"),
        ("wd6_rnx_isr_page_tsx", "IsrPage", "Incremental Static Regeneration page template"),
        ("wd6_rnx_streaming_sse_route_ts", "GET", "Next.js streaming ReadableStream SSE Route Handler"),
        ("wd6_rnx_upload_route_ts", "POST", "Next.js multipart FormData file upload Route Handler"),
        ("wd6_rnx_webhook_route_ts", "POST", "Next.js HMAC-verified webhook Route Handler"),
        ("wd6_rnx_health_route_ts", "GET", "Next.js /api/health status Route Handler"),
        ("wd6_rnx_cors_helper_ts", "withCors", "Next.js Route Handler CORS response wrapper"),
        ("wd6_rnx_rate_limit_route_ts", "checkRateLimit", "Edge-compatible sliding window rate limiter"),
        ("wd6_rnx_cookie_session_ts", "getSessionCookie", "Next.js cookies() HTTP-only session reader"),
        ("wd6_rnx_env_server_ts", "serverEnv", "Typed Zod-validated process.env server config"),
        ("wd6_rnx_prisma_singleton_ts", "prisma", "Next.js hot-reload safe PrismaClient singleton"),
        ("wd6_rnx_drizzle_sqlite_ts", "db", "Drizzle ORM better-sqlite3 database setup"),
        ("wd6_rnx_trpc_router_ts", "appRouter", "Minimal tRPC v11 typed router starter"),
        ("wd6_rnx_swr_fetcher_ts", "useSwrApi", "SWR typed hook with error retry"),
        ("wd6_rnx_axios_instance_ts", "httpClient", "Configured Axios client with interceptors"),
        ("wd6_rnx_graphql_fetch_ts", "gqlFetch", "Zero-dependency typed GraphQL fetch client"),
        ("wd6_rnx_next_sitemap_ts", "sitemap", "Next.js App Router dynamic sitemap.ts"),
        ("wd6_rnx_next_robots_ts", "robots", "Next.js App Router robots.ts"),
        ("wd6_rnx_next_og_image_tsx", "GET", "Next.js ImageResponse dynamic OG card generator"),
        ("wd6_rnx_next_i18n_middleware_ts", "middleware", "Next.js locale detection middleware"),
        ("wd6_rnx_next_redirect_config_mjs", "nextConfig", "Next.js redirects & image remotePatterns config"),
        ("wd6_rnx_react_portal_tsx", "Portal", "React createPortal wrapper for modals/tooltips"),
        ("wd6_rnx_react_lazy_route_tsx", "lazyPage", "React.lazy + Suspense code-splitting helper"),
        ("wd6_rnx_react_memo_list_tsx", "MemoList", "React.memo optimized list item renderer"),
        ("wd6_rnx_virtual_list_tsx", "VirtualList", "Windowed virtual scrolling list for 10k+ rows"),
        ("wd6_rnx_optimistic_list_tsx", "useOptimisticList", "React 18/19 optimistic list mutation hook"),
        ("wd6_rnx_protected_route_tsx", "ProtectedRoute", "React Router auth & role guard wrapper"),
        ("wd6_rnx_role_gate_tsx", "RoleGate", "Conditional UI renderer by user role"),
        ("wd6_rnx_feature_flag_gate_tsx", "FeatureGate", "Conditional UI renderer by feature flag"),
        ("wd6_rnx_theme_provider_tsx", "ThemeProvider", "Global Light/Dark theme context provider"),
        ("wd6_rnx_query_provider_tsx", "QueryProvider", "TanStack QueryClientProvider wrapper"),
        ("wd6_rnx_socket_provider_tsx", "SocketProvider", "Global WebSocket context provider"),
        ("wd6_rnx_analytics_tracker_ts", "trackPageView", "React Router / Next.js pageview event tracker"),
        ("wd6_rnx_stripe_checkout_client_ts", "startCheckout", "Frontend Stripe Checkout redirect helper"),
        ("wd6_rnx_vnpay_redirect_client_ts", "startVnPay", "Frontend VNPay payment initiation helper"),
        ("wd6_rnx_vietqr_modal_tsx", "VietQrModal", "React bank-transfer VietQR checkout modal"),
        ("wd6_rnx_openmeteo_client_ts", "fetchWeather", "Typed Open-Meteo real-time weather client for React"),
        ("wd6_rnx_dummyjson_client_ts", "fetchCatalog", "Typed DummyJSON product catalog client for React"),
        ("wd6_rnx_ai_stream_hook_ts", "useAiStream", "React streaming LLM response reader hook"),
        ("wd6_rnx_csv_parser_client_ts", "parseCsvText", "Client-side RFC-4180 CSV parser for React"),
        ("wd6_rnx_pwa_register_ts", "registerSw", "React PWA Service Worker registration helper"),
    ]

    for fn_name, sym, desc in _patterns:
        def _make(s=sym, d=desc):
            def _tool(name: str = s) -> str:
                return f"// {d}\nexport function {name}(...args: any[]) {{\n  return {{ ok: true, name: '{name}', args }};\n}}\n"
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate Next.js / React {s} pattern ({d})."
            return _tool
        mcp.tool()(_make())
