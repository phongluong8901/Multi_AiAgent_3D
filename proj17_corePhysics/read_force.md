# Tu dien Ky hieu Vat ly, Luc & Thong so Core (`multi_physics_core_3D`)

Tai lieu tra cuu nhanh toan bo ky hieu viet tat, don vi, cong thuc, mau mui ten 3D va file ma nguon tuong ung de de doc hieu va mo rong/nang cap Core sau nay.

---

## 1. Ky hieu Cac Luc & Vector tren Canh 3D

| Ky hieu tren UI / 3D | Ten day du | Don vi | Mau mui ten 3D | Y nghia & Cong thuc | File xu ly |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **`F_nem`** / **`F`** | Luc nem ban dau | `N` | Tim xanh | Luc tac dung trong khoang `dt` tao xung luc nem $J = F \cdot \Delta t$ | `src/ui/state.rs` |
| **`J`** | Xung luc (Impulse) | `N.s` | - | Do bien thien dong luong $\vec{J} = \vec{F}\Delta t = m\Delta\vec{v}$ | `src/physics/world.rs` |
| **`Fg`** | Trong luc (Gravity) | `N` | Do tham | Luc hut trong truong huong xuong `-Y`: $\vec{F}_g = m\vec{g}$ | `src/physics/solvers/aerodynamics.rs` |
| **`N`** / **`Fz`** | Phan luc phap tuyen | `N` / `kN` | Xanh lam sang | Phan luc dan hoi tu san/tuong day vat bat ra theo phap tuyen $+\vec{n}$ (`+Y` voi san, `-X` voi tuong) | `src/physics/solvers/fracture.rs`, `wheel.rs` |
| **`Fms`** | Luc ma sat tiep xuc / lan | `N` / `kN` | Cam | Nam tiep tuyen mat san/tuong, nguoc chieu van toc truot tai diem cham $\vec{v}_{\text{patch}} = \vec{v} + \vec{\omega}\times(-R\vec{n})$ | `src/physics/world.rs`, `fracture.rs` |
| **`Fd`** | Luc can khong khi & Gio | `N` | Hong tim | $\vec{F}_d = -\frac{1}{2}\rho C_d(Re) A \|\vec{v}_{\text{rel}}\|\vec{v}_{\text{rel}}$ voi $\vec{v}_{\text{rel}} = \vec{v} - \vec{W}$ | `src/physics/solvers/aerodynamics.rs` |
| **`Fb`** | Luc day Ac-si-met (Buoyancy) | `N` | Xanh bac ha | Luc day nguoc chieu trong luc trong moi truong khi/nuoc: $\vec{F}_b = -\rho V \vec{g}$ | `src/physics/solvers/aerodynamics.rs` |
| **`Fm`** | Luc Magnus (Spin Lift) | `N` | Vang chanh | Luc be cong quy dao khi vat xoay trong khong khi: $\vec{F}_M \propto \rho A C_L \|\vec{v}_{\text{rel}}\| (\hat{\omega}\times\vec{v}_{\text{rel}})$ | `src/physics/solvers/aerodynamics.rs` |
| **`F_nuoc`** | Luc thuy dong luc SPH | `N` | Xanh duong dam | Tong luc day Ac-si-met trong nuoc ($\rho = 1000\text{ kg/m}^3$) + luc can nuoc + phan luc song ban | `src/physics/solvers/fluid.rs` |
| **`Fx_keo` / `Fx_phanh`** | Luc bam doc Pacejka (Banh xe) | `N` | Xanh la (keo) / Do (phanh) | Luc keo/phanh cua lop cao su tinh theo cong thuc ma thuat Pacejka $F_x(\kappa)$ | `src/physics/solvers/wheel.rs` |
| **`F_rr`** | Luc can lan banh xe | `N` | Cam | Ma sat lan cua lop tren mat duong: $F_{rr} = -C_{rr} F_z$ | `src/physics/solvers/wheel.rs` |
| **`V`** | Van toc tuc thoi | `m/s` | Xanh ngoc | Vector van toc $\vec{v} = (v_x, v_y, v_z)$; `v0` la van toc khoi dau sau luc nem | `src/physics/world.rs` |
| **`A`** | Gia toc tuc thoi | `m/s^2` | Vang cam nhat | $\vec{a} = (\vec{v}_t - \vec{v}_{t-dt}) / dt$ | `src/physics/world.rs` |
| **`P`** | Vi tri trong khong gian 3D | `m` | - | Toa do tam vat the $(x, y, z)$, truc `Y` huong len | `src/physics/world.rs` |

---

## 2. Ky hieu Moi truong & Khi quyen (`src/physics/environment.rs`)

