use rapier3d::prelude::nalgebra::UnitQuaternion;
use rapier3d::prelude::*;
use std::f32::consts::TAU;

/// Bộ cảm biến hàng không thực tế (IMU 6-DOF + Khí áp kế Barometer + GPS 10Hz)
/// kèm Bộ lọc ước lượng trạng thái (Complementary Attitude Filter + Alpha-Beta/Kalman Pos-Vel Filter)
/// để Drone và Tên lửa điều khiển từ dữ liệu CẢM BIẾN CÓ NHIỄU THẬT thay vì "tọa độ thần".
#[derive(Clone, Debug)]
pub struct AvionicsSensorSuite {
    pub enable_noisy_sensors: bool,
    /// Hệ số khuếch đại độ nhiễu (0.0 = lý tưởng, 1.0 = cảm biến thương mại thực tế, 2.5 = rung động/nhiễu nặng)
    pub noise_scale: Real,

    // Tham số nhiễu chuẩn của cảm biến thực (ở noise_scale = 1.0)
    pub gyro_noise_std: Real,      // rad/s (MPU6050 / BMI088 ~ 0.015 rad/s)
    pub accel_noise_std: Real,     // m/s^2 (~ 0.16 m/s^2 + rung động động cơ)
    pub baro_noise_std: Real,      // m (~ 0.045 m)
    pub gps_pos_noise_std: Real,   // m (~ 0.065 m)
    pub gps_vel_noise_std: Real,   // m/s (~ 0.055 m/s)
    pub gps_update_period_s: Real, // 0.08 s (~ 12.5 Hz giống u-blox M8N/M9N)

    // Độ trôi bias nội tại (Random-walk bias drift)
    gyro_bias: Vector<Real>,
    baro_bias: Real,
    rng_state: u64,
    time_since_gps: Real,
    prev_true_vel: Vector<Real>,

    // Trạng thái ĐO THÔ (Raw Sensor Readings)
    pub raw_gyro: Vector<Real>,
    pub raw_baro_alt: Real,
    pub raw_gps_pos: Vector<Real>,

    // Trạng thái ƯỚC LƯỢNG SAU BỘ LỌC (Estimated State cấp cho PID!)
    pub est_pos: Vector<Real>,
    pub est_vel: Vector<Real>,
    pub est_up: Vector<Real>,
    pub est_fwd: Vector<Real>,
    pub est_angvel: Vector<Real>,
    pub est_yaw_deg: Real,

    // Sai số ước lượng thời gian thực so với Ground Truth (để kiểm tra chất lượng bộ lọc!)
    pub pos_error_m: Real,
    pub tilt_error_deg: Real,
    initialized: bool,
}

impl AvionicsSensorSuite {
    pub fn new(seed: u64, enable_noisy_sensors: bool) -> Self {
        Self {
            enable_noisy_sensors,
            noise_scale: 1.0,
            gyro_noise_std: 0.015,
            accel_noise_std: 0.16,
            baro_noise_std: 0.045,
            gps_pos_noise_std: 0.065,
            gps_vel_noise_std: 0.055,
            gps_update_period_s: 0.08,
            gyro_bias: vector![0.004, -0.003, 0.005],
            baro_bias: 0.0,
            rng_state: seed.max(1),
            time_since_gps: 0.0,
            prev_true_vel: vector![0.0, 0.0, 0.0],
            raw_gyro: vector![0.0, 0.0, 0.0],
            raw_baro_alt: 0.0,
            raw_gps_pos: vector![0.0, 0.0, 0.0],
            est_pos: vector![0.0, 0.0, 0.0],
            est_vel: vector![0.0, 0.0, 0.0],
            est_up: vector![0.0, 1.0, 0.0],
            est_fwd: vector![1.0, 0.0, 0.0],
            est_angvel: vector![0.0, 0.0, 0.0],
            est_yaw_deg: 0.0,
            pos_error_m: 0.0,
            tilt_error_deg: 0.0,
            initialized: false,
        }
    }

