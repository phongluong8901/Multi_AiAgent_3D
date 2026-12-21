"""Multi-Provider AI Design Co-Pilot for RoboCAD Studio.

Supports:
  - Google Gemini API (`gemini`)
  - OpenAI-Compatible APIs (`openai_compat`: OpenAI, OpenRouter, DeepSeek, LM Studio, etc.)
  - Local Ollama (`ollama`)
  - Built-in Offline Parametric Engineering Synthesizer (`offline`)

Compiles every generated/edited design through OpenCascade (`evaluate_feature_tree`
+ `export_mesh_and_physics` + `run_dfm_validation`) and runs a closed-loop repair
cycle when an LLM produces a failing B-Rep feature.
"""

from __future__ import annotations

import json
import math
import os
import re
from pathlib import Path
from typing import Any

import httpx

from engines.cad_kernel.feature_engine import evaluate_feature_tree
from engines.cad_kernel.hardware_shapes import load_hardware_registry
from engines.cad_kernel.parametric_cad import apply_print_orientation, export_mesh_and_physics
from engines.cad_kernel.standards import run_dfm_validation

PROVIDER_PRESETS: dict[str, dict[str, Any]] = {
    "gemini": {
        "label": "Google Gemini API",
        "default_base_url": "",
        "default_model": "gemini-2.5-flash",
        "suggested_models": ["gemini-2.5-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-2.5-pro"],
        "requires_key": True,
        "requires_base_url": False,
        "env_key": "GEMINI_API_KEY",
    },
    "openai_compat": {
        "label": "OpenAI-Compatible (OpenAI / OpenRouter / DeepSeek / LM Studio)",
        "default_base_url": "https://api.openai.com/v1",
        "default_model": "gpt-4o-mini",
        "suggested_models": [
            "gpt-4o-mini",
            "gpt-4o",
            "deepseek-chat",
            "anthropic/claude-3.5-sonnet",
        ],
        "requires_key": True,
        "requires_base_url": True,
        "env_key": "OPENAI_API_KEY",
    },
    "ollama": {
        "label": "Ollama Local (Chạy Offline miễn phí)",
        "default_base_url": "http://127.0.0.1:11434",
        "default_model": "qwen2.5-coder:7b",
        "suggested_models": ["qwen2.5-coder:7b", "llama3.1:8b", "deepseek-r1:8b"],
        "requires_key": False,
        "requires_base_url": True,
        "env_key": "",
    },
    "offline": {
        "label": "Offline Parametric (Bộ sinh nội bộ, không cần Key)",
        "default_base_url": "",
        "default_model": "robocad-parametric-v1",
        "suggested_models": ["robocad-parametric-v1"],
        "requires_key": False,
        "requires_base_url": False,
        "env_key": "",
    },
}

VALID_PROVIDERS = set(PROVIDER_PRESETS.keys())
VALID_ENTITY_TYPES = {
    "rect",
    "circle",
    "ellipse",
    "regular_polygon",
    "slot",
    "polygon",
    "spline",
    "iso_hole",
}
VALID_FEATURE_TYPES = {
    "extrude_boss",
    "extrude_cut",
    "revolve_boss",
    "loft_boss",
    "sweep_boss",
    "dome",
    "hole_wizard",
    "fillet",
    "chamfer",
    "shell",
    "mirror",
    "pattern_3d",
    "mounting_boss",
    "split_body",
}
VALID_TARGET_TABS = {"cad_2d", "solid_3d", "assembly_3d"}
VALID_APPLY_MODES = {"replace_project", "update_active_part", "add_part"}
VALID_PROCESSES = {"3d_print_fdm", "laser_cut", "cnc_2d", "cnc_3axis"}
PART_COLOR_PALETTE = [
    "#38bdf8",
    "#8b5cf6",
    "#10b981",
    "#f59e0b",
    "#ec4899",
    "#06b6d4",
]


def _default_config() -> dict[str, Any]:
    env_gemini = os.environ.get("GEMINI_API_KEY", "").strip()
    return {
        "provider": "gemini",
        "model": PROVIDER_PRESETS["gemini"]["default_model"],
        "base_url": "",
        "api_key": env_gemini,
        "max_repair_attempts": 2,
    }


def _mask_key(key: str) -> str:
    k = (key or "").strip()
    if not k:
        return ""
    if len(k) < 10:
        return "****"
    return f"{k[:4]}...{k[-4:]}"


def _resolve_effective_api_key(cfg: dict[str, Any]) -> str:
    key = str(cfg.get("api_key") or "").strip()
    if key:
        return key
    provider = str(cfg.get("provider") or "gemini")
    env_name = PROVIDER_PRESETS.get(provider, {}).get("env_key", "")
    if env_name:
        return os.environ.get(env_name, "").strip()
    return ""


KEYRING_SERVICE = "RoboCAD_Studio_v4"


def _keyring_get(provider: str) -> str:
    try:
        import keyring

        val = keyring.get_password(KEYRING_SERVICE, f"api_key_{provider}")
        return str(val or "").strip()
    except Exception:
        return ""


def _keyring_set(provider: str, secret: str) -> bool:
    try:
        import keyring

        keyring.set_password(KEYRING_SERVICE, f"api_key_{provider}", secret)
        return True
    except Exception:
        return False


def _keyring_delete(provider: str) -> None:
    try:
        import keyring

        keyring.delete_password(KEYRING_SERVICE, f"api_key_{provider}")
    except Exception:
        pass


