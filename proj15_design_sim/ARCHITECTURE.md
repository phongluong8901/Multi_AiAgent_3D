# RoboCAD Studio — Tài liệu Kiến trúc & Lộ trình Phát triển (v2.3)

Tài liệu này định nghĩa mục tiêu, kiến trúc kỹ thuật có tính mở rộng cao và lộ trình xây dựng một ứng dụng **All-in-One (CAD - Vật liệu - Lắp ráp - Động lực học - Sức bền, Mỏi & Nhiệt)** mã nguồn mở hoàn toàn, thay thế SolidWorks/Ansys để thiết kế, kiểm chứng và chế tạo đa dạng các dòng robot (2 bánh, 4 bánh, 4 chân, 2 chân như MicroDuck, tay máy), khung cơ khí và vỏ mạch in 3D/CNC.

## 1. Mục tiêu cốt lõi (All-in-One & Mở rộng đa nền tảng)

1. **Tự vẽ 3D, Sinh cấu kiện nhanh & Chuẩn hóa chế tạo (CAD & DFM):**
   * Dựng khung robot, vỏ hộp mạch tham số chính xác (B-Rep); tích hợp **Parametric Wizards** để sinh nhanh bánh răng, khung nhôm định hình, ngàm servo, vỏ hộp ngàm gài.
   * **Nạp nhanh Module linh kiện có sẵn (Smart Hardware Registry):** Kéo thả trực tiếp ESP32, Raspberry Pi, Servo, Motor giảm tốc, Pin, Vòng bi, Ốc vít đã có sẵn kích thước `.STEP`, khối lượng chuẩn và vị trí lỗ bắt ốc.
   * Tự động bù dung sai lắp ghép khi xuất file in 3D (`.STL`/`.3MF`) hoặc xuất `.STEP` để cắt CNC.
2. **Kiến trúc Mở rộng cho mọi dòng Robot (Multi-Robot Extensibility):**
   * Lõi phần mềm không khóa cứng vào một loại robot nào. Hỗ trợ cơ chế **Plugin & Robot Template** cho phép mở rộng linh hoạt: **Robot 2 bánh tự cân bằng**, **Robot 4 bánh (Vi sai, Mecanum, Ackermann)**, **Robot 4 chân (Quadruped)**, **Robot 2 chân (Biped/MicroDuck)** và **Tay máy công nghiệp**.
3. **Thư viện Vật liệu toàn diện (Cơ tính, Nhiệt & Bề mặt):**
   * Hỗ trợ nhựa in 3D (PLA, PETG, ABS, ASA, PA-CF), kim loại (Nhôm 6061, Thép) và cao su đệm chân/lốp xe, bao gồm đầy đủ: độ cứng ($E_x, E_y, E_z$), giới hạn chảy ($\sigma_y$), giới hạn bền mỏi ($S-N$), độ nhám/trơn (ma sát trượt/lăn/xoắn theo cặp vật liệu) và nhiệt độ biến dạng nhiệt (HDT / $T_g$).
4. **Tính toán, Giả lập di chuyển & Hiệu chỉnh thực tế (Sim-to-Real & Real-to-Sim):**
   * Tự động tính khối lượng thực (đồng bộ từng gram qua **Slicer CLI**), tọa độ trọng tâm ($\text{CoM}$) và ma trận quán tính ($\text{kg}\cdot\text{m}^2$).
   * Mô phỏng đầy đủ góc quay khớp, ma sát, trọng lực, lực cản không khí, lực tiếp xúc, mô-men xoắn, **động cơ/servo thật**, **sụt áp pin** và nạp trực tiếp **AI/RL Policy (`.onnx`)** hoặc bộ điều khiển chuẩn (PID, Differential Drive, IK).
   * Tích hợp **Real-to-Sim Calibration** để nhập ngược khối lượng/ma sát đo thực tế vào hệ thống, giúp mô phỏng ngày càng chính xác.
5. **Phân tích Lực ngoại vi, Sức bền, Nhiệt học & So sánh thiết kế:**
   * Tính ứng suất, độ võng dưới **trọng lực**, **áp suất bề mặt**, **phản lực khớp**, **ma sát** và **tải va đập (Shock Load)**; đánh giá **sức bền mỏi ($N$)**, **tách lớp in 3D ($Z$)**, **gợi ý hướng đặt bàn in** và **phân tích truyền nhiệt**.
   * Hỗ trợ **So sánh nhanh 2 phiên bản (A/B Comparison)** và **Xuất Báo cáo Kỹ thuật tự động (HTML/PDF)**.

