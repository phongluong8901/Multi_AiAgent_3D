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

## 7. Dia hinh Mat san Vat ly (`GroundSurface` trong `environment.rs`, `world.rs`, `wheel.rs`)

Moi loai dia hinh tu dong cap nhat dong bo 6 thong so vat ly thuc (ma sat $\mu$, do nay $e$, can lan $C_{rr}$, mo-dun dan hoi san $E$ cho cong thuc Hertz, giam chan nen mem, va thuy dong luc neu ngap nuoc):

| Dia hinh | Ma sat $\mu$ | Do nay $e$ | Can lan $C_{rr}$ | Do cung san $E$ | Grip banh xe | Hieu ung vat ly dac trung |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Be tong chuan** | `0.78` | `0.85` | `0.014` | `30 GPa` | `1.00` | San cung chuan, bong thuy tinh roi manh bi vo theo ung suat Hertz |
| **San Nuoc (24 cm)** | `0.28` | `0.38` | `0.042` | `15 GPa` | `0.42` | Day Ac-si-met $F_b = \rho_w V_{\text{sub}} g$ (vat nhe noi, vat nang chim) + can thuy dong luc & Stokes |
| **San Tron (Bang)** | `0.06` | `0.72` | `0.002` | `9 GPa` | `0.14` | Truot dai gan nhu khong ma sat, banh xe quay tron (*wheelspin*), robot de truot chan |
| **San Co mem** | `0.68` | `0.34` | `0.058` | `18 MPa` | `0.60` | Nen mem giam ung suat dinh Hertz ~15x (bao ve thuy tinh khong vo), can lan tang 4x |
| **San Cat / Bun** | `0.52` | `0.14` | `0.115` | `8 MPa` | `0.46` | Hap thu gan het dong nang nay, giam chan nhot nen mem manh (`6.4`) |
| **Nhua uot** | `0.36` | `0.68` | `0.020` | `12 GPa` | `0.52` | Kiem thu truot lop Pacejka va phanh bo cung tren duong mua |

---

## 8. Khi dong hoc & Luu hoc Chat long: Da co gi va Can bo sung gi?

### A. Cac phuong trinh Khi dong hoc & Luu hoc DA CO trong Core
1. **Navier–Stokes 3D luoi Euler nang cao (`src/physics/solvers/cfd_grid.rs`)**:
   - 3 muc mat do luoi tuy chon: `Standard` (`40x20x24`, `dx=0.30m`), `High` mac dinh (`60x30x36 = 64.800 o`, `dx=0.20m`), `Ultra` (`80x40x48 = 153.600 o`, `dx=0.15m`).
   - Advection **RK2 (Midpoint)** bao ve chong xuyen tuong ran + Do nhot roi duoi luoi **LES Smagorinsky** $\nu_{\text{eff}} = \nu_0 + (C_s \Delta)^2 |S|$ + Vorticity Confinement + Chieu ap suat **Red-Black Gauss–Seidel SOR** song song ($\omega = 1.66$, 24–36 vong) + Dieu kien bien mo ngoai troi (Open Boundary) + Do sai so phan ky $|\nabla\cdot\vec{u}|_{\text{RMS}}$.
   - Giai dong thoi truong **Nhiet do 3D $T(x,y,z)$**, **Do am 3D $RH(x,y,z)$**, va luc day noi khi am Dalton chinh xac.
