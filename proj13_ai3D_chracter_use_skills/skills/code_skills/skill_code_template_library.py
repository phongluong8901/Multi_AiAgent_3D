"""Curated DuckUI/Fullstack template library + live GitHub open-source template search."""

import json
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List

TOOL_SCHEMA = {
    "name": "skill_code_template_library",
    "description": "Kho mẫu code chuẩn đẹp giúp giảm output token và tăng tốc dựng app: tra cứu/lấy mẫu DuckUI (Dashboard, Weather, Kanban, Tracker), FastAPI, React Vite TS, Python CLI, hoặc tìm repo mẫu mã nguồn mở trên GitHub.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "list_templates",
                    "search_templates",
                    "get_template",
                    "scaffold_to_dir",
                    "search_online_templates",
                ],
            },
            "category": {"type": "string", "description": "Lọc nhóm mẫu: duckui | backend | frontend | cli"},
            "query": {"type": "string", "description": "Từ khóa tìm kiếm mẫu cục bộ hoặc trên GitHub"},
            "template_id": {"type": "string", "description": "ID mẫu cần lấy mã nguồn"},
            "app_name": {"type": "string", "description": "Tên ứng dụng thay vào mẫu (mặc định MyApp)"},
            "accent": {"type": "string", "description": "Mã màu hex nhấn cho DuckUI (mặc định #38bdf8)"},
            "target_dir": {"type": "string", "description": "Thư mục đích khi xuất dự án ra đĩa"},
            "language": {"type": "string", "description": "Ngôn ngữ lọc khi tìm GitHub (vd TypeScript, Python)"},
            "max_results": {"type": "integer", "description": "Số repo trả về từ GitHub (mặc định 5)"},
            "dry_run": {"type": "boolean", "description": "Xem trước file sẽ tạo (mặc định True)"},
        },
        "required": ["action"],
    },
}