| Ky hieu | Ten day du | Don vi | Gia tri mac dinh | Y nghia |
| :--- | :--- | :---: | :---: | :--- |
| **`g` / `g_Y`** | Gia toc trong truong | `m/s^2` | `-9.81` | Trai Dat `-9.81`, Mat Trang `-1.62`, Sao Hoa `-3.72`, Khong trong luc `0` |
| **`rho`** ($\rho$) | Mat do khong khi | `kg/m^3` | `1.225` | `rho = 0` la chan khong tuyet doi. Tu dong hieu chinh theo nhiet do & do cao `y` |
| **`T`** | Nhiet do moi truong | `C` (`K`) | `20.0 C` | Anh huong den mat do khi va do nhot dong luc hoc $\mu(T)$ |
| **`mu(T)`** ($\mu$) | Do nhot dong luc hoc khi | `Pa.s` | `1.81e-5` | Tinh theo dinh luat Sutherland tu nhiet do `T` |
| **`W`** (`Wx, Wy, Wz`) | Vector van toc gio | `m/s` | `8.0 m/s` (`-X`) | Quy doi tu Toc do gio + Huong ngang (Azimuth `0..360 deg`) + Goc doc (Elevation `-45..45 deg`) |
| **`Wind Shear`** | Lop bien gio logarit | - | Bat | Gan sat mat san (`y -> 0`) gio bi ma sat mat dat lam yeu di; cang len cao gio cang manh |
| **`Turbulence`** | Nhieu loan / Gio giat | `0..1` | `0.25` | Tao truong gio dao dong 3D muot theo khong gian & thoi gian (xem duoc qua `Mask Gio` ke ca khi dung) |
| **`Re`** | So Reynolds | khong thu nguyen | - | $Re = \frac{\rho v (2R)}{\mu}$, quyet dinh che do chay tang (Stokes) hay chay roi |
| **`Cd`** ($C_d$) | He so can khi dong | khong thu nguyen | `~0.41-0.47` | Tinh dong theo cong thuc Morrison $C_d(Re, k_s/D)$, bao gom ca vung *drag crisis* |
| **`k_s / D`** | Do nham be mat tuong doi | khong thu nguyen | `0.002` | Tang do nham (giong lo lom bong golf) lam dich chuyen *drag crisis* ve `Re` thap hon |

---

## 3. Ky hieu Vat lieu, Khoi luong & Co hoc Va cham Hertz (`material.rs`, `contact_hertz.rs`, `fracture.rs`)

| Ky hieu | Ten day du | Don vi | Gia tri tham khao | Y nghia |
| :--- | :--- | :---: | :--- | :--- |
| **`m`** | Khoi luong vat the | `kg` | Cao su `0.8`, Thuy tinh `1.6` | Quyet dinh quan tinh ($a = F/m$), trong luong ($mg$) va nang luong va cham |
| **`R`** | Ban kinh vat the | `m` | Bong `0.12`, Banh xe `0.32` | Quyet dinh dien tich can gio $A=\pi R^2$, the tich $V$, mo-men quan tinh $I$ |
| **`I`** | Mo-men quan tinh | `kg.m^2` | Rong `2/3 mR^2`, Dac `2/5 mR^2` | Banh xe dung $I = 0.70\,mR^2$ (khoi luong tap trung o vanh lop) |
| **`e0`** | He so nay goc (van toc thap) | `0..1` | Cao su `0.76`, Thuy tinh `0.55` | Ty le van toc bat ra khi va cham nhe |
| **`e(vn)`** | He so nay thuc theo van toc | `0..1` | $e_0 \exp(-\alpha v_n)$ | Mo hinh nhot-dan hoi **Hunt-Crossley**: roi cang manh tieu tan nhiet cang nhieu -> `e(vn)` giam |
| **`alpha`** ($\alpha$) | He so suy giam nhot-dan hoi | `s/m` | Cao su `0.035`, Thuy tinh `0.025` | Do giam cua he so nay theo van toc va cham $v_n$ |
| **`mu`** ($\mu$) | He so ma sat tinh/truot | `0..1.5` | San `0.75`, Cao su `0.75`, Thuy tinh `0.25` | Quyet dinh luc ma sat tiep xuc Coulomb $F_{ms} \le \mu N$ |
| **`C_rr`** | He so ma sat lan | khong thu nguyen | Cao su `0.018`, Thuy tinh `0.004`, Lop xe `0.015` | Chi tac dung khi vat cham/lan tren san (khong lam hao nang luong tren khong) |
| **`E`** | Mo-dun dan hoi Young | `Pa` (`MPa`/`GPa`) | Cao su `20 MPa`, San `30 GPa`, Thuy tinh `70 GPa` | Do cung vat lieu; cang cung thi thoi gian cham cang ngan va luc dinh Hertz cang lon |
| **`nu`** ($\nu$) | He so Poisson | khong thu nguyen | Cao su `0.48`, San `0.20`, Thuy tinh `0.22` | Ty so gian no ngang khi bi nen doc |
| **`F_hertz`** | Luc dinh tiep xuc Hertz | `kN` | Cao su ~vài `kN`, Thuy tinh ~`200 kN` | Luc dinh thuc te theo co hoc tiep xuc Hertz, **doc lap voi buoc thoi gian `dt`** |
| **`tau`** ($\tau_c$) | Thoi gian tiep xuc thuc | `ms` | Cao su `~2-5 ms`, Thuy tinh `~0.25 ms` | Khoang thoi gian vat bi nen roi bat ra |
| **`vn`** ($v_n$) | Van toc phap tuyen truoc va cham | `m/s` | - | Thanh phan van toc dam thang vuong goc vao be mat san/tuong |
| **`s` / `sigma`** ($\sigma$) | Ung suat keo cuc dai tai ria vet cham | `MPa` | - | $\sigma = \frac{1-2\nu}{3} p_0$ - nguyen nhan gay nut vo vat lieu gion nhu thuy tinh |
| **`UTS`** | Gioi han ben keo (Ultimate Tensile Strength) | `MPa` | Cao su `25`, Thuy tinh `160` | Nguong ung suat toi da truoc khi vat lieu bi pha huy |
| **`D`** | Ton thuong tich luy moi (Damage) | `0..100%` | `0%` (nguyen ven) -> `100%` (vo) | Tich luy qua nhieu lan va cham (Miner/Weibull), lam giam do ben $\text{UTS}_{\text{eff}} = \text{UTS}(1 - D)$ |
| **`UTS_eff`** | Do ben hieu dung con lai | `MPa` | - | Do ben thuc te cua vat sau khi da bi ran nut ngam |
| **`gamma_s`** | Nang luong be mat nut vo Griffith | `J/m^2` | Thuy tinh `4.5` | Nang luong can thiet de tao be mat vet nut moi khi tach thanh 10 manh vo |

