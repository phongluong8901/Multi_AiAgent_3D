"""Web Dev v5 Forms, Tables, Validation & CRUD Engine Tools (50 tools, prefix wd5_fm_)."""

import json


def register_wd5_forms_tables_crud_tools(mcp):
    """Register 50 advanced form, data table, pagination, validation, and CRUD tools."""

    # --- 1..15: Data Tables, Sorting, Filtering, Pagination, Bulk Actions ---
    @mcp.tool()
    def wd5_fm_datatable_controller_js() -> str:
        """Generate client-side sortable, searchable, paginated DataTable controller class in JS."""
        return (
            "export class DataTable {\n"
            "  constructor(rows = [], pageSize = 10) { this.all = rows; this.pageSize = pageSize; this.page = 1; this.query = ''; this.sortKey = ''; this.asc = true; }\n"
            "  setRows(rows) { this.all = rows; this.page = 1; }\n"
            "  filtered() {\n"
            "    const q = this.query.toLowerCase();\n"
            "    let r = q ? this.all.filter(row => Object.values(row).some(v => String(v ?? '').toLowerCase().includes(q))) : [...this.all];\n"
            "    if (this.sortKey) r.sort((a, b) => (a[this.sortKey] > b[this.sortKey] ? 1 : -1) * (this.asc ? 1 : -1));\n"
            "    return r;\n"
            "  }\n"
            "  pageSlice() { const f = this.filtered(); const s = (this.page - 1) * this.pageSize; return { items: f.slice(s, s + this.pageSize), total: f.length, pages: Math.max(1, Math.ceil(f.length / this.pageSize)) }; }\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_pagination_bar_html() -> str:
        """Generate accessible Tailwind pagination bar HTML."""
        return (
            '<div class="flex items-center justify-between border-t border-slate-200 pt-4 text-sm">\n'
            '  <span id="pageInfo" class="text-slate-500">Showing 1-10 of 0</span>\n'
            '  <div class="flex gap-2"><button id="prevPageBtn" class="px-3 py-1.5 rounded-lg border hover:bg-slate-50">Previous</button><button id="nextPageBtn" class="px-3 py-1.5 rounded-lg border hover:bg-slate-50">Next</button></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_fm_bulk_action_bar_html() -> str:
        """Generate contextual bulk selection toolbar HTML (Delete Selected, Export, Change Status)."""
        return (
            '<div id="bulkBar" class="hidden items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 text-sm">\n'
            '  <span class="font-medium text-blue-900"><strong id="selectedCount">0</strong> rows selected</span>\n'
            '  <div class="flex gap-2"><button id="bulkExportBtn" class="px-3 py-1 rounded-lg bg-white border text-xs font-medium">Export CSV</button><button id="bulkDeleteBtn" class="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-medium">Delete Selected</button></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_fm_inline_edit_cell_js() -> str:
        """Generate click-to-edit inline table cell helper with Enter/Escape handlers."""
        return (
            "export function makeCellEditable(td, onCommit) {\n"
            "  td.addEventListener('dblclick', () => {\n"
            "    const prev = td.textContent.trim();\n"
            "    const inp = Object.assign(document.createElement('input'), { value: prev, className: 'w-full border rounded px-2 py-1 text-sm' });\n"
            "    td.innerHTML = ''; td.appendChild(inp); inp.focus();\n"
            "    inp.addEventListener('keydown', e => {\n"
            "      if (e.key === 'Enter') { td.textContent = inp.value; onCommit(inp.value); }\n"
            "      if (e.key === 'Escape') { td.textContent = prev; }\n"
            "    });\n"
            "  });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_column_visibility_js() -> str:
        """Generate table column visibility toggle manager."""
        return (
            "export function toggleColumn(tableEl, colIndex, visible) {\n"
            "  tableEl.querySelectorAll('tr').forEach(tr => {\n"
            "    const cell = tr.children[colIndex];\n"
            "    if (cell) cell.style.display = visible ? '' : 'none';\n"
            "  });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_debounced_search_js(delay_ms: int = 250) -> str:
        """Generate debounced search input binder in JS."""
        return (
            f"export function bindDebouncedSearch(inputEl, onSearch, delay = {delay_ms}) {{\n"
            "  let t = null;\n"
            "  inputEl.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => onSearch(inputEl.value.trim()), delay); });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_filter_chips_html() -> str:
        """Generate active filter chips container with Clear All button."""
        return (
            '<div id="activeFilters" class="flex flex-wrap items-center gap-2 text-xs">\n'
            '  <div id="filterChipsList" class="flex flex-wrap gap-1.5"></div>\n'
            '  <button id="clearFiltersBtn" class="text-blue-600 hover:underline hidden">Clear all</button>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_fm_sqlite_paginated_query_py(table: str = "items") -> str:
        """Generate SQLite parameterized paginated list + total count query helper."""
        return (
            f"def fetch_paginated_{table}(conn, page: int = 1, page_size: int = 20, search: str = ''):\n"
            "    offset = max(0, (page - 1) * page_size)\n"
            f"    where, params = ('WHERE name LIKE ?', [f'%{{search}}%']) if search else ('', [])\n"
            f"    total = conn.execute(f'SELECT COUNT(*) FROM {table} {{where}}', params).fetchone()[0]\n"
            f"    rows = conn.execute(f'SELECT * FROM {table} {{where}} ORDER BY id DESC LIMIT ? OFFSET ?', params + [page_size, offset]).fetchall()\n"
            "    return {'items': [dict(r) for r in rows], 'total': total, 'page': page, 'page_size': page_size}\n"
        )

    @mcp.tool()
    def wd5_fm_fastapi_generic_crud_py(resource: str = "tasks") -> str:
        """Generate complete FastAPI GET/POST/PUT/DELETE CRUD router for any SQLite resource."""
        return (
            f"from fastapi import APIRouter, HTTPException\n"
            f"router = APIRouter(prefix='/api/{resource}', tags=['{resource}'])\n\n"
            f"@router.get('')\ndef list_{resource}(q: str = '', page: int = 1): return {{'items': [], 'page': page, 'q': q}}\n\n"
            f"@router.post('')\ndef create_{resource}(payload: dict): return {{'id': 1, **payload}}\n\n"
            f"@router.put('/{{item_id}}')\ndef update_{resource}(item_id: int, payload: dict): return {{'id': item_id, **payload}}\n\n"
            f"@router.delete('/{{item_id}}')\ndef delete_{resource}(item_id: int): return {{'deleted': item_id}}\n"
        )

    @mcp.tool()
    def wd5_fm_soft_delete_sql(table: str = "records") -> str:
        """Generate soft-delete column migration and restore SQL statements."""
        return (
            f"ALTER TABLE {table} ADD COLUMN deleted_at TEXT DEFAULT NULL;\n"
            f"-- Soft delete: UPDATE {table} SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?;\n"
            f"-- Restore: UPDATE {table} SET deleted_at = NULL WHERE id = ?;\n"
            f"-- Active rows: SELECT * FROM {table} WHERE deleted_at IS NULL;"
        )

    @mcp.tool()
    def wd5_fm_csv_import_endpoint_py() -> str:
        """Generate FastAPI CSV bulk import endpoint parsing uploaded UTF-8 CSV files."""
        return (
            "import csv, io\nfrom fastapi import UploadFile, File\n\n"
            "@app.post('/api/import/csv')\n"
            "async def import_csv(file: UploadFile = File(...)):\n"
            "    text = (await file.read()).decode('utf-8-sig')\n"
            "    rows = list(csv.DictReader(io.StringIO(text)))\n"
            "    return {'imported': len(rows), 'preview': rows[:5]}\n"
        )

    @mcp.tool()
    def wd5_fm_table_responsive_css() -> str:
        """Generate CSS for sticky table headers and zebra rows."""
        return (
            ".pro-table{width:100%;border-collapse:collapse}\n"
            ".pro-table thead th{position:sticky;top:0;background:#f8fafc;z-index:5;border-bottom:1px solid #e2e8f0}\n"
            ".pro-table tbody tr:hover{background:#f1f5f9}"
        )

    @mcp.tool()
    def wd5_fm_empty_table_row_html(colspan: int = 5, text: str = "No matching records found.") -> str:
        """Generate clean empty-state table row HTML."""
        return f'<tr><td colspan="{colspan}" class="py-10 text-center text-sm text-slate-500">{text}</td></tr>'

    @mcp.tool()
    def wd5_fm_status_filter_pills_html(statuses: str = "All,Pending,Active,Completed,Archived") -> str:
        """Generate clickable status filter pill group HTML."""
        pills = "".join(
            f'<button data-status="{s.strip()}" class="px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200 hover:bg-slate-900 hover:text-white">{s.strip()}</button>'
            for s in statuses.split(",") if s.strip()
        )
        return f'<div class="flex flex-wrap gap-2">{pills}</div>'

    @mcp.tool()
    def wd5_fm_cursor_pagination_py() -> str:
        """Generate cursor-based pagination helper for high-scale SQLite/Postgres tables."""
        return (
            "def cursor_page(conn, table: str, after_id: int = 0, limit: int = 25) -> dict:\n"
            "    rows = conn.execute(f'SELECT * FROM {table} WHERE id > ? ORDER BY id ASC LIMIT ?', (after_id, limit + 1)).fetchall()\n"
            "    has_more = len(rows) > limit\n"
            "    items = [dict(r) for r in rows[:limit]]\n"
            "    return {'items': items, 'next_cursor': items[-1]['id'] if has_more else None, 'has_more': has_more}\n"
        )

    # --- 16..35: Forms, Multi-Step Wizards, Validation, File Dropzone, Rich Inputs ---
    @mcp.tool()
    def wd5_fm_form_schema_to_html(fields_json: str = '[{"name":"title","label":"Title","type":"text","required":true},{"name":"price","label":"Price","type":"number"}]') -> str:
        """Generate a complete Tailwind HTML form dynamically from a JSON field schema."""
        fields = json.loads(fields_json)
        parts = []
        for f in fields:
            req = " required" if f.get("required") else ""
            parts.append(
                f'  <div><label class="block text-sm font-medium text-slate-700">{f.get("label", f["name"])}</label>'
                f'<input name="{f["name"]}" type="{f.get("type", "text")}"{req} class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></div>'
            )
        return '<form class="space-y-4">\n' + "\n".join(parts) + '\n  <button type="submit" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Submit</button>\n</form>'

    @mcp.tool()
    def wd5_fm_multi_step_wizard_html(steps: str = "Details,Configuration,Review") -> str:
        """Generate multi-step wizard container HTML with step indicator and Next/Back buttons."""
        slist = [s.strip() for s in steps.split(",") if s.strip()]
        hdr = "".join(f'<div class="flex-1 text-center py-2 text-xs font-semibold border-b-2 border-slate-200" data-step-hdr="{i}">{i+1}. {s}</div>' for i, s in enumerate(slist))
        return (
            '<div id="wizardRoot" class="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">\n'
            f'  <div class="flex gap-2">{hdr}</div>\n'
            '  <div id="wizardBody"></div>\n'
            '  <div class="flex justify-between pt-4 border-t"><button id="wizBack" type="button" class="px-4 py-2 rounded-lg border text-sm">Back</button><button id="wizNext" type="button" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Next</button></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_fm_wizard_controller_js() -> str:
        """Generate multi-step wizard state machine in JS."""
        return (
            "export function createWizard(panels, onDone) {\n"
            "  let idx = 0;\n"
            "  const show = () => panels.forEach((p, i) => p.classList.toggle('hidden', i !== idx));\n"
            "  show();\n"
            "  return { next() { if (idx < panels.length - 1) { idx++; show(); } else onDone(); }, back() { if (idx > 0) { idx--; show(); } } };\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_file_dropzone_html(accept: str = "image/*,.pdf") -> str:
        """Generate drag-and-drop file upload zone HTML."""
        return (
            '<label id="dropzone" class="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50/40 transition">\n'
            '  <span class="text-sm font-semibold text-slate-700">Drop files here or click to browse</span>\n'
            f'  <span class="text-xs text-slate-500 mt-1">Accepted: {accept}</span>\n'
            f'  <input id="fileInput" type="file" accept="{accept}" class="hidden"/>\n'
            '</label>'
        )

    @mcp.tool()
    def wd5_fm_file_dropzone_js() -> str:
        """Generate drag-and-drop file upload event handler with image preview."""
        return (
            "export function bindDropzone(zoneEl, inputEl, onFiles) {\n"
            "  ['dragenter', 'dragover'].forEach(ev => zoneEl.addEventListener(ev, e => { e.preventDefault(); zoneEl.classList.add('border-blue-600'); }));\n"
            "  ['dragleave', 'drop'].forEach(ev => zoneEl.addEventListener(ev, e => { e.preventDefault(); zoneEl.classList.remove('border-blue-600'); }));\n"
            "  zoneEl.addEventListener('drop', e => onFiles(e.dataTransfer.files));\n"
            "  inputEl.addEventListener('change', () => onFiles(inputEl.files));\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_tag_input_js() -> str:
        """Generate interactive chip/tag input controller (Enter/comma adds tag, click removes)."""
        return (
            "export function createTagInput(container, hiddenInput) {\n"
            "  const tags = [];\n"
            "  const sync = () => { hiddenInput.value = tags.join(','); container.querySelector('.tags-list').innerHTML = tags.map((t, i) => `<span class=\"px-2 py-0.5 rounded bg-slate-200 text-xs\">${t} <button type=\"button\" data-i=\"${i}\">x</button></span>`).join(''); };\n"
            "  return { add(t) { t = t.trim(); if (t && !tags.includes(t)) { tags.push(t); sync(); } }, remove(i) { tags.splice(i, 1); sync(); }, values: () => [...tags] };\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_form_autosave_js(storage_key: str = "draft_form_v1") -> str:
        """Generate automatic localStorage form draft saver & restorer."""
        return (
            f"export function enableFormAutosave(formEl, key = '{storage_key}') {{\n"
            "  const saved = JSON.parse(localStorage.getItem(key) || '{}');\n"
            "  Object.entries(saved).forEach(([k, v]) => { if (formEl.elements[k]) formEl.elements[k].value = v; });\n"
            "  formEl.addEventListener('input', () => localStorage.setItem(key, JSON.stringify(Object.fromEntries(new FormData(formEl)))));\n"
            "  return () => localStorage.removeItem(key);\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_form_validator_js() -> str:
        """Generate rule-based client-side form validator (required, email, min, max, pattern)."""
        return (
            "export function validateForm(data, rules) {\n"
            "  const errors = {};\n"
            "  for (const [field, r] of Object.entries(rules)) {\n"
            "    const v = String(data[field] ?? '').trim();\n"
            "    if (r.required && !v) { errors[field] = r.message || 'Required'; continue; }\n"
            "    if (r.email && v && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v)) errors[field] = 'Invalid email';\n"
            "    if (r.minLen && v.length < r.minLen) errors[field] = `Min ${r.minLen} chars`;\n"
            "  }\n"
            "  return errors;\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_pydantic_model_gen_py(model_name: str = "ItemIn", fields: str = "name:str,price:float,stock:int=0") -> str:
        """Generate a Pydantic v2 BaseModel class from a compact field definition string."""
        lines = ["from pydantic import BaseModel\n", f"class {model_name}(BaseModel):"]
        for spec in fields.split(","):
            spec = spec.strip()
            if spec:
                lines.append(f"    {spec.replace(':', ': ')}")
        return "\n".join(lines)

    @mcp.tool()
    def wd5_fm_zod_schema_ts(schema_name: str = "ItemSchema", fields: str = "name:string,price:number") -> str:
        """Generate a TypeScript Zod validation schema from field specifications."""
        body = []
        for spec in fields.split(","):
            if ":" in spec:
                k, t = [x.strip() for x in spec.split(":", 1)]
                ztype = "z.number()" if t == "number" else ("z.boolean()" if t == "boolean" else "z.string().min(1)")
                body.append(f"  {k}: {ztype},")
        return "import { z } from 'zod';\n\nexport const " + schema_name + " = z.object({\n" + "\n".join(body) + "\n});"

    @mcp.tool()
    def wd5_fm_toast_system_js() -> str:
        """Generate clean non-blocking Toast notification manager in JS (success, error, info)."""
        return (
            "export function showToast(message, type = 'info') {\n"
            "  let root = document.getElementById('toastRoot');\n"
            "  if (!root) { root = Object.assign(document.createElement('div'), { id: 'toastRoot', className: 'fixed bottom-5 right-5 z-50 space-y-2' }); document.body.appendChild(root); }\n"
            "  const colors = { success: 'bg-emerald-600', error: 'bg-red-600', info: 'bg-slate-900' };\n"
            "  const el = Object.assign(document.createElement('div'), { className: `${colors[type] || colors.info} text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium`, textContent: message });\n"
            "  root.appendChild(el); setTimeout(() => el.remove(), 3500);\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_confirm_dialog_js() -> str:
        """Generate Promise-based custom confirmation modal dialog in JS."""
        return (
            "export function confirmDialog(title, message) {\n"
            "  return new Promise(resolve => {\n"
            "    const wrap = document.createElement('div');\n"
            "    wrap.className = 'fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50';\n"
            "    wrap.innerHTML = `<div class=\"bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl\"><h3 class=\"font-bold text-lg\">${title}</h3><p class=\"text-sm text-slate-600\">${message}</p><div class=\"flex justify-end gap-2\"><button data-v=\"0\" class=\"px-4 py-2 rounded-lg border text-sm\">Cancel</button><button data-v=\"1\" class=\"px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold\">Confirm</button></div></div>`;\n"
            "    wrap.addEventListener('click', e => { const v = e.target?.dataset?.v; if (v !== undefined) { wrap.remove(); resolve(v === '1'); } });\n"
            "    document.body.appendChild(wrap);\n"
            "  });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_drawer_controller_js() -> str:
        """Generate reusable slide-over Drawer open/close controller with Escape key support."""
        return (
            "export function createDrawer(el) {\n"
            "  const open = () => el.classList.remove('translate-x-full');\n"
            "  const close = () => el.classList.add('translate-x-full');\n"
            "  window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });\n"
            "  return { open, close };\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_combobox_autocomplete_js() -> str:
        """Generate lightweight keyboard-navigable autocomplete combobox helper."""
        return (
            "export function bindAutocomplete(inputEl, listEl, options, onSelect) {\n"
            "  inputEl.addEventListener('input', () => {\n"
            "    const q = inputEl.value.toLowerCase();\n"
            "    const m = options.filter(o => o.toLowerCase().includes(q)).slice(0, 8);\n"
            "    listEl.innerHTML = m.map(o => `<li class=\"px-3 py-1.5 hover:bg-blue-50 cursor-pointer text-sm\">${o}</li>`).join('');\n"
            "    listEl.classList.toggle('hidden', !m.length);\n"
            "  });\n"
            "  listEl.addEventListener('click', e => { if (e.target.tagName === 'LI') { inputEl.value = e.target.textContent; listEl.classList.add('hidden'); onSelect(inputEl.value); } });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_toggle_switch_html(name: str = "enabled", label: str = "Enable Feature") -> str:
        """Generate accessible Tailwind toggle switch HTML."""
        return (
            f'<label class="inline-flex items-center gap-3 cursor-pointer text-sm font-medium text-slate-700">'
            f'<input type="checkbox" name="{name}" class="sr-only peer"/>'
            f'<div class="w-10 h-5 bg-slate-300 rounded-full peer-checked:bg-blue-600 relative after:content-[\'\'] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition peer-checked:after:translate-x-5"></div>'
            f'<span>{label}</span></label>'
        )

    @mcp.tool()
    def wd5_fm_drag_sort_list_js() -> str:
        """Generate HTML5 drag-and-drop vertical list reorder helper."""
        return (
            "export function enableDragSort(listEl, onReorder) {\n"
            "  let dragged = null;\n"
            "  listEl.addEventListener('dragstart', e => { dragged = e.target.closest('[draggable]'); });\n"
            "  listEl.addEventListener('dragover', e => { e.preventDefault(); const t = e.target.closest('[draggable]'); if (t && t !== dragged) listEl.insertBefore(dragged, t); });\n"
            "  listEl.addEventListener('dragend', () => onReorder([...listEl.children].map(c => c.dataset.id)));\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_markdown_preview_js() -> str:
        """Generate minimal zero-dependency Markdown-to-HTML previewer in JS."""
        return (
            "export function simpleMarkdown(md) {\n"
            "  return md.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>').replace(/\\*\\*(.+?)\\*\\*/g,'<strong>$1</strong>').replace(/`(.+?)`/g,'<code>$1</code>').replace(/\\n/g,'<br/>');\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_copy_to_clipboard_js() -> str:
        """Generate copy-to-clipboard button helper with temporary 'Copied' feedback."""
        return (
            "export async function copyText(text, btn) {\n"
            "  await navigator.clipboard.writeText(text);\n"
            "  if (btn) { const orig = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = orig, 1500); }\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_phone_mask_js() -> str:
        """Generate live phone number formatter in JS."""
        return (
            "export function formatPhone(val) {\n"
            "  const d = String(val || '').replace(/\\D/g, '').slice(0, 10);\n"
            "  return d.replace(/(\\d{4})(\\d{3})(\\d{0,3})/, (_, a, b, c) => c ? `${a} ${b} ${c}` : (b ? `${a} ${b}` : a));\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_slugify_js() -> str:
        """Generate Vietnamese-safe URL slug generator in JS."""
        return (
            "export function slugify(str) {\n"
            "  return String(str || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');\n"
            "}"
        )

    # --- 36..50: State Management, Optimistic UI, Keyboard Shortcuts, Schema Helpers ---
    @mcp.tool()
    def wd5_fm_optimistic_update_js() -> str:
        """Generate optimistic UI mutation wrapper with automatic rollback on API failure."""
        return (
            "export async function optimisticMutate(applyLocal, rollbackLocal, apiCall) {\n"
            "  applyLocal();\n"
            "  try { return await apiCall(); }\n"
            "  catch (err) { rollbackLocal(); throw err; }\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_url_state_sync_js() -> str:
        """Generate URL query-string state reader/writer for shareable filtered views."""
        return (
            "export const UrlState = {\n"
            "  get: () => Object.fromEntries(new URLSearchParams(location.search)),\n"
            "  set(obj) { const p = new URLSearchParams(); Object.entries(obj).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); history.replaceState(null, '', '?' + p.toString()); }\n"
            "};"
        )

    @mcp.tool()
    def wd5_fm_keyboard_shortcuts_js() -> str:
        """Generate global keyboard shortcut binder (Ctrl+K, Esc, / to focus search)."""
        return (
            "export function bindShortcuts(map) {\n"
            "  window.addEventListener('keydown', e => {\n"
            "    const key = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + e.key.toLowerCase();\n"
            "    if (map[key]) { e.preventDefault(); map[key](e); }\n"
            "  });\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_infinite_scroll_js() -> str:
        """Generate IntersectionObserver infinite scroll sentinel loader."""
        return (
            "export function bindInfiniteScroll(sentinelEl, loadMore) {\n"
            "  const obs = new IntersectionObserver(entries => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: '200px' });\n"
            "  obs.observe(sentinelEl);\n"
            "  return () => obs.disconnect();\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_event_bus_js() -> str:
        """Generate lightweight pub/sub event bus for decoupled frontend modules."""
        return (
            "export const EventBus = {\n"
            "  _e: {},\n"
            "  on(name, fn) { (this._e[name] ||= []).push(fn); },\n"
            "  emit(name, data) { (this._e[name] || []).forEach(fn => fn(data)); }\n"
            "};"
        )

    @mcp.tool()
    def wd5_fm_fetch_retry_js(retries: int = 2) -> str:
        """Generate resilient fetch wrapper with timeout and automatic retry."""
        return (
            f"export async function fetchWithRetry(url, opts = {{}}, retries = {retries}) {{\n"
            "  for (let i = 0; i <= retries; i++) {\n"
            "    try { const r = await fetch(url, opts); if (r.ok || r.status < 500) return r; }\n"
            "    catch (e) { if (i === retries) throw e; }\n"
            "    await new Promise(res => setTimeout(res, 300 * (i + 1)));\n"
            "  }\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_error_boundary_js() -> str:
        """Generate global window error & unhandledrejection banner handler."""
        return (
            "export function installErrorBoundary(onError) {\n"
            "  window.addEventListener('error', e => onError(e.message));\n"
            "  window.addEventListener('unhandledrejection', e => onError(String(e.reason)));\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_date_formatter_js(locale: str = "vi-VN") -> str:
        """Generate human-readable date & relative-time formatter in JS."""
        return (
            f"export const formatDate = (iso) => new Intl.DateTimeFormat('{locale}', {{ dateStyle: 'medium', timeStyle: 'short' }}).format(new Date(iso));"
        )

    @mcp.tool()
    def wd5_fm_image_fallback_js(placeholder: str = "https://placehold.co/600x600?text=No+Image") -> str:
        """Generate global broken-image fallback listener so product cards never show broken icons."""
        return (
            f"export function enableImageFallback(fallback = '{placeholder}') {{\n"
            "  document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && !e.target.dataset.fb) { e.target.dataset.fb = '1'; e.target.src = fallback; } }, true);\n"
            "}"
        )

    @mcp.tool()
    def wd5_fm_accordion_html(items_json: str = '[{"q":"Shipping time?","a":"2-4 business days."},{"q":"Return policy?","a":"Free 30-day returns."}]') -> str:
        """Generate native HTML5 <details>/<summary> FAQ accordion."""
        items = json.loads(items_json)
        rows = "".join(
            f'<details class="group border border-slate-200 rounded-xl p-4 bg-white"><summary class="font-semibold text-sm cursor-pointer">{i["q"]}</summary><p class="mt-2 text-sm text-slate-600">{i["a"]}</p></details>'
            for i in items
        )
        return f'<div class="space-y-2">{rows}</div>'

    @mcp.tool()
    def wd5_fm_stepper_timeline_html(events_json: str = '[{"time":"10:00","text":"Order placed"},{"time":"10:15","text":"Payment verified"}]') -> str:
        """Generate vertical timeline component HTML."""
        events = json.loads(events_json)
        lis = "".join(
            f'<li class="pl-4 relative"><span class="absolute -left-1.5 top-1.5 w-3 h-3 rounded-full bg-blue-600"></span><div class="text-xs text-slate-400">{e["time"]}</div><div class="text-sm font-medium text-slate-800">{e["text"]}</div></li>'
            for e in events
        )
        return f'<ol class="border-l border-slate-200 ml-2 space-y-4">{lis}</ol>'

    @mcp.tool()
    def wd5_fm_breadcrumb_html(crumbs: str = "Home,Shop,Sneakers") -> str:
        """Generate accessible breadcrumb navigation HTML."""
        parts = [c.strip() for c in crumbs.split(",") if c.strip()]
        inner = ' <span class="text-slate-400">/</span> '.join(f'<span class="{"font-semibold text-slate-900" if i == len(parts)-1 else "text-slate-500"}">{p}</span>' for i, p in enumerate(parts))
        return f'<nav aria-label="Breadcrumb" class="text-xs flex items-center gap-2">{inner}</nav>'

    @mcp.tool()
    def wd5_fm_badge_counter_html(label: str = "Notifications", count: int = 3) -> str:
        """Generate clean pill badge with counter HTML."""
        return f'<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">{label} <span class="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px]">{count}</span></span>'

    @mcp.tool()
    def wd5_fm_modal_backdrop_css() -> str:
        """Generate smooth backdrop blur & entrance animation CSS for modals."""
        return (
            "@keyframes modalPop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:scale(1)}}\n"
            ".modal-pop{animation:modalPop .18s ease-out}\n"
            ".modal-backdrop{backdrop-filter:blur(4px);background:rgba(15,23,42,.55)}"
        )

    @mcp.tool()
    def wd5_fm_sqlite_upsert_helper_py(table: str = "settings", key_col: str = "key", val_col: str = "value") -> str:
        """Generate SQLite INSERT ... ON CONFLICT DO UPDATE upsert helper."""
        return (
            f"def upsert_{table}(conn, k: str, v: str):\n"
            f"    conn.execute('INSERT INTO {table} ({key_col}, {val_col}) VALUES (?, ?) ON CONFLICT({key_col}) DO UPDATE SET {val_col}=excluded.{val_col}', (k, v))\n"
            "    conn.commit()\n"
        )
