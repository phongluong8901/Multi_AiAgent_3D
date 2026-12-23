import { useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Play, Plus, Trash2 } from "lucide-react";

type BlockKind =
  | "source"
  | "sum"
  | "pid"
  | "gain"
  | "saturation"
  | "plant1st"
  | "plant2nd"
  | "integrator"
  | "scope";

interface SimBlock {
  id: string;
  kind: BlockKind;
  label: string;
  x: number;
  y: number;
  params: Record<string, number | string>;
}

interface SimWire {
  id: string;
  from: string;
  to: string;
  sign?: 1 | -1;
}

interface BlockPreset {
  id: string;
  name: string;
  blocks: SimBlock[];
  wires: SimWire[];
}

const BLOCK_COLORS: Record<BlockKind, string> = {
  source: "#0ea5e9",
  sum: "#f59e0b",
  pid: "#8b5cf6",
  gain: "#14b8a6",
  saturation: "#ec4899",
  plant1st: "#22c55e",
  plant2nd: "#10b981",
  integrator: "#6366f1",
  scope: "#38bdf8",
};

const BLOCK_W = 112;
const BLOCK_H = 54;

const SIMULINK_PRESETS: BlockPreset[] = [
  {
    id: "dc_motor_speed",
    name: "Vòng tốc độ DC Motor (PID)",
    blocks: [
      { id: "src", kind: "source", label: "Step Ref", x: 30, y: 120, params: { wave: "step", amp: 10, freq: 0.5 } },
      { id: "sum", kind: "sum", label: "Sum (+/-)", x: 180, y: 120, params: {} },
      { id: "pid", kind: "pid", label: "PID Ctrl", x: 305, y: 120, params: { Kp: 3.2, Ki: 4.5, Kd: 0.08 } },
      { id: "sat", kind: "saturation", label: "Sat +/-12V", x: 455, y: 120, params: { min: -12, max: 12 } },
      { id: "plant", kind: "plant1st", label: "DC Motor", x: 605, y: 120, params: { K: 1.4, T: 0.25 } },
      { id: "scope", kind: "scope", label: "Scope", x: 760, y: 120, params: {} },
    ],
    wires: [
      { id: "w1", from: "src", to: "sum", sign: 1 },
      { id: "w2", from: "sum", to: "pid", sign: 1 },
      { id: "w3", from: "pid", to: "sat", sign: 1 },
      { id: "w4", from: "sat", to: "plant", sign: 1 },
      { id: "w5", from: "plant", to: "scope", sign: 1 },
      { id: "w6", from: "plant", to: "sum", sign: -1 },
    ],
  },
  {
    id: "servo_pos_pd",
    name: "Vòng vị trí Servo PD + Tải 2nd",
    blocks: [
      { id: "src", kind: "source", label: "Step 1.5 rad", x: 30, y: 120, params: { wave: "step", amp: 1.5, freq: 0.4 } },
      { id: "sum", kind: "sum", label: "Error", x: 180, y: 120, params: {} },
      { id: "pid", kind: "pid", label: "PD+I", x: 305, y: 120, params: { Kp: 18.0, Ki: 1.2, Kd: 3.6 } },
      { id: "sat", kind: "saturation", label: "Torque Lim", x: 455, y: 120, params: { min: -8, max: 8 } },
      { id: "plant", kind: "plant2nd", label: "Joint 2nd", x: 605, y: 120, params: { J: 0.12, b: 0.35, k: 0.2 } },
      { id: "scope", kind: "scope", label: "Scope", x: 760, y: 120, params: {} },
    ],
    wires: [
      { id: "w1", from: "src", to: "sum", sign: 1 },
      { id: "w2", from: "sum", to: "pid", sign: 1 },
      { id: "w3", from: "pid", to: "sat", sign: 1 },
      { id: "w4", from: "sat", to: "plant", sign: 1 },
      { id: "w5", from: "plant", to: "scope", sign: 1 },
      { id: "w6", from: "plant", to: "sum", sign: -1 },
    ],
  },
  {
    id: "cascade_pos_vel",
    name: "Điều khiển tầng (Cascade)",
    blocks: [
      { id: "src", kind: "source", label: "Sine Ref", x: 24, y: 120, params: { wave: "sine", amp: 2.0, freq: 0.5 } },
      { id: "sum1", kind: "sum", label: "Pos Err", x: 155, y: 120, params: {} },
      { id: "kp1", kind: "gain", label: "Pos Kp", x: 265, y: 120, params: { K: 4.5 } },
      { id: "sum2", kind: "sum", label: "Vel Err", x: 395, y: 120, params: {} },
      { id: "pid", kind: "pid", label: "Vel PI", x: 505, y: 120, params: { Kp: 5.0, Ki: 8.0, Kd: 0.1 } },
      { id: "plant", kind: "plant1st", label: "Vel Plant", x: 640, y: 120, params: { K: 1.0, T: 0.18 } },
      { id: "intg", kind: "integrator", label: "1/s Pos", x: 770, y: 120, params: { K: 1.0 } },
      { id: "scope", kind: "scope", label: "Scope", x: 770, y: 215, params: {} },
    ],
    wires: [
      { id: "w1", from: "src", to: "sum1", sign: 1 },
      { id: "w2", from: "sum1", to: "kp1", sign: 1 },
      { id: "w3", from: "kp1", to: "sum2", sign: 1 },
      { id: "w4", from: "sum2", to: "pid", sign: 1 },
      { id: "w5", from: "pid", to: "plant", sign: 1 },
      { id: "w6", from: "plant", to: "sum2", sign: -1 },
      { id: "w7", from: "plant", to: "intg", sign: 1 },
      { id: "w8", from: "intg", to: "sum1", sign: -1 },
      { id: "w9", from: "intg", to: "scope", sign: 1 },
    ],
  },
];

