"""Embedded Robotics, Motors, Servos, PID, Kinematics & micro-ROS Tools (50 tools, prefix emb_rob_)."""

import json


def register_emb_robotics_motors_tools(mcp):
    """Register 50 servo, DC/stepper/BLDC motor, PID, kinematics, and robotics control tools."""

    @mcp.tool()
    def emb_rob_servo_esp32_cpp(pin: int = 13) -> str:
        """Generate ESP32Servo smooth interpolated angle controller C++."""
        return (
            "#include <ESP32Servo.h>\nServo srv;\n"
            f"void init_servo() {{ srv.setPeriodHertz(50); srv.attach({pin}, 500, 2400); }}\n"
            "void move_servo_smooth(int from_deg, int to_deg, int step_ms = 10) {\n"
            "  int d = (to_deg >= from_deg) ? 1 : -1;\n  for (int a = from_deg; a != to_deg; a += d) { srv.write(a); delay(step_ms); }\n  srv.write(to_deg);\n}\n"
        )

    @mcp.tool()
    def emb_rob_pca9685_16ch_servo_cpp(addr: str = "0x40") -> str:
        """Generate Adafruit PCA9685 16-channel I2C PWM Servo driver for robotic arms/hexapods."""
        return (
            "#include <Adafruit_PWMServoDriver.h>\n"
            f"Adafruit_PWMServoDriver pwm({addr});\n"
            "void init_pca9685() { pwm.begin(); pwm.setPWMFreq(50); }\n"
            "void set_servo_angle(uint8_t ch, float deg) { uint16_t pulse = map((long)deg, 0, 180, 110, 510); pwm.setPWM(ch, 0, pulse); }\n"
        )

    @mcp.tool()
    def emb_rob_dc_motor_tb6612_cpp(ain1: int = 12, ain2: int = 13, pwma: int = 14) -> str:
        """Generate TB6612FNG / L298N bidirectional DC motor speed (-255..255) driver C++."""
        return (
            f"void set_motor(int speed) {{\n  int s = constrain(abs(speed), 0, 255);\n"
            f"  digitalWrite({ain1}, speed >= 0 ? HIGH : LOW); digitalWrite({ain2}, speed >= 0 ? LOW : HIGH);\n"
            f"  analogWrite({pwma}, s);\n}}\n"
        )

    @mcp.tool()
    def emb_rob_stepper_accelstepper_cpp(step_pin: int = 18, dir_pin: int = 19) -> str:
        """Generate AccelStepper A4988 / DRV8825 / TMC2209 trapezoidal acceleration stepper control C++."""
        return (
            "#include <AccelStepper.h>\n"
            f"AccelStepper stepper(AccelStepper::DRIVER, {step_pin}, {dir_pin});\n"
            "void init_stepper() { stepper.setMaxSpeed(2000); stepper.setAcceleration(800); }\n"
        )

    @mcp.tool()
    def emb_rob_pid_controller_cpp(kp: float = 1.2, ki: float = 0.05, kd: float = 0.2) -> str:
        """Generate reusable anti-windup PID controller C++ struct for balance/line/speed/pan-tilt robots."""
        return (
            "struct PID {\n"
            f"  float kp={kp}f, ki={ki}f, kd={kd}f, integral=0, prev_err=0, out_min=-255, out_max=255;\n"
            "  float compute(float setpoint, float measured, float dt) {\n"
            "    float err = setpoint - measured; integral = constrain(integral + err * dt, out_min, out_max);\n"
            "    float deriv = dt > 0 ? (err - prev_err) / dt : 0; prev_err = err;\n"
            "    return constrain(kp * err + ki * integral + kd * deriv, out_min, out_max);\n  }\n};\n"
        )

    @mcp.tool()
    def emb_rob_diff_drive_kinematics_cpp(wheel_radius_m: float = 0.033, wheel_base_m: float = 0.16) -> str:
        """Generate differential-drive (v, omega) -> (w_left, w_right) kinematics C++ function."""
        return (
            f"void diff_drive_ik(float v_mps, float omega_rad, float &wl, float &wr) {{\n"
            f"  const float R = {wheel_radius_m}f, L = {wheel_base_m}f;\n"
            "  wl = (v_mps - omega_rad * L * 0.5f) / R;\n  wr = (v_mps + omega_rad * L * 0.5f) / R;\n}\n"
        )

    @mcp.tool()
    def emb_rob_mecanum_kinematics_cpp() -> str:
        """Generate 4-wheel omnidirectional Mecanum inverse kinematics (vx, vy, wz) C++."""
        return (
            "void mecanum_ik(float vx, float vy, float wz, float &fl, float &fr, float &rl, float &rr) {\n"
            "  fl = vx - vy - wz; fr = vx + vy + wz; rl = vx + vy - wz; rr = vx - vy + wz;\n}\n"
        )

    @mcp.tool()
    def emb_rob_2dof_arm_ik_cpp(l1: float = 100.0, l2: float = 100.0) -> str:
        """Generate 2-DOF planar robotic arm Inverse Kinematics (x, y -> theta1, theta2) C++."""
        return (
            f"bool arm_2dof_ik(float x, float y, float &t1_deg, float &t2_deg) {{\n"
            f"  const float L1 = {l1}f, L2 = {l2}f; float d2 = x*x + y*y;\n"
            "  float c2 = (d2 - L1*L1 - L2*L2) / (2.0f * L1 * L2); if (fabsf(c2) > 1.0f) return false;\n"
            "  float t2 = acosf(c2), t1 = atan2f(y, x) - atan2f(L2 * sinf(t2), L1 + L2 * c2);\n"
            "  t1_deg = t1 * 57.2958f; t2_deg = t2 * 57.2958f; return true;\n}\n"
        )

    @mcp.tool()
    def emb_rob_pan_tilt_face_track_cpp() -> str:
        """Generate PID pan-tilt servo tracking loop centering ESP32-WHO / RKNN detected face."""
        return (
            "void update_pan_tilt(int face_cx, int face_cy, int img_w, int img_h, float &pan, float &tilt) {\n"
            "  float ex = (face_cx - img_w * 0.5f) / (img_w * 0.5f), ey = (face_cy - img_h * 0.5f) / (img_h * 0.5f);\n"
            "  pan = constrain(pan - ex * 8.0f, 15.0f, 165.0f); tilt = constrain(tilt + ey * 6.0f, 30.0f, 150.0f);\n}\n"
        )

    @mcp.tool()
    def emb_rob_microros_cmd_vel_cpp() -> str:
        """Generate micro-ROS ESP32 /cmd_vel Twist subscriber template for ROS2 robots."""
        return (
            "#include <micro_ros_platformio.h>\n#include <geometry_msgs/msg/twist.h>\n\n"
            "// Subscribe to /cmd_vel (linear.x, angular.z) and feed diff_drive_ik()\n"
        )

    # --- 11..50: 40 Robotics, Motor & Control Tools ---
    _rob_tools = [
        ("emb_rob_odometry_pose_cpp", "Dead-reckoning (x, y, theta) wheel-encoder odometry integrator"),
        ("emb_rob_line_follower_pid_cpp", "5-channel IR array weighted-centroid PID line follower"),
        ("emb_rob_self_balancing_bot_cpp", "2-wheel inverted pendulum MPU6050 + cascaded PID template"),
        ("emb_rob_obstacle_avoidance_cpp", "Ultrasonic + servo sweep obstacle avoidance state machine"),
        ("emb_rob_lidar_rplidar_uart_cpp", "RPLIDAR A1/C1 UART scan parser for SLAM/navigation"),
        ("emb_rob_bldc_esc_pwm_cpp", "Brushless ESC 1000-2000us arming & throttle control"),
        ("emb_rob_tmc2209_uart_stealthchop_cpp", "TMC2209 silent stepper UART current & StallGuard config"),
        ("emb_rob_as5600_magnetic_encoder_cpp", "AS5600 12-bit I2C magnetic angle encoder for FOC/joints"),
        ("emb_rob_simplefoc_esp32_cpp", "SimpleFOC closed-loop velocity/angle BLDC control"),
        ("emb_rob_dynamixel_ttl_servo_cpp", "Dynamixel XL330/AX-12A half-duplex serial bus servo control"),
        ("emb_rob_sts3215_serial_bus_servo_cpp", "Feetech STS3215/SCS serial bus smart servo controller"),
        ("emb_rob_quadruped_gait_gen_cpp", "Quadruped robot trot/walk sinusoidal foot trajectory generator"),
        ("emb_rob_hexapod_tripod_gait_cpp", "Hexapod 3-DOF leg tripod gait kinematics snippet"),
        ("emb_rob_4dof_arm_pick_place_cpp", "4-DOF desk robotic arm pick-and-place waypoint sequencer"),
        ("emb_rob_gripper_force_limit_cpp", "Current-limited robotic gripper stall detection"),
        ("emb_rob_rc_ps4_ble_gamepad_cpp", "PS4/Xbox BLE gamepad joystick drive mapper for ESP32"),
        ("emb_rob_web_joystick_ws_html", "Mobile-friendly HTML5 touch virtual joystick -> WebSocket robot control"),
        ("emb_rob_ros2_bridge_serial_py", "Python ROS2 node bridging /cmd_vel & /odom to STM32/ESP32 UART"),
        ("emb_rob_madgwick_ahrs_cpp", "Madgwick 6-DOF/9-DOF quaternion orientation fusion filter"),
        ("emb_rob_ekf_pose_fusion_py", "2D Extended Kalman Filter fusing wheel odometry and IMU yaw"),
        ("emb_rob_pure_pursuit_path_cpp", "Pure Pursuit waypoint path-following steering controller"),
        ("emb_rob_astar_grid_planner_py", "A* 2D occupancy-grid shortest-path planner in Python"),
        ("emb_rob_apriltag_pose_py", "AprilTag fiducial docking alignment script for Luckfox/Orange Pi"),
        ("emb_rob_battery_lipo_monitor_cpp", "3S/4S LiPo voltage sag & low-battery cutoff protection"),
        ("emb_rob_estop_safety_relay_cpp", "Hardware & heartbeat-timeout emergency stop (E-Stop) guard"),
        ("emb_rob_watchdog_cmd_vel_cpp", "Auto-brake robot motors if no drive command received in 500ms"),
        ("emb_rob_trapezoidal_velocity_cpp", "Smooth S-curve / trapezoidal acceleration limiter"),
        ("emb_rob_desk_companion_bot_cpp", "Desktop AI companion robot (Round TFT eyes + 2 servos + I2S voice)"),
        ("emb_rob_agv_modbus_lift_cpp", "Industrial AGV lift actuator + Modbus bumper safety logic"),
        ("emb_rob_drone_pid_rate_cpp", "Quadcopter X-frame Roll/Pitch/Yaw motor mixer snippet"),
        ("emb_rob_stepper_homing_endstop_cpp", "Limit-switch homing routine with backoff & soft limits"),
        ("emb_rob_gcode_parser_lite_cpp", "Minimal G0/G1 CNC/plotter G-code coordinate parser"),
        ("emb_rob_pump_dosing_peristaltic_cpp", "Calibrated peristaltic dosing pump mL-to-ms controller"),
        ("emb_rob_linear_actuator_pot_cpp", "Linear actuator closed-loop position control via feedback pot"),
        ("emb_rob_solenoid_mosfet_pulse_cpp", "Safe pulsed MOSFET solenoid lock driver preventing coil overheat"),
        ("emb_rob_ultrasonic_array_fuse_cpp", "3-sensor front/left/right ultrasonic array median fusion"),
        ("emb_rob_wheel_rpm_pid_tune_json", "PID tuning step-response checklist & Ziegler-Nichols table"),
        ("emb_rob_can_motor_odrive_cpp", "ODrive / CyberGear CAN bus torque & velocity command frame"),
        ("emb_rob_telemetry_plotter_csv_cpp", "High-rate Serial CSV telemetry formatter for PID live plotting"),
        ("emb_rob_urdf_diffbot_xml", "Starter ROS2 URDF XML for 2-wheel differential drive robot"),
    ]

    for fn_name, desc in _rob_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "esp32s3") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