_DUCKUI_DASHBOARD_HTML = """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>__APP_NAME__</title>
  <style>.chart-box{min-height:180px}</style>
</head>
<body class="dui-app">
  <header class="dui-header">
    <div>
      <h1 class="dui-title">__APP_NAME__</h1>
      <p class="dui-subtitle">Tổng quan chỉ số thời gian thực, lọc danh mục và xuất CSV</p>
    </div>
    <div class="dui-row">
      <button id="btn-export" class="dui-btn" type="button">Xuất CSV</button>
      <button id="btn-add" class="dui-btn dui-btn-primary" type="button">Thêm Mục</button>
    </div>
  </header>
  <section class="dui-hero">
    <div id="kpi-row" class="dui-grid-4"></div>
  </section>
  <div class="dui-grid-2" style="margin-top:14px">
    <div class="dui-card"><h3 style="margin:0 0 8px">Xu hướng theo ngày</h3><div id="line-box" class="chart-box"></div></div>
    <div class="dui-card"><h3 style="margin:0 0 8px">Phân bổ theo nhóm</h3><div id="bar-box" class="chart-box"></div></div>
  </div>
  <section class="dui-card" style="margin-top:14px">
    <div class="dui-row" style="margin-bottom:10px">
      <input id="q" class="dui-input" style="max-width:260px" placeholder="Tìm nhanh..." />
      <select id="cat" class="dui-select" style="max-width:170px">
        <option value="all">Tất cả nhóm</option>
        <option value="Vận hành">Vận hành</option>
        <option value="Kinh doanh">Kinh doanh</option>
      </select>
    </div>
    <table class="dui-table"><thead><tr><th>Tên</th><th>Nhóm</th><th>Giá trị</th><th>Trạng thái</th><th></th></tr></thead><tbody id="tbody"></tbody></table>
  </section>
  <script>
    const DEFAULT_STATE = {
      items: [
        { id: '1', name: 'Đơn hàng doanh nghiệp', category: 'Kinh doanh', value: 42, status: 'Hoàn tất' },
        { id: '2', name: 'Tối ưu API Gateway', category: 'Vận hành', value: 28, status: 'Đang chạy' },
        { id: '3', name: 'Chiến dịch Q4', category: 'Kinh doanh', value: 65, status: 'Hoàn tất' },
        { id: '4', name: 'Sao lưu cụm DB', category: 'Vận hành', value: 19, status: 'Cảnh báo' }
      ],
      series: [
        { label: 'T2', value: 24 }, { label: 'T3', value: 38 }, { label: 'T4', value: 31 },
        { label: 'T5', value: 52 }, { label: 'T6', value: 49 }, { label: 'T7', value: 64 }
      ]
    };
    let state = null;
    function ui() { return window.DuckUI; }
    function esc(s) { return ui() ? ui().escape(s) : String(s); }
    function render() {
      const q = (document.getElementById('q').value || '').toLowerCase();
      const cat = document.getElementById('cat').value;
      const rows = state.items.filter(x => (!q || x.name.toLowerCase().includes(q)) && (cat === 'all' || x.category === cat));
      const total = rows.reduce((a, b) => a + Number(b.value || 0), 0);
      document.getElementById('kpi-row').innerHTML = [
        ['Tổng bản ghi', rows.length],
        ['Tổng giá trị', total],
        ['Trung bình', rows.length ? Math.round(total / rows.length) : 0],
        ['Hoàn tất', rows.filter(x => x.status === 'Hoàn tất').length]
      ].map(([l, v]) => '<div class="dui-stat"><span class="dui-stat-label">' + l + '</span><span class="dui-stat-value">' + v + '</span></div>').join('');
      if (ui()) {
        document.getElementById('line-box').innerHTML = ui().lineChart(state.series, { unit: '' });
        document.getElementById('bar-box').innerHTML = ui().barChart(rows.map(r => ({ label: r.name.slice(0, 10), value: r.value })));
      }
      document.getElementById('tbody').innerHTML = rows.map(r =>
        '<tr><td>' + esc(r.name) + '</td><td><span class="dui-badge">' + esc(r.category) + '</span></td>' +
        '<td class="dui-num">' + esc(r.value) + '</td><td>' + esc(r.status) + '</td>' +
        '<td><button class="dui-btn dui-btn-sm dui-btn-danger" data-del="' + esc(r.id) + '">Xóa</button></td></tr>'
      ).join('');
    }
    async function init() {
      state = window.DuckAppDB ? await window.DuckAppDB.load(DEFAULT_STATE) : DEFAULT_STATE;
      document.getElementById('q').addEventListener('input', render);
      document.getElementById('cat').addEventListener('change', render);
      document.getElementById('btn-export').addEventListener('click', () => {
        if (ui()) ui().download('dashboard.csv', ui().toCSV(state.items), 'text/csv;charset=utf-8');
      });
      document.getElementById('btn-add').addEventListener('click', async () => {
        const name = ui() ? await ui().promptBox('Tên mục mới:', { title: 'Thêm bản ghi' }) : '';
        if (!name || !name.trim()) return;
        state.items.unshift({ id: String(Date.now()), name: name.trim(), category: 'Kinh doanh', value: 30, status: 'Đang chạy' });
        if (window.DuckAppDB) await window.DuckAppDB.save(state);
        render();
      });
      document.getElementById('tbody').addEventListener('click', async (ev) => {
        const btn = ev.target.closest('[data-del]');
        if (!btn) return;
        state.items = state.items.filter(x => x.id !== btn.getAttribute('data-del'));
        if (window.DuckAppDB) await window.DuckAppDB.save(state);
        render();
      });
      render();
    }
    init();
  </script>
</body>
</html>"""