function topoSortBlocks(blocks: SimBlock[], wires: SimWire[]): SimBlock[] {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const b of blocks) {
    inDeg.set(b.id, 0);
    adj.set(b.id, []);
  }
  // Ignore feedback edges entering `sum` with sign -1 to break algebraic loop ordering
  for (const w of wires) {
    const tgt = byId.get(w.to);
    if (!tgt || !byId.has(w.from)) continue;
    if (tgt.kind === "sum" && w.sign === -1) continue;
    adj.get(w.from)?.push(w.to);
    inDeg.set(w.to, (inDeg.get(w.to) ?? 0) + 1);
  }
  const q: string[] = [];
  for (const [id, d] of inDeg.entries()) {
    if (d === 0) q.push(id);
  }
  const ordered: SimBlock[] = [];
  while (q.length > 0) {
    const cid = q.shift()!;
    const blk = byId.get(cid);
    if (blk) ordered.push(blk);
    for (const nxt of adj.get(cid) ?? []) {
      const nd = (inDeg.get(nxt) ?? 1) - 1;
      inDeg.set(nxt, nd);
      if (nd === 0) q.push(nxt);
    }
  }
  for (const b of blocks) {
    if (!ordered.some((o) => o.id === b.id)) ordered.push(b);
  }
  return ordered;
}

