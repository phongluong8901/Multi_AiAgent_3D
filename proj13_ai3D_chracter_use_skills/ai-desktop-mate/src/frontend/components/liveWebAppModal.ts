export const liveWebAppModalHtml = `
  <!-- LỚP QUẢ TRỨNG WEB APP BAY THEO SAU VỊT (NHƯ MÂY VÀ TINH LINH) -->
  <div id="duck-egg-flock-layer" aria-label="Trứng Web App đồng hành"></div>

  <!-- CỬA SỔ CHẠY TRỰC TIẾP LIVE WEB APP KHI ẤN VÀO TRỨNG HOẶC VỪA TẠO XONG -->
  <div id="live-web-app-modal" class="glass-panel dialog-resizable" style="display: none;" role="dialog" aria-label="Live Web App Viewer">
    <div class="panel-header live-app-header">
      <div class="live-app-title-wrap">
        <span class="live-app-egg-icon" aria-hidden="true">
          <svg width="16" height="18" viewBox="0 0 24 28" fill="none" stroke="#38bdf8" stroke-width="2">
            <path d="M12 2C7 2 3 10.5 3 17.5C3 22.8 7 26 12 26C17 26 21 22.8 21 17.5C21 10.5 17 2 12 2Z" fill="rgba(56,189,248,0.16)" />
            <path d="M6.5 15.5L10 13.5L13 16.5L17.5 14" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span id="live-app-title" class="panel-title">Duck Live Web App</span>
        <span id="live-app-url-badge" class="badge badge-live-app">Localhost</span>
      </div>
      <div class="live-app-actions">
        <button id="btn-live-app-code" class="btn-tiny" type="button" title="Xem mã nguồn HTML và tải về">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
          <span>Xem Code</span>
        </button>
        <button id="btn-live-app-pip" class="btn-tiny" type="button" title="Mở trong cửa sổ WebView nổi riêng">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><rect x="11" y="11" width="8" height="8" rx="1"></rect></svg>
          <span>Cửa Sổ Riêng</span>
        </button>
        <button id="btn-live-app-browser" class="btn-tiny" type="button" title="Mở bằng Chrome / Trình duyệt mặc định">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
          <span>Trình Duyệt</span>
        </button>
        <button id="btn-live-app-reload" class="btn-tiny" type="button" title="Tải lại ứng dụng">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path><path d="M3 21v-5h5"></path></svg>
          <span>Tải Lại</span>
        </button>
        <button id="btn-live-app-rollback" class="btn-tiny" type="button" style="display: none;" title="Hoàn tác về phiên bản trước đó (0 tốn token)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"></path><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"></path></svg>
          <span>Hoàn Tác</span>
        </button>
        <button id="btn-live-app-qr" class="btn-tiny" type="button" title="Hiện mã QR &amp; PIN để mở nhanh Live Web App trên điện thoại qua LAN">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3h-3z"></path><path d="M20 14v7h-6"></path></svg>
          <span>QR LAN</span>
        </button>
        <button id="btn-live-app-to-egg" class="btn-tiny accent" type="button" title="Thu gọn ứng dụng về lại quả trứng theo sau Vịt">
          <span>Thu Về Trứng</span>
        </button>
        <button id="btn-live-app-close" class="icon-btn-tiny" type="button" title="Đóng cửa sổ xem">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <!-- BANNER BẮT LỖI RUNTIME TỰ ĐỘNG + 1-CLICK AI SELF-HEAL -->
    <div id="live-app-error-bar" class="live-app-error-bar" style="display: none;">
      <div class="live-app-error-msg">
        <strong>[RUNTIME ERR]</strong>
        <span id="live-app-error-text"></span>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button id="btn-live-app-autofix" class="btn-tiny accent" type="button">AI Tự Sửa Lỗi</button>
        <button id="btn-live-app-err-dismiss" class="btn-tiny" type="button">Bỏ qua</button>
      </div>
    </div>

    <div class="live-app-frame-wrap">
      <iframe
        id="live-web-app-iframe"
        title="Duck Live Web App"
        sandbox="allow-scripts allow-forms allow-same-origin allow-modals allow-downloads allow-popups"
      ></iframe>

      <!-- NGĂN XEM & XUẤT MÃ NGUỒN .HTML -->
      <div id="live-app-code-drawer" class="live-app-code-drawer" style="display: none;">
        <div class="live-app-code-toolbar">
          <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">MÃ NGUỒN HTML5 ĐỘC LẬP</span>
          <div style="display:flex;gap:6px;">
            <button id="btn-live-app-copy-code" class="btn-tiny" type="button">Copy Code</button>
            <button id="btn-live-app-download-html" class="btn-tiny accent" type="button">Tải .html</button>
            <button id="btn-live-app-close-code" class="btn-tiny" type="button">Quay Lại App</button>
          </div>
        </div>
        <pre id="live-app-code-pre" class="live-app-code-pre"></pre>
      </div>

      <!-- POPOVER QR CODE MỞ NHANH TRÊN ĐIỆN THOẠI QUA LAN -->
      <div id="live-app-qr-popover" style="display:none;position:absolute;top:14px;right:14px;z-index:25;width:248px;padding:12px;border-radius:12px;background:rgba(15,23,42,0.96);border:1px solid rgba(56,189,248,0.45);box-shadow:0 16px 40px rgba(2,6,23,0.65);backdrop-filter:blur(10px);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">Mở Web App Qua LAN</span>
          <button id="btn-live-app-qr-close" class="icon-btn-tiny" type="button" title="Đóng QR">x</button>
        </div>
        <div id="live-app-qr-svg" style="padding:6px;background:#ffffff;border-radius:10px;width:fit-content;margin:0 auto;"></div>
        <div id="live-app-qr-url" style="margin-top:8px;font-size:10.5px;color:#e2e8f0;word-break:break-all;text-align:center;"></div>
        <div id="live-app-qr-pin" style="margin-top:4px;font-size:10.5px;color:#6ee7b7;text-align:center;"></div>
        <div style="display:flex;justify-content:center;margin-top:8px;">
          <button id="btn-live-app-qr-copy" class="btn-tiny accent" type="button">Sao Chép Link LAN</button>
        </div>
      </div>
    </div>

    <!-- THANH SỬA / NÂNG CẤP TRỰC TIẾP + CHIPS GỢI Ý 1-CLICK -->
    <div class="live-app-refine-wrap">
      <div class="live-app-quick-chips">
        <span class="live-app-chips-label">Sửa nhanh:</span>
        <button class="live-app-chip" type="button" data-quick-refine="Nâng cấp giao diện hiện đại hơn bằng DuckUI, thêm hero summary card, khoảng cách thoáng và màu sắc hài hòa.">Làm đẹp UI</button>
        <button class="live-app-chip" type="button" data-quick-refine="Kết nối dữ liệu thật 100% qua window.DuckSkills.run (đọc đúng tên trường JSON từ LIVE PROBE OUTPUT) hoặc window.DuckSkills.fetchJson, hiển thị badge LIVE API + giờ cập nhật và giữ giao diện tối DuckUI sắc nét.">Nối API thật</button>
        <button class="live-app-chip" type="button" data-quick-refine="Thêm biểu đồ trực quan bằng DuckUI.lineChart hoặc DuckUI.barChart hiển thị xu hướng dữ liệu ngay trên giao diện.">Thêm biểu đồ SVG</button>
        <button class="live-app-chip" type="button" data-quick-refine="Thêm thanh tìm kiếm nhanh, bộ lọc theo trạng thái/danh mục và nút xuất CSV bằng DuckUI.toCSV.">Thêm lọc &amp; tìm kiếm</button>
        <button class="live-app-chip" type="button" data-quick-refine="Chuyển sang DuckUI và thiết kế lại giao diện sắc nét, trực quan; xóa toàn bộ dữ liệu giả/mock và chỉ dùng dữ liệu thật từ API/DuckAppDB.">Đổi sang DuckUI</button>
      </div>
      <div id="live-app-refine-bar" class="live-app-refine-bar">
        <input
          id="inp-live-app-refine"
          type="text"
          placeholder="Sửa tiếp App này (vd: làm đẹp hơn, thêm lọc ưu tiên, thêm biểu đồ, thêm xuất CSV)..."
        />
        <button id="btn-live-app-refine" class="btn-tiny accent" type="button">Cập Nhật App</button>
        <span id="live-app-refine-status" class="live-app-refine-status"></span>
      </div>
    </div>

    <div class="live-app-footer">
      <div class="live-app-meta">
        <span id="live-app-summary">Sẵn sàng chạy trực tiếp không cần copy code.</span>
        <span id="live-app-lan-hint" class="live-app-lan-hint"></span>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button id="btn-live-app-toggle-eggs" class="btn-tiny" type="button" title="Ẩn hoặc hiện các quả trứng 3D trên màn hình (không xóa app)">Ẩn Trứng</button>
        <button id="btn-live-app-delete" class="btn-tiny danger" type="button" title="Xóa vĩnh viễn Web App &amp; quả trứng này">Xóa Trứng</button>
      </div>
    </div>
  </div>
`;
