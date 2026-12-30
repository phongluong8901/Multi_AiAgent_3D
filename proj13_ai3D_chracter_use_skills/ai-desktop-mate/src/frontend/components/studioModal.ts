export const studioModalHtml = `
  <div id="studio-panel" class="glass-panel">
    <div class="panel-header">
      <div class="panel-title" style="flex-wrap: wrap;">
        <span class="stg-header-icon" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </span>
        <span>Cài Đặt Hệ Thống &amp; AI</span>
        <button id="studio-perf-hud-pill" class="badge" type="button" style="cursor: pointer; background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.38); font-size: 9.5px; text-transform: none;" title="Bấm để bật/tắt nhanh Chế độ Tiết kiệm (Eco Mode)">[Balanced]</button>
      </div>
      <button id="btn-close-studio" class="icon-btn-tiny" type="button" title="Đóng Cài Đặt (Esc)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>

    <!-- Tab Navigation (3 Clean Focused Tabs) -->
    <div class="studio-tabs-bar" style="grid-template-columns: repeat(3, 1fr);">
      <button id="tab-btn-studio-system" class="studio-tab-btn active" type="button">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
        <span>Hệ Thống</span>
      </button>
      <button id="tab-btn-studio-dock" class="studio-tab-btn" type="button">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="14" width="18" height="6" rx="3"></rect><circle cx="8" cy="17" r="1"></circle><circle cx="12" cy="17" r="1"></circle><circle cx="16" cy="17" r="1"></circle><path d="M5 10h14"></path></svg>
        <span>Thanh Dock</span>
      </button>
      <button id="tab-btn-studio-llm" class="studio-tab-btn" type="button">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"></path></svg>
        <span>AI Engine</span>
      </button>
    </div>

    <!-- TAB 1: HỆ THỐNG (GIAO DIỆN, ÂM THANH, CẢNH BÁO & LỊCH QUÉT RADAR) -->
    <div id="studio-tab-system" class="studio-tab-pane">
      <!-- 1. Giao diện & Hiển thị -->
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.66 5.66-1.41 1.41m14.14-14.14-1.41 1.41"></path></svg>
            </span>
            <div>
              <div class="stg-card-title">Giao Diện &amp; Hiển Thị</div>
              <div class="stg-card-sub">Nền Sáng / Tối, vị trí Chat, hiệu năng WebView2</div>
            </div>
          </div>
          <span id="studio-theme-active-badge" class="badge" style="font-size: 9.5px; text-transform: none;">[Nền Tối]</span>
        </div>

        <div id="studio-theme-segmented" class="studio-theme-segmented" role="group" aria-label="Chọn chế độ giao diện Sáng hoặc Tối">
          <button id="btn-cfg-theme-light" class="studio-theme-choice-btn" type="button" data-app-theme-choice="light" aria-pressed="false" title="Chuyển toàn bộ giao diện sang Nền Sáng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4"></circle>
              <path d="M12 2v2"></path><path d="M12 20v2"></path>
              <path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path>
              <path d="M2 12h2"></path><path d="M20 12h2"></path>
              <path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>
            </svg>
            <span>Sáng</span>
          </button>
          <button id="btn-cfg-theme-dark" class="studio-theme-choice-btn active" type="button" data-app-theme-choice="dark" aria-pressed="true" title="Chuyển toàn bộ giao diện sang Nền Tối">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
            </svg>
            <span>Tối</span>
          </button>
          <button id="btn-cfg-theme-system" class="studio-theme-choice-btn" type="button" data-app-theme-choice="system" aria-pressed="false" title="Tự động đổi Sáng / Tối theo cài đặt Windows">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
              <line x1="8" y1="21" x2="16" y2="21"></line>
              <line x1="12" y1="17" x2="12" y2="21"></line>
            </svg>
            <span>Hệ thống</span>
          </button>
        </div>

        <div class="stg-inline-field">
          <span>Vị trí Cửa sổ Chat</span>
          <select id="select-chat-dock-side" class="studio-input" style="flex: 1; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="right">Theo nhân vật (bên Phải)</option>
            <option value="left">Theo nhân vật (bên Trái)</option>
          </select>
        </div>

        <div class="stg-grid-2">
          <button id="btn-cfg-open-notif" class="studio-btn-primary" type="button">Quản Lý Notification</button>
          <button id="btn-cfg-open-storage" class="studio-btn-primary" type="button" style="background: #0d9488 !important;">Quản Lý Bộ Nhớ</button>
          <button id="btn-cfg-hide-all" class="action-btn" type="button">Ẩn Hết Bảng &amp; Chat</button>
          <button id="btn-cfg-show-ui" class="action-btn" type="button">Hiện Lại Giao Diện</button>
        </div>

        <label class="toggle-row">
          <span>Chế độ Tiết Kiệm Pin (Eco Mode — giảm hiệu ứng mờ &amp; FPS)</span>
          <input id="chk-cfg-eco-mode" type="checkbox" />
        </label>
      </div>

      <!-- 2. Âm thanh & Nhịp nhạc -->
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-emerald" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
            </span>
            <div>
              <div class="stg-card-title">Âm Thanh &amp; Voice TTS</div>
              <div class="stg-card-sub">Giọng nói Vịt, hiệu ứng vật lý &amp; cảm ứng nhạc</div>
            </div>
          </div>
          <span id="studio-audio-live-badge" class="badge" style="font-size: 9px; padding: 2px 7px;">[AUDIO: NGHỈ]</span>
        </div>

        <div class="stg-subblock">
          <label class="toggle-row">
            <span>Giọng đọc của Vịt (Chat &amp; Thông báo)</span>
            <input id="chk-cfg-voice-tts" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span>Âm thanh Học Tiếng Anh (Phát âm &amp; Hội thoại)</span>
            <input id="chk-cfg-english-voice" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span>Hiệu ứng âm thanh vật lý (Spatial Sound FX)</span>
            <input id="chk-sound-fx" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span>Cảm ứng nhạc hệ thống &amp; Sóng Nhạc 3D (WASAPI Beat Sync)</span>
            <input id="chk-cfg-audio-beat-3d" type="checkbox" checked />
          </label>
        </div>

        <div class="slider-row" id="row-sound-volume" style="margin: 0;">
          <div class="slider-label">
            <span>Âm lượng Sound FX</span>
            <span id="val-sound-volume" class="slider-val">70%</span>
          </div>
          <input id="slider-sound-volume" type="range" min="0" max="1" step="0.05" value="0.7" />
        </div>
      </div>

      <!-- 3. Cảnh Báo Tài Nguyên & Tự Động Hỏi Thăm (tách từ tab AI sang đây cho clean) -->
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-rose" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
            </span>
            <div>
              <div class="stg-card-title">Cảnh Báo Tài Nguyên &amp; Tự Động Hỏi Thăm</div>
              <div class="stg-card-sub">Theo dõi ngưỡng CPU / RAM và nhắc nhở chủ động</div>
            </div>
          </div>
        </div>

        <label class="toggle-row">
          <span>Tự động hỏi thăm &amp; kiểm tra tài nguyên định kỳ</span>
          <input id="chk-autocheck" type="checkbox" checked />
        </label>

        <div class="stg-grid-2">
          <div class="stg-metric-box">
            <div class="stg-metric-lbl">
              <span>Cảnh báo CPU</span>
              <span class="stg-metric-unit">ngưỡng &gt; (%)</span>
            </div>
            <input id="input-alert-cpu" class="studio-input" type="number" min="10" max="100" step="5" value="85" />
          </div>
          <div class="stg-metric-box">
            <div class="stg-metric-lbl">
              <span>Cảnh báo RAM</span>
              <span class="stg-metric-unit">ngưỡng &gt; (GB)</span>
            </div>
            <input id="input-alert-ram" class="studio-input" type="number" min="1" max="128" step="0.5" value="12" />
          </div>
        </div>
      </div>

      <!-- 4. Lịch Quét Radar Định Kỳ -->
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-amber" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline></svg>
            </span>
            <div>
              <div class="stg-card-title">Lịch Quét Radar Tự Động</div>
              <div class="stg-card-sub">Bấm công tắc từng mục để bật/tắt nhanh · Đơn vị phút (0 = Tắt)</div>
            </div>
          </div>
          <button id="btn-cfg-radar-toggle-all" class="btn-mini-action" type="button" title="Tắt toàn bộ lịch quét tự động hoặc bật lại mức mặc định">Tắt tất cả</button>
        </div>

        <div class="cfg-eng-highlight-box">
          <div class="cfg-schedule-row" style="margin-bottom: 6px !important;">
            <span style="font-size: 12px; font-weight: 700; color: #ddd6fe;">Học Tiếng Anh mỗi (phút)</span>
            <input id="input-cfg-english-min" class="studio-input" type="number" min="0" max="360" step="1" value="15" />
            <button id="btn-cfg-test-english" class="studio-btn-primary" type="button" style="padding: 5px 8px; font-size: 10.5px;">Hiện ngay</button>
          </div>
          <div class="cfg-eng-presets-row">
            <span id="studio-eng-schedule-status" class="badge" style="font-size: 9.5px; color: #c4b5fd; border-color: rgba(167, 139, 250, 0.4);">Đang bật: mỗi 15 phút</span>
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button class="btn-mini-action" type="button" data-eng-interval="5" style="padding: 2px 7px; font-size: 10px;">5p</button>
              <button class="btn-mini-action" type="button" data-eng-interval="15" style="padding: 2px 7px; font-size: 10px;">15p</button>
              <button class="btn-mini-action" type="button" data-eng-interval="30" style="padding: 2px 7px; font-size: 10px;">30p</button>
              <button class="btn-mini-action" type="button" data-eng-interval="0" style="padding: 2px 7px; font-size: 10px;">Tắt</button>
            </div>
          </div>
        </div>

        <div class="stg-radar-list">
          <div class="cfg-schedule-row has-toggle" data-radar-row="news">
            <span style="font-size: 11.5px; color: #6ee7b7;">Đọc Tin Mới</span>
            <button class="stg-radar-toggle-btn" type="button" data-radar-toggle="news" aria-pressed="true" title="Bật hoặc tắt tự động đọc tin mới">Bật</button>
            <input id="input-cfg-news-min" class="studio-input" type="number" min="0" max="360" step="1" value="20" />
            <button id="btn-cfg-test-news" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Đọc ngay</button>
          </div>
          <div class="cfg-schedule-row has-toggle" data-radar-row="weather">
            <span style="font-size: 11.5px; color: #7dd3fc;">Thời Tiết &amp; Độ Ẩm</span>
            <button class="stg-radar-toggle-btn" type="button" data-radar-toggle="weather" aria-pressed="true" title="Bật hoặc tắt tự động quét thời tiết">Bật</button>
            <input id="input-cfg-weather-min" class="studio-input" type="number" min="0" max="360" step="1" value="30" />
            <button id="btn-cfg-test-weather" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Xem ngay</button>
          </div>
          <div class="cfg-schedule-row has-toggle" data-radar-row="app_metrics">
            <span style="font-size: 11.5px; color: #fcd34d;">Hiệu Năng App (CPU/RAM)</span>
            <button class="stg-radar-toggle-btn" type="button" data-radar-toggle="app_metrics" aria-pressed="true" title="Bật hoặc tắt tự động quét hiệu năng CPU/RAM">Bật</button>
            <input id="input-cfg-app-metrics-min" class="studio-input" type="number" min="0" max="360" step="1" value="25" />
            <button id="btn-cfg-test-app-metrics" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Quét ngay</button>
          </div>
          <div class="cfg-schedule-row has-toggle" data-radar-row="btc">
            <span style="font-size: 11.5px; color: #fda4af;">Giá Bitcoin (BTC)</span>
            <button class="stg-radar-toggle-btn" type="button" data-radar-toggle="btc" aria-pressed="true" title="Bật hoặc tắt tự động quét giá Bitcoin">Bật</button>
            <input id="input-cfg-btc-min" class="studio-input" type="number" min="0" max="360" step="1" value="30" />
            <button id="btn-cfg-test-btc" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Quét ngay</button>
          </div>
        </div>
      </div>

      <!-- 5. Lối tắt nhanh sang cụm Nhân vật -->
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-violet" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.6 7.2 20 9 13.6 4 10l6.1-1.2z"></path></svg>
            </span>
            <div>
              <div class="stg-card-title">Lối Tắt Nhân Vật 3D &amp; Hiệu Ứng</div>
              <div class="stg-card-sub">Tuyết, Người Tuyết, Skin &amp; Random hoạt ảnh nằm bên cụm Nhân vật</div>
            </div>
          </div>
        </div>
        <div class="stg-grid-3">
          <button id="btn-cfg-open-character" class="action-btn" type="button" style="font-size: 10.5px;">Nhân Vật &amp; Skin</button>
          <button id="btn-cfg-open-char-effects" class="action-btn" type="button" style="font-size: 10.5px;">Tuyết &amp; Hiệu Ứng</button>
          <button id="btn-cfg-open-anim-shortcut" class="action-btn" type="button" style="font-size: 10.5px;">Hoạt Ảnh &amp; Random</button>
        </div>
      </div>
    </div>

    <!-- TAB 2: CẤU HÌNH THANH DOCK TRỰC QUAN -->
    <div id="studio-tab-dock" class="studio-tab-pane" style="display: none;">
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="14" width="18" height="6" rx="3"></rect><path d="M6 10h12"></path></svg>
            </span>
            <div>
              <div class="stg-card-title">Tùy Biến Thanh Dock &amp; Menu Con</div>
              <div class="stg-card-sub">Bấm biểu tượng mắt để ẩn/hiện nhanh hoặc chọn vị trí áp dụng tức thì</div>
            </div>
          </div>
          <span id="studio-dock-cfg-summary" class="badge" style="font-size: 9.5px; text-transform: none;">8 ngoài · 14 con</span>
        </div>

        <!-- Live Mini Dock Visual Preview -->
        <div class="stg-dock-preview-box">
          <div class="stg-dock-preview-head">
            <span>Xem trước trực tiếp bố cục 2 cánh Dock</span>
            <span>Bấm vào nút để nhảy tới cấu hình</span>
          </div>
          <div id="studio-dock-live-preview" class="stg-dock-preview-bar" aria-label="Xem trước bố cục Thanh Dock"></div>
        </div>

        <!-- Preset Cards -->
        <div class="stg-dock-presets-grid" role="group" aria-label="Mẫu bố cục Dock nhanh">
          <button type="button" class="stg-dock-preset-btn" data-dock-preset="minimal">
            <span class="stg-dock-preset-name">Tối giản</span>
            <span class="stg-dock-preset-desc">6 nút chính, gọn gàng nhất</span>
          </button>
          <button type="button" class="stg-dock-preset-btn" data-dock-preset="study">
            <span class="stg-dock-preset-name">Học &amp; Dịch</span>
            <span class="stg-dock-preset-desc">Ưu tiên OCR, Anh, Toán, Sách</span>
          </button>
          <button type="button" class="stg-dock-preset-btn" data-dock-preset="full">
            <span class="stg-dock-preset-name">Đầy đủ (Mặc định)</span>
            <span class="stg-dock-preset-desc">Cân đối 2 cánh Trái / Phải</span>
          </button>
        </div>

        <!-- Search + Filters -->
        <div class="studio-dock-cfg-search-row" style="margin-bottom: 0;">
          <input id="input-cfg-dock-search" class="studio-input" type="search" placeholder="Tìm nhanh tên nút (vd: OCR, Phụ kiện, Đầu vịt, Bộ nhớ, Sách...)" />
        </div>
        <div class="studio-dock-cfg-toolbar" style="margin: 0;">
          <div id="studio-dock-cfg-filters" class="studio-dock-cfg-filters" role="group" aria-label="Lọc nút Dock">
            <button type="button" class="btn-mini-action active" data-dock-cfg-filter="all">Tất cả</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="main">Ngoài Dock</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="group">Menu con</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="hidden">Đang ẩn</button>
          </div>
          <button id="btn-cfg-dock-reset" type="button" class="btn-mini-action" title="Khôi phục bố cục Dock mặc định">Khôi phục mặc định</button>
        </div>

        <div id="studio-dock-config-list" class="studio-dock-cfg-list"></div>
      </div>
    </div>

    <!-- TAB 3: AI ENGINE (CHUYÊN BIỆT 9ROUTER + OLLAMA + .ENV) -->
    <div id="studio-tab-llm" class="studio-tab-pane" style="display: none;">
      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-violet" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>
            </span>
            <div>
              <div class="stg-card-title">Kho Đa API Key (9Router + DPAPI)</div>
              <div class="stg-card-sub">Mã hóa an toàn Windows DPAPI · Tự động xoay key &amp; dự phòng</div>
            </div>
          </div>
          <span id="studio-9router-badge" class="badge" style="font-size: 9px; background: rgba(56, 189, 248, 0.16); color: #7dd3fc;">[9ROUTER: ...]</span>
        </div>

        <div class="stg-subblock">
          <div class="stg-ai-form-row">
            <select id="select-9router-provider" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc; font-size: 11px;">
              <option value="gemini">Gemini (Google AI)</option>
              <option value="groq">Groq API</option>
              <option value="cloudflare">Cloudflare Workers AI</option>
              <option value="openai">OpenAI API</option>
              <option value="openrouter">OpenRouter API</option>
              <option value="deepseek">DeepSeek API</option>
              <option value="custom">Custom OpenAI URL</option>
            </select>
            <input id="input-9router-keys" class="studio-input" type="password" placeholder="Dán 1 hoặc nhiều API Key (ngăn cách dấu phẩy)..." />
            <button id="btn-toggle-9router-key" class="action-btn" type="button" style="padding: 6px 9px; font-size: 10.5px;">Hiện</button>
          </div>

          <div class="stg-ai-model-row">
            <input id="input-9router-model" class="studio-input" type="text" value="gemini-3.6-flash" placeholder="Tên model ưu tiên cho key này..." />
            <input id="input-9router-label" class="studio-input" type="text" placeholder="Nhãn (tùy chọn)" />
          </div>

          <div id="studio-9router-model-chips" class="studio-chip-group"></div>

          <div id="row-9router-account-id" class="url-row" style="display: none; margin: 0;">
            <input id="input-9router-account-id" class="studio-input" type="text" placeholder="Cloudflare Account ID (bỏ trống sẽ tự dò từ API Token)" />
          </div>
          <div id="row-9router-base-url" class="url-row" style="display: none; margin: 0;">
            <input id="input-9router-base-url" class="studio-input" type="text" placeholder="Custom Base URL (vd: https://api.together.xyz/v1)" />
          </div>

          <div class="stg-grid-2">
            <button id="btn-9router-test-draft" class="action-btn" type="button" style="font-weight: 600;">Test Thông Key</button>
            <button id="btn-9router-add-key" class="studio-btn-primary" type="button">Thêm &amp; Lưu Key</button>
          </div>

          <div id="studio-9router-test-result" style="display: none; font-size: 10.5px; padding: 6px 8px; border-radius: 7px; border: 1px solid rgba(148,163,184,0.28); background: rgba(15, 23, 42, 0.72);"></div>
        </div>

        <div id="studio-9router-vault-keys" style="display: flex; flex-direction: column; gap: 5px;"></div>

        <div class="stg-ai-strategy-row">
          <select id="select-9router-strategy" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc; font-size: 11px;">
            <option value="priority">Chiến lược: Adaptive EWMA + Cooldown (Priority)</option>
            <option value="round_robin">Chiến lược: Xoay vòng tải đều (Round Robin)</option>
          </select>
          <button id="btn-9router-reload" class="action-btn" type="button" style="padding: 5px 9px; font-size: 10.5px;">Nạp Lại Pool</button>
          <button id="btn-cog-sleep-now" class="action-btn" type="button" style="padding: 5px 9px; font-size: 10.5px;" title="Tổng hợp Episodic Logs thành Playbooks &amp; dọn log cũ">Tổng Hợp Trí Nhớ</button>
        </div>

        <div id="studio-9router-endpoints" class="tf-report-box" style="max-height: 115px; overflow-y: auto; font-size: 10px; margin-top: 0;">
          [9ROUTER] Đang kiểm tra danh sách Endpoint &amp; khóa DPAPI Vault...
        </div>
      </div>

      <div class="studio-section stg-card">
        <div class="stg-card-head">
          <div class="stg-card-title-wrap">
            <span class="stg-card-ico is-emerald" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"></rect><rect x="2" y="14" width="20" height="8" rx="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>
            </span>
            <div>
              <div class="stg-card-title">Phân Luồng AI, Local Ollama &amp; Dự Phòng</div>
              <div class="stg-card-sub">Chọn ưu tiên Cloud hoặc chạy 100% Offline bằng Ollama</div>
            </div>
          </div>
          <div style="display: flex; gap: 4px;">
            <span id="studio-ollama-status" class="badge" style="font-size: 9px;">[OLLAMA: ...]</span>
            <span id="studio-gemini-status" class="badge" style="font-size: 9px;">[GEMINI: ...]</span>
          </div>
        </div>

        <select id="select-llm-route" class="studio-input" style="width: 100%; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
          <option value="auto">Phân luồng Tự động (9Router Multi-API + Local Ollama)</option>
          <option value="gemini">Ưu tiên 9Router Cloud Pool (Gemini / Groq / Cloudflare / OpenAI)</option>
          <option value="local">Chỉ dùng Local Ollama (Offline 100%)</option>
        </select>

        <div class="url-row" style="margin: 0;">
          <input id="input-ollama-model" class="studio-input" type="text" value="qwen2.5:1.5b" placeholder="Tên model Ollama (vd: qwen2.5:1.5b)" />
          <button id="btn-scan-ollama-models" class="studio-btn-primary" type="button" style="white-space: nowrap;">Quét Model Ollama</button>
        </div>
        <div id="ollama-models-chips" class="studio-chip-group"></div>

        <details class="stg-env-details">
          <summary>Cấu hình Gemini Key dự phòng trực tiếp file .env</summary>
          <div class="url-row" style="margin-bottom: 6px;">
            <input id="input-gemini-key" class="studio-input" type="password" placeholder="Gemini API Key (đọc &amp; lưu trực tiếp tại file .env)" />
            <button id="btn-toggle-gemini-key" class="action-btn" type="button" style="padding: 5px 8px; font-size: 10.5px; flex-shrink: 0;">Hiện Key</button>
            <input id="input-gemini-model" class="studio-input" type="text" value="gemini-3.6-flash" style="max-width: 125px;" title="Tên model Gemini (vd: gemini-3.6-flash)" />
          </div>
          <div class="studio-chip-group">
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-3.6-flash">gemini-3.6-flash</button>
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-3.5-flash-lite">gemini-3.5-flash-lite</button>
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-3.8-flash">gemini-3.8-flash</button>
          </div>
        </details>
      </div>
    </div>
  </div>
`;