function simulateDiagram(blocks: SimBlock[], wires: SimWire[], durationS = 2.5, dt = 0.002) {
  const order = topoSortBlocks(blocks, wires);
  const incoming = new Map<string, SimWire[]>();
  for (const w of wires) {
    const arr = incoming.get(w.to) ?? [];
    arr.push(w);
    incoming.set(w.to, arr);
  }

  const outVal = new Map<string, number>();
  const states = new Map<string, { i: number; prevE: number; x1: number; x2: number }>();
  for (const b of blocks) {
    outVal.set(b.id, 0);
    states.set(b.id, { i: 0, prevE: 0, x1: 0, x2: 0 });
  }

  const srcBlk = blocks.find((b) => b.kind === "source");
  const scopeBlk = blocks.find((b) => b.kind === "scope");
  const pidBlk = blocks.find((b) => b.kind === "pid");
  const plantBlk = blocks.find((b) => b.kind === "plant1st" || b.kind === "plant2nd" || b.kind === "integrator");

  const tArr: number[] = [];
  const refArr: number[] = [];
  const yArr: number[] = [];
  const uArr: number[] = [];
  const eArr: number[] = [];

  const nSteps = Math.max(100, Math.round(durationS / dt));
  const recordEvery = Math.max(1, Math.floor(nSteps / 220));

  for (let k = 0; k <= nSteps; k++) {
    const t = k * dt;
    for (const b of order) {
      const ins = incoming.get(b.id) ?? [];
      const st = states.get(b.id)!;
      if (b.kind === "source") {
        const wave = String(b.params.wave ?? "step");
        const amp = Number(b.params.amp ?? 1);
        const freq = Number(b.params.freq ?? 0.5);
        let val = amp;
        if (wave === "sine") val = amp * Math.sin(2 * Math.PI * freq * t);
        else if (wave === "ramp") val = amp * Math.min(1, t / Math.max(0.2, durationS * 0.6));
        else val = t >= 0.05 ? amp : 0;
        outVal.set(b.id, val);
      } else if (b.kind === "sum") {
        let s = 0;
        for (const w of ins) s += (w.sign ?? 1) * (outVal.get(w.from) ?? 0);
        outVal.set(b.id, s);
      } else if (b.kind === "gain") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        outVal.set(b.id, u * Number(b.params.K ?? 1));
      } else if (b.kind === "saturation") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        const mn = Number(b.params.min ?? -10);
        const mx = Number(b.params.max ?? 10);
        outVal.set(b.id, Math.max(mn, Math.min(mx, u)));
      } else if (b.kind === "pid") {
        const e = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        const kp = Number(b.params.Kp ?? 1);
        const ki = Number(b.params.Ki ?? 0);
        const kd = Number(b.params.Kd ?? 0);
        st.i = Math.max(-50, Math.min(50, st.i + e * dt));
        const de = k === 0 ? 0 : (e - st.prevE) / dt;
        st.prevE = e;
        outVal.set(b.id, kp * e + ki * st.i + kd * de);
      } else if (b.kind === "integrator") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        const gain = Number(b.params.K ?? 1);
        st.x1 += gain * u * dt;
        outVal.set(b.id, st.x1);
      } else if (b.kind === "plant1st") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        const K = Number(b.params.K ?? 1);
        const T = Math.max(0.01, Number(b.params.T ?? 0.2));
        // RK4 step for dy/dt = (K*u - y)/T
        const f = (y: number) => (K * u - y) / T;
        const k1 = f(st.x1);
        const k2 = f(st.x1 + 0.5 * dt * k1);
        const k3 = f(st.x1 + 0.5 * dt * k2);
        const k4 = f(st.x1 + dt * k3);
        st.x1 += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        outVal.set(b.id, st.x1);
      } else if (b.kind === "plant2nd") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        const J = Math.max(0.01, Number(b.params.J ?? 0.1));
        const bv = Number(b.params.b ?? 0.3);
        const ks = Number(b.params.k ?? 0.0);
        const f = (x: number, v: number): [number, number] => [v, (u - bv * v - ks * x) / J];
        const [k1x, k1v] = f(st.x1, st.x2);
        const [k2x, k2v] = f(st.x1 + 0.5 * dt * k1x, st.x2 + 0.5 * dt * k1v);
        const [k3x, k3v] = f(st.x1 + 0.5 * dt * k2x, st.x2 + 0.5 * dt * k2v);
        const [k4x, k4v] = f(st.x1 + dt * k3x, st.x2 + dt * k3v);
        st.x1 += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        st.x2 += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        outVal.set(b.id, st.x1);
      } else if (b.kind === "scope") {
        const u = ins.length ? outVal.get(ins[0].from) ?? 0 : 0;
        outVal.set(b.id, u);
      }
    }

    if (k % recordEvery === 0) {
      const r = srcBlk ? outVal.get(srcBlk.id) ?? 0 : 0;
      const y = scopeBlk
        ? outVal.get(scopeBlk.id) ?? 0
        : plantBlk
        ? outVal.get(plantBlk.id) ?? 0
        : 0;
      const u = pidBlk ? outVal.get(pidBlk.id) ?? 0 : 0;
      tArr.push(Number(t.toFixed(3)));
      refArr.push(Number(r.toFixed(4)));
      yArr.push(Number(y.toFixed(4)));
      uArr.push(Number(u.toFixed(4)));
      eArr.push(Number((r - y).toFixed(4)));
    }
  }

  const finalRef = refArr[refArr.length - 1] ?? 1;
  const finalY = yArr[yArr.length - 1] ?? 0;
  const peakY = Math.max(...yArr, 0);
  const overshootPct =
    Math.abs(finalRef) > 1e-4 ? Math.max(0, ((peakY - finalRef) / Math.abs(finalRef)) * 100) : 0;
  const sse = Math.abs(finalRef - finalY);
  let settlingTime: number | null = null;
  const band = Math.max(0.02, Math.abs(finalRef) * 0.02);
  for (let i = yArr.length - 1; i >= 0; i--) {
    if (Math.abs(yArr[i] - finalRef) > band) {
      settlingTime = i < tArr.length - 1 ? tArr[i + 1] : tArr[i];
      break;
    }
  }
  return { t: tArr, ref: refArr, y: yArr, u: uArr, e: eArr, overshootPct, settlingTime, sse };
}

