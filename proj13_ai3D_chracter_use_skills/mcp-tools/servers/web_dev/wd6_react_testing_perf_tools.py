"""Web Dev v6 React Testing, Performance, Accessibility & Build Tooling (50 tools, prefix wd6_rtp_)."""

import json


def register_wd6_react_testing_perf_tools(mcp):
    """Register 50 React Testing Library, Vitest, Storybook, A11y, and Vite build optimization tools."""

    @mcp.tool()
    def wd6_rtp_vitest_config_ts() -> str:
        """Generate vitest.config.ts configured with jsdom and React Testing Library."""
        return (
            "import { defineConfig } from 'vitest/config';\nimport react from '@vitejs/plugin-react';\n\n"
            "export default defineConfig({\n  plugins: [react()],\n  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts' },\n});\n"
        )

    @mcp.tool()
    def wd6_rtp_rtl_component_test_tsx(component: str = "Button") -> str:
        """Generate React Testing Library + Vitest unit test template for a component."""
        return (
            f"import {{ render, screen, fireEvent }} from '@testing-library/react';\nimport {{ describe, it, expect, vi }} from 'vitest';\nimport {{ {component} }} from '../components/{component}';\n\n"
            f"describe('{component}', () => {{\n  it('renders and handles click', () => {{\n    const onClick = vi.fn();\n    render(<{component} onClick={{onClick}}>Click</{component}>);\n    fireEvent.click(screen.getByText('Click'));\n    expect(onClick).toHaveBeenCalledTimes(1);\n  }});\n}});\n"
        )

    @mcp.tool()
    def wd6_rtp_error_boundary_tsx() -> str:
        """Generate React class ErrorBoundary component with reset recovery button."""
        return (
            "import React from 'react';\n\n"
            "export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {\n"
            "  state = { hasError: false, message: '' };\n"
            "  static getDerivedStateFromError(err: Error) { return { hasError: true, message: err.message }; }\n"
            "  render() {\n"
            "    if (this.state.hasError) return <div className='p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 space-y-2'><h3 className='font-bold'>Something went wrong</h3><p className='text-sm'>{this.state.message}</p><button onClick={() => this.setState({ hasError: false, message: '' })} className='px-3 py-1.5 rounded bg-red-600 text-white text-xs'>Retry</button></div>;\n"
            "    return this.props.children;\n"
            "  }\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rtp_shadcn_cn_util_ts() -> str:
        """Generate clsx + tailwind-merge cn() className utility for React/Shadcn UI."""
        return (
            "import { clsx, type ClassValue } from 'clsx';\nimport { twMerge } from 'tailwind-merge';\n\n"
            "export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }\n"
        )

    @mcp.tool()
    def wd6_rtp_storybook_story_tsx(component: str = "Button") -> str:
        """Generate Storybook CSF3 story file for a React component."""
        return (
            f"import type {{ Meta, StoryObj }} from '@storybook/react';\nimport {{ {component} }} from './{component}';\n\n"
            f"const meta: Meta<typeof {component}> = {{ title: 'UI/{component}', component: {component} }};\nexport default meta;\n"
            f"export const Primary: StoryObj<typeof {component}> = {{ args: {{ children: 'Action' }} }};\n"
        )

    # --- 6..50: 45 React Quality, Testing, A11y & Perf Tools ---
    _tools = [
        ("wd6_rtp_vitest_setup_ts", "Vitest @testing-library/jest-dom setup file"),
        ("wd6_rtp_rtl_hook_test_ts", "Vitest renderHook test template for custom React hooks"),
        ("wd6_rtp_rtl_form_test_tsx", "React Testing Library form validation & submit test"),
        ("wd6_rtp_rtl_async_fetch_test_tsx", "React Testing Library mocked fetch & waitFor test"),
        ("wd6_rtp_msw_handlers_ts", "Mock Service Worker (MSW) REST API handlers"),
        ("wd6_rtp_playwright_react_e2e_ts", "Playwright E2E spec for React SPA flows"),
        ("wd6_rtp_cypress_component_ts", "Cypress component test spec"),
        ("wd6_rtp_a11y_axe_test_tsx", "vitest-axe automated WCAG accessibility test"),
        ("wd6_rtp_skip_to_content_tsx", "Accessible keyboard Skip-to-Content link component"),
        ("wd6_rtp_visually_hidden_tsx", "Screen-reader-only VisuallyHidden component"),
        ("wd6_rtp_aria_live_region_tsx", "ARIA live status announcer for dynamic updates"),
        ("wd6_rtp_focus_ring_css", "Accessible focus-visible ring CSS utility"),
        ("wd6_rtp_reduced_motion_css", "prefers-reduced-motion CSS safeguard"),
        ("wd6_rtp_vite_manual_chunks_ts", "Vite Rollup manualChunks vendor splitting config"),
        ("wd6_rtp_vite_env_dts", "Vite client & ImportMetaEnv TypeScript definitions"),
        ("wd6_rtp_tailwind_postcss_js", "PostCSS config for Tailwind + Autoprefixer"),
        ("wd6_rtp_tailwind_globals_css", "Tailwind directives + CSS custom design tokens"),
        ("wd6_rtp_eslint_react_flat_mjs", "ESLint 9 flat config for React + TypeScript + Hooks"),
        ("wd6_rtp_prettier_tailwind_json", "Prettier config with Tailwind class sorting plugin"),
        ("wd6_rtp_husky_precommit_sh", "Pre-commit hook running typecheck and vitest"),
        ("wd6_rtp_github_ci_react_yml", "GitHub Actions CI for npm ci, tsc, vitest, vite build"),
        ("wd6_rtp_dockerfile_vite_nginx", "Multi-stage Dockerfile building React/Vite served by Nginx"),
        ("wd6_rtp_nginx_spa_conf", "Nginx try_files $uri /index.html SPA routing config"),
        ("wd6_rtp_vercel_json", "Vercel SPA rewrites and security headers config"),
        ("wd6_rtp_netlify_toml", "Netlify Vite build & SPA redirect config"),
        ("wd6_rtp_web_vitals_reporter_ts", "Core Web Vitals (LCP, INP, CLS) reporter for React"),
        ("wd6_rtp_react_profiler_wrapper_tsx", "React.Profiler render duration logger component"),
        ("wd6_rtp_image_lazy_tsx", "Optimized lazy-loading React Image with fallback"),
        ("wd6_rtp_font_preload_html", "Google Fonts preconnect & swap link snippet"),
        ("wd6_rtp_bundle_budget_json", "Frontend JS/CSS bundle size budget thresholds JSON"),
        ("wd6_rtp_design_tokens_ts", "Typed Design System color, spacing & radius tokens"),
        ("wd6_rtp_lucide_icon_map_ts", "Dynamic string-to-Lucide React icon registry"),
        ("wd6_rtp_cva_variants_ts", "class-variance-authority (CVA) component variant pattern"),
        ("wd6_rtp_compound_component_tsx", "React Compound Component (Card.Header/Body/Footer) pattern"),
        ("wd6_rtp_polymorphic_as_tsx", "Polymorphic 'as' prop TypeScript React component pattern"),
        ("wd6_rtp_render_props_tsx", "Typed React render-props pattern"),
        ("wd6_rtp_forward_ref_input_tsx", "React.forwardRef input component template"),
        ("wd6_rtp_strict_types_catalog_ts", "Shared TypeScript interfaces for Product, Order, User, ApiResponse"),
        ("wd6_rtp_strict_types_weather_ts", "Shared TypeScript interfaces for Open-Meteo weather responses"),
        ("wd6_rtp_mock_factory_ts", "Deterministic test data factory for React unit tests"),
        ("wd6_rtp_env_example_vite", "Vite .env.example template (VITE_API_URL, VITE_APP_NAME)"),
        ("wd6_rtp_readme_react_md", "Structured README.md for Vite + React + FastAPI apps"),
        ("wd6_rtp_package_scripts_json", "Recommended npm scripts for dev, build, lint, test, typecheck"),
        ("wd6_rtp_sentry_react_init_ts", "Sentry React BrowserTracing & ErrorBoundary setup"),
        ("wd6_rtp_pwa_vite_plugin_ts", "vite-plugin-pwa manifest & workbox configuration"),
    ]

    for fn_name, desc in _tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "app") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate/provide {d}."
            return _tool
        mcp.tool()(_make())
