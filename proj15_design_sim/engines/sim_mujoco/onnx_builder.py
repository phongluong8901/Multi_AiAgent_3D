"""Pure-Python ONNX IR v8 / Opset 13 Protobuf Serializer & Built-in Locomotion Policy Zoo.

Builds standards-compliant binary `.onnx` MLP / linear-control graphs (`MatMul -> Add -> Act -> Clip`)
without requiring `torch` or the `onnx` Python package, and verifies every generated model
immediately via `onnxruntime.InferenceSession`.
"""

from __future__ import annotations

import datetime
import json
import math
from pathlib import Path
from typing import Any

import numpy as np


# ---------- Minimal Protobuf Wire-Format Encoder (ONNX Spec) ----------


def _varint(val: int) -> bytes:
    if val < 0:
        val &= (1 << 64) - 1
    out = bytearray()
    while True:
        b = val & 0x7F
        val >>= 7
        if val:
            out.append(b | 0x80)
        else:
            out.append(b)
            break
    return bytes(out)


def _tag(field_num: int, wire_type: int) -> bytes:
    return _varint((field_num << 3) | wire_type)


def _bytes_field(field_num: int, data: bytes) -> bytes:
    return _tag(field_num, 2) + _varint(len(data)) + data


def _str_field(field_num: int, text: str) -> bytes:
    return _bytes_field(field_num, text.encode("utf-8"))


def _int64_field(field_num: int, val: int) -> bytes:
    return _tag(field_num, 0) + _varint(val)


def _tensor_proto_float(name: str, arr: np.ndarray) -> bytes:
    """Serialize float32 NumPy array as onnx.TensorProto using raw_data (field 9)."""
    a = np.ascontiguousarray(arr, dtype=np.float32)
    parts: list[bytes] = []
    for d in a.shape:
        parts.append(_int64_field(1, int(d)))  # dims
    parts.append(_int64_field(2, 1))  # data_type = FLOAT (1)
    parts.append(_str_field(8, name))  # name
    parts.append(_bytes_field(9, a.tobytes()))  # raw_data
    return b"".join(parts)


def _tensor_value_info(name: str, shape: list[int]) -> bytes:
    """Serialize onnx.ValueInfoProto for float32 tensor with fixed shape."""
    dim_msgs = b"".join(_bytes_field(1, _int64_field(1, int(d))) for d in shape)
    shape_proto = dim_msgs
    tensor_type = _int64_field(1, 1) + _bytes_field(2, shape_proto)  # elem_type = FLOAT
    type_proto = _bytes_field(1, tensor_type)
    return _str_field(1, name) + _bytes_field(2, type_proto)


def _node_proto(op_type: str, inputs: list[str], outputs: list[str], name: str) -> bytes:
    parts = [_str_field(1, inp) for inp in inputs]
    parts.extend(_str_field(2, out) for out in outputs)
    parts.append(_str_field(3, name))
    parts.append(_str_field(4, op_type))
    return b"".join(parts)


