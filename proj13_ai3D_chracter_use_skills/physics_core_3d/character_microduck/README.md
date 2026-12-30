# Character MicroDuck (Real CAD 1:1 + Back Jetpack + Boot Thrusters)

Thu muc nay luu tru toan bo file goc va thong so vat ly cua nhan vat MicroDuck de ban de dang kiem soat, tinh chinh va so sanh voi robot that.

## Cau truc thu muc

- `config.toml`: File cau hinh trung tam (ti le 1:1, khoi luong kho, nhien lieu, luc day 2 ten lua lung + 2 ten lua chan, **chong chong tre `[bamboo_copter]`**, **canh robot cam `[wings]`**, khi dong hoc, 14 khop PID & gait). Co the sua truc tiep va bam **Nap lai config.toml** hoac chinh trong UI roi bam **Luu config.toml**.
- `robot_groundcontact.xml`: File mo ta MuJoCo goc copy nguyen ban tu `proj13_ai3D_chracter_use_skills/ai-desktop-mate/public/microduck_rl/robot_groundcontact.xml`.
- `assets/*.stl`: Bo 43 file luoi CAD 3D (Binary STL) goc cua MicroDuck (38 mesh duoc tham chieu truc tiep trong `robot_groundcontact.xml`).

## Thong so CAD goc (trich xuat tu `robot_groundcontact.xml`)

- **Chieu cao tong (de chan -> dinh dau):** `0.2640 m` (`26.40 cm`)
- **Chieu rong (chan trai -> chan phai):** `0.1410 m` (`14.10 cm`)
- **Chieu dai (got chan/lung -> dau mo):** `0.1441 m` (`14.41 cm`)
- **Trong tam (CoM) tinh tu mat de chan:** `y_com = +0.1327 m` (`x = +0.0017 m`, `z = 0.0000 m`)
- **Tong khoi luong kho (15 link `<inertial>`):** `0.737243 kg`
  - `trunk_base`: `0.199224 kg`
  - Cum dau & co (`neck`, `neck_pitch`, `yaw_roll_motion`, `jaw_soft`): `0.279927 kg`
  - Chan trai (`yaw2roll`, `hip_l`, `upper_leg_left`, `leg`, `ankle_left`): `0.129046 kg`
  - Chan phai (`bearing_roll`, `hip_l_2`, `upper_leg_right`, `leg_2`, `ankle_right`): `0.129046 kg`

## He truc toa do trong Multi-Physics 3D Studio

He truc MuJoCo (`+X` tien, `+Y` trai, `+Z` len) duoc chuyen doi sang he truc phai Bevy/Rapier (`+X` tien/mo vit, `+Y` len, `-Z` trai, `+Z` phai) bang phep quay thuan `RotX(-90 deg)`:
`(x_bevy, y_bevy, z_bevy) = (x_mj, z_mj, -y_mj)`.
