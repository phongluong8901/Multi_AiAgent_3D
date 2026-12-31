import { chatIcon } from './chatVisuals';

export interface ResourceReading {
  name: 'CPU' | 'RAM';
  value: string;
  limit: string;
}

export function createResourceNotice(readings: readonly ResourceReading[]): HTMLElement {
  const notice = document.createElement('div');
  notice.className = 'resource-notice';
  notice.setAttribute('role', 'alert');
  notice.innerHTML = `
    <strong>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z"/>
        <path d="M12 9v4m0 4h.01"/>
      </svg>
      Cảnh báo tài nguyên
    </strong>`;
  for (const { name, value, limit } of readings) {
    const row = document.createElement('div');
    const current = document.createElement('b');
    const threshold = document.createElement('span');
    current.textContent = `${name}  ${value}`;
    threshold.textContent = `Ngưỡng ${limit}`;
    row.append(current, threshold);
    notice.append(row);
  }
  return notice;
}

const headAvatarIcon = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5"></circle>
    <circle cx="11" cy="10" r="2.2"></circle>
    <path d="M7.5 15.2h9"></path>
    <path d="M9.5 17.5h5"></path>
  </svg>`;

export const speechBubbleHtml = `
  <!-- CỤM THOẠI & CHAT GỌN DUCK AI MATE -->
  <div id="speech-bubble" class="glass-panel duck-speech-balloon">
    <div class="bubble-header">
      <span class="bubble-grip" aria-hidden="true"></span>
      <span id="llm-badge" hidden></span>
      <span id="duck-mood-indicator" hidden></span>
      <button id="btn-minimize-bubble" type="button" aria-label="Thu nhỏ" title="Thu nhỏ">
        <svg viewBox="0 0 20 20" width="16" height="16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 10h10"/></svg>
      </button>
    </div>

    <div class="bubble-dialogue-card">
      <div id="suggestion-actions" style="display: none; gap: 6px; margin-top: 8px;">
        <button id="btn-sug-accept" class="btn-footer" type="button" style="background: rgba(52, 211, 153, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #6ee7b7;">Đồng ý</button>
        <button id="btn-sug-dismiss" class="btn-footer" type="button" style="background: rgba(148, 163, 184, 0.14); border-color: rgba(148, 163, 184, 0.3); color: #cbd5e1;">Để sau</button>
      </div>
    </div>

    <!-- KHUNG LỊCH SỬ CHAT MỞ RỘNG (Mặc định ẩn, mở khi bấm 'Lịch sử +' hoặc Dock Chat) -->
    <div id="chat-dialog-panel" style="display: none;">
      <div class="chat-history-toolbar">
        <strong>${chatIcon('chat', 15)} Hội thoại</strong>
        <div style="display: flex; align-items: center; gap: 4px;">
          <button id="btn-open-rich-workspace-sub" class="btn-expand-history" type="button" title="Mở Duck Chat">${chatIcon('expand', 13)} Mở rộng
          </button>
          <button id="btn-open-web-chat-bubble" class="btn-expand-history" type="button" title="Mở Web Chat đồng bộ">${chatIcon('globe', 13)} Web Chat
          </button>
          <button id="btn-clear-chat" class="icon-btn-tiny" type="button" title="Xóa toàn bộ lịch sử chat">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
          <button id="btn-close-chat" class="icon-btn-tiny" type="button" title="Thu gọn lịch sử">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
          </button>
        </div>
      </div>

      <div id="chat-history-list" class="chat-history-container">
        <div class="chat-msg msg-assistant">
          <div class="msg-author-tag">Duck AI</div>
          <div class="msg-bubble">
            Bạn muốn hỏi gì hôm nay? Chọn Mở rộng để xem lịch sử và đính kèm tệp.
          </div>
        </div>
      </div>

      <div id="chat-quick-suggestions" class="chat-chips-row">
        <button class="chat-chip" type="button" data-cmd="Kiểm tra hiệu năng app này">Hiệu năng App</button>
        <button class="chat-chip" type="button" data-cmd="Dọn RAM">Dọn RAM</button>
        <button class="chat-chip" type="button" data-cmd="Kiểm tra trí nhớ và thói quen">Trí nhớ</button>
        <button class="chat-chip" type="button" data-cmd="Tổng kết ngày hôm nay">Tổng kết ngày</button>
        <button class="chat-chip" type="button" data-cmd="Đổi sang NVIDIA MicroDuck">Vịt MicroDuck</button>
      </div>
    </div>

    <!-- THANH TRẢ LỜI NHANH THÔNG BÁO (ZALO / TELEGRAM / DISCORD) -->
    <div id="notif-quick-reply-bar" style="display: none; flex-direction: column; gap: 5px; margin: 4px 0 6px; padding: 7px 9px; border-radius: 8px; background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.45);">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
        <span id="notif-qr-header" style="font-size: 11px; font-weight: 600; color: #7dd3fc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">[TRẢ LỜI NHANH]</span>
        <button id="btn-notif-qr-close" type="button" style="border: none; background: transparent; color: #94a3b8; font-size: 11px; cursor: pointer; padding: 0 4px;">Đóng</button>
      </div>
      <div style="display: flex; gap: 4px;">
        <input id="notif-qr-input" type="text" placeholder="Nhắn trả lời nhanh..." style="flex: 1; min-width: 0; padding: 4px 7px; border-radius: 6px; border: 1px solid rgba(148,163,184,0.35); background: rgba(15,23,42,0.9); color: #f8fafc; font-size: 11px;" />
        <button id="btn-notif-qr-send" type="button" style="padding: 4px 8px; border-radius: 6px; border: none; background: #0284c7; color: #ffffff; font-size: 11px; font-weight: 600; cursor: pointer;">Gửi</button>
      </div>
      <div style="display: flex; gap: 4px;">
        <button id="btn-notif-qr-busy" type="button" style="flex: 1; padding: 3px 6px; border-radius: 5px; border: 1px solid rgba(148,163,184,0.3); background: rgba(30,41,59,0.85); color: #cbd5e1; font-size: 10px; cursor: pointer;">Đang bận xíu</button>
        <button id="btn-notif-qr-ok" type="button" style="flex: 1; padding: 3px 6px; border-radius: 5px; border: 1px solid rgba(148,163,184,0.3); background: rgba(30,41,59,0.85); color: #cbd5e1; font-size: 10px; cursor: pointer;">Ok bạn nhé</button>
      </div>
    </div>

    <!-- GỢI Ý ĐÓNG GÓI QUY TRÌNH AGENT THÀNH TOOL -->
    <div id="agent-suggest-tool-bar" style="display: none; margin: 4px 0 6px; padding: 6px 8px; border-radius: 8px; background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.4); align-items: center; justify-content: space-between; gap: 6px; font-size: 11px;">
      <span id="agent-suggest-tool-text" style="color: #d1fae5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">[GỢI Ý] Lưu quy trình vừa chạy thành Tool?</span>
      <div style="display: flex; gap: 4px; flex-shrink: 0;">
        <button id="btn-agent-save-as-tool" type="button" style="padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(16,185,129,0.7); background: rgba(16,185,129,0.28); color: #fff; font-size: 10px; font-weight: 600; cursor: pointer;">Đóng gói Tool</button>
        <button id="btn-agent-dismiss-tool" type="button" style="padding: 3px 6px; border-radius: 6px; border: 1px solid rgba(148,163,184,0.35); background: transparent; color: #cbd5e1; font-size: 10px; cursor: pointer;">Bỏ</button>
      </div>
    </div>

    <!-- THANH FILE ĐANG GHIM TRONG THANH CHAT -->
    <div id="chat-pinned-files-bar" class="chat-pinned-files-bar" style="display: none;"></div>
    <div id="bubble-paste-preview" style="display: none; gap: 6px; flex-wrap: wrap; align-items: center; margin: 4px 0;"></div>

    <!-- KHUNG NHẬP HỎI ĐÁP & RA LỆNH NHANH -->
    <div class="bubble-input-row">
      <div id="compact-composer">
        <input id="bubble-input" class="bubble-input" type="text" aria-label="Tin nhắn" placeholder="Nhắn Duck AI…" />
        <div id="bubble-content" class="bubble-text" role="status" aria-live="off"></div>
        <!-- TRẠNG THÁI SUY LUẬN / ĐANG CHẠY CÔNG CỤ ĐỘNG -->
        <div id="bubble-thinking-bar" class="bubble-thinking-bar" style="display: none;">
          <span class="thinking-pulse-icon" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path>
            </svg>
          </span>
          <span id="bubble-thinking-label" class="thinking-label">Đang suy nghĩ…</span>
          <span class="thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
        </div>
      </div>
      <input id="any-file-input" type="file" multiple accept=".docx,.pdf,.csv,.tsv,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.bmp,.txt,.json,.jsonl,.ndjson,.log,.md" style="display: none;" />
      <button id="btn-feed-file-btn" class="bubble-btn-file" type="button" title="Chọn hoặc kéo thả file vào Vịt để ghim vào thanh chat">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m20 11-9 9a6 6 0 1 1-8-9l9-9a4 4 0 1 1 6 6l-9 9a2 2 0 1 1-3-3l8-8"/>
        </svg>
      </button>
      <button id="btn-open-rich-workspace" type="button" title="Mở rộng trò chuyện" aria-label="Mở rộng trò chuyện">
        <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <path d="M14 4h6v6m0-6-7 7m-3 9H4v-6m0 6 7-7"/>
        </svg>
      </button>
      <button id="btn-voice-ptt" class="bubble-btn-file" type="button" title="Push-to-Talk kiểu Siri: Nói chuyện trực tiếp với Vịt AI (Ctrl+Space)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
          <line x1="12" y1="19" x2="12" y2="23"></line>
          <line x1="8" y1="23" x2="16" y2="23"></line>
        </svg>
      </button>
      <button id="btn-send-msg" class="bubble-btn-send" type="button" title="Gửi tin nhắn" aria-label="Gửi tin nhắn">
        ${chatIcon('send', 17)}
      </button>
    </div>
  </div>

  <!-- UI HÁ MỒM TRỰC QUAN (HÀM MỎ TRÊN / HỌNG XOÁY / LƯỠI / HÀM MỎ DƯỚI) -->
  <div id="file-ingest-mouth-hud" style="display: none;">
    <svg class="mouth-jaw-upper" viewBox="0 0 220 56" width="180" height="46" fill="none">
      <path d="M12 50 C20 12, 62 4, 110 4 C158 4, 200 12, 208 50 Q110 38 12 50 Z" fill="url(#upperBillGrad)" stroke="#fdba74" stroke-width="2.5" />
      <ellipse cx="82" cy="24" rx="5" ry="3.5" fill="#7c2d12" />
      <ellipse cx="138" cy="24" rx="5" ry="3.5" fill="#7c2d12" />
      <path d="M46 18 Q110 8 174 18" stroke="#fef08a" stroke-width="2" stroke-linecap="round" opacity="0.6" />
      <defs>
        <linearGradient id="upperBillGrad" x1="110" y1="4" x2="110" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#ea580c" />
        </linearGradient>
      </defs>
    </svg>

    <div class="mouth-cavity">
      <div class="mouth-suction-ring"></div>
      <div id="ingest-portal-sub" class="mouth-file-pill">PDF / CSV / EXCEL / IMG</div>
      <svg class="mouth-tongue" viewBox="0 0 120 34" width="104" height="30" fill="none">
        <path d="M10 30 Q60 0 110 30 Q60 36 10 30 Z" fill="#fb7185" stroke="#be123c" stroke-width="2" />
        <line x1="60" y1="14" x2="60" y2="30" stroke="#e11d48" stroke-width="2" stroke-linecap="round" opacity="0.7" />
      </svg>
    </div>

    <svg class="mouth-jaw-lower" viewBox="0 0 210 48" width="172" height="40" fill="none">
      <path d="M12 8 Q105 22 198 8 C186 40, 148 45, 105 45 C62 45, 24 40, 12 8 Z" fill="url(#lowerBillGrad)" stroke="#fb923c" stroke-width="2.5" />
      <defs>
        <linearGradient id="lowerBillGrad" x1="105" y1="8" x2="105" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#c2410c" />
          <stop offset="100%" stop-color="#f97316" />
        </linearGradient>
      </defs>
    </svg>
  </div>

  <!-- MODAL DASHBOARD PHÂN TÍCH FILE (5-TAB BI WORKSPACE) -->
  <div id="file-dashboard-modal" class="glass-panel" style="display: none;">
    <div class="fd-header">
      <div class="fd-header-brand">
        <span class="fd-header-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 3v18h18"></path>
            <rect x="7" y="10" width="3" height="7" rx="1"></rect>
            <rect x="12" y="6" width="3" height="11" rx="1"></rect>
            <rect x="17" y="13" width="3" height="4" rx="1"></rect>
          </svg>
        </span>
        <div style="min-width: 0; flex: 1;">
          <div id="fd-title" class="fd-title">[FILE DASHBOARD] Đang phân tích...</div>
          <div id="fd-meta" class="fd-meta">--</div>
        </div>
      </div>
      <div class="fd-header-actions">
        <select id="fd-sample-select" class="dash-select" style="padding: 5px 10px; font-size: 11.5px; max-width: 225px;" title="Nạp nhanh bộ dữ liệu mẫu chuẩn chuyên gia"></select>
        <select id="fd-sheet-select" class="dash-select" style="display: none; padding: 5px 10px; font-size: 11.5px;" title="Chuyển Sheet Excel"></select>
        <button id="btn-fd-fullscreen" class="btn-tiny" type="button" title="Mở rộng toàn màn hình / Thu gọn">Rộng</button>
        <button id="btn-fd-close" class="icon-btn-tiny" type="button" title="Đóng Dashboard Phân Tích">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <!-- THANH 6 TAB CHUYÊN NGHIỆP (BAO GỒM POWER BI CANVAS) -->
    <div class="fd-tabs-bar" role="tablist" aria-label="Các tab Dashboard dữ liệu">
      <button class="fd-tab-btn active" type="button" data-fd-tab="overview">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
        <span>Tổng Quan</span>
      </button>
      <button class="fd-tab-btn" type="button" data-fd-tab="powerbi">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1"></rect><rect x="14" y="3" width="7" height="5" rx="1"></rect><rect x="14" y="12" width="7" height="9" rx="1"></rect><rect x="3" y="16" width="7" height="5" rx="1"></rect></svg>
        <span>Power BI</span>
      </button>
      <button class="fd-tab-btn" type="button" data-fd-tab="profile">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V10"></path><path d="M18 20V4"></path><path d="M6 20v-4"></path><circle cx="12" cy="7" r="2"></circle></svg>
        <span>Hồ Sơ Dữ Liệu</span>
      </button>
      <button class="fd-tab-btn" type="button" data-fd-tab="table">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
        <span>Bảng Dữ Liệu</span>
      </button>
      <button class="fd-tab-btn" type="button" data-fd-tab="ai">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
        <span>Hỏi AI</span>
      </button>
      <button class="fd-tab-btn" type="button" data-fd-tab="source">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
        <span>Văn Bản</span>
      </button>
    </div>

    <div class="fd-body-scroll">
      <!-- TAB 1: TỔNG QUAN & BIỂU ĐỒ FULL-WIDTH -->
      <div id="fd-pane-overview" class="fd-tab-pane">
        <div id="fd-kpi-grid" class="fd-kpi-grid"></div>

        <div id="fd-overview-actions" class="fd-overview-actions">
          <div id="fd-overview-highlight" class="fd-overview-highlight">--</div>
          <div class="fd-overview-btns">
            <button id="btn-fd-jump-pbi" class="btn-tiny accent" type="button">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1"></rect><rect x="14" y="3" width="7" height="5" rx="1"></rect><rect x="14" y="12" width="7" height="9" rx="1"></rect><rect x="3" y="16" width="7" height="5" rx="1"></rect></svg>
              <span>Mở Power BI</span>
            </button>
            <button id="btn-fd-jump-table" class="btn-tiny" type="button">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
              <span>Bảng Dữ Liệu</span>
            </button>
            <button id="btn-fd-jump-ai" class="btn-tiny" type="button">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
              <span>Hỏi AI</span>
            </button>
          </div>
        </div>

        <div id="fd-eda-grid" class="fd-eda-grid" style="display: none; margin-top: 10px;">
          <div class="fd-eda-card">
            <div class="fd-sec-label" style="margin-bottom: 8px;">BÁO CÁO CHUYÊN GIA TỰ ĐỘNG (AUTO-EDA)</div>
            <div id="fd-eda-insights" class="fd-eda-list"></div>
          </div>
          <div class="fd-eda-card">
            <div class="fd-sec-label" style="margin-bottom: 8px;">BẢN ĐỒ CỘT &amp; PHÂN PHỐI NHANH (BẤM ĐỂ XEM)</div>
            <div id="fd-eda-colmap" class="fd-col-map-grid"></div>
          </div>
        </div>

        <div id="fd-chart-section" class="fd-section" style="display: none; margin-top: 10px;">
          <div class="fd-chart-head">
            <div class="fd-sec-label" style="margin-bottom: 0;">BIỂU ĐỒ TƯƠNG TÁC &amp; PHÂN TÍCH NHANH</div>
            <div id="fd-col-tabs" class="fd-col-tabs"></div>
          </div>
          <div id="fd-expert-insights" class="fd-expert-insights"></div>
          <div class="fd-chart-toolbar">
            <div id="fd-chart-type-tabs" class="fd-chart-type-tabs"></div>
            <div id="fd-pivot-controls" class="fd-scatter-controls" style="display: none;"></div>
            <div id="fd-scatter-controls" class="fd-scatter-controls" style="display: none;"></div>
          </div>
          <div style="position: relative;">
            <div id="fd-chart-bars" class="fd-chart-stage"></div>
            <div id="fd-chart-tooltip" class="fd-chart-tooltip" style="display: none;"></div>
          </div>
        </div>
      </div>

      <!-- TAB 2: POWER BI INTERACTIVE CANVAS -->
      <div id="fd-pane-powerbi" class="fd-tab-pane" style="display: none;">
        <div id="fd-powerbi-canvas" class="pbi-canvas"></div>
      </div>

      <!-- TAB 3: HỒ SƠ CHẤT LƯỢNG DỮ LIỆU & THỐNG KÊ TOÁN HỌC -->
      <div id="fd-pane-profile" class="fd-tab-pane" style="display: none;">
        <div id="fd-quality-banner" class="fd-section" style="margin-bottom: 12px;"></div>
        <div id="fd-stats-section" class="fd-section" style="display: none; margin-bottom: 12px;">
          <div class="fd-sec-label">THỐNG KÊ TOÁN HỌC CHI TIẾT CÁC CỘT SỐ</div>
          <div id="fd-stats-grid" class="fd-stats-grid"></div>
        </div>
        <div id="fd-corr-section" class="fd-section" style="display: none;">
          <div class="fd-sec-label">CẶP CỘT TƯƠNG QUAN MẠNH NHẤT (PEARSON TRÊN DỮ LIỆU ĐÃ NẠP)</div>
          <div id="fd-corr-list" class="fd-corr-list"></div>
        </div>
      </div>

      <!-- TAB 3: BẢNG DỮ LIỆU TƯƠNG TÁC -->
      <div id="fd-pane-table" class="fd-tab-pane" style="display: none;">
        <div id="fd-table-section" class="fd-section" style="display: none;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
            <div class="fd-sec-label" style="margin-bottom: 0;">BẢNG DỮ LIỆU TƯƠNG TÁC (BẤM TIÊU ĐỀ CỘT ĐỂ SẮP XẾP)</div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <input id="fd-table-search" class="dash-input" type="text" placeholder="Tìm nhanh trong bảng..." style="width: 230px; padding: 6px 10px; font-size: 12px;" />
              <span id="fd-table-page-info" style="font-size: 11.5px; color: #94a3b8;">--</span>
              <button id="btn-fd-page-prev" class="btn-tiny" type="button">Trước</button>
              <button id="btn-fd-page-next" class="btn-tiny" type="button">Sau</button>
            </div>
          </div>
          <div id="fd-table-wrap" class="fd-table-wrap" style="max-height: 460px;"></div>
        </div>
      </div>

      <!-- TAB 4: HỎI AI & TÓM TẮT -->
      <div id="fd-pane-ai" class="fd-tab-pane" style="display: none;">
        <div class="fd-section" style="margin-bottom: 12px;">
          <div class="fd-sec-label">HỎI ĐÁP TRỰC TIẾP VỀ FILE DỮ LIỆU NÀY</div>
          <div class="fd-ask-bar">
            <input id="fd-ask-ai-input" class="dash-input" type="text" placeholder="Nhập câu hỏi (vd: Top 5 cao nhất, phân tích xu hướng, tìm ngoại lai...)..." style="flex: 1; padding: 8px 12px; font-size: 12.5px;" />
            <button id="btn-fd-ask-ai" class="btn-tiny accent" type="button" style="padding: 8px 14px;">Hỏi AI</button>
            <button id="btn-fd-summarize" class="btn-tiny" type="button" style="padding: 8px 12px; background: rgba(139, 92, 246, 0.25); border-color: rgba(167, 139, 250, 0.5); color: #e9d5ff;">Tóm Tắt Tự Động</button>
          </div>
          <div class="fd-ai-chips">
            <button class="fd-ai-chip" type="button" data-fd-q="Liệt kê Top 5 bản ghi nổi bật nhất và giải thích ngắn gọn.">Top 5 nổi bật</button>
            <button class="fd-ai-chip" type="button" data-fd-q="Kiểm tra các giá trị ngoại lai (outliers), dữ liệu thiếu và đề xuất làm sạch.">Soi bất thường &amp; làm sạch</button>
            <button class="fd-ai-chip" type="button" data-fd-q="Viết tóm tắt điều hành (Executive Summary) 5 gạch đầu dòng cho báo cáo.">Tóm tắt báo cáo</button>
            <button class="fd-ai-chip" type="button" data-fd-q="Đề xuất 3 hành động tối ưu cụ thể dựa trên số liệu trong file này.">Đề xuất hành động</button>
          </div>
        </div>

        <div id="fd-ai-summary-section" class="fd-section" style="display: none; border-color: rgba(167, 139, 250, 0.45); background: rgba(76, 29, 149, 0.16);">
          <div class="fd-sec-label" style="color: #ddd6fe;">KẾT QUẢ PHÂN TÍCH TỪ AI</div>
          <div id="fd-ai-summary-box" class="fd-excerpt-box" style="max-height: 360px; font-size: 13px; line-height: 1.6;"></div>
        </div>
      </div>

      <!-- TAB 5: VĂN BẢN / NGUỒN THÔ -->
      <div id="fd-pane-source" class="fd-tab-pane" style="display: none;">
        <div id="fd-excerpt-section" class="fd-section">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div class="fd-sec-label" style="margin-bottom: 0;">VĂN BẢN TRÍCH XUẤT / NGUỒN DỮ LIỆU THÔ</div>
            <button id="btn-fd-copy-source" class="btn-tiny" type="button">Copy Văn Bản</button>
          </div>
          <div id="fd-excerpt-box" class="fd-excerpt-box" style="max-height: 460px;"></div>
        </div>
      </div>
    </div>

    <div class="fd-footer">
      <div class="fd-footer-left">
        <button id="btn-fd-export-svg" class="btn-footer" type="button">Tải Biểu Đồ (.svg)</button>
        <button id="btn-fd-export-csv" class="btn-footer" type="button">Xuất CSV</button>
        <button id="btn-fd-export-html" class="btn-footer" type="button">Xuất Báo Cáo HTML</button>
        <button id="btn-fd-copy" class="btn-footer" type="button">Copy Báo Cáo</button>
      </div>
      <div class="fd-footer-right">
        <button id="btn-fd-open-liveweb" class="btn-footer" type="button" style="background: rgba(14, 165, 233, 0.22); border-color: rgba(56, 189, 248, 0.52); color: #bae6fd;">Live Web Dashboard</button>
        <button id="btn-fd-close-footer" class="btn-footer" type="button">Đóng</button>
      </div>
    </div>
  </div>

  <div id="companion-dock" class="glass-panel">
    <div id="companion-dock-left" class="dock-wing dock-wing-left">
      <button id="dock-btn-left" class="dock-btn" type="button" title="Bật/Tắt Dashboard Trái">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
        </svg>
      </button>
      <button id="dock-btn-chat" class="dock-btn" type="button" title="Duck Chat · Hội thoại và Xưởng Skill" aria-label="Duck Chat">
        ${chatIcon('chat', 18)}
      </button>
      <span class="dock-sep" aria-hidden="true"></span>
      <button id="dock-btn-pc-control" class="dock-btn" type="button" title="Điều Khiển Máy Tính &amp; Màn Hình Mini (PiP)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
          <line x1="8" y1="21" x2="16" y2="21"></line>
          <line x1="12" y1="17" x2="12" y2="21"></line>
        </svg>
      </button>
      <button id="dock-btn-english" class="dock-btn dock-btn-english" type="button" title="Học Tiếng Anh (Flashcard MongoDB, SRS SM-2, Quiz &amp; Luyện Nói Mic)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
        </svg>
      </button>
      <span class="dock-sep" aria-hidden="true"></span>
    </div>

    <button id="dock-btn-toggle" class="dock-btn dock-btn-toggle" type="button" aria-expanded="false" title="Mở Menu Công Cụ Nhanh">
      <svg class="dock-toggle-icon-menu" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="2"></rect>
        <rect x="14" y="3" width="7" height="7" rx="2"></rect>
        <rect x="14" y="14" width="7" height="7" rx="2"></rect>
        <rect x="3" y="14" width="7" height="7" rx="2"></rect>
      </svg>
      <svg class="dock-toggle-icon-close" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
      <span id="dock-toggle-ready-dot" class="tarot-ready-dot" style="display: none;"></span>
    </button>

    <div id="companion-dock-right" class="dock-wing dock-wing-right">
      <span class="dock-sep" aria-hidden="true"></span>
      <button id="dock-btn-studio" class="dock-btn" type="button" title="Cấu Hình Hệ Thống &amp; Studio 3D">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
      </button>
      <button id="dock-btn-master-math" class="dock-btn dock-btn-math" type="button" title="Master Math — Mô Phỏng &amp; Trực Quan Hóa Toán Học 12 Năm (Lớp 1-12)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 4H6l6 8-6 8h12"></path>
        </svg>
        <span class="dock-btn-math-label">Master Math</span>
      </button>
      <button id="dock-btn-books" class="dock-btn dock-btn-books" type="button" title="Sách &amp; Sách Nói — Kho Tinh Tuyển, Gutenberg, LibriVox, Wikisource Việt &amp; Đọc TTS">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
          <path d="M9 7h6"></path>
          <path d="M9 11h4"></path>
        </svg>
      </button>
      <button id="dock-btn-slam" class="dock-btn dock-btn-slam" type="button" title="SLAM — Chế Độ Huấn Luyện (Vẽ Map &amp; Tìm Đồ Ăn)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="9"></circle>
          <circle cx="12" cy="12" r="4.5"></circle>
          <path d="M12 12l5.8-5.8"></path>
          <circle cx="12" cy="12" r="1.4" fill="currentColor"></circle>
        </svg>
      </button>
      <button id="dock-btn-rocket-sim" class="dock-btn dock-btn-rocket-sim" type="button" title="Mô phỏng tên lửa — Multi-Physics 3D Core (Rapier3D + Bevy)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"></path>
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"></path>
          <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"></path>
          <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"></path>
        </svg>
      </button>
      <button id="dock-btn-skyduck" class="dock-btn" type="button" title="SkyDuck" aria-label="SkyDuck">
        ${headAvatarIcon}
      </button>
      <button id="dock-btn-live-web" class="dock-btn" type="button" title="Live Web Studio — Tạo Nhanh &amp; Quản Lý Web App Độc Lập">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3"></rect>
          <path d="M3 9h18"></path>
          <path d="M9 21V9"></path>
        </svg>
      </button>
      <button id="dock-btn-map" class="dock-btn" type="button" title="Bản Đồ 2D / 3D Buildings / Globe &amp; Vịt Xâm Nhập">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon>
          <line x1="8" y1="2" x2="8" y2="18"></line>
          <line x1="16" y1="6" x2="16" y2="22"></line>
        </svg>
      </button>
      <button id="dock-btn-edge-peek" class="dock-btn" type="button" title="Nép Mép Màn Hình (Alt+W)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"></rect>
          <line x1="15" y1="3" x2="15" y2="21"></line>
          <polyline points="9 9 12 12 9 15"></polyline>
        </svg>
      </button>
      <button id="dock-btn-rollers" class="dock-btn dock-btn-rollers" type="button" data-rl-toggle-rollers="icon" aria-pressed="false" title="Bật / Tắt Bánh Xe Patin 3D">
        <svg class="roller-skate-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <g class="roller-trails">
            <line x1="1.5" y1="12.5" x2="4.5" y2="12.5"></line>
            <line x1="2.2" y1="15.5" x2="5.0" y2="15.5"></line>
          </g>
          <g class="roller-boot">
            <path d="M8 4.5h5.2v4.8c0 1.4.8 2.4 2.4 2.7l2.6.5c1.1.2 1.8 1.1 1.8 2.2v1.3H7.2a1.2 1.2 0 0 1-1.2-1.2V6.5A2 2 0 0 1 8 4.5z" fill="currentColor" fill-opacity="0.16"></path>
            <path d="M11 7.2h2.2M11 9.6h2.2"></path>
            <line x1="6.5" y1="16.4" x2="19.5" y2="16.4"></line>
          </g>
          <g class="roller-wheel roller-wheel-l">
            <circle cx="9.2" cy="19.2" r="2.1"></circle>
            <line x1="9.2" y1="17.5" x2="9.2" y2="20.9"></line>
            <line x1="7.5" y1="19.2" x2="10.9" y2="19.2"></line>
          </g>
          <g class="roller-wheel roller-wheel-r">
            <circle cx="17.0" cy="19.2" r="2.1"></circle>
            <line x1="17.0" y1="17.5" x2="17.0" y2="20.9"></line>
            <line x1="15.3" y1="19.2" x2="18.7" y2="19.2"></line>
          </g>
        </svg>
      </button>
      <span class="dock-sep" aria-hidden="true"></span>
      <button id="dock-btn-p2p" class="dock-btn" type="button" title="Đấu Trường P2P PK &amp; Điều Khiển Chéo (Cross-PC)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"></polyline>
          <line x1="13" y1="19" x2="19" y2="13"></line>
          <line x1="16" y1="16" x2="20" y2="20"></line>
          <line x1="19" y1="21" x2="21" y2="19"></line>
          <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"></polyline>
          <line x1="5" y1="14" x2="9" y2="18"></line>
          <line x1="7" y1="17" x2="4" y2="20"></line>
          <line x1="3" y1="19" x2="5" y2="21"></line>
        </svg>
      </button>
      <button id="dock-btn-tarot" class="dock-btn dock-btn-tarot" type="button" title="Bốc Thẻ Tarot &amp; Tử Vi Vận Mệnh (Mỗi 6 giờ)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2.5"></rect>
          <polygon points="12 7 13.4 10.6 17 12 13.4 13.4 12 17 10.6 13.4 7 12 10.6 10.6 12 7"></polygon>
        </svg>
        <span id="dock-tarot-ready-dot" class="tarot-ready-dot" style="display: none;"></span>
      </button>
      <button id="dock-btn-anim" class="dock-btn dock-btn-anim" type="button" title="Quản Lý Hoạt Ảnh, Hành Động &amp; Trạng Thái Nhân Vật">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.6 7.2 20 9 13.6 4 10l6.1-1.2z"></path>
        </svg>
      </button>
      <button id="dock-btn-storage" class="dock-btn" type="button" title="Quản Lý Bộ Nhớ, Kiểm Soát Dung Lượng &amp; Dọn File Phình">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="22" y1="12" x2="2" y2="12"></line>
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>
          <line x1="6" y1="16" x2="6.01" y2="16"></line>
          <line x1="10" y1="16" x2="10.01" y2="16"></line>
        </svg>
      </button>
      <button id="dock-btn-ocr" class="dock-btn dock-btn-ocr" type="button" title="OCR Dịch Nhanh (Chỉ &amp; Ấn vào chữ hoặc Kéo khoanh vùng · Alt+Q)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 7V4h3"></path>
          <path d="M17 4h3v3"></path>
          <path d="M4 17v3h3"></path>
          <path d="M17 20h3v-3"></path>
          <path d="M8 9h8"></path>
          <path d="M12 9v6"></path>
          <path d="M9.5 15h5"></path>
        </svg>
      </button>
      <button id="dock-btn-character" class="dock-btn dock-btn-character" type="button" title="Nhân Vật, Skin &amp; Cấu Hình Vật Lý 3D">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="6" width="16" height="12" rx="3"></rect>
          <path d="M12 2v4"></path>
          <circle cx="9.5" cy="11.5" r="1.1" fill="currentColor"></circle>
          <circle cx="14.5" cy="11.5" r="1.1" fill="currentColor"></circle>
          <path d="M9 15h6"></path>
          <path d="M8 18v3M16 18v3"></path>
        </svg>
      </button>
      <button id="dock-btn-accessories" class="dock-btn dock-btn-accessories" type="button" title="Tủ Phụ Kiện 3D, Bánh Xe Patin &amp; Chế Độ Random Đeo Đồ">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 5a2 2 0 1 0-2-2"></path>
          <path d="M12 5v2.2"></path>
          <path d="M12 7.2 3.6 13a1.7 1.7 0 0 0 1 3.1h14.8a1.7 1.7 0 0 0 1-3.1L12 7.2Z"></path>
          <path d="M7.5 19.5h9"></path>
        </svg>
        <span id="dock-acc-status-dot" class="dock-acc-status-dot" style="display: none;"></span>
      </button>
      <button id="dock-btn-calendar" class="dock-btn dock-btn-calendar" type="button" title="Lịch Âm Dương Vạn Niên &amp; Hẹn Lịch Nhắc Nhở">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2.5"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
          <circle cx="12" cy="15.5" r="1.4" fill="currentColor"></circle>
        </svg>
        <span id="dock-cal-alarm-dot" class="dock-cal-alarm-dot" style="display: none;"></span>
      </button>
      <button id="dock-btn-head-avatar" class="dock-btn dock-btn-head-avatar" type="button" title="Đầu Vịt Tròn 3D · Lip-Sync, Biểu Cảm &amp; Xuất Button App">
        ${headAvatarIcon}
      </button>
    </div>
  </div>
`;

