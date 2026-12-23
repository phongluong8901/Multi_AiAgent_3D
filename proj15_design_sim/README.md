# RoboCAD Studio (v7.0 — 8-Tab Robotics Co-Design Suite)

All-in-One Open-Source Robotics CAD, Paperspace Drafting, 3D B-Rep & CNC CAM, Assembly Mate Solver, MuJoCo + LBM D2Q9 Navier-Stokes CFD, MathLab/Simulink/EKF, Pareto Sizing Advisor, Live Gazebo Harmonic/Nav2 Fleet & 4-Layer PCB/PCBA Suite — built according to [ARCHITECTURE.md](ARCHITECTURE.md).

## Quick Start

### 1. Start Python Engineering Sidecar (FastAPI on `127.0.0.1:18472`)
```powershell
engines\.venv\Scripts\python.exe engines\server.py
```

### 2. Start Desktop Frontend (React + TypeScript + Three.js)
```powershell
cd apps\desktop
npm run dev
```
Then open `http://127.0.0.1:1420` (or launch via Tauri desktop shell with `cargo tauri dev` inside `apps\desktop\src-tauri`).

### 3. Run Automated End-to-End Verification Suite
```powershell
engines\.venv\Scripts\pytest.exe -v tests\test_engines.py
```

## Architecture Overview
- `apps/desktop/`: Tauri (Rust) sidecar manager (`src-tauri/src/lib.rs`) + React/TypeScript/Three.js CAD Studio UI (`src/App.tsx`, `src/components/CadViewport.tsx`).
- `engines/cad_kernel/`: `build123d` B-Rep parametric CAD kernel, 5 Parametric Wizards, binary IPC mesh packer, STEP/STL/3MF exporter with DFM hole tolerance compensation and print orientation.
- `engines/assembly_engine/`: Mate Connector kinematic analyzer, real-time Total CoM & Support Polygon stability check, static interference check, auto PCB standoff generator.
- `engines/sim_mujoco/`: Assembly-to-MJCF translator, MuJoCo dynamics simulator, battery voltage sag & brownout monitor, drop/stumble shock test, BOM sizing, Real-to-Sim material calibration.
- `engines/fea_calculix/`: Orthotropic structural FEA, Auto Print-Orientation Advisor (XY/XZ/YZ), S-N Fatigue Life post-processor, steady-state thermal $T_g$ analyzer, CalculiX `.inp` deck generator.
- `engines/slicer_bridge/`: OrcaSlicer/PrusaSlicer CLI bridge with analytical wall+infill filament & print-time estimator.
- `plugins/controllers/` & `plugins/templates/`: Pluggable robot controllers (`diff_drive`, `mecanum`, `ik_quadruped`, `onnx_runner`) and robot templates (`2_wheel_balancer`, `4_wheel_rover`, `quadruped_4leg`, `biped_microduck`).
- `library/`: Material profiles (`library/materials/3d_print_profiles.json`) and Smart Hardware Registry (`library/parts/*.part.json` + `.step`).
- `workspace/`: User exports (`.stl`, `.step`, `.3mf`), A/B design snapshots (`snapshots/`), and generated HTML/PDF technical reports (`reports/`).


# ---
Chạy Web Dev (Frontend + Backend Sidecar):
Terminal 1 (Backend Python Sidecar trên 127.0.0.1:18472):
powershell
engines\.venv\Scripts\python.exe engines\server.py
Terminal 2 (Frontend Vite HMR trên 127.0.0.1:1420):
powershell
cd apps\desktop
npm run dev
Chạy Desktop App kết nối Vite Dev (1420):
Dùng pywebview:
powershell
cd apps\desktop
npm run desktop:dev
Hoặc dùng cửa sổ Tauri Dev (tự mở Vite + tự gọi Python Sidecar):
powershell
$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\msys64\ucrt64\bin;$env:PATH"
cd apps\desktop
cargo tauri dev --target x86_64-pc-windows-gnu


# ---
App PC chế độ Dev (có Hot Reload):
powershell
npm run desktop:dev
App PC chế độ nhanh (dùng bản build sẵn, không cần Vite):
powershell
npm run desktop:fast
App Tauri chế độ Dev:
powershell
$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\msys64\ucrt64\bin;$env:PATH"
npm run tauri:dev