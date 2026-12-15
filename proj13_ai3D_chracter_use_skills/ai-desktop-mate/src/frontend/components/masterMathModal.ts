/**
 * Master Math Studio Modal HTML Template (Grades 1 - 12 + International Olympiad).
 * Kid-friendly Light-first design, separated text sub-tabs, and spacious Three.js 3D Sandbox.
 * Strictly zero emojis.
 */

export const masterMathModalHtml = `
  <div id="master-math-modal" class="glass-panel mm-modal mm-theme-light hidden" role="dialog" aria-label="Master Math 3D Studio 12 Nam">
    <div class="mm-modal-header" id="mm-modal-drag-handle">
      <div class="mm-title-wrap">
        <span class="mm-title-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 4H6l6 8-6 8h12"></path>
          </svg>
        </span>
        <div class="mm-title-group">
          <span class="mm-modal-title">Master Math 3D</span>
          <span id="mm-modal-subtitle" class="mm-modal-subtitle">Toán Học 12 Năm &amp; HSG Quốc Tế</span>
        </div>
        <span id="mm-level-badge" class="mm-status-badge">THCS &bull; LỚP 8</span>
      </div>

      <div class="mm-header-actions">
        <div class="mm-quick-search-wrap" id="mm-quick-search-wrap">
          <svg class="mm-qs-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input id="mm-quick-search-input" class="mm-quick-search-input" type="text" placeholder="Tìm nhanh công thức (diện tích, chu vi, lượng giác...)" autocomplete="off" />
          <div id="mm-quick-search-dropdown" class="mm-qs-dropdown" style="display: none;"></div>
        </div>
        <button id="btn-mm-graph-3d" class="mm-btn-graph" type="button" title="Mở Bản Đồ Tri Thức Graph 3D tìm nhanh 1.256 công thức theo cụm">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="5" r="2.5"></circle>
            <circle cx="5" cy="18" r="2.5"></circle>
            <circle cx="19" cy="18" r="2.5"></circle>
            <line x1="10.7" y1="7.2" x2="6.3" y2="15.8"></line>
            <line x1="13.3" y1="7.2" x2="17.7" y2="15.8"></line>
            <line x1="7.5" y1="18" x2="16.5" y2="18"></line>
          </svg>
          <span>Graph 3D</span>
        </button>
        <button id="btn-mm-print-pdf" class="mm-btn-outline" type="button" title="Xuất bảng công thức &amp; chứng minh chuẩn in A4 / Lưu PDF">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 6 2 18 2 18 9"></polyline>
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
            <rect x="6" y="14" width="12" height="8"></rect>
          </svg>
          <span>In / PDF</span>
        </button>
        <button id="btn-mm-expand" class="mm-btn-outline" type="button" title="Phóng to hoặc thu nhỏ cửa sổ tự học và giảng dạy">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          <span id="mm-expand-label">Phóng To</span>
        </button>
        <button id="btn-mm-theme" class="mm-btn-outline" type="button" title="Chuyển chế độ Sáng (trẻ em dễ nhìn) hoặc Tối">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2"></path><path d="M12 20v2"></path>
            <path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path>
            <path d="M2 12h2"></path><path d="M20 12h2"></path>
            <path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>
          </svg>
          <span id="mm-theme-label">Nền Tối</span>
        </button>
        <button id="btn-mm-duck-explain" class="mm-btn-accent" type="button" title="Nhờ Vịt AI 3D đọc và giải thích nhanh công thức đang mở">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          </svg>
          <span>Vịt AI Giảng</span>
        </button>
        <button id="btn-mm-close" class="mm-icon-btn" type="button" title="Đóng Master Math (Esc)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 6 6 18"></path>
            <path d="m6 6 12 12"></path>
          </svg>
        </button>
      </div>
    </div>

    <!-- THANH CHỌN CẤP HỌC, LỚP, PHÂN MÔN VÀ ĐỘ KHÓ (GỌN 2 HÀNG HIỆN ĐẠI) -->
    <div class="mm-nav-bar">
      <div id="mm-tier-grade-row" class="mm-tier-grade-row">
        <div class="mm-nav-left-group">
          <div class="mm-tier-tabs" role="tablist" aria-label="Chọn cấp học">
            <button class="mm-tier-btn" type="button" data-mm-tier="primary">Tiểu Học</button>
            <button class="mm-tier-btn active" type="button" data-mm-tier="middle">THCS</button>
            <button class="mm-tier-btn" type="button" data-mm-tier="high">THPT</button>
          </div>
          <div id="mm-grade-strip" class="mm-grade-strip" role="tablist" aria-label="Chọn lớp"></div>
        </div>

        <div class="mm-nav-right-group">
          <div class="mm-branch-tabs" role="tablist" aria-label="Phân môn Đại số hoặc Hình học">
            <button class="mm-branch-btn active" type="button" data-mm-branch="all">Tất Cả</button>
            <button class="mm-branch-btn" type="button" data-mm-branch="algebra">Đại Số</button>
            <button class="mm-branch-btn" type="button" data-mm-branch="geometry">Hình Học</button>
          </div>

          <div class="mm-diff-tabs" role="tablist" aria-label="Cấp độ kiến thức">
            <button class="mm-diff-btn active" type="button" data-mm-diff="all">Mọi Mức</button>
            <button class="mm-diff-btn" type="button" data-mm-diff="basic">Cơ Bản</button>
            <button class="mm-diff-btn" type="button" data-mm-diff="advanced">Nâng Cao</button>
            <button class="mm-diff-btn mm-diff-imo" type="button" data-mm-diff="olympiad">IMO</button>
          </div>
        </div>
      </div>

      <div class="mm-topic-bar">
        <span class="mm-topic-label">CHỦ ĐỀ XUYÊN 12 LỚP</span>
        <div id="mm-topic-strip" class="mm-topic-strip" role="tablist" aria-label="Lọc theo hình và chuyên đề xuyên suốt 12 lớp"></div>
      </div>

      <div id="mm-topic-banner" class="mm-topic-banner" style="display: none;">
        <span id="mm-topic-banner-text" class="mm-topic-banner-text">--</span>
        <button id="btn-mm-topic-clear" class="mm-topic-clear-btn" type="button">Quay lại lọc theo Lớp</button>
      </div>
    </div>

    <!-- BỐ CỤC 2 CỘT THOÁNG RÕ: TRÁI (3 TAB TÁCH BIỆT) | PHẢI (SANDBOX 3D THREE.JS) -->
    <div class="mm-studio-body">
      <div class="mm-left-col">
        <!-- BỘ CHỌN BÀI GỌN GÀNG -->
        <div class="mm-lesson-picker-row">
          <button id="btn-mm-prev-lesson" class="mm-nav-arrow" type="button" title="Bài trước">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <select id="mm-lesson-select" class="mm-lesson-select" aria-label="Chọn bài toán"></select>
          <button id="btn-mm-next-lesson" class="mm-nav-arrow" type="button" title="Bài tiếp theo">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
          <span id="mm-lesson-counter" class="mm-lesson-counter">1 / 6</span>
        </div>

        <!-- 5 TAB TÁCH BIỆT CHO BỚT CHỮ -->
        <div class="mm-subtabs-bar" role="tablist" aria-label="Nội dung bài học">
          <button class="mm-subtab-btn active" type="button" data-mm-subtab="formula">Công Thức</button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="proof">Chứng Minh</button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="examples">Ví Dụ (1-2)</button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="roadmap">Lộ Trình IMO</button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="catalog">Mục Lục</button>
        </div>

        <!-- TAB 1: CHỈ CÔNG THỨC & KÝ HIỆU NGẮN -->
        <div id="mm-pane-formula" class="mm-subpane">
          <div class="mm-lesson-head">
            <div class="mm-tag-row">
              <span id="mm-lesson-branch-tag" class="mm-branch-tag">ĐẠI SỐ</span>
              <span id="mm-lesson-diff-tag" class="mm-diff-tag basic">Cơ Bản</span>
              <button id="btn-mm-mark-done" class="mm-mark-done-btn" type="button" title="Đánh dấu đã hiểu bài này vào tiến độ Lộ trình IMO">Đánh dấu đã hiểu</button>
            </div>
            <h3 id="mm-lesson-title" class="mm-lesson-title">--</h3>
          </div>

          <div class="mm-card mm-formula-card">
            <div id="mm-formula-main" class="mm-formula-box">--</div>
            <div id="mm-formula-sub" class="mm-formula-sub" style="display: none;"></div>
          </div>

          <div class="mm-card">
            <div class="mm-sec-title">Ý NGHĨA KÝ HIỆU</div>
            <ul id="mm-symbol-list" class="mm-symbol-list"></ul>
          </div>

          <div id="mm-formula-sheet-card" class="mm-card mm-sheet-card" style="display: none;">
            <div class="mm-sheet-head">
              <div class="mm-sec-title">BẢNG CÔNG THỨC MỞ RỘNG &amp; BIẾN THỂ</div>
              <span id="mm-formula-sheet-count" class="mm-sheet-count">0 công thức</span>
            </div>
            <div id="mm-formula-sheet-list" class="mm-sheet-list"></div>
          </div>
        </div>

        <!-- TAB 2: CHỨNG MINH TỪNG BƯỚC + TRỰC QUAN 3D -->
        <div id="mm-pane-proof" class="mm-subpane" style="display: none;">
          <div class="mm-card mm-proof-head-card">
            <div class="mm-proof-head-top">
              <div>
                <div class="mm-sec-title">PHƯƠNG PHÁP CHỨNG MINH</div>
                <div id="mm-proof-method" class="mm-proof-method-title">--</div>
              </div>
              <button id="btn-mm-proof-play" class="mm-proof-play-btn" type="button" title="Tự động chạy các bước chứng minh trên 3D">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                <span id="mm-proof-play-label">Chạy Chứng Minh 3D</span>
              </button>
            </div>
            <div class="mm-proof-stepper">
              <button id="btn-mm-proof-prev" class="mm-proof-nav-btn" type="button" title="Bước trước">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
                <span>Trước</span>
              </button>
              <span id="mm-proof-counter" class="mm-proof-counter">Bước 1 / 1</span>
              <button id="btn-mm-proof-next" class="mm-proof-nav-btn" type="button" title="Bước tiếp theo">
                <span>Tiếp</span>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            </div>
          </div>

          <div id="mm-proof-steps-list" class="mm-proof-steps-list"></div>

          <div class="mm-card mm-proof-qed-card">
            <div class="mm-sec-title">KẾT LUẬN (ĐPCM)</div>
            <div id="mm-proof-qed" class="mm-proof-qed-box">--</div>
          </div>
        </div>

        <!-- TAB 3: VÍ DỤ MINH HỌA + KHO ĐỀ & CHẤM ĐIỂM TỰ ĐỘNG (36 BÀI + SRS + IMO RUBRIC) -->
        <div id="mm-pane-examples" class="mm-subpane" style="display: none;">
          <div class="mm-ex-mode-bar" role="tablist" aria-label="Chế độ ví dụ và luyện đề">
            <button class="mm-ex-mode-btn active" type="button" data-mm-ex-mode="local">Ví Dụ Bài Này</button>
            <button class="mm-ex-mode-btn" type="button" data-mm-ex-mode="bank">Kho Đề &amp; Chấm Điểm (36)</button>
          </div>
          <div id="mm-ex-local-view" class="mm-ex-view">
            <div id="mm-examples-list" class="mm-examples-list"></div>
            <div id="mm-practice-card" class="mm-card mm-practice-card"></div>
          </div>
          <div id="mm-ex-bank-view" class="mm-ex-view" style="display: none;">
            <div id="mm-bank-timer-card" class="mm-card mm-bank-timer-card"></div>
            <div id="mm-bank-stats-card" class="mm-card mm-bank-stats-card"></div>
            <div id="mm-bank-filters" class="mm-bank-filters"></div>
            <div id="mm-bank-workspace" class="mm-card mm-bank-workspace"></div>
          </div>
        </div>

        <!-- TAB 3: TÌM KIẾM NHANH 66 BÀI & LỘ TRÌNH 12 NĂM -->
        <div id="mm-pane-catalog" class="mm-subpane" style="display: none;">
          <div class="mm-search-wrap">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input id="mm-search-input" class="mm-search-input" type="text" placeholder="Tìm nhanh trong 155 chuyên đề &amp; 900+ công thức (Nghịch đảo, LTE, Pell, Ramsey, Oxyz...)" />
          </div>
          <div id="mm-catalog-roadmap" class="mm-catalog-roadmap"></div>
          <div id="mm-catalog-list" class="mm-catalog-list"></div>
        </div>

        <!-- TAB 5: LỘ TRÌNH TỰ HỌC ĐÀO TẠO OLYMPIC QUỐC TẾ (IMO) -->
        <div id="mm-pane-roadmap" class="mm-subpane" style="display: none;">
          <div id="mm-roadmap-summary" class="mm-card mm-rm-summary"></div>
          <div id="mm-roadmap-cycle" class="mm-card mm-rm-cycle-card"></div>
          <div id="mm-roadmap-stages" class="mm-rm-stages-list"></div>
        </div>
      </div>

      <!-- CỘT PHẢI: SANDBOX 3D THREE.JS TƯƠNG TÁC -->
      <div class="mm-right-col">
        <div class="mm-sandbox-topbar">
          <div class="mm-cam-group" role="group" aria-label="Góc nhìn 2D và 3D">
            <span id="mm-dim-badge" class="mm-dim-badge mode-3d">3D KHÔNG GIAN</span>
            <button class="mm-cam-btn active" type="button" data-mm-cam="3d">Góc 3D</button>
            <button class="mm-cam-btn" type="button" data-mm-cam="front">2D Chính Diện</button>
            <button class="mm-cam-btn" type="button" data-mm-cam="top">2D Từ Trên</button>
          </div>
          <div class="mm-sandbox-actions">
            <button id="btn-mm-animate" class="mm-btn-tiny" type="button" title="Tự động biến thiên tham số">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
              <span id="mm-animate-label">Mô Phỏng Động</span>
            </button>
            <button id="btn-mm-autorotate" class="mm-btn-tiny" type="button" title="Tự xoay mô hình 3D liên tục">Tự Xoay</button>
            <button id="btn-mm-reset" class="mm-btn-tiny" type="button" title="Đặt lại tham số mặc định">Reset</button>
          </div>
        </div>

        <div id="mm-active-sim-banner" class="mm-active-sim-banner" style="display: none;">
          <span id="mm-active-sim-label" class="mm-active-sim-label">--</span>
          <button id="btn-mm-sim-reset-lesson" class="mm-topic-clear-btn" type="button">Về mô hình chính</button>
        </div>

        <div class="mm-canvas-wrap">
          <canvas id="mm-sandbox-canvas"></canvas>
          <div id="mm-sandbox-hint" class="mm-canvas-hint">--</div>
        </div>

        <div class="mm-live-readout">
          <div id="mm-live-headline" class="mm-live-headline">--</div>
          <div id="mm-live-detail" class="mm-live-detail">--</div>
        </div>

        <div id="mm-params-list" class="mm-params-list"></div>
      </div>
    </div>

    <!-- OVERLAY: BẢN ĐỒ TRI THỨC GRAPH 3D TÌM KIẾM CÔNG THỨC NHANH -->
    <div id="mm-graph-overlay" class="mm-graph-overlay" style="display: none;">
      <div class="mm-graph-topbar">
        <div class="mm-graph-search-box">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input id="mm-graph-search-input" class="mm-graph-search-input" type="text" placeholder="Gõ để chiếu sáng nút 3D: diện tích, chu vi, thể tích, hằng đẳng thức, lượng giác, tích phân..." autocomplete="off" />
        </div>
        <div class="mm-graph-top-actions">
          <span id="mm-graph-match-badge" class="mm-graph-match-badge">161 chuyên đề</span>
          <button id="btn-mm-graph-reset" class="mm-btn-outline" type="button">Reset Góc 3D</button>
          <button id="btn-mm-graph-close" class="mm-btn-accent" type="button">Đóng Graph 3D</button>
        </div>
      </div>

      <div id="mm-graph-cat-chips" class="mm-graph-cat-chips"></div>

      <div class="mm-graph-body">
        <div class="mm-graph-stage">
          <canvas id="mm-graph-canvas"></canvas>
          <div id="mm-graph-tooltip" class="mm-graph-tooltip" style="display: none;"></div>
          <div class="mm-graph-hint">Kéo xoay 3D &bull; Cuộn phóng to &bull; Bấm cụm lớn để lọc &bull; Bấm nút cầu nhỏ để mở bài học ngay</div>
        </div>
        <div class="mm-graph-sidebar">
          <div class="mm-graph-side-title">KẾT QUẢ KHỚP TRÊN GRAPH 3D</div>
          <div id="mm-graph-results" class="mm-graph-results"></div>
        </div>
      </div>
    </div>
  </div>
`;
