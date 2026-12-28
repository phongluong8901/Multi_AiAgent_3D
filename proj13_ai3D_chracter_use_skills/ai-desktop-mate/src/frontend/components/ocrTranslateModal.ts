export const ocrTranslateModalHtml = `
  <!-- LỚP PHỦ CHỈ-ẤN DỊCH HOẶC KÉO KHOANH VÙNG OCR -->
  <div id="ocr-snip-overlay" style="display: none;">
    <div id="ocr-snip-banner">
      <div class="ocr-snip-banner-title">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7V4h3"></path><path d="M17 4h3v3"></path><path d="M4 17v3h3"></path><path d="M17 20h3v-3"></path>
          <path d="M8 9h8"></path><path d="M12 9v6"></path>
        </svg>
        <span>OCR Dịch Nhanh: Chỉ &amp; ấn vào chữ hoặc kéo khoanh vùng</span>
      </div>
      <div class="ocr-snip-controls">
        <div class="ocr-click-mode-seg" role="group" aria-label="Cỡ khung khi chỉ &amp; ấn vào chữ">
          <button type="button" class="ocr-mode-pill" data-ocr-click-mode="word" title="Chỉ &amp; ấn vào 1 từ / cụm ngắn (240x52px)">Từ</button>
          <button type="button" class="ocr-mode-pill active" data-ocr-click-mode="line" title="Chỉ &amp; ấn vào 1 dòng chữ (460x66px)">Dòng</button>
          <button type="button" class="ocr-mode-pill" data-ocr-click-mode="block" title="Chỉ &amp; ấn vào cả đoạn văn (520x165px)">Đoạn</button>
        </div>
        <select id="select-ocr-snip-lang" class="ocr-snip-lang-select" title="Ngôn ngữ đích">
          <option value="vi">-> VI</option>
          <option value="en">-> EN</option>
          <option value="ja">-> JA</option>
          <option value="ko">-> KO</option>
          <option value="zh-CN">-> ZH</option>
          <option value="fr">-> FR</option>
        </select>
        <button id="btn-ocr-snip-continuous" type="button" class="ocr-snip-mini-btn" title="Bật chế độ quét liên tiếp: chỉ &amp; ấn dịch nhiều chữ nối tiếp nhau không cần mở lại (Esc để thoát)">Liên tiếp: TẮT</button>
        <button id="btn-ocr-snip-open-modal" type="button" class="ocr-snip-mini-btn" title="Mở bảng OCR đầy đủ để dán hoặc sửa văn bản">Bảng lớn</button>
        <button id="btn-ocr-snip-cancel" type="button" class="ocr-snip-mini-btn danger" title="Thoát chế độ quét (Esc)">Esc</button>
      </div>
    </div>
    <div id="ocr-hover-box" style="display: none;">
      <span id="ocr-hover-label">Click dịch Dòng</span>
    </div>
    <div id="ocr-snip-rect" style="display: none;">
      <span id="ocr-snip-dims">0 x 0 px</span>
    </div>
  </div>

  <!-- KHUNG ĐÁNH DẤU VÙNG CHỮ VỪA QUÉT -->
  <div id="ocr-anchor-highlight" style="display: none;"></div>

  <!-- THẺ DỊCH NỔI NGAY BÊN CẠNH CHỮ VỪA CHỈ / KHOANH -->
  <div id="ocr-inline-popover" class="glass-panel ocr-inline-popover" style="display: none;">
    <div class="ocr-pop-header">
      <div class="ocr-pop-title">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7V4h3"></path><path d="M17 4h3v3"></path><path d="M4 17v3h3"></path><path d="M17 20h3v-3"></path>
          <path d="M8 9h8"></path><path d="M12 9v6"></path>
        </svg>
        <span>OCR Dịch Nhanh</span>
        <span id="ocr-pop-badge" class="badge ocr-pop-badge">--</span>
      </div>
      <div class="ocr-pop-head-right">
        <select id="select-ocr-pop-history" class="ocr-pop-lang ocr-pop-history" title="Xem lại 10 lần dịch gần nhất" style="display: none;"></select>
        <select id="select-ocr-pop-lang" class="ocr-pop-lang" title="Đổi ngôn ngữ dịch ngay">
          <option value="vi">VI</option>
          <option value="en">EN</option>
          <option value="ja">JA</option>
          <option value="ko">KO</option>
          <option value="zh-CN">ZH</option>
          <option value="fr">FR</option>
        </select>
        <button id="btn-ocr-pop-pin" class="icon-btn-tiny" type="button" title="Ghim thẻ dịch (không tự ẩn khi quét tiếp hoặc bấm Esc)">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>
        </button>
        <button id="btn-ocr-pop-expand" class="icon-btn-tiny" type="button" title="Mở rộng bảng OCR đầy đủ">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
        </button>
        <button id="btn-ocr-pop-close" class="icon-btn-tiny" type="button" title="Đóng (Esc)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <div class="ocr-pop-body">
      <div id="ocr-pop-translated" class="ocr-pop-translated">Đang quét chữ và dịch...</div>
      <div id="ocr-pop-source" class="ocr-pop-source"></div>
    </div>

    <div class="ocr-pop-actions">
      <button id="btn-ocr-pop-resnip" class="action-btn ocr-pop-btn-primary" type="button" title="Quét / chỉ vào chữ khác ngay">Quét tiếp</button>
      <button id="btn-ocr-pop-ai" class="action-btn" type="button" title="Dịch lại tự nhiên bằng AI">Dịch AI</button>
      <button id="btn-ocr-pop-speak" class="action-btn" type="button" title="Đọc to bản dịch">Đọc</button>
      <button id="btn-ocr-pop-copy" class="action-btn" type="button" title="Sao chép bản dịch">Copy</button>
      <button id="btn-ocr-pop-vocab" class="action-btn" type="button" title="Lưu vào sổ từ Tiếng Anh">Lưu từ</button>
    </div>
  </div>

  <!-- HỘP THOẠI KẾT QUẢ OCR & DỊCH THUẬT ĐA NGÔN NGỮ (CHẾ ĐỘ MỞ RỘNG) -->
  <div id="ocr-translate-modal" class="glass-panel" style="display: none;">
    <div class="panel-header">
      <div class="panel-title">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 7V4h3"></path>
          <path d="M17 4h3v3"></path>
          <path d="M4 17v3h3"></path>
          <path d="M17 20h3v-3"></path>
          <line x1="7" y1="12" x2="17" y2="12"></line>
        </svg>
        <span>OCR Cắt Vùng &amp; Dịch Thuật</span>
      </div>
      <div style="display: flex; align-items: center; gap: 6px;">
        <button id="btn-ocr-resnip" class="btn-expand-history" type="button" title="Chỉ &amp; ấn vào chữ hoặc kéo cắt vùng mới">Quét / Dịch Khác</button>
        <button id="btn-close-ocr-modal" class="icon-btn-tiny" type="button" title="Đóng bảng OCR (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div id="ocr-preview-wrap">
      <img id="ocr-preview-img" alt="Ảnh vùng cắt OCR" />
      <div id="ocr-meta-info" class="fd-meta">Sẵn sàng cắt vùng màn hình...</div>
    </div>

    <div class="url-row" style="margin: 8px 0; align-items: center;">
      <select id="select-ocr-target-lang" class="studio-input" style="flex: 1; background: rgba(15, 23, 42, 0.9); color: #f8fafc;">
        <option value="vi">Dịch sang: Tiếng Việt (VI)</option>
        <option value="en">Dịch sang: English (EN)</option>
        <option value="ja">Dịch sang: Tiếng Nhật (JA)</option>
        <option value="ko">Dịch sang: Tiếng Hàn (KO)</option>
        <option value="zh-CN">Dịch sang: Tiếng Trung (ZH)</option>
        <option value="fr">Dịch sang: Tiếng Pháp (FR)</option>
      </select>
      <button id="btn-ocr-retranslate" class="studio-btn-primary" type="button">Dịch Nhanh</button>
      <button id="btn-ocr-ai-translate" class="action-btn" type="button" style="border-color: rgba(167, 139, 250, 0.5); color: #ddd6fe;">Dịch AI</button>
      <span id="ocr-engine-badge" class="badge" style="font-size: 9.5px;">--</span>
    </div>

    <div class="ocr-grid">
      <div class="ocr-col">
        <div class="fd-sec-label">VĂN BẢN OCR QUÉT ĐƯỢC (CÓ THỂ CHỈNH SỬA)</div>
        <textarea id="ocr-source-text" class="ocr-textarea" rows="6" placeholder="Văn bản quét từ ảnh vùng cắt..."></textarea>
      </div>
      <div class="ocr-col">
        <div class="fd-sec-label" style="color: #6ee7b7;">BẢN DỊCH THUẬT</div>
        <textarea id="ocr-translated-text" class="ocr-textarea" rows="6" placeholder="Kết quả dịch thuật sẽ hiển thị ở đây..."></textarea>
      </div>
    </div>

    <div class="fd-footer" style="margin-top: 8px; flex-wrap: wrap;">
      <button id="btn-ocr-copy-src" class="btn-footer" type="button">Copy Gốc</button>
      <button id="btn-ocr-copy-dst" class="btn-footer" type="button" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #6ee7b7;">Copy Bản Dịch</button>
      <button id="btn-ocr-speak-dst" class="btn-footer" type="button">Đọc To</button>
      <button id="btn-ocr-save-vocab" class="btn-footer" type="button" style="background: rgba(99, 102, 241, 0.24); border-color: rgba(129, 140, 248, 0.5); color: #c7d2fe;">Lưu Từ TA</button>
      <button id="btn-ocr-send-chat" class="btn-footer" type="button" style="background: rgba(56, 189, 248, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #7dd3fc;">Đưa Vào Chat</button>
    </div>
  </div>
`;