2. **Thuy dong luc hat SPH (`src/physics/solvers/fluid.rs`)**: 2.016 hat nuoc da luong (`rayon`), kernel Poly6 / Spiky / Viscosity Laplacian, tuong tac 2 chieu FSI voi vat ran & bong mem.
3. **Thuy dong luc San Nuoc nong (`src/physics/world.rs`)**: The tich chom cau ngap nuoc chinh xac $V_{\text{sub}} = \frac{\pi h^2 (3R - h)}{3}$, luc day Ac-si-met, can hinh dang $-\frac{1}{2}\rho_w C_d A_{\text{sub}}|\vec{v}|\vec{v}$ va can nhot Stokes $-6\pi\mu_w R f_{\text{sub}}\vec{v}$.
4. **Khi dong hoc Canh / Vay (`aerodynamics.rs`)**: Goc tan AoA ($\alpha$), luc nang $C_L(\alpha)$ tuyen tinh + suy giam that toc (*post-stall*), luc can cam ung $C_{Di} = \frac{C_L^2}{\pi e AR}$, luc Magnus, he so can Morrison $C_d(Re, k_s/D)$, do nhot Sutherland $\mu(T)$, khi quyen chuan ISA $\rho(y, T)$.
5. **Khi dong hoc Nen duoc & Sieu thanh cho Ten lua (`thermo_pressure.rs`)**: Dong dang entropy qua loa phut De Laval ($M=1 \to M_e > 1$), buoc song o xung kich Pack $L_{\text{cell}} = 1.306 D_e\sqrt{M_e^2 - 1}$, goc gian no Prandtl–Meyer $\nu(M)$, gia nhiet mui Sutton–Graves & Max-Q.
6. **Hieu ung Mat dat & Ten lua (`drone.rs`, `rocket.rs`, `duck_rocket.rs`)**: Hieu ung dem dat Cheeseman–Bennett $T_{\text{IGE}} = \frac{T_{\text{OGE}}}{1 - (R/4h)^2}$ va phuong trinh ten lua Tsiolkovsky $\dot{m} = T / (I_{sp} g_0)$.

### B. Cac cong thuc Luu hoc / Khi dong hoc CHI CAN THEM neu mo rong chuyen sau hon nua
- **Khoi luong gia tang (*Added Mass*) & Luc nang thuy dong**: Can thiet neu mo phong tau ngam / ROV boi duoi nuoc sau ($\vec{F}_a = -C_a \rho_w V \vec{a}$).
- **Luoi nen duoc 2D/3D (Compressible Euler Shock-Capturing)**: Neu muon thay cong thuc giai tich Pack/De Laval bang mo phong luoi song xung kich xien truc tiep ngoai mieng loa.
- **Ly thuyet Phan tu Canh quat (*BEMT - Blade Element Momentum Theory*)**: Tinh luc nang/can cho tung lat cat canh quat khi Drone nghieng toc do cao.
- **Song mat thoang 2D Shallow-Water (Saint-Venant)**: Neu muon san nuoc co song ghep lan truyen thuc khi vat roi xuong.
- **Luu bien Phi-Newton (Bingham Plastic / Herschel-Bulkley)**: Neu muon mo phong bun lay sau, cat lun hoac dung nham co ung suat chay $\tau_0$.

---

## 9. Co can Co hoc Luong tu (Quantum Mechanics) khong?

**Ket luan khoa hoc: KHONG CAN.** Co hoc Truyen thong (*Classical Mechanics*) + Co hoc Moi truong Lien tuc (*Continuum Mechanics*) + Nhiet dong luc hoc la **chinh xac tuyet doi** cho mo phong vat ly vi mo, robot, drone va ten lua.

- **Chung minh dinh luong bang buoc song de Broglie ($\lambda = h / p$)**:
  - Voi mot qua bong hoac robot nang $m = 1\text{ kg}$ chuyen dong o $v = 1\text{ m/s}$:
    $$\lambda = \frac{h}{mv} \approx \frac{6.626 \times 10^{-34}}{1} \approx 6.6 \times 10^{-34}\text{ m}$$
  - So voi kich thuoc robot ($\sim 0.1\text{ m}$), sai so giua Co hoc Luong tu va Co hoc Co dien nho hon **$10^{-32}$** (be hon sai so lam tron so thuc `f64` toi 16 bac do lon!).
- **Cac hieu ung luong tu o cap nguyen tu da duoc "dong goi" san vao hang so vat lieu vi mo**:
  - Lien ket hoa hoc / electron quyet dinh Mo-dun Young $E$, gioi han ben keo $\text{UTS}$, nang luong nut vo Griffith $\gamma_s$, he so ma sat $\mu$, va do nhot $\mu(T)$. Engine chi can dung truc tiep cac hang so nay trong phuong trinh Newton–Euler, Featherstone, Hertz, XPBD va Navier–Stokes.
  - Chi can den Co hoc Luong tu neu ban mo phong **phan tu / hoa hoc luong tu (DFT, gap protein, ban dan nano < 10 nm, laser/quang tu)**.