def build_mlp_onnx_bytes(
    layers: list[tuple[np.ndarray, np.ndarray, str]],
    input_name: str = "obs",
    output_name: str = "action",
    graph_name: str = "robocad_policy",
    clip_range: tuple[float, float] | None = (-1.0, 1.0),
) -> bytes:
    """Encode an arbitrary sequence of (W, b, act) dense layers into binary ONNX (IR v8, opset 13).

    Each weight matrix W has shape `(in_dim, out_dim)`, bias b has shape `(out_dim,)`,
    and activation `act` is one of `"tanh"`, `"relu"`, or `"linear"`.
    """
    if not layers:
        raise ValueError("layers must not be empty")
    in_dim = int(layers[0][0].shape[0])
    out_dim = int(layers[-1][0].shape[1])

    nodes: list[bytes] = []
    initializers: list[bytes] = []
    cur_tensor = input_name

    for idx, (w, b, act) in enumerate(layers):
        w_arr = np.asarray(w, dtype=np.float32)
        b_arr = np.asarray(b, dtype=np.float32)
        w_name = f"w{idx}"
        b_name = f"b{idx}"
        initializers.append(_tensor_proto_float(w_name, w_arr))
        initializers.append(_tensor_proto_float(b_name, b_arr))

        mm_out = f"mm_{idx}"
        add_out = f"add_{idx}"
        nodes.append(_node_proto("MatMul", [cur_tensor, w_name], [mm_out], f"MatMul_{idx}"))
        nodes.append(_node_proto("Add", [mm_out, b_name], [add_out], f"Add_{idx}"))

        is_last = idx == len(layers) - 1
        act_norm = (act or "linear").lower().strip()
        if act_norm == "tanh":
            act_out = f"tanh_{idx}" if (not is_last or clip_range is not None) else output_name
            nodes.append(_node_proto("Tanh", [add_out], [act_out], f"Tanh_{idx}"))
            cur_tensor = act_out
        elif act_norm == "relu":
            act_out = f"relu_{idx}" if (not is_last or clip_range is not None) else output_name
            nodes.append(_node_proto("Relu", [add_out], [act_out], f"Relu_{idx}"))
            cur_tensor = act_out
        else:
            cur_tensor = add_out

    if clip_range is not None:
        cmin_name = "clip_min"
        cmax_name = "clip_max"
        initializers.append(_tensor_proto_float(cmin_name, np.array(clip_range[0], dtype=np.float32)))
        initializers.append(_tensor_proto_float(cmax_name, np.array(clip_range[1], dtype=np.float32)))
        nodes.append(_node_proto("Clip", [cur_tensor, cmin_name, cmax_name], [output_name], "Clip_out"))
    elif cur_tensor != output_name:
        nodes.append(_node_proto("Identity", [cur_tensor], [output_name], "Identity_out"))

    graph_parts = [_bytes_field(1, n) for n in nodes]
    graph_parts.append(_str_field(2, graph_name))
    graph_parts.extend(_bytes_field(5, init) for init in initializers)
    graph_parts.append(_bytes_field(11, _tensor_value_info(input_name, [1, in_dim])))
    graph_parts.append(_bytes_field(12, _tensor_value_info(output_name, [1, out_dim])))
    graph_proto = b"".join(graph_parts)

    # OperatorSetIdProto: domain="" (ai.onnx), version=13
    opset = _str_field(1, "") + _int64_field(2, 13)
    model_parts = [
        _int64_field(1, 8),  # ir_version = 8
        _str_field(2, "RoboCAD_Studio_v7.1"),  # producer_name
        _str_field(3, "7.1.0"),  # producer_version
        _bytes_field(7, graph_proto),  # graph
        _bytes_field(8, opset),  # opset_import
    ]
    return b"".join(model_parts)


def _verify_onnx_file(path: Path) -> tuple[int | None, int | None]:
    import onnxruntime as ort  # type: ignore

    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    out = sess.get_outputs()[0]
    obs_dim = int(inp.shape[-1])
    act_dim = int(out.shape[-1])
    dummy = np.zeros((1, obs_dim), dtype=np.float32)
    res = sess.run(None, {inp.name: dummy})[0]
    if res.shape != (1, act_dim) or not np.all(np.isfinite(res)):
        raise RuntimeError(f"ONNX smoke-test failed for {path.name}: shape={res.shape}")
    return obs_dim, act_dim


# ---------- Built-in Locomotion Policy Zoo (Tab 4 MuJoCo) ----------


def _make_microduck_walk_weights() -> list[tuple[np.ndarray, np.ndarray, str]]:
    """54-dim obs -> 15-dim joint residuals (biped alternating gait + gyro/gravity balance).

    Obs layout (microduck_rl):
      0..2: gyro (wx, wy, wz)
      3..5: projected gravity (gx, gy, gz)
      6..8: command_vel (vx, vy, wz)
      9..23: q_rel (15 joints)
      24..38: dq (15 joints)
      39..51: prev_act (first 13)
      52..53: gait clock (sin(2*pi*f*t), cos(2*pi*f*t))
    """
    obs_dim, act_dim = 54, 15
    w = np.zeros((obs_dim, act_dim), dtype=np.float32)
    b = np.zeros((act_dim,), dtype=np.float32)
    # Alternating left/right hip_pitch, knee, ankle, hip_roll using clock sin/cos (indices 52, 53)
    # Left leg (0..4) & Right leg (5..9) + neck/head stabilization (10..14)
    w[52, 0] = 0.25   # L hip_roll sway
    w[52, 5] = 0.25   # R hip_roll sway
    w[53, 2] = 0.42   # L hip_pitch swing
    w[53, 7] = -0.42  # R hip_pitch opposite swing
    w[52, 3] = 0.35   # L knee lift
    w[52, 8] = -0.35  # R knee opposite lift
    w[53, 4] = -0.22  # L ankle pitch compensation
    w[53, 9] = 0.22   # R ankle pitch compensation
    # Upright stabilization feedback from gyro & projected gravity
    for j in (2, 7):
        w[1, j] = -0.18   # wy pitch damping
        w[3, j] = -0.32   # gx forward tilt restore
    for j in (0, 5):
        w[0, j] = -0.16   # wx roll damping
        w[4, j] = -0.28   # gy lateral tilt restore
    # Head/neck look-level counter-oscillation
    w[53, 10] = -0.10
    w[52, 11] = 0.08
    # Light joint velocity damping
    for j in range(act_dim):
        w[24 + j, j] -= 0.03
    return [(w, b, "tanh")]


