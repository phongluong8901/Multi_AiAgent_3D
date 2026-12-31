//! Compile the desktop velstand ONNX graph into dense layers. No runtime DLL required.
use prost::encoding::{DecodeContext, WireType, decode_key, decode_varint, skip_field};
use std::{collections::HashMap, env, fs, path::PathBuf};

// Only the length-delimited fields of the ONNX protobuf are needed.
fn fields(mut data: &[u8], tag: u32) -> Vec<&[u8]> {
    let mut values = vec![];
    while !data.is_empty() {
        let (id, wire) = decode_key(&mut data).expect("ONNX protobuf key");
        if id == tag && wire == WireType::LengthDelimited {
            let len = decode_varint(&mut data).unwrap() as usize;
            let (value, rest) = data.split_at(len);
            values.push(value);
            data = rest;
        } else {
            skip_field(wire, id, &mut data, DecodeContext::default()).unwrap();
        }
    }
    values
}

fn text(data: &[u8], tag: u32) -> &str {
    std::str::from_utf8(fields(data, tag)[0]).unwrap()
}

// Scalar attributes are encoded as float (tag 2) or int64 (tag 3).
fn attribute(mut data: &[u8]) -> f32 {
    while !data.is_empty() {
        let (id, wire) = decode_key(&mut data).unwrap();
        match (id, wire) {
            (2, WireType::ThirtyTwoBit) => {
                return f32::from_le_bytes(data[..4].try_into().unwrap());
            }
            (3, WireType::Varint) => return decode_varint(&mut data).unwrap() as f32,
            _ => skip_field(wire, id, &mut data, DecodeContext::default()).unwrap(),
        }
    }
    panic!("Missing ONNX attribute value");
}

fn main() {
    let model = "../ai-desktop-mate/public/microduck_rl/models/velstand.onnx";
    println!("cargo:rerun-if-changed={model}");
    let bytes = fs::read(model).expect("Missing desktop velstand.onnx");
    let graph = fields(&bytes, 7)[0];
    let nodes = fields(graph, 1);
    let ops: Vec<_> = nodes.iter().map(|node| text(node, 4)).collect();
    assert_eq!(
        ops,
        [
            "Sub", "Div", "Gemm", "Elu", "Gemm", "Elu", "Gemm", "Elu", "Gemm"
        ],
        "Unsupported velstand architecture"
    );
    let tensors: HashMap<_, _> = fields(graph, 5)
        .into_iter()
        .map(|t| (text(t, 8), fields(t, 9)[0]))
        .collect();
    let mut weights = Vec::new();
    let mut input = "obs";
    let mut width = 61;
    let mut layers = [512, 256, 128, 14].into_iter();
    for node in nodes {
        let args: Vec<_> = fields(node, 1)
            .into_iter()
            .map(|v| std::str::from_utf8(v).unwrap())
            .collect();
        assert_eq!(args[0], input);
        input = text(node, 2);
        let op = text(node, 4);
        let mut transposed = false;
        for attr in fields(node, 5) {
            match text(attr, 1) {
                "alpha" | "beta" => assert_eq!(attribute(attr), 1.0),
                "transB" => transposed = attribute(attr) == 1.0,
                name => panic!("Unsupported ONNX attribute {name}"),
            }
        }
        if op == "Elu" {
            continue;
        }
        let matrix = tensors[args[1]];
        if op == "Gemm" {
            assert!(transposed, "Expected ONNX weights in output-major order");
            let bias = tensors[args[2]];
            assert_eq!(bias.len(), 4 * layers.next().unwrap());
            assert_eq!(matrix.len(), width * bias.len());
            width = bias.len() / 4;
            weights.extend_from_slice(bias);
        } else {
            assert_eq!(matrix.len(), 61 * 4);
        }
        weights.extend_from_slice(matrix);
    }
    assert_eq!(input, "actions");
    assert_eq!(width, 14);
    assert_eq!(
        weights.len(),
        (122 + 62 * 512 + 513 * 256 + 257 * 128 + 129 * 14) * 4
    );
    fs::write(
        PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("velstand.bin"),
        weights,
    )
    .unwrap();
}