def load_ai_config(config_path: Path) -> dict[str, Any]:
    cfg = _default_config()
    if config_path.is_file():
        try:
            raw = json.loads(config_path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                provider = str(raw.get("provider", cfg["provider"])).strip().lower()
                if provider in VALID_PROVIDERS:
                    cfg["provider"] = provider
                if isinstance(raw.get("model"), str) and raw["model"].strip():
                    cfg["model"] = raw["model"].strip()
                if isinstance(raw.get("base_url"), str):
                    cfg["base_url"] = raw["base_url"].strip()
                if isinstance(raw.get("api_key"), str):
                    cfg["api_key"] = raw["api_key"].strip()
                if raw.get("key_in_keyring") and not cfg["api_key"]:
                    cfg["api_key"] = _keyring_get(cfg["provider"])
                if isinstance(raw.get("max_repair_attempts"), (int, float)):
                    cfg["max_repair_attempts"] = max(0, min(4, int(raw["max_repair_attempts"])))
        except Exception as exc:
            print(f"[WARN] Failed reading AI config {config_path}: {exc}")
    # Ensure preset default model when missing
    if not cfg.get("model"):
        cfg["model"] = PROVIDER_PRESETS[cfg["provider"]]["default_model"]
    return cfg


def save_ai_config(config_path: Path, updates: dict[str, Any]) -> dict[str, Any]:
    cfg = load_ai_config(config_path)
    if "provider" in updates and updates["provider"] is not None:
        prov = str(updates["provider"]).strip().lower()
        if prov not in VALID_PROVIDERS:
            raise ValueError(f"Nhà cung cấp AI không hợp lệ: {prov}")
        cfg["provider"] = prov
    if "model" in updates and updates["model"] is not None:
        m = str(updates["model"]).strip()
        cfg["model"] = m or PROVIDER_PRESETS[cfg["provider"]]["default_model"]
    if "base_url" in updates and updates["base_url"] is not None:
        cfg["base_url"] = str(updates["base_url"]).strip()
    if updates.get("clear_api_key"):
        cfg["api_key"] = ""
        _keyring_delete(cfg["provider"])
    elif "api_key" in updates and updates["api_key"] is not None:
        incoming_key = str(updates["api_key"]).strip()
        if incoming_key:
            cfg["api_key"] = incoming_key
    if "max_repair_attempts" in updates and updates["max_repair_attempts"] is not None:
        cfg["max_repair_attempts"] = max(0, min(4, int(updates["max_repair_attempts"])))

    # Persist secret in OS Credential Manager (Windows Credential Locker) instead of plaintext JSON
    persisted = dict(cfg)
    if cfg.get("api_key"):
        if _keyring_set(cfg["provider"], cfg["api_key"]):
            persisted["api_key"] = ""
            persisted["key_in_keyring"] = True
        else:
            persisted["key_in_keyring"] = False
    else:
        persisted["key_in_keyring"] = False

    config_path.parent.mkdir(parents=True, exist_ok=True)
    config_path.write_text(json.dumps(persisted, indent=2, ensure_ascii=False), encoding="utf-8")
    return cfg


def public_ai_config(cfg: dict[str, Any]) -> dict[str, Any]:
    eff_key = _resolve_effective_api_key(cfg)
    provider = str(cfg.get("provider") or "gemini")
    base_url = str(cfg.get("base_url") or "")
    if not base_url and PROVIDER_PRESETS.get(provider, {}).get("requires_base_url"):
        base_url = PROVIDER_PRESETS[provider]["default_base_url"]
    return {
        "provider": provider,
        "model": str(cfg.get("model") or PROVIDER_PRESETS[provider]["default_model"]),
        "base_url": base_url,
        "has_api_key": bool(eff_key),
        "api_key_preview": _mask_key(eff_key),
        "max_repair_attempts": int(cfg.get("max_repair_attempts", 2)),
        "presets": PROVIDER_PRESETS,
    }


def list_ollama_models(base_url: str = "http://127.0.0.1:11434") -> dict[str, Any]:
    url = (base_url or "http://127.0.0.1:11434").rstrip("/") + "/api/tags"
    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.get(url)
            res.raise_for_status()
            data = res.json()
            models = [
                str(m.get("name", ""))
                for m in (data.get("models") or [])
                if isinstance(m, dict) and m.get("name")
            ]
            return {"ok": True, "models": models, "base_url": url}
    except Exception as exc:
        return {
            "ok": False,
            "models": [],
            "error": f"Không kết nối được Ollama tại {base_url}: {exc}",
        }


def test_ai_connection(cfg: dict[str, Any]) -> dict[str, Any]:
    provider = str(cfg.get("provider") or "gemini").strip().lower()
    model = str(cfg.get("model") or PROVIDER_PRESETS.get(provider, {}).get("default_model", "")).strip()
    base_url = str(cfg.get("base_url") or PROVIDER_PRESETS.get(provider, {}).get("default_base_url", "")).strip()
    api_key = _resolve_effective_api_key(cfg)

    if provider == "offline":
        return {
            "ok": True,
            "provider": "offline",
            "model": "robocad-parametric-v1",
            "message": "Bộ sinh sản phẩm tham số Offline sẵn sàng (không cần API Key).",
        }

    if provider == "ollama":
        info = list_ollama_models(base_url or "http://127.0.0.1:11434")
        if info["ok"]:
            models = info["models"]
            msg = (
                f"Đã kết nối Ollama ({len(models)} model cục bộ). "
                + (f"Model '{model}' sẵn sàng." if model in models else f"Gợi ý: {models[:4]}")
            )
            return {"ok": True, "provider": "ollama", "models": models, "message": msg}
        return {"ok": False, "provider": "ollama", "message": info["error"]}

    if provider == "gemini":
        if not api_key:
            return {
                "ok": False,
                "provider": "gemini",
                "message": "Chưa nhập Google Gemini API Key. Hãy nhập Key hoặc chuyển sang Ollama / Offline Parametric.",
            }
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    params={"key": api_key},
                )
            if res.status_code == 200:
                models = [
                    str(m.get("name", "")).replace("models/", "")
                    for m in (res.json().get("models") or [])
                    if isinstance(m, dict)
                    and "generateContent" in (m.get("supportedGenerationMethods") or [])
                    and "gemini" in str(m.get("name", "")).lower()
                    and "tts" not in str(m.get("name", "")).lower()
                    and "image" not in str(m.get("name", "")).lower()
                    and "transcribe" not in str(m.get("name", "")).lower()
                ]
                preferred = [
                    "gemini-2.5-flash",
                    "gemini-3.5-flash",
                    "gemini-3.5-flash-lite",
                    "gemini-2.5-pro",
                ]
                ordered = [p for p in preferred if p in models] + [m for m in models if m not in preferred]
                if model and model not in models:
                    return {
                        "ok": True,
                        "provider": "gemini",
                        "models": ordered[:20],
                        "message": (
                            f"Kết nối Gemini API thành công ({len(models)} model tạo nội dung), "
                            f"nhưng model '{model}' không nằm trong danh sách generateContent. Hãy chọn: {ordered[:4]}"
                        ),
                    }
                return {
                    "ok": True,
                    "provider": "gemini",
                    "models": ordered[:20],
                    "message": f"Kết nối Gemini API thành công ({len(models)} model khả dụng, '{model}' sẵn sàng).",
                }
            return {
                "ok": False,
                "provider": "gemini",
                "message": f"Gemini API trả lỗi HTTP {res.status_code}: {res.text[:200]}",
            }
        except Exception as exc:
            return {"ok": False, "provider": "gemini", "message": f"Lỗi kết nối Gemini API: {exc}"}

    if provider == "openai_compat":
        if not api_key:
            return {
                "ok": False,
                "provider": "openai_compat",
                "message": "Chưa nhập API Key cho OpenAI-Compatible endpoint.",
            }
        if not base_url:
            base_url = PROVIDER_PRESETS["openai_compat"]["default_base_url"]
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(
                    f"{base_url.rstrip('/')}/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
            if res.status_code == 200:
                data = res.json()
                models = [
                    str(m.get("id", ""))
                    for m in (data.get("data") or [])
                    if isinstance(m, dict) and m.get("id")
                ]
                return {
                    "ok": True,
                    "provider": "openai_compat",
                    "models": models[:25],
                    "message": f"Kết nối endpoint thành công ({len(models)} model).",
                }
            return {
                "ok": False,
                "provider": "openai_compat",
                "message": f"Endpoint trả lỗi HTTP {res.status_code}: {res.text[:200]}",
            }
        except Exception as exc:
            return {"ok": False, "provider": "openai_compat", "message": f"Lỗi kết nối endpoint: {exc}"}

    return {"ok": False, "provider": provider, "message": f"Nhà cung cấp không hỗ trợ: {provider}"}


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    text = (raw_text or "").strip()
    if not text:
        raise ValueError("AI trả về nội dung rỗng")
    # Strip markdown code fences
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fence:
        text = fence.group(1).strip()
    # Try direct parse first
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    # Outermost braces fallback
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        candidate = text[start : end + 1]
        parsed = json.loads(candidate)
        if isinstance(parsed, dict):
            return parsed
    raise ValueError(f"Không trích được JSON hợp lệ từ phản hồi AI: {text[:240]}")


def _call_llm_json(
    cfg: dict[str, Any],
    system_prompt: str,
    messages: list[dict[str, str]],
) -> dict[str, Any]:
    """Call configured LLM provider and return parsed JSON dict."""
    provider = str(cfg.get("provider") or "gemini").strip().lower()
    model = str(cfg.get("model") or PROVIDER_PRESETS.get(provider, {}).get("default_model", "")).strip()
    base_url = str(cfg.get("base_url") or PROVIDER_PRESETS.get(provider, {}).get("default_base_url", "")).strip()
    api_key = _resolve_effective_api_key(cfg)

    if provider == "gemini":
        if not api_key:
            raise ValueError(
                "Chưa cấu hình Google Gemini API Key. Hãy mở Cấu hình AI để nhập Key hoặc chọn Ollama / Offline Parametric."
            )
        contents = []
        for m in messages:
            role = "model" if m.get("role") == "assistant" else "user"
            contents.append({"role": role, "parts": [{"text": str(m.get("content", ""))}]})
        gen_cfg: dict[str, Any] = {
            "temperature": 0.2,
            "maxOutputTokens": 4096,
            "responseMimeType": "application/json",
        }
        ml = model.lower()
        if "flash" in ml or "lite" in ml:
            gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}
        elif "2.5" in ml or "3." in ml:
            gen_cfg["thinkingConfig"] = {"thinkingBudget": 1024}

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": gen_cfg,
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        timeout = httpx.Timeout(connect=15.0, read=120.0, write=30.0, pool=15.0)
        try:
            with httpx.Client(timeout=timeout) as client:
                res = client.post(url, params={"key": api_key}, json=payload)
                if (
                    res.status_code == 400
                    and "thinkingConfig" in payload["generationConfig"]
                    and "thinking" in res.text.lower()
                ):
                    payload["generationConfig"].pop("thinkingConfig", None)
                    res = client.post(url, params={"key": api_key}, json=payload)
        except httpx.TimeoutException as exc:
            raise ValueError(
                f"Gemini API ({model}) phản hồi quá lâu (timeout). "
                "Hãy thử lại, chuyển sang model nhanh hơn (gemini-2.5-flash / gemini-3.5-flash-lite) hoặc rút gọn mô tả."
            ) from exc
        if res.status_code != 200:
            raise ValueError(f"Gemini API HTTP {res.status_code}: {res.text[:260]}")
        data = res.json()
        cands = data.get("candidates") or []
        if not cands:
            raise ValueError("Gemini không trả về candidate nào.")
        parts = ((cands[0].get("content") or {}).get("parts")) or []
        raw_text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))
        return _extract_json_object(raw_text)

    if provider == "openai_compat":
        if not api_key:
            raise ValueError(
                "Chưa cấu hình API Key cho OpenAI-Compatible. Hãy nhập Key trong Cấu hình AI hoặc chuyển sang Ollama / Offline Parametric."
            )
        endpoint = f"{(base_url or PROVIDER_PRESETS['openai_compat']['default_base_url']).rstrip('/')}/chat/completions"
        full_msgs = [{"role": "system", "content": system_prompt}, *messages]
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        body: dict[str, Any] = {
            "model": model,
            "messages": full_msgs,
            "temperature": 0.25,
            "response_format": {"type": "json_object"},
        }
        timeout = httpx.Timeout(connect=15.0, read=120.0, write=30.0, pool=15.0)
        try:
            with httpx.Client(timeout=timeout) as client:
                res = client.post(endpoint, headers=headers, json=body)
                if res.status_code == 400 and "response_format" in res.text.lower():
                    body.pop("response_format", None)
                    res = client.post(endpoint, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise ValueError(
                f"Endpoint AI ({model}) phản hồi quá lâu (timeout). Hãy thử lại hoặc chọn model nhanh hơn."
            ) from exc
        if res.status_code != 200:
            raise ValueError(f"OpenAI-Compatible HTTP {res.status_code}: {res.text[:260]}")
        data = res.json()
        choices = data.get("choices") or []
        if not choices:
            raise ValueError("Endpoint AI không trả về choices nào.")
        raw_text = str((choices[0].get("message") or {}).get("content") or "")
        return _extract_json_object(raw_text)

    if provider == "ollama":
        endpoint = f"{(base_url or PROVIDER_PRESETS['ollama']['default_base_url']).rstrip('/')}/api/chat"
        full_msgs = [{"role": "system", "content": system_prompt}, *messages]
        body = {
            "model": model,
            "messages": full_msgs,
            "format": "json",
            "stream": False,
            "options": {"temperature": 0.25},
        }
        timeout = httpx.Timeout(connect=10.0, read=120.0, write=30.0, pool=15.0)
        try:
            with httpx.Client(timeout=timeout) as client:
                res = client.post(endpoint, json=body)
        except httpx.TimeoutException as exc:
            raise ValueError(
                f"Ollama ({model}) phản hồi quá lâu (timeout). Hãy thử model nhỏ hơn (VD: qwen2.5-coder:7b)."
            ) from exc
        if res.status_code != 200:
            raise ValueError(f"Ollama HTTP {res.status_code}: {res.text[:260]}")
        data = res.json()
        raw_text = str((data.get("message") or {}).get("content") or "")
        return _extract_json_object(raw_text)

    raise ValueError(f"Provider LLM không hợp lệ: {provider}")


def build_system_prompt(materials: dict[str, Any], parts_dir: Path) -> str:
    reg = load_hardware_registry(parts_dir)
    mat_ids = list(materials.keys())
    hw_lines: list[str] = []
    for hid, info in sorted(reg.items()):
        dims = info.get("dimensions_mm") or {}
        mass_g = round(float((info.get("physics") or {}).get("mass_kg", 0.0)) * 1000.0, 1)
        hw_lines.append(
            f"- {hid} ({info.get('category', 'other')}, {dims.get('length', 0)}x{dims.get('width', 0)}x{dims.get('height', 0)}mm, {mass_g}g)"
        )
    hw_block = "\n".join(hw_lines)

    return f"""You are RoboCAD Studio AI Co-Pilot, a senior mechanical & robotics CAD engineer.
Return ONLY a single valid JSON object (no markdown commentary) matching the RoboCAD Studio parametric schema so OpenCascade B-Rep can compile it directly.

Language rule: write `summary`, `design_notes`, part names, feature names, and assembly item names in clean technical Vietnamese. Do NOT use any emojis.

Available material_id values:
{", ".join(mat_ids)}

Available hardware_registry ref_id values (for assemblyItems with source="hardware"):
{hw_block}

EXACT OUTPUT JSON SCHEMA:
{{
  "summary": "Brief Vietnamese summary of the product created or edited",
  "design_notes": ["Short engineering note 1", "Short engineering note 2"],
  "target_tab": "solid_3d" | "assembly_3d" | "cad_2d",
  "apply_mode": "replace_project" | "update_active_part" | "add_part",
  "project_name": "short_ascii_slug",
  "parts": [
    {{
      "id": "part_unique_id",
      "name": "Vietnamese part name",
      "color": "#38bdf8",
      "materialId": "PETG_Tough",
      "process": "3d_print_fdm" | "laser_cut" | "cnc_2d" | "cnc_3axis",
      "infill": 0.4,
      "orientation": "XY" | "XZ" | "YZ",
      "applyTolerance": true,
      "kerfMm": 0.15,
      "nozzleMm": 0.4,
      "toolDiameterMm": 3.175,
      "sketches": [
        {{
          "id": "sk_1",
          "name": "Main profile",
          "plane": "XY",
          "entities": [
            {{"id": "e1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 80, "height": 50, "corner_radius": 6, "rotation_deg": 0}}
          ]
        }}
      ],
      "features": [
        {{"id": "f1", "name": "Base extrude", "type": "extrude_boss", "sketch_id": "sk_1", "plane": "XY", "height_mm": 24, "z_offset_mm": 0, "symmetric": false, "apply_sketch_cuts": true}}
      ]
    }}
  ],
  "assemblyItems": [
    {{
      "uid": "asm_unique_1",
      "source": "custom_part" | "hardware",
      "ref_id": "part_unique_id OR exact hardware_registry id",
      "name": "Vietnamese component name",
      "category": "custom_part" | "board" | "motor" | "actuator" | "sensor" | "battery" | "driver" | "wheel" | "frame" | "bearing",
      "pos_mm": [0, 0, 0],
      "rot_deg": [0, 0, 0],
      "color": "#38bdf8"
    }}
  ],
  "assemblyWires": [
    {{
      "uid": "wire_1",
      "label": "Power 12V / I2C / PWM",
      "from_uid": "asm_unique_1",
      "to_uid": "asm_unique_2",
      "wire_type": "power" | "signal" | "i2c",
      "color": "#ef4444"
    }}
  ]
}}

Allowed sketch entity types:
- rect: x, y, width, height, corner_radius, rotation_deg, op ("add"|"cut")
- circle: x, y, radius, op
- ellipse: x, y, rx, ry, rotation_deg, op
- regular_polygon: x, y, radius, sides (3..12), rotation_deg, op
- slot: x, y, length, height, rotation_deg, op
- polygon: points ([[x,y], ...]), op
- spline: points ([[x,y], ...]), op
- iso_hole: x, y, thread_size ("M2"|"M2.5"|"M3"|"M4"|"M5"|"M6"), hole_fit ("clearance_normal"|"clearance_close"|"clearance_loose"|"tap_pilot"|"heat_set_insert"|"counterbore"|"countersink"), op ("cut")

Allowed 3D features:
- extrude_boss: sketch_id, plane ("XY"|"XZ"|"YZ"|"CUSTOM"), height_mm, z_offset_mm, symmetric, draft_deg, apply_sketch_cuts, custom_origin, custom_normal
- extrude_cut: sketch_id, plane, through_all, depth_mm, z_offset_mm, custom_origin, custom_normal
- revolve_boss: sketch_id, angle_deg, revolve_axis ("Z"|"X")
- loft_boss: loft_axis ("Z"|"X"|"Y"), ruled (bool), loft_sections ([{{"shape":"rect"|"ellipse"|"circle","z_mm":0,"width_mm":80,"height_mm":60,"corner_radius_mm":10}}])
- sweep_boss: profile_shape ("circle"|"ellipse"|"rect"), profile_w_mm, profile_h_mm, path_plane ("XZ"|"YZ"|"XY"), path_points ([[x,z], ...])
- dome: dome_height_mm, dome_face ("top"|"bottom")
- hole_wizard: thread_size, hole_fit, face ("top"|"front"|"right"), through_all, depth_mm, points ([[x,y], ...])
- fillet: radius_mm, edges ("vertical"|"top"|"bottom"|"all")
- chamfer: distance_mm, edges ("top"|"bottom"|"vertical"|"all")
- shell: wall_thickness_mm, opening ("top"|"bottom"|"front"|"right")
- mirror: plane ("XZ"|"YZ"|"XY")
- pattern_3d: pattern_mode ("linear"|"circular"), count_x, count_y, spacing_x_mm, spacing_y_mm, pattern_axis ("Z"|"X"|"Y"), count, angle_span_deg
- mounting_boss: outer_d_mm, inner_d_mm (or thread_size), height_mm, z_base_mm, points ([[x,y], ...])
- split_body: plane ("XY"|"XZ"|"YZ"), z_offset_mm, keep ("positive"|"negative")

CRITICAL ENGINEERING RULES:
1. Keep coordinates centered near (0, 0) in X/Y with Z >= 0 so parts sit neatly on the build plate.
2. Keep fillet radius_mm strictly smaller than half of the thinnest wall (e.g. 1.0..2.5 mm for 2.2 mm shell, or apply fillet BEFORE shell).
3. For enclosures/boxes, prefer: extrude_boss (solid outer box) -> fillet (optional outer vertical/bottom) -> shell (opening="top") -> mounting_boss (inside floor z_base_mm=wall_t) -> extrude_cut (vent slots on XZ/YZ).
4. For mounting_boss inside a shell of thickness t, keep points well inside inner cavity (at least wall_t + outer_d/2 + 1 mm from outer edges).
5. In assemblyItems, NEVER invent hardware ref_ids outside the catalog above. For custom parts, ref_id MUST match a part.id in `parts`.
6. Every wire's `from_uid` and `to_uid` MUST match existing `uid` values in `assemblyItems`.
7. When editing the user's current open part (`mode="edit_current"`), return `apply_mode="update_active_part"` and keep the existing valid sketches/features while applying the requested changes.
8. COMPACTNESS BUDGET: Emit AT MOST 3 parts and AT MOST 8-10 features per part (keep total JSON concise, under ~3500 chars) so OpenCascade compiles in under 2 seconds.
9. TURNED / THREADED PARTS (leadscrew "vit me", shafts, pulleys, flanged nuts): represent cleanly using `revolve_boss` around `Z` with a closed positive-X polygon profile `[[r_min, z0], [r_max, z0], ...]` (plus flanged nut with `extrude_boss` + `hole_wizard` if requested). NEVER emit dozens of individual ring/thread features.
"""


# ---------- Offline Parametric Engineering Synthesizer ----------


def _detect_material(prompt_l: str, materials: dict[str, Any], default: str = "PETG_Tough") -> str:
    checks = [
        (["pa-cf", "pacf", "nylon carbon", "carbon filament"], "PA_CF_Carbon"),
        (["carbon 3k", "sợi carbon", "tấm carbon", "carbon sheet"], "Carbon_Fiber_3K_Sheet"),
        (["nhôm", "aluminum", "aluminium", "6061", "cnc nhôm"], "Aluminum_6061_T6"),
        (["inox", "thép không gỉ", "stainless", "304"], "Stainless_Steel_304"),
        (["acrylic", "mica", "pmma", "laser"], "Acrylic_PMMA_Laser"),
        (["gỗ", "plywood", "birch", "ván ép"], "Plywood_Birch_Laser"),
        (["tpu", "cao su", "dẻo", "mềm", "flex"], "TPU_95A_Grip"),
        (["abs"], "ABS_Pro"),
        (["pla"], "PLA_Standard"),
        (["petg"], "PETG_Tough"),
    ]
    for keywords, mid in checks:
        if any(k in prompt_l for k in keywords) and mid in materials:
            return mid
    if default in materials:
        return default
    return next(iter(materials.keys()), "PLA_Standard")


def _process_for_material(material_id: str, materials: dict[str, Any]) -> str:
    cat = str((materials.get(material_id) or {}).get("category", "3d_print_plastic"))
    if cat == "sheet_cut":
        return "laser_cut"
    if cat == "metal_cnc":
        return "cnc_3axis"
    return "3d_print_fdm"


def _parse_triplet_dims(prompt_l: str) -> tuple[float, float, float] | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)", prompt_l)
    if m:
        return (
            max(12.0, min(420.0, float(m.group(1)))),
            max(12.0, min(420.0, float(m.group(2)))),
            max(3.0, min(260.0, float(m.group(3)))),
        )
    return None


