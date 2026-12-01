# Proj12 — Kiến Trúc & Danh Mục Tính Năng Chat Hiện Có

Tài liệu này tổng hợp toàn bộ hệ thống chat, vòng lặp suy luận AI (ReAct), bộ nhớ nhận thức (Cognitive Memory OS), định tuyến LLM (9Router), kho 209+ kỹ năng Python (Skill Pack Adapter) và giao diện Workspace Chat của `proj12_ai_chracter_use_skills` để dễ dàng bảo trì và nâng cấp về sau.

---

## 1. Sơ Đồ Luồng Xử Lý Một Lượt Chat (End-to-End Pipeline)

```mermaid
flowchart TD
    U["Người dùng nhập tin nhắn (Bubble / Workspace Chat)"] --> FP{"Zero-Latency Fast-Path (<= 5ms)?"}
    FP -->|Khớp lệnh tức thì| FA["Thực thi trực tiếp (mở file/app, cửa sổ, 3D, RAM/CPU, mạng)"]
    FP -->|Cần AI suy luận| CTX["Thu thập ngữ cảnh song song (Promise.all)"]

    CTX --> M1["Cognitive Memory OS (SQLite WAL): Hybrid Semantic Facts + Rules + Playbooks + Faint Cross-Session Memory"]
    CTX --> M2["Skill Pack Router (Rust): Sub-Goal Split + BM25 + 128-dim Cosine + OS-Affinity + Schema Slicing"]
    CTX --> M3["Context Compactor (TS): Jaccard Topic Clustering + Tool Trace Sanitizer"]

    M1 & M2 & M3 --> LOOP["Multi-Step ReAct Loop (tối đa 5 bước)"]

    subgraph REACT["Vòng Lặp Suy Luận Đa Bước (assistant.ts + llm_router.rs)"]
        LOOP --> LLM["ask_9router_agent: WinHTTP Keep-Alive + SSE Streaming + Native Function Calling + Vision"]
        LLM -->|"Có tool_calls (Native hoặc [TOOL:...])"| DISP{"Phân loại Tool"}
        DISP -->|"Dữ liệu / Pack Skill / discover_tools"| PAR["Chạy song song Promise.all (0ms delay)"]
        DISP -->|"3D Animation / Cửa sổ Win32"| SEQ["Chạy tuần tự (450ms spacing)"]
        PAR --> CACHE{"SQLite TTL Tool Cache?"}
        CACHE -->|Hit 0ms| OBS["Tổng hợp Observation + Ảnh Vision PNG"]
        CACHE -->|Miss| WARM["Python Warm Worker Daemon (tự tắt sau 5p idle)"]
        WARM --> OBS
        SEQ --> OBS
        OBS -->|"Lỗi >= 2 lần liên tiếp"| ESC["Mid-Turn Escalation (gemini-2.5-flash) + Nạp Backup Tools"]
        ESC --> LOOP
        OBS -->|"Đẩy kết quả thật + ảnh PNG quay lại LLM"| LOOP
        LLM -->|"Không có tool_calls"| VER{"Self-Verification Honesty Check"}
        VER -->|"Phát hiện nói xuông chưa gọi tool"| LOOP
        VER -->|"Hợp lệ"| DONE["Tổng hợp câu trả lời cuối + Gợi ý SkillEvolver (nếu thiếu tool)"]
    end

    DONE --> UI["Hiển thị Speech Bubble + Workspace Chat (GFM Table, Lightbox PNG, Trace, Auto-Heal, Auto-Birth)"]
    DONE --> LEARN["Học ngầm sau lượt: cog_learn_from_turn + SQLite Session + TTS"]
```

---

## 2. Danh Mục Toàn Bộ Tính Năng Chat Hiện Có

### 2.1. Tầng Điều Phối Hội Thoại & Suy Luận ([assistant.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/backend/assistant.ts))
- **Zero-Latency Fast-Path (`tryZeroLatencyFastPath`)**: Phản hồi dưới 5ms không cần gọi LLM cho các lệnh quen thuộc: mở file/app, điều khiển cửa sổ (chia đôi, xếp lưới, thu nhỏ), dọn RAM, kiểm tra CPU/mạng/port/git, thời tiết, tin tức, động tác 3D.
- **Multi-Step ReAct Agent Loop (`MAX_REACT_STEPS = 5`)**:
  - Chạy tối đa 5 vòng lặp gọi LLM -> thực thi tool -> đưa kết quả thật (`[TOOL_RESULT ...]`) quay lại cho LLM phân tích, lập bảng Markdown hoặc tự quyết định bước tiếp theo.
  - Hỗ trợ mở khóa công cụ động giữa lượt thông qua `discover_tools` (tự động nạp schema tool mới vào `activeToolDecls` cho bước kế tiếp).
