# RoboCAD Studio — Tài liệu Kiến trúc Hệ thống (v5.0)

Tài liệu này định nghĩa kiến trúc hoàn chỉnh **7 Tab làm việc liên hoàn** + **AI Design Co-Pilot** + **Ứng dụng Desktop PC (Edge WebView2 GPU)** cho nền tảng **All-in-One Robotics Co-Design Studio** mã nguồn mở, phục vụ thiết kế cơ khí CAD/B-Rep, lắp ghép phần cứng, mô phỏng động lực học MuJoCo, mô phỏng công thức/điều khiển MathLab, gợi ý chọn linh kiện tự động và kiểm chứng bản đồ/LiDAR/SLAM từ A đến Z.

---

## 1. Quy trình 7 Tab khép kín & Các Mô-đun Mở rộng

| Tab / Mô-đun | Tên mô-đun | Phạm vi kỹ thuật chính | Đầu ra chuẩn hóa |
| :--- | :--- | :--- | :--- |
| **Tab 1** | **2D CAD & Bản vẽ kỹ thuật (AutoCAD)** | Phác thảo 2D tham số (Hình chữ nhật, Tròn, Elip, Đa giác đều, Rãnh, Polygon, Spline, Lỗ ren ISO), **Offset 2D (`±d mm`), Bo góc 2D (Fillet R), Ràng buộc hình học 2D (Đồng tâm, Bằng kích thước, Thẳng ngang/dọc)**, **Nhập & Xuất `.DXF` 2 chiều**, **Biến Tham số (`fx`) liên kết động toàn bản vẽ** kèm huy hiệu `fx`, OSNAP/Grid/Căn chỉnh/Đơn vị (`mm`, `cm`, `in`), Khổ giấy & Khung tên kỹ thuật; chế độ **4 góc nhìn kỹ thuật 3 mặt chiếu + 1 hình trục đo 3D** có tự động phát hiện lỗ, bước lỗ, bề dày thành và mặt cắt động. | `.DXF` 2D & 3 mặt cắt chuẩn sản xuất, Bản vẽ kỹ thuật, Phác thảo 2D tham số chuyển sang Tab 2 |
| **Tab 2** | **3D Solid Parametric B-Rep (SolidWorks)** | Cây lịch sử Feature dựng hình trực tiếp trên nhân OpenCascade (`build123d`), **Studio PBR Viewport (`RoomEnvironment` + `ACESFilmicToneMapping`)**, **Sketch-on-Face tự do**, **gắn công thức `fx` cho kích thước feature**, **Phân tích bền 3D FEM bậc hai thật (`gmsh` `C3D10` subprocess + ma trận trực hướng 3D + `scipy.sparse.linalg.spsolve`) với chọn Mặt Ngàm / Mặt Đặt Lực, Heatmap 3D, Biến dạng 3D (Deformed Mesh `0x/5x/15x/30x` + hoạt hình nhịp), Gợi ý hướng in & Bền mỏi S-N**, **Dự toán in 3D (Slicer CLI/analytical)** và kiểm tra DFM. | `.STL`, `.3MF`, `.STEP`, Heatmap Von Mises / Nhiệt độ / Chuyển vị 3D, Dự toán filament/thời gian/chi phí, Mesh/Face/Edge metadata |
| **Tab 3** | **Lắp ghép 3D & Smart Hardware Registry** | Ghép chi tiết tự vẽ với thư viện 32+ linh kiện chuẩn; **va chạm Mesh 3D thật (`trimesh` + Möller-Trumbore)**, **Mate Snap + Ràng buộc khớp bền vững (`rigid`/`revolute`) lưu vào `.robocad.json` kèm lan truyền tịnh tiến/xoay quỹ đạo cha-con + quét va chạm dải góc `-45°..+45°`**, phân rã cụm, mặt cắt 3D, chiếu lỗ bắt vít sang Tab 1, đi dây điện, nạp gói mẫu Robot GitHub (**MicroDuck**, **Orion-Quadruped** hoặc `.zip`). | Cụm lắp ráp hoàn chỉnh, **file cụm `.GLB`/`.STL`**, **BOM Excel (`.xlsx`) đa sheet & CSV tải trực tiếp**, sơ đồ dây, trọng tâm |
| **Tab 4** | **Mô phỏng Động lực học 4-Block (MuJoCo)** | Chạy mô phỏng vật lý thực bằng **MuJoCo 4.1.0** theo 4 Block cắm rút, hỗ trợ **Chế độ Tương tác Thực thời gian thực (`WS /ws/sim/live` ~25Hz với lái WASD/Arrow + Đẩy nhiễu ngoại lực `xfrc_applied`)**, **MicroDuck 15-DOF native MJCF** và **Orion Quadruped 12-DOF native URDF**, nạp **policy Google Colab (`.onnx`/`.npz`/`.json`)**, **Studio PBR + Đồ thị nhiệt lực liên tục 5 dải màu & Vector Phản lực 3D**, biểu đồ **`q_actual` vs `q_target`**, **Domain Randomization Sweep 5 kịch bản**, **gửi lực đỉnh sang FEM Tab 2**, **xuất CSV Telemetry & URDF/SDF/MJCF tải trực tiếp**. | File `.MJCF`/`.URDF`/`.SDF`/`.CSV`, Live WebSocket telemetry, Vector lực 3D, Joint Tracking RMS, Báo cáo Domain Sweep, Sụt áp pin |
| **Tab 5** | **MathLab (Công thức ODE, LQR, PID & Bode)** | Bộ giải toán học nội bộ bằng **Safe AST + RK4 + SciPy CARE (`solve_continuous_are`) + `scipy.signal`**, tự động tính ma trận **LQR**, **Auto-Tune PID (tối ưu ITAE)**, **Tuyến tính hóa Jacobian số tự động cho mọi ODE phi tuyến (Bode Biên độ/Pha, PM/GM/BW & cực kín Poles)**, hiển thị 3 đồ thị SVG kiểu MATLAB, **sinh mã nguồn** `.m` / `.h` / `.py` và triển khai thẳng sang Tab 4. | Hệ số PID/LQR, Đáp ứng quá độ, Poles & Bode, Mã `.m`/`.h`/`.py`, Controller lưu cục bộ |
| **Tab 6** | **Auto Sizing Advisor & So sánh A/B** | Tổng hợp tự động tải từ **Tab 4 (Torque/RPM/Dòng/Shock)** + **Tab 5 (Hệ số điều khiển/Đáp ứng)** + **Tab 2 (CAD & kết quả FEM 3D thật)** để chấm điểm `0–100` và xếp hạng **Động cơ/Servo, Pin, Mạch lái, Vi điều khiển/SBC và Vật liệu**; tạo combo tối ưu, so sánh A/B, xuất báo cáo kỹ thuật HTML & **BOM Excel (`.xlsx`)** và áp dụng 1 chạm. | Bảng xếp hạng linh kiện/vật liệu, Combo BOM tối ưu, Báo cáo HTML, Snapshot A/B |
| **Tab 7** | **Map, Sensor & SLAM Sandbox** | Trình dựng bản đồ 2D tương tác, **Tìm đường tự động A\* có vùng đệm vật cản (inflation radius)**, kiểm tra góc khuất tự che khuất LiDAR 360° từ Tab 3, raycasting LiDAR 2D vector hóa (NumPy), Odometry + Gyro drift có nhiễu, **Log-Odds Occupancy Grid + Scan-Matching SLAM (5x5x5)**, kết nối `rosbridge` WebSocket trực tiếp và **xuất trọn gói ROS2 `.zip` (`.pgm`, `.yaml`, `.sdf`, `.json`)**. | Quỹ đạo A\*, Occupancy Grid Map, ATE RMSE, Radar góc khuất, Gói `.zip` chuẩn ROS2/Gazebo |
| **AI Co-Pilot** | **AI Design Co-Pilot** | Tạo mới hoặc chỉnh sửa lặp chi tiết/cụm lắp ráp từ ngôn ngữ tự nhiên; hỗ trợ 4 nguồn AI (**Google Gemini**, **OpenAI-Compatible**, **Ollama local**, **Offline Parametric Synthesizer**) với vòng lặp tự kiểm tra và tự sửa lỗi hình học **Closed-Loop OpenCascade**. | Chi tiết B-Rep/Sketch/Assembly đã biên dịch kiểm chứng, Báo cáo DFM |

