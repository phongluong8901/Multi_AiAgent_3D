export const webCompanionHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#070d1a" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <title>Duck AI - Web Chat Sync</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    @keyframes pulseDot {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.45); opacity: 0.45; }
    }
    @keyframes blinkCur {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0.12; }
    }
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: radial-gradient(circle at 18% 0%, #0f1f3d 0%, #070d1a 52%, #050914 100%);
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
      background: rgba(9, 15, 30, 0.92);
      border-bottom: 1px solid rgba(56, 189, 248, 0.22);
      backdrop-filter: blur(18px);
      z-index: 20;
    }
    .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .brand-icon {
      width: 34px;
      height: 34px;
      border-radius: 11px;
      background: linear-gradient(135deg, rgba(14, 165, 233, 0.32), rgba(99, 102, 241, 0.34));
      border: 1px solid rgba(125, 211, 252, 0.45);
      box-shadow: 0 0 16px rgba(56, 189, 248, 0.2);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #bae6fd;
      flex-shrink: 0;
    }
    .brand-text { min-width: 0; }
    .title {
      font-size: 14px;
      font-weight: 700;
      color: #f0f9ff;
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
    .top-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }

    .badge {
      font-size: 10px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(30, 41, 59, 0.85);
      color: #cbd5e1;
      white-space: nowrap;
    }
    .badge.ok { border-color: rgba(52, 211, 153, 0.55); color: #6ee7b7; background: rgba(16, 185, 129, 0.16); }
    .badge.warn { border-color: rgba(251, 191, 36, 0.55); color: #fde68a; background: rgba(245, 158, 11, 0.16); }
    .badge.err { border-color: rgba(248, 113, 113, 0.55); color: #fca5a5; background: rgba(239, 68, 68, 0.16); }

    /* Token Banner */
    .token-bar {
      flex-shrink: 0;
      display: flex;
      gap: 8px;
      padding: 9px 14px;
      background: rgba(15, 23, 42, 0.96);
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
      width: min(1140px, 100%);
      height: 100%;
      display: grid;
      grid-template-columns: 1.45fr 1fr;
      gap: 14px;
      padding: 14px;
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
      background: rgba(13, 21, 39, 0.84);
      border: 1px solid rgba(56, 189, 248, 0.2);
      border-radius: 16px;
      box-shadow: 0 12px 32px rgba(2, 6, 23, 0.45);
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
      padding: 11px 14px;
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
      gap: 7px;
    }
    .panel-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      -webkit-overflow-scrolling: touch;
    }

    /* Chat Messages */
    .msg {
      padding: 10px 13px;
      border-radius: 16px;
      font-size: 13.5px;
      line-height: 1.54;
      word-break: break-word;
      max-width: 86%;
      animation: fadeUp 0.18s ease-out;
    }
    .msg.user {
      background: linear-gradient(135deg, #1d4ed8, #2563eb);
      border: 1px solid rgba(147, 197, 253, 0.42);
      color: #f8fafc;
      align-self: flex-end;
      border-bottom-right-radius: 5px;
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.26);
    }
    .msg.assistant {
      background: rgba(24, 34, 56, 0.92);
      border: 1px solid rgba(148, 163, 184, 0.22);
      color: #e2e8f0;
      align-self: flex-start;
      border-bottom-left-radius: 5px;
      box-shadow: 0 6px 18px rgba(2, 6, 23, 0.35);
    }
    .msg.live {
      border-color: rgba(56, 189, 248, 0.5);
      box-shadow: 0 0 22px rgba(56, 189, 248, 0.14);
    }
    .meta {
      font-size: 10px;
      color: rgba(226, 232, 240, 0.7);
      margin-bottom: 5px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .msg.assistant .meta { color: #94a3b8; }
    .msg-body { white-space: pre-wrap; }
    .msg-body code {
      background: rgba(2, 6, 23, 0.65);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 5px;
      padding: 1px 5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      color: #7dd3fc;
    }
    .msg-body pre {
      margin: 7px 0;
      padding: 9px 11px;
      border-radius: 9px;
      background: rgba(2, 6, 23, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.22);
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      line-height: 1.45;
      color: #cbd5e1;
      white-space: pre;
    }
    .msg-body pre code {
      background: transparent;
      border: none;
      padding: 0;
      color: inherit;
    }
    .msg-body a { color: #38bdf8; text-decoration: underline; }
    .stream-cursor {
      display: inline-block;
      width: 2px;
      height: 14px;
      margin-left: 3px;
      vertical-align: -2px;
      background: #38bdf8;
      border-radius: 2px;
      animation: blinkCur 0.85s infinite;
    }

    /* Live Phase Status Bar (matches Local Duck Workspace) */
    .phase-bar {
      flex-shrink: 0;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 12px;
      background: rgba(14, 165, 233, 0.12);
      border-top: 1px solid rgba(56, 189, 248, 0.28);
      font-size: 11.5px;
      color: #bae6fd;
    }
    .phase-bar.active { display: flex; }
    .phase-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .phase-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 10px #38bdf8;
      flex-shrink: 0;
      animation: pulseDot 1.15s infinite ease-in-out;
    }
    .phase-text {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 500;
    }
    .phase-timer {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: #7dd3fc;
      flex-shrink: 0;
    }

    /* Quick Prompt Chips */
    .chips-row {
      flex-shrink: 0;
      display: flex;
      gap: 6px;
      padding: 6px 12px;
      overflow-x: auto;
      border-top: 1px solid rgba(148, 163, 184, 0.12);
      background: rgba(9, 14, 28, 0.85);
    }
    .chips-row::-webkit-scrollbar { display: none; }
    .chip {
      flex-shrink: 0;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid rgba(56, 189, 248, 0.35);
      background: rgba(14, 165, 233, 0.14);
      color: #bae6fd;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }

    /* Sticky Composer */
    .composer {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 10px 12px;
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(8, 13, 26, 0.96);
    }

    /* Controls */
    .row { display: flex; gap: 6px; align-items: center; }
    input, select, textarea {
      width: 100%;
      background: rgba(2, 6, 23, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 11px;
      color: #f8fafc;
      padding: 9px 12px;
      font-size: 13.5px;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    input:focus, textarea:focus {
      border-color: #38bdf8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.18);
    }
    button {
      cursor: pointer;
      border-radius: 11px;
      border: 1px solid rgba(56, 189, 248, 0.4);
      background: rgba(14, 165, 233, 0.18);
      color: #e0f2fe;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
    }
    button:hover { background: rgba(14, 165, 233, 0.32); }
    button:active { transform: scale(0.97); }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    button.icon-btn { padding: 8px; min-width: 38px; height: 38px; }
    button.primary {
      background: linear-gradient(135deg, #0284c7, #2563eb);
      border-color: rgba(125, 211, 252, 0.55);
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(37, 99, 235, 0.32);
    }
    button.agent-btn {
      border-color: rgba(16, 185, 129, 0.55);
      background: rgba(16, 185, 129, 0.18);
      color: #a7f3d0;
    }
    button.danger {
      border-color: rgba(248, 113, 113, 0.45);
      background: rgba(239, 68, 68, 0.15);
      color: #fca5a5;
    }
    button.listening {
      position: relative;
      border-color: rgba(244, 63, 94, 0.95);
      background: linear-gradient(135deg, #e11d48, #db2777);
      color: #ffffff;
      box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.65);
      animation: web-mic-pulse 1.35s ease-out infinite;
    }
    @keyframes web-mic-pulse {
      0% { box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.7); }
      70% { box-shadow: 0 0 0 12px rgba(244, 63, 94, 0); }
      100% { box-shadow: 0 0 0 0 rgba(244, 63, 94, 0); }
    }
    .web-voice-hud {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      margin: 0 12px 6px 12px;
      border-radius: 12px;
      border: 1px solid rgba(244, 63, 94, 0.48);
      background: linear-gradient(135deg, rgba(136, 19, 55, 0.42), rgba(30, 41, 59, 0.92));
      box-shadow: 0 8px 22px rgba(2, 6, 23, 0.45);
      font-size: 12px;
      color: #ffe4e6;
    }
    .web-voice-hud.active { display: flex; }
    .web-voice-hud-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .web-voice-eq {
      display: inline-flex;
      align-items: flex-end;
      gap: 2.5px;
      height: 16px;
      flex-shrink: 0;
    }
    .web-voice-eq span {
      display: block;
      width: 3px;
      height: 4px;
      border-radius: 999px;
      background: #fb7185;
      animation: web-eq-bar 0.85s ease-in-out infinite;
    }
    .web-voice-eq span:nth-child(2) { animation-delay: 0.14s; background: #f472b6; }
    .web-voice-eq span:nth-child(3) { animation-delay: 0.28s; background: #38bdf8; }
    .web-voice-eq span:nth-child(4) { animation-delay: 0.42s; background: #f472b6; }
    .web-voice-eq span:nth-child(5) { animation-delay: 0.56s; background: #fb7185; }
    @keyframes web-eq-bar {
      0%, 100% { height: 4px; opacity: 0.65; }
      50% { height: 15px; opacity: 1; }
    }
    .web-voice-hud-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: #f8fafc;
      font-weight: 500;
    }
    .web-voice-hud-timer {
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: #fda4af;
      flex-shrink: 0;
    }
    .web-voice-hud-actions {
      display: inline-flex;
      gap: 5px;
      flex-shrink: 0;
    }
    .web-voice-hud-actions button {
      padding: 4px 9px;
      font-size: 11px;
      border-radius: 8px;
    }
    .web-mic-banner {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 9px 12px;
      margin: 0 12px 6px 12px;
      border-radius: 12px;
      border: 1px solid rgba(251, 191, 36, 0.45);
      background: rgba(120, 53, 15, 0.28);
      color: #fef3c7;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .web-mic-banner.active { display: flex; }
    .web-mic-banner-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-weight: 600;
      color: #fde68a;
    }
    .web-mic-banner-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .web-mic-banner-actions button {
      padding: 4px 9px;
      font-size: 11px;
      border-radius: 8px;
    }

    .skill-item {
      background: rgba(2, 6, 23, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 12px;
      padding: 10px 12px;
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
      background: rgba(9, 15, 30, 0.98);
      border-top: 1px solid rgba(56, 189, 248, 0.22);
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
      .shell { grid-template-columns: 1fr; padding: 0; gap: 0; }
      .side-stack { display: contents; }
      .panel { border-radius: 0; border: none; display: none; height: 100%; box-shadow: none; }
      .panel.mobile-active { display: flex; }
      .bottom-nav { display: flex; }
      .msg { max-width: 92%; font-size: 14px; }
      .composer { padding: 8px 10px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <div class="brand-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
          <button id="btn-clear-sync" class="danger" type="button" style="padding:5px 10px;font-size:11px;">Xóa Lịch Sử</button>
        </div>

        <div id="chat-list" class="panel-body"></div>

        <div id="live-phase-bar" class="phase-bar">
          <div class="phase-left">
            <span class="phase-dot"></span>
            <span id="live-phase-text" class="phase-text">Đang xử lý...</span>
          </div>
          <span id="live-phase-timer" class="phase-timer">0.0s</span>
        </div>

        <div class="chips-row">
          <button class="chip" type="button" data-quick-prompt="các tiến trình nào đang chạy">Tiến trình PC</button>
          <button class="chip" type="button" data-quick-prompt="kiểm tra dung lượng máy">Dung lượng máy</button>
          <button class="chip" type="button" data-quick-prompt="ping google.com và kiểm tra ipconfig">Kiểm tra mạng</button>
          <button class="chip" type="button" data-quick-prompt="mở agent chrome cổng 9222 rồi liệt kê danh sách tab">Chrome 9222</button>
        </div>

        <div id="web-mic-banner" class="web-mic-banner" aria-live="polite">
          <div class="web-mic-banner-head">
            <span id="web-mic-banner-title">Kiểm tra quyền Micro</span>
            <button id="btn-web-mic-banner-close" class="danger" type="button" style="padding:2px 7px;font-size:10.5px;">Đóng</button>
          </div>
          <div id="web-mic-banner-desc"></div>
          <div id="web-mic-banner-actions" class="web-mic-banner-actions"></div>
        </div>

        <div id="web-voice-hud" class="web-voice-hud" aria-live="polite">
          <div class="web-voice-hud-left">
            <div class="web-voice-eq" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
            <span id="web-voice-hud-text" class="web-voice-hud-text">Đang lắng nghe... hãy nói tự nhiên</span>
            <span id="web-voice-hud-timer" class="web-voice-hud-timer">00:00</span>
          </div>
          <div class="web-voice-hud-actions">
            <button id="btn-web-voice-send" class="primary" type="button">Gửi</button>
            <button id="btn-web-voice-cancel" class="danger" type="button">Hủy</button>
          </div>
        </div>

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
            <button id="btn-refresh-skills" type="button" style="padding:5px 10px;font-size:11px;">Tải Lại</button>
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
            <button id="btn-cloud-vocab-draw" type="button" style="padding:5px 10px;font-size:11px;">Từ Vựng</button>
          </div>
          <div class="panel-body">
            <div class="deck-grid">
              <button type="button" data-pc-deck="vol_down">Vol -</button>
              <button type="button" data-pc-deck="mute">Mute</button>
              <button type="button" data-pc-deck="vol_up">Vol +</button>
              <button type="button" data-pc-deck="prev">Prev</button>
              <button type="button" data-pc-deck="play_pause">Play/Pause</button>
              <button type="button" data-pc-deck="next">Next</button>
              <button type="button" data-pc-deck="brightness_down">Độ Sáng -</button>
              <button type="button" data-pc-deck="brightness_up">Độ Sáng +</button>
              <button type="button" data-pc-deck="clean_ram">Dọn RAM</button>
              <button type="button" data-pc-deck="show_desktop">Hiện Desktop</button>
              <button type="button" data-pc-deck="pull_clip">Lấy Clipboard</button>
              <button type="button" class="danger" data-pc-deck="lock_pc">Khóa PC</button>
            </div>
            <div class="row">
              <input id="inp-cloud-clip" type="text" placeholder="Dán link hoặc văn bản gửi sang PC..." />
            </div>
            <div class="row">
              <button id="btn-cloud-clip" type="button" style="flex:1;">Chép Vào PC</button>
              <button id="btn-cloud-open" type="button" style="flex:1;">Mở Trên PC</button>
            </div>
            <div id="cloud-vocab-box" class="skill-item" style="display:none;cursor:pointer;"></div>
          </div>
        </section>

        <!-- TAB 4: REMOTE RULES -->
        <section id="panel-rules" class="panel">
          <div class="panel-header">
            <div class="panel-title">TỰ ĐỘNG HÓA PC (RULES)</div>
            <button id="btn-load-remote-rules" type="button" style="padding:5px 10px;font-size:11px;">Tải Rules</button>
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
    const incomingPairCode = (queryParams.get('pair') || hashParams.get('pair') || '').trim();
    if (incomingToken) {
      localStorage.setItem(TOKEN_KEY, incomingToken);
      history.replaceState(null, '', location.pathname);
    }
    let token = localStorage.getItem(TOKEN_KEY) || '';
    let chatEventSource = null;
    let lastChatSig = '';
    let isLoadingChat = false;
    let sseConnected = false;
    let phaseStartedAt = 0;
    let phaseTimerId = null;
    let phaseAutoHideId = null;
    const streamingBubbles = new Map();
    const completedStreamIds = new Set();

    const inpToken = document.getElementById('inp-token');
    const tokenBox = document.getElementById('token-box');
    const authLabel = document.getElementById('auth-label');
    const syncBadge = document.getElementById('sync-badge');
    const chatList = document.getElementById('chat-list');
    const chatInput = document.getElementById('chat-input');
    const skillList = document.getElementById('skill-list');
    const remoteRulesList = document.getElementById('remote-rules-list');
    const livePhaseBar = document.getElementById('live-phase-bar');
    const livePhaseText = document.getElementById('live-phase-text');
    const livePhaseTimer = document.getElementById('live-phase-timer');

    function showLivePhase(label) {
      if (!livePhaseBar || !livePhaseText) return;
      livePhaseText.textContent = label || 'Đang xử lý...';
      if (!livePhaseBar.classList.contains('active')) {
        livePhaseBar.classList.add('active');
        phaseStartedAt = Date.now();
        if (livePhaseTimer) livePhaseTimer.textContent = '0.0s';
        if (phaseTimerId) clearInterval(phaseTimerId);
        phaseTimerId = setInterval(() => {
          if (livePhaseTimer) {
            livePhaseTimer.textContent = ((Date.now() - phaseStartedAt) / 1000).toFixed(1) + 's';
          }
        }, 100);
      }
      if (phaseAutoHideId) clearTimeout(phaseAutoHideId);
      phaseAutoHideId = setTimeout(() => hideLivePhase(), 45000);
    }

    function hideLivePhase() {
      if (livePhaseBar) livePhaseBar.classList.remove('active');
      if (phaseTimerId) { clearInterval(phaseTimerId); phaseTimerId = null; }
      if (phaseAutoHideId) { clearTimeout(phaseAutoHideId); phaseAutoHideId = null; }
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderMarkdownLite(raw) {
      var safe = escapeHtml(raw);
      var codeBlocks = [];
      safe = safe.replace(/\`\`\`[a-zA-Z0-9_-]*\\n?([\\s\\S]*?)\`\`\`/g, function (_, code) {
        var idx = codeBlocks.length;
        codeBlocks.push('<pre><code>' + code.trim() + '</code></pre>');
        return '@@CODEBLOCK_' + idx + '@@';
      });
      safe = safe.replace(/\`([^\`\\n]+)\`/g, '<code>$1</code>');
      safe = safe.replace(/\\*\\*([^\\*\\n]+)\\*\\*/g, '<strong>$1</strong>');
      safe = safe.replace(/(https?:\\/\\/[^\\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
      codeBlocks.forEach(function (html, idx) {
        safe = safe.replace('@@CODEBLOCK_' + idx + '@@', html);
      });
      return safe;
    }

    // Mobile tab switcher
    document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-mobile-tab');
        document.querySelectorAll('.panel').forEach((p) => p.classList.remove('mobile-active'));
        document.querySelectorAll('[data-mobile-tab]').forEach((b) => b.classList.remove('active'));
        const panel = document.getElementById(targetId);
        if (panel) panel.classList.add('mobile-active');
        btn.classList.add('active');
        if (targetId === 'panel-chat') chatList.scrollTop = chatList.scrollHeight;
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
      try { data = await res.json(); } catch { data = { ok: false, error: 'HTTP ' + res.status }; }
      data._status = res.status;
      return data;
    }

    function extractRemoteRulesFromText(raw) {
      var text = String(raw || '');
      var tag = '[REMOTE_RULES_JSON:';
      var idx = text.indexOf(tag);
      if (idx === -1) return { displayText: text, rules: null };
      var jsonStart = idx + tag.length;
      var depth = 0, inStr = false, esc = false, jsonEnd = -1;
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
        else if (ch === ']') { depth--; if (depth === 0) { jsonEnd = i; break; } }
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
        toggleBtn.onclick = function () { sendChat('/rule_toggle ' + r.id + ' ' + (r.enabled ? 'off' : 'on')); };

        var runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.textContent = 'Chạy';
        runBtn.className = 'agent-btn';
        runBtn.onclick = function () { sendChat('/rule_run ' + r.id); };

        actions.append(toggleBtn, runBtn);
        top.append(left, actions);

        var desc = document.createElement('div');
        desc.style.cssText = 'color:#cbd5e1;font-size:11.5px;';
        desc.textContent = 'Trigger: ' + (r.trigger_type || '') + ' (' + (r.trigger_value || '') + ') -> ' + (r.action_target || '');
        card.append(top, desc);
        remoteRulesList.appendChild(card);
      });
    }

    function dedupeMessages(items) {
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var cur = items[i];
        var prev = out.length > 0 ? out[out.length - 1] : null;
        if (
          prev &&
          prev.role === 'user' &&
          cur.role === 'user' &&
          String(prev.content || '').trim() === String(cur.content || '').trim() &&
          Math.abs(Number(cur.created_at_ms || 0) - Number(prev.created_at_ms || 0)) < 15000
        ) {
          continue;
        }
        out.push(cur);
      }
      return out;
    }

    function renderMessages(items, force = false) {
      const list = dedupeMessages(Array.isArray(items) ? items : []);
      const sig = list.map((m) => (m.msg_id || '') + ':' + (m.created_at_ms || '') + ':' + String(m.content || '').length).join('|');
      if (!force && sig === lastChatSig) return;

      const wasNearBottom = (chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight) < 100;
      lastChatSig = sig;
      chatList.innerHTML = '';
      if (list.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:#64748b;font-size:12.5px;text-align:center;margin-top:28px;';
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
        body.className = 'msg-body';
        body.innerHTML = renderMarkdownLite(extracted.displayText);
        div.append(meta, body);
        chatList.appendChild(div);
      });
      streamingBubbles.forEach((entry) => {
        chatList.appendChild(entry.div);
      });
      if (latestRules) renderRemoteRules(latestRules);
      if (wasNearBottom || force) chatList.scrollTop = chatList.scrollHeight;
    }

    function clearAllStreamingBubbles() {
      streamingBubbles.forEach((entry, sid) => {
        completedStreamIds.add(sid);
        if (entry.div && entry.div.parentNode) entry.div.parentNode.removeChild(entry.div);
      });
      streamingBubbles.clear();
    }

    function renderStreamChunk(payload) {
      const sid = String(payload.stream_id || 'live');
      if (payload.done) {
        completedStreamIds.add(sid);
        const existing = streamingBubbles.get(sid);
        if (existing && existing.div && existing.div.parentNode) {
          existing.div.parentNode.removeChild(existing.div);
        }
        streamingBubbles.delete(sid);
        hideLivePhase();
        setTimeout(() => loadChat(true), 200);
        return;
      }
      if (completedStreamIds.has(sid)) return;

      const rawTok = String(payload.token || '');
      if (rawTok.startsWith('__PHASE__:')) {
        try {
          const info = JSON.parse(rawTok.slice(10));
          const label = '[' + (info.phase || 'AI') + '] ' + (info.detail || 'Đang xử lý...');
          showLivePhase(label);
        } catch {}
        return;
      }

      const isFullReplace = rawTok.startsWith('__FULL__:');
      const cleanText = isFullReplace ? rawTok.slice(9) : rawTok;
      if (!cleanText) return;

      showLivePhase('[STREAM] Duck AI đang phản hồi trực tiếp...');
      let entry = streamingBubbles.get(sid);
      if (!entry) {
        const div = document.createElement('div');
        div.className = 'msg assistant live';
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = '[DESKTOP LIVE] Duck AI · đang trả lời...';
        const body = document.createElement('div');
        body.className = 'msg-body';
        div.append(meta, body);
        chatList.appendChild(div);
        entry = { div, meta, body, text: '' };
        streamingBubbles.set(sid, entry);
      }
      entry.text = isFullReplace ? cleanText : (entry.text + cleanText);
      entry.body.innerHTML = renderMarkdownLite(entry.text) + '<span class="stream-cursor"></span>';
      chatList.scrollTop = chatList.scrollHeight;
    }

    function connectChatStream() {
      if (chatEventSource) { chatEventSource.close(); chatEventSource = null; }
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
      chatEventSource.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.role === 'assistant') {
            clearAllStreamingBubbles();
            hideLivePhase();
          }
        } catch {
          clearAllStreamingBubbles();
        }
        loadChat(true);
      });
      chatEventSource.addEventListener('cleared', () => {
        clearAllStreamingBubbles();
        hideLivePhase();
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
      if (!clean) return;
      if (!token) {
        tokenBox.style.display = 'flex';
        syncBadge.className = 'badge warn';
        syncBadge.textContent = '[CHƯA ĐĂNG NHẬP]';
        authLabel.textContent = 'Chưa đăng nhập! Quét mã QR từ PC (tab Mobile QR Deck) để tự kết nối.';
        return;
      }
      chatInput.value = '';

      // Optimistic user bubble + immediate live phase bar so UI feels instant
      const optDiv = document.createElement('div');
      optDiv.className = 'msg user';
      const optMeta = document.createElement('div');
      optMeta.className = 'meta';
      optMeta.textContent = '[WEB] Bạn · đang gửi...';
      const optBody = document.createElement('div');
      optBody.className = 'msg-body';
      optBody.innerHTML = renderMarkdownLite(clean);
      optDiv.append(optMeta, optBody);
      chatList.appendChild(optDiv);
      chatList.scrollTop = chatList.scrollHeight;
      showLivePhase('[WEB -> PC] Đã gửi lệnh, đang chờ Duck Desktop xử lý...');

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
          hideLivePhase();
          syncBadge.className = 'badge err';
          syncBadge.textContent = '[TOKEN EXPIRED]';
          return;
        }
        await loadChat(true);
      } catch {
        hideLivePhase();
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
      clearAllStreamingBubbles();
      hideLivePhase();
      lastChatSig = '';
      await loadChat(true);
    };
    document.getElementById('btn-web-send').onclick = () => sendChat(chatInput.value);
    document.getElementById('btn-web-agent').onclick = () => {
      var goal = (chatInput.value || '').trim();
      if (!goal) return;
      sendChat(goal.indexOf('/agent') === 0 ? goal : '/agent ' + goal);
    };
    document.getElementById('btn-load-remote-rules').onclick = () => sendChat('/rules');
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
    document.querySelectorAll('[data-quick-prompt]').forEach((chip) => {
      chip.onclick = () => sendChat(chip.getAttribute('data-quick-prompt'));
    });
    document.getElementById('btn-cloud-vocab-draw').onclick = async () => {
      try {
        var res = await fetch('/api/vocab/random').then((r) => r.json());
        var box = document.getElementById('cloud-vocab-box');
        if (res && res.ok && res.item && box) {
          var item = res.item;
          box.style.display = 'flex';
          box.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
              '<strong style="font-size:15px;color:#f8fafc;">' + escapeHtml(item.word || '') + '</strong>' +
              '<span class="badge ok">' + escapeHtml(item.level || 'B2') + '</span>' +
            '</div>' +
            '<div style="font-size:11.5px;color:#7dd3fc;font-family:ui-monospace,monospace;">' + escapeHtml(item.phonetic || '') + '</div>' +
            '<div style="font-size:13px;color:#6ee7b7;font-weight:600;">' + escapeHtml(item.meaning_vi || item.definition_en || '') + '</div>' +
            (item.example_en ? ('<div style="font-size:11.5px;color:#cbd5e1;font-style:italic;">VD: ' + escapeHtml(item.example_en) + '</div>') : '') +
            '<div class="row" style="margin-top:4px;"><button type="button" id="btn-cloud-vocab-tts" style="padding:5px 10px;font-size:11px;">Đọc Phát Âm</button></div>';
          var ttsBtn = document.getElementById('btn-cloud-vocab-tts');
          if (ttsBtn) {
            ttsBtn.onclick = function (ev) {
              ev.stopPropagation();
              if (!window.speechSynthesis || !item.word) return;
              window.speechSynthesis.cancel();
              var u = new SpeechSynthesisUtterance(item.word);
              u.lang = 'en-US'; u.rate = 0.92;
              window.speechSynthesis.speak(u);
            };
          }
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
    const voiceHud = document.getElementById('web-voice-hud');
    const voiceHudText = document.getElementById('web-voice-hud-text');
    const voiceHudTimer = document.getElementById('web-voice-hud-timer');
    const btnVoiceSendNow = document.getElementById('btn-web-voice-send');
    const btnVoiceCancel = document.getElementById('btn-web-voice-cancel');
    const micBanner = document.getElementById('web-mic-banner');
    const micBannerTitle = document.getElementById('web-mic-banner-title');
    const micBannerDesc = document.getElementById('web-mic-banner-desc');
    const micBannerActions = document.getElementById('web-mic-banner-actions');
    const btnMicBannerClose = document.getElementById('btn-web-mic-banner-close');

    const copyTextQuick = async (txt, btnEl, origLabel) => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(txt);
        } else {
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        if (btnEl) {
          btnEl.textContent = '[COPIED]';
          setTimeout(() => { btnEl.textContent = origLabel; }, 1600);
        }
      } catch {
        window.prompt('Sao chép đoạn sau:', txt);
      }
    };

    const hideMicBanner = () => {
      if (micBanner) micBanner.classList.remove('active');
    };
    if (btnMicBannerClose) btnMicBannerClose.onclick = hideMicBanner;

    const showMicPermissionBanner = (mode) => {
      if (!micBanner || !micBannerTitle || !micBannerDesc || !micBannerActions) return;
      micBanner.classList.add('active');
      micBannerActions.innerHTML = '';

      if (mode === 'insecure') {
        const flagUrl = 'chrome://flags/#unsafely-treat-insecure-origin-as-secure';
        micBannerTitle.textContent = '[HTTP LAN] Trình duyệt đang chặn Micro do không phải HTTPS';
        micBannerDesc.textContent =
          'Origin hiện tại: ' + location.origin +
          '. Trên Chrome (Android/PC), dán flag bên dưới lên thanh địa chỉ -> bật Enabled -> dán Origin -> Relaunch. (iPhone Safari cần mở bằng HTTPS).';
        const b1 = document.createElement('button');
        b1.type = 'button';
        b1.className = 'primary';
        b1.textContent = 'Copy Flag Chrome';
        b1.onclick = () => void copyTextQuick(flagUrl, b1, 'Copy Flag Chrome');
        const b2 = document.createElement('button');
        b2.type = 'button';
        b2.textContent = 'Copy Origin (' + location.host + ')';
        b2.onclick = () => void copyTextQuick(location.origin, b2, 'Copy Origin (' + location.host + ')');
        micBannerActions.appendChild(b1);
        micBannerActions.appendChild(b2);
        return;
      }

      if (mode === 'denied') {
        micBannerTitle.textContent = '[MIC BỊ CHẶN] Chưa cấp quyền Micro cho trang này';
        micBannerDesc.textContent =
          'Nhấn "Xin Quyền Ngay" hoặc chạm biểu tượng ổ khóa / cài đặt cạnh thanh địa chỉ -> Quyền (Permissions) -> Micro -> Cho phép, rồi tải lại trang.';
      } else {
        micBannerTitle.textContent = '[MIC] Cần cấp quyền Micro để nói chuyện';
        micBannerDesc.textContent = 'Bấm nút bên dưới để mở hộp thoại cấp quyền Micro của trình duyệt.';
      }

      const bGrant = document.createElement('button');
      bGrant.type = 'button';
      bGrant.className = 'primary';
      bGrant.textContent = 'Xin Quyền Micro Ngay';
      bGrant.onclick = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          micBannerDesc.textContent = 'Trình duyệt không hỗ trợ getUserMedia trên kết nối này.';
          return;
        }
        try {
          const st = await navigator.mediaDevices.getUserMedia({ audio: true });
          st.getTracks().forEach((t) => t.stop());
          hideMicBanner();
          showLivePhase('[MIC OK] Đã cấp quyền Micro — bạn có thể bấm nút Mic để nói.');
          setTimeout(() => hideLivePhase(), 2600);
        } catch (err) {
          micBannerTitle.textContent = '[MIC BỊ TỪ CHỐI] Cần mở quyền trong cài đặt trình duyệt';
          micBannerDesc.textContent =
            'Lỗi: ' + String(err && err.name ? err.name : err) +
            '. Chạm biểu tượng khóa cạnh URL -> Quyền trang web -> Micro -> Cho phép.';
        }
      };
      const bReload = document.createElement('button');
      bReload.type = 'button';
      bReload.textContent = 'Tải Lại Trang';
      bReload.onclick = () => location.reload();
      micBannerActions.appendChild(bGrant);
      micBannerActions.appendChild(bReload);
    };

    const checkMicReadiness = async () => {
      if (!window.isSecureContext) {
        showMicPermissionBanner('insecure');
        return 'insecure';
      }
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const st = await navigator.permissions.query({ name: 'microphone' });
          if (st.state === 'denied') {
            showMicPermissionBanner('denied');
            return 'denied';
          }
          st.onchange = () => {
            if (st.state === 'granted') hideMicBanner();
            else if (st.state === 'denied') showMicPermissionBanner('denied');
          };
          return st.state;
        } catch {}
      }
      return 'prompt';
    };
    void checkMicReadiness();

    if (SpeechRec) {
      let rec = null;
      let micActive = false;
      let manualStop = false;
      let committedText = '';
      let latestInterim = '';
      let micStartedAt = 0;
      let micTimerId = null;
      let silenceSendId = null;
      let restartTimerId = null;
      let lastToggleTs = 0;

      const clearMicTimers = () => {
        if (micTimerId) { clearInterval(micTimerId); micTimerId = null; }
        if (silenceSendId) { clearTimeout(silenceSendId); silenceSendId = null; }
        if (restartTimerId) { clearTimeout(restartTimerId); restartTimerId = null; }
      };

      const updateHudClock = () => {
        if (!voiceHudTimer) return;
        const sec = Math.max(0, Math.floor((Date.now() - micStartedAt) / 1000));
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        voiceHudTimer.textContent = mm + ':' + ss;
      };

      const setHudStatus = (msg) => {
        if (voiceHudText) voiceHudText.textContent = msg;
      };

      const currentTranscript = () => (committedText + ' ' + latestInterim).replace(/\s+/g, ' ').trim();

      const stopMicSession = (shouldSend) => {
        manualStop = true;
        micActive = false;
        clearMicTimers();
        if (rec) {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
            rec.stop();
          } catch {}
          rec = null;
        }
        pttBtn.classList.remove('listening');
        if (voiceHud) voiceHud.classList.remove('active');
        const finalMsg = currentTranscript() || chatInput.value.trim();
        committedText = '';
        latestInterim = '';
        if (shouldSend && finalMsg) {
          chatInput.value = '';
          void sendChat(finalMsg);
        }
      };

      const armSilenceAutoSend = () => {
        if (silenceSendId) clearTimeout(silenceSendId);
        silenceSendId = setTimeout(() => {
          if (micActive && currentTranscript().length > 0) {
            stopMicSession(true);
          }
        }, 2200);
      };

      const spawnRecognizer = () => {
        if (!micActive || manualStop) return;
        const inst = new SpeechRec();
        inst.lang = 'vi-VN';
        inst.continuous = true;
        inst.interimResults = true;
        inst.maxAlternatives = 1;

        inst.onresult = (ev) => {
          let newFinal = '';
          let newInterim = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const seg = (ev.results[i][0] && ev.results[i][0].transcript) ? ev.results[i][0].transcript : '';
            if (ev.results[i].isFinal) newFinal += seg + ' ';
            else newInterim += seg;
          }
          if (newFinal.trim()) {
            committedText = (committedText + ' ' + newFinal).replace(/\s+/g, ' ').trim();
          }
          latestInterim = newInterim.trim();
          const full = currentTranscript();
          if (full) {
            chatInput.value = full;
            setHudStatus(full);
            armSilenceAutoSend();
          }
        };

        inst.onerror = (ev) => {
          const code = (ev && ev.error) ? String(ev.error) : '';
          if (code === 'no-speech' || code === 'aborted') {
            return;
          }
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setHudStatus('Chưa cấp quyền Micro trên trình duyệt');
            showMicPermissionBanner(window.isSecureContext ? 'denied' : 'insecure');
            stopMicSession(false);
            return;
          }
          if (code === 'audio-capture') {
            setHudStatus('Không tìm thấy thiết bị Micro');
            showLivePhase('[MIC] Không tìm thấy thiết bị thu âm.');
            stopMicSession(false);
            return;
          }
          if (code === 'network') {
            setHudStatus('Lỗi mạng nhận diện giọng nói');
            stopMicSession(false);
          }
        };

        inst.onend = () => {
          if (!micActive || manualStop) return;
          // Mobile Chrome/Safari often ends SpeechRecognition after 1-3s; keep session alive
          if (latestInterim.trim()) {
            committedText = (committedText + ' ' + latestInterim).replace(/\s+/g, ' ').trim();
            latestInterim = '';
          }
          if (Date.now() - micStartedAt > 45000) {
            stopMicSession(currentTranscript().length > 0);
            return;
          }
          restartTimerId = setTimeout(() => {
            if (micActive && !manualStop) spawnRecognizer();
          }, 140);
        };

        rec = inst;
        try {
          inst.start();
        } catch {
          restartTimerId = setTimeout(() => {
            if (micActive && !manualStop) spawnRecognizer();
          }, 250);
        }
      };

      const startMicSession = async () => {
        if (!window.isSecureContext) {
          showMicPermissionBanner('insecure');
          return;
        }
        hideMicBanner();
        manualStop = false;
        micActive = true;
        committedText = '';
        latestInterim = '';
        micStartedAt = Date.now();
        pttBtn.classList.add('listening');
        if (voiceHud) voiceHud.classList.add('active');
        setHudStatus('Đang lắng nghe... hãy nói tự nhiên (tự gửi sau 2.2s im lặng)');
        updateHudClock();
        clearMicTimers();
        micTimerId = setInterval(updateHudClock, 500);
        spawnRecognizer();
      };

      const toggleMic = () => {
        const now = Date.now();
        if (now - lastToggleTs < 320) return;
        lastToggleTs = now;
        if (micActive) {
          stopMicSession(currentTranscript().length > 0);
        } else {
          void startMicSession();
        }
      };

      pttBtn.onclick = toggleMic;
      if (btnVoiceSendNow) btnVoiceSendNow.onclick = () => stopMicSession(true);
      if (btnVoiceCancel) btnVoiceCancel.onclick = () => stopMicSession(false);
      window.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); toggleMic(); }
        else if (e.key === 'Escape' && micActive) { stopMicSession(false); }
      });
    } else {
      pttBtn.disabled = true;
      pttBtn.title = 'Trình duyệt không hỗ trợ Web Speech API';
    }

    async function claimPairCodeIfPresent() {
      if (!incomingPairCode) return;
      showLivePhase('[QR LOGIN] Đang tự động đăng nhập từ mã QR PC...');
      try {
        const res = await fetch('/api/pair/claim?code=' + encodeURIComponent(incomingPairCode));
        const data = await res.json();
        if (data && data.ok && data.token) {
          token = String(data.token);
          localStorage.setItem(TOKEN_KEY, token);
          history.replaceState(null, '', location.pathname);
          updateAuthUi(data.email || '');
          hideLivePhase();
          await loadChat(true);
          await loadSkills();
          return;
        }
        hideLivePhase();
        syncBadge.className = 'badge err';
        syncBadge.textContent = '[QR EXPIRED]';
        authLabel.textContent = (data && data.error) || 'Mã QR đã hết hạn, hãy mở lại Mobile QR Deck trên PC.';
      } catch {
        hideLivePhase();
        syncBadge.className = 'badge warn';
        syncBadge.textContent = '[OFFLINE]';
      }
    }

    updateAuthUi('');
    if (incomingPairCode) {
      void claimPairCodeIfPresent();
    } else if (token) {
      loadChat(true);
      loadSkills();
    }
    setInterval(() => { if (token) loadChat(false); }, 4000);
  </script>
</body>
</html>`;
