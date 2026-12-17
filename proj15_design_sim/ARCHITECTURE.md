# RoboCAD Studio — Tài liệu Kiến trúc & Lộ trình Phát triển (v3.0)

Tài liệu này định nghĩa kiến trúc tổng thể **6 Mô-đun / 6 Tab làm việc liên hoàn** cho ứng dụng **All-in-One Robotics Co-Design Studio** mã nguồn mở (thay thế quy trình rời rạc SolidWorks/Fusion 360 + Ansys + Excel tính motor + MuJoCo + ROS2/SLAM), phục vụ thiết kế, kiểm chứng, chọn linh kiện và chế tạo robot (2 bánh, 4 bánh, 4 chân, 2 chân, tay máy) từ A đến Z.

---

## 1. Mục tiêu cốt lõi & Quy trình 6 Tab khép kín

| Tab | Tên mô-đun | Phạm vi kỹ thuật chính | Đầu ra chuẩn hóa |
| :--- | :--- | :--- | :--- |
| **Tab 1** | **Part Studio & DFM (CAD 3D & Cắt 2D)** | Dựng chi tiết tham số B-Rep cho **In 3D (FDM)**, **Cắt Laser/CNC 2D** và **Phay CNC 3 trục**; chuẩn hóa **lỗ bắt vít ISO** (`Clearance`, `Tap Pilot`, `Heat-Set Insert`, `Counterbore`, `Countersink`), tự sinh **đinh vít/đai ốc/vòng đệm/insert chuẩn ISO** hiển thị trực tiếp lên mô hình, kiểm tra **DFM sản xuất** và thư viện **vật liệu chuẩn** (nhựa in, tấm cắt, kim loại). | `.STL`, `.3MF`, `.STEP`, **`.DXF` 2D**, Bản vẽ kỹ thuật 2D, BOM ốc vít, Ma trận quán tính & Khối lượng |
| **Tab 2** | **Assembly & Hardware Registry** | Ghép chi tiết tự vẽ với linh kiện ngoài (`.STEP` + `.part.json`: Motor, Servo, Board ESP32/Pi, Pin, LiDAR, Vòng bi) qua **Mate Connectors** (`Fixed`, `Revolute`, `Prismatic`, `Continuous`); tự sinh trụ đỡ PCB, kiểm tra va chạm tĩnh (**Interference Check**), hiển thị **Trọng tâm tổng (CoM)** & **Đa giác chân đế (Support Polygon)**; hỗ trợ 4 dòng **Robot Templates**. | Cụm lắp ráp hoàn chỉnh, sơ đồ khớp động học, báo cáo va chạm & ổn định tĩnh |
| **Tab 3** | **Unified Sim Core (Locomotion 4-Block)** | Tối giản mô phỏng động lực học đa robot theo **4 giao diện chuẩn cắm rút**: (1) `Weight/Inertia` tự đồng bộ từ CAD/Slicer, (2) `Actuator` (mô-men, tốc độ, hiệu suất, trễ), (3) `Sensor` (Encoder, IMU noise/drift, Contact, LiDAR 2D raycast), (4) `Control` (`action = policy(obs)` cho PID, Diff-Drive, Mecanum, IK, ONNX RL). | File `.MJCF`/`.URDF`, quỹ đạo di chuyển, Peak/RMS Torque, RPM, dòng điện & sụt áp pin |
| **Tab 4** | **Environment, Loads & FEA** | Mô phỏng lực ngoại vi xung quanh: trọng lực, ma sát bề mặt, lực cản không khí, áp suất bề mặt, phản lực khớp & **tải va đập (Drop/Stumble Shock)** bơm trực tiếp từ Tab 3 lên đúng `Face ID`; giải ứng suất trực hướng, **Auto Print-Orientation Advisor**, bền mỏi $S-N$ và **truyền nhiệt** cảnh báo vượt ngưỡng $T_g$. | Bản đồ nhiệt Stress/Thermal 3D, Hệ số an toàn (SF), Hướng đặt bàn in tối ưu, deck CalculiX `.inp` |
| **Tab 5** | **Auto Sizing, Slicer & A/B Comparison** | Vòng lặp phản hồi **chọn động cơ & vật liệu tối ưu** dựa trên Torque/RPM/SF thực đo; kết nối **OrcaSlicer / PrusaSlicer CLI** lấy gram nhựa & thời gian in thực; lưu **Snapshot so sánh A/B** và xuất **Báo cáo Kỹ thuật HTML/PDF + BOM mua hàng**. | Đề xuất đổi Motor/Pin/Vật liệu, Bảng so sánh A/B, BOM chi phí, Báo cáo HTML/PDF |
| **Tab 6** | **Map, Sensor & SLAM Sandbox** | Trình dựng **Bản đồ 2D/2.5D** (tường, vật cản, hành lang, dốc), mô phỏng tia **LiDAR 2D (raycasting)** + **IMU/Odometry có nhiễu** gắn theo vị trí thực trên khung robot ở Tab 2; chạy **2D Occupancy Grid Mapping / Scan Matching SLAM** & kiểm chứng che khuất cảm biến trước khi lắp thật; hỗ trợ bridge chuẩn `/scan`, `/odom`, `/cmd_vel`. | Occupancy Grid Map, quỹ đạo thật vs ước lượng (ATE error), kiểm tra góc khuất LiDAR |

