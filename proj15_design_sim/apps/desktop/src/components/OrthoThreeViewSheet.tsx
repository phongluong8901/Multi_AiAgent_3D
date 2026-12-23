import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Crosshair,
  Download,
  Eye,
  FileCode2,
  Layers,
  Maximize2,
  Moon,
  PenTool,
  RotateCcw,
  Ruler,
  Scissors,
  Sun,
  Table2,
  Tag,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  PhysicsInfo,
  StlOrthoViewData,
  StlOrthoViewsBundle,
  StlSectionMetrics,
} from "../types/robocad";
import { DisplayUnit, TitleBlockMeta, formatUnit } from "../utils/units";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";

interface Props {
  partName: string;
  partColor: string;
  materialId: string;
  process: string;
  templateId?: string;
  meshKey?: string;
  meshVertices?: Float32Array | number[];
  meshIndices?: Uint16Array | Uint32Array | number[];
  physics?: PhysicsInfo | null;
  orthoViews: StlOrthoViewsBundle;
  unit: DisplayUnit;
  titleBlock: TitleBlockMeta;
  onEditViewInAutoCad: (viewId: "top_xy" | "front_xz" | "side_yz") => void;
  onStatus?: (msg: string) => void;
}

type SheetMode = "iso_4quad_3d" | "sections_only";
type ViewKey = "top_xy" | "front_xz" | "side_yz";

interface LiveSliceMap {
  top_xy: { section_segments: [number, number, number, number][]; section_metrics: StlSectionMetrics };
  front_xz: { section_segments: [number, number, number, number][]; section_metrics: StlSectionMetrics };
  side_yz: { section_segments: [number, number, number, number][]; section_metrics: StlSectionMetrics };
}

interface BlueprintMeasure {
  viewKey: ViewKey;
  p1: [number, number] | null;
  p2: [number, number] | null;
}

type DraftingTool = "none" | "measure" | "dim_linear" | "gdt_callout";

interface ManualAnnotation {
  id: string;
  kind: "dim_linear" | "gdt_callout";
  viewKey: ViewKey;
  p1: [number, number];
  p2?: [number, number];
  label: string;
}

const DIM_TOL_OPTIONS = ["", "±0.05", "±0.10", "±0.20", "H7/g6", "H7/h6", "H7/k6", "H7/p6"];
const GDT_PRESET_OPTIONS = [
  "[POS | 0.05 | A | B]",
  "[PERP | 0.02 | A]",
  "[CONC | 0.03 | A]",
  "[FLAT | 0.02]",
  "[PAR | 0.03 | A]",
  "Ra 1.6 um",
  "Ra 0.8 um",
];

interface SheetPalette {
  sheetBg: string;
  panelBg: string;
  frameStroke: string;
  panelStroke: string;
  visibleStroke: string;
  hiddenStroke: string;
  centerStroke: string;
  dimColor: string;
  stepColor: string;
  pitchColor: string;
  pitchBg: string;
  holeColor: string;
  sectionColor: string;
  titleText: string;
  subText: string;
  titleBlockBg: string;
  titleBlockBorder: string;
}

const LIGHT_ISO_PALETTE: SheetPalette = {
  sheetBg: "#f8fafc",
  panelBg: "#ffffff",
  frameStroke: "#0f172a",
  panelStroke: "#cbd5e1",
  visibleStroke: "#0f172a",
  hiddenStroke: "#64748b",
  centerStroke: "#dc2626",
  dimColor: "#0369a1",
  stepColor: "#475569",
  pitchColor: "#047857",
  pitchBg: "#ecfdf5",
  holeColor: "#0284c7",
  sectionColor: "#d97706",
  titleText: "#0f172a",
  subText: "#475569",
  titleBlockBg: "#f1f5f9",
  titleBlockBorder: "#0f172a",
};

const DARK_CAD_PALETTE: SheetPalette = {
  sheetBg: "#080d16",
  panelBg: "#0b111b",
  frameStroke: "#334155",
  panelStroke: "#243144",
  visibleStroke: "#e2e8f0",
  hiddenStroke: "#64748b",
  centerStroke: "#f87171",
  dimColor: "#38bdf8",
  stepColor: "#94a3b8",
  pitchColor: "#34d399",
  pitchBg: "#06221c",
  holeColor: "#38bdf8",
  sectionColor: "#fbbf24",
  titleText: "#eef2f6",
  subText: "#94a3b8",
  titleBlockBg: "#0f172a",
  titleBlockBorder: "#38bdf8",
};

