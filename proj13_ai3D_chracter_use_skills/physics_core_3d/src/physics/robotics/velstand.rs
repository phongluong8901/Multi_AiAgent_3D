//! CPU inference for MicroDuck feed-forward ONNX policies shared with the desktop.
//! Supports both the compiled-in `velstand.bin` fast path and dynamic runtime loading
//! of any MLP `.onnx` policy (`velstand`, `running`, `roller`, `backflip`, `alpha_sitstand`, ...).
use prost::encoding::{DecodeContext, WireType, decode_key, decode_varint, skip_field};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

pub const JOINTS: [&str; 14] = [
    "left_hip_yaw",
    "left_hip_roll",
    "left_hip_pitch",
    "left_knee",
    "left_ankle",
    "neck_pitch",
    "head_pitch",
    "head_yaw",
    "head_roll",
    "right_hip_yaw",
    "right_hip_roll",
    "right_hip_pitch",
    "right_knee",
    "right_ankle",
];
pub const HOME: [f32; 14] = [
    0.,
    -0.08726646,
    -0.457924,
    -0.00494,
    0.452984,
    0.34906585,
    0.34906585,
    0.,
    0.,
    0.,
    0.08726646,
    0.457924,
    0.00494,
    -0.452984,
];

fn dense<const N: usize>(weights: &mut &[f32], input: &[f32], elu: bool) -> [f32; N] {
    let (bias, rest) = weights.split_at(N);
    let (matrix, rest) = rest.split_at(N * input.len());
    *weights = rest;
    std::array::from_fn(|i| {
        let row = &matrix[i * input.len()..(i + 1) * input.len()];
        let x = row
            .iter()
            .zip(input)
            .fold(bias[i], |sum, (w, v)| sum + w * v);
        if elu && x < 0.0 { x.exp_m1() } else { x }
    })
}

pub fn infer(mut obs: [f32; 61]) -> [f32; 14] {
    static WEIGHTS: OnceLock<Vec<f32>> = OnceLock::new();
    let raw = WEIGHTS.get_or_init(|| {
        include_bytes!(concat!(env!("OUT_DIR"), "/velstand.bin"))
            .chunks_exact(4)
            .map(|v| f32::from_le_bytes(v.try_into().unwrap()))
            .collect()
    });
    for i in 0..61 {
        obs[i] = (obs[i] - raw[i]) / raw[61 + i];
    }
    let mut params = &raw[122..];
    let first = dense::<512>(&mut params, &obs, true);
    let second = dense::<256>(&mut params, &first, true);
    let third = dense::<128>(&mut params, &second, true);
    dense(&mut params, &third, false)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActivationKind {
    Linear,
    Elu,
    Relu,
    Tanh,
}

#[derive(Clone, Debug)]
struct DenseLayer {
    in_dim: usize,
    out_dim: usize,
    bias: Vec<f32>,
    /// Row-major `(out_dim x in_dim)`
    weights: Vec<f32>,
    activation: ActivationKind,
}

/// Runtime-loaded feed-forward MLP ONNX policy (zero external DLL dependencies).
#[derive(Clone, Debug)]
pub struct OnnxPolicyModel {
    pub name: String,
    pub path: Option<PathBuf>,
    pub input_dim: usize,
    pub output_dim: usize,
    norm_sub: Option<Vec<f32>>,
    norm_div: Option<Vec<f32>>,
    layers: Vec<DenseLayer>,
}

fn pb_fields(mut data: &[u8], tag: u32) -> Vec<&[u8]> {
    let mut values = Vec::new();
    while !data.is_empty() {
        let Ok((id, wire)) = decode_key(&mut data) else {
            break;
        };
        if id == tag && wire == WireType::LengthDelimited {
            let Ok(len) = decode_varint(&mut data) else {
                break;
            };
            let len = len as usize;
            if len > data.len() {
                break;
            }
            let (value, rest) = data.split_at(len);
            values.push(value);
            data = rest;
        } else if skip_field(wire, id, &mut data, DecodeContext::default()).is_err() {
            break;
        }
    }
    values
}

fn pb_text<'a>(data: &'a [u8], tag: u32) -> Option<&'a str> {
    pb_fields(data, tag)
        .into_iter()
        .next()
        .and_then(|b| std::str::from_utf8(b).ok())
}