_DUCKUI_WEATHER_HTML = """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>__APP_NAME__</title>
</head>
<body class="dui-app">
  <header class="dui-header">
    <div>
      <h1 class="dui-title">__APP_NAME__</h1>
      <p class="dui-subtitle">Theo dõi nhiệt độ theo giờ và dự báo 7 ngày trực quan</p>
    </div>
    <div id="city-pills" class="dui-row"></div>
  </header>
  <section id="hero" class="dui-hero"></section>
  <section class="dui-card" style="margin-top:14px">
    <h3 style="margin:0 0 8px">Biểu đồ nhiệt độ theo giờ</h3>
    <div id="hourly-chart"></div>
  </section>
  <section class="dui-card" style="margin-top:14px">
    <h3 style="margin:0 0 8px">Dự báo 7 ngày (bấm để xem chi tiết giờ)</h3>
    <div id="day-strip" class="dui-strip"></div>
  </section>
  <script>
    const DEFAULT_STATE = {
      cityIdx: 0,
      dayIdx: 0,
      cities: [
        {
          name: 'Hà Nội', cond: 'Nắng nhẹ', icon: 'sun', humidity: '68%', wind: '14 km/h', rain: '10%', uv: '6',
          days: [
            { day: 'Hôm nay', min: 23, max: 31, icon: 'sun', hourly: [24, 25, 28, 31, 30, 27, 25] },
            { day: 'Thứ Ba', min: 22, max: 29, icon: 'cloud', hourly: [23, 24, 27, 29, 28, 25, 23] },
            { day: 'Thứ Tư', min: 21, max: 26, icon: 'rain', hourly: [22, 23, 24, 26, 25, 23, 21] },
            { day: 'Thứ Năm', min: 22, max: 28, icon: 'cloud', hourly: [22, 24, 26, 28, 27, 25, 23] },
            { day: 'Thứ Sáu', min: 24, max: 32, icon: 'sun', hourly: [24, 26, 29, 32, 31, 28, 26] },
            { day: 'Thứ Bảy', min: 24, max: 33, icon: 'sun', hourly: [25, 27, 30, 33, 31, 28, 26] },
            { day: 'Chủ Nhật', min: 23, max: 30, icon: 'cloud', hourly: [23, 25, 28, 30, 29, 26, 24] }
          ]
        },
        {
          name: 'TP.HCM', cond: 'Mưa rào nhẹ chiều tối', icon: 'rain', humidity: '76%', wind: '18 km/h', rain: '55%', uv: '7',
          days: [
            { day: 'Hôm nay', min: 26, max: 33, icon: 'rain', hourly: [27, 29, 32, 33, 30, 28, 26] },
            { day: 'Thứ Ba', min: 26, max: 34, icon: 'sun', hourly: [27, 29, 32, 34, 32, 29, 27] },
            { day: 'Thứ Tư', min: 25, max: 32, icon: 'cloud', hourly: [26, 28, 30, 32, 30, 27, 26] },
            { day: 'Thứ Năm', min: 25, max: 31, icon: 'rain', hourly: [26, 27, 29, 31, 29, 27, 25] },
            { day: 'Thứ Sáu', min: 26, max: 33, icon: 'sun', hourly: [27, 29, 31, 33, 31, 28, 27] },
            { day: 'Thứ Bảy', min: 26, max: 34, icon: 'sun', hourly: [27, 29, 32, 34, 32, 29, 27] },
            { day: 'Chủ Nhật', min: 25, max: 32, icon: 'cloud', hourly: [26, 28, 31, 32, 30, 28, 26] }
          ]
        }
      ]
    };
    const HOURS = ['06h', '09h', '12h', '15h', '18h', '21h', '00h'];
    let state = null;
    function render() {
      const ui = window.DuckUI;
      const city = state.cities[state.cityIdx] || state.cities[0];
      const day = city.days[state.dayIdx] || city.days[0];
      document.getElementById('city-pills').innerHTML = state.cities.map((c, idx) =>
        '<button class="dui-pill ' + (idx === state.cityIdx ? 'is-active' : '') + '" data-city="' + idx + '">' + (ui ? ui.escape(c.name) : c.name) + '</button>'
      ).join('');
      document.getElementById('hero').innerHTML =
        '<div class="dui-row" style="justify-content:space-between">' +
          '<div class="dui-row"><span style="color:var(--dui-accent)">' + (ui ? ui.icon(day.icon, 42) : '') + '</span>' +
            '<div><div class="dui-hero-metric">' + day.max + '°C</div><div class="dui-subtitle">' + (ui ? ui.escape(city.name + ' - ' + day.day + ' (' + city.cond + ')') : '') + '</div></div></div>' +
          '<div class="dui-grid-4" style="min-width:340px">' +
            '<div class="dui-stat"><span class="dui-stat-label">Thấp nhất</span><span class="dui-stat-value">' + day.min + '°C</span></div>' +
            '<div class="dui-stat"><span class="dui-stat-label">Độ ẩm</span><span class="dui-stat-value">' + city.humidity + '</span></div>' +
            '<div class="dui-stat"><span class="dui-stat-label">Gió</span><span class="dui-stat-value">' + city.wind + '</span></div>' +
            '<div class="dui-stat"><span class="dui-stat-label">Khả năng mưa</span><span class="dui-stat-value">' + city.rain + '</span></div>' +
          '</div></div>';
      if (ui) {
        document.getElementById('hourly-chart').innerHTML = ui.lineChart(HOURS.map((h, i) => ({ label: h, value: day.hourly[i] || day.max })), { unit: '°C' });
      }
      document.getElementById('day-strip').innerHTML = city.days.map((d, idx) =>
        '<div class="dui-day-card ' + (idx === state.dayIdx ? 'is-active' : '') + '" data-day="' + idx + '">' +
          '<div class="dui-muted" style="font-size:12px">' + d.day + '</div>' +
          '<div style="margin:6px 0;color:var(--dui-accent)">' + (ui ? ui.icon(d.icon, 22) : '') + '</div>' +
          '<div class="dui-num"><strong>' + d.max + '°</strong> / <span class="dui-muted">' + d.min + '°</span></div>' +
        '</div>'
      ).join('');
    }
    async function init() {
      state = window.DuckAppDB ? await window.DuckAppDB.load(DEFAULT_STATE) : DEFAULT_STATE;
      document.getElementById('city-pills').addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-city]');
        if (!b) return;
        state.cityIdx = Number(b.getAttribute('data-city')); state.dayIdx = 0;
        if (window.DuckAppDB) await window.DuckAppDB.save(state);
        render();
      });
      document.getElementById('day-strip').addEventListener('click', async (ev) => {
        const c = ev.target.closest('[data-day]');
        if (!c) return;
        state.dayIdx = Number(c.getAttribute('data-day'));
        if (window.DuckAppDB) await window.DuckAppDB.save(state);
        render();
      });
      render();
    }
    init();
  </script>
</body>
</html>"""

