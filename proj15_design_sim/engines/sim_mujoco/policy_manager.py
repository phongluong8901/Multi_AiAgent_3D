"""External Colab Locomotion Policy Manager (.onnx / .npz / .json).

Stores uploaded policies inside `workspace/policies/` alongside a `.meta.json`
descriptor so Tab 4 (MuJoCo 4-Block Sim) and the 1-Prompt AI 7-Tab Pipeline can
list, inspect, attach, and delete externally trained locomotion policies.
"""

from __future__ import annotations

import base64
import datetime
import json
import re
from pathlib import Path
from typing import Any

import numpy as np

ALLOWED_POLICY_EXTS = {".onnx", ".npz", ".json"}
MAX_POLICY_BYTES = 50 * 1024 * 1024  # 50 MB


def _safe_policy_id(raw: str) -> str:
    stem = Path(raw).stem if raw else "policy"
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem.strip()).strip("_").lower()
    return cleaned[:48] if cleaned else f"policy_{int(datetime.datetime.now().timestamp())}"


def _is_onnxruntime_available() -> bool:
    try:
        import importlib.util

        return importlib.util.find_spec("onnxruntime") is not None
    except Exception:
        return False


def inspect_policy_file(file_path: Path) -> dict[str, Any]:
    """Inspect .onnx, .npz, or .json policy file for obs/act dims and runtime readiness."""
    ext = file_path.suffix.lower()
    size_bytes = file_path.stat().st_size if file_path.exists() else 0
    info: dict[str, Any] = {
        "format": ext.lstrip("."),
        "size_bytes": size_bytes,
        "obs_dim": None,
        "act_dim": None,
        "input_name": None,
        "output_name": None,
        "runtime_ready": False,
        "runtime_backend": "none",
        "warning": "",
    }

    if ext == ".onnx":
        if not _is_onnxruntime_available():
            info["runtime_backend"] = "onnxruntime_missing"
            info["warning"] = (
                "Chưa cài onnxruntime trong engines/.venv — chạy "
                "`engines\\.venv\\Scripts\\pip.exe install onnxruntime` "
                "hoặc xuất file trọng số .npz / .json từ Colab."
            )
            return info
        try:
            import onnxruntime as ort  # type: ignore

            sess = ort.InferenceSession(str(file_path), providers=["CPUExecutionProvider"])
            inp = sess.get_inputs()[0]
            out = sess.get_outputs()[0]
            obs_dim = int(inp.shape[-1]) if inp.shape and isinstance(inp.shape[-1], int) else None
            act_dim = int(out.shape[-1]) if out.shape and isinstance(out.shape[-1], int) else None
            info["obs_dim"] = obs_dim
            info["act_dim"] = act_dim
            info["input_name"] = inp.name
            info["output_name"] = out.name
            info["runtime_ready"] = True
            info["runtime_backend"] = "onnxruntime"
        except Exception as exc:
            info["warning"] = f"Không nạp được file ONNX bằng onnxruntime: {exc}"
        return info

    if ext == ".npz":
        try:
            with np.load(str(file_path), allow_pickle=False) as data:
                keys = list(data.files)
                w_keys = sorted(
                    [k for k in keys if re.fullmatch(r"w\d+", k.lower())],
                    key=lambda k: int(k[1:]),
                )
                if not w_keys:
                    info["warning"] = "File .npz thiếu các mảng trọng số w0, b0, w1, b1..."
                    return info
                w0 = np.asarray(data[w_keys[0]])
                w_last = np.asarray(data[w_keys[-1]])
                if w0.ndim != 2 or w_last.ndim != 2:
                    info["warning"] = "Trọng số MLP trong .npz phải là ma trận 2 chiều (in, out)."
                    return info
                info["obs_dim"] = int(w0.shape[0])
                info["act_dim"] = int(w_last.shape[1])
                info["runtime_ready"] = True
                info["runtime_backend"] = "numpy_mlp"
                if "action_scale" in keys:
                    info["detected_action_scale"] = float(np.asarray(data["action_scale"]).reshape(-1)[0])
                if "control_hz" in keys:
                    info["detected_control_hz"] = float(np.asarray(data["control_hz"]).reshape(-1)[0])
        except Exception as exc:
            info["warning"] = f"Lỗi đọc file .npz: {exc}"
        return info

    if ext == ".json":
        try:
            raw = json.loads(file_path.read_text(encoding="utf-8"))
            layers = raw.get("layers") if isinstance(raw, dict) else None
            if not isinstance(layers, list) or len(layers) == 0:
                info["warning"] = "File .json cần khóa 'layers' chứa mảng các lớp {'w', 'b', 'act'}."
                return info
            w0 = np.asarray(layers[0]["w"], dtype=np.float32)
            w_last = np.asarray(layers[-1]["w"], dtype=np.float32)
            info["obs_dim"] = int(raw.get("obs_dim") or w0.shape[0])
            info["act_dim"] = int(raw.get("act_dim") or w_last.shape[1])
            info["runtime_ready"] = True
            info["runtime_backend"] = "json_mlp"
            if "action_scale" in raw:
                info["detected_action_scale"] = float(raw["action_scale"])
            if "control_hz" in raw:
                info["detected_control_hz"] = float(raw["control_hz"])
            if "obs_mode" in raw:
                info["detected_obs_mode"] = str(raw["obs_mode"])
        except Exception as exc:
            info["warning"] = f"Lỗi đọc file .json policy: {exc}"
        return info

    info["warning"] = f"Định dạng không hỗ trợ: {ext}"
    return info


