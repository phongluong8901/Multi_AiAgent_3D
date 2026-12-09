def register_wd4_realtime_ai_web_tools(mcp):
    _items = [
        ("wd4_ai_stream_chat_reader_js", "JS doc luong Streaming Response (ReadableStream) hien chu tung tu cho AI Chat"),
        ("wd4_ai_prompt_chips_ui", "HTML cum goi y prompt nhanh (Starter Prompts) khi khung chat trong"),
        ("wd4_ai_token_counter_js", "JS uoc tinh nhanh so luong token cua o nhap prompt realtime"),
        ("wd4_ai_code_copy_enhancer_js", "JS tu dong gan nut Copy vao moi khoi <pre><code> trong cau tra loi AI"),
        ("wd4_ai_voice_input_speech_js", "JS nhap lieu giong noi dung Web Speech API (SpeechRecognition)"),
        ("wd4_ai_text_to_speech_js", "JS doc cau tra loi bang giong noi dung speechSynthesis"),
        ("wd4_ai_citation_cards_ui", "HTML the hien thi nguon trich dan RAG (title, snippet, link)"),
        ("wd4_ai_model_selector_ui", "HTML dropdown chon model AI kem nhan toc do/chi phi"),
        ("wd4_ai_temperature_slider_ui", "HTML thanh truot chinh Temperature (0.0 - 1.0) va Max Tokens"),
        ("wd4_ai_chat_export_md_js", "JS xuat toan bo lich su hoi thoai AI ra file Markdown tai ve"),
        ("wd4_ai_chat_search_history_js", "JS tim kiem nhanh tin nhan trong lich su hoi thoai"),
        ("wd4_ai_stop_generation_btn_js", "JS nut Dung sinh chu (AbortController.abort()) khi AI dang tra loi"),
        ("wd4_ai_regenerate_reply_js", "JS nut Tao lai cau tra loi (Regenerate) cho tin nhan cuoi"),
        ("wd4_ai_feedback_thumbs_ui", "HTML nut danh gia Huu ich / Chua tot cho phan hoi AI"),
        ("wd4_ai_tool_trace_accordion", "HTML the hien thi chi tiet tool call (Args / Result / Status OK)"),
        ("wd4_ai_file_attach_preview_js", "JS dinh kem file anh/PDF/CSV vao khung chat AI kem preview"),
        ("wd4_ai_system_prompt_editor", "HTML hop thoai chinh sua System Prompt cho tung phien"),
        ("wd4_ai_side_by_side_compare", "HTML giao dien so sanh 2 cau tra loi cua 2 model canh nhau"),
        ("wd4_ai_cost_estimator_bar", "HTML thanh tinh chi phi USD uoc tinh theo input/output tokens"),
        ("wd4_ai_typing_indicator_css", "CSS hieu ung 3 cham dang soan tin cho chat realtime"),
        ("wd4_ai_ws_presence_bar_js", "JS hien thi danh sach nguoi dang online qua WebSocket"),
        ("wd4_ai_ws_heartbeat_ping_js", "JS gui ping dinh ky giu ket noi WebSocket khong bi ngat"),
        ("wd4_ai_sse_progress_bar_js", "JS cap nhat thanh tien do % tac vu dai qua Server-Sent Events"),
        ("wd4_ai_job_poller_backoff_js", "JS hoi trang thai background job theo chu ky tang dan"),
        ("wd4_ai_live_log_tailer_ui", "HTML + JS khung xem log realtime co nut Pause & Auto-scroll"),
        ("wd4_ai_realtime_kpi_ticker_js", "JS cap nhat so lieu KPI muot ma (count-up animation)"),
        ("wd4_ai_broadcast_channel_js", "JS dong bo trang thai dang nhap/gio hang giua nhieu tab bang BroadcastChannel"),
        ("wd4_ai_web_worker_offload_js", "JS chay tac vu nang (loc/tinh toan) trong Web Worker khong treo UI"),
        ("wd4_ai_indexeddb_kv_store_js", "JS luu tru du lieu lon (>5MB) tren trinh duyet bang IndexedDB"),
        ("wd4_ai_clipboard_image_paste", "JS bat su kien Ctrl+V dan anh chup man hinh vao khung chat"),
        ("wd4_ai_drag_drop_chat_files", "JS keo tha file vao cua so chat de tai len"),
        ("wd4_ai_markdown_table_css", "CSS dinh dang bang Markdown gon dep trong bong bong chat"),
        ("wd4_ai_latex_escape_helper_js", "JS bao ve bieu thuc toan hoc khoi bi bo parse Markdown pha hong"),
        ("wd4_ai_json_viewer_tree_js", "JS hien thi du lieu JSON dang cay thu gon/mo rong"),
        ("wd4_ai_diff_viewer_inline_js", "JS hien thi so sanh code truoc/sau (xanh/do) tren Web UI"),
        ("wd4_ai_prompt_library_modal", "HTML thu vien luu va chon lai cac mau prompt hay dung"),
        ("wd4_ai_chat_folder_sidebar", "HTML sidebar chia nhom cuoc tro chuyen theo thu muc/tag"),
        ("wd4_ai_auto_title_chat_js", "JS tu dong dat tieu de cuoc tro chuyen tu 8 tu dau cua cau hoi"),
        ("wd4_ai_rate_limit_banner_js", "JS hien thanh dem nguoc thu lai khi gap loi 429 Too Many Requests"),
        ("wd4_ai_offline_banner_ui", "HTML thanh canh bao mat ket noi mang tu dong an/hien"),
        ("wd4_ai_fastapi_sse_llm_stub", "FastAPI endpoint streaming tung chunk text qua EventSource"),
        ("wd4_ai_fastapi_ws_chat_stub", "FastAPI WebSocket endpoint chat hai chieu co room"),
        ("wd4_ai_fastapi_job_status_api", "FastAPI POST /jobs + GET /jobs/{id} theo doi tac vu nen"),
        ("wd4_ai_fastapi_rag_search_api", "FastAPI endpoint /api/search tra ve top chunks + citations"),
        ("wd4_ai_fastapi_token_usage_mw", "FastAPI middleware ghi nhan thong ke luot goi & latency AI"),
        ("wd4_ai_nextjs_stream_route", "Next.js Route Handler streaming text response bang TransformStream"),
        ("wd4_ai_react_chat_hook_ts", "React hook useStreamingChat quan ly messages/streaming/abort"),
        ("wd4_ai_react_scroll_bottom", "React hook tu dong cuon xuong cuoi khung chat khi co tin moi"),
        ("wd4_ai_react_command_k_ai", "React Command Palette tich hop hoi AI nhanh bang Ctrl+K"),
        ("wd4_ai_eval_scorecard_ui", "HTML bang cham diem danh gia chat luong output AI (Accuracy/Latency/Cost)"),
    ]
    for fn_name, desc in _items:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"// {n}: {d}\nexport const {n}_info = {repr(d)};"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Realtime & AI Web App: {desc}."
        mcp.tool()(f)
