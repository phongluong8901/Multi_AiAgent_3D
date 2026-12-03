# PROGRESS.md — Nhật Ký Nâng Cấp & Lộ Trình Dự Án (`proj12_ai_chracter_use_skills`)

Tài liệu này ghi nhận toàn bộ các mốc nâng cấp, sửa lỗi kiến trúc đã hoàn thành và danh sách đề xuất tiếp theo để mọi phiên làm việc sau nắm nhanh ngữ cảnh, tránh lặp lại lỗi cũ hoặc tạo lại tính năng đã có.

---

## 1. Các Nâng Cấp & Fix Bug Đã Hoàn Thành

### 1.1. Live Web App, DuckUI Design System & Safe Skills Bridge
- **Zero-Token DuckUI + SEARCH/REPLACE Patch Mode** (`ai-desktop-mate/src/backend/duckUiKit.ts`, `ai-desktop-mate/src/backend/liveWebQualityGate.ts`):
  - Tự động tiêm stylesheet `.dui-*` và SDK `window.DuckUI` (`toast`, `confirmBox`, `promptBox`, `openModal`, `lineChart`, `barChart`, 28 SVG icon, `toCSV`, `download`, `debounce`, `setAccent`, `autoRefresh`) với chi phí 0 token prompt.
  - Hỗ trợ chế độ vá nhanh `SEARCH/REPLACE` cho lần chỉnh sửa/sửa lỗi nhẹ nhằm tiết kiệm token, tự fallback sang viết lại toàn bộ khi patch không khớp.
- **Cầu nối Dữ Liệu Thật An Toàn `window.DuckSkills`** (`ai-desktop-mate/src-tauri/src/backend/skill_pack_adapter.rs`, `p2p.rs`, `liveWebBuilder.ts`):
  - Mở `GET /api/apps/skills` và `POST /api/apps/skill` trên HTTP server nội bộ, chỉ cho phép các skill read-only có `risk_level == "safe"` trong allowlist (`search_skills` trừ các module nặng/crawl, cùng các module tính toán/thời gian/thống kê an toàn).
  - Bơm tự động khối `SAFE LIVE SKILLS` qua BM25 router vào prompt dựng/sửa Live Web App để ứng dụng gọi dữ liệu thật và dùng `DEFAULT_STATE` làm fallback khi offline.
  - Nâng cấp `skills/search_skills/skill_open_meteo_weather_client.py` thêm `get_forecast(city, days)` lấy dữ liệu thời tiết hiện tại, theo giờ 24h và dự báo 7 ngày thật (hỗ trợ bỏ dấu tiếng Việt khi geocode).
  - Nâng cấp 3 skill dữ liệu thật lõi: `skill_frankfurter_forex_client.py` (tự fallback Open ER-API hỗ trợ `VND` & 160+ tiền tệ + `get_rates_table`), `skill_binance_crypto_client.py` (`get_market_overview` 24h & `get_klines` vẽ biểu đồ), `skill_rss_feed_reader.py` (hỗ trợ Atom `<entry>` & trích đoạn `summary`).
  - Bảo mật LAN cho `/api/apps/skills` và `/api/apps/skill` (`p2p.rs`): cho phép trực tiếp từ `127.0.0.1`/`::1`, yêu cầu mã PIN P2P hợp lệ nếu truy cập qua mạng LAN.
  - Xuất `.html` độc lập kèm dữ liệu đã lưu (`liveWebEggUi.ts`, `liveWebQualityGate.ts`): tự tiêm DuckUI runtime shim + nhúng snapshot `window.__DUCK_EMBEDDED_DATA__` để file tải về mở offline trên máy khác vẫn đủ dữ liệu và giao diện.
- **Trứng 3D Three.js & UI Viewer** (`ai-desktop-mate/src/core/webEggs3d.ts`, `liveWebAppModal.ts`, `liveWebEggUi.ts`):
  - Chuyển trứng bay theo Vịt từ SVG 2D sang mô hình 3D Three.js (`LatheGeometry`) đồng bộ màu sắc trang phục và phụ kiện MicroDuck.
  - Thêm **Snapshot & Rollback 1 chạm** (`ai-desktop-mate/src-tauri/src/backend/live_web_apps.rs`, `lib.rs`): tự lưu tối đa 5 bản snapshot `history/v_<ts>.html` trước mỗi lần sửa, giữ nguyên `created_at_ms` gốc của app, thêm nút `Hoàn Tác` trong modal viewer và đồng bộ xóa cache HTML cũ (`duck-live-app-rolled-back`).