- **Native Function Calling + Fallback Text-Tag**:
  - Chuyển đổi các skill được định tuyến sang JSON Schema chuẩn (`buildNativeToolDecls`) truyền trực tiếp vào Gemini `function_declarations` và OpenAI-compatible `tools`.
  - Vẫn giữ bộ parse `[TOOL:name:{...}]` làm fallback cho model local Ollama hoặc provider không hỗ trợ native tools.
- **Self-Verification Retry Thật (`verifyActionHonesty`)**:
  - Khi phát hiện câu trả lời khẳng định "đã thực hiện xong" nhưng thực tế chưa gọi công cụ nào, vòng lặp tự tiêm nhắc nhở `[SYSTEM SELF-VERIFY]` và ép LLM gọi tool thật.
- **Mid-Turn Model Escalation & Fail-to-Backup**:
  - Theo dõi số lần lỗi tool liên tiếp trong cùng lượt; nếu lỗi `>= 2` lần sẽ tự nâng model ưu tiên lên `gemini-2.5-flash` và định tuyến thêm tool dự phòng cùng lĩnh vực.
- **Multimodal Vision Feedback**:
  - Khi bất kỳ skill nào tạo ra ảnh mới (`.png`, `.jpg`, `.webp` như biểu đồ hoặc ảnh chụp màn hình), đường dẫn ảnh được đẩy qua `pendingVisionPaths` vào `ask_9router_agent` ở bước tiếp theo để Gemini trực tiếp quan sát hình ảnh và phân tích.
- **Chạy Song Song & Giảm Độ Trễ Prompt**:
  - Tách riêng batch tool dữ liệu (`pack_skill`, `discover_tools`, tra cứu) chạy song song qua `Promise.all` (0ms delay), chỉ giữ độ trễ ngắn `450ms` cho tool hiệu ứng 3D/cửa sổ.
  - Cắt gọn `DESKTOP_TOOLSET_PROMPT` theo ngữ cảnh (`buildContextualDesktopPrompt`), bỏ chặn Ollama embedding khi chạy tuyến Cloud, giới hạn `thinkingBudget` hợp lý.
- **Context Compactor ([contextCompactor.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/backend/contextCompactor.ts))**:
  - Gom cụm lịch sử chat theo chủ đề bằng Jaccard (`buildCompactedHistoryWindow`), loại bỏ log `[Tool trace: ...]` cũ gây nhiễu context.
  - Tự động phát hiện nhu cầu tạo skill mới qua thẻ `[[SUGGEST_SKILL:...]]` hoặc khi không có tool phù hợp (`extractSuggestedSkillFromTurn`).

### 2.2. Tầng Định Tuyến LLM & Giao Vận ([llm_router.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/llm_router.rs))
- **9Router Multi-Provider Rotation**:
  - Hỗ trợ xoay vòng Gemini (đa key), Groq, Cloudflare Workers AI, OpenAI, OpenRouter, DeepSeek và Custom OpenAI-Compatible Endpoint.
  - Tính điểm thích ứng **EWMA Latency + Error Penalty** (`adaptive_score`), tự động áp dụng cooldown khi gặp HTTP 429/503/404, hỗ trợ chiến lược `priority` và `round_robin`.
- **Native WinHTTP Persistent Keep-Alive Client (Zero-Crate)**:
  - Nạp động `winhttp.dll` với một `HINTERNET` session dùng chung, giữ kết nối TCP/TLS Keep-Alive liên tục (không spawn tiến trình `curl.exe` cho từng request), tự fallback sang `curl.exe` nếu `winhttp.dll` không khả dụng.
- **Real-Time SSE Streaming (`ask_9router_agent`)**:
  - Gọi Gemini `:streamGenerateContent?alt=sse` và OpenAI-compatible `"stream": true`, bắn sự kiện `llm_stream_token` về frontend ngay khi từng token tới.
- **Windows DPAPI Secret Vault**:
  - Mã hóa API key (`api_keys.enc.json`) và Web Credentials (`web_vault.enc.json`) bằng `crypt32.dll` (`CryptProtectData` / `CryptUnprotectData`), không lưu plaintext trên đĩa.

### 2.3. Tầng Kho 209+ Skills, Warm Worker & TTL Cache ([skill_pack_adapter.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/skill_pack_adapter.rs))
- **Quản Lý 8 Pack Skills (209+ Tools)**:
  - Tự động quét và cache manifest cho cả `TOOL_SCHEMA`/`execute` và các phương thức Class trong `skills/`.