_DUCKUI_KANBAN_HTML = """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>__APP_NAME__</title>
  <style>.kcol{min-height:320px}</style>
</head>
<body class="dui-app">
  <header class="dui-header">
    <div><h1 class="dui-title">__APP_NAME__</h1><p class="dui-subtitle">Quản lý công việc kéo thả lưu bền vững</p></div>
    <div class="dui-row">
      <input id="q" class="dui-input" style="width:200px" placeholder="Tìm thẻ..." />
      <button id="btn-add" class="dui-btn dui-btn-primary" type="button">Thêm Thẻ</button>
    </div>
  </header>
  <div id="board" class="dui-grid-3"></div>
  <script>
    const COLS = [['todo', 'Cần làm'], ['doing', 'Đang làm'], ['done', 'Hoàn tất']];
    const DEFAULT_STATE = {
      tasks: [
        { id: '1', title: 'Thiết kế API DuckAppDB', prio: 'Cao', col: 'done' },
        { id: '2', title: 'Hoàn thiện bảng Kanban kéo thả', prio: 'Cao', col: 'doing' },
        { id: '3', title: 'Kiểm tra responsive trên mobile', prio: 'Trung bình', col: 'todo' },
        { id: '4', title: 'Xuất báo cáo tuần CSV', prio: 'Thấp', col: 'todo' }
      ]
    };
    let state = null; let dragId = null;
    function esc(s) { return window.DuckUI ? window.DuckUI.escape(s) : String(s); }
    function render() {
      const q = (document.getElementById('q').value || '').toLowerCase();
      document.getElementById('board').innerHTML = COLS.map(([id, label]) => {
        const list = state.tasks.filter(t => t.col === id && (!q || t.title.toLowerCase().includes(q)));
        return '<div class="dui-card dui-dropzone kcol" data-col="' + id + '">' +
          '<div class="dui-row" style="justify-content:space-between;margin-bottom:10px"><strong>' + label + '</strong><span class="dui-badge">' + list.length + '</span></div>' +
          '<div class="dui-stack">' + list.map(t =>
            '<div class="dui-panel" draggable="true" data-id="' + esc(t.id) + '">' +
              '<div style="font-weight:600;margin-bottom:6px">' + esc(t.title) + '</div>' +
              '<div class="dui-row" style="justify-content:space-between"><span class="dui-badge dui-badge-accent">' + esc(t.prio) + '</span>' +
              '<button class="dui-btn dui-btn-sm dui-btn-danger" data-del="' + esc(t.id) + '">Xóa</button></div>' +
            '</div>'
          ).join('') + '</div></div>';
      }).join('');
    }
    async function init() {
      state = window.DuckAppDB ? await window.DuckAppDB.load(DEFAULT_STATE) : DEFAULT_STATE;
      const b = document.getElementById('board');
      document.getElementById('q').addEventListener('input', render);
      document.getElementById('btn-add').addEventListener('click', async () => {
        const title = window.DuckUI ? await window.DuckUI.promptBox('Tiêu đề công việc:', { title: 'Thêm thẻ Kanban' }) : '';
        if (!title || !title.trim()) return;
        state.tasks.unshift({ id: String(Date.now()), title: title.trim(), prio: 'Trung bình', col: 'todo' });
        if (window.DuckAppDB) await window.DuckAppDB.save(state);
        render();
      });
      b.addEventListener('dragstart', (ev) => { const c = ev.target.closest('[data-id]'); if (c) dragId = c.getAttribute('data-id'); });
      b.addEventListener('dragover', (ev) => { const z = ev.target.closest('[data-col]'); if (z) { ev.preventDefault(); z.classList.add('dui-drag-over'); } });
      b.addEventListener('dragleave', (ev) => { const z = ev.target.closest('[data-col]'); if (z) z.classList.remove('dui-drag-over'); });
      b.addEventListener('drop', async (ev) => {
        const z = ev.target.closest('[data-col]'); if (!z || !dragId) return;
        z.classList.remove('dui-drag-over');
        const t = state.tasks.find(x => x.id === dragId); dragId = null;
        if (t) { t.col = z.getAttribute('data-col'); if (window.DuckAppDB) await window.DuckAppDB.save(state); render(); }
      });
      b.addEventListener('click', async (ev) => {
        const d = ev.target.closest('[data-del]'); if (!d) return;
        state.tasks = state.tasks.filter(x => x.id !== d.getAttribute('data-del'));
        if (window.DuckAppDB) await window.DuckAppDB.save(state); render();
      });
      render();
    }
    init();
  </script>
</body>
</html>"""

