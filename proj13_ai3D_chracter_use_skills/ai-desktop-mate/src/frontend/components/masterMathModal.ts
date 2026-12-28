/**
 * Master Math Studio Modal HTML Template (Grades 1 - 12 + International Olympiad).
 * Scientific studio design inspired by GeoGebra 3D, Desmos & Wolfram Reference.
 * Crisp Light/Dark parity, uncluttered tabs, interactive proof stepper, and spacious 2D/3D Lab.
 * Strictly zero emojis.
 */

export const masterMathModalHtml = `
  <div id="master-math-modal" class="glass-panel mm-modal mm-theme-light hidden" role="dialog" aria-label="Master Math Studio">
    <!-- 1. STUDIO TOP COMMAND HEADER -->
    <div class="mm-modal-header" id="mm-modal-drag-handle">
      <div class="mm-title-wrap">
        <svg class="mm-drag-grip" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="9" cy="5" r="1.8"></circle><circle cx="15" cy="5" r="1.8"></circle>
          <circle cx="9" cy="12" r="1.8"></circle><circle cx="15" cy="12" r="1.8"></circle>
          <circle cx="9" cy="19" r="1.8"></circle><circle cx="15" cy="19" r="1.8"></circle>
        </svg>
        <span class="mm-title-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 4H6l6 8-6 8h12"></path>
          </svg>
        </span>
        <div class="mm-title-group">
          <div class="mm-title-line">
            <span class="mm-modal-title">Master Math Studio</span>
            <span id="mm-level-badge" class="mm-status-badge">THCS &bull; LỚP 8</span>
          </div>
          <span id="mm-modal-subtitle" class="mm-modal-subtitle">Toán Học 12 Năm &amp; HSG Quốc Tế</span>
        </div>
      </div>

      <div class="mm-header-actions">
        <div class="mm-quick-search-wrap" id="mm-quick-search-wrap">
          <svg class="mm-qs-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input id="mm-quick-search-input" class="mm-quick-search-input" type="text" placeholder="Tìm nhanh công thức, định lý..." autocomplete="off" />
          <kbd class="mm-qs-kbd" aria-hidden="true">Ctrl K</kbd>
          <div id="mm-quick-search-dropdown" class="mm-qs-dropdown" style="display: none;"></div>
        </div>
        <button id="btn-mm-graph-3d" class="mm-btn-graph" type="button" title="Mở Bản đồ Toán Học (Lộ trình 2D, 13 Nhánh Kiến Thức &amp; Graph 3D)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="5" r="2.5"></circle>
            <circle cx="5" cy="18" r="2.5"></circle>
            <circle cx="19" cy="18" r="2.5"></circle>
            <line x1="10.7" y1="7.2" x2="6.3" y2="15.8"></line>
            <line x1="13.3" y1="7.2" x2="17.7" y2="15.8"></line>
            <line x1="7.5" y1="18" x2="16.5" y2="18"></line>
          </svg>
          <span>Bản đồ</span>
        </button>
        <button id="mm-ask" type="button" title="Hỏi theo bài đang học" class="ml-primary"><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h6"/></svg>Gia sư</button>
        <button id="btn-mm-duck-explain" class="mm-btn-accent" type="button" title="Nhờ Vịt AI 3D đọc và giảng nhanh công thức đang mở">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          </svg>
          <span>Đọc bài</span>
        </button>
        <div class="mm-hdr-icon-group">
          <button id="btn-mm-print-pdf" class="mm-icon-btn mm-icon-btn-util" type="button" title="Xuất bảng công thức &amp; chứng minh chuẩn in A4 / Lưu PDF">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 6 2 18 2 18 9"></polyline>
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
              <rect x="6" y="14" width="12" height="8"></rect>
            </svg>
          </button>
          <button id="btn-mm-theme" class="mm-icon-btn mm-icon-btn-util" type="button" title="Chuyển chế độ giao diện Sáng / Tối">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="4"></circle>
              <path d="M12 2v2"></path><path d="M12 20v2"></path>
              <path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path>
              <path d="M2 12h2"></path><path d="M20 12h2"></path>
              <path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>
            </svg>
            <span id="mm-theme-label" class="sr-only">Nền Tối</span>
          </button>
          <button id="btn-mm-minimize" class="mm-icon-btn mm-icon-btn-util" type="button" title="Thu gọn cửa sổ thành thanh nổi">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            <span id="mm-minimize-label" class="sr-only">Thu Gọn</span>
          </button>
          <button id="btn-mm-expand" class="mm-icon-btn mm-icon-btn-util" type="button" title="Phóng to / Thu nhỏ không gian học tập (Double-click tiêu đề)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 3 21 3 21 9"></polyline>
              <polyline points="9 21 3 21 3 15"></polyline>
              <line x1="21" y1="3" x2="14" y2="10"></line>
              <line x1="3" y1="21" x2="10" y2="14"></line>
            </svg>
            <span id="mm-expand-label" class="sr-only">Phóng To</span>
          </button>
          <button id="btn-mm-close" class="mm-icon-btn" type="button" title="Đóng Master Math (Esc)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 6 6 18"></path>
              <path d="m6 6 12 12"></path>
            </svg>
          </button>
        </div>
      </div>
    </div>

    <!-- 2. CLEAN SINGLE-ROW NAVIGATION + COLLAPSIBLE FILTER DRAWER -->
    <div class="mm-nav-bar">
      <div id="mm-tier-grade-row" class="mm-tier-grade-row">
        <div class="mm-nav-left-group">
          <div class="mm-tier-tabs" role="tablist" aria-label="Chọn cấp học">
            <button class="mm-tier-btn" type="button" data-mm-tier="primary">Tiểu học</button>
            <button class="mm-tier-btn active" type="button" data-mm-tier="middle">THCS</button>
            <button class="mm-tier-btn" type="button" data-mm-tier="high">THPT</button>
          </div>
          <div id="mm-grade-strip" class="mm-grade-strip" role="tablist" aria-label="Chọn lớp"></div>
        </div>

        <button id="btn-mm-toggle-filters" class="mm-btn-outline mm-filter-toggle-btn" type="button" title="Mở bộ lọc Phân môn, Cấp độ IMO và các chủ đề xuyên suốt 12 lớp">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
          </svg>
          <span>Bộ lọc &amp; Chủ đề</span>
          <span id="mm-filters-active-badge" class="mm-filter-count-badge" style="display: none;">0</span>
          <svg id="mm-filters-chevron" class="mm-acc-chevron" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
      </div>

      <div id="mm-filters-drawer" class="mm-filters-drawer" style="display: none;">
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

        <div class="mm-topic-bar">
          <span class="mm-topic-label">CHỦ ĐỀ</span>
          <div id="mm-topic-strip" class="mm-topic-strip" role="tablist" aria-label="Lọc theo hình và chuyên đề xuyên suốt 12 lớp"></div>
        </div>
      </div>

      <div id="mm-topic-banner" class="mm-topic-banner" style="display: none;">
        <span id="mm-topic-banner-text" class="mm-topic-banner-text">--</span>
        <button id="btn-mm-topic-clear" class="mm-topic-clear-btn" type="button">Quay lại lọc theo Lớp</button>
      </div>
    </div>

    <!-- 3. TWO-COLUMN STUDIO WORKSPACE -->
    <div class="mm-studio-body">
      <div class="mm-left-col">
        <!-- LESSON PICKER BAR -->
        <div class="mm-lesson-picker-row">
          <button id="btn-mm-prev-lesson" class="mm-nav-arrow" type="button" title="Bài trước (Phím mũi tên trái)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <select id="mm-lesson-select" class="mm-lesson-select" aria-label="Chọn bài toán"></select>
          <button id="btn-mm-next-lesson" class="mm-nav-arrow" type="button" title="Bài tiếp theo (Phím mũi tên phải)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
          <span id="mm-lesson-counter" class="mm-lesson-counter">1 / 6</span>
        </div>

        <!-- 5 SPECIALIZED STUDIO TABS WITH CRISP SVG ICONS -->
        <div class="mm-subtabs-bar" role="tablist" aria-label="Nội dung bài học">
          <button class="mm-subtab-btn active" type="button" data-mm-subtab="formula">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 4H6l6 8-6 8h12"></path></svg>
            <span>Công thức</span>
          </button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="proof">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
            <span>Chứng minh</span>
          </button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="examples">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
            <span>Luyện tập</span>
          </button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="roadmap">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>
            <span>Lộ trình</span>
          </button>
          <button class="mm-subtab-btn" type="button" data-mm-subtab="catalog">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
            <span>Mục lục</span>
          </button>
          <button type="button" class="mm-subtab-btn" data-mm-subtab="lab"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M6 15q3-13 7-5t8-6"/></svg>Lab</button>
        </div>

        <div id="mm-pane-lab" class="mm-subpane" style="display:none"></div>
        <!-- TAB 1: FORMULA HERO, SYMBOLS & FILTERABLE EXTENDED COMPENDIUM -->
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
            <div class="mm-formula-card-top">
              <span class="mm-formula-card-lbl">CÔNG THỨC CHÍNH</span>
              <button id="btn-mm-copy-main-tex" class="mm-copy-tex-btn" type="button" title="Sao chép mã LaTeX của công thức chính">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                <span>Copy TeX</span>
              </button>
            </div>
            <button type="button" id="mm-recall-now" class="mm-btn-tiny">Ôn công thức</button>
            <button id="mm-current-practice" class="mm-btn-tiny" type="button" hidden>Luyện bài này</button>
            <div id="mm-formula-main" class="mm-formula-box">--</div>
            <small id="mm-relation-source" hidden></small>
            <div id="mm-formula-sub" class="mm-formula-sub" style="display: none;"></div>
            <div id="mm-related" aria-label="Công thức liên quan"></div>
          </div>

          <div class="mm-card">
            <div class="mm-sec-title">Ký hiệu và điều kiện</div>
            <ul id="mm-symbol-list" class="mm-symbol-list"></ul>
          </div>

          <div id="mm-pitfalls-card" class="mm-card mm-pitfalls-card mm-acc-card" style="display: none;">
            <button id="btn-mm-toggle-pitfalls" class="mm-acc-trigger" type="button" aria-expanded="false">
              <div class="mm-pitfalls-head">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                  <line x1="12" y1="9" x2="12" y2="13"></line>
                  <line x1="12" y1="17" x2="12.01" y2="17"></line>
                </svg>
                <span class="mm-sec-title">Lỗi thường gặp</span>
                <span id="mm-pitfalls-count" class="mm-sheet-count">0 lưu ý</span>
              </div>
              <svg id="mm-pitfalls-chevron" class="mm-acc-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            <ul id="mm-pitfalls-list" class="mm-pitfalls-list" style="display: none;"></ul>
          </div>

          <div id="mm-formula-sheet-card" class="mm-card mm-sheet-card mm-acc-card" style="display: none;">
            <button id="btn-mm-toggle-sheet" class="mm-acc-trigger" type="button" aria-expanded="true">
              <div class="mm-sheet-head-left">
                <div class="mm-sec-title">Công thức mở rộng</div>
                <span id="mm-formula-sheet-count" class="mm-sheet-count">0 công thức</span>
              </div>
              <svg id="mm-sheet-chevron" class="mm-acc-chevron open" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            <div id="mm-formula-sheet-body" class="mm-acc-body" style="display: flex;">
              <div class="mm-lookup-tools">
                <input id="mm-query" type="search" aria-label="Tìm công thức mở rộng" placeholder="Tên, ký hiệu, ví dụ…">
                <select id="mm-scope" aria-label="Phạm vi tra công thức">
                  <option value="local">Bài này</option><option value="grade">Cùng lớp</option><option value="all">Lớp 1–12</option>
                </select>
              </div>
              <small id="mm-found" role="status"></small>
              <div id="mm-results"></div>
              <div id="mm-sheet-filter-bar" class="mm-sheet-filter-bar" role="group" aria-label="Lọc mức độ công thức mở rộng">
                <button class="mm-sheet-flt-btn active" type="button" data-mm-sheet-flt="all">Tất cả</button>
                <button class="mm-sheet-flt-btn" type="button" data-mm-sheet-flt="basic">Cơ bản</button>
                <button class="mm-sheet-flt-btn" type="button" data-mm-sheet-flt="advanced">Nâng cao</button>
                <button class="mm-sheet-flt-btn" type="button" data-mm-sheet-flt="olympiad">IMO</button>
              </div>
              <div id="mm-formula-sheet-list" class="mm-sheet-list"></div>
            </div>
          </div>
        </div>

        <!-- TAB 2: STEP-BY-STEP VISUAL PROOF ENGINE -->
        <div id="mm-pane-proof" class="mm-subpane" style="display: none;">
          <div class="mm-card mm-proof-head-card">
            <div class="mm-proof-head-top">
              <div>
                <div class="mm-sec-title">PHƯƠNG PHÁP CHỨNG MINH</div>
                <div id="mm-proof-method" class="mm-proof-method-title">--</div>
              </div>
              <button id="btn-mm-proof-play" class="mm-proof-play-btn" type="button" title="Tự động chạy các bước chứng minh đồng bộ trên khung hình">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                <span id="mm-proof-play-label">Chạy Chứng minh</span>
              </button>
            </div>
            <div class="mm-proof-progress-track">
              <div id="mm-proof-progress-fill" class="mm-proof-progress-fill" style="width: 50%;"></div>
            </div>
            <div class="mm-proof-stepper">
              <button id="btn-mm-proof-prev" class="mm-proof-nav-btn" type="button" title="Bước trước (Mũi tên trái)">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
                <span>Trước</span>
              </button>
              <span id="mm-proof-counter" class="mm-proof-counter">Bước 1 / 1</span>
              <button id="btn-mm-proof-next" class="mm-proof-nav-btn" type="button" title="Bước tiếp theo (Mũi tên phải)">
                <span>Tiếp</span>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            </div>
          </div>

          <div id="mm-proof-steps-list" class="mm-proof-steps-list"></div>

          <div class="mm-card mm-proof-qed-card">
            <div class="mm-sec-title">KẾT LUẬN (ĐIỀU PHẢI CHỨNG MINH)</div>
            <div id="mm-proof-qed" class="mm-proof-qed-box">--</div>
          </div>
        </div>

        <!-- TAB 3: WORKED EXAMPLES, STEP-BY-STEP SOLVER (4,197+ & INFINITE) & OLYMPIAD BANK -->
        <div id="mm-pane-examples" class="mm-subpane" style="display: none;">
          <div class="mm-ex-mode-bar" role="tablist" aria-label="Chế độ ví dụ và luyện đề">
            <button class="mm-ex-mode-btn active" type="button" data-mm-ex-mode="local">Ví Dụ Bài Này</button>
            <button class="mm-ex-mode-btn" type="button" data-mm-ex-mode="solver">Giải Từng Bước (<span id="mm-solver-tab-count">4,197+</span>)</button>
            <button class="mm-ex-mode-btn" type="button" data-mm-ex-mode="bank">Kho Đề IMO (<span id="mm-bank-tab-count">60</span>)</button>
          </div>
          <div id="mm-ex-local-view" class="mm-ex-view">
            <div id="mm-recall" class="mm-card ml-stack" hidden></div>
            <div id="mm-examples-list" class="mm-examples-list"></div>
            <div id="mm-practice-card" class="mm-card mm-practice-card"></div>
          </div>
          <div id="mm-ex-solver-view" class="mm-ex-view" style="display: none;"></div>
          <div id="mm-ex-bank-view" class="mm-ex-view" style="display: none;">
            <div id="mm-bank-timer-card" class="mm-card mm-bank-timer-card"></div>
            <div id="mm-bank-stats-card" class="mm-card mm-bank-stats-card"></div>
            <div id="mm-bank-filters" class="mm-bank-filters"></div>
            <div id="mm-bank-workspace" class="mm-card mm-bank-workspace"></div>
          </div>
        </div>

        <!-- TAB 4: IMO SELF-STUDY ROADMAP -->
        <div id="mm-pane-roadmap" class="mm-subpane" style="display: none;">
          <div id="mm-roadmap-summary" class="mm-card mm-rm-summary"></div>
          <div id="mm-roadmap-cycle" class="mm-card mm-rm-cycle-card"></div>
          <div id="mm-roadmap-stages" class="mm-rm-stages-list"></div>
        </div>

        <!-- TAB 5: FULL CURRICULUM CATALOG & SEARCH -->
        <div id="mm-pane-catalog" class="mm-subpane" style="display: none;">
          <div class="mm-search-wrap">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input id="mm-search-input" class="mm-search-input" type="text" placeholder="Tìm nhanh chuyên đề &amp; công thức (Căn thức, Thống kê, Mặt cầu, LTE, Pell, Oxyz...)" />
          </div>
          <div id="mm-catalog-roadmap" class="mm-catalog-roadmap"></div>
          <div id="mm-catalog-list" class="mm-catalog-list"></div>
        </div>
      </div>

      <!-- RIGHT PANE: INTERACTIVE 2D/3D SCIENTIFIC SANDBOX -->
      <div class="mm-right-col">
        <div class="mm-sandbox-topbar">
          <div class="mm-cam-group" role="group" aria-label="Góc nhìn 2D và 3D">
            <span id="mm-dim-badge" class="mm-dim-badge mode-3d">3D KHÔNG GIAN</span>
            <button class="mm-cam-btn active" type="button" data-mm-cam="3d">Phối cảnh</button>
            <button class="mm-cam-btn" type="button" data-mm-cam="front">Mặt trước</button>
            <button class="mm-cam-btn" type="button" data-mm-cam="top">Từ trên</button>
          </div>
          <div class="mm-sandbox-actions">
            <button id="btn-mm-animate" class="mm-btn-tiny" type="button" title="Tự động biến thiên tham số">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
              <span id="mm-animate-label">Phát</span>
            </button>
            <button id="btn-mm-autorotate" class="mm-btn-tiny" type="button" title="Tự xoay mô hình 3D liên tục">Tự xoay</button>
            <button id="btn-mm-reset" class="mm-btn-tiny" type="button" title="Đặt lại tham số mặc định">Đặt lại</button>
          </div>
        </div>

        <div id="mm-active-sim-banner" class="mm-active-sim-banner" style="display: none;">
          <span class="mm-active-sim-dot" aria-hidden="true"></span>
          <span id="mm-active-sim-label" class="mm-active-sim-label">--</span>
          <button id="btn-mm-sim-reset-lesson" class="mm-topic-clear-btn" type="button">Về mô hình chính</button>
        </div>

        <div class="mm-canvas-wrap">
          <div class="mm-view-tools">
            <button id="mm-model-focus" type="button" title="Phóng rộng mô hình" aria-pressed="false" aria-label="Phóng rộng mô hình">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M8 3H3v5m18 0V3h-5M3 16v5h5m8 0h5v-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/></svg>
            </button>
            <button id="mm-model-compare" type="button" title="So sánh các giá trị theo tham số" aria-pressed="false" hidden>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
              <span>So sánh 3D</span>
            </button>
          </div>
          <canvas id="mm-sandbox-canvas"></canvas>
          <canvas id="mm-point-overlay" aria-hidden="true"></canvas>
          <button id="btn-mm-point-labels" type="button" class="mm-btn-tiny" aria-pressed="true">Tên điểm</button>
          <div id="mm-system-legend" hidden><span></span><span></span></div>
        </div>

        <div id="mm-live-readout" class="mm-live-readout">
          <div class="mm-live-top">
            <span class="mm-live-dot" aria-hidden="true"></span>
            <span class="mm-live-tag">Kết quả trực tiếp</span><span id="mm-view-values"></span>
            <span id="mm-special-badge" class="mm-special-badge" style="display: none;"></span>
          </div>
          <div id="mm-live-headline" class="mm-live-headline">--</div>
          <div id="mm-variation" hidden></div>
          <div id="mm-live-detail" class="mm-live-detail">--</div>
          <details id="mm-hint-more"><summary>Cách đọc hình</summary><div id="mm-sandbox-hint"></div></details>
          <div id="mm-special-msg" class="mm-special-msg" style="display: none;"></div>
        </div>

        <div class="mm-params-deck">
          <div id="mm-params-list" class="mm-params-list"></div>
        </div>
      </div>
    </div>

    <!-- OVERLAY: INTERACTIVE LEARNING MAP 2D + 3D KNOWLEDGE GRAPH -->
    <div id="mm-graph-overlay" class="mm-graph-overlay" style="display: none;">
      <div class="mm-graph-topbar">
        <div class="mm-graph-view-switch" role="tablist" aria-label="Chế độ hiển thị sơ đồ học tập">
          <button class="mm-graph-view-btn active" type="button" data-mm-gview="map2d">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1"></rect><rect x="15" y="3" width="6" height="6" rx="1"></rect><rect x="15" y="15" width="6" height="6" rx="1"></rect><path d="M9 6h6"></path><path d="M6 9v9h9"></path></svg>
            <span>Sơ Đồ Lộ trình</span>
          </button>
          <button class="mm-graph-view-btn" type="button" data-mm-gview="tree2d">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path></svg>
            <span>13 Nhánh Kiến Thức</span>
          </button>
          <button class="mm-graph-view-btn" type="button" data-mm-gview="graph3d">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.3"></circle><circle cx="5" cy="18" r="2.3"></circle><circle cx="19" cy="18" r="2.3"></circle><line x1="10.8" y1="7" x2="6.2" y2="16"></line><line x1="13.2" y1="7" x2="17.8" y2="16"></line></svg>
            <span>Chòm Sao 3D</span>
          </button>
        </div>

        <div class="mm-graph-search-box">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input id="mm-graph-search-input" class="mm-graph-search-input" type="text" placeholder="Tìm nhanh chuyên đề hoặc công thức trên sơ đồ (Pythagoras, tích phân, AM-GM, Oxyz...)" autocomplete="off" />
        </div>

        <div class="mm-graph-top-actions">
          <button id="btn-mm-graph-next-rec" class="mm-btn-outline mm-graph-rec-btn" type="button" title="Tự động tìm và phóng tới bài học đề xuất tiếp theo chưa hoàn thành">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            <span>Bài Tiếp Theo</span>
          </button>
          <button id="btn-mm-graph-reset" class="mm-btn-outline" type="button" title="Đặt lại bộ lọc và căn vừa khung hình">Đặt Lại</button>
          <button id="btn-mm-graph-close" class="mm-btn-accent" type="button">Đóng Sơ Đồ</button>
        </div>
      </div>

      <div class="mm-graph-subbar">
        <div class="mm-graph-progress-strip">
          <span id="mm-graph-progress-text" class="mm-graph-progress-text">Tiến độ: 0/161 chuyên đề (0%)</span>
          <div class="mm-graph-progress-track">
            <div id="mm-graph-progress-fill" class="mm-graph-progress-fill" style="width: 0%;"></div>
          </div>
          <span id="mm-graph-match-badge" class="mm-graph-match-badge">-- bài khớp</span>
        </div>

        <div class="mm-graph-filter-groups">
          <div class="mm-graph-seg" role="group" aria-label="Lọc trạng thái học">
            <button class="mm-graph-seg-btn active" type="button" data-mm-gstatus="all">Tất cả</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gstatus="todo">Chưa học</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gstatus="done">Đã xong</button>
          </div>
          <div class="mm-graph-seg" role="group" aria-label="Lọc cấp học">
            <button class="mm-graph-seg-btn active" type="button" data-mm-gtier="all">Mọi cấp</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gtier="primary">Tiểu học</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gtier="middle">THCS</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gtier="high">THPT</button>
            <button class="mm-graph-seg-btn" type="button" data-mm-gtier="olympiad">Olympic/STEM</button>
          </div>
        </div>
      </div>

      <div id="mm-graph-cat-chips" class="mm-graph-cat-chips"></div>

      <div class="mm-graph-body">
        <div class="mm-graph-stage">
          <div id="mm-graph-2d-viewport" class="mm-lmap-viewport"></div>
          <div id="mm-graph-3d-viewport" class="mm-graph-3d-viewport" style="display: none;">
            <canvas id="mm-graph-canvas" aria-label="Bản đồ chòm sao kiến thức"></canvas>
            <div class="mm-orbit-tools">
              <button type="button" data-orbit="motion">Dừng chuyển động</button>
              <button type="button" data-orbit="names" aria-pressed="true">Nhãn</button>
              <button type="button" data-orbit="out" aria-label="Thu nhỏ">−</button>
              <button type="button" data-orbit="in" aria-label="Phóng to">+</button>
              <button type="button" data-orbit="center" title="Vừa khung" aria-label="Vừa khung"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/><circle cx="12" cy="12" r="3"/></svg></button>
            </div>
            <div id="mm-graph-tooltip" class="mm-graph-tooltip" style="display: none;"></div>
          </div>

          <div id="mm-graph-zoom-bar" class="mm-graph-zoom-bar">
            <button id="btn-mm-lmap-zoom-out" class="mm-graph-zoom-btn" type="button" title="Thu nhỏ">&minus;</button>
            <span id="mm-lmap-zoom-label" class="mm-graph-zoom-label">88%</span>
            <button id="btn-mm-lmap-zoom-in" class="mm-graph-zoom-btn" type="button" title="Phóng to">+</button>
            <button id="btn-mm-lmap-fit" class="mm-graph-zoom-btn mm-graph-fit-btn" type="button" title="Căn vừa khung nhìn">Vừa khung</button>
          </div>

          <div class="mm-graph-legend">
            <span class="mm-gl-item"><i class="mm-gl-dot is-prereq"></i>Cần nắm trước</span>
            <span class="mm-gl-item"><i class="mm-gl-dot is-selected"></i>Đang xem</span>
            <span class="mm-gl-item"><i class="mm-gl-dot is-unlock"></i>Mở khóa tiếp</span>
            <span class="mm-gl-item"><i class="mm-gl-dot is-done"></i>Đã xong</span>
            <span id="mm-graph-hint-text" class="mm-gl-hint">Kéo di chuyển &bull; Cuộn phóng to &bull; Bấm xem chuỗi &bull; Nháy đúp mở bài</span>
          </div>
        </div>

        <div class="mm-graph-sidebar">
          <div id="mm-graph-inspector" class="mm-graph-inspector"></div>
          <div class="mm-graph-side-head">
            <span class="mm-graph-side-title">DANH SÁCH CHUYÊN ĐỀ KHỚP</span>
            <span id="mm-graph-side-count" class="mm-graph-side-count">0</span>
          </div>
          <div id="mm-graph-results" class="mm-graph-results"></div>
        </div>
      </div>
    </div>
  </div>
`;