---

## 4. Ky hieu Bang Can bang Nang luong He kin (`src/physics/world.rs`)

Nguyen ly bao toan: $E_0 = K + U + W_{\text{air}} + Q_{\text{impact}} + Q_{\text{fric}} + E_{\text{frac}} + W_{\text{sph}}$

| Ky hieu | Ten day du | Don vi | Y nghia |
| :--- | :--- | :---: | :--- |
| **`E0`** | Nang luong ban dau | `J` | Tong dong nang + the nang ngay tai thoi diem xuat phat `t = 0` |
| **`K`** | Dong nang toan phan | `J` | $K = \frac{1}{2}mv^2 + \frac{1}{2}I\omega^2$ (gom ca bong, manh vo va bong mem XPBD) |
| **`U`** | The nang trong truong | `J` | $U = m |g_y| h$ |
| **`W_air`** (`Khi`) | Cong khi dong hoc | `J` | Nang luong tieu tan do can khong khi (duong) hoac duoc gio thoi thuan day them (am) |
| **`Q_vc`** (`Va cham`) | Nhiet va cham khong dan hoi | `J` | Phan dong nang chuyen thanh nhiet & am thanh moi lan nay ($e < 1$) |
| **`Q_ms`** (`MS`) | Nhiet ma sat | `J` | Nang luong tieu tan do ma sat lan va ma sat truot tren san |
| **`E_v`** (`Vo Grf`) | Nang luong nut vo Griffith | `J` | Nang luong tao be mat nut moi khi thuy tinh vo |
| **`W_sph`** (`Nuoc`) | Tieu tan thuy dong luc | `J` | Nang luong vat mat di khi truyen vao song & luc can nuoc trong be SPH |
| **`Lech %`** | Sai so bao toan so hoc | `%` | Sai lech giua tong quy doi va `E0` (o che do chan khong phai xap xi `0%`) |

---

## 5. Ky hieu Bong Mem XPBD, Nuoc SPH & Banh xe Pacejka

### A. Bong Mem Dan hoi - Deo XPBD (`src/physics/solvers/soft_body.rs`)
| Ky hieu | Ten day du | Don vi | Y nghia |
| :--- | :--- | :---: | :--- |
| **`XPBD`** | Extended Position-Based Dynamics | - | Bo giai rang buoc vi tri mo rong (13 hat, 42 canh dan hoi-deo, 20 tu dien bao toan the tich) |
| **`k`** (`Do cung k`) | Do cung dan hoi | `N/m` | Gia tri cang thap bong cang mem (de nen det); compliance $\alpha = 1/(k\cdot dt^2)$ |
| **`Nguong deo`** | Yield Strain | ty le (`0.05..0.5`) | Do bien dang vuot nguong nay se bat dau gay mop meo vinh vien |
| **`Do deo vinh vien`** | Plasticity | `0..0.8` | `0` = dan hoi hoan toan (bat lai hinh cau); cang cao cang giu vet mop sau va cham |