_DUCKUI_TRACKER_HTML = _DUCKUI_DASHBOARD_HTML

_FASTAPI_SERVICE_PY = """\"\"\"Minimal typed FastAPI service with SQLite persistence and CORS.\"\"\"

import sqlite3
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="__APP_NAME__")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
DB_PATH = Path("app_data.db")


class ItemIn(BaseModel):
    title: str
    status: str = "active"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        "CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, status TEXT NOT NULL)"
    )
    return conn


@app.get("/health")
def health():
    return {"ok": True, "service": "__APP_NAME__"}


@app.get("/items")
def list_items():
    with get_conn() as conn:
        rows = conn.execute("SELECT id, title, status FROM items ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]


@app.post("/items")
def create_item(body: ItemIn):
    if not body.title.strip():
        raise HTTPException(status_code=400, detail="Title required")
    with get_conn() as conn:
        cur = conn.execute("INSERT INTO items (title, status) VALUES (?, ?)", (body.title.strip(), body.status))
        conn.commit()
        return {"id": cur.lastrowid, "title": body.title.strip(), "status": body.status}
"""

_REACT_APP_TSX = """import { useState } from 'react';
import './tokens.css';

export function App() {
  const [items, setItems] = useState([
    { id: 1, title: 'Initialize architecture', done: true },
    { id: 2, title: 'Connect typed API endpoint', done: false },
  ]);
  const [text, setText] = useState('');

  const addItem = () => {
    if (!text.trim()) return;
    setItems([{ id: Date.now(), title: text.trim(), done: false }, ...items]);
    setText('');
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>__APP_NAME__</h1>
        <div className="row">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="New task..." />
          <button onClick={addItem}>Add</button>
        </div>
      </header>
      <section className="card-list">
        {items.map((item) => (
          <div key={item.id} className="card">
            <span>{item.title}</span>
            <span>{item.done ? 'Done' : 'Open'}</span>
          </div>
        ))}
      </section>
    </main>
  );
}

export default App;
"""

_REACT_TOKENS_CSS = """:root {
  --bg: #0b0f19;
  --surface: #111827;
  --border: rgba(148, 163, 184, 0.18);
  --text: #f1f5f9;
  --accent: __ACCENT__;
}
body { margin: 0; background: var(--bg); color: var(--text); font-family: Inter, system-ui, sans-serif; }
.app-shell { max-width: 960px; margin: 0 auto; padding: 24px; }
.app-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
.row { display: flex; gap: 8px; }
.card-list { display: flex; flex-direction: column; gap: 10px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px 16px; display: flex; justify-content: space-between; }
"""

