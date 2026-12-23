import type { SketchEntity, SketchEntityOp } from "../types/robocad";

export type GeometricConstraintKind = "concentric" | "align_h" | "align_v" | "equal_size";

function signedPolygonArea(pts: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function getEntityCenter(ent: SketchEntity): [number, number] {
  if ((ent.type === "polygon" || ent.type === "spline") && ent.points && ent.points.length > 0) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of ent.points) {
      sx += x;
      sy += y;
    }
    return [sx / ent.points.length, sy / ent.points.length];
  }
  return [ent.x ?? 0, ent.y ?? 0];
}

function moveEntityCenter(ent: SketchEntity, nx: number, ny: number): SketchEntity {
  if ((ent.type === "polygon" || ent.type === "spline") && ent.points && ent.points.length > 0) {
    const [cx, cy] = getEntityCenter(ent);
    const dx = nx - cx;
    const dy = ny - cy;
    return {
      ...ent,
      points: ent.points.map(([px, py]) => [Number((px + dx).toFixed(3)), Number((py + dy).toFixed(3))]),
    };
  }
  return {
    ...ent,
    x: Number(nx.toFixed(3)),
    y: Number(ny.toFixed(3)),
  };
}

function rectToPolygonPoints(ent: SketchEntity): [number, number][] {
  const cx = ent.x ?? 0;
  const cy = ent.y ?? 0;
  const hw = (ent.width ?? 40) * 0.5;
  const hh = (ent.height ?? 30) * 0.5;
  const rad = ((ent.rotation_deg ?? 0) * Math.PI) / 180;
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);
  const local: [number, number][] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => [cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
}

function offsetPolygonPoints(pts: [number, number][], distMm: number): [number, number][] | null {
  if (pts.length < 3) return null;
  const ccw = signedPolygonArea(pts) >= 0;
  const n = pts.length;
  const normals: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      normals.push([0, 0]);
      continue;
    }
    // Outward normal for CCW polygon is (dy, -dx)/len; for CW is (-dy, dx)/len
    normals.push(ccw ? [dy / len, -dx / len] : [-dy / len, dx / len]);
  }

  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const nPrev = normals[(i - 1 + n) % n];
    const nCurr = normals[i];
    let bx = nPrev[0] + nCurr[0];
    let by = nPrev[1] + nCurr[1];
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-5) {
      out.push([Number((pts[i][0] + nCurr[0] * distMm).toFixed(3)), Number((pts[i][1] + nCurr[1] * distMm).toFixed(3))]);
      continue;
    }
    bx /= bLen;
    by /= bLen;
    const denom = bx * nCurr[0] + by * nCurr[1];
    const miter = denom > 0.33 ? Math.min(3.0, 1.0 / denom) : 1.0;
    out.push([
      Number((pts[i][0] + bx * distMm * miter).toFixed(3)),
      Number((pts[i][1] + by * distMm * miter).toFixed(3)),
    ]);
  }
  return out;
}

export function offsetSketchEntity(
  ent: SketchEntity,
  distMm: number,
  op: SketchEntityOp
): SketchEntity | null {
  const newId = `${ent.type}_off_${Math.random().toString(36).slice(2, 6)}`;
  if (ent.type === "rect") {
    const w = (ent.width ?? 40) + distMm * 2;
    const h = (ent.height ?? 30) + distMm * 2;
    if (w < 2 || h < 2) return null;
    return { ...ent, id: newId, op, width: Number(w.toFixed(3)), height: Number(h.toFixed(3)), exprs: undefined };
  }
  if (ent.type === "circle" || ent.type === "regular_polygon") {
    const r = (ent.radius ?? 15) + distMm;
    if (r < 1) return null;
    return { ...ent, id: newId, op, radius: Number(r.toFixed(3)), exprs: undefined };
  }
  if (ent.type === "ellipse") {
    const rx = (ent.rx ?? 20) + distMm;
    const ry = (ent.ry ?? 12) + distMm;
    if (rx < 1 || ry < 1) return null;
    return { ...ent, id: newId, op, rx: Number(rx.toFixed(3)), ry: Number(ry.toFixed(3)), exprs: undefined };
  }
  if (ent.type === "slot") {
    const length = (ent.length ?? 24) + distMm * 2;
    const height = (ent.height ?? 6) + distMm * 2;
    if (length < 2 || height < 1) return null;
    return { ...ent, id: newId, op, length: Number(length.toFixed(3)), height: Number(height.toFixed(3)), exprs: undefined };
  }
  if (ent.type === "polygon" && ent.points && ent.points.length >= 3) {
    const pts = offsetPolygonPoints(ent.points, distMm);
    if (!pts) return null;
    return { ...ent, id: newId, op, points: pts, exprs: undefined };
  }
  return null;
}

