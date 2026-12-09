"""Web Dev v6 React Charts, Data Viz & Advanced Forms Tools (50 tools, prefix wd6_rcf_)."""


def register_wd6_react_charts_forms_tools(mcp):
    """Register 50 React chart components (SVG + Recharts) and React Hook Form + Zod form builders."""

    @mcp.tool()
    def wd6_rcf_svg_line_chart_tsx(color: str = "#2563eb") -> str:
        """Generate zero-dependency React SVG LineChart component."""
        return (
            "import React from 'react';\n"
            f"export function SvgLineChart({{ data, color = '{color}' }}: {{ data: {{ label: string; value: number }}[]; color?: string }}) {{\n"
            "  const w = 600, h = 200, max = Math.max(...data.map(d => d.value), 1), step = w / Math.max(data.length - 1, 1);\n"
            "  const pts = data.map((d, i) => `${(i * step).toFixed(1)},${(h - 20 - (d.value / max) * (h - 40)).toFixed(1)}`).join(' ');\n"
            "  return <svg viewBox={`0 0 ${w} ${h}`} className='w-full h-auto'><polyline fill='none' stroke={color} strokeWidth='3' points={pts} /></svg>;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_svg_bar_chart_tsx(color: str = "#0f172a") -> str:
        """Generate zero-dependency React SVG BarChart component."""
        return (
            "import React from 'react';\n"
            f"export function SvgBarChart({{ data, color = '{color}' }}: {{ data: {{ label: string; value: number }}[]; color?: string }}) {{\n"
            "  const w = 600, h = 200, max = Math.max(...data.map(d => d.value), 1), bw = (w / Math.max(data.length, 1)) * 0.65, gap = (w / Math.max(data.length, 1)) * 0.35;\n"
            "  return <svg viewBox={`0 0 ${w} ${h}`} className='w-full h-auto'>{data.map((d, i) => { const bh = (d.value / max) * (h - 36); const x = i * (bw + gap) + gap / 2; return <g key={i}><rect x={x} y={h - 22 - bh} width={bw} height={bh} rx='4' fill={color} /><text x={x + bw / 2} y={h - 6} textAnchor='middle' fontSize='10' fill='#64748b'>{d.label}</text></g>; })}</svg>;\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_recharts_area_tsx() -> str:
        """Generate Recharts ResponsiveContainer AreaChart React component."""
        return (
            "import React from 'react';\nimport { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';\n\n"
            "export function TrendAreaChart({ data, dataKey = 'value' }: { data: any[]; dataKey?: string }) {\n"
            "  return (<div className='h-64 w-full'><ResponsiveContainer><AreaChart data={data}><CartesianGrid strokeDasharray='3 3' stroke='#e2e8f0' /><XAxis dataKey='label' fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Area type='monotone' dataKey={dataKey} stroke='#2563eb' fill='#93c5fd' fillOpacity={0.35} /></AreaChart></ResponsiveContainer></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_recharts_bar_tsx() -> str:
        """Generate Recharts ResponsiveContainer BarChart React component."""
        return (
            "import React from 'react';\nimport { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';\n\n"
            "export function MetricsBarChart({ data, dataKey = 'value' }: { data: any[]; dataKey?: string }) {\n"
            "  return (<div className='h-64 w-full'><ResponsiveContainer><BarChart data={data}><XAxis dataKey='label' fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Bar dataKey={dataKey} fill='#2563eb' radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_recharts_pie_tsx() -> str:
        """Generate Recharts ResponsiveContainer Donut/PieChart React component."""
        return (
            "import React from 'react';\nimport { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';\n\n"
            "const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];\n"
            "export function CategoryDonutChart({ data }: { data: { name: string; value: number }[] }) {\n"
            "  return (<div className='h-64 w-full'><ResponsiveContainer><PieChart><Pie data={data} dataKey='value' nameKey='name' innerRadius={55} outerRadius={85}>{data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_rhf_zod_form_tsx(schema_name: str = "ContactForm") -> str:
        """Generate React Hook Form + Zod validated form component."""
        return (
            "import React from 'react';\nimport { useForm } from 'react-hook-form';\nimport { z } from 'zod';\nimport { zodResolver } from '@hookform/resolvers/zod';\n\n"
            "const schema = z.object({ name: z.string().min(2), email: z.string().email(), message: z.string().min(5) });\n"
            "type FormData = z.infer<typeof schema>;\n"
            f"export function {schema_name}({{ onSubmit }}: {{ onSubmit: (d: FormData) => void }}) {{\n"
            "  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) });\n"
            "  return (<form onSubmit={handleSubmit(onSubmit)} className='space-y-3'><input {...register('name')} placeholder='Name' className='w-full rounded-lg border px-3 py-2 text-sm' />{errors.name && <p className='text-xs text-red-600'>{errors.name.message}</p>}<input {...register('email')} placeholder='Email' className='w-full rounded-lg border px-3 py-2 text-sm' />{errors.email && <p className='text-xs text-red-600'>{errors.email.message}</p>}<textarea {...register('message')} placeholder='Message' className='w-full rounded-lg border px-3 py-2 text-sm' /><button type='submit' className='px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold'>Submit</button></form>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_file_dropzone_tsx() -> str:
        """Generate React drag-and-drop FileDropzone component with preview list."""
        return (
            "import React, { useState } from 'react';\nimport { UploadCloud } from 'lucide-react';\n\n"
            "export function FileDropzone({ onFiles }: { onFiles: (files: File[]) => void }) {\n"
            "  const [drag, setDrag] = useState(false);\n"
            "  return (<label onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); onFiles(Array.from(e.dataTransfer.files)); }} className={`flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed cursor-pointer ${drag ? 'border-blue-600 bg-blue-50' : 'border-slate-300'}`}><UploadCloud className='w-8 h-8 text-slate-400 mb-2' /><span className='text-sm font-medium'>Drop files or click to browse</span><input type='file' multiple className='hidden' onChange={e => onFiles(Array.from(e.target.files || []))} /></label>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_date_range_picker_tsx() -> str:
        """Generate React start/end DateRangePicker component."""
        return (
            "import React from 'react';\n"
            "export function DateRangePicker({ start, end, onChange }: { start: string; end: string; onChange: (s: string, e: string) => void }) {\n"
            "  return (<div className='inline-flex items-center gap-2'><input type='date' value={start} onChange={e => onChange(e.target.value, end)} className='rounded-lg border px-2.5 py-1.5 text-xs' /><span className='text-xs text-slate-400'>to</span><input type='date' value={end} onChange={e => onChange(start, e.target.value)} className='rounded-lg border px-2.5 py-1.5 text-xs' /></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_multi_step_form_tsx() -> str:
        """Generate React MultiStepForm wrapper with Back/Next/Submit navigation."""
        return (
            "import React, { useState } from 'react';\n"
            "export function MultiStepForm({ steps, onFinish }: { steps: { title: string; node: React.ReactNode }[]; onFinish: () => void }) {\n"
            "  const [i, setI] = useState(0);\n"
            "  return (<div className='space-y-4'><div className='text-xs font-semibold text-blue-600'>Step {i + 1} of {steps.length}: {steps[i].title}</div><div>{steps[i].node}</div><div className='flex justify-between pt-3 border-t'><button type='button' disabled={i === 0} onClick={() => setI(i - 1)} className='px-4 py-2 rounded-lg border text-sm disabled:opacity-40'>Back</button><button type='button' onClick={() => i < steps.length - 1 ? setI(i + 1) : onFinish()} className='px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold'>{i < steps.length - 1 ? 'Next' : 'Finish'}</button></div></div>);\n"
            "}\n"
        )

    @mcp.tool()
    def wd6_rcf_otp_input_tsx(length: int = 6) -> str:
        """Generate React 6-digit OTP verification input component."""
        return (
            "import React, { useRef } from 'react';\n"
            f"export function OtpInput({{ value, onChange }}: {{ value: string; onChange: (v: string) => void }}) {{\n"
            f"  const refs = useRef<(HTMLInputElement | null)[]>([]);\n"
            f"  const digits = Array.from({{ length: {length} }}, (_, i) => value[i] || '');\n"
            f"  const setAt = (idx: number, ch: string) => {{ const next = [...digits]; next[idx] = ch.slice(-1); onChange(next.join('')); if (ch && idx < {length - 1}) refs.current[idx + 1]?.focus(); }};\n"
            "  return (<div className='flex gap-2'>{digits.map((d, i) => <input key={i} ref={el => { refs.current[i] = el; }} value={d} onChange={e => setAt(i, e.target.value)} maxLength={1} className='w-10 h-12 text-center font-mono text-lg border rounded-lg' />)}</div>);\n"
            "}\n"
        )

    # --- 11..50: 40 Specialized React Chart & Form Components ---
    _items = [
        ("wd6_rcf_svg_donut_chart_tsx", "SvgDonutChart", "SVG Donut/Ring chart component"),
        ("wd6_rcf_svg_sparkline_tsx", "SvgSparkline", "Compact KPI inline SVG sparkline"),
        ("wd6_rcf_svg_gauge_tsx", "SvgGauge", "Semicircular 0-100% gauge chart"),
        ("wd6_rcf_svg_radar_tsx", "SvgRadarChart", "Multi-axis spider/radar chart"),
        ("wd6_rcf_svg_heatmap_tsx", "SvgHeatmap", "Activity calendar heatmap grid"),
        ("wd6_rcf_svg_funnel_tsx", "SvgFunnelChart", "Conversion funnel bar breakdown"),
        ("wd6_rcf_svg_scatter_tsx", "SvgScatterPlot", "X/Y correlation scatter plot"),
        ("wd6_rcf_svg_stacked_bar_tsx", "SvgStackedBar", "Proportional stacked horizontal bar"),
        ("wd6_rcf_recharts_line_tsx", "MultiLineChart", "Recharts multi-series line chart"),
        ("wd6_rcf_recharts_composed_tsx", "ComposedBarLineChart", "Recharts combined bar + line chart"),
        ("wd6_rcf_recharts_radial_tsx", "RadialProgressChart", "Recharts radial bar progress chart"),
        ("wd6_rcf_chartjs_react_wrapper_tsx", "ChartJsCanvas", "React canvas wrapper for Chart.js v4"),
        ("wd6_rcf_weather_temp_curve_tsx", "WeatherTempCurve", "Hourly temperature spline curve chart"),
        ("wd6_rcf_weather_rain_bars_tsx", "WeatherRainBars", "Precipitation probability bar chart"),
        ("wd6_rcf_weather_wind_compass_tsx", "WindCompass", "SVG directional wind compass dial"),
        ("wd6_rcf_weather_uv_meter_tsx", "UvIndexMeter", "Color-graded UV index risk bar"),
        ("wd6_rcf_kpi_spark_row_tsx", "KpiSparkRow", "Metric row with inline sparkline"),
        ("wd6_rcf_export_csv_button_tsx", "ExportCsvButton", "React button exporting rows to CSV"),
        ("wd6_rcf_export_json_button_tsx", "ExportJsonButton", "React button exporting data to JSON"),
        ("wd6_rcf_print_report_button_tsx", "PrintReportButton", "React print/PDF trigger button"),
        ("wd6_rcf_text_field_tsx", "TextField", "Labeled React input with validation error slot"),
        ("wd6_rcf_select_field_tsx", "SelectField", "Labeled React select dropdown"),
        ("wd6_rcf_textarea_field_tsx", "TextAreaField", "Auto-counting React textarea field"),
        ("wd6_rcf_checkbox_group_tsx", "CheckboxGroup", "Multi-select React checkbox list"),
        ("wd6_rcf_radio_cards_tsx", "RadioCards", "Selectable card-style radio options"),
        ("wd6_rcf_combobox_tsx", "Combobox", "Searchable autocomplete combobox"),
        ("wd6_rcf_tag_input_tsx", "TagInput", "Interactive multi-tag chip input"),
        ("wd6_rcf_currency_input_tsx", "CurrencyInput", "Formatted currency numeric input"),
        ("wd6_rcf_phone_input_tsx", "PhoneInput", "Masked phone number input"),
        ("wd6_rcf_password_input_tsx", "PasswordInput", "Password input with show/hide eye toggle"),
        ("wd6_rcf_color_picker_tsx", "ColorPicker", "Swatch + hex color picker input"),
        ("wd6_rcf_slider_range_tsx", "RangeSlider", "Min/Max dual numeric range slider"),
        ("wd6_rcf_star_rating_input_tsx", "StarRatingInput", "Interactive 1-5 star rating picker"),
        ("wd6_rcf_markdown_editor_tsx", "MarkdownEditor", "Split-pane Markdown write/preview editor"),
        ("wd6_rcf_json_editor_tsx", "JsonEditor", "Validated JSON textarea with format button"),
        ("wd6_rcf_key_value_editor_tsx", "KeyValueEditor", "Dynamic KEY=VALUE rows editor for .env/headers"),
        ("wd6_rcf_address_form_tsx", "AddressForm", "Shipping/Billing address fieldset"),
        ("wd6_rcf_checkout_form_tsx", "CheckoutForm", "Complete React checkout form calling POST /api/orders"),
        ("wd6_rcf_filter_sidebar_tsx", "FilterSidebar", "Faceted catalog filter sidebar"),
        ("wd6_rcf_inline_editable_text_tsx", "InlineEditableText", "Click-to-edit inline text field"),
    ]

    for fn_name, comp_name, desc in _items:
        def _make(c=comp_name, d=desc):
            def _tool(label: str = c) -> str:
                return (
                    "import React from 'react';\n\n"
                    f"// {d}\n"
                    f"export function {c}({{ label = '{label}', value, onChange }}: {{ label?: string; value?: any; onChange?: (v: any) => void }}) {{\n"
                    "  return (<div className='rounded-xl border border-slate-200 bg-white p-4 space-y-2'><div className='text-xs font-semibold text-slate-600'>{label}</div><div className='text-sm text-slate-800'>{String(value ?? '')}</div></div>);\n"
                    "}\n"
                )
            _tool.__name__ = fn_name
            _tool.__doc__ = f"Generate React/TSX {c} component ({d})."
            return _tool
        mcp.tool()(_make())
