import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  Box,
  Circle,
  Copy,
  Crosshair,
  Edit3,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Hexagon,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  MoveHorizontal,
  MoveVertical,
  Pentagon,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Square,
  Target,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { CadSketch, SketchEntity, SketchEntityOp } from "../types/robocad";
import {
  DISPLAY_UNITS,
  DisplayUnit,
  PAPER_SHEETS,
  PaperSheetId,
  TitleBlockMeta,
  formatUnit,
  fromMm,
  toMm,
} from "../utils/units";

export type SketchTool =
  | "select"
  | "rect"
  | "circle"
  | "ellipse"
  | "regular_polygon"
  | "slot"
  | "polygon"
  | "spline"
  | "iso_hole"
  | "measure";

interface Props {
  sketch: CadSketch;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  activeThreadSize: string;
  activeHoleFit: string;
  unit: DisplayUnit;
  paperSheet: PaperSheetId;
  titleBlock: TitleBlockMeta;
  partName: string;
  materialName: string;
  onUpdateEntities: (entities: SketchEntity[]) => void;
  onBuild3D: () => void;
}

const ISO_HOLE_SPECS: Record<string, { clear: number; tap: number; insert: number; cbore: number }> = {
  M2: { clear: 2.4, tap: 1.6, insert: 3.2, cbore: 4.4 },
  "M2.5": { clear: 2.9, tap: 2.05, insert: 4.0, cbore: 5.4 },
  M3: { clear: 3.4, tap: 2.5, insert: 4.0, cbore: 6.2 },
  M4: { clear: 4.5, tap: 3.3, insert: 5.6, cbore: 8.0 },
  M5: { clear: 5.5, tap: 4.2, insert: 6.4, cbore: 9.5 },
  M6: { clear: 6.6, tap: 5.0, insert: 8.0, cbore: 11.0 },
  M8: { clear: 9.0, tap: 6.8, insert: 9.6, cbore: 14.5 },
};

const ENTITY_LABELS: Record<SketchEntity["type"], string> = {
  rect: "Hình chữ nhật",
  circle: "Hình tròn",
  ellipse: "Hình Elip",
  regular_polygon: "Đa giác đều",
  slot: "Rãnh trượt",
  polygon: "Đa giác tự do",
  spline: "Đường cong Spline",
  curved_wall: "Thành cong (Spline Wall)",
  iso_hole: "Lỗ tiêu chuẩn ISO",
};

interface EntityBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

type OsnapKind = "corner" | "midpoint" | "center" | "quadrant";

interface OsnapPoint {
  x: number;
  y: number;
  kind: OsnapKind;
  label: string;
}

function getEntityBounds(ent: SketchEntity): EntityBounds {
  if (ent.type === "rect") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const w = ent.width ?? 40;
    const h = ent.height ?? 30;
    const rad = ((ent.rotation_deg ?? 0) * Math.PI) / 180;
    const ca = Math.abs(Math.cos(rad));
    const sa = Math.abs(Math.sin(rad));
    const bw = w * ca + h * sa;
    const bh = w * sa + h * ca;
    return { minX: cx - bw / 2, maxX: cx + bw / 2, minY: cy - bh / 2, maxY: cy + bh / 2, cx, cy, w: bw, h: bh };
  }
  if (ent.type === "circle" || ent.type === "regular_polygon") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const r = ent.radius ?? 10;
    return { minX: cx - r, maxX: cx + r, minY: cy - r, maxY: cy + r, cx, cy, w: r * 2, h: r * 2 };
  }
  if (ent.type === "slot") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const len = ent.length ?? 24;
    const h = ent.height ?? 6;
    return { minX: cx - len / 2, maxX: cx + len / 2, minY: cy - h / 2, maxY: cy + h / 2, cx, cy, w: len, h };
  }
  if (ent.type === "ellipse") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const rx = ent.rx ?? 20;
    const ry = ent.ry ?? 12;
    return { minX: cx - rx, maxX: cx + rx, minY: cy - ry, maxY: cy + ry, cx, cy, w: rx * 2, h: ry * 2 };
  }
  if ((ent.type === "polygon" || ent.type === "spline") && ent.points && ent.points.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of ent.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return {
      minX,
      maxX,
      minY,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w: maxX - minX,
      h: maxY - minY,
    };
  }
  const cx = ent.x ?? 0;
  const cy = ent.y ?? 0;
  const sp = ISO_HOLE_SPECS[ent.thread_size ?? "M3"] ?? ISO_HOLE_SPECS.M3;
  const r = sp.clear / 2;
  return { minX: cx - r, maxX: cx + r, minY: cy - r, maxY: cy + r, cx, cy, w: r * 2, h: r * 2 };
}

function extractOsnapPoints(entities: SketchEntity[], excludeId?: string): OsnapPoint[] {
  const pts: OsnapPoint[] = [{ x: 0, y: 0, kind: "center", label: "Gốc (0,0)" }];

  for (const ent of entities) {
    if (ent.id === excludeId) continue;

    if (ent.type === "rect") {
      const cx = ent.x ?? 0;
      const cy = ent.y ?? 0;
      const hw = (ent.width ?? 40) / 2;
      const hh = (ent.height ?? 30) / 2;
      const rad = ((ent.rotation_deg ?? 0) * Math.PI) / 180;
      const ca = Math.cos(rad);
      const sa = Math.sin(rad);
      const rot = (lx: number, ly: number): [number, number] => [
        Number((cx + lx * ca - ly * sa).toFixed(2)),
        Number((cy + lx * sa + ly * ca).toFixed(2)),
      ];
      pts.push({ x: cx, y: cy, kind: "center", label: "Tâm hình" });
      const corners: [number, number][] = [
        rot(-hw, hh),
        rot(hw, hh),
        rot(hw, -hh),
        rot(-hw, -hh),
      ];
      for (const [x, y] of corners) {
        pts.push({ x, y, kind: "corner", label: "Góc" });
      }
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        pts.push({
          x: Number(((a[0] + b[0]) / 2).toFixed(2)),
          y: Number(((a[1] + b[1]) / 2).toFixed(2)),
          kind: "midpoint",
          label: "Trung điểm",
        });
      }
    } else if (ent.type === "circle") {
      const cx = ent.x ?? 0;
      const cy = ent.y ?? 0;
      const r = ent.radius ?? 10;
      pts.push({ x: cx, y: cy, kind: "center", label: "Tâm tròn" });
      pts.push({ x: cx + r, y: cy, kind: "quadrant", label: "1/4 Tròn" });
      pts.push({ x: cx - r, y: cy, kind: "quadrant", label: "1/4 Tròn" });
      pts.push({ x: cx, y: cy + r, kind: "quadrant", label: "1/4 Tròn" });
      pts.push({ x: cx, y: cy - r, kind: "quadrant", label: "1/4 Tròn" });
    } else if (ent.type === "regular_polygon") {
      const cx = ent.x ?? 0;
      const cy = ent.y ?? 0;
      const r = ent.radius ?? 12;
      const sides = ent.sides ?? 6;
      const rad0 = ((ent.rotation_deg ?? 0) * Math.PI) / 180;
      pts.push({ x: cx, y: cy, kind: "center", label: "Tâm ĐG" });
      const verts: [number, number][] = [];
      for (let i = 0; i < sides; i++) {
        const a = rad0 + (i * 2 * Math.PI) / sides;
        const vx = Number((cx + r * Math.cos(a)).toFixed(2));
        const vy = Number((cy + r * Math.sin(a)).toFixed(2));
        verts.push([vx, vy]);
        pts.push({ x: vx, y: vy, kind: "corner", label: "Đỉnh" });
      }
      for (let i = 0; i < sides; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % sides];
        pts.push({
          x: Number(((a[0] + b[0]) / 2).toFixed(2)),
          y: Number(((a[1] + b[1]) / 2).toFixed(2)),
          kind: "midpoint",
          label: "Trung điểm",
        });
      }
    } else if (ent.type === "polygon" && ent.points && ent.points.length >= 3) {
      const b = getEntityBounds(ent);
      pts.push({ x: b.cx, y: b.cy, kind: "center", label: "Tâm" });
      for (let i = 0; i < ent.points.length; i++) {
        const a = ent.points[i];
        const next = ent.points[(i + 1) % ent.points.length];
        pts.push({ x: a[0], y: a[1], kind: "corner", label: "Đỉnh" });
        pts.push({
          x: Number(((a[0] + next[0]) / 2).toFixed(2)),
          y: Number(((a[1] + next[1]) / 2).toFixed(2)),
          kind: "midpoint",
          label: "Trung điểm",
        });
      }
    } else {
      pts.push({ x: ent.x ?? 0, y: ent.y ?? 0, kind: "center", label: ent.type === "iso_hole" ? "Tâm lỗ" : "Tâm" });
    }
  }
  return pts;
}

function translateEntity(ent: SketchEntity, dx: number, dy: number): SketchEntity {
  if ((ent.type === "polygon" || ent.type === "spline") && ent.points) {
    return {
      ...ent,
      points: ent.points.map(([px, py]) => [Number((px + dx).toFixed(3)), Number((py + dy).toFixed(3))]),
    };
  }
  return {
    ...ent,
    x: Number(((ent.x ?? 0) + dx).toFixed(3)),
    y: Number(((ent.y ?? 0) + dy).toFixed(3)),
  };
}