export function filletSketchEntity(ent: SketchEntity, radiusMm: number): SketchEntity | null {
  if (radiusMm <= 0.2) return null;
  let pts: [number, number][];
  if (ent.type === "rect") {
    pts = rectToPolygonPoints(ent);
  } else if (ent.type === "polygon" && ent.points && ent.points.length >= 3) {
    pts = ent.points;
  } else {
    return null;
  }

  const n = pts.length;
  const segmentsPerCorner = 6;
  const out: [number, number][] = [];

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-4 || l2 < 1e-4) {
      out.push([Number(curr[0].toFixed(3)), Number(curr[1].toFixed(3))]);
      continue;
    }
    const u1x = v1x / l1;
    const u1y = v1y / l1;
    const u2x = v2x / l2;
    const u2y = v2y / l2;
    const dot = Math.max(-0.999, Math.min(0.999, u1x * u2x + u1y * u2y));
    const angle = Math.acos(dot);
    if (angle < 0.08 || angle > Math.PI - 0.08) {
      out.push([Number(curr[0].toFixed(3)), Number(curr[1].toFixed(3))]);
      continue;
    }
    const halfAng = angle * 0.5;
    const maxR = Math.min(l1, l2) * 0.42 * Math.tan(halfAng);
    const r = Math.min(radiusMm, maxR);
    if (r < 0.15) {
      out.push([Number(curr[0].toFixed(3)), Number(curr[1].toFixed(3))]);
      continue;
    }
    const tangentDist = r / Math.tan(halfAng);
    const p1x = curr[0] + u1x * tangentDist;
    const p1y = curr[1] + u1y * tangentDist;
    const p2x = curr[0] + u2x * tangentDist;
    const p2y = curr[1] + u2y * tangentDist;

    let bx = u1x + u2x;
    let by = u1y + u2y;
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-5) {
      out.push([Number(curr[0].toFixed(3)), Number(curr[1].toFixed(3))]);
      continue;
    }
    bx /= bLen;
    by /= bLen;
    const centerDist = r / Math.sin(halfAng);
    const cx = curr[0] + bx * centerDist;
    const cy = curr[1] + by * centerDist;

    const a1 = Math.atan2(p1y - cy, p1x - cx);
    let a2 = Math.atan2(p2y - cy, p2x - cx);
    let da = a2 - a1;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;

    for (let k = 0; k <= segmentsPerCorner; k++) {
      const ang = a1 + (da * k) / segmentsPerCorner;
      out.push([
        Number((cx + Math.cos(ang) * r).toFixed(3)),
        Number((cy + Math.sin(ang) * r).toFixed(3)),
      ]);
    }
  }

  return {
    id: ent.id,
    type: "polygon",
    op: ent.op,
    points: out,
  };
}