    pub fn reset(&mut self, pos: Vector<Real>, vel: Vector<Real>, rot: UnitQuaternion<Real>) {
        self.est_pos = pos;
        self.est_vel = vel;
        self.raw_gps_pos = pos;
        self.raw_baro_alt = pos.y;
        self.est_up = rot * vector![0.0, 1.0, 0.0];
        self.est_fwd = rot * vector![1.0, 0.0, 0.0];
        self.est_yaw_deg = self.est_fwd.z.atan2(self.est_fwd.x).to_degrees();
        self.est_angvel = vector![0.0, 0.0, 0.0];
        self.prev_true_vel = vel;
        self.time_since_gps = 0.0;
        self.baro_bias = 0.0;
        self.pos_error_m = 0.0;
        self.tilt_error_deg = 0.0;
        self.initialized = true;
    }

    /// Bộ sinh số ngẫu nhiên Xorshift64* -> Gaussian chuẩn N(0, 1) (Box–Muller)
    fn next_u01(&mut self) -> Real {
        let mut x = self.rng_state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.rng_state = x;
        let bits = x.wrapping_mul(0x2545_F491_4F6C_DD1D);
        ((bits >> 40) as f32 + 1.0) / ((1u64 << 24) as f32 + 2.0)
    }

    fn next_gaussian(&mut self) -> Real {
        let u1 = self.next_u01().clamp(1e-6, 1.0 - 1e-6);
        let u2 = self.next_u01();
        (-2.0 * u1.ln()).sqrt() * (TAU * u2).cos()
    }

    fn next_vec3_noise(&mut self, std_dev: Real) -> Vector<Real> {
        if std_dev <= 1e-7 {
            return vector![0.0, 0.0, 0.0];
        }
        vector![
            self.next_gaussian() * std_dev,
            self.next_gaussian() * std_dev,
            self.next_gaussian() * std_dev
        ]
    }