function generateSimulinkCode(blocks: SimBlock[], lang: "cpp" | "py" | "m"): string {
  const pid = blocks.find((b) => b.kind === "pid");
  const sat = blocks.find((b) => b.kind === "saturation");
  const kp = Number(pid?.params.Kp ?? 2.0);
  const ki = Number(pid?.params.Ki ?? 0.5);
  const kd = Number(pid?.params.Kd ?? 0.05);
  const uMin = Number(sat?.params.min ?? -12.0);
  const uMax = Number(sat?.params.max ?? 12.0);
  if (lang === "cpp") {
    return `// Auto-generated by RoboCAD Studio v7.0 Simulink Block Editor
#pragma once
#include <algorithm>

struct SimulinkController {
    float kp = ${kp}f, ki = ${ki}f, kd = ${kd}f;
    float u_min = ${uMin}f, u_max = ${uMax}f;
    float integral = 0.0f, prev_err = 0.0f;

    float step(float ref, float meas, float dt) {
        float err = ref - meas;
        integral = std::clamp(integral + err * dt, -50.0f, 50.0f);
        float deriv = (dt > 1e-6f) ? (err - prev_err) / dt : 0.0f;
        prev_err = err;
        float u = kp * err + ki * integral + kd * deriv;
        return std::clamp(u, u_min, u_max);
    }
};`;
  }
  if (lang === "py") {
    return `# Auto-generated by RoboCAD Studio v7.0 Simulink Block Editor
class SimulinkController:
    def __init__(self, kp=${kp}, ki=${ki}, kd=${kd}, u_min=${uMin}, u_max=${uMax}):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.u_min, self.u_max = u_min, u_max
        self.integral = 0.0
        self.prev_err = 0.0

    def step(self, ref: float, meas: float, dt: float) -> float:
        err = ref - meas
        self.integral = max(-50.0, min(50.0, self.integral + err * dt))
        deriv = (err - self.prev_err) / dt if dt > 1e-6 else 0.0
        self.prev_err = err
        u = self.kp * err + self.ki * self.integral + self.kd * deriv
        return max(self.u_min, min(self.u_max, u))`;
  }
  return `% Auto-generated by RoboCAD Studio v7.0 Simulink Block Editor
function [u, state] = simulink_controller(ref, meas, dt, state)
    kp = ${kp}; ki = ${ki}; kd = ${kd};
    err = ref - meas;
    state.integral = min(50, max(-50, state.integral + err * dt));
    deriv = (err - state.prev_err) / max(1e-6, dt);
    state.prev_err = err;
    u = min(${uMax}, max(${uMin}, kp * err + ki * state.integral + kd * deriv));
end`;
}

