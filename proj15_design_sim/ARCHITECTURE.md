# RoboCAD Studio — Tài liệu Kiến trúc Hệ thống (v7.0)

Tài liệu này định nghĩa kiến trúc hoàn chỉnh **8 Tab làm việc liên hoàn chuẩn công nghiệp** + **AI Design Co-Pilot** + **Ứng dụng Desktop PC (Neutral-Obsidian Studio, Tauri v2 NSIS & Edge WebView2 GPU)** cho nền tảng **All-in-One Robotics Co-Design & Manufacturing Studio**.

---

## 1. Quy trình 8 Tab khép kín

| Tab | Tên mô-đun | Năng lực kỹ thuật lõi (v7.0) | Đầu ra chuẩn sản xuất |
| :--- | :--- | :--- | :--- |
| **Tab 1** | **2D CAD & ISO Paperspace (AutoCAD)** | Phác thảo 2D tham số, Offset/Fillet/Ràng buộc, Nhập/Xuất `.DXF` 2 chiều, Biến `fx`, Khổ giấy & Khung tên, 4 góc nhìn **3 mặt chiếu + 1 trục đo 3D** cập nhật tức thời từ Tab 2, **Paperspace Drafting thủ công** (`Ghim K.Thước` + dung sai `ISO 286` `H7/g6`..`H7/p6`, ghi chú **GD&T ISO 1101**, Hoàn tác/Xóa) xuất trực tiếp vào layer `MANUAL_DIM` & `GDT_CALLOUT`. | `.DXF` 1:1 (2D & 3 mặt chiếu + manual dims + GD&T), `.SVG` in ấn vector |
| **Tab 2** | **3D Solid Parametric B-Rep & CAM (SolidWorks / Fusion 360)** | Nhân OpenCascade (`build123d`), **Vẽ trực tiếp 3D WebGL trên 3 mặt gốc `XY/XZ/YZ` hoặc mặt khối 3D + kéo đùn Push/Pull Arrow**, `extrude_boss` có **góc thoát khuôn `draft_angle_deg`**, `revolve_boss`, **`revolve_cut`**, `loft_boss`, `sweep_boss`, `dome`, `curved_wall`, **`rib` (ke tam giác/chữ nhật)**, **`gear_involute` (bánh răng thân khai toán học ISO)**, `mounting_boss`, `split_body`, `pattern_3d`, FEM 3D bậc hai `gmsh C3D10 + scipy.sparse`, **CAM CNC 3-axis G-code (`.nc` GRBL/Fanuc)**. | `.STEP`, `.STL`, `.3MF`, `.nc` G-code CNC, Heatmap FEM 3D |
| **Tab 3** | **3D Assembly & Mate Solver (SolidWorks Assembly)** | 36 linh kiện phần cứng thực + GitHub templates (MicroDuck, Orion-Quadruped), kiểm tra va chạm tam giác 3D thật (`trimesh` BVH), **Bộ giải hệ ràng buộc đa khớp Gauss-Seidel (`solve_assembly_mates`: `coincident`, `concentric`, `distance`, `revolute` Rodrigues 3D, báo `Residual mm`, `DOF`, xung đột siêu tĩnh)**, phân rã cụm, mặt cắt 3D, đi dây ERC/AWG. | Cụm `.STEP`/`.GLB`/`.STL`, BOM Excel `.xlsx`/`.csv`, Hand-off sang Tab 8 |
| **Tab 4** | **MuJoCo Dynamics & LBM Navier-Stokes CFD** | Vật lý **MuJoCo 4.1.0**, ONNX RL policy từ Colab, nhiệt lực & click từng khối xem ứng suất/mô-men/đẩy lực sang FEM Tab 2, thả vật cản va đập, **Hiệu chuẩn HIL CSV (Sim-vs-Real)**, **Hầm gió 3D + Bộ giải Navier-Stokes 2D Lattice-Boltzmann (LBM D2Q9, 96x40, 180 bước)** tính trực tiếp trường vận tốc `|u|`, áp suất `Cp`, độ xoáy Kármán & hệ số `Cd/Cl` theo phương pháp trao đổi động lượng + **3D `DataTexture` Slice Plane** + 18 streamline 3D. | `.MJCF`/`.URDF`/`.SDF`, CSV Telemetry, Báo cáo CFD LBM, HIL Calibration |
| **Tab 5** | **MathLab & Simulink Pro** | 4 phân hệ tích hợp: **(1) Robotics 3D Toolbox** (DH SE(3), 6-DOF DLS IK kiểu MoveIt, RNEA, Quintic Trajectory), **(2) AST ODE / SciPy CARE LQR / Auto-Tune PID / Bode Jacobian / g++ SIL**, **(3) Kalman & Extended Kalman Filter (EKF ma trận)**, **(4) Simulink Block Diagram Editor** (kéo-thả khối `Source`, `Sum`, `PID`, `Gain`, `Saturation`, `Plant1st`, `Plant2nd`, `Integrator`, `Scope`, nối dây, RK4 Scope thời gian thực & sinh code `C++17`/`Python`/`MATLAB .m`). | Mã `.m`/`.h`/`.hpp`/`.py`, Bộ điều khiển triển khai sang Tab 4 |
| **Tab 6** | **Auto Sizing Advisor & Pareto Optimizer** | Hợp nhất tải thực từ Tab 2/4/5 để chấm điểm 6 nhóm (`motors`, `batteries`, `drivers`, `boards`, `sensors`, `materials`), **Bộ tối ưu đa mục tiêu Pareto Frontier** (quét 64 tổ hợp Motor x Pin x Vật liệu, lọc cấu hình không bị trội, gắn nhãn `Siêu nhẹ` / `Rẻ nhất` / `Chạy lâu nhất` / `Cân bằng tối ưu`, click áp dụng thẳng sang Tab 2 & Tab 3), **Form `+ Thêm linh kiện hãng ngoài`** (`POST /api/registry/parts`), so sánh A/B & HTML Report. | BOM tối ưu, Biên Pareto, Báo cáo HTML & `.xlsx` |
| **Tab 7** | **Live Gazebo Harmonic + RViz2 + Nav2 BT & Fleet** | Engine chạy 60 FPS trực tiếp: **Động lực học bậc 2** (giới hạn gia tốc & va chạm đàn hồi), **Nav2 Behavior Tree** (`IDLE`/`FOLLOWING`/`AVOIDING`/`RECOVERY_BACKUP`/`RECOVERY_SPIN`/`GOAL_REACHED`), **Multi-Waypoint Patrol**, **Multi-Robot Fleet (1–3 AMR tự hành né nhau)**, LiDAR 180 tia, RealSense D435i Depth PointCloud2, OccupancyGrid + Costmap2D, A* + DWA, lưu bền snapshot sang `App.tsx`/autosave. | Gói ROS2 Nav2/Gazebo `.zip` (`nav2_params.yaml`, `.sdf`, `.pgm`, `.yaml`, `launch.py`) |
| **Tab 8** | **KiCad 8 / Altium Pro PCB & PCBA 3D** | ECAD 3 khung nhìn: **PCB 2 Lớp & 4 Lớp (`F.Cu`, `In1.Cu`, `In2.Cu`, `B.Cu`)**, **Grid A* Obstacle-Avoiding Router** (giữ nguyên đường mạch tay `manual: true`), **Undo/Redo 25 bước (`Ctrl+Z`/`Ctrl+Y`)**, máy tính **IPC-2221** & **IPC-2141A trở kháng đơn/vi sai** (`50/90/100/120 Ohm` cho RF/USB/Ethernet/CAN), sơ đồ nguyên lý IEEE/IEC cross-probing sang 2D/3D, 3D PCBA PBR 5 màu phủ xanh, lưu bền `pcbDoc` sang `App.tsx`/autosave. | Gói JLCPCB `.zip` (RS-274X Gerber + `In1`/`In2` 4 lớp, Excellon `.drl`, KiCad 7/8 `.kicad_pcb`/`.kicad_sch`, BOM & CPL CSV) |