## 2. Khung sườn kiến trúc hệ thống (Modular & Extensible)

### 2.1. Mô hình 3 tầng + Lớp Plugin mở rộng

| Tầng hệ thống | Công nghệ & Thư viện lõi | Vai trò chính |
| :--- | :--- | :--- |
| **Tầng 1: Giao diện & 3D Viewport** | **Tauri (Rust) + React + TypeScript + Three.js** (`@react-three/fiber`) | Hiển thị 3D, click chọn `Face ID`, **Mặt cắt động & Thước đo nhanh**, hiển thị **CoM & Đa giác chân đế**, bảng **So sánh A/B**, hộp thoại **Parametric Wizards**, tô bản đồ nhiệt và xuất **Báo cáo HTML/PDF**. |
| **Tầng 2: Điều phối & Truyền tải** | **Rust Core + Binary IPC (WebSocket Binary / `.glb`)** | Quản lý vòng đời tiến trình Python; **Content-Addressable Caching** (chỉ tính lại chi tiết bị sửa); truyền lưới 3D nhị phân; quản lý phiên bản & Snapshot thiết kế. |
| **Tầng 3: Bộ giải kỹ thuật (Python)** | **`build123d` + `bd_warehouse`**, **Mate Connector**, **`MuJoCo` + `ONNX Runtime`**, **`Gmsh` + `CalculiX`**, **Slicer CLI** | Dựng hình B-Rep, lắp ráp hệ trục cục bộ, mô phỏng động lực học đa robot, kiểm tra sụt áp pin, cắt lớp lấy gram thật, giải FEA (cơ học, trực hướng, mỏi, nhiệt). |
| **Tầng 4: Hệ sinh thái Mở rộng (Plugins & Registry)** | **JSON/YAML Manifests + Python Plugin API** | Cho phép cắm thêm **Robot Templates** (2 bánh, 4 bánh, 4 chân, 2 chân), **Controller Plugins** (PID, IK, Differential/Mecanum, ONNX) và đồng bộ **Kho linh kiện chuẩn** (ESP32, Servo, Motor, Ốc vít). |

### 2.2. Chuẩn hóa Kho Module Linh kiện Thông minh & 4 Nguồn Thư viện Có Sẵn

Mỗi linh kiện trong `library/parts/` được đóng gói theo chuẩn **1 file `.STEP` + 1 file `.part.json`** chứa sẵn khối lượng thật (gram), tọa độ trọng tâm, vị trí **Mate Connector mặc định** (tâm lỗ vít, trục quay motor), công suất tỏa nhiệt (Watt) và đường đặc tuyến động cơ.

**4 nguồn thư viện mã nguồn mở / miễn phí để nạp nhanh linh kiện chuẩn:**
1. **`bd_warehouse` (Python - cài qua `pip`):** Thư viện mở rộng chính chủ cho `build123d`, cung cấp sẵn hàng nghìn chi tiết cơ khí tiêu chuẩn (ốc vít M2/M3/M4, đai ốc, long đền, vòng bi 608/625, bánh răng, khớp nối) đúng kích thước kỹ thuật.
2. **`kicad-packages3D` & Kho cộng đồng (GrabCAD / GitHub):** Nguồn file `.STEP` chuẩn cho các bo mạch điện tử phổ biến (ESP32 DevKit, Arduino, Raspberry Pi, STM32, mạch Buck/Boost, màn hình OLED, giắc cắm JST/USB-C).
3. **File `.STEP` & Datasheet chính hãng Motor/Servo:** Tải miễn phí trực tiếp từ các hãng phổ biến trong giới robot (**Pololu** cho motor N20/bánh xe, **Feetech** cho servo STS3215, **Dynamixel**, **StepperOnline**) để đảm bảo chuẩn kích thước từng milimet và thông số mô-men xoắn.
4. **`MuJoCo Menagerie` (Google DeepMind - GitHub):** Kho mã nguồn mở chứa sẵn thông số vật lý chuẩn (khối lượng, quán tính, ma sát khớp, thông số actuator) của nhiều dòng robot thật (2 chân, 4 chân, tay máy) để làm chuẩn tham chiếu cho file `.part.json`.

### 2.3. Cấu trúc thư mục dự án

