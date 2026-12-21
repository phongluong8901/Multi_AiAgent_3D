import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Box,
  CheckCircle2,
  Layers,
  PenTool,
  Play,
  Plug,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AiConfigPublic,
  AiDesignResponse,
  AiPipelineResponse,
  AiProviderId,
  UploadedPolicyInfo,
} from "../types/robocad";
import { API_BASE } from "../utils/desktopBridge";

type AiMode = "full_pipeline" | "auto" | "new_part" | "new_assembly" | "edit_current";
type MainTabId = "cad_2d" | "solid_3d" | "assembly_3d" | "sim_4d" | "math_lab" | "advisor_6" | "slam_7";

interface ChatTurn {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  result?: AiDesignResponse;
  pipelineResult?: AiPipelineResponse;
  timestamp: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  currentContext: {
    active_part: Record<string, unknown> | null;
    active_part_dims_mm: [number, number, number] | null;
    assembly_count: number;
  };
  onApplyDesign: (result: AiDesignResponse) => Promise<void>;
  onApplyPipeline?: (result: AiPipelineResponse) => Promise<void>;
  onSwitchTab: (tab: MainTabId) => void;
  onStatus: (msg: string) => void;
}

const EXAMPLE_PROMPTS: Array<{ label: string; mode: AiMode; text: string }> = [
  {
    label: "7-Tab: MicroDuck đầy đủ",
    mode: "full_pipeline",
    text: "Làm cho tôi con microduck đầy đủ 7 Tab kèm mô phỏng và SLAM",
  },
  {
    label: "7-Tab: Orion Quadruped 4 chân",
    mode: "full_pipeline",
    text: "Làm chó robot 4 chân Orion đầy đủ 7 Tab kèm kiểm tra góc khuất LiDAR",
  },
  {
    label: "7-Tab: Rover Mecanum SLAM kho",
    mode: "full_pipeline",
    text: "Làm Rover 4 bánh Mecanum chạy SLAM trong kho hàng",
  },
  {
    label: "7-Tab: Robot 2 bánh tự cân bằng LQR",
    mode: "full_pipeline",
    text: "Làm robot 2 bánh tự cân bằng dùng bộ điều khiển LQR",
  },
  {
    label: "Chi tiết: Vỏ ESP32-S3",
    mode: "new_part",
    text: "Thiết kế vỏ hộp ESP32-S3 kích thước 85x45x26mm, thành dày 2.2mm, có 4 trụ vít M3 và khe thoát nhiệt bằng PETG",
  },
  {
    label: "Sửa: Tách nắp/đế",
    mode: "edit_current",
    text: "Tách đôi nắp trên và đế dưới cho chi tiết đang mở",
  },
];

const MODE_LABELS: Array<{ id: AiMode; label: string }> = [
  { id: "full_pipeline", label: "7 Tab" },
  { id: "auto", label: "Tự động" },
  { id: "new_part", label: "Chi tiết" },
  { id: "new_assembly", label: "Lắp ghép" },
  { id: "edit_current", label: "Sửa mở" },
];

