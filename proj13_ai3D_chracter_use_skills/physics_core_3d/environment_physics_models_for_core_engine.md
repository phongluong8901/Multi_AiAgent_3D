# Mô-đun Môi trường Vật lý cho Core Engine

Tài liệu này tổng hợp 5 mô-đun môi trường vật lý cốt lõi và cấu trúc dữ liệu `EnvSample` dùng chung cho mọi phương tiện bay (Tên lửa, Quadcopter, Trực thăng đồng trục, Máy bay cánh bằng, Chim / Ornithopter) trong vòng lặp tích phân thời gian của Core Engine.

---

## 1. Mô-đun Khí quyển (Atmosphere Model)

Quyết định mật độ không khí (tính lực nâng/cản), tốc độ âm thanh (tính số Mach) và độ nhớt (tính số Reynolds).

* **Phương trình khí lý tưởng (dùng chung cho mọi hành tinh):**
  $$\rho(h) = \frac{P(h)}{R_{spec} T(h)}$$
  *(Với Trái Đất: $R_{spec} = 287.05 \text{ J/(kg}\cdot\text{K)}$, $\gamma = 1.4$. Với Sao Hỏa: $R_{spec} \approx 188.9 \text{ J/(kg}\cdot\text{K)}$, $\gamma \approx 1.29$).*

* **Nhiệt độ và Áp suất theo độ cao (Chuẩn ISA):**
  * **Tầng đối lưu ($h \le 11\text{ km}$):** Nhiệt độ giảm tuyến tính theo suất giảm $L = 0.0065\text{ K/m}$:
    $$T(h) = T_0 - L h, \qquad P(h) = P_0 \left(1 - \frac{L h}{T_0}\right)^{\frac{g_0}{R_{spec} L}}$$
  * **Tầng bình lưu ($11\text{ km} < h \le 20\text{ km}$):** Nhiệt độ không đổi $T = T_{11}$, áp suất giảm hàm mũ:
    $$P(h) = P_{11} \exp\left(-\frac{g_0 (h - 11000)}{R_{spec} T_{11}}\right)$$

* **Tốc độ âm thanh & Số Mach** *(quan trọng cho Tên lửa, Ingenuity)*:
  $$a(h) = \sqrt{\gamma R_{spec} T(h)}, \qquad M = \frac{\|\mathbf{v}_{rel}\|}{a(h)}$$

* **Độ nhớt động lực học & Số Reynolds** *(Định luật Sutherland - quan trọng cho Chim, Ingenuity)*:
  $$\mu(T) = \mu_0 \left(\frac{T}{T_{ref}}\right)^{3/2} \frac{T_{ref} + S}{T + S}, \qquad Re = \frac{\rho \|\mathbf{v}_{rel}\| c}{\mu(T)}$$
  *(Với không khí Trái Đất: $\mu_0 = 1.716 \times 10^{-5}\text{ Pa}\cdot\text{s}$, $T_{ref} = 273.15\text{ K}$, $S = 110.4\text{ K}$).*

---

## 2. Mô-đun Trường gió & Nhiễu động (Wind, Gust & Turbulence)

Vận tốc tương đối đưa vào mọi công thức khí động học luôn là $\mathbf{v}_{rel} = \mathbf{v}_{body} - \mathbf{v}_{wind}$. Tổng trường gió được cộng từ 4 thành phần:

$$\mathbf{v}_{wind}(\mathbf{r}, t) = \mathbf{v}_{mean}(h) + \mathbf{v}_{gust}(t) + \mathbf{v}_{turb}(\mathbf{r}, t) + \mathbf{v}_{thermal}(\mathbf{r})$$

* **Gió nền theo độ cao (Wind Shear - Quy luật lũy thừa):**
  $$v_{mean}(h) = v_{ref} \left(\frac{h}{h_{ref}}\right)^\alpha$$
  *(Hệ số nhám địa hình $\alpha \approx 0.14$ cho đồng trống, $0.25 - 0.35$ cho đô thị).*

* **Gió giật cục bộ (Discrete Gust - Mô hình 1-Cosine chuẩn hàng không):**
  $$v_{gust}(s) = \frac{V_m}{2}\left(1 - \cos\left(\frac{\pi s}{d_m}\right)\right) \quad \text{khi } 0 \le s \le 2 d_m$$
  *(Với $V_m$ là biên độ gió giật, $d_m$ là chiều dài vùng giật, $s$ là quãng đường bay vào vùng giật).*

* **Nhiễu động liên tục (Turbulence):**
  * **Chuẩn kỹ thuật (Dryden Model):** Đưa nhiễu trắng (white noise) qua bộ lọc bậc 1/bậc 2 theo vận tốc bay $V$ và thang chiều dài nhiễu động $L_u, L_v, L_w$:
    $$H_u(s) = \sigma_u \sqrt{\frac{2 L_u}{\pi V}} \frac{1}{1 + \frac{L_u}{V} s}$$
  * **Nhẹ cho Real-time Engine:** Dùng **3D Curl Noise** (đạo hàm xoáy của Perlin/Simplex Noise) để đảm bảo trường gió không bị nén ($\nabla \cdot \mathbf{v} = 0$) và mượt theo không gian 3D.