export function applyGeometricConstraint(
  entities: SketchEntity[],
  selectedIds: string[],
  kind: GeometricConstraintKind
): SketchEntity[] {
  if (selectedIds.length < 2) return entities;
  const anchor = entities.find((e) => e.id === selectedIds[0]);
  if (!anchor) return entities;
  const [acx, acy] = getEntityCenter(anchor);
  const selSet = new Set(selectedIds.slice(1));

  return entities.map((ent) => {
    if (!selSet.has(ent.id)) return ent;
    const [cx, cy] = getEntityCenter(ent);
    if (kind === "concentric") {
      return moveEntityCenter(ent, acx, acy);
    }
    if (kind === "align_h") {
      return moveEntityCenter(ent, cx, acy);
    }
    if (kind === "align_v") {
      return moveEntityCenter(ent, acx, cy);
    }
    if (kind === "equal_size") {
      if (anchor.type === "rect" && ent.type === "rect") {
        return { ...ent, width: anchor.width, height: anchor.height };
      }
      if (
        (anchor.type === "circle" || anchor.type === "regular_polygon") &&
        (ent.type === "circle" || ent.type === "regular_polygon")
      ) {
        return { ...ent, radius: anchor.radius };
      }
      if (anchor.type === "ellipse" && ent.type === "ellipse") {
        return { ...ent, rx: anchor.rx, ry: anchor.ry };
      }
      if (anchor.type === "slot" && ent.type === "slot") {
        return { ...ent, length: anchor.length, height: anchor.height };
      }
    }
    return ent;
  });
}

const ISO_NOMINAL_D_MM: Record<string, number> = {
  M2: 2.2,
  "M2.5": 2.7,
  M3: 3.2,
  M4: 4.3,
  M5: 5.3,
  M6: 6.4,
  M8: 8.4,
};

function getPrimaryAddBounds(entities: SketchEntity[]): {
  cx: number;
  cy: number;
  width: number;
  height: number;
  isCircle: boolean;
  radius: number;
} | null {
  let best: {
    area: number;
    cx: number;
    cy: number;
    width: number;
    height: number;
    isCircle: boolean;
    radius: number;
  } | null = null;

  for (const ent of entities) {
    if (ent.op !== "add") continue;
    let w = 0;
    let h = 0;
    let cx = ent.x ?? 0;
    let cy = ent.y ?? 0;
    let isCircle = false;
    let radius = 0;
    if (ent.type === "rect") {
      w = ent.width ?? 0;
      h = ent.height ?? 0;
    } else if (ent.type === "circle" || ent.type === "regular_polygon") {
      radius = ent.radius ?? 0;
      w = radius * 2;
      h = radius * 2;
      isCircle = true;
    } else if (ent.type === "ellipse") {
      w = (ent.rx ?? 0) * 2;
      h = (ent.ry ?? 0) * 2;
    } else if (ent.type === "slot") {
      w = ent.length ?? 0;
      h = ent.height ?? 0;
    } else if ((ent.type === "polygon" || ent.type === "spline") && ent.points && ent.points.length >= 3) {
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
      w = maxX - minX;
      h = maxY - minY;
      cx = (minX + maxX) * 0.5;
      cy = (minY + maxY) * 0.5;
    }
    const area = w * h;
    if (area > 4 && (!best || area > best.area)) {
      best = { area, cx, cy, width: w, height: h, isCircle, radius };
    }
  }
  return best;
}