---

## 10. Trang thai Cac Module Robot da Tich hop trong Core (`src/physics/robotics/`)

1. **Xe / Banh xe Pacejka (`solvers/wheel.rs`)**: Da tich hop luc bam doc Pacejka $F_x(\kappa)$, can lan $C_{rr}$ theo dia hinh san, nhun lop Kelvin-Voigt va tuong tac nuoc. (Co the mo rong them xe 4 banh Ackermann + luc bam ngang $F_y(\alpha)$).
2. **Drone 4 canh 6-DOF (`robotics/drone.rs`)**: Luc day $T_i = k_T \omega_i^2$, mo-men phan luc yaw, do tre motor, hieu ung mat dat Cheeseman–Bennett, cam bien IMU/Baro/GPS co nhieu (`sensors.rs`).
3. **Ten lua 6-DOF & Robot 2 chan MicroDuck 14-DOF (`robotics/rocket.rs`, `robotics/duck_rocket.rs`)**:
   - Multibody Featherstone 15 link / 14 khop ban le co gioi han mo-men Dynamixel XL330 (`0.96 N.m`), 4 dong co ten lua thuc (2 chan + 2 lung), dieu khien PID 14 khop + xoay `hip_roll` chong gio ngang + lai RC.
   - **Chong chong tre dong truc 2 tang (`bamboo_coaxial`):** 2 tang canh quay nguoc chieu triet tieu mo-men phan luc yaw $\tau_{\text{yaw}}$, tinh luc nang $T = C_T \rho n^2 D^4$ + tieu hao pin LiPo (Wh).
   - **Canh vit gon ham roi & lai ha canh (khong duoi):** sai canh ~0.6 m (`0.026 m^2/canh`), mo hinh phan tu canh + LEV tao luc ham roi & lai huong khi dap canh.
   - **Du cuu ho Ram-Air 12 mui cong (`build_parachute_dome_mesh`):** tu dong bung khi het nhien lieu hoac het pin LiPo, dieu khien lai huong ha canh bang cach lech trong tam qua khop `hip_roll`/`hip_pitch` + phanh vi sai.

---

## 11. Phong CFD, Cua so Doi luu Nhiet–Ap suat & Am do hoc (`cfd_grid.rs`, `room_hvac.rs`)