def _make_balancer_2wheel_pid_weights() -> list[tuple[np.ndarray, np.ndarray, str]]:
    """12-dim obs -> 2-dim normalized wheel command (inverted pendulum PID/LQR).

    Obs layout (balancer_pid):
      0: pitch_rad, 1: pitch_rate, 2: roll_rad, 3: yaw_rate,
      4: vx, 5: vy, 6: cmd_vx, 7: cmd_wz, 8: pitch_int, 9..11: reserved
    """
    obs_dim, act_dim = 12, 2
    w = np.zeros((obs_dim, act_dim), dtype=np.float32)
    b = np.zeros((act_dim,), dtype=np.float32)
    # Inverted pendulum feedback: lean forward (+pitch) -> drive wheels forward to catch CoM
    k_p = 2.6
    k_d = 0.42
    k_i = 0.15
    k_v = 0.28
    k_cmd = 0.35
    k_yaw = 0.28
    for wheel in (0, 1):
        w[0, wheel] = k_p
        w[1, wheel] = k_d
        w[8, wheel] = k_i
        w[4, wheel] = k_v
        w[6, wheel] = -k_cmd  # target slight pitch lean via velocity error
        w[3, wheel] = -0.05 if wheel == 0 else 0.05
    w[7, 0] = -k_yaw
    w[7, 1] = k_yaw
    return [(w, b, "tanh")]


def _make_orion_go2_trot_weights() -> list[tuple[np.ndarray, np.ndarray, str]]:
    """48-dim obs -> 12-dim Go2/Orion quadruped trot residuals (standard Unitree Go2 obs layout).

    Obs layout (go2_quadruped):
      0..2: lin_vel, 3..5: gyro, 6..8: proj_g, 9..11: cmd_vel,
      12..23: q_rel (12), 24..35: dq (12), 36..45: prev_act (10), 46..47: gait clock (sin, cos)
    """
    obs_dim, act_dim = 48, 12
    w = np.zeros((obs_dim, act_dim), dtype=np.float32)
    b = np.zeros((act_dim,), dtype=np.float32)
    # Diagonal trot pairs: (FL=0,1,2 & BR=9,10,11) vs (FR=3,4,5 & BL=6,7,8)
    diag_signs = [1.0, -1.0, -1.0, 1.0]
    for leg in range(4):
        s = diag_signs[leg]
        hip_abd = leg * 3
        hip_pitch = leg * 3 + 1
        knee = leg * 3 + 2
        w[46, hip_pitch] = 0.34 * s
        w[47, knee] = -0.40 * s
        # Balance stabilization from gyro & projected gravity
        w[3, hip_abd] = -0.14   # wx roll damping
        w[7, hip_abd] = -0.25   # gy roll restore
        w[4, hip_pitch] = -0.16 # wy pitch damping
        w[6, hip_pitch] = -0.28 # gx pitch restore
        # Mild joint velocity damping
        w[24 + hip_abd, hip_abd] -= 0.03
        w[24 + hip_pitch, hip_pitch] -= 0.03
        w[24 + knee, knee] -= 0.03
    return [(w, b, "tanh")]


def _make_rover_4wheel_weights() -> list[tuple[np.ndarray, np.ndarray, str]]:
    """12-dim obs -> 4-dim normalized wheel speed commands (closed-loop differential/skid tracking)."""
    obs_dim, act_dim = 12, 4
    w = np.zeros((obs_dim, act_dim), dtype=np.float32)
    b = np.zeros((act_dim,), dtype=np.float32)
    # Left wheels (0, 2), Right wheels (1, 3)
    # Obs: 0..2 lin_vel, 3..5 gyro, 6..8 cmd_vel(vx, vy, wz), 9..11 yaw/reserved
    for wi in (0, 1, 2, 3):
        w[6, wi] = 0.85   # cmd_vx feedforward
        w[0, wi] = -0.22  # vx feedback trim
    w[8, 0] = -0.45; w[8, 2] = -0.45  # cmd_wz left
    w[8, 1] = 0.45;  w[8, 3] = 0.45   # cmd_wz right
    w[5, 0] = 0.12;  w[5, 2] = 0.12   # wz damping
    w[5, 1] = -0.12; w[5, 3] = -0.12
    b[:] = 0.25  # steady forward cruise bias
    return [(w, b, "tanh")]