fn pb_attr_f32(mut data: &[u8]) -> Option<f32> {
    while !data.is_empty() {
        let (id, wire) = decode_key(&mut data).ok()?;
        match (id, wire) {
            (2, WireType::ThirtyTwoBit) => {
                if data.len() < 4 {
                    return None;
                }
                return Some(f32::from_le_bytes(data[..4].try_into().ok()?));
            }
            (3, WireType::Varint) => return Some(decode_varint(&mut data).ok()? as f32),
            _ => skip_field(wire, id, &mut data, DecodeContext::default()).ok()?,
        }
    }
    None
}

fn pb_tensor_f32(mut data: &[u8]) -> (String, Vec<usize>, Vec<f32>) {
    let mut name = String::new();
    let mut dims = Vec::new();
    let mut raw_bytes: Option<&[u8]> = None;
    let mut float_vals = Vec::new();

    while !data.is_empty() {
        let Ok((id, wire)) = decode_key(&mut data) else {
            break;
        };
        match (id, wire) {
            (1, WireType::Varint) => {
                if let Ok(v) = decode_varint(&mut data) {
                    dims.push(v as usize);
                }
            }
            (1, WireType::LengthDelimited) => {
                if let Ok(len) = decode_varint(&mut data) {
                    let len = (len as usize).min(data.len());
                    let (mut sub, rest) = data.split_at(len);
                    data = rest;
                    while !sub.is_empty() {
                        if let Ok(v) = decode_varint(&mut sub) {
                            dims.push(v as usize);
                        } else {
                            break;
                        }
                    }
                }
            }
            (4, WireType::ThirtyTwoBit) => {
                if data.len() >= 4 {
                    float_vals.push(f32::from_le_bytes(data[..4].try_into().unwrap()));
                    data = &data[4..];
                }
            }
            (4, WireType::LengthDelimited) => {
                if let Ok(len) = decode_varint(&mut data) {
                    let len = (len as usize).min(data.len());
                    let (sub, rest) = data.split_at(len);
                    data = rest;
                    for c in sub.chunks_exact(4) {
                        float_vals.push(f32::from_le_bytes(c.try_into().unwrap()));
                    }
                }
            }
            (8, WireType::LengthDelimited) => {
                if let Ok(len) = decode_varint(&mut data) {
                    let len = (len as usize).min(data.len());
                    let (sub, rest) = data.split_at(len);
                    data = rest;
                    if let Ok(s) = std::str::from_utf8(sub) {
                        name = s.to_string();
                    }
                }
            }
            (9, WireType::LengthDelimited) => {
                if let Ok(len) = decode_varint(&mut data) {
                    let len = (len as usize).min(data.len());
                    let (sub, rest) = data.split_at(len);
                    data = rest;
                    raw_bytes = Some(sub);
                }
            }
            _ => {
                if skip_field(wire, id, &mut data, DecodeContext::default()).is_err() {
                    break;
                }
            }
        }
    }

    if let Some(raw) = raw_bytes {
        float_vals = raw
            .chunks_exact(4)
            .map(|c| f32::from_le_bytes(c.try_into().unwrap()))
            .collect();
    }
    (name, dims, float_vals)
}

/// Discover candidate directories containing desktop MicroDuck `.onnx` policies.
pub fn candidate_onnx_model_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let push_dir = |list: &mut Vec<PathBuf>, p: PathBuf| {
        if p.is_dir() && !list.iter().any(|e| e == &p) {
            list.push(p);
        }
    };
    push_dir(
        &mut dirs,
        PathBuf::from("../ai-desktop-mate/public/microduck_rl/models"),
    );
    push_dir(&mut dirs, PathBuf::from("microduck_rl/models"));
    push_dir(&mut dirs, PathBuf::from("character_microduck/models"));
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent().map(Path::to_path_buf);
        for _ in 0..6 {
            let Some(dir) = cur else { break };
            push_dir(
                &mut dirs,
                dir.join("ai-desktop-mate/public/microduck_rl/models"),
            );
            push_dir(&mut dirs, dir.join("public/microduck_rl/models"));
            push_dir(&mut dirs, dir.join("microduck_rl/models"));
            cur = dir.parent().map(Path::to_path_buf);
        }
    }
    dirs
}

