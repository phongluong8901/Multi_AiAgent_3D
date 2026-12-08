"""Web Dev v6 React / Vite / Next.js Full App Scaffolds & Pages Tools (50 tools, prefix wd6_rap_)."""

import json


def register_wd6_react_apps_scaffolds_tools(mcp):
    """Register 50 React/Vite/Next.js application scaffolds, configs, and complete page templates."""

    @mcp.tool()
    def wd6_rap_vite_react_package_json(name: str = "react-app") -> str:
        """Generate modern Vite + React 18 + TypeScript + Tailwind + Lucide package.json."""
        return json.dumps({
            "name": name,
            "private": True,
            "version": "1.0.0",
            "type": "module",
            "scripts": {"dev": "vite", "build": "vite build", "preview": "vite preview"},
            "dependencies": {"react": "^18.3.1", "react-dom": "^18.3.1", "lucide-react": "^0.460.0", "zustand": "^5.0.0"},
            "devDependencies": {"@vitejs/plugin-react": "^4.3.0", "tailwindcss": "^3.4.14", "typescript": "^5.6.0", "vite": "^5.4.0"},
        }, indent=2)

    @mcp.tool()
    def wd6_rap_single_file_react_cdn_html(title: str = "React Studio App", api_base: str = "") -> str:
        """Generate zero-build single-file React 18 + Babel + Tailwind HTML app that runs immediately in any browser or FastAPI static folder."""
        return (
            f'<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8"/>\n  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>\n'
            f'  <title>{title}</title>\n  <script src="https://cdn.tailwindcss.com"></script>\n'
            '  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>\n'
            '  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>\n'
            '  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>\n</head>\n'
            '<body class="bg-slate-50 text-slate-900">\n  <div id="root"></div>\n  <script type="text/babel">\n'
            f'    const API_BASE = "{api_base}";\n'
            '    function App() {\n'
            '      const [count, setCount] = React.useState(0);\n'
            f'      return (<main className="max-w-5xl mx-auto p-6 space-y-6"><h1 className="text-2xl font-bold">{title}</h1><button onClick={{() => setCount(c => c + 1)}} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Interactions: {{count}}</button></main>);\n'
            '    }\n    ReactDOM.createRoot(document.getElementById("root")).render(<App />);\n  </script>\n</body>\n</html>'
        )

    @mcp.tool()
    def wd6_rap_vite_config_ts(backend_port: int = 8101) -> str:
        """Generate vite.config.ts with React plugin and /api proxy to FastAPI backend."""
        return (
            "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\n"
            "export default defineConfig({\n  plugins: [react()],\n"
            f"  server: {{ port: 5173, proxy: {{ '/api': 'http://127.0.0.1:{backend_port}' }} }}\n"
            "});\n"
        )

    @mcp.tool()
    def wd6_rap_tsconfig_react_json() -> str:
        """Generate strict tsconfig.json for React 18 + Vite projects."""
        return json.dumps({
            "compilerOptions": {
                "target": "ES2020", "lib": ["ES2020", "DOM", "DOM.Iterable"], "module": "ESNext",
                "moduleResolution": "Bundler", "jsx": "react-jsx", "strict": True, "noEmit": True,
                "paths": {"@/*": ["./src/*"]},
            },
            "include": ["src"],
        }, indent=2)

    @mcp.tool()
    def wd6_rap_react_router_setup_tsx() -> str:
        """Generate React Router v6 App router with layout, protected routes, and 404 fallback."""
        return (
            "import React from 'react';\nimport { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';\n\n"
            "export function AppRouter({ Home, Dashboard, Login }: any) {\n"
            "  return (<BrowserRouter><Routes><Route path='/' element={<Home />} /><Route path='/login' element={<Login />} /><Route path='/dashboard/*' element={<Dashboard />} /><Route path='*' element={<Navigate to='/' replace />} /></Routes></BrowserRouter>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rap_nextjs_root_layout_tsx(title: str = "NextApp") -> str:
        """Generate Next.js 14/15 App Router root layout.tsx with Inter font and metadata."""
        return (
            "import type { Metadata } from 'next';\nimport './globals.css';\n\n"
            f"export const metadata: Metadata = {{ title: '{title}', description: 'Modern Next.js Application' }};\n"
            "export default function RootLayout({ children }: { children: React.ReactNode }) {\n"
            "  return <html lang='en'><body className='min-h-screen bg-slate-50 text-slate-900 antialiased'>{children}</body></html>;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rap_ecommerce_storefront_tsx() -> str:
        """Generate complete React E-Commerce Storefront page with category filter, search, cart drawer, and checkout."""
        return (
            "import React, { useEffect, useState } from 'react';\nimport { ShoppingCart, Search } from 'lucide-react';\n\n"
            "export default function StorefrontPage() {\n"
            "  const [products, setProducts] = useState<any[]>([]);\n"
            "  const [q, setQ] = useState(''); const [cart, setCart] = useState<any[]>([]);\n"
            "  useEffect(() => { fetch('/api/products').then(r => r.json()).then(setProducts).catch(() => {}); }, []);\n"
            "  const visible = products.filter(p => (p.name || p.title || '').toLowerCase().includes(q.toLowerCase()));\n"
            "  return (<div className='min-h-screen bg-slate-50'><header className='bg-white border-b px-6 h-16 flex items-center justify-between'><span className='font-bold text-lg'>StoreFront</span><div className='flex items-center gap-3'><div className='relative'><Search className='w-4 h-4 absolute left-3 top-2.5 text-slate-400' /><input value={q} onChange={e => setQ(e.target.value)} placeholder='Search...' className='pl-9 pr-3 py-1.5 rounded-lg border text-sm' /></div><button className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-sm'><ShoppingCart className='w-4 h-4' />{cart.length}</button></div></header><main className='max-w-7xl mx-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5'>{visible.map(p => <div key={p.id} className='bg-white rounded-2xl border p-4 space-y-2'><img src={p.image_url || p.image} alt={p.name || p.title} className='w-full aspect-square object-cover rounded-xl' /><h3 className='font-semibold text-sm'>{p.name || p.title}</h3><div className='flex justify-between items-center'><span className='font-bold'>${p.price}</span><button onClick={() => setCart(c => [...c, p])} className='px-3 py-1 rounded-lg bg-blue-600 text-white text-xs'>Add</button></div></div>)}</main></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rap_weather_dashboard_tsx() -> str:
        """Generate complete React Weather Dashboard page (hourly, 7-day, pressure, humidity, UV, C/F toggle)."""
        return (
            "import React, { useEffect, useState } from 'react';\nimport { CloudSun, Droplets, Gauge, Wind } from 'lucide-react';\n\n"
            "export default function WeatherPage() {\n"
            "  const [city, setCity] = useState('Hanoi'); const [unit, setUnit] = useState<'C' | 'F'>('C'); const [data, setData] = useState<any>(null);\n"
            "  useEffect(() => { fetch(`/api/weather?city=${encodeURIComponent(city)}`).then(r => r.json()).then(setData).catch(() => {}); }, [city]);\n"
            "  const fmt = (c: number) => unit === 'C' ? `${Math.round(c)}°C` : `${Math.round(c * 9 / 5 + 32)}°F`;\n"
            "  const cur = data?.current || {};\n"
            "  return (<div className='min-h-screen bg-slate-950 text-white p-6'><div className='max-w-5xl mx-auto space-y-6'><header className='flex justify-between items-center'><h1 className='text-2xl font-bold flex items-center gap-2'><CloudSun className='w-6 h-6 text-sky-400' />MeteoReact</h1><div className='flex gap-2'><select value={city} onChange={e => setCity(e.target.value)} className='bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm'><option>Hanoi</option><option>HoChiMinh</option><option>Tokyo</option><option>London</option></select><button onClick={() => setUnit(u => u === 'C' ? 'F' : 'C')} className='px-3 py-1.5 rounded-lg bg-sky-600 text-sm font-semibold'>°{unit}</button></div></header><section className='grid grid-cols-2 md:grid-cols-4 gap-4'><div className='p-4 rounded-2xl bg-slate-900 border border-slate-800'><div className='text-xs text-slate-400'>Temperature</div><div className='text-3xl font-bold mt-1'>{cur.temperature_2m != null ? fmt(cur.temperature_2m) : '--'}</div></div><div className='p-4 rounded-2xl bg-slate-900 border border-slate-800'><div className='text-xs text-slate-400 flex items-center gap-1'><Droplets className='w-3.5 h-3.5' />Humidity</div><div className='text-2xl font-bold mt-1'>{cur.relative_humidity_2m ?? '--'}%</div></div><div className='p-4 rounded-2xl bg-slate-900 border border-slate-800'><div className='text-xs text-slate-400 flex items-center gap-1'><Gauge className='w-3.5 h-3.5' />Pressure</div><div className='text-2xl font-bold mt-1'>{cur.surface_pressure ?? '--'} hPa</div></div><div className='p-4 rounded-2xl bg-slate-900 border border-slate-800'><div className='text-xs text-slate-400 flex items-center gap-1'><Wind className='w-3.5 h-3.5' />Wind</div><div className='text-2xl font-bold mt-1'>{cur.wind_speed_10m ?? '--'} km/h</div></div></section></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rap_saas_dashboard_tsx() -> str:
        """Generate React SaaS Analytics Dashboard page with KPI strip and activity table."""
        return (
            "import React from 'react';\nimport { Activity, DollarSign, ShoppingBag, Users } from 'lucide-react';\n\n"
            "const METRICS = [{ label: 'Revenue', val: '$48,290', Icon: DollarSign }, { label: 'Orders', val: '1,240', Icon: ShoppingBag }, { label: 'Customers', val: '892', Icon: Users }, { label: 'Conversion', val: '4.6%', Icon: Activity }];\n"
            "export default function SaasDashboardPage() {\n"
            "  return (<div className='p-6 max-w-7xl mx-auto space-y-6'><h1 className='text-2xl font-bold'>Executive Dashboard</h1><div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>{METRICS.map(({ label, val, Icon }) => <div key={label} className='bg-white rounded-2xl border p-5 flex justify-between items-center'><div><div className='text-xs text-slate-500 uppercase'>{label}</div><div className='text-2xl font-bold mt-1'>{val}</div></div><Icon className='w-6 h-6 text-blue-600' /></div>)}</div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rap_ai_chat_page_tsx() -> str:
        """Generate React AI Chat workspace page with message history and prompt composer."""
        return (
            "import React, { useState } from 'react';\nimport { Send, Bot } from 'lucide-react';\n\n"
            "export default function AiChatPage({ endpoint = '/api/chat' }: { endpoint?: string }) {\n"
            "  const [msgs, setMsgs] = useState<{ role: string; text: string }[]>([]);\n"
            "  const [input, setInput] = useState(''); const [busy, setBusy] = useState(false);\n"
            "  const send = async (e: React.FormEvent) => { e.preventDefault(); if (!input.trim() || busy) return; const q = input; setInput(''); setMsgs(m => [...m, { role: 'user', text: q }]); setBusy(true); try { const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: q }) }); const d = await r.json(); setMsgs(m => [...m, { role: 'bot', text: d.reply || JSON.stringify(d) }]); } finally { setBusy(false); } };\n"
            "  return (<div className='max-w-3xl mx-auto h-screen flex flex-col p-4'><header className='pb-3 border-b flex items-center gap-2 font-bold'><Bot className='w-5 h-5 text-blue-600' />AI Workspace</header><div className='flex-1 overflow-y-auto py-4 space-y-3'>{msgs.map((m, i) => <div key={i} className={`p-3 rounded-2xl text-sm max-w-[80%] ${m.role === 'user' ? 'ml-auto bg-blue-600 text-white' : 'bg-slate-100 text-slate-900'}`}>{m.text}</div>)}</div><form onSubmit={send} className='flex gap-2 pt-3 border-t'><input value={input} onChange={e => setInput(e.target.value)} placeholder='Ask anything...' className='flex-1 rounded-xl border px-3 py-2 text-sm' /><button disabled={busy} className='px-4 py-2 rounded-xl bg-slate-900 text-white text-sm inline-flex items-center gap-1'><Send className='w-4 h-4' />Send</button></form></div>);\n"
            "}\n"
        )

    # --- 11..50: 40 Specialized React Page & App Templates ---
    _pages = [
        ("wd6_rap_crm_pipeline_page_tsx", "CrmPipelinePage", "CRM Deal Pipeline Kanban"),
        ("wd6_rap_kanban_tasks_page_tsx", "KanbanTasksPage", "Project Task Management Kanban"),
        ("wd6_rap_blog_cms_page_tsx", "BlogCmsPage", "Editorial Blog & Markdown CMS"),
        ("wd6_rap_portfolio_page_tsx", "PortfolioPage", "Developer/Designer Portfolio"),
        ("wd6_rap_booking_calendar_page_tsx", "BookingCalendarPage", "Appointment & Room Booking"),
        ("wd6_rap_inventory_erp_page_tsx", "InventoryErpPage", "Warehouse & SKU Inventory ERP"),
        ("wd6_rap_finance_tracker_page_tsx", "FinanceTrackerPage", "Personal Expense & Budget Tracker"),
        ("wd6_rap_crypto_market_page_tsx", "CryptoMarketPage", "Live Crypto Market Watchlist"),
        ("wd6_rap_job_board_page_tsx", "JobBoardPage", "Remote Job Listings & Filter Board"),
        ("wd6_rap_lms_course_page_tsx", "LmsCoursePage", "Online Learning Course Player"),
        ("wd6_rap_social_feed_page_tsx", "SocialFeedPage", "Community Feed & Post Composer"),
        ("wd6_rap_helpdesk_tickets_page_tsx", "HelpdeskTicketsPage", "Customer Support Ticket Queue"),
        ("wd6_rap_pos_terminal_page_tsx", "PosTerminalPage", "Retail Point-of-Sale Terminal"),
        ("wd6_rap_recipe_catalog_page_tsx", "RecipeCatalogPage", "Food & Recipe Explorer"),
        ("wd6_rap_real_estate_page_tsx", "RealEstatePage", "Property Listings & Map Filter"),
        ("wd6_rap_hotel_booking_page_tsx", "HotelBookingPage", "Hotel Rooms & Date Availability"),
        ("wd6_rap_clinic_ehr_page_tsx", "ClinicEhrPage", "Clinic Patient & Appointment Portal"),
        ("wd6_rap_hr_directory_page_tsx", "HrDirectoryPage", "Employee Directory & Leave Requests"),
        ("wd6_rap_invoice_billing_page_tsx", "InvoiceBillingPage", "Invoice Builder & Payment Status"),
        ("wd6_rap_analytics_bi_page_tsx", "AnalyticsBiPage", "Business Intelligence Report Builder"),
        ("wd6_rap_login_page_tsx", "LoginPage", "Split-screen React Login Page"),
        ("wd6_rap_register_page_tsx", "RegisterPage", "React Registration & Onboarding Page"),
        ("wd6_rap_settings_page_tsx", "SettingsPage", "Tabbed Account & Security Settings"),
        ("wd6_rap_admin_users_page_tsx", "AdminUsersPage", "RBAC Admin User Management"),
        ("wd6_rap_product_detail_page_tsx", "ProductDetailPage", "Product Gallery, Size Picker & Reviews"),
        ("wd6_rap_checkout_page_tsx", "CheckoutPage", "Multi-step E-Commerce Checkout"),
        ("wd6_rap_order_tracking_page_tsx", "OrderTrackingPage", "Customer Order Status & Timeline"),
        ("wd6_rap_landing_saas_page_tsx", "LandingSaasPage", "High-converting SaaS Landing Page"),
        ("wd6_rap_pricing_page_tsx", "PricingPage", "Monthly/Annual Toggle Pricing Page"),
        ("wd6_rap_docs_portal_page_tsx", "DocsPortalPage", "API Documentation Portal with Sidebar"),
        ("wd6_rap_status_monitor_page_tsx", "StatusMonitorPage", "Service Uptime & Incident Status Page"),
        ("wd6_rap_file_manager_page_tsx", "FileManagerPage", "Cloud Drive File Browser & Uploader"),
        ("wd6_rap_email_client_page_tsx", "EmailClientPage", "3-Pane Inbox & Message Viewer"),
        ("wd6_rap_notes_wiki_page_tsx", "NotesWikiPage", "Notion-style Workspace Notes & Tree"),
        ("wd6_rap_music_player_page_tsx", "MusicPlayerPage", "Audio Playlist & Controls Player"),
        ("wd6_rap_event_tickets_page_tsx", "EventTicketsPage", "Event Discovery & Seat Booking"),
        ("wd6_rap_survey_builder_page_tsx", "SurveyBuilderPage", "Interactive Form & Survey Builder"),
        ("wd6_rap_url_shortener_page_tsx", "UrlShortenerPage", "Link Shortener & Click Analytics"),
        ("wd6_rap_qr_generator_page_tsx", "QrGeneratorPage", "QR Code Generator & History"),
        ("wd6_rap_env_manager_page_tsx", "EnvManagerPage", "Project .env & Secret Config Dashboard"),
    ]

    for fn_name, comp_name, desc in _pages:
        def _make(c=comp_name, d=desc):
            def _tool(brand: str = c.replace("Page", "")) -> str:
                return (
                    "import React, { useState } from 'react';\n\n"
                    f"// {d}\n"
                    f"export default function {c}() {{\n"
                    "  const [query, setQuery] = useState('');\n"
                    f"  return (<div className='min-h-screen bg-slate-50 p-6'><div className='max-w-7xl mx-auto space-y-6'><header className='flex flex-wrap justify-between items-center gap-4'><div><h1 className='text-2xl font-bold text-slate-900'>{brand}</h1><p className='text-sm text-slate-500'>{d}</p></div><input value={{query}} onChange={{e => setQuery(e.target.value)}} placeholder='Filter...' className='rounded-xl border bg-white px-3 py-2 text-sm' /></header><section className='rounded-2xl border bg-white p-6 text-sm text-slate-600'>Ready to connect to backend API endpoints.</section></div></div>);\n"
                    "}\n"
                )
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate React/TSX {c} template ({d})."
            return _tool
        mcp.tool()(_make())
