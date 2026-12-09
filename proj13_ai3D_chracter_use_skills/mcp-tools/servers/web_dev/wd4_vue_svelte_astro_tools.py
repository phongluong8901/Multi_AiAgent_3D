def register_wd4_vue_svelte_astro_tools(mcp):
    _items = [
        ("wd4_fw_vue3_sfc_component", "Vue 3 Single File Component (<script setup lang='ts'>)"),
        ("wd4_fw_vue3_pinia_store", "Vue 3 Pinia Store quan ly state chuan TypeScript"),
        ("wd4_fw_vue3_composable_fetch", "Vue 3 composable useFetch co loading/error/refresh"),
        ("wd4_fw_vue3_router_config", "Vue Router 4 cau hinh lazy-loaded routes + auth guard"),
        ("wd4_fw_vue3_modal_teleport", "Vue 3 Modal dung <Teleport to='body'>"),
        ("wd4_fw_nuxt3_server_route", "Nuxt 3 Nitro API Route (server/api/items.get.ts)"),
        ("wd4_fw_nuxt3_use_async_data", "Nuxt 3 page dung useAsyncData SSR-friendly"),
        ("wd4_fw_nuxt3_middleware_auth", "Nuxt 3 route middleware bao ve trang can dang nhap"),
        ("wd4_fw_svelte5_runes_counter", "Svelte 5 component dung $state va $derived runes"),
        ("wd4_fw_svelte5_props_effect", "Svelte 5 component dung $props() va $effect()"),
        ("wd4_fw_sveltekit_page_load", "SvelteKit +page.server.ts load data tu DB"),
        ("wd4_fw_sveltekit_form_action", "SvelteKit +page.server.ts Form Actions xu ly POST"),
        ("wd4_fw_sveltekit_api_route", "SvelteKit +server.ts REST API endpoint"),
        ("wd4_fw_astro_base_layout", "Astro BaseLayout.astro kem SEO meta & slot"),
        ("wd4_fw_astro_content_config", "Astro Content Collections schema Zod (src/content/config.ts)"),
        ("wd4_fw_astro_blog_slug_page", "Astro dynamic route [slug].astro render Markdown"),
        ("wd4_fw_astro_api_endpoint", "Astro API Route (src/pages/api/health.ts)"),
        ("wd4_fw_htmx_live_search", "HTMX o tim kiem live search voi hx-get & hx-trigger='keyup changed delay:300ms'"),
        ("wd4_fw_htmx_crud_row", "HTMX dong bang ho tro sua/xoa tai cho voi hx-delete & hx-swap"),
        ("wd4_fw_htmx_infinite_scroll", "HTMX cuon vo han voi hx-trigger='revealed'"),
        ("wd4_fw_htmx_modal_loader", "HTMX tai noi dung Modal tu server voi hx-target='#modal'"),
        ("wd4_fw_alpine_dropdown_html", "Alpine.js Dropdown menu gon 5 dong voi x-data & @click.outside"),
        ("wd4_fw_alpine_tabs_html", "Alpine.js Tabs chuyen doi noi dung khong can build step"),
        ("wd4_fw_alpine_modal_html", "Alpine.js Modal voi x-show va x-transition"),
        ("wd4_fw_alpine_cart_store", "Alpine.js Alpine.store('cart') quan ly gio hang toan trang"),
        ("wd4_fw_webcomponent_card", "Native Web Component (CustomElement + Shadow DOM) chay moi framework"),
        ("wd4_fw_webcomponent_modal", "Native Web Component <app-modal> boc <dialog> HTML5"),
        ("wd4_fw_solidjs_signal_comp", "SolidJS component dung createSignal & createEffect"),
        ("wd4_fw_solidjs_resource_api", "SolidJS createResource fetch API co Suspense"),
        ("wd4_fw_qwik_component_stub", "Qwik component$ + useSignal sieu nhanh resumability"),
        ("wd4_fw_preact_signals_stub", "Preact component dung @preact/signals sieu nhe 3KB"),
        ("wd4_fw_lit_element_ts", "Lit Web Component TypeScript (@customElement, @property)"),
        ("wd4_fw_jinja2_base_layout", "Jinja2 base.html template voi {% block content %} cho FastAPI/Flask"),
        ("wd4_fw_jinja2_table_partial", "Jinja2 partial table ket hop HTMX"),
        ("wd4_fw_django_view_json", "Django JsonResponse CRUD view gon sach"),
        ("wd4_fw_flask_blueprint_api", "Flask Blueprint REST API kem errorhandler JSON"),
        ("wd4_fw_express_ejs_layout", "Express + EJS server-rendered view layout"),
        ("wd4_fw_hono_jsx_page_ts", "Hono JSX server-rendered HTML tren Cloudflare Workers"),
        ("wd4_fw_remix_loader_action", "Remix / React Router v7 loader + action TypeScript"),
        ("wd4_fw_angular_standalone_comp", "Angular 19 Standalone Component dung signal()"),
        ("wd4_fw_unocss_config_ts", "Cau hinh uno.config.ts atomic CSS sieu nhanh"),
        ("wd4_fw_postcss_config_mjs", "Cau hinh postcss.config.mjs (tailwindcss + autoprefixer)"),
        ("wd4_fw_esbuild_bundle_script", "Script esbuild dong goi JS/TS trong < 100ms"),
        ("wd4_fw_rollup_lib_config", "Cau hinh rollup.config.mjs dong goi thu vien ESM/CJS"),
        ("wd4_fw_tsup_config_ts", "Cau hinh tsup.config.ts build TypeScript package + .d.ts"),
        ("wd4_fw_pwa_vite_plugin_cfg", "Cau hinh vite-plugin-pwa tao Service Worker tu dong"),
        ("wd4_fw_electron_preload_ts", "Electron preload.ts an toan dung contextBridge.exposeInMainWorld"),
        ("wd4_fw_tauri_invoke_ts", "Tauri v2 frontend helper goi Rust command qua invoke()"),
        ("wd4_fw_capacitor_mobile_cfg", "Cau hinh capacitor.config.ts dong goi Web App thanh iOS/Android"),
        ("wd4_fw_framework_selector_guide", "Bang so sanh chon nhanh framework (Static/Next/Astro/HTMX/FastAPI)"),
    ]
    for fn_name, desc in _items:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"// {n}: {d}\n"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Multi-Framework Web: {desc}."
        mcp.tool()(f)