def _parse_pair_dims(prompt_l: str) -> tuple[float, float] | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)", prompt_l)
    if m:
        return (
            max(12.0, min(420.0, float(m.group(1)))),
            max(12.0, min(420.0, float(m.group(2)))),
        )
    return None


def _parse_radius(prompt_l: str, default: float = 2.0) -> float:
    m = re.search(r"\br\s*=?\s*(\d+(?:\.\d+)?)\s*(?:mm)?\b", prompt_l)
    if m:
        return max(0.4, min(15.0, float(m.group(1))))
    return default


def _parse_wall_thickness(prompt_l: str, default: float = 2.2) -> float:
    m = re.search(r"(?:thành|vách|dày|wall|thickness)[^0-9]{0,12}(\d+(?:\.\d+)?)\s*mm", prompt_l)
    if m:
        return max(1.0, min(10.0, float(m.group(1))))
    return default


def _parse_thread(prompt_l: str, default: str = "M3") -> str:
    m = re.search(r"\b(m2\.5|m2|m3|m4|m5|m6)\b", prompt_l)
    if m:
        return m.group(1).upper()
    return default


def _detect_board_id(prompt_l: str, reg: dict[str, Any]) -> str | None:
    mapping = [
        (["jetson", "orin"], "jetson_orin_nano"),
        (["esp32-s3", "esp32s3", "s3"], "esp32_s3_devkit"),
        (["esp32"], "esp32_devkit_v1"),
        (["orange pi", "orangepi", "opi"], "orange_pi_zero3"),
        (["raspberry pi 5", "raspberry pi 4", "rpi 4", "rpi 5", "pi 4", "pi 5"], "rpi_4b_5"),
        (["pi zero", "rpi zero"], "rpi_zero_2w"),
        (["luckfox"], "luckfox_pico_max"),
        (["arduino uno", "uno"], "arduino_uno_r3"),
        (["arduino nano", "nano"], "arduino_nano"),
        (["stm32", "bluepill"], "stm32_bluepill"),
    ]
    for kws, rid in mapping:
        if any(k in prompt_l for k in kws) and rid in reg:
            return rid
    return None


def _is_assembly_prompt(prompt_l: str) -> bool:
    kws = [
        "robot",
        "rover",
        "xe tự hành",
        "cụm",
        "lắp ghép",
        "assembly",
        "mecanum",
        "slam",
        "lidar",
        "rplidar",
        "nối dây",
        "đi dây",
        "sản phẩm hoàn chỉnh",
        "2 bánh",
        "4 bánh",
        "hệ thống",
    ]
    return any(k in prompt_l for k in kws)


def _is_edit_intent(prompt_l: str) -> bool:
    kws = [
        "bo tròn",
        "fillet",
        "vát mép",
        "chamfer",
        "tách đôi",
        "tách nắp",
        "split",
        "làm rỗng",
        "rút rỗng",
        "shell",
        "thêm trụ",
        "trụ vít",
        "mounting boss",
        "mái vòm",
        "dome",
        "khoan thêm",
        "đổi vật liệu",
        "nhân bản",
        "mảng lặp",
        "pattern",
    ]
    return any(k in prompt_l for k in kws)


def _make_enclosure_part(
    part_id: str,
    name: str,
    length: float,
    width: float,
    height: float,
    wall_t: float,
    thread_size: str,
    material_id: str,
    process: str,
    add_vents: bool = True,
    add_split: bool = False,
    fillet_r: float = 1.6,
    color: str = "#38bdf8",
) -> dict[str, Any]:
    cr = min(8.0, min(length, width) * 0.14)
    bx = max(8.0, length / 2.0 - wall_t - 6.0)
    by = max(8.0, width / 2.0 - wall_t - 6.0)
    boss_h = max(6.0, min(height - wall_t - 1.0, height * 0.65))
    outer_d = 7.0 if thread_size in ("M2", "M2.5", "M3") else 9.0
    sketches: list[dict[str, Any]] = [
        {
            "id": "sk_outer",
            "name": "Biên dạng vỏ ngoài",
            "plane": "XY",
            "entities": [
                {
                    "id": "e_outer",
                    "type": "rect",
                    "op": "add",
                    "x": 0,
                    "y": 0,
                    "width": round(length, 1),
                    "height": round(width, 1),
                    "corner_radius": round(cr, 1),
                    "rotation_deg": 0,
                }
            ],
        }
    ]
    features: list[dict[str, Any]] = [
        {
            "id": "f_base",
            "name": f"Đùn khối vỏ ({length:.0f}x{width:.0f}x{height:.0f} mm)",
            "type": "extrude_boss",
            "sketch_id": "sk_outer",
            "plane": "XY",
            "height_mm": round(height, 1),
            "z_offset_mm": 0,
            "symmetric": False,
            "apply_sketch_cuts": True,
        }
    ]
    if fillet_r > 0.3:
        safe_r = round(min(fillet_r, wall_t * 0.7, 3.0), 1)
        features.append(
            {
                "id": "f_fillet_bot",
                "name": f"Bo mép đáy (R{safe_r})",
                "type": "fillet",
                "radius_mm": safe_r,
                "edges": "bottom",
            }
        )
    features.append(
        {
            "id": "f_shell",
            "name": f"Làm rỗng thành {wall_t:.1f} mm",
            "type": "shell",
            "wall_thickness_mm": round(wall_t, 1),
            "opening": "top",
        }
    )
    features.append(
        {
            "id": "f_boss",
            "name": f"4 trụ bắt vít {thread_size}",
            "type": "mounting_boss",
            "outer_d_mm": outer_d,
            "thread_size": thread_size,
            "hole_fit": "heat_set_insert",
            "height_mm": round(boss_h, 1),
            "z_base_mm": round(wall_t - 0.1, 2),
            "points": [
                [round(-bx, 1), round(-by, 1)],
                [round(bx, 1), round(-by, 1)],
                [round(bx, 1), round(by, 1)],
                [round(-bx, 1), round(by, 1)],
            ],
        }
    )
    if add_vents and length >= 55 and height >= 18:
        slot_len = min(14.0, height * 0.48)
        vent_z = height * 0.54
        vent_ents = []
        for idx, vx in enumerate([-length * 0.2, 0.0, length * 0.2]):
            vent_ents.append(
                {
                    "id": f"e_vent_{idx}",
                    "type": "slot",
                    "op": "cut",
                    "x": round(vx, 1),
                    "y": round(vent_z, 1),
                    "length": round(slot_len, 1),
                    "height": 3.2,
                    "rotation_deg": 90,
                }
            )
        sketches.append({"id": "sk_vents", "name": "Khe thoát nhiệt", "plane": "XZ", "entities": vent_ents})
        features.append(
            {
                "id": "f_vents",
                "name": "Khoét khe thoát nhiệt",
                "type": "extrude_cut",
                "sketch_id": "sk_vents",
                "plane": "XZ",
                "through_all": True,
                "z_offset_mm": round(-width / 2.0, 1),
            }
        )
    if add_split:
        features.append(
            {
                "id": "f_split",
                "name": "Tách phần đế dưới",
                "type": "split_body",
                "plane": "XY",
                "z_offset_mm": round(height * 0.55, 1),
                "keep": "negative",
            }
        )

    return {
        "id": part_id,
        "name": name,
        "color": color,
        "materialId": material_id,
        "process": process,
        "infill": 0.4,
        "orientation": "XY",
        "applyTolerance": True,
        "kerfMm": 0.15,
        "nozzleMm": 0.4,
        "toolDiameterMm": 3.175,
        "sketches": sketches,
        "features": features,
    }


