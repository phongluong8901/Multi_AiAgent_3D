export const webCompanionHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#0b1120" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <title>Duck AI - Web Chat Sync</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: #070d1a;
      color: #f8fafc;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    body {
      display: flex;
      flex-direction: column;
      height: 100dvh;
      overflow: hidden;
    }

    /* Top App Header */
    .topbar {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: calc(10px + env(safe-area-inset-top)) 14px 10px 14px;
      background: rgba(11, 17, 32, 0.96);
      border-bottom: 1px solid rgba(56, 189, 248, 0.22);
      backdrop-filter: blur(16px);
      z-index: 20;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }
    .brand-icon {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      background: linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(99, 102, 241, 0.28));
      border: 1px solid rgba(56, 189, 248, 0.45);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #7dd3fc;
      flex-shrink: 0;
    }
    .brand-text { min-width: 0; }
    .title {
      font-size: 13.5px;
      font-weight: 700;
      color: #e0f2fe;
      letter-spacing: 0.3px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .subtitle {
      font-size: 11px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .top-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .badge {
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(30, 41, 59, 0.85);
      color: #cbd5e1;
      white-space: nowrap;
    }
    .badge.ok { border-color: rgba(52, 211, 153, 0.5); color: #6ee7b7; background: rgba(16, 185, 129, 0.16); }
    .badge.warn { border-color: rgba(251, 191, 36, 0.5); color: #fde68a; background: rgba(245, 158, 11, 0.16); }
    .badge.err { border-color: rgba(248, 113, 113, 0.5); color: #fca5a5; background: rgba(239, 68, 68, 0.16); }

    /* Token Banner */
    .token-bar {
      flex-shrink: 0;
      display: flex;
      gap: 8px;
      padding: 9px 14px;
      background: rgba(15, 23, 42, 0.95);
      border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    }

    /* Main Workspace */
    .main-area {
      flex: 1;
      min-height: 0;
      display: flex;
      justify-content: center;
      overflow: hidden;
    }
    .shell {
      width: min(1100px, 100%);
      height: 100%;
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 12px;
      padding: 12px;
      min-height: 0;
    }
    .side-stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-height: 0;
      overflow-y: auto;
    }
    .panel {
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(56, 189, 248, 0.22);
      border-radius: 14px;
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }
    .panel-header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      background: rgba(15, 23, 42, 0.65);
    }
    .panel-title {
      font-size: 12px;
      font-weight: 700;
      color: #7dd3fc;
      letter-spacing: 0.35px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .panel-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 9px;
      -webkit-overflow-scrolling: touch;
    }

    /* Chat Messages */
    .msg {
      padding: 9px 12px;
      border-radius: 14px;
      font-size: 13.5px;
      line-height: 1.48;
      white-space: pre-wrap;
      word-break: break-word;
      max-width: 88%;
    }
    .msg.user {
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.36), rgba(59, 130, 246, 0.24));
      border: 1px solid rgba(96, 165, 250, 0.45);
      align-self: flex-end;
      border-bottom-right-radius: 4px;
    }
    .msg.assistant {
      background: rgba(30, 41, 59, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.22);
      align-self: flex-start;
      border-bottom-left-radius: 4px;
    }
    .meta {
      font-size: 10px;
      color: #94a3b8;
      margin-bottom: 4px;
      font-weight: 600;
    }

    /* Sticky Composer */
    .composer {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 9px 10px;
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(9, 14, 28, 0.96);
    }

    /* Controls */
    .row { display: flex; gap: 6px; align-items: center; }
    input, select, textarea {
      width: 100%;
      background: rgba(2, 6, 23, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 10px;
      color: #f8fafc;
      padding: 9px 11px;
      font-size: 13.5px;
      outline: none;
    }
    input:focus, textarea:focus { border-color: #38bdf8; }
    button {
      cursor: pointer;
      border-radius: 10px;
      border: 1px solid rgba(56, 189, 248, 0.42);
      background: rgba(14, 165, 233, 0.2);
      color: #e0f2fe;
      padding: 8px 11px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    button:hover { background: rgba(14, 165, 233, 0.34); }
    button:active { transform: scale(0.98); }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    button.icon-btn {
      padding: 8px;
      min-width: 36px;
      height: 36px;
    }
    button.primary {
      background: linear-gradient(135deg, #0284c7, #2563eb);
      border-color: rgba(125, 211, 252, 0.55);
      color: #ffffff;
    }
    button.agent-btn {
      border-color: rgba(16, 185, 129, 0.55);
      background: rgba(16, 185, 129, 0.18);
      color: #a7f3d0;
    }
    button.danger {
      border-color: rgba(248, 113, 113, 0.45);
      background: rgba(239, 68, 68, 0.16);
      color: #fca5a5;
    }
    button.listening {
      border-color: rgba(248, 113, 113, 0.85);
      background: rgba(239, 68, 68, 0.35);
      color: #fecaca;
    }

    .skill-item {
      background: rgba(2, 6, 23, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 11px;
      padding: 10px 11px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12px;
    }
    .deck-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
      gap: 7px;
    }

    /* Mobile Bottom Navigation */
    .bottom-nav {
      display: none;
      flex-shrink: 0;
      background: rgba(11, 17, 32, 0.98);
      border-top: 1px solid rgba(56, 189, 248, 0.2);
      padding: 6px 8px calc(6px + env(safe-area-inset-bottom)) 8px;
      gap: 4px;
      z-index: 25;
    }
    .nav-btn {
      flex: 1;
      flex-direction: column;
      gap: 3px;
      padding: 6px 4px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: #94a3b8;
      font-size: 10.5px;
      font-weight: 600;
    }
    .nav-btn.active {
      background: rgba(14, 165, 233, 0.18);
      border-color: rgba(56, 189, 248, 0.4);
      color: #7dd3fc;
    }

    @media (max-width: 860px) {
      .shell {
        grid-template-columns: 1fr;
        padding: 0;
        gap: 0;
      }
      .side-stack {
        display: contents;
      }
      .panel {
        border-radius: 0;
        border: none;
        display: none;
        height: 100%;
      }
      .panel.mobile-active {
        display: flex;
      }
      .bottom-nav {
        display: flex;
      }
      .hide-mobile {
        display: none !important;
      }
      .msg {
        max-width: 92%;
        font-size: 14px;
      }
      .composer {
        padding: 8px 10px;
      }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <div class="brand-icon" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
      </div>
      <div class="brand-text">
        <div class="title">DUCK AI - WEB CHAT</div>
        <div id="auth-label" class="subtitle">Chưa có token Google (mở từ app Desktop hoặc dán token)</div>
      </div>
    </div>
    <div class="top-actions">
      <span id="sync-badge" class="badge">[OFFLINE]</span>
      <button id="btn-sync-now" class="icon-btn" type="button" title="Đồng bộ ngay">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10"></polyline>
          <polyline points="1 20 1 14 7 14"></polyline>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
        </svg>
      </button>
      <button id="btn-toggle-token" class="icon-btn" type="button" title="Cấu hình token">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path>
        </svg>
      </button>
    </div>
  </header>

  <div id="token-box" class="token-bar">
    <input id="inp-token" type="password" placeholder="Dán Google id_token / access_token..." />
    <button id="btn-save-token" class="primary" type="button">Kết Nối</button>
  </div>

  <main class="main-area">
    <div class="shell">
      <!-- TAB 1: CHAT -->
      <section id="panel-chat" class="panel mobile-active">
        <div class="panel-header">
          <div class="panel-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            HỘI THOẠI ĐỒNG BỘ PC
          </div>
          <button id="btn-clear-sync" class="danger" type="button" style="padding:5px 9px;font-size:11px;">Xóa Lịch Sử</button>
        </div>

        <div id="chat-list" class="panel-body"></div>

        <div class="composer">
          <button id="btn-web-ptt" class="icon-btn" type="button" title="Nhấn nói (Ctrl+Space)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
            </svg>
          </button>
          <input id="chat-input" type="text" placeholder="Nhắn tin cho Duck Desktop hoặc /agent..." autocomplete="off" />
          <button id="btn-web-agent" class="agent-btn" type="button" title="Chạy Agent đa bước trên PC">Agent</button>
          <button id="btn-web-send" class="primary icon-btn" type="button" title="Gửi">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>
      </section>

      <div class="side-stack">
        <!-- TAB 2: SKILLS -->
        <section id="panel-skills" class="panel">
          <div class="panel-header">
            <div class="panel-title">KHO SKILL CỘNG ĐỒNG</div>
            <button id="btn-refresh-skills" type="button" style="padding:5px 9px;font-size:11px;">Tải Lại</button>
          </div>
          <div class="panel-body">
            <div class="row">
              <input id="skill-search" type="text" placeholder="Tìm skill theo tên, mô tả..." />
              <button id="btn-search-skills" type="button">Tìm</button>
            </div>
            <div id="skill-list" style="display:flex;flex-direction:column;gap:8px;"></div>
          </div>
        </section>

        <!-- TAB 3: STREAM DECK & VOCAB -->
        <section id="panel-deck" class="panel">
          <div class="panel-header">
            <div class="panel-title">ĐIỀU KHIỂN PC &amp; FLASHCARD</div>
            <button id="btn-cloud-vocab-draw" type="button" style="padding:5px 9px;font-size:11px;">Từ Vựng</button>
          </div>
          <div class="panel-body">
            <div class="deck-grid">
              <button type="button" data-pc-deck="vol_down">Vol -</button>
              <button type="button" data-pc-deck="mute">Mute</button>
              <button type="button" data-pc-deck="vol_up">Vol +</button>
              <button type="button" data-pc-deck="prev">Prev</button>
              <button type="button" data-pc-deck="play_pause">Play/Pause</button>
              <button type="button" data-pc-deck="next">Next</button>
              <button type="button" data-pc-deck="clean_ram">Dọn RAM</button>
              <button type="button" class="danger" data-pc-deck="lock_pc">Khóa PC</button>
            </div>
            <div class="row">
              <input id="inp-cloud-clip" type="text" placeholder="Dán link hoặc văn bản gửi sang PC..." />
            </div>
            <div class="row">
              <button id="btn-cloud-clip" type="button" style="flex:1;">Chép Vào PC</button>
              <button id="btn-cloud-open" type="button" style="flex:1;">Mở Trên PC</button>
            </div>
            <div id="cloud-vocab-box" class="skill-item" style="display:none;"></div>
          </div>
        </section>

        <!-- TAB 4: REMOTE RULES -->
        <section id="panel-rules" class="panel">
          <div class="panel-header">
            <div class="panel-title">TỰ ĐỘNG HÓA PC (RULES)</div>
            <button id="btn-load-remote-rules" type="button" style="padding:5px 9px;font-size:11px;">Tải Rules</button>
          </div>
          <div id="remote-rules-list" class="panel-body">
            <div style="color:#94a3b8;font-size:12px;">Bấm "Tải Rules" để lấy danh sách Automation Rules trên PC và Bật/Tắt hoặc Chạy Ngay từ xa.</div>
          </div>
        </section>
      </div>
    </div>
  </main>

  <nav class="bottom-nav" aria-label="Điều hướng chính">
    <button class="nav-btn active" type="button" data-mobile-tab="panel-chat">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
      <span>Chat</span>
    </button>
    <button class="nav-btn" type="button" data-mobile-tab="panel-skills">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
      <span>Skills</span>
    </button>
    <button class="nav-btn" type="button" data-mobile-tab="panel-deck">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
      <span>PC Deck</span>
    </button>
    <button class="nav-btn" type="button" data-mobile-tab="panel-rules">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
      <span>Rules</span>
    </button>
  </nav>

  <script>
    const TOKEN_KEY = 'duck_web_google_token';
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const queryParams = new URLSearchParams(location.search);
    const incomingToken = hashParams.get('token') || queryParams.get('token');
    if (incomingToken) {
      localStorage.setItem(TOKEN_KEY, incomingToken);
      history.replaceState(null, '', location.pathname);
    }
    let token = localStorage.getItem(TOKEN_KEY) || '';
    let chatEventSource = null;
    let lastChatSig = '';
    let isLoadingChat = false;
    let sseConnected = false;
    const streamingBubbles = new Map();

    const inpToken = document.getElementById('inp-token');
    const tokenBox = document.getElementById('token-box');
    const authLabel = document.getElementById('auth-label');
    const syncBadge = document.getElementById('sync-badge');
    const chatList = document.getElementById('chat-list');
    const chatInput = document.getElementById('chat-input');
    const skillList = document.getElementById('skill-list');
    const remoteRulesList = document.getElementById('remote-rules-list');

    // Mobile tab switcher
    document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-mobile-tab');
        document.querySelectorAll('.panel').forEach((p) => p.classList.remove('mobile-active'));
        document.querySelectorAll('[data-mobile-tab]').forEach((b) => b.classList.remove('active'));
        const panel = document.getElementById(targetId);
        if (panel) panel.classList.add('mobile-active');
        btn.classList.add('active');
        if (targetId === 'panel-chat') {
          chatList.scrollTop = chatList.scrollHeight;
        }
      });
    });

    document.getElementById('btn-toggle-token').onclick = () => {
      tokenBox.style.display = tokenBox.style.display === 'none' ? 'flex' : 'none';
    };

    function updateAuthUi(email) {
      if (token) {
        tokenBox.style.display = 'none';
        syncBadge.className = 'badge ok';
        syncBadge.textContent = sseConnected ? '[SSE LIVE]' : '[SYNCED]';
        authLabel.textContent = email ? email : 'Đã kết nối phiên Google';
      } else {
        tokenBox.style.display = 'flex';
        syncBadge.className = 'badge warn';
        syncBadge.textContent = '[NO TOKEN]';
        authLabel.textContent = 'Mở từ app Desktop hoặc dán Google token';
      }
    }

    async function api(path, opts = {}) {
      const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const res = await fetch(path, Object.assign({}, opts, { headers }));
      let data = {};
      try {
        data = await res.json();
      } catch {
        data = { ok: false, error: 'HTTP ' + res.status };
      }
      data._status = res.status;
      return data;
    }

    function extractRemoteRulesFromText(raw) {
      var text = String(raw || '');
      var tag = '[REMOTE_RULES_JSON:';
      var idx = text.indexOf(tag);
      if (idx === -1) return { displayText: text, rules: null };
      var jsonStart = idx + tag.length;
      var depth = 0;
      var inStr = false;
      var esc = false;
      var jsonEnd = -1;
      for (var i = jsonStart; i < text.length; i++) {
        var ch = text.charAt(i);
        if (inStr) {
          if (esc) esc = false;
          else if (ch === String.fromCharCode(92)) esc = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) {
            jsonEnd = i;
            break;
          }
        }
      }
      if (jsonEnd === -1) return { displayText: text, rules: null };
      var jsonSlice = text.slice(jsonStart, jsonEnd + 1);
      var closeBracketIdx = text.indexOf(']', jsonEnd + 1);
      var tailIdx = closeBracketIdx !== -1 ? closeBracketIdx + 1 : jsonEnd + 1;
      var cleaned = (text.slice(0, idx) + text.slice(tailIdx)).trim();
      try {
        var parsed = JSON.parse(jsonSlice);
        if (Array.isArray(parsed)) {
          return {
            displayText: cleaned || ('[REMOTE RULES] Đã đồng bộ ' + parsed.length + ' Automation Rule.'),
            rules: parsed
          };
        }
      } catch {}
      return { displayText: text, rules: null };
    }

    function renderRemoteRules(rules) {
      if (!remoteRulesList) return;
      remoteRulesList.innerHTML = '';
      if (!rules || rules.length === 0) {
        var empty = document.createElement('div');
        empty.style.cssText = 'color:#94a3b8;font-size:12px;';
        empty.textContent = 'PC hiện chưa có Automation Rule nào.';
        remoteRulesList.appendChild(empty);
        return;
      }
      rules.forEach(function (r) {
        var card = document.createElement('div');
        card.className = 'skill-item';
        var top = document.createElement('div');
        top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;';
        var left = document.createElement('div');
        var title = document.createElement('strong');
        title.textContent = (r.name || r.id) + ' [' + (r.enabled ? 'BẬT' : 'TẮT') + ']';
        title.style.color = r.enabled ? '#6ee7b7' : '#94a3b8';
        left.appendChild(title);

        var actions = document.createElement('div');
        actions.className = 'row';
        actions.style.width = 'auto';

        var toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.textContent = r.enabled ? 'Tắt' : 'Bật';
        toggleBtn.onclick = function () {
          sendChat('/rule_toggle ' + r.id + ' ' + (r.enabled ? 'off' : 'on'));
        };

        var runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.textContent = 'Chạy';
        runBtn.className = 'agent-btn';
        runBtn.onclick = function () {
          sendChat('/rule_run ' + r.id);
        };

        actions.append(toggleBtn, runBtn);
        top.append(left, actions);

        var desc = document.createElement('div');
        desc.style.cssText = 'color:#cbd5e1;font-size:11.5px;';
        desc.textContent = 'Trigger: ' + (r.trigger_type || '') + ' (' + (r.trigger_value || '') + ') -> ' + (r.action_target || '');
        card.append(top, desc);
        remoteRulesList.appendChild(card);
      });
    }

    function renderMessages(items, force = false) {
      const list = Array.isArray(items) ? items : [];
      const sig = list.map((m) => (m.msg_id || '') + ':' + (m.created_at_ms || '') + ':' + String(m.content || '').length).join('|');
      if (!force && sig === lastChatSig) {
        return;
      }
      const wasNearBottom = (chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight) < 90;
      lastChatSig = sig;
      chatList.innerHTML = '';
      if (list.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:#64748b;font-size:12.5px;text-align:center;margin-top:24px;';
        empty.textContent = 'Chưa có tin nhắn đồng bộ. Nhắn tin bên dưới để trao đổi trực tiếp với Duck Desktop.';
        chatList.appendChild(empty);
        return;
      }
      var latestRules = null;
      list.forEach((m) => {
        var extracted = extractRemoteRulesFromText(m.content);
        if (extracted.rules) latestRules = extracted.rules;
        const div = document.createElement('div');
        div.className = 'msg ' + (m.role === 'assistant' ? 'assistant' : 'user');
        const meta = document.createElement('div');
        meta.className = 'meta';
        const timeStr = new Date(m.created_at_ms || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        meta.textContent = '[' + String(m.source || 'desktop').toUpperCase() + '] ' + (m.role === 'assistant' ? 'Duck AI' : 'Bạn') + ' · ' + timeStr;
        const body = document.createElement('div');
        body.textContent = extracted.displayText;
        div.append(meta, body);
        chatList.appendChild(div);
      });
      // Re-attach any active streaming bubbles at the bottom
      streamingBubbles.forEach((entry) => {
        chatList.appendChild(entry.div);
      });
      if (latestRules) renderRemoteRules(latestRules);
      if (wasNearBottom || force) {
        chatList.scrollTop = chatList.scrollHeight;
      }
    }

    function renderStreamChunk(payload) {
      const sid = payload.stream_id || 'live';
      let entry = streamingBubbles.get(sid);
      if (!entry) {
        const div = document.createElement('div');
        div.className = 'msg assistant';
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = '[DESKTOP LIVE] Duck AI · đang trả lời...';
        const body = document.createElement('div');
        body.textContent = '';
        div.append(meta, body);
        chatList.appendChild(div);
        entry = { div, meta, body, text: '' };
        streamingBubbles.set(sid, entry);
      }
      if (payload.token) {
        entry.text += payload.token;
        entry.body.textContent = entry.text;
        chatList.scrollTop = chatList.scrollHeight;
      }
      if (payload.done) {
        entry.meta.textContent = '[DESKTOP] Duck AI · vừa xong';
        streamingBubbles.delete(sid);
        setTimeout(() => loadChat(true), 350);
      }
    }

    function connectChatStream() {
      if (chatEventSource) {
        chatEventSource.close();
        chatEventSource = null;
      }
      if (!token) return;
      chatEventSource = new EventSource('/api/chat/stream?token=' + encodeURIComponent(token));
      chatEventSource.addEventListener('ready', () => {
        sseConnected = true;
        syncBadge.className = 'badge ok';
        syncBadge.textContent = '[SSE LIVE]';
      });
      chatEventSource.addEventListener('chunk', (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          renderStreamChunk(payload);
        } catch {}
      });
      chatEventSource.addEventListener('message', () => {
        streamingBubbles.clear();
        loadChat(true);
      });
      chatEventSource.addEventListener('cleared', () => {
        streamingBubbles.clear();
        lastChatSig = '';
        renderMessages([], true);
      });
      chatEventSource.onerror = () => {
        sseConnected = false;
        syncBadge.className = 'badge warn';
        syncBadge.textContent = '[RECONNECTING]';
      };
    }

    async function loadChat(force = false) {
      if (!token || isLoadingChat) return;
      isLoadingChat = true;
      try {
        const data = await api('/api/chat');
        if (data.ok) {
          updateAuthUi(data.email || '');
          renderMessages(data.items || [], force);
          if (!chatEventSource) connectChatStream();
        } else if (data._status === 401) {
          if (chatEventSource) { chatEventSource.close(); chatEventSource = null; }
          sseConnected = false;
          localStorage.removeItem(TOKEN_KEY);
          token = '';
          updateAuthUi('');
          syncBadge.className = 'badge err';
          syncBadge.textContent = '[TOKEN EXPIRED]';
          authLabel.textContent = data.error || 'Token hết hạn. Hãy bấm lại "Mở Web Chat" từ app Desktop.';
        } else {
          // Transient 500/503/cold-start: keep token intact and retry automatically
          syncBadge.className = 'badge warn';
          syncBadge.textContent = '[RETRYING]';
        }
      } catch {
        syncBadge.className = 'badge warn';
        syncBadge.textContent = '[OFFLINE]';
      } finally {
        isLoadingChat = false;
      }
    }

    async function sendChat(text) {
      const clean = (text || '').trim();
      if (!clean || !token) return;
      chatInput.value = '';
      const msgId = 'web_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      try {
        const res = await api('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            msg_id: msgId,
            role: 'user',
            content: clean,
            source: 'web',
            created_at_ms: Date.now()
          })
        });
        if (!res.ok && res._status === 401) {
          syncBadge.className = 'badge err';
          syncBadge.textContent = '[TOKEN EXPIRED]';
          return;
        }
        await loadChat(true);
      } catch {
        syncBadge.className = 'badge err';
        syncBadge.textContent = '[SEND ERROR]';
      }
    }

    async function loadSkills() {
      if (!token) return;
      const q = document.getElementById('skill-search').value.trim();
      try {
        const data = await api('/api/skills?q=' + encodeURIComponent(q));
        skillList.innerHTML = '';
        if (!data.ok) {
          skillList.textContent = data.error || 'Lỗi tải danh sách.';
          return;
        }
        (data.items || []).forEach((s) => {
          const card = document.createElement('div');
          card.className = 'skill-item';
          const top = document.createElement('div');
          top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
          const title = document.createElement('strong');
          title.textContent = s.name + ' (' + s.language + ' v' + (s.version || 1) + ')';
          const starBtn = document.createElement('button');
          starBtn.type = 'button';
          starBtn.textContent = 'Star (' + (s.stars || 0) + ')';
          starBtn.onclick = async () => {
            await api('/api/skills/' + encodeURIComponent(s.skill_key) + '/star', { method: 'POST', body: '{}' });
            await loadSkills();
          };
          top.append(title, starBtn);
          const desc = document.createElement('div');
          desc.style.color = '#cbd5e1';
          desc.textContent = s.description || s.id;
          const meta = document.createElement('div');
          meta.style.cssText = 'font-size:10.5px;color:#94a3b8;';
          meta.textContent = 'Tác giả: ' + (s.author_name || s.author_email || 'Community') + ' | Lượt tải: ' + (s.downloads || 0);
          card.append(top, desc, meta);
          skillList.appendChild(card);
        });
      } catch {}
    }

    document.getElementById('btn-save-token').onclick = () => {
      token = inpToken.value.trim();
      if (token) localStorage.setItem(TOKEN_KEY, token);
      updateAuthUi('');
      loadChat(true);
      loadSkills();
    };
    document.getElementById('btn-sync-now').onclick = () => { loadChat(true); loadSkills(); };
    document.getElementById('btn-clear-sync').onclick = async () => {
      if (!token) return;
      await api('/api/chat', { method: 'DELETE' });
      lastChatSig = '';
      await loadChat(true);
    };
    document.getElementById('btn-web-send').onclick = () => sendChat(chatInput.value);
    document.getElementById('btn-web-agent').onclick = () => {
      var goal = (chatInput.value || '').trim();
      if (!goal) return;
      sendChat(goal.indexOf('/agent') === 0 ? goal : '/agent ' + goal);
    };
    document.getElementById('btn-load-remote-rules').onclick = () => {
      sendChat('/rules');
    };
    document.querySelectorAll('[data-pc-deck]').forEach((btn) => {
      btn.onclick = () => sendChat('/pc_deck ' + btn.getAttribute('data-pc-deck'));
    });
    document.getElementById('btn-cloud-clip').onclick = () => {
      var v = (document.getElementById('inp-cloud-clip').value || '').trim();
      if (v) sendChat('/pc_deck clip:' + v);
    };
    document.getElementById('btn-cloud-open').onclick = () => {
      var v = (document.getElementById('inp-cloud-clip').value || '').trim();
      if (v) sendChat('/pc_deck open:' + v);
    };
    document.getElementById('btn-cloud-vocab-draw').onclick = async () => {
      try {
        var res = await fetch('/api/vocab/random').then((r) => r.json());
        var box = document.getElementById('cloud-vocab-box');
        if (res && res.ok && res.item && box) {
          box.style.display = 'flex';
          box.textContent =
            '[' + (res.item.level || 'B2') + '] ' + res.item.word + ' ' + (res.item.phonetic || '') +
            ' — ' + (res.item.meaning_vi || res.item.definition_en || '') +
            (res.item.example_en ? (' | VD: ' + res.item.example_en) : '');
        }
      } catch {}
    };
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendChat(chatInput.value);
    });
    document.getElementById('btn-refresh-skills').onclick = loadSkills;
    document.getElementById('btn-search-skills').onclick = loadSkills;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const pttBtn = document.getElementById('btn-web-ptt');
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = true;
      let active = false;
      rec.onresult = (ev) => {
        let txt = '';
        for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
        chatInput.value = txt;
        if (ev.results[ev.results.length - 1].isFinal) {
          active = false;
          pttBtn.classList.remove('listening');
          sendChat(txt);
        }
      };
      rec.onerror = () => { active = false; pttBtn.classList.remove('listening'); };
      rec.onend = () => { active = false; pttBtn.classList.remove('listening'); };
      const toggleMic = () => {
        if (active) { rec.stop(); return; }
        active = true;
        pttBtn.classList.add('listening');
        rec.start();
      };
      pttBtn.onclick = toggleMic;
      window.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); toggleMic(); }
      });
    } else {
      pttBtn.disabled = true;
      pttBtn.title = 'Trình duyệt không hỗ trợ Web Speech API';
    }

    updateAuthUi('');
    if (token) {
      loadChat(true);
      loadSkills();
    }
    setInterval(() => { if (token) loadChat(false); }, 4000);
  </script>
</body>
</html>`;
