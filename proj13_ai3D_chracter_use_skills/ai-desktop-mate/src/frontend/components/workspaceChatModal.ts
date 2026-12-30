export const workspaceChatModalHtml = `
  <style>
    #duck-workspace-modal {
      container-type: inline-size;
      position: fixed;
      top: 6vh;
      left: max(16px, calc(50vw - min(520px, 46vw)));
      width: min(1040px, 92vw);
      height: min(730px, 88vh);
      z-index: 10012;
      display: none;
      flex-direction: column;
      background: linear-gradient(165deg, rgba(15, 23, 42, 0.98) 0%, rgba(8, 12, 26, 0.99) 100%);
      border: 1px solid rgba(56, 189, 248, 0.42);
      border-radius: 15px;
      box-shadow: 0 26px 70px rgba(2, 6, 23, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.1);
      color: #f1f5f9;
      overflow: hidden;
      pointer-events: auto;
    }
    #duck-workspace-modal.dws-maximized {
      top: 1.5vh !important;
      left: 1.5vw !important;
      width: 97vw !important;
      height: 95vh !important;
    }
    .dws-header {
      height: 52px;
      padding: 0 14px;
      background: rgba(22, 32, 54, 0.96);
      border-bottom: 1px solid rgba(148, 163, 184, 0.18);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: nowrap;
      overflow: hidden;
      user-select: none;
      flex-shrink: 0;
    }
    .dws-brand {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex-shrink: 0;
    }
    .dws-brand-title {
      font-weight: 700;
      font-size: 12.5px;
      color: #f8fafc;
      white-space: nowrap;
    }
    .dws-tabs {
      display: flex;
      gap: 3px;
      background: rgba(8, 12, 26, 0.9);
      padding: 3px;
      border-radius: 9px;
      border: 1px solid rgba(129, 140, 248, 0.26);
      overflow-x: auto;
      scrollbar-width: none;
      min-width: 0;
      flex-shrink: 1;
    }
    .dws-tabs::-webkit-scrollbar {
      display: none;
    }
    .dws-tab-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      white-space: nowrap;
      flex-shrink: 0;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: #94a3b8;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .dws-tab-btn:hover {
      color: #e2e8f0;
      background: rgba(51, 65, 85, 0.45);
    }
    .dws-tab-btn.active {
      background: linear-gradient(135deg, #4f46e5, #0284c7);
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.35);
    }
    .dws-view {
      display: none;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }
    .dws-view.active {
      display: flex;
    }
    .dws-sidebar {
      width: clamp(190px, 23%, 245px);
      background: rgba(15, 23, 42, 0.85);
      border-right: 1px solid rgba(148, 163, 184, 0.16);
      padding: 11px;
      display: flex;
      flex-direction: column;
      gap: 11px;
      overflow-y: auto;
      flex-shrink: 0;
    }
    .dws-sec-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #93c5fd;
      margin-bottom: 5px;
    }
    .dws-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 185px;
      overflow-y: auto;
    }
    .dws-list-item {
      padding: 6px 8px;
      border-radius: 6px;
      font-size: 11.5px;
      color: #cbd5e1;
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(148, 163, 184, 0.12);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .dws-list-item:hover {
      background: #1e293b;
      color: #ffffff;
    }
    .dws-list-item.active {
      background: rgba(37, 99, 235, 0.22);
      border-color: rgba(59, 130, 246, 0.5);
      color: #ffffff;
    }
    .dws-app-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex-shrink: 0;
      display: inline-block;
    }
    .dws-app-toggle {
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 700;
      border: 1px solid rgba(56, 189, 248, 0.45);
      background: rgba(14, 165, 233, 0.16);
      color: #7dd3fc;
      cursor: pointer;
      flex-shrink: 0;
    }
    .dws-app-toggle.is-on {
      border-color: rgba(52, 211, 153, 0.65);
      background: rgba(16, 185, 129, 0.26);
      color: #6ee7b7;
    }
    .dws-app-del {
      padding: 1px 5px;
      border-radius: 5px;
      font-size: 10px;
      border: 1px solid rgba(248, 113, 113, 0.3);
      background: rgba(239, 68, 68, 0.12);
      color: #fca5a5;
      cursor: pointer;
      flex-shrink: 0;
    }
    .dws-app-del:hover {
      background: rgba(239, 68, 68, 0.28);
      border-color: rgba(248, 113, 113, 0.65);
    }
    .dws-chat-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
      position: relative;
      background: rgba(9, 14, 28, 0.92);
    }
    .dws-file-drop-overlay {
      position: absolute;
      inset: 8px;
      z-index: 40;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border-radius: 12px;
      border: 2px dashed rgba(56, 189, 248, 0.8);
      background: rgba(10, 18, 36, 0.9);
      backdrop-filter: blur(6px);
      color: #e0f2fe;
      pointer-events: none;
      text-align: center;
      padding: 20px;
    }
    .dws-file-drop-overlay.active {
      display: flex;
    }
    .dws-pinned-files-bar {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 7px 14px;
      border-top: 1px solid rgba(56, 189, 248, 0.22);
      background: rgba(15, 23, 42, 0.94);
      flex-shrink: 0;
    }
    .dws-pinned-files-bar .pinned-files-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .dws-pinned-files-bar .pinned-files-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.4px;
      color: #7dd3fc;
    }
    .dws-pinned-files-bar .pinned-files-actions {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .dws-pinned-files-bar .pinned-files-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .dws-attach-btn {
      height: 42px;
      width: 42px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      border-color: rgba(56, 189, 248, 0.45);
      color: #7dd3fc;
      position: relative;
    }
    .dws-attach-btn:hover {
      border-color: rgba(56, 189, 248, 0.85);
      background: rgba(56, 189, 248, 0.16);
      color: #e0f2fe;
    }
    .dws-attach-count {
      position: absolute;
      top: -4px;
      right: -4px;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 999px;
      background: #0ea5e9;
      color: #082f49;
      font-size: 9.5px;
      font-weight: 800;
      line-height: 16px;
      text-align: center;
      display: none;
    }
    .dws-messages {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-sizing: border-box;
      min-width: 0;
    }
    .dws-msg {
      flex-shrink: 0;
      max-width: min(780px, 88%);
      font-size: 14px;
      line-height: 1.62;
      box-sizing: border-box;
      overflow-wrap: anywhere;
      word-break: break-word;
      min-width: 0;
      content-visibility: auto;
      contain-intrinsic-size: auto 96px;
    }
    .dws-msg.user {
      align-self: flex-end;
      background: linear-gradient(135deg, #4f46e5, #2563eb);
      color: #ffffff;
      padding: 9px 14px;
      border-radius: 14px 14px 3px 14px;
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.25);
      white-space: pre-wrap;
      user-select: text;
    }
    .dws-msg.assistant {
      align-self: flex-start;
      background: rgba(24, 34, 56, 0.92);
      border: 1px solid rgba(148, 163, 184, 0.22);
      padding: 12px 16px;
      border-radius: 14px 14px 14px 3px;
      box-shadow: 0 8px 24px rgba(2, 6, 23, 0.35);
      max-width: min(840px, 94%);
      user-select: text;
    }
    .dws-msg.assistant.dws-streaming {
      border-color: rgba(56, 189, 248, 0.45);
    }
    .dws-stream-cursor {
      display: inline-block;
      width: 7px;
      height: 13px;
      margin-left: 3px;
      vertical-align: -2px;
      background: #38bdf8;
      border-radius: 1px;
      animation: dwsBlink 0.9s steps(2, start) infinite;
    }
    @keyframes dwsBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.15; }
    }
    .dws-raw-pack-details {
      margin: 8px 0;
      border: 1px solid rgba(56, 189, 248, 0.28);
      border-radius: 8px;
      background: rgba(8, 14, 28, 0.85);
      overflow: hidden;
    }
    .dws-raw-pack-details summary {
      cursor: pointer;
      padding: 6px 10px;
      font-size: 11.5px;
      font-weight: 600;
      color: #7dd3fc;
      user-select: none;
    }
    .dws-raw-pack-details pre {
      margin: 0;
      border: none;
      border-top: 1px solid rgba(51, 65, 85, 0.6);
      border-radius: 0;
      max-height: 220px;
      overflow: auto;
    }
    .dws-md p { margin: 0 0 7px 0; }
    .dws-md p:last-child { margin-bottom: 0; }
    .dws-md ul { margin: 5px 0 8px 18px; }
    .dws-md pre {
      background: #0b1120;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 8px 10px;
      overflow: auto;
      max-height: 260px;
      max-width: 100%;
      font-family: Consolas, monospace;
      font-size: 11.5px;
      margin: 6px 0;
    }
    .dws-md code {
      background: rgba(15, 23, 42, 0.75);
      padding: 1px 5px;
      border-radius: 4px;
      font-family: Consolas, monospace;
      font-size: 11.5px;
      color: #bae6fd;
    }
    .dws-table-wrap {
      margin: 8px 0;
      border: 1px solid #334155;
      border-radius: 8px;
      overflow: hidden;
      background: #0b1120;
    }
    .dws-table-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 10px;
      background: #162032;
      border-bottom: 1px solid #334155;
      font-size: 11px;
      color: #94a3b8;
    }
    .dws-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .dws-table th, .dws-table td {
      border-bottom: 1px solid #1e293b;
      padding: 6px 9px;
      text-align: left;
    }
    .dws-table th {
      background: rgba(30, 41, 59, 0.75);
      color: #7dd3fc;
      font-weight: 600;
    }
    .dws-img-grid {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .dws-img-card {
      background: #0b1120;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 7px;
      max-width: 320px;
    }
    .dws-img-card img {
      max-width: 100%;
      max-height: 190px;
      border-radius: 5px;
      cursor: zoom-in;
      display: block;
      margin-bottom: 6px;
    }
    .dws-suggest-box {
      margin-top: 10px;
      padding: 10px 12px;
      background: rgba(37, 99, 235, 0.12);
      border: 1px solid rgba(59, 130, 246, 0.45);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .dws-trace-box {
      margin-top: 9px;
      background: #0b1120;
      border: 1px solid #334155;
      border-radius: 7px;
      padding: 7px 10px;
      font-size: 11.5px;
    }
    .dws-trace-box summary {
      cursor: pointer;
      color: #94a3b8;
      font-family: Consolas, monospace;
      font-size: 11px;
    }
    .dws-trace-row {
      margin-top: 7px;
      padding-top: 7px;
      border-top: 1px dashed #1e293b;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dws-quick-row {
      display: flex;
      gap: 6px;
      padding: 6px 16px 0;
      background: rgba(22, 32, 50, 0.95);
      border-top: 1px solid rgba(148, 163, 184, 0.15);
      overflow-x: auto;
      flex-shrink: 0;
    }
    .dws-input-bar {
      padding: 8px 16px 11px;
      background: rgba(22, 32, 50, 0.95);
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-shrink: 0;
    }
    .dws-welcome {
      width: min(520px,100%); margin: auto; padding: 22px 0; color: #f1f5f9;
    }
    .dws-welcome h2 { font-size: clamp(21px, 3cqw, 30px); letter-spacing: -.035em; margin: 0 0 20px; }
    .dws-starters { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; }
    .dws-starters button {
      display:flex; align-items:center; gap:12px; padding:15px 12px; font:inherit; font-size:13px;
      text-align:left; color:#e5efff; background:#17243a; border:1px solid #2b405e; border-radius:12px; cursor:pointer;
    }
    .dws-starters svg { color:#80d6ff; flex:none; }
    .dws-starters button:nth-child(even) svg { color:#a8a5ff; }
    .dws-starters button:hover { background:#1e324f; border-color:#5791b9; }
    #duck-workspace-modal .dws-input-bar {
      margin:8px 16px 14px; padding:10px; border:1px solid #374b68; border-radius:16px; background:#131f33;
    }
    #duck-workspace-modal .dws-input-bar:focus-within { border-color:#72c7f3; box-shadow:0 0 0 3px #38bdf815; }
    #duck-workspace-modal #dws-chat-input {
      flex:1; min-width:0; resize:none; background:transparent; color:#f0f6ff;
      font:inherit; font-size:14px; line-height:1.55; min-height:42px; max-height:145px;
      border:none; outline:0; box-shadow:none; padding:9px 4px; box-sizing:border-box;
    }
    #duck-workspace-modal #dws-chat-input::placeholder { color:#9aafca; }
    #duck-workspace-modal #btn-dws-send { border-radius:10px; background:#7dd3fc; color:#092439; border:0; }
    #duck-workspace-modal #btn-dws-send:disabled { opacity:.58; }
    #duck-workspace-modal .dws-quick-row { background:transparent; padding-top:10px; }
    #duck-workspace-modal .dws-quick-row button { flex-shrink:0; }
    #duck-workspace-modal button:focus-visible { outline:2px solid #7dd3fc; outline-offset:2px; }
    #duck-workspace-modal .dws-chat-main { min-height:0; min-width:0; }
    #dws-session-list .dws-list-item[hidden] { display:none; }
    #dws-session-empty { margin: 5px 0; color:#abbcd3; font-size:12px; }
    @container (max-width: 850px) {
      .dws-starters { grid-template-columns:1fr; }
      .dws-starters button { padding:10px; }
      .dws-header { flex-wrap:wrap; height:auto; padding:7px 10px; }
      .dws-tabs { order:3; width:100%; }
      #duck-workspace-modal .dws-input-bar { margin:6px; padding:6px; gap:4px; }
      .dws-sidebar { width:175px; padding:8px; }
      #duck-workspace-modal #btn-dws-send { padding:0 10px !important; }
    }
    /* TAB 2: UNIFIED SKILL & TOOL STUDIO */
    .dws-studio-shell {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    .dws-engine-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 14px;
      background: rgba(15, 23, 42, 0.92);
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .dws-engine-seg {
      display: inline-flex;
      gap: 5px;
      background: rgba(4, 8, 20, 0.85);
      padding: 3px;
      border-radius: 8px;
      border: 1px solid rgba(129, 140, 248, 0.25);
    }
    .dws-engine-btn {
      padding: 5px 12px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .dws-engine-btn.active {
      background: rgba(56, 189, 248, 0.22);
      color: #e0f2fe;
      box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.5);
    }
    .dws-studio-split {
      display: flex;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }
    .dws-studio-left {
      width: clamp(275px, 36%, 385px);
      background: rgba(22, 32, 50, 0.85);
      border-right: 1px solid rgba(148, 163, 184, 0.16);
      padding: 13px;
      display: flex;
      flex-direction: column;
      gap: 9px;
      overflow-y: auto;
      flex-shrink: 0;
    }
    .dws-studio-right {
      flex: 1;
      display: flex;
      flex-direction: column;
      padding: 12px 15px;
      gap: 8px;
      min-width: 0;
      min-height: 0;
      overflow-y: auto;
      background: rgba(9, 14, 28, 0.94);
    }
    .dws-code-editor {
      flex: 1;
      min-height: 180px;
      background: #0b1120;
      color: #e2e8f0;
      border: 1px solid #334155;
      border-radius: 7px;
      padding: 10px;
      font-family: Consolas, "JetBrains Mono", monospace;
      font-size: 12px;
      line-height: 1.5;
      resize: none;
      user-select: text;
    }
    .dws-terminal {
      height: 150px;
      background: #050811;
      border: 1px solid #334155;
      border-radius: 7px;
      padding: 8px 10px;
      font-family: Consolas, monospace;
      font-size: 11.5px;
      color: #cbd5e1;
      overflow-y: auto;
      white-space: pre-wrap;
      flex-shrink: 0;
      user-select: text;
    }
    /* TAB 3: SKILL HUB, CLOUD & AUTOMATION */
    .dws-hub-shell {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      min-height: 0;
      padding: 12px 16px;
      background: rgba(9, 14, 28, 0.94);
      overflow-y: auto;
    }
    .dws-hub-shell .tf-skills-list {
      max-height: none !important;
      flex: 1;
      min-height: 180px;
    }
    #duck-lightbox-modal {
      position: fixed;
      inset: 0;
      z-index: 10090;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 6, 23, 0.86);
      padding: 24px;
      pointer-events: auto;
    }
    .dws-lightbox-shell {
      background: #1e293b;
      border: 1px solid #475569;
      border-radius: 12px;
      max-width: 94vw;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      min-width: min(420px, 90vw);
    }
    #duck-workspace-modal { container-type:inline-size; color-scheme:dark; }
    #duck-workspace-modal .dws-header { gap:10px; flex-wrap:wrap; height:auto; }
    #duck-workspace-modal .dws-tabs { min-width:0; flex:1 1 420px; }
    #duck-workspace-modal .dws-tab-btn { white-space:nowrap; flex-shrink:0; padding:8px 11px; }
    #duck-workspace-modal .dws-tab-btn.active { background:#153c55; box-shadow:inset 0 -2px #64d1fa; color:#e0f7ff; }
    #dws-view-chat.dws-hide-side .dws-sidebar {display:none;}
    #dws-view-chat .dws-msg.assistant { width:min(96%, 860px); max-width:96%; padding:15px 17px; line-height:1.65; overflow-wrap:anywhere; }
    #dws-view-chat .dws-trace-box { background:#0b182870; border:1px solid #263d55; border-radius:10px; margin-top:12px; padding:8px 11px; }
    #dws-view-chat .dws-trace-box summary {font:500 11.5px/1.6 system-ui; color:#aac9df}
    .dws-catalog-line,.dws-sources {display:flex; align-items:center; flex-wrap:wrap; gap:7px; margin:6px 0; color:#abc2d9; font-size:11px;}
    .dws-catalog-line {justify-content:space-between;}
    .dws-source {font:600 11px/1.5 system-ui; border:1px solid currentColor; padding:2px 8px; border-radius:6px; color:#b8cde1; background:#102333; white-space:nowrap; max-width:100%; overflow:hidden; text-overflow:ellipsis; box-sizing:border-box;}
    .dws-source[data-source="MCP"] {color:#c5b6ff; background:#282242;}
    .dws-source[data-source="Skill"] {color:#7de7cd; background:#10332f;}
    .dws-source[data-result="error"] {color:#fda4af;background:#431e2d;}
    .dws-source[data-result="slow"] {color:#fed58d;background:#392916;}
    #duck-workspace-modal .dws-log-button {margin-left:auto; padding:5px 10px; color:#a5dfff; font-size:11px;}
    #dws-view-studio .studio-input {box-sizing:border-box; width:100%; min-width:0; border-radius:8px; padding:8px 10px;}
    #dws-view-studio .dws-code-editor {font:13px/1.65 Consolas, monospace; tab-size:4; min-height:180px; padding:14px; border-radius:10px;}
    #dws-view-studio .dws-terminal {min-height:80px; max-height:22vh; overflow:auto; resize:vertical; line-height:1.55;}
    #dws-view-studio .dws-studio-left {box-sizing:border-box; gap:13px;}
    #dws-view-studio .dws-studio-right button {max-width:230px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
    #dws-view-studio .dws-studio-right>div>div {flex-wrap:wrap; min-width:0;}
    #dws-view-studio .dws-sec-label {letter-spacing:.02em; font-size:11px;}
    #dws-view-hub .studio-tab-btn {min-height:32px; flex-shrink:0;}
    #dws-view-mcp #mcp-control-center-modal {position:static!important; width:100%!important; height:auto!important; border:0!important; border-radius:0!important; box-shadow:none!important; min-width:0;}
    #mcp-control-center-modal>div:first-child,#mcp-control-center-modal>div:first-child>div {flex-wrap:wrap; gap:6px;}
    #mcp-control-center-modal select {color-scheme:dark;}
    #mcp-control-center-modal [id^="mcc-pane"] {min-height:0;}
    @container (max-width: 860px) {
      #duck-workspace-modal .dws-tabs {order:3; flex-basis:100%;}
      #duck-workspace-modal .dws-brand {flex:1;}
      #dws-perf-hud-pill,#dws-tools-pill {display:none!important;}
      #dws-view-studio .dws-studio-split {display:grid!important; grid-template-columns:1fr; overflow:auto;}
      #dws-view-studio .dws-studio-left,#dws-view-studio .dws-studio-right {width:100%; overflow:visible; box-sizing:border-box;}
      #mcc-pane-playground>div[style*="grid-template"] {grid-template-columns:1fr!important;}
    }
  </style>

  <template id="dws-welcome-template">
    <div class="dws-welcome">
      <h2>Bạn cần hỗ trợ gì?</h2>
      <div class="dws-starters">
        <button type="button" data-start="file">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 3h9l5 5v13H5zM14 3v6h5M8 17v-4m4 4v-6m4 6v-3"/></svg>
          Phân tích tệp
        </button>
        <button type="button" data-start="web">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M10 9v11"/></svg>
          Tạo ứng dụng web
        </button>
        <button type="button" data-prompt="Giúp tôi lên kế hoạch cho ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4"/></svg>
          Lên kế hoạch
        </button>
        <button type="button" data-prompt="Giải thích từng bước cách khắc phục lỗi sau: ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 6l-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/></svg>
          Tìm cách sửa lỗi
        </button>
      </div>
    </div>
  </template>
  <div id="duck-workspace-modal" style="display: none;">
    <div id="dws-drag-header" class="dws-header">
      <div class="dws-brand">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2">
          <rect x="4" y="4" width="16" height="16" rx="2"></rect>
          <rect x="9" y="9" width="6" height="6"></rect>
          <path d="M15 2v2M9 2v2M20 15h2M20 9h2M15 20v2M9 20v2M2 15h2M2 9h2"></path>
        </svg>
        <span class="dws-brand-title">Duck Workspace</span>
        <span id="dws-tools-pill" class="badge" style="background: rgba(16, 185, 129, 0.16); color: #6ee7b7; font-size: 9.5px; white-space: nowrap;">Đang tải…</span>
      </div>

      <div class="dws-tabs">
        <button id="dws-tab-btn-chat" class="dws-tab-btn active" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          <span>Hội Thoại</span>
        </button>
        <button id="dws-tab-btn-studio" class="dws-tab-btn" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
          </svg>
          <span>Xưởng Skill</span>
        </button>
        <button id="dws-tab-btn-hub" class="dws-tab-btn" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
            <polyline points="2 17 12 22 22 17"></polyline>
            <polyline points="2 12 12 17 22 12"></polyline>
          </svg>
          <span>Kho &amp; Tự Động</span>
        </button>
        <button id="dws-btn-mcp-control" class="dws-tab-btn" type="button" title="Mở MCP Control Center, Tool Playground &amp; LLM Telemetry">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="3" width="20" height="7" rx="2"></rect>
            <rect x="2" y="14" width="20" height="7" rx="2"></rect>
            <line x1="6" y1="6.5" x2="6.01" y2="6.5"></line>
            <line x1="6" y1="17.5" x2="6.01" y2="17.5"></line>
          </svg>
          <span>MCP &amp; Tools</span>
        </button>
      </div>

      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        <button id="dws-perf-hud-pill" class="badge" type="button" style="cursor: pointer; font-size: 9.5px; background: rgba(16, 185, 129, 0.16); color: #6ee7b7; border-color: rgba(52, 211, 153, 0.38); text-transform: none;" title="Bấm để bật/tắt nhanh Chế độ Tiết kiệm (Eco Mode)">[Balanced]</button>
        <button id="tf-auth-header-badge" class="badge tf-badge-warn" type="button" style="cursor: pointer; font-size: 9.5px; max-width: 138px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block; text-align: left;" title="Mở tab Cộng Đồng Cloud &amp; Đăng nhập Google">[GUEST]</button>
        <button id="btn-dws-minimize" class="icon-btn-tiny" type="button" title="Tạm ẩn cửa sổ để thao tác ứng dụng bên dưới (Zalo, trình duyệt...)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
        </button>
        <button id="btn-dws-maximize" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px; white-space: nowrap;">Phóng To</button>
        <button id="btn-dws-close" class="icon-btn-tiny" type="button" title="Đóng Trung Tâm (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <!-- TAB 1: CHAT WORKSPACE -->
    <div id="dws-view-chat" class="dws-view active">
      <aside class="dws-sidebar">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;">
            <span class="dws-sec-label" style="margin: 0;">Hội thoại</span>
            <button id="btn-dws-new-session" class="action-btn" type="button" style="padding: 2px 8px; font-size: 10.5px;">+ Mới</button>
          </div>
          <input id="inp-dws-session-search" class="studio-input" type="text" placeholder="Tìm phiên chat..." style="width: 100%; margin-bottom: 6px; padding: 4px 8px; font-size: 11px;" />
          <div id="dws-session-list" class="dws-list"></div>
          <div id="dws-session-empty" hidden>Không tìm thấy phiên phù hợp.</div>
        </div>

        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px; margin-bottom: 5px;">
            <span class="dws-sec-label" style="margin: 0; display: inline-flex; align-items: center; gap: 5px;">
              <span>Live Web</span>
              <span id="dws-live-apps-count" class="badge" style="font-size: 9px; padding: 1px 5px; background: rgba(56, 189, 248, 0.18); color: #7dd3fc;">0</span>
            </span>
            <div style="display: flex; gap: 3px;">
              <button id="btn-dws-open-live-apps-folder" class="action-btn" type="button" style="padding: 2px 6px; font-size: 9.5px;" title="Mở thư mục outputs_live_web">Thư mục</button>
              <button id="btn-dws-refresh-live-apps" class="action-btn" type="button" style="padding: 2px 6px; font-size: 9.5px;" title="Làm mới danh sách App / Web">Làm mới</button>
            </div>
          </div>
          <div id="dws-live-apps-list" class="dws-list"></div>
        </div>

        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;">
            <span class="dws-sec-label" style="margin: 0;">Tệp đã xuất</span>
            <button id="btn-dws-refresh-outputs" class="action-btn" type="button" style="padding: 2px 7px; font-size: 10px;">Làm mới</button>
          </div>
          <div id="dws-output-list" class="dws-list"></div>
        </div>

        <div>
          <div class="dws-sec-label">9Router Pool (Live)</div>
          <div id="dws-router-mini" class="dws-list" style="max-height: 135px;"></div>
        </div>

        <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px;">
          <button id="btn-dws-open-web-sync" class="action-btn" type="button" style="width: 100%; border-color: rgba(56, 189, 248, 0.42); color: #7dd3fc;">
            Mở Web Chat Đồng Bộ
          </button>
        </div>
      </aside>

      <main class="dws-chat-main" id="dws-chat-main-pane">
        <div id="dws-file-drop-overlay" class="dws-file-drop-overlay">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="17 8 12 3 7 8"></polyline>
            <line x1="12" y1="3" x2="12" y2="15"></line>
          </svg>
          <div style="font-size: 13.5px; font-weight: 700; color: #f8fafc;">Thả tệp vào đây để đính kèm vào Chat Mở Rộng</div>
          <div style="font-size: 11px; color: #94a3b8;">Hỗ trợ PDF, Excel, CSV, TSV, JSON, Ảnh (PNG/JPG/WebP), TXT, MD, Log (tối đa 5 tệp ghim đồng bộ)</div>
        </div>
        <div class="dws-ctx-bar" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 10px;border-bottom:1px solid rgba(148,163,184,0.16);font-size:10.5px;color:#94a3b8;flex-shrink:0;">
          <button id="dws-sidebar-toggle" class="action-btn" type="button" aria-expanded="true" aria-label="Hiện hoặc ẩn lịch sử">Lịch sử</button>
          <span id="dws-token-meter">[~0 tokens | 0 tin]</span>
          <button id="btn-dws-compact-ctx" class="action-btn" type="button" style="padding:2px 8px;font-size:10px;" title="Tóm tắt gọn lịch sử phiên hiện tại để giảm token gửi lên LLM">Tóm tắt gọn ngữ cảnh</button>
        </div>
        <div id="dws-messages" class="dws-messages"></div>
        <div class="dws-quick-row">
          <button class="chat-chip dws-quick-chip" type="button" data-dws-cmd="Kiểm tra hiệu năng app này">Hiệu năng App</button>
          <button class="chat-chip dws-quick-chip" type="button" data-dws-cmd="Dọn RAM và kiểm tra tiến trình nặng">Dọn RAM</button>
          <button class="chat-chip dws-quick-chip" type="button" data-dws-cmd="Tổng kết hoạt động hôm nay">Tổng kết ngày</button>
          <button class="chat-chip" id="btn-dws-jump-create-skill" type="button" style="border-color: rgba(52, 211, 153, 0.5); color: #6ee7b7;">+ Tạo Tool / Skill Mới</button>
        </div>
        <div id="dws-pinned-files-bar" class="dws-pinned-files-bar" style="display: none;"></div>
        <div id="dws-paste-preview" style="display: none; padding: 6px 12px 0; gap: 8px; flex-wrap: wrap; align-items: center;"></div>
        <div class="dws-input-bar">
          <button id="btn-dws-attach-file" class="action-btn dws-attach-btn" type="button" title="Đính kèm tệp (PDF, Excel, CSV, Ảnh, JSON, TXT, MD...) — Đồng bộ với thanh Chat">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
            </svg>
            <span id="dws-attach-count" class="dws-attach-count">0</span>
          </button>
          <textarea id="dws-chat-input" class="studio-input" rows="1" aria-label="Tin nhắn" placeholder="Nhập câu hỏi, thả tệp hoặc dán ảnh…" title="Enter để gửi · Shift + Enter để xuống dòng"></textarea>
          <button id="btn-dws-voice-ptt" class="action-btn" type="button" style="height: 42px; width: 42px; padding: 0; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-color: rgba(192, 132, 252, 0.45); color: #c084fc;" title="Push-to-Talk kiểu Siri: Nói chuyện trực tiếp (Ctrl+Space)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
          </button>
          <button id="btn-dws-send" class="studio-btn-primary" type="button" style="height: 42px; padding: 0 18px; font-weight: 600;">
            Gửi
          </button>
        </div>
      </main>
    </div>

    <!-- TAB 2: UNIFIED PYTHON SKILL STUDIO (AST + PYTEST + HOT-RELOAD + CLOUD SYNC) -->
    <div id="dws-view-studio" class="dws-view">
      <div class="dws-studio-shell">
        <div id="dws-studio-python-wrap" class="dws-studio-split">
          <aside class="dws-studio-left">
            <div>
              <div class="dws-sec-label">Chế Độ Python Skill</div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                <button id="btn-dws-mode-create" class="studio-btn-primary" type="button" style="font-size: 11.5px; padding: 6px;">Tạo Skill Mới</button>
                <button id="btn-dws-mode-rewrite" class="action-btn" type="button" style="font-size: 11.5px; padding: 6px;">Sửa / Nâng Cấp</button>
              </div>
            </div>

            <div id="dws-new-skill-box">
              <div class="dws-sec-label">Tên Module Mới (skills/auto_skills/)</div>
              <input id="dws-new-mod-input" class="studio-input" type="text" placeholder="vd: skill_gold_price_sjc" />
            </div>

            <div id="dws-existing-skill-box" style="display: none;">
              <div class="dws-sec-label">Chọn Skill Cần Sửa / Nâng Cấp</div>
              <div class="dws-catalog-line"><span id="dws-skill-count" aria-live="polite"></span><label><input type="checkbox" id="dws-missing-tests"> Thiếu test</label></div>
              <input class="studio-input" id="dws-filter-skills" type="search" placeholder="Lọc theo tên skill hoặc pack…" aria-label="Lọc danh sách skill">
              <div id="dws-skill-help" role="status">Chọn skill để xem hướng dẫn. Kiểm tra cả mã nguồn và tệp kiểm thử trước khi lưu.</div>
              <select id="dws-skill-select" class="studio-input" style="background: #0b1120; color: #f8fafc;"></select>
            </div>

            <div>
              <div class="dws-sec-label">Lỗi Gặp Phải / Ngữ Cảnh Trace (Tùy chọn)</div>
              <textarea id="dws-error-ctx" class="studio-input" rows="2" style="resize: vertical; font-size: 11.5px;" placeholder="Tự động điền khi bấm 'Sửa Skill' từ khung Chat..."></textarea>
            </div>

            <div>
              <div class="dws-sec-label">Yêu Cầu Chức Năng Cho Coder &amp; Fixer</div>
              <textarea id="dws-requirement" class="studio-input" rows="4" style="resize: vertical; font-size: 12px;" placeholder="Mô tả chi tiết hàm Python cần tạo/sửa. Hệ thống tự viết skill_*.py + test_skill_*.py, kiểm tra AST, chạy Pytest &amp; Live Smoke Probe..."></textarea>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: end;">
              <div>
                <div class="dws-sec-label">Số Vòng Tự Sửa</div>
                <input id="dws-max-rounds" class="studio-input" type="number" min="1" max="4" value="3" />
              </div>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #cbd5e1; cursor: pointer; padding-bottom: 6px;">
                <input id="dws-live-smoke" type="checkbox" checked />
                <span>Live Smoke Probe</span>
              </label>
            </div>

            <button id="btn-dws-run-evolve" class="studio-btn-primary" type="button" style="padding: 10px; font-weight: 700; font-size: 12px;">
              Tạo mã và chạy kiểm thử
            </button>
          </aside>

          <main class="dws-studio-right">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; gap: 6px;">
                <button id="btn-dws-code-skill" class="studio-btn-primary" type="button" style="padding: 4px 10px; font-size: 11.5px;">skill_*.py</button>
                <button id="btn-dws-code-test" class="action-btn" type="button" style="padding: 4px 10px; font-size: 11.5px;">test_skill_*.py</button>
              </div>

              <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                <select id="dws-version-select" class="studio-input" style="width: auto; min-width: 145px; padding: 4px 8px; font-size: 11px; background: #0b1120; color: #f8fafc;">
                  <option value="">Bản hiện tại</option>
                </select>
                <button id="btn-dws-activate-ver" class="action-btn" type="button" style="padding: 4px 9px; font-size: 11px;" disabled>Kích Hoạt Ver</button>
                <button id="btn-dws-manual-save" class="action-btn" type="button" style="padding: 4px 10px; font-size: 11px; border-color: rgba(16, 185, 129, 0.5); color: #6ee7b7;">Lưu Mới + Pytest</button>
                <button id="btn-dws-publish-cloud" class="action-btn" type="button" style="padding: 4px 10px; font-size: 11px; border-color: rgba(56, 189, 248, 0.55); color: #7dd3fc;" title="Đẩy Python Skill lên Cloud Hub (MongoDB) để đồng bộ và chia sẻ">Đẩy lên Cloud</button>
                <button id="btn-dws-hot-reload" class="action-btn" type="button" style="padding: 4px 9px; font-size: 11px;">Hot-Reload</button>
                <button id="btn-dws-delete-skill" class="action-btn" type="button" style="padding: 4px 9px; font-size: 11px; border-color: rgba(239, 68, 68, 0.45); color: #fca5a5;">Xóa Skill</button>
              </div>
            </div>

            <textarea id="dws-editor-skill" class="dws-code-editor" spellcheck="false" placeholder="# Mã nguồn skill_*.py sẽ hiển thị tại đây..."></textarea>
            <textarea id="dws-editor-test" class="dws-code-editor" spellcheck="false" style="display: none;" placeholder="# Mã nguồn unit test pytest (test_skill_*.py) sẽ hiển thị tại đây..."></textarea>

            <div>
              <div class="dws-catalog-line"><span class="dws-sec-label">Kết quả kiểm thử</span><button class="action-btn" id="dws-copy-studio" type="button" title="Sao chép nội dung terminal. Kiểm tra dữ liệu trước khi chia sẻ.">Copy log xưởng</button></div>
              <div id="dws-studio-log" class="dws-terminal">[READY] Mô tả đầu vào, đầu ra và ví dụ hoặc chọn một skill để sửa.</div>
            </div>
          </main>
        </div>
      </div>
    </div>

    <!-- TAB 3: SKILL CATALOG, CLOUD COMMUNITY & AUTOMATION RULES -->
    <div id="dws-view-hub" class="dws-view">
      <div class="dws-hub-shell">
        <div class="studio-tabs-bar" style="grid-template-columns: repeat(4, 1fr); margin-bottom: 10px; flex-shrink: 0;">
          <button id="tab-btn-tf-packs" class="studio-tab-btn active" type="button">
            <span>Kho 6 Pack (BM25)</span>
            <span id="tf-packs-count" class="badge" style="margin-left: 4px; font-size: 9px; padding: 1px 6px; background: rgba(56, 189, 248, 0.2); color: #7dd3fc;">…</span>
          </button>
          <button id="tab-btn-tf-skills" class="studio-tab-btn" type="button">
            <span>Skill Đã Đóng Gói</span>
            <span id="tf-skills-count" class="badge" style="margin-left: 4px; font-size: 9px; padding: 1px 6px;">0</span>
          </button>
          <button id="tab-btn-tf-cloud" class="studio-tab-btn" type="button">Cộng Đồng Cloud</button>
          <button id="tab-btn-tf-auto" class="studio-tab-btn" type="button">Tự Động Hóa &amp; CDP</button>
        </div>

        <!-- SUB-PANE 1: PACK SKILLS -->
        <div id="tf-pane-packs" style="display: flex; flex-direction: column; flex: 1; min-height: 0;">
          <div class="studio-section" style="margin-bottom: 8px; flex-shrink: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; flex-wrap: wrap;">
              <span class="studio-section-title" style="margin: 0;">Danh mục Skill và MCP</span>
              <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                <span id="tf-pack-wm-badge" class="badge" style="font-size: 9px; background: rgba(16, 185, 129, 0.16); color: #6ee7b7;">[$mem: 0]</span>
                <button id="btn-tf-pack-smoke-safe" class="action-btn" type="button" style="padding: 3px 8px; font-size: 10px; border-color: rgba(52, 211, 153, 0.5); color: #6ee7b7;" title="Kiểm thử nhanh các skill dữ liệu live an toàn (Weather, Forex, Crypto, RSS)">Smoke Test Live</button>
                <button id="btn-tf-pack-reload" class="action-btn" type="button" style="padding: 3px 8px; font-size: 10px;">Quét Lại Pack</button>
              </div>
            </div>
            <div id="tf-pack-profile-bar" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
              <span style="font-size:10px;color:#94a3b8;font-weight:600;margin-right:2px;">Hồ sơ Tool:</span>
              <button class="studio-btn-primary" type="button" data-pack-profile="all" style="padding:2px 8px;font-size:10px;">Tất cả</button>
              <button class="action-btn" type="button" data-pack-profile="dev" style="padding:2px 8px;font-size:10px;">Dev / Code</button>
              <button class="action-btn" type="button" data-pack-profile="office" style="padding:2px 8px;font-size:10px;">Văn phòng Google</button>
              <button class="action-btn" type="button" data-pack-profile="security" style="padding:2px 8px;font-size:10px;">Bảo mật &amp; Mạng</button>
              <button class="action-btn" type="button" data-pack-profile="research" style="padding:2px 8px;font-size:10px;">Nghiên cứu &amp; Data</button>
            </div>
            <div class="url-row" style="margin-bottom: 6px;">
              <input id="tf-pack-route-input" class="studio-input" type="text" placeholder="Nhập câu lệnh thử định tuyến BM25 hoặc lọc tên skill (vd: đọc mail gmail rồi tạo google sheet)..." />
              <button id="btn-tf-pack-route-test" class="studio-btn-primary" type="button" style="white-space: nowrap;">Test BM25</button>
            </div>
            <details id="tf-mcp-servers-details" style="margin-bottom:6px;border:1px solid rgba(56,189,248,0.22);border-radius:8px;padding:6px 8px;background:rgba(15,23,42,0.55);">
              <summary style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;font-weight:700;color:#7dd3fc;">
                <span>Máy chủ MCP</span>
                <span style="display:inline-flex;align-items:center;gap:6px;">
                  <span id="tf-mcp-pool-summary" style="font-weight:500;color:#94a3b8;font-size:10px;">[POOL: ...]</span>
                  <button id="btn-tf-mcp-pool-check" class="action-btn" type="button" style="padding:2px 7px;font-size:9.5px;">Kiểm Tra Pool</button>
                  <button id="btn-tf-mcp-reload" class="action-btn" type="button" style="padding:2px 7px;font-size:9.5px;">Reload MCP</button>
                </span>
              </summary>
              <div id="tf-mcp-servers-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(225px,1fr));gap:6px;margin-top:6px;"></div>
            </details>
            <div id="tf-pack-meta-log" class="tf-pipeline-log" style="max-height: 120px; overflow-y: auto; white-space: pre-wrap; margin-bottom: 0; font-size: 10px;">
              [PACK ADAPTER] Đang nạp danh mục 6 pack skills...
            </div>
          </div>
          <div id="tf-pack-skills-list" class="tf-skills-list">
            <div class="dash-sub">Đang tải danh sách tools...</div>
          </div>
        </div>

        <!-- SUB-PANE 2: CUSTOM PACKAGED SKILLS -->
        <div id="tf-pane-skills" style="display: none; flex-direction: column; flex: 1; min-height: 0;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 6px; flex-shrink: 0;">
            <span style="font-size: 11.5px; color: #94a3b8;">
              Danh sách Script nhanh đã kiểm chứng Sandbox trên máy này (tự động kích hoạt khi chat khớp từ khóa).
            </span>
            <button id="btn-tf-refresh-skills" class="action-btn" type="button" style="padding: 4px 9px; font-size: 10.5px; flex-shrink: 0;">Làm Mới</button>
          </div>
          <div id="tf-skills-list" class="tf-skills-list">
            <div class="dash-sub">Chưa có Skill tùy chỉnh nào được đóng gói.</div>
          </div>
        </div>

        <!-- SUB-PANE 3: CLOUD COMMUNITY -->
        <div id="tf-pane-cloud" style="display: none; flex-direction: column; flex: 1; min-height: 0;">
          <div class="studio-section" style="margin-bottom: 8px; flex-shrink: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div>
                <div class="studio-section-title" style="margin-bottom: 2px; display: flex; align-items: center; gap: 6px;">
                  <span>Tài Khoản Google &amp; Kho Cloud MongoDB</span>
                  <span id="tf-hub-health-badge" class="badge tf-badge-warn" style="font-size: 9px;">[HUB: ...]</span>
                </div>
                <div id="tf-cloud-auth-info" style="font-size: 11px; color: #cbd5e1;">
                  [GUEST] Đăng nhập Google để chia sẻ hoặc tải Skill từ kho cộng đồng.
                </div>
              </div>
              <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                <button id="btn-tf-google-login" class="studio-btn-primary" type="button" style="padding: 5px 11px; font-size: 11px;">Đăng Nhập Google</button>
                <button id="btn-tf-google-logout" class="action-btn" type="button" style="display: none; padding: 5px 10px; font-size: 11px; border-color: rgba(248, 113, 113, 0.45); color: #fca5a5;">Đăng Xuất</button>
                <button id="btn-tf-open-web-chat" class="action-btn" type="button" style="padding: 5px 10px; font-size: 11px; border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Mở Web Chat</button>
                <button id="btn-tf-sync-cog-memory" class="action-btn" type="button" style="padding: 5px 10px; font-size: 11px; border-color: rgba(167, 139, 250, 0.5); color: #ddd6fe;">Đồng Bộ Trí Nhớ</button>
                <button id="btn-tf-toggle-cloud-cfg" class="action-btn" type="button" style="padding: 5px 10px; font-size: 11px;">Cấu Hình Cloud</button>
              </div>
            </div>

            <div id="tf-cloud-config-box" style="display: none; margin-top: 9px; padding-top: 9px; border-top: 1px solid rgba(148, 163, 184, 0.2);">
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px;">
                <input id="tf-cfg-google-client-id" class="studio-input" type="text" placeholder="Google Client ID (xxxx.apps.googleusercontent.com)" />
                <input id="tf-cfg-google-secret" class="studio-input" type="password" placeholder="Google Client Secret (để trống nếu giữ nguyên)" />
              </div>
              <div style="display: grid; grid-template-columns: 1fr auto; gap: 6px; align-items: center;">
                <input id="tf-cfg-hub-url" class="studio-input" type="text" placeholder="https://duck-ai-3p5a.onrender.com" />
                <button id="btn-tf-save-cloud-cfg" class="studio-btn-primary" type="button" style="padding: 6px 12px; font-size: 11px;">Lưu Cấu Hình</button>
              </div>
            </div>
          </div>

          <div class="url-row" style="margin-bottom: 8px; flex-shrink: 0;">
            <input id="tf-cloud-search" class="studio-input" type="text" placeholder="Tìm tool cộng đồng (tên, mô tả, tác giả, trigger)..." />
            <select id="tf-cloud-lang-filter" class="studio-input" style="max-width: 135px; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
              <option value="all">Tất cả</option>
              <option value="powershell">PowerShell</option>
              <option value="python">Python</option>
            </select>
            <button id="btn-tf-cloud-fetch" class="action-btn" type="button" style="flex-shrink: 0; border-color: rgba(56, 189, 248, 0.5); color: #bae6fd;">Tải Danh Sách</button>
          </div>

          <div id="tf-cloud-status-log" class="tf-pipeline-log" style="margin-bottom: 8px; max-height: 56px; flex-shrink: 0;">
            [CLOUD HUB] Sẵn sàng kết nối kho Skill cộng đồng.
          </div>

          <div id="tf-cloud-skills-list" class="tf-skills-list">
            <div class="dash-sub">Chưa tải danh sách Skill cộng đồng. Hãy đăng nhập Google và bấm "Tải Danh Sách".</div>
          </div>
        </div>

        <!-- SUB-PANE 4: AUTOMATION RULES & CHROME CDP -->
        <div id="tf-pane-auto" style="display: none; flex-direction: column; flex: 1; min-height: 0;">
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; flex-shrink: 0;">
            <div class="studio-section" style="margin-bottom: 0;">
              <div class="studio-section-title" style="margin-bottom: 4px;">Gợi Ý Nhanh (1-Click Thêm Trigger)</div>
              <div id="tf-auto-presets" class="studio-chip-group" style="margin-bottom: 0;"></div>
            </div>
            <div class="studio-section" style="margin-bottom: 0;">
              <div class="studio-section-title" style="margin-bottom: 4px;">Chrome DevTools Protocol (CDP Port 9222)</div>
              <div class="url-row" style="margin-bottom: 4px;">
                <button id="btn-tf-cdp-launch" class="studio-btn-primary" type="button" style="flex: 1; font-size: 11px;">Mở Chrome CDP</button>
                <button id="btn-tf-cdp-tabs" class="action-btn" type="button" style="font-size: 11px;">Quét Tab</button>
              </div>
              <div id="tf-cdp-status-log" style="font-size: 10.5px; color: #94a3b8;">
                [CDP] Hỗ trợ Agent đọc DOM thật, điền form và trích xuất bảng web.
              </div>
            </div>
          </div>

          <div class="studio-section" style="margin-bottom: 8px; flex-shrink: 0;">
            <div class="studio-section-title" style="margin-bottom: 5px;">Tạo Rule Tự Động (Sự Kiện X -&gt; Chạy Skill Y)</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr 0.7fr 1.3fr; gap: 6px; margin-bottom: 6px;">
              <input id="tf-auto-name" class="studio-input" type="text" placeholder="Tên Rule (vd: Dọn RAM)" />
              <select id="tf-auto-trig-type" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
                <option value="interval_min">Định kỳ mỗi N phút</option>
                <option value="daily_time">Giờ cố định (HH:MM)</option>
                <option value="app_focus">Khi mở App (tên cửa sổ)</option>
                <option value="cpu_high">Khi CPU &gt;= %</option>
                <option value="ram_high">Khi RAM &gt;= GB</option>
              </select>
              <input id="tf-auto-trig-val" class="studio-input" type="text" placeholder="Giá trị (30 / 08:30)" />
              <select id="tf-auto-skill-select" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc;"></select>
            </div>
            <div class="url-row" style="margin-bottom: 0;">
              <input id="tf-auto-args" class="studio-input" type="text" placeholder='Tham số JSON (vd: {})' />
              <button id="btn-tf-add-auto-rule" class="studio-btn-primary" type="button" style="flex-shrink: 0;">Thêm Rule</button>
            </div>
          </div>

          <div id="tf-auto-rules-list" class="tf-skills-list">
            <div class="dash-sub">Chưa có Rule tự động nào.</div>
          </div>
        </div>
      </div>
    </div>
    <div id="dws-view-mcp" class="dws-view"></div>
  </div>

  <!-- LIGHTBOX ZOOM MODAL FOR CHARTS, SCREENSHOTS & WIDE TABLES -->
  <div id="duck-lightbox-modal" style="display: none;">
    <div class="dws-lightbox-shell">
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #334155; gap: 12px;">
        <span id="dws-lightbox-title" style="font-weight: 600; font-size: 13px; color: #e2e8f0;">Xem chi tiết</span>
        <div style="display: flex; gap: 6px; align-items: center;">
          <a id="dws-lightbox-download" class="studio-btn-primary" href="#" download style="display: none; padding: 4px 10px; font-size: 11px; text-decoration: none;">Tải Về</a>
          <button id="btn-dws-lightbox-close" class="action-btn" type="button" style="padding: 4px 10px; font-size: 11px;">Đóng (Esc)</button>
        </div>
      </div>
      <div id="dws-lightbox-body" style="padding: 14px; overflow: auto; background: #0b1120; max-height: 80vh;"></div>
    </div>
  </div>
`;