function pointsToSvgPath(pts: [number, number][]): string {
  if (!pts.length) return "";
  return (
    pts
      .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${(-y).toFixed(2)}`)
      .join(" ") + " Z"
  );
}

function segmentsToPathD(segs: [number, number, number, number][]): string {
  if (!segs.length) return "";
  const parts: string[] = new Array(segs.length);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    parts[i] = `M${s[0]} ${-s[1]}L${s[2]} ${-s[3]}`;
  }
  return parts.join("");
}

function DimArrowH({ x, y, dir, color }: { x: number; y: number; dir: 1 | -1; color: string }) {
  const s = 5.5 * dir;
  return <polygon points={`${x},${y} ${x + s},${y - 2.2} ${x + s},${y + 2.2}`} fill={color} />;
}

function DimArrowV({ x, y, dir, color }: { x: number; y: number; dir: 1 | -1; color: string }) {
  const s = 5.5 * dir;
  return <polygon points={`${x},${y} ${x - 2.2},${y + s} ${x + 2.2},${y + s}`} fill={color} />;
}

function ViewPanelSvg({
  view,
  segments,
  metrics,
  boxX,
  boxY,
  boxW,
  boxH,
  scale,
  unit,
  toleranceMm,
  palette,
  showHiddenLines,
  showCallouts,
  showStepDims,
  sectionOnly,
  cuttingLine,
  measureActive,
  measurePts,
  annotations,
  pendingDimStart,
  onPickPoint,
}: {
  view: StlOrthoViewData;
  segments: [number, number, number, number][];
  metrics?: StlSectionMetrics;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  scale: number;
  unit: DisplayUnit;
  toleranceMm: number;
  palette: SheetPalette;
  showHiddenLines: boolean;
  showCallouts: boolean;
  showStepDims: boolean;
  sectionOnly: boolean;
  cuttingLine?: { orientation: "horizontal" | "vertical"; offsetMm: number; label: string };
  measureActive: boolean;
  measurePts: { p1: [number, number] | null; p2: [number, number] | null } | null;
  annotations?: ManualAnnotation[];
  pendingDimStart?: [number, number] | null;
  onPickPoint?: (ptMm: [number, number]) => void;
}) {
  const cx = boxX + boxW / 2 + 8;
  const cy = boxY + boxH / 2 + 2;
  const [spanU, spanV] = view.span_mm;
  const halfU = (spanU * scale) / 2;
  const halfV = (spanV * scale) / 2;

  const visibleEdges = view.visible_edges ?? [];
  const hiddenEdges = view.hidden_edges ?? [];
  const callouts = view.hole_callouts ?? [];
  const pitches = view.hole_pitches ?? [];
  const holeGroups = view.hole_groups ?? [];
  const uSteps = view.step_dims?.u_steps ?? [];
  const vSteps = view.step_dims?.v_steps ?? [];

  const visiblePathD = useMemo(() => segmentsToPathD(visibleEdges), [visibleEdges]);
  const hiddenPathD = useMemo(() => segmentsToPathD(hiddenEdges), [hiddenEdges]);
  const sectionPathD = useMemo(() => segmentsToPathD(segments), [segments]);

  const handleSvgClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (!measureActive || !onPickPoint) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    const uMm = Number(((local.x - cx) / scale).toFixed(2));
    const vMm = Number((-(local.y - cy) / scale).toFixed(2));
    onPickPoint([uMm, vMm]);
  };

  const cutCoordPx = cuttingLine
    ? cuttingLine.orientation === "horizontal"
      ? cy - cuttingLine.offsetMm * scale
      : cx + cuttingLine.offsetMm * scale
    : 0;

  // Pick up to 6 cleanest non-cluttering leader callouts per view (prioritizing largest & distinct diameters)
  const displayCallouts = useMemo(() => {
    const picked: typeof callouts = [];
    for (const hc of callouts) {
      if (picked.length >= 6) break;
      const tooClose = picked.some((p) => Math.hypot(p.u_mm - hc.u_mm, p.v_mm - hc.v_mm) * scale < 16);
      if (!tooClose) picked.push(hc);
    }
    return picked;
  }, [callouts, scale]);

  const leftSideCallouts = displayCallouts.filter((h) => h.u_mm < 0).sort((a, b) => b.v_mm - a.v_mm);
  const rightSideCallouts = displayCallouts.filter((h) => h.u_mm >= 0).sort((a, b) => b.v_mm - a.v_mm);

  return (
    <g>
      {/* Panel Frame */}
      <rect
        x={boxX}
        y={boxY}
        width={boxW}
        height={boxH}
        fill={palette.panelBg}
        stroke={measureActive ? "#ec4899" : palette.panelStroke}
        strokeWidth={measureActive ? 1.4 : 1}
        rx={2}
        style={{ cursor: measureActive ? "crosshair" : "default" }}
        onClick={handleSvgClick}
      />

      {/* Engineering View Title */}
      <text
        x={boxX + 10}
        y={boxY + 16}
        fill={sectionOnly ? palette.sectionColor : palette.titleText}
        fontSize={10.5}
        fontWeight={700}
        fontFamily="monospace"
        pointerEvents="none"
      >
        {sectionOnly
          ? `${view.section_label.split("(")[0].trim()} (${metrics ? `${metrics.offset_mm >= 0 ? "+" : ""}${metrics.offset_mm.toFixed(1)} mm` : "0.0 mm"})`
          : view.label.toUpperCase()}
      </text>

      {/* Grouped Hole Summary Pill in top-right of view */}
      <text
        x={boxX + boxW - 10}
        y={boxY + 16}
        textAnchor="end"
        fill={palette.subText}
        fontSize={9}
        fontFamily="monospace"
        pointerEvents="none"
      >
        {sectionOnly && metrics
          ? `BIÊN CẮT: ${formatUnit(metrics.cut_span_u, unit)} x ${formatUnit(metrics.cut_span_v, unit)}`
          : holeGroups.length > 0
          ? holeGroups
              .slice(0, 3)
              .map((g) => `${g.count}x Ø${g.diameter_mm.toFixed(1)}`)
              .join(" | ")
          : `${formatUnit(spanU, unit)} x ${formatUnit(spanV, unit)}`}
      </text>

      {/* ISO Centerlines */}
      <line
        x1={cx - halfU - 14}
        y1={cy}
        x2={cx + halfU + 14}
        y2={cy}
        stroke={palette.centerStroke}
        strokeOpacity={0.45}
        strokeWidth={0.75}
        strokeDasharray="10 3 2 3"
        pointerEvents="none"
      />
      <line
        x1={cx}
        y1={cy - halfV - 14}
        x2={cx}
        y2={cy + halfV + 14}
        stroke={palette.centerStroke}
        strokeOpacity={0.45}
        strokeWidth={0.75}
        strokeDasharray="10 3 2 3"
        pointerEvents="none"
      />

      {/* Geometry Group in true mm scaled & centered */}
      <g
        transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${scale.toFixed(4)})`}
        pointerEvents="none"
      >
        {/* Subtle solid fill backdrop for readability */}
        {!sectionOnly && view.outer.length >= 3 && (
          <path
            d={pointsToSvgPath(view.outer)}
            fill={palette.sheetBg === "#f8fafc" ? "rgba(15, 23, 42, 0.035)" : "rgba(56, 189, 248, 0.05)"}
            stroke={visibleEdges.length === 0 ? palette.visibleStroke : "none"}
            strokeWidth={1.3 / scale}
          />
        )}

        {/* Hidden Lines (Nét khuất — ISO Dashed, clean subtle weight) */}
        {!sectionOnly && showHiddenLines && hiddenPathD && (
          <path
            d={hiddenPathD}
            fill="none"
            stroke={palette.hiddenStroke}
            strokeOpacity={0.42}
            strokeWidth={0.62 / scale}
            strokeDasharray={`${3.0 / scale} ${2.2 / scale}`}
            strokeLinecap="round"
          />
        )}

        {/* Visible Sharp Feature & Silhouette Edges (Nét thấy — ISO Solid Thick) */}
        {!sectionOnly && visiblePathD && (
          <path
            d={visiblePathD}
            fill="none"
            stroke={palette.visibleStroke}
            strokeWidth={1.25 / scale}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Detected 3D Hole Center Crosshairs */}
        {!sectionOnly &&
          showCallouts &&
          callouts.slice(0, 12).map((hc) => {
            const r = hc.diameter_mm / 2;
            const arm = Math.max(r + 1.5, 3.0 / scale);
            return (
              <g key={`ch_${hc.id}`}>
                <circle
                  cx={hc.u_mm}
                  cy={-hc.v_mm}
                  r={r}
                  fill="none"
                  stroke={palette.holeColor}
                  strokeOpacity={0.7}
                  strokeWidth={0.9 / scale}
                />
                <line
                  x1={hc.u_mm - arm}
                  y1={-hc.v_mm}
                  x2={hc.u_mm + arm}
                  y2={-hc.v_mm}
                  stroke={palette.centerStroke}
                  strokeOpacity={0.75}
                  strokeWidth={0.65 / scale}
                />
                <line
                  x1={hc.u_mm}
                  y1={-hc.v_mm - arm}
                  x2={hc.u_mm}
                  y2={-hc.v_mm + arm}
                  stroke={palette.centerStroke}
                  strokeOpacity={0.75}
                  strokeWidth={0.65 / scale}
                />
              </g>
            );
          })}

        {/* Hole Center-to-Center Pitch Dimension Lines */}
        {!sectionOnly &&
          showCallouts &&
          pitches.map((pt, idx) => {
            const [u1, v1] = pt.p1;
            const [u2, v2] = pt.p2;
            const mx = (u1 + u2) / 2;
            const my = (-v1 - v2) / 2;
            return (
              <g key={`p_${idx}`}>
                <line
                  x1={u1}
                  y1={-v1}
                  x2={u2}
                  y2={-v2}
                  stroke={palette.pitchColor}
                  strokeWidth={1.15 / scale}
                />
                <circle cx={u1} cy={-v1} r={1.8 / scale} fill={palette.pitchColor} />
                <circle cx={u2} cy={-v2} r={1.8 / scale} fill={palette.pitchColor} />
                <rect
                  x={mx - 19 / scale}
                  y={my - 6.5 / scale}
                  width={38 / scale}
                  height={12.5 / scale}
                  rx={2 / scale}
                  fill={palette.pitchBg}
                  stroke={palette.pitchColor}
                  strokeWidth={0.75 / scale}
                />
                <text
                  x={mx}
                  y={my + 2.4 / scale}
                  textAnchor="middle"
                  fill={palette.pitchColor}
                  fontSize={8.2 / scale}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {formatUnit(pt.dist_mm, unit)}
                </text>
              </g>
            );
          })}

        {/* Section-only view: exact triangle-plane cross-section segments */}
        {sectionOnly && view.outer.length >= 3 && (
          <path
            d={pointsToSvgPath(view.outer)}
            fill="none"
            stroke={palette.hiddenStroke}
            strokeOpacity={0.4}
            strokeWidth={0.8 / scale}
            strokeDasharray={`${4 / scale} ${3 / scale}`}
          />
        )}
        {sectionOnly && sectionPathD && (
          <path
            d={sectionPathD}
            fill="none"
            stroke={palette.sectionColor}
            strokeWidth={1.85 / scale}
            strokeLinecap="round"
          />
        )}

        {/* Interactive 2-point caliper overlay */}
        {measurePts?.p1 && (
          <g>
            <circle cx={measurePts.p1[0]} cy={-measurePts.p1[1]} r={3 / scale} fill="#ec4899" />
            {measurePts.p2 && (
              <>
                <circle cx={measurePts.p2[0]} cy={-measurePts.p2[1]} r={3 / scale} fill="#ec4899" />
                <line
                  x1={measurePts.p1[0]}
                  y1={-measurePts.p1[1]}
                  x2={measurePts.p2[0]}
                  y2={-measurePts.p2[1]}
                  stroke="#ec4899"
                  strokeWidth={1.6 / scale}
                />
                {(() => {
                  const du = Math.abs(measurePts.p2[0] - measurePts.p1[0]);
                  const dv = Math.abs(measurePts.p2[1] - measurePts.p1[1]);
                  const d = Math.hypot(du, dv);
                  const mx = (measurePts.p1[0] + measurePts.p2[0]) / 2;
                  const my = (-measurePts.p1[1] - measurePts.p2[1]) / 2;
                  return (
                    <g>
                      <rect
                        x={mx - 34 / scale}
                        y={my - 14 / scale}
                        width={68 / scale}
                        height={15 / scale}
                        rx={3 / scale}
                        fill="#831843"
                        stroke="#ec4899"
                        strokeWidth={0.9 / scale}
                      />
                      <text
                        x={mx}
                        y={my - 3.5 / scale}
                        textAnchor="middle"
                        fill="#fdf2f8"
                        fontSize={8.8 / scale}
                        fontWeight={700}
                        fontFamily="monospace"
                      >
                        {formatUnit(d, unit)}
                      </text>
                    </g>
                  );
                })()}
              </>
            )}
          </g>
        )}

        {/* Paperspace Manual Linear Dimensions & ISO 1101 GD&T Callouts */}
        {(annotations && annotations.length > 0 || pendingDimStart) && (
          <g pointerEvents="none">
            {pendingDimStart && (
              <circle
                cx={pendingDimStart[0]}
                cy={-pendingDimStart[1]}
                r={3.5 / scale}
                fill="#06b6d4"
                stroke="#ffffff"
                strokeWidth={0.8 / scale}
              />
            )}
            {(annotations || []).map((ann) => {
              if (ann.kind === "dim_linear" && ann.p2) {
                const x1 = ann.p1[0];
                const y1 = -ann.p1[1];
                const x2 = ann.p2[0];
                const y2 = -ann.p2[1];
                const dx = x2 - x1;
                const dy = y2 - y1;
                const dist = Math.hypot(ann.p2[0] - ann.p1[0], ann.p2[1] - ann.p1[1]);
                const lenPx = Math.max(1e-4, Math.hypot(dx, dy));
                const nx = -dy / lenPx;
                const ny = dx / lenPx;
                const off = 14 / scale;
                const dx1 = x1 + nx * off;
                const dy1 = y1 + ny * off;
                const dx2 = x2 + nx * off;
                const dy2 = y2 + ny * off;
                const mx = (dx1 + dx2) * 0.5;
                const my = (dy1 + dy2) * 0.5;
                const txt = `${formatUnit(dist, unit)}${ann.label ? ` ${ann.label}` : ""}`;
                const boxW = Math.max(46, txt.length * 6.0) / scale;
                return (
                  <g key={ann.id}>
                    <line x1={x1} y1={y1} x2={dx1} y2={dy1} stroke="#0891b2" strokeWidth={0.75 / scale} />
                    <line x1={x2} y1={y2} x2={dx2} y2={dy2} stroke="#0891b2" strokeWidth={0.75 / scale} />
                    <line x1={dx1} y1={dy1} x2={dx2} y2={dy2} stroke="#06b6d4" strokeWidth={1.25 / scale} />
                    <circle cx={x1} cy={y1} r={2.2 / scale} fill="#06b6d4" />
                    <circle cx={x2} cy={y2} r={2.2 / scale} fill="#06b6d4" />
                    <rect
                      x={mx - boxW * 0.5}
                      y={my - 8 / scale}
                      width={boxW}
                      height={14 / scale}
                      rx={2 / scale}
                      fill={palette.panelBg}
                      stroke="#06b6d4"
                      strokeWidth={0.8 / scale}
                    />
                    <text
                      x={mx}
                      y={my + 2.2 / scale}
                      textAnchor="middle"
                      fill="#06b6d4"
                      fontSize={8.2 / scale}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      {txt}
                    </text>
                  </g>
                );
              }
              if (ann.kind === "gdt_callout") {
                const px = ann.p1[0];
                const py = -ann.p1[1];
                const lx = px + 26 / scale;
                const ly = py - 24 / scale;
                const fW = Math.max(70, ann.label.length * 5.8 + 10) / scale;
                return (
                  <g key={ann.id}>
                    <circle cx={px} cy={py} r={2.6 / scale} fill="#d97706" />
                    <polyline
                      points={`${px},${py} ${lx},${ly} ${lx + 8 / scale},${ly}`}
                      fill="none"
                      stroke="#d97706"
                      strokeWidth={1.1 / scale}
                    />
                    <rect
                      x={lx + 8 / scale}
                      y={ly - 8.5 / scale}
                      width={fW}
                      height={16 / scale}
                      fill="#fffbeb"
                      stroke="#b45309"
                      strokeWidth={1.0 / scale}
                    />
                    <text
                      x={lx + 13 / scale}
                      y={ly + 2.5 / scale}
                      fill="#78350f"
                      fontSize={8.0 / scale}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      {ann.label}
                    </text>
                  </g>
                );
              }
              return null;
            })}
          </g>
        )}
      </g>

      {/* Staggered Non-Overlapping Hole Leader Callouts (in screen px for crisp readability!) */}
      {!sectionOnly && showCallouts && (
        <g pointerEvents="none">
          {leftSideCallouts.map((hc, idx) => {
            const px = cx + hc.u_mm * scale;
            const py = cy - hc.v_mm * scale;
            const labelX = Math.max(boxX + 64, cx - halfU - 34);
            const labelY = boxY + 42 + idx * 17;
            return (
              <g key={`lc_${hc.id}`}>
                <polyline
                  points={`${px.toFixed(1)},${py.toFixed(1)} ${(labelX + 10).toFixed(1)},${labelY.toFixed(1)} ${labelX.toFixed(1)},${labelY.toFixed(1)}`}
                  fill="none"
                  stroke={palette.holeColor}
                  strokeWidth={0.85}
                />
                <circle cx={px} cy={py} r={2.0} fill={palette.holeColor} />
                <text
                  x={labelX - 3}
                  y={labelY + 3}
                  textAnchor="end"
                  fill={palette.holeColor}
                  fontSize={8.5}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {hc.id} Ø{hc.diameter_mm.toFixed(1)}
                </text>
              </g>
            );
          })}
          {rightSideCallouts.map((hc, idx) => {
            const px = cx + hc.u_mm * scale;
            const py = cy - hc.v_mm * scale;
            const labelX = Math.min(boxX + boxW - 64, cx + halfU + 22);
            const labelY = boxY + 42 + idx * 17;
            return (
              <g key={`rc_${hc.id}`}>
                <polyline
                  points={`${px.toFixed(1)},${py.toFixed(1)} ${(labelX - 10).toFixed(1)},${labelY.toFixed(1)} ${labelX.toFixed(1)},${labelY.toFixed(1)}`}
                  fill="none"
                  stroke={palette.holeColor}
                  strokeWidth={0.85}
                />
                <circle cx={px} cy={py} r={2.0} fill={palette.holeColor} />
                <text
                  x={labelX + 3}
                  y={labelY + 3}
                  textAnchor="start"
                  fill={palette.holeColor}
                  fontSize={8.5}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {hc.id} Ø{hc.diameter_mm.toFixed(1)}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Key Planar Step Dimensions (Top margin for U steps, Right margin for V steps) */}
      {!sectionOnly && showStepDims && uSteps.length > 0 && (
        <g pointerEvents="none">
          {(() => {
            const dimY = cy - halfV - 14;
            const leftX = cx - halfU;
            const stepVal = uSteps[0];
            const sx = cx + stepVal * scale;
            const distFromLeft = Number((stepVal + spanU * 0.5).toFixed(1));
            if (distFromLeft < 2.0 || spanU - distFromLeft < 2.0) return null;
            return (
              <g>
                <line x1={leftX} y1={cy - halfV - 3} x2={leftX} y2={dimY - 3} stroke={palette.stepColor} strokeWidth={0.7} />
                <line x1={sx} y1={cy - halfV - 3} x2={sx} y2={dimY - 3} stroke={palette.stepColor} strokeWidth={0.7} />
                <line x1={leftX} y1={dimY} x2={sx} y2={dimY} stroke={palette.stepColor} strokeWidth={0.85} />
                <DimArrowH x={leftX} y={dimY} dir={1} color={palette.stepColor} />
                <DimArrowH x={sx} y={dimY} dir={-1} color={palette.stepColor} />
                <text
                  x={(leftX + sx) / 2}
                  y={dimY - 3}
                  textAnchor="middle"
                  fill={palette.stepColor}
                  fontSize={8.5}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {formatUnit(distFromLeft, unit)}
                </text>
              </g>
            );
          })()}
        </g>
      )}

      {!sectionOnly && showStepDims && vSteps.length > 0 && (
        <g pointerEvents="none">
          {(() => {
            const dimX = cx + halfU + 13;
            const botY = cy + halfV;
            const stepVal = vSteps[0];
            const sy = cy - stepVal * scale;
            const distFromBot = Number((stepVal + spanV * 0.5).toFixed(1));
            if (distFromBot < 2.0 || spanV - distFromBot < 2.0) return null;
            return (
              <g>
                <line x1={cx + halfU + 3} y1={botY} x2={dimX + 3} y2={botY} stroke={palette.stepColor} strokeWidth={0.7} />
                <line x1={cx + halfU + 3} y1={sy} x2={dimX + 3} y2={sy} stroke={palette.stepColor} strokeWidth={0.7} />
                <line x1={dimX} y1={botY} x2={dimX} y2={sy} stroke={palette.stepColor} strokeWidth={0.85} />
                <DimArrowV x={dimX} y={sy} dir={1} color={palette.stepColor} />
                <DimArrowV x={dimX} y={botY} dir={-1} color={palette.stepColor} />
                <text
                  x={dimX + 9}
                  y={(botY + sy) / 2}
                  textAnchor="middle"
                  fill={palette.stepColor}
                  fontSize={8.5}
                  fontWeight={700}
                  fontFamily="monospace"
                  transform={`rotate(-90 ${(dimX + 9).toFixed(1)} ${((botY + sy) / 2).toFixed(1)})`}
                >
                  {formatUnit(distFromBot, unit)}
                </text>
              </g>
            );
          })()}
        </g>
      )}

      {/* Dynamic Cutting Plane Indicator Line */}
      {cuttingLine && !sectionOnly && (
        <g pointerEvents="none">
          {cuttingLine.orientation === "horizontal" ? (
            <>
              <line
                x1={cx - halfU - 18}
                y1={cutCoordPx}
                x2={cx + halfU + 18}
                y2={cutCoordPx}
                stroke={palette.sectionColor}
                strokeWidth={1.2}
                strokeDasharray="10 4 2 4"
              />
              <text x={cx - halfU - 21} y={cutCoordPx + 3} textAnchor="end" fill={palette.sectionColor} fontSize={9.5} fontWeight={700}>
                {cuttingLine.label}
              </text>
              <text x={cx + halfU + 21} y={cutCoordPx + 3} textAnchor="start" fill={palette.sectionColor} fontSize={9.5} fontWeight={700}>
                {cuttingLine.label}
              </text>
            </>
          ) : (
            <>
              <line
                x1={cutCoordPx}
                y1={cy - halfV - 16}
                x2={cutCoordPx}
                y2={cy + halfV + 16}
                stroke={palette.sectionColor}
                strokeWidth={1.2}
                strokeDasharray="10 4 2 4"
              />
              <text x={cutCoordPx + 4} y={cy - halfV - 11} fill={palette.sectionColor} fontSize={9.5} fontWeight={700}>
                {cuttingLine.label}
              </text>
              <text x={cutCoordPx + 4} y={cy + halfV + 17} fill={palette.sectionColor} fontSize={9.5} fontWeight={700}>
                {cuttingLine.label}
              </text>
            </>
          )}
        </g>
      )}

      {/* Overall Horizontal Dimension + CAD Arrows + ISO Tolerance (bottom) */}
      <g pointerEvents="none">
        <line x1={cx - halfU} y1={cy + halfV + 16} x2={cx + halfU} y2={cy + halfV + 16} stroke={palette.dimColor} strokeWidth={0.95} />
        <line x1={cx - halfU} y1={cy + halfV + 3} x2={cx - halfU} y2={cy + halfV + 20} stroke={palette.dimColor} strokeOpacity={0.55} strokeWidth={0.75} />
        <line x1={cx + halfU} y1={cy + halfV + 3} x2={cx + halfU} y2={cy + halfV + 20} stroke={palette.dimColor} strokeOpacity={0.55} strokeWidth={0.75} />
        <DimArrowH x={cx - halfU} y={cy + halfV + 16} dir={1} color={palette.dimColor} />
        <DimArrowH x={cx + halfU} y={cy + halfV + 16} dir={-1} color={palette.dimColor} />
        <text
          x={cx}
          y={cy + halfV + 28}
          textAnchor="middle"
          fill={palette.dimColor}
          fontSize={9.5}
          fontWeight={700}
          fontFamily="monospace"
        >
          {view.axes[0]} = {formatUnit(spanU, unit)} ±{toleranceMm.toFixed(2)}
        </text>
      </g>

      {/* Overall Vertical Dimension + CAD Arrows + ISO Tolerance (left) */}
      <g pointerEvents="none">
        <line x1={cx - halfU - 16} y1={cy - halfV} x2={cx - halfU - 16} y2={cy + halfV} stroke={palette.dimColor} strokeWidth={0.95} />
        <line x1={cx - halfU - 20} y1={cy - halfV} x2={cx - halfU - 3} y2={cy - halfV} stroke={palette.dimColor} strokeOpacity={0.55} strokeWidth={0.75} />
        <line x1={cx - halfU - 20} y1={cy + halfV} x2={cx - halfU - 3} y2={cy + halfV} stroke={palette.dimColor} strokeOpacity={0.55} strokeWidth={0.75} />
        <DimArrowV x={cx - halfU - 16} y={cy - halfV} dir={1} color={palette.dimColor} />
        <DimArrowV x={cx - halfU - 16} y={cy + halfV} dir={-1} color={palette.dimColor} />
        <text
          x={cx - halfU - 22}
          y={cy}
          textAnchor="middle"
          fill={palette.dimColor}
          fontSize={9.5}
          fontWeight={700}
          fontFamily="monospace"
          transform={`rotate(-90 ${(cx - halfU - 22).toFixed(1)} ${cy.toFixed(1)})`}
        >
          {view.axes[1]} = {formatUnit(spanV, unit)} ±{toleranceMm.toFixed(2)}
        </text>
      </g>

      {/* Bottom Panel Status */}
      <text
        x={boxX + 10}
        y={boxY + boxH - 7}
        fill={sectionOnly ? palette.sectionColor : palette.subText}
        fontSize={8.8}
        fontFamily="monospace"
        pointerEvents="none"
      >
        {sectionOnly
          ? metrics?.nominal_wall_mm
            ? `Thành vỏ t ≈ ${metrics.nominal_wall_mm.toFixed(2)} mm (min ${metrics.min_wall_mm?.toFixed(2) ?? "—"} mm) | ${segments.length} nét`
            : `Giao tuyến STL: ${segments.length} đoạn`
          : `Nét thấy: ${visibleEdges.length} | Khuất: ${hiddenEdges.length} | Lỗ: ${callouts.length}${metrics?.nominal_wall_mm ? ` | Thành vỏ t≈${metrics.nominal_wall_mm.toFixed(2)}mm` : ""}`}
      </text>
    </g>
  );
}

export function OrthoThreeViewSheet({
  partName,
  partColor,
  materialId,
  process,
  templateId = "microduck_official",
  meshKey,
  meshVertices,
  meshIndices,
  physics,
  orthoViews,
  unit,
  titleBlock,
  onEditViewInAutoCad,
  onStatus,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const [sheetMode, setSheetMode] = useState<SheetMode>("iso_4quad_3d");
  const [lightPaper, setLightPaper] = useState<boolean>(true);
  const [showHiddenLines, setShowHiddenLines] = useState<boolean>(true);
  const [showCallouts, setShowCallouts] = useState<boolean>(true);
  const [showStepDims, setShowStepDims] = useState<boolean>(true);
  const [showSpecTable, setShowSpecTable] = useState<boolean>(true);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measure, setMeasure] = useState<BlueprintMeasure | null>(null);
  const [draftTool, setDraftTool] = useState<DraftingTool>("none");
  const [dimTolLabel, setDimTolLabel] = useState<string>("±0.10");
  const [gdtPreset, setGdtPreset] = useState<string>("[POS | 0.05 | A | B]");
  const [manualAnnotations, setManualAnnotations] = useState<ManualAnnotation[]>([]);
  const [pendingDim, setPendingDim] = useState<{ viewKey: ViewKey; p1: [number, number] } | null>(null);
  const [exportingDxf, setExportingDxf] = useState<boolean>(false);

  // CAD SVG Viewport Zoom & Pan state (viewBox-based for razor-sharp vector rendering up to 1000%)
  const MIN_ZOOM = 0.6;
  const MAX_ZOOM = 10.0;
  const [vp, setVp] = useState<{ zoom: number; panX: number; panY: number }>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panDragRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
    scaleX: number;
    scaleY: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    origPanX: 0,
    origPanY: 0,
    scaleX: 1,
    scaleY: 1,
  });

  const [offsetZ, setOffsetZ] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [liveSlice, setLiveSlice] = useState<LiveSliceMap | null>(null);
  const [slicing, setSlicing] = useState<boolean>(false);

  const palette = lightPaper ? LIGHT_ISO_PALETTE : DARK_CAD_PALETTE;
  const [L, W, H] = orthoViews.dims_mm;
  const maxZ = Math.max(1, Number((H / 2 - 0.5).toFixed(1)));
  const maxY = Math.max(1, Number((W / 2 - 0.5).toFixed(1)));
  const maxX = Math.max(1, Number((L / 2 - 0.5).toFixed(1)));

  useEffect(() => {
    setOffsetZ(0);
    setOffsetY(0);
    setOffsetX(0);
    setLiveSlice(null);
    setMeasure(null);
    setPendingDim(null);
    setManualAnnotations([]);
    setVp({ zoom: 1, panX: 0, panY: 0 });
  }, [meshKey, partName]);

  useEffect(() => {
    setVp({ zoom: 1, panX: 0, panY: 0 });
  }, [sheetMode]);

  useEffect(() => {
    if (!meshKey) return;
    if (Math.abs(offsetZ) < 0.05 && Math.abs(offsetY) < 0.05 && Math.abs(offsetX) < 0.05) {
      setLiveSlice(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSlicing(true);
      try {
        const res = await fetch(`${API_BASE}/api/templates/slice-section`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            template_id: templateId,
            mesh_key: meshKey,
            offset_z_mm: offsetZ,
            offset_y_mm: offsetY,
            offset_x_mm: offsetX,
          }),
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as LiveSliceMap;
        if (!cancelled) setLiveSlice(json);
      } catch {
        // fallback silently
      } finally {
        if (!cancelled) setSlicing(false);
      }
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [templateId, meshKey, offsetZ, offsetY, offsetX]);

  const { top_xy, front_xz, side_yz } = orthoViews.views;
  const iso3d = orthoViews.iso_3d;
  const isoVisPathD = useMemo(() => segmentsToPathD(iso3d?.visible_edges ?? []), [iso3d]);

  const segTop = liveSlice?.top_xy.section_segments ?? top_xy.section_segments;
  const segFront = liveSlice?.front_xz.section_segments ?? front_xz.section_segments;
  const segSide = liveSlice?.side_yz.section_segments ?? side_yz.section_segments;

  const metTop = liveSlice?.top_xy.section_metrics ?? top_xy.section_metrics;
  const metFront = liveSlice?.front_xz.section_metrics ?? front_xz.section_metrics;
  const metSide = liveSlice?.side_yz.section_metrics ?? side_yz.section_metrics;

  const mfg = orthoViews.manufacturing;
  const toleranceMm = mfg?.tolerance_mm ?? 0.15;
  const holeTable = orthoViews.hole_table ?? [];
  const allPitches = useMemo(
    () => [
      ...(top_xy.hole_pitches ?? []).map((p) => ({ ...p, view: "Bằng (XY)" })),
      ...(front_xz.hole_pitches ?? []).map((p) => ({ ...p, view: "Đứng (XZ)" })),
      ...(side_yz.hole_pitches ?? []).map((p) => ({ ...p, view: "Cạnh (YZ)" })),
    ],
    [top_xy, front_xz, side_yz]
  );

  const sheetW = 1060;
  const sheetH = 710;
  const maxSpan = Math.max(L, W, H, 10);
  const viewScale = Math.min(182 / maxSpan, 3.6);
  const isoScale = iso3d
    ? Math.min(410 / Math.max(iso3d.span_mm[0], 10), 146 / Math.max(iso3d.span_mm[1], 10), 3.4)
    : Math.min(168 / maxSpan, 3.2);

  const clampViewport = (zoom: number, panX: number, panY: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const w = sheetW / z;
    const h = sheetH / z;
    const padX = Math.max(sheetW * 0.25, w * 0.35);
    const padY = Math.max(sheetH * 0.25, h * 0.35);
    const loX = Math.min(-padX, sheetW - w + padX);
    const hiX = Math.max(-padX, sheetW - w + padX);
    const loY = Math.min(-padY, sheetH - h + padY);
    const hiY = Math.max(-padY, sheetH - h + padY);
    return {
      zoom: z,
      panX: Math.min(hiX, Math.max(loX, panX)),
      panY: Math.min(hiY, Math.max(loY, panY)),
    };
  };

  const resetZoom = () => setVp({ zoom: 1, panX: 0, panY: 0 });

  const zoomByFactor = (factor: number, anchorSvg?: { x: number; y: number }) => {
    setVp((prev) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor));
      const prevW = sheetW / prev.zoom;
      const prevH = sheetH / prev.zoom;
      const nextW = sheetW / nextZoom;
      const nextH = sheetH / nextZoom;
      const ax = anchorSvg ? anchorSvg.x : prev.panX + prevW / 2;
      const ay = anchorSvg ? anchorSvg.y : prev.panY + prevH / 2;
      const rx = (ax - prev.panX) / prevW;
      const ry = (ay - prev.panY) / prevH;
      return clampViewport(nextZoom, ax - rx * nextW, ay - ry * nextH);
    });
  };

  const focusBox = (bx: number, by: number, bw: number, bh: number) => {
    const pad = 10;
    const z = Math.min(MAX_ZOOM, Math.max(1, Math.min(sheetW / (bw + pad * 2), sheetH / (bh + pad * 2))));
    const w = sheetW / z;
    const h = sheetH / z;
    setVp(clampViewport(z, bx + bw / 2 - w / 2, by + bh / 2 - h / 2));
  };

  const clientToSvgPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());
    return { x: svgPt.x, y: svgPt.y };
  };

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rawFactor = Math.exp(-e.deltaY * 0.0018);
      const factor = Math.min(1.35, Math.max(0.74, rawFactor));
      const anchor = clientToSvgPoint(e.clientX, e.clientY);
      zoomByFactor(factor, anchor ?? undefined);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const isMiddle = e.button === 1;
    const isLeftPan = e.button === 0 && draftTool === "none" && !measureMode;
    if (!isMiddle && !isLeftPan) return;
    const svg = svgRef.current;
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm || ctm.a === 0 || ctm.d === 0) return;
    if (isMiddle) e.preventDefault();
    panDragRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: vp.panX,
      origPanY: vp.panY,
      scaleX: 1 / ctm.a,
      scaleY: 1 / ctm.d,
    };
    setIsPanning(true);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panDragRef.current.active) return;
    const d = panDragRef.current;
    const dxSvg = (e.clientX - d.startClientX) * d.scaleX;
    const dySvg = (e.clientY - d.startClientY) * d.scaleY;
    setVp((prev) => clampViewport(prev.zoom, d.origPanX - dxSvg, d.origPanY - dySvg));
  };

  const endPan = () => {
    if (!panDragRef.current.active) return;
    panDragRef.current.active = false;
    setIsPanning(false);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (measureMode || draftTool !== "none") return;
    if (vp.zoom > 1.05) {
      resetZoom();
    } else {
      const anchor = clientToSvgPoint(e.clientX, e.clientY);
      zoomByFactor(2.2, anchor ?? undefined);
    }
  };

  const handlePickMeasure = (viewKey: ViewKey, ptMm: [number, number]) => {
    if (draftTool === "dim_linear") {
      if (!pendingDim || pendingDim.viewKey !== viewKey) {
        setPendingDim({ viewKey, p1: ptMm });
        onStatus?.(`[INFO] Đã chọn điểm đầu kích thước trên ${viewKey}. Click điểm thứ 2 để ghim.`);
      } else {
        const ann: ManualAnnotation = {
          id: `dim_${Date.now()}`,
          kind: "dim_linear",
          viewKey,
          p1: pendingDim.p1,
          p2: ptMm,
          label: dimTolLabel,
        };
        setManualAnnotations((prev) => [...prev, ann]);
        setPendingDim(null);
        onStatus?.(`[SUCCESS] Đã ghim kích thước tuyến tính thủ công (${dimTolLabel || "chuẩn"}).`);
      }
      return;
    }
    if (draftTool === "gdt_callout") {
      const ann: ManualAnnotation = {
        id: `gdt_${Date.now()}`,
        kind: "gdt_callout",
        viewKey,
        p1: ptMm,
        label: gdtPreset,
      };
      setManualAnnotations((prev) => [...prev, ann]);
      onStatus?.(`[SUCCESS] Đã gắn ghi chú GD&T ${gdtPreset} trên ${viewKey}.`);
      return;
    }
    setMeasure((prev) => {
      if (!prev || prev.viewKey !== viewKey || (prev.p1 && prev.p2)) {
        return { viewKey, p1: ptMm, p2: null };
      }
      return { viewKey, p1: prev.p1, p2: ptMm };
    });
  };

  const exportSvg = async () => {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("viewBox", `0 0 ${sheetW} ${sheetH}`);
    const xml = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const filename = `${partName.replace(/[^a-zA-Z0-9_-]+/g, "_")}_3view_3D_ISO.svg`;
    const saved = await saveExportBlob(blob, filename);
    if (saved.cancelled) return;
    onStatus?.(
      saved.path
        ? `Đã lưu bản vẽ kỹ thuật SVG (3 mặt + 3D) tại ${saved.path}`
        : `Đã xuất bản vẽ kỹ thuật SVG (3 mặt + 3D) cho "${partName}"`
    );
  };

  const export3ViewDxf = async () => {
    if (!meshKey && (!meshVertices || !meshIndices || meshVertices.length < 9)) {
      onStatus?.("Chi tiết này chưa có mesh 3D — hãy dựng khối ở Tab 2 trước khi xuất DXF 3 mặt.");
      return;
    }
    setExportingDxf(true);
    try {
      const res = meshKey
        ? await fetch(`${API_BASE}/api/templates/export-3view-dxf`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              template_id: templateId,
              mesh_key: meshKey,
              part_name: partName,
              offset_z_mm: offsetZ,
              offset_y_mm: offsetY,
              offset_x_mm: offsetX,
              drawing_code: titleBlock.drawingCode,
              tolerance_note: titleBlock.standardNote,
            }),
          })
        : await fetch(`${API_BASE}/api/cad/export-3view-dxf-mesh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              vertices: Array.from(meshVertices || []),
              indices: Array.from(meshIndices || []),
              part_name: partName,
              drawing_code: titleBlock.drawingCode,
              tolerance_note: titleBlock.standardNote,
              manual_annotations: manualAnnotations.map((a) => ({
                kind: a.kind,
                viewKey: a.viewKey,
                p1: a.p1,
                p2: a.p2,
                label: a.label,
              })),
            }),
          });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const out = await res.json();
      const blob = new Blob([out.dxf_content], { type: "application/dxf" });
      const filename = out.filename || `${partName}_3view_3D.dxf`;
      const saved = await saveExportBlob(blob, filename);
      if (saved.cancelled) return;
      onStatus?.(
        `Đã xuất DXF AutoCAD 1:1 (3 mặt chiếu + 3D Isometric, ${(out.size_bytes / 1024).toFixed(1)} KB) tại ${saved.path || out.path}`
      );
    } catch {
      onStatus?.("Không xuất được DXF 3 hình chiếu (hãy khởi động lại engines/server.py)");
    } finally {
      setExportingDxf(false);
    }
  };

  const activeMeasureSummary = useMemo(() => {
    if (!measure?.p1 || !measure.p2) return null;
    const du = Math.abs(measure.p2[0] - measure.p1[0]);
    const dv = Math.abs(measure.p2[1] - measure.p1[1]);
    return {
      dist: Math.hypot(du, dv),
      du,
      dv,
      view:
        measure.viewKey === "top_xy"
          ? "Bằng (XY)"
          : measure.viewKey === "front_xz"
          ? "Đứng (XZ)"
          : "Cạnh (YZ)",
    };
  }, [measure]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "#070b14" }}>
      {/* Row 1: Primary Engineering Drawing Toolbar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 6,
          flexWrap: "wrap",
          padding: "6px 12px",
          background: "#11161f",
          borderBottom: "1px solid #222a36",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <div className="segmented">
            <button
              className={`seg-btn ${sheetMode === "iso_4quad_3d" ? "active" : ""}`}
              style={{ padding: "3px 9px", fontSize: 11 }}
              onClick={() => setSheetMode("iso_4quad_3d")}
            >
              <Box size={12} /> 3 Hình chiếu + 1 Mặt 3D (Chuẩn ISO)
            </button>
            <button
              className={`seg-btn ${sheetMode === "sections_only" ? "active" : ""}`}
              style={{ padding: "3px 9px", fontSize: 11 }}
              onClick={() => setSheetMode("sections_only")}
            >
              <Scissors size={12} /> 3 Mặt cắt A-A / B-B / C-C
            </button>
          </div>

          <button
            className={`tool-btn ${lightPaper ? "active" : ""}`}
            onClick={() => setLightPaper((v) => !v)}
            title="Đổi giữa nền giấy trắng chuẩn in bản vẽ kỹ thuật ISO và nền tối CAD"
          >
            {lightPaper ? <Sun size={12} /> : <Moon size={12} />} {lightPaper ? "Giấy trắng ISO" : "Nền tối CAD"}
          </button>

          <button
            className={`tool-btn ${showHiddenLines ? "active" : ""}`}
            onClick={() => setShowHiddenLines((v) => !v)}
            title="Bật/tắt nét đứt khuất (Hidden Lines)"
          >
            <Eye size={12} /> Nét khuất
          </button>

          <button
            className={`tool-btn ${showCallouts ? "active" : ""}`}
            onClick={() => setShowCallouts((v) => !v)}
            title="Bật/tắt ghi chú lỗ Ø và khoảng cách tâm lỗ"
          >
            <Crosshair size={12} /> Lỗ ({holeTable.length})
          </button>

          <button
            className={`tool-btn ${showStepDims ? "active" : ""}`}
            onClick={() => setShowStepDims((v) => !v)}
            title="Bật/tắt kích thước bậc & gờ mặt phẳng"
          >
            <Layers size={12} /> Kích thước bậc
          </button>

          <button
            className={`tool-btn ${measureMode && draftTool === "measure" ? "active" : ""}`}
            onClick={() => {
              const next = draftTool === "measure" ? "none" : "measure";
              setDraftTool(next);
              setMeasureMode(next === "measure");
              setPendingDim(null);
              setMeasure(null);
            }}
            title="Nhấp 2 điểm bất kỳ trên hình chiếu để đo kích thước thật"
          >
            <Ruler size={12} /> Đo 2 điểm
          </button>

          <button
            className={`tool-btn ${draftTool === "dim_linear" ? "active" : ""}`}
            onClick={() => {
              const next = draftTool === "dim_linear" ? "none" : "dim_linear";
              setDraftTool(next);
              setMeasureMode(next !== "none");
              setPendingDim(null);
            }}
            title="Paperspace: Click 2 điểm trên hình chiếu để ghim kích thước + dung sai ISO"
          >
            <Ruler size={12} /> Ghim K.Thước
          </button>
          {draftTool === "dim_linear" && (
            <select
              className="select"
              style={{ width: 78, padding: "2px 4px", fontSize: 10.5 }}
              value={dimTolLabel}
              onChange={(e) => setDimTolLabel(e.target.value)}
            >
              {DIM_TOL_OPTIONS.map((t) => (
                <option key={t || "none"} value={t}>
                  {t || "Không DS"}
                </option>
              ))}
            </select>
          )}

          <button
            className={`tool-btn ${draftTool === "gdt_callout" ? "active" : ""}`}
            onClick={() => {
              const next = draftTool === "gdt_callout" ? "none" : "gdt_callout";
              setDraftTool(next);
              setMeasureMode(next !== "none");
              setPendingDim(null);
            }}
            title="Paperspace: Click 1 điểm để đặt khung dung sai hình học GD&T ISO 1101"
          >
            <Tag size={12} /> GD&amp;T
          </button>
          {draftTool === "gdt_callout" && (
            <select
              className="select"
              style={{ width: 132, padding: "2px 4px", fontSize: 10.5 }}
              value={gdtPreset}
              onChange={(e) => setGdtPreset(e.target.value)}
            >
              {GDT_PRESET_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {manualAnnotations.length > 0 && (
            <>
              <button
                className="tool-btn"
                title="Hoàn tác ghi chú Paperspace gần nhất"
                onClick={() => setManualAnnotations((prev) => prev.slice(0, -1))}
              >
                <Undo2 size={12} /> ({manualAnnotations.length})
              </button>
              <button
                className="tool-btn"
                title="Xóa hết ghi chú thủ công"
                onClick={() => {
                  setManualAnnotations([]);
                  setPendingDim(null);
                }}
              >
                <Trash2 size={12} />
              </button>
            </>
          )}

          <button
            className={`tool-btn ${showSpecTable ? "active" : ""}`}
            onClick={() => setShowSpecTable((v) => !v)}
          >
            <Table2 size={12} /> Bảng SX
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={() => onEditViewInAutoCad("top_xy")}>
            <PenTool size={11} /> Sửa XY
          </button>
          <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={() => onEditViewInAutoCad("front_xz")}>
            <PenTool size={11} /> Sửa XZ
          </button>
          <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={() => onEditViewInAutoCad("side_yz")}>
            <PenTool size={11} /> Sửa YZ
          </button>
          <span className="tool-divider" />
          <button
            className="btn btn-primary"
            style={{ padding: "4px 9px", fontSize: 11 }}
            disabled={exportingDxf || (!meshKey && (!meshVertices || meshVertices.length < 9))}
            onClick={export3ViewDxf}
          >
            <FileCode2 size={12} /> {exportingDxf ? "Đang xuất..." : "Xuất DXF 1:1"}
          </button>
          <button className="btn" style={{ padding: "4px 8px", fontSize: 11 }} onClick={exportSvg}>
            <Download size={12} /> SVG
          </button>
        </div>
      </div>

      {/* Row 2: Zoom & Quick Quadrant Focus Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
          padding: "4px 12px",
          background: "#0b1019",
          borderBottom: "1px solid #1e2633",
          fontSize: 10.5,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          <button
            className="tool-btn"
            style={{ padding: "2px 6px" }}
            onClick={() => zoomByFactor(1 / 1.25)}
            title="Thu nhỏ bản vẽ"
          >
            <ZoomOut size={12} />
          </button>
          <span
            className="num-val"
            style={{
              minWidth: 46,
              textAlign: "center",
              fontSize: 11,
              fontWeight: 700,
              color: vp.zoom !== 1 ? "#38bdf8" : "#cbd5e1",
            }}
          >
            {Math.round(vp.zoom * 100)}%
          </span>
          <button
            className="tool-btn"
            style={{ padding: "2px 6px" }}
            onClick={() => zoomByFactor(1.25)}
            title="Phóng to bản vẽ (tối đa 1000%)"
          >
            <ZoomIn size={12} />
          </button>
          <button
            className={`tool-btn ${vp.zoom === 1 && vp.panX === 0 && vp.panY === 0 ? "active" : ""}`}
            style={{ padding: "2px 7px", fontSize: 10.5 }}
            onClick={resetZoom}
            title="Khôi phục toàn trang bản vẽ (100%)"
          >
            <Maximize2 size={11} /> Vừa khung
          </button>

          <span className="tool-divider" />
          <span style={{ color: "#64748b", fontSize: 10, fontWeight: 600 }}>Phóng nhanh:</span>
          {sheetMode === "iso_4quad_3d" ? (
            <>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(24, 48, 502, 314)}>
                Đứng (XZ)
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(534, 48, 502, 314)}>
                Cạnh (YZ)
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(24, 370, 502, 316)}>
                Bằng (XY)
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(534, 370, 502, 214)}>
                3D Iso
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(534, 590, 502, 96)}>
                Khung tên
              </button>
            </>
          ) : (
            <>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(24, 50, 330, 636)}>
                Mặt cắt A-A
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(364, 50, 330, 636)}>
                Mặt cắt B-B
              </button>
              <button className="tool-btn" style={{ padding: "2px 7px", fontSize: 10.5 }} onClick={() => focusBox(704, 50, 330, 636)}>
                Mặt cắt C-C
              </button>
            </>
          )}
        </div>

        <span style={{ color: "#64748b", fontSize: 10 }}>
          {measureMode
            ? "Lăn chuột: Phóng to | Giữ chuột giữa kéo: Di chuyển | Nhấp 2 điểm: Đo kích thước"
            : "Lăn chuột: Phóng to tới con trỏ | Kéo chuột trái: Di chuyển | Nhấp đúp: Phóng 220% / Vừa khung"}
        </span>
      </div>

      {/* Row 3: Live Dynamic Section Sliders / Measure Readout */}
      {(sheetMode === "sections_only" || measureMode) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
            padding: "5px 12px",
            background: "#0d131e",
            borderBottom: "1px solid #222a36",
            fontSize: 10.5,
          }}
        >
          {sheetMode === "sections_only" && (
            <>
              <span style={{ color: "#fbbf24", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Scissors size={12} /> Vị trí mặt cắt STL {slicing ? "(đang cắt...)" : ""}:
              </span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#cbd5e1" }}>
                <span>A-A (Z):</span>
                <input type="range" min={-maxZ} max={maxZ} step={0.5} value={offsetZ} onChange={(e) => setOffsetZ(Number(e.target.value))} style={{ width: 92 }} />
                <span className="num-val" style={{ width: 52 }}>{offsetZ >= 0 ? "+" : ""}{offsetZ.toFixed(1)}mm</span>
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#cbd5e1" }}>
                <span>B-B (Y):</span>
                <input type="range" min={-maxY} max={maxY} step={0.5} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} style={{ width: 92 }} />
                <span className="num-val" style={{ width: 52 }}>{offsetY >= 0 ? "+" : ""}{offsetY.toFixed(1)}mm</span>
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#cbd5e1" }}>
                <span>C-C (X):</span>
                <input type="range" min={-maxX} max={maxX} step={0.5} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} style={{ width: 92 }} />
                <span className="num-val" style={{ width: 52 }}>{offsetX >= 0 ? "+" : ""}{offsetX.toFixed(1)}mm</span>
              </label>
              {(offsetZ !== 0 || offsetY !== 0 || offsetX !== 0) && (
                <button
                  className="tool-btn"
                  style={{ padding: "2px 6px", fontSize: 10 }}
                  onClick={() => { setOffsetZ(0); setOffsetY(0); setOffsetX(0); }}
                >
                  <RotateCcw size={10} /> Về 0
                </button>
              )}
            </>
          )}

          {measureMode && (
            <span style={{ marginLeft: "auto", color: "#f472b6", fontWeight: 600 }}>
              {activeMeasureSummary
                ? `Đo [${activeMeasureSummary.view}]: L = ${formatUnit(activeMeasureSummary.dist, unit)} (dU=${formatUnit(activeMeasureSummary.du, unit)}, dV=${formatUnit(activeMeasureSummary.dv, unit)})`
                : "Nhấp 2 điểm bất kỳ trên cùng 1 hình chiếu để đo kích thước thật"}
            </span>
          )}
        </div>
      )}

      {/* Main Body: ISO Blueprint + Production Spec Table */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
        <div
          ref={canvasWrapRef}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={endPan}
          onMouseLeave={endPan}
          onDoubleClick={handleCanvasDoubleClick}
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            padding: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            userSelect: "none",
            cursor: measureMode ? "crosshair" : isPanning ? "grabbing" : "grab",
            background: lightPaper ? "#1e293b" : "#070b14",
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`${vp.panX.toFixed(2)} ${vp.panY.toFixed(2)} ${(sheetW / vp.zoom).toFixed(2)} ${(sheetH / vp.zoom).toFixed(2)}`}
            preserveAspectRatio="xMidYMid meet"
            style={{
              width: "100%",
              height: "100%",
              background: palette.sheetBg,
              border: `1.5px solid ${palette.frameStroke}`,
              borderRadius: 4,
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.45)",
            }}
          >
            {/* ISO A3 Double Border Frame */}
            <rect x={12} y={12} width={sheetW - 24} height={sheetH - 24} fill="none" stroke={palette.frameStroke} strokeWidth={1.6} />
            <rect x={17} y={17} width={sheetW - 34} height={sheetH - 34} fill="none" stroke={palette.panelStroke} strokeWidth={0.9} />

            {/* Drawing Sheet Header */}
            <circle cx={32} cy={33} r={5} fill={partColor} stroke={palette.frameStroke} strokeWidth={0.7} />
            <text x={44} y={37} fill={palette.titleText} fontSize={12.5} fontWeight={700} fontFamily="sans-serif">
              BẢN VẼ KỸ THUẬT SẢN XUẤT (3 HÌNH CHIẾU + 3D) — {partName}
            </text>
            <text x={sheetW - 26} y={37} textAnchor="end" fill={palette.subText} fontSize={10} fontFamily="monospace">
              BAO: {formatUnit(L, unit)} x {formatUnit(W, unit)} x {formatUnit(H, unit)} | THÀNH VỎ: {mfg?.nominal_wall_mm ? `${mfg.nominal_wall_mm.toFixed(2)} mm` : "—"} | {mfg?.tolerance_class ?? "ISO 2768-mK"}
            </text>

            {sheetMode === "iso_4quad_3d" ? (
              <>
                {/* Quadrant 1 (Top-Left): FRONT VIEW (XZ) */}
                <ViewPanelSvg
                  view={front_xz}
                  segments={segFront}
                  metrics={metFront}
                  boxX={24}
                  boxY={48}
                  boxW={502}
                  boxH={314}
                  scale={viewScale}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={showHiddenLines}
                  showCallouts={showCallouts}
                  showStepDims={showStepDims}
                  sectionOnly={false}
                  cuttingLine={{ orientation: "horizontal", offsetMm: offsetZ, label: "A" }}
                  measureActive={measureMode || draftTool !== "none"}
                  measurePts={draftTool === "measure" && measure?.viewKey === "front_xz" ? { p1: measure.p1, p2: measure.p2 } : null}
                  annotations={manualAnnotations.filter((a) => a.viewKey === "front_xz")}
                  pendingDimStart={pendingDim?.viewKey === "front_xz" ? pendingDim.p1 : null}
                  onPickPoint={(pt) => handlePickMeasure("front_xz", pt)}
                />

                {/* Quadrant 2 (Top-Right): SIDE VIEW (YZ) — Horizontally aligned with Front */}
                <ViewPanelSvg
                  view={side_yz}
                  segments={segSide}
                  metrics={metSide}
                  boxX={534}
                  boxY={48}
                  boxW={502}
                  boxH={314}
                  scale={viewScale}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={showHiddenLines}
                  showCallouts={showCallouts}
                  showStepDims={showStepDims}
                  sectionOnly={false}
                  cuttingLine={{ orientation: "vertical", offsetMm: offsetY, label: "B" }}
                  measureActive={measureMode || draftTool !== "none"}
                  measurePts={draftTool === "measure" && measure?.viewKey === "side_yz" ? { p1: measure.p1, p2: measure.p2 } : null}
                  annotations={manualAnnotations.filter((a) => a.viewKey === "side_yz")}
                  pendingDimStart={pendingDim?.viewKey === "side_yz" ? pendingDim.p1 : null}
                  onPickPoint={(pt) => handlePickMeasure("side_yz", pt)}
                />

                {/* Quadrant 3 (Bottom-Left): TOP VIEW (XY) — Vertically aligned with Front */}
                <ViewPanelSvg
                  view={top_xy}
                  segments={segTop}
                  metrics={metTop}
                  boxX={24}
                  boxY={370}
                  boxW={502}
                  boxH={316}
                  scale={viewScale}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={showHiddenLines}
                  showCallouts={showCallouts}
                  showStepDims={showStepDims}
                  sectionOnly={false}
                  cuttingLine={{ orientation: "vertical", offsetMm: offsetX, label: "C" }}
                  measureActive={measureMode || draftTool !== "none"}
                  measurePts={draftTool === "measure" && measure?.viewKey === "top_xy" ? { p1: measure.p1, p2: measure.p2 } : null}
                  annotations={manualAnnotations.filter((a) => a.viewKey === "top_xy")}
                  pendingDimStart={pendingDim?.viewKey === "top_xy" ? pendingDim.p1 : null}
                  onPickPoint={(pt) => handlePickMeasure("top_xy", pt)}
                />

                {/* Quadrant 4 (Bottom-Right Top): TRUE 3D ISOMETRIC VIEW */}
                <g>
                  <rect
                    x={534}
                    y={370}
                    width={502}
                    height={214}
                    fill={palette.panelBg}
                    stroke={palette.panelStroke}
                    strokeWidth={1}
                    rx={2}
                  />
                  <text
                    x={544}
                    y={386}
                    fill={palette.titleText}
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="monospace"
                  >
                    HÌNH CHIẾU TRỤC ĐO 3D (ISOMETRIC VIEW)
                  </text>
                  <text
                    x={1026}
                    y={386}
                    textAnchor="end"
                    fill={palette.subText}
                    fontSize={9}
                    fontFamily="monospace"
                  >
                    TỶ LỆ 3D | L={formatUnit(L, unit)} W={formatUnit(W, unit)} H={formatUnit(H, unit)}
                  </text>

                  {/* 3D Isometric Vector Geometry — Clean ISO 128 HLR (Hidden Lines Removed) */}
                  {iso3d ? (
                    <g transform={`translate(785, 480) scale(${isoScale.toFixed(4)})`}>
                      {isoVisPathD && (
                        <path
                          d={isoVisPathD}
                          fill="none"
                          stroke={palette.visibleStroke}
                          strokeWidth={1.1 / isoScale}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                    </g>
                  ) : (
                    <text x={785} y={482} textAnchor="middle" fill={palette.subText} fontSize={11} fontFamily="monospace">
                      Chưa có dữ liệu trục đo 3D
                    </text>
                  )}

                  {/* Mini Isometric Axes Triad (X, Y, Z) */}
                  <g transform="translate(566, 558)" strokeWidth={1.2} fontFamily="monospace" fontSize={8.5} fontWeight={700}>
                    <line x1={0} y1={0} x2={22} y2={11} stroke="#ef4444" />
                    <text x={25} y={14} fill="#ef4444">X</text>
                    <line x1={0} y1={0} x2={-22} y2={11} stroke="#22c55e" />
                    <text x={-31} y={14} fill="#22c55e">Y</text>
                    <line x1={0} y1={0} x2={0} y2={-24} stroke="#3b82f6" />
                    <text x={-3} y={-27} fill="#3b82f6">Z</text>
                  </g>

                  {/* Production Note Summary Badge in bottom-right of 3D panel */}
                  <text x={1026} y={574} textAnchor="end" fill={palette.dimColor} fontSize={8.8} fontWeight={700} fontFamily="monospace">
                    {mfg?.nominal_wall_mm ? `THÀNH VỎ t≈${mfg.nominal_wall_mm.toFixed(2)}mm (MIN ${mfg.min_wall_mm?.toFixed(2)}mm)` : "KHỐI ĐẶC"} | {holeTable.length} LỖ CHUẨN
                  </text>
                </g>

                {/* Bottom-Right Bottom: ISO Engineering Title Block */}
                <g>
                  <rect x={534} y={590} width={502} height={96} fill={palette.titleBlockBg} stroke={palette.titleBlockBorder} strokeWidth={1.3} />
                  <line x1={534} y1={617} x2={1036} y2={617} stroke={palette.panelStroke} strokeWidth={1} />
                  <line x1={534} y1={651} x2={1036} y2={651} stroke={palette.panelStroke} strokeWidth={1} />
                  <line x1={772} y1={617} x2={772} y2={686} stroke={palette.panelStroke} strokeWidth={1} />
                  <line x1={906} y1={617} x2={906} y2={686} stroke={palette.panelStroke} strokeWidth={1} />

                  <text x={544} y={608} fill={palette.titleText} fontSize={11} fontWeight={700} fontFamily="monospace">
                    {titleBlock.drawingTitle} — {partName}
                  </text>

                  <text x={544} y={631} fill={palette.subText} fontSize={8} fontFamily="monospace">MÃ BẢN VẼ / VẬT LIỆU</text>
                  <text x={544} y={644} fill={palette.dimColor} fontSize={10} fontWeight={700} fontFamily="monospace">
                    {titleBlock.drawingCode} | {materialId}
                  </text>

                  <text x={782} y={631} fill={palette.subText} fontSize={8} fontFamily="monospace">KHỐI LƯỢNG</text>
                  <text x={782} y={644} fill={palette.titleText} fontSize={10} fontWeight={700} fontFamily="monospace">
                    {physics ? `${(physics.mass_kg * 1000).toFixed(1)} g` : "—"}
                  </text>

                  <text x={916} y={631} fill={palette.subText} fontSize={8} fontFamily="monospace">THỂ TÍCH</text>
                  <text x={916} y={644} fill={palette.titleText} fontSize={10} fontWeight={700} fontFamily="monospace">
                    {physics?.volume_cm3 ? `${physics.volume_cm3.toFixed(2)} cm³` : "—"}
                  </text>

                  <text x={544} y={664} fill={palette.subText} fontSize={8} fontFamily="monospace">TIÊU CHUẨN DUNG SAI &amp; NGUỒN</text>
                  <text x={544} y={678} fill={palette.titleText} fontSize={9.2} fontFamily="monospace">{titleBlock.standardNote}</text>

                  <text x={782} y={664} fill={palette.subText} fontSize={8} fontFamily="monospace">ĐƠN VỊ / TỶ LỆ</text>
                  <text x={782} y={678} fill={palette.titleText} fontSize={9.2} fontFamily="monospace">{unit.toUpperCase()} | 1:1 DXF</text>

                  <text x={916} y={664} fill={palette.subText} fontSize={8} fontFamily="monospace">NGÀY LẬP</text>
                  <text x={916} y={678} fill={palette.titleText} fontSize={9.2} fontFamily="monospace">{titleBlock.date}</text>
                </g>
              </>
            ) : (
              /* Enlarged 3 Cross-Sections Mode (A-A, B-B, C-C) */
              <>
                <ViewPanelSvg
                  view={top_xy}
                  segments={segTop}
                  metrics={metTop}
                  boxX={24}
                  boxY={50}
                  boxW={330}
                  boxH={636}
                  scale={Math.min(230 / maxSpan, 4.2)}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={false}
                  showCallouts={false}
                  showStepDims={false}
                  sectionOnly
                  measureActive={measureMode}
                  measurePts={measure?.viewKey === "top_xy" ? { p1: measure.p1, p2: measure.p2 } : null}
                  onPickPoint={(pt) => handlePickMeasure("top_xy", pt)}
                />
                <ViewPanelSvg
                  view={front_xz}
                  segments={segFront}
                  metrics={metFront}
                  boxX={364}
                  boxY={50}
                  boxW={330}
                  boxH={636}
                  scale={Math.min(230 / maxSpan, 4.2)}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={false}
                  showCallouts={false}
                  showStepDims={false}
                  sectionOnly
                  measureActive={measureMode}
                  measurePts={measure?.viewKey === "front_xz" ? { p1: measure.p1, p2: measure.p2 } : null}
                  onPickPoint={(pt) => handlePickMeasure("front_xz", pt)}
                />
                <ViewPanelSvg
                  view={side_yz}
                  segments={segSide}
                  metrics={metSide}
                  boxX={704}
                  boxY={50}
                  boxW={332}
                  boxH={636}
                  scale={Math.min(230 / maxSpan, 4.2)}
                  unit={unit}
                  toleranceMm={toleranceMm}
                  palette={palette}
                  showHiddenLines={false}
                  showCallouts={false}
                  showStepDims={false}
                  sectionOnly
                  measureActive={measureMode}
                  measurePts={measure?.viewKey === "side_yz" ? { p1: measure.p1, p2: measure.p2 } : null}
                  onPickPoint={(pt) => handlePickMeasure("side_yz", pt)}
                />
              </>
            )}
          </svg>
        </div>

        {/* Right Production Spec & Hole Coordinate Table */}
        {showSpecTable && (
          <aside
            style={{
              width: 300,
              borderLeft: "1px solid #222a36",
              background: "#0d121a",
              padding: 10,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              fontSize: 11,
            }}
          >
            <div className="section-card">
              <div className="section-title" style={{ color: "#38bdf8" }}>
                <Table2 size={12} /> Thông số chế tạo (Production Spec)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: 10.5 }}>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Dài X (L)</div>
                  <div style={{ fontWeight: 700, color: "#eef2f6" }}>{formatUnit(L, unit)}</div>
                </div>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Rộng Y (W)</div>
                  <div style={{ fontWeight: 700, color: "#eef2f6" }}>{formatUnit(W, unit)}</div>
                </div>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Cao Z (H)</div>
                  <div style={{ fontWeight: 700, color: "#eef2f6" }}>{formatUnit(H, unit)}</div>
                </div>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Thành vỏ (t)</div>
                  <div style={{ fontWeight: 700, color: "#fbbf24" }}>
                    {mfg?.nominal_wall_mm ? `${mfg.nominal_wall_mm.toFixed(2)} mm` : "Khối đặc"}
                  </div>
                </div>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Thành min</div>
                  <div style={{ fontWeight: 700, color: (mfg?.min_wall_mm ?? 2) < 1.0 ? "#f87171" : "#6ee7b7" }}>
                    {mfg?.min_wall_mm ? `${mfg.min_wall_mm.toFixed(2)} mm` : "—"}
                  </div>
                </div>
                <div style={{ background: "#111827", padding: "5px 7px", borderRadius: 5 }}>
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Khối lượng / V</div>
                  <div style={{ fontWeight: 700, color: "#eef2f6" }}>
                    {physics ? `${(physics.mass_kg * 1000).toFixed(1)}g` : "—"}
                    {physics?.volume_cm3 ? ` / ${physics.volume_cm3.toFixed(1)}cm³` : ""}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 10, color: "#94a3b8", lineHeight: 1.45, marginTop: 4 }}>
                Vật liệu: <b style={{ color: "#e2e8f0" }}>{materialId}</b> | Công nghệ: <b style={{ color: "#e2e8f0" }}>{process}</b>
                <br />
                Dung sai chung: <b style={{ color: "#7dd3fc" }}>{mfg?.tolerance_class ?? "ISO 2768-mK"} (±{toleranceMm}mm)</b>
              </div>
            </div>

            {/* Grouped Hole Summary */}
            <div className="section-card">
              <div className="section-title" style={{ color: "#7dd3fc" }}>
                <Crosshair size={12} /> Bảng tọa độ lỗ 3D ({holeTable.length})
              </div>
              {holeTable.length === 0 ? (
                <div style={{ fontSize: 10.5, color: "#64748b" }}>
                  Không phát hiện lỗ tròn chuẩn trục trên chi tiết này. Dùng <b>Đo 2 điểm</b> hoặc <b>3 Mặt cắt</b> để lấy kích thước chi tiết.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 260, overflowY: "auto" }}>
                  {holeTable.map((h) => (
                    <div
                      key={h.id}
                      style={{
                        padding: "5px 7px",
                        borderRadius: 5,
                        background: "#111827",
                        border: "1px solid #1e293b",
                        fontSize: 10.2,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 700, color: "#38bdf8" }}>
                          {h.id} — Ø{h.diameter_mm.toFixed(2)} mm
                        </span>
                        <span style={{ color: "#64748b", fontSize: 9.5 }}>{h.view_label}</span>
                      </div>
                      <div style={{ color: "#cbd5e1", fontFamily: "monospace", fontSize: 10, marginTop: 2 }}>
                        Tâm: ({h.u_mm >= 0 ? "+" : ""}{h.u_mm.toFixed(1)}, {h.v_mm >= 0 ? "+" : ""}{h.v_mm.toFixed(1)}) | Mép: {h.edge_u_mm.toFixed(1)}/{h.edge_v_mm.toFixed(1)}mm
                      </div>
                      <div style={{ color: "#86efac", fontSize: 9.8, marginTop: 1 }}>{h.note}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hole-to-Hole Pitch Table */}
            {allPitches.length > 0 && (
              <div className="section-card">
                <div className="section-title" style={{ color: "#34d399" }}>
                  <Ruler size={12} /> Khoảng cách tâm lỗ (Pitch)
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 10.2 }}>
                  {allPitches.map((p, i) => (
                    <div key={i} className="field-row" style={{ padding: "3px 6px", background: "#111827", borderRadius: 4 }}>
                      <span style={{ color: "#cbd5e1" }}>
                        <b>{p.from_id}-{p.to_id}</b> ({p.view})
                      </span>
                      <span style={{ color: "#6ee7b7", fontWeight: 700, fontFamily: "monospace" }}>
                        {formatUnit(p.dist_mm, unit)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
