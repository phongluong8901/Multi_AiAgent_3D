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
        <div class="live-app-vp-group" role="group" aria-label="Kích thước khung xem">
          <button class="btn-tiny live-app-vp-btn active" type="button" data-live-vp="desktop" title="Khung Desktop chuẩn (980x680)">Desktop</button>
          <button class="btn-tiny live-app-vp-btn" type="button" data-live-vp="wide" title="Khung Rộng tối đa màn hình">Rộng</button>
          <button class="btn-tiny live-app-vp-btn" type="button" data-live-vp="mobile" title="Mô phỏng Mobile (420px)">Mobile</button>
        </div>
        <button id="btn-live-app-open-studio" class="btn-tiny" type="button" title="Mở Live Web Studio để tạo nhanh một Web App độc lập mới">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          <span>Tạo App Mới</span>
        </button>
        <button id="btn-live-app-code" class="btn-tiny" type="button" title="Xem mã nguồn HTML và tải về">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
          <span>Xem Code</span>
        </button>
        <button id="btn-live-app-inspector" class="btn-tiny" type="button" title="Theo dõi lịch sử gọi MCP, Skill và API trực tiếp">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
          <span>API Log</span>
          <span id="live-app-inspector-badge" class="live-app-inspector-badge" style="display: none;">0</span>
        </button>
        <button id="btn-live-app-clone" class="btn-tiny" type="button" title="Tạo bản sao độc lập của Web App này để chỉnh sửa thử nghiệm">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
          <span>Nhân Bản</span>
        </button>
        <button id="btn-live-app-open-folder" class="btn-tiny" type="button" title="Mở thư mục mã nguồn trong outputs_live_web">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          <span>Thư Mục</span>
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
        <button id="btn-live-app-duck-head" class="btn-tiny accent" type="button" title="Bật / Tắt Đầu Vịt Tròn 3D nhúng thử ngay trong Live Web App">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><circle cx="11" cy="10" r="2"></circle><path d="M8 15h8"></path></svg>
          <span>Đầu Vịt 3D</span>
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
    <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#bfd7ed;padding:4px 12px"><input type="checkbox" id="live-auto-once">Gửi lỗi tiếp theo cho AI sửa một lần</label>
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

      <!-- NGĂN CHỈNH SỬA MÃ NGUỒN .HTML (HỖ TRỢ SPLIT-VIEW & LƯU PHIÊN BẢN MỚI) -->
      <div id="live-app-code-drawer" class="live-app-code-drawer" style="display: none;">
        <div class="live-app-code-toolbar">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">HTML5 EDITOR</span>
            <div class="live-app-vp-group" role="group" aria-label="Chế độ xem Editor">
              <button id="btn-live-view-app" class="btn-tiny live-app-mode-btn" type="button">App</button>
              <button id="btn-live-view-split" class="btn-tiny live-app-mode-btn active" type="button">Split</button>
              <button id="btn-live-view-code" class="btn-tiny live-app-mode-btn" type="button">Code</button>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="btn-live-app-preview-code" class="btn-tiny" type="button" title="Xem trước mã vừa sửa (Ctrl+Enter)">Xem Thử</button>
            <button id="btn-live-app-save-code" class="btn-tiny accent" type="button" title="Lưu thành phiên bản mới & giữ lịch sử Hoàn Tác (Ctrl+S)">Lưu Phiên Bản Mới</button>
            <button id="btn-live-app-copy-code" class="btn-tiny" type="button">Copy Code</button>
            <button id="btn-live-app-download-html" class="btn-tiny" type="button">Tải .html</button>
            <button id="btn-live-app-close-code" class="btn-tiny" type="button">Đóng</button>
          </div>
        </div>
        <textarea id="live-app-code-editor" class="live-app-code-editor" spellcheck="false" placeholder="Mã nguồn HTML5/CSS/JS sẽ hiển thị tại đây..."></textarea>
      </div>

      <!-- NGĂN THEO DÕI API / MCP INSPECTOR RUNTIME -->
      <div id="live-app-inspector-drawer" class="live-app-inspector-drawer" style="display: none;">
        <div class="live-app-inspector-toolbar">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">API / MCP INSPECTOR</span>
            <span id="live-app-inspector-summary" style="font-size:10.5px;color:#94a3b8;">0 calls</span>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button id="btn-live-app-inspector-clear" class="btn-tiny" type="button">Xóa Log</button>
            <button id="btn-live-app-inspector-close" class="btn-tiny" type="button">Đóng</button>
          </div>
        </div>
        <div id="live-app-deps-bar" class="live-app-deps-bar" style="display: none;"></div>
        <div id="live-app-inspector-list" class="live-app-inspector-list">
          <div class="live-app-inspector-empty">Chưa ghi nhận lời gọi MCP / Skill / HTTP nào từ Web App.</div>
        </div>
      </div>

      <!-- ĐẦU VỊT TRÒN 3D NHÚNG TRỰC TIẾP TRONG LIVE WEB APP (KÉO DI CHUYỂN · LIP-SYNC · NHÚNG VÀO HTML) -->
      <div id="live-app-duck-head-widget" style="display:none;position:absolute;right:16px;bottom:16px;z-index:26;user-select:none;">
        <div id="live-app-duck-head-bubble" style="display:none;position:absolute;right:0;bottom:74px;max-width:230px;padding:6px 10px;border-radius:10px;background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.45);color:#f1f5f9;font-size:11px;line-height:1.4;box-shadow:0 12px 28px rgba(2,6,23,0.55);pointer-events:none;"></div>
        <div id="live-app-duck-head-popover" style="display:none;position:absolute;right:0;bottom:74px;width:258px;padding:10px;border-radius:12px;background:rgba(15,23,42,0.96);border:1px solid rgba(56,189,248,0.45);box-shadow:0 16px 40px rgba(2,6,23,0.68);backdrop-filter:blur(10px);color:#f1f5f9;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
            <span style="font-size:11px;font-weight:700;color:#7dd3fc;">Đầu Vịt 3D · Nhúng Live Web</span>
            <button id="btn-live-duck-head-pop-close" class="icon-btn-tiny" type="button" title="Đóng bảng">x</button>
          </div>
          <div id="live-duck-head-exprs" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:7px;">
            <button type="button" class="btn-tiny" data-live-duck-expr="auto">Tự động</button>
            <button type="button" class="btn-tiny" data-live-duck-expr="happy">Vui vẻ</button>
            <button type="button" class="btn-tiny" data-live-duck-expr="wink">Nháy mắt</button>
            <button type="button" class="btn-tiny" data-live-duck-expr="surprised">Ngạc nhiên</button>
            <button type="button" class="btn-tiny" data-live-duck-expr="thinking">Suy nghĩ</button>
            <button type="button" class="btn-tiny" data-live-duck-expr="music">Chill</button>
          </div>
          <div style="display:flex;gap:5px;margin-bottom:7px;">
            <input id="input-live-duck-say" type="text" placeholder="Nhập câu nhép mỏ..." value="Xin chào! Tớ đang chạy nhúng trong Live Web!" style="flex:1;min-width:0;padding:5px 7px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:rgba(30,41,59,0.85);color:#f8fafc;font-size:11px;outline:none;" />
            <button id="btn-live-duck-say" class="btn-tiny accent" type="button">Nói</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            <button id="btn-live-duck-bake-html" class="btn-tiny accent" type="button" style="width:100%;justify-content:center;" title="Nhúng trực tiếp thẻ Web Component <microduck-avatar> vào mã nguồn HTML của Live Web App này để chạy cả trên Chrome &amp; Mobile">Nhúng &lt;microduck-avatar&gt; Vào HTML App Này</button>
            <div id="live-duck-head-status" style="font-size:10px;color:#93c5fd;min-height:13px;"></div>
          </div>
        </div>
        <button id="live-app-duck-head-btn" type="button" title="Đầu Vịt 3D Nhúng (Kéo di chuyển · Click: biểu cảm &amp; nhúng vào HTML App)" style="width:64px;height:64px;padding:0;border-radius:50%;overflow:hidden;border:2px solid rgba(125,211,252,0.75);background:radial-gradient(circle at 30% 25%, #1e293b, #020617);box-shadow:0 10px 26px rgba(2,6,23,0.55), 0 0 0 3px rgba(56,189,248,0.16);cursor:grab;">
          <canvas id="live-app-duck-head-canvas" width="192" height="192" style="width:100%;height:100%;display:block;pointer-events:none;"></canvas>
        </button>
      </div>

      <!-- POPOVER QR CODE MỞ NHANH TRÊN ĐIỆN THOẠI QUA LAN HOẶC CLOUD HUB -->
      <div id="live-app-qr-popover" style="display:none;position:absolute;top:14px;right:14px;z-index:25;width:272px;padding:12px;border-radius:12px;background:rgba(15,23,42,0.96);border:1px solid rgba(56,189,248,0.45);box-shadow:0 16px 40px rgba(2,6,23,0.65);backdrop-filter:blur(10px);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">Mở Web App Trên Mobile</span>
          <button id="btn-live-app-qr-close" class="icon-btn-tiny" type="button" title="Đóng QR">x</button>
        </div>
        <div id="live-app-qr-svg" style="padding:6px;background:#ffffff;border-radius:10px;width:fit-content;margin:0 auto;"></div>
        <div id="live-app-qr-url" style="margin-top:8px;font-size:10.5px;color:#e2e8f0;word-break:break-all;text-align:center;"></div>
        <div id="live-app-qr-pin" style="margin-top:4px;font-size:10.5px;color:#6ee7b7;text-align:center;"></div>
        <div id="live-app-share-status" style="margin-top:4px;font-size:10px;color:#93c5fd;text-align:center;min-height:14px;"></div>
        <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <button id="btn-live-app-qr-copy" class="btn-tiny" type="button">Sao Chép Link</button>
          <button id="btn-live-app-share-cloud" class="btn-tiny accent" type="button" title="Xuất link HTTPS công khai qua Cloud Hub để mở bằng 4G/Wi-Fi bất kỳ">Chia Sẻ Cloud (HTTPS)</button>
        </div>
      </div>
    </div>

    <!-- THANH SỬA / NÂNG CẤP TRỰC TIẾP + CHIPS GỢI Ý 1-CLICK -->
    <div class="live-app-refine-wrap">
      <div class="live-app-quick-chips">
        <span class="live-app-chips-label">Sửa nhanh:</span>
        <button class="live-app-chip" type="button" data-quick-refine="Căn đều toàn bộ bố cục bằng .dui-grid / .dui-grid-2 / .dui-card / .dui-table-wrap để tự co giãn đẹp trên cả Desktop lẫn Mobile, không tràn bảng hay lệch cột.">Căn đều bố cục</button>
        <button class="live-app-chip" type="button" data-quick-refine="Nâng cấp biểu đồ sang DuckUI.lineChart / DuckUI.barChart / DuckUI.donutChart (tự căn vừa khung với trục Y, đường mượt và tooltip khi rê chuột), đặt gọn trong .dui-card > .dui-chart-wrap.">Biểu đồ Pro</button>
        <button class="live-app-chip" type="button" data-quick-refine="Nâng cấp giao diện hiện đại hơn bằng DuckUI, thêm hero summary card (.dui-hero), bộ đổi màu nhấn (DuckUI.setAccent), khoảng cách thoáng và màu sắc hài hòa.">Làm đẹp UI</button>
        <button class="live-app-chip" type="button" data-quick-refine="Kết nối dữ liệu thật 100% qua window.DuckSkills.run (đọc đúng tên trường JSON từ LIVE PROBE OUTPUT) hoặc window.DuckSkills.fetch / fetchJson và window.DuckTools (ai, notify, clipboard, speak), hiển thị badge LIVE API + giờ cập nhật và giữ giao diện tối DuckUI sắc nét.">Nối API &amp; Tools thật</button>
        <button class="live-app-chip" type="button" data-quick-refine="Thêm thanh tìm kiếm nhanh, bộ lọc theo trạng thái/danh mục, bảng DuckUI.dataTable và nút xuất CSV bằng DuckUI.toCSV + DuckUI.download.">Lọc, Bảng &amp; CSV</button>
        <button class="live-app-chip" type="button" data-quick-refine="Thêm cảnh báo desktop qua window.DuckTools.notify khi đạt ngưỡng, phím tắt R để làm mới / phím / để focus tìm kiếm / Esc đóng modal, và nút copy báo cáo nhanh.">Cảnh báo &amp; Phím tắt</button>
        <button class="live-app-chip" type="button" data-quick-refine="Chuyển sang DuckUI và thiết kế lại giao diện sắc nét, trực quan; xóa toàn bộ dữ liệu giả/mock và chỉ dùng dữ liệu thật từ API/DuckAppDB.">Đổi sang DuckUI</button>
      </div>
      <div id="live-app-refine-bar" class="live-app-refine-bar">
        <button id="btn-live-app-picker" class="btn-tiny" type="button" title="Chọn trực tiếp 1 vùng/nút/thẻ trên Web để AI sửa đúng vị trí đó">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="3" x2="12" y2="7"></line><line x1="12" y1="17" x2="12" y2="21"></line><line x1="3" y1="12" x2="7" y2="12"></line><line x1="17" y1="12" x2="21" y2="12"></line></svg>
          <span>Chọn Vùng</span>
        </button>
        <span id="live-app-picked-badge" class="badge badge-live-app" style="display:none;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;" title="Bấm để bỏ chọn vùng"></span>
        <input
          id="inp-live-app-refine"
          type="text"
          placeholder="Sửa tiếp App này (vd: làm đẹp hơn, thêm lọc ưu tiên, thêm biểu đồ, thêm xuất CSV)..."
        />
        <button id="btn-live-app-refine" class="btn-tiny accent" type="button">Cập Nhật App</button>
        <button id="btn-live-app-refine-cancel" class="btn-tiny danger" type="button" style="display: none;">Dừng</button>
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

  <!-- LIVE WEB STUDIO ĐỘC LẬP: TẠO NHANH & CHUYÊN NGHIỆP (KHÔNG QUA CHAT CONFIRM) -->
  <div id="live-web-studio-modal" class="glass-panel dialog-resizable" style="display: none;" role="dialog" aria-label="Live Web Studio">
    <div class="panel-header live-app-header">
      <div class="live-app-title-wrap">
        <span class="live-app-egg-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3"></rect>
            <path d="M3 9h18"></path>
            <path d="M9 21V9"></path>
          </svg>
        </span>
        <span class="panel-title">Live Web Studio</span>
        <span id="studio-mode-label" class="badge badge-live-app">Tự động</span>
      </div>
      <div class="live-app-actions">
        <button id="btn-live-studio-toggle-all-eggs" class="btn-tiny" type="button" title="Ẩn hoặc hiện toàn bộ trứng Live Web 3D bay theo Vịt (không xóa app)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
          <span id="live-studio-toggle-all-eggs-label">Ẩn tất cả trứng</span>
        </button>
        <button id="btn-live-studio-open-folder" class="btn-tiny" type="button" title="Mở thư mục chứa toàn bộ mã nguồn Live Web App">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          <span>Thư mục dự án</span>
        </button>
        <button id="btn-live-studio-close" class="icon-btn-tiny" type="button" title="Đóng Live Web Studio (Esc)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div class="live-studio-body">
      <div class="live-studio-composer">
        <label class="live-studio-label" for="inp-live-studio-prompt">Bạn muốn tạo ứng dụng gì?</label>
        <textarea
          id="inp-live-studio-prompt"
          rows="3"
          placeholder="Ví dụ: Tạo app thời tiết cho Hà Nội và TP.HCM có chọn thành phố, biểu đồ 24h, dự báo 7 ngày và tự làm mới..."
        ></textarea>
        <div class="live-studio-controls">
          <div class="live-studio-mode-group" role="group" aria-label="Chế độ Skill">
            <button id="btn-live-studio-mode-auto" class="live-studio-mode-btn active" type="button" data-studio-mode="auto">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
              <span>Kết nối dữ liệu</span>
            </button>
            <button id="btn-live-studio-mode-none" class="live-studio-mode-btn" type="button" data-studio-mode="none">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>
              <span>Cục bộ</span>
            </button>
          </div>
          <div class="live-studio-mode-group" role="group" aria-label="Kiến trúc Build">
            <button type="button" class="live-studio-mode-btn active" data-studio-build-mode="auto" title="Dùng mẫu có sẵn hoặc chọn Nhanh và Pro theo yêu cầu">Tự động</button>
            <button id="btn-live-studio-build-pro" class="live-studio-mode-btn pro" type="button" data-studio-build-mode="pro" title="Kiến trúc Blueprint -&gt; Dựng Core -&gt; Nâng cấp Pro (ít timeout, app mạnh hơn)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
              <span>Pro</span>
            </button>
            <button id="btn-live-studio-build-fast" class="live-studio-mode-btn" type="button" data-studio-build-mode="fast" title="Dựng nhanh 1 lượt gọi cho app đơn giản">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"></polyline><polyline points="6 17 11 12 6 7"></polyline></svg>
              <span>Nhanh</span>
            </button>
          </div>
          <button id="btn-live-studio-build" class="btn-tiny accent live-studio-build-btn" type="button">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            <span>Tạo ứng dụng</span>
          </button>
        </div>

        <div id="live-studio-skill-preview" class="live-studio-skill-preview">
          <span class="live-studio-preview-hint">Nhập mô tả để xem các nguồn dữ liệu phù hợp. Ctrl + Enter để tạo.</span>
        </div>

        <div id="live-studio-progress" class="live-studio-progress" role="status" style="display: none;">
          <span class="live-studio-spinner" aria-hidden="true"></span>
          <span id="live-studio-progress-text">Đang khởi tạo…</span>
          <time id="live-studio-elapsed"></time>
          <button type="button" class="btn-tiny" id="live-studio-stop">Dừng</button>
        </div>
      </div>

      <div class="live-studio-section-title">Tạo nhanh từ mẫu</div>
      <div class="live-studio-preset-grid">
        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="auto"
          data-studio-prompt="Tạo ứng dụng Thời tiết Live chuyên nghiệp: chỉ tập trung vào thời tiết (không thêm giám sát phần cứng), hỗ trợ chọn nhanh thành phố (Hà Nội, TP.HCM, Đà Nẵng, Tokyo, London) và tìm kiếm tên thành phố tùy ý, Hero Card nhiệt độ hiện tại, chỉ số độ ẩm/gió/cảm giác thực, dải dự báo theo giờ đánh dấu đúng giờ hiện tại, biểu đồ nhiệt độ 24h và dự báo 7 ngày từ Open-Meteo API thật."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path></svg>
            <span>Thời Tiết Live</span>
            <span class="live-studio-preset-tag">Open-Meteo</span>
          </div>
          <div class="live-studio-preset-desc">Chọn thành phố, biểu đồ 24h &amp; dự báo 7 ngày thật.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="auto"
          data-studio-prompt="Tạo dashboard Giám sát Phần cứng PC Live: chỉ theo dõi CPU, RAM, dung lượng các ổ đĩa và Top tiến trình ngốn tài nguyên qua system_monitor, có biểu đồ thanh phần trăm, nút tự động làm mới mỗi 5 giây và xuất báo cáo CSV."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"></path></svg>
            <span>Giám Sát PC Live</span>
            <span class="live-studio-preset-tag">PSUtil API</span>
          </div>
          <div class="live-studio-preset-desc">CPU, RAM, ổ đĩa &amp; Top tiến trình thời gian thực.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="auto"
          data-studio-prompt="Tạo bảng theo dõi Thị trường Crypto &amp; Tỷ giá Live: tra cứu giá Bitcoin, Ethereum, Solana và tỷ giá USD/VND thật theo thời gian thực, chọn đồng tiền, biểu đồ biến động 24h và bộ quy đổi nhanh."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline></svg>
            <span>Crypto &amp; Tỷ Giá</span>
            <span class="live-studio-preset-tag">Market API</span>
          </div>
          <div class="live-studio-preset-desc">Giá coin, tỷ giá ngoại tệ &amp; công cụ quy đổi thật.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="none"
          data-instant="kanban"
          data-studio-prompt="Tạo bảng Kanban Quản Lý Công Việc thuần cá nhân: 3 cột Cần làm / Đang làm / Hoàn thành, thêm/sửa/xóa thẻ, kéo thả và nút chuyển cột nhanh, lọc theo độ ưu tiên, tìm kiếm tức thì, Empty State gọn gàng khi chưa có task, lưu bền vững bằng DuckAppDB và xuất CSV."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M9 3v18M15 3v18"></path></svg>
            <span>Kanban Công Việc</span>
            <span class="live-studio-preset-tag">DuckAppDB</span>
          </div>
          <div class="live-studio-preset-desc">Kéo thả 3 cột, lọc ưu tiên, lưu đĩa tức thì.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="none"
          data-instant="budget"
          data-studio-prompt="Tạo ứng dụng Quản Lý Thu Chi Cá Nhân: thêm khoản thu/chi theo danh mục và ngày, Hero summary tổng thu/tổng chi/số dư hiện tại, biểu đồ cột SVG theo danh mục, lọc theo tháng/loại, Empty State khi chưa có giao dịch, lưu DuckAppDB và xuất CSV."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"></path><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"></path><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"></path></svg>
            <span>Sổ Thu Chi Cá Nhân</span>
            <span class="live-studio-preset-tag">DuckAppDB</span>
          </div>
          <div class="live-studio-preset-desc">Theo dõi dòng tiền, biểu đồ danh mục &amp; CSV.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="none"
          data-studio-prompt="Tạo ứng dụng Pomodoro Focus Pro: đồng hồ đếm ngược 25/5/15 phút có vòng tiến trình SVG mượt mà, gắn nhãn task đang tập trung, âm thanh báo nhẹ WebAudio, gửi thông báo desktop qua window.DuckTools.notify và cho nhân vật 3D chúc mừng qua window.DuckTools.speak khi hoàn thành phiên, lưu nhật ký tập trung bằng DuckAppDB và vẽ biểu đồ phút tập trung trong tuần."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>
            <span>Pomodoro Focus Pro</span>
            <span class="live-studio-preset-tag">DuckAppDB + Notify</span>
          </div>
          <div class="live-studio-preset-desc">Timer SVG, thông báo PC &amp; nhân vật 3D nhắc giờ.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="none"
          data-studio-prompt="Tạo ứng dụng Trợ Lý AI &amp; Dịch Thuật Đa Năng: ô nhập văn bản (kèm nút Đọc từ Clipboard PC bằng window.DuckTools.clipboard.read()), chọn chế độ Dịch Anh-Việt / Việt-Anh / Tóm tắt ý chính / Viết lại chuyên nghiệp, gọi window.DuckTools.ai(...) để xử lý thật (không mock data), nút Copy kết quả qua window.DuckTools.clipboard.write(...) và lưu lịch sử vào DuckAppDB."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
            <span>Trợ Lý AI &amp; Dịch Thuật</span>
            <span class="live-studio-preset-tag">DuckTools AI</span>
          </div>
          <div class="live-studio-preset-desc">Gọi AI Router nội bộ, tóm tắt &amp; đồng bộ Clipboard PC.</div>
        </button>

        <button
          class="live-studio-preset-card"
          type="button"
          data-studio-mode="auto"
          data-studio-prompt="Tạo bảng tổng hợp GitHub &amp; Tech News Live: tab khám phá GitHub Repository thịnh hành theo từ khóa/ngôn ngữ (search_repositories_compact), tab tin công nghệ Hacker News nổi bật (get_top_stories_detail) và đọc tin RSS thật, tìm kiếm trực tiếp và mở bài viết gốc bằng window.DuckTools.openUrl."
        >
          <div class="live-studio-preset-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path></svg>
            <span>GitHub &amp; Tech News</span>
            <span class="live-studio-preset-tag">GitHub + HN</span>
          </div>
          <div class="live-studio-preset-desc">Repo GitHub thịnh hành, Hacker News &amp; RSS thật.</div>
        </button>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px;">
        <div class="live-studio-section-title" style="margin:0;">
          Thư viện ứng dụng (<span id="live-studio-apps-count">0</span> · đang hiện <span id="live-studio-visible-eggs-count">0</span> trứng)
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button id="btn-live-studio-show-all-eggs" class="btn-tiny" type="button" title="Hiện toàn bộ quả trứng 3D của tất cả Web App">Hiện tất cả</button>
          <button id="btn-live-studio-hide-all-eggs" class="btn-tiny" type="button" title="Ẩn nhanh toàn bộ quả trứng 3D khỏi màn hình (không xóa app)">Ẩn tất cả</button>
        </div>
      </div>
      <div id="live-studio-apps-list" class="live-studio-apps-list"></div>
      <details class="studio-diagnostics">
        <summary>Khả năng kết nối và thống kê</summary>
        <div>DuckSkills · DuckTools AI · HTTP · Thông báo · Clipboard · Nhân vật 3D</div>
        <div id="live-studio-telemetry-bar"></div>
      </details>
    </div>
  </div>
`;
