import { memo } from "react";
import type { SimJointTrackingFrame, SimSensorTelemetryPoint } from "../types/robocad";

export interface TelemetryPoint {
  t_s: number;
  voltage_v: number;
  current_a: number;
  power_w: number;
  peak_torque_nm: number;
  chassis_z_mm: number;
}

function MiniSparkline<T extends { t_s: number }>({
  title,
  unit,
  color,
  data,
  accessor,
  threshold,
  currentTimeS,
}: {
  title: string;
  unit: string;
  color: string;
  data: T[];
  accessor: (pt: T) => number;
  threshold?: number;
  currentTimeS?: number;
}) {
  const w = 320;
  const h = 92;
  const padL = 42;
  const padR = 10;
  const padT = 18;
  const padB = 16;

  if (data.length < 2) {
    return null;
  }

  const xs = data.map((d) => d.t_s);
  const ys = data.map(accessor);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (threshold !== undefined) {
    minY = Math.min(minY, threshold - 0.2);
    maxY = Math.max(maxY, threshold + 0.2);
  }
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  const pts = data
    .map((d) => {
      const x = padL + ((d.t_s - minX) / spanX) * (w - padL - padR);
      const y = h - padB - ((accessor(d) - minY) / spanY) * (h - padT - padB);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const threshY =
    threshold !== undefined
      ? h - padB - ((threshold - minY) / spanY) * (h - padT - padB)
      : null;

  const cursorX =
    currentTimeS !== undefined
      ? padL + Math.max(0, Math.min(1, (currentTimeS - minX) / spanX)) * (w - padL - padR)
      : null;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: "100%",
        background: "#0b1324",
        border: "1px solid #1e293b",
        borderRadius: 6,
      }}
    >
      <text x={padL} y={12} fill="#cbd5e1" fontSize="10" fontWeight="600">
        {title} ({unit})
      </text>
      <text x={4} y={padT + 6} fill="#64748b" fontSize="8.5">
        {maxY.toFixed(2)}
      </text>
      <text x={4} y={h - padB} fill="#64748b" fontSize="8.5">
        {minY.toFixed(2)}
      </text>
      <text x={padL} y={h - 4} fill="#475569" fontSize="8">
        {minX.toFixed(1)}s
      </text>
      <text x={w - padR - 18} y={h - 4} fill="#475569" fontSize="8">
        {maxX.toFixed(1)}s
      </text>
      <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#1e293b" />
      <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#1e293b" />
      {threshY !== null && (
        <line
          x1={padL}
          y1={threshY}
          x2={w - padR}
          y2={threshY}
          stroke="#ef4444"
          strokeDasharray="4 3"
          strokeWidth={1}
        />
      )}
      <polyline fill="none" stroke={color} strokeWidth={1.8} points={pts} />
      {cursorX !== null && (
        <line
          x1={cursorX}
          y1={padT}
          x2={cursorX}
          y2={h - padB}
          stroke="#38bdf8"
          strokeWidth={1.1}
          opacity={0.75}
        />
      )}
    </svg>
  );
}

export const TelemetryCharts = memo(function TelemetryCharts({
  data,
  cutoffVoltage,
  sensorData,
  currentTimeS,
}: {
  data: TelemetryPoint[];
  cutoffVoltage: number;
  sensorData?: SimSensorTelemetryPoint[];
  currentTimeS?: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <MiniSparkline
        title="Mô-men xoắn đỉnh khớp"
        unit="N.m"
        color="#38bdf8"
        data={data}
        accessor={(d) => d.peak_torque_nm}
        currentTimeS={currentTimeS}
      />
      <MiniSparkline
        title="Điện áp Bus Pin & Sụt áp"
        unit="V"
        color="#22c55e"
        data={data}
        accessor={(d) => d.voltage_v}
        threshold={cutoffVoltage}
        currentTimeS={currentTimeS}
      />
      <MiniSparkline
        title="Tổng dòng tiêu thụ"
        unit="A"
        color="#f59e0b"
        data={data}
        accessor={(d) => d.current_a}
        currentTimeS={currentTimeS}
      />
      {sensorData && sensorData.length >= 2 && (
        <>
          <MiniSparkline
            title="Lực tiếp xúc / Va đập"
            unit="N"
            color="#f43f5e"
            data={sensorData}
            accessor={(d) => d.contact_force_n}
            currentTimeS={currentTimeS}
          />
          <MiniSparkline
            title="Cảm biến IMU (Gyro Z)"
            unit="rad/s"
            color="#a78bfa"
            data={sensorData}
            accessor={(d) => d.imu_gz}
            currentTimeS={currentTimeS}
          />
        </>
      )}
      <MiniSparkline
        title="Độ cao khung gầm Z"
        unit="mm"
        color="#2dd4bf"
        data={data}
        accessor={(d) => d.chassis_z_mm}
        currentTimeS={currentTimeS}
      />
    </div>
  );
});