### 1.2. Duck English Coach
- Bổ sung tab **Dịch Từ** thứ 5 trong `englishCoachModal.ts` và `englishCoachUi.ts`: hỗ trợ dịch nhanh qua `translate_text_quick` + tra từ vựng, dịch sâu bằng AI qua `askEnglishCoachAi`, đảo chiều dịch, phát âm TTS, Copy, lưu SRS và mở Flashcard.

### 1.3. Kho Skills & Độ Ổn Định Runtime (`skills/` & `skill_pack_adapter.rs`)
- **Bộ 7 `code_skills` mới** (`skills/code_skills/skill_code_*.py` + `test_skill_code_*.py`): thay thế 40 skill stub/trùng lặp bằng 7 skill gọn nhẹ (`repo_context`, `fast_search`, `patch_editor`, `template_library`, `quality_verify`, `shell_runner`, `git_ops`) cùng từ khóa định tuyến BM25 trong `skill_pack_adapter.rs`.
- **Chống treo Warm Python Worker & Non-Blocking Async**:
  - Đặt timeout `SKILL_EXEC_TIMEOUT_SECS = 28` cho cả Warm Worker Daemon (qua reader thread + `mpsc::recv_timeout`) lẫn fallback subprocess (`spawn()` + vòng đợi `try_wait()`), tự kill tiến trình treo.
  - Chuyển `pack_execute_skill` và `pack_execute_pipeline` sang `tauri::async_runtime::spawn_blocking` để không chặn executor bất đồng bộ của Tauri.
- **Dọn `skills/`**: gỡ skill stub `skill_weather_api_client.py` (cứng mỗi Hà Nội), xóa 2 thư mục rỗng (`embbeded_skills`, `search_skills_2`) và dọn toàn bộ `__pycache__`.

### 1.4. Kiến Trúc Chat & Bộ Nhớ (Chat & Memory)
- **Cô lập lịch sử Chat theo Session & Tiện ích Chat** (`ai-desktop-mate/src/frontend/features/workspaceChatUi.ts`, `workspaceChatModal.ts`, `assistant.ts`):
  - Sự kiện `duck-ws-session-changed` truyền kèm danh sách `messages` của phiên đang chọn; `assistant.ts` tự reset `chatHistory` và `sessionRollingSummary`, nạp đúng tối đa 30 tin nhắn của phiên mới để tránh rò rỉ ngữ cảnh từ phiên cũ.
  - Thêm ô tìm kiếm nhanh phiên chat (`#inp-dws-session-search`) và nút **Thử lại** (Regenerate) ngay cạnh nút góp ý ở mỗi phản hồi AI.
- **Tối ưu Cognitive Memory** (`ai-desktop-mate/src-tauri/src/backend/cognitive_memory.rs`):
  - Tự động tăng `access_count` và `last_accessed_at` cho các `matched_facts` được truy xuất trong `cog_build_context` để gia cố trước quy luật Time Decay.
  - Hợp nhất (merge + deduplicate) danh sách `work_tech_stack` khi quan sát thấy công nghệ mới thay vì ghi đè mất dữ liệu cũ.
  - Tự động lưu entity `latest_live_web_app` khi tạo/cập nhật Live Web App và dọn các bản ghi `tool_result_cache` hết TTL ngay trong `cog_consolidate_sleep`.
- **Sửa lỗi Core (`hitbox.rs` & `main.ts`):**
  - Fix panic `attempt to add with overflow` tại `ai-desktop-mate/src-tauri/src/core/hitbox.rs:314` bằng phép tính `i64` + `saturating_mul`/`saturating_add`.
  - Xóa cảnh báo Vite `INEFFECTIVE_DYNAMIC_IMPORT` cho `animationManagerModal.ts` trong `main.ts`.

### 1.5. Tối Ưu Codebase & Bộ Cài Đặt NSIS
- **Tách nhỏ `assistant.ts` (`8.800` -> `6.473` dòng)** sang các module độc lập dùng Dependency Injection:
  - `ai-desktop-mate/src/backend/liveWebBuilder.ts`
  - `ai-desktop-mate/src/backend/telemetryRunner.ts`
  - `ai-desktop-mate/src/backend/englishCoachRunner.ts`
- **Thu gọn `python_embed` (giảm từ `635.80 MB` xuống `490.52 MB`, tiết kiệm `145.28 MB`)**:
  - Cập nhật `ai-desktop-mate/scripts/prepare_embedded_python.ps1` (thêm `httpx`, dọn `__pycache__`, `tests/`, `test/`, `sample_data/`, `.pyc/.pyo/.pdb/.map`, giữ lõi `_pytest`/`pytest`/`pluggy`) và đồng bộ quy trình dọn sang `sync_python_libs.ps1`.