def _synthesize_offline_design(
    prompt: str,
    mode: str,
    current_context: dict[str, Any] | None,
    materials: dict[str, Any],
    parts_dir: Path,
) -> dict[str, Any]:
    reg = load_hardware_registry(parts_dir)
    prompt_l = prompt.lower().strip()
    active_part = (current_context or {}).get("active_part") if isinstance(current_context, dict) else None
    has_active_geom = bool(
        active_part
        and (len(active_part.get("features") or []) > 0 or any(s.get("entities") for s in (active_part.get("sketches") or [])))
    )

    resolved_mode = mode
    if mode == "auto":
        if _is_assembly_prompt(prompt_l):
            resolved_mode = "new_assembly"
        elif has_active_geom and _is_edit_intent(prompt_l) and not any(
            k in prompt_l for k in ["thiết kế hộp", "tạo hộp", "tạo mới", "vỏ mới", "giá đỡ mới", "puly mới"]
        ):
            resolved_mode = "edit_current"
        else:
            resolved_mode = "new_part"

    default_mat = str((active_part or {}).get("materialId") or "PETG_Tough")
    mat_id = _detect_material(prompt_l, materials, default=default_mat)
    proc = _process_for_material(mat_id, materials)
    thread = _parse_thread(prompt_l, "M3")
    wall_t = _parse_wall_thickness(prompt_l, 2.2)

    # ---------- 1) Iterative Edit on Current Open Part ----------
    if resolved_mode == "edit_current" and active_part:
        part_copy = json.loads(json.dumps(active_part))
        feats = list(part_copy.get("features") or [])
        sketches = list(part_copy.get("sketches") or [])
        notes: list[str] = []
        bbox = (current_context or {}).get("active_part_dims_mm") or [80.0, 60.0, 24.0]
        bw, bd_dim, bh = float(bbox[0]), float(bbox[1]), float(bbox[2])

        if any(k in prompt_l for k in ["đổi vật liệu", "vật liệu"]) or (mat_id != default_mat and _detect_material(prompt_l, materials, default="")):
            new_mat = _detect_material(prompt_l, materials, default=mat_id)
            part_copy["materialId"] = new_mat
            part_copy["process"] = _process_for_material(new_mat, materials)
            notes.append(f"Chuyển vật liệu sang {new_mat}")

        uid = f"{len(feats) + 1}"
        if any(k in prompt_l for k in ["bo tròn", "fillet"]):
            r = _parse_radius(prompt_l, 2.0)
            edge_sel = "top" if ("trên" in prompt_l or "top" in prompt_l) else ("bottom" if ("đáy" in prompt_l or "dưới" in prompt_l) else "vertical")
            feats.append({"id": f"f_ai_fil_{uid}", "name": f"Bo tròn AI (R{r:.1f})", "type": "fillet", "radius_mm": r, "edges": edge_sel})
            notes.append(f"Thêm bo tròn R{r:.1f} mm nhóm cạnh {edge_sel}")

        if any(k in prompt_l for k in ["vát mép", "chamfer"]):
            d = _parse_radius(prompt_l, 1.0)
            feats.append({"id": f"f_ai_ch_{uid}", "name": f"Vát mép AI ({d:.1f} mm)", "type": "chamfer", "distance_mm": d, "edges": "top"})
            notes.append(f"Thêm vát mép {d:.1f} mm cạnh trên")

        if any(k in prompt_l for k in ["rỗng", "shell"]):
            feats.append({"id": f"f_ai_sh_{uid}", "name": f"Làm rỗng AI ({wall_t:.1f} mm)", "type": "shell", "wall_thickness_mm": wall_t, "opening": "top"})
            notes.append(f"Rút rỗng thành dày {wall_t:.1f} mm, mở mặt trên")

        if any(k in prompt_l for k in ["trụ vít", "mounting boss", "trụ bắt"]):
            ox = max(6.0, bw * 0.32)
            oy = max(6.0, bd_dim * 0.32)
            feats.append(
                {
                    "id": f"f_ai_boss_{uid}",
                    "name": f"4 trụ vít {thread} (AI)",
                    "type": "mounting_boss",
                    "outer_d_mm": 7.0 if thread in ("M2", "M2.5", "M3") else 9.0,
                    "thread_size": thread,
                    "hole_fit": "heat_set_insert",
                    "height_mm": max(6.0, min(bh * 0.6, 18.0)),
                    "z_base_mm": round(wall_t - 0.1, 2),
                    "points": [
                        [round(-ox, 1), round(-oy, 1)],
                        [round(ox, 1), round(-oy, 1)],
                        [round(ox, 1), round(oy, 1)],
                        [round(-ox, 1), round(oy, 1)],
                    ],
                }
            )
            notes.append(f"Thêm 4 trụ bắt vít {thread} ở 4 góc bên trong")

        if any(k in prompt_l for k in ["mái vòm", "dome", "vòm"]):
            feats.append({"id": f"f_ai_dome_{uid}", "name": "Mái vòm AI", "type": "dome", "dome_height_mm": 10.0, "dome_face": "top"})
            notes.append("Thêm mái vòm cong cao 10 mm trên đỉnh")

        if any(k in prompt_l for k in ["lỗ", "khoan", "hole"]):
            dia_m = re.search(r"(?:phi|ø|d\s*=|đường kính)\s*(\d+(?:\.\d+)?)", prompt_l)
            if dia_m:
                rad = max(1.0, float(dia_m.group(1)) / 2.0)
                sk_id = f"sk_ai_hole_{uid}"
                face_plane = "XZ" if ("trước" in prompt_l or "front" in prompt_l) else ("YZ" if ("bên" in prompt_l or "side" in prompt_l) else "XY")
                sketches.append(
                    {
                        "id": sk_id,
                        "name": f"Lỗ phi {rad * 2:.1f} mm",
                        "plane": face_plane,
                        "entities": [{"id": f"eh_{uid}", "type": "circle", "op": "cut", "x": 0, "y": round(bh * 0.5, 1) if face_plane != "XY" else 0, "radius": round(rad, 2)}],
                    }
                )
                feats.append(
                    {
                        "id": f"f_ai_cut_{uid}",
                        "name": f"Khoét lỗ D{rad * 2:.1f} mm",
                        "type": "extrude_cut",
                        "sketch_id": sk_id,
                        "plane": face_plane,
                        "through_all": True,
                        "z_offset_mm": 0,
                    }
                )
                notes.append(f"Khoét lỗ tròn đường kính {rad * 2:.1f} mm trên mặt {face_plane}")
            else:
                feats.append(
                    {
                        "id": f"f_ai_hw_{uid}",
                        "name": f"Lỗ ISO {thread}",
                        "type": "hole_wizard",
                        "thread_size": thread,
                        "hole_fit": "clearance_normal",
                        "face": "top",
                        "through_all": True,
                        "points": [[0.0, 0.0]],
                    }
                )
                notes.append(f"Khoan lỗ ren chuẩn ISO {thread} ở tâm")

        if any(k in prompt_l for k in ["mảng lặp", "nhân bản", "pattern"]):
            mode_p = "circular" if ("tròn" in prompt_l or "circular" in prompt_l) else "linear"
            feats.append(
                {
                    "id": f"f_ai_pat_{uid}",
                    "name": f"Mảng lặp {mode_p}",
                    "type": "pattern_3d",
                    "pattern_mode": mode_p,
                    "pattern_axis": "Z",
                    "count": 4,
                    "angle_span_deg": 360,
                    "count_x": 2,
                    "count_y": 2,
                    "spacing_x_mm": round(bw + 15.0, 1),
                    "spacing_y_mm": round(bd_dim + 15.0, 1),
                }
            )
            notes.append(f"Thêm mảng lặp 3D chế độ {mode_p}")

        if any(k in prompt_l for k in ["tách đôi", "tách nắp", "tách vỏ", "split"]):
            feats.append(
                {
                    "id": f"f_ai_split_{uid}",
                    "name": "Tách đôi nắp trên / đế dưới",
                    "type": "split_body",
                    "plane": "XY",
                    "z_offset_mm": round(max(4.0, bh * 0.55), 1),
                    "keep": "negative",
                }
            )
            notes.append(f"Tách đôi khối tại Z = {bh * 0.55:.1f} mm (giữ nửa đế dưới)")

        if not notes:
            feats.append({"id": f"f_ai_fil_{uid}", "name": "Bo tròn hoàn thiện (R1.5)", "type": "fillet", "radius_mm": 1.5, "edges": "vertical"})
            notes.append("Chưa nhận diện thao tác cụ thể trong chế độ Offline, đã thêm bo tròn R1.5 mm an toàn.")

        part_copy["sketches"] = sketches
        part_copy["features"] = feats
        return {
            "summary": f"Đã cập nhật chi tiết '{part_copy.get('name', 'Chi tiết 1')}' ({len(notes)} thay đổi).",
            "design_notes": notes,
            "target_tab": "solid_3d",
            "apply_mode": "update_active_part",
            "project_name": "ai_edited_part",
            "parts": [part_copy],
            "assemblyItems": [],
            "assemblyWires": [],
        }

    # ---------- 2) Multi-Part Complete Product Assembly (Tab 3) ----------
    if resolved_mode == "new_assembly":
        board_id = _detect_board_id(prompt_l, reg) or "esp32_s3_devkit"
        if "hộp" in prompt_l or "vỏ" in prompt_l or "enclosure" in prompt_l:
            # Controller box assembly
            bd_dims = (reg.get(board_id) or {}).get("dimensions_mm") or {"length": 62.7, "width": 25.4, "height": 13.0}
            dims = _parse_triplet_dims(prompt_l)
            L = dims[0] if dims else max(88.0, float(bd_dims["length"]) + 28.0)
            W = dims[1] if dims else max(58.0, float(bd_dims["width"]) + 34.0)
            H = dims[2] if dims else max(28.0, float(bd_dims["height"]) + 18.0)
            box_part = _make_enclosure_part(
                part_id="ai_ctrl_box",
                name=f"Vỏ hộp điều khiển {board_id.upper()}",
                length=L,
                width=W,
                height=H,
                wall_t=wall_t,
                thread_size=thread,
                material_id=mat_id,
                process=proc,
                add_vents=True,
                add_split=("tách" in prompt_l or "split" in prompt_l),
            )
            batt_id = "battery_2s_18650" if "battery_2s_18650" in reg else next(iter(reg.keys()))
            asm = [
                {"uid": "ai_asm_box", "source": "custom_part", "ref_id": "ai_ctrl_box", "name": box_part["name"], "category": "custom_part", "pos_mm": [0, 0, 0], "rot_deg": [0, 0, 0], "color": "#38bdf8"},
                {"uid": "ai_asm_board", "source": "hardware", "ref_id": board_id, "name": reg[board_id]["name"], "category": "board", "pos_mm": [0, 10, wall_t + 5.0], "rot_deg": [0, 0, 0], "color": "#10b981"},
                {"uid": "ai_asm_batt", "source": "hardware", "ref_id": batt_id, "name": reg[batt_id]["name"], "category": "battery", "pos_mm": [0, -14, wall_t + 9.5], "rot_deg": [0, 0, 0], "color": "#eab308"},
            ]
            wires = [
                {"uid": "ai_w_pwr", "label": "Nguồn pin -> Mạch", "from_uid": "ai_asm_batt", "to_uid": "ai_asm_board", "wire_type": "power", "color": "#ef4444"}
            ]
            if "mpu6050_imu" in reg:
                asm.append({"uid": "ai_asm_imu", "source": "hardware", "ref_id": "mpu6050_imu", "name": reg["mpu6050_imu"]["name"], "category": "sensor", "pos_mm": [L * 0.25, 10, wall_t + 4.0], "rot_deg": [0, 0, 0], "color": "#06b6d4"})
                wires.append({"uid": "ai_w_i2c", "label": "I2C IMU", "from_uid": "ai_asm_board", "to_uid": "ai_asm_imu", "wire_type": "i2c", "color": "#38bdf8"})
            return {
                "summary": f"Đã tạo cụm hộp điều khiển hoàn chỉnh gồm vỏ {L:.0f}x{W:.0f}x{H:.0f} mm, mạch {board_id}, pin và dây nối.",
                "design_notes": [
                    f"Vỏ hộp được tự động căn kích thước theo {board_id} + khe hở lắp dây.",
                    f"4 trụ bắt vít {thread} ép nhiệt đặt sẵn ở 4 góc sàn vỏ.",
                    "Đã bố trí dây nguồn và cảm biến trong Tab 3 Lắp ghép 3D.",
                ],
                "target_tab": "assembly_3d",
                "apply_mode": "replace_project",
                "project_name": "ai_controller_box_asm",
                "parts": [box_part],
                "assemblyItems": asm,
                "assemblyWires": wires,
            }

        if any(k in prompt_l for k in ["nema17", "gá động cơ", "bệ servo", "actuator"]):
            motor_id = "nema17_stepper" if ("nema" in prompt_l and "nema17_stepper" in reg) else ("feetech_sts3215" if "feetech_sts3215" in reg else "sg90_micro_servo")
            base_part = {
                "id": "ai_actuator_base",
                "name": "Đế gá động cơ tham số",
                "color": "#38bdf8",
                "materialId": mat_id,
                "process": proc,
                "infill": 0.6,
                "orientation": "XY",
                "applyTolerance": True,
                "kerfMm": 0.15,
                "nozzleMm": 0.4,
                "toolDiameterMm": 3.175,
                "sketches": [
                    {
                        "id": "sk_act_base",
                        "name": "Mặt đáy gá",
                        "plane": "XY",
                        "entities": [
                            {"id": "ea1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": 140, "height": 90, "corner_radius": 10, "rotation_deg": 0},
                            {"id": "ea2", "type": "iso_hole", "op": "cut", "x": -58, "y": -33, "thread_size": "M4", "hole_fit": "clearance_normal"},
                            {"id": "ea3", "type": "iso_hole", "op": "cut", "x": 58, "y": -33, "thread_size": "M4", "hole_fit": "clearance_normal"},
                            {"id": "ea4", "type": "iso_hole", "op": "cut", "x": 58, "y": 33, "thread_size": "M4", "hole_fit": "clearance_normal"},
                            {"id": "ea5", "type": "iso_hole", "op": "cut", "x": -58, "y": 33, "thread_size": "M4", "hole_fit": "clearance_normal"},
                        ],
                    }
                ],
                "features": [
                    {"id": "fa1", "name": "Đùn tấm đế (6 mm)", "type": "extrude_boss", "sketch_id": "sk_act_base", "plane": "XY", "height_mm": 6, "z_offset_mm": 0, "apply_sketch_cuts": True},
                    {"id": "fa2", "name": "Bo mép trên R1.5", "type": "fillet", "radius_mm": 1.5, "edges": "top"},
                ],
            }
            asm = [
                {"uid": "ai_act_plate", "source": "custom_part", "ref_id": "ai_actuator_base", "name": base_part["name"], "category": "custom_part", "pos_mm": [0, 0, 0], "rot_deg": [0, 0, 0], "color": "#38bdf8"},
                {"uid": "ai_act_mot", "source": "hardware", "ref_id": motor_id, "name": reg[motor_id]["name"], "category": "motor", "pos_mm": [-26, 0, 26], "rot_deg": [0, 0, 0], "color": "#6366f1"},
                {"uid": "ai_act_brd", "source": "hardware", "ref_id": board_id, "name": reg[board_id]["name"], "category": "board", "pos_mm": [36, 0, 14], "rot_deg": [0, 0, 0], "color": "#10b981"},
            ]
            wires = [
                {"uid": "ai_act_w1", "label": "PWM / Điều khiển", "from_uid": "ai_act_brd", "to_uid": "ai_act_mot", "wire_type": "signal", "color": "#22c55e"}
            ]
            return {
                "summary": f"Đã tạo cụm bệ động cơ hoàn chỉnh với đế 140x90x6 mm, {motor_id}, mạch {board_id} và dây điều khiển.",
                "design_notes": [
                    "Tấm đế khoan sẵn 4 lỗ M4 để bắt cố định xuống khung máy.",
                    "Đã bố trí động cơ và mạch điều khiển cách nhiệt hợp lý.",
                ],
                "target_tab": "assembly_3d",
                "apply_mode": "replace_project",
                "project_name": "ai_actuator_rig",
                "parts": [base_part],
                "assemblyItems": asm,
                "assemblyWires": wires,
            }

        # Default Robot / Rover Assembly (4-wheel Mecanum or 2-wheel Differential SLAM Rover)
        is_mecanum = "mecanum" in prompt_l or "4 bánh" in prompt_l
        has_lidar = "lidar" in prompt_l or "slam" in prompt_l
        use_n20 = "n20" in prompt_l or "mini" in prompt_l
        wheel_id = "mecanum_60mm" if (is_mecanum and "mecanum_60mm" in reg) else "wheel_65mm_tpu"
        motor_id = "n20_micro_motor" if (use_n20 and "n20_micro_motor" in reg) else "jga25_370_motor"
        batt_id = "battery_2s_18650" if ("2s" in prompt_l or use_n20) else "lipo_3s_2200mah"
        driver_id = "tb6612fng_driver" if use_n20 else "l298n_driver"

        deck_l = 180.0 if not use_n20 else 150.0
        deck_w = 128.0 if not use_n20 else 108.0
        deck_t = 5.0
        base_part = {
            "id": "ai_rover_chassis",
            "name": "Khung đáy Rover AI",
            "color": "#38bdf8",
            "materialId": mat_id,
            "process": proc,
            "infill": 0.5,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_rov_base",
                    "name": "Phác thảo khung đáy",
                    "plane": "XY",
                    "entities": [
                        {"id": "er1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": deck_l, "height": deck_w, "corner_radius": 14, "rotation_deg": 0},
                        {"id": "er_slot", "type": "slot", "op": "cut", "x": 0, "y": 0, "length": 36, "height": 12, "rotation_deg": 0},
                        {"id": "er_h1", "type": "iso_hole", "op": "cut", "x": round(-deck_l * 0.4, 1), "y": round(deck_w * 0.36, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "er_h2", "type": "iso_hole", "op": "cut", "x": round(deck_l * 0.4, 1), "y": round(deck_w * 0.36, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "er_h3", "type": "iso_hole", "op": "cut", "x": round(-deck_l * 0.4, 1), "y": round(-deck_w * 0.36, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "er_h4", "type": "iso_hole", "op": "cut", "x": round(deck_l * 0.4, 1), "y": round(-deck_w * 0.36, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                    ],
                }
            ],
            "features": [
                {"id": "fr1", "name": f"Đùn khung đáy ({deck_t:.0f} mm)", "type": "extrude_boss", "sketch_id": "sk_rov_base", "plane": "XY", "height_mm": deck_t, "z_offset_mm": 0, "apply_sketch_cuts": True},
                {"id": "fr2", "name": "Bo mép trên (R1.2)", "type": "fillet", "radius_mm": 1.2, "edges": "top"},
            ],
        }
        asm: list[dict[str, Any]] = [
            {"uid": "ai_chassis", "source": "custom_part", "ref_id": "ai_rover_chassis", "name": base_part["name"], "category": "custom_part", "pos_mm": [0, 0, 28], "rot_deg": [0, 0, 0], "color": "#38bdf8"},
            {"uid": "ai_board", "source": "hardware", "ref_id": board_id, "name": reg[board_id]["name"], "category": "board", "pos_mm": [32, 0, 42], "rot_deg": [0, 0, 0], "color": "#10b981"},
            {"uid": "ai_driver", "source": "hardware", "ref_id": driver_id, "name": reg[driver_id]["name"], "category": "driver", "pos_mm": [-28, 24, 44], "rot_deg": [0, 0, 0], "color": "#ec4899"},
            {"uid": "ai_battery", "source": "hardware", "ref_id": batt_id, "name": reg[batt_id]["name"], "category": "battery", "pos_mm": [-26, -24, 45], "rot_deg": [0, 0, 0], "color": "#eab308"},
        ]
        wires: list[dict[str, Any]] = [
            {"uid": "ai_w_bat_drv", "label": "Nguồn pin -> Driver", "from_uid": "ai_battery", "to_uid": "ai_driver", "wire_type": "power", "color": "#ef4444"},
            {"uid": "ai_w_drv_brd", "label": "PWM điều khiển", "from_uid": "ai_board", "to_uid": "ai_driver", "wire_type": "signal", "color": "#22c55e"},
        ]
        if is_mecanum:
            xs = [deck_l * 0.3, -deck_l * 0.3]
            ys = [deck_w * 0.5 + 16.0, -(deck_w * 0.5 + 16.0)]
            for idx, (mx, my) in enumerate([(x, y) for x in xs for y in ys], 1):
                m_uid = f"ai_mot_{idx}"
                w_uid = f"ai_whl_{idx}"
                my_in = deck_w * 0.32 * (1 if my > 0 else -1)
                asm.append({"uid": m_uid, "source": "hardware", "ref_id": motor_id, "name": f"Động cơ {idx} ({motor_id})", "category": "motor", "pos_mm": [round(mx, 1), round(my_in, 1), 16], "rot_deg": [0, 0, 90 if my > 0 else -90], "color": "#6366f1"})
                asm.append({"uid": w_uid, "source": "hardware", "ref_id": wheel_id, "name": f"Bánh xe {idx} ({wheel_id})", "category": "wheel", "pos_mm": [round(mx, 1), round(my, 1), 30], "rot_deg": [0, 0, 0], "color": "#334155"})
                wires.append({"uid": f"ai_wm_{idx}", "label": f"Cấp điện M{idx}", "from_uid": "ai_driver", "to_uid": m_uid, "wire_type": "power", "color": "#f97316"})
        else:
            for side, sy in [("L", 1.0), ("R", -1.0)]:
                m_uid = f"ai_mot_{side}"
                asm.append({"uid": m_uid, "source": "hardware", "ref_id": motor_id, "name": f"Động cơ {side}", "category": "motor", "pos_mm": [-30, round(sy * deck_w * 0.3, 1), 16], "rot_deg": [0, 0, 90 if sy > 0 else -90], "color": "#6366f1"})
                asm.append({"uid": f"ai_whl_{side}", "source": "hardware", "ref_id": wheel_id, "name": f"Bánh xe {side}", "category": "wheel", "pos_mm": [-30, round(sy * (deck_w * 0.5 + 14), 1), 32.5], "rot_deg": [0, 0, 0], "color": "#334155"})
                wires.append({"uid": f"ai_wm_{side}", "label": f"Cấp điện M{side}", "from_uid": "ai_driver", "to_uid": m_uid, "wire_type": "power", "color": "#f97316"})
            if "caster_wheel_25mm" in reg:
                asm.append({"uid": "ai_caster", "source": "hardware", "ref_id": "caster_wheel_25mm", "name": "Bánh đa hướng trước", "category": "wheel", "pos_mm": [round(deck_l * 0.36, 1), 0, 14.5], "rot_deg": [0, 0, 0], "color": "#94a3b8"})

        if has_lidar and "rplidar_a1" in reg:
            asm.append({"uid": "ai_lidar", "source": "hardware", "ref_id": "rplidar_a1", "name": reg["rplidar_a1"]["name"], "category": "sensor", "pos_mm": [10, 0, 74], "rot_deg": [0, 0, 0], "color": "#06b6d4"})
            wires.append({"uid": "ai_w_lidar", "label": "UART LiDAR", "from_uid": "ai_board", "to_uid": "ai_lidar", "wire_type": "i2c", "color": "#38bdf8"})
        if ("siêu âm" in prompt_l or "hc-sr04" in prompt_l or "hcsr04" in prompt_l or not has_lidar) and "hcsr04_ultrasonic" in reg:
            asm.append({"uid": "ai_ultra", "source": "hardware", "ref_id": "hcsr04_ultrasonic", "name": reg["hcsr04_ultrasonic"]["name"], "category": "sensor", "pos_mm": [round(deck_l * 0.48, 1), 0, 44], "rot_deg": [0, 0, -90], "color": "#06b6d4"})
            wires.append({"uid": "ai_w_ultra", "label": "Trig/Echo", "from_uid": "ai_board", "to_uid": "ai_ultra", "wire_type": "signal", "color": "#38bdf8"})

        return {
            "summary": f"Đã tạo cụm {'Rover 4 bánh Mecanum' if is_mecanum else 'Rover 2 bánh vi sai'} gồm khung B-Rep {deck_l:.0f}x{deck_w:.0f} mm, mạch {board_id}, động cơ {motor_id}, pin {batt_id} và {len(wires)} đường dây.",
            "design_notes": [
                "Khung đáy có rãnh luồn dây ở giữa và 4 lỗ M3 chuẩn ở 4 góc.",
                f"Hệ dẫn động dùng {motor_id} + {driver_id} + pin {batt_id}.",
                "Bạn có thể kéo thả, phân rã 3D hoặc cắt mặt cắt 1/4 ngay trong Tab 3.",
            ],
            "target_tab": "assembly_3d",
            "apply_mode": "replace_project",
            "project_name": "ai_rover_mecanum" if is_mecanum else "ai_rover_slam",
            "parts": [base_part],
            "assemblyItems": asm,
            "assemblyWires": wires,
        }

    # ---------- 3) Single Parametric Part (Tab 1 & Tab 2) ----------
    # Archetype A: Curved Robot Shell / Dome / Loft
    if any(k in prompt_l for k in ["loft", "vỏ đầu", "vòm", "dome", "hình cong", "mũ"]):
        dims = _parse_triplet_dims(prompt_l)
        L, W, H = dims if dims else (96.0, 72.0, 44.0)
        part = {
            "id": "ai_curved_shell",
            "name": "Vỏ cong khí động học (Loft + Shell)",
            "color": "#8b5cf6",
            "materialId": mat_id,
            "process": proc,
            "infill": 0.35,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [],
            "features": [
                {
                    "id": "fl_loft",
                    "name": "Chuyển tiếp cong (Loft)",
                    "type": "loft_boss",
                    "loft_axis": "Z",
                    "ruled": False,
                    "loft_sections": [
                        {"shape": "rect", "z_mm": 0, "width_mm": L, "height_mm": W, "corner_radius_mm": min(14.0, W * 0.2)},
                        {"shape": "ellipse", "z_mm": round(H * 0.55, 1), "width_mm": round(L * 0.86, 1), "height_mm": round(W * 0.84, 1)},
                        {"shape": "ellipse", "z_mm": round(H, 1), "width_mm": round(L * 0.48, 1), "height_mm": round(W * 0.45, 1)},
                    ],
                },
                {"id": "fl_shell", "name": f"Rút rỗng thành {wall_t:.1f} mm", "type": "shell", "wall_thickness_mm": wall_t, "opening": "bottom"},
            ],
        }
        if "tách" in prompt_l or "split" in prompt_l:
            part["features"].append({"id": "fl_split", "name": "Tách nửa trên", "type": "split_body", "plane": "XY", "z_offset_mm": round(H * 0.4, 1), "keep": "positive"})
        return {
            "summary": f"Đã tạo vỏ cong robot (Loft + Shell) kích thước nền {L:.0f}x{W:.0f} mm, cao {H:.0f} mm, thành {wall_t:.1f} mm.",
            "design_notes": [
                "Dùng lệnh Loft 3 tiết diện chuyển tiếp mượt từ đáy bo góc lên đỉnh elip.",
                f"Đã rút rỗng thành {wall_t:.1f} mm mở mặt đáy để úp lên khung.",
            ],
            "target_tab": "solid_3d",
            "apply_mode": "replace_project",
            "project_name": "ai_curved_shell",
            "parts": [part],
            "assemblyItems": [],
            "assemblyWires": [],
        }

    # Archetype B: L-Bracket / Motor Mount
    if any(k in prompt_l for k in ["giá đỡ", "gá ", "bracket", "nema17", "gá motor", "gá động cơ"]):
        dims = _parse_triplet_dims(prompt_l)
        is_nema = "nema" in prompt_l
        base_w = dims[0] if dims else (52.0 if is_nema else 70.0)
        base_d = dims[1] if dims else (54.0 if is_nema else 50.0)
        wall_h = dims[2] if dims else (50.0 if is_nema else 42.0)
        t = 5.0
        hole_pitch = 31.0 if is_nema else min(base_w * 0.5, 36.0)
        bore_r = 11.5 if is_nema else 8.0
        part = {
            "id": "ai_motor_bracket",
            "name": "Giá đỡ động cơ chữ L" + (" NEMA17" if is_nema else ""),
            "color": "#10b981",
            "materialId": mat_id,
            "process": proc,
            "infill": 0.65,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_brk_base",
                    "name": "Chân đế chữ L",
                    "plane": "XY",
                    "entities": [
                        {"id": "eb1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": base_w, "height": base_d, "corner_radius": 5},
                        {"id": "eb2", "type": "slot", "op": "cut", "x": round(-base_w * 0.25, 1), "y": round(-base_d * 0.22, 1), "length": 14, "height": 4.4, "rotation_deg": 0},
                        {"id": "eb3", "type": "slot", "op": "cut", "x": round(base_w * 0.25, 1), "y": round(-base_d * 0.22, 1), "length": 14, "height": 4.4, "rotation_deg": 0},
                    ],
                },
                {
                    "id": "sk_brk_wall",
                    "name": "Thành đứng bắt động cơ",
                    "plane": "CUSTOM",
                    "entities": [
                        {"id": "ew1", "type": "rect", "op": "add", "x": 0, "y": round(wall_h / 2.0, 1), "width": base_w, "height": wall_h, "corner_radius": 4},
                        {"id": "ew_bore", "type": "circle", "op": "cut", "x": 0, "y": round(wall_h * 0.56, 1), "radius": bore_r},
                        {"id": "ew_m1", "type": "iso_hole", "op": "cut", "x": round(-hole_pitch / 2, 1), "y": round(wall_h * 0.56 - hole_pitch / 2, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "ew_m2", "type": "iso_hole", "op": "cut", "x": round(hole_pitch / 2, 1), "y": round(wall_h * 0.56 - hole_pitch / 2, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "ew_m3", "type": "iso_hole", "op": "cut", "x": round(hole_pitch / 2, 1), "y": round(wall_h * 0.56 + hole_pitch / 2, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                        {"id": "ew_m4", "type": "iso_hole", "op": "cut", "x": round(-hole_pitch / 2, 1), "y": round(wall_h * 0.56 + hole_pitch / 2, 1), "thread_size": "M3", "hole_fit": "clearance_normal"},
                    ],
                },
            ],
            "features": [
                {"id": "fb1", "name": "Đùn chân đế (5 mm)", "type": "extrude_boss", "sketch_id": "sk_brk_base", "plane": "XY", "height_mm": t, "z_offset_mm": 0, "apply_sketch_cuts": True},
                {
                    "id": "fb2",
                    "name": "Đùn thành đứng (5 mm)",
                    "type": "extrude_boss",
                    "sketch_id": "sk_brk_wall",
                    "plane": "CUSTOM",
                    "custom_origin": [0, round(base_d / 2.0 - t, 1), t],
                    "custom_normal": [0, 1, 0],
                    "height_mm": t,
                    "z_offset_mm": 0,
                    "apply_sketch_cuts": True,
                },
            ],
        }
        return {
            "summary": f"Đã tạo giá đỡ chữ L {base_w:.0f}x{base_d:.0f}x{wall_h:.0f} mm kèm rãnh căn chỉnh và lỗ bắt động cơ.",
            "design_notes": [
                "Chân đế có 2 rãnh trượt slot giúp căn chỉnh vị trí lắp linh hoạt.",
                f"Mặt đứng khoan lỗ tâm D{bore_r * 2:.0f} mm và 4 lỗ M3 theo pitch {hole_pitch:.0f} mm.",
            ],
            "target_tab": "solid_3d",
            "apply_mode": "replace_project",
            "project_name": "ai_motor_bracket",
            "parts": [part],
            "assemblyItems": [],
            "assemblyWires": [],
        }

    # Archetype B2: Leadscrew / Shaft + Flanged Nut (T8 / Tr12)
    if any(k in prompt_l for k in ["vít me", "vit me", "leadscrew", "lead screw", "trục vít", "truc vit"]):
        dia_m = re.search(r"\b(?:t|tr|phi|ø|d\s*=)\s*(\d+(?:\.\d+)?)\b", prompt_l)
        major_d = max(6.0, min(24.0, float(dia_m.group(1)))) if dia_m else 8.0
        len_m = re.search(r"(?:dài|length|l\s*=)\s*(\d+(?:\.\d+)?)", prompt_l)
        total_len = max(40.0, min(320.0, float(len_m.group(1)))) if len_m else 120.0
        r_maj = major_d / 2.0
        r_min = max(2.2, r_maj - 0.9)
        r_jrn = max(2.0, r_maj - 1.0)
        # Compact stepped profile + 6 clean trapezoidal rib bands revolved 360 deg around Z
        z_start = 10.0
        z_end = total_len - 10.0
        pts: list[list[float]] = [[0.0, 0.0], [round(r_jrn, 2), 0.0], [round(r_jrn, 2), z_start]]
        rib_count = 8
        step = (z_end - z_start) / rib_count
        for i in range(rib_count):
            za = z_start + i * step
            pts.append([round(r_maj, 2), round(za + step * 0.15, 2)])
            pts.append([round(r_maj, 2), round(za + step * 0.55, 2)])
            pts.append([round(r_min, 2), round(za + step * 0.72, 2)])
            pts.append([round(r_min, 2), round(za + step * 0.96, 2)])
        pts.extend([[round(r_jrn, 2), z_end], [round(r_jrn, 2), total_len], [0.0, total_len]])

        shaft_part = {
            "id": "ai_leadscrew_shaft",
            "name": f"Trục vít me T{major_d:.0f} dài {total_len:.0f} mm",
            "color": "#94a3b8",
            "materialId": "Stainless_Steel_304" if "Stainless_Steel_304" in materials else mat_id,
            "process": "cnc_3axis",
            "infill": 1.0,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_ls_profile",
                    "name": "Biên dạng xoay trục vít me",
                    "plane": "XZ",
                    "entities": [{"id": "e_ls_poly", "type": "polygon", "op": "add", "points": pts}],
                }
            ],
            "features": [
                {
                    "id": "f_ls_rev",
                    "name": f"Xoay tròn trục vít me T{major_d:.0f}",
                    "type": "revolve_boss",
                    "sketch_id": "sk_ls_profile",
                    "angle_deg": 360,
                    "revolve_axis": "Z",
                }
            ],
        }
        flange_r = max(11.0, r_maj + 7.0)
        pcd_r = max(8.0, (flange_r + r_maj + 1.5) / 2.0)
        nut_part = {
            "id": "ai_leadscrew_nut",
            "name": f"Đai ốc mặt bích T{major_d:.0f}",
            "color": "#f59e0b",
            "materialId": "Aluminum_6061_T6" if "Aluminum_6061_T6" in materials else mat_id,
            "process": "cnc_3axis",
            "infill": 1.0,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_nut_flange",
                    "name": "Mặt bích đai ốc",
                    "plane": "XY",
                    "entities": [
                        {"id": "en_out", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": round(flange_r, 1)},
                        {"id": "en_bore", "type": "circle", "op": "cut", "x": 0, "y": 0, "radius": round(r_maj + 0.15, 2)},
                    ],
                },
                {
                    "id": "sk_nut_boss",
                    "name": "Cổ đai ốc",
                    "plane": "XY",
                    "entities": [
                        {"id": "eb_out", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": round(r_maj + 2.4, 1)},
                        {"id": "eb_bore", "type": "circle", "op": "cut", "x": 0, "y": 0, "radius": round(r_maj + 0.15, 2)},
                    ],
                },
            ],
            "features": [
                {"id": "fn_1", "name": "Đùn mặt bích (3.5 mm)", "type": "extrude_boss", "sketch_id": "sk_nut_flange", "plane": "XY", "height_mm": 3.5, "z_offset_mm": 0, "apply_sketch_cuts": True},
                {"id": "fn_2", "name": "Đùn cổ đai ốc (10 mm)", "type": "extrude_boss", "sketch_id": "sk_nut_boss", "plane": "XY", "height_mm": 10.0, "z_offset_mm": 3.5, "apply_sketch_cuts": True},
                {
                    "id": "fn_3",
                    "name": "4 lỗ bắt M3 trên mặt bích",
                    "type": "hole_wizard",
                    "thread_size": "M3",
                    "hole_fit": "clearance_normal",
                    "face": "top",
                    "through_all": True,
                    "points": [
                        [round(pcd_r, 1), 0],
                        [round(-pcd_r, 1), 0],
                        [0, round(pcd_r, 1)],
                        [0, round(-pcd_r, 1)],
                    ],
                },
            ],
        }
        return {
            "summary": f"Đã tạo bộ vít me T{major_d:.0f} dài {total_len:.0f} mm kèm đai ốc mặt bích 4 lỗ M3.",
            "design_notes": [
                f"Trục vít me dùng revolve_boss quanh trục Z có ngõng bạc đạn hai đầu (D{r_jrn * 2:.1f} mm).",
                f"Đai ốc mặt bích Ø{flange_r * 2:.0f} mm có 4 lỗ M3 để bắt vào cụm trượt.",
            ],
            "target_tab": "assembly_3d",
            "apply_mode": "replace_project",
            "project_name": f"ai_leadscrew_t{major_d:.0f}",
            "parts": [shaft_part, nut_part],
            "assemblyItems": [
                {"uid": "ai_ls_shaft_asm", "source": "custom_part", "ref_id": "ai_leadscrew_shaft", "name": shaft_part["name"], "category": "custom_part", "pos_mm": [0, 0, 0], "rot_deg": [0, 0, 0], "color": "#94a3b8"},
                {"uid": "ai_ls_nut_asm", "source": "custom_part", "ref_id": "ai_leadscrew_nut", "name": nut_part["name"], "category": "custom_part", "pos_mm": [0, 0, round(total_len * 0.45, 1)], "rot_deg": [0, 0, 0], "color": "#f59e0b"},
            ],
            "assemblyWires": [],
        }

    # Archetype C: Pulley / Hub / Flange
    if any(k in prompt_l for k in ["puly", "pulley", "hub", "mặt bích", "flange", "bánh xe", "revolve"]):
        outer_r = 26.0
        dm = re.search(r"(?:phi|ø|d\s*=)\s*(\d+(?:\.\d+)?)", prompt_l)
        if dm:
            outer_r = max(10.0, min(90.0, float(dm.group(1)) / 2.0))
        part = {
            "id": "ai_hub_flange",
            "name": f"Mặt bích / Hub D{outer_r * 2:.0f} mm",
            "color": "#f59e0b",
            "materialId": mat_id,
            "process": proc,
            "infill": 0.7,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_hub",
                    "name": "Biên dạng mặt bích",
                    "plane": "XY",
                    "entities": [
                        {"id": "eh_out", "type": "circle", "op": "add", "x": 0, "y": 0, "radius": round(outer_r, 1)},
                        {"id": "eh_bore", "type": "circle", "op": "cut", "x": 0, "y": 0, "radius": round(max(2.5, outer_r * 0.22), 1)},
                    ],
                }
            ],
            "features": [
                {"id": "fh1", "name": "Đùn mặt bích (12 mm)", "type": "extrude_boss", "sketch_id": "sk_hub", "plane": "XY", "height_mm": 12, "z_offset_mm": 0, "apply_sketch_cuts": True},
                {
                    "id": "fh2",
                    "name": f"4 lỗ bắt vít {thread}",
                    "type": "hole_wizard",
                    "thread_size": thread,
                    "hole_fit": "clearance_normal",
                    "face": "top",
                    "through_all": True,
                    "points": [
                        [round(outer_r * 0.62, 1), 0],
                        [round(-outer_r * 0.62, 1), 0],
                        [0, round(outer_r * 0.62, 1)],
                        [0, round(-outer_r * 0.62, 1)],
                    ],
                },
                {"id": "fh3", "name": "Vát mép 1.0 mm", "type": "chamfer", "distance_mm": 1.0, "edges": "top"},
            ],
        }
        return {
            "summary": f"Đã tạo mặt bích / hub D{outer_r * 2:.0f} mm dày 12 mm với lỗ trục và 4 lỗ {thread}.",
            "design_notes": [
                "Lỗ trục trung tâm tự cân tỉ lệ theo đường kính ngoài.",
                f"4 lỗ bắt vít {thread} phân bố đối xứng trên vòng chia.",
            ],
            "target_tab": "solid_3d",
            "apply_mode": "replace_project",
            "project_name": "ai_hub_flange",
            "parts": [part],
            "assemblyItems": [],
            "assemblyWires": [],
        }

    # Archetype D: Electronic Enclosure / Case (Default rich box)
    board_id = _detect_board_id(prompt_l, reg)
    dims = _parse_triplet_dims(prompt_l)
    if dims:
        L, W, H = dims
    elif board_id and board_id in reg:
        bd_d = reg[board_id].get("dimensions_mm") or {}
        L = max(65.0, float(bd_d.get("length", 60.0)) + 22.0)
        W = max(40.0, float(bd_d.get("width", 30.0)) + 18.0)
        H = max(24.0, float(bd_d.get("height", 13.0)) + 13.0)
    else:
        pair = _parse_pair_dims(prompt_l)
        if pair:
            L, W = pair
            H = 6.0 if ("tấm" in prompt_l or "plate" in prompt_l) else 26.0
        else:
            L, W, H = (96.0, 68.0, 28.0)

    is_plate = ("tấm" in prompt_l or "plate" in prompt_l) and not any(k in prompt_l for k in ["hộp", "vỏ", "case", "enclosure"])
    if is_plate:
        hole_x = max(10.0, L / 2.0 - 10.0)
        hole_y = max(10.0, W / 2.0 - 10.0)
        part = {
            "id": "ai_plate",
            "name": f"Tấm đế tham số {L:.0f}x{W:.0f}x{H:.0f} mm",
            "color": "#38bdf8",
            "materialId": mat_id,
            "process": proc,
            "infill": 0.6,
            "orientation": "XY",
            "applyTolerance": True,
            "kerfMm": 0.15,
            "nozzleMm": 0.4,
            "toolDiameterMm": 3.175,
            "sketches": [
                {
                    "id": "sk_pl",
                    "name": "Biên dạng tấm",
                    "plane": "XY",
                    "entities": [
                        {"id": "ep1", "type": "rect", "op": "add", "x": 0, "y": 0, "width": L, "height": W, "corner_radius": min(8.0, min(L, W) * 0.12)},
                        {"id": "eh1", "type": "iso_hole", "op": "cut", "x": round(-hole_x, 1), "y": round(-hole_y, 1), "thread_size": thread, "hole_fit": "clearance_normal"},
                        {"id": "eh2", "type": "iso_hole", "op": "cut", "x": round(hole_x, 1), "y": round(-hole_y, 1), "thread_size": thread, "hole_fit": "clearance_normal"},
                        {"id": "eh3", "type": "iso_hole", "op": "cut", "x": round(hole_x, 1), "y": round(hole_y, 1), "thread_size": thread, "hole_fit": "clearance_normal"},
                        {"id": "eh4", "type": "iso_hole", "op": "cut", "x": round(-hole_x, 1), "y": round(hole_y, 1), "thread_size": thread, "hole_fit": "clearance_normal"},
                    ],
                }
            ],
            "features": [
                {"id": "fp1", "name": f"Đùn tấm ({H:.1f} mm)", "type": "extrude_boss", "sketch_id": "sk_pl", "plane": "XY", "height_mm": H, "z_offset_mm": 0, "apply_sketch_cuts": True},
                {"id": "fp2", "name": "Bo mép trên (R1.0)", "type": "fillet", "radius_mm": 1.0, "edges": "top"},
            ],
        }
        return {
            "summary": f"Đã tạo tấm đế cơ khí {L:.0f}x{W:.0f}x{H:.1f} mm với 4 lỗ {thread} chuẩn ISO.",
            "design_notes": [
                "Sẵn sàng xuất file DXF cắt laser/CNC ở Tab 1 hoặc sửa lệnh 3D ở Tab 2.",
            ],
            "target_tab": "solid_3d",
            "apply_mode": "replace_project",
            "project_name": "ai_structural_plate",
            "parts": [part],
            "assemblyItems": [],
            "assemblyWires": [],
        }

    enc = _make_enclosure_part(
        part_id="ai_enclosure",
        name=f"Vỏ hộp {board_id.upper() if board_id else 'kỹ thuật'} ({L:.0f}x{W:.0f}x{H:.0f})",
        length=L,
        width=W,
        height=H,
        wall_t=wall_t,
        thread_size=thread,
        material_id=mat_id,
        process=proc,
        add_vents=("thoát nhiệt" in prompt_l or "khe" in prompt_l or "vent" in prompt_l or True),
        add_split=("tách" in prompt_l or "split" in prompt_l),
        fillet_r=_parse_radius(prompt_l, 1.5),
    )
    return {
        "summary": f"Đã tạo vỏ hộp {L:.0f}x{W:.0f}x{H:.0f} mm (thành {wall_t:.1f} mm, 4 trụ vít {thread}, khe thoát nhiệt).",
        "design_notes": [
            f"Vật liệu: {mat_id} | Quy trình: {proc}.",
            f"4 trụ vít {thread} ép nhiệt đặt sẵn ở 4 góc bên trong vỏ.",
            "Có thể chat tiếp để: bo tròn cạnh, khoét lỗ nút nhấn hoặc tách nắp trên/đế dưới.",
        ],
        "target_tab": "solid_3d",
        "apply_mode": "replace_project",
        "project_name": "ai_enclosure",
        "parts": [enc],
        "assemblyItems": [],
        "assemblyWires": [],
    }


# ---------- Normalizer & Closed-Loop OpenCascade Compiler ----------


def _clamp(val: Any, lo: float, hi: float, default: float) -> float:
    try:
        n = float(val)
        if not math.isfinite(n):
            return default
        return max(lo, min(hi, n))
    except Exception:
        return default


def _safe_id(raw: Any, fallback: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(raw or "")).strip("_")
    return s[:48] if s else fallback


def _sanitize_entity(ent: dict[str, Any], idx: int) -> dict[str, Any] | None:
    etype = str(ent.get("type", "rect")).lower().strip()
    if etype not in VALID_ENTITY_TYPES:
        return None
    op = "cut" if str(ent.get("op", "add")).lower().strip() == "cut" else "add"
    out: dict[str, Any] = {
        "id": _safe_id(ent.get("id"), f"e_{idx}"),
        "type": etype,
        "op": op,
        "x": round(_clamp(ent.get("x", 0.0), -500.0, 500.0, 0.0), 3),
        "y": round(_clamp(ent.get("y", 0.0), -500.0, 500.0, 0.0), 3),
    }
    if etype == "rect":
        out["width"] = round(_clamp(ent.get("width", 40.0), 1.0, 600.0, 40.0), 3)
        out["height"] = round(_clamp(ent.get("height", 30.0), 1.0, 600.0, 30.0), 3)
        out["corner_radius"] = round(_clamp(ent.get("corner_radius", 0.0), 0.0, 120.0, 0.0), 3)
        out["rotation_deg"] = round(_clamp(ent.get("rotation_deg", 0.0), -360.0, 360.0, 0.0), 2)
    elif etype == "circle":
        out["radius"] = round(_clamp(ent.get("radius", 10.0), 0.5, 300.0, 10.0), 3)
    elif etype == "ellipse":
        out["rx"] = round(_clamp(ent.get("rx", 16.0), 1.0, 300.0, 16.0), 3)
        out["ry"] = round(_clamp(ent.get("ry", 10.0), 1.0, 300.0, 10.0), 3)
        out["rotation_deg"] = round(_clamp(ent.get("rotation_deg", 0.0), -360.0, 360.0, 0.0), 2)
    elif etype == "regular_polygon":
        out["radius"] = round(_clamp(ent.get("radius", 14.0), 1.0, 300.0, 14.0), 3)
        out["sides"] = int(_clamp(ent.get("sides", 6), 3, 16, 6))
        out["rotation_deg"] = round(_clamp(ent.get("rotation_deg", 0.0), -360.0, 360.0, 0.0), 2)
    elif etype == "slot":
        out["length"] = round(_clamp(ent.get("length", 24.0), 2.0, 400.0, 24.0), 3)
        out["height"] = round(_clamp(ent.get("height", 6.0), 1.0, 200.0, 6.0), 3)
        out["rotation_deg"] = round(_clamp(ent.get("rotation_deg", 0.0), -360.0, 360.0, 0.0), 2)
    elif etype in ("polygon", "spline"):
        pts_raw = ent.get("points") or []
        pts = [
            [round(_clamp(p[0], -500.0, 500.0, 0.0), 3), round(_clamp(p[1], -500.0, 500.0, 0.0), 3)]
            for p in pts_raw
            if isinstance(p, (list, tuple)) and len(p) >= 2
        ]
        if len(pts) < 3:
            return None
        out["points"] = pts[:80]
    elif etype == "iso_hole":
        ts = str(ent.get("thread_size", "M3")).upper().strip()
        out["thread_size"] = ts if ts in {"M2", "M2.5", "M3", "M4", "M5", "M6", "M8"} else "M3"
        out["hole_fit"] = str(ent.get("hole_fit", "clearance_normal")).strip() or "clearance_normal"
    return out


def _sanitize_feature(feat: dict[str, Any], idx: int) -> dict[str, Any] | None:
    ftype = str(feat.get("type", "")).lower().strip()
    if ftype not in VALID_FEATURE_TYPES:
        return None
    out = dict(feat)
    out["id"] = _safe_id(feat.get("id"), f"f_{idx}")
    out["type"] = ftype
    out["name"] = str(feat.get("name") or ftype)[:80]
    if "height_mm" in out:
        out["height_mm"] = round(_clamp(out["height_mm"], 0.5, 400.0, 10.0), 3)
    if "wall_thickness_mm" in out:
        out["wall_thickness_mm"] = round(_clamp(out["wall_thickness_mm"], 0.8, 30.0, 2.2), 3)
    if "radius_mm" in out:
        out["radius_mm"] = round(_clamp(out["radius_mm"], 0.2, 60.0, 2.0), 3)
    if "distance_mm" in out:
        out["distance_mm"] = round(_clamp(out["distance_mm"], 0.2, 40.0, 1.0), 3)
    if "depth_mm" in out:
        out["depth_mm"] = round(_clamp(out["depth_mm"], 0.5, 400.0, 10.0), 3)
    if "z_offset_mm" in out:
        out["z_offset_mm"] = round(_clamp(out["z_offset_mm"], -400.0, 400.0, 0.0), 3)
    if "dome_height_mm" in out:
        out["dome_height_mm"] = round(_clamp(out["dome_height_mm"], 1.0, 150.0, 10.0), 3)
    if ftype == "pattern_3d":
        out["count"] = int(_clamp(out.get("count", 4), 2, 12, 4))
        out["count_x"] = int(_clamp(out.get("count_x", 2), 1, 8, 2))
        out["count_y"] = int(_clamp(out.get("count_y", 2), 1, 8, 2))
    return out


def normalize_and_compile_design(
    raw: dict[str, Any],
    materials: dict[str, Any],
    parts_dir: Path,
    attempts: int = 1,
    repairs_performed: int = 0,
) -> dict[str, Any]:
    """Sanitize raw AI JSON and compile every part through OpenCascade B-Rep."""
    reg = load_hardware_registry(parts_dir)
    default_mat = "PETG_Tough" if "PETG_Tough" in materials else next(iter(materials.keys()), "PLA_Standard")

    raw_parts = raw.get("parts") if isinstance(raw.get("parts"), list) else []
    sanitized_parts: list[dict[str, Any]] = []
    part_reports: list[dict[str, Any]] = []
    part_physics_by_id: dict[str, dict[str, Any]] = {}

    for p_idx, rp in enumerate(raw_parts[:8]):
        if not isinstance(rp, dict):
            continue
        pid = _safe_id(rp.get("id"), f"ai_part_{p_idx + 1}")
        pname = str(rp.get("name") or f"Chi tiết AI {p_idx + 1}")[:80]
        mat_id = str(rp.get("materialId") or rp.get("material_id") or default_mat)
        if mat_id not in materials:
            mat_id = default_mat
        proc = str(rp.get("process") or "3d_print_fdm").lower().strip()
        if proc not in VALID_PROCESSES:
            proc = _process_for_material(mat_id, materials)
        orient = str(rp.get("orientation") or "XY").upper().strip()
        if orient not in ("XY", "XZ", "YZ"):
            orient = "XY"

        sketches_out: list[dict[str, Any]] = []
        for s_idx, rs in enumerate(rp.get("sketches") or []):
            if not isinstance(rs, dict):
                continue
            sid = _safe_id(rs.get("id"), f"sk_{s_idx + 1}")
            ents = []
            for e_idx, re_item in enumerate(rs.get("entities") or []):
                if isinstance(re_item, dict):
                    se = _sanitize_entity(re_item, e_idx + 1)
                    if se:
                        ents.append(se)
            sk_obj: dict[str, Any] = {
                "id": sid,
                "name": str(rs.get("name") or f"Phác thảo {s_idx + 1}")[:64],
                "entities": ents,
            }
            if rs.get("plane") in ("XY", "XZ", "YZ", "CUSTOM"):
                sk_obj["plane"] = rs["plane"]
            if isinstance(rs.get("plane_origin"), list):
                sk_obj["plane_origin"] = rs["plane_origin"][:3]
            if isinstance(rs.get("plane_normal"), list):
                sk_obj["plane_normal"] = rs["plane_normal"][:3]
            sketches_out.append(sk_obj)

        features_out: list[dict[str, Any]] = []
        for f_idx, rf in enumerate((rp.get("features") or [])[:20]):
            if isinstance(rf, dict):
                sf = _sanitize_feature(rf, f_idx + 1)
                if sf:
                    features_out.append(sf)

        part_doc = {
            "id": pid,
            "name": pname,
            "color": str(rp.get("color") or PART_COLOR_PALETTE[p_idx % len(PART_COLOR_PALETTE)]),
            "sketches": sketches_out,
            "activeSketchId": sketches_out[0]["id"] if sketches_out else "",
            "features": features_out,
            "placedAccessories": [],
            "materialId": mat_id,
            "process": proc,
            "infill": round(_clamp(rp.get("infill", 0.4), 0.1, 1.0, 0.4), 2),
            "orientation": orient,
            "applyTolerance": bool(rp.get("applyTolerance", True)),
            "kerfMm": round(_clamp(rp.get("kerfMm", 0.15), 0.0, 2.0, 0.15), 3),
            "nozzleMm": round(_clamp(rp.get("nozzleMm", 0.4), 0.2, 1.2, 0.4), 2),
            "toolDiameterMm": round(_clamp(rp.get("toolDiameterMm", 3.175), 0.5, 16.0, 3.175), 3),
        }
        sanitized_parts.append(part_doc)

        # Compile through OpenCascade B-Rep
        mat = materials[mat_id]
        is_solid = mat.get("category") in ("metal_cnc", "sheet_cut") or proc != "3d_print_fdm"
        raw_solid, iso_holes, primary_t, feature_log = evaluate_feature_tree(
            sketches=sketches_out,
            features=features_out,
            material=mat,
            process=proc,
            apply_tolerance=part_doc["applyTolerance"],
            kerf_mm=part_doc["kerfMm"],
        )
        errors = [
            f"{entry['id']} ({entry['type']}): {entry['message']}"
            for entry in feature_log
            if entry.get("status") == "ERROR"
        ]
        ok_count = sum(1 for entry in feature_log if entry.get("status") == "OK")

        if raw_solid is not None:
            oriented = apply_print_orientation(raw_solid, orient)
            mesh_info = export_mesh_and_physics(
                oriented,
                density_g_cm3=float(mat["density_g_cm3"]),
                infill=part_doc["infill"],
                is_solid_metal=is_solid,
                calibration_mass_factor=float(mat.get("calibration_mass_factor", 1.0)),
            )
            phys = mesh_info["physics"]
            first_hole_spec = iso_holes[0]["hole_spec"] if iso_holes else None
            dfm = run_dfm_validation(
                wizard_type="custom_cad",
                params={"thickness": primary_t},
                dimensions_mm=phys["dimensions_mm"],
                material_id=mat_id,
                material=mat,
                process=proc,
                hole_spec=first_hole_spec,
                nozzle_mm=part_doc["nozzleMm"],
                kerf_mm=part_doc["kerfMm"],
                tool_diameter_mm=part_doc["toolDiameterMm"],
            )
            dfm_warnings = []
            if isinstance(dfm, dict):
                for chk in dfm.get("checks") or []:
                    if isinstance(chk, dict) and str(chk.get("status", "")).upper() in ("WARN", "WARNING", "FAIL", "ERROR"):
                        dfm_warnings.append(str(chk.get("message") or chk.get("title") or ""))
                for w in dfm.get("warnings") or []:
                    if isinstance(w, str):
                        dfm_warnings.append(w)
            part_physics_by_id[pid] = phys
            part_reports.append(
                {
                    "part_id": pid,
                    "name": pname,
                    "ok": len(errors) == 0,
                    "dims_mm": phys["dimensions_mm"],
                    "mass_g": round(float(phys["mass_kg"]) * 1000.0, 1),
                    "volume_cm3": round(float(phys["volume_cm3"]), 2),
                    "ok_features": ok_count,
                    "failed_features": len(errors),
                    "errors": errors,
                    "dfm_warnings": [w for w in dfm_warnings if w][:6],
                }
            )
        else:
            if not errors:
                errors.append("OpenCascade không sinh được khối 3D hợp lệ từ các lệnh đã cho.")
            part_reports.append(
                {
                    "part_id": pid,
                    "name": pname,
                    "ok": False,
                    "dims_mm": [0.0, 0.0, 0.0],
                    "mass_g": 0.0,
                    "volume_cm3": 0.0,
                    "ok_features": ok_count,
                    "failed_features": len(errors),
                    "errors": errors,
                    "dfm_warnings": [],
                }
            )

    # Hydrate assemblyItems safely
    valid_part_ids = {p["id"]: p for p in sanitized_parts}
    asm_out: list[dict[str, Any]] = []
    valid_uids: set[str] = set()
    for a_idx, ra in enumerate(raw.get("assemblyItems") or []):
        if not isinstance(ra, dict):
            continue
        source = "custom_part" if str(ra.get("source")) == "custom_part" else "hardware"
        ref_id = str(ra.get("ref_id") or "").strip()
        uid = _safe_id(ra.get("uid"), f"ai_asm_{a_idx + 1}")
        pos = ra.get("pos_mm") if isinstance(ra.get("pos_mm"), list) and len(ra.get("pos_mm")) >= 3 else [0, 0, 0]
        rot = ra.get("rot_deg") if isinstance(ra.get("rot_deg"), list) and len(ra.get("rot_deg")) >= 3 else [0, 0, 0]
        pos_f = [round(_clamp(pos[i], -1200.0, 1200.0, 0.0), 2) for i in range(3)]
        rot_f = [round(_clamp(rot[i], -360.0, 360.0, 0.0), 2) for i in range(3)]

        if source == "hardware":
            if ref_id not in reg:
                continue
            hw = reg[ref_id]
            dims = hw.get("dimensions_mm") or {"length": 40, "width": 30, "height": 15}
            mass_g = round(float((hw.get("physics") or {}).get("mass_kg", 0.02)) * 1000.0, 1)
            heat_w = float((hw.get("electrical_thermal") or {}).get("heat_dissipation_w", 0.0))
            price = float(hw.get("unit_price_usd", 0.0))
            asm_out.append(
                {
                    "uid": uid,
                    "source": "hardware",
                    "ref_id": ref_id,
                    "name": str(ra.get("name") or hw.get("name") or ref_id)[:80],
                    "category": str(ra.get("category") or hw.get("category") or "board"),
                    "pos_mm": pos_f,
                    "rot_deg": rot_f,
                    "dimensions_mm": {
                        "length": float(dims.get("length", 40)),
                        "width": float(dims.get("width", 30)),
                        "height": float(dims.get("height", 15)),
                    },
                    "mass_g": mass_g,
                    "heat_w": heat_w,
                    "unit_price_usd": price,
                    "color": str(ra.get("color") or "#10b981"),
                }
            )
            valid_uids.add(uid)
        else:
            if ref_id not in valid_part_ids:
                continue
            phys = part_physics_by_id.get(ref_id)
            dims_list = (phys or {}).get("dimensions_mm") or [60.0, 40.0, 5.0]
            mass_g = round(float((phys or {}).get("mass_kg", 0.02)) * 1000.0, 1)
            asm_out.append(
                {
                    "uid": uid,
                    "source": "custom_part",
                    "ref_id": ref_id,
                    "name": str(ra.get("name") or valid_part_ids[ref_id]["name"])[:80],
                    "category": "custom_part",
                    "pos_mm": pos_f,
                    "rot_deg": rot_f,
                    "dimensions_mm": {
                        "length": float(dims_list[0]),
                        "width": float(dims_list[1]),
                        "height": float(dims_list[2]),
                    },
                    "mass_g": mass_g,
                    "heat_w": 0.0,
                    "unit_price_usd": 0.0,
                    "color": str(ra.get("color") or valid_part_ids[ref_id]["color"]),
                }
            )
            valid_uids.add(uid)

    wires_out: list[dict[str, Any]] = []
    for w_idx, rw in enumerate(raw.get("assemblyWires") or []):
        if not isinstance(rw, dict):
            continue
        fuid = str(rw.get("from_uid") or "")
        tuid = str(rw.get("to_uid") or "")
        if fuid not in valid_uids or tuid not in valid_uids or fuid == tuid:
            continue
        wtype = str(rw.get("wire_type") or "signal").lower().strip()
        if wtype not in ("power", "signal", "i2c"):
            wtype = "signal"
        wires_out.append(
            {
                "uid": _safe_id(rw.get("uid"), f"ai_w_{w_idx + 1}"),
                "label": str(rw.get("label") or wtype.upper())[:48],
                "from_uid": fuid,
                "to_uid": tuid,
                "wire_type": wtype,
                "color": str(rw.get("color") or ("#ef4444" if wtype == "power" else "#38bdf8")),
            }
        )

    target_tab = str(raw.get("target_tab") or ("assembly_3d" if asm_out else "solid_3d")).strip()
    if target_tab not in VALID_TARGET_TABS:
        target_tab = "assembly_3d" if asm_out else "solid_3d"
    apply_mode = str(raw.get("apply_mode") or "replace_project").strip()
    if apply_mode not in VALID_APPLY_MODES:
        apply_mode = "replace_project"

    design_notes = [str(n)[:240] for n in (raw.get("design_notes") or []) if isinstance(n, str)][:8]
    all_ok = len(part_reports) > 0 and all(pr["ok"] for pr in part_reports)

    return {
        "summary": str(raw.get("summary") or "Đã sinh thiết kế tham số RoboCAD.")[:400],
        "design_notes": design_notes,
        "target_tab": target_tab,
        "apply_mode": apply_mode,
        "project_name": _safe_id(raw.get("project_name"), "ai_design"),
        "parts": sanitized_parts,
        "assemblyItems": asm_out,
        "assemblyWires": wires_out,
        "compile_report": {
            "all_ok": all_ok,
            "attempts": attempts,
            "repairs_performed": repairs_performed,
            "parts": part_reports,
            "assembly_count": len(asm_out),
            "wire_count": len(wires_out),
        },
    }


def generate_or_edit_design(
    prompt: str,
    cfg: dict[str, Any],
    materials: dict[str, Any],
    parts_dir: Path,
    mode: str = "auto",
    history: list[dict[str, str]] | None = None,
    current_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate or iteratively edit a RoboCAD design with closed-loop OpenCascade self-healing."""
    clean_prompt = (prompt or "").strip()
    if not clean_prompt:
        raise ValueError("Hãy nhập mô tả sản phẩm hoặc yêu cầu chỉnh sửa.")

    provider = str(cfg.get("provider") or "gemini").strip().lower()
    model_used = str(cfg.get("model") or PROVIDER_PRESETS.get(provider, {}).get("default_model", ""))
    max_repairs = max(0, min(4, int(cfg.get("max_repair_attempts", 2))))

    if provider == "offline":
        raw = _synthesize_offline_design(
            prompt=clean_prompt,
            mode=mode,
            current_context=current_context,
            materials=materials,
            parts_dir=parts_dir,
        )
        result = normalize_and_compile_design(
            raw=raw,
            materials=materials,
            parts_dir=parts_dir,
            attempts=1,
            repairs_performed=0,
        )
        result["provider_used"] = "offline"
        result["model_used"] = "robocad-parametric-v1"
        return result

    system_prompt = build_system_prompt(materials=materials, parts_dir=parts_dir)
    ctx_snippet = ""
    if current_context and isinstance(current_context, dict):
        active_part = current_context.get("active_part")
        if isinstance(active_part, dict):
            compact_part = {
                k: active_part.get(k)
                for k in ("id", "name", "materialId", "process", "orientation", "sketches", "features")
                if k in active_part
            }
            ctx_snippet = (
                f"\n\nCURRENT PROJECT CONTEXT (mode={mode}):\n"
                f"active_part_dims_mm: {current_context.get('active_part_dims_mm')}\n"
                f"active_part_json: {json.dumps(compact_part, ensure_ascii=False)[:6000]}\n"
                f"assembly_count: {current_context.get('assembly_count', 0)}\n"
            )

    messages: list[dict[str, str]] = []
    for h in (history or [])[-6:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant") and h.get("content"):
            messages.append({"role": h["role"], "content": str(h["content"])[:2000]})

    user_content = f"Requested mode: {mode}\nUser request: {clean_prompt}{ctx_snippet}"
    messages.append({"role": "user", "content": user_content})

    attempts = 0
    repairs = 0
    last_result: dict[str, Any] | None = None

    while attempts <= max_repairs:
        attempts += 1
        raw_json = _call_llm_json(cfg=cfg, system_prompt=system_prompt, messages=messages)
        result = normalize_and_compile_design(
            raw=raw_json,
            materials=materials,
            parts_dir=parts_dir,
            attempts=attempts,
            repairs_performed=repairs,
        )
        last_result = result
        if result["compile_report"]["all_ok"]:
            break
        if attempts > max_repairs:
            break

        # Closed-loop repair: feed OpenCascade errors & dims back to the LLM
        err_lines: list[str] = []
        for pr in result["compile_report"]["parts"]:
            if not pr["ok"] or pr["errors"]:
                err_lines.append(
                    f"Part '{pr['part_id']}' ({pr['name']}) dims={pr['dims_mm']}: "
                    + "; ".join(pr["errors"])
                )
        if not err_lines:
            break
        repairs += 1
        messages.append({"role": "assistant", "content": json.dumps(raw_json, ensure_ascii=False)[:7000]})
        messages.append(
            {
                "role": "user",
                "content": (
                    "OpenCascade B-Rep compilation FAILED on the previous JSON. "
                    "Fix ALL errors below while preserving the user's design intent, "
                    "and return the complete corrected JSON object only.\nErrors:\n"
                    + "\n".join(err_lines)
                ),
            }
        )
        print(f"[WARN] AI Co-Pilot repair attempt {repairs}/{max_repairs}: {err_lines}")

    assert last_result is not None
    last_result["provider_used"] = provider
    last_result["model_used"] = model_used
    return last_result
