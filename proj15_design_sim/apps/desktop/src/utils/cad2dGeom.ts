import type { SketchEntity, SketchEntityOp } from "../types/robocad";

export interface ArcCircleInfo {
  cx: number;
  cy: number;
  r: number;
  sweepFlag: 0 | 1;
  largeArcFlag: 0 | 1;
  svgPath: string;
}

/**
 * Compute exact SVG circular arc (and circumcenter / radius) through 3 world 2D points (Y-up).
 * Converts to SVG Y-down coordinates automatically for rendering.
 */
export function threePointArcToSvg(
  p1: [number, number],
  pm: [number, number],
  p2: [number, number]
): ArcCircleInfo {
  const [x1, y1] = p1;
  const [x2, y2] = pm;
  const [x3, y3] = p2;

  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(d) < 1e-4) {
    return {
      cx: (x1 + x3) * 0.5,
      cy: (y1 + y3) * 0.5,
      r: 0,
      sweepFlag: 0,
      largeArcFlag: 0,
      svgPath: `M ${x1.toFixed(2)} ${(-y1).toFixed(2)} L ${x3.toFixed(2)} ${(-y3).toFixed(2)}`,
    };
  }

  const s1 = x1 * x1 + y1 * y1;
  const s2 = x2 * x2 + y2 * y2;
  const s3 = x3 * x3 + y3 * y3;
  const cx = (s1 * (y2 - y3) + s2 * (y3 - y1) + s3 * (y1 - y2)) / d;
  const cy = (s1 * (x3 - x2) + s2 * (x1 - x3) + s3 * (x2 - x1)) / d;
  const r = Math.hypot(x1 - cx, y1 - cy);

  // Determine angular direction from p1 -> pm -> p2 in world Y-up coords
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  const am = Math.atan2(y2 - cy, x2 - cx);
  const a3 = Math.atan2(y3 - cy, x3 - cx);

  const normPos = (ang: number) => ((ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccwSpan = normPos(a3 - a1);
  const ccwMid = normPos(am - a1);
  const goesCCW = ccwMid <= ccwSpan;
  const arcSpan = goesCCW ? ccwSpan : 2 * Math.PI - ccwSpan;

  // In SVG Y-down, CCW in world Y-up maps to sweepFlag=0 (visually CCW)
  const sweepFlag: 0 | 1 = goesCCW ? 0 : 1;
  const largeArcFlag: 0 | 1 = arcSpan > Math.PI ? 1 : 0;

  return {
    cx,
    cy,
    r,
    sweepFlag,
    largeArcFlag,
    svgPath: `M ${x1.toFixed(2)} ${(-y1).toFixed(2)} A ${r.toFixed(3)} ${r.toFixed(3)} 0 ${largeArcFlag} ${sweepFlag} ${x3.toFixed(2)} ${(-y3).toFixed(2)}`,
  };
}

/** Sample 3-point arc into a smooth 2D polyline in world Y-up coords (for Three.js / picking). */
export function sampleThreePointArc(
  p1: [number, number],
  pm: [number, number],
  p2: [number, number],
  segments = 24
): [number, number][] {
  const info = threePointArcToSvg(p1, pm, p2);
  if (info.r < 1e-3) return [p1, pm, p2];
  const a1 = Math.atan2(p1[1] - info.cy, p1[0] - info.cx);
  const am = Math.atan2(pm[1] - info.cy, pm[0] - info.cx);
  const a3 = Math.atan2(p2[1] - info.cy, p2[0] - info.cx);
  const normPos = (ang: number) => ((ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccwSpan = normPos(a3 - a1);
  const ccwMid = normPos(am - a1);
  const goesCCW = ccwMid <= ccwSpan;
  const total = goesCCW ? ccwSpan : -(2 * Math.PI - ccwSpan);
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = a1 + (total * i) / segments;
    pts.push([info.cx + info.r * Math.cos(a), info.cy + info.r * Math.sin(a)]);
  }
  return pts;
}

export function pointToSegmentDist2D(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function pointToPolylineDist2D(
  px: number,
  py: number,
  pts: [number, number][]
): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pointToSegmentDist2D(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

export function parseCoordToken(
  token: string,
  prev: [number, number] | null
): [number, number] | null {
  const t = token.trim();
  // Relative polar: @len<deg
  if (t.startsWith("@") && t.includes("<")) {
    const [lenS, angS] = t.slice(1).split("<");
    const len = parseFloat(lenS);
    const ang = parseFloat(angS);
    if (!Number.isFinite(len) || !Number.isFinite(ang)) return null;
    const base = prev ?? [0, 0];
    const rad = (ang * Math.PI) / 180;
    return [
      Number((base[0] + len * Math.cos(rad)).toFixed(3)),
      Number((base[1] + len * Math.sin(rad)).toFixed(3)),
    ];
  }
  // Relative cartesian: @dx,dy
  if (t.startsWith("@") && t.includes(",")) {
    const [dxS, dyS] = t.slice(1).split(",");
    const dx = parseFloat(dxS);
    const dy = parseFloat(dyS);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const base = prev ?? [0, 0];
    return [Number((base[0] + dx).toFixed(3)), Number((base[1] + dy).toFixed(3))];
  }
  // Absolute: x,y
  if (t.includes(",")) {
    const [xS, yS] = t.split(",");
    const x = parseFloat(xS);
    const y = parseFloat(yS);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [Number(x.toFixed(3)), Number(y.toFixed(3))];
  }
  return null;
}

export function scaleEntity2D(ent: SketchEntity, factor: number): SketchEntity {
  const s = Math.max(0.05, Math.min(20, factor));
  const scalePt = (p: [number, number]): [number, number] => [
    Number((p[0] * s).toFixed(3)),
    Number((p[1] * s).toFixed(3)),
  ];
  if (ent.type === "rect") {
    return {
      ...ent,
      width: Number(((ent.width ?? 40) * s).toFixed(3)),
      height: Number(((ent.height ?? 30) * s).toFixed(3)),
      corner_radius: ent.corner_radius ? Number((ent.corner_radius * s).toFixed(3)) : 0,
    };
  }
  if (ent.type === "circle" || ent.type === "regular_polygon") {
    return { ...ent, radius: Number(((ent.radius ?? 10) * s).toFixed(3)) };
  }
  if (ent.type === "ellipse") {
    return {
      ...ent,
      rx: Number(((ent.rx ?? 20) * s).toFixed(3)),
      ry: Number(((ent.ry ?? 12) * s).toFixed(3)),
    };
  }
  if (ent.type === "slot") {
    return {
      ...ent,
      length: Number(((ent.length ?? 24) * s).toFixed(3)),
      height: Number(((ent.height ?? 6) * s).toFixed(3)),
    };
  }
  if (ent.type === "line") {
    const cx = ((ent.x ?? 0) + (ent.x2 ?? 0)) * 0.5;
    const cy = ((ent.y ?? 0) + (ent.y2 ?? 0)) * 0.5;
    return {
      ...ent,
      x: Number((cx + ((ent.x ?? 0) - cx) * s).toFixed(3)),
      y: Number((cy + ((ent.y ?? 0) - cy) * s).toFixed(3)),
      x2: Number((cx + ((ent.x2 ?? 0) - cx) * s).toFixed(3)),
      y2: Number((cy + ((ent.y2 ?? 0) - cy) * s).toFixed(3)),
    };
  }
  if (ent.type === "arc") {
    const cx = ((ent.x ?? 0) + (ent.x2 ?? 0)) * 0.5;
    const cy = ((ent.y ?? 0) + (ent.y2 ?? 0)) * 0.5;
    return {
      ...ent,
      x: Number((cx + ((ent.x ?? 0) - cx) * s).toFixed(3)),
      y: Number((cy + ((ent.y ?? 0) - cy) * s).toFixed(3)),
      xm: Number((cx + ((ent.xm ?? 0) - cx) * s).toFixed(3)),
      ym: Number((cy + ((ent.ym ?? 0) - cy) * s).toFixed(3)),
      x2: Number((cx + ((ent.x2 ?? 0) - cx) * s).toFixed(3)),
      y2: Number((cy + ((ent.y2 ?? 0) - cy) * s).toFixed(3)),
    };
  }
  if ((ent.type === "polygon" || ent.type === "spline" || ent.type === "curved_wall") && ent.points?.length) {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of ent.points) {
      cx += x;
      cy += y;
    }
    cx /= ent.points.length;
    cy /= ent.points.length;
    return {
      ...ent,
      points: ent.points.map(([x, y]) => scalePt([cx + (x - cx) * s, cy + (y - cy) * s])),
    };
  }
  return ent;
}

export function buildLineChainFromTokens(
  tokens: string[],
  op: SketchEntityOp,
  construction: boolean
): SketchEntity[] {
  const closeLoop = tokens.length > 0 && tokens[tokens.length - 1].toUpperCase() === "C";
  const coordTokens = closeLoop ? tokens.slice(0, -1) : tokens;
  const pts: [number, number][] = [];
  for (const tok of coordTokens) {
    const p = parseCoordToken(tok, pts.length > 0 ? pts[pts.length - 1] : null);
    if (!p) break;
    pts.push(p);
  }
  if (pts.length < 2) return [];
  const out: SketchEntity[] = [];
  const count = closeLoop && pts.length >= 3 ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push({
      id: `ln_${Math.random().toString(36).slice(2, 7)}`,
      type: "line",
      op,
      x: a[0],
      y: a[1],
      x2: b[0],
      y2: b[1],
      construction,
    });
  }
  return out;
}