export function generateMountingHolePattern(
  entities: SketchEntity[],
  mode: "corners_4" | "bolt_circle",
  opts: {
    marginMm: number;
    count: number;
    bcdMm: number;
    threadSize: string;
    holeFit: string;
  }
): { holes: SketchEntity[]; summary: string } {
  const bounds = getPrimaryAddBounds(entities) ?? {
    cx: 0,
    cy: 0,
    width: 80,
    height: 60,
    isCircle: false,
    radius: 30,
  };
  const ts = opts.threadSize || "M3";
  const fit = opts.holeFit || "clearance_normal";
  const stamp = Math.random().toString(36).slice(2, 6);

  if (mode === "corners_4") {
    const safeMarginX = Math.max(2, Math.min(opts.marginMm, bounds.width * 0.35));
    const safeMarginY = Math.max(2, Math.min(opts.marginMm, bounds.height * 0.35));
    const hx = Math.max(2, bounds.width * 0.5 - safeMarginX);
    const hy = Math.max(2, bounds.height * 0.5 - safeMarginY);
    const corners: [number, number][] = [
      [bounds.cx - hx, bounds.cy - hy],
      [bounds.cx + hx, bounds.cy - hy],
      [bounds.cx + hx, bounds.cy + hy],
      [bounds.cx - hx, bounds.cy + hy],
    ];
    const holes: SketchEntity[] = corners.map(([x, y], i) => ({
      id: `hole_c${i + 1}_${stamp}`,
      type: "iso_hole",
      op: "cut",
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      thread_size: ts,
      hole_fit: fit,
    }));
    return {
      holes,
      summary: `Đã tạo 4 lỗ góc ${ts} (cách mép ${safeMarginX.toFixed(1)} mm).`,
    };
  }

  const count = Math.max(3, Math.min(12, Math.round(opts.count || 6)));
  const minSpan = Math.min(bounds.width, bounds.height);
  const autoBcd = Math.max(8, minSpan * 0.72);
  const bcd = opts.bcdMm > 4 ? opts.bcdMm : autoBcd;
  const r = bcd * 0.5;
  const holes: SketchEntity[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (i * 2 * Math.PI) / count;
    holes.push({
      id: `hole_bcd${i + 1}_${stamp}`,
      type: "iso_hole",
      op: "cut",
      x: Number((bounds.cx + r * Math.cos(ang)).toFixed(2)),
      y: Number((bounds.cy + r * Math.sin(ang)).toFixed(2)),
      thread_size: ts,
      hole_fit: fit,
    });
  }
  return {
    holes,
    summary: `Đã tạo vòng tròn ${count} lỗ ${ts} trên đường kính BCD ${bcd.toFixed(1)} mm.`,
  };
}

export function runSmart2DDfmCheck(
  entities: SketchEntity[]
): Array<{ level: "ok" | "warn"; text: string }> {
  const results: Array<{ level: "ok" | "warn"; text: string }> = [];
  const addEntities = entities.filter((e) => e.op === "add");
  if (addEntities.length === 0) {
    results.push({
      level: "warn",
      text: "Chưa có biên dạng tạo khối (op=add) để đùn 3D.",
    });
    return results;
  }

  const outer = getPrimaryAddBounds(entities);
  let tinyCount = 0;
  let edgeWarnCount = 0;

  for (const ent of entities) {
    if (ent.type === "rect" && ((ent.width ?? 0) < 3 || (ent.height ?? 0) < 3)) {
      tinyCount += 1;
    } else if ((ent.type === "circle" || ent.type === "regular_polygon") && (ent.radius ?? 0) < 1.5) {
      tinyCount += 1;
    }

    const isHole = ent.type === "iso_hole" || (ent.type === "circle" && ent.op === "cut");
    if (isHole && outer) {
      const holeD =
        ent.type === "iso_hole"
          ? ISO_NOMINAL_D_MM[ent.thread_size ?? "M3"] ?? 3.2
          : (ent.radius ?? 1.5) * 2;
      const hx = ent.x ?? 0;
      const hy = ent.y ?? 0;
      let clearance = Infinity;
      if (outer.isCircle) {
        const dist = Math.hypot(hx - outer.cx, hy - outer.cy);
        clearance = outer.radius - dist - holeD * 0.5;
      } else {
        const left = hx - holeD * 0.5 - (outer.cx - outer.width * 0.5);
        const right = outer.cx + outer.width * 0.5 - (hx + holeD * 0.5);
        const bot = hy - holeD * 0.5 - (outer.cy - outer.height * 0.5);
        const top = outer.cy + outer.height * 0.5 - (hy + holeD * 0.5);
        clearance = Math.min(left, right, bot, top);
      }
      if (clearance < 1.5 * holeD) {
        edgeWarnCount += 1;
        if (edgeWarnCount <= 2) {
          results.push({
            level: "warn",
            text: `Lỗ ${ent.id} quá gần mép (${clearance.toFixed(1)} mm < ${(1.5 * holeD).toFixed(1)} mm).`,
          });
        }
      }
    }
  }

  if (edgeWarnCount > 2) {
    results.push({
      level: "warn",
      text: `Còn ${edgeWarnCount - 2} lỗ khác có khoảng cách mép < 1.5x đường kính.`,
    });
  }
  if (tinyCount > 0) {
    results.push({
      level: "warn",
      text: `Có ${tinyCount} hình quá nhỏ (< 3 mm), dễ sai lệch khi in 3D / cắt laser.`,
    });
  }
  if (results.length === 0) {
    results.push({
      level: "ok",
      text: "Kiểm tra nhanh 2D DFM đạt chuẩn (khoảng cách mép lỗ và biên dạng hợp lệ).",
    });
  }
  return results;
}

