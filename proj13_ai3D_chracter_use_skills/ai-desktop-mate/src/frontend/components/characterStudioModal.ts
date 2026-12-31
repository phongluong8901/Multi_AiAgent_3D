import { dynamicsHtml } from '../features/dynamicsUi';
export const characterStudioModalHtml = `
  <div id="character-studio-panel" class="glass-panel" style="display: none;">
    <div class="panel-header">
      <div class="panel-title" style="flex-wrap: wrap;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="4" y="6" width="16" height="12" rx="3"></rect>
          <path d="M12 2v4"></path>
          <circle cx="9.5" cy="11.5" r="1.2" fill="currentColor"></circle>
          <circle cx="14.5" cy="11.5" r="1.2" fill="currentColor"></circle>
          <path d="M9 15h6"></path>
          <path d="M8 18v3M16 18v3"></path>
        </svg>
        <span>Nhân Vật &amp; Cấu Hình 3D</span>
        <span id="studio-sys-costume-badge" class="badge" style="font-size: 9px; text-transform: none;">[Mặc định]</span>
      </div>
      <button id="btn-close-character-studio" class="icon-btn-tiny" type="button" title="Đóng Nhân Vật &amp; Cấu Hình (Esc)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>

    <!-- Tab Navigation -->
    <div class="studio-tabs-bar" style="grid-template-columns: repeat(3, 1fr);">
      <button id="tab-btn-studio-avatar" class="studio-tab-btn active" type="button">Nhân Vật &amp; Skin</button>
      <button id="tab-btn-studio-effects" class="studio-tab-btn" type="button">Tuyết &amp; Hiệu Ứng</button>
      <button id="tab-btn-studio-physics" class="studio-tab-btn" type="button">Vật Lý &amp; Tự Động</button>
    </div>

    <!-- TAB 1: NHÂN VẬT, SKIN & TRANG PHỤC -->
    <div id="studio-tab-avatar" class="studio-tab-pane">
      <div class="studio-section" style="margin-bottom: 0;">
        <div class="studio-section-title">Nhân vật 3D và VRM</div>
        <div class="preset-list">
          <button id="preset-microduck-rl" class="preset-btn" type="button">
            <span>MicroDuck Real RL (MuJoCo + 11 ONNX Skills)</span>
            <span class="preset-tag" style="background: rgba(16, 185, 129, 0.25); color: #6ee7b7; border-color: rgba(52, 211, 153, 0.45);">Real Physics</span>
          </button>
          <button id="preset-orion-ik" class="preset-btn" type="button">
            <span>Orion Quadruped 3D (MuJoCo + 3-DOF Leg IK)</span>
            <span class="preset-tag" style="background: rgba(14, 165, 233, 0.25); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.45);">12-DOF IK</span>
          </button>
          <button id="preset-jumper-rl" class="preset-btn" type="button">
            <span>Jumper Crab 3D (MuJoCo + 11 ONNX Skills)</span>
            <span class="preset-tag" style="background: rgba(239, 68, 68, 0.25); color: #fca5a5; border-color: rgba(248, 113, 113, 0.45);">22-DoF RL</span>
          </button>
          <button id="preset-microduck" class="preset-btn" type="button">
            <span>NVIDIA MicroDuck Classic (BDX Droid 3D)</span>
            <span class="preset-tag">Classic 3D</span>
          </button>
          <button id="preset-builtin" class="preset-btn" type="button">
            <span>Cyber Idol 3D (Built-in Anime Rig)</span>
            <span class="preset-tag">Offline 3D</span>
          </button>
        </div>

        <div class="url-row">
          <input id="vrm-url-input" class="studio-input" type="text" placeholder="Dán link trực tiếp file .vrm hoặc .glb (https://...)" />
          <button id="btn-load-url" class="studio-btn-primary" type="button">Tải URL</button>
        </div>

        <button id="btn-studio-file" class="studio-btn-full" type="button">
          Mở File .VRM / .GLB từ Máy Tính (Hỗ trợ Draco nén)
        </button>

        <div class="studio-subcard" style="margin-top: 8px;">
          <div class="studio-subcard-title">Skin Tùy Biến MicroDuck, Orion &amp; Jumper</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div>
              <label style="font-size: 11px; color: #94a3b8; display: block; margin-bottom: 3px;">Màu Vỏ Đầu &amp; Thân</label>
              <input id="color-duck-body" type="color" value="#f4f4f6" style="width: 100%; height: 28px; border: 1px solid rgba(148,163,184,0.25); border-radius: 6px; cursor: pointer; background: rgba(15,23,42,0.7); padding: 2px;" />
            </div>
            <div>
              <label style="font-size: 11px; color: #94a3b8; display: block; margin-bottom: 3px;">Màu Mỏ &amp; Bàn Chân</label>
              <input id="color-duck-accent" type="color" value="#f97316" style="width: 100%; height: 28px; border: 1px solid rgba(148,163,184,0.25); border-radius: 6px; cursor: pointer; background: rgba(15,23,42,0.7); padding: 2px;" />
            </div>
          </div>
        </div>

        <div class="studio-subcard" style="margin-top: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; flex-wrap: wrap;">
            <div class="studio-subcard-title" style="margin-bottom: 0;">Phụ Kiện &amp; Hoạt Ảnh Đã Tách Riêng</div>
            <span id="char-studio-acc-summary" style="font-size: 10.5px; color: #94a3b8;">Đang mặc: Mặc định</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
            <button id="btn-open-accessories-from-studio" class="action-btn" type="button" style="font-size: 11px;" title="Mở Tủ Phụ Kiện 3D (Đầu · Lưng · Chân, Patin, Tên Lửa, Random)">Mở Tủ Phụ Kiện 3D</button>
            <button id="btn-open-anim-from-char-studio" class="action-btn" type="button" style="font-size: 11px;" title="Mở Trung Tâm Hoạt Ảnh &amp; Kỹ Năng ONNX / IK">Mở Hoạt Ảnh &amp; Kỹ Năng</button>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: HIỆU ỨNG NHÂN VẬT (TUYẾT, NGƯỜI TUYẾT & THỜI TIẾT 3D 4 MÙA) -->
    <div id="studio-tab-effects" class="studio-tab-pane" style="display: none;">
      <div class="studio-section" style="margin-bottom: 10px;">
        <div class="studio-subcard fx-vis-card" style="margin-top: 0; margin-bottom: 10px;">
          <div class="fx-vis-head">
            <div>
              <div class="studio-subcard-title" style="margin-bottom: 1px;">Ẩn / Hiện Hiệu Ứng Quanh Vịt &amp; Trứng</div>
              <div class="fx-vis-sub">Bật hoặc tắt nhanh toàn bộ lớp hiển thị 3D quanh nhân vật ở cùng một chỗ</div>
            </div>
            <div class="fx-vis-quick">
              <button id="btn-fx-vis-all-on" class="btn-mini-action" type="button">Hiện tất cả</button>
              <button id="btn-fx-vis-all-off" class="btn-mini-action" type="button">Ẩn tất cả</button>
            </div>
          </div>
          <div class="fx-vis-grid">
            <button id="btn-fx-vis-weather" class="fx-vis-btn active" type="button" data-fx-vis="weather">
              <span class="fx-vis-name">Thời Tiết 3D</span>
              <span class="fx-vis-desc">Mây · Trời · Cầu vồng · Nền mùa</span>
              <span class="fx-vis-state">HIỆN</span>
            </button>
            <button id="btn-fx-vis-wind" class="fx-vis-btn active" type="button" data-fx-vis="wind">
              <span class="fx-vis-name">Gió và lực gió</span>
              <span class="fx-vis-desc">Bật hoặc tắt 6 dòng khí và lực gió lên vịt, cánh, dù</span>
              <span class="fx-vis-state">BẬT</span>
            </button>
            <button id="btn-fx-vis-particles" class="fx-vis-btn active" type="button" data-fx-vis="particles">
              <span class="fx-vis-name">Hạt Quanh Vịt</span>
              <span class="fx-vis-desc">Mưa · Tuyết · Cánh hoa · Lá · Sương</span>
              <span class="fx-vis-state">HIỆN</span>
            </button>
            <button id="btn-fx-vis-spirit" class="fx-vis-btn active" type="button" data-fx-vis="spirit">
              <span class="fx-vis-name">Tinh Linh 3D</span>
              <span class="fx-vis-desc">Linh vật 4 mùa &amp; nhắc lịch hẹn</span>
              <span class="fx-vis-state">HIỆN</span>
            </button>
            <button id="btn-fx-vis-eggs" class="fx-vis-btn active" type="button" data-fx-vis="eggs">
              <span class="fx-vis-name">Trứng 3D (Web)</span>
              <span class="fx-vis-desc">Tất cả trứng Live Web quanh vịt</span>
              <span class="fx-vis-state">HIỆN</span>
            </button>
          </div>
        </div>

        <div class="studio-section-title">Tuyết Bồi &amp; Người Tuyết Quanh Nhân Vật</div>

        <div class="studio-subcard" style="margin-top: 0; margin-bottom: 8px;">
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

        <div class="studio-subcard" style="margin-top: 0; margin-bottom: 0;">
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
      </div>
    </div>

    <!-- TAB 3: CẤU HÌNH NHÂN VẬT, VẬT LÝ & HÀNH VI 3D -->
    <div id="studio-tab-physics" class="studio-tab-pane" style="display: none;">
      <div class="studio-section" style="margin-bottom: 0;">
        <div class="studio-section-title">Tinh Chỉnh Vật Lý &amp; Hành Vi 3D</div>

        <div class="slider-row">
          <div class="slider-label">
            <span>Kích thước nhân vật (Scale)</span>
            <span id="val-scale" class="slider-val">1.00x</span>
          </div>
          <input id="slider-scale" type="range" min="0.6" max="1.8" step="0.05" value="1.0" />
        </div>

        ${dynamicsHtml}

        <div class="studio-subcard" style="margin-top: 8px;">
          <div class="studio-subcard-title">Hành Vi Tự Động &amp; Thời Gian Hiển Thị</div>
          <label class="toggle-row">
            <span>Bật Hành Vi Tự Động (Tổng)</span>
            <input id="chk-autoroam" type="checkbox" checked />
          </label>

          <label class="toggle-row">
            <span>Mắt &amp; đầu nhìn theo con trỏ chuột</span>
            <input id="chk-lookat" type="checkbox" checked />
          </label>

          <label class="toggle-row">
            <span>Cho phép tương tác vật lý &amp; đẩy cửa sổ lân cận</span>
            <input id="chk-win-interact" type="checkbox" checked />
          </label>

          <div class="auto-interval-row">
            <span style="font-size: 11px; color: #cbd5e1;">Thời gian giữa mỗi hành động (giây):</span>
            <div style="display: flex; align-items: center; gap: 6px;">
              <input id="input-auto-action-sec" class="studio-input" type="number" min="5" max="300" step="1" value="15" style="width: 68px; text-align: center;" />
              <span style="font-size: 10.5px; color: #94a3b8;">s/lần</span>
            </div>
          </div>

          <div class="auto-sec-preset-group">
            <button class="chat-chip auto-sec-preset-btn" type="button" data-sec="10">10s</button>
            <button class="chat-chip auto-sec-preset-btn active" type="button" data-sec="15">15s (Mặc định)</button>
            <button class="chat-chip auto-sec-preset-btn" type="button" data-sec="30">30s</button>
            <button class="chat-chip auto-sec-preset-btn" type="button" data-sec="60">60s</button>
          </div>

          <div class="auto-behavior-toolbar">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span class="studio-subcard-title" style="margin-bottom: 0;">Tương Tác &amp; Hoạt Ảnh 3D Tự Động</span>
              <span id="auto-behavior-count-badge" class="badge" style="font-size: 9.5px; text-transform: none;">76/77 đang bật</span>
            </div>
            <div class="auto-behavior-actions">
              <button id="btn-auto-beh-all" class="chat-chip" type="button">Bật tất cả</button>
              <button id="btn-auto-beh-default" class="chat-chip" type="button">Mặc định</button>
              <button id="btn-auto-beh-none" class="chat-chip" type="button">Tắt tất cả</button>
            </div>
          </div>

          <div id="auto-behaviors-list" class="auto-behavior-grid"></div>
        </div>
      </div>
    </div>
  </div>
`;