### B. Chat long 3D SPH & FSI (`src/physics/solvers/fluid.rs`)
| Ky hieu | Ten day du | Don vi | Y nghia |
| :--- | :--- | :---: | :--- |
| **`SPH`** | Smoothed Particle Hydrodynamics | - | Phuong phap thuy dong luc hat muot (dung kernel Poly6, Spiky, Viscosity Laplacian) |
| **`FSI`** | Fluid-Structure Interaction | - | Tuong tac hai chieu: nuoc day/can bong (cao su noi, thuy tinh chim) va bong day hat nuoc ban tung toe |
| **`h`** | Ban kinh lam muot (Smoothing Radius) | `m` | Pham vi tim hat nuoc lan can qua bang bam khong gian $O(N)$ |

### C. Banh xe Lan Pacejka (`src/physics/solvers/wheel.rs`)
| Ky hieu | Ten day du | Don vi | Y nghia |
| :--- | :--- | :---: | :--- |
| **`w`** ($\omega$) | Van toc goc quay banh xe | `rad/s` | `w > 0` la quay tien theo truc `+X` |
| **`w*R`** | Van toc dai tai vanh lop | `m/s` | Neu `w*R == vx` la lan tinh hoan hao (khong truot) |
| **`kappa`** (`k %`) | Ty le truot doc (Longitudinal Slip Ratio) | `%` (`-100..+100%`) | $\kappa = \frac{\omega R - v_x}{\max(|v_x|, |\omega R|, 0.35)}$. `~0%`: Lan tinh; `>16%`: Quay tron (Burnout); `<-16%`: Bo phanh truot |
| **`Mo-men keo`** ($\tau_{\text{drive}}$) | Mo-men xoan dong co | `N.m` | Luc quay truc banh xe tien/lui |
| **`Mo-men phanh`** ($\tau_{\text{brake}}$) | Mo-men phanh | `N.m` | Chong lai chieu quay `w`, co the khoa cung banh (`w = 0`) |
| **`Lun lop`** ($\delta_z$) | Do nen huong tam lop | `mm` | Tinh tu lo xo-giam chan lop Kelvin-Voigt $F_z = k_{\text{tire}}\delta + c_{\text{tire}}\dot{\delta}$ |

---

## 6. Quy uoc Cac Duong Quy dao & Phim tat

- **Duong net lien (`Quy dao`):** Quy dao bay thuc te cua vat (Xanh la: Cao su, Xanh duong: Thuy tinh, Cam san ho: XPBD).
- **Duong net dut trang (`Khong luc`):** Duong thang quan tinh $\vec{P}_0 + \vec{v}_0 t$ khi khong co bat ky luc nao (Dinh luat I Newton).
- **Duong net dut vang (`Custom Quy dao`):** Quy dao du bao nhieu nhip nay (`1..8` nhip), tu dong tinh lai ngay khi ban bat/tat tung luc de so sanh truc tiep voi quy dao thuc te.
- **Phim tat nhanh:** `Space` (Chay/Tam dung), `R` (Nem lai), `1` / `2` (An/Hien 2 Panel), `F` (Dat lai Camera), `Chuot phai` (Xoay 3D), `Chuot giua` (Dich tam nhin), `Cuon` (Zoom).

---

## 7. Danh sach Can bo sung khi nang cap sang Bai toan Robot

Core hien tai da du manh ve **vat ly moi truong** (6-DOF Rapier, `MultibodyJointSet` Featherstone, khi quyen 3D, Hertz/Weibull, XPBD, SPH, Pacejka doc). Khi dua Robot (4 banh, 2 chan, bay) vao, chi can mo rong them 4 module trong `src/physics/robotics/`:

1. **Lop 2D cho Xe 4 banh:** Bo sung luc bam ngang Pacejka $F_y(\alpha)$ theo goc truot ngang (*slip angle*) + vong tron ma sat + he thong treo doc lap 4 banh & lai Ackermann.
2. **Dong luc hoc Rotor cho Drone bay:** Luc day $T_i = k_T \omega_i^2$, mo-men phan luc yaw $\tau_i = \pm k_Q \omega_i^2$, do tre motor va hieu ung dem dat (*ground effect*).
3. **Khop noi & Dong co Actuator cho Robot 2 chan:** Dung `MultibodyJointSet` (da khai bao san trong `world.rs`) + bo dieu khien PD Torque ($\tau = K_p(q^* - q) - K_d\dot{q}$, gioi han $\tau_{\max}$) + loc tu va cham (`InteractionGroups`).
4. **Cam bien ao & Vong dieu khien (Sensors + Control Loop):** IMU (gia toc/gyro co nhieu), Encoder khop, cam bien luc ban chan/lop, giao dien `step(actions) -> observations` de ket noi PID/LQR hoac RL.