export function joinOpenEntitiesToClosedPolygon(
  entities: SketchEntity[],
  selectedIds: string[],
  tolMm = 2.0
): { entities: SketchEntity[]; joinedCount: number; message: string } {
  const selSet = new Set(selectedIds);
  const candidates =
    selectedIds.length >= 2
      ? entities.filter(
          (e) =>
            selSet.has(e.id) &&
            (e.type === "curved_wall" || e.type === "polygon" || e.type === "spline") &&
            (e.points?.length ?? 0) >= 2
        )
      : entities.filter((e) => e.type === "curved_wall" && (e.points?.length ?? 0) >= 2);

  if (candidates.length < 2) {
    return {
      entities,
      joinedCount: 0,
      message: "Chưa đủ nét hở (curved_wall / đoạn thẳng) để nối kín.",
    };
  }

  const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const used = new Set<string>([candidates[0].id]);
  const chain: [number, number][] = candidates[0].points!.map((p) => [p[0], p[1]]);
  let mergedAny = true;

  while (mergedAny) {
    mergedAny = false;
    const head = chain[0];
    const tail = chain[chain.length - 1];
    for (const seg of candidates) {
      if (used.has(seg.id) || !seg.points || seg.points.length < 2) continue;
      const pts = seg.points;
      const sStart = pts[0];
      const sEnd = pts[pts.length - 1];

      if (dist(tail, sStart) <= tolMm) {
        for (let i = 1; i < pts.length; i++) chain.push([pts[i][0], pts[i][1]]);
        used.add(seg.id);
        mergedAny = true;
      } else if (dist(tail, sEnd) <= tolMm) {
        for (let i = pts.length - 2; i >= 0; i--) chain.push([pts[i][0], pts[i][1]]);
        used.add(seg.id);
        mergedAny = true;
      } else if (dist(head, sEnd) <= tolMm) {
        const prefix: [number, number][] = [];
        for (let i = 0; i < pts.length - 1; i++) prefix.push([pts[i][0], pts[i][1]]);
        chain.unshift(...prefix);
        used.add(seg.id);
        mergedAny = true;
      } else if (dist(head, sStart) <= tolMm) {
        const prefix: [number, number][] = [];
        for (let i = pts.length - 1; i >= 1; i--) prefix.push([pts[i][0], pts[i][1]]);
        chain.unshift(...prefix);
        used.add(seg.id);
        mergedAny = true;
      }
    }
  }

  if (used.size < 2 || chain.length < 3) {
    return {
      entities,
      joinedCount: 0,
      message: `Các nét chọn không chạm đầu mút nhau (dung sai ${tolMm.toFixed(1)} mm).`,
    };
  }

  // Remove closing duplicate if already closed
  if (chain.length > 3 && dist(chain[0], chain[chain.length - 1]) <= tolMm * 2.0) {
    chain.pop();
  }

  const joinedPoly: SketchEntity = {
    id: `join_${Math.random().toString(36).slice(2, 7)}`,
    type: "polygon",
    op: candidates[0].op,
    points: chain.map(([x, y]) => [Number(x.toFixed(3)), Number(y.toFixed(3))]),
  };

  const remaining = entities.filter((e) => !used.has(e.id));
  return {
    entities: [...remaining, joinedPoly],
    joinedCount: used.size,
    message: `Đã nối ${used.size} nét thành 1 đa giác kín (${joinedPoly.points?.length ?? 0} đỉnh).`,
  };
}