---

## 2. Kiến trúc hệ thống 4 tầng

| Tầng hệ thống | Công nghệ & Thư viện lõi | Vai trò chính |
| :--- | :--- | :--- |
| **Tầng 1: Desktop App & UI Viewport** | **Native PC App (`pywebview` + Edge WebView2 GPU)** + **React 18 + TypeScript + Vite (`React.lazy` code-splitting) + Three.js (`@react-three/fiber`) + `lucide-react`** | Phục vụ cùng lúc bản Web (`127.0.0.1:1420`) và ứng dụng PC độc lập (`RoboCAD_Studio.vbs` -> `desktop_app.py`) chạy cùng origin không CORS; tách chunk các Tab và vendor (`three-vendor`, `react-vendor`, `icons-vendor`). |
| **Tầng 2: Điều phối, Bảo mật & Caching** | **FastAPI Sidecar v5.0 (`127.0.0.1:18472`) + WebSocket `/ws/sim/live` + `X-RoboCAD-Token` / `HttpOnly` cookie + `keyring` + Content-Addressable Cache (`SHA-256`)** | Khóa CORS local, xác thực session token (HTTP & WebSocket) khi chạy Desktop App, lưu API key an toàn qua OS Credential Manager (`keyring`), host static bundle `apps/desktop/dist`, lưu trữ dự án đa chi tiết (`workspace/drawings/`). |
| **Tầng 3: Các Bộ giải Kỹ thuật (Python)** | **`build123d` (OpenCascade)**, **`ezdxf`**, **`trimesh`**, **`gmsh` (`C3D10`)**, **`openpyxl`**, **`NumPy`**, **`SciPy`**, **`MuJoCo 4.1.0`**, **`onnxruntime`**, **`httpx`**, **2D Raycast SLAM** | Dựng khối B-Rep, xuất DXF/STL/STEP/3MF/GLB/XLSX/URDF/SDF/PGM, kiểm tra va chạm tam giác 3D, chia lưới & giải FEM 3D bậc hai `C3D10` trực hướng, mô phỏng động lực học 4-Block & Live WebSocket, giải ODE/LQR/Jacobian Bode và dựng bản đồ SLAM. |
| **Tầng 4: Thư viện & Dữ liệu Cục bộ** | **JSON Manifests + STL/STEP Assets + Workspace** | Kho vật liệu chuẩn, danh mục đinh vít/phụ kiện CRUD, 32+ linh kiện phần cứng, Robot Templates tích hợp & nhập ngoài, bộ điều khiển MathLab triển khai cục bộ và cấu hình AI mã hóa che key (`workspace/.ai_config.json`). |

