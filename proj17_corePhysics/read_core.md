# Kiến trúc Core Vật lý 3D (`multi_physics_core_3D`) — Tài liệu Chuyển giao sang Dự án mới

Tài liệu tổng hợp toàn bộ kiến trúc mã nguồn, các bộ giải vật lý (Solvers), luồng ghép nối (Coupling), cấu trúc giao diện 3D Studio và bộ 40 bài test kiểm chứng để bạn mang `src/physics/` sang dự án khác và phát triển tiếp ngay lập tức.

---

## 1. Stack Công nghệ & Nguyên tắc Thiết kế

- **Ngôn ngữ:** Rust (2021 edition), chạy đa luồng song song bằng `rayon 1.12`.
- **Lõi vật lý cứng & đa khớp:** `rapier3d 0.22` (Fixed-timestep `dt = 0.002 s` / `500 Hz`, Featherstone Multibody cho robot 14 khớp, CCD chống xuyên vật).
- **Render 3D & UI:** `bevy 0.14` + `bevy_egui 0.29` (HDR + Bloom + Tonemapping, nhúng font TrueType tiếng Việt, 100% vector icon CAD).
- **Nguyên tắc tách biệt lõi (`src/physics/` hoàn toàn độc lập với Bevy/UI):**
  - Toàn bộ vật lý trong `src/physics/` **không import `bevy` hay `egui`**. Bạn có thể copy nguyên thư mục `src/physics/` sang dự án Rust khác, đóng gói thành crate thư viện, biên dịch WASM cho Three.js/WebGL, hoặc bọc PyO3 cho Python/RL!
  - **100% vật lý thật — không dùng lực ổn định giả hay dữ liệu ảo:** mọi lực đẩy, lực cản, đối lưu nhiệt, tách dòng CFD, nứt vỡ Hertz/Weibull, nóng chảy loa phụt đều sinh trực tiếp từ phương trình vật lý.

---

## 2. Cấu trúc Thư mục Đầy đủ (`multi_physics_core_3D`)