* **Cột khí nóng bốc lên (Thermals - cho Chim / Máy bay lượn):**
  $$w_{thermal}(r) = w_{max} \exp\left(-\frac{r^2}{R_t^2}\right)$$

---

## 3. Mô-đun Trường hấp dẫn & Hệ quy chiếu (Gravity & Planet Frame)

Tùy quy mô bản đồ mà Core Engine bật các tầng tính toán khác nhau:

* **Bay tầm thấp (Flat-Earth - Drone, Chim, Cánh bằng):**
  $$\mathbf{g} = [0, 0, -g_0]^T$$

* **Bay cao / Quỹ đạo (Spherical + Độ dẹt $J_2$ - Tên lửa):**
  $$\mathbf{g}(\mathbf{r}) = -\frac{\mu}{r^3}\mathbf{r} + \mathbf{a}_{J2}$$
  *(Với gia tốc nhiễu do Trái Đất hơi dẹt ở 2 cực: $\mathbf{a}_{J2} = -\frac{3}{2} J_2 \frac{\mu R_E^2}{r^5} \begin{bmatrix} x(1 - 5z^2/r^2) \\ y(1 - 5z^2/r^2) \\ z(3 - 5z^2/r^2) \end{bmatrix}$, $J_2 \approx 1.0826 \times 10^{-3}$).*

* **Lực quán tính do hành tinh tự quay** *(nếu tính trong hệ tọa độ gắn với Trái Đất - ECEF)*:
  $$\mathbf{a}_{coriolis} = -2\boldsymbol{\Omega}_E \times \mathbf{v}, \qquad \mathbf{a}_{centrifugal} = -\boldsymbol{\Omega}_E \times (\boldsymbol{\Omega}_E \times \mathbf{r})$$

---

## 4. Mô-đun Địa hình, Va chạm & Hiệu ứng biên (Terrain & Contact)

* **Độ cao so với mặt đất (AGL - Above Ground Level):**
  $$z_{AGL} = z_{body} - h_{terrain}(x, y)$$
  *(Giá trị $z_{AGL}$ được truyền thẳng vào công thức Ground Effect của Drone, Trực thăng, Cánh bằng).*

* **Lực tiếp xúc mặt đất (Càng đáp / Hạ cánh - Mô hình Lò xo - Giảm chấn):**
  Khi độ lún $\delta = -z_{AGL} > 0$:
  $$F_n = \max\left(0, \; k_n \delta + c_n \dot{\delta}\right)$$

* **Ma sát trượt (Coulomb Friction - cho máy bay chạy đà hoặc càng đáp):**
  $$\mathbf{F}_f = -\mu_f F_n \frac{\mathbf{v}_{tangent}}{\|\mathbf{v}_{tangent}\| + \epsilon}$$

---

## 5. Mô-đun Nhiệt khí động (Aerothermal - Tùy chọn cho Tên lửa)

Chỉ cần kích hoạt khi số Mach lớn ($M > 2$) hoặc lúc tái nhập khí quyển:

* **Nhiệt độ hãm tại mũi (Stagnation Temperature):**
  $$T_{stag} = T(h)\left(1 + \frac{\gamma - 1}{2} M^2\right)$$

* **Thông lượng nhiệt đối lưu tại mũi tên lửa (Sutton-Graves):**
  $$\dot{q}_{conv} = k_{SG} \sqrt{\frac{\rho(h)}{R_{nose}}} \|\mathbf{v}_{rel}\|^3$$
  *(Với $R_{nose}$ là bán kính mũi tên lửa, $k_{SG} \approx 1.7415 \times 10^{-4}$ cho khí quyển Trái Đất).*

---

## 6. Thiết kế kiến trúc cho Core Engine

Để code sạch và dễ mở rộng (thêm Trái Đất, Sao Hỏa, Mặt Trăng mà không sửa code phương tiện), định nghĩa một struct dữ liệu trả về từ môi trường ở mỗi bước tích phân RK4:

| Struct `EnvSample` | Ý nghĩa | Mô-đun sử dụng |
| :--- | :--- | :--- |
| `rho`, `pressure`, `temp` | Mật độ, áp suất, nhiệt độ khí | Tất cả phương tiện |
| `speed_of_sound`, `viscosity` | Tốc độ âm thanh $a$, độ nhớt $\mu$ | Tên lửa, Ingenuity, Chim |
| `wind_vel` (`Vec3`) | Vector gió tổng hợp tại vị trí $\mathbf{r}$ | Tất cả phương tiện |
| `gravity` (`Vec3`) | Vector gia tốc trọng trường (+ Coriolis nếu bật) | Tất cả phương tiện |
| `ground_height`, `ground_normal` | Độ cao mặt đất và vector pháp tuyến tại $(x, y)$ | Va chạm, Ground Effect |

### Luồng cập nhật chuẩn trong vòng lặp RK4:
```text
env    = World.sample(state.pos, time)
forces = Vehicle.compute_forces(state, control, env)
state  = RK4.step(state, forces, dt)
```