```text
robo-cad-studio/
├── apps/
│   └── desktop/                  # Tauri (Rust) + React + Three.js Viewport
│       ├── src/                  # UI Panels, Parametric Wizards, A/B Compare, Report Exporter
│       └── src-tauri/            # File I/O, Binary IPC Bridge, Cache Manager, Python Sidecar
├── engines/                      # Backend tính toán kỹ thuật (Python .venv)
│   ├── cad_kernel/               # build123d + bd_warehouse, Parametric Wizards, Binary Mesh + Face ID
│   ├── assembly_engine/          # Hệ thống Mate Connector, Interference Check & Real-time CoM
│   ├── sim_mujoco/               # Dịch Assembly -> MJCF, Actuator thật, Voltage Sag, Calibration
│   ├── fea_calculix/             # Gmsh + CalculiX (Cơ học, Trực hướng, Mỏi, Truyền nhiệt)
│   ├── slicer_bridge/            # Gọi CLI OrcaSlicer/PrusaSlicer tính gram thật & thời gian in
│   └── server.py                 # Local Binary/WebSocket API Server
├── plugins/                      # Lớp mở rộng đa dòng robot (cắm thêm dễ dàng)
│   ├── controllers/              # diff_drive.py (2-4 bánh), mecanum.py, ik_quadruped.py, onnx_runner.py
│   └── templates/                # Khung mẫu khởi tạo nhanh: 2-wheel, 4-wheel, quadruped, biped
├── library/
│   ├── materials/                # PLA, PETG, PA-CF, Nhôm 6061, Cao su (kèm hệ số Calibration)
│   └── parts/                    # Smart Hardware Registry (.step + .part.json: ESP32, Servo, Motor, Pin)
└── workspace/                    # Dự án người dùng (JSON/YAML, Snapshots A/B, Reports, .onnx)
```

## 3. Danh sách các phần cần làm (Roadmap v1.0)

### Giai đoạn 1: Khung sườn, Lõi CAD, Wizards & Kho Linh kiện
- [ ] Khởi tạo repo, môi trường Python (`.venv`) và ứng dụng Tauri + React + Three.js.
- [ ] Cấu hình Rust (`lib.rs`) bật/tắt tiến trình `engines/server.py` và xây dựng **Content-Addressable Caching** để chạy mượt trên CPU.
- [ ] Xây dựng `cad_kernel`: dựng khối tham số (`build123d`), tích hợp `bd_warehouse` (ốc vít, vòng bi) và xuất lưới **nhị phân** kèm `Face ID`.
- [ ] Xây dựng **Parametric Wizards** (sinh nhanh Bánh răng, Khung nhôm 2020/3030, Ngàm Servo, Vỏ hộp ngàm gài).
- [ ] Xây dựng **Smart Hardware Registry** (định dạng `.step` + `.part.json`) nạp sẵn bộ linh kiện phổ biến (ESP32, STS3215/MG996R, Motor JGA25/N20, Pin 18650/LiPo) và kho vật liệu chuẩn.
- [ ] Xây dựng công cụ Viewport: **Mặt cắt động (Section Plane)** và **Thước đo nhanh (Caliper)**.

### Giai đoạn 2: Lắp ráp Mate Connector, CoM & Đa dòng Robot
- [ ] Xây dựng hệ **Mate Connector** để ghép khớp nhanh (Fixed, Revolute, Prismatic, Continuous Wheel) kèm giới hạn góc quay ($\theta_{\min}, \theta_{\max}$).
- [ ] Hiển thị điểm **Trọng tâm tổng (Total CoM)** và hình chiếu xuống mặt phẳng chân đế / 4 bánh xe theo thời gian thực.
- [ ] Kiểm tra va chạm tĩnh (Interference Check) và công cụ tự sinh trụ đỡ (standoff) từ file `.STEP` bo mạch PCB.
- [ ] Xây dựng kiến trúc **Plugin Template** cho các cấu hình robot phổ biến (2 bánh, 4 bánh, 4 chân, 2 chân).