---

## 3. Chuẩn hóa 4 Block Mô phỏng (Unified Sim Core)

Mọi kịch bản mô phỏng ở Tab 4 và kiểm chứng cảm biến ở Tab 7 tuân theo đúng 4 Block chuẩn cắm rút:

1. **Weight & Inertia Block:** Đồng bộ trực tiếp từ khối lượng/quán tính CAD B-Rep (`build123d`), vật liệu, khối lượng payload bổ sung và độ lệch trọng tâm (`com_offset_mm`).
2. **Actuator Block:** Đặc tuyến động cơ/servo gồm `stall_torque_nm`, `no_load_rpm`, `gear_efficiency`, `damping_scale`, `control_delay_ms_override` gắn với mô hình sụt áp nội trở pin (`battery_id_override`).
3. **Sensor Block:** Mô hình hóa sai số vật lý cho:
   * `WheelEncoder`: độ phân giải xung (`encoder_ppr`) và hệ số trượt (`wheel_slip_ratio`).
   * `IMU`: nhiễu gia tốc/con quay Gaussian và trôi bias góc (`imu_gyro_bias_rps`).
   * `ContactSensor`: lực phản ứng tiếp xúc mặt đất (cho robot chân/rơi thả).
   * `Lidar2D` (Tab 7): số tia (`num_rays`), tầm đo (`max_range_m`), nhiễu khoảng cách (`range_noise_std`) và tự che khuất theo hình học lắp ráp Tab 3.
4. **Control Block:** Giao diện thống nhất `compute_action(obs, t) -> targets`, tương thích cả bộ điều khiển có sẵn (`diff_drive`, `mecanum`, `ik_quadruped`, `biped_microduck`, `onnx_runner`) lẫn bộ điều khiển công thức/LQR tùy biến từ Tab 5 (`mathlab:<id>`).

---

## 4. Cấu trúc thư mục dự án