export function SimulinkBlockEditor({ onStatus }: { onStatus: (msg: string) => void }) {
  const [blocks, setBlocks] = useState<SimBlock[]>(() => structuredClone(SIMULINK_PRESETS[0].blocks));
  const [wires, setWires] = useState<SimWire[]>(() => structuredClone(SIMULINK_PRESETS[0].wires));
  const [selectedId, setSelectedId] = useState<string | null>("pid");
  const [wireStartId, setWireStartId] = useState<string | null>(null);
  const [wireSign, setWireSign] = useState<1 | -1>(1);
  const [durationS, setDurationS] = useState<number>(2.5);
  const [codeLang, setCodeLang] = useState<"cpp" | "py" | "m">("cpp");
  const [copied, setCopied] = useState<boolean>(false);
  const dragRef = useRef<{ id: string; ox: number; oy: number; sx: number; sy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sim = useMemo(() => simulateDiagram(blocks, wires, durationS), [blocks, wires, durationS]);
  const code = useMemo(() => generateSimulinkCode(blocks, codeLang), [blocks, codeLang]);
  const selectedBlk = blocks.find((b) => b.id === selectedId) ?? null;

  const loadPreset = (id: string) => {
    const p = SIMULINK_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setBlocks(structuredClone(p.blocks));
    setWires(structuredClone(p.wires));
    setSelectedId(p.blocks[2]?.id ?? p.blocks[0]?.id ?? null);
    setWireStartId(null);
    onStatus(`[INFO] Đã nạp mẫu Simulink '${p.name}'`);
  };

  const addBlock = (kind: BlockKind) => {
    const id = `${kind}_${Date.now().toString(36).slice(-4)}`;
    const defaults: Record<BlockKind, { label: string; params: Record<string, number | string> }> = {
      source: { label: "Step Ref", params: { wave: "step", amp: 1, freq: 0.5 } },
      sum: { label: "Sum (+/-)", params: {} },
      pid: { label: "PID Ctrl", params: { Kp: 2.0, Ki: 1.0, Kd: 0.1 } },
      gain: { label: "Gain K", params: { K: 1.5 } },
      saturation: { label: "Saturation", params: { min: -10, max: 10 } },
      plant1st: { label: "Plant 1st", params: { K: 1.0, T: 0.25 } },
      plant2nd: { label: "Plant 2nd", params: { J: 0.12, b: 0.35, k: 0.2 } },
      integrator: { label: "1/s", params: { K: 1.0 } },
      scope: { label: "Scope", params: {} },
    };
    const d = defaults[kind];
    setBlocks((prev) => [...prev, { id, kind, label: d.label, x: 260, y: 215, params: d.params }]);
    setSelectedId(id);
  };

  const handleSvgMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = 910 / Math.max(1, rect.width);
    const scaleY = 290 / Math.max(1, rect.height);
    const dx = (e.clientX - dragRef.current.sx) * scaleX;
    const dy = (e.clientY - dragRef.current.sy) * scaleY;
    const targetId = dragRef.current.id;
    const nx = Math.max(10, Math.min(910 - BLOCK_W - 10, dragRef.current.ox + dx));
    const ny = Math.max(10, Math.min(290 - BLOCK_H - 10, dragRef.current.oy + dy));
    setBlocks((prev) => prev.map((b) => (b.id === targetId ? { ...b, x: Math.round(nx), y: Math.round(ny) } : b)));
  };

  const patchParam = (k: string, val: number | string) => {
    if (!selectedBlk) return;
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedBlk.id ? { ...b, params: { ...b.params, [k]: val } } : b))
    );
  };

  // Scope SVG scaling
  const scopeW = 540;
  const scopeH = 168;
  const padL = 42;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const allVals = [...sim.ref, ...sim.y];
  let yMin = Math.min(...allVals, 0);
  let yMax = Math.max(...allVals, 1);
  if (Math.abs(yMax - yMin) < 1e-4) yMax = yMin + 1;
  const padY = (yMax - yMin) * 0.1;
  yMin -= padY;
  yMax += padY;
  const tMax = sim.t[sim.t.length - 1] ?? 1;
  const toX = (tv: number) => padL + (tv / Math.max(1e-4, tMax)) * (scopeW - padL - padR);
  const toY = (yv: number) => scopeH - padB - ((yv - yMin) / Math.max(1e-4, yMax - yMin)) * (scopeH - padT - padB);
  const mkPath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"}${toX(sim.t[i]).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden", background: "#090c12" }}>
      {/* Top Palette Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", padding: "6px 10px", background: "#11161f", borderBottom: "1px solid #222a36" }}>
        <select className="select" style={{ width: 205, fontSize: 11 }} onChange={(e) => loadPreset(e.target.value)} defaultValue="dc_motor_speed">
          {SIMULINK_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        {(["source", "sum", "pid", "gain", "saturation", "plant1st", "plant2nd", "integrator", "scope"] as BlockKind[]).map((k) => (
          <button key={k} className="btn" style={{ fontSize: 10, padding: "3px 7px" }} onClick={() => addBlock(k)}>
            <Plus size={10} color={BLOCK_COLORS[k]} /> {k}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <label style={{ fontSize: 10, color: "#94a3b8", display: "inline-flex", alignItems: "center", gap: 4 }}>
          T (s)
          <input type="number" step={0.5} min={0.5} max={10} className="input" style={{ width: 52, fontSize: 10, padding: "2px 4px" }} value={durationS} onChange={(e) => setDurationS(Math.max(0.5, Number(e.target.value)))} />
        </label>
        <button className="btn btn-primary" style={{ fontSize: 10.5, padding: "3px 9px" }} onClick={() => onStatus(`[SUCCESS] Đã mô phỏng Simulink (${blocks.length} khối, ${wires.length} dây) | Overshoot ${sim.overshootPct.toFixed(1)}%`)}>
          <Play size={11} /> Mô phỏng
        </button>
      </div>

      {/* Block Diagram SVG Canvas */}
      <div style={{ flex: "0 0 296px", background: "#070b12", borderBottom: "1px solid #1e293b", position: "relative" }}>
        <svg
          ref={svgRef}
          viewBox="0 0 910 290"
          style={{ width: "100%", height: "100%", display: "block" }}
          onMouseMove={handleSvgMove}
          onMouseUp={() => (dragRef.current = null)}
          onMouseLeave={() => (dragRef.current = null)}
        >
          <defs>
            <pattern id="simGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#131c2b" strokeWidth="1" />
            </pattern>
            <marker id="simArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <polygon points="0 0, 7 3.5, 0 7" fill="#38bdf8" />
            </marker>
          </defs>
          <rect width="910" height="290" fill="url(#simGrid)" />

          {/* Signal Wires */}
          {wires.map((w) => {
            const a = blocks.find((b) => b.id === w.from);
            const b = blocks.find((b2) => b2.id === w.to);
            if (!a || !b) return null;
            const x1 = a.x + BLOCK_W;
            const y1 = a.y + BLOCK_H / 2;
            const x2 = b.x;
            const y2 = b.y + BLOCK_H / 2;
            const d =
              w.sign === -1
                ? `M${x1},${y1} L${x1 + 14},${y1} L${x1 + 14},${Math.max(y1, y2) + 64} L${x2 - 18},${Math.max(y1, y2) + 64} L${x2 - 18},${y2} L${x2},${y2}`
                : `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
            return (
              <g key={w.id} style={{ cursor: "pointer" }} onClick={() => setWires((prev) => prev.filter((x) => x.id !== w.id))}>
                <path d={d} fill="none" stroke={w.sign === -1 ? "#f59e0b" : "#38bdf8"} strokeWidth={2} markerEnd="url(#simArrow)" />
                {w.sign === -1 && (
                  <text x={x2 - 14} y={y2 - 6} fill="#fbbf24" fontSize="11" fontWeight="700">-</text>
                )}
              </g>
            );
          })}

          {/* Blocks */}
          {blocks.map((b) => {
            const isSel = b.id === selectedId;
            const col = BLOCK_COLORS[b.kind];
            return (
              <g
                key={b.id}
                transform={`translate(${b.x},${b.y})`}
                style={{ cursor: "grab" }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedId(b.id);
                  dragRef.current = { id: b.id, ox: b.x, oy: b.y, sx: e.clientX, sy: e.clientY };
                }}
              >
                <rect width={BLOCK_W} height={BLOCK_H} rx={6} fill="#111827" stroke={isSel ? "#38bdf8" : col} strokeWidth={isSel ? 2.4 : 1.5} />
                <rect width={BLOCK_W} height={16} rx={5} fill={col} fillOpacity={0.25} />
                <text x={BLOCK_W / 2} y={12} textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="700">{b.kind.toUpperCase()}</text>
                <text x={BLOCK_W / 2} y={32} textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="600">{b.label}</text>
                <text x={BLOCK_W / 2} y={46} textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="monospace">
                  {Object.entries(b.params).slice(0, 2).map(([k, v]) => `${k}=${v}`).join(" ")}
                </text>
                {/* Output port */}
                <circle
                  cx={BLOCK_W}
                  cy={BLOCK_H / 2}
                  r={5}
                  fill={wireStartId === b.id ? "#22c55e" : "#38bdf8"}
                  style={{ cursor: "crosshair" }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setWireStartId(b.id);
                    onStatus(`[INFO] Chọn cổng vào (input) của khối đích để nối từ '${b.label}'`);
                  }}
                />
                {/* Input port */}
                <circle
                  cx={0}
                  cy={BLOCK_H / 2}
                  r={5}
                  fill="#94a3b8"
                  style={{ cursor: "crosshair" }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (wireStartId && wireStartId !== b.id) {
                      setWires((prev) => [...prev, { id: `w_${Date.now()}`, from: wireStartId, to: b.id, sign: wireSign }]);
                      setWireStartId(null);
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>
        <div style={{ position: "absolute", left: 10, bottom: 6, fontSize: 9.5, color: "#64748b", display: "flex", gap: 10, alignItems: "center" }}>
          <span>Kéo khối để sắp xếp | Chấm phải -&gt; Chấm trái để nối dây | Click dây để xóa</span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#cbd5e1" }}>
            <input type="checkbox" checked={wireSign === -1} onChange={(e) => setWireSign(e.target.checked ? -1 : 1)} /> Dây hồi tiếp âm (-)
          </label>
        </div>
      </div>

      {/* Bottom 3-Column Area: Block Inspector | Live Scope | Generated Code */}
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "230px 1fr 310px", gap: 8, padding: 8, overflow: "auto" }}>
        {/* Inspector */}
        <div style={{ background: "#0d121a", border: "1px solid #1e293b", borderRadius: 6, padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#e2e8f0" }}>
              {selectedBlk ? `Khối: ${selectedBlk.label}` : "Chọn 1 khối"}
            </span>
            {selectedBlk && (
              <button className="tool-btn" onClick={() => {
                setBlocks((prev) => prev.filter((b) => b.id !== selectedBlk.id));
                setWires((prev) => prev.filter((w) => w.from !== selectedBlk.id && w.to !== selectedBlk.id));
                setSelectedId(null);
              }}>
                <Trash2 size={11} />
              </button>
            )}
          </div>
          {selectedBlk && Object.entries(selectedBlk.params).map(([k, v]) => (
            <label key={k} className="field-label">
              <span>{k}</span>
              {k === "wave" ? (
                <select className="select" value={String(v)} onChange={(e) => patchParam(k, e.target.value)}>
                  <option value="step">Step (Bậc thang)</option>
                  <option value="sine">Sine (Hình sin)</option>
                  <option value="ramp">Ramp (Dốc tuyến tính)</option>
                </select>
              ) : (
                <input type="number" step={0.1} className="input" value={Number(v)} onChange={(e) => patchParam(k, Number(e.target.value))} />
              )}
            </label>
          ))}
          <div style={{ marginTop: "auto", fontSize: 10, color: "#94a3b8", lineHeight: 1.5, borderTop: "1px solid #1e293b", paddingTop: 6 }}>
            <div>Overshoot: <b style={{ color: sim.overshootPct > 20 ? "#fbbf24" : "#4ade80" }}>{sim.overshootPct.toFixed(1)}%</b></div>
            <div>Settling (2%): <b>{sim.settlingTime !== null ? `${sim.settlingTime.toFixed(3)} s` : "N/A"}</b></div>
            <div>Steady-State Err: <b>{sim.sse.toFixed(4)}</b></div>
          </div>
        </div>

        {/* Live Scope */}
        <div style={{ background: "#0d121a", border: "1px solid #1e293b", borderRadius: 6, padding: 8, display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#e2e8f0", marginBottom: 4 }}>Scope Thời gian thực (RK4 dt=0.002s)</div>
          <svg viewBox={`0 0 ${scopeW} ${scopeH}`} style={{ width: "100%", flex: 1, background: "#070b12", borderRadius: 4 }}>
            <line x1={padL} y1={padT} x2={padL} y2={scopeH - padB} stroke="#334155" />
            <line x1={padL} y1={scopeH - padB} x2={scopeW - padR} y2={scopeH - padB} stroke="#334155" />
            <path d={mkPath(sim.ref)} fill="none" stroke="#94a3b8" strokeDasharray="4 3" strokeWidth={1.6} />
            <path d={mkPath(sim.y)} fill="none" stroke="#38bdf8" strokeWidth={2.2} />
            <text x={scopeW - 14} y={14} textAnchor="end" fill="#94a3b8" fontSize="9">--- Ref | — Output y</text>
            <text x={padL - 4} y={padT + 4} textAnchor="end" fill="#64748b" fontSize="8.5">{yMax.toFixed(1)}</text>
            <text x={padL - 4} y={scopeH - padB} textAnchor="end" fill="#64748b" fontSize="8.5">{yMin.toFixed(1)}</text>
            <text x={scopeW - padR} y={scopeH - 6} textAnchor="end" fill="#64748b" fontSize="8.5">{tMax.toFixed(1)}s</text>
          </svg>
        </div>

        {/* Generated Firmware Code */}
        <div style={{ background: "#0d121a", border: "1px solid #1e293b", borderRadius: 6, padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {(["cpp", "py", "m"] as const).map((l) => (
              <button key={l} className={`btn ${codeLang === l ? "btn-primary" : ""}`} style={{ fontSize: 9.5, padding: "2px 6px" }} onClick={() => setCodeLang(l)}>
                {l === "cpp" ? "C++17" : l === "py" ? "Python" : "MATLAB"}
              </button>
            ))}
            <span style={{ flex: 1 }} />
            <button className="tool-btn" onClick={() => { void navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
              {copied ? <Check size={11} /> : <Copy size={11} />}
            </button>
            <button className="tool-btn" onClick={() => {
              const ext = codeLang === "cpp" ? "hpp" : codeLang;
              const blob = new Blob([code], { type: "text/plain" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `simulink_controller.${ext}`;
              a.click();
            }}>
              <Download size={11} />
            </button>
          </div>
          <pre style={{ flex: 1, margin: 0, padding: 6, borderRadius: 4, background: "#06090f", color: "#bae6fd", fontSize: 9.5, overflow: "auto", fontFamily: "monospace" }}>
            {code}
          </pre>
        </div>
      </div>
    </div>
  );
}
