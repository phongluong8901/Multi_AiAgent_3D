export const studioModalHtml = `
  <div id="studio-panel" class="glass-panel">
    <div class="panel-header">
      <div class="panel-title" style="flex-wrap: wrap;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z"></path>
          <path d="M2 17l10 5 10-5"></path>
          <path d="M2 12l10 5 10-5"></path>
        </svg>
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

    <!-- Tab Navigation -->
    <div class="studio-tabs-bar" style="grid-template-columns: repeat(3, 1fr);">
      <button id="tab-btn-studio-system" class="studio-tab-btn active" type="button">Hệ Thống</button>
      <button id="tab-btn-studio-dock" class="studio-tab-btn" type="button">Thanh Dock</button>
      <button id="tab-btn-studio-llm" class="studio-tab-btn" type="button">AI &amp; Cảnh Báo</button>
    </div>

    <!-- TAB 1: HỆ THỐNG, LỊCH TRÌNH, THỜI TIẾT & ÂM THANH -->
    <div id="studio-tab-system" class="studio-tab-pane">
      <div class="studio-section" style="margin-bottom: 10px;">
        <div class="studio-section-title">Giao Diện, Âm Thanh &amp; Thông Báo</div>
        <div class="studio-subcard studio-theme-card" style="margin-top: 0; margin-bottom: 8px;">
          <div class="studio-subcard-title" style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>Chế độ giao diện (Sáng / Tối)</span>
            <span id="studio-theme-active-badge" class="badge" style="font-size: 9px; text-transform: none;">[Nền Tối]</span>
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
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px;">
          <button id="btn-cfg-hide-all" class="action-btn" type="button">Ẩn Hết Bảng &amp; Chat</button>
          <button id="btn-cfg-show-ui" class="action-btn" type="button" style="border-color: rgba(56, 189, 248, 0.42); color: #bae6fd;">Hiện Lại Giao Diện</button>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px;">
          <button id="btn-cfg-open-notif" class="studio-btn-primary" type="button" style="background: rgba(14, 165, 233, 0.25); border: 1px solid rgba(56, 189, 248, 0.45); color: #7dd3fc;">Quản Lý Notification</button>
          <button id="btn-cfg-open-storage" class="studio-btn-primary" type="button" style="background: rgba(16, 185, 129, 0.22); border: 1px solid rgba(52, 211, 153, 0.45); color: #a7f3d0;">Quản Lý Bộ Nhớ &amp; Dọn File</button>
        </div>
        <div class="url-row" style="margin-bottom: 8px; align-items: center;">
          <span style="font-size: 11px; color: #cbd5e1; white-space: nowrap;">Vị trí Cửa sổ Chat:</span>
          <select id="select-chat-dock-side" class="studio-input" style="flex: 1; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="right">Theo nhân vật (bên Phải)</option>
            <option value="left">Theo nhân vật (bên Trái)</option>
          </select>
        </div>

        <div class="studio-subcard" style="margin-top: 4px; margin-bottom: 6px;">
          <div class="studio-subcard-title">Hiệu Năng &amp; Tiết Kiệm Tài Nguyên (WebView2)</div>
          <label class="toggle-row" style="margin-bottom: 0;">
            <span>Chế độ Tiết Kiệm Pin (Eco — Tắt mặc định để Vịt chạy mượt Native FPS)</span>
            <input id="chk-cfg-eco-mode" type="checkbox" />
          </label>
        </div>

        <div class="studio-subcard" style="margin-top: 4px; margin-bottom: 6px;">
          <div class="studio-subcard-title">Lối Tắt Nhân Vật 3D &amp; Hoạt Ảnh</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
            <button id="btn-cfg-open-character" class="studio-btn-primary" type="button" style="font-size: 11px;">Nhân Vật &amp; Cấu Hình 3D</button>
            <button id="btn-cfg-open-anim-shortcut" class="action-btn" type="button" style="font-size: 11px;">Quản Lý Hoạt Ảnh</button>
          </div>
        </div>

        <div class="studio-subcard" style="margin-top: 4px;">
          <div class="studio-subcard-title">Âm Thanh (Sound &amp; Voice TTS)</div>
          <label class="toggle-row">
            <span>Giọng đọc của Vịt (Chat &amp; Thông báo)</span>
            <input id="chk-cfg-voice-tts" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span>Âm thanh Học Tiếng Anh (Phát âm, Chữ cái &amp; Hội thoại)</span>
            <input id="chk-cfg-english-voice" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span>Âm thanh hiệu ứng vật lý (Spatial Sound FX)</span>
            <input id="chk-sound-fx" type="checkbox" checked />
          </label>
          <label class="toggle-row">
            <span style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span>Cảm ứng nhạc hệ thống &amp; Sóng Nhạc 3D (WASAPI Beat Sync)</span>
              <span id="studio-audio-live-badge" class="badge" style="font-size: 9px; padding: 1px 6px;">[AUDIO: NGHỈ]</span>
            </span>
            <input id="chk-cfg-audio-beat-3d" type="checkbox" checked />
          </label>
          <div class="slider-row" id="row-sound-volume" style="margin-top: 4px; margin-bottom: 0;">
            <div class="slider-label">
              <span>Âm lượng Sound FX</span>
              <span id="val-sound-volume" class="slider-val">70%</span>
            </div>
            <input id="slider-sound-volume" type="range" min="0" max="1" step="0.05" value="0.7" />
          </div>
        </div>
      </div>

      <div class="studio-section" style="margin-bottom: 10px;">
        <div class="studio-section-title">Lịch quét radar · phút, nhập 0 để tắt</div>
        <div class="cfg-eng-highlight-box">
          <div class="cfg-schedule-row" style="margin-bottom: 5px;">
            <span style="font-size: 12.5px; font-weight: 700; color: #ddd6fe;">Học Tiếng Anh mỗi (phút):</span>
            <input id="input-cfg-english-min" class="studio-input" type="number" min="0" max="360" step="1" value="15" style="font-size: 12.5px;" />
            <button id="btn-cfg-test-english" class="studio-btn-primary" type="button" style="padding: 5px 10px; font-size: 11px; white-space: nowrap;">Hiện ngay</button>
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
        <div class="cfg-schedule-row">
          <span style="font-size: 11px; color: #6ee7b7;">Đọc Tin Mới mỗi (phút):</span>
          <input id="input-cfg-news-min" class="studio-input" type="number" min="0" max="360" step="1" value="20" />
          <button id="btn-cfg-test-news" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Đọc ngay</button>
        </div>
        <div class="cfg-schedule-row">
          <span style="font-size: 11px; color: #7dd3fc;">Thời Tiết &amp; Độ Ẩm mỗi (phút):</span>
          <input id="input-cfg-weather-min" class="studio-input" type="number" min="0" max="360" step="1" value="30" />
          <button id="btn-cfg-test-weather" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Xem ngay</button>
        </div>
        <div class="cfg-schedule-row">
          <span style="font-size: 11px; color: #fcd34d;">Hiệu Năng App (CPU/RAM) mỗi (phút):</span>
          <input id="input-cfg-app-metrics-min" class="studio-input" type="number" min="0" max="360" step="1" value="25" />
          <button id="btn-cfg-test-app-metrics" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Quét ngay</button>
        </div>
        <div class="cfg-schedule-row" style="margin-bottom: 0;">
          <span style="font-size: 11px; color: #fda4af;">Giá Bitcoin (BTC) mỗi (phút):</span>
          <input id="input-cfg-btc-min" class="studio-input" type="number" min="0" max="360" step="1" value="30" />
          <button id="btn-cfg-test-btc" class="action-btn" type="button" style="padding: 4px 8px; font-size: 10.5px;">Quét ngay</button>
        </div>
      </div>

      <div class="studio-section" style="margin-bottom: 0;">
        <div class="studio-section-title">Thời Tiết, Nhiệt Độ &amp; 4 Mùa Việt Nam (3D)</div>
        <select id="select-cfg-weather-source" class="studio-input" style="width: 100%; margin-bottom: 7px; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
          <option value="api">Đồng bộ tự động theo API Thời tiết (wttr / Open-Meteo)</option>
          <option value="custom">Tự đặt Thời tiết, Nhiệt độ &amp; Độ ẩm (Custom 4 tầng)</option>
        </select>

        <div id="studio-weather-live-preview" style="font-size: 10.5px; color: #bae6fd; background: rgba(2, 6, 23, 0.55); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 7px; padding: 6px 8px; margin-bottom: 7px;">
          [WEATHER] Chưa cập nhật dữ liệu thời tiết.
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 7px;">
          <select id="select-cfg-weather-season" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="auto">Mùa: Tự động theo tháng</option>
            <option value="spring">Mùa Xuân (Hoa Đào/Mai &amp; Bướm)</option>
            <option value="summer">Mùa Hạ (Bãi Cát/Phượng &amp; Đom Đóm)</option>
            <option value="autumn">Mùa Thu (Lá Rơi &amp; Đèn Lồng)</option>
            <option value="winter">Mùa Đông (Băng Tuyết &amp; Người Tuyết)</option>
          </select>
          <select id="select-cfg-weather-time" class="studio-input" style="background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="auto">Khung giờ: Tự động</option>
            <option value="dawn">Bình minh (5h-8h)</option>
            <option value="day">Ban ngày (9h-16h)</option>
            <option value="sunset">Hoàng hôn (17h-18h)</option>
            <option value="night">Ban đêm (19h-4h)</option>
          </select>
        </div>

        <div id="cfg-weather-api-box" class="url-row" style="margin-bottom: 0;">
          <input id="input-cfg-weather-city" class="studio-input" type="text" value="auto" placeholder="auto hoặc Hanoi, Ho Chi Minh, Da Nang..." />
          <button id="btn-cfg-sync-weather-api" class="studio-btn-primary" type="button" style="white-space: nowrap;">Lấy API Ngay</button>
        </div>

        <div id="cfg-weather-custom-box" style="display: none;">
          <select id="select-cfg-weather-custom-sky" class="studio-input" style="width: 100%; margin-bottom: 6px; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="clear">Bầu trời: Quang đãng (Nắng / Trăng sao theo giờ)</option>
            <option value="cloudy">Bầu trời: Nhiều mây / Âm u</option>
            <option value="rain">Bầu trời: Có Mưa (Tự đổi Đá/Tuyết/Mưa theo °C)</option>
            <option value="storm">Bầu trời: Giông Bão + Sấm Sét 3D</option>
            <option value="wind">Bầu trời: Gió Mùa Mạnh (Hạt xiên + Lốc xoáy)</option>
            <option value="humid_mist">Bầu trời: Nồm Ẩm Miền Bắc (Sương mù thấp)</option>
          </select>
          <div style="margin-bottom: 6px;">
            <div class="slider-label" style="margin-bottom: 3px; justify-content: space-between;">
              <span>Thanh kéo Nhiệt độ (0°C - 42°C)</span>
              <span id="badge-weather-temp-tier" style="color: #fbbf24; font-weight: 600;">25-32°C: Ấm áp / Mưa rào</span>
            </div>
            <input id="range-cfg-weather-temp" type="range" min="0" max="42" step="1" value="28" style="width: 100%; accent-color: #38bdf8;" />
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; margin-bottom: 6px;">
            <div>
              <div class="slider-label" style="margin-bottom: 3px;"><span>Nhiệt độ (°C)</span></div>
              <input id="input-cfg-weather-temp" class="studio-input" type="number" min="-30" max="55" step="0.5" value="28" />
            </div>
            <div>
              <div class="slider-label" style="margin-bottom: 3px;"><span>Độ ẩm (%)</span></div>
              <input id="input-cfg-weather-hum" class="studio-input" type="number" min="0" max="100" step="1" value="68" />
            </div>
            <div>
              <div class="slider-label" style="margin-bottom: 3px;"><span>Gió (km/h)</span></div>
              <input id="input-cfg-weather-wind" class="studio-input" type="number" min="0" max="120" step="1" value="10" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 7px;">
            <input id="input-cfg-weather-loc" class="studio-input" type="text" value="Tùy chỉnh" placeholder="Khu vực (vd: Hà Nội)" />
            <input id="input-cfg-weather-desc" class="studio-input" type="text" value="Trời quang đãng" placeholder="Mô tả thời tiết..." />
          </div>
          <div style="display: flex; gap: 6px;">
            <button id="btn-cfg-apply-weather-custom" class="studio-btn-full" type="button" style="flex: 1; margin-bottom: 0;">
              Áp Dụng Thời Tiết Custom
            </button>
            <button id="btn-cfg-trigger-rainbow" class="action-btn" type="button" style="white-space: nowrap; padding: 6px 10px; font-size: 11px;">
              Cầu Vồng 3D
            </button>
          </div>
        </div>

        <div class="studio-subcard" style="margin-top: 8px; margin-bottom: 0;">
          <div class="studio-subcard-title" style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>Tuyết Bồi Quanh Vịt (Real-time &amp; Setup)</span>
            <span id="badge-weather-snow-pileup" class="badge" style="font-size: 9px; text-transform: none;">0% · 0/120p</span>
          </div>
          <div class="cfg-schedule-row" style="margin-top: 4px; margin-bottom: 6px;">
            <span style="font-size: 11px;">Thời gian phủ kín (phút):</span>
            <input id="input-cfg-snow-bury-min" class="studio-input" type="number" min="1" max="360" step="1" value="120" style="width: 68px;" />
            <div style="display: flex; gap: 3px; flex-wrap: wrap;">
              <button class="btn-mini-action" type="button" data-snow-duration-min="1" style="padding: 2px 6px; font-size: 10px;">1p</button>
              <button class="btn-mini-action" type="button" data-snow-duration-min="5" style="padding: 2px 6px; font-size: 10px;">5p</button>
              <button class="btn-mini-action" type="button" data-snow-duration-min="30" style="padding: 2px 6px; font-size: 10px;">30p</button>
              <button class="btn-mini-action" type="button" data-snow-duration-min="120" style="padding: 2px 6px; font-size: 10px;">2h</button>
            </div>
          </div>
          <div class="slider-row" style="margin-top: 2px; margin-bottom: 6px;">
            <div class="slider-label" style="margin-bottom: 3px;">
              <span>Độ dày tuyết hiện tại (kéo giả lập hoặc xem dày dần real-time)</span>
            </div>
            <input id="range-cfg-snow-pileup" type="range" min="0" max="100" step="1" value="0" style="width: 100%; accent-color: #38bdf8;" />
          </div>
          <div style="display: flex; gap: 4px; flex-wrap: wrap; align-items: center; justify-content: space-between;">
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button class="btn-mini-action" type="button" data-snow-preview-pct="0" style="padding: 2px 6px; font-size: 10px;">0%</button>
              <button class="btn-mini-action" type="button" data-snow-preview-pct="50" style="padding: 2px 6px; font-size: 10px;">50% (4/8)</button>
              <button class="btn-mini-action" type="button" data-snow-preview-pct="63" style="padding: 2px 6px; font-size: 10px;">63% (5/8)</button>
              <button class="btn-mini-action" type="button" data-snow-preview-pct="75" style="padding: 2px 6px; font-size: 10px;">75% (6/8)</button>
              <button class="btn-mini-action" type="button" data-snow-preview-pct="88" style="padding: 2px 6px; font-size: 10px;">88% (7/8)</button>
              <button class="btn-mini-action" type="button" data-snow-preview-pct="100" style="padding: 2px 6px; font-size: 10px;">100%</button>
            </div>
            <span style="font-size: 10px; color: var(--text-muted);">Rê chuột vào Vịt để phủi tuyết</span>
          </div>
        </div>

        <div class="studio-subcard" style="margin-top: 8px; margin-bottom: 0;">
          <div class="studio-subcard-title" style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>Người Tuyết Tan Theo Giờ (Mặc định từ 8h sáng)</span>
            <span id="badge-snowman-melt-status" class="badge" style="font-size: 9px; text-transform: none;">8h → 24h</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; margin-bottom: 6px;">
            <div>
              <div class="slider-label" style="margin-bottom: 3px;"><span>Giờ bắt đầu tan (0–23h)</span></div>
              <input id="input-cfg-snowman-start-h" class="studio-input" type="number" min="0" max="23" step="1" value="8" />
            </div>
            <div>
              <div class="slider-label" style="margin-bottom: 3px;"><span>Giờ tan hoàn toàn (1–24h)</span></div>
              <input id="input-cfg-snowman-end-h" class="studio-input" type="number" min="1" max="24" step="1" value="24" />
            </div>
          </div>
          <div style="display: flex; gap: 4px; flex-wrap: wrap; align-items: center; justify-content: space-between;">
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button class="btn-mini-action" type="button" data-snowman-melt="8,18" style="padding: 2px 7px; font-size: 10px;">8h–18h</button>
              <button class="btn-mini-action" type="button" data-snowman-melt="8,20" style="padding: 2px 7px; font-size: 10px;">8h–20h</button>
              <button class="btn-mini-action" type="button" data-snowman-melt="8,24" style="padding: 2px 7px; font-size: 10px;">8h–24h</button>
              <button class="btn-mini-action" type="button" data-snowman-melt="6,22" style="padding: 2px 7px; font-size: 10px;">6h–22h</button>
            </div>
            <span style="font-size: 10px; color: var(--text-muted);">Trước giờ bắt đầu: nguyên vẹn</span>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: CẤU HÌNH THANH DOCK & MENU CON -->
    <div id="studio-tab-dock" class="studio-tab-pane" style="display: none;">
      <div class="studio-section" style="margin-bottom: 0;">
        <div class="studio-section-title" style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span>Tùy Biến Nút Trên Dock &amp; Menu Con</span>
          <span id="studio-dock-cfg-summary" class="badge" style="font-size: 9.5px; text-transform: none;">10 ngoài · 12 con</span>
        </div>
        <div class="studio-dock-cfg-presets" role="group" aria-label="Mẫu bố cục Dock nhanh">
          <span class="studio-dock-cfg-preset-lbl">Mẫu nhanh:</span>
          <button type="button" class="btn-mini-action" data-dock-preset="minimal" title="Gọn nhất: chỉ 6 nút chính ngoài Dock, còn lại gộp menu con">Tối giản</button>
          <button type="button" class="btn-mini-action" data-dock-preset="study" title="Ưu tiên Học &amp; Dịch: Chat, OCR, Đầu Tròn, Tiếng Anh, Toán, Sách &amp; Nói">Học &amp; Dịch</button>
          <button type="button" class="btn-mini-action" data-dock-preset="full" title="Bố cục mặc định đầy đủ cân đối 2 cánh">Đầy đủ (Mặc định)</button>
        </div>
        <div class="studio-dock-cfg-search-row">
          <input id="input-cfg-dock-search" class="studio-input" type="search" placeholder="Tìm nhanh tên nút (vd: OCR, Đầu Tròn, Bộ nhớ, Sách...)" />
        </div>
        <div class="studio-dock-cfg-toolbar" style="margin-top: 6px;">
          <div id="studio-dock-cfg-filters" class="studio-dock-cfg-filters" role="group" aria-label="Lọc nút Dock">
            <button type="button" class="btn-mini-action active" data-dock-cfg-filter="all">Tất cả</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="main">Ngoài Dock</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="group">Menu con</button>
            <button type="button" class="btn-mini-action" data-dock-cfg-filter="hidden">Đang ẩn</button>
          </div>
          <button id="btn-cfg-dock-reset" type="button" class="btn-mini-action" title="Khôi phục bố cục Dock mặc định">Khôi phục mặc định</button>
        </div>
        <div class="studio-dock-cfg-hint">Chọn từng nút hiển thị trực tiếp ngoài Dock (Trái / Phải), gộp làm nút con của nút cha khác, hoặc ẩn bớt. Thay đổi áp dụng ngay lập tức và tự động lưu.</div>
        <div id="studio-dock-config-list" class="studio-dock-cfg-list"></div>
      </div>
    </div>

    <!-- TAB 3: AI ENGINE & CẢNH BÁO -->
    <div id="studio-tab-llm" class="studio-tab-pane" style="display: none;">
      <div class="studio-section" style="margin-bottom: 10px;">
        <div class="studio-section-title" style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span>Kho Đa API Key (9Router + Mã Hóa DPAPI)</span>
          <span id="studio-9router-badge" class="badge" style="font-size: 9px; background: rgba(56, 189, 248, 0.16); color: #7dd3fc;">[9ROUTER: ...]</span>
        </div>

        <div style="display: grid; grid-template-columns: 150px 1fr auto; gap: 5px; margin-bottom: 6px;">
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
          <button id="btn-toggle-9router-key" class="action-btn" type="button" style="padding: 5px 8px; font-size: 10.5px; flex-shrink: 0;">Hiện</button>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 125px; gap: 5px; margin-bottom: 5px;">
          <input id="input-9router-model" class="studio-input" type="text" value="gemini-3.5-flash" placeholder="Tên model ưu tiên cho key này..." />
          <input id="input-9router-label" class="studio-input" type="text" placeholder="Nhãn (tùy chọn)" />
        </div>
        <div id="studio-9router-model-chips" class="studio-chip-group" style="margin-bottom: 6px;"></div>

        <div id="row-9router-account-id" class="url-row" style="display: none; margin-bottom: 6px;">
          <input id="input-9router-account-id" class="studio-input" type="text" placeholder="Cloudflare Account ID (bỏ trống sẽ tự dò từ API Token)" />
        </div>
        <div id="row-9router-base-url" class="url-row" style="display: none; margin-bottom: 6px;">
          <input id="input-9router-base-url" class="studio-input" type="text" placeholder="Custom Base URL (vd: https://api.together.xyz/v1)" />
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px;">
          <button id="btn-9router-test-draft" class="action-btn" type="button" style="border-color: rgba(52, 211, 153, 0.45); color: #6ee7b7; font-weight: 600;">Test Thông Key</button>
          <button id="btn-9router-add-key" class="studio-btn-primary" type="button">Thêm &amp; Lưu Key</button>
        </div>

        <div id="studio-9router-test-result" style="display: none; font-size: 10.5px; padding: 6px 8px; border-radius: 7px; margin-bottom: 6px; border: 1px solid rgba(148,163,184,0.28); background: rgba(15, 23, 42, 0.72);"></div>

        <div id="studio-9router-vault-keys" style="display: flex; flex-direction: column; gap: 5px; margin-bottom: 8px;"></div>

        <div style="display: flex; gap: 6px; align-items: center; margin-bottom: 6px;">
          <select id="select-9router-strategy" class="studio-input" style="flex: 1; background: rgba(15, 23, 42, 0.88); color: #f8fafc; font-size: 11px;">
            <option value="priority">Chiến lược: Adaptive EWMA + Cooldown (Priority)</option>
            <option value="round_robin">Chiến lược: Xoay vòng tải đều (Round Robin)</option>
          </select>
          <button id="btn-9router-reload" class="action-btn" type="button" style="padding: 5px 9px; font-size: 10.5px;">Nạp Lại Pool</button>
          <button id="btn-cog-sleep-now" class="action-btn" type="button" style="padding: 5px 9px; font-size: 10.5px; border-color: rgba(167, 139, 250, 0.45); color: #ddd6fe;" title="Tổng hợp Episodic Logs thành Playbooks &amp; dọn log cũ">Tổng Hợp Trí Nhớ</button>
        </div>
        <div id="studio-9router-endpoints" class="tf-report-box" style="max-height: 115px; overflow-y: auto; font-size: 10px; margin-top: 0;">
          [9ROUTER] Đang kiểm tra danh sách Endpoint &amp; khóa DPAPI Vault...
        </div>
      </div>

      <div class="studio-section" style="margin-bottom: 10px;">
        <div class="studio-section-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span>Phân Luồng AI, Local Ollama &amp; File .env</span>
          <div style="display: flex; gap: 4px;">
            <span id="studio-ollama-status" class="badge" style="font-size: 9px;">[OLLAMA: ...]</span>
            <span id="studio-gemini-status" class="badge" style="font-size: 9px;">[GEMINI: ...]</span>
          </div>
        </div>

        <div class="url-row" style="margin-bottom: 6px;">
          <select id="select-llm-route" class="studio-input" style="width: 100%; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
            <option value="auto">Phân luồng Tự động (9Router Multi-API + Local Ollama)</option>
            <option value="gemini">Ưu tiên 9Router Cloud Pool (Gemini / Groq / Cloudflare / OpenAI)</option>
            <option value="local">Chỉ dùng Local Ollama (Offline 100%)</option>
          </select>
        </div>

        <div class="url-row" style="margin-bottom: 5px;">
          <input id="input-ollama-model" class="studio-input" type="text" value="qwen2.5:1.5b" placeholder="Tên model Ollama (vd: qwen2.5:1.5b)" />
          <button id="btn-scan-ollama-models" class="studio-btn-primary" type="button" style="white-space: nowrap;">Quét Model Ollama</button>
        </div>
        <div id="ollama-models-chips" class="studio-chip-group" style="margin-bottom: 6px;"></div>

        <details style="font-size: 10.5px; color: #94a3b8;">
          <summary style="cursor: pointer; color: #cbd5e1; margin-bottom: 5px;">Cấu hình Gemini Key dự phòng trực tiếp file .env</summary>
          <div class="url-row" style="margin-bottom: 5px;">
            <input id="input-gemini-key" class="studio-input" type="password" placeholder="Gemini API Key (đọc &amp; lưu trực tiếp tại file .env)" />
            <button id="btn-toggle-gemini-key" class="action-btn" type="button" style="padding: 5px 8px; font-size: 10.5px; flex-shrink: 0;">Hiện Key</button>
            <input id="input-gemini-model" class="studio-input" type="text" value="gemini-3.5-flash" style="max-width: 125px;" title="Tên model Gemini (vd: gemini-3.5-flash)" />
          </div>
          <div class="studio-chip-group" style="margin-bottom: 4px;">
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-3.5-flash">gemini-3.5-flash</button>
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-2.5-flash">gemini-2.5-flash</button>
            <button class="chat-chip gemini-preset-chip" type="button" data-model="gemini-2.5-pro">gemini-2.5-pro</button>
          </div>
        </details>
      </div>

      <div class="studio-section" style="margin-bottom: 0;">
        <div class="studio-section-title">Cảnh Báo Tài Nguyên &amp; Tự Động Hỏi Thăm</div>
        <label class="toggle-row">
          <span>Tự động hỏi thăm &amp; kiểm tra hệ thống định kỳ</span>
          <input id="chk-autocheck" type="checkbox" checked />
        </label>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px;">
          <div>
            <div class="slider-label" style="margin-bottom: 4px;">
              <span>Cảnh báo CPU &gt; (%)</span>
            </div>
            <input id="input-alert-cpu" class="studio-input" type="number" min="10" max="100" step="5" value="85" />
          </div>
          <div>
            <div class="slider-label" style="margin-bottom: 4px;">
              <span>Cảnh báo RAM &gt; (GB)</span>
            </div>
            <input id="input-alert-ram" class="studio-input" type="number" min="1" max="128" step="0.5" value="12" />
          </div>
        </div>
      </div>
    </div>
  </div>
`;