### 1.6. Tối Ưu CPU/RAM (Giữ Hoạt Ảnh Mượt) & Đồng Bộ Cài Đặt <-> Hoạt Ảnh
- **Tối ưu WebGL Viewport, Dynamic FPS & Hitbox Polling** (`main.ts`, `scene.ts`, `liveWebEggUi.ts`, `hitbox.rs`, `uiMotion.ts`, `pyrefly.toml`):
  - Tách `isFullScreenMotion` khỏi `needsFullScreen` trong `main.ts` để trứng Web App tĩnh hoặc hạt particle rộng không ép giữ 60 FPS toàn màn hình liên tục; dùng khung bao động `getWebEggScreenBounds()` trong `renderSceneOptimized()` ôm gọn Vịt + Trứng thay vì mở toàn màn hình khi không cần thiết, đồng thời khóa `dpr = 1` ở khung lớn (`>50%` màn hình / fullscreen).
  - Cân chỉnh nhịp idle `deepIdle` (`50ms` ~20 FPS thường / `66ms` ~15 FPS Eco), giảm tần suất gọi IPC `syncHitboxToRust()` theo ngưỡng dịch chuyển/nhịp 120ms.
  - Chuyển `hitbox.rs` sang sleep thích ứng (`16ms` khi tương tác/gần con trỏ/có nhạc -> `24ms` -> `42ms` khi rảnh xa), chuyển badge clip trong `uiMotion.ts` sang event `duck-anim-queue-empty`, thêm `pyrefly.toml` loại trừ `python_embed`/`.venv`/`node_modules`/`target`.
- **Sửa 8 lỗi đồng bộ Cài đặt <-> Hoạt ảnh & Hành vi** (`state.ts`, `ui.ts`, `animationBinder.ts`, `accessories3d.ts`, `physics.ts`, `memory.rs`):
  - Thống nhất khóa lưu trữ `mate_audio_beat_3d` (fallback đọc `mate_audio_viz_3d`) + đồng bộ SQLite cho `eco_mode`, `audio_visualizer_3d_enabled`, `weather_season_override`, `weather_time_override`, `weather_custom_sky`, `weather_custom_wind_kmh` trong `AvatarStudioConfig`.
  - Ràng buộc `previewClip()` khi tự động chạy theo công tắc tổng `masterEnabled`, khóa `idle_edge_peek` theo `autoRoamEnabled`/`clip_edge_peek_spy`/`ecoMode`, ràng buộc `jump_window`/`window_swing` theo `windowInteractEnabled`, và giữ tỷ lệ chu kỳ `autoActionIntervalSec`.
  - Kích hoạt đầy đủ 5 event `hero_*` khi đổi trang phục, cập nhật `panel:duck-workspace-modal` & `panel:live-web-app-modal` (migration Schema v12 + `getComputedStyle`), phát `weather:*` khi đổi mùa/giờ ở chế độ API, và lưu SQLite khi chọn phụ kiện nhỏ.

### 1.7. Chống Rò Rỉ Three.js, Smoke Test Live Skills, UX Chat/Live Web App & Lazy-Load Module
- **Chống rò rỉ RAM/VRAM Three.js** (`threeDispose.ts`, `props3d.ts`, `particles.ts`, `animeModel.ts`, `microduckModel.ts`):
  - Thêm module `threeDispose.ts` cung cấp `disposeObject3D(root, exclude?)` và `clearAvatarGroupSafely()` để giải phóng đệ quy `BufferGeometry`, `Material` và các `Texture` (color/normal/roughness/emissive/alpha/envMap) khi gỡ hoặc tái tạo model/phụ kiện 3D.
  - Thay `avatarGroup.clear()` trực tiếp trong `animeModel.ts` và `microduckModel.ts` bằng `clearAvatarGroupSafely()`; nối `disposeObjectTree` của `props3d.ts` về `disposeObject3D`; cập nhật dọn dẹp hình học/vật liệu tạm thời trong `particles.ts` (`clearLadder`, `clearBlackHole`, `showJetpack(false)`, `show3DRadar(false)`, `showFishingRod`, `showParachute(false)`, `clearFoodItem`, `spawnFrameHighlight`).
- **Nút Smoke Test Safe Skills trong Xưởng Skill** (`workspaceChatModal.ts`, `proj12BrainUi.ts`):
  - Bổ sung nút `#btn-tf-pack-smoke-safe` ("Smoke Test Live") và vùng log cuộn `#tf-pack-meta-log` trong `#tf-pane-packs` để chạy kiểm thử song song 4 skill dữ liệu live an toàn (`skill_open_meteo_weather_client`, `skill_frankfurter_forex_client`, `skill_binance_crypto_client`, `skill_rss_feed_reader`) với 1 cú nhấp.