```text
multi_physics_core_3D/
├── Cargo.toml                         # rapier3d 0.22, rayon 1.12, bevy 0.14, bevy_egui 0.29, crossbeam, toml
├── assets/fonts/                      # segoeui.ttf, consola.ttf (nhúng thẳng vào binary bằng include_bytes!)
├── exports/                           # Thư mục xuất telemetry.csv & room_layout.txt khi chạy app
└── src/
    ├── main.rs                        # Khởi tạo Bevy App & đăng ký pipeline systems theo thứ tự cố định
    ├── physics/                       # === LÕI VẬT LÝ ĐỘC LẬP HOÀN TOÀN VỚI UI ===
    │   ├── mod.rs
    │   ├── environment.rs             # Trọng trường, khí quyển ISA, Sutherland mu(T), 4 chế độ gió 3D, 6 địa hình sàn (GroundSurface)
    │   ├── material.rs                # Vật liệu: mật độ, E, nu, e0, alpha Hunt-Crossley, mu, C_rr, UTS, Griffith gamma_s
    │   ├── world.rs                   # PhysicsCore (Orchestrator): Rapier3D, EnergyLedger, Room Rigid Colliders, SandboxSpring
    │   ├── verification_tests.rs      # 40 bài Unit Test giải tích & CFD kiểm chứng tự động (cargo test --release)
    │   ├── solvers/                   # CÁC BỘ GIẢI VẬT LÝ CHUYÊN BIỆT
    │   │   ├── mod.rs
    │   │   ├── aerodynamics.rs        # Cản cầu Morrison Cd(Re, ks/D), Magnus, Ác-si-mét, Airfoil AoA (CL/CD/Post-stall)
    │   │   ├── contact_hertz.rs       # Cơ học tiếp xúc Hertz (lực đỉnh F_hertz, thời gian chạm tau_c, ứng suất kéo biên)
    │   │   ├── fracture.rs            # Tích lũy tổn thương mỏi Miner/Weibull + nứt vỡ thủy tinh thành mảnh + năng lượng Griffith
    │   │   ├── soft_body.rs           # Bóng mềm đàn hồi–dẻo XPBD (13 hạt, 42 cạnh, 20 tứ diện bảo toàn thể tích)
    │   │   ├── fluid.rs               # Chất lỏng 3D SPH đa luồng Rayon (2.016 hạt, Poly6/Spiky/Viscosity, FSI 2 chiều)
    │   │   ├── wheel.rs               # Bánh xe lăn Pacejka Magic Formula Fx(kappa) + nhún lốp Kelvin-Voigt + tương tác nước
    │   │   ├── cfd_grid.rs            # Bộ giải CFD 3D Navier–Stokes + Red-Black SOR + RK2 + LES Smagorinsky + Khí ẩm Dalton
    │   │   ├── room_hvac.rs           # Phòng kín/hở, vách vẽ tay, cửa sổ hé mở, Quạt trần/Quạt cây/Điều hòa tách ẩm, Nguồn nhiệt W
    │   │   └── thermo_pressure.rs     # Động cơ tên lửa siêu thanh De Laval + Dẫn nhiệt 2 lớp Bartz/Fourier + Ứng suất nhiệt + Max-Q
    │   └── robotics/                  # CÁC HỆ ROBOT & THIẾT BỊ BAY 6-DOF / MULTIBODY
    │       ├── mod.rs
    │       ├── sensors.rs             # Mô phỏng cảm biến thật có nhiễu (IMU Gyro/Accel + Barometer + GPS 12.5 Hz + Bộ lọc bù)
    │       ├── rocket.rs              # Tên lửa Hopper 6-DOF (Tsiolkovsky dm/dt, RCS attitude/altitude/X PID, 2 tên lửa ngang)
    │       ├── drone.rs               # Quadcopter 4 cánh 6-DOF (kT*omega^2, Ground Effect Cheeseman-Bennett, Pin LiPo, Cascaded PID)
    │       ├── duck_loader.rs         # Đọc mô hình CAD STL/XML & config.toml 1:1 cho MicroDuck
    │       └── duck_rocket.rs         # MicroDuck 15 link / 14 khớp Dynamixel XL330 + 4 tên lửa + Chong chóng đồng trục + Cánh gọn + Dù 12 múi
    └── ui/                            # === LỚP GIAO DIỆN 3D STUDIO (THAY THẾ ĐƯỢC BẰNG THREE.JS / WEB) ===
        ├── mod.rs
        ├── state.rs                   # SimState: cấu hình, preset, AirProbe 3D, CfdHeatmapField, Undo/Redo, CSV/Layout IO
        ├── camera.rs                  # Orbit Camera + Raycast chọn vật + 3D Transform Gizmo (X/Y/Z) + Cầm kéo/ném vật
        ├── scene.rs                   # Dựng cảnh 3D PBR/Bloom, Mesh động XPBD/Dù/Heatmap 64x48, Streamlines, Tracers, Lò xo 3D
        └── controls.rs                # Studio Shell (Topbar, Vector Activity Rail, Drawers, Blueprint 2D, KPI, Plots, Colorbar)
```

---

## 3. Luồng Thực thi 1 Bước Vật lý (`PhysicsCore::step()` trong `world.rs`)

Mỗi bước `dt = 0.002 s` (`500 Hz`), `PhysicsCore` phối hợp các bộ giải theo đúng thứ tự nhân quả:

1. **Khí động học & Tương tác gió CFD (`aerodynamics::apply_aerodynamics`):**
   - Mọi vật thể (bóng, khối Sandbox, Tên lửa, Drone, MicroDuck) đều đọc trường vận tốc không khí thực $\mathbf{u}(\mathbf{x})$ từ `CfdGrid3D::sample_velocity_trilinear` (nếu CFD bật), tính lực cản, Ác-si-mét, Magnus và công khí động học.