/// List available ONNX policy names (without `.onnx` extension), always including `"velstand"`.
pub fn discover_onnx_policies() -> Vec<String> {
    let mut names = vec!["velstand".to_string()];
    for dir in candidate_onnx_model_dirs() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for entry in rd.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) == Some("onnx") {
                if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                    let s = stem.to_string();
                    if !names.iter().any(|e| e == &s) {
                        names.push(s);
                    }
                }
            }
        }
    }
    names.sort();
    if let Some(pos) = names.iter().position(|n| n == "velstand") {
        let v = names.remove(pos);
        names.insert(0, v);
    }
    names
}

impl OnnxPolicyModel {
    pub fn load_by_name(policy_name: &str) -> Result<Self, String> {
        let clean = policy_name.trim().trim_end_matches(".onnx");
        for dir in candidate_onnx_model_dirs() {
            let path = dir.join(format!("{clean}.onnx"));
            if path.is_file() {
                return Self::load_from_file(&path, clean);
            }
        }
        Err(format!("Khong tim thay file ONNX `{clean}.onnx`"))
    }

    pub fn load_from_file(path: &Path, name: &str) -> Result<Self, String> {
        let bytes = fs::read(path)
            .map_err(|e| format!("Khong doc duoc {}: {e}", path.display()))?;
        let graph = pb_fields(&bytes, 7)
            .into_iter()
            .next()
            .ok_or_else(|| "ONNX thieu graph".to_string())?;
        let nodes = pb_fields(graph, 1);
        let mut tensors: HashMap<String, (Vec<usize>, Vec<f32>)> = HashMap::new();
        for t in pb_fields(graph, 5) {
            let (t_name, dims, vals) = pb_tensor_f32(t);
            if !t_name.is_empty() {
                tensors.insert(t_name, (dims, vals));
            }
        }

        let mut norm_sub: Option<Vec<f32>> = None;
        let mut norm_div: Option<Vec<f32>> = None;
        let mut layers: Vec<DenseLayer> = Vec::new();

        for node in nodes {
            let op = pb_text(node, 4).unwrap_or("");
            let args: Vec<String> = pb_fields(node, 1)
                .into_iter()
                .filter_map(|b| std::str::from_utf8(b).ok().map(str::to_string))
                .collect();

            match op {
                "Sub" => {
                    if let Some(key) = args.get(1) {
                        if let Some((_, vals)) = tensors.get(key) {
                            norm_sub = Some(vals.clone());
                        }
                    }
                }
                "Div" => {
                    if let Some(key) = args.get(1) {
                        if let Some((_, vals)) = tensors.get(key) {
                            norm_div = Some(vals.clone());
                        }
                    }
                }
                "Elu" => {
                    if let Some(last) = layers.last_mut() {
                        last.activation = ActivationKind::Elu;
                    }
                }
                "Relu" => {
                    if let Some(last) = layers.last_mut() {
                        last.activation = ActivationKind::Relu;
                    }
                }
                "Tanh" => {
                    if let Some(last) = layers.last_mut() {
                        last.activation = ActivationKind::Tanh;
                    }
                }
                "Gemm" | "MatMul" => {
                    let w_key = args
                        .get(1)
                        .ok_or_else(|| format!("ONNX {op} thieu weight"))?;
                    let (w_dims, w_vals) = tensors
                        .get(w_key)
                        .ok_or_else(|| format!("ONNX thieu tensor {w_key}"))?;
                    let mut trans_b = false;
                    for attr in pb_fields(node, 5) {
                        if pb_text(attr, 1) == Some("transB") {
                            trans_b = pb_attr_f32(attr).unwrap_or(0.0) == 1.0;
                        }
                    }
                    let bias = if let Some(b_key) = args.get(2) {
                        tensors
                            .get(b_key)
                            .map(|(_, v)| v.clone())
                            .unwrap_or_default()
                    } else {
                        Vec::new()
                    };

                    let (out_dim, in_dim, row_major_w) = if trans_b {
                        let out_d = if !bias.is_empty() {
                            bias.len()
                        } else {
                            *w_dims.first().unwrap_or(&0)
                        };
                        let in_d = if out_d > 0 { w_vals.len() / out_d } else { 0 };
                        (out_d, in_d, w_vals.clone())
                    } else {
                        let in_d = *w_dims.first().unwrap_or(&0);
                        let out_d = if !bias.is_empty() {
                            bias.len()
                        } else {
                            *w_dims.get(1).unwrap_or(&0)
                        };
                        let mut t = vec![0.0_f32; out_d * in_d];
                        for r in 0..in_d {
                            for c in 0..out_d {
                                if let Some(&v) = w_vals.get(r * out_d + c) {
                                    t[c * in_d + r] = v;
                                }
                            }
                        }
                        (out_d, in_d, t)
                    };

                    if out_dim == 0 || in_dim == 0 || row_major_w.len() != out_dim * in_dim {
                        return Err(format!("ONNX layer {op} sai kich thuoc ({out_dim}x{in_dim})"));
                    }
                    let bias_vec = if bias.len() == out_dim {
                        bias
                    } else {
                        vec![0.0; out_dim]
                    };
                    layers.push(DenseLayer {
                        in_dim,
                        out_dim,
                        bias: bias_vec,
                        weights: row_major_w,
                        activation: ActivationKind::Linear,
                    });
                }
                "Add" => {
                    if let (Some(b_key), Some(last)) = (args.get(1), layers.last_mut()) {
                        if let Some((_, b_vals)) = tensors.get(b_key) {
                            if b_vals.len() == last.out_dim {
                                last.bias = b_vals.clone();
                            }
                        }
                    }
                }
                _ => {}
            }
        }

        let input_dim = layers
            .first()
            .map(|l| l.in_dim)
            .ok_or_else(|| format!("ONNX `{name}` khong co lop Dense/Gemm"))?;
        let output_dim = layers.last().map(|l| l.out_dim).unwrap_or(0);
        if output_dim < 14 {
            return Err(format!(
                "ONNX `{name}` co output_dim={output_dim} < 14 khop MicroDuck"
            ));
        }

        Ok(Self {
            name: name.to_string(),
            path: Some(path.to_path_buf()),
            input_dim,
            output_dim,
            norm_sub,
            norm_div,
            layers,
        })
    }

