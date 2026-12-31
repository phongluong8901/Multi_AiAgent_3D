export const rightActionControlsInnerHtml = `
  <div class="anim-hub-top-strip">
    <div class="status-strip anim-compact-status">
      <span id="state-badge" class="badge">[IDLE]</span>
      <span id="active-clip-badge" class="badge badge-clip" style="display: none;"></span>
      <span id="timer-badge" class="badge badge-timer">25:00</span>
    </div>

    <div class="vitals-box anim-compact-vitals">
      <div class="vital-row" title="Mức độ thân thiện">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
          <span>Thân thiện</span>
        </span>
        <div class="mood-bar"><div id="mood-bar-fill" class="mood-bar-fill"></div></div>
        <span id="mood-value" class="mood-val">80%</span>
      </div>
      <div class="vital-row" title="Năng lượng vận động">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          <span>Năng lượng</span>
        </span>
        <div class="mood-bar"><div id="energy-bar-fill" class="energy-bar-fill"></div></div>
        <span id="energy-value" class="mood-val">90%</span>
      </div>
      <div class="vital-row" title="Độ no (giảm khi đi lại/nhảy)">
        <span class="vital-label">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>
          <span>Độ no</span>
        </span>
        <div class="mood-bar"><div id="hunger-bar-fill" class="hunger-bar-fill"></div></div>
        <span id="hunger-value" class="mood-val">85%</span>
      </div>
    </div>
  </div>

  <div class="anim-sticky-controls">
    <div class="anim-actions-search-bar">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
      <input id="anim-actions-search" type="search" placeholder="Tìm nhanh hoạt ảnh, kỹ năng, hiệu ứng (vd: thả bóng, đá bóng, chạy nhanh, hulk, bơi, spider)..." autocomplete="off" />
      <span id="anim-actions-search-count" class="anim-search-count"></span>
      <button id="btn-anim-actions-search-clear" type="button" class="anim-search-clear" title="Xóa từ khóa tìm kiếm" style="display: none;">&times;</button>
    </div>

    <div id="anim-cat-pills" class="anim-cat-pills" role="tablist" aria-label="Lọc nhóm hoạt ảnh">
      <button type="button" class="anim-cat-pill active" data-cat="all">Tất cả</button>
      <button type="button" class="anim-cat-pill" data-cat="featured">Nổi bật</button>
      <button type="button" class="anim-cat-pill" data-cat="robot">Vật lý Robot</button>
      <button type="button" class="anim-cat-pill" data-cat="fun">Tương tác 3D</button>
      <button type="button" class="anim-cat-pill" data-cat="hero">Siêu Anh Hùng &amp; Clip</button>
      <button type="button" class="anim-cat-pill" data-cat="desktop">Cửa sổ &amp; Icon</button>
      <button type="button" class="anim-cat-pill" data-cat="tools">Tiện ích</button>
    </div>
  </div>

  <div id="anim-recent-strip" class="anim-recent-strip" style="display: none;">
    <div class="anim-recent-head">
      <span class="anim-recent-title">Vừa dùng gần đây</span>
      <button id="btn-anim-recent-clear" type="button" class="anim-recent-clear">Xóa</button>
    </div>
    <div id="anim-recent-list" class="anim-recent-list"></div>
  </div>

  <div class="anim-actions-stack">
    <!-- 1. ROBOT PHYSICS: MICRODUCK RL -->
    <section id="panel-microduck-rl-section" class="section-block anim-group-card tone-card-emerald" data-anim-cat="robot">
      <div class="anim-group-head">
        <div class="section-label anim-lbl-emerald">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.93 4.93l2.83 2.83"/><path d="M16.24 16.24l2.83 2.83"/><path d="M2 12h4"/><path d="M18 12h4"/><circle cx="12" cy="12" r="4"/></svg>
          <span>MicroDuck MuJoCo RL</span>
        </div>
        <span class="anim-group-tag">24 kỹ năng ONNX</span>
      </div>

      <div class="anim-toggle-row">
        <button id="btn-rl-toggle-mode" class="action-btn tone-emerald anim-btn-bold" type="button" data-featured="1">Real Physics RL: BẬT (MuJoCo)</button>
        <button id="btn-rl-slam-foraging" class="action-btn tone-emerald" type="button" data-search-tags="slam huan luyen tim do an">SLAM Huấn Luyện</button>
        <button id="btn-rl-rocket-sim" class="action-btn tone-amber anim-btn-bold" type="button" data-featured="1" data-search-tags="mo phong ten lua rocket physics core rapier bevy vit bay">Mô Phỏng Tên Lửa</button>
        <button id="btn-rl-skyduck" class="action-btn tone-cyan anim-btn-bold" type="button" title="Mở trợ lý màn hình SkyDuck trên Windows" data-featured="1" data-search-tags="skyduck sky duck tro ly man hinh windows">SkyDuck</button>
      </div>

      <div class="anim-sub-label">Di chuyển &amp; Tư thế</div>
      <div class="anim-btn-grid">
        <button id="btn-rl-walk" class="action-btn" type="button" data-rl-skill="velocity" data-featured="1">Đi Bộ / Lướt</button>
        <button id="btn-rl-running" class="action-btn tone-blue" type="button" data-rl-skill="running" data-featured="1">Chạy Nhanh</button>
        <button id="btn-rl-stand" class="action-btn" type="button" data-rl-skill="stand">Thăng Bằng</button>
        <button id="btn-rl-sitstand" class="action-btn" type="button" data-rl-skill="sitstand">Ngồi / Đứng</button>
        <button id="btn-rl-scoot" class="action-btn" type="button" data-rl-skill="backwards_scoot">Ngồi Lết Lùi</button>
        <button id="btn-rl-deepcrouch" class="action-btn" type="button" data-rl-skill="deep_crouch">Ngồi Nấp Thấp</button>
        <button id="btn-rl-rollercrouch" class="action-btn tone-amber" type="button" data-rl-skill="roller_crouch">Cúi Trượt Patin</button>
        <button id="btn-rl-standup" class="action-btn" type="button" data-rl-skill="standup">Tự Đứng Dậy</button>
        <button id="btn-rl-reset" class="action-btn" type="button" data-rl-skill="reset">Reset Tư Thế</button>
      </div>

      <div class="anim-sub-label">Nhào lộn &amp; Biểu diễn</div>
      <div class="anim-btn-grid">
        <button id="btn-rl-headstand" class="action-btn tone-rose anim-btn-bold" type="button" data-rl-skill="headstand" data-featured="1">Trồng Cây Chuối</button>
        <button id="btn-rl-backflip" class="action-btn tone-violet" type="button" data-rl-skill="backflip_circle" data-featured="1">Lộn Ngược</button>
        <button id="btn-rl-roulade" class="action-btn tone-cyan" type="button" data-rl-skill="roulade">Lăn Trước 360</button>
        <button id="btn-rl-sideroll" class="action-btn tone-violet" type="button" data-rl-skill="sideroll">Lộn Ngang 360</button>
        <button id="btn-rl-moonwalk" class="action-btn tone-blue" type="button" data-rl-skill="moonwalk" data-featured="1">Moonwalk Lùi</button>
        <button id="btn-rl-strut" class="action-btn tone-amber" type="button" data-rl-skill="strut">Đi Khệnh Khạng</button>
        <button id="btn-rl-spin" class="action-btn" type="button" data-rl-skill="spin">Xoay Vòng</button>
        <button id="btn-rl-pecking" class="action-btn tone-emerald" type="button" data-rl-skill="pecking_around">Cúi Mổ Mồi</button>
        <button id="btn-rl-maxjump" class="action-btn tone-cyan" type="button" data-rl-skill="high_jump">Nhảy Cao</button>
        <button id="btn-rl-longjump" class="action-btn tone-blue" type="button" data-rl-skill="long_jump">Nhảy Xa</button>
      </div>

      <div class="anim-sub-label">Bóng &amp; Địa hình 3D</div>
      <div class="anim-btn-grid">
        <button id="btn-rl-ballduel" class="action-btn tone-rose anim-btn-bold" type="button" data-rl-skill="ball_duel" data-featured="1">Đá Bóng 1v1</button>
        <button id="btn-rl-ballkick" class="action-btn tone-amber" type="button" data-rl-skill="ball_kick" data-featured="1">Đá Bóng 3D</button>
        <button id="btn-rl-beakthrow" class="action-btn tone-amber" type="button" data-rl-skill="beak_throw">Hất Ném Bóng</button>
        <button id="btn-rl-groundpick" class="action-btn tone-emerald" type="button" data-rl-skill="ground_pick">Gắp Đồ Sàn</button>
        <button id="btn-rl-stepup" class="action-btn tone-cyan" type="button" data-rl-skill="step_up">Leo Bậc 25mm</button>
      </div>
    </section>

    <!-- 1B. ROBOT PHYSICS: ORION ROBOT DOG -->
    <section id="panel-orion-ik-section" class="section-block anim-group-card tone-card-cyan" data-anim-cat="robot" style="display: none;">
      <div class="anim-group-head">
        <div class="section-label anim-lbl-cyan">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="8" rx="2"/><line x1="7" y1="16" x2="6" y2="21"/><line x1="17" y1="16" x2="18" y2="21"/><line x1="9" y1="8" x2="9" y2="4"/><circle cx="9" cy="3" r="1"/></svg>
          <span>Orion Robot Dog (MuJoCo 3-DOF IK)</span>
        </div>
        <span class="anim-group-tag">12 kỹ năng IK</span>
      </div>
      <div class="anim-btn-grid">
        <button class="action-btn tone-cyan" type="button" data-orion-skill="trot" data-featured="1">Đi Bộ (Trot)</button>
        <button class="action-btn tone-blue" type="button" data-orion-skill="run" data-featured="1">Chạy Nhanh</button>
        <button class="action-btn" type="button" data-orion-skill="stand">Đứng Yên</button>
        <button class="action-btn" type="button" data-orion-skill="sit">Ngồi Xuống</button>
        <button class="action-btn" type="button" data-orion-skill="sleep">Nằm Nghỉ</button>
        <button class="action-btn tone-emerald" type="button" data-orion-skill="wave" data-featured="1">Vẫy Chân Chào</button>
        <button class="action-btn tone-amber" type="button" data-orion-skill="bow">Cúi Chào</button>
        <button class="action-btn tone-rose" type="button" data-orion-skill="dance" data-featured="1">Nhảy Nhún</button>
        <button class="action-btn" type="button" data-orion-skill="spin">Xoay Tại Chỗ</button>
        <button class="action-btn tone-violet" type="button" data-orion-skill="hop">Bật Nhảy</button>
        <button class="action-btn" type="button" data-orion-skill="recover">Ngã &amp; Đứng Dậy</button>
        <button class="action-btn" type="button" data-orion-skill="reset">Reset Tư Thế</button>
      </div>
    </section>

    <!-- 1C. ROBOT PHYSICS: JUMPER CRAB -->
    <section id="panel-jumper-rl-section" class="section-block anim-group-card tone-card-rose" data-anim-cat="robot" style="display: none;">
      <div class="anim-group-head">
        <div class="section-label anim-lbl-rose">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><path d="M7 9L3 6"/><path d="M17 9l4-3"/><path d="M7 15l-4 3"/><path d="M17 15l4 3"/></svg>
          <span>Jumper Crab (MuJoCo 22-DoF ONNX)</span>
        </div>
        <span class="anim-group-tag">13 kỹ năng ONNX</span>
      </div>
      <div class="anim-btn-grid">
        <button class="action-btn tone-cyan" type="button" data-jumper-skill="locomotion" data-featured="1">Đi Bộ 6 Chân</button>
        <button class="action-btn tone-amber" type="button" data-jumper-skill="jump" data-featured="1">Bật Nhảy Cao</button>
        <button class="action-btn tone-violet" type="button" data-jumper-skill="claw_left">Giơ Càng Trái</button>
        <button class="action-btn tone-violet" type="button" data-jumper-skill="claw_right">Giơ Càng Phải</button>
        <button class="action-btn tone-rose" type="button" data-jumper-skill="dance_crab" data-featured="1">Nhảy Cua</button>
        <button class="action-btn tone-rose" type="button" data-jumper-skill="dance_brazilian">Nhảy Brazil</button>
        <button class="action-btn tone-rose" type="button" data-jumper-skill="dance_dream_wings">Nhảy Cánh Mơ</button>
        <button class="action-btn tone-rose" type="button" data-jumper-skill="dance_maze">Nhảy Mê Cung</button>
        <button class="action-btn tone-emerald" type="button" data-jumper-skill="gesture_hello" data-featured="1">Vẫy Chào</button>
        <button class="action-btn tone-emerald" type="button" data-jumper-skill="gesture_bow">Cúi Chào</button>
        <button class="action-btn tone-emerald" type="button" data-jumper-skill="gesture_paw">Bắt Tay</button>
        <button class="action-btn tone-emerald" type="button" data-jumper-skill="gesture_salute">Chào Kiểu Lính</button>
        <button class="action-btn" type="button" data-jumper-skill="reset">Reset Jumper</button>
      </div>
    </section>

    <!-- 2. SPECIAL 3D INTERACTIONS & FUN -->
    <section class="section-block anim-group-card tone-card-amber" data-anim-cat="fun">
      <div class="anim-group-head">
        <div class="section-label anim-lbl-amber">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.6 7.2 20 9 13.6 4 10l6.1-1.2z"/></svg>
          <span>Tương Tác 3D &amp; Trò Chơi</span>
        </div>
        <span class="anim-group-tag">Vui nhộn</span>
      </div>

      <div class="anim-sub-label">Hiệu ứng tương tác nổi bật</div>
      <div class="anim-btn-grid anim-btn-grid-3">
        <button id="btn-act-fetch-ball" class="action-btn tone-emerald anim-btn-bold" type="button" data-featured="1" data-search-tags="tha bong 3d fetch ball ngoam nay lan nhat bong">Thả Bóng 3D (Ngoạm Về)</button>
        <button id="btn-clack-swap-demo" class="action-btn tone-amber anim-btn-bold" type="button" data-featured="1" data-search-tags="clack doi skin huc dau dau mat duoi con cu">Đổi Skin Húc Đầu 3s</button>
        <button id="btn-act-hulk" class="action-btn tone-emerald anim-btn-bold" type="button" data-featured="1" data-search-tags="hulk xanh khong lo gian du">Hóa HULK Khổng Lồ</button>
        <button id="btn-act-defend" class="action-btn tone-rose" type="button" data-featured="1" data-search-tags="bao ve lanh tho vu khi 3d chien dau ufo dau kiem">Bảo Vệ Lãnh Thổ</button>
        <button id="btn-act-swim" class="action-btn tone-cyan" type="button" data-featured="1" data-search-tags="ho boi 3d di boi ra xa">Hồ Bơi 3D &amp; Đi Bơi</button>
        <button id="btn-act-air-swim" class="action-btn tone-cyan anim-btn-bold" type="button" data-featured="1" data-search-tags="bay cham ten lua chong chong flight">Bay chậm tự động</button>
        <button id="btn-act-blackhole" class="action-btn tone-violet" type="button" data-featured="1" data-search-tags="ho den vu tru dich chuyen">Hố Đen Vũ Trụ</button>
        <button id="btn-act-swing" class="action-btn tone-amber" type="button" data-search-tags="du cua so tay dai">Đu Cửa Sổ (Tay Dài)</button>
        <button id="btn-act-paper-crash" class="action-btn tone-cyan" type="button" data-search-tags="dam thung cua so">Đâm Thủng Cửa Sổ</button>
        <button id="btn-act-random-fx" class="action-btn tone-amber" type="button" data-featured="1" data-search-tags="ngau nhien random hieu ung">Chạy Random Hiệu Ứng</button>
      </div>

      <div class="anim-sub-label">Tương tác cơ bản &amp; Chăm sóc</div>
      <div class="anim-btn-grid">
        <button id="btn-act-dance" class="action-btn" type="button">Nhảy Idol</button>
        <button id="btn-act-beat" class="action-btn tone-rose" type="button" data-featured="1">Nhảy Theo Nhạc</button>
        <button id="btn-act-pat" class="action-btn" type="button">Xoa Đầu</button>
        <button id="btn-act-feed" class="action-btn" type="button" data-featured="1" title="Thả đồ ăn ngẫu nhiên (rơi tự do xuống sàn Taskbar hoặc đáp lên mép cửa sổ Windows): vịt tự đi bộ ONNX hoặc nhảy &amp; bay vật lý tới lấy">Thả Đồ Ăn</button>
        <button id="btn-act-flip" class="action-btn" type="button">Lộn Nhào</button>
        <button id="btn-act-spin" class="action-btn" type="button">Xoay Tít</button>
        <button id="btn-act-wheel" class="action-btn" type="button">Gập Lướt Xe</button>
        <button id="btn-act-radar" class="action-btn" type="button">Quét Radar</button>
        <button id="btn-act-duck" class="action-btn tone-cyan" type="button" data-featured="1">Đổi Vịt BDX</button>
        <button id="btn-act-sleep" class="action-btn" type="button">Ngủ Đông</button>
        <button id="btn-act-center" class="action-btn" type="button">Về Giữa Màn</button>
        <button id="btn-act-edge-peek" class="action-btn" type="button">Nấp Mép (Alt+W)</button>
        <button id="btn-act-weather3d" class="action-btn" type="button">Thời Tiết 3D</button>
        <button id="btn-act-timer" class="action-btn" type="button">Pomodoro 25p</button>
      </div>

      <div class="anim-sub-label">Phím Cơ 3D &amp; Hiệu Ứng Đổi Nhân Vật</div>
      <div class="anim-btn-grid anim-btn-grid-3">
        <button class="action-btn tone-cyan" type="button" data-clack-desk="auto" data-search-tags="clack ban phim co tu dong hien khi go phim">Phím 3D: Khi Gõ</button>
        <button class="action-btn tone-blue" type="button" data-clack-desk="keyboard" data-search-tags="clack ban phim co luon hien 3d thock">Phím 3D: Luôn Hiện</button>
        <button class="action-btn" type="button" data-clack-desk="off" data-search-tags="tat ban phim co 3d clack off">Tắt Phím 3D</button>
        <button id="btn-clack-thock-toggle" class="action-btn" type="button" data-search-tags="am thanh phim co thock clack">Âm Phím Cơ: BẬT</button>
        <button id="btn-clack-swap-toggle" class="action-btn" type="button" data-search-tags="huc dau khi doi skin clack" style="grid-column: span 2;">Húc Đầu Khi Đổi Skin/Con Mới: BẬT</button>
      </div>
    </section>

    <!-- 3. SUPERHEROES & 3D CLIPS -->
    <section class="section-block anim-group-card tone-card-violet" data-anim-cat="hero">
      <div class="anim-group-head">
        <div class="section-label anim-lbl-violet">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          <span>Siêu Anh Hùng, Vũ Khí &amp; Kho Hoạt Ảnh 3D</span>
        </div>
        <span class="anim-group-tag">30 clip nhanh</span>
      </div>

      <div class="anim-sub-label">Hoạt Ảnh Vũ Khí 3D (Tự Đeo &amp; Xuất Chiêu)</div>
      <div class="anim-btn-grid anim-btn-grid-3">
        <button class="action-btn quick-clip-btn tone-cyan anim-btn-bold" type="button" data-play-clip="weapon_ironman_repulsor" data-featured="1" data-search-tags="gang tay ironman repulsor vu khi ban tia">Găng Iron Man: Repulsor</button>
        <button class="action-btn quick-clip-btn tone-cyan anim-btn-bold" type="button" data-play-clip="weapon_sword_slash" data-featured="1" data-search-tags="kiem cyber chem 3d vu khi">Kiếm Cyber: Liên Hoàn Chém</button>
        <button class="action-btn quick-clip-btn tone-blue anim-btn-bold" type="button" data-play-clip="weapon_web_shoot" data-featured="1" data-search-tags="may ban to nhen spiderman vu khi">Máy Bắn Tơ: Phóng Tơ Kép</button>
        <button class="action-btn quick-clip-btn tone-amber anim-btn-bold" type="button" data-play-clip="weapon_mjolnir_thunder" data-featured="1" data-search-tags="bua thor mjolnir sam set vu khi">Búa Thor: Giáng Sấm Sét</button>
        <button class="action-btn quick-clip-btn tone-rose anim-btn-bold" type="button" data-play-clip="weapon_cap_shield_bash" data-featured="1" data-search-tags="khien captain vibranium vu khi">Khiên Captain: Hất Khiên</button>
        <button class="action-btn quick-clip-btn tone-violet anim-btn-bold" type="button" data-play-clip="weapon_thanos_snap" data-featured="1" data-search-tags="gang tay thanos vo cuc bung tay 6 da vu khi">Găng Thanos: Búng Tay</button>
      </div>

      <div class="anim-sub-label">Siêu Anh Hùng &amp; Vũ Trụ 3D</div>
      <div class="anim-btn-grid anim-btn-grid-3">
        <button class="action-btn quick-clip-btn tone-blue anim-btn-bold" type="button" data-play-clip="hero_captain_endgame" data-featured="1">Captain: Tập Hợp</button>
        <button class="action-btn quick-clip-btn tone-cyan anim-btn-bold" type="button" data-play-clip="hero_thor_endgame" data-featured="1">Thor: Stormbreaker</button>
        <button class="action-btn quick-clip-btn tone-rose anim-btn-bold" type="button" data-play-clip="hero_spiderman_web" data-featured="1">Spider-Man: Đu Tơ</button>
        <button class="action-btn quick-clip-btn tone-amber anim-btn-bold" type="button" data-play-clip="hero_ironman_snap" data-featured="1">Iron Man: Búng Tay</button>
        <button class="action-btn quick-clip-btn tone-emerald anim-btn-bold" type="button" data-play-clip="hero_santa_sleigh" data-featured="1">Ông Già Noel Xe Vịt</button>
        <button class="action-btn quick-clip-btn tone-violet anim-btn-bold" type="button" data-play-clip="duck_multiverse" data-featured="1">Đa Vũ Trụ Vịt 3D</button>
        <button class="action-btn quick-clip-btn tone-cyan" type="button" data-play-clip="astro_element_sphere">Phi Hành Gia Nguyên Tố</button>
        <button class="action-btn quick-clip-btn tone-amber" type="button" data-play-clip="super_saiyan_charge">Tụ Khí Sấm Sét 3D</button>
        <button class="action-btn quick-clip-btn tone-rose" type="button" data-play-clip="love_serenade">Bắn Tim 3D</button>
      </div>

      <div class="anim-sub-label">Biểu diễn &amp; Cảm xúc 3D</div>
      <div class="anim-btn-grid">
        <button class="action-btn quick-clip-btn tone-violet" type="button" data-play-clip="skill_forge_cast">Phù Thủy Triệu Hồi</button>
        <button class="action-btn quick-clip-btn tone-emerald" type="button" data-play-clip="bug_squish">Đập Bug Búa 3D</button>
        <button class="action-btn quick-clip-btn tone-cyan" type="button" data-play-clip="mail_deliver">Đưa Thư Báo Tin</button>
        <button class="action-btn quick-clip-btn tone-amber" type="button" data-play-clip="chart_paint">Vẽ Chart 3D</button>
        <button class="action-btn quick-clip-btn tone-blue" type="button" data-play-clip="edge_peek_spy">Rình Mép Màn Hình</button>
        <button class="action-btn quick-clip-btn tone-amber" type="button" data-play-clip="gym_pump">Tập Tạ Thể Lực</button>
        <button class="action-btn quick-clip-btn tone-rose" type="button" data-play-clip="paparazzi_pose">Chụp Ảnh Flash</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="ai_thinking_orbit">Suy Luận Hologram</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="chat_explain">Giảng Giải Vẫy Cánh</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="wing_flutter_joy">Vỗ Cánh Phấn Khích</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="poke_giggle">Khúc Khích Trái Tim</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="cyber_salute">Chào Quân Đội</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="dizzy_spin">Chóng Mặt Sao Bay</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="celebrate_backhop">Bật Nhảy Ăn Mừng</button>
        <button class="action-btn quick-clip-btn" type="button" data-play-clip="focus_guard">Canh Gác Tập Trung</button>
      </div>

      <div class="anim-combo-stack">
        <div class="anim-combo-row">
          <select id="select-quick-3d-clip" class="dash-mini-select"></select>
          <button id="btn-play-quick-3d-clip" class="btn-mini-action" type="button">Diễn 3D</button>
          <button id="btn-random-3d-clip" class="btn-mini-action" type="button" title="Chạy ngẫu nhiên 1 hoạt ảnh 3D">Random</button>
        </div>
        <div class="anim-combo-row">
          <select id="select-quick-3d-fx" class="dash-mini-select"></select>
          <button id="btn-play-quick-3d-fx" class="btn-mini-action tone-cyan" type="button">Bung FX 3D</button>
        </div>
      </div>
    </section>

    <!-- 4. WINDOW & DESKTOP ICON INTERACTION (COLLAPSIBLE TO KEEP VIEW CLEAN) -->
    <details class="section-block anim-group-card anim-collapsible" data-anim-cat="desktop">
      <summary class="anim-group-summary">
        <div class="section-label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
          <span>Tương Tác Cửa Sổ App &amp; Icon Desktop</span>
        </div>
        <span class="anim-summary-chevron">Mở rộng</span>
      </summary>
      <div class="anim-collapsible-body">
        <div class="anim-desktop-select-row">
          <select id="select-active-win" class="win-target-select">
            <option value="0">Tự động theo cửa sổ click gần nhất...</option>
          </select>
          <div id="win-target-name" class="win-target-label">Chưa chọn cửa sổ nào</div>
        </div>
        <div class="anim-btn-grid">
          <button id="btn-act-jump" class="action-btn" type="button">Nhảy Lên Mép</button>
          <button id="btn-win-min" class="action-btn" type="button">Hạ Xuống</button>
          <button id="btn-act-enter-win" class="action-btn" type="button">Vào Trong Khung</button>
          <button id="btn-act-frame-key" class="action-btn" type="button">Tác Động Khung</button>
          <button id="btn-win-push-l" class="action-btn" type="button">Đẩy Sang Trái</button>
          <button id="btn-win-push-r" class="action-btn" type="button">Đẩy Sang Phải</button>
          <button id="btn-win-shrink" class="action-btn" type="button">Ép Nhỏ Lại</button>
          <button id="btn-win-expand" class="action-btn" type="button">Kéo To Ra</button>
          <button id="btn-win-split" class="action-btn tone-cyan" type="button">Chia Đôi 2 App</button>
          <button id="btn-win-grid" class="action-btn tone-cyan" type="button">Xếp Lưới 4 App</button>
          <button id="btn-win-cascade" class="action-btn" type="button">Xếp Tầng App</button>
          <button id="btn-win-center" class="action-btn" type="button">Căn Giữa App</button>
          <button id="btn-act-climb" class="action-btn tone-amber" type="button" style="grid-column: span 2;">Rocket Bay &amp; Nhảy Dù Nóc</button>
        </div>

        <div class="anim-sub-label" style="margin-top: 10px;">Kéo &amp; Sắp xếp Icon Desktop</div>
        <div class="anim-combo-row" style="margin-bottom: 6px;">
          <select id="select-desktop-icon" class="win-target-select" style="flex: 1; margin-bottom: 0;">
            <option value="">Ngẫu nhiên Icon ngoài Desktop...</option>
          </select>
          <button id="btn-icon-refresh" class="icon-btn-tiny" type="button" title="Quét danh sách Icon Desktop">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </button>
        </div>
        <div class="anim-btn-grid">
          <button id="btn-icon-drag" class="action-btn tone-cyan" type="button">Kéo Icon Đi Dạo</button>
          <button id="btn-icon-circle" class="action-btn" type="button">Xếp Vòng Tròn</button>
          <button id="btn-icon-grid" class="action-btn" type="button">Xếp Lưới Icon</button>
          <button id="btn-icon-restore" class="action-btn" type="button">Trả Vị Trí Cũ</button>
        </div>
      </div>
    </details>

    <!-- 5. QUICK TOOLS & SHORTCUTS (COLLAPSIBLE SO IT NEVER CLUTTERS ANIMATIONS) -->
    <details class="section-block anim-group-card anim-collapsible" data-anim-cat="tools">
      <summary class="anim-group-summary">
        <div class="section-label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          <span>Tiện Ích &amp; Lối Tắt Nhanh</span>
        </div>
        <span class="anim-summary-chevron">Mở rộng</span>
      </summary>
      <div class="anim-collapsible-body">
        <div class="anim-btn-grid">
          <button id="btn-act-hw" class="action-btn" type="button">Phần Cứng</button>
          <button id="btn-act-net" class="action-btn" type="button">Mạng</button>
          <button id="btn-act-btc" class="action-btn" type="button">Giá BTC</button>
          <button id="btn-act-mem" class="action-btn" type="button">Trí Nhớ</button>
          <button id="btn-act-news" class="action-btn tone-emerald" type="button">Đọc Tin Mới</button>
          <button id="btn-act-english" class="action-btn tone-violet" type="button">Học Tiếng Anh</button>
          <button id="btn-act-master-math" class="action-btn tone-amber" type="button">Master Math</button>
          <button id="btn-act-app-metrics" class="action-btn tone-cyan" type="button">Hiệu Năng App</button>
          <button id="btn-act-smart-support" class="action-btn tone-emerald" type="button" style="grid-column: span 2;">Trợ Lý DB &amp; Workspace</button>
          <button id="btn-act-suggest" class="action-btn" type="button" style="grid-column: span 2;">Show Gợi Ý</button>
        </div>
        <div class="footer-grid" style="margin-top: 8px;">
          <button id="btn-open-studio" class="btn-footer" type="button">Studio 3D</button>
          <button id="btn-load-vrm" class="btn-footer" type="button">Tải File VRM</button>
          <button id="btn-open-notif" class="btn-footer tone-cyan" type="button">Notification</button>
          <button id="btn-open-long-mem" class="btn-footer" type="button">Long Memory</button>
        </div>
      </div>
    </details>
  </div>
`;

export const rightActionPanelHtml = `
  <aside id="right-action-panel" class="glass-panel" style="display: none;"></aside>
`;