_PYTHON_CLI_PY = """\"\"\"__APP_NAME__ CLI entry point.\"\"\"

import argparse
import json
import logging

logging.basicConfig(level=logging.INFO, format="[%(levelname)s] %(message)s")


def run_task(target: str, verbose: bool = False) -> dict:
    if verbose:
        logging.info("Running task for target=%s", target)
    return {"ok": True, "app": "__APP_NAME__", "target": target}


def main() -> int:
    parser = argparse.ArgumentParser(description="__APP_NAME__ CLI")
    parser.add_argument("--target", default="default", help="Target name")
    parser.add_argument("--verbose", action="store_true", help="Verbose logs")
    args = parser.parse_args()
    print(json.dumps(run_task(args.target, args.verbose), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
"""

TEMPLATES: Dict[str, Dict[str, Any]] = {
    "duckui_dashboard": {
        "id": "duckui_dashboard",
        "category": "duckui",
        "stack": "html5+duckui",
        "tags": ["dashboard", "kpi", "chart", "analytics", "csv", "bieu do", "thong ke"],
        "description": "Dashboard KPI Hero + bieu do duong/cot DuckUI SVG + bang tim kiem + xuat CSV.",
        "files": {"index.html": _DUCKUI_DASHBOARD_HTML},
    },
    "duckui_weather": {
        "id": "duckui_weather",
        "category": "duckui",
        "stack": "html5+duckui",
        "tags": ["weather", "thoi tiet", "forecast", "nhiet do", "chart"],
        "description": "App thoi tiet Hero Card + chuyen thanh pho + bieu do nhiet do theo gio + dai 7 ngay.",
        "files": {"index.html": _DUCKUI_WEATHER_HTML},
    },
    "duckui_kanban": {
        "id": "duckui_kanban",
        "category": "duckui",
        "stack": "html5+duckui",
        "tags": ["kanban", "todo", "task", "drag", "keo tha", "cong viec"],
        "description": "Bang Kanban 3 cot keo tha HTML5 + tim kiem + luu ben vung DuckAppDB.",
        "files": {"index.html": _DUCKUI_KANBAN_HTML},
    },
    "duckui_crud_tracker": {
        "id": "duckui_crud_tracker",
        "category": "duckui",
        "stack": "html5+duckui",
        "tags": ["tracker", "crud", "chi tieu", "hoc tap", "so tay", "quan ly"],
        "description": "Ung dung CRUD theo doi KPI, loc danh muc, bieu do va xuat CSV.",
        "files": {"index.html": _DUCKUI_TRACKER_HTML},
    },
    "fastapi_service": {
        "id": "fastapi_service",
        "category": "backend",
        "stack": "python+fastapi+sqlite",
        "tags": ["fastapi", "api", "backend", "sqlite", "rest"],
        "description": "Backend FastAPI typed + SQLite + CORS + health + CRUD.",
        "files": {"main.py": _FASTAPI_SERVICE_PY},
    },
    "react_vite_ts": {
        "id": "react_vite_ts",
        "category": "frontend",
        "stack": "react+vite+typescript",
        "tags": ["react", "vite", "typescript", "tsx", "spa"],
        "description": "Khung React TypeScript + Dark Slate CSS design tokens.",
        "files": {"src/App.tsx": _REACT_APP_TSX, "src/tokens.css": _REACT_TOKENS_CSS},
    },
    "python_cli_app": {
        "id": "python_cli_app",
        "category": "cli",
        "stack": "python+argparse",
        "tags": ["python", "cli", "argparse", "script", "tool"],
        "description": "Cong cu Python CLI chuan argparse + logging + JSON output.",
        "files": {"cli.py": _PYTHON_CLI_PY},
    },
}


def _render_content(raw: str, app_name: str, accent: str) -> str:
    safe_name = (app_name or "MyApp").strip() or "MyApp"
    safe_accent = accent if (accent or "").startswith("#") else "#38bdf8"
    return raw.replace("__APP_NAME__", safe_name).replace("__ACCENT__", safe_accent)


def list_templates(category: str = "") -> Dict[str, Any]:
    cat = (category or "").strip().lower()
    items = []
    for t in TEMPLATES.values():
        if cat and t["category"] != cat:
            continue
        items.append(
            {
                "id": t["id"],
                "category": t["category"],
                "stack": t["stack"],
                "description": t["description"],
                "tags": t["tags"],
                "files": list(t["files"].keys()),
            }
        )
    return {"ok": True, "count": len(items), "templates": items}


