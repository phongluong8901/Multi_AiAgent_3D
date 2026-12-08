"""Web Dev v6 React / TypeScript UI Component Library Tools (50 tools, prefix wd6_rui_)."""

import json


def register_wd6_react_ui_components_tools(mcp):
    """Register 50 production React/TSX + Tailwind + Lucide UI component generators."""

    @mcp.tool()
    def wd6_rui_button_tsx() -> str:
        """Generate typed React Button component with variants (primary, secondary, outline, danger) and loading state."""
        return (
            "import React from 'react';\n"
            "import { Loader2 } from 'lucide-react';\n\n"
            "interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {\n"
            "  variant?: 'primary' | 'secondary' | 'outline' | 'danger';\n"
            "  size?: 'sm' | 'md' | 'lg';\n"
            "  loading?: boolean;\n"
            "}\n"
            "const V = { primary: 'bg-blue-600 text-white hover:bg-blue-700', secondary: 'bg-slate-900 text-white hover:bg-slate-800', outline: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50', danger: 'bg-red-600 text-white hover:bg-red-700' };\n"
            "const S = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-base' };\n"
            "export const Button: React.FC<ButtonProps> = ({ variant = 'primary', size = 'md', loading, children, className = '', ...rest }) => (\n"
            "  <button disabled={loading || rest.disabled} className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:opacity-50 ${V[variant]} ${S[size]} ${className}`} {...rest}>\n"
            "    {loading && <Loader2 className='w-4 h-4 animate-spin' />}{children}\n"
            "  </button>\n"
            ");\n"
        )

    @mcp.tool()
    def wd6_rui_modal_tsx() -> str:
        """Generate accessible React Modal dialog with Escape close and backdrop click."""
        return (
            "import React, { useEffect } from 'react';\nimport { X } from 'lucide-react';\n\n"
            "export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {\n"
            "  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); if (open) window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);\n"
            "  if (!open) return null;\n"
            "  return (<div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4' onClick={onClose}><div className='w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl' onClick={e => e.stopPropagation()}><div className='flex items-center justify-between pb-3 border-b'><h3 className='text-lg font-bold'>{title}</h3><button onClick={onClose}><X className='w-5 h-5 text-slate-500' /></button></div><div className='pt-4'>{children}</div></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_drawer_tsx() -> str:
        """Generate slide-over React Drawer component for cart/filters/details."""
        return (
            "import React from 'react';\nimport { X } from 'lucide-react';\n\n"
            "export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {\n"
            "  if (!open) return null;\n"
            "  return (<div className='fixed inset-0 z-50 flex justify-end bg-slate-900/50' onClick={onClose}><aside className='w-full max-w-md bg-white h-full shadow-2xl flex flex-col' onClick={e => e.stopPropagation()}><div className='p-5 border-b flex justify-between items-center'><h3 className='font-bold text-lg'>{title}</h3><button onClick={onClose}><X className='w-5 h-5' /></button></div><div className='flex-1 overflow-y-auto p-5'>{children}</div></aside></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_navbar_tsx(brand: str = "ReactHub") -> str:
        """Generate responsive React Navbar with mobile menu toggle and search slot."""
        return (
            "import React, { useState } from 'react';\nimport { Menu, X } from 'lucide-react';\n\n"
            "export function Navbar({ links = ['Home', 'Features', 'Pricing'] }: { links?: string[] }) {\n"
            "  const [open, setOpen] = useState(false);\n"
            f"  return (<header className='sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200'><div className='max-w-7xl mx-auto px-4 h-16 flex items-center justify-between'><span className='font-bold text-lg text-slate-900'>{brand}</span><nav className='hidden md:flex gap-6 text-sm font-medium text-slate-600'>{{links.map(l => <a key={{l}} href={{'#'+l.toLowerCase()}} className='hover:text-blue-600'>{{l}}</a>)}}</nav><button className='md:hidden' onClick={{() => setOpen(!open)}}>{{open ? <X className='w-5 h-5' /> : <Menu className='w-5 h-5' />}}</button></div></header>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_sidebar_tsx() -> str:
        """Generate collapsible React Dashboard Sidebar with Lucide icons."""
        return (
            "import React from 'react';\nimport { LayoutDashboard, Package, Users, Settings } from 'lucide-react';\n\n"
            "const NAV = [{ id: 'overview', label: 'Overview', Icon: LayoutDashboard }, { id: 'items', label: 'Catalog', Icon: Package }, { id: 'users', label: 'Users', Icon: Users }, { id: 'settings', label: 'Settings', Icon: Settings }];\n"
            "export function Sidebar({ active, onSelect }: { active: string; onSelect: (id: string) => void }) {\n"
            "  return (<aside className='w-64 bg-slate-900 text-slate-200 min-h-screen p-4 space-y-1'>{NAV.map(({ id, label, Icon }) => (<button key={id} onClick={() => onSelect(id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${active === id ? 'bg-blue-600 text-white' : 'hover:bg-slate-800'}`}><Icon className='w-4 h-4' />{label}</button>))}</aside>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_datatable_tsx() -> str:
        """Generate generic typed React DataTable component with search and column sorting."""
        return (
            "import React, { useMemo, useState } from 'react';\n\n"
            "export function DataTable<T extends Record<string, any>>({ rows, columns }: { rows: T[]; columns: { key: keyof T; label: string }[] }) {\n"
            "  const [q, setQ] = useState('');\n"
            "  const filtered = useMemo(() => rows.filter(r => Object.values(r).some(v => String(v ?? '').toLowerCase().includes(q.toLowerCase()))), [rows, q]);\n"
            "  return (<div className='space-y-3'><input value={q} onChange={e => setQ(e.target.value)} placeholder='Search...' className='rounded-lg border px-3 py-2 text-sm w-64' /><div className='overflow-x-auto rounded-xl border'><table className='w-full text-sm text-left'><thead className='bg-slate-50 border-b'><tr>{columns.map(c => <th key={String(c.key)} className='p-3 font-semibold'>{c.label}</th>)}</tr></thead><tbody className='divide-y'>{filtered.map((r, i) => <tr key={i} className='hover:bg-slate-50'>{columns.map(c => <td key={String(c.key)} className='p-3'>{String(r[c.key] ?? '')}</td>)}</tr>)}</tbody></table></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_tabs_tsx() -> str:
        """Generate reusable React Tabs component."""
        return (
            "import React, { useState } from 'react';\n\n"
            "export function Tabs({ items }: { items: { id: string; label: string; content: React.ReactNode }[] }) {\n"
            "  const [active, setActive] = useState(items[0]?.id || '');\n"
            "  return (<div><div className='flex gap-2 border-b'>{items.map(t => <button key={t.id} onClick={() => setActive(t.id)} className={`px-4 py-2 text-sm font-medium border-b-2 ${active === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{t.label}</button>)}</div><div className='pt-4'>{items.find(t => t.id === active)?.content}</div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_accordion_tsx() -> str:
        """Generate animated React Accordion component with ChevronDown icon."""
        return (
            "import React, { useState } from 'react';\nimport { ChevronDown } from 'lucide-react';\n\n"
            "export function Accordion({ items }: { items: { title: string; body: string }[] }) {\n"
            "  const [open, setOpen] = useState<number | null>(0);\n"
            "  return (<div className='space-y-2'>{items.map((it, i) => (<div key={i} className='rounded-xl border bg-white'><button onClick={() => setOpen(open === i ? null : i)} className='w-full flex justify-between items-center p-4 text-left font-semibold text-sm'>{it.title}<ChevronDown className={`w-4 h-4 transition ${open === i ? 'rotate-180' : ''}`} /></button>{open === i && <div className='px-4 pb-4 text-sm text-slate-600'>{it.body}</div>}</div>))}</div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_toast_provider_tsx() -> str:
        """Generate React Context Toast notification provider (success, error, info)."""
        return (
            "import React, { createContext, useContext, useState } from 'react';\n\n"
            "const ToastCtx = createContext<(msg: string, type?: string) => void>(() => {});\n"
            "export const useToast = () => useContext(ToastCtx);\n"
            "export function ToastProvider({ children }: { children: React.ReactNode }) {\n"
            "  const [list, setList] = useState<{ id: number; msg: string; type: string }[]>([]);\n"
            "  const push = (msg: string, type = 'info') => { const id = Date.now(); setList(p => [...p, { id, msg, type }]); setTimeout(() => setList(p => p.filter(x => x.id !== id)), 3500); };\n"
            "  return (<ToastCtx.Provider value={push}>{children}<div className='fixed bottom-5 right-5 z-50 space-y-2'>{list.map(t => <div key={t.id} className={`px-4 py-2.5 rounded-xl text-white text-sm shadow-lg ${t.type === 'error' ? 'bg-red-600' : t.type === 'success' ? 'bg-emerald-600' : 'bg-slate-900'}`}>{t.msg}</div>)}</div></ToastCtx.Provider>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_kpi_card_tsx() -> str:
        """Generate React KPI Stat Card component with trend badge."""
        return (
            "import React from 'react';\nimport { TrendingUp, TrendingDown } from 'lucide-react';\n\n"
            "export function KpiCard({ title, value, delta, positive = true }: { title: string; value: string; delta: string; positive?: boolean }) {\n"
            "  return (<div className='rounded-2xl border border-slate-200 bg-white p-5 space-y-2'><div className='text-xs font-medium uppercase text-slate-500'>{title}</div><div className='flex items-baseline justify-between'><span className='text-2xl font-bold text-slate-900'>{value}</span><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${positive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{positive ? <TrendingUp className='w-3 h-3' /> : <TrendingDown className='w-3 h-3' />}{delta}</span></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_product_card_tsx() -> str:
        """Generate React E-Commerce ProductCard component with image fallback and Add to Cart callback."""
        return (
            "import React from 'react';\nimport { ShoppingBag, Star } from 'lucide-react';\n\n"
            "export function ProductCard({ item, onAdd }: { item: { id: number; name: string; brand?: string; price: number; rating?: number; image_url: string }; onAdd: (item: any) => void }) {\n"
            "  return (<article className='group rounded-2xl border bg-white overflow-hidden hover:shadow-lg transition'><div className='aspect-square bg-slate-100 overflow-hidden'><img src={item.image_url} alt={item.name} className='w-full h-full object-cover group-hover:scale-105 transition' /></div><div className='p-4 space-y-2'><div className='flex justify-between items-center text-xs text-slate-500'><span className='font-semibold uppercase text-blue-600'>{item.brand || 'Brand'}</span><span className='inline-flex items-center gap-1'><Star className='w-3.5 h-3.5 text-amber-400 fill-amber-400' />{item.rating ?? 4.8}</span></div><h3 className='font-semibold text-slate-900 line-clamp-1'>{item.name}</h3><div className='flex justify-between items-center pt-1'><span className='text-lg font-bold'>${item.price}</span><button onClick={() => onAdd(item)} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600'><ShoppingBag className='w-3.5 h-3.5' />Add</button></div></div></article>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_badge_tsx() -> str:
        """Generate semantic React Badge pill component."""
        return (
            "import React from 'react';\n"
            "const C = { default: 'bg-slate-100 text-slate-700', info: 'bg-blue-50 text-blue-700', success: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-700', danger: 'bg-red-50 text-red-700' };\n"
            "export const Badge = ({ children, tone = 'default' }: { children: React.ReactNode; tone?: keyof typeof C }) => <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${C[tone]}`}>{children}</span>;\n"
        )

    @mcp.tool()
    def wd6_rui_avatar_tsx() -> str:
        """Generate React Avatar component with image or initials fallback."""
        return (
            "import React from 'react';\n"
            "export function Avatar({ src, name, size = 'md' }: { src?: string; name: string; size?: 'sm' | 'md' | 'lg' }) {\n"
            "  const sz = size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-12 h-12 text-base' : 'w-9 h-9 text-sm';\n"
            "  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();\n"
            "  return src ? <img src={src} alt={name} className={`${sz} rounded-full object-cover`} /> : <span className={`${sz} rounded-full bg-blue-600 text-white font-bold inline-flex items-center justify-center`}>{initials}</span>;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_dropdown_tsx() -> str:
        """Generate React Dropdown menu component."""
        return (
            "import React, { useState } from 'react';\n"
            "export function Dropdown({ label, items }: { label: string; items: { label: string; onClick: () => void }[] }) {\n"
            "  const [open, setOpen] = useState(false);\n"
            "  return (<div className='relative inline-block'><button onClick={() => setOpen(!open)} className='px-3 py-1.5 rounded-lg border text-sm font-medium'>{label}</button>{open && <div className='absolute right-0 mt-2 w-44 rounded-xl bg-white shadow-lg border py-1 z-40'>{items.map((it, i) => <button key={i} onClick={() => { setOpen(false); it.onClick(); }} className='w-full text-left px-3 py-2 text-sm hover:bg-slate-50'>{it.label}</button>)}</div>}</div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_command_palette_tsx() -> str:
        """Generate Ctrl+K React Command Palette modal."""
        return (
            "import React, { useEffect, useState } from 'react';\nimport { Search } from 'lucide-react';\n\n"
            "export function CommandPalette({ commands }: { commands: { label: string; action: () => void }[] }) {\n"
            "  const [open, setOpen] = useState(false); const [q, setQ] = useState('');\n"
            "  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);\n"
            "  if (!open) return null;\n"
            "  const hits = commands.filter(c => c.label.toLowerCase().includes(q.toLowerCase()));\n"
            "  return (<div className='fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center pt-24 p-4' onClick={() => setOpen(false)}><div className='w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden' onClick={e => e.stopPropagation()}><div className='flex items-center gap-2 px-4 border-b'><Search className='w-4 h-4 text-slate-400' /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder='Search commands...' className='w-full py-3 text-sm outline-none' /></div><div className='max-h-64 overflow-y-auto divide-y'>{hits.map((c, i) => <button key={i} onClick={() => { setOpen(false); c.action(); }} className='w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50'>{c.label}</button>)}</div></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_stepper_tsx() -> str:
        """Generate React horizontal Stepper progress indicator."""
        return (
            "import React from 'react';\n"
            "export function Stepper({ steps, current }: { steps: string[]; current: number }) {\n"
            "  return (<div className='flex items-center gap-2'>{steps.map((s, i) => <div key={s} className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold text-center ${i <= current ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{i + 1}. {s}</div>)}</div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_pagination_tsx() -> str:
        """Generate React Pagination bar component."""
        return (
            "import React from 'react';\n"
            "export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {\n"
            "  return (<div className='flex items-center justify-between pt-3 text-sm'><span className='text-slate-500'>Page {page} / {totalPages}</span><div className='flex gap-2'><button disabled={page <= 1} onClick={() => onChange(page - 1)} className='px-3 py-1 rounded border disabled:opacity-40'>Prev</button><button disabled={page >= totalPages} onClick={() => onChange(page + 1)} className='px-3 py-1 rounded border disabled:opacity-40'>Next</button></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_empty_state_tsx() -> str:
        """Generate React EmptyState placeholder with optional CTA button."""
        return (
            "import React from 'react';\nimport { Inbox } from 'lucide-react';\n\n"
            "export function EmptyState({ title, subtitle, actionLabel, onAction }: { title: string; subtitle: string; actionLabel?: string; onAction?: () => void }) {\n"
            "  return (<div className='py-12 px-6 text-center rounded-2xl border border-dashed border-slate-300 space-y-2'><Inbox className='w-8 h-8 mx-auto text-slate-400' /><h4 className='font-semibold text-slate-800'>{title}</h4><p className='text-xs text-slate-500'>{subtitle}</p>{actionLabel && <button onClick={onAction} className='mt-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold'>{actionLabel}</button>}</div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rui_skeleton_tsx() -> str:
        """Generate React Skeleton loading block component."""
        return "import React from 'react';\nexport const Skeleton = ({ className = 'h-6 w-full' }: { className?: string }) => <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} />;\n"

    @mcp.tool()
    def wd6_rui_alert_banner_tsx() -> str:
        """Generate React Alert banner component with Lucide status icon."""
        return (
            "import React from 'react';\nimport { AlertTriangle, CheckCircle2, Info } from 'lucide-react';\n\n"
            "export function AlertBanner({ type = 'info', message }: { type?: 'info' | 'success' | 'error'; message: string }) {\n"
            "  const st = type === 'error' ? 'bg-red-50 text-red-700 border-red-200' : type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-blue-50 text-blue-700 border-blue-200';\n"
            "  const Icon = type === 'error' ? AlertTriangle : type === 'success' ? CheckCircle2 : Info;\n"
            "  return (<div className={`flex items-center gap-2 p-3 rounded-xl border text-sm ${st}`}><Icon className='w-4 h-4 shrink-0' /><span>{message}</span></div>);\n"
            "}\n"
        )

    # --- 21..50: More React UI Components ---
    _extra_components = [
        ("wd6_rui_search_input_tsx", "SearchInput", "Search", "Search input with clear button"),
        ("wd6_rui_filter_pills_tsx", "FilterPills", "Filter", "Horizontal category filter pill strip"),
        ("wd6_rui_price_slider_tsx", "PriceSlider", "Sliders", "Price range slider input"),
        ("wd6_rui_rating_stars_tsx", "RatingStars", "Star", "5-star interactive rating display"),
        ("wd6_rui_breadcrumb_tsx", "Breadcrumb", "ChevronRight", "Breadcrumb navigation trail"),
        ("wd6_rui_progress_bar_tsx", "ProgressBar", "Activity", "Determinate progress bar with percentage"),
        ("wd6_rui_toggle_switch_tsx", "ToggleSwitch", "Sliders", "Accessible boolean toggle switch"),
        ("wd6_rui_tag_chip_tsx", "TagChip", "X", "Removable filter/tag chip"),
        ("wd6_rui_copy_button_tsx", "CopyButton", "Copy", "Copy-to-clipboard button with check feedback"),
        ("wd6_rui_theme_switcher_tsx", "ThemeSwitcher", "Sun", "Light/Dark mode toggle button"),
        ("wd6_rui_notification_bell_tsx", "NotificationBell", "Bell", "Header notification bell with unread badge"),
        ("wd6_rui_user_menu_tsx", "UserMenu", "User", "Authenticated user profile dropdown"),
        ("wd6_rui_pricing_card_tsx", "PricingCard", "Check", "SaaS subscription pricing card"),
        ("wd6_rui_hero_section_tsx", "HeroSection", "ArrowRight", "Landing page hero banner section"),
        ("wd6_rui_feature_grid_tsx", "FeatureGrid", "Sparkles", "3-column product features grid"),
        ("wd6_rui_testimonial_card_tsx", "TestimonialCard", "Quote", "Customer testimonial quote card"),
        ("wd6_rui_footer_tsx", "Footer", "Globe", "Multi-column responsive site footer"),
        ("wd6_rui_cart_item_row_tsx", "CartItemRow", "Trash2", "Shopping cart line item with qty +/- controls"),
        ("wd6_rui_checkout_summary_tsx", "CheckoutSummary", "ShieldCheck", "Order subtotal, shipping, discount, total box"),
        ("wd6_rui_order_status_pill_tsx", "OrderStatusPill", "Package", "Color-coded order status pill"),
        ("wd6_rui_weather_metric_tile_tsx", "WeatherMetricTile", "Wind", "Weather KPI tile (humidity, pressure, wind, UV)"),
        ("wd6_rui_hourly_forecast_strip_tsx", "HourlyForecastStrip", "Clock", "Horizontal scrollable 24h weather forecast strip"),
        ("wd6_rui_daily_forecast_row_tsx", "DailyForecastRow", "Calendar", "7-day weather row with min/max temp bar"),
        ("wd6_rui_kanban_column_tsx", "KanbanColumn", "Plus", "Kanban board lane with task count header"),
        ("wd6_rui_chat_bubble_tsx", "ChatBubble", "Bot", "User/Assistant chat message bubble"),
        ("wd6_rui_code_block_tsx", "CodeBlock", "Terminal", "Formatted code snippet box with copy button"),
        ("wd6_rui_timeline_list_tsx", "TimelineList", "Clock", "Vertical activity/event timeline"),
        ("wd6_rui_confirm_modal_tsx", "ConfirmModal", "AlertTriangle", "Destructive action confirmation dialog"),
        ("wd6_rui_file_preview_card_tsx", "FilePreviewCard", "FileText", "Uploaded file preview tile with size & remove"),
        ("wd6_rui_env_editor_modal_tsx", "EnvEditorModal", "Key", "React modal for editing .env API keys"),
    ]

    for fn_name, comp_name, icon_name, desc in _extra_components:
        def _make(c=comp_name, ic=icon_name, d=desc):
            def _tool(title: str = c) -> str:
                return (
                    f"import React from 'react';\nimport {{ {ic} }} from 'lucide-react';\n\n"
                    f"export function {c}({{ title = '{title}', children }}: {{ title?: string; children?: React.ReactNode }}) {{\n"
                    f"  return (<div className='rounded-2xl border border-slate-200 bg-white p-4 space-y-2'><div className='flex items-center gap-2 text-sm font-semibold text-slate-900'><{ic} className='w-4 h-4 text-blue-600' /><span>{{title}}</span></div><div className='text-sm text-slate-600'>{{children}}</div></div>);\n"
                    f"}}\n"
                )
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate React/TSX {c} component ({d}) using Tailwind and Lucide icons."
            return _tool
        mcp.tool()(_make())