- **Nâng cấp UX Chat Workspace & Live Web App** (`workspaceChatModal.ts`, `workspaceChatUi.ts`, `assistant.ts`, `liveWebAppModal.ts`, `liveWebEggUi.ts`, `webEggs3d.ts`):
  - Chat Workspace: thêm thanh `#dws-token-meter` theo dõi ký tự/lượt hội thoại gần nhất, nút `#btn-dws-compact-ctx` ("Tóm tắt Ngữ cảnh") kích hoạt `duck-ws-compact-context` dồn lượt cũ vào `sessionRollingSummary`, nút `Sửa & gửi lại` trên tin nhắn người dùng và nút `Đổi Model & Thử lại` (`duck-ws-retry-alt-route`) trên phản hồi assistant.
  - Live Web App: thêm popover `#btn-live-app-qr` / `#live-app-qr-popover` tạo mã QR LAN kèm thông tin PIN P2P (`p2p_get_status`), và nút `#btn-live-app-toggle-eggs` ẩn/hiện đồng bộ toàn bộ trứng Web App 3D trên desktop (`mate_web_eggs_hidden`, đồng bộ khung bao `getWebEggScreenBounds` và hitbox).
- **Tách nhỏ file lớn & Lazy-Load modal nặng** (`heuristicCommandRouter.ts`, `stickyNotesUi.ts`, `fileDashboardUi.ts`, `tarotUi.ts`, `assistant.ts`, `ui.ts`):
  - Tách bộ định tuyến lệnh heuristic ra `heuristicCommandRouter.ts` (giảm `assistant.ts` từ 6,489 xuống 5,690 dòng) và bảng Ghi chú & Lịch hẹn ra `stickyNotesUi.ts` (giảm `ui.ts` xuống 7,938 dòng).
  - Tách `fileDashboardUi.ts` và `tarotUi.ts` thành module dynamic `import()` để Vite đóng gói thành chunk nạp lười (`fileDashboardUi` ~3.26 kB, `tarotUi` ~11.41 kB), giữ lightweight `refreshTarotReadyDotOnly()` trong `ui.ts`.

---

## 2. Lộ Trình & Đề Xuất Nâng Cấp Tiếp Theo (Backlog)

1. **Build NSIS Bản Mới Nhất:**
   - Chạy `Set-Location ai-desktop-mate; npm run tauri build -- --bundles nsis` để xuất lại `Duck ai Manager_1.0.0_x64-setup.exe` với toàn bộ nâng cấp mới nhất và `python_embed` đã thu gọn.
2. **Tách Tiếp Các Khối Còn Lớn Trong `assistant.ts` (~6.473 dòng):**
   - Tách `toolDispatcher.ts` (`dispatchAiToolCallInner`) và `fastPathRouter.ts` (`tryZeroLatencyFastPath`, `fallbackHeuristicCommandHandler`) để đưa `assistant.ts` xuống dưới 2.000 dòng.
3. **Chuẩn Hóa Thêm Live Data Skills Trong `skills/search_skills`:**
   - Rà soát chuẩn output JSON sạch & timeout đồng nhất cho `skill_binance_crypto_client.py`, `skill_frankfurter_forex_client.py`, `skill_rss_feed_reader.py`, `skill_github_api_client.py`.
   - Thêm nút **Smoke Check** trong Xưởng Skill để kiểm thử nhanh toàn bộ `safe` skills khả dụng.
4. **Cải Tiến UX Chat Workspace:**
   - Thêm nút **Thử lại / Đổi model** dưới mỗi phản hồi assistant và nút **Sửa nhanh** ở tin nhắn user gần nhất.
   - Bổ sung kiểm tra `Sync-Mode` / hiển thị chỉ báo số lượng token ước lượng cho phiên đang mở.

---

## 3. Quy Chuẩn & Lệnh Kiểm Thử Nhanh

- **Quy tắc giao diện & code:** Tuyệt đối không dùng emoji ở UI, log, code hoặc tài liệu (`AGENTS.md`); dùng icon SVG / Lucide và tiền tố kỹ thuật `[INFO]`, `[SUCCESS]`, `[WARN]`, `[ERROR]`.
- **Frontend Check & Build:**
  `Set-Location ai-desktop-mate; npm run build`
- **Rust Check (tránh khóa target trong workspace):**
  `cargo check --offline --manifest-path ai-desktop-mate/src-tauri/Cargo.toml --target-dir C:/Users/mbw2025/.gemini/antigravity/brain/9de8598c-bc1c-4aa9-85e4-7186af179541/scratch/target_check`
- **Python & `python_embed` Check:**
  `powershell -ExecutionPolicy Bypass -File .\sync_python_libs.ps1 -Target embed -VerifyOnly`
  `.\.venv\Scripts\pytest.exe skills/code_skills -q`
