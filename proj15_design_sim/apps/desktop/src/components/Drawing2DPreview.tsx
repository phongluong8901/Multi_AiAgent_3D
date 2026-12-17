import { Download } from "lucide-react";
import type { Drawing2DProfile, HoleSpec } from "../types/robocad";

interface Props {
  drawing: Drawing2DProfile | null;
  holeSpec: HoleSpec | null | undefined;
  materialId: string;
  processName: string;
  onExportDxf: () => void;
}

export function Drawing2DPreview({
  drawing,
  holeSpec,
  materialId,
  processName,
  onExportDxf,
}: Props) {
  if (!drawing) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
        }}
      >
        Chưa có biên dạng cắt 2D.
      </div>
    );
  }

  const { min_x, max_x, min_y, max_y, width, height } = drawing.bbox_mm;
  const pad = Math.max(width, height) * 0.25 + 10;
  const vbX = min_x - pad;
  const vbY = -max_y - pad;
  const vbW = width + pad * 2;
  const vbH = height + pad * 2;
  const strokeW = Math.max(0.25, Math.max(width, height) * 0.005);
  const fontSize = Math.max(2.6, Math.max(width, height) * 0.036);

  const loopToPoints = (loop: [number, number][]) =>
    loop.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(" ");

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#0a0e14",
        display: "flex",
        flexDirection: "column",
        padding: "12px 16px 16px",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 12px",
          background: "#11161f",
          border: "1px solid #222a36",
          borderRadius: 8,
        }}
      >
        <div style={{ display: "flex", gap: 18, fontSize: 12, color: "#94a3b8", flexWrap: "wrap" }}>
          <span style={{ color: "#eef2f6", fontWeight: 600 }}>Bản vẽ cắt 2D (Mặt phẳng XY)</span>
          <span>
            Kích thước bao: <b style={{ color: "#eef2f6" }}>{width.toFixed(1)} x {height.toFixed(1)} mm</b>
          </span>
          <span>
            Số lỗ: <b style={{ color: "#eef2f6" }}>{drawing.holes.length}</b>
            {holeSpec ? ` (${holeSpec.thread_size}, D=${holeSpec.final_hole_d_mm.toFixed(2)} mm)` : ""}
          </span>
          <span>
            Bù khe cắt (Kerf): <b style={{ color: "#eef2f6" }}>{drawing.kerf_mm.toFixed(2)} mm</b>
          </span>
        </div>
        <button className="btn btn-primary" onClick={onExportDxf}>
          <Download size={13} /> Xuất file DXF (R2010)
        </button>
      </div>

      <div
        style={{
          flex: 1,
          border: "1px solid #222a36",
          borderRadius: 8,
          background: "#070b11",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <svg viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`} style={{ width: "100%", height: "100%" }}>
          <defs>
            <pattern id="grid10" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#121a26" strokeWidth={strokeW * 0.6} />
            </pattern>
          </defs>
          <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#grid10)" />

          <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#1d2738" strokeWidth={strokeW * 0.7} />
          <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#1d2738" strokeWidth={strokeW * 0.7} />

          {drawing.outer_loops.map((loop, i) => (
            <polygon
              key={`outer_${i}`}
              points={loopToPoints(loop)}
              fill="rgba(56, 189, 248, 0.07)"
              stroke="#eef2f6"
              strokeWidth={strokeW * 1.4}
            />
          ))}

          {drawing.inner_loops.map((loop, i) => (
            <polygon
              key={`inner_${i}`}
              points={loopToPoints(loop)}
              fill="#070b11"
              stroke="#f43f5e"
              strokeWidth={strokeW * 1.2}
            />
          ))}

          {drawing.holes.map((h, i) => {
            const cy = -h.y;
            const mark = h.radius + Math.max(1.5, strokeW * 4);
            return (
              <g key={`hole_${i}`}>
                <circle
                  cx={h.x}
                  cy={cy}
                  r={h.radius}
                  fill="#070b11"
                  stroke="#fb7185"
                  strokeWidth={strokeW * 1.2}
                />
                <line x1={h.x - mark} y1={cy} x2={h.x + mark} y2={cy} stroke="#22c55e" strokeWidth={strokeW * 0.7} />
                <line x1={h.x} y1={cy - mark} x2={h.x} y2={cy + mark} stroke="#22c55e" strokeWidth={strokeW * 0.7} />
              </g>
            );
          })}

          <line
            x1={min_x}
            y1={-max_y - pad * 0.35}
            x2={max_x}
            y2={-max_y - pad * 0.35}
            stroke="#38bdf8"
            strokeWidth={strokeW}
          />
          <text
            x={(min_x + max_x) / 2}
            y={-max_y - pad * 0.44}
            fill="#38bdf8"
            fontSize={fontSize}
            textAnchor="middle"
            fontFamily="monospace"
          >
            {width.toFixed(2)} mm
          </text>

          <line
            x1={max_x + pad * 0.35}
            y1={-max_y}
            x2={max_x + pad * 0.35}
            y2={-min_y}
            stroke="#38bdf8"
            strokeWidth={strokeW}
          />
          <text
            x={max_x + pad * 0.45}
            y={-(min_y + max_y) / 2}
            fill="#38bdf8"
            fontSize={fontSize}
            textAnchor="start"
            dominantBaseline="middle"
            fontFamily="monospace"
          >
            {height.toFixed(2)} mm
          </text>
        </svg>

        <div
          style={{
            position: "absolute",
            right: 12,
            bottom: 12,
            background: "rgba(17, 22, 31, 0.94)",
            border: "1px solid #222a36",
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 11,
            color: "#94a3b8",
          }}
        >
          <div style={{ fontWeight: 600, color: "#eef2f6", marginBottom: 2 }}>
            KHUNG TÊN BẢN VẼ CẮT 2D
          </div>
          <div>Công nghệ: {processName} | Vật liệu: {materialId}</div>
          <div>Lớp DXF: OUTER_CUT (Trắng) | INNER_CUT (Đỏ) | CENTERLINES (Xanh)</div>
        </div>
      </div>
    </div>
  );
}