| Ky hieu | Ten day du | Don vi | Cong thuc & Y nghia |
| :--- | :--- | :---: | :--- |
| **`T_in` / `T_out`** | Nhiet do Trong nha / Ngoai troi | `°C` (`K`) | Tach biet 2 mien khoi khi trong/ngoai phong -> tao chenh lech mat do $\Delta\rho$ |
| **`RH_in` / `RH_out`** | Do am tuong doi Trong / Ngoai | `%` | Truyen dong & khuech tan 3D; khong khi am nhe hon khi kho ($M_{\text{H}_2\text{O}}=18 < M_{\text{air}}=29$) |
| **`e_s(T)`** | Ap suat hoi bao hoa (Magnus–Tetens) | `Pa` | $e_s(T) = 610.94 \exp\!\left(\frac{17.625 T}{T + 243.04}\right)$ |
| **`T_dew`** | Diem suong (Dew Point) | `°C` | Nhiet do hoi nuoc bat dau ngung tu thanh giot; neu $T_{\text{dan lanh}} < T_{\text{dew}}$, dieu hoa tach am |
| **`rho_moist`** | Mat do khong khi am Dalton | `kg/m^3` | $\rho = \frac{P - e_v}{R_d T_K} + \frac{e_v}{R_v T_K}$ voi $R_d = 287.058$, $R_v = 461.495\text{ J/(kg}\cdot\text{K)}$ |
| **`a_y,buoy`** | Gia toc day noi khi am | `m/s^2` | $a_y = g\frac{\rho_{\text{out}} - \rho(T, RH)}{\rho_{\text{out}}}$, tu sinh **Stack Effect** & **Gravity Current** 2 chieu qua cua so |
| **`ΔP_stack`** | Ap suat ong khoi thuy tinh | `Pa` | $\Delta P_{\text{stack}} = (\rho_{\text{out}} - \rho_{\text{in}}) g H_{\text{room}}$ |
| **`ΔP_in`** | Ap suat du dong luc hoc CFD | `Pa` | $\Delta P(\vec{x}) = \rho_{\text{out}} \phi(\vec{x}) / \Delta t_{\text{cfd}}$ tu truong Poisson Red-Black SOR |
| **`ACH`** | Boi so trao doi khi moi gio | `lan/gio` | $\text{ACH} = \frac{Q_{\text{vent}} \times 3600}{V_{\text{room}}}$ |
| **`Q_heat`** | Cong suat nguon nhiet phong | `W` | $\frac{dT}{dt} = \frac{Q_{\text{heat}}}{\rho c_p V_{\text{eff}}}$ (bep/may suoi `1500 W`, nguoi `100 W`) |
| **`Q_latent`** | Cong suat tach am dieu hoa | `W` (`ml/h`) | $Q_{\text{latent}} = \dot{m}_{\text{air}}(w_{\text{in}} - w_{\text{coil}}) h_{fg}$ ($h_{fg} \approx 2.45\text{ MJ/kg}$) |
| **`U`** | He so truyen nhiet qua tuong | `W/(m^2.K)` | Truyen nhiet Fourier qua tuong bao $q = U(T_{\text{out}} - T_{\text{in}})$ |
| **`open_fraction`** | Muc do he mo cua so / cua di | `10..100%` | Thu hep chinh xac tiet dien mo tren ca luoi CFD lan Collider cung Rapier3D |
| **`nu_LES`** | Do nhot roi duoi luoi Smagorinsky | `m^2/s` | $\nu_t = (C_s \Delta)^2 |S|$ voi $|S| = \sqrt{2 S_{ij} S_{ij}}$, $C_s = 0.14$ |
| **`|div u|_RMS`** | Sai so phan ky bao toan khoi luong | `1/s` | Kiem chung do chinh xac cua buoc chieu ap suat Red-Black SOR ($\nabla\cdot\vec{u} \approx 0$) |

---

## 12. Dong co Ten lua Sieu thanh De Laval, Truyen nhiet 2 lop & Max-Q (`thermo_pressure.rs`)