---

## 2. Kiến trúc hệ thống 4 tầng

| Tầng hệ thống | Công nghệ & Thư viện lõi | Vai trò chính |
| :--- | :--- | :--- |
| **Tầng 1: Desktop UI & 3D/2D Viewport** | **Tauri (Rust) + React + TypeScript + Three.js** (`@react-three/fiber`, `lucide-react`) | Giao diện 6 Tab, 3D Viewport hỗ trợ Face ID Pick, Section Plane, Quick Caliper, Overlay Đinh vít 3D, Bản vẽ 2D Cut Preview, CoM/Support Polygon, Bản đồ nhiệt FEA và 2D Map/SLAM Canvas. |
| **Tầng 2: Điều phối & Caching** | **Rust Core + Local FastAPI + Binary IPC (`RCAD`) + Content-Addressable Cache** | Quản lý vòng đời tiến trình Python sidecar; băm SHA-256 tham số CAD/Mesh để tái sử dụng tức thì trên CPU. |
| **Tầng 3: Các Bộ giải Kỹ thuật (Python)** | **`build123d` + `ezdxf`**, **ISO Standards/DFM**, **Assembly Engine**, **`MuJoCo` + Sensor Sim**, **FEA/CalculiX**, **Slicer CLI**, **2D Raycast SLAM** | Dựng khối B-Rep, xuất DXF/STL/STEP/3MF, kiểm tra DFM, lắp ráp động học, mô phỏng locomotion + cảm biến, giải bền/mỏi/nhiệt và dựng bản đồ SLAM. |
| **Tầng 4: Thư viện & Hệ sinh thái Plugin** | **JSON Manifests + Python Plugin API** | Kho vật liệu chuẩn (In 3D, Tấm cắt Laser/CNC, Kim loại CNC), Smart Hardware Registry (`.STEP` + `.part.json`), Controller Plugins và Robot Templates. |

---

## 3. Chuẩn hóa 4 Block Mô phỏng Tối giản (Unified Sim Core)

Để tránh lặp code mô phỏng cho từng loại robot, mọi kịch bản mô phỏng ở Tab 3 và Tab 6 tuân theo đúng 4 thành phần chuẩn:

1. **Weight & Inertia Block:** Lấy tự động từ CAD B-Rep (`build123d`) + hệ số vật liệu + khối lượng Slicer/Real-to-Sim Calibration + datasheet linh kiện ngoài.
2. **Actuator Block:** Đặc tuyến thực gồm `stall_torque_nm`, `no_load_rpm`, `gear_efficiency`, `kp/kd`, `damping`, `control_delay_ms` và giới hạn dòng điện gắn liền với mô hình sụt áp pin.
3. **Sensor Block:** Gắn lên tọa độ thực của khung lắp ráp với mô hình nhiễu cấu hình được:
   * `WheelEncoder`: độ phân giải xung (PPR) + slip.
   * `IMU`: Gaussian noise + gyro bias drift.
   * `Lidar2D`: góc quét, số tia, tầm đo max, nhiễu khoảng cách, kiểm tra tự che khuất bởi khung robot.
   * `ContactSensor`: lực phản ứng tiếp xúc mặt đất (cho robot chân).
4. **Control Block:** Giao diện thống nhất `compute_action(obs, t) -> targets`, cắm được mọi bộ điều khiển (`diff_drive`, `mecanum`, `ik_quadruped`, `onnx_runner`, `slam_navigator`).

---

## 4. Cấu trúc thư mục dự án

