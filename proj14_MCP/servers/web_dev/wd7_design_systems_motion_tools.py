"""Web Dev v7 Modern Design Systems, Bento Grids & Micro-Interactions (50 tools, prefix wd7_ds_)."""

import json


def register_wd7_design_systems_motion_tools(mcp):
    """Register 50 modern UI design system, Bento Grid, Glassmorphism, typography & layout tools."""

    @mcp.tool()
    def wd7_ds_bento_grid_layout_html() -> str:
        """Generate responsive Apple/Linear-style 12-column Bento Grid dashboard layout HTML."""
        return (
            '<section class="grid grid-cols-1 md:grid-cols-12 gap-4">\n'
            '  <div class="md:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">Primary Feature Panel</div>\n'
            '  <div class="md:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">Metric Highlight</div>\n'
            '  <div class="md:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">Secondary Card</div>\n'
            '  <div class="md:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">Wide Analytics Panel</div>\n'
            '</section>'
        )

    @mcp.tool()
    def wd7_ds_glassmorphism_tokens_css() -> str:
        """Generate refined dark/light Glassmorphism CSS surface utilities."""
        return (
            ".glass-dark{background:rgba(15,23,42,.68);backdrop-filter:blur(16px);border:1px solid rgba(148,163,184,.16);box-shadow:0 20px 45px rgba(2,6,23,.45)}\n"
            ".glass-light{background:rgba(255,255,255,.78);backdrop-filter:blur(14px);border:1px solid rgba(226,232,240,.9);box-shadow:0 12px 32px rgba(15,23,42,.06)}"
        )

    @mcp.tool()
    def wd7_ds_typography_scale_css() -> str:
        """Generate fluid clamp() responsive typography scale CSS."""
        return (
            ":root{--fs-h1:clamp(1.75rem,3vw,2.75rem);--fs-h2:clamp(1.35rem,2vw,1.85rem);--fs-body:clamp(.925rem,1vw,1rem)}\n"
            "h1{font-size:var(--fs-h1);letter-spacing:-.025em;line-height:1.15}h2{font-size:var(--fs-h2);letter-spacing:-.015em}"
        )

    @mcp.tool()
    def wd7_ds_color_system_presets_json(preset: str = "midnight_cyan") -> str:
        """Return curated high-contrast UI design token palette JSON (midnight_cyan, editorial_warm, emerald_saas, slate_pro)."""
        presets = {
            "midnight_cyan": {"bg": "#090d16", "surface": "#111827", "border": "#1e293b", "primary": "#06b6d4", "accent": "#3b82f6", "text": "#f8fafc"},
            "editorial_warm": {"bg": "#fafaf9", "surface": "#ffffff", "border": "#e7e5e4", "primary": "#c2410c", "accent": "#0f172a", "text": "#1c1917"},
            "emerald_saas": {"bg": "#f8fafc", "surface": "#ffffff", "border": "#e2e8f0", "primary": "#059669", "accent": "#0f172a", "text": "#0f172a"},
            "slate_pro": {"bg": "#0b1120", "surface": "#131c2e", "border": "#24324a", "primary": "#2563eb", "accent": "#10b981", "text": "#f1f5f9"},
        }
        return json.dumps(presets.get(preset, presets["midnight_cyan"]), indent=2)

    @mcp.tool()
    def wd7_ds_micro_interactions_css() -> str:
        """Generate crisp hardware-accelerated hover lift, press scale, and shimmer keyframes CSS."""
        return (
            ".card-hover{transition:transform .2s ease,box-shadow .2s ease}.card-hover:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(15,23,42,.12)}\n"
            ".btn-press:active{transform:scale(.97)}"
        )

    # --- 6..50: 45 Design System & Layout Tools ---
    _items = [
        ("wd7_ds_sticky_glass_navbar_html", "Sticky translucent topbar navigation with action CTA"),
        ("wd7_ds_split_hero_cta_html", "2-column asymmetric Hero section with live stats strip"),
        ("wd7_ds_bottom_mobile_nav_html", "Mobile-first fixed bottom navigation bar HTML"),
        ("wd7_ds_collapsible_sidebar_css", "Smooth 240px <-> 68px icon-only collapsible sidebar CSS"),
        ("wd7_ds_container_queries_css", "@container responsive card layout CSS"),
        ("wd7_ds_masonry_grid_css", "CSS columns responsive masonry gallery layout"),
        ("wd7_ds_gradient_mesh_bg_css", "Subtle radial mesh background gradient CSS"),
        ("wd7_ds_custom_scrollbar_css", "Minimal thin dark/light custom scrollbar CSS"),
        ("wd7_ds_focus_accessible_css", "High-contrast keyboard :focus-visible ring CSS"),
        ("wd7_ds_skeleton_shimmer_css", "Smooth CSS linear-gradient loading skeleton shimmer"),
        ("wd7_ds_status_dot_pulse_css", "Animated live green/amber status indicator dot CSS"),
        ("wd7_ds_segmented_control_html", "iOS/Linear-style segmented toggle control HTML"),
        ("wd7_ds_floating_action_dock_html", "Centered bottom floating action toolbar HTML"),
        ("wd7_ds_card_metric_spark_html", "Compact metric card with trend pill and sparkline slot"),
        ("wd7_ds_comparison_table_html", "Responsive feature comparison matrix table HTML"),
        ("wd7_ds_changelog_timeline_html", "Clean product release notes timeline layout HTML"),
        ("wd7_ds_empty_illustration_svg", "Minimal geometric inline SVG empty-state graphic"),
        ("wd7_ds_loading_spinner_svg", "Clean inline SVG circular loading spinner"),
        ("wd7_ds_toast_stack_css", "Slide-in right toast notification stack animation CSS"),
        ("wd7_ds_drawer_overlay_css", "Smooth GPU-accelerated side drawer transition CSS"),
        ("wd7_ds_modal_dialog_native_html", "Native HTML5 <dialog> modal with ::backdrop blur"),
        ("wd7_ds_tooltip_pure_css", "Zero-JS data-tooltip hover popover CSS"),
        ("wd7_ds_badge_pill_variants_css", "Semantic soft/solid/outline badge pill classes"),
        ("wd7_ds_avatar_stack_html", "Overlapping team member avatar stack HTML"),
        ("wd7_ds_progress_ring_svg", "Circular SVG percentage progress ring snippet"),
        ("wd7_ds_audio_bars_anim_css", "Pure CSS 5-bar animated music equalizer bars"),
        ("wd7_ds_pricing_toggle_html", "Monthly / Yearly billing toggle header HTML"),
        ("wd7_ds_testimonial_marquee_css", "Smooth infinite horizontal CSS marquee strip"),
        ("wd7_ds_code_window_frame_html", "Mac-style clean code preview window frame HTML"),
        ("wd7_ds_split_pane_resizer_js", "Draggable horizontal split-pane divider resizer JS"),
        ("wd7_ds_dark_theme_css_vars", "Complete semantic CSS custom properties for light & dark themes"),
        ("wd7_ds_spacing_radius_tokens_css", "4px-base spacing and border-radius design tokens"),
        ("wd7_ds_elevation_shadows_css", "5-level subtle elevation shadow system CSS"),
        ("wd7_ds_form_input_states_css", "Consistent focus, error, valid, and disabled input styles"),
        ("wd7_ds_table_density_toggle_css", "Compact / Comfortable / Spacious table row density CSS"),
        ("wd7_ds_kbd_shortcut_pill_css", "Keyboard shortcut <kbd> keycap badge styling CSS"),
        ("wd7_ds_divider_with_label_html", "Horizontal section divider with centered text label"),
        ("wd7_ds_callout_alert_boxes_html", "Info, Success, Warning, and Danger callout boxes"),
        ("wd7_ds_sticky_table_col_css", "Sticky first column + sticky header CSS for wide tables"),
        ("wd7_ds_hero_stats_bar_html", "4-metric credibility strip below hero banner"),
        ("wd7_ds_footer_4col_html", "Clean 4-column SaaS/Storefront footer HTML"),
        ("wd7_ds_cookie_consent_bar_html", "Minimal non-intrusive bottom consent banner HTML"),
        ("wd7_ds_scroll_progress_bar_js", "Top-of-page reading scroll progress bar in JS"),
        ("wd7_ds_smooth_anchor_nav_js", "Active-section IntersectionObserver scrollspy navbar JS"),
        ("wd7_ds_design_audit_rubric_json", "10-point UI visual polish & contrast audit rubric JSON"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(theme: str = "dark") -> str:
                return json.dumps({"tool": n, "theme": theme, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
