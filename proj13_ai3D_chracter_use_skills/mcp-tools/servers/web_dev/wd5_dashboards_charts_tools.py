"""Web Dev v5 Dashboards, Charts & Analytics Visualization Tools (50 tools, prefix wd5_ch_)."""

import json


def register_wd5_dashboards_charts_tools(mcp):
    """Register 50 zero-dependency SVG chart, KPI, dashboard layout, and data-viz tools."""

    # --- 1..20: Zero-Dependency SVG & Canvas Chart Generators ---
    @mcp.tool()
    def wd5_ch_svg_line_chart_js(color: str = "#2563eb") -> str:
        """Generate zero-dependency responsive SVG Line Chart renderer in JS."""
        return (
            "export function renderLineChart(el, points, {height = 220, color = '" + color + "'} = {}) {\n"
            "  const w = 600, max = Math.max(...points.map(p => p.value), 1), step = w / Math.max(points.length - 1, 1);\n"
            "  const coords = points.map((p, i) => `${(i * step).toFixed(1)},${(height - 20 - (p.value / max) * (height - 40)).toFixed(1)}`).join(' ');\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 ${w} ${height}\" class=\"w-full h-auto\"><polyline fill=\"none\" stroke=\"${color}\" stroke-width=\"3\" points=\"${coords}\"/></svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_area_chart_js(color: str = "#2563eb") -> str:
        """Generate SVG Area Chart with soft vertical gradient fill."""
        return (
            "export function renderAreaChart(el, points, {height = 220, color = '" + color + "'} = {}) {\n"
            "  const w = 600, max = Math.max(...points.map(p => p.value), 1), step = w / Math.max(points.length - 1, 1);\n"
            "  const pts = points.map((p, i) => `${(i * step).toFixed(1)},${(height - 20 - (p.value / max) * (height - 40)).toFixed(1)}`);\n"
            "  const area = `0,${height - 20} ${pts.join(' ')} ${w},${height - 20}`;\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 ${w} ${height}\" class=\"w-full h-auto\"><polygon fill=\"${color}\" fill-opacity=\"0.14\" points=\"${area}\"/><polyline fill=\"none\" stroke=\"${color}\" stroke-width=\"2.5\" points=\"${pts.join(' ')}\"/></svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_bar_chart_js(color: str = "#0f172a") -> str:
        """Generate SVG vertical Bar Chart with value labels."""
        return (
            "export function renderBarChart(el, items, {height = 220, color = '" + color + "'} = {}) {\n"
            "  const w = 600, max = Math.max(...items.map(x => x.value), 1), bw = (w / Math.max(items.length, 1)) * 0.65, gap = (w / Math.max(items.length, 1)) * 0.35;\n"
            "  const bars = items.map((x, i) => { const h = (x.value / max) * (height - 40); const bx = i * (bw + gap) + gap / 2; return `<rect x=\"${bx}\" y=\"${height - 24 - h}\" width=\"${bw}\" height=\"${h}\" rx=\"4\" fill=\"${color}\"/><text x=\"${bx + bw/2}\" y=\"${height - 6}\" text-anchor=\"middle\" font-size=\"10\" fill=\"#64748b\">${x.label}</text>`; }).join('');\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 ${w} ${height}\" class=\"w-full h-auto\">${bars}</svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_horizontal_bar_js() -> str:
        """Generate horizontal progress bar chart renderer for top categories/products."""
        return (
            "export function renderHorizontalBars(el, items) {\n"
            "  const max = Math.max(...items.map(i => i.value), 1);\n"
            "  el.innerHTML = items.map(i => `<div class=\"mb-3\"><div class=\"flex justify-between text-xs mb-1\"><span class=\"font-medium text-slate-700\">${i.label}</span><span class=\"font-mono text-slate-500\">${i.value}</span></div><div class=\"h-2 rounded-full bg-slate-100 overflow-hidden\"><div class=\"h-full bg-blue-600 rounded-full\" style=\"width:${(i.value/max*100).toFixed(1)}%\"></div></div></div>`).join('');\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_donut_chart_js() -> str:
        """Generate SVG Donut Chart renderer using stroke-dasharray segments."""
        return (
            "export function renderDonutChart(el, slices, colors = ['#2563eb','#10b981','#f59e0b','#ef4444','#8b5cf6']) {\n"
            "  const total = slices.reduce((s, x) => s + x.value, 0) || 1;\n"
            "  let acc = 0;\n"
            "  const circles = slices.map((s, i) => { const pct = (s.value / total) * 100; const seg = `<circle r=\"15.9\" cx=\"21\" cy=\"21\" fill=\"transparent\" stroke=\"${colors[i % colors.length]}\" stroke-width=\"6\" stroke-dasharray=\"${pct} ${100 - pct}\" stroke-dashoffset=\"${25 - acc}\"/>`; acc += pct; return seg; }).join('');\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 42 42\" class=\"w-40 h-40\">${circles}</svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_sparkline_js(color: str = "#10b981") -> str:
        """Generate compact inline SVG Sparkline for KPI cards."""
        return (
            "export function renderSparkline(values, color = '" + color + "') {\n"
            "  const w = 100, h = 28, max = Math.max(...values, 1), min = Math.min(...values, 0), span = max - min || 1;\n"
            "  const pts = values.map((v, i) => `${(i / Math.max(values.length - 1, 1) * w).toFixed(1)},${(h - ((v - min) / span) * (h - 4) - 2).toFixed(1)}`).join(' ');\n"
            "  return `<svg viewBox=\"0 0 ${w} ${h}\" class=\"w-24 h-7\"><polyline fill=\"none\" stroke=\"${color}\" stroke-width=\"2\" points=\"${pts}\"/></svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_gauge_chart_js() -> str:
        """Generate semicircular SVG Gauge meter (0-100%)."""
        return (
            "export function renderGauge(el, percent, label = 'Score') {\n"
            "  const p = Math.max(0, Math.min(100, percent));\n"
            "  const dash = (p / 100) * 126;\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 100 60\" class=\"w-40\"><path d=\"M 10 50 A 40 40 0 0 1 90 50\" fill=\"none\" stroke=\"#e2e8f0\" stroke-width=\"10\" stroke-linecap=\"round\"/><path d=\"M 10 50 A 40 40 0 0 1 90 50\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"10\" stroke-linecap=\"round\" stroke-dasharray=\"${dash} 126\"/><text x=\"50\" y=\"48\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"700\">${p}%</text><text x=\"50\" y=\"58\" text-anchor=\"middle\" font-size=\"7\" fill=\"#64748b\">${label}</text></svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_heatmap_js() -> str:
        """Generate calendar/matrix activity heatmap grid in JS."""
        return (
            "export function renderHeatmap(el, matrix) {\n"
            "  const flat = matrix.flat(), max = Math.max(...flat, 1);\n"
            "  el.innerHTML = `<div class=\"grid gap-1\" style=\"grid-template-columns:repeat(${matrix[0]?.length || 7}, minmax(0, 1fr))\">` + flat.map(v => { const op = (0.15 + 0.85 * (v / max)).toFixed(2); return `<div title=\"${v}\" class=\"h-5 rounded\" style=\"background:rgba(37,99,235,${op})\"></div>`; }).join('') + '</div>';\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_funnel_chart_js() -> str:
        """Generate conversion funnel visualization (Visits -> Cart -> Checkout -> Paid)."""
        return (
            "export function renderFunnel(el, stages) {\n"
            "  const max = Math.max(...stages.map(s => s.value), 1);\n"
            "  el.innerHTML = stages.map(s => `<div class=\"mb-2\"><div class=\"flex justify-between text-xs mb-1\"><span>${s.label}</span><strong>${s.value} (${(s.value/max*100).toFixed(0)}%)</strong></div><div class=\"h-6 bg-slate-100 rounded-lg overflow-hidden\"><div class=\"h-full bg-indigo-600 rounded-lg\" style=\"width:${(s.value/max*100).toFixed(1)}%\"></div></div></div>`).join('');\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_radar_chart_js() -> str:
        """Generate SVG Radar/Spider chart for multi-axis metrics."""
        return (
            "export function renderRadar(el, metrics) {\n"
            "  const cx = 100, cy = 100, r = 75, n = metrics.length || 1;\n"
            "  const pts = metrics.map((m, i) => { const a = (Math.PI * 2 * i / n) - Math.PI / 2; const d = r * (m.value / (m.max || 100)); return `${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`; }).join(' ');\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 200 200\" class=\"w-52 h-52\"><circle cx=\"100\" cy=\"100\" r=\"75\" fill=\"none\" stroke=\"#e2e8f0\"/><polygon points=\"${pts}\" fill=\"rgba(37,99,235,0.22)\" stroke=\"#2563eb\" stroke-width=\"2\"/></svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_stacked_bar_js() -> str:
        """Generate stacked horizontal bar breakdown component."""
        return (
            "export function renderStackedBar(el, segments) {\n"
            "  const total = segments.reduce((s, x) => s + x.value, 0) || 1;\n"
            "  el.innerHTML = '<div class=\"flex h-4 w-full rounded-full overflow-hidden\">' + segments.map(s => `<div title=\"${s.label}: ${s.value}\" style=\"width:${(s.value/total*100).toFixed(1)}%;background:${s.color}\"></div>`).join('') + '</div>';\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_scatter_plot_js() -> str:
        """Generate SVG scatter plot for X/Y correlation datasets."""
        return (
            "export function renderScatter(el, points) {\n"
            "  const mx = Math.max(...points.map(p => p.x), 1), my = Math.max(...points.map(p => p.y), 1);\n"
            "  const dots = points.map(p => `<circle cx=\"${(p.x/mx*280+10).toFixed(1)}\" cy=\"${(190-p.y/my*170).toFixed(1)}\" r=\"4\" fill=\"#2563eb\" fill-opacity=\"0.75\"/>`).join('');\n"
            "  el.innerHTML = `<svg viewBox=\"0 0 300 200\" class=\"w-full h-auto border rounded-lg\">${dots}</svg>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_chartjs_line_config(title: str = "Revenue Trend") -> str:
        """Generate Chart.js v4 Line Chart JSON configuration."""
        return json.dumps({
            "type": "line",
            "data": {"labels": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], "datasets": [{"label": title, "data": [12, 19, 14, 24, 28, 35, 42], "tension": 0.35, "fill": True}]},
            "options": {"responsive": True, "plugins": {"legend": {"display": False}}},
        }, indent=2)

    @mcp.tool()
    def wd5_ch_chartjs_bar_config(title: str = "Monthly Orders") -> str:
        """Generate Chart.js v4 Bar Chart JSON configuration."""
        return json.dumps({
            "type": "bar",
            "data": {"labels": ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], "datasets": [{"label": title, "data": [45, 62, 58, 79, 94, 112], "borderRadius": 6}]},
            "options": {"responsive": True},
        }, indent=2)

    @mcp.tool()
    def wd5_ch_chartjs_doughnut_config(title: str = "Sales by Category") -> str:
        """Generate Chart.js v4 Doughnut Chart JSON configuration."""
        return json.dumps({
            "type": "doughnut",
            "data": {"labels": ["Running", "Lifestyle", "Basketball", "Training"], "datasets": [{"label": title, "data": [42, 31, 17, 10]}]},
            "options": {"responsive": True, "cutout": "65%"},
        }, indent=2)

    @mcp.tool()
    def wd5_ch_echarts_option_json(chart_type: str = "line", title: str = "Analytics") -> str:
        """Generate Apache ECharts option JSON object."""
        return json.dumps({
            "title": {"text": title},
            "tooltip": {"trigger": "axis"},
            "xAxis": {"type": "category", "data": ["W1", "W2", "W3", "W4"]},
            "yAxis": {"type": "value"},
            "series": [{"type": chart_type, "smooth": True, "data": [120, 180, 150, 240]}],
        }, indent=2)

    @mcp.tool()
    def wd5_ch_svg_bullet_chart_js() -> str:
        """Generate SVG Bullet Chart comparing actual value against target benchmark."""
        return (
            "export function renderBullet(el, actual, target, max) {\n"
            "  const aw = (actual / max) * 100, tw = (target / max) * 100;\n"
            "  el.innerHTML = `<div class=\"relative h-5 bg-slate-100 rounded overflow-hidden\"><div class=\"h-full bg-blue-600\" style=\"width:${aw}%\"></div><div class=\"absolute top-0 bottom-0 w-0.5 bg-slate-900\" style=\"left:${tw}%\"></div></div>`;\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_treemap_grid_js() -> str:
        """Generate proportional flexbox treemap visualization for portfolio/category shares."""
        return (
            "export function renderTreemap(el, items) {\n"
            "  const tot = items.reduce((s, x) => s + x.value, 0) || 1;\n"
            "  el.innerHTML = '<div class=\"flex flex-wrap gap-1\">' + items.map(x => `<div class=\"p-3 rounded-lg bg-blue-600/90 text-white text-xs\" style=\"flex:${Math.max(1, Math.round(x.value/tot*100))} 1 80px\"><div class=\"font-semibold\">${x.label}</div><div>${x.value}</div></div>`).join('') + '</div>';\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_svg_waterfall_js() -> str:
        """Generate financial waterfall chart HTML/CSS bars (positive/negative deltas)."""
        return (
            "export function renderWaterfall(el, steps) {\n"
            "  el.innerHTML = steps.map(s => `<div class=\"flex items-center gap-3 text-xs py-1\"><span class=\"w-28 text-slate-600\">${s.label}</span><span class=\"font-mono font-semibold ${s.delta >= 0 ? 'text-emerald-600' : 'text-red-600'}\">${s.delta >= 0 ? '+' : ''}${s.delta}</span></div>`).join('');\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_legend_builder_js() -> str:
        """Generate interactive chart legend renderer."""
        return (
            "export function renderLegend(el, items) {\n"
            "  el.innerHTML = '<div class=\"flex flex-wrap gap-3 text-xs\">' + items.map(i => `<span class=\"inline-flex items-center gap-1.5\"><span class=\"w-2.5 h-2.5 rounded-full\" style=\"background:${i.color}\"></span>${i.label}</span>`).join('') + '</div>';\n"
            "}"
        )

    # --- 21..40: Dashboard Shell, KPI Cards, Filters, Activity Feed, Exports ---
    @mcp.tool()
    def wd5_ch_kpi_card_html(title: str = "Total Revenue", value: str = "$24,800", delta: str = "+12.4%") -> str:
        """Generate clean SaaS KPI metric card HTML with positive/negative delta pill."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">\n'
            f'  <div class="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>\n'
            f'  <div class="flex items-baseline justify-between"><span class="text-2xl font-bold text-slate-900">{value}</span><span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">{delta}</span></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_dashboard_shell_html(app_name: str = "Analytics Hub") -> str:
        """Generate responsive sidebar + topbar + main content dashboard shell HTML."""
        return (
            '<div class="min-h-screen flex bg-slate-50 text-slate-900">\n'
            '  <aside class="w-64 bg-slate-900 text-slate-200 p-5 hidden md:flex flex-col justify-between">\n'
            f'    <div><div class="text-lg font-bold text-white mb-6">{app_name}</div><nav class="space-y-1 text-sm"><a href="#overview" class="block px-3 py-2 rounded-lg bg-slate-800 text-white">Overview</a><a href="#orders" class="block px-3 py-2 rounded-lg hover:bg-slate-800">Orders</a><a href="#customers" class="block px-3 py-2 rounded-lg hover:bg-slate-800">Customers</a><a href="#settings" class="block px-3 py-2 rounded-lg hover:bg-slate-800">Settings</a></nav></div>\n'
            '  </aside>\n'
            '  <main class="flex-1 p-6 space-y-6"><header class="flex justify-between items-center"><h1 class="text-2xl font-bold">Overview</h1><div id="headerActions"></div></header><section id="kpiGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"></section><section id="chartsGrid" class="grid grid-cols-1 lg:grid-cols-2 gap-6"></section></main>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_date_range_toolbar_html() -> str:
        """Generate dashboard date-range filter toolbar (7D, 30D, 90D, Custom)."""
        return (
            '<div class="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-medium">\n'
            '  <button data-range="7d" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white">7D</button>\n'
            '  <button data-range="30d" class="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100">30D</button>\n'
            '  <button data-range="90d" class="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100">90D</button>\n'
            '  <button data-range="1y" class="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100">1Y</button>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_activity_feed_html() -> str:
        """Generate real-time audit/activity timeline feed widget HTML."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-5">\n'
            '  <h3 class="font-semibold text-slate-900 mb-4">Recent Activity</h3>\n'
            '  <ol id="activityFeed" class="relative border-l border-slate-200 ml-2 space-y-4 text-sm"></ol>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_export_csv_js() -> str:
        """Generate client-side JSON array to CSV download helper."""
        return (
            "export function downloadCSV(rows, filename = 'report.csv') {\n"
            "  if (!rows.length) return;\n"
            "  const keys = Object.keys(rows[0]);\n"
            "  const csv = [keys.join(','), ...rows.map(r => keys.map(k => JSON.stringify(r[k] ?? '')).join(','))].join('\\n');\n"
            "  const a = document.createElement('a');\n"
            "  a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'}));\n"
            "  a.download = filename; a.click();\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_export_json_js() -> str:
        """Generate client-side JSON report download helper."""
        return (
            "export function downloadJSON(data, filename = 'report.json') {\n"
            "  const a = document.createElement('a');\n"
            "  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));\n"
            "  a.download = filename; a.click();\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_metric_delta_py(current: float, previous: float) -> str:
        """Compute KPI percentage delta and trend direction as JSON."""
        delta = 0.0 if previous == 0 else round(((current - previous) / abs(previous)) * 100.0, 2)
        return json.dumps({"current": current, "previous": previous, "delta_pct": delta, "trend": "up" if delta > 0 else ("down" if delta < 0 else "flat")})

    @mcp.tool()
    def wd5_ch_timeseries_bucket_py() -> str:
        """Generate Python helper grouping timestamped records into daily/weekly/monthly buckets."""
        return (
            "from collections import defaultdict\n\n"
            "def bucket_by_day(rows: list[dict], date_key: str = 'created_at', val_key: str = 'total') -> list[dict]:\n"
            "    acc = defaultdict(float)\n"
            "    for r in rows:\n"
            "        day = str(r.get(date_key, ''))[:10]\n"
            "        if day: acc[day] += float(r.get(val_key, 0))\n"
            "    return [{'label': k, 'value': round(v, 2)} for k, v in sorted(acc.items())]\n"
        )

    @mcp.tool()
    def wd5_ch_moving_average_py(window: int = 7) -> str:
        """Generate Python moving-average smoother for chart series."""
        return (
            f"def moving_average(values: list[float], window: int = {window}) -> list[float]:\n"
            "    out = []\n"
            "    for i in range(len(values)):\n"
            "        chunk = values[max(0, i - window + 1):i + 1]\n"
            "        out.append(round(sum(chunk) / len(chunk), 2))\n"
            "    return out\n"
        )

    @mcp.tool()
    def wd5_ch_cohort_retention_sql() -> str:
        """Generate SQLite query computing monthly customer cohort counts."""
        return (
            "SELECT substr(created_at, 1, 7) AS cohort_month, COUNT(DISTINCT customer_name) AS customers, SUM(total) AS revenue\n"
            "FROM orders GROUP BY cohort_month ORDER BY cohort_month;"
        )

    @mcp.tool()
    def wd5_ch_top_items_sql(limit: int = 10) -> str:
        """Generate SQLite query listing top products by stock/rating/price."""
        return f"SELECT id, name, brand, category, price, rating, stock FROM products ORDER BY rating DESC, price DESC LIMIT {limit};"

    @mcp.tool()
    def wd5_ch_stat_strip_html() -> str:
        """Generate compact 4-column horizontal stat strip HTML."""
        return (
            '<div class="grid grid-cols-2 md:grid-cols-4 divide-x divide-slate-200 bg-white rounded-2xl border border-slate-200 p-4 text-center">\n'
            '  <div><div class="text-xs text-slate-500">Users</div><div class="text-xl font-bold">1,284</div></div>\n'
            '  <div><div class="text-xs text-slate-500">Orders</div><div class="text-xl font-bold">342</div></div>\n'
            '  <div><div class="text-xs text-slate-500">Conversion</div><div class="text-xl font-bold">4.8%</div></div>\n'
            '  <div><div class="text-xs text-slate-500">Avg Ticket</div><div class="text-xl font-bold">$118</div></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_live_polling_js(interval_ms: int = 15000) -> str:
        """Generate pause-aware dashboard live-refresh polling controller in JS."""
        return (
            f"export function startDashboardPoll(fetchFn, intervalMs = {interval_ms}) {{\n"
            "  let timer = null;\n"
            "  const run = async () => { if (!document.hidden) await fetchFn(); };\n"
            "  run(); timer = setInterval(run, intervalMs);\n"
            "  return () => clearInterval(timer);\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_skeleton_loader_html() -> str:
        """Generate animated Tailwind skeleton loading placeholders for KPI and chart cards."""
        return (
            '<div class="animate-pulse space-y-4">\n'
            '  <div class="grid grid-cols-4 gap-4"><div class="h-24 bg-slate-200 rounded-2xl"></div><div class="h-24 bg-slate-200 rounded-2xl"></div><div class="h-24 bg-slate-200 rounded-2xl"></div><div class="h-24 bg-slate-200 rounded-2xl"></div></div>\n'
            '  <div class="h-64 bg-slate-200 rounded-2xl"></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_dark_mode_toggle_js() -> str:
        """Generate persistent light/dark theme toggle script using Tailwind class strategy."""
        return (
            "export function initThemeToggle(btn) {\n"
            "  const apply = (dark) => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('theme', dark ? 'dark' : 'light'); };\n"
            "  apply(localStorage.getItem('theme') === 'dark');\n"
            "  btn?.addEventListener('click', () => apply(!document.documentElement.classList.contains('dark')));\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_notification_bell_html() -> str:
        """Generate topbar notifications bell dropdown HTML."""
        return (
            '<div class="relative">\n'
            '  <button id="notifBtn" class="relative px-3 py-1.5 rounded-lg border border-slate-200 text-sm">Alerts <span id="notifCount" class="ml-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-xs">0</span></button>\n'
            '  <div id="notifPanel" class="hidden absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-slate-200 p-3 space-y-2 z-40"></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_command_palette_html() -> str:
        """Generate Ctrl+K quick command palette modal HTML."""
        return (
            '<div id="cmdPalette" class="fixed inset-0 bg-slate-900/50 hidden items-start justify-center pt-24 p-4 z-50">\n'
            '  <div class="bg-white rounded-2xl max-w-lg w-full shadow-2xl border overflow-hidden">\n'
            '    <input id="cmdInput" placeholder="Type a command or search..." class="w-full px-4 py-3 text-sm border-b outline-none"/>\n'
            '    <ul id="cmdResults" class="max-h-64 overflow-y-auto divide-y text-sm"></ul>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_ch_tabs_component_html(tabs: str = "Overview,Orders,Inventory,Settings") -> str:
        """Generate accessible horizontal tab strip HTML."""
        items = [t.strip() for t in tabs.split(",") if t.strip()]
        btns = "".join(
            f'<button data-tab="{t.lower()}" class="px-4 py-2 text-sm font-medium border-b-2 {"border-blue-600 text-blue-600" if i == 0 else "border-transparent text-slate-500"}">{t}</button>'
            for i, t in enumerate(items)
        )
        return f'<div class="flex border-b border-slate-200 gap-2" role="tablist">{btns}</div>'

    @mcp.tool()
    def wd5_ch_kanban_board_html(columns: str = "Backlog,In Progress,Review,Done") -> str:
        """Generate responsive Kanban board columns HTML."""
        cols = [c.strip() for c in columns.split(",") if c.strip()]
        html = "".join(
            f'<div class="bg-slate-100 rounded-2xl p-3 space-y-2 min-h-[300px]" data-col="{c.lower().replace(" ", "_")}"><div class="font-semibold text-xs uppercase text-slate-600 px-1">{c}</div><div class="kanban-cards space-y-2"></div></div>'
            for c in cols
        )
        return f'<div class="grid grid-cols-1 md:grid-cols-{len(cols)} gap-4">{html}</div>'

    @mcp.tool()
    def wd5_ch_calendar_grid_js() -> str:
        """Generate monthly calendar grid renderer in JS."""
        return (
            "export function renderMonthGrid(el, year, month) {\n"
            "  const first = new Date(year, month, 1).getDay(), days = new Date(year, month + 1, 0).getDate();\n"
            "  let cells = Array(first).fill('<div class=\"h-16 bg-slate-50 rounded\"></div>');\n"
            "  for (let d = 1; d <= days; d++) cells.push(`<div class=\"h-16 p-1.5 border rounded text-xs font-medium\">${d}</div>`);\n"
            "  el.innerHTML = '<div class=\"grid grid-cols-7 gap-1\">' + cells.join('') + '</div>';\n"
            "}"
        )

    # --- 41..50: Backend Analytics Endpoints & Summary Utilities ---
    @mcp.tool()
    def wd5_ch_fastapi_analytics_router_py() -> str:
        """Generate FastAPI /api/analytics/summary endpoint returning KPIs and 7-day chart series."""
        return (
            "@app.get('/api/analytics/summary')\n"
            "def analytics_summary():\n"
            "    return {\n"
            "        'kpis': {'revenue': 0, 'orders': 0, 'products': 0, 'conversion': 0.0},\n"
            "        'daily_series': [],\n"
            "        'top_categories': []\n"
            "    }\n"
        )

    @mcp.tool()
    def wd5_ch_sse_metrics_stream_py() -> str:
        """Generate FastAPI Server-Sent Events (SSE) live metrics stream endpoint."""
        return (
            "import asyncio, json\nfrom fastapi.responses import StreamingResponse\n\n"
            "@app.get('/api/metrics/stream')\n"
            "async def metrics_stream():\n"
            "    async def gen():\n"
            "        for _ in range(60):\n"
            "            yield f'data: {json.dumps({\"active_users\": 12, \"rps\": 4.2})}\\n\\n'\n"
            "            await asyncio.sleep(2)\n"
            "    return StreamingResponse(gen(), media_type='text/event-stream')\n"
        )

    @mcp.tool()
    def wd5_ch_percentile_stats_py() -> str:
        """Generate P50/P90/P95/P99 latency/value percentile calculator."""
        return (
            "def percentiles(vals: list[float]) -> dict:\n"
            "    if not vals: return {'p50': 0, 'p90': 0, 'p95': 0, 'p99': 0}\n"
            "    s = sorted(vals); n = len(s)\n"
            "    pick = lambda p: s[min(n - 1, int(p * n))]\n"
            "    return {'p50': pick(0.5), 'p90': pick(0.9), 'p95': pick(0.95), 'p99': pick(0.99)}\n"
        )

    @mcp.tool()
    def wd5_ch_number_abbreviator_js() -> str:
        """Generate compact number abbreviator (1.2K, 3.4M, 1.1B) in JS."""
        return (
            "export function compactNumber(n) {\n"
            "  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_color_palette_json(theme: str = "corporate") -> str:
        """Return curated accessible chart color palette JSON by theme name."""
        palettes = {
            "corporate": ["#2563eb", "#0f172a", "#0891b2", "#4f46e5", "#64748b"],
            "emerald": ["#059669", "#10b981", "#0d9488", "#0284c7", "#6366f1"],
            "warm": ["#ea580c", "#d97706", "#dc2626", "#9333ea", "#2563eb"],
        }
        return json.dumps(palettes.get(theme, palettes["corporate"]))

    @mcp.tool()
    def wd5_ch_empty_chart_state_html(message: str = "No data available for the selected range") -> str:
        """Generate clean empty-state container for charts."""
        return f'<div class="h-48 flex items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">{message}</div>'

    @mcp.tool()
    def wd5_ch_tooltip_controller_js() -> str:
        """Generate lightweight floating tooltip controller for SVG charts."""
        return (
            "export function attachTooltip(container, tipEl) {\n"
            "  container.addEventListener('mousemove', e => {\n"
            "    const label = e.target?.dataset?.tip;\n"
            "    if (!label) { tipEl.classList.add('hidden'); return; }\n"
            "    tipEl.textContent = label; tipEl.classList.remove('hidden');\n"
            "    tipEl.style.left = (e.clientX + 12) + 'px'; tipEl.style.top = (e.clientY - 28) + 'px';\n"
            "  });\n"
            "  container.addEventListener('mouseleave', () => tipEl.classList.add('hidden'));\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_print_report_css() -> str:
        """Generate @media print stylesheet for exporting clean PDF dashboard reports."""
        return (
            "@media print {\n"
            "  aside, nav, .no-print { display: none !important; }\n"
            "  body { background: #fff !important; color: #000 !important; }\n"
            "  .card { break-inside: avoid; box-shadow: none !important; border: 1px solid #cbd5e1 !important; }\n"
            "}"
        )

    @mcp.tool()
    def wd5_ch_anomaly_zscore_py(threshold: float = 2.5) -> str:
        """Generate Z-score anomaly detector for flagging KPI spikes/drops."""
        return (
            "import statistics\n\n"
            f"def detect_anomalies(vals: list[float], threshold: float = {threshold}) -> list[int]:\n"
            "    if len(vals) < 3: return []\n"
            "    m, sd = statistics.mean(vals), statistics.stdev(vals)\n"
            "    if sd == 0: return []\n"
            "    return [i for i, v in enumerate(vals) if abs((v - m) / sd) >= threshold]\n"
        )

    @mcp.tool()
    def wd5_ch_dashboard_widget_registry_js() -> str:
        """Generate pluggable dashboard widget registry pattern in JS."""
        return (
            "export const WidgetRegistry = {\n"
            "  _map: new Map(),\n"
            "  register(name, renderFn) { this._map.set(name, renderFn); },\n"
            "  mount(name, el, data) { const fn = this._map.get(name); if (fn) fn(el, data); }\n"
            "};"
        )
