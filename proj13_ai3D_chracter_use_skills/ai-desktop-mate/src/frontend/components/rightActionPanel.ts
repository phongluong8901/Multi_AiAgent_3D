export const rightActionControlsInnerHtml = `
    <div class="status-strip">
      <span id="state-badge" class="badge">[IDLE]</span>
      <span id="active-clip-badge" class="badge badge-clip" style="display: none;"></span>
      <span id="timer-badge" class="badge badge-timer">25:00</span>
    </div>

    <div class="vitals-box">
      <div class="vital-row" title="Mức độ thân thiện">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
          <span>Thân thiện</span>
        </span>
        <div class="mood-bar">
          <div id="mood-bar-fill" class="mood-bar-fill"></div>
        </div>
        <span id="mood-value" class="mood-val">80%</span>
      </div>
      <div class="vital-row" title="Năng lượng vận động">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          <span>Năng lượng</span>
        </span>
        <div class="mood-bar">
          <div id="energy-bar-fill" class="energy-bar-fill"></div>
        </div>
        <span id="energy-value" class="mood-val">90%</span>
      </div>
      <div class="vital-row" title="Độ no (giảm khi đi lại/nhảy)">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>
          <span>Độ no</span>
        </span>
        <div class="mood-bar">
          <div id="hunger-bar-fill" class="hunger-bar-fill"></div>
        </div>
        <span id="hunger-value" class="mood-val">85%</span>
      </div>
    </div>

    <div class="anim-actions-search-bar" style="position: sticky; top: 0; z-index: 6; display: flex; align-items: center; gap: 6px; padding: 6px 9px; margin-bottom: 8px; border-radius: 10px; background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(56, 189, 248, 0.38); backdrop-filter: blur(8px);">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
      <input id="anim-actions-search" type="search" placeholder="Tìm nhanh hiệu ứng / hoạt ảnh (vd: thả bóng, đá bóng, chạy nhanh, hulk, bơi)..." autocomplete="off" style="flex: 1; min-width: 0; border: none; background: transparent; color: #f8fafc; font-size: 11.5px; outline: none;" />
      <span id="anim-actions-search-count" style="font-size: 10px; color: #94a3b8; white-space: nowrap;"></span>
      <button id="btn-anim-actions-search-clear" type="button" title="Xóa từ khóa tìm kiếm" style="display: none; border: none; background: rgba(148, 163, 184, 0.2); color: #e2e8f0; border-radius: 6px; width: 20px; height: 20px; cursor: pointer; font-size: 12px; line-height: 1;">&times;</button>
    </div>

    <div class="anim-actions-grid">
      <div id="panel-microduck-rl-section" class="section-block" style="border-color: rgba(52, 211, 153, 0.35);">
        <div class="section-label" style="color: #6ee7b7;">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.93 4.93l2.83 2.83"/><path d="M16.24 16.24l2.83 2.83"/><path d="M2 12h4"/><path d="M18 12h4"/><circle cx="12" cy="12" r="4"/></svg>
          <span>MicroDuck MuJoCo RL (Kỹ Năng Vật Lý ONNX)</span>
        </div>
        <div class="action-grid" style="margin-bottom: 4px;">
          <button id="btn-rl-toggle-mode" class="action-btn" type="button" style="grid-column: span 2; background: rgba(16, 185, 129, 0.22); border-color: rgba(52, 211, 153, 0.48); color: #a7f3d0; font-weight: 600;">Real Physics RL: BẬT (MuJoCo)</button>
          <button id="btn-rl-toggle-rollers" class="action-btn" type="button" data-rl-toggle-rollers="1" style="grid-column: span 2; background: rgba(245, 158, 11, 0.14); border-color: rgba(251, 191, 36, 0.4); color: #fde68a;">Bánh Xe Patin: TẮT (Chân Phẳng)</button>
          <button id="btn-rl-stand" class="action-btn" type="button" data-rl-skill="stand">Stand (Thăng Bằng)</button>
          <button id="btn-rl-walk" class="action-btn" type="button" data-rl-skill="velocity">Walk (Đi Bộ / Lướt)</button>
          <button id="btn-rl-running" class="action-btn" type="button" data-rl-skill="running" style="background: rgba(59, 130, 246, 0.18); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Run (Chạy Nhanh)</button>
          <button id="btn-rl-sitstand" class="action-btn" type="button" data-rl-skill="sitstand">Sit / Stand</button>
          <button id="btn-rl-scoot" class="action-btn" type="button" data-rl-skill="backwards_scoot">Ngồi Lết Lùi</button>
          <button id="btn-rl-spin" class="action-btn" type="button" data-rl-skill="spin">Spin (Xoay Vòng)</button>
          <button id="btn-rl-roulade" class="action-btn" type="button" data-rl-skill="roulade" style="background: rgba(14, 165, 233, 0.18); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Lăn Trước 360</button>
          <button id="btn-rl-sideroll" class="action-btn" type="button" data-rl-skill="sideroll" style="background: rgba(168, 85, 247, 0.18); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Lộn Ngang 360</button>
          <button id="btn-rl-headstand" class="action-btn" type="button" data-rl-skill="headstand" style="grid-column: span 2; background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.48); color: #fbcfe8; font-weight: 600;">Trồng Cây Chuối (Headstand 6-Policy)</button>
          <button id="btn-rl-moonwalk" class="action-btn" type="button" data-rl-skill="moonwalk" style="background: rgba(99, 102, 241, 0.18); border-color: rgba(129, 140, 248, 0.45); color: #c7d2fe;">Moonwalk Lùi</button>
          <button id="btn-rl-strut" class="action-btn" type="button" data-rl-skill="strut" style="background: rgba(245, 158, 11, 0.18); border-color: rgba(251, 191, 36, 0.45); color: #fde68a;">Đi Khệnh Khạng</button>
          <button id="btn-rl-pecking" class="action-btn" type="button" data-rl-skill="pecking_around" style="background: rgba(16, 185, 129, 0.18); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Cúi Mổ Mồi</button>
          <button id="btn-rl-deepcrouch" class="action-btn" type="button" data-rl-skill="deep_crouch">Ngồi Nấp Thấp</button>
          <button id="btn-rl-backflip" class="action-btn" type="button" data-rl-skill="backflip_circle" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.48); color: #e9d5ff;">Lộn Ngược (Backflip)</button>
          <button id="btn-rl-maxjump" class="action-btn" type="button" data-rl-skill="high_jump" style="background: rgba(14, 165, 233, 0.18); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Nhảy Cao Tối Đa</button>
          <button id="btn-rl-longjump" class="action-btn" type="button" data-rl-skill="long_jump" style="background: rgba(59, 130, 246, 0.18); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Nhảy Xa (Long Jump)</button>
          <button id="btn-rl-beakthrow" class="action-btn" type="button" data-rl-skill="beak_throw" style="background: rgba(249, 115, 22, 0.2); border-color: rgba(251, 146, 60, 0.48); color: #fed7aa;">Hất Ném Bóng (Mỏ)</button>
          <button id="btn-rl-ballkick" class="action-btn" type="button" data-rl-skill="ball_kick" style="background: rgba(249, 115, 22, 0.18); border-color: rgba(251, 146, 60, 0.45); color: #fed7aa;">Ball Kick (Sân 3D)</button>
          <button id="btn-rl-ballduel" class="action-btn" type="button" data-rl-skill="ball_duel" style="background: rgba(239, 68, 68, 0.2); border-color: rgba(248, 113, 113, 0.5); color: #fecaca; font-weight: 600;">Đá Bóng 2 Con (1v1)</button>
          <button id="btn-rl-groundpick" class="action-btn" type="button" data-rl-skill="ground_pick">Ground Pick (Sàn 3D)</button>
          <button id="btn-rl-stepup" class="action-btn" type="button" data-rl-skill="step_up" style="background: rgba(14, 165, 233, 0.18); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Leo Bậc 3D (25mm)</button>
          <button id="btn-rl-rollercrouch" class="action-btn" type="button" data-rl-skill="roller_crouch" style="background: rgba(245, 158, 11, 0.16); border-color: rgba(251, 191, 36, 0.42); color: #fde68a;">Cúi Trượt Patin</button>
          <button id="btn-rl-standup" class="action-btn" type="button" data-rl-skill="standup">Tự Đứng Dậy</button>
          <button id="btn-rl-reset" class="action-btn" type="button" data-rl-skill="reset">Reset Tư Thế</button>
          <button id="btn-rl-slam-foraging" class="action-btn" type="button" style="grid-column: span 2; background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.5); color: #a7f3d0; font-weight: 600;">SLAM — Chế Độ Huấn Luyện (Tìm Đồ Ăn)</button>
        </div>
      </div>

      <div id="panel-orion-ik-section" class="section-block" style="display: none; border-color: rgba(56, 189, 248, 0.42);">
        <div class="section-label" style="color: #7dd3fc;">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="8" rx="2"/><line x1="7" y1="16" x2="6" y2="21"/><line x1="17" y1="16" x2="18" y2="21"/><line x1="9" y1="8" x2="9" y2="4"/><circle cx="9" cy="3" r="1"/></svg>
          <span>Orion Robot Dog (MuJoCo + 3-DOF Leg IK)</span>
        </div>
        <div class="action-grid" style="margin-bottom: 4px;">
          <button class="action-btn" type="button" data-orion-skill="stand">Stand (Đứng Thăng Bằng)</button>
          <button class="action-btn" type="button" data-orion-skill="trot" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Trot (Đi Bộ 4 Chân)</button>
          <button class="action-btn" type="button" data-orion-skill="run" style="background: rgba(59, 130, 246, 0.18); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Run (Chạy Nhanh)</button>
          <button class="action-btn" type="button" data-orion-skill="sit">Sit (Ngồi Xuống)</button>
          <button class="action-btn" type="button" data-orion-skill="sleep">Sleep (Nằm Nghỉ)</button>
          <button class="action-btn" type="button" data-orion-skill="wave" style="background: rgba(16, 185, 129, 0.18); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Wave (Vẫy Chân Chào)</button>
          <button class="action-btn" type="button" data-orion-skill="bow" style="background: rgba(245, 158, 11, 0.16); border-color: rgba(251, 191, 36, 0.42); color: #fde68a;">Play Bow (Cúi Chào)</button>
          <button class="action-btn" type="button" data-orion-skill="dance" style="background: rgba(236, 72, 153, 0.18); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Dance (Nhảy Nhún)</button>
          <button class="action-btn" type="button" data-orion-skill="spin">Spin (Xoay Tại Chỗ)</button>
          <button class="action-btn" type="button" data-orion-skill="hop" style="background: rgba(168, 85, 247, 0.18); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Hop (Bật Nhảy)</button>
          <button class="action-btn" type="button" data-orion-skill="recover">Ngã &amp; Tự Đứng Dậy</button>
          <button class="action-btn" type="button" data-orion-skill="reset">Reset Tư Thế</button>
        </div>
      </div>

      <div class="section-block">
      <div class="section-label">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
        <span>Cửa sổ đang Active &amp; Chọn nhanh App</span>
      </div>
      <select id="select-active-win" class="win-target-select" style="width: 100%; margin-bottom: 6px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(56, 189, 248, 0.35); color: #bae6fd; border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; cursor: pointer;">
        <option value="0">Tự động theo cửa sổ click gần nhất...</option>
      </select>
      <div id="win-target-name" class="win-target-label">Chưa chọn cửa sổ nào</div>
      <div class="action-grid">
        <button id="btn-act-jump" class="action-btn" type="button">Nhảy lên mép</button>
        <button id="btn-win-min" class="action-btn" type="button">Hạ xuống</button>
        <button id="btn-act-enter-win" class="action-btn" type="button">Vào trong khung</button>
        <button id="btn-act-frame-key" class="action-btn" type="button">Tác động khung</button>
        <button id="btn-win-push-l" class="action-btn" type="button">Đẩy sang trái</button>
        <button id="btn-win-push-r" class="action-btn" type="button">Đẩy sang phải</button>
        <button id="btn-win-shrink" class="action-btn" type="button">Ép nhỏ lại</button>
        <button id="btn-win-expand" class="action-btn" type="button">Kéo to ra</button>
        <button id="btn-win-split" class="action-btn" type="button" style="background: rgba(56, 189, 248, 0.14); border-color: rgba(56, 189, 248, 0.35); color: #bae6fd;">Chia Đôi 2 App</button>
        <button id="btn-win-grid" class="action-btn" type="button" style="background: rgba(56, 189, 248, 0.14); border-color: rgba(56, 189, 248, 0.35); color: #bae6fd;">Xếp Lưới 4 App</button>
        <button id="btn-win-cascade" class="action-btn" type="button">Xếp Tầng App</button>
        <button id="btn-win-center" class="action-btn" type="button">Căn Giữa App</button>
        <button id="btn-act-climb" class="action-btn" type="button" style="grid-column: span 2;">Rocket Bay &amp; Nhảy Dù Nóc</button>
      </div>
    </div>

    <div class="section-block">
      <div class="section-label">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
        <span>Kéo &amp; Sắp xếp Icon Desktop</span>
      </div>
      <div style="display: flex; gap: 5px; margin-bottom: 6px; align-items: center;">
        <select id="select-desktop-icon" class="win-target-select" style="flex: 1; margin-bottom: 0; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(56, 189, 248, 0.35); color: #bae6fd; border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; cursor: pointer;">
          <option value="">Ngẫu nhiên Icon ngoài Desktop...</option>
        </select>
        <button id="btn-icon-refresh" class="icon-btn-tiny" type="button" title="Quét danh sách Icon Desktop">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="23 4 23 10 17 10"></polyline>
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
          </svg>
        </button>
      </div>
      <div class="action-grid">
        <button id="btn-icon-drag" class="action-btn" type="button" style="background: rgba(14, 165, 233, 0.16); border-color: rgba(56, 189, 248, 0.38); color: #bae6fd;">Kéo Icon Đi Dạo</button>
        <button id="btn-icon-circle" class="action-btn" type="button">Xếp Vòng Tròn</button>
        <button id="btn-icon-grid" class="action-btn" type="button">Xếp Lưới Icon</button>
        <button id="btn-icon-restore" class="action-btn" type="button">Trả Vị Trí Cũ</button>
      </div>
    </div>

    <div class="section-block">
      <div class="section-label">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.6 7.2 20 9 13.6 4 10l6.1-1.2z"/></svg>
        <span>Tương tác Nhân vật</span>
      </div>
      <div class="action-grid">
        <button id="btn-act-dance" class="action-btn" type="button">Nhảy Idol</button>
        <button id="btn-act-pat" class="action-btn" type="button">Xoa đầu</button>
        <button id="btn-act-flip" class="action-btn" type="button">Lộn nhào</button>
        <button id="btn-act-spin" class="action-btn" type="button">Xoay tít</button>
        <button id="btn-act-duck" class="action-btn" type="button">Đổi Vịt BDX</button>
        <button id="btn-act-timer" class="action-btn" type="button">Pomodoro 25p</button>
        <button id="btn-act-center" class="action-btn" type="button">Về giữa màn</button>
        <button id="btn-act-feed" class="action-btn" type="button">Thả đồ ăn</button>
        <button id="btn-act-fetch-ball" class="action-btn" type="button" data-search-tags="tha bong 3d fetch ball ngoam nay lan nhat bong" style="grid-column: span 2; background: rgba(132, 204, 22, 0.2); border-color: rgba(163, 230, 53, 0.5); color: #ecfccb; font-weight: 600;">Thả Bóng 3D (Nảy &amp; Vịt Ngoạm Về)</button>
        <button id="btn-clack-swap-demo" class="action-btn" type="button" data-search-tags="clack clack doi skin huc dau dau mat duoi con cu" style="grid-column: span 2; background: rgba(245, 158, 11, 0.22); border-color: rgba(251, 191, 36, 0.52); color: #fef3c7; font-weight: 600;">Đổi Skin Húc Đầu 3D (Đấu Mặt 3s)</button>
        <button class="action-btn" type="button" data-clack-desk="auto" data-search-tags="clack ban phim co tu dong hien khi go phim" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Phím Cơ 3D: Khi Gõ</button>
        <button class="action-btn" type="button" data-clack-desk="keyboard" data-search-tags="clack ban phim co luon hien 3d thock" style="background: rgba(99, 102, 241, 0.2); border-color: rgba(129, 140, 248, 0.45); color: #c7d2fe;">Luôn Hiện Phím 3D</button>
        <button class="action-btn" type="button" data-clack-desk="off" data-search-tags="tat ban phim co 3d clack off">Tắt Phím 3D</button>
        <button id="btn-clack-thock-toggle" class="action-btn" type="button" data-search-tags="am thanh phim co thock clack">Âm Phím Cơ: BẬT</button>
        <button id="btn-clack-swap-toggle" class="action-btn" type="button" data-search-tags="huc dau khi doi skin clack" style="grid-column: span 2;">Húc Đầu Khi Đổi Skin/Con Mới: BẬT</button>
        <button id="btn-act-wheel" class="action-btn" type="button">Gập Lướt Xe</button>
        <button id="btn-act-radar" class="action-btn" type="button">Quét Radar</button>
        <button id="btn-act-sleep" class="action-btn" type="button">Ngủ Đông</button>
        <button id="btn-act-blackhole" class="action-btn" type="button" style="background: rgba(139, 92, 246, 0.25); border-color: rgba(168, 85, 247, 0.45); color: #e9d5ff;">Hố Đen Vũ Trụ</button>
        <button id="btn-act-hat" class="action-btn" type="button">Đổi Phụ Kiện 3D</button>
        <button id="btn-act-beat" class="action-btn" type="button" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.42); color: #fbcfe8;">Nhảy Theo Nhạc</button>
        <button id="btn-act-defend" class="action-btn" type="button" style="grid-column: span 2; background: rgba(239, 68, 68, 0.22); border-color: rgba(248, 113, 113, 0.5); color: #fecaca;">Bảo Vệ Lãnh Thổ (Đấu Kiếm 3D)</button>
        <button id="btn-act-swim" class="action-btn" type="button" style="grid-column: span 2; background: rgba(14, 165, 233, 0.22); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Hồ Bơi 3D &amp; Đi Bơi Ra Xa</button>
        <button id="btn-act-swing" class="action-btn" type="button" style="background: rgba(249, 115, 22, 0.16); border-color: rgba(251, 146, 60, 0.42); color: #fed7aa;">Đu Cửa Sổ (Tay Dài)</button>
        <button id="btn-act-paper-crash" class="action-btn" type="button" style="background: rgba(56, 189, 248, 0.2); border-color: rgba(56, 189, 248, 0.5); color: #e0f2fe;">Đâm Thủng Cửa Sổ</button>
        <button id="btn-act-hulk" class="action-btn" type="button" style="grid-column: span 2; background: rgba(34, 197, 94, 0.22); border-color: rgba(74, 222, 128, 0.52); color: #bbf7d0; font-weight: 700;">Hóa HULK Xanh Giận Dữ (Khổng Lồ)</button>
        <button id="btn-act-edge-peek" class="action-btn" type="button">Nấp Mép Màn (Alt+W)</button>
        <button id="btn-act-weather3d" class="action-btn" type="button">Thời Tiết &amp; Độ Ẩm</button>
        <button id="btn-act-random-fx" class="action-btn" type="button" style="grid-column: span 2; background: rgba(245, 158, 11, 0.18); border-color: rgba(251, 191, 36, 0.42); color: #fde68a;">Chạy Hiệu Ứng &amp; Tính Năng Random</button>
      </div>
    </div>

    <div class="section-block">
      <div class="section-label">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
        <span>Kho Hoạt Ảnh &amp; Hiệu Ứng 3D Mới</span>
      </div>
      <div class="action-grid" style="margin-bottom: 7px;">
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="hero_captain_endgame" style="background: rgba(29, 78, 216, 0.24); border-color: rgba(59, 130, 246, 0.55); color: #bfdbfe; font-weight: 600;">Captain: Avenger Tập Hợp</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="hero_thor_endgame" style="background: rgba(14, 165, 233, 0.24); border-color: rgba(56, 189, 248, 0.55); color: #e0f2fe; font-weight: 600;">Thor: Stormbreaker Sấm Sét</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="hero_spiderman_web" style="background: rgba(220, 38, 38, 0.22); border-color: rgba(248, 113, 113, 0.52); color: #fecaca; font-weight: 600;">Spider-Man: Đu Tơ Ôi Lưng Tôi</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="hero_ironman_snap" style="background: rgba(234, 179, 8, 0.22); border-color: rgba(250, 204, 21, 0.55); color: #fef08a; font-weight: 600;">Iron Man: Bay &amp; Búng Tay</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="hero_santa_sleigh" style="grid-column: span 2; background: linear-gradient(135deg, rgba(220, 38, 38, 0.24), rgba(22, 163, 74, 0.24)); border-color: rgba(250, 204, 21, 0.55); color: #fef08a; font-weight: 600;">Ông Già Noel: Cưỡi Xe Vịt Qua Màn Hình</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="duck_multiverse" style="background: rgba(139, 92, 246, 0.24); border-color: rgba(167, 139, 250, 0.52); color: #ede9fe; font-weight: 600;">Đa Vũ Trụ Vịt 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="astro_element_sphere" style="background: rgba(14, 165, 233, 0.24); border-color: rgba(56, 189, 248, 0.52); color: #e0f2fe; font-weight: 600;">Phi Hành Gia Nguyên Tố</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="skill_forge_cast" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.48); color: #e9d5ff;">Phù Thủy Triệu Hồi 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="bug_squish" style="background: rgba(34, 197, 94, 0.18); border-color: rgba(74, 222, 128, 0.45); color: #bbf7d0;">Đập Bug Búa 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="mail_deliver" style="background: rgba(14, 165, 233, 0.18); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Đưa Thư Báo Tin 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="chart_paint" style="background: rgba(245, 158, 11, 0.18); border-color: rgba(251, 191, 36, 0.45); color: #fde68a;">Họa Sĩ Vẽ Chart 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="edge_peek_spy" style="grid-column: span 2; background: rgba(96, 165, 250, 0.18); border-color: rgba(96, 165, 250, 0.45); color: #dbeafe;">Thò Đầu Rình Mép Màn Hình</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="ai_thinking_orbit">Suy Luận Hologram</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="chat_explain">Giảng Giải Vẫy Cánh</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="wing_flutter_joy">Vỗ Cánh Phấn Khích</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="poke_giggle">Khúc Khích Trái Tim</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="cyber_salute">Chào Quân Đội Cyber</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="dizzy_spin">Chóng Mặt Sao Bay</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="celebrate_backhop">Bật Nhảy Ăn Mừng</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="focus_guard">Canh Gác Tập Trung</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="gym_pump" style="background: rgba(249, 115, 22, 0.16); border-color: rgba(251, 146, 60, 0.42); color: #fed7aa;">Tập Tạ Thể Lực 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="super_saiyan_charge" style="background: rgba(250, 204, 21, 0.16); border-color: rgba(250, 204, 21, 0.45); color: #fef08a;">Tụ Khí Sấm Sét 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="paparazzi_pose" style="background: rgba(236, 72, 153, 0.16); border-color: rgba(244, 114, 182, 0.42); color: #fbcfe8;">Chụp Ảnh Flash 3D</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="love_serenade" style="background: rgba(244, 63, 94, 0.18); border-color: rgba(251, 113, 133, 0.45); color: #fecdd3;">Bắn Tim 3D</button>
      </div>
      <div style="display: flex; gap: 4px; margin-bottom: 5px;">
        <select id="select-quick-3d-clip" class="dash-mini-select" style="flex: 1; min-width: 0;"></select>
        <button id="btn-play-quick-3d-clip" class="btn-mini-action" type="button" style="flex: 0 0 auto; padding: 4px 8px;">Diễn 3D</button>
        <button id="btn-random-3d-clip" class="btn-mini-action" type="button" style="flex: 0 0 auto; padding: 4px 7px;" title="Chạy ngẫu nhiên 1 trong 48 hoạt ảnh 3D">Random</button>
      </div>
      <div style="display: flex; gap: 4px;">
        <select id="select-quick-3d-fx" class="dash-mini-select" style="flex: 1; min-width: 0;"></select>
        <button id="btn-play-quick-3d-fx" class="btn-mini-action" type="button" style="flex: 0 0 auto; padding: 4px 8px; border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Bung FX 3D</button>
      </div>
    </div>

    <div class="section-block">
      <div class="section-label">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        <span>Hỏi &amp; Kiểm tra Nhanh</span>
      </div>
      <div class="action-grid">
        <button id="btn-act-hw" class="action-btn" type="button">Phần cứng</button>
        <button id="btn-act-net" class="action-btn" type="button">Mạng</button>
        <button id="btn-act-btc" class="action-btn" type="button">Giá BTC</button>
        <button id="btn-act-mem" class="action-btn" type="button">Trí nhớ</button>
        <button id="btn-act-news" class="action-btn" type="button" style="background: rgba(16, 185, 129, 0.16); border-color: rgba(52, 211, 153, 0.38); color: #6ee7b7;">Đọc Tin Mới</button>
        <button id="btn-act-english" class="action-btn" type="button" style="background: rgba(139, 92, 246, 0.18); border-color: rgba(167, 139, 250, 0.42); color: #ddd6fe;">Học Tiếng Anh</button>
        <button id="btn-act-master-math" class="action-btn" type="button" style="grid-column: span 2; background: rgba(245, 158, 11, 0.18); border-color: rgba(251, 191, 36, 0.46); color: #fde68a; font-weight: 600;">Master Math (Toán Lớp 1-12)</button>
        <button id="btn-act-app-metrics" class="action-btn" type="button" style="grid-column: span 2; background: rgba(56, 189, 248, 0.16); border-color: rgba(56, 189, 248, 0.4); color: #bae6fd;">Hiệu năng App Này</button>
        <button id="btn-act-smart-support" class="action-btn" type="button" style="grid-column: span 2; background: rgba(52, 211, 153, 0.16); border-color: rgba(52, 211, 153, 0.4); color: #a7f3d0;">Trợ Lý DB &amp; Workspace</button>
        <button id="btn-act-suggest" class="action-btn" type="button" style="grid-column: span 2;">Show gợi ý</button>
      </div>
      </div>
    </div>

    <div class="footer-grid">
      <button id="btn-open-studio" class="btn-footer" type="button">Studio 3D</button>
      <button id="btn-load-vrm" class="btn-footer" type="button">Tải File VRM</button>
      <button id="btn-open-notif" class="btn-footer" type="button" style="background: rgba(14, 165, 233, 0.22); border-color: rgba(56, 189, 248, 0.45); color: #38bdf8;">Notification</button>
      <button id="btn-open-long-mem" class="btn-footer" type="button">Long Memory</button>
    </div>
`;

export const rightActionPanelHtml = `
  <aside id="right-action-panel" class="glass-panel" style="display: none;"></aside>
`;