    pub fn infer_obs(&self, raw_obs: &[f32]) -> [f32; 14] {
        let mut cur = vec![0.0_f32; self.input_dim];
        let copy_n = raw_obs.len().min(self.input_dim);
        cur[..copy_n].copy_from_slice(&raw_obs[..copy_n]);

        if let Some(sub) = &self.norm_sub {
            for (v, &s) in cur.iter_mut().zip(sub.iter()) {
                *v -= s;
            }
        }
        if let Some(div) = &self.norm_div {
            for (v, &d) in cur.iter_mut().zip(div.iter()) {
                if d.abs() > 1e-8 {
                    *v /= d;
                }
            }
        }

        for layer in &self.layers {
            let mut next = vec![0.0_f32; layer.out_dim];
            for (o, out_val) in next.iter_mut().enumerate() {
                let row = &layer.weights[o * layer.in_dim..(o + 1) * layer.in_dim];
                let mut acc = layer.bias[o];
                for (&w, &x) in row.iter().zip(cur.iter()) {
                    acc += w * x;
                }
                *out_val = match layer.activation {
                    ActivationKind::Linear => acc,
                    ActivationKind::Elu => {
                        if acc < 0.0 {
                            acc.exp_m1()
                        } else {
                            acc
                        }
                    }
                    ActivationKind::Relu => acc.max(0.0),
                    ActivationKind::Tanh => acc.tanh(),
                };
            }
            cur = next;
        }

        let mut out = [0.0_f32; 14];
        for i in 0..14 {
            let v = cur.get(i).copied().unwrap_or(0.0);
            out[i] = if v.is_finite() { v } else { 0.0 };
        }
        out
    }
}

#[test]
fn matches_onnx_runtime() {
    let mut obs = [0.; 61];
    obs[5] = -1.;
    obs[48] = 0.2;
    let expected = [
        -0.07672271,
        0.00901015,
        0.05009497,
        0.15258463,
        -0.25936127,
        -0.10627373,
        -0.07867447,
        0.02277985,
        -0.05413729,
        0.0832675,
        0.08433665,
        -0.08491421,
        -0.10374899,
        0.20118879,
    ];
    for (actual, reference) in infer(obs).into_iter().zip(expected) {
        assert!((actual - reference).abs() < 2e-5, "{actual} != {reference}");
    }
}
