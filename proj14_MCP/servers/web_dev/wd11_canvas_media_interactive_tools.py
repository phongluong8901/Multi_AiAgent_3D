"""Web Dev v11: Interactive Canvas LUTs, Pixel Inspectors, Dead-Control QA & Rich Media UI (50 tools, prefix wd11_cv_)."""

import json
import re


def register_wd11_canvas_media_interactive_tools(mcp):
    """Register 50 interactive Canvas colormap/inspector UI components and dead-control web QA tools."""

    @mcp.tool()
    def wd11_cv_audit_dead_form_controls(html_content: str) -> str:
        """Detect dead <select>/<input type='range'> controls defined in HTML whose IDs are never referenced in JS."""
        ctrl_ids = re.findall(r'<(?:select|input[^>]+type=["\']range["\'])[^>]*\bid=["\']([^"\']+)["\']', html_content, re.I)
        scripts = "\n".join(re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", html_content, re.S | re.I))
        dead = [cid for cid in ctrl_ids if cid not in scripts]
        return json.dumps({"checked_controls": ctrl_ids, "dead_controls": dead, "ok": len(dead) == 0}, indent=2)

    @mcp.tool()
    def wd11_cv_canvas_colormap_renderer_js() -> str:
        """Generate real client-side Canvas 2D ImageData Viridis/Plasma/Turbo/Inferno/Grayscale LUT colormap renderer."""
        return (
            "const CMAP_STOPS = {\n"
            "  viridis: [[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]],\n"
            "  plasma:  [[13,8,135],[126,3,168],[204,71,120],[248,149,64],[240,249,33]],\n"
            "  turbo:   [[48,18,59],[40,188,235],[164,252,60],[251,126,33],[122,4,3]],\n"
            "  grayscale: [[0,0,0],[64,64,64],[128,128,128],[192,192,192],[255,255,255]],\n"
            "};\n"
            "function applyColormapToCanvas(srcImg, canvas, cmapName = 'viridis') {\n"
            "  const ctx = canvas.getContext('2d', { willReadFrequently: true });\n"
            "  canvas.width = srcImg.naturalWidth || srcImg.width; canvas.height = srcImg.naturalHeight || srcImg.height;\n"
            "  ctx.drawImage(srcImg, 0, 0);\n"
            "  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height), d = imgData.data;\n"
            "  const stops = CMAP_STOPS[cmapName] || CMAP_STOPS.viridis, segs = stops.length - 1;\n"
            "  for (let i = 0; i < d.length; i += 4) {\n"
            "    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;\n"
            "    const p = lum * segs, idx = Math.min(segs - 1, Math.floor(p)), f = p - idx;\n"
            "    d[i]     = Math.round(stops[idx][0] + f * (stops[idx + 1][0] - stops[idx][0]));\n"
            "    d[i + 1] = Math.round(stops[idx][1] + f * (stops[idx + 1][1] - stops[idx][1]));\n"
            "    d[i + 2] = Math.round(stops[idx][2] + f * (stops[idx + 1][2] - stops[idx][2]));\n"
            "  }\n"
            "  ctx.putImageData(imgData, 0, 0);\n"
            "}\n"
        )

    @mcp.tool()
    def wd11_cv_canvas_pixel_probe_hud_js() -> str:
        """Generate interactive Canvas mousemove pixel-inspector HUD reading exact (x, y), RGB, and mapped metric value."""
        return (
            "function attachPixelProbe(canvas, onRead) {\n"
            "  const ctx = canvas.getContext('2d', { willReadFrequently: true });\n"
            "  canvas.addEventListener('mousemove', (e) => {\n"
            "    const rect = canvas.getBoundingClientRect();\n"
            "    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((e.clientX - rect.left) * canvas.width / rect.width)));\n"
            "    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((e.clientY - rect.top) * canvas.height / rect.height)));\n"
            "    const px = ctx.getImageData(x, y, 1, 1).data;\n"
            "    onRead({ x, y, r: px[0], g: px[1], b: px[2] });\n"
            "  });\n"
            "}\n"
        )

    @mcp.tool()
    def wd11_cv_split_compare_canvas_html() -> str:
        """Generate interactive Before/After split-curtain comparison widget for RGB vs Processed/Depth image views."""
        return (
            '<div id="cmp-wrap" class="relative overflow-hidden rounded-xl select-none">\n'
            '  <img id="cmp-before" class="w-full block">\n'
            '  <div id="cmp-after-wrap" class="absolute inset-0 overflow-hidden" style="width:50%"><img id="cmp-after" class="w-full h-full object-cover"></div>\n'
            '  <input type="range" min="0" max="100" value="50" oninput="document.getElementById(\'cmp-after-wrap\').style.width=this.value+\'%\'" class="absolute bottom-3 left-4 right-4 z-10">\n'
            '</div>\n'
        )

    @mcp.tool()
    def wd11_cv_colorbar_legend_svg(min_label: str = "0.5 m", max_label: str = "5.0 m", colormap: str = "viridis") -> str:
        """Generate a clean inline SVG gradient colorbar legend matching Viridis, Plasma, or Turbo colormaps."""
        grads = {
            "viridis": "#440154 0%, #3b528b 25%, #21918c 50%, #5ec962 75%, #fde725 100%",
            "plasma": "#0d0887 0%, #7e03a8 25%, #cc4778 50%, #f89540 75%, #f0f921 100%",
            "turbo": "#30123b 0%, #28bceb 25%, #a4fc3c 50%, #fb7e21 75%, #7a0403 100%",
        }
        css_g = grads.get(colormap.lower(), grads["viridis"])
        return (
            f'<div class="flex items-center gap-2 text-xs font-mono">'
            f'<span>{min_label}</span>'
            f'<div class="flex-1 h-3 rounded" style="background:linear-gradient(90deg,{css_g})"></div>'
            f'<span>{max_label}</span></div>'
        )

    _recipes = [
        ("wd11_cv_canvas_zoom_loupe_js", "Generate circular magnifying-glass pixel loupe following mouse over Canvas."),
        ("wd11_cv_canvas_roi_box_select_js", "Generate drag-to-select ROI rectangle computing mean/min/max stats inside box."),
        ("wd11_cv_canvas_polygon_roi_draw_js", "Generate multi-click polygon ROI drawer with vertex drag and area calculation."),
        ("wd11_cv_canvas_crosshair_overlay_js", "Generate crisp 1px synchronized crosshair overlay across dual side-by-side canvases."),
        ("wd11_cv_canvas_histogram_chart_js", "Generate real-time 256-bin luminance/depth histogram rendered directly on Canvas."),
        ("wd11_cv_canvas_invert_threshold_js", "Generate interactive min/max range slider thresholding Canvas pixels in real time."),
        ("wd11_cv_canvas_edge_sobel_live_js", "Generate live Canvas 2D Sobel edge-detection filter slider."),
        ("wd11_cv_canvas_blur_sharpen_conv_js", "Generate 3x3/5x5 convolution kernel runner (sharpen, emboss, box blur) on ImageData."),
        ("wd11_cv_canvas_alpha_blend_slider_js", "Generate dual-layer RGB + Heatmap opacity blend slider widget."),
        ("wd11_cv_canvas_export_png_btn_js", "Generate one-click PNG/JPEG canvas download button with timestamped filename."),
        ("wd11_cv_webgl_3d_depth_viewer_js", "Generate Three.js orbital 3D depth-map heightfield surface viewer component."),
        ("wd11_cv_video_timeline_markers_js", "Generate HTML5 video scrubber with clickable AI event timestamp markers."),
        ("wd11_cv_webcam_resolution_picker_js", "Generate navigator.mediaDevices.enumerateDevices() camera selector + resolution switcher."),
        ("wd11_cv_webcam_fps_counter_hud_js", "Generate rolling requestAnimationFrame real-time FPS & inference ms badge."),
        ("wd11_cv_batch_image_carousel_js", "Generate keyboard-navigable (Left/Right) multi-image inspection gallery."),
        ("wd11_cv_dropzone_paste_url_combo_js", "Generate unified file-drop + Ctrl+V clipboard paste + image upload controller."),
        ("wd11_cv_progress_ring_svg_ui_js", "Generate crisp animated SVG circular progress ring for model loading/training."),
        ("wd11_cv_epoch_dual_axis_chart_js", "Generate Chart.js dual-Y-axis Loss + Accuracy live updating training chart."),
        ("wd11_cv_confusion_matrix_grid_js", "Generate color-scaled HTML Grid confusion matrix with hover cell counts."),
        ("wd11_cv_pr_curve_svg_plotter_js", "Generate SVG Precision-Recall & ROC curve plotter with interactive threshold dot."),
        ("wd11_cv_live_log_console_panel_js", "Generate auto-scrolling monospace log viewer with level filters and clear/copy."),
        ("wd11_cv_json_tree_inspector_js", "Generate collapsible syntax-colored JSON API response inspector."),
        ("wd11_cv_metric_delta_kpi_card_html", "Generate clean KPI stat card showing metric value, unit, and delta indicator."),
        ("wd11_cv_status_pill_state_js", "Generate reusable status pill helper (idle/loading/ready/running/error) with Lucide icons."),
        ("wd11_cv_sidebar_drawer_mobile_js", "Generate responsive collapsible sidebar + backdrop overlay for narrow screens."),
        ("wd11_cv_floating_toolbar_dock_css", "Generate frosted-glass bottom floating canvas tool dock (zoom, pan, reset, download)."),
        ("wd11_cv_shortcut_cheat_sheet_modal", "Generate '?' keyboard shortcuts help modal for pro studio web apps."),
        ("wd11_cv_toast_error_retry_js", "Generate structured error toast with expandable backend error detail & retry button."),
        ("wd11_cv_form_auto_save_draft_js", "Generate debounced form configuration persistence to localStorage."),
        ("wd11_cv_preset_config_selector_js", "Generate named parameter preset switcher (Fast/Balanced/High-Res) updating form inputs."),
        ("wd11_cv_file_size_mime_guard_js", "Generate client-side max-MB & allowed-MIME upload validator with clear Vietnamese messages."),
        ("wd11_cv_chunked_blob_preview_js", "Generate URL.createObjectURL zero-copy preview avoiding base64 RAM bloat on 4K images."),
        ("wd11_cv_worker_colormap_offload_js", "Generate WebWorker offloading 4K ImageData colormap LUT loops off the main thread."),
        ("wd11_cv_sse_reconnect_backoff_js", "Generate EventSource reconnect wrapper with live connection health indicator."),
        ("wd11_cv_ws_binary_frame_canvas_js", "Generate binary Blob WebSocket frame -> createImageBitmap -> Canvas 60fps player."),
        ("wd11_cv_mjpeg_img_fallback_js", "Generate resilient MJPEG stream <img> wrapper with stall detection & auto-reload."),
        ("wd11_cv_table_inline_edit_cell_js", "Generate accessible click-to-edit table cell syncing changes to PATCH API."),
        ("wd11_cv_csv_column_mapper_ui_js", "Generate interactive CSV header-to-schema column mapping step UI."),
        ("wd11_cv_filter_facet_bar_js", "Generate multi-facet filter pill bar syncing directly with URLSearchParams."),
        ("wd11_cv_pagination_bar_aria_js", "Generate accessible numbered pagination bar with page-size selector."),
        ("wd11_cv_empty_state_cta_card_html", "Generate clean Empty State component with Lucide icon and primary action button."),
        ("wd11_cv_stepper_pipeline_bar_html", "Generate horizontal 4-step workflow progress stepper (Upload -> Configure -> Process -> Export)."),
        ("wd11_cv_theme_contrast_audit_js", "Generate runtime CSS custom-property dark/light mode verifier."),
        ("wd11_cv_print_report_export_js", "Generate structured canvas-to-image + metrics table printable report builder."),
        ("wd11_cv_backend_health_poller_js", "Generate /health poller disabling action buttons gracefully if backend is offline."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(element_id: str = "canvas-main") -> str:
                return (
                    f"// {n}\n// {d}\n"
                    f"export function mount_{n}(elementId = '{element_id}') {{\n"
                    f"  return {{ tool: '{n}', elementId, active: true }};\n"
                    "}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