### Giai đoạn 3: Mô phỏng Động lực học, Calibration & Chọn mua đồ (MuJoCo)
- [ ] Trình dịch tự động từ cụm lắp ráp Mate Connector sang file `.mjcf` (hỗ trợ cả bánh xe lăn liên tục lẫn khớp chân).
- [ ] Xây dựng các **Controller Plugin** cơ bản: `diff_drive` (robot 2-4 bánh), `mecanum`, `ik_solver` (4 chân/2 chân) và `onnx_runner` (chạy AI/RL Policy train từ Colab).
- [ ] Gán **Actuator Profile thật**, môi trường (trọng lực, ma sát bề mặt, lực cản không khí), **mô phỏng sụt áp pin** và kịch bản tải va đập (Drop/Stumble Test).
- [ ] Xây dựng **Real-to-Sim Calibration**: cho phép nhập ngược khối lượng cân thực tế hoặc ma sát đo được để tự động cập nhật hệ số hiệu chỉnh vào thư viện.
- [ ] Xuất **Bảng tính chọn mua linh kiện** (Peak/RMS Torque, RPM, Watt, Pin).

### Giai đoạn 4: Phân tích Lực ngoại vi, Sức bền mỏi & Nhiệt học (FEA)
- [ ] Tích hợp `Gmsh` (`C3D10`) và `CalculiX` (`ccx`) chạy ngầm.
- [ ] Hỗ trợ đầy đủ ngoại lực: **Trọng lực**, **Áp suất bề mặt**, **Phản lực khớp / Tải va đập** bơm từ MuJoCo lên đúng `Face ID`.
- [ ] **Auto Print-Orientation Advisor:** Gợi ý hướng đặt bàn in tối ưu chịu lực và xoay trục vật liệu trực hướng ($E_x, E_y, E_z$).
- [ ] Hậu xử lý **Sức bền mỏi ($S-N$)** và **Phân tích Truyền nhiệt (`*HEAT TRANSFER`)** cảnh báo vùng vượt ngưỡng mềm nhựa ($T_g$).

### Giai đoạn 5: Slicer CLI, So sánh A/B & Xuất Báo cáo Kỹ thuật
- [ ] Tích hợp **OrcaSlicer / PrusaSlicer CLI** để lấy khối lượng nhựa chính xác từng gram (đổ ngược vào MuJoCo) và thời gian in thực tế.
- [ ] **So sánh nhanh 2 phiên bản (A/B Design Comparison):** Lưu Snapshot và đối chiếu trực tiếp khối lượng, CoM, Torque, Hệ số an toàn, thời gian in giữa 2 phương án vật liệu/thiết kế.
- [ ] **Xuất Báo cáo Kỹ thuật tự động (HTML/PDF):** Tự động tổng hợp ảnh 3D, biểu đồ Torque/RPM, bản đồ ứng suất/nhiệt độ và bảng BOM.
- [ ] Xuất `.3MF`/`.STL` (đã xoay hướng in + bù dung sai), `.STEP` (CNC nhôm) và bảng BOM.

## 4. Chiến lược triển khai thực tế (Engine trước, Giao diện sau)

1. **Bước 1 (Lõi Python + Registry):** Dựng lõi `build123d` + tạo trước 5–10 linh kiện mẫu trong `library/parts/` -> xuất `.mjcf` chuẩn.
2. **Bước 2 (Kiểm chứng trên Robot đầu tiên):** Chạy thử nghiệm với MicroDuck (hoặc 1 xe 4 bánh đơn giản) để test luồng chuyển động, sụt áp pin và xuất bảng mua đồ.
3. **Bước 3 (Kiểm bền & In thử):** Chạy `Gmsh` + `CalculiX` cho chi tiết chịu lực -> xuất `.STL` bù dung sai -> in thử và dùng **Real-to-Sim Calibration** hiệu chỉnh lại thông số nhựa thực tế.
4. **Bước 4 (Đóng gói App):** Bọc giao diện **Tauri + Three.js** lên trên để dùng lâu dài cho mọi dự án robot và vỏ mạch.

## 5. Các nâng cấp cho tương lai (v2.0+)

1. **Local MCP Server (AI Co-Pilot):** Mở toàn bộ chức năng dựng khối, lắp ráp, chạy MuJoCo và FEA theo chuẩn MCP để ra lệnh thiết kế bằng ngôn ngữ tự nhiên qua AI.
2. **Trình vẽ phác thảo 2D trực quan (Visual 2D Sketcher):** Vẽ đường thẳng, cung tròn bằng chuột kèm ràng buộc kích thước/vuông góc.
3. **Khí động học chuyên sâu (CFD - OpenFOAM):** Phục vụ thiết kế drone, cánh quạt tốc độ cao.