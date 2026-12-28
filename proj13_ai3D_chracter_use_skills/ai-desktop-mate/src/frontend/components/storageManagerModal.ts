export const storageManagerModalHtml = `
  <div id="storage-manager-modal" class="glass-panel stg-modal" style="display: none;">
    <div class="panel-header stg-header">
      <div class="panel-title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="22" y1="12" x2="2" y2="12"></line>
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>
          <line x1="6" y1="16" x2="6.01" y2="16"></line>
          <line x1="10" y1="16" x2="10.01" y2="16"></line>
        </svg>
        <span>Quản Lý Bộ Nhớ &amp; Dọn File Phình</span>
        <span id="stg-total-badge" class="badge stg-badge-total">Đang quét...</span>
      </div>
      <div class="stg-head-actions">
        <button id="btn-stg-rescan" class="action-btn stg-btn-sm" type="button" title="Quét lại toàn bộ dung lượng ổ cứng và WebView">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
          <span>Quét lại</span>
        </button>
        <button id="btn-stg-open-dir" class="action-btn stg-btn-sm" type="button" title="Mở thư mục AppData trên Explorer">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          <span>Mở thư mục</span>
        </button>
        <button id="btn-stg-close" class="icon-btn-tiny" type="button" title="Đóng (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <div class="stg-summary-card">
      <div class="stg-metrics-row">
        <div class="stg-metric">
          <span class="stg-metric-lbl">Tổng dung lượng App</span>
          <strong id="stg-val-total" class="stg-metric-val">0 MB</strong>
        </div>
        <div class="stg-metric">
          <span class="stg-metric-lbl">Có thể dọn an toàn</span>
          <strong id="stg-val-reclaimable" class="stg-metric-val stg-accent-emerald">0 MB</strong>
        </div>
        <div class="stg-metric">
          <span class="stg-metric-lbl">Ổ cứng (AppData)</span>
          <strong id="stg-val-disk" class="stg-metric-val">0 MB</strong>
        </div>
        <div class="stg-metric">
          <span class="stg-metric-lbl">WebView (IDB / Cache)</span>
          <strong id="stg-val-webview" class="stg-metric-val">0 MB</strong>
        </div>
        <div class="stg-quick-clean-wrap">
          <button id="btn-stg-quick-clean" class="studio-btn-primary stg-quick-clean-btn" type="button" title="Dọn log/tạm, cache TTS đoạn, cache ảnh từ vựng, preview 3D và nén SQLite VACUUM (giữ nguyên sách, trí nhớ và API key)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>
            <span>Dọn Nhanh An Toàn</span>
          </button>
        </div>
      </div>

      <div id="stg-dist-bar" class="stg-dist-bar" aria-label="Phân bổ dung lượng"></div>
      <div id="stg-dist-legend" class="stg-dist-legend"></div>
      <div class="stg-guard-bar">
        <div class="stg-guard-item">
          <label for="select-stg-warn-mb">Tự cảnh báo phình khi &gt;</label>
          <select id="select-stg-warn-mb" class="studio-input stg-guard-select">
            <option value="0">Tắt cảnh báo</option>
            <option value="150">150 MB</option>
            <option value="300" selected>300 MB</option>
            <option value="500">500 MB</option>
            <option value="1000">1 GB</option>
          </select>
        </div>
        <label class="stg-guard-check" title="Tự động dọn log/tạm và cache TTS đoạn an toàn mỗi khi khởi động app">
          <input id="chk-stg-auto-clean-boot" type="checkbox" />
          <span>Tự dọn tạm khi mở app</span>
        </label>
        <span id="stg-session-freed-badge" class="badge stg-freed-badge" style="display: none;">Đã dọn: 0 MB</span>
      </div>
      <div id="stg-status-line" class="stg-status-line">Đang chuẩn bị quét dữ liệu lưu trữ...</div>
    </div>

    <div class="studio-tabs-bar stg-tabs" style="grid-template-columns: repeat(3, 1fr);">
      <button class="studio-tab-btn active" data-stg-tab="overview" type="button">Tổng Quan &amp; Dọn Nhanh</button>
      <button class="studio-tab-btn" data-stg-tab="files" type="button">File Phình Lớn Nhất (Disk)</button>
      <button class="studio-tab-btn" data-stg-tab="webview" type="button">Chi Tiết WebView &amp; Cache</button>
    </div>

    <div class="stg-body-scroll">
      <div id="stg-pane-overview" class="stg-pane">
        <div id="stg-categories-list" class="stg-list"></div>
      </div>

      <div id="stg-pane-files" class="stg-pane" style="display: none;">
        <div id="stg-disk-banner" class="stg-info-banner" style="display: none;"></div>
        <div id="stg-files-list" class="stg-list"></div>
      </div>

      <div id="stg-pane-webview" class="stg-pane" style="display: none;">
        <div class="stg-subhead">Cơ sở dữ liệu trình duyệt (IndexedDB) &amp; Lưu trữ cục bộ (localStorage)</div>
        <div id="stg-webview-list" class="stg-list"></div>
      </div>
    </div>
  </div>
`;