```text
proj15_design_sim/
├── ARCHITECTURE.md                      # Tài liệu Kiến trúc tổng thể (v4.0)
├── desktop_app.py                       # Trình khởi chạy App PC (pywebview Edge WebView2 GPU)
├── RoboCAD_Studio.vbs                   # Shortcut mở nhanh App PC trên Windows (không hiện console)
├── apps/
│   └── desktop/                         # React + TypeScript + Vite + Three.js + lucide-react
│       ├── dist/                        # Bundle production được FastAPI host trực tiếp
│       └── src/
│           ├── components/
│           │   ├── Tab2DWorkspace.tsx       # Tab 1: AutoCAD 2D & 3 mặt chiếu kỹ thuật
│           │   ├── Tab3DWorkspace.tsx       # Tab 2: SolidWorks 3D B-Rep, Feature Tree, DFM
│           │   ├── TabAssemblyWorkspace.tsx # Tab 3: Lắp ghép 3D, Exploded, Section, Wiring
│           │   ├── TabSimWorkspace.tsx      # Tab 4: Mô phỏng động lực học 4-Block (MuJoCo)
│           │   ├── SimViewport3D.tsx        # 3D Playback Viewport cho Tab 4
│           │   ├── TelemetryCharts.tsx      # Biểu đồ SVG Torque, Battery, Odometry
│           │   ├── TabMathLabWorkspace.tsx  # Tab 5: Formula ODE, CARE LQR & Codegen
│           │   ├── TabAdvisorWorkspace.tsx  # Tab 6: Auto Sizing Advisor & A/B Compare
│           │   ├── TabSlamWorkspace.tsx     # Tab 7: 2D Map Editor, LiDAR Radar & SLAM Canvas
│           │   ├── AiCopilotDrawer.tsx      # Ngăn kéo AI Design Co-Pilot đa nhà cung cấp
│           │   ├── LibraryDrawers.tsx       # Kho bản vẽ đã lưu & Mẫu Robot MJCF/URDF
│           │   └── CadViewport.tsx          # 3D B-Rep Viewport (Face/Edge Pick, Section, Caliper)
│           ├── types/robocad.ts             # Toàn bộ TypeScript interfaces cho 7 Tab + AI
│           ├── utils/desktopBridge.ts       # Cầu nối Web / Native PC App
│           ├── styles.css                   # Theme dark CAD chuyên nghiệp
│           └── App.tsx                      # Shell 7 Tab + Command Palette + Autosave
├── engines/
│   ├── server.py                        # FastAPI Sidecar v4.0 (127.0.0.1:18472)
│   ├── cache_manager.py                 # Content-Addressable Cache (SHA-256)
│   ├── report_exporter.py               # A/B Snapshots & HTML Technical Report
│   ├── ai_copilot/
│   │   └── designer.py                  # Gemini / OpenAI / Ollama / Offline + Self-Healing
│   ├── cad_kernel/
│   │   ├── standards.py                 # ISO Fasteners M2-M8, Hole Spec & DFM Validator
│   │   ├── parametric_cad.py            # B-Rep build123d, Edge/Face metadata, Export DXF/STL/STEP/3MF
│   │   ├── feature_engine.py            # Feature tree (Loft, Sweep, Dome, Pattern, Boss, Split)
│   │   ├── library_manager.py           # CRUD vật liệu & đinh vít/phụ kiện
│   │   ├── wizards.py                   # Parametric Wizards
│   │   └── hardware_shapes.py           # Nạp & dựng .STEP cho Hardware Registry
│   ├── assembly_engine/
│   │   ├── mate_system.py               # Mate Connectors, CoM, Support Polygon, Interference
│   │   └── mjcf_loader.py               # Loader MJCF/URDF + STL thật & cắt 3 mặt chiếu
│   ├── sim_mujoco/
│   │   ├── mjcf_exporter.py             # Chuyển lắp ráp 4-Block sang MJCF
│   │   ├── simulator.py                 # MuJoCo Runner + FormulaSimController Bridge
│   │   └── calibration.py               # Real-to-Sim calibration
│   ├── math_lab/
│   │   └── solver.py                    # Safe AST ODE RK4, SciPy LQR & Codegen (.m/.h/.py)
│   ├── sizing_advisor/
│   │   └── advisor.py                   # Auto Sizing Engine (Motor/Battery/Driver/Board/Material)
│   ├── slam_sandbox/
│   │   └── slam_engine.py               # Tab 7: LiDAR Raycast, Occlusion, Occupancy Grid SLAM
│   ├── fea_calculix/                    # Phân tích ứng suất, bền mỏi S-N, truyền nhiệt
│   └── slicer_bridge/                   # Ước tính/CLI Slicer
├── library/
│   ├── materials/                       # Hồ sơ vật liệu (nhựa in, tấm cắt, kim loại)
│   ├── fasteners/                       # Danh mục ốc vít & phụ kiện chuẩn ISO
│   ├── parts/                           # 32+ linh kiện phần cứng (.part.json + .step)
│   └── templates/                       # Robot templates tích hợp (MicroDuck, Orion-Quadruped)
├── plugins/
│   ├── controllers/                     # Bộ điều khiển locomotion chuẩn
│   └── templates/                       # 4 mẫu cấu hình lắp ráp tham số
├── workspace/
│   ├── drawings/                        # Bản vẽ người dùng (projects/ & parts/)
│   ├── imported_templates/              # Gói MJCF/URDF .zip người dùng nạp ngoài
│   ├── controllers/                     # Bộ điều khiển triển khai từ Tab 5 MathLab
│   ├── exports/                         # File xuất .stl/.step/.3mf/.dxf/.m/.h/.py
│   ├── maps/                            # Bản đồ SLAM xuất ra (.yaml / .json chuẩn ROS2)
│   ├── snapshots/                       # Snapshot so sánh A/B
│   ├── reports/                         # Báo cáo kỹ thuật HTML
│   └── .ai_config.json                  # Cấu hình AI cục bộ (che API key khi trả API)
└── tests/
    └── test_engines.py                  # Bộ kiểm thử pytest end-to-end (24 test)
```