- **Hybrid BM25 + 128-dim Semantic Cosine Router (`route_entries_bm25`)**:
  - Chia câu hỏi phức tạp thành nhiều sub-goal, chấm điểm kết hợp BM25 IDF + Domain Hints + Vector Cosine 128 chiều có từ điển đồng nghĩa song ngữ Việt–Anh.
  - Tích hợp **OS-Affinity Guard** (ẩn skill Linux khi chạy trên Windows trừ khi có ngữ cảnh Linux/DevOps) và **Intra-Tool Dynamic Schema Slicing** (cắt gọn enum `action` của mega-skill).
- **Persistent Python Warm Worker Daemon (`WARM_PY_WORKER`)**:
  - Giữ một tiến trình Python nóng giao tiếp qua JSON-lines stdin/stdout (redirect stdout của skill sang stderr để chống vỡ JSON), kiểm tra `mtime` file để tự hot-reload module khi mã nguồn thay đổi, tự tắt sau 5 phút nhàn rỗi và tự reset khi gọi `pack_reload_catalog`.
- **SQLite TTL Tool Cache (`tool_result_cache`)**:
  - Tự động cache kết quả các tool đọc dữ liệu tất định (180s cho dữ liệu thời gian thực như thời tiết/giá/tin tức/tìm kiếm, 600s cho tra cứu tĩnh), bỏ qua hoàn toàn các tool ghi/gửi/xóa/thao tác UI.
- **Working Memory Bus (`$mem_N`) & 0ms Fuzzy Parameter Repair**:
  - Lưu output JSON của từng bước vào `$mem_1`, `$mem_2`... để truyền nối tiếp trong pipeline; tự động sửa tên tham số đồng nghĩa (`filepath` -> `path`, `q` -> `query`...) trước khi gọi Python.

### 2.4. Bộ Nhớ Nhận Thức — Cognitive Memory OS ([cognitive_memory.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/cognitive_memory.rs), [memory.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/memory.rs))
- **SQLite WAL Schema**: `cognitive_facts`, `user_fact_history`, `cognitive_rules`, `tool_antipatterns`, `episodic_logs`, `tool_playbooks`, `recent_entities`, `ws_chat_sessions`, `ws_chat_messages`, `tool_result_cache`.
- **Hybrid Semantic Retrieval + Time Decay**:
  - Chấm điểm ký ức kết hợp suy giảm theo thời gian, độ quan trọng, tần suất truy cập, độ trùng từ khóa và Cosine 128 chiều (`embed_text_128`).
- **Cross-Session Faint Memory**:
  - Truy hồi 1–2 mẩu ký ức mờ liên quan nhất từ `episodic_logs` và `ws_chat_messages` của các phiên trước đó (`[FAINT CROSS-SESSION MEMORY]`).
- **0-API Auto-Profile & Implicit Habit Miner (`cog_learn_from_turn`)**:
  - Tự rút trích tên, thành phố, tech stack, quy tắc ứng xử ("lần sau nhớ...") và ghi nhận mâu thuẫn vào `user_fact_history` không tốn API call.
- **Sleep Cycle Consolidation (`cog_consolidate_sleep`)**:
  - Tự động kích hoạt khi nhân vật vịt vào chế độ `SLEEP` ([physics.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/physics/physics.ts)), gom log thành `tool_playbooks` bền vững và dọn log quá 14 ngày.
- **Cloud Hub 2-Way Sync**: Đồng bộ facts/rules/playbooks lên MongoDB qua `cloud_sync_cognitive_memory` (đã lọc sạch mọi chuỗi nhạy cảm/secret).

### 2.5. Tự Đẻ / Tự Vá Tool & Giao Diện Workspace Chat 2-Tab
- **SkillEvolver Bridge ([skill_evolver_bridge.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/skill_evolver_bridge.rs))**:
  - Kết nối trực tiếp `agent_runtime/skill_evolver.py` với `RouterBackedEvolver` (tiêm key đã giải mã từ DPAPI Vault).
  - Quy trình 2 vai Coder/Fixer + AST Gate + Pytest + Live Smoke Probe + quản lý phiên bản `v1/v2/v3` + Hot-Reload kho skill.