2. **Tường phòng cứng & Lò xo Sandbox:**
   - `sync_room_rigid_colliders()`: đồng bộ collider cứng Rapier3D cho 4 tường bao (chừa đúng ô cửa sổ/cửa đi theo `open_fraction`), trần và vách vẽ tay (chỉ rebuild khi `geometry_version` đổi -> `0 ms` khi chạy).
   - `apply_sandbox_springs()`: tính lực lò xo–giảm chấn Hooke + Kelvin–Voigt và kiểm tra đứt lò xo khi $|F| > F_{\max}$.
3. **Ma sát lăn & Hệ số nảy phụ thuộc vận tốc $e(v_n)$:**
   - Cập nhật Hunt–Crossley $e(v_n) = e_0 e^{-\alpha v_n}$ theo địa hình `GroundSurface`.
4. **Thủy động lực học (SPH 2.016 hạt + Sàn nước nông 24 cm):**
   - Tương tác 2 chiều FSI với bóng, khối Sandbox, bóng mềm XPBD, bánh xe, Drone/Rocket/Duck; giải SPH song song Rayon ở `250 Hz`.
5. **Các hệ động lực học chuyên biệt:**
   - `soft_body.step()`, `wheel.step()`, `rocket.step()`, `drone.step()`, `duck.step()`, `room.step_kinematics()`, `thermo.step()` (nếu `thermo.enabled && couple_to_rocket_thrust`, phương trình De Laval trực tiếp quyết định `rocket.main_max_thrust` & `isp_seconds` và ngắt động cơ về `0 N` khi loa phụt nóng chảy hoặc gãy Max-Q).
6. **Bộ giải CFD 3D Navier–Stokes (`62.5 Hz`, chạy mỗi 8 substep):**
   - Rasterize toàn bộ vật cản cứng (tường phòng không phình mép cửa sổ `rasterize_room_wall_box`, vách vẽ tay, khối Sandbox, bóng, thân Drone/Rocket/Duck).
   - Bơm động lượng 2 chiều từ cánh quạt Drone, luồng xả Tên lửa, Quạt trần, Quạt cây, Điều hòa (kèm nhiệt độ & tách ẩm) và Nguồn nhiệt Watt.
   - Giải 1 bước PDE song song Rayon: Lực nổi khí ẩm Dalton -> Vorticity Confinement -> Advection RK2 chống xuyên tường + Độ nhớt rối LES Smagorinsky -> Advection Nhiệt độ & Độ ẩm RH% -> Biên mở ngoài trời (Open Boundary) -> Chiếu áp suất **Red-Black Gauss–Seidel SOR** ($\omega = 1.66$, 24–36 vòng) -> đo sai số bảo toàn khối lượng `|∇·u|_RMS`.
7. **Rapier3D Rigid/Multibody Step + Va chạm Hertz/Weibull/Fracture + Cập nhật `EnergyLedger`:**
   - Tích phân vị trí/vận tốc toàn hệ, kiểm tra ứng suất kéo biên Hertz để tích lũy tổn thương hoặc vỡ thành mảnh, và ghi sổ cân bằng năng lượng hệ kín.

---

## 4. Tóm tắt các Module Đã Hoàn thiện & Kiểm chứng (40/40 Tests PASS)

Chạy kiểm chứng toàn bộ core bất kỳ lúc nào bằng lệnh:
```powershell
cargo test --release --offline
```

