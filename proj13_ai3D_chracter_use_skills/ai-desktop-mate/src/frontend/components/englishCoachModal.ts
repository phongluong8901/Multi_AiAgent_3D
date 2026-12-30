export const englishCoachModalHtml = `
  <div id="english-coach-modal" class="glass-panel" style="display: none;">
    <div class="panel-header" id="eng-modal-drag-handle">
      <div class="panel-title" style="flex-wrap: wrap;">
        <svg class="eng-drag-grip" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="9" cy="5" r="1.8"></circle><circle cx="15" cy="5" r="1.8"></circle>
          <circle cx="9" cy="12" r="1.8"></circle><circle cx="15" cy="12" r="1.8"></circle>
          <circle cx="9" cy="19" r="1.8"></circle><circle cx="15" cy="19" r="1.8"></circle>
        </svg>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
        </svg>
        <span>English Studio</span>
        <span id="eng-coach-source-badge" class="badge eng-source-badge">[MONGO + OFFLINE DECK]</span>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        <button id="btn-eng-audio-toggle" class="btn-mini-action eng-hdr-pill eng-btn-green" type="button" title="Bật/Tắt âm thanh Học Tiếng Anh (độc lập với giọng Vịt)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          </svg>
          <span id="eng-audio-toggle-label">Âm TA: Bật</span>
        </button>
        <button id="btn-eng-theme" class="icon-btn-tiny eng-hdr-icon-btn" type="button" title="Chuyển chế độ giao diện Sáng / Tối">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="5"></circle>
            <line x1="12" y1="1" x2="12" y2="3"></line>
            <line x1="12" y1="21" x2="12" y2="23"></line>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
            <line x1="1" y1="12" x2="3" y2="12"></line>
            <line x1="21" y1="12" x2="23" y2="12"></line>
          </svg>
          <span id="eng-theme-label" class="sr-only">Nền Sáng</span>
        </button>
        <button id="btn-eng-minimize" class="icon-btn-tiny eng-hdr-icon-btn" type="button" title="Thu gọn cửa sổ thành thanh nổi">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          <span id="eng-minimize-label" class="sr-only">Thu Gọn</span>
        </button>
        <button id="btn-eng-expand" class="icon-btn-tiny eng-hdr-icon-btn" type="button" title="Phóng to / Thu nhỏ (Double-click thanh tiêu đề)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          <span id="eng-expand-label" class="sr-only">Phóng To</span>
        </button>
        <button id="btn-close-english-coach" class="icon-btn-tiny eng-hdr-icon-btn" type="button" title="Đóng Học Tiếng Anh (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div class="eng-coach-kpi-strip eng-kpi-clean">
      <span id="eng-coach-mongo-badge" class="eng-kpi-stat">Kho Cloud: --</span>
      <span class="eng-kpi-sep" aria-hidden="true">&middot;</span>
      <span id="eng-coach-streak-badge" class="eng-kpi-stat">Chuỗi: 0 ngày</span>
      <span class="eng-kpi-sep" aria-hidden="true">&middot;</span>
      <button id="eng-coach-daily-badge" class="eng-kpi-stat eng-kpi-stat-btn" type="button" title="Nhấn để đổi mục tiêu học mỗi ngày (10 / 15 / 20 / 30 lượt)">Hôm nay: 0/10 từ</button>
      <span class="eng-kpi-sep" aria-hidden="true">&middot;</span>
      <span id="eng-coach-due-badge" class="eng-kpi-stat">Cần ôn SRS: 0</span>
    </div>
    <div class="eng-daily-progress-wrap" title="Tiến độ mục tiêu từ vựng hôm nay">
      <div id="eng-daily-progress-fill" class="eng-daily-progress-fill"></div>
    </div>

    <div id="eng-notice" role="alert"></div>
    <nav id="eng-main-nav" aria-label="Khu vực học tiếng Anh"></nav>
    <div id="eng-sub-nav" class="studio-tabs-bar eng-studio-tabs" style="grid-template-columns: repeat(9, minmax(0, 1fr)); margin-bottom: 10px;">
      <button id="tab-btn-eng-learn" class="studio-tab-btn active" data-eng-tab="learn" type="button" title="Flashcard 3D & Tra Từ">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>
        <span>Flashcard</span>
      </button>
      <button id="tab-btn-eng-alphabet" class="studio-tab-btn" data-eng-tab="alphabet" type="button" title="Bảng 26 Chữ Cái Tiếng Anh, Phát Âm Latinh, Mã NATO & Luyện Nghe">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line></svg>
        <span>Chữ Cái</span>
      </button>
      <button id="tab-btn-eng-dialogue" class="studio-tab-btn" data-eng-tab="dialogue" type="button" title="Luyện Giao Tiếp Song Ngữ Anh-Việt (Nghe, Nhại, Đóng Vai & Chấm Mic)">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
        <span>Giao Tiếp</span>
      </button>
      <button id="tab-btn-eng-stories" class="studio-tab-btn" data-eng-tab="stories" type="button" title="Đọc Truyện & Đoạn Văn Song Ngữ (Kho bài, AI và bài đọc cá nhân)">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>
        <span>Đọc Truyện</span>
      </button>
      <button id="tab-btn-eng-grammar" class="studio-tab-btn" data-eng-tab="grammar" type="button" title="Chuyên đề ngữ pháp, IPA & Bảng Tra Cứu">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
        <span>Ngữ Pháp</span>
      </button>
      <button id="tab-btn-eng-translate" class="studio-tab-btn" data-eng-tab="translate" type="button" title="Dịch Từ & Câu Song Ngữ AI">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"></path><path d="m4 14 6-6 2-3"></path><path d="M2 5h12"></path><path d="M7 2h1"></path><path d="m22 22-5-10-5 10"></path><path d="M14 18h6"></path></svg>
        <span>Dịch Từ</span>
      </button>
      <button id="tab-btn-eng-srs" class="studio-tab-btn" data-eng-tab="srs" type="button" title="Sổ Từ Lặp Lại Ngắt Quãng SRS">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
        <span>Sổ Từ</span>
        <span id="eng-srs-count-badge" class="badge" style="margin-left: 2px; font-size: 9px; padding: 1px 4px;">0</span>
      </button>
      <button id="tab-btn-eng-quiz" class="studio-tab-btn" data-eng-tab="quiz" type="button" title="Quiz 6 Chế Độ">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
        <span>Quiz</span>
      </button>
      <button type="button" class="studio-tab-btn" data-eng-tab="writing">Luyện viết</button>
      <button type="button" class="studio-tab-btn" data-eng-tab="insights">Phân tích</button>
      <button id="tab-btn-eng-speak" class="studio-tab-btn" data-eng-tab="speak" type="button" title="Luyện Nói Mic & Hội Thoại AI Tự Do">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line></svg>
        <span>Luyện Nói</span>
      </button>
    </div>

    <div id="eng-pane-lab" style="display:none"></div>
    <div id="eng-pane-today" class="es-page"></div>
    <div id="eng-pane-writing" class="es-page" style="display:none"></div>
    <div id="eng-pane-insights" class="es-page" style="display:none"></div>
    <!-- TAB: BẢNG CHỮ CÁI TIẾNG ANH & PHÁT ÂM LATINH -->
    <div id="eng-pane-alphabet" class="eng-coach-pane" style="display: none;"></div>

    <!-- TAB: LUYỆN GIAO TIẾP SONG NGỮ ANH - VIỆT -->
    <div id="eng-pane-dialogue" class="eng-coach-pane" style="display: none;"></div>

    <!-- TAB: ĐỌC TRUYỆN & ĐOẠN VĂN SONG NGỮ (STORIES) -->
    <div id="eng-pane-stories" class="eng-coach-pane" style="display: none;"></div>

    <!-- TAB 1: FLASHCARD 3D & TRA TỪ MONGODB -->
    <div id="eng-pane-learn" class="eng-coach-pane">
      <div class="eng-filter-bar">
        <input id="eng-search-input" class="dash-input" type="text" placeholder="Tra tức thì (Kho 100K từ + 47K thẻ + Online API)..." style="flex: 1; min-width: 160px;" autocomplete="off" />
        <button id="btn-eng-search-go" class="btn-mini-action" type="button">Tra Từ</button>
        <select id="eng-coach-topic-select" class="dash-select" title="Chủ đề từ vựng">
          <option value="random">Mọi chủ đề</option>
          <option value="ielts">IELTS Academic</option>
          <option value="technology">Technology &amp; AI</option>
          <option value="business">Business &amp; Work</option>
          <option value="academic">Academic &amp; Science</option>
          <option value="daily">Daily Life</option>
          <optgroup id="eng-fc-ai-topics-group" label="Chủ đề AI Tự Tạo"></optgroup>
        </select>
        <select id="eng-coach-pos-select" class="dash-select" title="Lọc theo Từ loại (Danh / Động / Tính / Trạng)">
          <option value="all">Mọi từ loại</option>
          <option value="noun">Danh từ (Noun)</option>
          <option value="verb">Động từ (Verb)</option>
          <option value="adj">Tính từ (Adj)</option>
          <option value="adv">Trạng từ (Adv)</option>
        </select>
        <select id="eng-coach-level-select" class="dash-select" title="Cấp độ CEFR">
          <option value="">Mọi cấp</option>
          <option value="A2">A2</option>
          <option value="B1">B1</option>
          <option value="B2">B2</option>
          <option value="C1">C1</option>
          <option value="C2">C2</option>
        </select>
        <button id="btn-eng-fc-toggle-ai" class="btn-mini-action eng-fc-ai-toggle-btn" type="button" title="Nhờ AI tạo ngay một bộ Flashcard mới theo chủ đề bất kỳ">+ AI Chủ Đề</button>
        <button id="btn-eng-random-card" class="btn-mini-action eng-btn-accent" type="button">Thẻ Mới</button>
      </div>

      <div id="eng-fc-ai-drawer" class="eng-fc-ai-drawer" style="display: none;">
        <div class="eng-fc-ai-drawer-row">
          <input id="eng-fc-ai-topic" class="dash-input eng-fc-ai-topic-inp" type="text" placeholder="Nhập chủ đề muốn tạo bộ từ vựng (vd: Phỏng vấn Backend, Y tế, Xuất nhập khẩu, Chứng khoán)..." autocomplete="off" />
          <select id="eng-fc-ai-count" class="dash-select eng-fc-ai-select" title="Số lượng từ vựng AI sẽ tạo">
            <option value="6">6 từ</option>
            <option value="10" selected>10 từ</option>
            <option value="15">15 từ</option>
            <option value="20">20 từ</option>
          </select>
          <select id="eng-fc-ai-level" class="dash-select eng-fc-ai-select" title="Trình độ CEFR mục tiêu">
            <option value="auto" selected>Cấp: Tự động</option>
            <option value="A2">Cấp A2</option>
            <option value="B1">Cấp B1</option>
            <option value="B2">Cấp B2</option>
            <option value="C1">Cấp C1</option>
          </select>
          <button id="btn-eng-fc-ai-create" class="btn-mini-action eng-btn-accent" type="button">Tạo Bộ Thẻ</button>
          <button id="btn-eng-fc-ai-delete" class="btn-mini-action eng-btn-rose" type="button" style="display: none;" title="Xóa chủ đề AI đang chọn">Xóa Chủ Đề</button>
        </div>
        <div id="eng-fc-ai-status" class="eng-fc-ai-status" style="display: none;"></div>
      </div>

      <div class="eng-fc-meta-strip">
        <span id="eng-fc-speed-badge" class="badge eng-fc-speed-pill">180 từ sẵn + Kho Online</span>
        <span id="eng-fc-prefetch-pill" class="badge eng-fc-prefetch-pill">Hàng đợi: 0 thẻ</span>
        <div class="eng-fc-meta-actions">
          <button id="btn-eng-fc-toggle-front-vi" class="btn-mini-action eng-meta-btn eng-btn-green" type="button" title="Hiện nghĩa nhanh ngay mặt trước để học nhanh, hoặc ẩn đi để tự nhớ (Phím H)">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
            <span id="eng-fc-front-vi-label">Nghĩa: Hiện</span>
          </button>
          <button id="btn-eng-fc-autoplay" class="btn-mini-action eng-meta-btn" type="button" title="Chế độ Tự Chạy rảnh tay: tự đọc phát âm và chuyển thẻ mới mỗi 6 giây (Phím A)">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="5 3 19 12 5 21 5 3"></polygon>
            </svg>
            <span id="eng-fc-autoplay-label">Tự Chạy</span>
          </button>
          <button id="btn-eng-fc-sync-imgs" class="btn-mini-action eng-meta-btn" type="button" title="Tải trước ảnh minh họa về ổ cứng cục bộ để mở Flashcard < 2ms (dùng được cả khi Offline)">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            <span id="eng-fc-sync-imgs-label">Kéo Kho Ảnh</span>
          </button>
          <button id="btn-eng-fc-toggle-img" class="btn-mini-action eng-meta-btn eng-btn-accent" type="button" title="Bật/Tắt ảnh minh họa trên Flashcard và Thông báo định kỳ">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <circle cx="8.5" cy="8.5" r="1.5"></circle>
              <polyline points="21 15 16 10 5 21"></polyline>
            </svg>
            <span>Ảnh: Bật</span>
          </button>
        </div>
      </div>

      <div id="eng-search-results" class="eng-search-results" style="display: none;"></div>

      <div id="eng-flashcard-stage" class="eng-flashcard-stage">
        <div id="eng-flashcard-inner" class="eng-flashcard-inner">
          <div class="eng-card-face eng-card-front">
            <div class="eng-card-top-row">
              <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                <span id="eng-fc-level" class="badge eng-lvl-badge">B2</span>
                <span id="eng-fc-topic" class="badge">ielts</span>
                <span id="eng-fc-pos" class="badge">noun</span>
                <span id="eng-fc-mastery-badge" class="badge eng-mastery-pill">Từ mới</span>
              </div>
              <div style="display: flex; align-items: center; gap: 6px;">
                <button id="btn-eng-fc-prev" class="icon-btn-tiny" type="button" title="Quay lại thẻ vừa xem (Phím Mũi tên trái / B)" disabled>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
                <button id="btn-eng-fc-star" class="icon-btn-tiny" type="button" title="Đánh dấu Yêu thích">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                  </svg>
                </button>
              </div>
            </div>
            <div class="eng-fc-front-body">
              <div id="eng-fc-media-wrap" class="eng-fc-media-wrap">
                <img id="eng-fc-img" class="eng-fc-img" alt="Ảnh minh họa từ vựng" />
                <div id="eng-fc-img-skeleton" class="eng-fc-img-skeleton">Đang tìm ảnh...</div>
                <span id="eng-fc-img-source" class="eng-fc-img-source">--</span>
                <div class="eng-fc-img-controls">
                  <button id="btn-eng-fc-img-next" class="eng-img-mini-btn" type="button" title="Đổi sang ảnh minh họa khác">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                    <span id="eng-fc-img-counter">1/1</span>
                  </button>
                  <button id="btn-eng-fc-img-upload" class="eng-img-mini-btn" type="button" title="Tải ảnh riêng từ máy tính (hoặc Ctrl+V dán ảnh)">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                  </button>
                  <button id="btn-eng-fc-img-clear" class="eng-img-mini-btn eng-img-mini-danger" type="button" style="display: none;" title="Xóa ảnh riêng, quay lại ảnh tự động">&times;</button>
                </div>
                <input id="eng-fc-img-file-inp" type="file" accept="image/*" style="display: none;" />
              </div>

              <div class="eng-fc-front-info">
                <div class="eng-fc-word-wrap">
                  <div id="eng-fc-word" class="eng-fc-word" title="Nhấn để nghe phát âm">resilient</div>
                  <div id="eng-fc-ipa" class="eng-fc-ipa" title="Nhấn để nghe phát âm">/rɪˈzɪl.i.ənt/</div>
                </div>
                <div id="eng-fc-quick-vi" class="eng-fc-quick-vi" title="Nghĩa nhanh tiếng Việt (Bấm phím H để ẩn/hiện khi muốn tự nhớ)">kiên cường, phục hồi nhanh</div>
                <div id="eng-fc-quick-ex" class="eng-fc-quick-ex"></div>
                <div class="eng-fc-audio-row">
                  <button id="btn-eng-fc-speak" class="btn-mini-action eng-btn-accent" type="button">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                    </svg>
                    <span>Đọc Chuẩn</span>
                  </button>
                  <button id="btn-eng-fc-slow" class="btn-mini-action" type="button">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <span>Đọc Chậm 0.7x</span>
                  </button>
                </div>
                <div id="eng-fc-wf-front" class="eng-fc-wf-front" style="display: none;"></div>
              </div>
            </div>
            <div class="eng-fc-hint">Nhấn vào thẻ hoặc phím Space để lật xem chi tiết (Định nghĩa EN, Gia đình từ, Đồng nghĩa, Dịch ví dụ &amp; AI Collocations)</div>
            <div class="eng-fc-autoplay-track"><div id="eng-fc-autoplay-bar" class="eng-fc-autoplay-bar"></div></div>
          </div>

          <div class="eng-card-face eng-card-back">
            <div class="eng-card-back-head">
              <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                <img id="eng-fc-back-thumb" class="eng-fc-back-thumb" alt="Ảnh từ vựng" style="display: none;" />
                <div style="display: flex; flex-direction: column; gap: 2px; min-width: 0;">
                  <strong id="eng-fc-back-title" class="eng-fc-back-title">resilient</strong>
                  <span id="eng-fc-vi" class="eng-fc-vi">kiên cường, phục hồi nhanh</span>
                </div>
              </div>
            </div>
            <div id="eng-fc-en" class="eng-fc-en">Able to recover quickly from difficulties or adapt well to change.</div>
            <div id="eng-fc-wf-back" class="eng-fc-wf-back" style="display: none;"></div>
            <div id="eng-fc-synonyms" class="eng-fc-synonyms" style="display: none;"></div>
            <div class="eng-fc-example-box">
              <div class="eng-fc-examples-head">
                <span>VÍ DỤ VÀ ĐỐI CHIẾU</span>
                <button id="btn-eng-fc-speak-ex" class="btn-mini-action" type="button" style="height: 24px; min-height: 24px; padding: 0 9px; font-size: 10.5px;">Nghe câu mẫu</button>
              </div>
              <div class="eng-context-actions">
                <button id="eng-atlas-this" type="button">Khám phá nghĩa</button>
                <button id="eng-practice-this" type="button">Luyện từ này</button>
                <button id="eng-practice-contrast" type="button" hidden>Luyện phân biệt</button>
              </div>
              <div id="eng-word-notes" hidden></div>
              <div id="eng-fc-examples-list" class="eng-fc-examples-list"></div>
              <button type="button" id="eng-usage-more" class="btn-mini-action">AI · So sánh và thêm ví dụ</button>
              <div id="eng-usage-feedback" role="status"></div>
            </div>
            <div id="eng-fc-collocation-box" class="eng-fc-collocation-box">
              Chưa gọi AI Collocations cho từ này. Nhấn "Hỏi AI Collocations" bên dưới để phân tích sắc thái + cụm từ hay đi kèm.
            </div>
          </div>
        </div>
      </div>

      <div class="eng-action-row">
        <button id="btn-eng-fc-flip" class="btn-mini-action" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
          <span>Lật Thẻ</span>
        </button>
        <button id="btn-eng-fc-save" class="btn-mini-action eng-btn-green" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
          <span>Lưu Vào Sổ SRS</span>
        </button>
        <button id="btn-eng-fc-translate" class="btn-mini-action" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"></path><path d="m4 14 6-6 2-3"></path><path d="M2 5h12"></path><path d="M7 2h1"></path><path d="m22 22-5-10-5 10"></path><path d="M14 18h6"></path></svg>
          <span>Dịch AI Sâu</span>
        </button>
        <button id="btn-eng-fc-ai-colloc" class="btn-mini-action" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z"></path></svg>
          <span>Hỏi AI Collocations</span>
        </button>
      </div>

      <div class="eng-srs-grade-strip">
        <span class="eng-grade-label">Chấm SM-2 (Space lật • &larr;/&rarr; đổi thẻ • 1-4 chấm • S đọc • H ẩn nghĩa • A tự chạy):</span>
        <button class="eng-grade-btn eng-q1" data-srs-q="1" type="button">
          <span class="eng-grade-title">1. Quên</span>
          <span id="eng-q1-hint" class="eng-grade-sub">Ôn ngay</span>
        </button>
        <button class="eng-grade-btn eng-q3" data-srs-q="3" type="button">
          <span class="eng-grade-title">2. Khó</span>
          <span id="eng-q3-hint" class="eng-grade-sub">1 ngày</span>
        </button>
        <button class="eng-grade-btn eng-q4" data-srs-q="4" type="button">
          <span class="eng-grade-title">3. Nhớ Tốt</span>
          <span id="eng-q4-hint" class="eng-grade-sub">3 ngày</span>
        </button>
        <button class="eng-grade-btn eng-q5" data-srs-q="5" type="button">
          <span class="eng-grade-title">4. Quá Dễ</span>
          <span id="eng-q5-hint" class="eng-grade-sub">7 ngày</span>
        </button>
      </div>
    </div>

    <!-- TAB 1b: DỊCH TỪ & CÂU ANH - VIỆT -->
    <div id="eng-pane-translate" class="eng-coach-pane" style="display: none;">
      <div class="eng-trans-toolbar">
        <select id="eng-trans-direction" class="dash-select" title="Chiều dịch">
          <option value="en->vi">Anh -&gt; Việt</option>
          <option value="vi->en">Việt -&gt; Anh</option>
          <option value="auto->vi">Tự động -&gt; Việt</option>
          <option value="auto->en">Tự động -&gt; Anh</option>
        </select>
        <button id="btn-eng-trans-swap" class="btn-mini-action" type="button" title="Đảo chiều dịch">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="m16 3 4 4-4 4"></path>
            <path d="M20 7H4"></path>
            <path d="m8 21-4-4 4-4"></path>
            <path d="M4 17h16"></path>
          </svg>
          <span>Đảo Chiều</span>
        </button>
        <span id="eng-trans-engine-badge" class="badge" style="margin-left: auto; font-size: 9.5px;">Sẵn sàng</span>
      </div>

      <textarea
        id="eng-trans-input"
        class="eng-speak-transcript"
        rows="3"
        placeholder="Nhập từ vựng, cụm từ hoặc câu để dịch (Enter dịch nhanh, Shift+Enter xuống dòng)..."
      ></textarea>

      <div class="eng-trans-actions">
        <button id="btn-eng-trans-quick" class="studio-btn-primary" type="button" style="width: auto; padding: 6px 14px;">Dịch Nhanh</button>
        <button id="btn-eng-trans-ai" class="btn-mini-action eng-btn-accent" type="button">Dịch AI + Phân Tích</button>
        <button id="btn-eng-trans-paste" class="btn-mini-action" type="button" title="Dán và dịch ngay từ Clipboard máy tính">Dịch Clipboard</button>
        <button id="btn-eng-trans-clear" class="btn-mini-action" type="button">Xóa</button>
      </div>

      <div id="eng-trans-result-card" class="eng-trans-result-card">
        <div id="eng-trans-meta" class="eng-trans-meta">Nhập từ tiếng Anh hoặc tiếng Việt ở trên để dịch tức thì.</div>
        <div id="eng-trans-output" class="eng-trans-output"></div>
        <div id="eng-trans-ai-notes" class="eng-trans-ai-notes" style="display: none;"></div>
        <div id="eng-trans-result-actions" class="eng-trans-result-actions" style="display: none;">
          <button id="btn-eng-trans-speak" class="btn-mini-action" type="button">Nghe Phát Âm</button>
          <button id="btn-eng-trans-copy" class="btn-mini-action" type="button">Copy</button>
          <button id="btn-eng-trans-save-srs" class="btn-mini-action eng-btn-green" type="button">Lưu Sổ SRS</button>
          <button id="btn-eng-trans-to-card" class="btn-mini-action eng-btn-accent" type="button">Mở Flashcard</button>
        </div>
      </div>

      <div class="eng-trans-hist-head">
        <span>Lịch sử dịch gần đây</span>
        <button id="btn-eng-trans-clear-hist" class="btn-mini-action" type="button" style="padding: 1px 8px; font-size: 10px;">Xóa lịch sử</button>
      </div>
      <div id="eng-trans-history" class="dash-scroll-list eng-trans-history"></div>
    </div>

    <!-- TAB 1c: NGỮ PHÁP CHUẨN TOÀN TẬP (50 CHUYÊN ĐỀ • A1 -> C2) -->
    <div id="eng-pane-grammar" class="eng-coach-pane" style="display: none;">
      <div class="eng-gr-topbar">
        <div class="eng-seg-track" role="tablist" aria-label="Chế độ xem Ngữ pháp">
          <button class="eng-seg-btn active" type="button" data-gr-view="academy">Học sâu</button>
          <button class="eng-seg-btn" type="button" data-gr-view="lessons">Giáo trình</button>
          <button class="eng-seg-btn" type="button" data-gr-view="roadmaps">Lộ Trình</button>
          <button class="eng-seg-btn" type="button" data-gr-view="diagnostics">Chẩn Đoán</button>
          <button class="eng-seg-btn" type="button" data-gr-view="reference">Bảng Tra Cứu</button>
        </div>

        <div class="eng-gr-topbar-right">
          <span id="eng-gr-stats" class="eng-gr-stats-clean">Tiến độ</span>
          <div id="eng-gr-nav-arrows" class="eng-gr-nav-arrows">
            <button id="btn-eng-gr-prev" class="eng-ghost-pill eng-gr-icon-pill" type="button" title="Chuyên đề trước" aria-label="Bài trước">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <button id="btn-eng-gr-next" class="eng-ghost-pill eng-gr-icon-pill" type="button" title="Chuyên đề tiếp theo" aria-label="Bài tiếp theo">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>
        </div>
      </div>

      <div id="eng-gr-academy"></div>
      <div id="eng-gr-lessons-view" class="eng-gr-layout eng-gr-clean-layout">
        <aside class="eng-gr-sidebar">
          <div class="eng-gr-side-toolbar">
            <input id="eng-gr-search" class="dash-input eng-gr-search-inp" type="text" placeholder="Tìm bài hoặc cấu trúc…" autocomplete="off" />
            <div class="eng-gr-side-filters">
              <select id="eng-gr-cat-select" class="dash-select eng-gr-side-select" aria-label="Lọc chuyên mục ngữ pháp"></select>
              <select id="eng-gr-level-select" class="dash-select eng-gr-side-select eng-gr-lvl-select" aria-label="Lọc cấp độ CEFR">
                <option value="all">Mọi cấp</option>
                <option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option><option>C2</option><option value="A1-A2">A1–A2</option><option value="B1-B2">B1–B2</option><option value="C1-C2">C1–C2</option>
              </select>
            </div>
            <div class="eng-gr-side-meta">
              <span id="eng-gr-filter-count" class="eng-gr-filter-count">Chuyên đề</span>
              <button id="btn-eng-gr-uncompleted" class="eng-gr-mini-toggle" type="button" title="Chỉ hiện các bài chưa hoàn thành">Chưa học</button>
            </div>
          </div>
          <div id="eng-gr-list" class="eng-gr-list"></div>
        </aside>

        <section id="eng-gr-detail" class="eng-gr-detail eng-gr-clean-stage">
          <div class="eng-gr-detail-head eng-gr-clean-head">
            <div class="eng-gr-head-tags">
              <span id="eng-gr-detail-lvl" class="eng-gr-lvl lvl-a1-a2">A1-A2</span>
              <span id="eng-gr-detail-ref" class="eng-gr-ref-clean">Murphy Grammar</span>
              <div class="eng-gr-head-actions">
                <button id="btn-eng-gr-ai-header" class="eng-ghost-pill eng-gr-head-btn" type="button" title="Nhờ AI giảng ngắn gọn mẹo nhớ nhanh và ví dụ thêm">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.7L19 9.5l-4.2 3.1L16 18l-4-2.8L8 18l1.2-5.4L5 9.5l5.1-1.8L12 3z"></path></svg>
                  <span>Hỏi AI</span>
                </button>
                <button id="btn-eng-gr-mark-done" class="eng-ghost-pill eng-gr-head-btn eng-gr-mark-btn" type="button">Đánh Dấu Hiểu</button>
              </div>
            </div>
            <h3 id="eng-gr-detail-title" class="eng-gr-detail-title">--</h3>
            <div id="eng-gr-detail-sub" class="eng-gr-detail-sub">--</div>
            <div id="eng-gr-ai-drawer" class="eng-gr-ai-box" style="display: none;"></div>
          </div>

          <div class="eng-gr-subtabs-wrap">
            <div class="eng-seg-track eng-gr-step-tabs" role="tablist" aria-label="5 bước làm chủ bài ngữ pháp">
              <button class="eng-seg-btn active" type="button" data-gr-subtab="method">1. Cốt Lõi</button>
              <button class="eng-seg-btn" type="button" data-gr-subtab="tables">2. Quy Tắc &amp; Bảng</button>
              <button class="eng-seg-btn" type="button" data-gr-subtab="mistakes">3. Bẫy Sai</button>
              <button class="eng-seg-btn" type="button" data-gr-subtab="examples">4. Ví Dụ</button>
              <button class="eng-seg-btn" type="button" data-gr-subtab="drill">5. Luyện Tập</button>
            </div>
          </div>

          <div class="eng-gr-stage-scroll">
            <div id="eng-gr-pane-method" class="eng-gr-subpane"></div>
            <div id="eng-gr-pane-tables" class="eng-gr-subpane" style="display: none;"></div>
            <div id="eng-gr-pane-mistakes" class="eng-gr-subpane" style="display: none;"></div>
            <div id="eng-gr-pane-examples" class="eng-gr-subpane" style="display: none;"></div>
            <div id="eng-gr-pane-drill" class="eng-gr-subpane" style="display: none;"></div>
          </div>
        </section>
      </div>

      <div id="eng-gr-roadmaps-view" class="eng-gr-extra-view" style="display: none;"></div>
      <div id="eng-gr-diagnostics-view" class="eng-gr-extra-view" style="display: none;"></div>
      <div id="eng-gr-reference-view" class="eng-gr-extra-view" style="display: none;"></div>
    </div>

    <!-- TAB 2: SỔ TỪ & ÔN TẬP SRS SM-2 -->
    <div id="eng-pane-srs" class="eng-coach-pane" style="display: none;">
      <div class="eng-srs-toolbar">
        <div style="display: flex; gap: 5px; flex-wrap: wrap;">
          <button id="eng-srs-filter-due" class="btn-mini-action active" data-srs-filter="due" type="button">Tới Hạn Ôn</button>
          <button id="eng-srs-filter-star" class="btn-mini-action" data-srs-filter="starred" type="button">Yêu Thích</button>
          <button id="eng-srs-filter-all" class="btn-mini-action" data-srs-filter="all" type="button">Tất Cả Sổ</button>
        </div>
        <div style="display: flex; gap: 5px; align-items: center; flex-wrap: wrap;">
          <span id="eng-srs-mastered-pill" class="badge eng-srs-mastered-pill">Thành thạo: 0</span>
          <button id="btn-eng-srs-export" class="btn-mini-action" type="button" title="Xuất toàn bộ Sổ Từ SRS ra file CSV">Xuất CSV</button>
          <button id="btn-eng-srs-start-session" class="btn-mini-action eng-btn-accent" type="button">Ôn Từ Tới Hạn</button>
        </div>
      </div>
      <div style="margin-bottom: 7px;">
        <input id="eng-srs-search-input" class="dash-input" type="text" placeholder="Lọc nhanh từ hoặc nghĩa trong Sổ SRS..." style="width: 100%;" />
      </div>
      <div id="eng-srs-list" class="dash-scroll-list eng-srs-list"></div>
    </div>

    <!-- TAB 3: QUIZ 4 CHẾ ĐỘ -->
    <div id="eng-pane-quiz" class="eng-coach-pane" style="display: none;">
      <div class="eng-quiz-top">
        <div class="eng-quiz-modes">
          <button id="btn-quiz-mode-mc" class="btn-mini-action active" data-quiz-mode="mc" type="button">Anh -&gt; Việt</button>
          <button id="btn-quiz-mode-vi2en" class="btn-mini-action" data-quiz-mode="vi2en" type="button">Việt -&gt; Anh</button>
          <button id="btn-quiz-mode-image" class="btn-mini-action" data-quiz-mode="image" type="button">Nhìn Ảnh</button>
          <button id="btn-quiz-mode-cloze" class="btn-mini-action" data-quiz-mode="cloze" type="button">Điền Khuyết</button>
          <button id="btn-quiz-mode-dictation" class="btn-mini-action" data-quiz-mode="dictation" type="button">Nghe Chép</button>
          <button id="btn-quiz-mode-grammar" class="btn-mini-action" data-quiz-mode="grammar" type="button">Ngữ Pháp Tổng Hợp</button>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="eng-quiz-score-label" class="badge">Điểm: 0/0 | Chuỗi: 0</span>
          <button id="btn-quiz-next" class="btn-mini-action eng-btn-accent" type="button">Câu Tiếp</button>
        </div>
      </div>

      <div id="eng-quiz-grammar-filters" class="eng-quiz-grammar-filters" style="display: none;">
        <span style="font-size: 11px; font-weight: 700; opacity: 0.75;">Lọc đề Ngữ pháp:</span>
        <select id="eng-quiz-gr-level" class="dash-select" title="Lọc cấp độ CEFR">
          <option value="all">Mọi cấp (A1-C2)</option>
          <option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option><option>C2</option><option value="A1-A2">A1–A2</option><option value="B1-B2">B1–B2</option><option value="C1-C2">C1–C2</option>
        </select>
        <select id="eng-quiz-gr-cat" class="dash-select" title="Lọc chuyên mục ngữ pháp">
          <option value="all">Tất cả 12 chuyên mục</option>
        </select>
      </div>

      <div id="eng-quiz-stage" class="eng-quiz-stage">
        <div class="eng-quiz-prompt-row">
          <div id="eng-quiz-prompt" class="eng-quiz-prompt">Nhấn "Câu Tiếp" để bắt đầu kiểm tra từ vựng.</div>
          <div style="display: flex; gap: 5px; flex-shrink: 0;">
            <button id="btn-quiz-play-audio" class="btn-mini-action eng-btn-accent" type="button">Nghe Phát Âm</button>
            <button id="btn-quiz-play-slow" class="btn-mini-action" type="button" title="Nghe chậm 0.7x">0.7x</button>
          </div>
        </div>
        <div id="eng-quiz-media-box" class="eng-quiz-media-box" style="display: none;">
          <img id="eng-quiz-img" class="eng-quiz-img" alt="Ảnh câu hỏi từ vựng" />
          <div class="eng-quiz-img-meta">
            <span id="eng-quiz-img-source" class="badge" style="font-size: 9.5px;">--</span>
            <button id="btn-quiz-img-next" class="btn-mini-action" type="button">Đổi ảnh gợi ý</button>
          </div>
        </div>
        <div id="eng-quiz-subhint" class="eng-quiz-subhint"></div>
        <div id="eng-quiz-options" class="eng-quiz-options"></div>
        <div id="eng-quiz-input-wrap" class="eng-quiz-input-wrap" style="display: none;">
          <input id="eng-quiz-text-input" class="dash-input" type="text" placeholder="Gõ đáp án tiếng Anh rồi nhấn Enter..." style="flex: 1;" />
          <button id="btn-quiz-submit-text" class="studio-btn-primary" type="button" style="width: auto; padding: 6px 14px;">Kiểm Tra</button>
        </div>
        <div id="eng-quiz-feedback" class="eng-quiz-feedback" style="display: none;"></div>
      </div>
    </div>

    <!-- TAB 4: LUYỆN NÓI MIC EN-US & AI ROLEPLAY -->
    <div id="eng-pane-speak" class="eng-coach-pane" style="display: none;">
      <div class="eng-speak-target-card">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 5px;">
          <span class="badge eng-speak-badge">Shadowing Luyện Phát Âm</span>
          <div style="display: flex; gap: 5px;">
            <button id="btn-speak-listen-sample" class="btn-mini-action eng-btn-accent" type="button">Nghe Mẫu</button>
            <button id="btn-speak-listen-slow" class="btn-mini-action" type="button">Chậm 0.7x</button>
            <button id="btn-speak-use-example" class="btn-mini-action" type="button">Đổi Từ / Câu</button>
          </div>
        </div>
        <div id="eng-speak-target-text" class="eng-speak-target-text">Resilience helps engineers overcome complex production incidents.</div>
        <div id="eng-speak-target-ipa" class="eng-speak-target-ipa"></div>
      </div>

      <div class="eng-mic-controls">
        <button id="btn-speak-mic-toggle" class="studio-btn-primary" type="button" style="width: auto; padding: 6px 14px;">Bật Mic Nói (en-US)</button>
        <span id="eng-speak-mic-status" class="badge">Mic sẵn sàng</span>
        <button id="btn-speak-score-now" class="btn-mini-action eng-btn-green" type="button">Chấm Điểm</button>
        <button id="btn-speak-ai-coach" class="btn-mini-action eng-btn-accent" type="button">AI Sửa Phát Âm</button>
      </div>

      <textarea id="eng-speak-transcript" class="eng-speak-transcript" rows="2" placeholder="Lời nói nhận diện từ Mic (en-US) sẽ hiện ở đây — bạn cũng có thể gõ thử để chấm khớp từng từ..."></textarea>
      <div role="status" id="eng-speak-score-box" class="eng-speak-score-box">Bật mic và đọc câu mẫu, hoặc gõ lại. Điểm so sánh lời nhận diện với câu mẫu, chưa đánh giá âm vị.</div>

      <div class="es-row es-rec">
        <button type="button" id="es-rec" class="btn-mini-action">Thu để nghe lại</button>
        <span id="es-rec-msg" role="status">Bản thu chỉ ở trên máy trong phiên này.</span>
        <audio controls id="es-replay" hidden></audio><div id="el-signal"></div>
      </div>
      <div class="eng-roleplay-box">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; flex-wrap: wrap;">
          <span class="eng-roleplay-title">Hội Thoại AI English Coach</span>
          <div style="display: flex; gap: 5px; align-items: center;">
            <select id="eng-roleplay-scenario" class="dash-select">
              <option value="Daily Conversation">Daily Conversation</option>
              <option value="IELTS Speaking Part 2 & 3">IELTS Speaking</option>
              <option value="Software Tech Interview">Tech Interview</option>
              <option value="Business Client Meeting">Business Meeting</option>
            </select>
            <button id="btn-roleplay-new-prompt" class="btn-mini-action eng-btn-accent" type="button">AI Mở Lời</button>
          </div>
        </div>
        <div class="ea-coach">
          <p id="eng-mission"></p>
          <label>Góp ý <select id="eng-correct-mode"><option value="now">Sau từng lượt</option><option value="end">Cuối hội thoại</option></select></label>
          <button type="button" class="btn-mini-action" id="eng-end">Tổng kết với AI</button>
          <button type="button" class="btn-mini-action" id="eng-reset">Bắt đầu lại</button>
        </div>
        <div id="eng-recap" role="status"></div>
        <div id="eng-roleplay-history" class="dash-scroll-list eng-roleplay-history"></div>
        <div style="display: flex; gap: 6px; margin-top: 6px;">
          <input id="eng-roleplay-input" class="dash-input" type="text" placeholder="Reply in English (Vịt sẽ sửa ngữ pháp nhẹ nhàng & gợi ý cách nói tự nhiên)..." style="flex: 1;" />
          <button id="btn-roleplay-send" class="studio-btn-primary" type="button" style="width: auto; padding: 6px 14px;">Gửi</button>
        </div>
      </div>
    </div>
  </div>
`;