def save_uploaded_policy(
    policies_dir: Path,
    filename: str,
    content_base64: str,
    config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Decode base64 policy payload, inspect it, and persist file + .meta.json."""
    policies_dir.mkdir(parents=True, exist_ok=True)
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_POLICY_EXTS:
        raise ValueError("Chỉ hỗ trợ nạp locomotion policy định dạng .onnx, .npz hoặc .json.")

    b64_clean = (content_base64 or "").strip()
    if "," in b64_clean and b64_clean.lower().startswith("data:"):
        b64_clean = b64_clean.split(",", 1)[1]
    raw_bytes = base64.b64decode(b64_clean)
    if len(raw_bytes) == 0:
        raise ValueError("Nội dung file policy rỗng.")
    if len(raw_bytes) > MAX_POLICY_BYTES:
        raise ValueError("Kích thước file policy vượt quá giới hạn 50 MB.")

    cfg = config or {}
    base_id = _safe_policy_id(str(cfg.get("name") or filename))
    pid = base_id
    # Avoid accidental overwrite only when a different format shares the same id
    counter = 1
    while (policies_dir / f"{pid}.meta.json").exists():
        existing_meta = load_policy_meta(policies_dir, pid)
        if existing_meta and existing_meta.get("filename") == Path(filename).name:
            break
        counter += 1
        pid = f"{base_id}_{counter}"

    file_path = policies_dir / f"{pid}{ext}"
    file_path.write_bytes(raw_bytes)

    inspected = inspect_policy_file(file_path)
    action_scale = float(cfg.get("action_scale") or inspected.get("detected_action_scale") or 0.25)
    control_hz = float(cfg.get("control_hz") or inspected.get("detected_control_hz") or 50.0)
    obs_mode = str(cfg.get("obs_mode") or inspected.get("detected_obs_mode") or "auto")
    default_pose_offset = cfg.get("default_pose_offset")

    meta: dict[str, Any] = {
        "id": pid,
        "name": str(cfg.get("name") or Path(filename).stem)[:80],
        "filename": Path(filename).name,
        "format": inspected["format"],
        "path": str(file_path),
        "size_bytes": inspected["size_bytes"],
        "obs_dim": inspected["obs_dim"],
        "act_dim": inspected["act_dim"],
        "runtime_ready": bool(inspected["runtime_ready"]),
        "runtime_backend": inspected["runtime_backend"],
        "action_scale": max(0.01, min(2.0, action_scale)),
        "control_hz": max(5.0, min(250.0, control_hz)),
        "obs_mode": obs_mode,
        "default_pose_offset": default_pose_offset if isinstance(default_pose_offset, list) else None,
        "created_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "warning": inspected.get("warning", ""),
    }

    meta_path = policies_dir / f"{pid}.meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    return meta


def load_policy_meta(
    policies_dir: Path,
    policy_id: str,
    builtin_dir: Path | None = None,
) -> dict[str, Any] | None:
    safe_id = _safe_policy_id(policy_id)
    search_dirs: list[tuple[Path, bool]] = [(policies_dir, False)]
    if builtin_dir is not None:
        search_dirs.append((builtin_dir, True))

    for d, is_builtin in search_dirs:
        meta_path = d / f"{safe_id}.meta.json"
        if not meta_path.is_file():
            continue
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            fpath = Path(str(meta.get("path") or ""))
            if not fpath.is_file():
                continue
            meta.setdefault("builtin", is_builtin)
            # Re-check runtime availability live in case onnxruntime was installed after upload
            if meta.get("format") == "onnx" and not meta.get("runtime_ready") and _is_onnxruntime_available():
                fresh = inspect_policy_file(fpath)
                meta.update(
                    {
                        "obs_dim": fresh["obs_dim"],
                        "act_dim": fresh["act_dim"],
                        "runtime_ready": fresh["runtime_ready"],
                        "runtime_backend": fresh["runtime_backend"],
                        "warning": fresh.get("warning", ""),
                    }
                )
                meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
            return meta
        except Exception:
            continue
    return None


def list_uploaded_policies(
    policies_dir: Path,
    builtin_dir: Path | None = None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    # User-uploaded policies first
    if policies_dir.is_dir():
        for mp in sorted(policies_dir.glob("*.meta.json"), key=lambda p: p.stat().st_mtime, reverse=True):
            pid = mp.name.replace(".meta.json", "")
            meta = load_policy_meta(policies_dir, pid)
            if meta is not None:
                meta["builtin"] = False
                out.append(meta)
                seen.add(meta["id"])
    # Built-in real ONNX Policy Zoo
    if builtin_dir is not None and builtin_dir.is_dir():
        for mp in sorted(builtin_dir.glob("*.meta.json")):
            pid = mp.name.replace(".meta.json", "")
            if pid in seen:
                continue
            meta = load_policy_meta(policies_dir, pid, builtin_dir=builtin_dir)
            if meta is not None:
                meta["builtin"] = True
                out.append(meta)
                seen.add(meta["id"])
    return out


def delete_uploaded_policy(policies_dir: Path, policy_id: str) -> bool:
    safe_id = _safe_policy_id(policy_id)
    meta = load_policy_meta(policies_dir, safe_id)
    meta_path = policies_dir / f"{safe_id}.meta.json"
    if meta is not None and meta.get("builtin"):
        return False
    deleted = False
    if meta is not None:
        fpath = Path(str(meta.get("path") or ""))
        if fpath.is_file():
            fpath.unlink(missing_ok=True)
            deleted = True
    if meta_path.is_file():
        meta_path.unlink(missing_ok=True)
        deleted = True
    return deleted
