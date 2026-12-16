robo-cad-studio/
├── ROBOCAD_BLUEPRINT.md                    # [Đã có] Tài liệu tổng thể v2.3
├── apps/
│   └── desktop/                            # Tạo bằng: npm create tauri-app@latest desktop
│       ├── src/
│       │   ├── components/
│       │   │   └── CadViewport.tsx         # [Đã có] Viewport Three.js + bắt Face ID
│       │   ├── App.tsx                     # [Đã có] Bảng tham số, vật liệu & thông số vật lý
│       │   └── main.tsx                    # Tự sinh bởi Tauri
│       └── src-tauri/
│           └── src/
│               ├── lib.rs                  # [Đã có] Tự bật/tắt Python Sidecar
│               └── main.rs                 # Tự sinh bởi Tauri
├── engines/                                # Backend tính toán kỹ thuật (Python .venv)
│   ├── cad_kernel/
│   │   ├── __init__.py                     # File rỗng (để Python nhận package)
│   │   └── parametric_cad.py               # [Đã có] OpenCascade (build123d), mesh & quán tính
│   ├── assembly/                           # GĐ 2: Mate Connector, đọc .STEP, check va chạm
│   ├── sim_mujoco/                         # GĐ 3: Xuất MJCF, servo thật, nạp .onnx, sụt áp pin
│   ├── fea_calculix/                       # GĐ 4: Gmsh + CalculiX (ứng suất, mỏi S-N, nhiệt)
│   ├── slicer_bridge/                      # GĐ 5: Gọi CLI OrcaSlicer / PrusaSlicer
│   ├── mcp_server/                         # Nâng cấp: Mở API MCP cho AI Co-Pilot
│   ├── requirements.txt
│   └── server.py                           # [Đã có] FastAPI Sidecar (port 18472)
├── library/
│   ├── materials/
│   │   └── 3d_print_profiles.json          # [Đã có] Hồ sơ PLA, PETG, PA-CF, Nhôm 6061, Cao su
│   ├── parts/
│   │   ├── step/                           # Nơi bỏ file .step tải từ KiCad, Pololu, Feetech
│   │   ├── esp32_devkit_v1.part.json       # [Đã có] Mẫu linh kiện ESP32
│   │   └── feetech_sts3215.part.json       # [Đã có] Mẫu servo STS3215
│   └── templates/                          # Khung mẫu mở rộng (2 chân, 4 bánh, 4 chân, 2 bánh)
└── workspace/                              # Dự án người dùng, báo cáo & snapshot so sánh A/B


# ---
mkdir robo-cad-studio
cd robo-cad-studio
mkdir apps, workspace
mkdir engines\cad_kernel, engines\assembly, engines\sim_mujoco, engines\fea_calculix, engines\slicer_bridge, engines\mcp_server
mkdir library\materials, library\parts\step, library\templates
New-Item -ItemType File -Path engines\cad_kernel\__init__.py -Force | Out-Null


# ---
3. Hướng dẫn khởi chạy nhanh

Xem chi tiết trong README.md:

powershell
# Terminal 1: Khởi chạy Python Engineering Sidecar (port 18472)
engines\.venv\Scripts\python.exe engines\server.py
# Terminal 2: Khởi chạy giao diện Desktop/Web (port 1420)
cd apps\desktop
npm run dev