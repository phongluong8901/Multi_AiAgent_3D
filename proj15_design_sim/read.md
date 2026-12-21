# RoboCAD Studio v5.0 — Cau truc Thu muc & Khoi chay Nhanh

```text
proj15_design_sim/
├── ARCHITECTURE.md                       # Tai lieu Kien truc he thong 7 Tab (v5.0)
├── desktop_app.py                        # App PC native (pywebview Edge WebView2 GPU + session token)
├── RoboCAD_Studio.vbs                    # Khoi chay nhanh App PC tren Windows
├── apps/
│   └── desktop/                          # React 18 + TypeScript + Vite (code-split) + Three.js + lucide-react
│       ├── dist/                         # Production bundle duoc FastAPI host truc tiep
│       └── src/
│           ├── components/
│           │   ├── Tab2DWorkspace.tsx        # Tab 1: AutoCAD 2D, Offset/Fillet/Constraints, fx, 3 mat chieu
│           │   ├── Tab3DWorkspace.tsx        # Tab 2: SolidWorks 3D B-Rep, Studio PBR, C3D10 FEM + Deform
│           │   ├── TabAssemblyWorkspace.tsx  # Tab 3: Lap ghep 3D, Mesh BVH, Mates, GLB/STL, BOM Excel
│           │   ├── TabSimWorkspace.tsx       # Tab 4: MuJoCo 4-Block, Live WS (WASD/Push), MicroDuck/Orion
│           │   ├── TabMathLabWorkspace.tsx   # Tab 5: ODE, LQR, Jacobian Bode/Poles & Codegen (.m/.h/.py)
│           │   ├── TabAdvisorWorkspace.tsx   # Tab 6: Auto Sizing Advisor, A/B Compare & BOM Excel
│           │   ├── TabSlamWorkspace.tsx      # Tab 7: Ban do 2D, LiDAR 360, SLAM & ROS2 PGM/YAML/SDF
│           │   └── AiCopilotDrawer.tsx       # AI Design Co-Pilot (Gemini / OpenAI / Ollama / Offline)
│           └── utils/
│               ├── desktopBridge.ts          # Cau noi Web / PC App (save dialog, same-origin)
│               └── paramEval.ts              # Bo danh gia bieu thuc tham so fx an toan
├── engines/
│   ├── server.py                         # FastAPI Sidecar v5.0 (HTTP + WS /ws/sim/live)
│   ├── bom_exporter.py                   # Xuat BOM Excel (.xlsx) & CSV (UTF-8-SIG + base64)
│   ├── cad_kernel/                       # OpenCascade (build123d), feature tree, DFM, ISO fasteners
│   ├── assembly_engine/                  # MJCF/URDF loader, Mate system, trimesh BVH & GLB/STL export
│   ├── sim_mujoco/                       # MuJoCo 4.1, LiveMuJoCoSession WS, ONNX, Domain Sweep
│   ├── fea_calculix/                     # Gmsh C3D10 + Orthotropic 3D + SciPy sparse FEM
│   ├── math_lab/                         # Safe AST + RK4 + SciPy CARE LQR + Numerical Jacobian Bode
│   ├── sizing_advisor/                   # Auto Sizing Advisor 0-100 scoring
│   ├── slam_sandbox/                     # 2D raycast LiDAR, Log-Odds SLAM, PGM/YAML/SDF export
│   └── ai_copilot/                       # Closed-loop AI Designer + 7-tab pipeline + OS keyring
├── library/                              # Vat lieu, oc vit, 32+ linh kien, MicroDuck & Orion templates
├── tests/test_engines.py                 # Bo kiem thu tich hop toan bo 7 Tab
└── workspace/                            # Ban ve, snapshots, reports, exports, policies, controllers
```

## Khoi chay nhanh

```powershell
# Cach 1: Mo truc tiep App PC (khuyen nghi)
wscript.exe RoboCAD_Studio.vbs

# Cach 2: Chay dev mode (2 terminal)
# Terminal 1: Backend Python Sidecar (port 18472)
engines\.venv\Scripts\python.exe engines\server.py
# Terminal 2: Giao dien Vite (port 1420)
Set-Location apps\desktop
npm run dev
```

```