---

## 2. Giao diện & Lưu bền Dữ liệu

- **Neutral-Obsidian Desktop Shell:** Activity Rail dọc bên trái (`56px`) cho 8 Tab, Header tối giản `40px` (`Ctrl+K` Command Bar, nút `Xuất`, chế độ `Focus 3D`), bảng màu `#0b0c10` / `#12141a` / `#181b23` + `#2f81f7`, chuẩn Zero-Emoji (chỉ dùng icon SVG `lucide-react`).
- **Lưu bền xuyên suốt 8 Tab:** `App.tsx` giữ state đầy đủ cho cả `parts`, `assemblyItems`, `assemblyWires`, `assemblyMates`, `pcbDoc` (Tab 8) và `slamWorldSnapshot` (Tab 7 — vật cản, waypoint, đội hình fleet) trong `localStorage` autosave (`robocad_autosave_v1`) và file dự án `.robocad.json` (`version: "7.0"`).
- **Hybrid Rust Native Compute (`engines/rust_core/robocad_rust_core.dll`, v7.2):** Crate Rust thuần (`std` + đa luồng `std::thread::scope`, `opt-level = 3`, `lto = true`, nạp qua `ctypes` ở `engines/rust_accel.py` với fallback NumPy tự động) tăng tốc 3 nhân lặp nặng nhất: **LBM D2Q9 CFD 160x64x240 đa luồng (Tab 4)**, **PCB 2/4-Layer Flat-Array A\* Router (Tab 8)**, và **2D LiDAR Batch Raycaster (Tab 7)**. Kèm **Built-in ONNX Policy Zoo** (`library/policies/` & `library/slam_policies/`) chạy thật bằng `onnxruntime`.

---

## 3. Kiểm thử & Đóng gói

- Backend verification: `engines\.venv\Scripts\pytest.exe tests\test_engines.py -v` (59 tests covering v1–v10 across all 8 tabs).
- Frontend production build: `cd apps\desktop ; npm run build` (0 TypeScript errors).
- Desktop Installer: Tauri v2 NSIS (`apps/desktop/src-tauri/tauri.conf.json`, `version: "7.0.0"`) & PyWebView (`desktop_app.py`).