    /// Cập nhật cảm biến & chạy bộ lọc ước lượng trạng thái tại mỗi bước vật lý `dt`
    /// `vibration_level`: cường độ rung cơ học từ động cơ/cánh quạt (0..1)
    pub fn update(
        &mut self,
        dt: Real,
        true_pos: Vector<Real>,
        true_vel: Vector<Real>,
        true_rot: UnitQuaternion<Real>,
        true_angvel: Vector<Real>,
        eff_g: Vector<Real>,
        vibration_level: Real,
    ) {
        let true_up = true_rot * vector![0.0, 1.0, 0.0];
        let true_fwd = true_rot * vector![1.0, 0.0, 0.0];

        if !self.initialized {
            self.reset(true_pos, true_vel, true_rot);
        }

        if !self.enable_noisy_sensors || self.noise_scale <= 1e-4 {
            self.est_pos = true_pos;
            self.est_vel = true_vel;
            self.est_up = true_up;
            self.est_fwd = true_fwd;
            self.est_angvel = true_angvel;
            self.est_yaw_deg = true_fwd.z.atan2(true_fwd.x).to_degrees();
            self.raw_gyro = true_angvel;
            self.raw_baro_alt = true_pos.y;
            self.raw_gps_pos = true_pos;
            self.pos_error_m = 0.0;
            self.tilt_error_deg = 0.0;
            self.prev_true_vel = true_vel;
            return;
        }

        let ns = self.noise_scale;
        let vib = 1.0 + vibration_level.clamp(0.0, 2.0) * 1.35;

        // 1. Độ trôi bias chậm theo thời gian (Random Walk)
        let bias_walk = self.next_vec3_noise(0.0015 * ns * dt.sqrt());
        self.gyro_bias = (self.gyro_bias + bias_walk).map(|c| c.clamp(-0.04 * ns, 0.04 * ns));
        self.baro_bias = (self.baro_bias + self.next_gaussian() * 0.003 * ns * dt.sqrt())
            .clamp(-0.08 * ns, 0.08 * ns);

        // 2. Đọc IMU Gyroscope 500Hz (vận tốc góc thật + bias + nhiễu trắng rung động)
        let gyro_meas = true_angvel
            + self.gyro_bias
            + self.next_vec3_noise(self.gyro_noise_std * ns * vib);
        self.raw_gyro = gyro_meas;

        // Lọc thông thấp nhẹ vận tốc góc
        let alpha_w = (dt / 0.012).min(1.0);
        self.est_angvel = self.est_angvel * (1.0 - alpha_w) + gyro_meas * alpha_w;

        // 3. Đọc IMU Accelerometer 500Hz (gia tốc tịnh tiến thật + nhiễu rung động)
        let true_acc = (true_vel - self.prev_true_vel) / dt.max(1e-5);
        self.prev_true_vel = true_vel;
        let accel_meas = true_acc + self.next_vec3_noise(self.accel_noise_std * ns * vib);

        // 4. Bộ lọc bù thái độ (Complementary Attitude Filter):
        //    - Tích phân nhanh trục +Y từ Gyroscope: d(up)/dt = omega x up
        //    - Hiệu chỉnh chậm độ trôi bằng gia tốc kế (vector trọng trường + cảm biến từ trường Yaw)
        let up_gyro = (self.est_up + gyro_meas.cross(&self.est_up) * dt)
            .try_normalize(1e-5)
            .unwrap_or(self.est_up);

        // Gia tốc kế đo hướng lên bị nhiễu bởi gia tốc ngang + nhiễu cảm biến
        let up_accel_meas = (true_up + self.next_vec3_noise(0.032 * ns * vib))
            .try_normalize(1e-5)
            .unwrap_or(true_up);
        let k_comp = (dt * 4.5).min(0.25);
        self.est_up = (up_gyro * (1.0 - k_comp) + up_accel_meas * k_comp)
            .try_normalize(1e-5)
            .unwrap_or(up_gyro);

        // Ước lượng hướng mũi (Yaw + Magnetometer noise)
        let true_yaw = true_fwd.z.atan2(true_fwd.x).to_degrees();
        let mag_yaw_meas = true_yaw + self.next_gaussian() * 1.4 * ns;
        let yaw_gyro_pred = self.est_yaw_deg + gyro_meas.y.to_degrees() * dt;
        let mut yaw_diff = mag_yaw_meas - yaw_gyro_pred;
        while yaw_diff > 180.0 {
            yaw_diff -= 360.0;
        }
        while yaw_diff < -180.0 {
            yaw_diff += 360.0;
        }
        self.est_yaw_deg = yaw_gyro_pred + yaw_diff * (dt * 3.0).min(0.2);
        let yr = self.est_yaw_deg.to_radians();
        self.est_fwd = vector![yr.cos(), 0.0, yr.sin()];

        // 5. Lan truyền quán tính vị trí & vận tốc (Dead-Reckoning từ Accelerometer 500Hz)
        let _ = eff_g;
        self.est_vel += accel_meas * dt;
        self.est_pos += self.est_vel * dt;

        // 6. Hợp nhất khí áp kế Barometer ở 50Hz (sửa độ cao Y)
        self.raw_baro_alt = true_pos.y + self.baro_bias + self.next_gaussian() * self.baro_noise_std * ns;
        let k_baro_p = (dt * 7.5).min(0.35);
        let k_baro_v = (dt * 3.2).min(0.20);
        let alt_innov = self.raw_baro_alt - self.est_pos.y;
        self.est_pos.y += k_baro_p * alt_innov;
        self.est_vel.y += k_baro_v * alt_innov;

        // 7. Hợp nhất GPS / Optical-Flow ở ~12.5Hz (sửa vị trí X/Z & vận tốc 3 trục)
        self.time_since_gps += dt;
        if self.time_since_gps >= self.gps_update_period_s {
            self.time_since_gps = 0.0;
            let gps_pos = true_pos + self.next_vec3_noise(self.gps_pos_noise_std * ns);
            let gps_vel = true_vel + self.next_vec3_noise(self.gps_vel_noise_std * ns);
            self.raw_gps_pos = gps_pos;

            // Hệ số Kalman ổn định (Alpha-Beta gain)
            let kp = 0.42;
            let kv = 0.48;
            self.est_pos.x += kp * (gps_pos.x - self.est_pos.x);
            self.est_pos.z += kp * (gps_pos.z - self.est_pos.z);
            self.est_vel.x += kv * (gps_vel.x - self.est_vel.x);
            self.est_vel.y += (kv * 0.65) * (gps_vel.y - self.est_vel.y);
            self.est_vel.z += kv * (gps_vel.z - self.est_vel.z);
        }

        // 8. Ghi nhận sai số ước lượng thực tế (để hiển thị & kiểm chứng)
        self.pos_error_m = (self.est_pos - true_pos).norm();
        let cos_err = self.est_up.dot(&true_up).clamp(-1.0, 1.0);
        self.tilt_error_deg = cos_err.acos().to_degrees();
    }
}
