# skyDuck Rust

## Chạy nhanh bản Dev (build incremental ~2s, phụ thuộc vẫn tối ưu tốc độ)
```powershell
.\rust\dev.ps1
```
Hoặc:
```powershell
cargo run --manifest-path rust\Cargo.toml
```

## Chạy bản Release (tối ưu tối đa, 1 file .exe duy nhất ~1.45 MB)
```powershell
cargo build --release --manifest-path rust\Cargo.toml
.\rust\target\release\skyduck_rs.exe
```

## Benchmark & Smoke Test
```powershell
.\rust\target\debug\skyduck_rs.exe --bench
.\rust\target\debug\skyduck_rs.exe --ui-test
```
