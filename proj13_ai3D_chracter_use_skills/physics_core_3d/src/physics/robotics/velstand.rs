//! CPU inference for the feed-forward velstand network shared with the desktop.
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