export function AiCopilotDrawer({
  open,
  onClose,
  currentContext,
  onApplyDesign,
  onApplyPipeline,
  onSwitchTab,
  onStatus,
}: Props) {
  const [config, setConfig] = useState<AiConfigPublic | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [draftProvider, setDraftProvider] = useState<AiProviderId>("gemini");
  const [draftModel, setDraftModel] = useState("gemini-2.5-flash");
  const [draftBaseUrl, setDraftBaseUrl] = useState("");
  const [draftApiKey, setDraftApiKey] = useState("");
  const [draftMaxRepairs, setDraftMaxRepairs] = useState(2);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [testingConn, setTestingConn] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [connFeedback, setConnFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [mode, setMode] = useState<AiMode>("full_pipeline");
  const [autoApply, setAutoApply] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [policies, setPolicies] = useState<UploadedPolicyInfo[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>("");

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`${API_BASE}/api/ai/config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AiConfigPublic | null) => {
        if (cancelled || !data) return;
        setConfig(data);
        setDraftProvider(data.provider);
        setDraftModel(data.model);
        setDraftBaseUrl(data.base_url);
        setDraftMaxRepairs(data.max_repair_attempts);
        if (data.provider !== "offline" && data.provider !== "ollama" && !data.has_api_key) {
          setShowSettings(true);
        }
      })
      .catch(() => {
        // ignore if sidecar is offline
      });
    fetch(`${API_BASE}/api/sim/policies`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.policies) return;
        setPolicies(data.policies as UploadedPolicyInfo[]);
      })
      .catch(() => {
        // ignore
      });
    window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, generating]);

  if (!open) return null;

  const activePreset = config?.presets?.[draftProvider];

  const handleProviderChange = (next: AiProviderId) => {
    setDraftProvider(next);
    const preset = config?.presets?.[next];
    if (preset) {
      setDraftModel(preset.default_model);
      setDraftBaseUrl(preset.default_base_url);
    }
    setDraftApiKey("");
    setDiscoveredModels([]);
    setConnFeedback(null);
  };

  const handleSaveConfig = async (clearKey = false) => {
    setSavingCfg(true);
    setConnFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/ai/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: draftProvider,
          model: draftModel.trim(),
          base_url: draftBaseUrl.trim(),
          api_key: draftApiKey.trim() || undefined,
          clear_api_key: clearKey,
          max_repair_attempts: draftMaxRepairs,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        setConnFeedback({ ok: false, msg: txt.slice(0, 180) });
        return;
      }
      const updated = (await res.json()) as AiConfigPublic;
      setConfig(updated);
      setDraftApiKey("");
      setConnFeedback({
        ok: true,
        msg: clearKey
          ? "Đã xóa API Key khỏi cấu hình cục bộ."
          : `Đã lưu cấu hình (${updated.provider} / ${updated.model}).`,
      });
      onStatus(`AI Co-Pilot: Đã lưu cấu hình (${updated.provider} - ${updated.model})`);
    } catch {
      setConnFeedback({ ok: false, msg: "Không kết nối được Python Sidecar để lưu cấu hình." });
    } finally {
      setSavingCfg(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/ai/test-connection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: draftProvider,
          model: draftModel.trim(),
          base_url: draftBaseUrl.trim(),
          api_key: draftApiKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      setConnFeedback({ ok: Boolean(data.ok), msg: String(data.message || "") });
      if (Array.isArray(data.models) && data.models.length > 0) {
        setDiscoveredModels(data.models);
      }
    } catch {
      setConnFeedback({ ok: false, msg: "Không thể gọi kiểm tra kết nối tới Python Sidecar." });
    } finally {
      setTestingConn(false);
    }
  };

  const handleScanOllama = async () => {
    setTestingConn(true);
    setConnFeedback(null);
    try {
      const base = draftBaseUrl.trim() || "http://127.0.0.1:11434";
      const res = await fetch(`${API_BASE}/api/ai/ollama/models?base_url=${encodeURIComponent(base)}`);
      const data = await res.json();
      if (data.ok && Array.isArray(data.models)) {
        setDiscoveredModels(data.models);
        setConnFeedback({ ok: true, msg: `Tìm thấy ${data.models.length} model Ollama cục bộ.` });
        if (data.models.length > 0 && !data.models.includes(draftModel)) {
          setDraftModel(data.models[0]);
        }
      } else {
        setConnFeedback({ ok: false, msg: String(data.error || "Không kết nối được Ollama.") });
      }
    } catch {
      setConnFeedback({ ok: false, msg: "Không quét được model Ollama cục bộ." });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSend = async (overridePrompt?: string, overrideMode?: AiMode) => {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || generating) return;
    const useMode = overrideMode ?? mode;

    const userTurn: ChatTurn = {
      id: `u_${Date.now().toString(36)}`,
      role: "user",
      text,
      timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    };
    setTurns((prev) => [...prev, userTurn]);
    if (!overridePrompt) setPrompt("");
    setGenerating(true);
    onStatus(
      useMode === "full_pipeline"
        ? "AI Orchestrator đang chạy tự động xuyên suốt 7 Tab (CAD -> 3D -> Lắp ghép -> MuJoCo -> MathLab -> Gợi ý -> SLAM)..."
        : "AI Co-Pilot đang thiết kế và biên dịch kiểm tra qua OpenCascade..."
    );

    try {
      const historyPayload = turns.slice(-6).map((t) => ({
        role: t.role === "user" ? "user" : "assistant",
        content:
          t.role === "assistant" && t.pipelineResult
            ? t.pipelineResult.summary
            : t.role === "assistant" && t.result
              ? t.result.summary
              : t.text,
      }));

      if (useMode === "full_pipeline") {
        const res = await fetch(`${API_BASE}/api/ai/pipeline`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: text,
            policy_id: selectedPolicyId || null,
            history: historyPayload,
          }),
        });
        if (!res.ok) {
          let detail = `HTTP ${res.status}`;
          try {
            const errJson = await res.json();
            if (errJson?.detail) detail = String(errJson.detail);
          } catch {
            // ignore
          }
          setTurns((prev) => [
            ...prev,
            {
              id: `e_${Date.now().toString(36)}`,
              role: "error",
              text: detail,
              timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
          onStatus(`AI 7-Tab Pipeline báo lỗi: ${detail}`);
          return;
        }
        const pdata = (await res.json()) as AiPipelineResponse;
        const aiTurn: ChatTurn = {
          id: `p_${Date.now().toString(36)}`,
          role: "assistant",
          text: pdata.summary,
          pipelineResult: pdata,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        };
        setTurns((prev) => [...prev, aiTurn]);
        if (autoApply && onApplyPipeline) {
          setApplyingId(aiTurn.id);
          try {
            await onApplyPipeline(pdata);
          } finally {
            setApplyingId(null);
          }
        }
        return;
      }

      const res = await fetch(`${API_BASE}/api/ai/design`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text,
          mode: useMode,
          history: historyPayload,
          current_context: currentContext,
        }),
      });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.detail) detail = String(errJson.detail);
        } catch {
          // ignore
        }
        setTurns((prev) => [
          ...prev,
          {
            id: `e_${Date.now().toString(36)}`,
            role: "error",
            text: detail,
            timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        onStatus(`AI Co-Pilot báo lỗi: ${detail}`);
        return;
      }
      const data = (await res.json()) as AiDesignResponse;
      const aiTurn: ChatTurn = {
        id: `a_${Date.now().toString(36)}`,
        role: "assistant",
        text: data.summary,
        result: data,
        timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
      };
      setTurns((prev) => [...prev, aiTurn]);
      if (autoApply) {
        setApplyingId(aiTurn.id);
        try {
          await onApplyDesign(data);
        } finally {
          setApplyingId(null);
        }
      }
    } catch {
      const msg = "Không kết nối được Python Sidecar (127.0.0.1:18472) khi sinh thiết kế AI.";
      setTurns((prev) => [
        ...prev,
        {
          id: `e_${Date.now().toString(36)}`,
          role: "error",
          text: msg,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      onStatus(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleReapply = async (turn: ChatTurn) => {
    setApplyingId(turn.id);
    try {
      if (turn.pipelineResult && onApplyPipeline) {
        await onApplyPipeline(turn.pipelineResult);
      } else if (turn.result) {
        await onApplyDesign(turn.result);
      }
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <aside
      style={{
        position: "fixed",
        top: 46,
        right: 0,
        bottom: 24,
        width: "min(450px, 95vw)",
        background: "#0f1520",
        borderLeft: "1px solid #2b3648",
        boxShadow: "-12px 0 36px rgba(0, 0, 0, 0.55)",
        display: "flex",
        flexDirection: "column",
        zIndex: 1100,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 12px",
          background: "#131b29",
          borderBottom: "1px solid #253041",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 6,
              background: "linear-gradient(135deg, #0284c7, #6366f1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
            }}
          >
            <Bot size={15} />
          </div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#f1f5f9" }}>
              AI Design Co-Pilot
            </div>
            <div style={{ fontSize: 10.5, color: "#7dd3fc" }}>
              {config ? `${config.provider} • ${config.model}` : "Đang tải cấu hình..."}
            </div>
          </div>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <button
            className="btn"
            style={{
              padding: "4px 8px",
              fontSize: 11,
              borderColor: showSettings ? "#38bdf8" : "#334155",
              color: showSettings ? "#7dd3fc" : "#cbd5e1",
            }}
            onClick={() => setShowSettings((v) => !v)}
            title="Cấu hình nhà cung cấp AI (Gemini / OpenAI / Ollama / Offline)"
          >
            <Settings size={12} /> Cấu hình
          </button>
          <button
            className="btn"
            style={{ padding: "4px 6px" }}
            onClick={() => setTurns([])}
            title="Xóa lịch sử chat"
          >
            <Trash2 size={12} />
          </button>
          <button
            className="btn"
            style={{ padding: "4px 6px" }}
            onClick={onClose}
            title="Đóng bảng AI"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Collapsible Multi-Provider Settings Panel */}
      {showSettings && (
        <div
          style={{
            padding: "10px 12px",
            background: "#111926",
            borderBottom: "1px solid #253041",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontSize: 11.5,
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ color: "#94a3b8", fontSize: 10.5 }}>Nhà cung cấp AI (LLM)</span>
            <select
              value={draftProvider}
              onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
              style={{
                background: "#0a0f18",
                border: "1px solid #334155",
                color: "#f1f5f9",
                borderRadius: 5,
                padding: "5px 8px",
                fontSize: 11.5,
              }}
            >
              <option value="gemini">Google Gemini API</option>
              <option value="openai_compat">OpenAI-Compatible (OpenAI / OpenRouter / DeepSeek)</option>
              <option value="ollama">Ollama Local (Offline miễn phí)</option>
              <option value="offline">Offline Parametric (Nội bộ, không cần Key)</option>
            </select>
          </label>

          {draftProvider !== "offline" && (
            <>
              <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
                <label style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ color: "#94a3b8", fontSize: 10.5 }}>Tên Model</span>
                  <input
                    value={draftModel}
                    onChange={(e) => setDraftModel(e.target.value)}
                    placeholder="VD: gemini-2.5-flash"
                    style={{
                      background: "#0a0f18",
                      border: "1px solid #334155",
                      color: "#f1f5f9",
                      borderRadius: 5,
                      padding: "5px 8px",
                      fontSize: 11.5,
                    }}
                  />
                </label>
                {draftProvider === "ollama" && (
                  <button
                    className="btn"
                    style={{ padding: "5px 8px", fontSize: 10.5 }}
                    onClick={handleScanOllama}
                    disabled={testingConn}
                  >
                    <RefreshCw size={11} /> Quét model
                  </button>
                )}
              </div>

              {(activePreset?.suggested_models?.length || discoveredModels.length > 0) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {(discoveredModels.length > 0
                    ? discoveredModels.slice(0, 6)
                    : activePreset?.suggested_models ?? []
                  ).map((m) => (
                    <button
                      key={m}
                      onClick={() => setDraftModel(m)}
                      style={{
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontSize: 10,
                        border: draftModel === m ? "1px solid #38bdf8" : "1px solid #2b3648",
                        background: draftModel === m ? "rgba(56,189,248,0.16)" : "#0d131d",
                        color: draftModel === m ? "#7dd3fc" : "#94a3b8",
                        cursor: "pointer",
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              {(draftProvider === "openai_compat" || draftProvider === "ollama") && (
                <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ color: "#94a3b8", fontSize: 10.5 }}>Base URL</span>
                  <input
                    value={draftBaseUrl}
                    onChange={(e) => setDraftBaseUrl(e.target.value)}
                    placeholder={
                      draftProvider === "ollama"
                        ? "http://127.0.0.1:11434"
                        : "https://api.openai.com/v1"
                    }
                    style={{
                      background: "#0a0f18",
                      border: "1px solid #334155",
                      color: "#f1f5f9",
                      borderRadius: 5,
                      padding: "5px 8px",
                      fontSize: 11.5,
                    }}
                  />
                </label>
              )}

              {(draftProvider === "gemini" || draftProvider === "openai_compat") && (
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5 }}>
                    <span style={{ color: "#94a3b8" }}>API Key (lưu cục bộ tại workspace/.ai_config.json)</span>
                    {config?.provider === draftProvider && config?.has_api_key && (
                      <span style={{ color: "#86efac" }}>Đã lưu: {config.api_key_preview}</span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      type="password"
                      value={draftApiKey}
                      onChange={(e) => setDraftApiKey(e.target.value)}
                      placeholder={
                        config?.provider === draftProvider && config?.has_api_key
                          ? "Để trống để giữ nguyên Key đã lưu..."
                          : "Dán API Key mới..."
                      }
                      style={{
                        flex: 1,
                        background: "#0a0f18",
                        border: "1px solid #334155",
                        color: "#f1f5f9",
                        borderRadius: 5,
                        padding: "5px 8px",
                        fontSize: 11.5,
                      }}
                    />
                    {config?.provider === draftProvider && config?.has_api_key && (
                      <button
                        className="btn"
                        style={{ padding: "4px 8px", fontSize: 10.5, color: "#fca5a5" }}
                        onClick={() => handleSaveConfig(true)}
                        disabled={savingCfg}
                      >
                        Xóa Key
                      </button>
                    )}
                  </div>
                </div>
              )}

              <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 10.5, color: "#94a3b8" }}>
                <span>Số vòng tự sửa lỗi OpenCascade tối đa</span>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={draftMaxRepairs}
                  onChange={(e) => setDraftMaxRepairs(Math.max(0, Math.min(4, Number(e.target.value) || 0)))}
                  style={{
                    width: 52,
                    background: "#0a0f18",
                    border: "1px solid #334155",
                    color: "#f1f5f9",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 11,
                    textAlign: "center",
                  }}
                />
              </label>
            </>
          )}

          {draftProvider === "offline" && (
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              Chế độ nội bộ không cần mạng và không cần API Key. Hiểu mô tả tiếng Việt/Anh để dựng vỏ hộp, vỏ cong Loft, giá đỡ NEMA17, mặt bích, cụm rover Mecanum/SLAM và chỉnh sửa lệnh 3D trực tiếp.
            </div>
          )}

          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", marginTop: 2 }}>
            <button
              className="btn"
              style={{ padding: "4px 10px", fontSize: 11 }}
              onClick={handleTestConnection}
              disabled={testingConn}
            >
              <Plug size={11} /> {testingConn ? "Đang thử..." : "Kiểm tra kết nối"}
            </button>
            <button
              className="btn btn-primary"
              style={{ padding: "4px 12px", fontSize: 11 }}
              onClick={() => handleSaveConfig(false)}
              disabled={savingCfg}
            >
              {savingCfg ? "Đang lưu..." : "Lưu cấu hình"}
            </button>
          </div>

          {connFeedback && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 6,
                padding: "6px 8px",
                borderRadius: 5,
                fontSize: 11,
                background: connFeedback.ok ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.12)",
                border: `1px solid ${connFeedback.ok ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)"}`,
                color: connFeedback.ok ? "#bbf7d0" : "#fecaca",
              }}
            >
              {connFeedback.ok ? <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 1 }} /> : <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />}
              <span>{connFeedback.msg}</span>
            </div>
          )}
        </div>
      )}

      {/* Mode Selector + Auto Apply */}
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #1e293b",
          display: "flex",
          flexDirection: "column",
          gap: 6,
          background: "#0d131d",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4 }}>
          {MODE_LABELS.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              style={{
                padding: "4px 2px",
                borderRadius: 5,
                fontSize: 10,
                fontWeight: mode === m.id ? 600 : 500,
                cursor: "pointer",
                border: mode === m.id ? "1px solid #38bdf8" : "1px solid #263143",
                background: mode === m.id ? "rgba(56,189,248,0.18)" : "#131b29",
                color: mode === m.id ? "#e0f2fe" : "#94a3b8",
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === "full_pipeline" && policies.length > 0 && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10.5, color: "#94a3b8" }}>
            <span style={{ whiteSpace: "nowrap" }}>Policy Colab:</span>
            <select
              value={selectedPolicyId}
              onChange={(e) => setSelectedPolicyId(e.target.value)}
              style={{
                flex: 1,
                background: "#0a0f18",
                border: "1px solid #334155",
                color: "#e2e8f0",
                borderRadius: 4,
                padding: "2px 6px",
                fontSize: 10.5,
              }}
            >
              <option value="">Mặc định (STAND / CPG an toàn)</option>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.format.toUpperCase()})
                </option>
              ))}
            </select>
          </label>
        )}
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 11,
            color: "#94a3b8",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={autoApply}
            onChange={(e) => setAutoApply(e.target.checked)}
          />
          Tự áp dụng ngay kết quả vào các Tab
        </label>
      </div>

      {/* Chat Timeline */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {turns.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "rgba(14,116,144,0.12)",
                border: "1px solid rgba(56,189,248,0.28)",
                fontSize: 11.5,
                color: "#cbd5e1",
                lineHeight: 1.5,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, color: "#7dd3fc", marginBottom: 4 }}>
                <Sparkles size={13} /> Tạo sản phẩm CAD tham số thật bằng AI
              </div>
              Mô tả chi tiết 3D, vỏ hộp, hoặc cả cụm robot có board/motor/pin/dây điện. AI sẽ sinh cây lệnh SolidWorks, tự biên dịch kiểm tra qua <b>OpenCascade</b> và tự sửa lỗi nếu có.
            </div>
            <div style={{ fontSize: 10.5, color: "#64748b", fontWeight: 600 }}>Gợi ý nhanh:</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex.label}
                  onClick={() => {
                    setMode(ex.mode);
                    handleSend(ex.text, ex.mode);
                  }}
                  style={{
                    textAlign: "left",
                    padding: "7px 10px",
                    borderRadius: 6,
                    background: "#131b29",
                    border: "1px solid #263143",
                    color: "#cbd5e1",
                    cursor: "pointer",
                    fontSize: 11,
                    lineHeight: 1.4,
                  }}
                >
                  <div style={{ color: "#7dd3fc", fontWeight: 600, fontSize: 10.5, marginBottom: 2 }}>
                    {ex.label}
                  </div>
                  {ex.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn) => {
          if (turn.role === "user") {
            return (
              <div
                key={turn.id}
                style={{
                  alignSelf: "flex-end",
                  maxWidth: "88%",
                  background: "rgba(37, 99, 235, 0.25)",
                  border: "1px solid rgba(59, 130, 246, 0.45)",
                  borderRadius: "10px 10px 2px 10px",
                  padding: "7px 10px",
                  color: "#f1f5f9",
                  fontSize: 11.5,
                  lineHeight: 1.45,
                }}
              >
                <div>{turn.text}</div>
                <div style={{ fontSize: 9.5, color: "#93c5fd", textAlign: "right", marginTop: 3 }}>
                  {turn.timestamp}
                </div>
              </div>
            );
          }

          if (turn.role === "error") {
            return (
              <div
                key={turn.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "rgba(239, 68, 68, 0.14)",
                  border: "1px solid rgba(239, 68, 68, 0.4)",
                  color: "#fecaca",
                  fontSize: 11.5,
                  display: "flex",
                  gap: 6,
                  alignItems: "flex-start",
                }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div>{turn.text}</div>
                  <div style={{ fontSize: 9.5, color: "#fca5a5", marginTop: 3 }}>{turn.timestamp}</div>
                </div>
              </div>
            );
          }

          if (turn.pipelineResult) {
            const pr = turn.pipelineResult;
            const isApplying = applyingId === turn.id;
            return (
              <div
                key={turn.id}
                style={{
                  background: "#131b29",
                  border: "1px solid #0284c7",
                  borderRadius: "10px 10px 10px 2px",
                  padding: "9px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
                  fontSize: 11.5,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "2px 6px",
                      borderRadius: 4,
                      fontSize: 10,
                      fontWeight: 600,
                      background: "rgba(34,197,94,0.16)",
                      color: "#86efac",
                      border: "1px solid rgba(34,197,94,0.4)",
                    }}
                  >
                    <CheckCircle2 size={11} /> Pipeline 7 Tab hoàn tất
                  </span>
                  <span style={{ fontSize: 9.5, color: "#64748b" }}>
                    {pr.robot_archetype} • {turn.timestamp}
                  </span>
                </div>

                <div style={{ color: "#f1f5f9", lineHeight: 1.45 }}>{pr.summary}</div>

                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {pr.stages.map((st) => (
                    <div
                      key={st.tab_index}
                      onClick={() => onSwitchTab(st.tab_id)}
                      style={{
                        cursor: "pointer",
                        padding: "5px 7px",
                        borderRadius: 5,
                        background: "#0b111a",
                        border: "1px solid #1e293b",
                        fontSize: 10.5,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ color: "#e2e8f0", fontWeight: 600 }}>
                          Tab {st.tab_index}: {st.title}
                        </span>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 700,
                            color: st.status === "PASS" ? "#86efac" : "#fde047",
                          }}
                        >
                          {st.status}
                        </span>
                      </div>
                      <div style={{ color: "#94a3b8", lineHeight: 1.35 }}>{st.detail}</div>
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "3px 8px", fontSize: 10.5 }}
                    onClick={() => handleReapply(turn)}
                    disabled={isApplying}
                  >
                    <Play size={10} /> {isApplying ? "Đang nạp..." : "Áp dụng lại 7 Tab"}
                  </button>
                  {pr.stages.map((st) => (
                    <button
                      key={`jmp_${st.tab_index}`}
                      className="btn"
                      style={{ padding: "2px 6px", fontSize: 10 }}
                      onClick={() => onSwitchTab(st.tab_id)}
                    >
                      Tab {st.tab_index}
                    </button>
                  ))}
                </div>
              </div>
            );
          }

          const res = turn.result!;
          const rep = res.compile_report;
          const isApplying = applyingId === turn.id;
          return (
            <div
              key={turn.id}
              style={{
                background: "#131b29",
                border: "1px solid #2b3648",
                borderRadius: "10px 10px 10px 2px",
                padding: "9px 10px",
                display: "flex",
                flexDirection: "column",
                gap: 7,
                fontSize: 11.5,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "2px 6px",
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 600,
                    background: rep.all_ok ? "rgba(34,197,94,0.16)" : "rgba(234,179,8,0.16)",
                    color: rep.all_ok ? "#86efac" : "#fde047",
                    border: `1px solid ${rep.all_ok ? "rgba(34,197,94,0.4)" : "rgba(234,179,8,0.4)"}`,
                  }}
                >
                  {rep.all_ok ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                  {rep.all_ok ? "OpenCascade OK" : "Có cảnh báo lệnh"}
                  {rep.repairs_performed > 0 ? ` • Tự sửa ${rep.repairs_performed}x` : ""}
                </span>
                <span style={{ fontSize: 9.5, color: "#64748b" }}>
                  {res.provider_used} • {turn.timestamp}
                </span>
              </div>

              <div style={{ color: "#f1f5f9", lineHeight: 1.45 }}>{res.summary}</div>

              {res.design_notes.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 16, color: "#94a3b8", fontSize: 11, lineHeight: 1.45 }}>
                  {res.design_notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}

              {/* Compiled parts metrics */}
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {rep.parts.map((pr) => (
                  <div
                    key={pr.part_id}
                    style={{
                      padding: "5px 7px",
                      borderRadius: 5,
                      background: "#0b111a",
                      border: "1px solid #1e293b",
                      fontSize: 10.5,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", color: "#e2e8f0", fontWeight: 600 }}>
                      <span>{pr.name}</span>
                      <span style={{ color: pr.ok ? "#7dd3fc" : "#fca5a5" }}>
                        {pr.ok_features} OK{pr.failed_features > 0 ? ` / ${pr.failed_features} Lỗi` : ""}
                      </span>
                    </div>
                    <div style={{ color: "#94a3b8", marginTop: 2 }}>
                      {pr.dims_mm[0].toFixed(1)} x {pr.dims_mm[1].toFixed(1)} x {pr.dims_mm[2].toFixed(1)} mm • {pr.mass_g.toFixed(1)} g
                      {pr.dfm_warnings.length > 0 ? ` • ${pr.dfm_warnings.length} lưu ý DFM` : ""}
                    </div>
                    {pr.errors.length > 0 && (
                      <div style={{ color: "#fca5a5", marginTop: 2 }}>
                        {pr.errors[0]}
                      </div>
                    )}
                  </div>
                ))}
                {(rep.assembly_count > 0 || rep.wire_count > 0) && (
                  <div style={{ fontSize: 10.5, color: "#7dd3fc" }}>
                    Cụm lắp ghép: {rep.assembly_count} linh kiện • {rep.wire_count} đường dây điện
                  </div>
                )}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 2 }}>
                <button
                  className="btn btn-primary"
                  style={{ padding: "3px 8px", fontSize: 10.5 }}
                  onClick={() => handleReapply(turn)}
                  disabled={isApplying}
                >
                  <Play size={10} /> {isApplying ? "Đang dựng..." : "Áp dụng lại"}
                </button>
                <button
                  className="btn"
                  style={{ padding: "3px 7px", fontSize: 10.5 }}
                  onClick={() => onSwitchTab("cad_2d")}
                >
                  <PenTool size={10} /> Tab 1
                </button>
                <button
                  className="btn"
                  style={{ padding: "3px 7px", fontSize: 10.5 }}
                  onClick={() => onSwitchTab("solid_3d")}
                >
                  <Box size={10} /> Tab 2
                </button>
                <button
                  className="btn"
                  style={{ padding: "3px 7px", fontSize: 10.5 }}
                  onClick={() => onSwitchTab("assembly_3d")}
                >
                  <Layers size={10} /> Tab 3
                </button>
              </div>
            </div>
          );
        })}

        {generating && (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              background: "#131b29",
              border: "1px solid #2b3648",
              color: "#7dd3fc",
              fontSize: 11.5,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <RefreshCw size={13} className="spin" />
            <span>Đang sinh thiết kế tham số và kiểm tra qua OpenCascade...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div
        style={{
          padding: "8px 12px 10px",
          background: "#131b29",
          borderTop: "1px solid #253041",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <textarea
          ref={inputRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          rows={3}
          placeholder="Mô tả sản phẩm cần tạo hoặc chỉnh sửa (Enter để gửi, Shift+Enter xuống dòng)..."
          style={{
            width: "100%",
            resize: "none",
            background: "#0a0f18",
            border: "1px solid #334155",
            borderRadius: 6,
            padding: "7px 9px",
            color: "#f1f5f9",
            fontSize: 12,
            lineHeight: 1.4,
            outline: "none",
          }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 10, color: "#64748b" }}>
            {config?.provider === "offline"
              ? "Đang dùng bộ sinh Offline nội bộ"
              : config?.has_api_key || config?.provider === "ollama"
                ? `Sẵn sàng (${config.provider})`
                : "Chưa có API Key — bấm Cấu hình"}
          </span>
          <button
            className="btn btn-primary"
            style={{ padding: "5px 14px", fontSize: 11.5 }}
            onClick={() => handleSend()}
            disabled={generating || !prompt.trim()}
          >
            <Send size={12} /> {generating ? "Đang chạy..." : mode === "full_pipeline" ? "Chạy 7 Tab" : "Tạo bằng AI"}
          </button>
        </div>
      </div>
    </aside>
  );
}