def search_templates(query: str = "") -> Dict[str, Any]:
    tokens = [tok for tok in (query or "").lower().split() if len(tok) >= 2]
    ranked = []
    for t in TEMPLATES.values():
        hay = " ".join([t["id"], t["category"], t["stack"], t["description"], *t["tags"]]).lower()
        score = sum(3 if tok in t["tags"] else 1 for tok in tokens if tok in hay) if tokens else 1
        if score > 0:
            ranked.append((score, t))
    ranked.sort(key=lambda x: -x[0])
    return {
        "ok": True,
        "query": query,
        "matches": [
            {
                "id": t["id"],
                "score": s,
                "category": t["category"],
                "stack": t["stack"],
                "description": t["description"],
            }
            for s, t in ranked
        ],
    }


def get_template(template_id: str = "", app_name: str = "MyApp", accent: str = "#38bdf8") -> Dict[str, Any]:
    tpl = TEMPLATES.get((template_id or "").strip())
    if not tpl:
        return {"ok": False, "error": f"Không tìm thấy template_id: {template_id}"}
    rendered = {fname: _render_content(src, app_name, accent) for fname, src in tpl["files"].items()}
    return {
        "ok": True,
        "template_id": tpl["id"],
        "category": tpl["category"],
        "stack": tpl["stack"],
        "files": rendered,
    }


def scaffold_to_dir(
    template_id: str = "",
    target_dir: str = "",
    app_name: str = "MyApp",
    accent: str = "#38bdf8",
    dry_run: bool = True,
) -> Dict[str, Any]:
    res = get_template(template_id, app_name, accent)
    if not res.get("ok"):
        return res
    if not target_dir:
        return {"ok": False, "error": "Thiếu target_dir"}

    base = Path(target_dir).resolve()
    planned: List[str] = []
    for rel, content in res["files"].items():
        dst = (base / rel).resolve()
        try:
            dst.relative_to(base)
        except ValueError:
            return {"ok": False, "error": f"Đường dẫn không hợp lệ: {rel}"}
        planned.append(str(dst))
        if not dry_run:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(content, encoding="utf-8")

    return {"ok": True, "dry_run": dry_run, "target_dir": str(base), "written_files": planned}


def search_online_templates(query: str = "", language: str = "", max_results: int = 5) -> Dict[str, Any]:
    q = (query or "").strip()
    if not q:
        return {"ok": False, "error": "Thiếu từ khóa query"}
    full_q = f"{q} language:{language.strip()}" if (language or "").strip() else q
    limit = max(1, min(10, int(max_results or 5)))
    url = (
        "https://api.github.com/search/repositories?q="
        + urllib.parse.quote(full_q)
        + f"&sort=stars&order=desc&per_page={limit}"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "DuckAICodeSkills/1.0",
            "Accept": "application/vnd.github+json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
        repos = []
        for item in (payload.get("items") or [])[:limit]:
            repos.append(
                {
                    "name": item.get("full_name", ""),
                    "stars": item.get("stargazers_count", 0),
                    "language": item.get("language") or "",
                    "description": (item.get("description") or "")[:140],
                    "url": item.get("html_url", ""),
                }
            )
        return {"ok": True, "query": full_q, "count": len(repos), "repos": repos}
    except Exception as e:
        return {"ok": False, "error": f"Không truy vấn được GitHub lúc này: {e}", "repos": []}


def execute(action: str = "list_templates", **kwargs) -> Dict[str, Any]:
    if action == "list_templates":
        return list_templates(category=kwargs.get("category", ""))
    if action == "search_templates":
        return search_templates(query=kwargs.get("query", ""))
    if action == "get_template":
        return get_template(
            template_id=kwargs.get("template_id", ""),
            app_name=kwargs.get("app_name", "MyApp"),
            accent=kwargs.get("accent", "#38bdf8"),
        )
    if action == "scaffold_to_dir":
        return scaffold_to_dir(
            template_id=kwargs.get("template_id", ""),
            target_dir=kwargs.get("target_dir", ""),
            app_name=kwargs.get("app_name", "MyApp"),
            accent=kwargs.get("accent", "#38bdf8"),
            dry_run=bool(kwargs.get("dry_run", True)),
        )
    if action == "search_online_templates":
        return search_online_templates(
            query=kwargs.get("query", ""),
            language=kwargs.get("language", ""),
            max_results=int(kwargs.get("max_results", 5)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