BUILTIN_LOCOMOTION_SPECS: list[dict[str, Any]] = [
    {
        "id": "microduck_rl_walk",
        "name": "MicroDuck 15-DOF RL Walk (ONNX)",
        "filename": "microduck_rl_walk.onnx",
        "obs_mode": "microduck_rl",
        "action_scale": 0.35,
        "control_hz": 50.0,
        "recommended_template": "microduck_official",
        "description": "Policy ONNX 54->15 chuẩn dáng đi luân phiên 2 chân + giữ thăng bằng gyro/gravity cho MicroDuck.",
        "builder": _make_microduck_walk_weights,
    },
    {
        "id": "balancer_2wheel_pid",
        "name": "2-Wheel Balancer PID/LQR (ONNX)",
        "filename": "balancer_2wheel_pid.onnx",
        "obs_mode": "balancer_pid",
        "action_scale": 12.0,
        "control_hz": 100.0,
        "recommended_template": "2_wheel_balancer",
        "description": "Mạng ONNX 12->2 mã hóa luật PID/LQR cân bằng con lắc ngược theo góc nghiêng pitch và pitch_rate.",
        "builder": _make_balancer_2wheel_pid_weights,
    },
    {
        "id": "orion_go2_trot",
        "name": "Orion / Unitree Go2 12-DOF Trot (ONNX)",
        "filename": "orion_go2_trot.onnx",
        "obs_mode": "go2_quadruped",
        "action_scale": 0.32,
        "control_hz": 50.0,
        "recommended_template": "orion_quadruped",
        "description": "Policy ONNX 48->12 chuẩn observation Unitree Go2/Orion, dáng bước trot chéo chân + ổn định thân.",
        "builder": _make_orion_go2_trot_weights,
    },
    {
        "id": "rover_4wheel_vel_track",
        "name": "4-Wheel Rover Velocity Track (ONNX)",
        "filename": "rover_4wheel_vel_track.onnx",
        "obs_mode": "rover_vel",
        "action_scale": 8.0,
        "control_hz": 50.0,
        "recommended_template": "4_wheel_rover",
        "description": "Bộ điều khiển vòng kín ONNX 12->4 bám vận tốc tiến và góc quay cho robot 4 bánh.",
        "builder": _make_rover_4wheel_weights,
    },
]


def ensure_builtin_locomotion_policies(builtin_dir: Path) -> list[dict[str, Any]]:
    """Ensure all 4 built-in real `.onnx` locomotion policies exist and verify with onnxruntime."""
    builtin_dir.mkdir(parents=True, exist_ok=True)
    out: list[dict[str, Any]] = []
    for spec in BUILTIN_LOCOMOTION_SPECS:
        pid = spec["id"]
        fpath = builtin_dir / spec["filename"]
        mpath = builtin_dir / f"{pid}.meta.json"

        if not fpath.is_file() or not mpath.is_file():
            layers = spec["builder"]()
            raw = build_mlp_onnx_bytes(layers, graph_name=pid, clip_range=(-1.0, 1.0))
            fpath.write_bytes(raw)
            obs_dim, act_dim = _verify_onnx_file(fpath)
            meta: dict[str, Any] = {
                "id": pid,
                "name": spec["name"],
                "filename": spec["filename"],
                "format": "onnx",
                "path": str(fpath),
                "size_bytes": len(raw),
                "obs_dim": obs_dim,
                "act_dim": act_dim,
                "runtime_ready": True,
                "runtime_backend": "onnxruntime",
                "action_scale": spec["action_scale"],
                "control_hz": spec["control_hz"],
                "obs_mode": spec["obs_mode"],
                "recommended_template": spec["recommended_template"],
                "description": spec["description"],
                "builtin": True,
                "created_at": datetime.datetime.now().isoformat(timespec="seconds"),
                "warning": "",
            }
            mpath.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
            out.append(meta)
        else:
            try:
                out.append(json.loads(mpath.read_text(encoding="utf-8")))
            except Exception:
                continue
    return out