---

## 5. Trạng thái triển khai

- [x] **Tab 1 — 2D CAD & Bản vẽ kỹ thuật (AutoCAD):** Vẽ phác thảo 2D đa hình học, đơn vị/khổ giấy/khung tên, bản vẽ kỹ thuật 3 mặt chiếu + 1 góc 3D, tự động phát hiện lỗ & xuất `.DXF`.
- [x] **Tab 2 — 3D Solid Parametric B-Rep (SolidWorks):** Dựng khối B-Rep đầy đủ (`extrude`, `revolve`, `loft`, `sweep`, `dome`, `shell`, `fillet`, `chamfer`, `hole_wizard`, `pattern_3d`, `mounting_boss`, `split_body`), chọn mặt/cạnh 3D, Sketch-on-Face tự do, DFM & xuất `.STL`/`.3MF`/`.STEP`.
- [x] **Tab 3 — Lắp ghép 3D & Hardware Registry:** Kho 32+ linh kiện chuẩn, nạp robot mẫu MJCF/URDF + STL thật (`MicroDuck`, `Orion-Quadruped`, `.zip`), phân rã, mặt cắt chéo, đi dây & chiếu lỗ bắt vít về Tab 1.
- [x] **Tab 4 — Mô phỏng Động lực học 4-Block (MuJoCo):** Động lực học vật lý thực với MuJoCo 4.1.0, dừng/hủy mô phỏng, replay 3D, cảm biến nhiễu Encoder/IMU/Contact, sụt áp pin & nhận bộ điều khiển từ Tab 5.
- [x] **Tab 5 — MathLab (ODE, SciPy LQR & Sinh mã):** Safe AST + RK4 + `solve_continuous_are`, 6 preset điều khiển, 3 đồ thị SVG, sinh mã `.m`/`.h`/`.py` & triển khai thẳng sang Tab 4.
- [x] **Tab 6 — Auto Sizing Advisor & So sánh A/B:** Xếp hạng tự động Motor/Pin/Driver/Board/Vật liệu từ Tab 4 + Tab 5 + Tab 2, áp dụng 1 chạm và xuất báo cáo HTML.
- [x] **Tab 7 — Map, Sensor & SLAM Sandbox:** 3 bản đồ mẫu, trình vẽ vật cản & waypoint 2D, kiểm tra góc khuất LiDAR 360° từ Tab 3, raycast NumPy, Log-Odds Occupancy Grid + Scan-Matching SLAM, radar góc khuất, ROS2 JSON preview & xuất `.yaml`/`.json`.
- [x] **AI Design Co-Pilot & Native Desktop PC App:** Hỗ trợ Gemini / OpenAI / Ollama / Offline kèm tự sửa lỗi OpenCascade; chạy trực tiếp trên cửa sổ PC `pywebview` Edge WebView2 GPU qua `RoboCAD_Studio.vbs`.
