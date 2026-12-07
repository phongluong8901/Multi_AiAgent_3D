export const siriVoiceOverlayHtml = /* html */ `
  <style>
    @keyframes siriCursorBlink {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0.15; }
    }
    @keyframes siriPulseRing {
      0% { transform: scale(0.88); opacity: 0.65; }
      75% { transform: scale(1.32); opacity: 0; }
      100% { transform: scale(1.32); opacity: 0; }
    }

    #siri-voice-overlay {
      position: fixed;
      left: 0;
      top: 0;
      z-index: 9800;
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      pointer-events: none;
      user-select: none;
      will-change: transform;
    }

    #siri-caption-pill {
      pointer-events: auto;
      max-width: 300px;
      min-width: 150px;
      border-radius: 18px;
      padding: 8px 14px;
      background: rgba(9, 13, 28, 0.86);
      backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid rgba(168, 85, 247, 0.36);
      box-shadow:
        0 14px 36px rgba(2, 6, 23, 0.68),
        0 0 24px rgba(56, 189, 248, 0.18);
      text-align: center;
      user-select: text;
      transition: border-color 0.25s ease, box-shadow 0.25s ease;
    }

    #siri-voice-overlay[data-state="listening"] #siri-caption-pill {
      border-color: rgba(236, 72, 153, 0.55);
      box-shadow:
        0 14px 36px rgba(2, 6, 23, 0.72),
        0 0 28px rgba(236, 72, 153, 0.26);
    }

    #siri-voice-overlay[data-state="thinking"] #siri-caption-pill {
      border-color: rgba(129, 140, 248, 0.55);
      box-shadow:
        0 14px 36px rgba(2, 6, 23, 0.72),
        0 0 28px rgba(99, 102, 241, 0.28);
    }

    #siri-voice-overlay[data-state="speaking"] #siri-caption-pill {
      border-color: rgba(52, 211, 153, 0.55);
      box-shadow:
        0 14px 36px rgba(2, 6, 23, 0.72),
        0 0 28px rgba(52, 211, 153, 0.26);
    }

    #siri-live-text {
      font-size: 13.5px;
      font-weight: 500;
      line-height: 1.46;
      color: #f8fafc;
      max-height: 120px;
      overflow-y: auto;
      word-break: break-word;
    }

    #siri-live-text.muted {
      color: #cbd5e1;
      font-weight: 500;
    }

    .siri-live-cursor {
      display: inline-block;
      width: 2px;
      height: 14px;
      margin-left: 3px;
      vertical-align: -2px;
      border-radius: 2px;
      background: #38bdf8;
      animation: siriCursorBlink 0.9s infinite;
    }

    #siri-orb-controls {
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .siri-orb-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
    }

    .siri-mini-circle-btn {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 1px solid rgba(148, 163, 184, 0.28);
      background: rgba(15, 23, 42, 0.76);
      backdrop-filter: blur(14px);
      color: #cbd5e1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(2, 6, 23, 0.45);
      transition: all 0.16s ease;
    }

    .siri-mini-circle-btn:hover {
      background: rgba(51, 65, 85, 0.92);
      border-color: rgba(248, 250, 252, 0.45);
      color: #ffffff;
      transform: scale(1.06);
    }

    .siri-mini-circle-btn.active {
      border-color: rgba(56, 189, 248, 0.65);
      background: rgba(14, 116, 144, 0.45);
      color: #7dd3fc;
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.35);
    }

    .siri-orb-wrap {
      position: relative;
      width: 76px;
      height: 76px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
      outline: none;
      filter: drop-shadow(0 0 18px rgba(168, 85, 247, 0.45)) drop-shadow(0 0 32px rgba(56, 189, 248, 0.3));
      transition: filter 0.25s ease, transform 0.16s ease;
    }

    #siri-voice-overlay[data-state="speaking"] .siri-orb-wrap {
      filter: drop-shadow(0 0 20px rgba(52, 211, 153, 0.5)) drop-shadow(0 0 34px rgba(56, 189, 248, 0.35));
    }

    .siri-orb-wrap:hover {
      transform: scale(1.05);
    }

    .siri-orb-wrap:active {
      transform: scale(0.95);
    }

    .siri-orb-ripple {
      position: absolute;
      inset: 4px;
      border-radius: 50%;
      border: 2px solid rgba(236, 72, 153, 0.6);
      pointer-events: none;
      opacity: 0;
    }

    #siri-voice-overlay[data-state="listening"] .siri-orb-ripple {
      animation: siriPulseRing 1.5s ease-out infinite;
    }

    #siri-voice-overlay[data-state="speaking"] .siri-orb-ripple {
      border-color: rgba(52, 211, 153, 0.6);
      animation: siriPulseRing 1.45s ease-out infinite;
    }

    #siri-orb-canvas {
      width: 76px;
      height: 76px;
      border-radius: 50%;
      display: block;
    }

    .siri-orb-center-icon {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.94);
      pointer-events: none;
      filter: drop-shadow(0 0 8px rgba(15, 23, 42, 0.8));
    }

    #siri-status-label {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: #e2e8f0;
      background: rgba(9, 13, 28, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 999px;
      padding: 2px 10px;
      text-shadow: 0 1px 4px rgba(2, 6, 23, 0.85);
      backdrop-filter: blur(10px);
    }

    .dock-btn-siri {
      color: #c084fc !important;
      position: relative;
    }

    .dock-btn-siri.siri-active {
      color: #f472b6 !important;
      background: rgba(236, 72, 153, 0.22) !important;
      box-shadow: 0 0 14px rgba(236, 72, 153, 0.45);
    }
  </style>

  <div id="siri-voice-overlay" data-state="idle">
    <div id="siri-caption-pill">
      <div id="siri-live-text" class="muted">Đang lắng nghe...</div>
    </div>

    <div id="siri-orb-controls">
      <div class="siri-orb-row">
        <button id="btn-siri-wake-word" class="siri-mini-circle-btn" type="button" title="Bật/Tắt chế độ rảnh tay gọi 'Này Vịt' / 'Vịt ơi' (giữ Ctrl+Shift+Space để Push-to-Talk)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 10v3"></path>
            <path d="M6 6v11"></path>
            <path d="M10 3v18"></path>
            <path d="M14 8v7"></path>
            <path d="M18 5v13"></path>
            <path d="M22 10v3"></path>
          </svg>
        </button>

        <button id="btn-siri-auto-loop" class="siri-mini-circle-btn active" type="button" title="Bật/Tắt tự nghe tiếp sau khi AI trả lời">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="17 1 21 5 17 9"></polyline>
            <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
            <polyline points="7 23 3 19 7 15"></polyline>
            <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
          </svg>
        </button>

        <button id="btn-siri-orb" class="siri-orb-wrap" type="button" title="Chạm để nói, gửi hoặc ngắt lời AI (Ctrl+Space)">
          <span class="siri-orb-ripple" aria-hidden="true"></span>
          <canvas id="siri-orb-canvas" width="152" height="152"></canvas>
          <span class="siri-orb-center-icon">
            <svg id="siri-orb-icon-mic" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
            <svg id="siri-orb-icon-stop" width="17" height="17" viewBox="0 0 24 24" fill="currentColor" style="display: none;">
              <rect x="6" y="6" width="12" height="12" rx="2.5"></rect>
            </svg>
          </span>
        </button>

        <button id="btn-siri-close" class="siri-mini-circle-btn" type="button" title="Đóng Siri (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div id="siri-status-label">Đang lắng nghe</div>
    </div>
  </div>
`;
