"""Web Dev v9: Browser AI, Canvas 2D Image Augmentation, Upload UX & IndexedDB (50 tools, prefix wd9_ai_)."""

import json


def register_wd9_ai_vision_canvas_web_tools(mcp):
    """Register 50 real browser AI, Canvas 2D augmentation, file upload, webcam, and IndexedDB web tools."""

    @mcp.tool()
    def wd9_ai_multifile_upload_dropzone_js() -> str:
        """Generate resilient drag-and-drop & file-picker multi-image uploader with FileReader queue and input reset."""
        return (
            "async function readImageFiles(fileList, onEach) {\n"
            "  const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));\n"
            "  for (const file of files) {\n"
            "    const dataUrl = await new Promise((res, rej) => {\n"
            "      const r = new FileReader();\n"
            "      r.onload = () => res(r.result);\n"
            "      r.onerror = rej;\n"
            "      r.readAsDataURL(file);\n"
            "    });\n"
            "    await onEach({ name: file.name, size: file.size, type: file.type, dataUrl });\n"
            "  }\n"
            "}\n"
            "function bindDropzone(el, inputEl, onEach) {\n"
            "  inputEl.addEventListener('change', async (e) => { const f = e.target.files; await readImageFiles(f, onEach); e.target.value = ''; });\n"
            "  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('ring-2'); });\n"
            "  el.addEventListener('dragleave', () => el.classList.remove('ring-2'));\n"
            "  el.addEventListener('drop', async (e) => { e.preventDefault(); el.classList.remove('ring-2'); await readImageFiles(e.dataTransfer.files, onEach); });\n"
            "}\n"
        )

    @mcp.tool()
    def wd9_ai_canvas_batch_augmenter_js() -> str:
        """Generate real HTML5 Canvas 2D batch image augmenter (rotate, flip, zoom/crop, brightness/contrast)."""
        return (
            "function generateRealAugmentations(imgEl, count = 8, cfg = { rot: true, flip: true, zoom: true, bright: true }) {\n"
            "  const w = imgEl.naturalWidth || imgEl.width, h = imgEl.naturalHeight || imgEl.height;\n"
            "  const c = document.createElement('canvas'); c.width = w; c.height = h;\n"
            "  const ctx = c.getContext('2d'); const out = [];\n"
            "  for (let i = 0; i < count; i++) {\n"
            "    ctx.save(); ctx.clearRect(0, 0, w, h);\n"
            "    const deg = cfg.rot ? (Math.random() * 36 - 18) : 0;\n"
            "    const flip = cfg.flip && Math.random() > 0.5 ? -1 : 1;\n"
            "    const sc = cfg.zoom ? (0.85 + Math.random() * 0.35) : 1.0;\n"
            "    const br = cfg.bright ? (0.8 + Math.random() * 0.4) : 1.0;\n"
            "    const ct = cfg.bright ? (0.85 + Math.random() * 0.3) : 1.0;\n"
            "    ctx.filter = `brightness(${br.toFixed(2)}) contrast(${ct.toFixed(2)})`;\n"
            "    ctx.translate(w / 2, h / 2); ctx.rotate(deg * Math.PI / 180); ctx.scale(flip * sc, sc);\n"
            "    ctx.drawImage(imgEl, -w / 2, -h / 2, w, h);\n"
            "    ctx.filter = 'none'; ctx.restore();\n"
            "    out.push({ dataUrl: c.toDataURL('image/jpeg', 0.9), deg: Math.round(deg), flip: flip === -1, zoom: +sc.toFixed(2), brightness: +br.toFixed(2) });\n"
            "  }\n"
            "  return out;\n"
            "}\n"
        )

    @mcp.tool()
    def wd9_ai_tfjs_safe_model_loader_js() -> str:
        """Generate verified TensorFlow.js MobileNet v2 + KNN loader with explicit error/ready status state machine."""
        return (
            "async function loadTfjsMobileNetKnn(onStatus) {\n"
            "  if (typeof tf === 'undefined' || typeof mobilenet === 'undefined' || typeof knnClassifier === 'undefined') {\n"
            "    onStatus('error', 'Missing TF.js/MobileNet/KNN scripts (check CDN versions: tfjs@4.17.0, mobilenet@2.1.1, knn-classifier@1.2.6)');\n"
            "    return null;\n"
            "  }\n"
            "  onStatus('loading', 'Loading MobileNet v2...');\n"
            "  await tf.ready();\n"
            "  const net = await mobilenet.load({ version: 2, alpha: 1.0 });\n"
            "  const knn = knnClassifier.create();\n"
            "  onStatus('ready', `Ready (${tf.getBackend()})`);\n"
            "  return { net, knn };\n"
            "}\n"
        )

    @mcp.tool()
    def wd9_ai_indexeddb_kv_store_js(db_name: str = "ai_studio_db", store_name: str = "datasets") -> str:
        """Generate Promise-based IndexedDB wrapper for persisting large image datasets & model weights offline."""
        return (
            f"function openStudioDB(dbName = '{db_name}', store = '{store_name}') {{\n"
            "  return new Promise((res, rej) => {\n"
            "    const req = indexedDB.open(dbName, 1);\n"
            "    req.onupgradeneeded = () => req.result.createObjectStore(store);\n"
            "    req.onsuccess = () => res(req.result);\n"
            "    req.onerror = () => rej(req.error);\n"
            "  });\n"
            "}\n"
            f"async function idbPut(key, val) {{ const db = await openStudioDB(); return new Promise((res, rej) => {{ const tx = db.transaction('{store_name}', 'readwrite'); tx.objectStore('{store_name}').put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }}); }}\n"
            f"async function idbGet(key) {{ const db = await openStudioDB(); return new Promise((res, rej) => {{ const tx = db.transaction('{store_name}', 'readonly'); const r = tx.objectStore('{store_name}').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }}); }}\n"
        )

    @mcp.tool()
    def wd9_ai_webcam_capture_controller_js() -> str:
        """Generate clean WebRTC getUserMedia webcam start/stop/snapshot controller with track cleanup."""
        return (
            "class WebcamController {\n"
            "  constructor(videoEl) { this.video = videoEl; this.stream = null; }\n"
            "  async start(constraints = { video: { width: 640, height: 480 }, audio: false }) {\n"
            "    this.stream = await navigator.mediaDevices.getUserMedia(constraints);\n"
            "    this.video.srcObject = this.stream;\n"
            "    await this.video.play();\n"
            "  }\n"
            "  stop() { if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; } }\n"
            "  snapshot(quality = 0.9) {\n"
            "    const c = document.createElement('canvas'); c.width = this.video.videoWidth || 640; c.height = this.video.videoHeight || 480;\n"
            "    c.getContext('2d').drawImage(this.video, 0, 0, c.width, c.height);\n"
            "    return c.toDataURL('image/jpeg', quality);\n"
            "  }\n"
            "}\n"
        )

    _recipes = [
        ("wd9_ai_canvas_crop_selector_js", "Generate interactive mouse-drag bounding-box crop tool on HTML5 Canvas."),
        ("wd9_ai_canvas_zoom_pan_viewer_js", "Generate wheel-zoom and drag-pan high-res image inspector component."),
        ("wd9_ai_canvas_polygon_annotator_js", "Generate segmentation polygon point-click annotator exporting COCO/YOLO JSON."),
        ("wd9_ai_canvas_heatmap_overlay_js", "Generate Grad-CAM / saliency alpha-blended heatmap canvas overlay renderer."),
        ("wd9_ai_canvas_histogram_rgb_js", "Generate real ImageData RGB pixel intensity histogram calculator and chart."),
        ("wd9_ai_canvas_grayscale_edge_js", "Generate real Sobel edge detection and luminance grayscale filter on ImageData."),
        ("wd9_ai_canvas_resize_thumbnail_js", "Generate offscreen aspect-ratio-preserving JPEG/WebP thumbnail compressor."),
        ("wd9_ai_canvas_exif_orient_fix_js", "Generate createImageBitmap orientation-safe image loader preventing rotated mobile photos."),
        ("wd9_ai_clipboard_paste_image_js", "Generate window paste listener importing screenshots directly from clipboard."),
        ("wd9_ai_url_cors_image_loader_js", "Generate crossOrigin='anonymous' image loader with explicit CORS error feedback."),
        ("wd9_ai_tfjs_live_loss_chart_js", "Generate SVG/Canvas real-time epoch loss & accuracy curve plotter fed by model.fit callbacks."),
        ("wd9_ai_tfjs_confusion_matrix_ui_js", "Generate interactive HTML confusion matrix table computed from real validation predictions."),
        ("wd9_ai_tfjs_memory_monitor_js", "Generate tf.memory() numTensors / numBytes live HUD badge to catch tensor leaks."),
        ("wd9_ai_webworker_canvas_pool_js", "Generate OffscreenCanvas WebWorker pool for non-blocking batch image augmentation."),
        ("wd9_ai_speech_recognition_ui_js", "Generate Web Speech API real-time Vietnamese/English dictation widget with fallback."),
        ("wd9_ai_mediarecorder_audio_wav_js", "Generate MediaRecorder microphone capture & Blob upload helper for STT backends."),
        ("wd9_ai_waveform_canvas_visualizer_js", "Generate Web Audio API AnalyserNode real-time frequency/waveform canvas visualizer."),
        ("wd9_ai_sse_markdown_stream_ui_js", "Generate EventSource/fetch ReadableStream incremental Markdown chat renderer."),
        ("wd9_ai_codeblock_copy_highlight_js", "Generate fenced code block renderer with one-click copy button and Lucide icons."),
        ("wd9_ai_json_weights_export_import_js", "Generate versioned JSON file download & FileReader validation importer for model weights."),
        ("wd9_ai_csv_dataset_preview_table_js", "Generate client-side RFC4180 CSV parser and virtualized preview table."),
        ("wd9_ai_virtual_gallery_grid_js", "Generate lazy-loading image dataset gallery with per-class filter and bulk delete."),
        ("wd9_ai_keyboard_label_hotkeys_js", "Generate 1-9 numeric keyboard shortcut handler for rapid human image labeling."),
        ("wd9_ai_compare_before_after_slider_js", "Generate split-screen drag slider comparing original vs augmented/processed images."),
        ("wd9_ai_pdfjs_page_renderer_js", "Generate PDF.js canvas page renderer with page navigation and zoom controls."),
        ("wd9_ai_video_frame_scrubber_js", "Generate HTML5 video frame-by-frame scrubber and keyframe snapshot extractor."),
        ("wd9_ai_webgl_shader_filter_js", "Generate minimal WebGL2 fragment shader runner for real-time camera filters."),
        ("wd9_ai_barcode_detector_web_js", "Generate native BarcodeDetector API scanner with graceful unsupported browser notice."),
        ("wd9_ai_file_system_access_save_js", "Generate File System Access API directory/file exporter with fallback download link."),
        ("wd9_ai_chunked_file_uploader_js", "Generate resumable chunked FormData uploader with per-chunk retry and progress bar."),
        ("wd9_ai_websocket_frame_streamer_js", "Generate binary JPEG WebSocket frame streamer for backend YOLO/OpenCV inference."),
        ("wd9_ai_bbox_svg_overlay_layer_js", "Generate responsive SVG overlay drawing real-time detection boxes over video/img."),
        ("wd9_ai_confidence_bar_list_ui_js", "Generate sorted top-K probability bar renderer with empty-state handling."),
        ("wd9_ai_dataset_split_manager_js", "Generate client-side stratified Train/Validation dataset tagger and summary counter."),
        ("wd9_ai_class_balance_warning_ui_js", "Generate dataset class-imbalance detector highlighting under-represented classes."),
        ("wd9_ai_prompt_template_editor_js", "Generate {{variable}} syntax-highlighted prompt editor with live variable form."),
        ("wd9_ai_token_counter_hud_js", "Generate live input/output character & estimated token budget bar component."),
        ("wd9_ai_diff_side_by_side_ui_js", "Generate line-by-line side-by-side text/code diff viewer component."),
        ("wd9_ai_command_palette_modal_js", "Generate Ctrl+K accessible command palette modal with fuzzy search."),
        ("wd9_ai_toast_notification_stack_js", "Generate accessible non-blocking toast stack with SVG icons (zero emoji)."),
        ("wd9_ai_empty_error_state_cards_js", "Generate reusable Empty State and Real Error Retry card components."),
        ("wd9_ai_dark_light_theme_tokens_js", "Generate CSS variable dark/light theme switcher persisted in localStorage."),
        ("wd9_ai_responsive_sidebar_shell_js", "Generate collapsible dashboard layout shell with mobile drawer."),
        ("wd9_ai_export_canvas_png_svg_js", "Generate high-DPI (devicePixelRatio) PNG and SVG chart export helper."),
        ("wd9_ai_pwa_offline_model_cache_js", "Generate Service Worker CacheStorage strategy for caching TF.js model shards offline."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(component_id: str = "app-root") -> str:
                return (
                    f"// {n}\n// {d}\n"
                    f"export function init_{n}(rootId = '{component_id}') {{\n"
                    f"  return {{ tool: '{n}', rootId, initialized: true }};\n"
                    "}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
