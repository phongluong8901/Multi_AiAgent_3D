/**
 * Duck Book & Audiobook Studio — Editorial Bookstore & Immersive Reader Template.
 * Clean Apple Books / Audible inspired layout:
 * - Slim left Navigation Rail (4 Library Views + 8 Knowledge Topics, zero duplicate chips)
 * - Spacious Right Main Canvas (Discovery Shelf, Online Libraries, Personal Library, Highlights, Reader Room)
 * - Crisp Vietnamese-native typography (Segoe UI / Noto Sans + Cambria / Noto Serif)
 * - Sticky Audible-style Player Dock with Microsoft Edge Neural Voices (Hoài My & Nam Minh)
 * Strictly zero emojis.
 */

export const bookStudioModalHtml = `
  <div id="book-studio-modal" class="glass-panel bk-modal bk-theme-dark hidden" role="dialog" aria-label="Duck Book & Audiobook Studio">
    <!-- TOP MINIMAL EDITORIAL HEADER -->
    <header class="bk-header" id="bk-modal-drag-handle">
      <div class="bk-title-wrap">
        <svg class="bk-drag-grip" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="9" cy="5" r="1.8"></circle><circle cx="15" cy="5" r="1.8"></circle>
          <circle cx="9" cy="12" r="1.8"></circle><circle cx="15" cy="12" r="1.8"></circle>
          <circle cx="9" cy="19" r="1.8"></circle><circle cx="15" cy="19" r="1.8"></circle>
        </svg>
        <span class="bk-title-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
            <path d="M9 7h6"></path>
            <path d="M9 11h5"></path>
          </svg>
        </span>
        <div class="bk-title-group">
          <div class="bk-title-line">
            <span class="bk-modal-title">Book &amp; Audiobook Studio</span>
            <span id="bk-source-badge" class="bk-badge">NEURAL TTS</span>
          </div>
          <span id="bk-modal-subtitle" class="bk-modal-subtitle">Thư viện tri thức 8 chủ đề · Giọng đọc Hoài My &amp; Nam Minh</span>
        </div>
      </div>

      <!-- HEADER CENTER: QUICK FILTER SEARCH -->
      <div class="bk-header-search">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
        <input id="bk-curated-search" class="bk-filter-input" type="search" placeholder="Tìm nhanh sách, tác giả, chủ đề..." autocomplete="off" />
      </div>

      <!-- HEADER RIGHT: THEME, TYPOGRAPHY & WINDOW CONTROLS -->
      <div class="bk-header-actions">
        <div class="bk-reader-theme-group" role="group" aria-label="Chế độ màu trang đọc">
          <button class="bk-pill-btn" type="button" data-bk-theme="light" title="Nền Sáng">Sáng</button>
          <button class="bk-pill-btn" type="button" data-bk-theme="sepia" title="Nền Giấy Sepia êm mắt">Sepia</button>
          <button class="bk-pill-btn active" type="button" data-bk-theme="dark" title="Nền Tối">Tối</button>
        </div>

        <div class="bk-hdr-icon-group">
          <button id="btn-bk-font-family" class="bk-icon-btn bk-icon-btn-wide" type="button" title="Chuyển kiểu chữ Sans (Sắc nét) / Serif (Sách in)">Sans</button>
          <button id="btn-bk-font-dec" class="bk-icon-btn" type="button" title="Giảm cỡ chữ đọc">A-</button>
          <button id="btn-bk-font-inc" class="bk-icon-btn" type="button" title="Tăng cỡ chữ đọc">A+</button>
          <button id="btn-bk-focus" class="bk-icon-btn" type="button" title="Chế độ Tập trung (Ẩn/Hiện thanh bên)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
          </button>
          <button id="btn-bk-minimize" class="bk-icon-btn" type="button" title="Thu gọn cửa sổ (vẫn nghe sách nói nền)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
          <button id="btn-bk-expand" class="bk-icon-btn" type="button" title="Phóng to / Thu nhỏ toàn màn hình (Double-click tiêu đề)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline>
              <line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line>
            </svg>
          </button>
          <button id="btn-bk-close" class="bk-icon-btn bk-icon-btn-close" type="button" title="Đóng Book Studio (Esc)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    </header>

    <!-- MAIN 2-COLUMN WORKSPACE -->
    <div class="bk-body">
      <!-- SLIM NAVIGATION RAIL -->
      <aside id="bk-sidebar" class="bk-sidebar" aria-label="Điều hướng thư viện">
        <div class="bk-rail-section">
          <div class="bk-rail-label">THƯ VIỆN</div>
          <nav class="bk-rail-nav" role="tablist">
            <button class="bk-rail-item active" type="button" data-bk-nav="shelf">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect></svg>
              <span>Khám Phá</span>
              <span class="bk-rail-count" id="bk-rail-count-curated">24</span>
            </button>
            <button class="bk-rail-item" type="button" data-bk-nav="reader">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>
              <span>Đang Đọc</span>
            </button>
            <button class="bk-rail-item" type="button" data-bk-nav="online">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
              <span>Kho Online</span>
            </button>
            <button class="bk-rail-item" type="button" data-bk-nav="library">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
              <span>Tủ Của Tôi</span>
              <span class="bk-rail-count" id="bk-rail-count-library">0</span>
            </button>
            <button class="bk-rail-item" type="button" data-bk-nav="notes">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
              <span>Trích Dẫn</span>
              <span class="bk-rail-count" id="bk-rail-count-notes">0</span>
            </button>
          </nav>
        </div>

        <div class="bk-rail-divider"></div>

        <div class="bk-rail-section bk-rail-topics-wrap">
          <div class="bk-rail-label">8 CHỦ ĐỀ TRI THỨC</div>
          <div id="bk-rail-topics" class="bk-rail-topics">
            <button class="bk-topic-row active" type="button" data-bk-cat="all">
              <span class="bk-topic-dot" style="background: #38bdf8;"></span>
              <span class="bk-topic-name">Tất cả chủ đề</span>
              <span class="bk-rail-count">24</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="economics">
              <span class="bk-topic-dot" style="background: #10b981;"></span>
              <span class="bk-topic-name">Kinh tế</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="psychology">
              <span class="bk-topic-dot" style="background: #8b5cf6;"></span>
              <span class="bk-topic-name">Tâm lý</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="business">
              <span class="bk-topic-dot" style="background: #2563eb;"></span>
              <span class="bk-topic-name">Kinh doanh</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="sales">
              <span class="bk-topic-dot" style="background: #f59e0b;"></span>
              <span class="bk-topic-name">Bán hàng</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="marketing">
              <span class="bk-topic-dot" style="background: #ec4899;"></span>
              <span class="bk-topic-name">Marketing</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="selfhelp">
              <span class="bk-topic-dot" style="background: #06b6d4;"></span>
              <span class="bk-topic-name">Self-help</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="tech_science">
              <span class="bk-topic-dot" style="background: #6366f1;"></span>
              <span class="bk-topic-name">Công nghệ &amp; KH</span>
              <span class="bk-rail-count">3</span>
            </button>
            <button class="bk-topic-row" type="button" data-bk-cat="biographies">
              <span class="bk-topic-dot" style="background: #f97316;"></span>
              <span class="bk-topic-name">Vĩ nhân</span>
              <span class="bk-rail-count">3</span>
            </button>
          </div>
        </div>
      </aside>

      <!-- SPACIOUS RIGHT MAIN STAGE -->
      <section class="bk-main-stage">
        <!-- FLOATING ACTION FEEDBACK TOAST -->
        <div id="bk-toast" class="bk-toast" role="status" aria-live="polite" style="display: none;"></div>
        <!-- LIVE DOWNLOAD PROGRESS & ETA BAR -->
        <div id="bk-download-bar" class="bk-download-bar" style="display: none;" role="status" aria-live="polite">
          <div class="bk-download-top">
            <svg class="bk-spin-svg bk-dl-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
            <span id="bk-download-stage" class="bk-download-stage">Đang kết nối...</span>
            <span id="bk-download-meta" class="bk-download-meta">0.0s</span>
            <button id="btn-bk-download-cancel" class="bk-btn-subtle is-danger bk-dl-cancel-btn" type="button">Dừng tải</button>
          </div>
          <div class="bk-download-track">
            <div id="bk-download-fill" class="bk-download-fill" style="width: 12%;"></div>
          </div>
        </div>
        <!-- VIEW 1: DISCOVERY SHELF -->
        <div id="bk-view-shelf" class="bk-stage-view bk-shelf-view">
          <div id="bk-hero-spotlight" class="bk-hero-spotlight"></div>
          <div class="bk-shelf-section-head">
            <div>
              <h3 id="bk-shelf-heading" class="bk-shelf-heading">Tủ Sách Tinh Hoa</h3>
              <p id="bk-shelf-sub" class="bk-shelf-sub">Chọn một cuốn để đọc liền mạch hoặc bật Sách Nói giọng Neural</p>
            </div>
          </div>
          <div id="bk-shelf-grid" class="bk-shelf-grid"></div>
        </div>

        <!-- VIEW 2: ONLINE OPEN-LIBRARY SEARCH -->
        <div id="bk-view-online" class="bk-stage-view bk-panel-view" style="display: none;">
          <div class="bk-panel-hero">
            <h2 class="bk-panel-title">Kho Sách Mở Trực Tuyến (Giáo Trình VN &amp; Quốc Tế Tự Dịch)</h2>
            <p class="bk-panel-sub">Kho học liệu &amp; sách mở Tiếng Việt từ Wikibooks VI, VOER (Giáo trình đại học mở VN), Wikisource VI và Internet Archive Việt — cộng thêm 70.000+ sách kinh điển Gutenberg tự động dịch Tiếng Việt và lưu offline vào máy.</p>
            <div class="bk-provider-row" role="group" aria-label="Chọn thư viện trực tuyến">
              <button class="bk-chip active" type="button" data-bk-provider="vi">Tất cả nguồn Việt</button>
              <button class="bk-chip" type="button" data-bk-provider="wikibooks">Wikibooks Tiếng Việt</button>
              <button class="bk-chip" type="button" data-bk-provider="voer">VOER Giáo Trình VN</button>
              <button class="bk-chip" type="button" data-bk-provider="wikisource">Wikisource Tiếng Việt</button>
              <button class="bk-chip" type="button" data-bk-provider="archive_vi">Sách &amp; Audio Việt (Archive)</button>
              <button class="bk-chip" type="button" data-bk-provider="gutenberg">Gutenberg (70k+ · Tự Dịch VI)</button>
              <button class="bk-chip" type="button" data-bk-provider="librivox">LibriVox Audio MP3</button>
            </div>
            <div class="bk-search-row bk-search-row-lg">
              <input id="bk-online-query" class="bk-input" type="text" placeholder="Tìm giáo trình &amp; sách Tiếng Việt (vd: Kinh tế, Quản trị kinh doanh, Marketing, Tâm lý học, Lập trình)..." autocomplete="off" />
              <button id="btn-bk-online-search" class="bk-btn-primary" type="button">Tìm Sách</button>
            </div>
            <div class="bk-provider-row" style="margin-top: 8px;" aria-label="Gợi ý tìm nhanh sách Tiếng Việt">
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Truyện Kiều">Truyện Kiều</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Truyện cổ tích">Cổ tích</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Văn học Việt Nam">Văn học Việt</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Kinh tế học">Kinh tế học</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Quản trị kinh doanh">Quản trị kinh doanh</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Marketing">Marketing</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Tâm lý học">Tâm lý học</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Bán hàng">Bán hàng</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Khoa học máy tính">Công nghệ &amp; IT</button>
              <button class="bk-pill-btn" type="button" data-bk-quick-q="Việt Nam sử lược">Vĩ nhân &amp; Sử lược</button>
            </div>
            <div id="bk-online-status" class="bk-status-line">Đang sẵn sàng tìm kiếm kho sách Tiếng Việt mở...</div>
          </div>
          <div id="bk-online-results" class="bk-cards-grid"></div>
        </div>

        <!-- VIEW 3: PERSONAL LIBRARY & LOCAL FILE IMPORT -->
        <div id="bk-view-library" class="bk-stage-view bk-panel-view" style="display: none;">
          <div class="bk-panel-hero">
            <h2 class="bk-panel-title">Tủ Sách Offline Của Tôi</h2>
            <p id="bk-library-sub" class="bk-panel-sub">Sách bạn tải từ Kho Online hoặc nạp từ file .EPUB / .TXT đều được lưu cứng trên máy — mở đọc &amp; nghe tức thì 0ms không cần tải lại.</p>
          </div>
          <div id="bk-import-dropzone" class="bk-import-box">
            <div class="bk-import-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
            </div>
            <div class="bk-import-copy">
              <div class="bk-import-title">Kéo thả hoặc chọn file sách từ máy tính</div>
              <div class="bk-import-sub">Hỗ trợ .EPUB, .TXT, .MD, .HTML · Tự động tách chương, nhớ vị trí đọc &amp; nghe không cần mạng</div>
            </div>
            <input id="bk-local-file-input" type="file" accept=".epub,.txt,.md,.html,.htm" multiple style="display: none;" />
            <button id="btn-bk-pick-file" class="bk-btn-primary" type="button">Chọn File Sách</button>
          </div>
          <div id="bk-import-status" class="bk-status-line"></div>
          <div class="bk-library-filters">
            <select id="bk-lib-lang" class="bk-select" aria-label="Ngôn ngữ">
              <option value="">Mọi ngôn ngữ</option><option value="vi">Tiếng Việt</option><option value="en">Tiếng Anh</option>
            </select>
            <select id="bk-lib-genre" class="bk-select" aria-label="Thể loại"><option value="">Mọi thể loại</option></select>
            <input id="bk-lib-author" class="bk-input" type="search" aria-label="Tên tác giả" placeholder="Tìm tác giả, tên sách…" />
            <select id="bk-lib-length" class="bk-select" aria-label="Độ dài">
              <option value="">Mọi độ dài</option><option value="short">Dưới 5.000 từ</option>
              <option value="medium">5.000 đến dưới 30.000 từ</option><option value="long">Từ 30.000 từ</option>
            </select>
            <button type="button" class="bk-btn-subtle" id="bk-lib-clear">Xóa lọc</button>
          </div>
          <div class="bk-status-line" id="bk-lib-total" aria-live="polite"></div>
          <div id="bk-library-list" class="bk-cards-grid"></div>
        </div>

        <!-- VIEW 4: HIGHLIGHTS & READING JOURNAL -->
        <div id="bk-view-notes" class="bk-stage-view bk-panel-view" style="display: none;">
          <div class="bk-panel-hero bk-panel-hero-row">
            <div>
              <h2 class="bk-panel-title">Trích Dẫn &amp; Ghi Chú Đọc Sách</h2>
              <p id="bk-notes-count" class="bk-panel-sub">0 trích dẫn đã lưu</p>
            </div>
            <button id="btn-bk-export-notes" class="bk-btn-subtle" type="button" title="Sao chép toàn bộ trích dẫn ra Clipboard">Sao chép tất cả</button>
          </div>
          <div class="bk-search-row">
            <input class="bk-input" id="bk-note-search" type="search" placeholder="Tìm sách, chương, trích dẫn, ghi chú..." aria-label="Tìm trong trích dẫn và ghi chú" />
            <button type="button" class="bk-btn-subtle" id="bk-review-notes" aria-pressed="false">Tự ôn</button>
          </div>
          <div id="bk-notes-list" class="bk-notes-grid"></div>
        </div>

        <!-- VIEW 5: IMMERSIVE EDITORIAL READER ROOM -->
        <div id="bk-view-reader" class="bk-stage-view bk-reader-view" style="display: none;">
          <div class="bk-read-progress-track" aria-hidden="true">
            <div id="bk-read-progress-fill" class="bk-read-progress-fill" style="width: 0%;"></div>
          </div>

          <div class="bk-book-banner">
            <div class="bk-book-banner-top">
              <button id="btn-bk-back-shelf" class="bk-back-btn" type="button" title="Quay về Khám Phá">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
              </button>
              <div id="bk-cover-swatch" class="bk-cover-swatch" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                </svg>
              </div>
              <div class="bk-book-meta">
                <div class="bk-book-title-row">
                  <span id="bk-active-cat-pill" class="bk-cat-pill">Kinh tế</span>
                  <h2 id="bk-active-title" class="bk-active-title">Của Cải Của Các Quốc Gia</h2>
                  <span id="bk-active-lang" class="bk-lang-tag">VI</span>
                </div>
                <div id="bk-active-author" class="bk-active-author">Adam Smith</div>
              </div>
            </div>

            <div class="bk-book-toolbar">
              <div class="bk-chapter-nav">
                <button id="btn-bk-prev-ch" class="bk-btn-subtle" type="button" title="Chương trước">Trước</button>
                <select id="bk-chapter-select" class="bk-select" aria-label="Chọn chương sách"></select>
                <button id="btn-bk-next-ch" class="bk-btn-subtle" type="button" title="Chương tiếp theo">Sau</button>
              </div>
              <div class="bk-action-btns">
                <button id="btn-bk-load-full" class="bk-btn-subtle" type="button" style="display: none;" title="Nạp thêm toàn văn nguyên tác (ưu tiên Tiếng Việt, bản Tiếng Anh sẽ tự động dịch sang Tiếng Việt)">Tải Toàn Văn Gốc</button>
                <button id="btn-bk-load-audio" class="bk-btn-subtle" type="button" style="display: none;" title="Nạp playlist Sách Nói MP3 giọng người thật">Nạp Audio Thật</button>
                <button id="btn-bk-save-shelf" class="bk-btn-subtle" type="button" title="Lưu cuốn này vào Tủ Của Tôi">Lưu Tủ</button>
                <button id="btn-bk-auto-vi-toggle" class="bk-btn-subtle active" type="button" title="Tự động dịch sách Tiếng Anh sang Tiếng Việt &amp; lưu offline vào máy">Tự Dịch Việt: BẬT</button>
                <select id="bk-translate-engine-select" class="bk-select-mini" title="Chọn chế độ dịch: Nhanh Free hoặc Văn Phong Sách AI (Gemini/Ollama)">
                  <option value="fast" selected>Dịch Nhanh (Free)</option>
                  <option value="ai">Văn Phong Sách (AI)</option>
                </select>
                <button id="btn-bk-translate-ch" class="bk-btn-subtle" type="button" title="Dịch ngay toàn bộ chương hiện tại theo chế độ đang chọn và lưu offline">Dịch Chương</button>
                <button id="btn-bk-export-epub" class="bk-btn-subtle" type="button" title="Xuất bản gốc và bản dịch Việt theo từng đoạn">EPUB song ngữ</button>
                <button id="btn-bk-translate-book" class="bk-btn-subtle" type="button" style="display: none;" title="Dịch sẵn &amp; lưu offline cả cuốn sách sang Tiếng Việt vào máy để đọc tức thì">Dịch Cả Sách</button>
                <button id="btn-bk-build-chapter-mp3" class="bk-btn-subtle" type="button" title="Ghép cả chương thành 1 file MP3 lưu offline trong máy — phát 0ms, tua mượt không khựng giữa đoạn">Tạo MP3 Chương</button>
                <button id="btn-bk-piper-setup" class="bk-btn-subtle" type="button" title="Cài bộ đọc dự phòng Piper ONNX chạy thẳng trên CPU (0ms, không cần mạng, ~85MB)">Cài Piper 0ms</button>
                <button id="btn-bk-ai-summary" class="bk-btn-accent" type="button" title="Nhờ Vịt AI tóm tắt &amp; rút bài học cốt lõi">Vịt AI Tóm Tắt</button>
              </div>
            </div>
          </div>

          <!-- COLLAPSIBLE AI DRAWER -->
          <div id="bk-ai-drawer" class="bk-ai-drawer" style="display: none;">
            <div class="bk-ai-drawer-head">
              <span id="bk-ai-drawer-title" class="bk-ai-drawer-title">[VỊT AI] Phân tích &amp; Tóm tắt chương</span>
              <div style="display: flex; gap: 6px; align-items: center;">
                <button id="btn-bk-ai-speak" class="bk-btn-subtle" type="button" style="padding: 3px 9px; font-size: 11px;">Nghe Tóm Tắt</button>
                <button id="btn-bk-ai-close" class="bk-icon-btn" type="button" title="Đóng khung AI">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              </div>
            </div>
            <div id="bk-ai-drawer-body" class="bk-ai-drawer-body"></div>
          </div>

          <!-- REAL AUDIO TRACK BAR -->
          <div id="bk-audio-tracks-bar" class="bk-audio-tracks-bar" style="display: none;">
            <span class="bk-tracks-label">Audio Giọng Thật:</span>
            <select id="bk-audio-track-select" class="bk-select" style="flex: 1; min-width: 160px;" aria-label="Chọn chương sách nói MP3"></select>
            <span id="bk-audio-track-info" class="bk-status-line" style="white-space: nowrap;"></span>
          </div>

          <!-- EDITORIAL PAGE SCROLL CANVAS -->
          <div id="bk-reader-scroll" class="bk-reader-scroll">
            <div id="bk-takeaways-box" class="bk-takeaways-box" style="display: none;"></div>
            <article id="bk-reader-article" class="bk-reader-article bk-font-sans"></article>
          </div>
        </div>

        <!-- STICKY AUDIBLE-STYLE AUDIOBOOK & NEURAL TTS DOCK -->
        <footer class="bk-player-bar">
          <div id="bk-player-loading-line" class="bk-player-loading-line" aria-hidden="true"></div>
          <div class="bk-player-now-mini">
            <div id="bk-player-cover-mini" class="bk-player-cover-mini" aria-hidden="true">
              <span id="bk-eq-bars" class="bk-eq-bars"><i></i><i></i><i></i><i></i></span>
            </div>
            <div class="bk-player-left">
              <div class="bk-mode-toggle" role="group" aria-label="Chế độ phát âm thanh">
                <button id="btn-bk-mode-tts" class="bk-mode-btn active" type="button" data-bk-play-mode="tts" title="Đọc liền mạch bằng giọng AI Neural">TTS</button>
                <button id="btn-bk-mode-audio" class="bk-mode-btn" type="button" data-bk-play-mode="audio" title="Phát file MP3 Sách Nói giọng thật">MP3</button>
              </div>
              <div class="bk-transport-btns">
                <button id="btn-bk-player-prev" class="bk-icon-btn" type="button" title="Đoạn trước / Lùi 15s">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"></polygon><line x1="5" y1="19" x2="5" y2="5"></line></svg>
                </button>
                <button id="btn-bk-player-play" class="bk-play-main-btn" type="button" title="Phát / Tạm dừng Sách Nói">
                  <svg id="bk-play-icon-play" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
                  <svg id="bk-play-icon-pause" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="display: none;" aria-hidden="true"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                  <svg id="bk-play-icon-spin" class="bk-spin-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" style="display: none;" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
                </button>
                <button id="btn-bk-player-next" class="bk-icon-btn" type="button" title="Đoạn tiếp / Tới 15s">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"></polygon><line x1="19" y1="5" x2="19" y2="19"></line></svg>
                </button>
              </div>
            </div>
          </div>

          <div class="bk-player-center">
            <div class="bk-player-now-row">
              <div class="bk-player-status-wrap">
                <span id="bk-player-state-dot" class="bk-player-state-dot" aria-hidden="true"></span>
                <span id="bk-player-status" class="bk-player-status">Chọn sách trên Kệ hoặc bấm Play để nghe ngay</span>
              </div>
              <span id="bk-player-time" class="bk-player-time">0 / 0</span>
            </div>
            <input id="bk-player-seek" class="bk-player-seek" type="range" min="0" max="100" step="1" value="0" aria-label="Tiến độ đọc và nghe" />
          </div>

          <div class="bk-player-right">
            <select id="bk-tts-voice-select" class="bk-select-mini bk-select-voice" title="Chọn giọng đọc AI Neural (Windows &amp; Linux)">
              <option value="vi-VN-NamMinhNeural">Nam Minh · Nam trầm ấm (VI)</option>
              <option value="vi-VN-HoaiMyNeural">Hoài My · Nữ tự nhiên (VI)</option>
              <option value="en-US-AndrewNeural">Andrew · Nam tự nhiên (EN)</option>
              <option value="en-US-AriaNeural">Aria · Nữ truyền cảm (EN)</option>
              <option value="piper-local-vi">Piper Offline · CPU 0ms (Backup VI)</option>
              <option value="auto">Tự động (Nam Minh / Andrew)</option>
            </select>
            <select id="bk-speed-select" class="bk-select-mini" title="Tốc độ đọc sách nói">
              <option value="0.85">0.85x</option>
              <option value="1" selected>1.0x</option>
              <option value="1.15">1.15x</option>
              <option value="1.3">1.3x</option>
              <option value="1.5">1.5x</option>
              <option value="1.75">1.75x</option>
              <option value="2">2.0x</option>
            </select>
            <select id="bk-sleep-select" class="bk-select-mini" title="Hẹn giờ tắt sách nói">
              <option value="0">Hẹn tắt: Off</option>
              <option value="chapter">Hết chương này</option>
              <option value="15">15 phút</option>
              <option value="30">30 phút</option>
              <option value="60">60 phút</option>
            </select>
          </div>
        </footer>
      </section>
    </div>
  </div>
`;
