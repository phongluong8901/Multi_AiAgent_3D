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
        <span>Duck English Coach Studio</span>
        <span id="eng-coach-source-badge" class="badge eng-source-badge">[MONGO + OFFLINE DECK]</span>
      </div>
      <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
        <button id="btn-eng-theme" class="btn-mini-action" type="button" title="Chuyển chế độ giao diện Sáng / Tối">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="5"></circle>
            <line x1="12" y1="1" x2="12" y2="3"></line>
            <line x1="12" y1="21" x2="12" y2="23"></line>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
            <line x1="1" y1="12" x2="3" y2="12"></line>
            <line x1="21" y1="12" x2="23" y2="12"></line>
          </svg>
          <span id="eng-theme-label">Nền Sáng</span>
        </button>
        <button id="btn-eng-minimize" class="btn-mini-action" type="button" title="Thu gọn cửa sổ thành thanh nổi (kéo thả tự do)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          <span id="eng-minimize-label">Thu Gọn</span>
        </button>
        <button id="btn-eng-expand" class="btn-mini-action" type="button" title="Phóng to hoặc thu nhỏ cửa sổ học tiếng Anh (Double-click thanh tiêu đề)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          <span id="eng-expand-label">Phóng To</span>
        </button>
        <button id="btn-close-english-coach" class="icon-btn-tiny" type="button" title="Đóng Học Tiếng Anh (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div class="eng-coach-kpi-strip">
      <span id="eng-coach-mongo-badge" class="badge eng-kpi-pill">Kho Cloud: --</span>
      <span id="eng-coach-streak-badge" class="badge eng-kpi-pill">Chuỗi: 0 ngày</span>
      <button id="eng-coach-daily-badge" class="badge eng-kpi-pill" type="button" style="cursor: pointer;" title="Nhấn để đổi mục tiêu học mỗi ngày (10 / 15 / 20 / 30 từ)">Hôm nay: 0/10 từ</button>
      <span id="eng-coach-due-badge" class="badge eng-kpi-pill">Cần ôn SRS: 0</span>
    </div>
    <div class="eng-daily-progress-wrap" title="Tiến độ mục tiêu từ vựng hôm nay">
      <div id="eng-daily-progress-fill" class="eng-daily-progress-fill"></div>
    </div>

    <div class="studio-tabs-bar eng-studio-tabs" style="grid-template-columns: repeat(6, 1fr); margin-bottom: 10px;">
      <button id="tab-btn-eng-learn" class="studio-tab-btn active" data-eng-tab="learn" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>
        <span>Flashcard &amp; Tra Từ</span>
      </button>
      <button id="tab-btn-eng-grammar" class="studio-tab-btn" data-eng-tab="grammar" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
        <span>Ngữ Pháp &amp; IPA</span>
      </button>
      <button id="tab-btn-eng-translate" class="studio-tab-btn" data-eng-tab="translate" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"></path><path d="m4 14 6-6 2-3"></path><path d="M2 5h12"></path><path d="M7 2h1"></path><path d="m22 22-5-10-5 10"></path><path d="M14 18h6"></path></svg>
        <span>Dịch Từ</span>
      </button>
      <button id="tab-btn-eng-srs" class="studio-tab-btn" data-eng-tab="srs" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
        <span>Sổ Từ SRS</span>
        <span id="eng-srs-count-badge" class="badge" style="margin-left: 3px; font-size: 9px; padding: 1px 5px;">0</span>
      </button>
      <button id="tab-btn-eng-quiz" class="studio-tab-btn" data-eng-tab="quiz" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
        <span>Quiz 5 Chế Độ</span>
      </button>
      <button id="tab-btn-eng-speak" class="studio-tab-btn" data-eng-tab="speak" type="button">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line></svg>
        <span>Luyện Nói &amp; AI</span>
      </button>
    </div>

    <!-- TAB 1: FLASHCARD 3D & TRA TỪ MONGODB -->
    <div id="eng-pane-learn" class="eng-coach-pane">
      <div class="eng-filter-bar">
        <input id="eng-search-input" class="dash-input" type="text" placeholder="Tra tức thì (180+ từ sẵn + MongoDB + Online API)..." style="flex: 1; min-width: 170px;" autocomplete="off" />
        <button id="btn-eng-search-go" class="btn-mini-action" type="button">Tra Từ</button>
        <select id="eng-coach-topic-select" class="dash-select" title="Chủ đề từ vựng">
          <option value="random">Mọi chủ đề</option>
          <option value="ielts">IELTS Academic</option>
          <option value="technology">Technology &amp; AI</option>
          <option value="business">Business &amp; Work</option>
          <option value="academic">Academic &amp; Science</option>
          <option value="daily">Daily Life</option>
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
        <button id="btn-eng-random-card" class="btn-mini-action eng-btn-accent" type="button">Thẻ Mới</button>
      </div>

      <div class="eng-fc-meta-strip">
        <span id="eng-fc-speed-badge" class="badge eng-fc-speed-pill">[INSTANT • 180 từ sẵn + Cache]</span>
        <span id="eng-fc-prefetch-pill" class="badge eng-fc-prefetch-pill">Hàng đợi sẵn sàng: 0 thẻ</span>
      </div>

      <div id="eng-search-results" class="eng-search-results" style="display: none;"></div>

      <div id="eng-flashcard-stage" class="eng-flashcard-stage">
        <div id="eng-flashcard-inner" class="eng-flashcard-inner">
          <div class="eng-card-face eng-card-front">
            <div class="eng-card-top-row">
              <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                <span id="eng-fc-level" class="badge eng-lvl-badge">B2</span>
                <span id="eng-fc-topic" class="badge">ielts</span>
                <span id="eng-fc-pos" class="badge">noun</span>
              </div>
              <button id="btn-eng-fc-star" class="icon-btn-tiny" type="button" title="Đánh dấu Yêu thích">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                </svg>
              </button>
            </div>
            <div class="eng-fc-word-wrap">
              <div id="eng-fc-word" class="eng-fc-word">resilient</div>
              <div id="eng-fc-ipa" class="eng-fc-ipa">/rɪˈzɪl.i.ənt/</div>
            </div>
            <div class="eng-fc-audio-row">
              <button id="btn-eng-fc-speak" class="btn-mini-action eng-btn-accent" type="button">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                </svg>
                <span>Đọc Chuẩn</span>
              </button>
              <button id="btn-eng-fc-slow" class="btn-mini-action" type="button">Đọc Chậm 0.7x</button>
            </div>
            <div id="eng-fc-wf-front" class="eng-fc-wf-front" style="display: none;"></div>
            <div class="eng-fc-hint">Nhấn vào thẻ để lật xem nghĩa tiếng Việt, Gia đình từ (V/N/Adj/Adv), ví dụ &amp; AI Collocations</div>
          </div>

          <div class="eng-card-face eng-card-back">
            <div class="eng-card-back-head">
              <strong id="eng-fc-back-title" class="eng-fc-back-title">resilient</strong>
              <span id="eng-fc-vi" class="eng-fc-vi">kiên cường, phục hồi nhanh</span>
            </div>
            <div id="eng-fc-en" class="eng-fc-en">Able to recover quickly from difficulties or adapt well to change.</div>
            <div id="eng-fc-wf-back" class="eng-fc-wf-back" style="display: none;"></div>
            <div id="eng-fc-synonyms" class="eng-fc-synonyms" style="display: none;"></div>
            <div class="eng-fc-example-box">
              <div style="display: flex; justify-content: space-between; gap: 6px; align-items: flex-start;">
                <div id="eng-fc-example" class="eng-fc-example"></div>
                <button id="btn-eng-fc-speak-ex" class="btn-mini-action" type="button" style="flex-shrink: 0;">Đọc Ví Dụ</button>
              </div>
              <div id="eng-fc-example-vi" class="eng-fc-example-vi"></div>
            </div>
            <div id="eng-fc-collocation-box" class="eng-fc-collocation-box">
              Chưa gọi AI Collocations cho từ này. Nhấn "Hỏi AI Collocations" bên dưới để phân tích sắc thái + cụm từ hay đi kèm.
            </div>
          </div>
        </div>
      </div>

      <div class="eng-action-row">
        <button id="btn-eng-fc-flip" class="btn-mini-action" type="button">Lật Thẻ</button>
        <button id="btn-eng-fc-save" class="btn-mini-action eng-btn-green" type="button">Lưu Vào Sổ SRS</button>
        <button id="btn-eng-fc-translate" class="btn-mini-action" type="button">Dịch AI Sâu</button>
        <button id="btn-eng-fc-ai-colloc" class="btn-mini-action" type="button">Hỏi AI Collocations</button>
      </div>

      <div class="eng-srs-grade-strip">
        <span class="eng-grade-label">Chấm SM-2 (Phím tắt: Space lật, 1-4 chấm, S đọc, N thẻ mới):</span>
        <button class="eng-grade-btn eng-q1" data-srs-q="1" type="button">1. Quên</button>
        <button class="eng-grade-btn eng-q3" data-srs-q="3" type="button">2. Khó</button>
        <button class="eng-grade-btn eng-q4" data-srs-q="4" type="button">3. Nhớ Tốt</button>
        <button class="eng-grade-btn eng-q5" data-srs-q="5" type="button">4. Quá Dễ</button>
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
      <div class="eng-gr-toolbar">
        <div class="eng-gr-view-switch" role="tablist" aria-label="Chế độ xem Ngữ pháp">
          <button class="btn-mini-action active" type="button" data-gr-view="lessons">50 Chuyên Đề</button>
          <button class="btn-mini-action" type="button" data-gr-view="roadmaps">Lộ Trình</button>
          <button class="btn-mini-action" type="button" data-gr-view="diagnostics">Chẩn Đoán</button>
          <button class="btn-mini-action" type="button" data-gr-view="reference">Bảng Tra Cứu</button>
        </div>
        <input id="eng-gr-search" class="dash-input" type="text" placeholder="Tìm xuyên 50 bài &amp; 500+ cấu trúc: IPA, used to, in case, of which, comma splice, IELTS..." style="flex: 1; min-width: 190px;" />
        <div class="eng-gr-level-pills" role="tablist" aria-label="Lọc theo cấp độ CEFR">
          <button class="btn-mini-action active" type="button" data-gr-level="all">Mọi Cấp</button>
          <button class="btn-mini-action" type="button" data-gr-level="A1-A2">A1-A2</button>
          <button class="btn-mini-action" type="button" data-gr-level="B1-B2">B1-B2</button>
          <button class="btn-mini-action" type="button" data-gr-level="C1-C2">C1-C2</button>
        </div>
        <span id="eng-gr-stats" class="badge eng-gr-stats-badge">0/50 Chuyên đề</span>
      </div>

      <div id="eng-gr-cat-strip" class="eng-gr-cat-strip" role="tablist" aria-label="Chuyên mục ngữ pháp"></div>

      <div id="eng-gr-lessons-view" class="eng-gr-layout">
        <div id="eng-gr-list" class="dash-scroll-list eng-gr-list"></div>

        <div id="eng-gr-detail" class="eng-gr-detail">
          <div class="eng-gr-detail-head">
            <div class="eng-gr-head-tags">
              <span id="eng-gr-detail-lvl" class="eng-gr-lvl lvl-a1-a2">A1-A2</span>
              <span id="eng-gr-detail-ref" class="eng-gr-ref-badge">Murphy Grammar</span>
              <button id="btn-eng-gr-mark-done" class="btn-mini-action eng-gr-mark-btn" type="button" style="margin-left: auto;">Đánh Dấu Đã Hiểu</button>
            </div>
            <h3 id="eng-gr-detail-title" class="eng-gr-detail-title">--</h3>
            <div id="eng-gr-detail-sub" class="eng-gr-detail-sub">--</div>
          </div>

          <div class="eng-gr-subtabs" role="tablist" aria-label="Chi tiết bài ngữ pháp">
            <button class="eng-gr-subtab active" type="button" data-gr-subtab="method">Cách Học &amp; Công Thức</button>
            <button class="eng-gr-subtab" type="button" data-gr-subtab="tables">Cách Dùng &amp; Bảng Chuẩn</button>
            <button class="eng-gr-subtab" type="button" data-gr-subtab="mistakes">Lỗi Hay Sai</button>
            <button class="eng-gr-subtab" type="button" data-gr-subtab="drill">Luyện Tập &amp; Ghép Câu</button>
          </div>

          <div id="eng-gr-pane-method" class="eng-gr-subpane"></div>
          <div id="eng-gr-pane-tables" class="eng-gr-subpane" style="display: none;"></div>
          <div id="eng-gr-pane-mistakes" class="eng-gr-subpane" style="display: none;"></div>
          <div id="eng-gr-pane-drill" class="eng-gr-subpane" style="display: none;"></div>
        </div>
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
          <option value="A1-A2">A1-A2 Cơ bản</option>
          <option value="B1-B2">B1-B2 Trung cấp / THPT QG</option>
          <option value="C1-C2">C1-C2 Nâng cao / IELTS</option>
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
      <div id="eng-speak-score-box" class="eng-speak-score-box">Nhấn "Bật Mic Nói (en-US)" rồi đọc to câu mẫu trên để Vịt nhép mỏ, nghe và chấm tỷ lệ khớp phát âm từng từ.</div>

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
        <div id="eng-roleplay-history" class="dash-scroll-list eng-roleplay-history"></div>
        <div style="display: flex; gap: 6px; margin-top: 6px;">
          <input id="eng-roleplay-input" class="dash-input" type="text" placeholder="Reply in English (Vịt sẽ sửa ngữ pháp nhẹ nhàng & gợi ý cách nói tự nhiên)..." style="flex: 1;" />
          <button id="btn-roleplay-send" class="studio-btn-primary" type="button" style="width: auto; padding: 6px 14px;">Gửi</button>
        </div>
      </div>
    </div>
  </div>
`;
