import html
import os
from typing import Any
from output_path_helper import resolve_web_output_path


def _e(s: str) -> str:
    return html.escape(str(s))


def _write_files(target_dir: str, files: dict[str, str]) -> dict[str, Any]:
    root = resolve_web_output_path(target_dir, is_dir=True)
    os.makedirs(root, exist_ok=True)
    written = []
    for name, content in files.items():
        fp = os.path.join(root, name)
        with open(fp, "w", encoding="utf-8") as f:
            f.write(content)
        written.append(fp)
    return {"directory": root, "files": written}


_BASE_CSS = """:root{{--primary:{accent};--bg:#f8fafc;--surface:#ffffff;--surface-2:#f1f5f9;--ink:#0f172a;--muted:#475569;--border:#e2e8f0;--radius:12px}}
[data-theme="dark"]{{--bg:#0b1120;--surface:#111827;--surface-2:#1e293b;--ink:#f8fafc;--muted:#94a3b8;--border:#1e293b}}
*{{box-sizing:border-box;margin:0;padding:0}}body{{font-family:Inter,system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6}}
a{{color:inherit;text-decoration:none}}.wrap{{max-width:1140px;margin:0 auto;padding:24px}}
.bar{{background:var(--surface);border-bottom:1px solid var(--border);padding:14px 24px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:20}}
.btn{{padding:9px 16px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--ink);font-weight:600;font-size:14px;cursor:pointer}}
.btn-p{{background:var(--primary);border-color:var(--primary);color:#fff}}.card{{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}}.input{{padding:9px 12px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--ink)}}
"""


def register_wd2_app_templates_tools(mcp):
    @mcp.tool()
    def wd2_tpl_scaffold_ecommerce_shop(target_dir: str, title: str = "Nova Shop", primary_color: str = "#4f46e5") -> dict[str, Any]:
        """Tao Web App Cua hang ban hang hoan chinh (loc danh muc, tim kiem, gio hang Drawer, luu localStorage)."""
        css = _BASE_CSS.format(accent=primary_color) + """.drawer{position:fixed;right:0;top:0;height:100vh;width:360px;max-width:92vw;background:var(--surface);border-left:1px solid var(--border);padding:20px;display:none;flex-direction:column;gap:14px;z-index:50}.drawer.open{display:flex}.price{font-size:1.2rem;font-weight:700;color:var(--primary);margin:8px 0}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Cua hang truc tuyen hien dai voi gio hang tuong tac."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><div style="display:flex;gap:10px"><input id="q" class="input" placeholder="Tim san pham..."><select id="cat" class="input"><option value="all">Tat ca</option><option value="Tech">Tech</option><option value="Audio">Audio</option><option value="Desk">Desk</option></select><button class="btn btn-p" id="openCart">Gio hang (<span id="cartCount">0</span>)</button></div></header>
<main class="wrap"><h1 style="margin-bottom:18px">San pham noi bat</h1><div id="catalog" class="grid"></div></main>
<aside id="cartDrawer" class="drawer"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Gio hang</h2><button class="btn" id="closeCart">Dong</button></div><div id="cartItems" style="flex:1;overflow:auto;display:grid;gap:10px"></div><div style="border-top:1px solid var(--border);padding-top:12px"><strong>Tong: <span id="cartTotal">$0</span></strong><button class="btn btn-p" style="width:100%;margin-top:10px" id="checkoutBtn">Thanh toan</button></div></aside>
<script src="app.js" defer></script></body></html>"""
        js = """const PRODUCTS=[{id:1,name:"Mechanical Keyboard Pro",cat:"Tech",price:129},{id:2,name:"Studio Wireless Headphones",cat:"Audio",price:199},{id:3,name:"Ergonomic Desk Lamp",cat:"Desk",price:69},{id:4,name:"USB-C 4K Docking Hub",cat:"Tech",price:89},{id:5,name:"Acoustic Desk Mat",cat:"Desk",price:39},{id:6,name:"USB Condenser Mic",cat:"Audio",price:119}];
let cart=JSON.parse(localStorage.getItem("shop_cart")||"[]");
const save=()=>localStorage.setItem("shop_cart",JSON.stringify(cart));
function renderCatalog(){const q=(document.getElementById("q").value||"").toLowerCase();const c=document.getElementById("cat").value;const list=PRODUCTS.filter(p=>(c==="all"||p.cat===c)&&p.name.toLowerCase().includes(q));document.getElementById("catalog").innerHTML=list.map(p=>`<article class="card"><small style="color:var(--muted)">${p.cat}</small><h3>${p.name}</h3><div class="price">$${p.price}</div><button class="btn btn-p" onclick="addCart(${p.id})">Them vao gio</button></article>`).join("");}
window.addCart=(id)=>{const it=cart.find(x=>x.id===id);if(it)it.qty++;else{const p=PRODUCTS.find(x=>x.id===id);cart.push({...p,qty:1});}save();renderCart();};
window.remCart=(id)=>{cart=cart.filter(x=>x.id!==id);save();renderCart();};
function renderCart(){document.getElementById("cartCount").textContent=cart.reduce((s,x)=>s+x.qty,0);document.getElementById("cartTotal").textContent="$"+cart.reduce((s,x)=>s+x.price*x.qty,0);document.getElementById("cartItems").innerHTML=cart.length?cart.map(x=>`<div class="card" style="padding:12px;display:flex;justify-content:space-between;align-items:center"><div><strong>${x.name}</strong><div style="font-size:12px;color:var(--muted)">$${x.price} x ${x.qty}</div></div><button class="btn" onclick="remCart(${x.id})">Xoa</button></div>`).join(""):"<p style='color:var(--muted)'>Gio hang trong.</p>";}
document.getElementById("openCart").onclick=()=>document.getElementById("cartDrawer").classList.add("open");
document.getElementById("closeCart").onclick=()=>document.getElementById("cartDrawer").classList.remove("open");
document.getElementById("checkoutBtn").onclick=()=>{if(!cart.length)return;alert("Dat hang thanh cong!");cart=[];save();renderCart();};
document.getElementById("q").oninput=renderCatalog;document.getElementById("cat").onchange=renderCatalog;renderCatalog();renderCart();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_crm_kanban(target_dir: str, title: str = "Kanban CRM", primary_color: str = "#2563eb") -> dict[str, Any]:
        """Tao Web App Kanban / CRM quan ly cong viec (To Do / Doing / Done, them/chuyen/xoa the luu localStorage)."""
        css = _BASE_CSS.format(accent=primary_color) + """.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px}.col{background:var(--surface-2);border-radius:14px;padding:14px;display:grid;gap:12px;align-content:start}.task{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px;display:grid;gap:8px}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Bang Kanban quan ly cong viec va quy trinh nhom."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><form id="addForm" style="display:flex;gap:8px"><input id="taskTitle" class="input" placeholder="Them cong viec moi..." required><select id="taskPrio" class="input"><option>High</option><option selected>Medium</option><option>Low</option></select><button class="btn btn-p" type="submit">Them</button></form></header>
