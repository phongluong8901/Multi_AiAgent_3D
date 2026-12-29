Rapier3D gánh toàn bộ phần nặng: trọng lực, va chạm 3D, độ nảy, ma sát nghỉ/trượt, và tính lực tiếp xúc.

Core của bạn đứng ngoài: bơm thêm lực gió/chân không vào từng bước step(), đồng thời nghe sự kiện va chạm từ Rapier để kiểm tra xem lực có vượt ngưỡng làm vỡ vật thể không.

# ---
multi_physics_core/
├── Cargo.toml
└── src/
    ├── main.rs                  # Điểm khởi chạy ứng dụng
    ├── physics/                 # LÕI VẬT LÝ (độc lập hoàn toàn với UI)
    │   ├── mod.rs
    │   ├── environment.rs       # Trọng lực, mật độ khí, gió, chân không
    │   ├── material.rs          # Thông số vật liệu (độ nảy, ma sát, ngưỡng vỡ)
    │   ├── world.rs             # Bộ điều phối trung tâm (Orchestrator)
    │   └── solvers/             # CÁC BỘ GIẢI VẬT LÝ (cắm thêm FEA, CFD vào đây)
    │       ├── mod.rs
    │       ├── aerodynamics.rs  # Tính lực cản không khí & gió
    │       └── fracture.rs      # Kiểm tra lực va chạm & xử lý nứt vỡ
    └── ui/                      # GIAO DIỆN (sau này đổi sang 3D chỉ cần thay folder này)
        ├── mod.rs
        ├── app.rs               # Quản lý trạng thái App & vòng lặp
        ├── controls.rs          # Bảng thanh trượt bên trái
        └── viewport.rs          # Khung vẽ 2D bên phải