- **Workspace Chat Modal & Lightbox ([workspaceChatModal.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/frontend/components/workspaceChatModal.ts), [workspaceChatUi.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/frontend/features/workspaceChatUi.ts))**:
  - **Tab 1 (Hội thoại & Thư viện Output)**: Sidebar quản lý nhiều phiên chat SQLite, danh sách file `outputs/`, render Markdown + bảng GFM có nút Zoom & xuất CSV/TSV, hiển thị ảnh inline + Lightbox phóng to, khối `[TRACE]` có nút **Tự vá (Auto-Heal)** và **Mở sửa ở Tab 2**, thẻ `[ĐỀ XUẤT TỰ ĐẺ SKILL MỚI]` có nút **Tự đẻ & Thử lại 1 chạm**, ô phản hồi thói quen trực tiếp.
  - **Tab 2 (Skill Studio / SkillEvolver)**: Duyệt/chỉnh sửa mã nguồn Python & Pytest, chuyển đổi phiên bản `v1/v2/v3`, kích hoạt tiến hóa skill và nạp nóng tức thì.

---

## 3. Bảng Tra Cứu Tauri Commands Cốt Lõi Cho Chat

| Nhóm | Tauri Commands | File Backend |
| :--- | :--- | :--- |
| **LLM & 9Router** | `ask_9router_agent`, `ask_9router`, `router_get_status`, `router_add_api_keys`, `router_delete_api_key`, `router_set_strategy`, `router_test_api_key`, `ask_ollama_stream` | [llm_router.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/llm_router.rs), [llm.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/llm.rs) |
| **Skill Pack & Warm Worker** | `pack_route_skills`, `pack_execute_skill`, `pack_execute_pipeline`, `pack_get_catalog`, `pack_reload_catalog` | [skill_pack_adapter.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/skill_pack_adapter.rs) |
| **Cognitive Memory & Sessions** | `cog_build_context`, `cog_learn_from_turn`, `cog_upsert_fact`, `cog_delete_fact`, `cog_upsert_rule`, `cog_record_tool_outcome`, `cog_consolidate_sleep`, `ws_session_list`, `ws_session_create`, `ws_session_load`, `ws_session_append`, `ws_session_delete` | [cognitive_memory.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/cognitive_memory.rs) |
| **SkillEvolver & Outputs** | `evolver_list_skills`, `evolver_get_skill_source`, `evolver_evolve_skill`, `evolver_manual_save`, `evolver_activate_version`, `evolver_delete_skill`, `workspace_list_outputs`, `workspace_read_image_data_url`, `workspace_open_output_file` | [skill_evolver_bridge.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/skill_evolver_bridge.rs) |

---

## 4. Hướng Dẫn Mở Rộng & Nâng Cấp Sau Này

1. **Thêm Skill mới vào hệ thống**:
   - Tạo nhanh bằng nút **Tự đẻ Skill** trong Tab 1/Tab 2 của Workspace Chat, hoặc thêm file `skill_<name>.py` (có `TOOL_SCHEMA` + `execute(**kwargs)`) vào `skills/auto_skills/` rồi gọi `pack_reload_catalog`. Warm Worker tự phát hiện `mtime` mới mà không cần khởi động lại app.
2. **Nâng cấp Vector Embeddings sang Model Embedding chuyên sâu (nếu cần)**:
   - Hiện tại `embed_text_128` trong [cognitive_memory.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/cognitive_memory.rs) chạy 0ms/0-API-cost. Nếu muốn bổ sung embedding neural từ Gemini `text-embedding-004` hoặc ONNX local, chỉ cần mở rộng bảng từ khóa `SEMANTIC_CONCEPT_CLUSTERS` hoặc thêm hàm tính cosine song song với `embed_text_128`.
3. **Thêm Provider LLM mới vào 9Router**:
   - Đã hỗ trợ sẵn chuẩn OpenAI-compatible qua provider `"custom"` + `base_url` trong Studio 3D -> AI. Nếu provider có định dạng riêng (như Anthropic Messages API), thêm một nhánh mới trong `call_provider_agent_endpoint` tại [llm_router.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/llm_router.rs).
4. **Tinh chỉnh hành vi vòng lặp ReAct**:
   - Điều chỉnh `MAX_REACT_STEPS`, ngưỡng leo thang model (`consecutiveToolFailures >= 2`), hoặc danh sách tool chạy song song (`isParallelSafeTool`) trực tiếp trong `chatWithLocalLlm` tại [assistant.ts](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src/backend/assistant.ts).
5. **Tối ưu thêm cho tác vụ trình duyệt lặp lại (Playwright / CDP)**:
   - Có thể tái sử dụng phiên Chrome Debug đã mở từ `cdp_launch_debug_chrome` ([automation_desktop.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/automation_desktop.rs)) hoặc giữ biến toàn cục `BROWSER_CTX` bên trong `PYTHON_WARM_WORKER` của [skill_pack_adapter.rs](file:///d:/A_Self_Proj/learn_mlflow/proj12_ai_chracter_use_skills/ai-desktop-mate/src-tauri/src/backend/skill_pack_adapter.rs).