function closedSplineToSvgPath(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 3) return "";
  const p = (i: number) => pts[((i % n) + n) % n];
  let d = `M ${p(0)[0].toFixed(2)} ${(-p(0)[1]).toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = -(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = -(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2[0].toFixed(2)} ${(-p2[1]).toFixed(2)}`;
  }
  return d + " Z";
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 7)}`;
}

function regularPolygonPointsSvg(
  cx: number,
  cySvg: number,
  r: number,
  sides: number,
  rotDeg: number
): string {
  const pts: string[] = [];
  const rad0 = (-rotDeg * Math.PI) / 180;
  for (let i = 0; i < sides; i++) {
    const a = rad0 + (i * 2 * Math.PI) / sides;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cySvg + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

interface InlineDimEdit {
  entityId: string;
  field: "width" | "height" | "diameter" | "radius" | "length" | "margin_left" | "margin_right" | "margin_top" | "margin_bottom";
  label: string;
  valueStr: string;
}

interface ContextMenuState {
  screenX: number;
  screenY: number;
  worldPt: [number, number];
  entityId: string | null;
}

export function SketchCanvas({
  sketch,
  selectedIds,
  onSelectIds,
  activeThreadSize,
  activeHoleFit,
  unit,
  paperSheet,
  titleBlock,
  partName,
  materialName,
  onUpdateEntities,
  onBuild3D,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 960, h: 640 });

  const [tool, setTool] = useState<SketchTool>("rect");
  const [drawOp, setDrawOp] = useState<SketchEntityOp>("add");
  const [regSides, setRegSides] = useState<number>(6);
  const [snapMm, setSnapMm] = useState<number>(5);
  const [osnapEnabled, setOsnapEnabled] = useState<boolean>(true);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(2.4);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cursorMm, setCursorMm] = useState<[number, number]>([0, 0]);
  const [activeOsnap, setActiveOsnap] = useState<OsnapPoint | null>(null);

  // Margin alignment reference mode ("edge" = mép hình, "center" = tâm hình)
  const [marginRefMode, setMarginRefMode] = useState<"edge" | "center">("edge");
  const [marginLeftStr, setMarginLeftStr] = useState("");
  const [marginRightStr, setMarginRightStr] = useState("");
  const [marginTopStr, setMarginTopStr] = useState("");
  const [marginBottomStr, setMarginBottomStr] = useState("");

  // Right-click context menu + precision modal trigger
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [showQuickEditModal, setShowQuickEditModal] = useState(false);

  const unitSpec = DISPLAY_UNITS[unit];
  const paper = PAPER_SHEETS[paperSheet];

  // Inline editable dimension popup
  const [inlineDim, setInlineDim] = useState<InlineDimEdit | null>(null);

  // Smart alignment guide lines while dragging
  const [guides, setGuides] = useState<{
    x: number | null;
    y: number | null;
    labelX?: string;
    labelY?: string;
  }>({ x: null, y: null });

  // Exact spacing inputs between 2 selected entities
  const [spacingMode, setSpacingMode] = useState<"center" | "gap">("center");
  const [spaceDxStr, setSpaceDxStr] = useState<string>("");
  const [spaceDyStr, setSpaceDyStr] = useState<string>("");

  // 2D Measure tool points
  const [measurePts, setMeasurePts] = useState<{
    p1: [number, number] | null;
    p2: [number, number] | null;
  }>({ p1: null, p2: null });

  // Quick 2D Array popover
  const [arrayMode, setArrayMode] = useState<"none" | "linear" | "circular">("none");
  const [arrCount, setArrCount] = useState<number>(4);
  const [arrStepX, setArrStepX] = useState<number>(20);
  const [arrStepY, setArrStepY] = useState<number>(0);

  // Undo / Redo stacks scoped per sketch
  const [undoStack, setUndoStack] = useState<SketchEntity[][]>([]);
  const [redoStack, setRedoStack] = useState<SketchEntity[][]>([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 20 && r.height > 20) {
        setCanvasSize({ w: r.width, h: r.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    onSelectIds([]);
    setPolyPoints([]);
    setArrayMode("none");
    setInlineDim(null);
    setContextMenu(null);
  }, [sketch.id]);

  const fitPaperView = () => {
    setPan({ x: 0, y: 0 });
    if (paper.widthMm > 0 && paper.heightMm > 0) {
      const zx = (canvasSize.w * 0.88) / paper.widthMm;
      const zy = (canvasSize.h * 0.86) / paper.heightMm;
      setZoom(Math.max(0.4, Math.min(8, Number(Math.min(zx, zy).toFixed(3)))));
    } else {
      setZoom(3.0);
    }
  };

  useEffect(() => {
    if (paper.widthMm > 0) fitPaperView();
  }, [paperSheet]);

  // Interactive drag state
  const [dragStart, setDragStart] = useState<[number, number] | null>(null);
  const [dragCurrent, setDragCurrent] = useState<[number, number] | null>(null);
  const [polyPoints, setPolyPoints] = useState<[number, number][]>([]);
  const [movingEntity, setMovingEntity] = useState<{
    id: string;
    startCursor: [number, number];
    origEntity: SketchEntity;
    snapshotBeforeMove: SketchEntity[];
    hasMoved: boolean;
  } | null>(null);
  const [panning, setPanning] = useState<{
    startClient: [number, number];
    origPan: { x: number; y: number };
    isRightButton: boolean;
    movedPx: number;
    targetEntityId: string | null;
  } | null>(null);

  const commitEntities = (next: SketchEntity[]) => {
    setUndoStack((prev) => [...prev.slice(-29), sketch.entities]);
    setRedoStack([]);
    onUpdateEntities(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, sketch.entities]);
    onUpdateEntities(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, sketch.entities]);
    onUpdateEntities(next);
  };

  const snap = (v: number) => (snapMm > 0 ? Math.round(v / snapMm) * snapMm : Number(v.toFixed(1)));

  const vbW = canvasSize.w / zoom;
  const vbH = canvasSize.h / zoom;
  const vbX = -vbW / 2 - pan.x / zoom;
  const vbY = -vbH / 2 - pan.y / zoom;
  const pxScale = 1 / zoom;

  const osnapPoints = useMemo(
    () => extractOsnapPoints(sketch.entities, movingEntity?.id),
    [sketch.entities, movingEntity?.id]
  );

  const rawClientToWorldMm = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      return [Number(pt.x.toFixed(2)), Number((-pt.y).toFixed(2))];
    }
    const rect = svg.getBoundingClientRect();
    const cx = rect.width / 2 + pan.x;
    const cy = rect.height / 2 + pan.y;
    return [Number(((clientX - rect.left - cx) / zoom).toFixed(2)), Number((-(clientY - rect.top - cy) / zoom).toFixed(2))];
  };

  const findNearestOsnap = (wx: number, wy: number): OsnapPoint | null => {
    if (!osnapEnabled) return null;
    const tol = 11 * pxScale;
    let best: OsnapPoint | null = null;
    let bestD = tol;
    for (const p of osnapPoints) {
      const d = Math.hypot(p.x - wx, p.y - wy);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  };

  const clientToWorldMm = (clientX: number, clientY: number, applySnap = true): [number, number] => {
    const [wx, wy] = rawClientToWorldMm(clientX, clientY);
    if (applySnap) {
      const hit = findNearestOsnap(wx, wy);
      if (hit) {
        setActiveOsnap(hit);
        return [hit.x, hit.y];
      }
      setActiveOsnap(null);
      return [snap(wx), snap(wy)];
    }
    return [wx, wy];
  };

  const selectedEntities = useMemo(
    () => selectedIds.map((id) => sketch.entities.find((e) => e.id === id)).filter((e): e is SketchEntity => Boolean(e)),
    [sketch.entities, selectedIds]
  );

  const selectedEntity = selectedEntities[0] ?? null;
  const secondEntity = selectedEntities[1] ?? null;

  // ISO Paper Sheet & Title Block coordinates in SVG world (mm)
  const sheetRect = useMemo(() => {
    if (paper.widthMm <= 0 || paper.heightMm <= 0) return null;
    const w = paper.widthMm;
    const h = paper.heightMm;
    const x = -w / 2;
    const y = -h / 2;
    const ix = x + 20;
    const iy = y + 10;
    const iw = w - 30;
    const ih = h - 20;
    const tbW = Math.min(140, iw * 0.62);
    const tbH = 38;
    const tbX = ix + iw - tbW;
    const tbY = iy + ih - tbH;
    return { x, y, w, h, ix, iy, iw, ih, tbX, tbY, tbW, tbH };
  }, [paper]);

  // Reference Frame (Parent Solid or Paper Inner Frame) for Margin Alignment (Lề trái/phải/trên/dưới)
  const marginContext = useMemo(() => {
    if (!selectedEntity || selectedEntities.length !== 1) return null;
    const selB = getEntityBounds(selectedEntity);

    // Prefer largest other "add" solid entity as parent plate boundary
    const otherSolids = sketch.entities
      .filter((e) => e.id !== selectedEntity.id && e.op === "add" && e.type !== "iso_hole")
      .map((e) => ({ ent: e, b: getEntityBounds(e) }))
      .sort((a, b) => b.b.w * b.b.h - a.b.w * a.b.h);

    let refB: EntityBounds | null = null;
    let refLabel = "";
    if (otherSolids.length > 0) {
      refB = otherSolids[0].b;
      refLabel = `Khung nền (${formatUnit(refB.w, unit)} x ${formatUnit(refB.h, unit)})`;
    } else if (sheetRect) {
      // Note SVG Y is inverted vs World Y
      refB = {
        minX: sheetRect.ix,
        maxX: sheetRect.ix + sheetRect.iw,
        minY: -(sheetRect.iy + sheetRect.ih),
        maxY: -sheetRect.iy,
        cx: sheetRect.ix + sheetRect.iw / 2,
        cy: -(sheetRect.iy + sheetRect.ih / 2),
        w: sheetRect.iw,
        h: sheetRect.ih,
      };
      refLabel = `Khổ giấy ${paperSheet.replace("_L", "").replace("_P", "")}`;
    }
    if (!refB) return null;

    const useCenter = marginRefMode === "center" || selectedEntity.type === "iso_hole";
    const left = useCenter ? selB.cx - refB.minX : selB.minX - refB.minX;
    const right = useCenter ? refB.maxX - selB.cx : refB.maxX - selB.maxX;
    const top = useCenter ? refB.maxY - selB.cy : refB.maxY - selB.maxY;
    const bottom = useCenter ? selB.cy - refB.minY : selB.minY - refB.minY;

    return { selB, refB, refLabel, useCenter, left, right, top, bottom };
  }, [selectedEntity, selectedEntities.length, sketch.entities, sheetRect, paperSheet, marginRefMode, unit]);

  // Sync margin input strings when selection changes
  useEffect(() => {
    if (!marginContext) return;
    setMarginLeftStr(String(fromMm(marginContext.left, unit)));
    setMarginRightStr(String(fromMm(marginContext.right, unit)));
    setMarginTopStr(String(fromMm(marginContext.top, unit)));
    setMarginBottomStr(String(fromMm(marginContext.bottom, unit)));
  }, [marginContext, unit]);

  // Apply exact margin distance from Left / Right / Top / Bottom edge of reference frame!
  const applyMarginDistance = (edge: "left" | "right" | "top" | "bottom", valueDisplay?: number) => {
    if (!selectedEntity || !marginContext) return;
    const { selB, refB, useCenter } = marginContext;
    const rawStr =
      edge === "left"
        ? marginLeftStr
        : edge === "right"
        ? marginRightStr
        : edge === "top"
        ? marginTopStr
        : marginBottomStr;
    const valDisp = valueDisplay !== undefined ? valueDisplay : Number(rawStr);
    if (!Number.isFinite(valDisp)) return;
    const valMm = toMm(valDisp, unit);

    let dx = 0;
    let dy = 0;
    if (edge === "left") {
      dx = useCenter ? refB.minX + valMm - selB.cx : refB.minX + valMm - selB.minX;
    } else if (edge === "right") {
      dx = useCenter ? refB.maxX - valMm - selB.cx : refB.maxX - valMm - selB.maxX;
    } else if (edge === "top") {
      dy = useCenter ? refB.maxY - valMm - selB.cy : refB.maxY - valMm - selB.maxY;
    } else if (edge === "bottom") {
      dy = useCenter ? refB.minY + valMm - selB.cy : refB.minY + valMm - selB.minY;
    }
    commitEntities(sketch.entities.map((e) => (e.id === selectedEntity.id ? translateEntity(e, dx, dy) : e)));
  };

  const centerInParent = () => {
    if (!selectedEntity || !marginContext) return;
    const { selB, refB } = marginContext;
    commitEntities(
      sketch.entities.map((e) =>
        e.id === selectedEntity.id ? translateEntity(e, refB.cx - selB.cx, refB.cy - selB.cy) : e
      )
    );
  };

  // Sync spacing inputs when 2 entities are selected
  useEffect(() => {
    if (!selectedEntity || !secondEntity) return;
    const b1 = getEntityBounds(selectedEntity);
    const b2 = getEntityBounds(secondEntity);
    if (spacingMode === "center") {
      setSpaceDxStr(String(fromMm(b2.cx - b1.cx, unit)));
      setSpaceDyStr(String(fromMm(b2.cy - b1.cy, unit)));
    } else {
      const gapX = b2.cx >= b1.cx ? b2.minX - b1.maxX : b1.minX - b2.maxX;
      const gapY = b2.cy >= b1.cy ? b2.minY - b1.maxY : b1.minY - b2.maxY;
      setSpaceDxStr(String(fromMm(gapX, unit)));
      setSpaceDyStr(String(fromMm(gapY, unit)));
    }
  }, [selectedEntity, secondEntity, spacingMode, unit]);

  const updateSingleEntity = (id: string, patch: Partial<SketchEntity>, recordHistory = true) => {
    const next = sketch.entities.map((e) => (e.id === id ? { ...e, ...patch } : e));
    if (recordHistory) commitEntities(next);
    else onUpdateEntities(next);
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    const delSet = new Set(selectedIds);
    commitEntities(sketch.entities.filter((e) => !delSet.has(e.id)));
    onSelectIds([]);
    setArrayMode("none");
    setInlineDim(null);
    setContextMenu(null);
  };

  const duplicateSelected = () => {
    if (selectedEntities.length === 0) return;
    const copies = selectedEntities.map((ent) => ({
      ...translateEntity(ent, 10, 10),
      id: makeId(ent.type),
    }));
    commitEntities([...sketch.entities, ...copies]);
    onSelectIds(copies.map((c) => c.id));
  };

  const mirrorSelected = (axis: "X" | "Y") => {
    if (selectedEntities.length === 0) return;
    const copies = selectedEntities.map((ent) => {
      const copy: SketchEntity = { ...ent, id: makeId(ent.type) };
      if (copy.type === "polygon" && copy.points) {
        copy.points = copy.points.map(([px, py]) => (axis === "X" ? [px, -py] : [-px, py]));
      } else {
        if (axis === "X") copy.y = -(copy.y ?? 0);
        else copy.x = -(copy.x ?? 0);
      }
      return copy;
    });
    commitEntities([...sketch.entities, ...copies]);
    onSelectIds(copies.map((c) => c.id));
  };

  const reorderEntity = (id: string, dir: "front" | "back") => {
    const target = sketch.entities.find((e) => e.id === id);
    if (!target) return;
    const rest = sketch.entities.filter((e) => e.id !== id);
    commitEntities(dir === "front" ? [...rest, target] : [target, ...rest]);
  };

  const alignSelected = (
    mode:
      | "origin"
      | "center_x0"
      | "center_y0"
      | "left"
      | "center_x"
      | "right"
      | "top"
      | "center_y"
      | "bottom"
      | "distribute_x"
      | "distribute_y"
  ) => {
    if (selectedEntities.length === 0) return;
    const boundsMap = new Map(selectedEntities.map((e) => [e.id, getEntityBounds(e)]));
    const refBounds = boundsMap.get(selectedEntities[0].id)!;
    const allMinX = Math.min(...selectedEntities.map((e) => boundsMap.get(e.id)!.minX));
    const allMaxX = Math.max(...selectedEntities.map((e) => boundsMap.get(e.id)!.maxX));
    const allMinY = Math.min(...selectedEntities.map((e) => boundsMap.get(e.id)!.minY));
    const allMaxY = Math.max(...selectedEntities.map((e) => boundsMap.get(e.id)!.maxY));
    const selSet = new Set(selectedIds);

    if ((mode === "distribute_x" || mode === "distribute_y") && selectedEntities.length >= 3) {
      const sorted = [...selectedEntities].sort((a, b) => {
        const ba = boundsMap.get(a.id)!;
        const bb = boundsMap.get(b.id)!;
        return mode === "distribute_x" ? ba.cx - bb.cx : ba.cy - bb.cy;
      });
      const firstB = boundsMap.get(sorted[0].id)!;
      const lastB = boundsMap.get(sorted[sorted.length - 1].id)!;
      const shifts = new Map<string, [number, number]>();
      sorted.forEach((e, idx) => {
        const b = boundsMap.get(e.id)!;
        const frac = idx / (sorted.length - 1);
        if (mode === "distribute_x") {
          shifts.set(e.id, [firstB.cx + (lastB.cx - firstB.cx) * frac - b.cx, 0]);
        } else {
          shifts.set(e.id, [0, firstB.cy + (lastB.cy - firstB.cy) * frac - b.cy]);
        }
      });
      commitEntities(
        sketch.entities.map((e) => {
          const sh = shifts.get(e.id);
          return sh ? translateEntity(e, sh[0], sh[1]) : e;
        })
      );
      return;
    }

    const next = sketch.entities.map((e) => {
      if (!selSet.has(e.id)) return e;
      const b = boundsMap.get(e.id)!;
      if (mode === "origin") return translateEntity(e, -b.cx, -b.cy);
      if (mode === "center_x0") return translateEntity(e, -b.cx, 0);
      if (mode === "center_y0") return translateEntity(e, 0, -b.cy);
      if (mode === "left") return translateEntity(e, allMinX - b.minX, 0);
      if (mode === "right") return translateEntity(e, allMaxX - b.maxX, 0);
      if (mode === "center_x") return translateEntity(e, refBounds.cx - b.cx, 0);
      if (mode === "top") return translateEntity(e, 0, allMaxY - b.maxY);
      if (mode === "bottom") return translateEntity(e, 0, allMinY - b.minY);
      if (mode === "center_y") return translateEntity(e, 0, refBounds.cy - b.cy);
      return e;
    });
    commitEntities(next);
  };

  const applyExactSpacing = (axis: "x" | "y" | "both") => {
    if (!selectedEntity || !secondEntity) return;
    const b1 = getEntityBounds(selectedEntity);
    const b2 = getEntityBounds(secondEntity);
    const wantDxMm = toMm(Number(spaceDxStr) || 0, unit);
    const wantDyMm = toMm(Number(spaceDyStr) || 0, unit);
    let moveX = 0;
    let moveY = 0;

    if (axis === "x" || axis === "both") {
      if (spacingMode === "center") moveX = b1.cx + wantDxMm - b2.cx;
      else {
        const sign = b2.cx >= b1.cx ? 1 : -1;
        const targetCx = sign >= 0 ? b1.maxX + wantDxMm + b2.w / 2 : b1.minX - wantDxMm - b2.w / 2;
        moveX = targetCx - b2.cx;
      }
    }
    if (axis === "y" || axis === "both") {
      if (spacingMode === "center") moveY = b1.cy + wantDyMm - b2.cy;
      else {
        const sign = b2.cy >= b1.cy ? 1 : -1;
        const targetCy = sign >= 0 ? b1.maxY + wantDyMm + b2.h / 2 : b1.minY - wantDyMm - b2.h / 2;
        moveY = targetCy - b2.cy;
      }
    }
    commitEntities(
      sketch.entities.map((e) => (e.id === secondEntity.id ? translateEntity(e, moveX, moveY) : e))
    );
  };

  const applyInlineDim = () => {
    if (!inlineDim) return;
    const numDisplay = Number(inlineDim.valueStr);
    if (!Number.isFinite(numDisplay)) {
      setInlineDim(null);
      return;
    }
    if (inlineDim.field === "margin_left") applyMarginDistance("left", numDisplay);
    else if (inlineDim.field === "margin_right") applyMarginDistance("right", numDisplay);
    else if (inlineDim.field === "margin_top") applyMarginDistance("top", numDisplay);
    else if (inlineDim.field === "margin_bottom") applyMarginDistance("bottom", numDisplay);
    else if (numDisplay > 0) {
      const valMm = Math.max(0.5, toMm(numDisplay, unit));
      if (inlineDim.field === "width") updateSingleEntity(inlineDim.entityId, { width: valMm });
      else if (inlineDim.field === "height") updateSingleEntity(inlineDim.entityId, { height: valMm });
      else if (inlineDim.field === "diameter") updateSingleEntity(inlineDim.entityId, { radius: Number((valMm / 2).toFixed(3)) });
      else if (inlineDim.field === "radius") updateSingleEntity(inlineDim.entityId, { radius: valMm });
      else if (inlineDim.field === "length") updateSingleEntity(inlineDim.entityId, { length: valMm });
    }
    setInlineDim(null);
  };

  const apply2DArray = () => {
    if (!selectedEntity || arrCount < 2) return;
    const created: SketchEntity[] = [];
    if (arrayMode === "linear") {
      const stepXMm = toMm(arrStepX, unit);
      const stepYMm = toMm(arrStepY, unit);
      for (let i = 1; i < arrCount; i++) {
        created.push({
          ...translateEntity(selectedEntity, stepXMm * i, stepYMm * i),
          id: makeId(selectedEntity.type),
        });
      }
    } else if (arrayMode === "circular") {
      const x0 = selectedEntity.x ?? 0;
      const y0 = selectedEntity.y ?? 0;
      const r = Math.hypot(x0, y0);
      const baseAngle = Math.atan2(y0, x0);
      for (let i = 1; i < arrCount; i++) {
        const ang = baseAngle + (i * 2 * Math.PI) / arrCount;
        const degDelta = (i * 360) / arrCount;
        const copy: SketchEntity = { ...selectedEntity, id: makeId(selectedEntity.type) };
        if (copy.type === "polygon" && copy.points) {
          const rad = (degDelta * Math.PI) / 180;
          const ca = Math.cos(rad);
          const sa = Math.sin(rad);
          copy.points = copy.points.map(([px, py]) => [
            Number((px * ca - py * sa).toFixed(2)),
            Number((px * sa + py * ca).toFixed(2)),
          ]);
        } else {
          copy.x = Number((r * Math.cos(ang)).toFixed(2));
          copy.y = Number((r * Math.sin(ang)).toFixed(2));
          if (copy.rotation_deg !== undefined) {
            copy.rotation_deg = Number((copy.rotation_deg + degDelta).toFixed(1));
          }
        }
        created.push(copy);
      }
    }
    if (created.length > 0) commitEntities([...sketch.entities, ...created]);
    setArrayMode("none");
  };

  const finishPolygon = (pts: [number, number][]) => {
    if (pts.length >= 3) {
      const isSpline = tool === "spline";
      const ent: SketchEntity = {
        id: makeId(isSpline ? "spline" : "poly"),
        type: isSpline ? "spline" : "polygon",
        op: drawOp,
        points: pts,
      };
      commitEntities([...sketch.entities, ent]);
      onSelectIds([ent.id]);
    }
    setPolyPoints([]);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      if (e.key === "Escape") {
        setTool("select");
        setPolyPoints([]);
        setDragStart(null);
        setDragCurrent(null);
        onSelectIds([]);
        setArrayMode("none");
        setInlineDim(null);
        setContextMenu(null);
        setShowQuickEditModal(false);
        setMeasurePts({ p1: null, p2: null });
      } else if (e.key === "Enter" && polyPoints.length >= 3) {
        finishPolygon(polyPoints);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        deleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        onSelectIds(sketch.entities.map((ent) => ent.id));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && selectedIds.length > 0) {
        e.preventDefault();
        duplicateSelected();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "v") setTool("select");
        else if (k === "r") setTool("rect");
        else if (k === "c") setTool("circle");
        else if (k === "h") setTool("iso_hole");
        else if (k === "m") {
          setTool("measure");
          setMeasurePts({ p1: null, p2: null });
        } else if (k === "f") {
          e.preventDefault();
          fitPaperView();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    setContextMenu(null);
    if (e.button === 1 || e.button === 2 || e.altKey) {
      e.preventDefault();
      setPanning({
        startClient: [e.clientX, e.clientY],
        origPan: { ...pan },
        isRightButton: e.button === 2,
        movedPx: 0,
        targetEntityId: null,
      });
      return;
    }

    const pt = clientToWorldMm(e.clientX, e.clientY);

    if (tool === "select") {
      onSelectIds([]);
      setArrayMode("none");
      setInlineDim(null);
      return;
    }

    if (tool === "measure") {
      setMeasurePts((prev) =>
        !prev.p1 || (prev.p1 && prev.p2) ? { p1: pt, p2: null } : { p1: prev.p1, p2: pt }
      );
      return;
    }

    if (tool === "iso_hole") {
      const ent: SketchEntity = {
        id: makeId("hole"),
        type: "iso_hole",
        op: "cut",
        x: pt[0],
        y: pt[1],
        thread_size: activeThreadSize,
        hole_fit: activeHoleFit,
      };
      commitEntities([...sketch.entities, ent]);
      onSelectIds([ent.id]);
      return;
    }

    if (tool === "polygon" || tool === "spline") {
      if (polyPoints.length >= 3) {
        const first = polyPoints[0];
        if (Math.hypot(pt[0] - first[0], pt[1] - first[1]) <= Math.max(4, snapMm * 1.1)) {
          finishPolygon(polyPoints);
          return;
        }
      }
      setPolyPoints((prev) => [...prev, pt]);
      return;
    }

    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (panning) {
      const dxPx = e.clientX - panning.startClient[0];
      const dyPx = e.clientY - panning.startClient[1];
      const dist = Math.hypot(dxPx, dyPx);
      setPanning({ ...panning, movedPx: Math.max(panning.movedPx, dist) });
      if (dist >= 4 || !panning.isRightButton) {
        setPan({
          x: panning.origPan.x + dxPx,
          y: panning.origPan.y + dyPx,
        });
      }
      return;
    }

    const pt = clientToWorldMm(e.clientX, e.clientY);
    setCursorMm(pt);

    if (movingEntity) {
      const rawPt = rawClientToWorldMm(e.clientX, e.clientY);
      let dx = rawPt[0] - movingEntity.startCursor[0];
      let dy = rawPt[1] - movingEntity.startCursor[1];
      if (snapMm > 0) {
        dx = Math.round(dx / snapMm) * snapMm;
        dy = Math.round(dy / snapMm) * snapMm;
      }

      // Smart Corner, Edge & Center Alignment Guides against origin & all other entities
      const origB = getEntityBounds(movingEntity.origEntity);
      const tol = Math.max(2.2, 7 * pxScale);

      const xTargets: Array<{ val: number; tag: string }> = [{ val: 0, tag: "X=0" }];
      const yTargets: Array<{ val: number; tag: string }> = [{ val: 0, tag: "Y=0" }];
      for (const other of sketch.entities) {
        if (other.id === movingEntity.id) continue;
        const ob = getEntityBounds(other);
        xTargets.push(
          { val: ob.cx, tag: "Tâm X" },
          { val: ob.minX, tag: "Cạnh trái" },
          { val: ob.maxX, tag: "Cạnh phải" }
        );
        yTargets.push(
          { val: ob.cy, tag: "Tâm Y" },
          { val: ob.minY, tag: "Cạnh dưới" },
          { val: ob.maxY, tag: "Cạnh trên" }
        );
      }

      const myXAnchors = [
        { cur: origB.cx + dx, base: origB.cx, name: "Tâm" },
        { cur: origB.minX + dx, base: origB.minX, name: "Trái" },
        { cur: origB.maxX + dx, base: origB.maxX, name: "Phải" },
      ];
      const myYAnchors = [
        { cur: origB.cy + dy, base: origB.cy, name: "Tâm" },
        { cur: origB.minY + dy, base: origB.minY, name: "Dưới" },
        { cur: origB.maxY + dy, base: origB.maxY, name: "Trên" },
      ];

      let gx: number | null = null;
      let gy: number | null = null;
      let labelX = "";
      let labelY = "";

      let bestDxErr = tol;
      for (const a of myXAnchors) {
        for (const t of xTargets) {
          const err = Math.abs(a.cur - t.val);
          if (err < bestDxErr) {
            bestDxErr = err;
            dx = t.val - a.base;
            gx = t.val;
            labelX = `${a.name} -> ${t.tag}`;
          }
        }
      }

      let bestDyErr = tol;
      for (const a of myYAnchors) {
        for (const t of yTargets) {
          const err = Math.abs(a.cur - t.val);
          if (err < bestDyErr) {
            bestDyErr = err;
            dy = t.val - a.base;
            gy = t.val;
            labelY = `${a.name} -> ${t.tag}`;
          }
        }
      }
      setGuides({ x: gx, y: gy, labelX, labelY });

      if (dx !== 0 || dy !== 0) {
        if (!movingEntity.hasMoved) {
          setMovingEntity({ ...movingEntity, hasMoved: true });
        }
        const shifted = translateEntity(movingEntity.origEntity, dx, dy);
        updateSingleEntity(movingEntity.origEntity.id, shifted, false);
      }
      return;
    }

    if (dragStart) {
      setDragCurrent(pt);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (panning) {
      // Short right-click (< 5px drag) opens professional CAD Context Menu!
      if (panning.isRightButton && panning.movedPx < 5) {
        const containerRect = containerRef.current?.getBoundingClientRect();
        const relX = containerRect ? e.clientX - containerRect.left : 120;
        const relY = containerRect ? e.clientY - containerRect.top : 120;
        const worldPt = clientToWorldMm(e.clientX, e.clientY);
        if (panning.targetEntityId) {
          onSelectIds([panning.targetEntityId]);
        }
        setContextMenu({
          screenX: Math.min(relX, Math.max(20, canvasSize.w - 235)),
          screenY: Math.min(relY, Math.max(20, canvasSize.h - 290)),
          worldPt,
          entityId: panning.targetEntityId,
        });
      }
      setPanning(null);
      return;
    }
    if (movingEntity) {
      setGuides({ x: null, y: null });
      if (movingEntity.hasMoved) {
        setUndoStack((prev) => [...prev.slice(-29), movingEntity.snapshotBeforeMove]);
        setRedoStack([]);
      }
      setMovingEntity(null);
      return;
    }
    if (!dragStart || !dragCurrent) return;

    const [x0, y0] = dragStart;
    const [x1, y1] = dragCurrent;

    if (tool === "rect") {
      const w = Math.abs(x1 - x0);
      const h = Math.abs(y1 - y0);
      if (w >= 2 && h >= 2) {
        const ent: SketchEntity = {
          id: makeId("rect"),
          type: "rect",
          op: drawOp,
          x: Number(((x0 + x1) / 2).toFixed(2)),
          y: Number(((y0 + y1) / 2).toFixed(2)),
          width: Number(w.toFixed(2)),
          height: Number(h.toFixed(2)),
          corner_radius: 0,
          rotation_deg: 0,
        };
        commitEntities([...sketch.entities, ent]);
        onSelectIds([ent.id]);
      }
    } else if (tool === "circle") {
      const r = Math.hypot(x1 - x0, y1 - y0);
      if (r >= 1.0) {
        const ent: SketchEntity = {
          id: makeId("circ"),
          type: "circle",
          op: drawOp,
          x: x0,
          y: y0,
          radius: Number(r.toFixed(2)),
        };
        commitEntities([...sketch.entities, ent]);
        onSelectIds([ent.id]);
      }
    } else if (tool === "ellipse") {
      const rx = Math.abs(x1 - x0) / 2;
      const ry = Math.abs(y1 - y0) / 2;
      if (rx >= 1.5 && ry >= 1.5) {
        const ent: SketchEntity = {
          id: makeId("elip"),
          type: "ellipse",
          op: drawOp,
          x: Number(((x0 + x1) / 2).toFixed(2)),
          y: Number(((y0 + y1) / 2).toFixed(2)),
          rx: Number(rx.toFixed(2)),
          ry: Number(ry.toFixed(2)),
          rotation_deg: 0,
        };
        commitEntities([...sketch.entities, ent]);
        onSelectIds([ent.id]);
      }
    } else if (tool === "regular_polygon") {
      const r = Math.hypot(x1 - x0, y1 - y0);
      if (r >= 2.0) {
        const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        const ent: SketchEntity = {
          id: makeId("rpoly"),
          type: "regular_polygon",
          op: drawOp,
          x: x0,
          y: y0,
          radius: Number(r.toFixed(2)),
          sides: regSides,
          rotation_deg: Number(angle.toFixed(1)),
        };
        commitEntities([...sketch.entities, ent]);
        onSelectIds([ent.id]);
      }
    } else if (tool === "slot") {
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist >= 4.0) {
        const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        const ent: SketchEntity = {
          id: makeId("slot"),
          type: "slot",
          op: drawOp,
          x: Number(((x0 + x1) / 2).toFixed(2)),
          y: Number(((y0 + y1) / 2).toFixed(2)),
          length: Number((dist + 6).toFixed(2)),
          height: 6,
          rotation_deg: Number(angle.toFixed(1)),
        };
        commitEntities([...sketch.entities, ent]);
        onSelectIds([ent.id]);
      }
    }

    setDragStart(null);
    setDragCurrent(null);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.35, Math.min(14, Number((z * factor).toFixed(3)))));
  };

  const solidCount = sketch.entities.filter((e) => e.op === "add" && e.type !== "iso_hole").length;
  const cutCount = sketch.entities.length - solidCount;

  const openDimEditor = (
    e: React.MouseEvent,
    entityId: string,
    field: InlineDimEdit["field"],
    label: string,
    valMm: number
  ) => {
    e.stopPropagation();
    onSelectIds([entityId]);
    setInlineDim({
      entityId,
      field,
      label,
      valueStr: String(fromMm(valMm, unit)),
    });
  };

  const renderEntity = (ent: SketchEntity) => {
    const selIdx = selectedIds.indexOf(ent.id);
    const isSel = selIdx >= 0;
    const isCut = ent.op === "cut" || ent.type === "iso_hole";
    const stroke = selIdx === 0 ? "#facc15" : isSel ? "#fb923c" : isCut ? "#f43f5e" : "#38bdf8";
    const fill = isCut ? "rgba(244, 63, 94, 0.13)" : "rgba(56, 189, 248, 0.14)";
    const dash = isCut ? `${4 * pxScale} ${2.5 * pxScale}` : undefined;

    const onEntityMouseDown = (e: React.MouseEvent) => {
      // Right-click on entity: prepare context menu (or pan if dragged)
      if (e.button === 2) {
        e.stopPropagation();
        e.preventDefault();
        setContextMenu(null);
        setPanning({
          startClient: [e.clientX, e.clientY],
          origPan: { ...pan },
          isRightButton: true,
          movedPx: 0,
          targetEntityId: ent.id,
        });
        return;
      }
      if (tool !== "select") return;
      e.stopPropagation();
      setContextMenu(null);
      if (e.shiftKey) {
        if (isSel) onSelectIds(selectedIds.filter((id) => id !== ent.id));
        else onSelectIds([...selectedIds, ent.id]);
        return;
      }
      onSelectIds([ent.id]);
      const pt = rawClientToWorldMm(e.clientX, e.clientY);
      setMovingEntity({
        id: ent.id,
        startCursor: pt,
        origEntity: ent,
        snapshotBeforeMove: sketch.entities,
        hasMoved: false,
      });
    };

    if (ent.type === "rect") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const w = ent.width ?? 40;
      const h = ent.height ?? 30;
      const r = ent.corner_radius ?? 0;
      const rot = -(ent.rotation_deg ?? 0);
      const dimOff = 14 * pxScale;
      const tick = 3.5 * pxScale;

      return (
        <g
          key={ent.id}
          transform={`rotate(${rot} ${cx} ${cy})`}
          onMouseDown={onEntityMouseDown}
          style={{ cursor: tool === "select" ? "move" : "crosshair" }}
        >
          <rect
            x={cx - w / 2}
            y={cy - h / 2}
            width={w}
            height={h}
            rx={r}
            ry={r}
            fill={fill}
            stroke={stroke}
            strokeWidth={(isSel ? 2.2 : 1.5) * pxScale}
            strokeDasharray={dash}
          />
          <line x1={cx - 3 * pxScale} y1={cy} x2={cx + 3 * pxScale} y2={cy} stroke={stroke} strokeOpacity={0.55} strokeWidth={0.9 * pxScale} />
          <line x1={cx} y1={cy - 3 * pxScale} x2={cx} y2={cy + 3 * pxScale} stroke={stroke} strokeOpacity={0.55} strokeWidth={0.9 * pxScale} />

          {/* Corner grips when selected */}
          {isSel && (
            <>
              {[
                [cx - w / 2, cy - h / 2],
                [cx + w / 2, cy - h / 2],
                [cx + w / 2, cy + h / 2],
                [cx - w / 2, cy + h / 2],
              ].map(([gx, gy], idx) => (
                <rect
                  key={idx}
                  x={gx - 2.2 * pxScale}
                  y={gy - 2.2 * pxScale}
                  width={4.4 * pxScale}
                  height={4.4 * pxScale}
                  fill="#0b111c"
                  stroke="#facc15"
                  strokeWidth={1.1 * pxScale}
                />
              ))}
            </>
          )}

          {(showDimensions || isSel) && (
            <g>
              <line x1={cx - w / 2} y1={cy - h / 2} x2={cx - w / 2} y2={cy - h / 2 - dimOff - 3 * pxScale} stroke="#64748b" strokeWidth={0.8 * pxScale} />
              <line x1={cx + w / 2} y1={cy - h / 2} x2={cx + w / 2} y2={cy - h / 2 - dimOff - 3 * pxScale} stroke="#64748b" strokeWidth={0.8 * pxScale} />
              <line x1={cx - w / 2} y1={cy - h / 2 - dimOff} x2={cx + w / 2} y2={cy - h / 2 - dimOff} stroke={isSel ? "#facc15" : "#94a3b8"} strokeWidth={1 * pxScale} />
              <line x1={cx - w / 2} y1={cy - h / 2 - dimOff - tick} x2={cx - w / 2} y2={cy - h / 2 - dimOff + tick} stroke={isSel ? "#facc15" : "#94a3b8"} strokeWidth={1.1 * pxScale} />
              <line x1={cx + w / 2} y1={cy - h / 2 - dimOff - tick} x2={cx + w / 2} y2={cy - h / 2 - dimOff + tick} stroke={isSel ? "#facc15" : "#94a3b8"} strokeWidth={1.1 * pxScale} />
              <text
                x={cx}
                y={cy - h / 2 - dimOff - 4 * pxScale}
                fill={isSel ? "#fde047" : "#cbd5e1"}
                fontSize={10.5 * pxScale}
                fontWeight="600"
                textAnchor="middle"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, ent.id, "width", "Chiều dài (X)", w)}
              >
                {formatUnit(w, unit)}
              </text>

              <line x1={cx + w / 2} y1={cy - h / 2} x2={cx + w / 2 + dimOff + 3 * pxScale} y2={cy - h / 2} stroke="#64748b" strokeWidth={0.8 * pxScale} />
              <line x1={cx + w / 2} y1={cy + h / 2} x2={cx + w / 2 + dimOff + 3 * pxScale} y2={cy + h / 2} stroke="#64748b" strokeWidth={0.8 * pxScale} />
              <line x1={cx + w / 2 + dimOff} y1={cy - h / 2} x2={cx + w / 2 + dimOff} y2={cy + h / 2} stroke={isSel ? "#facc15" : "#94a3b8"} strokeWidth={1 * pxScale} />
              <text
                x={cx + w / 2 + dimOff + 5 * pxScale}
                y={cy + 3.5 * pxScale}
                fill={isSel ? "#fde047" : "#cbd5e1"}
                fontSize={10.5 * pxScale}
                fontWeight="600"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, ent.id, "height", "Chiều rộng (Y)", h)}
              >
                {formatUnit(h, unit)}
              </text>
            </g>
          )}
        </g>
      );
    }

    if (ent.type === "circle") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const r = ent.radius ?? 10;
      return (
        <g key={ent.id} onMouseDown={onEntityMouseDown} style={{ cursor: tool === "select" ? "move" : "crosshair" }}>
          <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} strokeDasharray={dash} />
          <line x1={cx - 3.5 * pxScale} y1={cy} x2={cx + 3.5 * pxScale} y2={cy} stroke={stroke} strokeWidth={1 * pxScale} />
          <line x1={cx} y1={cy - 3.5 * pxScale} x2={cx} y2={cy + 3.5 * pxScale} stroke={stroke} strokeWidth={1 * pxScale} />
          {(showDimensions || isSel) && (
            <g>
              <line
                x1={cx + r * 0.707}
                y1={cy - r * 0.707}
                x2={cx + r * 0.707 + 12 * pxScale}
                y2={cy - r * 0.707 - 10 * pxScale}
                stroke={isSel ? "#facc15" : "#94a3b8"}
                strokeWidth={0.9 * pxScale}
              />
              <text
                x={cx + r * 0.707 + 14 * pxScale}
                y={cy - r * 0.707 - 10 * pxScale}
                fill={isSel ? "#fde047" : "#cbd5e1"}
                fontSize={10.5 * pxScale}
                fontWeight="600"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, ent.id, "diameter", "Đường kính D", r * 2)}
              >
                D {formatUnit(r * 2, unit)}
              </text>
            </g>
          )}
        </g>
      );
    }

    if (ent.type === "regular_polygon") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const r = ent.radius ?? 12;
      const sides = ent.sides ?? 6;
      const rot = ent.rotation_deg ?? 0;
      const pts = regularPolygonPointsSvg(cx, cy, r, sides, rot);
      return (
        <g key={ent.id} onMouseDown={onEntityMouseDown} style={{ cursor: tool === "select" ? "move" : "crosshair" }}>
          <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} strokeDasharray={dash} />
          <circle cx={cx} cy={cy} r={1.8 * pxScale} fill={stroke} />
          {(showDimensions || isSel) && (
            <text
              x={cx}
              y={cy - r - 6 * pxScale}
              fill={isSel ? "#fde047" : "#cbd5e1"}
              fontSize={10.5 * pxScale}
              textAnchor="middle"
              style={{ cursor: "pointer" }}
              onDoubleClick={(ev) => openDimEditor(ev, ent.id, "radius", "Bán kính R", r)}
            >
              {sides} cạnh | R {formatUnit(r, unit)}
            </text>
          )}
        </g>
      );
    }

    if (ent.type === "slot") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const len = ent.length ?? 24;
      const h = ent.height ?? 6;
      const rot = -(ent.rotation_deg ?? 0);
      return (
        <g
          key={ent.id}
          transform={`rotate(${rot} ${cx} ${cy})`}
          onMouseDown={onEntityMouseDown}
          style={{ cursor: tool === "select" ? "move" : "crosshair" }}
        >
          <rect x={cx - len / 2} y={cy - h / 2} width={len} height={h} rx={h / 2} ry={h / 2} fill={fill} stroke={stroke} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} strokeDasharray={dash} />
          {(showDimensions || isSel) && (
            <text
              x={cx}
              y={cy - h / 2 - 5 * pxScale}
              fill={isSel ? "#fde047" : "#cbd5e1"}
              fontSize={10 * pxScale}
              textAnchor="middle"
              style={{ cursor: "pointer" }}
              onDoubleClick={(ev) => openDimEditor(ev, ent.id, "length", "Chiều dài rãnh", len)}
            >
              {formatUnit(len, unit)} x {formatUnit(h, unit)}
            </text>
          )}
        </g>
      );
    }

    if (ent.type === "ellipse") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const rx = ent.rx ?? 20;
      const ry = ent.ry ?? 12;
      const rot = -(ent.rotation_deg ?? 0);
      return (
        <g
          key={ent.id}
          transform={`rotate(${rot} ${cx} ${cy})`}
          onMouseDown={onEntityMouseDown}
          style={{ cursor: tool === "select" ? "move" : "crosshair" }}
        >
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} strokeDasharray={dash} />
          <line x1={cx - 3.5 * pxScale} y1={cy} x2={cx + 3.5 * pxScale} y2={cy} stroke={stroke} strokeWidth={1 * pxScale} />
          <line x1={cx} y1={cy - 3.5 * pxScale} x2={cx} y2={cy + 3.5 * pxScale} stroke={stroke} strokeWidth={1 * pxScale} />
          {(showDimensions || isSel) && (
            <text x={cx} y={cy - ry - 5 * pxScale} fill={isSel ? "#fde047" : "#cbd5e1"} fontSize={10 * pxScale} textAnchor="middle">
              Elip {formatUnit(rx * 2, unit)} x {formatUnit(ry * 2, unit)}
            </text>
          )}
        </g>
      );
    }

    if (ent.type === "spline" && ent.points && ent.points.length >= 3) {
      const pathD = closedSplineToSvgPath(ent.points);
      return (
        <g key={ent.id} onMouseDown={onEntityMouseDown} style={{ cursor: tool === "select" ? "move" : "crosshair" }}>
          <path d={pathD} fill={fill} stroke={stroke} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} strokeDasharray={dash} />
          {isSel &&
            ent.points.map(([px, py], i) => (
              <circle key={i} cx={px} cy={-py} r={2.4 * pxScale} fill="#facc15" stroke="#0f172a" strokeWidth={0.8 * pxScale} />
            ))}
        </g>
      );
    }

    if (ent.type === "polygon" && ent.points && ent.points.length >= 3) {
      const ptStr = ent.points.map(([px, py]) => `${px},${-py}`).join(" ");
      return (
        <polygon
          key={ent.id}
          points={ptStr}
          fill={fill}
          stroke={stroke}
          strokeWidth={(isSel ? 2.2 : 1.5) * pxScale}
          strokeDasharray={dash}
          onMouseDown={onEntityMouseDown}
          style={{ cursor: tool === "select" ? "move" : "crosshair" }}
        />
      );
    }

    if (ent.type === "iso_hole") {
      const cx = ent.x ?? 0;
      const cy = -(ent.y ?? 0);
      const sz = ent.thread_size ?? "M3";
      const fit = ent.hole_fit ?? "clearance_normal";
      const sp = ISO_HOLE_SPECS[sz] ?? ISO_HOLE_SPECS.M3;
      const d = fit === "tap_pilot" ? sp.tap : fit === "heat_set_insert" ? sp.insert : sp.clear;
      const r = d / 2;
      const showOuter = fit === "counterbore" || fit === "countersink";
      const outerR = sp.cbore / 2;
      const mark = Math.max(r, showOuter ? outerR : r) + 3 * pxScale;
      return (
        <g key={ent.id} onMouseDown={onEntityMouseDown} style={{ cursor: tool === "select" ? "move" : "crosshair" }}>
          {showOuter && (
            <circle cx={cx} cy={cy} r={outerR} fill="none" stroke={isSel ? "#facc15" : "#fb923c"} strokeWidth={1.1 * pxScale} strokeDasharray={`${2.5 * pxScale} ${2 * pxScale}`} />
          )}
          <circle cx={cx} cy={cy} r={r} fill={fit === "heat_set_insert" ? "rgba(217, 119, 6, 0.35)" : "rgba(245, 158, 11, 0.22)"} stroke={isSel ? "#facc15" : "#f59e0b"} strokeWidth={(isSel ? 2.2 : 1.5) * pxScale} />
          <line x1={cx - mark} y1={cy} x2={cx + mark} y2={cy} stroke="#22c55e" strokeWidth={0.9 * pxScale} />
          <line x1={cx} y1={cy - mark} x2={cx} y2={cy + mark} stroke="#22c55e" strokeWidth={0.9 * pxScale} />
          <text x={cx + mark + 1 * pxScale} y={cy - r} fill="#fbbf24" fontSize={9.5 * pxScale}>
            {sz}
          </text>
        </g>
      );
    }
    return null;
  };

  const livePolySeg = useMemo(() => {
    if (polyPoints.length === 0) return null;
    const last = polyPoints[polyPoints.length - 1];
    const dx = cursorMm[0] - last[0];
    const dy = cursorMm[1] - last[1];
    return { last, len: Math.hypot(dx, dy), ang: (Math.atan2(dy, dx) * 180) / Math.PI };
  }, [polyPoints, cursorMm]);

  const measureInfo = useMemo(() => {
    if (!measurePts.p1 || !measurePts.p2) return null;
    const dx = measurePts.p2[0] - measurePts.p1[0];
    const dy = measurePts.p2[1] - measurePts.p1[1];
    return {
      dist: formatUnit(Math.hypot(dx, dy), unit),
      dx: formatUnit(Math.abs(dx), unit),
      dy: formatUnit(Math.abs(dy), unit),
      ang: ((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1),
    };
  }, [measurePts, unit]);

  const pairDistLine = useMemo(() => {
    if (!selectedEntity || !secondEntity) return null;
    const b1 = getEntityBounds(selectedEntity);
    const b2 = getEntityBounds(secondEntity);
    const dx = b2.cx - b1.cx;
    const dy = b2.cy - b1.cy;
    return { b1, b2, dist: Math.hypot(dx, dy), dx, dy };
  }, [selectedEntity, secondEntity]);

  const ctxEntity = contextMenu?.entityId
    ? sketch.entities.find((e) => e.id === contextMenu.entityId) ?? null
    : null;

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0a0e14" }}>
      {/* Clean CAD 2D Drafting Ribbon */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          padding: "6px 10px",
          background: "#11161f",
          borderBottom: "1px solid #222a36",
        }}
      >
        <div style={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" }}>
          <button className={`tool-btn ${tool === "select" ? "active" : ""}`} onClick={() => setTool("select")}>
            <MousePointer2 size={13} /> Chọn
          </button>
          <button className={`tool-btn ${tool === "rect" ? "active" : ""}`} onClick={() => setTool("rect")}>
            <Square size={13} /> Chữ nhật
          </button>
          <button className={`tool-btn ${tool === "circle" ? "active" : ""}`} onClick={() => setTool("circle")}>
            <Circle size={13} /> Tròn
          </button>
          <button className={`tool-btn ${tool === "ellipse" ? "active" : ""}`} onClick={() => setTool("ellipse")} title="Kéo vẽ hình Elip / Vỏ bầu dục">
            <Circle size={13} style={{ transform: "scaleX(1.3)" }} /> Elip
          </button>
          <button className={`tool-btn ${tool === "regular_polygon" ? "active" : ""}`} onClick={() => setTool("regular_polygon")}>
            <Hexagon size={13} /> ĐG đều ({regSides})
          </button>
          {tool === "regular_polygon" && (
            <select
              className="select"
              style={{ width: 64, padding: "3px 4px", fontSize: 11 }}
              value={regSides}
              onChange={(e) => setRegSides(Number(e.target.value))}
            >
              <option value={3}>3 cạnh</option>
              <option value={4}>4 cạnh</option>
              <option value={5}>5 cạnh</option>
              <option value={6}>6 cạnh</option>
              <option value={8}>8 cạnh</option>
            </select>
          )}
          <button className={`tool-btn ${tool === "slot" ? "active" : ""}`} onClick={() => setTool("slot")}>
            <Minus size={13} /> Rãnh
          </button>
          <button
            className={`tool-btn ${tool === "polygon" ? "active" : ""}`}
            onClick={() => {
              setTool("polygon");
              setPolyPoints([]);
            }}
          >
            <Pentagon size={13} /> Đa giác
          </button>
          <button
            className={`tool-btn ${tool === "spline" ? "active" : ""}`}
            onClick={() => {
              setTool("spline");
              setPolyPoints([]);
            }}
            title="Vẽ đường cong B-Spline khép kín để đùn vỏ cong hữu cơ (nhấp từng điểm, nhấp đúp hoặc Enter để khép)"
          >
            <Edit3 size={13} /> Cong Spline
          </button>
          <button className={`tool-btn ${tool === "iso_hole" ? "active" : ""}`} onClick={() => setTool("iso_hole")}>
            <Crosshair size={13} /> Lỗ {activeThreadSize}
          </button>
          <button
            className={`tool-btn ${tool === "measure" ? "active" : ""}`}
            onClick={() => {
              setTool("measure");
              setMeasurePts({ p1: null, p2: null });
            }}
          >
            <Ruler size={13} /> Đo 2D
          </button>

          {polyPoints.length >= 3 && (
            <button className="btn btn-primary" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => finishPolygon(polyPoints)}>
              Khép đa giác ({polyPoints.length})
            </button>
          )}

          <span className="tool-divider" />

          <div className="segmented">
            <button className={`seg-btn ${drawOp === "add" ? "active" : ""}`} style={{ padding: "3px 7px", fontSize: 11 }} onClick={() => setDrawOp("add")}>
              Tạo khối
            </button>
            <button
              className={`seg-btn ${drawOp === "cut" ? "active" : ""}`}
              style={{ padding: "3px 7px", fontSize: 11, color: drawOp === "cut" ? "#fda4af" : undefined }}
              onClick={() => setDrawOp("cut")}
            >
              Khoét lỗ
            </button>
          </div>
        </div>

        <div style={{ display: "flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
          <button className="tool-btn" onClick={handleUndo} disabled={undoStack.length === 0} title="Hoàn tác (Ctrl+Z)">
            <Undo2 size={13} />
          </button>
          <button className="tool-btn" onClick={handleRedo} disabled={redoStack.length === 0} title="Làm lại (Ctrl+Y)">
            <Redo2 size={13} />
          </button>
          <span className="tool-divider" />
          <button
            className={`tool-btn ${osnapEnabled ? "active" : ""}`}
            onClick={() => setOsnapEnabled((v) => !v)}
            title="Tự động bắt Góc, Trung điểm, Tâm, Cung 1/4 (OSNAP)"
          >
            <Magnet size={12} /> OSNAP
          </button>
          <button
            className={`tool-btn ${showDimensions ? "active" : ""}`}
            onClick={() => setShowDimensions((v) => !v)}
            title="Bật/tắt đường kích thước (nhấp đúp số để sửa trực tiếp)"
          >
            <Ruler size={12} /> Kích thước
          </button>
          <select
            className="select"
            style={{ width: 82, padding: "3px 5px", fontSize: 11 }}
            value={snapMm}
            onChange={(e) => setSnapMm(Number(e.target.value))}
          >
            <option value={0}>Bắt tự do</option>
            <option value={1}>Lưới 1mm</option>
            <option value={2}>Lưới 2mm</option>
            <option value={5}>Lưới 5mm</option>
            <option value={10}>Lưới 10mm</option>
          </select>
          <button className="tool-btn" onClick={duplicateSelected} disabled={!selectedEntity} title="Nhân bản (Ctrl+D)">
            <Copy size={12} />
          </button>
          <button className="tool-btn" onClick={() => mirrorSelected("Y")} disabled={!selectedEntity} title="Đối xứng trục Y">
            <FlipHorizontal2 size={12} />
          </button>
          <button className="tool-btn" onClick={() => mirrorSelected("X")} disabled={!selectedEntity} title="Đối xứng trục X">
            <FlipVertical2 size={12} />
          </button>
          <button
            className={`tool-btn ${arrayMode !== "none" ? "active" : ""}`}
            onClick={() => setArrayMode((m) => (m === "none" ? "circular" : "none"))}
            disabled={!selectedEntity}
            title="Nhân bản mảng (Tuyến tính / Vòng tròn PCD)"
          >
            <Grid size={12} /> Mảng
          </button>
          <button className="tool-btn" onClick={deleteSelected} disabled={!selectedEntity} title="Xóa (Delete)">
            <Trash2 size={12} />
          </button>
          <span className="tool-divider" />
          <button className="tool-btn" onClick={() => setZoom((z) => Math.max(0.35, z * 0.8))} title="Thu nhỏ">
            <ZoomOut size={12} />
          </button>
          <span
            className="num-val"
            style={{ minWidth: 38, textAlign: "center", fontSize: 10.5, color: "#cbd5e1" }}
          >
            {Math.round(zoom * 100)}%
          </span>
          <button className="tool-btn" onClick={() => setZoom((z) => Math.min(12, z * 1.25))} title="Phóng to">
            <ZoomIn size={12} />
          </button>
          <button className="tool-btn" onClick={fitPaperView} title="Vừa khổ giấy / Căn giữa (Phím F)">
            {paper.widthMm > 0 ? <Maximize2 size={12} /> : <RotateCcw size={12} />}
          </button>
          <button className="btn btn-primary" style={{ padding: "5px 10px" }} onClick={onBuild3D}>
            <Box size={13} /> Sang 3D ({solidCount}/{cutCount})
          </button>
        </div>
      </div>

      {/* Contextual Alignment + Exact Margin Bar (Lề Trái / Phải / Trên / Dưới) */}
      {selectedEntities.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 6,
            padding: "5px 10px",
            background: "#0f1520",
            borderBottom: "1px solid #222a36",
            fontSize: 11,
          }}
        >
          <button className="tool-btn" onClick={() => alignSelected("origin")} title="Đưa tâm về gốc (0,0)">
            <Target size={11} /> Gốc (0,0)
          </button>
          <button className="tool-btn" onClick={() => alignSelected("center_x0")}>X=0</button>
          <button className="tool-btn" onClick={() => alignSelected("center_y0")}>Y=0</button>

          {/* 1 Entity selected + Reference Frame: Live Left / Right / Top / Bottom Margin Inputs! */}
          {marginContext && (
            <>
              <span className="tool-divider" />
              <span style={{ color: "#34d399", fontWeight: 600 }}>
                Căn lề ({marginContext.refLabel}):
              </span>
              <select
                className="select"
                style={{ width: 82, padding: "2px 4px", fontSize: 10.5 }}
                value={marginRefMode}
                onChange={(e) => setMarginRefMode(e.target.value as "edge" | "center")}
                title="Đo khoảng cách từ mép hay từ tâm hình tới lề"
              >
                <option value="edge">Từ mép</option>
                <option value="center">Từ tâm</option>
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                Trái
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 54, padding: "2px 4px", fontSize: 11 }}
                  value={marginLeftStr}
                  onChange={(e) => setMarginLeftStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("left")}
                  onBlur={() => applyMarginDistance("left")}
                />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                Phải
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 54, padding: "2px 4px", fontSize: 11 }}
                  value={marginRightStr}
                  onChange={(e) => setMarginRightStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("right")}
                  onBlur={() => applyMarginDistance("right")}
                />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                Trên
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 54, padding: "2px 4px", fontSize: 11 }}
                  value={marginTopStr}
                  onChange={(e) => setMarginTopStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("top")}
                  onBlur={() => applyMarginDistance("top")}
                />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                Dưới
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 54, padding: "2px 4px", fontSize: 11 }}
                  value={marginBottomStr}
                  onChange={(e) => setMarginBottomStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("bottom")}
                  onBlur={() => applyMarginDistance("bottom")}
                />
              </label>
              <button className="tool-btn" onClick={centerInParent} title="Căn giữa hoàn toàn trong khung nền">
                Giữa khung
              </button>
              <button className="tool-btn" onClick={() => applyMarginDistance("left", 0)} title="Áp sát lề trái (=0)">Sát trái</button>
              <button className="tool-btn" onClick={() => applyMarginDistance("right", 0)} title="Áp sát lề phải (=0)">Sát phải</button>
              <button className="tool-btn" onClick={() => applyMarginDistance("bottom", 0)} title="Áp sát lề dưới (=0)">Sát dưới</button>
            </>
          )}

          {/* >= 2 Entities selected: Multi-entity alignment & exact spacing */}
          {selectedEntities.length >= 2 && (
            <>
              <span className="tool-divider" />
              <button className="tool-btn" onClick={() => alignSelected("left")}><AlignStartVertical size={12} /> Trái</button>
              <button className="tool-btn" onClick={() => alignSelected("center_x")}><AlignCenterVertical size={12} /> Giữa X</button>
              <button className="tool-btn" onClick={() => alignSelected("right")}><AlignEndVertical size={12} /> Phải</button>
              <button className="tool-btn" onClick={() => alignSelected("top")}><AlignStartHorizontal size={12} /> Trên</button>
              <button className="tool-btn" onClick={() => alignSelected("center_y")}><AlignCenterHorizontal size={12} /> Giữa Y</button>
              <button className="tool-btn" onClick={() => alignSelected("bottom")}><AlignEndHorizontal size={12} /> Dưới</button>
              {selectedEntities.length >= 3 && (
                <>
                  <button className="tool-btn" onClick={() => alignSelected("distribute_x")}><MoveHorizontal size={12} /> Đều X</button>
                  <button className="tool-btn" onClick={() => alignSelected("distribute_y")}><MoveVertical size={12} /> Đều Y</button>
                </>
              )}
            </>
          )}

          {selectedEntities.length === 2 && (
            <>
              <span className="tool-divider" />
              <select
                className="select"
                style={{ width: 90, padding: "2px 4px", fontSize: 11 }}
                value={spacingMode}
                onChange={(e) => setSpacingMode(e.target.value as "center" | "gap")}
              >
                <option value="center">Tâm - Tâm</option>
                <option value="gap">Khe hở mép</option>
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                dX
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 56, padding: "2px 4px", fontSize: 11 }}
                  value={spaceDxStr}
                  onChange={(e) => setSpaceDxStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyExactSpacing("x")}
                />
              </label>
              <button className="tool-btn" onClick={() => applyExactSpacing("x")}>Đặt X</button>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                dY
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  style={{ width: 56, padding: "2px 4px", fontSize: 11 }}
                  value={spaceDyStr}
                  onChange={(e) => setSpaceDyStr(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyExactSpacing("y")}
                />
              </label>
              <button className="tool-btn" onClick={() => applyExactSpacing("y")}>Đặt Y</button>
            </>
          )}
        </div>
      )}

      {/* Interactive SVG Drafting Canvas */}
      <div ref={containerRef} style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <svg
          ref={svgRef}
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          onDoubleClick={() => {
            if ((tool === "polygon" || tool === "spline") && polyPoints.length >= 3) {
              finishPolygon(polyPoints);
            }
          }}
          style={{
            width: "100%",
            height: "100%",
            cursor: tool === "select" ? "default" : "crosshair",
            userSelect: "none",
          }}
        >
          <defs>
            <pattern id="sketchGridSmall" width={Math.max(1, snapMm || 5)} height={Math.max(1, snapMm || 5)} patternUnits="userSpaceOnUse">
              <path
                d={`M ${Math.max(1, snapMm || 5)} 0 L 0 0 0 ${Math.max(1, snapMm || 5)}`}
                fill="none"
                stroke="#121a26"
                strokeWidth={0.7 * pxScale}
              />
            </pattern>
            <pattern id="sketchGridMajor" width={Math.max(1, snapMm || 5) * 5} height={Math.max(1, snapMm || 5) * 5} patternUnits="userSpaceOnUse">
              <rect width={Math.max(1, snapMm || 5) * 5} height={Math.max(1, snapMm || 5) * 5} fill="url(#sketchGridSmall)" />
              <path
                d={`M ${Math.max(1, snapMm || 5) * 5} 0 L 0 0 0 ${Math.max(1, snapMm || 5) * 5}`}
                fill="none"
                stroke="#1d2738"
                strokeWidth={1.1 * pxScale}
              />
            </pattern>
          </defs>

          <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#sketchGridMajor)" />

          {/* Standard ISO/TCVN Paper Sheet Frame + Engineering Title Block */}
          {sheetRect && (
            <g>
              <rect x={sheetRect.x} y={sheetRect.y} width={sheetRect.w} height={sheetRect.h} fill="rgba(15, 23, 42, 0.42)" stroke="#64748b" strokeWidth={1.4 * pxScale} />
              <rect x={sheetRect.ix} y={sheetRect.iy} width={sheetRect.iw} height={sheetRect.ih} fill="none" stroke="#cbd5e1" strokeOpacity={0.75} strokeWidth={1.8 * pxScale} />
              <text x={sheetRect.ix + 4} y={sheetRect.iy + 7} fill="#94a3b8" fontSize={4.2} fontFamily="monospace">
                {paper.label} | ĐƠN VỊ: {unitSpec.label.toUpperCase()} | {titleBlock.standardNote}
              </text>

              <g transform={`translate(${sheetRect.tbX}, ${sheetRect.tbY})`}>
                <rect x={0} y={0} width={sheetRect.tbW} height={sheetRect.tbH} fill="#0b111c" fillOpacity={0.94} stroke="#cbd5e1" strokeWidth={1.5 * pxScale} />
                <line x1={0} y1={13} x2={sheetRect.tbW} y2={13} stroke="#94a3b8" strokeWidth={0.9 * pxScale} />
                <line x1={0} y1={25} x2={sheetRect.tbW} y2={25} stroke="#94a3b8" strokeWidth={0.9 * pxScale} />
                <line x1={sheetRect.tbW * 0.62} y1={0} x2={sheetRect.tbW * 0.62} y2={sheetRect.tbH} stroke="#94a3b8" strokeWidth={0.9 * pxScale} />
                <line x1={sheetRect.tbW * 0.31} y1={25} x2={sheetRect.tbW * 0.31} y2={sheetRect.tbH} stroke="#94a3b8" strokeWidth={0.9 * pxScale} />
                <line x1={sheetRect.tbW * 0.81} y1={13} x2={sheetRect.tbW * 0.81} y2={sheetRect.tbH} stroke="#94a3b8" strokeWidth={0.9 * pxScale} />

                <text x={3} y={4.5} fill="#64748b" fontSize={2.6}>TÊN BẢN VẼ</text>
                <text x={3} y={10.2} fill="#f8fafc" fontSize={4.2} fontWeight="700">{titleBlock.drawingTitle.slice(0, 28)}</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={4.5} fill="#64748b" fontSize={2.6}>MÃ BẢN VẼ</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={10.2} fill="#38bdf8" fontSize={4.2} fontWeight="700">{titleBlock.drawingCode}</text>

                <text x={3} y={17} fill="#64748b" fontSize={2.6}>CHI TIẾT / VẬT LIỆU</text>
                <text x={3} y={22.4} fill="#e2e8f0" fontSize={3.6}>{partName} ({materialName})</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={17} fill="#64748b" fontSize={2.6}>TỈ LỆ</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={22.4} fill="#e2e8f0" fontSize={3.8} fontWeight="600">{titleBlock.scale}</text>
                <text x={sheetRect.tbW * 0.81 + 3} y={17} fill="#64748b" fontSize={2.6}>ĐƠN VỊ</text>
                <text x={sheetRect.tbW * 0.81 + 3} y={22.4} fill="#fde047" fontSize={3.8} fontWeight="700">{unitSpec.label}</text>

                <text x={3} y={29.2} fill="#64748b" fontSize={2.5}>NGƯỜI VẼ</text>
                <text x={3} y={35} fill="#cbd5e1" fontSize={3.4}>{titleBlock.author}</text>
                <text x={sheetRect.tbW * 0.31 + 3} y={29.2} fill="#64748b" fontSize={2.5}>NGÀY</text>
                <text x={sheetRect.tbW * 0.31 + 3} y={35} fill="#cbd5e1" fontSize={3.4}>{titleBlock.date}</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={29.2} fill="#64748b" fontSize={2.5}>PHIÊN BẢN</text>
                <text x={sheetRect.tbW * 0.62 + 3} y={35} fill="#cbd5e1" fontSize={3.4}>{titleBlock.revision}</text>
                <text x={sheetRect.tbW * 0.81 + 3} y={29.2} fill="#64748b" fontSize={2.5}>KHỔ GIẤY</text>
                <text x={sheetRect.tbW * 0.81 + 3} y={35} fill="#cbd5e1" fontSize={3.4}>{paperSheet.replace("_L", "").replace("_P", "")}</text>
              </g>
            </g>
          )}

          {/* Origin Axes (+X red, +Y green) */}
          <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#dc2626" strokeOpacity={0.45} strokeWidth={1.1 * pxScale} />
          <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#16a34a" strokeOpacity={0.45} strokeWidth={1.1 * pxScale} />
          <circle cx={0} cy={0} r={2.2 * pxScale} fill="#e2e8f0" />
          <text x={vbX + vbW - 18 * pxScale} y={-5 * pxScale} fill="#ef4444" fontSize={10 * pxScale}>+X</text>
          <text x={6 * pxScale} y={vbY + 14 * pxScale} fill="#22c55e" fontSize={10 * pxScale}>+Y</text>

          {/* Smart Corner/Edge/Center Alignment Guides during Drag */}
          {guides.x !== null && (
            <g>
              <line x1={guides.x} y1={vbY} x2={guides.x} y2={vbY + vbH} stroke="#22d3ee" strokeWidth={1.2 * pxScale} strokeDasharray={`${4 * pxScale} ${3 * pxScale}`} />
              {guides.labelX && (
                <text x={guides.x + 4 * pxScale} y={vbY + 26 * pxScale} fill="#22d3ee" fontSize={9.5 * pxScale} fontWeight="700">
                  {guides.labelX}
                </text>
              )}
            </g>
          )}
          {guides.y !== null && (
            <g>
              <line x1={vbX} y1={-guides.y} x2={vbX + vbW} y2={-guides.y} stroke="#22d3ee" strokeWidth={1.2 * pxScale} strokeDasharray={`${4 * pxScale} ${3 * pxScale}`} />
              {guides.labelY && (
                <text x={vbX + 8 * pxScale} y={-guides.y - 4 * pxScale} fill="#22d3ee" fontSize={9.5 * pxScale} fontWeight="700">
                  {guides.labelY}
                </text>
              )}
            </g>
          )}

          {sketch.entities.map(renderEntity)}

          {/* LIVE EDITABLE MARGIN DIMENSION LINES (Trái / Phải / Trên / Dưới tới khung cha) */}
          {marginContext && selectedEntity && (
            <g>
              {/* Left margin line */}
              <line
                x1={marginContext.refB.minX}
                y1={-marginContext.selB.cy}
                x2={marginContext.useCenter ? marginContext.selB.cx : marginContext.selB.minX}
                y2={-marginContext.selB.cy}
                stroke="#34d399"
                strokeWidth={1.2 * pxScale}
                strokeDasharray={`${3 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={(marginContext.refB.minX + (marginContext.useCenter ? marginContext.selB.cx : marginContext.selB.minX)) / 2}
                y={-marginContext.selB.cy - 4 * pxScale}
                fill="#34d399"
                fontSize={9.5 * pxScale}
                fontWeight="700"
                textAnchor="middle"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, selectedEntity.id, "margin_left", "Khoảng cách lề TRÁI", marginContext.left)}
              >
                L:{formatUnit(marginContext.left, unit)}
              </text>

              {/* Right margin line */}
              <line
                x1={marginContext.useCenter ? marginContext.selB.cx : marginContext.selB.maxX}
                y1={-marginContext.selB.cy}
                x2={marginContext.refB.maxX}
                y2={-marginContext.selB.cy}
                stroke="#34d399"
                strokeWidth={1.2 * pxScale}
                strokeDasharray={`${3 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={((marginContext.useCenter ? marginContext.selB.cx : marginContext.selB.maxX) + marginContext.refB.maxX) / 2}
                y={-marginContext.selB.cy - 4 * pxScale}
                fill="#34d399"
                fontSize={9.5 * pxScale}
                fontWeight="700"
                textAnchor="middle"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, selectedEntity.id, "margin_right", "Khoảng cách lề PHẢI", marginContext.right)}
              >
                R:{formatUnit(marginContext.right, unit)}
              </text>

              {/* Top margin line */}
              <line
                x1={marginContext.selB.cx}
                y1={-(marginContext.useCenter ? marginContext.selB.cy : marginContext.selB.maxY)}
                x2={marginContext.selB.cx}
                y2={-marginContext.refB.maxY}
                stroke="#34d399"
                strokeWidth={1.2 * pxScale}
                strokeDasharray={`${3 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={marginContext.selB.cx + 5 * pxScale}
                y={-((marginContext.useCenter ? marginContext.selB.cy : marginContext.selB.maxY) + marginContext.refB.maxY) / 2}
                fill="#34d399"
                fontSize={9.5 * pxScale}
                fontWeight="700"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, selectedEntity.id, "margin_top", "Khoảng cách lề TRÊN", marginContext.top)}
              >
                T:{formatUnit(marginContext.top, unit)}
              </text>

              {/* Bottom margin line */}
              <line
                x1={marginContext.selB.cx}
                y1={-(marginContext.useCenter ? marginContext.selB.cy : marginContext.selB.minY)}
                x2={marginContext.selB.cx}
                y2={-marginContext.refB.minY}
                stroke="#34d399"
                strokeWidth={1.2 * pxScale}
                strokeDasharray={`${3 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={marginContext.selB.cx + 5 * pxScale}
                y={-((marginContext.useCenter ? marginContext.selB.cy : marginContext.selB.minY) + marginContext.refB.minY) / 2}
                fill="#34d399"
                fontSize={9.5 * pxScale}
                fontWeight="700"
                style={{ cursor: "pointer" }}
                onDoubleClick={(ev) => openDimEditor(ev, selectedEntity.id, "margin_bottom", "Khoảng cách lề DƯỚI", marginContext.bottom)}
              >
                B:{formatUnit(marginContext.bottom, unit)}
              </text>
            </g>
          )}

          {/* Live Distance Line Between Two Selected Shapes */}
          {pairDistLine && (
            <g>
              <line x1={pairDistLine.b1.cx} y1={-pairDistLine.b1.cy} x2={pairDistLine.b2.cx} y2={-pairDistLine.b2.cy} stroke="#a855f7" strokeWidth={1.6 * pxScale} strokeDasharray={`${3.5 * pxScale} ${2.5 * pxScale}`} />
              <circle cx={pairDistLine.b1.cx} cy={-pairDistLine.b1.cy} r={2.4 * pxScale} fill="#facc15" />
              <circle cx={pairDistLine.b2.cx} cy={-pairDistLine.b2.cy} r={2.4 * pxScale} fill="#fb923c" />
              <text
                x={(pairDistLine.b1.cx + pairDistLine.b2.cx) / 2}
                y={-((pairDistLine.b1.cy + pairDistLine.b2.cy) / 2) - 6 * pxScale}
                fill="#d8b4fe"
                fontSize={10.5 * pxScale}
                fontWeight="700"
                textAnchor="middle"
              >
                L={formatUnit(pairDistLine.dist, unit)} (dX={formatUnit(pairDistLine.dx, unit)}, dY={formatUnit(pairDistLine.dy, unit)})
              </text>
            </g>
          )}

          {/* Live Drag Previews */}
          {dragStart && dragCurrent && tool === "rect" && (
            <g>
              <rect
                x={Math.min(dragStart[0], dragCurrent[0])}
                y={Math.min(-dragStart[1], -dragCurrent[1])}
                width={Math.abs(dragCurrent[0] - dragStart[0])}
                height={Math.abs(dragCurrent[1] - dragStart[1])}
                fill="rgba(56, 189, 248, 0.1)"
                stroke="#facc15"
                strokeWidth={1.5 * pxScale}
                strokeDasharray={`${4 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={(dragStart[0] + dragCurrent[0]) / 2}
                y={Math.min(-dragStart[1], -dragCurrent[1]) - 5 * pxScale}
                fill="#facc15"
                fontSize={11 * pxScale}
                textAnchor="middle"
              >
                {formatUnit(Math.abs(dragCurrent[0] - dragStart[0]), unit)} x{" "}
                {formatUnit(Math.abs(dragCurrent[1] - dragStart[1]), unit)}
              </text>
            </g>
          )}

          {dragStart && dragCurrent && tool === "circle" && (
            <g>
              <circle
                cx={dragStart[0]}
                cy={-dragStart[1]}
                r={Math.hypot(dragCurrent[0] - dragStart[0], dragCurrent[1] - dragStart[1])}
                fill="rgba(56, 189, 248, 0.1)"
                stroke="#facc15"
                strokeWidth={1.5 * pxScale}
                strokeDasharray={`${4 * pxScale} ${2 * pxScale}`}
              />
              <text
                x={dragStart[0]}
                y={-dragStart[1] - Math.hypot(dragCurrent[0] - dragStart[0], dragCurrent[1] - dragStart[1]) - 5 * pxScale}
                fill="#facc15"
                fontSize={11 * pxScale}
                textAnchor="middle"
              >
                D = {formatUnit(Math.hypot(dragCurrent[0] - dragStart[0], dragCurrent[1] - dragStart[1]) * 2, unit)}
              </text>
            </g>
          )}

          {dragStart && dragCurrent && tool === "regular_polygon" && (
            <polygon
              points={regularPolygonPointsSvg(
                dragStart[0],
                -dragStart[1],
                Math.hypot(dragCurrent[0] - dragStart[0], dragCurrent[1] - dragStart[1]),
                regSides,
                (Math.atan2(dragCurrent[1] - dragStart[1], dragCurrent[0] - dragStart[0]) * 180) / Math.PI
              )}
              fill="rgba(56, 189, 248, 0.1)"
              stroke="#facc15"
              strokeWidth={1.5 * pxScale}
              strokeDasharray={`${4 * pxScale} ${2 * pxScale}`}
            />
          )}

          {dragStart && dragCurrent && tool === "slot" && (
            <line x1={dragStart[0]} y1={-dragStart[1]} x2={dragCurrent[0]} y2={-dragCurrent[1]} stroke="#facc15" strokeWidth={6} strokeLinecap="round" strokeOpacity={0.5} />
          )}

          {polyPoints.length > 0 && (
            <g>
              <polyline points={[...polyPoints, cursorMm].map(([px, py]) => `${px},${-py}`).join(" ")} fill="none" stroke="#facc15" strokeWidth={1.5 * pxScale} />
              {polyPoints.map(([px, py], i) => (
                <circle key={i} cx={px} cy={-py} r={3 * pxScale} fill={i === 0 ? "#22c55e" : "#facc15"} />
              ))}
              {livePolySeg && livePolySeg.len > 0.5 && (
                <text
                  x={(livePolySeg.last[0] + cursorMm[0]) / 2}
                  y={-((livePolySeg.last[1] + cursorMm[1]) / 2) - 6 * pxScale}
                  fill="#fde047"
                  fontSize={10.5 * pxScale}
                  textAnchor="middle"
                >
                  L={formatUnit(livePolySeg.len, unit)} | {livePolySeg.ang.toFixed(0)}°
                </text>
              )}
            </g>
          )}

          {/* 2D Measure Overlay */}
          {measurePts.p1 && <circle cx={measurePts.p1[0]} cy={-measurePts.p1[1]} r={2.8 * pxScale} fill="#38bdf8" />}
          {measurePts.p1 && measurePts.p2 && (
            <g>
              <line x1={measurePts.p1[0]} y1={-measurePts.p1[1]} x2={measurePts.p2[0]} y2={-measurePts.p2[1]} stroke="#38bdf8" strokeWidth={1.8 * pxScale} strokeDasharray={`${3 * pxScale} ${2 * pxScale}`} />
              <circle cx={measurePts.p2[0]} cy={-measurePts.p2[1]} r={2.8 * pxScale} fill="#38bdf8" />
              {measureInfo && (
                <text
                  x={(measurePts.p1[0] + measurePts.p2[0]) / 2}
                  y={-((measurePts.p1[1] + measurePts.p2[1]) / 2) - 6 * pxScale}
                  fill="#7dd3fc"
                  fontSize={11 * pxScale}
                  textAnchor="middle"
                  fontWeight="700"
                >
                  {measureInfo.dist} (dX={measureInfo.dx}, dY={measureInfo.dy}, {measureInfo.ang}°)
                </text>
              )}
            </g>
          )}

          {/* LIVE AUTOCAD OSNAP MARKER (□ Góc, △ Trung điểm, ○ Tâm, ◇ 1/4 Tròn) */}
          {activeOsnap && (
            <g pointerEvents="none">
              {activeOsnap.kind === "corner" && (
                <rect
                  x={activeOsnap.x - 4.5 * pxScale}
                  y={-activeOsnap.y - 4.5 * pxScale}
                  width={9 * pxScale}
                  height={9 * pxScale}
                  fill="none"
                  stroke="#22c55e"
                  strokeWidth={1.8 * pxScale}
                />
              )}
              {activeOsnap.kind === "midpoint" && (
                <polygon
                  points={`${activeOsnap.x},${-activeOsnap.y - 5.5 * pxScale} ${activeOsnap.x - 5 * pxScale},${-activeOsnap.y + 4 * pxScale} ${activeOsnap.x + 5 * pxScale},${-activeOsnap.y + 4 * pxScale}`}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={1.8 * pxScale}
                />
              )}
              {activeOsnap.kind === "center" && (
                <circle
                  cx={activeOsnap.x}
                  cy={-activeOsnap.y}
                  r={5 * pxScale}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth={1.8 * pxScale}
                />
              )}
              {activeOsnap.kind === "quadrant" && (
                <polygon
                  points={`${activeOsnap.x},${-activeOsnap.y - 5.5 * pxScale} ${activeOsnap.x + 5.5 * pxScale},${-activeOsnap.y} ${activeOsnap.x},${-activeOsnap.y + 5.5 * pxScale} ${activeOsnap.x - 5.5 * pxScale},${-activeOsnap.y}`}
                  fill="none"
                  stroke="#c084fc"
                  strokeWidth={1.8 * pxScale}
                />
              )}
              <text
                x={activeOsnap.x + 8 * pxScale}
                y={-activeOsnap.y - 7 * pxScale}
                fill="#86efac"
                fontSize={9.5 * pxScale}
                fontWeight="700"
              >
                {activeOsnap.label}
              </text>
            </g>
          )}

          <circle cx={cursorMm[0]} cy={-cursorMm[1]} r={2.3 * pxScale} fill="none" stroke="#94a3b8" strokeWidth={1 * pxScale} />
        </svg>

        {/* PROFESSIONAL RIGHT-CLICK CONTEXT MENU */}
        {contextMenu && (
          <div
            style={{
              position: "absolute",
              left: contextMenu.screenX,
              top: contextMenu.screenY,
              zIndex: 40,
              width: 224,
              background: "#131924",
              border: "1px solid #334155",
              borderRadius: 8,
              boxShadow: "0 14px 36px rgba(0,0,0,0.65)",
              padding: 5,
              display: "flex",
              flexDirection: "column",
              gap: 2,
              fontSize: 11.5,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {ctxEntity ? (
              <>
                <div style={{ padding: "4px 8px", fontWeight: 700, color: "#facc15", borderBottom: "1px solid #222a36", marginBottom: 2 }}>
                  {ENTITY_LABELS[ctxEntity.type]}
                </div>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    setShowQuickEditModal(true);
                    setContextMenu(null);
                  }}
                >
                  <Edit3 size={12} /> Sửa kích thước & vị trí...
                </button>
                {ctxEntity.type !== "iso_hole" && (
                  <button
                    className="tool-btn"
                    style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                    onClick={() => {
                      updateSingleEntity(ctxEntity.id, { op: ctxEntity.op === "add" ? "cut" : "add" });
                      setContextMenu(null);
                    }}
                  >
                    <Square size={12} /> Chuyển thành: {ctxEntity.op === "add" ? "Khoét lỗ (Cut)" : "Tạo khối (Add)"}
                  </button>
                )}
                {marginContext && (
                  <button
                    className="tool-btn"
                    style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                    onClick={() => {
                      centerInParent();
                      setContextMenu(null);
                    }}
                  >
                    <Target size={12} /> Căn giữa khung cha
                  </button>
                )}
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    alignSelected("origin");
                    setContextMenu(null);
                  }}
                >
                  <Target size={12} /> Đưa về gốc (0, 0)
                </button>
                {(ctxEntity.type === "rect" || ctxEntity.type === "slot" || ctxEntity.type === "regular_polygon") && (
                  <button
                    className="tool-btn"
                    style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                    onClick={() => {
                      updateSingleEntity(ctxEntity.id, { rotation_deg: ((ctxEntity.rotation_deg ?? 0) + 90) % 360 });
                      setContextMenu(null);
                    }}
                  >
                    <RotateCw size={12} /> Xoay +90°
                  </button>
                )}
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    duplicateSelected();
                    setContextMenu(null);
                  }}
                >
                  <Copy size={12} /> Nhân bản (Ctrl+D)
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    mirrorSelected("Y");
                    setContextMenu(null);
                  }}
                >
                  <FlipHorizontal2 size={12} /> Đối xứng qua trục Y
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    mirrorSelected("X");
                    setContextMenu(null);
                  }}
                >
                  <FlipVertical2 size={12} /> Đối xứng qua trục X
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    setArrayMode("circular");
                    setContextMenu(null);
                  }}
                >
                  <Grid size={12} /> Nhân bản mảng (PCD / X-Y)...
                </button>
                <div style={{ display: "flex", gap: 3 }}>
                  <button
                    className="tool-btn"
                    style={{ flex: 1, justifyContent: "center", padding: "4px 6px" }}
                    onClick={() => {
                      reorderEntity(ctxEntity.id, "front");
                      setContextMenu(null);
                    }}
                  >
                    <ArrowUp size={11} /> Lên trên
                  </button>
                  <button
                    className="tool-btn"
                    style={{ flex: 1, justifyContent: "center", padding: "4px 6px" }}
                    onClick={() => {
                      reorderEntity(ctxEntity.id, "back");
                      setContextMenu(null);
                    }}
                  >
                    <ArrowDown size={11} /> Xuống dưới
                  </button>
                </div>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px", color: "#fca5a5" }}
                  onClick={() => deleteSelected()}
                >
                  <Trash2 size={12} /> Xóa đối tượng (Delete)
                </button>
              </>
            ) : (
              <>
                <div style={{ padding: "4px 8px", fontWeight: 600, color: "#94a3b8", borderBottom: "1px solid #222a36", marginBottom: 2 }}>
                  Tại ({fromMm(contextMenu.worldPt[0], unit)}, {fromMm(contextMenu.worldPt[1], unit)}) {unitSpec.label}
                </div>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    const ent: SketchEntity = {
                      id: makeId("rect"),
                      type: "rect",
                      op: drawOp,
                      x: contextMenu.worldPt[0],
                      y: contextMenu.worldPt[1],
                      width: 60,
                      height: 40,
                      corner_radius: 0,
                      rotation_deg: 0,
                    };
                    commitEntities([...sketch.entities, ent]);
                    onSelectIds([ent.id]);
                    setContextMenu(null);
                  }}
                >
                  <Square size={12} /> Đặt Hình chữ nhật tại đây
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    const ent: SketchEntity = {
                      id: makeId("circ"),
                      type: "circle",
                      op: drawOp,
                      x: contextMenu.worldPt[0],
                      y: contextMenu.worldPt[1],
                      radius: 15,
                    };
                    commitEntities([...sketch.entities, ent]);
                    onSelectIds([ent.id]);
                    setContextMenu(null);
                  }}
                >
                  <Circle size={12} /> Đặt Hình tròn tại đây
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    const ent: SketchEntity = {
                      id: makeId("hole"),
                      type: "iso_hole",
                      op: "cut",
                      x: contextMenu.worldPt[0],
                      y: contextMenu.worldPt[1],
                      thread_size: activeThreadSize,
                      hole_fit: activeHoleFit,
                    };
                    commitEntities([...sketch.entities, ent]);
                    onSelectIds([ent.id]);
                    setContextMenu(null);
                  }}
                >
                  <Crosshair size={12} /> Chấm lỗ {activeThreadSize} tại đây
                </button>
                <button
                  className="tool-btn"
                  style={{ justifyContent: "flex-start", padding: "5px 8px" }}
                  onClick={() => {
                    fitPaperView();
                    setContextMenu(null);
                  }}
                >
                  <Maximize2 size={12} /> Vừa khổ giấy / Căn giữa
                </button>
              </>
            )}
          </div>
        )}

        {/* Quick Precision Edit Floating Modal (opened from Right-Click -> Sửa kích thước & vị trí) */}
        {showQuickEditModal && selectedEntity && (
          <div className="overlay-card" style={{ top: 14, right: 14, width: 270, borderColor: "#facc15" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontWeight: 700, color: "#fde047" }}>
                Sửa nhanh: {ENTITY_LABELS[selectedEntity.type]}
              </span>
              <button className="tool-btn" style={{ padding: "2px 6px" }} onClick={() => setShowQuickEditModal(false)}>Đóng</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {selectedEntity.x !== undefined && (
                <label className="field-label">
                  <span>Tâm X ({unitSpec.label})</span>
                  <input type="number" step={unitSpec.step} className="input" value={fromMm(selectedEntity.x, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { x: toMm(Number(e.target.value), unit) })} />
                </label>
              )}
              {selectedEntity.y !== undefined && (
                <label className="field-label">
                  <span>Tâm Y ({unitSpec.label})</span>
                  <input type="number" step={unitSpec.step} className="input" value={fromMm(selectedEntity.y, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { y: toMm(Number(e.target.value), unit) })} />
                </label>
              )}
              {selectedEntity.type === "rect" && (
                <>
                  <label className="field-label">
                    <span>Chiều dài ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={fromMm(selectedEntity.width ?? 40, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { width: Math.max(1, toMm(Number(e.target.value), unit)) })} />
                  </label>
                  <label className="field-label">
                    <span>Chiều rộng ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={fromMm(selectedEntity.height ?? 30, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { height: Math.max(1, toMm(Number(e.target.value), unit)) })} />
                  </label>
                  <label className="field-label">
                    <span>Bo góc R ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={fromMm(selectedEntity.corner_radius ?? 0, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { corner_radius: Math.max(0, toMm(Number(e.target.value), unit)) })} />
                  </label>
                  <label className="field-label">
                    <span>Góc xoay (°)</span>
                    <input type="number" className="input" value={selectedEntity.rotation_deg ?? 0} onChange={(e) => updateSingleEntity(selectedEntity.id, { rotation_deg: Number(e.target.value) })} />
                  </label>
                </>
              )}
              {selectedEntity.type === "circle" && (
                <label className="field-label" style={{ gridColumn: "span 2" }}>
                  <span>Đường kính D ({unitSpec.label})</span>
                  <input type="number" step={unitSpec.step} className="input" value={fromMm((selectedEntity.radius ?? 10) * 2, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { radius: Math.max(0.5, toMm(Number(e.target.value), unit) / 2) })} />
                </label>
              )}
              {marginContext && (
                <>
                  <label className="field-label">
                    <span>Cách lề Trái ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={marginLeftStr} onChange={(e) => setMarginLeftStr(e.target.value)} onBlur={() => applyMarginDistance("left")} onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("left")} />
                  </label>
                  <label className="field-label">
                    <span>Cách lề Phải ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={marginRightStr} onChange={(e) => setMarginRightStr(e.target.value)} onBlur={() => applyMarginDistance("right")} onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("right")} />
                  </label>
                  <label className="field-label">
                    <span>Cách lề Trên ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={marginTopStr} onChange={(e) => setMarginTopStr(e.target.value)} onBlur={() => applyMarginDistance("top")} onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("top")} />
                  </label>
                  <label className="field-label">
                    <span>Cách lề Dưới ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={marginBottomStr} onChange={(e) => setMarginBottomStr(e.target.value)} onBlur={() => applyMarginDistance("bottom")} onKeyDown={(e) => e.key === "Enter" && applyMarginDistance("bottom")} />
                  </label>
                </>
              )}
            </div>
          </div>
        )}

        {/* Inline Direct Dimension Editor Floating Box */}
        {inlineDim && (
          <div className="overlay-card" style={{ top: 12, left: 12, width: 245, borderColor: "#facc15" }}>
            <div style={{ fontWeight: 600, color: "#fde047", marginBottom: 6 }}>
              {inlineDim.label} ({unitSpec.label})
            </div>
            <div className="btn-row">
              <input
                type="number"
                step={unitSpec.step}
                autoFocus
                className="input"
                value={inlineDim.valueStr}
                onChange={(e) => setInlineDim({ ...inlineDim, valueStr: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyInlineDim();
                  if (e.key === "Escape") setInlineDim(null);
                }}
              />
              <button className="btn btn-primary" onClick={applyInlineDim}>Đặt</button>
              <button className="btn" onClick={() => setInlineDim(null)}>Hủy</button>
            </div>
          </div>
        )}

        {/* Quick 2D Array Floating Panel */}
        {arrayMode !== "none" && selectedEntity && (
          <div className="overlay-card" style={{ top: 12, right: 12 }}>
            <div style={{ fontWeight: 600, color: "#38bdf8", marginBottom: 6 }}>
              Nhân bản mảng 2D ({ENTITY_LABELS[selectedEntity.type]})
            </div>
            <div className="segmented" style={{ width: "100%", marginBottom: 8 }}>
              <button className={`seg-btn ${arrayMode === "circular" ? "active" : ""}`} style={{ flex: 1, justifyContent: "center", fontSize: 11 }} onClick={() => setArrayMode("circular")}>
                Vòng tròn (PCD)
              </button>
              <button className={`seg-btn ${arrayMode === "linear" ? "active" : ""}`} style={{ flex: 1, justifyContent: "center", fontSize: 11 }} onClick={() => setArrayMode("linear")}>
                Tuyến tính X/Y
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label className="field-label">
                <span>Tổng số bản sao</span>
                <input type="number" min={2} max={24} className="input" value={arrCount} onChange={(e) => setArrCount(Math.max(2, Math.min(24, Number(e.target.value))))} />
              </label>
              {arrayMode === "linear" && (
                <div className="btn-row">
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Bước X ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={arrStepX} onChange={(e) => setArrStepX(Number(e.target.value))} />
                  </label>
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Bước Y ({unitSpec.label})</span>
                    <input type="number" step={unitSpec.step} className="input" value={arrStepY} onChange={(e) => setArrStepY(Number(e.target.value))} />
                  </label>
                </div>
              )}
              <div className="btn-row">
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={apply2DArray}>Tạo mảng</button>
                <button className="btn" onClick={() => setArrayMode("none")}>Đóng</button>
              </div>
            </div>
          </div>
        )}

        {/* Floating Technical Title Block when Free Canvas */}
        {paperSheet === "none" && (
          <div
            style={{
              position: "absolute",
              right: 12,
              bottom: 12,
              width: 280,
              background: "rgba(11, 17, 28, 0.94)",
              border: "1px solid #475569",
              borderRadius: 4,
              fontSize: 10.5,
              color: "#cbd5e1",
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 8px", borderBottom: "1px solid #334155", background: "#111827" }}>
              <b style={{ color: "#f8fafc" }}>{titleBlock.drawingTitle}</b>
              <b style={{ color: "#38bdf8" }}>{titleBlock.drawingCode}</b>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.6fr 0.7fr 0.7fr", borderBottom: "1px solid #334155" }}>
              <div style={{ padding: "3px 8px", borderRight: "1px solid #334155" }}>
                <div style={{ fontSize: 9, color: "#64748b" }}>CHI TIẾT / VẬT LIỆU</div>
                <div>{partName} ({materialName})</div>
              </div>
              <div style={{ padding: "3px 6px", borderRight: "1px solid #334155" }}>
                <div style={{ fontSize: 9, color: "#64748b" }}>TỈ LỆ</div>
                <div>{titleBlock.scale}</div>
              </div>
              <div style={{ padding: "3px 6px" }}>
                <div style={{ fontSize: 9, color: "#64748b" }}>ĐƠN VỊ</div>
                <div style={{ color: "#fde047", fontWeight: 700 }}>{unitSpec.label}</div>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px", fontSize: 10, color: "#94a3b8" }}>
              <span>{titleBlock.author}</span>
              <span>{titleBlock.date}</span>
              <span>{titleBlock.revision}</span>
            </div>
          </div>
        )}

        {/* Coordinate HUD */}
        <div
          style={{
            position: "absolute",
            left: 12,
            bottom: 12,
            background: "rgba(17, 22, 31, 0.9)",
            border: "1px solid #222a36",
            borderRadius: 6,
            padding: "5px 10px",
            fontSize: 11,
            fontFamily: "monospace",
            color: "#94a3b8",
          }}
        >
          <span style={{ color: "#eef2f6", fontWeight: 600 }}>{partName} / {sketch.name}</span> | X:{" "}
          <b style={{ color: "#eef2f6" }}>{fromMm(cursorMm[0], unit)}</b> | Y:{" "}
          <b style={{ color: "#eef2f6" }}>{fromMm(cursorMm[1], unit)}</b> {unitSpec.label} |{" "}
          <b style={{ color: "#cbd5e1" }}>V/R/C/H/M</b> Công cụ | <b style={{ color: "#cbd5e1" }}>F</b> Vừa khung |{" "}
          Chuột phải: Sửa | Nhấp đúp số đo: Sửa trực tiếp
        </div>
      </div>

      {/* Precision Dimension Inspector Bar */}
      {selectedEntity && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 9,
            alignItems: "center",
            padding: "7px 12px",
            background: "#11161f",
            borderTop: "1px solid #222a36",
            fontSize: 11.5,
          }}
        >
          <span style={{ color: "#facc15", fontWeight: 600 }}>
            {ENTITY_LABELS[selectedEntity.type]} ({unitSpec.label})
          </span>
          {selectedEntity.type !== "iso_hole" && (
            <select
              className="select"
              style={{ width: 96, padding: "3px 5px", fontSize: 11.5 }}
              value={selectedEntity.op}
              onChange={(e) => updateSingleEntity(selectedEntity.id, { op: e.target.value as SketchEntityOp })}
            >
              <option value="add">Tạo khối</option>
              <option value="cut">Khoét lỗ</option>
            </select>
          )}
          {selectedEntity.x !== undefined && (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
              X
              <input type="number" step={unitSpec.step} className="input" style={{ width: 64, padding: "3px 5px" }} value={fromMm(selectedEntity.x, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { x: toMm(Number(e.target.value), unit) })} />
            </label>
          )}
          {selectedEntity.y !== undefined && (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
              Y
              <input type="number" step={unitSpec.step} className="input" style={{ width: 64, padding: "3px 5px" }} value={fromMm(selectedEntity.y, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { y: toMm(Number(e.target.value), unit) })} />
            </label>
          )}
          {selectedEntity.type === "rect" && (
            <>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Dài
                <input type="number" step={unitSpec.step} className="input" style={{ width: 62, padding: "3px 5px" }} value={fromMm(selectedEntity.width ?? 40, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { width: Math.max(1, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Rộng
                <input type="number" step={unitSpec.step} className="input" style={{ width: 62, padding: "3px 5px" }} value={fromMm(selectedEntity.height ?? 30, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { height: Math.max(1, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Bo R
                <input type="number" step={unitSpec.step} className="input" style={{ width: 54, padding: "3px 5px" }} value={fromMm(selectedEntity.corner_radius ?? 0, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { corner_radius: Math.max(0, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Góc °
                <input type="number" className="input" style={{ width: 50, padding: "3px 5px" }} value={selectedEntity.rotation_deg ?? 0} onChange={(e) => updateSingleEntity(selectedEntity.id, { rotation_deg: Number(e.target.value) })} />
              </label>
            </>
          )}
          {selectedEntity.type === "circle" && (
            <>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Đường kính D
                <input type="number" step={unitSpec.step} className="input" style={{ width: 66, padding: "3px 5px" }} value={fromMm((selectedEntity.radius ?? 10) * 2, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { radius: Math.max(0.5, toMm(Number(e.target.value), unit) / 2) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                R
                <input type="number" step={unitSpec.step} className="input" style={{ width: 60, padding: "3px 5px" }} value={fromMm(selectedEntity.radius ?? 10, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { radius: Math.max(0.5, toMm(Number(e.target.value), unit)) })} />
              </label>
            </>
          )}
          {selectedEntity.type === "regular_polygon" && (
            <>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Số cạnh
                <input type="number" min={3} max={16} className="input" style={{ width: 50, padding: "3px 5px" }} value={selectedEntity.sides ?? 6} onChange={(e) => updateSingleEntity(selectedEntity.id, { sides: Math.max(3, Math.min(16, Number(e.target.value))) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                R
                <input type="number" step={unitSpec.step} className="input" style={{ width: 60, padding: "3px 5px" }} value={fromMm(selectedEntity.radius ?? 12, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { radius: Math.max(1, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Góc °
                <input type="number" className="input" style={{ width: 50, padding: "3px 5px" }} value={selectedEntity.rotation_deg ?? 0} onChange={(e) => updateSingleEntity(selectedEntity.id, { rotation_deg: Number(e.target.value) })} />
              </label>
            </>
          )}
          {selectedEntity.type === "slot" && (
            <>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Dài
                <input type="number" step={unitSpec.step} className="input" style={{ width: 60, padding: "3px 5px" }} value={fromMm(selectedEntity.length ?? 24, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { length: Math.max(4, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Rộng
                <input type="number" step={unitSpec.step} className="input" style={{ width: 56, padding: "3px 5px" }} value={fromMm(selectedEntity.height ?? 6, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { height: Math.max(1, toMm(Number(e.target.value), unit)) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Góc °
                <input type="number" className="input" style={{ width: 50, padding: "3px 5px" }} value={selectedEntity.rotation_deg ?? 0} onChange={(e) => updateSingleEntity(selectedEntity.id, { rotation_deg: Number(e.target.value) })} />
              </label>
            </>
          )}
          {selectedEntity.type === "ellipse" && (
            <>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Dài (2*Rx)
                <input type="number" step={unitSpec.step} className="input" style={{ width: 62, padding: "3px 5px" }} value={fromMm((selectedEntity.rx ?? 20) * 2, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { rx: Math.max(1, toMm(Number(e.target.value), unit) / 2) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Rộng (2*Ry)
                <input type="number" step={unitSpec.step} className="input" style={{ width: 62, padding: "3px 5px" }} value={fromMm((selectedEntity.ry ?? 12) * 2, unit)} onChange={(e) => updateSingleEntity(selectedEntity.id, { ry: Math.max(1, toMm(Number(e.target.value), unit) / 2) })} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
                Góc °
                <input type="number" className="input" style={{ width: 50, padding: "3px 5px" }} value={selectedEntity.rotation_deg ?? 0} onChange={(e) => updateSingleEntity(selectedEntity.id, { rotation_deg: Number(e.target.value) })} />
              </label>
            </>
          )}
          {selectedEntity.type === "iso_hole" && (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#94a3b8" }}>
              Cỡ ren
              <select className="select" style={{ width: 70, padding: "3px 5px" }} value={selectedEntity.thread_size ?? "M3"} onChange={(e) => updateSingleEntity(selectedEntity.id, { thread_size: e.target.value })}>
                {["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"].map((sz) => (
                  <option key={sz} value={sz}>{sz}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