<main class="wrap"><h1 style="margin-bottom:18px">Sprint Board</h1><div class="cols"><section class="col"><h2>To Do</h2><div id="col-todo" style="display:grid;gap:10px"></div></section><section class="col"><h2>In Progress</h2><div id="col-doing" style="display:grid;gap:10px"></div></section><section class="col"><h2>Done</h2><div id="col-done" style="display:grid;gap:10px"></div></section></div></main>
<script src="app.js" defer></script></body></html>"""
        js = """let tasks=JSON.parse(localStorage.getItem("kanban_tasks")||"null")||[{id:1,title:"Design API schema",prio:"High",col:"todo"},{id:2,title:"Build auth flow",prio:"Medium",col:"doing"},{id:3,title:"Setup CI pipeline",prio:"Low",col:"done"}];
const save=()=>localStorage.setItem("kanban_tasks",JSON.stringify(tasks));
window.moveTask=(id,col)=>{const t=tasks.find(x=>x.id===id);if(t){t.col=col;save();render();}};
window.delTask=(id)=>{tasks=tasks.filter(x=>x.id!==id);save();render();};
function render(){["todo","doing","done"].forEach(c=>{const host=document.getElementById("col-"+c);host.innerHTML=tasks.filter(t=>t.col===c).map(t=>`<div class="task"><div style="display:flex;justify-content:space-between"><strong>${t.title}</strong><small>${t.prio}</small></div><div style="display:flex;gap:6px;flex-wrap:wrap">${c!=="todo"?`<button class="btn" onclick="moveTask(${t.id},'todo')">To Do</button>`:""}${c!=="doing"?`<button class="btn" onclick="moveTask(${t.id},'doing')">Doing</button>`:""}${c!=="done"?`<button class="btn btn-p" onclick="moveTask(${t.id},'done')">Done</button>`:""}<button class="btn" onclick="delTask(${t.id})">Xoa</button></div></div>`).join("");});}
document.getElementById("addForm").onsubmit=(e)=>{e.preventDefault();const inp=document.getElementById("taskTitle");tasks.push({id:Date.now(),title:inp.value.trim(),prio:document.getElementById("taskPrio").value,col:"todo"});inp.value="";save();render();};render();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_admin_crud(target_dir: str, title: str = "Admin CRUD Portal", primary_color: str = "#059669") -> dict[str, Any]:
        """Tao Web App Quan tri CRUD day du (Them/Sua/Xoa bang du lieu, tim kiem, xuat CSV)."""
        css = _BASE_CSS.format(accent=primary_color) + """table{width:100%;border-collapse:collapse;background:var(--surface);border-radius:12px;overflow:hidden}th,td{padding:12px 14px;border-bottom:1px solid var(--border);text-align:left;font-size:14px}th{background:var(--surface-2)}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - He thong quan tri CRUD voi tim kiem va xuat CSV."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><div style="display:flex;gap:8px"><input id="search" class="input" placeholder="Tim kiem..."><button class="btn" id="exportCsv">Xuat CSV</button></div></header>
<main class="wrap"><h1 style="margin-bottom:16px">Quan ly Ban ghi</h1>
<form id="crudForm" class="card" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px"><input id="fName" class="input" placeholder="Ten ban ghi" required><input id="fRole" class="input" placeholder="Danh muc / Vai tro" required><select id="fStatus" class="input"><option>Active</option><option>Paused</option></select><button class="btn btn-p" type="submit">Luu ban ghi</button></form>
<table><thead><tr><th>ID</th><th>Ten</th><th>Danh muc</th><th>Trang thai</th><th>Thao tac</th></tr></thead><tbody id="tbody"></tbody></table></main>
<script src="app.js" defer></script></body></html>"""
        js = """let rows=JSON.parse(localStorage.getItem("crud_rows")||"null")||[{id:1,name:"Nguyen Van A",role:"Engineering",status:"Active"},{id:2,name:"Tran Thi B",role:"Product",status:"Active"}];
const save=()=>localStorage.setItem("crud_rows",JSON.stringify(rows));
window.delRow=(id)=>{rows=rows.filter(r=>r.id!==id);save();render();};
function render(){const q=(document.getElementById("search").value||"").toLowerCase();const f=rows.filter(r=>r.name.toLowerCase().includes(q)||r.role.toLowerCase().includes(q));document.getElementById("tbody").innerHTML=f.map(r=>`<tr><td>${r.id}</td><td><strong>${r.name}</strong></td><td>${r.role}</td><td>${r.status}</td><td><button class="btn" onclick="delRow(${r.id})">Xoa</button></td></tr>`).join("");}
document.getElementById("crudForm").onsubmit=(e)=>{e.preventDefault();rows.push({id:rows.length?Math.max(...rows.map(r=>r.id))+1:1,name:document.getElementById("fName").value.trim(),role:document.getElementById("fRole").value.trim(),status:document.getElementById("fStatus").value});e.target.reset();save();render();};
document.getElementById("exportCsv").onclick=()=>{const csv="id,name,role,status\\n"+rows.map(r=>`${r.id},"${r.name}","${r.role}",${r.status}`).join("\\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="records.csv";a.click();};
document.getElementById("search").oninput=render;render();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_portfolio_agency(target_dir: str, title: str = "Studio Portfolio", primary_color: str = "#0f172a") -> dict[str, Any]:
        """Tao Web App Portfolio ca nhan / Agency kem bo loc du an theo tag va form lien he."""
        css = _BASE_CSS.format(accent=primary_color)
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Portfolio du an thiet ke va ky thuat phan mem."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><nav style="display:flex;gap:16px"><a href="#work">Du an</a><a href="#contact">Lien he</a></nav></header>
<main class="wrap"><section style="padding:48px 0"><h1 style="font-size:2.4rem;margin-bottom:12px">Thiet ke &amp; Xay dung San pham So</h1><p style="color:var(--muted);max-width:600px">Chuyen phat trien Web App hieu nang cao, he thong thiet ke va kien truc Cloud.</p></section>
<section id="work" style="margin-bottom:48px"><div style="display:flex;gap:8px;margin-bottom:16px"><button class="btn btn-p" onclick="filterProj('all')">Tat ca</button><button class="btn" onclick="filterProj('Web')">Web</button><button class="btn" onclick="filterProj('AI')">AI</button></div><div id="projects" class="grid"></div></section>
<section id="contact" class="card"><h2>Lien he hop tac</h2><form id="cForm" style="display:grid;gap:10px;margin-top:12px;max-width:480px"><input class="input" placeholder="Email cua ban" type="email" required><textarea class="input" rows="3" placeholder="Mo ta du an..." required></textarea><button class="btn btn-p" type="submit">Gui yeu cau</button></form><p id="cMsg" style="margin-top:8px;color:var(--primary)"></p></section></main>
<script src="app.js" defer></script></body></html>"""
        js = """const PROJECTS=[{title:"FinTech Analytics",tag:"Web",desc:"Dashboard theo doi dong tien realtime"},{title:"LLM Knowledge Hub",tag:"AI",desc:"He thong hoi dap tai lieu noi bo"},{title:"Cloud Deploy Console",tag:"Web",desc:"Bang dieu khien CI/CD va container"}];
window.filterProj=(tag)=>{const list=tag==="all"?PROJECTS:PROJECTS.filter(p=>p.tag===tag);document.getElementById("projects").innerHTML=list.map(p=>`<article class="card"><small>${p.tag}</small><h3>${p.title}</h3><p style="color:var(--muted);font-size:14px">${p.desc}</p></article>`).join("");};
document.getElementById("cForm").onsubmit=(e)=>{e.preventDefault();document.getElementById("cMsg").textContent="Da nhan thong tin lien he. Chung toi se phan hoi som!";e.target.reset();};filterProj("all");"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_ai_chat_workspace(target_dir: str, title: str = "AI Workspace", primary_color: str = "#4f46e5") -> dict[str, Any]:
        """Tao giao dien Web App AI Chat Workspace co sidebar lich su va khung hoi thoai."""
        css = _BASE_CSS.format(accent=primary_color) + """.shell{display:grid;grid-template-columns:250px 1fr;height:100vh}.side{background:var(--surface);border-right:1px solid var(--border);padding:16px;display:flex;flex-direction:column;gap:12px}.chat{display:flex;flex-direction:column;height:100vh}.msgs{flex:1;overflow:auto;padding:24px;display:grid;gap:12px;align-content:start}.msg{padding:12px 16px;border-radius:12px;max-width:720px}.msg.u{background:var(--primary);color:#fff;justify-self:end}.msg.a{background:var(--surface);border:1px solid var(--border)}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Giao dien AI Chat Workspace hien dai."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><div class="shell"><aside class="side"><h1>{_e(title)}</h1><button class="btn btn-p" id="newChat">Hoi thoai moi</button><div id="hist" style="font-size:13px;color:var(--muted)">San sang tro chuyen</div></aside>
<main class="chat"><div id="msgs" class="msgs"><div class="msg a">Xin chao! Nhap cau hoi ben duoi de bat dau.</div></div><form id="chatForm" class="bar"><input id="chatIn" class="input" style="flex:1;margin-right:10px" placeholder="Nhap tin nhan..." required><button class="btn btn-p" type="submit">Gui</button></form></main></div>
<script src="app.js" defer></script></body></html>"""
        js = """const msgs=document.getElementById("msgs");const add=(role,txt)=>{const d=document.createElement("div");d.className="msg "+role;d.textContent=txt;msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;};
document.getElementById("chatForm").onsubmit=(e)=>{e.preventDefault();const inp=document.getElementById("chatIn");const t=inp.value.trim();if(!t)return;add("u",t);inp.value="";setTimeout(()=>add("a","[Demo] Da nhan: "+t),300);};
document.getElementById("newChat").onclick=()=>{msgs.innerHTML='<div class="msg a">Da tao phien hoi thoai moi.</div>';};"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_docs_portal(target_dir: str, title: str = "Developer Docs", primary_color: str = "#0284c7") -> dict[str, Any]:
        """Tao cong tai lieu ky thuat (Docs Portal) co muc luc ben trai va tim kiem nhanh."""
        css = _BASE_CSS.format(accent=primary_color) + """.docs{display:grid;grid-template-columns:240px 1fr;gap:24px;max-width:1100px;margin:0 auto;padding:24px}pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto;margin:12px 0}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Tai lieu API va huong dan tich hop."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><input id="docSearch" class="input" placeholder="Loc muc tai lieu..."></header>
<div class="docs"><aside><nav id="toc" style="display:grid;gap:8px"></nav></aside><main id="docMain" class="card"></main></div><script src="app.js" defer></script></body></html>"""
        js = """const DOCS=[{id:"start",title:"Quick Start",body:"Cai dat SDK va chay lenh khoi dong nhanh.",code:"npm install @acme/sdk\\nnpx acme init"},{id:"auth",title:"Authentication",body:"Su dung Bearer API key trong header Authorization.",code:"Authorization: Bearer YOUR_API_KEY"},{id:"webhooks",title:"Webhooks",body:"Xac minh chu ky HMAC-SHA256 cho moi su kien.",code:"X-Signature-256: sha256=..."}];
function show(id){const d=DOCS.find(x=>x.id===id)||DOCS[0];document.getElementById("docMain").innerHTML=`<h1>${d.title}</h1><p style="margin:10px 0;color:var(--muted)">${d.body}</p><pre><code>${d.code}</code></pre>`;}
function renderToc(){const q=(document.getElementById("docSearch").value||"").toLowerCase();document.getElementById("toc").innerHTML=DOCS.filter(d=>d.title.toLowerCase().includes(q)).map(d=>`<button class="btn" style="text-align:left" onclick="show('${d.id}')">${d.title}</button>`).join("");}
window.show=show;document.getElementById("docSearch").oninput=renderToc;renderToc();show("start");"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_auth_portal(target_dir: str, title: str = "Account Portal", primary_color: str = "#4f46e5") -> dict[str, Any]:
        """Tao trang Dang nhap / Dang ky chuyen tab co kiem tra mat khau manh."""
        css = _BASE_CSS.format(accent=primary_color) + """.center{min-height:100vh;display:grid;place-items:center;padding:24px}.box{width:100%;max-width:400px}"""
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Dang nhap va dang ky tai khoan bao mat."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><main class="center"><div class="card box"><h1 style="font-size:1.5rem;margin-bottom:14px">{_e(title)}</h1><form id="authForm" style="display:grid;gap:12px"><input id="em" class="input" type="email" placeholder="Email" required><input id="pw" class="input" type="password" placeholder="Mat khau (>=8 ky tu)" minlength="8" required><button class="btn btn-p" type="submit">Tiep tuc</button></form><p id="msg" style="margin-top:10px;font-size:13px;color:var(--primary)"></p></div></main><script src="app.js" defer></script></body></html>"""
        js = """document.getElementById("authForm").onsubmit=(e)=>{e.preventDefault();document.getElementById("msg").textContent="Xac thuc hop le cho "+document.getElementById("em").value;};"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_expense_tracker(target_dir: str, title: str = "Expense Tracker", primary_color: str = "#0d9488") -> dict[str, Any]:
        """Tao Web App Quan ly thu chi ca nhan (them/xoa giao dich, tong thu/chi/so du, luu localStorage)."""
        css = _BASE_CSS.format(accent=primary_color)
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Quan ly chi tieu ca nhan truc quan."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><strong id="balance">So du: $0</strong></header>
<main class="wrap"><h1 style="margin-bottom:16px">Theo doi Thu Chi</h1><form id="txForm" class="card" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px"><input id="txDesc" class="input" placeholder="Mo ta giao dich" required><input id="txAmt" class="input" type="number" step="0.01" placeholder="So tien" required><select id="txType" class="input"><option value="expense">Chi tieu</option><option value="income">Thu nhap</option></select><button class="btn btn-p" type="submit">Them</button></form><div id="txList" style="display:grid;gap:10px"></div></main><script src="app.js" defer></script></body></html>"""
        js = """let txs=JSON.parse(localStorage.getItem("exp_txs")||"[]");const save=()=>localStorage.setItem("exp_txs",JSON.stringify(txs));
window.delTx=(id)=>{txs=txs.filter(x=>x.id!==id);save();render();};
function render(){const bal=txs.reduce((s,x)=>s+(x.type==="income"?x.amt:-x.amt),0);document.getElementById("balance").textContent="So du: $"+bal.toFixed(2);document.getElementById("txList").innerHTML=txs.map(x=>`<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><strong>${x.desc}</strong><small style="display:block;color:var(--muted)">${x.type}</small></div><div><strong>${x.type==="income"?"+":"-"}$${x.amt}</strong> <button class="btn" onclick="delTx(${x.id})">Xoa</button></div></div>`).join("");}
document.getElementById("txForm").onsubmit=(e)=>{e.preventDefault();txs.unshift({id:Date.now(),desc:document.getElementById("txDesc").value.trim(),amt:Number(document.getElementById("txAmt").value),type:document.getElementById("txType").value});e.target.reset();save();render();};render();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_booking_app(target_dir: str, title: str = "Booking Studio", primary_color: str = "#7c3aed") -> dict[str, Any]:
        """Tao Web App Dat lich hen / Dich vu (chon dich vu, ngay gio, luu danh sach lich hen)."""
        css = _BASE_CSS.format(accent=primary_color)
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Dat lich hen truc tuyen nhanh chong."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong></header><main class="wrap"><h1 style="margin-bottom:16px">Dat lich hen</h1><form id="bForm" class="card" style="display:grid;gap:10px;max-width:480px;margin-bottom:20px"><input id="bName" class="input" placeholder="Ho ten" required><select id="bSvc" class="input"><option>Tu van 30 phut</option><option>Demo san pham 60 phut</option><option>Kiem toan he thong</option></select><input id="bDate" class="input" type="datetime-local" required><button class="btn btn-p" type="submit">Xac nhan dat lich</button></form><div id="bList" class="grid"></div></main><script src="app.js" defer></script></body></html>"""
        js = """let list=JSON.parse(localStorage.getItem("bookings")||"[]");const save=()=>localStorage.setItem("bookings",JSON.stringify(list));
function render(){document.getElementById("bList").innerHTML=list.map(b=>`<div class="card"><h3>${b.svc}</h3><p>${b.name}</p><small style="color:var(--muted)">${b.date}</small></div>`).join("");}
document.getElementById("bForm").onsubmit=(e)=>{e.preventDefault();list.unshift({name:document.getElementById("bName").value,svc:document.getElementById("bSvc").value,date:document.getElementById("bDate").value});e.target.reset();save();render();};render();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    @mcp.tool()
    def wd2_tpl_scaffold_blog_magazine(target_dir: str, title: str = "Tech Editorial", primary_color: str = "#1e293b") -> dict[str, Any]:
        """Tao Web App Blog / Tap chi cong nghe co tim kiem bai viet va che do doc chi tiet."""
        css = _BASE_CSS.format(accent=primary_color)
        idx = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{_e(title)} - Blog chuyen sau ve cong nghe va phan mem."><title>{_e(title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><header class="bar"><strong>{_e(title)}</strong><input id="bq" class="input" placeholder="Tim bai viet..."></header><main class="wrap"><h1 style="margin-bottom:18px">Bai viet moi nhat</h1><div id="posts" class="grid"></div></main><script src="app.js" defer></script></body></html>"""
        js = """const POSTS=[{t:"Kien truc MCP Agent hien dai",c:"AI",s:"Cach dieu phoi hang tram cong cu hieu qua."},{t:"Toi uu Core Web Vitals 2026",c:"Web",s:"Dat 100 diem LCP, CLS va INP."},{t:"Bao mat API voi Zero Trust",c:"Security",s:"JWT, rate limiting va audit logs."}];
function render(){const q=(document.getElementById("bq").value||"").toLowerCase();document.getElementById("posts").innerHTML=POSTS.filter(p=>p.t.toLowerCase().includes(q)).map(p=>`<article class="card"><small>${p.c}</small><h3>${p.t}</h3><p style="color:var(--muted)">${p.s}</p></article>`).join("");}
document.getElementById("bq").oninput=render;render();"""
        return _write_files(target_dir, {"index.html": idx, "styles.css": css, "app.js": js})

    # 40 reusable HTML/UI block generators for rapid page assembly
    _blocks = [
        ("wd2_tpl_html_hero_split", "Hero 2 cot (noi dung trai, preview card phai)", "<section class='hero-split'><div><h1>Build faster</h1><p>Ship production web apps in minutes.</p><a class='btn btn-p' href='#start'>Get Started</a></div><div class='card'>Live Preview</div></section>"),
        ("wd2_tpl_html_logo_cloud", "Thanh logo doi tac / khach hang (Logo Cloud)", "<section class='logo-cloud'><p>Trusted by teams at</p><div class='grid'><span>Acme</span><span>Orbit</span><span>Vertex</span><span>Pulse</span></div></section>"),
        ("wd2_tpl_html_bento_features", "Bo cuc Bento Grid 4 o tinh nang", "<section class='grid'><article class='card'><h3>Fast</h3></article><article class='card'><h3>Secure</h3></article><article class='card'><h3>Scalable</h3></article><article class='card'><h3>Accessible</h3></article></section>"),
        ("wd2_tpl_html_stats_4col", "Thanh 4 chi so thanh tuu (Stats Strip)", "<section class='grid'><div class='card'><strong>99.99%</strong><span>Uptime</span></div><div class='card'><strong>42ms</strong><span>Latency</span></div><div class='card'><strong>50K+</strong><span>Users</span></div><div class='card'><strong>24/7</strong><span>Support</span></div></section>"),
        ("wd2_tpl_html_comparison_table", "Bang so sanh tinh nang cac goi (Comparison Table)", "<table><thead><tr><th>Feature</th><th>Starter</th><th>Pro</th><th>Enterprise</th></tr></thead><tbody><tr><td>Projects</td><td>3</td><td>Unlimited</td><td>Unlimited</td></tr><tr><td>SSO</td><td>No</td><td>No</td><td>Yes</td></tr></tbody></table>"),
        ("wd2_tpl_html_faq_accordion", "Khoi cau hoi thuong gap FAQ dung <details>", "<section><details class='card'><summary>Co ban mien phi khong?</summary><p>Co goi Starter mien phi mai mai.</p></details></section>"),
        ("wd2_tpl_html_newsletter_box", "Khung dang ky nhan ban tin Newsletter", "<form class='card'><h3>Dang ky ban tin</h3><input class='input' type='email' placeholder='you@company.com' required><button class='btn btn-p'>Subscribe</button></form>"),
        ("wd2_tpl_html_contact_split", "Khoi lien he 2 cot (thong tin + form)", "<section class='grid'><div class='card'><h3>Lien he</h3><p>support@example.com</p></div><form class='card'><input class='input' placeholder='Ten'><textarea class='input' placeholder='Noi dung'></textarea><button class='btn btn-p'>Gui</button></form></section>"),
        ("wd2_tpl_html_team_grid", "Luoi gioi thieu thanh vien doi ngu (Team Grid)", "<section class='grid'><div class='card'><h3>Alex Tran</h3><p>CTO</p></div><div class='card'><h3>Minh Le</h3><p>Lead Design</p></div><div class='card'><h3>Linh Pham</h3><p>Principal Eng</p></div></section>"),
        ("wd2_tpl_html_changelog_feed", "Khoi lich su cap nhat phien ban (Changelog)", "<section class='card'><h2>v2.0</h2><ul><li>Added dark mode</li><li>Improved speed 3x</li></ul></section>"),
        ("wd2_tpl_html_status_page", "Khoi trang thai dich vu (System Status Page)", "<section class='card'><h2>System Status: Operational</h2><ul><li>API: 99.99%</li><li>Database: 100%</li><li>CDN: 99.98%</li></ul></section>"),
        ("wd2_tpl_html_invoice_print", "Mau hoa don HTML chuan in PDF (Invoice)", "<article class='card'><h1>INVOICE #2026-001</h1><table><tr><th>Item</th><th>Qty</th><th>Price</th></tr><tr><td>Pro Plan</td><td>1</td><td>$49.00</td></tr></table></article>"),
        ("wd2_tpl_html_email_welcome", "Mau email HTML chao mung nguoi dung responsive", "<table width='100%' cellpadding='24' style='font-family:sans-serif;background:#f8fafc'><tr><td><h2>Welcome aboard</h2><p>Your workspace is ready.</p></td></tr></table>"),
        ("wd2_tpl_html_email_reset_pw", "Mau email HTML dat lai mat khau", "<table width='100%' cellpadding='24' style='font-family:sans-serif'><tr><td><h2>Reset Password</h2><a href='#reset'>Click here to reset</a></td></tr></table>"),
        ("wd2_tpl_html_error_404", "Trang bao loi 404 Not Found sach dep", "<main class='wrap' style='text-align:center'><h1>404</h1><p>Page not found.</p><a class='btn btn-p' href='/'>Home</a></main>"),
        ("wd2_tpl_html_error_500", "Trang bao loi 500 Server Error", "<main class='wrap' style='text-align:center'><h1>500</h1><p>Internal server error.</p><a class='btn' href='/'>Retry</a></main>"),
        ("wd2_tpl_html_maintenance_page", "Trang thong bao bao tri he thong (Maintenance)", "<main class='wrap' style='text-align:center'><h1>Scheduled Maintenance</h1><p>We will be back shortly.</p></main>"),
        ("wd2_tpl_html_coming_soon", "Trang Coming Soon kem form dang ky som", "<main class='wrap' style='text-align:center'><h1>Launching Soon</h1><form><input class='input' type='email' placeholder='Email'><button class='btn btn-p'>Notify me</button></form></main>"),
        ("wd2_tpl_html_cookie_bar", "Thanh Cookie Consent cuoi trang", "<div class='bar' style='position:fixed;bottom:0;left:0;right:0'><span>We use essential cookies.</span><button class='btn btn-p'>Accept</button></div>"),
        ("wd2_tpl_html_announcement_bar", "Thanh thong bao dau trang (Announcement Strip)", "<div style='background:var(--primary);color:#fff;text-align:center;padding:8px;font-size:13px'>New release v2.0 is live - Read the changelog</div>"),
        ("wd2_tpl_html_pricing_toggle", "Khoi chuyen doi gia Thang/Nam (Monthly/Yearly Toggle)", "<div style='display:flex;gap:10px;justify-content:center'><button class='btn btn-p'>Monthly</button><button class='btn'>Yearly (-20%)</button></div>"),
        ("wd2_tpl_html_testimonial_card", "The trich dan khach hang (Testimonial Card)", "<figure class='card'><blockquote>Cut our analytics latency by 80%.</blockquote><figcaption><strong>Hoa Nguyen</strong> - VP Engineering</figcaption></figure>"),
        ("wd2_tpl_html_kpi_row_4", "Hang 4 the KPI Dashboard", "<section class='grid'><div class='card'><span>MRR</span><strong>$84,200</strong></div><div class='card'><span>Users</span><strong>14,900</strong></div><div class='card'><span>Churn</span><strong>1.2%</strong></div><div class='card'><span>NPS</span><strong>72</strong></div></section>"),
        ("wd2_tpl_html_activity_feed", "Danh sach nhat ky hoat dong (Activity Feed)", "<ul class='card' style='list-style:none;display:grid;gap:10px'><li><strong>Admin</strong> deployed v2.1 - 2m ago</li><li><strong>CI</strong> passed 48 tests - 5m ago</li></ul>"),
        ("wd2_tpl_html_user_profile_card", "The thong tin ho so nguoi dung", "<div class='card'><h3>Tran Minh</h3><p style='color:var(--muted)'>Senior Developer</p><button class='btn'>Edit Profile</button></div>"),
        ("wd2_tpl_html_settings_form", "Form cai dat tai khoan Settings", "<form class='card' style='display:grid;gap:12px'><label>Display Name<input class='input'></label><label>Email<input class='input' type='email'></label><button class='btn btn-p'>Save</button></form>"),
        ("wd2_tpl_html_api_key_manager", "Khoi quan ly API Keys cho Developer Portal", "<section class='card'><h3>API Keys</h3><code>sk_live_****************</code><button class='btn btn-p'>Create Key</button></section>"),
        ("wd2_tpl_html_billing_summary", "Khoi tom tat thanh toan & goi dich vu", "<section class='card'><h3>Current Plan: Pro</h3><p>Next billing date: 2027-01-01</p><button class='btn'>Manage Billing</button></section>"),
        ("wd2_tpl_html_empty_search", "Giao dien khong tim thay ket qua tim kiem", "<div class='card' style='text-align:center'><h3>No results found</h3><p style='color:var(--muted)'>Try adjusting your filters.</p></div>"),
        ("wd2_tpl_html_modal_confirm", "Hop thoai xac nhan hanh dong nguy hiem (Delete Modal)", "<dialog open class='card'><h3>Confirm Delete</h3><p>This action cannot be undone.</p><div style='display:flex;gap:8px;margin-top:12px'><button class='btn'>Cancel</button><button class='btn btn-p'>Delete</button></div></dialog>"),
        ("wd2_tpl_html_file_upload_card", "The tai file co thanh tien do", "<div class='card'><label>Upload Document<input type='file'></label><progress value='60' max='100' style='width:100%'></progress></div>"),
        ("wd2_tpl_html_step_wizard", "Thanh tien trinh 3 buoc (Wizard Steps)", "<ol style='display:flex;gap:16px;list-style:none'><li><strong>1. Account</strong></li><li>2. Workspace</li><li>3. Launch</li></ol>"),
        ("wd2_tpl_html_breadcrumb_nav", "Thanh dieu huong Breadcrumb chuan ARIA", "<nav aria-label='Breadcrumb'><a href='/'>Home</a> / <a href='/docs'>Docs</a> / <span>Guide</span></nav>"),
        ("wd2_tpl_html_pagination_bar", "Thanh phan trang Pagination", "<nav aria-label='Pagination' style='display:flex;gap:8px'><button class='btn'>Prev</button><span class='btn btn-p'>1</span><button class='btn'>2</button><button class='btn'>Next</button></nav>"),
        ("wd2_tpl_html_search_command", "Khung tim kiem nhanh Command Bar", "<div class='card'><input class='input' style='width:100%' placeholder='Jump to page or run command...'></div>"),
        ("wd2_tpl_html_timeline_vertical", "Khoi Timeline lich su su kien doc", "<ol class='card' style='display:grid;gap:12px'><li><strong>Q1 2026</strong> - Beta Launch</li><li><strong>Q2 2026</strong> - Public GA</li></ol>"),
        ("wd2_tpl_html_video_embed_card", "Khung nhung video responsive 16:9", "<div class='card' style='aspect-ratio:16/9;display:grid;place-items:center'>Video Embed Container (16:9)</div>"),
        ("wd2_tpl_html_code_tabs_block", "Khoi code chuyen tab ngon ngu (cURL / JS / Python)", "<div class='card'><div><button class='btn btn-p'>cURL</button> <button class='btn'>JS</button> <button class='btn'>Python</button></div><pre>curl https://api.example.com/v1/health</pre></div>"),
        ("wd2_tpl_html_privacy_policy_stub", "Khung trang Chinh sach Bao mat (Privacy Policy)", "<article class='wrap card'><h1>Privacy Policy</h1><p>We collect only data required to deliver our service.</p></article>"),
        ("wd2_tpl_html_terms_of_service_stub", "Khung trang Dieu khoan Su dung (Terms of Service)", "<article class='wrap card'><h1>Terms of Service</h1><p>By using this service, you agree to these terms.</p></article>"),
    ]

    for fn_name, doc, markup in _blocks:
        def _make_block(m=markup):
            def _fn() -> str:
                return m
            return _fn
        f = _make_block()
        f.__name__ = fn_name
        f.__doc__ = f"Sinh khoi HTML mau: {doc}."
        mcp.tool()(f)
