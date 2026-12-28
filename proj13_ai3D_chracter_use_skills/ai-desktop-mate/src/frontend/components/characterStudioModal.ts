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
    <div class="studio-tabs-bar" style="grid-template-columns: repeat(2, 1fr);">
      <button id="tab-btn-studio-avatar" class="studio-tab-btn active" type="button">Nhân Vật &amp; Skin</button>
      <button id="tab-btn-studio-physics" class="studio-tab-btn" type="button">Cấu Hình &amp; Vật Lý</button>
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

        <div class="studio-subcard" style="margin-top: 8px; border-color: rgba(52, 211, 153, 0.35);">
          <div class="studio-subcard-title" style="color: #6ee7b7;">Di Chuyển &amp; Kỹ Năng Riêng Cho MicroDuck MuJoCo RL</div>
          <div style="margin-bottom: 6px;">
            <button class="action-btn" type="button" data-rl-toggle-rollers="1" style="width: 100%; background: rgba(245, 158, 11, 0.14); border-color: rgba(251, 191, 36, 0.4); color: #fde68a;">Bánh Xe Patin: TẮT (Chân Phẳng)</button>
          </div>
          <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;">
            <button class="action-btn" type="button" data-rl-skill="velocity">Đi Bộ / Lướt</button>
            <button class="action-btn" type="button" data-rl-skill="running" style="background: rgba(59, 130, 246, 0.2); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Chạy Nhanh</button>
            <button class="action-btn" type="button" data-rl-skill="stand">Đứng Yên</button>
            <button class="action-btn" type="button" data-rl-skill="sitstand">Ngồi / Đứng</button>
            <button class="action-btn" type="button" data-rl-skill="backwards_scoot">Ngồi Lết Lùi</button>
            <button class="action-btn" type="button" data-rl-skill="spin">Xoay Vòng</button>
            <button class="action-btn" type="button" data-rl-skill="roulade" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Lăn Trước</button>
            <button class="action-btn" type="button" data-rl-skill="sideroll" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Lộn Ngang</button>
            <button class="action-btn" type="button" data-rl-skill="headstand" style="background: rgba(236, 72, 153, 0.22); border-color: rgba(244, 114, 182, 0.48); color: #fbcfe8; font-weight: 600;">Trồng Cây Chuối</button>
            <button class="action-btn" type="button" data-rl-skill="moonwalk" style="background: rgba(99, 102, 241, 0.2); border-color: rgba(129, 140, 248, 0.45); color: #c7d2fe;">Moonwalk</button>
            <button class="action-btn" type="button" data-rl-skill="strut" style="background: rgba(245, 158, 11, 0.2); border-color: rgba(251, 191, 36, 0.45); color: #fde68a;">Khệnh Khạng</button>
            <button class="action-btn" type="button" data-rl-skill="pecking_around" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Mổ Mồi</button>
            <button class="action-btn" type="button" data-rl-skill="deep_crouch">Nấp Thấp</button>
            <button class="action-btn" type="button" data-rl-skill="backflip_circle" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.48); color: #e9d5ff;">Lộn Ngược</button>
            <button class="action-btn" type="button" data-rl-skill="high_jump" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Nhảy Cao</button>
            <button class="action-btn" type="button" data-rl-skill="long_jump" style="background: rgba(59, 130, 246, 0.2); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Nhảy Xa</button>
            <button class="action-btn" type="button" data-rl-skill="beak_throw" style="background: rgba(249, 115, 22, 0.2); border-color: rgba(251, 146, 60, 0.48); color: #fed7aa;">Hất Bóng</button>
            <button class="action-btn" type="button" data-rl-skill="ball_kick" style="background: rgba(249, 115, 22, 0.2); border-color: rgba(251, 146, 60, 0.45); color: #fed7aa;">Đá Bóng 3D</button>
            <button class="action-btn" type="button" data-rl-skill="ball_duel" style="background: rgba(239, 68, 68, 0.2); border-color: rgba(248, 113, 113, 0.5); color: #fecaca; font-weight: 600;">Đá Bóng 1v1</button>
            <button class="action-btn" type="button" data-rl-skill="ground_pick" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Gắp Đồ Sàn</button>
            <button class="action-btn" type="button" data-rl-skill="step_up" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Leo Bậc 25mm</button>
            <button class="action-btn" type="button" data-rl-skill="roller_crouch" style="background: rgba(245, 158, 11, 0.16); border-color: rgba(251, 191, 36, 0.42); color: #fde68a;">Cúi Trượt Patin</button>
            <button class="action-btn" type="button" data-rl-skill="standup">Tự Đứng Dậy</button>
            <button class="action-btn" type="button" data-rl-skill="reset">Reset</button>
          </div>
        </div>

        <div id="studio-orion-skills-card" class="studio-subcard" style="margin-top: 8px; border-color: rgba(56, 189, 248, 0.38);">
          <div class="studio-subcard-title" style="color: #7dd3fc;">Dáng Đi &amp; Hoạt Ảnh 3-DOF IK Cho Orion Robot Dog (MuJoCo)</div>
          <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;">
            <button class="action-btn" type="button" data-orion-skill="trot" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Đi Bộ (Trot)</button>
            <button class="action-btn" type="button" data-orion-skill="run" style="background: rgba(59, 130, 246, 0.2); border-color: rgba(96, 165, 250, 0.45); color: #bfdbfe;">Chạy Nhanh</button>
            <button class="action-btn" type="button" data-orion-skill="stand">Đứng Yên</button>
            <button class="action-btn" type="button" data-orion-skill="sit">Ngồi Xuống</button>
            <button class="action-btn" type="button" data-orion-skill="sleep">Nằm Nghỉ</button>
            <button class="action-btn" type="button" data-orion-skill="wave" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Vẫy Tay Chào</button>
            <button class="action-btn" type="button" data-orion-skill="bow" style="background: rgba(245, 158, 11, 0.18); border-color: rgba(251, 191, 36, 0.45); color: #fde68a;">Cúi Chào (Bow)</button>
            <button class="action-btn" type="button" data-orion-skill="dance" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Nhảy Theo Nhịp</button>
            <button class="action-btn" type="button" data-orion-skill="spin">Xoay Vòng</button>
            <button class="action-btn" type="button" data-orion-skill="hop" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Bật Nhảy (Hop)</button>
            <button class="action-btn" type="button" data-orion-skill="recover">Ngã &amp; Đứng Dậy</button>
            <button class="action-btn" type="button" data-orion-skill="reset">Reset Tư Thế</button>
          </div>
        </div>

        <div id="studio-jumper-skills-card" class="studio-subcard" style="margin-top: 8px; border-color: rgba(248, 113, 113, 0.38);">
          <div class="studio-subcard-title" style="color: #fca5a5;">Kỹ Năng ONNX 22-DoF Cho Jumper Crab (MuJoCo + WebFsm)</div>
          <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;">
            <button class="action-btn" type="button" data-jumper-skill="locomotion" style="background: rgba(14, 165, 233, 0.2); border-color: rgba(56, 189, 248, 0.45); color: #bae6fd;">Đi Bộ 6 Chân</button>
            <button class="action-btn" type="button" data-jumper-skill="jump" style="background: rgba(245, 158, 11, 0.22); border-color: rgba(251, 191, 36, 0.48); color: #fde68a;">Bật Nhảy Cao</button>
            <button class="action-btn" type="button" data-jumper-skill="claw_left" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Giơ Càng Trái</button>
            <button class="action-btn" type="button" data-jumper-skill="claw_right" style="background: rgba(168, 85, 247, 0.2); border-color: rgba(192, 132, 252, 0.45); color: #e9d5ff;">Giơ Càng Phải</button>
            <button class="action-btn" type="button" data-jumper-skill="dance_crab" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Nhảy Cua</button>
            <button class="action-btn" type="button" data-jumper-skill="dance_brazilian" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Nhảy Brazil</button>
            <button class="action-btn" type="button" data-jumper-skill="dance_dream_wings" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Nhảy Cánh Mơ</button>
            <button class="action-btn" type="button" data-jumper-skill="dance_maze" style="background: rgba(236, 72, 153, 0.2); border-color: rgba(244, 114, 182, 0.45); color: #fbcfe8;">Nhảy Mê Cung</button>
            <button class="action-btn" type="button" data-jumper-skill="gesture_hello" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Vẫy Chào</button>
            <button class="action-btn" type="button" data-jumper-skill="gesture_bow" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Cúi Chào</button>
            <button class="action-btn" type="button" data-jumper-skill="gesture_paw" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Bắt Tay</button>
            <button class="action-btn" type="button" data-jumper-skill="gesture_salute" style="background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.45); color: #a7f3d0;">Chào Kiểu Lính</button>
            <button class="action-btn" type="button" data-jumper-skill="reset">Reset Tư Thế</button>
          </div>
        </div>

        <div class="studio-subcard">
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
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <div class="studio-subcard-title" style="margin-bottom: 0;">Trang Phục Siêu Anh Hùng &amp; Phụ Kiện 3D</div>
            <button id="btn-open-accessories-from-studio" class="btn-mini-action" type="button" title="Mở bảng riêng Tủ Phụ Kiện 3D &amp; Bánh Xe Patin">Mở Bảng Phụ Kiện Riêng</button>
          </div>
          <div class="preset-list" style="margin-bottom: 8px;">
            <button id="btn-costume-captain" class="preset-btn" type="button" data-costume-id="captain_america">
              <span>Captain America (Mặt Nạ A &amp; Khiên Vibranium)</span>
              <span class="preset-tag" style="background: rgba(29, 78, 216, 0.25); color: #93c5fd; border-color: rgba(59, 130, 246, 0.45);">Avenger</span>
            </button>
            <button id="btn-costume-thor" class="preset-btn" type="button" data-costume-id="thor">
              <span>Thần Sấm Thor (Mũ Cánh, Áo Choàng &amp; Búa Mjolnir)</span>
              <span class="preset-tag" style="background: rgba(220, 38, 38, 0.22); color: #fca5a5; border-color: rgba(248, 113, 113, 0.45);">Asgard</span>
            </button>
            <button id="btn-costume-spiderman" class="preset-btn" type="button" data-costume-id="spiderman">
              <span>Spider-Man (Mặt Nạ Nhện &amp; Bắn Tơ)</span>
              <span class="preset-tag" style="background: rgba(239, 68, 68, 0.22); color: #fecaca; border-color: rgba(248, 113, 113, 0.45);">Web-Slinger</span>
            </button>
            <button id="btn-costume-ironman" class="preset-btn" type="button" data-costume-id="ironman">
              <span>Iron Man Mark 85 (Mặt Nạ Vàng Đỏ &amp; Arc)</span>
              <span class="preset-tag" style="background: rgba(250, 204, 21, 0.22); color: #fef08a; border-color: rgba(250, 204, 21, 0.45);">Stark Tech</span>
            </button>
            <button id="btn-costume-santa" class="preset-btn" type="button" data-costume-id="santa_claus">
              <span>Ông Già Noel (Mũ, Râu, Tất Đỏ, Túi Quà &amp; Vịt Xanh)</span>
              <span class="preset-tag" style="background: rgba(220, 38, 38, 0.24); color: #bbf7d0; border-color: rgba(34, 197, 94, 0.52);">Noel</span>
            </button>
            <button id="btn-costume-none" class="preset-btn" type="button" data-costume-id="none">
              <span>Vịt Nguyên Bản (Tháo Tất Cả Phụ Kiện)</span>
              <span class="preset-tag">Mặc định</span>
            </button>
          </div>
          <div id="studio-accessory-slots-bar" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 8px; padding: 6px; border-radius: 9px; background: rgba(15, 23, 42, 0.45); border: 1px solid rgba(148, 163, 184, 0.2); font-size: 10.5px;">
            <button id="btn-slot-clear-head" type="button" class="action-btn" style="padding: 4px 6px; text-align: left; font-size: 10.5px;" title="Bấm để tháo phụ kiện Đầu">Đầu: <strong id="slot-val-head">Trống</strong></button>
            <button id="btn-slot-clear-back" type="button" class="action-btn" style="padding: 4px 6px; text-align: left; font-size: 10.5px;" title="Bấm để tháo phụ kiện Lưng">Lưng: <strong id="slot-val-back">Trống</strong></button>
            <button id="btn-slot-toggle-feet" type="button" class="action-btn" data-rl-toggle-rollers="slot" style="padding: 4px 6px; text-align: left; font-size: 10.5px;" title="Bấm để bật / tắt Bánh Xe Patin ở chân">Chân: <strong id="slot-val-feet">Phẳng</strong></button>
          </div>
          <div style="font-size: 10.5px; color: #94a3b8; font-weight: 600; margin-bottom: 4px;">Phụ Kiện Đầu (Mũ · Kính · Chong Chóng — bấm lại để tháo)</div>
          <div id="studio-accessories-head-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px;"></div>
          <div style="font-size: 10.5px; color: #94a3b8; font-weight: 600; margin-bottom: 4px;">Phụ Kiện Lưng (Phối song song với Đầu &amp; Patin)</div>
          <div id="studio-accessories-back-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;"></div>
        </div>
      </div>
    </div>

    <!-- TAB 2: CẤU HÌNH NHÂN VẬT, VẬT LÝ & HÀNH VI 3D -->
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

        <div class="slider-row">
          <div class="slider-label">
            <span>Trọng lực (Gravity)</span>
            <span id="val-gravity" class="slider-val">0.68</span>
          </div>
          <input id="slider-gravity" type="range" min="0.2" max="1.5" step="0.05" value="0.68" />
        </div>

        <div class="slider-row" style="margin-bottom: 0;">
          <div class="slider-label">
            <span>Độ nảy khi rơi/ném (Bounce)</span>
            <span id="val-bounce" class="slider-val">0.42</span>
          </div>
          <input id="slider-bounce" type="range" min="0.0" max="0.75" step="0.05" value="0.42" />
        </div>

        <div class="studio-subcard" style="margin-top: 8px;">
          <div class="studio-subcard-title">Quản Lý Hoạt Ảnh &amp; Sự Kiện Nhân Vật</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
            <button id="btn-cfg-open-anim-manager" class="studio-btn-primary" type="button" style="font-size: 11px;">Quản Lý Hoạt Ảnh &amp; Sự Kiện</button>
            <button id="btn-cfg-reset-anim-bindings" class="action-btn" type="button" style="font-size: 11px;">Khôi Phục Quy Tắc Hoạt Ảnh</button>
          </div>
        </div>

        <div class="studio-subcard">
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
