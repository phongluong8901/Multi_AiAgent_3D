interface TelemetryPoint {
  t_s: number;
  voltage_v: number;
  current_a: number;
  power_w: number;
  peak_torque_nm: number;
  chassis_z_mm: number;
}

function MiniSparkline({
  title,
  unit,
  color,
  data,
  accessor,
  threshold,
}: {
  title: string;
  unit: string;
  color: string;
  data: TelemetryPoint[];
  accessor: (pt: TelemetryPoint) => number;
  threshold?: number;
}) {
  const w = 320;
  const h = 92;
  const padL = 38;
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
      <text x={4} y={padT + 6} fill="#64748b" fontSize="9">
        {maxY.toFixed(2)}
      </text>
      <text x={4} y={h - padB} fill="#64748b" fontSize="9">
        {minY.toFixed(2)}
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
    </svg>
  );
}

export function TelemetryCharts({
  data,
  cutoffVoltage,
}: {
  data: TelemetryPoint[];
  cutoffVoltage: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <MiniSparkline
        title="Peak Actuator Torque"
        unit="N.m"
        color="#38bdf8"
        data={data}
        accessor={(d) => d.peak_torque_nm}
      />
      <MiniSparkline
        title="Battery Bus Voltage Sag"
        unit="V"
        color="#22c55e"
        data={data}
        accessor={(d) => d.voltage_v}
        threshold={cutoffVoltage}
      />
      <MiniSparkline
        title="Total Current Draw"
        unit="A"
        color="#f59e0b"
        data={data}
        accessor={(d) => d.current_a}
      />
    </div>
  );
}