export const OdometryComparePlot = memo(function OdometryComparePlot({
  sensorData,
}: {
  sensorData: SimSensorTelemetryPoint[];
}) {
  const w = 320;
  const h = 190;
  const pad = 22;

  if (sensorData.length < 2) {
    return (
      <div style={{ fontSize: 11, color: "#64748b", textAlign: "center", padding: 12 }}>
        Chưa có dữ liệu quỹ đạo cảm biến.
      </div>
    );
  }

  const allX = sensorData.flatMap((s) => [s.true_x_m, s.est_x_m]);
  const allY = sensorData.flatMap((s) => [s.true_y_m, s.est_y_m]);
  const minX = Math.min(...allX) - 0.05;
  const maxX = Math.max(...allX) + 0.05;
  const minY = Math.min(...allY) - 0.05;
  const maxY = Math.max(...allY) + 0.05;
  const span = Math.max(0.1, maxX - minX, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const toPx = (xm: number, ym: number): [number, number] => {
    const scale = Math.min(w - pad * 2, h - pad * 2) / span;
    return [w * 0.5 + (xm - cx) * scale, h * 0.5 - (ym - cy) * scale];
  };

  const truePts = sensorData.map((s) => toPx(s.true_x_m, s.true_y_m).map((v) => v.toFixed(1)).join(",")).join(" ");
  const estPts = sensorData.map((s) => toPx(s.est_x_m, s.est_y_m).map((v) => v.toFixed(1)).join(",")).join(" ");
  const startPx = toPx(sensorData[0].true_x_m, sensorData[0].true_y_m);
  const endTruePx = toPx(sensorData[sensorData.length - 1].true_x_m, sensorData[sensorData.length - 1].true_y_m);
  const endEstPx = toPx(sensorData[sensorData.length - 1].est_x_m, sensorData[sensorData.length - 1].est_y_m);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: "100%",
        background: "#0b1324",
        border: "1px solid #1e293b",
        borderRadius: 6,
      }}
    >
      <text x={10} y={14} fill="#cbd5e1" fontSize="10" fontWeight="600">
        So sánh quỹ đạo XY (Thực vs Odometry)
      </text>
      <polyline fill="none" stroke="#38bdf8" strokeWidth={2} points={truePts} />
      <polyline fill="none" stroke="#f59e0b" strokeWidth={1.6} strokeDasharray="4 3" points={estPts} />
      <circle cx={startPx[0]} cy={startPx[1]} r={3.5} fill="#22c55e" />
      <circle cx={endTruePx[0]} cy={endTruePx[1]} r={3.5} fill="#38bdf8" />
      <circle cx={endEstPx[0]} cy={endEstPx[1]} r={3.5} fill="#f59e0b" />
      <text x={10} y={h - 6} fill="#38bdf8" fontSize="9">
        Xanh: Thực ({span.toFixed(2)}m)
      </text>
      <text x={150} y={h - 6} fill="#f59e0b" fontSize="9">
        Cam: Encoder + Trượt
      </text>
    </svg>
  );
});

export const JointTrackingPlot = memo(function JointTrackingPlot({
  tracking,
  jointName,
  currentTimeS,
}: {
  tracking: SimJointTrackingFrame[];
  jointName: string;
  currentTimeS?: number;
}) {
  const w = 320;
  const h = 112;
  const padL = 42;
  const padR = 10;
  const padT = 19;
  const padB = 18;

  if (tracking.length < 2 || !jointName) return null;

  const series = tracking
    .map((f) => {
      const pair = f.joints[jointName];
      return pair ? { t: f.t_s, act: (pair.actual * 180) / Math.PI, tgt: (pair.target * 180) / Math.PI } : null;
    })
    .filter((x): x is { t: number; act: number; tgt: number } => x !== null);

  if (series.length < 2) return null;

  const minT = series[0].t;
  const maxT = series[series.length - 1].t;
  const spanT = Math.max(1e-6, maxT - minT);
  const allVals = series.flatMap((s) => [s.act, s.tgt]);
  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (Math.abs(maxY - minY) < 1e-3) {
    minY -= 5;
    maxY += 5;
  }
  const spanY = Math.max(1e-5, maxY - minY);

  const toX = (t: number) => padL + ((t - minT) / spanT) * (w - padL - padR);
  const toY = (v: number) => h - padB - ((v - minY) / spanY) * (h - padT - padB);

  const tgtPts = series.map((s) => `${toX(s.t).toFixed(1)},${toY(s.tgt).toFixed(1)}`).join(" ");
  const actPts = series.map((s) => `${toX(s.t).toFixed(1)},${toY(s.act).toFixed(1)}`).join(" ");
  const rmsErr = Math.sqrt(series.reduce((acc, s) => acc + (s.act - s.tgt) ** 2, 0) / series.length);
  const cursorX = currentTimeS !== undefined ? toX(Math.max(minT, Math.min(maxT, currentTimeS))) : null;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: "100%",
        background: "#0b1324",
        border: "1px solid #1e293b",
        borderRadius: 6,
      }}
    >
      <text x={padL} y={12} fill="#cbd5e1" fontSize="9.5" fontWeight="600">
        {jointName} (độ) — RMS err: {rmsErr.toFixed(1)}°
      </text>
      <text x={4} y={padT + 6} fill="#64748b" fontSize="8">
        {maxY.toFixed(0)}°
      </text>
      <text x={4} y={h - padB} fill="#64748b" fontSize="8">
        {minY.toFixed(0)}°
      </text>
      <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#1e293b" />
      <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#1e293b" />
      <polyline fill="none" stroke="#f59e0b" strokeWidth={1.4} strokeDasharray="4 2" points={tgtPts} />
      <polyline fill="none" stroke="#38bdf8" strokeWidth={1.8} points={actPts} />
      {cursorX !== null && (
        <line x1={cursorX} y1={padT} x2={cursorX} y2={h - padB} stroke="#94a3b8" strokeWidth={1} strokeDasharray="2 2" />
      )}
      <text x={padL} y={h - 4} fill="#38bdf8" fontSize="8">
        Xanh: Thực (q_actual)
      </text>
      <text x={padL + 115} y={h - 4} fill="#f59e0b" fontSize="8">
        Cam: Đích (q_target)
      </text>
    </svg>
  );
});