| Ky hieu | Ten day du | Don vi | Cong thuc & Y nghia |
| :--- | :--- | :---: | :--- |
| **`Pc` / `Tc`** | Ap suat & Nhiet do buong dot | `bar` / `K` | 4 nhien lieu: `LOX/RP-1`, `LOX/CH4`, `LOX/LH2`, `APCP`; $T_c$ dat dinh tai ti le tron $O/F$ toi uu |
| **`Dt` / `eps`** ($\epsilon$) | Duong kinh co hong & Ty so gian no | `mm` / `Ae/At` | Co hong nghet $M=1 \to$ giai chia doi ham Area–Mach cho so Mach mieng loa sieu thanh $M_e$ |
| **`F_rocket`** | Phuong trinh luc day theo do cao | `N` | $F = \dot{m} v_e + (P_e - P_a(h)) A_e$; $P_a(h)$ theo khi quyen chuan ISA |
| **`Isp`** | Xung luong rieng | `s` | $I_{sp} = F / (\dot{m} g_0)$; tang manh trong chan khong ($P_a \to 0$) |
| **`Pe / Pa`** | Che do gian no loa phut | - | `<0.38`: Tach dong; `<0.90`: Gian qua muc (**Mach Diamonds**); `~1.0`: Toi uu; `>1.15`: Xoe chuong chan khong |
| **`L_cell`** | Buoc song o xung kich Pack (1950) | `m` | $L_{\text{cell}} = 1.306 \, D_e \sqrt{M_e^2 - 1}$ — khoang cach thuc giua cac nut Mach Diamonds |
| **`nu(Me)`** | Goc gian no Prandtl–Meyer | `deg` | $\nu(M) = \sqrt{\frac{\gamma+1}{\gamma-1}}\arctan\sqrt{\frac{\gamma-1}{\gamma+1}(M^2-1)} - \arctan\sqrt{M^2-1}$ |
| **`q_throat`** | Thong luong nhiet Bartz co hong | `MW/m^2` | $h_{\text{gas}} \propto P_c^{0.8} D_t^{-0.2}$; truyen nhiet vao mat trong vach loa phut |
| **`T_in` / `T_out`** | Nhiet do vach loa 2 lop (Trong/Ngoai) | `K` | Dan nhiet Fourier $q_{\text{cond}} = \frac{k}{t_w} A (T_{\text{in}} - T_{\text{out}})$ qua vach day `2.5 mm` (`Cu 320`, `Inconel 22`, `C-C 65 W/mK`) |
| **`sigma_th`** | Ung suat nhiet thanh loa phut | `MPa` | $\sigma_{\text{th}} = \frac{E \alpha_{\text{CTE}} |T_{\text{in}} - T_{\text{out}}|}{2(1 - \nu)}$; canh bao soc nhiet khi vuot gioi han chay $\sigma_y$ |
| **`q` / `Max-Q`** | Ap suat dong khi quyen | `kPa` | $q = \frac{1}{2}\rho(h) v^2$; tai uon ket cau $q(1 + 2.5\sin|\alpha|)$ co the gay gay than ten lua |
| **`T_stag` / `T_mui`** | Nhiet do dung & Gia nhiet mui | `K` | $T_{\text{stag}} = T_a(1 + 0.2 M^2)$ + gia nhiet Sutton–Graves $q_{\text{nose}} \propto \sqrt{\rho/R_{\text{nose}}}\, v^3$ |

---

## 13. He Lo xo – Giam chan Sandbox (`world.rs`, `scene.rs`)

| Ky hieu | Ten day du | Don vi | Cong thuc & Y nghia |
| :--- | :--- | :---: | :--- |
| **`k`** | Do cung lo xo Hooke | `N/m` | Luc dan hoi keo ve chieu dai tu nhien $L_0$ |
| **`c`** | He so giam chan Kelvin–Voigt | `N.s/m` | Tieu tan dao dong ty le voi van toc gian/nen $\dot{L}$ |
| **`F_spring`** | Luc lo xo – giam chan tong hop | `N` | $\vec{F} = \big(k(L - L_0) + c\,\dot{L}\big)\hat{d}$, can bang tinh tai $\Delta x = mg/k$ |
| **`F_max`** | Nguong cang dut lo xo | `N` | Khi $|F_{\text{spring}}| > F_{\max} \to$ lo xo dut vinh vien (`broken = true`) |

---

## 14. Cong cu Do dac, Heatmap 2D & Xuat Du lieu (`scene.rs`, `state.rs`, `controls.rs`)

- **Heatmap 2D lien tuc (`CfdHeatmapField`):** Texture dong `64x48` RGBA8 dat tren mat cat Ngang (X–Z) hoac Dung (X–Y) trong phong cho 5 truong: `Nhiet do (°C)`, `Toc do (m/s)`, `Ap suat ΔP (Pa)`, `Do am RH (%)`, `Do xoay (1/s)`, kem thuoc mau dinh luong **Colorbar Legend**.
- **Dau do diem 3D (`AirProbe`):** Toi da 3 dau do dat tai toa do `(X, Y, Z)` bat ky, hien thi noi truc tiep `|v|, T, ΔP, RH` tren viewport 3D va ghi do thi theo thoi gian.
- **Xuat & Luu du lieu:** `exports/telemetry.csv` (19 cot du lieu theo thoi gian cho Excel/Python) va `exports/room_layout.txt` (luu/nap toan bo phong, cua so, vach, quat, nguon nhiet).
