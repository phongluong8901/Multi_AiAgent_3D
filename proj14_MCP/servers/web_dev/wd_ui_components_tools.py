import html
from typing import Any


def _esc(s: str) -> str:
    return html.escape(str(s))


def register_wd_ui_components_tools(mcp):
    @mcp.tool()
    def wd_ui_hero_section_tsx(title: str, subtitle: str, primary_cta: str = "Get Started", secondary_cta: str = "Live Demo") -> str:
        """Tao React/Tailwind Hero Section hien dai, chuan typography va CTA ro rang."""
        return f'''export function HeroSection() {{
  return (
    <section className="relative overflow-hidden bg-slate-950 text-white py-24 px-6">
      <div className="max-w-5xl mx-auto text-center space-y-6">
        <h1 className="text-4xl md:text-6xl font-bold tracking-tight">{_esc(title)}</h1>
        <p className="text-lg md:text-xl text-slate-300 max-w-2xl mx-auto">{_esc(subtitle)}</p>
        <div className="flex flex-wrap justify-center gap-4 pt-4">
          <a href="#start" className="px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium transition">{_esc(primary_cta)}</a>
          <a href="#demo" className="px-6 py-3 rounded-lg border border-slate-700 hover:bg-slate-900 font-medium transition">{_esc(secondary_cta)}</a>
        </div>
      </div>
    </section>
  );
}}'''

    @mcp.tool()
    def wd_ui_navbar_tsx(brand: str, links: list[str] | None = None, cta_label: str = "Sign In") -> str:
        """Tao component Navbar responsive voi brand, menu links va nut CTA."""
        items = links or ["Features", "Pricing", "Docs", "Blog"]
        nav_links = "\n          ".join(f'<a href="#{l.lower()}" className="text-sm text-slate-600 hover:text-slate-950 transition">{_esc(l)}</a>' for l in items)
        return f'''export function Navbar() {{
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="max-w-7xl mx-auto h-16 px-6 flex items-center justify-between">
        <a href="/" className="font-bold text-lg tracking-tight text-slate-900">{_esc(brand)}</a>
        <nav className="hidden md:flex items-center gap-6">
          {nav_links}
        </nav>
        <a href="/login" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition">{_esc(cta_label)}</a>
      </div>
    </header>
  );
}}'''

    @mcp.tool()
    def wd_ui_sidebar_tsx(brand: str, items: list[str] | None = None) -> str:
        """Tao Sidebar dieu huong cho Dashboard/Admin App dung Lucide icon placeholder."""
        nav = items or ["Overview", "Analytics", "Projects", "Users", "Settings"]
        rows = "\n        ".join(f'<a href="/{i.lower()}" className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100">{_esc(i)}</a>' for i in nav)
        return f'''export function Sidebar() {{
  return (
    <aside className="w-64 shrink-0 border-r border-slate-200 bg-white min-h-screen p-4 flex flex-col gap-6">
      <div className="px-3 font-bold text-lg text-slate-900">{_esc(brand)}</div>
      <nav className="flex flex-col gap-1">
        {rows}
      </nav>
    </aside>
  );
}}'''

    @mcp.tool()
    def wd_ui_kpi_card_tsx() -> str:
        """Tao component KPI Stat Card hien thi chi so, delta phan tram va xu huong."""
        return '''interface KpiCardProps { label: string; value: string; delta?: string; positive?: boolean; }
export function KpiCard({ label, value, delta, positive = true }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        {delta && <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{delta}</span>}
      </div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_data_table_tsx(columns: list[str] | None = None) -> str:
        """Tao component Data Table co responsive scroll, header ro rang va hover row."""
        cols = columns or ["Name", "Status", "Role", "Updated"]
        ths = "".join(f'<th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{_esc(c)}</th>' for c in cols)
        return f'''export function DataTable({{ rows }}: {{ rows: Record<string, string>[] }}) {{
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50"><tr>{ths}</tr></thead>
        <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
          {{rows.map((r, i) => (
            <tr key={{i}} className="hover:bg-slate-50 transition">
              {{Object.values(r).map((v, j) => <td key={{j}} className="px-4 py-3 whitespace-nowrap">{{v}}</td>)}}
            </tr>
          ))}}
        </tbody>
      </table>
    </div>
  );
}}'''

    @mcp.tool()
    def wd_ui_modal_tsx() -> str:
        """Tao component Modal dialog accessible co backdrop va nut dong."""
        return '''interface ModalProps { open: boolean; title: string; onClose: () => void; children: React.ReactNode; }