```text
proj15_design_sim/
├── ARCHITECTURE.md                  # Tài liệu Kiến trúc tổng thể (v3.0)
├── apps/
│   └── desktop/                     # Tauri (Rust) + React + TypeScript + Three.js
│       ├── src/
│       │   ├── components/
│       │   │   ├── CadTab.tsx       # Tab 1: Part Studio, ISO Fasteners, DFM, 2D/3D Export
│       │   │   ├── CadViewport.tsx  # 3D Viewport (Face ID, Section, Caliper, Fasteners, Heatmap)
│       │   │   ├── Drawing2DPreview.tsx # Bản vẽ cắt 2D & kích thước kỹ thuật (DXF preview)
│       │   │   └── TelemetryCharts.tsx  # Biểu đồ SVG Torque, Voltage Sag, Current
│       │   ├── types/robocad.ts     # Strict TypeScript contracts
│       │   └── App.tsx              # Khung 6 Tab tổng thể
│       └── src-tauri/               # Rust sidecar lifecycle manager
├── engines/
│   ├── cache_manager.py             # Content-Addressable Cache (SHA-256)
│   ├── cad_kernel/
│   │   ├── standards.py             # Chuẩn đinh vít ISO M2-M8, lỗ chuẩn, DFM Validator
│   │   ├── parametric_cad.py        # B-Rep build123d, Mesh/Face ID, STL/STEP/3MF/DXF export
│   │   ├── wizards.py               # 7 Parametric Wizards (3D Print + 2D Laser/CNC + Fasteners)
│   │   └── hardware_shapes.py       # Nạp & dựng .STEP cho Smart Hardware Registry
│   ├── assembly_engine/             # Tab 2: Mate Connectors, CoM, Support Polygon, Interference
│   ├── sim_mujoco/                  # Tab 3: MJCF, 4-Block Sim, Sensors, Voltage Sag, Calibration
│   ├── fea_calculix/                # Tab 4: Orthotropic FEA, Print Orientation, S-N Fatigue, Thermal
│   ├── slicer_bridge/               # Tab 5: OrcaSlicer/PrusaSlicer CLI & Estimator
│   ├── slam_sandbox/                # Tab 6: 2D Map Editor, LiDAR Raycast, Occupancy Grid SLAM
│   ├── report_exporter.py           # A/B Snapshots & HTML/PDF Technical Report
│   └── server.py                    # Local FastAPI Sidecar (127.0.0.1:18472)
├── plugins/
│   ├── controllers/                 # diff_drive.py, mecanum.py, ik_quadruped.py, onnx_runner.py
│   └── templates/                   # 2_wheel_balancer, 4_wheel_rover, quadruped_4leg, biped_microduck
├── library/
│   ├── materials/                   # 3d_print_profiles.json (In 3D, Tấm cắt Laser/CNC, Kim loại)
│   └── parts/                       # Smart Hardware Registry (.part.json + step/*.step)
├── workspace/                       # Exports (.stl/.step/.3mf/.dxf), Snapshots, Reports, Maps
└── tests/                           # Bộ kiểm thử pytest end-to-end cho từng Tab
```

---

## 5. Lộ trình triển khai theo từng Tab

- [x] **Tab 1 — Part Studio & DFM (CAD 3D & Cắt 2D):** Chuẩn hóa lỗ bắt vít ISO (`M2–M8`, Clearance/Tap/Heat-Set Insert/Counterbore/Countersink), tự sinh đinh vít 3D chuẩn gắn vào lỗ, 7 Parametric Wizards (gồm cả L-Bracket & chi tiết tấm cắt), chế độ sản xuất (`3D Print FDM`, `Laser Cut 2D`, `CNC 2D`, `CNC 3-Axis`), kiểm tra DFM tự động, xem bản vẽ cắt 2D và xuất `.STL`/`.3MF`/`.STEP`/`.DXF`.
- [ ] **Tab 2 — Assembly & Hardware Registry (Nâng cấp tương tác):** Trình ghép Mate Connector tương tác trực quan, thêm/xóa/di chuyển linh kiện từ thư viện ngoài (`.STEP`), nạp thêm cảm biến LiDAR/IMU vào Registry, cảnh báo va chạm highlight trực tiếp trên 3D.
- [ ] **Tab 3 — Unified Sim Core (Locomotion 4-Block):** Tách rõ 4 block `Weight + Actuator + Sensor + Control`, phát lại animation chuyển động 3D trong Viewport, thêm mô phỏng nhiễu Encoder/IMU và tùy chỉnh tham số Controller trực tiếp.
- [ ] **Tab 4 — Environment, Loads & FEA:** Liên kết trực tiếp ngoại lực/va đập từ Tab 3 lên từng `Face ID`, tùy biến môi trường (độ dốc, gió, ma sát) và trực quan hóa độ võng/bản đồ nhiệt.
- [ ] **Tab 5 — Auto Sizing, Slicer & A/B:** Bộ gợi ý tự động chọn Động cơ/Pin/Vật liệu đạt hệ số an toàn mục tiêu (Closed-Loop Sizing Advisor), đồng bộ khối lượng từ Slicer CLI, so sánh A/B và xuất Báo cáo HTML/PDF.
- [ ] **Tab 6 — Map, Sensor & SLAM Sandbox:** Trình vẽ bản đồ 2D/2.5D, mô phỏng tia LiDAR 2D raycast theo tọa độ gắn thực tế trên robot, dựng bản đồ Occupancy Grid SLAM thời gian thực và chấm sai số quỹ đạo.