| Nhóm kiểm chứng | Số bài test | Nội dung kiểm chứng |
| :--- | :---: | :--- |
| **Cơ học cơ bản & Năng lượng** | 4 | Rơi tự do chân không Galileo, bảo toàn cơ năng hệ kín (`< 1%`), tiếp xúc Hertz giải tích, bảo toàn khối lượng mảnh vỡ thủy tinh |
| **Địa hình, SPH & Lò xo Sandbox** | 4 | 6 địa hình sàn (băng/cỏ/nước nông nổi xốp chìm thép), SPH 2.016 hạt song song, lò xo Hooke `dx = mg/k` (`< 3%`) & đứt khi quá tải |
| **Khí động học & CFD 3D** | 4 | Airfoil AoA & vây ổn định, lốc xoáy Rankine, vùng khuất gió CFD 3D sau tường, sai số phân kỳ bảo toàn khối lượng |
| **Drone & Tên lửa 6-DOF + De Laval** | 5 | Định luật Tsiolkovsky, Quadcopter + Ground Effect, cảm biến IMU/Baro/GPS có nhiễu, De Laval `F_vac - F_sl = Pa*Ae`, dẫn nhiệt 2 lớp Bartz/Fourier + nóng chảy + ứng suất nhiệt + bước sóng Pack |
| **MicroDuck 14-DOF CAD Robot** | 15 | Load CAD/TOML, PID 14 khớp Dynamixel, đứng & đi 2 chân, bay 4 tên lửa + chống gió ngang bằng `hip_roll` + lái RC, chong chóng tre đồng trục, cánh gọn hãm rơi/lái, dù Ram-Air 12 múi tự bung khi hết pin + lái trọng tâm |
| **Phòng CFD, Cửa sổ & Ẩm độ học** | 8 | Quạt trần tuần hoàn phòng kín vs chân không, quạt cây + vách vẽ tay chắn gió, điều hòa Boussinesq làm lạnh & khí lạnh chìm, đối lưu nhiệt 2 chiều qua cửa sổ (Stack Effect / Gravity Current), thông gió chéo theo gió ngoài trời, mật độ khí ẩm Dalton + tách ẩm điều hòa, nguồn nhiệt 2000 W tạo cột khí bốc lên + tường Rapier3D chặn bóng khi đóng cửa / lọt qua khi mở cửa |

---

## 5. Hướng dẫn Mang Core sang Dự án khác

1. **Giữ nguyên thư mục `src/physics/`:** Chỉ phụ thuộc `rapier3d`, `rayon`, `crossbeam`, `toml`, `serde` (không phụ thuộc Bevy hay egui).
2. **Điểm vào duy nhất:** Khởi tạo `PhysicsCore::new(env, 0.002, map_preset)`, bật/tắt các phân hệ cần dùng (`cfd`, `room`, `thermo`, `fluid`, `soft_body`, `wheel`, `rocket`, `drone`, `duck`), gọi `seed_cfd_for_scene()`, sau đó gọi `core.step()` trong vòng lặp fixed-timestep.
3. **Đọc trạng thái ra bất kỳ Frontend nào (Bevy / Three.js / WebGPU / Python):**
   - Tọa độ vật rắn: `core.bodies.get(handle)`
   - Lưới CFD 3D / Đầu dò / Heatmap: `core.cfd.sample_velocity_trilinear(p)`, `sample_temperature_trilinear(p)`, `sample_humidity_trilinear(p)`, `sample_gauge_pressure_pa(p, rho)`, `sample_vorticity_mag(p)`
   - Telemetry phòng & từng cửa sổ: `core.room.metrics` (`opening_flows`, `ach_per_hour`, `stack_pressure_pa`, `avg_rh_pct`, `dew_point_c`, `ac_condensate_ml_hr`)
   - Telemetry tên lửa De Laval: `core.thermo` (`nozzle_profile`, `nozzle_wall_temp_k`, `nozzle_outer_wall_temp_k`, `thermal_stress_mpa`, `shock_cell_wavelength_m`, `dynamic_pressure_kpa`)
4. **Dữ liệu xuất sẵn:** Ứng dụng hỗ trợ xuất `exports/telemetry.csv` (19 cột số liệu theo thời gian) và lưu/nạp bố cục phòng `exports/room_layout.txt`.