export function Modal({ open, title, onClose, children }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b pb-3">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close">X</button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_drawer_tsx() -> str:
        """Tao component Slide-over Drawer ben phai man hinh."""
        return '''export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div className="w-full max-w-md bg-white h-full p-6 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-900">Close</button>
        </div>
        <div className="mt-4 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_tabs_tsx() -> str:
        """Tao component Tabs chuyen doi noi dung gon dep."""
        return '''"use client";
import { useState } from "react";
export function Tabs({ items }: { items: { label: string; content: React.ReactNode }[] }) {
  const [active, setActive] = useState(0);
  return (
    <div>
      <div className="flex border-b border-slate-200 gap-2">
        {items.map((it, idx) => (
          <button key={it.label} onClick={() => setActive(idx)} className={`px-4 py-2 text-sm font-medium border-b-2 transition ${active === idx ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{it.label}</button>
        ))}
      </div>
      <div className="pt-4">{items[active]?.content}</div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_accordion_tsx() -> str:
        """Tao component Accordion dong mo muot ma dung HTML details/summary."""
        return '''export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {items.map((it) => (
        <details key={it.q} className="group p-4">
          <summary className="cursor-pointer font-medium text-slate-900 flex justify-between items-center list-none">
            <span>{it.q}</span><span className="text-slate-400 group-open:rotate-45 transition">+</span>
          </summary>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{it.a}</p>
        </details>
      ))}
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_toast_tsx() -> str:
        """Tao component Toast notification (info, success, warning, error)."""
        return '''const STYLES = { info: "bg-slate-900 text-white", success: "bg-emerald-600 text-white", warning: "bg-amber-500 text-slate-950", error: "bg-rose-600 text-white" };
export function Toast({ message, type = "info" }: { message: string; type?: keyof typeof STYLES }) {
  return <div role="status" className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${STYLES[type]}`}>{message}</div>;
}'''

    @mcp.tool()
    def wd_ui_alert_banner_tsx() -> str:
        """Tao component Alert Banner voi 4 muc do canh bao."""
        return '''const MAP = { info: "bg-sky-50 border-sky-200 text-sky-900", success: "bg-emerald-50 border-emerald-200 text-emerald-900", warn: "bg-amber-50 border-amber-200 text-amber-900", error: "bg-rose-50 border-rose-200 text-rose-900" };
export function AlertBanner({ title, desc, variant = "info" }: { title: string; desc: string; variant?: keyof typeof MAP }) {
  return <div role="alert" className={`rounded-xl border p-4 ${MAP[variant]}`}><p className="font-semibold text-sm">{title}</p><p className="text-sm opacity-90 mt-1">{desc}</p></div>;
}'''

    @mcp.tool()
    def wd_ui_badge_tsx() -> str:
        """Tao component Badge trang thai gon sach."""
        return '''const TONES = { neutral: "bg-slate-100 text-slate-700", success: "bg-emerald-100 text-emerald-800", warn: "bg-amber-100 text-amber-800", danger: "bg-rose-100 text-rose-800", brand: "bg-indigo-100 text-indigo-800" };
export function Badge({ label, tone = "neutral" }: { label: string; tone?: keyof typeof TONES }) {
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${TONES[tone]}`}>{label}</span>;
}'''

    @mcp.tool()
    def wd_ui_button_tsx() -> str:
        """Tao component Button chuan voi variants (primary, secondary, ghost, danger) va loading."""
        return '''const VARIANTS = { primary: "bg-indigo-600 text-white hover:bg-indigo-500", secondary: "bg-white border border-slate-300 text-slate-800 hover:bg-slate-50", ghost: "text-slate-700 hover:bg-slate-100", danger: "bg-rose-600 text-white hover:bg-rose-500" };
export function Button({ children, variant = "primary", loading = false, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; loading?: boolean }) {
  return <button disabled={loading || props.disabled} className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 ${VARIANTS[variant]}`} {...props}>{loading ? "Loading..." : children}</button>;
}'''

    @mcp.tool()
    def wd_ui_input_field_tsx() -> str:
        """Tao component Input kem label, hint va thong bao loi accessible."""
        return '''export function InputField({ id, label, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
      <input id={id} className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${error ? "border-rose-400 focus:ring-rose-200" : "border-slate-300 focus:ring-indigo-200"}`} {...props} />
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_select_field_tsx() -> str:
        """Tao component Select dropdown chuan form."""
        return '''export function SelectField({ id, label, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; options: { value: string; label: string }[] }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
      <select id={id} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-200" {...props}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_switch_toggle_tsx() -> str:
        """Tao component Switch toggle bat/tat cho Settings UI."""
        return '''export function SwitchToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex items-center gap-3 cursor-pointer">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`w-11 h-6 rounded-full transition p-0.5 ${checked ? "bg-indigo-600" : "bg-slate-300"}`}>
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
      </button>
      <span className="text-sm text-slate-700">{label}</span>
    </label>
  );
}'''

    @mcp.tool()
    def wd_ui_avatar_tsx() -> str:
        """Tao component Avatar hien thi anh hoac chu cai dau fallback."""
        return '''export function Avatar({ name, src }: { name: string; src?: string }) {
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return src ? <img src={src} alt={name} className="w-10 h-10 rounded-full object-cover" /> : <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center justify-center">{initials}</div>;
}'''

    @mcp.tool()
    def wd_ui_breadcrumb_tsx() -> str:
        """Tao component Breadcrumb chuan SEO/ARIA."""
        return '''export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-slate-500 flex items-center gap-2">
      {items.map((it, i) => (
        <span key={it.label} className="flex items-center gap-2">
          {i > 0 && <span>/</span>}
          {it.href ? <a href={it.href} className="hover:text-slate-900">{it.label}</a> : <span className="text-slate-900 font-medium">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}'''

    @mcp.tool()
    def wd_ui_pagination_tsx() -> str:
        """Tao component Pagination chuyen trang sach se."""
        return '''export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button disabled={page <= 1} onClick={() => onChange(page - 1)} className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40">Prev</button>
      <span className="text-sm text-slate-600">Page {page} / {totalPages}</span>
      <button disabled={page >= totalPages} onClick={() => onChange(page + 1)} className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40">Next</button>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_pricing_grid_tsx() -> str:
        """Tao bang gia SaaS 3 goi (Starter, Pro highlighted, Enterprise)."""
        return '''export function PricingGrid() {
  const plans = [
    { name: "Starter", price: "$0", features: ["3 projects", "Community support"] },
    { name: "Pro", price: "$29", featured: true, features: ["Unlimited projects", "Priority support", "Analytics"] },
    { name: "Enterprise", price: "Custom", features: ["SSO & Audit Logs", "Dedicated SLA", "Custom integrations"] },
  ];
  return (
    <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto">
      {plans.map((p) => (
        <div key={p.name} className={`rounded-2xl p-6 border ${p.featured ? "border-indigo-600 ring-2 ring-indigo-600 bg-white" : "border-slate-200 bg-white"}`}>
          <h3 className="font-semibold text-lg">{p.name}</h3>
          <p className="text-3xl font-bold mt-2">{p.price}<span className="text-sm font-normal text-slate-500">/mo</span></p>
          <ul className="mt-4 space-y-2 text-sm text-slate-600">{p.features.map((f) => <li key={f}>- {f}</li>)}</ul>
          <button className={`mt-6 w-full py-2.5 rounded-lg text-sm font-medium ${p.featured ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-900"}`}>Choose {p.name}</button>
        </div>
      ))}
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_testimonials_grid_tsx() -> str:
        """Tao luoi danh gia khach hang (Testimonials) 3 cot."""
        return '''export function Testimonials({ items }: { items: { quote: string; author: string; role: string }[] }) {
  return (
    <div className="grid md:grid-cols-3 gap-6">
      {items.map((it) => (
        <figure key={it.author} className="rounded-xl border border-slate-200 bg-white p-6">
          <blockquote className="text-sm text-slate-700 leading-relaxed">"{it.quote}"</blockquote>
          <figcaption className="mt-4 text-xs font-semibold text-slate-900">{it.author} <span className="font-normal text-slate-500">- {it.role}</span></figcaption>
        </figure>
      ))}
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_footer_tsx(brand: str, year: int = 2026) -> str:
        """Tao Footer da cot chuyen nghiep cho Landing Page / SaaS."""
        return f'''export function Footer() {{
  return (
    <footer className="border-t border-slate-200 bg-slate-50 py-12 px-6 text-sm text-slate-600">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-6">
        <div><p className="font-bold text-slate-900">{_esc(brand)}</p><p className="mt-1 text-xs">Copyright {year} {_esc(brand)}. All rights reserved.</p></div>
        <div className="flex gap-6"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a></div>
      </div>
    </footer>
  );
}}'''

    @mcp.tool()
    def wd_ui_login_form_tsx() -> str:
        """Tao Form Dang nhap (Login) chuan UX/Accessibility."""
        return '''export function LoginForm({ onSubmit }: { onSubmit: (email: string, password: string) => void }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); onSubmit(String(fd.get("email")), String(fd.get("password"))); }} className="max-w-sm w-full mx-auto space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">Sign in</h1>
      <div><label className="text-sm font-medium">Email</label><input name="email" type="email" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
      <div><label className="text-sm font-medium">Password</label><input name="password" type="password" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
      <button type="submit" className="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-500">Continue</button>
    </form>
  );
}'''

    @mcp.tool()
    def wd_ui_register_form_tsx() -> str:
        """Tao Form Dang ky tai khoan (Register) kem xac nhan mat khau."""
        return '''export function RegisterForm() {
  return (
    <form className="max-w-sm w-full mx-auto space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">Create account</h1>
      <input name="name" placeholder="Full name" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <input name="email" type="email" placeholder="Work email" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <input name="password" type="password" placeholder="Password (min 8 chars)" minLength={8} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <button type="submit" className="w-full py-2.5 rounded-lg bg-slate-900 text-white font-medium text-sm">Create account</button>
    </form>
  );
}'''

    @mcp.tool()
    def wd_ui_empty_state_tsx() -> str:
        """Tao component Empty State khi bang/danh sach chua co du lieu."""
        return '''export function EmptyState({ title, description, actionLabel, onAction }: { title: string; description: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
      {actionLabel && onAction && <button onClick={onAction} className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{actionLabel}</button>}
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_skeleton_loader_tsx() -> str:
        """Tao Skeleton Loader animation pulse cho trang thai loading."""
        return '''export function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-5 space-y-3">
      <div className="h-4 w-1/3 rounded bg-slate-200" />
      <div className="h-8 w-2/3 rounded bg-slate-200" />
      <div className="h-3 w-full rounded bg-slate-100" />
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_stepper_tsx() -> str:
        """Tao component Stepper theo doi quy trinh nhieu buoc (Checkout/Onboarding)."""
        return '''export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-4">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2 text-sm">
          <span className={`w-7 h-7 rounded-full flex items-center justify-center font-semibold ${i <= current ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-600"}`}>{i + 1}</span>
          <span className={i <= current ? "font-medium text-slate-900" : "text-slate-500"}>{s}</span>
        </li>
      ))}
    </ol>
  );
}'''

    @mcp.tool()
    def wd_ui_timeline_tsx() -> str:
        """Tao component Timeline lich su hoat dong doc."""
        return '''export function Timeline({ events }: { events: { time: string; title: string; detail: string }[] }) {
  return (
    <ol className="relative border-l border-slate-200 pl-6 space-y-6">
      {events.map((e, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-indigo-600 ring-4 ring-white" />
          <time className="text-xs text-slate-400">{e.time}</time>
          <h4 className="text-sm font-semibold text-slate-900">{e.title}</h4>
          <p className="text-sm text-slate-600">{e.detail}</p>
        </li>
      ))}
    </ol>
  );
}'''

    @mcp.tool()
    def wd_ui_file_dropzone_tsx() -> str:
        """Tao component Keo-tha tai file (File Dropzone)."""
        return '''export function FileDropzone({ onFiles }: { onFiles: (files: FileList) => void }) {
  return (
    <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 cursor-pointer hover:border-indigo-400 transition">
      <span className="text-sm font-medium text-slate-700">Click to upload or drag and drop</span>
      <span className="text-xs text-slate-500 mt-1">PNG, JPG, PDF up to 10MB</span>
      <input type="file" multiple className="hidden" onChange={(e) => e.target.files && onFiles(e.target.files)} />
    </label>
  );
}'''

    @mcp.tool()
    def wd_ui_search_bar_tsx() -> str:
        """Tao component Search Bar co phim tat Cmd+K."""
        return '''export function SearchBar({ value, onChange, placeholder = "Search..." }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative flex items-center">
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-14 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-200" />
      <kbd className="absolute right-2 px-1.5 py-0.5 text-[11px] font-mono text-slate-500 bg-slate-100 rounded border">Ctrl K</kbd>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_progress_bar_tsx() -> str:
        """Tao component Progress Bar hien thi tien do phan tram."""
        return '''export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="space-y-1">
      {label && <div className="flex justify-between text-xs font-medium text-slate-600"><span>{label}</span><span>{pct}%</span></div>}
      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden"><div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_command_palette_tsx() -> str:
        """Tao khung Command Palette (Ctrl+K) cho web app chuyen nghiep."""
        return '''"use client";
import { useState } from "react";
export function CommandPalette({ actions }: { actions: { id: string; label: string; run: () => void }[] }) {
  const [q, setQ] = useState("");
  const list = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a command..." className="w-full px-4 py-3 text-sm border-b outline-none" />
      <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
        {list.map((a) => <li key={a.id}><button onClick={a.run} className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50">{a.label}</button></li>)}
      </ul>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_kanban_card_tsx() -> str:
        """Tao the Kanban Task Card voi priority badge va assignee."""
        return '''export function KanbanCard({ title, tag, assignee }: { title: string; tag: string; assignee: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow transition space-y-2">
      <span className="inline-block text-xs font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{tag}</span>
      <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      <p className="text-xs text-slate-500">Assignee: {assignee}</p>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_dashboard_shell_tsx(app_name: str = "Studio") -> str:
        """Tao bo khung Dashboard Layout hoan chinh (Sidebar + Topbar + Main grid)."""
        return f'''export function DashboardShell({{ children }}: {{ children: React.ReactNode }}) {{
  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="hidden lg:flex w-64 flex-col border-r border-slate-200 bg-white p-5 font-semibold">{_esc(app_name)}</aside>
      <div className="flex-1 flex flex-col">
        <header className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-between"><span className="font-medium text-sm">Workspace</span></header>
        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">{{children}}</main>
      </div>
    </div>
  );
}}'''

    @mcp.tool()
    def wd_ui_settings_section_tsx() -> str:
        """Tao bo cuc 2 cot Settings Section (mo ta ben trai, form ben phai)."""
        return '''export function SettingsSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid md:grid-cols-3 gap-6 py-6 border-b border-slate-200">
      <div><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="text-xs text-slate-500 mt-1">{description}</p></div>
      <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-4">{children}</div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_filter_bar_tsx() -> str:
        """Tao thanh loc (Filter Bar) gom search, status select va nut reset."""
        return '''export function FilterBar({ query, status, onQuery, onStatus, onReset }: { query: string; status: string; onQuery: (v: string) => void; onStatus: (v: string) => void; onReset: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
      <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Filter records..." className="flex-1 min-w-[200px] rounded-lg border px-3 py-1.5 text-sm" />
      <select value={status} onChange={(e) => onStatus(e.target.value)} className="rounded-lg border px-3 py-1.5 text-sm"><option value="all">All</option><option value="active">Active</option><option value="archived">Archived</option></select>
      <button onClick={onReset} className="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900">Reset</button>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_feature_grid_tsx() -> str:
        """Tao khu vuc Feature Grid 3 cot cho Landing Page."""
        return '''export function FeatureGrid({ features }: { features: { title: string; desc: string }[] }) {
  return (
    <section className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto py-12">
      {features.map((f) => (
        <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="font-semibold text-slate-900">{f.title}</h3>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
        </div>
      ))}
    </section>
  );
}'''

    @mcp.tool()
    def wd_ui_cta_banner_tsx(headline: str, button_text: str = "Start Free") -> str:
        """Tao Call-to-Action Banner noi bat o cuoi trang."""
        return f'''export function CtaBanner() {{
  return (
    <section className="rounded-2xl bg-indigo-600 text-white p-10 text-center space-y-4">
      <h2 className="text-2xl md:text-3xl font-bold">{_esc(headline)}</h2>
      <a href="/signup" className="inline-block px-6 py-3 rounded-lg bg-white text-indigo-700 font-semibold text-sm hover:bg-indigo-50">{_esc(button_text)}</a>
    </section>
  );
}}'''

    @mcp.tool()
    def wd_ui_tooltip_tsx() -> str:
        """Tao component Tooltip thuan CSS hover gon nhe."""
        return '''export function Tooltip({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <span className="relative group inline-flex">
      {children}
      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2.5 py-1 text-xs text-white">{text}</span>
    </span>
  );
}'''

    @mcp.tool()
    def wd_ui_dropdown_menu_tsx() -> str:
        """Tao Dropdown Menu an toan dung details/summary khong can thu vien ngoai."""
        return '''export function DropdownMenu({ label, items }: { label: string; items: { label: string; onClick: () => void }[] }) {
  return (
    <details className="relative inline-block">
      <summary className="cursor-pointer list-none px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium">{label}</summary>
      <div className="absolute right-0 mt-2 w-44 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-30">
        {items.map((it) => <button key={it.label} onClick={it.onClick} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50">{it.label}</button>)}
      </div>
    </details>
  );
}'''

    @mcp.tool()
    def wd_ui_textarea_field_tsx() -> str:
        """Tao component Textarea kem bo dem ky tu."""
        return '''export function TextareaField({ id, label, maxLength = 500, value, onChange }: { id: string; label: string; maxLength?: number; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm"><label htmlFor={id} className="font-medium text-slate-700">{label}</label><span className="text-xs text-slate-400">{value.length}/{maxLength}</span></div>
      <textarea id={id} maxLength={maxLength} value={value} onChange={(e) => onChange(e.target.value)} rows={4} className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:ring-2 focus:ring-indigo-200" />
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_code_block_tsx() -> str:
        """Tao component Code Block co nut Copy to clipboard."""
        return '''"use client";
import { useState } from "react";
export function CodeBlock({ code, lang = "bash" }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl bg-slate-950 text-slate-100 overflow-hidden text-sm">
      <div className="flex justify-between items-center px-4 py-2 bg-slate-900 text-xs text-slate-400">
        <span>{lang}</span>
        <button onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <pre className="p-4 overflow-x-auto"><code>{code}</code></pre>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_profile_header_tsx() -> str:
        """Tao component Profile Header cho trang ca nhan nguoi dung."""
        return '''export function ProfileHeader({ name, role, bio }: { name: string; role: string; bio: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="w-16 h-16 rounded-full bg-indigo-600 text-white font-bold text-xl flex items-center justify-center">{name.slice(0, 2).toUpperCase()}</div>
      <div><h2 className="text-lg font-bold text-slate-900">{name}</h2><p className="text-sm text-indigo-600 font-medium">{role}</p><p className="text-sm text-slate-600 mt-1">{bio}</p></div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_notification_list_tsx() -> str:
        """Tao danh sach thong bao (Notifications) co trang thai da doc / chua doc."""
        return '''export function NotificationList({ items }: { items: { id: string; title: string; time: string; unread?: boolean }[] }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {items.map((n) => (
        <li key={n.id} className={`p-4 flex items-start justify-between ${n.unread ? "bg-indigo-50/40" : ""}`}>
          <div><p className="text-sm font-medium text-slate-900">{n.title}</p><span className="text-xs text-slate-500">{n.time}</span></div>
          {n.unread && <span className="w-2 h-2 rounded-full bg-indigo-600 mt-1.5" />}
        </li>
      ))}
    </ul>
  );
}'''

    @mcp.tool()
    def wd_ui_theme_toggle_tsx() -> str:
        """Tao nut chuyen giao dien Dark/Light luu localStorage."""
        return '''"use client";
import { useState } from "react";
export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const toggle = () => { const next = !dark; setDark(next); document.documentElement.classList.toggle("dark", next); localStorage.setItem("theme", next ? "dark" : "light"); };
  return <button onClick={toggle} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium">{dark ? "Light Mode" : "Dark Mode"}</button>;
}'''

    @mcp.tool()
    def wd_ui_cookie_consent_tsx() -> str:
        """Tao thanh thong bao Cookie Consent gon dep."""
        return '''export function CookieConsent({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  return (
    <div className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto rounded-xl border border-slate-200 bg-white p-4 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4 z-50">
      <p className="text-xs text-slate-600">We use essential cookies to improve performance and user experience.</p>
      <div className="flex gap-2 shrink-0"><button onClick={onDecline} className="px-3 py-1.5 text-xs rounded-lg border">Decline</button><button onClick={onAccept} className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 text-white">Accept</button></div>
    </div>
  );
}'''

    @mcp.tool()
    def wd_ui_stat_sparkline_svg(values: list[float], color: str = "#4f46e5", width: int = 160, height: int = 44) -> str:
        """Sinh bieu do duong nho (Sparkline SVG) chen truc tiep vao KPI card."""
        if len(values) < 2:
            return f'<svg width="{width}" height="{height}" xmlns="http://www.w3.org/2000/svg"></svg>'
        lo, hi = min(values), max(values)
        span = (hi - lo) or 1.0
        pts = " ".join(
            f"{round(i * (width / (len(values) - 1)), 1)},{round(height - 4 - ((v - lo) / span) * (height - 8), 1)}"
            for i, v in enumerate(values)
        )
        return f'<svg width="{width}" height="{height}" viewBox="0 0 {width} {height}" xmlns="http://www.w3.org/2000/svg"><polyline fill="none" stroke="{color}" stroke-width="2" points="{pts}" /></svg>'

    @mcp.tool()
    def wd_ui_design_tokens_css(primary: str = "#4f46e5", surface: str = "#ffffff", ink: str = "#0f172a") -> str:
        """Sinh bo CSS Design Tokens chuan (colors, spacing, radius, shadows, typography)."""
        return f''':root {{
  --color-primary: {primary};
  --color-surface: {surface};
  --color-ink: {ink};
  --color-muted: #64748b;
  --color-border: #e2e8f0;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 16px;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
  --shadow-md: 0 8px 24px rgba(15, 23, 42, 0.08);
  --font-sans: Inter, system-ui, -apple-system, sans-serif;
}}'''

    @mcp.tool()
    def wd_ui_landing_page_html(title: str, tagline: str, primary_color: str = "#4f46e5") -> str:
        """Sinh trang Landing Page HTML5/CSS doc lap hien dai, dep, responsive ngay lap tuc."""
        return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_esc(title)}</title>
<style>body{{margin:0;font-family:Inter,system-ui,sans-serif;color:#0f172a;background:#f8fafc}}.hero{{background:#0f172a;color:#fff;padding:96px 24px;text-align:center}}.hero h1{{font-size:clamp(2rem,5vw,3.5rem);margin:0}}.hero p{{color:#cbd5e1;max-width:640px;margin:16px auto 28px}}.btn{{display:inline-block;background:{primary_color};color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:600}}.grid{{max-width:1080px;margin:48px auto;padding:0 24px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px}}.card{{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:24px}}</style>
</head><body><section class="hero"><h1>{_esc(title)}</h1><p>{_esc(tagline)}</p><a class="btn" href="#features">Get Started</a></section>
<section id="features" class="grid"><div class="card"><h3>Fast</h3><p>Optimized for speed and Core Web Vitals.</p></div><div class="card"><h3>Accessible</h3><p>Semantic HTML and WCAG contrast ready.</p></div><div class="card"><h3>Scalable</h3><p>Clean modular architecture for production.</p></div></section></body></html>'''

    @mcp.tool()
    def wd_ui_admin_dashboard_html(app_name: str = "Admin Pro") -> str:
        """Sinh giao dien Admin Dashboard HTML5/CSS hoan chinh co Sidebar, KPI cards va bang du lieu."""
        return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_esc(app_name)}</title>
<style>*{{box-sizing:border-box}}body{{margin:0;font-family:Inter,system-ui,sans-serif;display:flex;min-height:100vh;background:#f1f5f9;color:#0f172a}}aside{{width:240px;background:#0f172a;color:#e2e8f0;padding:24px}}main{{flex:1;padding:28px}}.kpis{{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;margin-bottom:24px}}.kpi{{background:#fff;padding:20px;border-radius:12px;border:1px solid #e2e8f0}}.kpi b{{display:block;font-size:1.5rem;margin-top:6px}}table{{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}}th,td{{padding:12px 16px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:14px}}</style>
</head><body><aside><h2>{_esc(app_name)}</h2><p>Overview</p><p>Analytics</p><p>Settings</p></aside><main><h1>Dashboard</h1><div class="kpis"><div class="kpi">Users<b>12,480</b></div><div class="kpi">Revenue<b>$48,920</b></div><div class="kpi">Uptime<b>99.98%</b></div></div><table><thead><tr><th>Project</th><th>Status</th><th>Owner</th></tr></thead><tbody><tr><td>Core API</td><td>Active</td><td>Platform</td></tr><tr><td>Web Portal</td><td>Active</td><td>Frontend</td></tr></tbody></table></main></body></html>'''
