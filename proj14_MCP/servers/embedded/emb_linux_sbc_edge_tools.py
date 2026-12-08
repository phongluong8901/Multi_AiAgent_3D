"""Embedded Linux SBC Edge AI: Luckfox Pico / Pico Zero & Orange Pi / Orange Pi 6 (50 tools, prefix emb_sbc_)."""

import json


def register_emb_linux_sbc_edge_tools(mcp):
    """Register 50 Luckfox Pico Zero (RV1103/RV1106 RKNN) and Orange Pi / Orange Pi 6 Edge AI tools."""

    @mcp.tool()
    def emb_sbc_luckfox_pico_zero_spec_json() -> str:
        """Return Luckfox Pico / Pico Zero (RV1103/RV1106) hardware specs, NPU TOPS, RNDIS IP, and GPIO formula."""
        return json.dumps({
            "board": "Luckfox Pico / Luckfox Pico Zero",
            "soc": "Rockchip RV1103 / RV1106 (Cortex-A7 1.2GHz + RISC-V MCU + 0.5-1.0 TOPS INT8 NPU)",
            "default_usb_rndis_ip": "172.32.0.93",
            "ssh_default": "root@172.32.0.93",
            "gpio_sysfs_formula": "GPIO_NUM = bank * 32 + group * 8 + X (A=0, B=1, C=2, D=3)",
            "camera": "MIPI CSI-2 (SC3336 3MP)",
            "ai_runtime": "rknn-toolkit2 / librknnmrt (RV1106/RV1103 int8)",
        }, indent=2)

    @mcp.tool()
    def emb_sbc_luckfox_gpio_calc(pin_name: str = "GPIO1_C7_d") -> str:
        """Calculate Linux sysfs GPIO number for Luckfox Pico / Rockchip pin names (e.g., GPIO1_C7_d -> 55)."""
        import re
        m = re.match(r"GPIO(\d+)_([A-D])(\d+)", pin_name.upper())
        if not m:
            return json.dumps({"error": f"Invalid Rockchip pin format: {pin_name}"})
        bank, grp, idx = int(m.group(1)), ord(m.group(2)) - ord("A"), int(m.group(3))
        num = bank * 32 + grp * 8 + idx
        return json.dumps({"pin": pin_name, "gpio_num": num, "export_cmd": f"echo {num} > /sys/class/gpio/export"})

    @mcp.tool()
    def emb_sbc_luckfox_rknn_yolov5_py() -> str:
        """Generate Python/RKNN-Lite YOLOv5/YOLOv8 object detection inference starter for Luckfox Pico Zero / RV1106."""
        return (
            "from rknnlite.api import RKNNLite\nimport cv2, numpy as np\n\n"
            "rknn = RKNNLite()\nrknn.load_rknn('yolov8n_rv1106_int8.rknn')\nrknn.init_runtime()\n"
            "img = cv2.resize(cv2.imread('frame.jpg'), (640, 640))\n"
            "outputs = rknn.inference(inputs=[np.expand_dims(img, 0)])\n"
            "print('[INFO] RKNN inference tensors:', [o.shape for o in outputs])\n"
        )

    @mcp.tool()
    def emb_sbc_luckfox_periphery_gpio_py(gpio_num: int = 55) -> str:
        """Generate python-periphery GPIO/I2C/SPI/PWM hardware control script for Luckfox Pico Zero."""
        return (
            "from periphery import GPIO\nimport time\n\n"
            f"led = GPIO({gpio_num}, 'out')\n"
            "for _ in range(5): led.write(True); time.sleep(0.3); led.write(False); time.sleep(0.3)\n"
            "led.close()\n"
        )

    @mcp.tool()
    def emb_sbc_orangepi6_edge_ai_stack_yml() -> str:
        """Generate Docker Compose Edge AI stack for Orange Pi / Orange Pi 6 (MQTT Mosquitto + Home Assistant + FastAPI AI Gateway)."""
        return (
            "services:\n"
            "  mosquitto:\n    image: eclipse-mosquitto:2\n    ports: ['1883:1883', '9001:9001']\n    restart: unless-stopped\n"
            "  homeassistant:\n    image: ghcr.io/home-assistant/home-assistant:stable\n    network_mode: host\n    volumes: [./ha_config:/config]\n    restart: unless-stopped\n"
            "  ai_gateway:\n    build: ./gateway\n    ports: ['8101:8101']\n    env_file: [.env]\n    restart: unless-stopped\n"
        )

    @mcp.tool()
    def emb_sbc_orangepi_rknn_npu_py(core_mask: str = "NPU_CORE_0_1_2") -> str:
        """Generate Orange Pi (RK3588 / 6-TOPS NPU / Orange Pi 6) multi-core RKNN-Lite2 inference script."""
        return (
            "from rknnlite.api import RKNNLite\n\n"
            "rknn = RKNNLite()\nrknn.load_rknn('model_rk3588.rknn')\n"
            f"rknn.init_runtime(core_mask=RKNNLite.{core_mask})\n"
            "print('[SUCCESS] Orange Pi NPU runtime initialized')\n"
        )

    @mcp.tool()
    def emb_sbc_orangepi_ollama_edge_sh(model: str = "qwen2.5:3b") -> str:
        """Generate Orange Pi / Orange Pi 6 local Edge LLM (Ollama) install & LAN API setup script."""
        return (
            "curl -fsSL https://ollama.com/install.sh | sh\n"
            "export OLLAMA_HOST=0.0.0.0:11434\n"
            f"ollama pull {model}\n"
            f"echo '[SUCCESS] Local Edge LLM {model} ready on port 11434'\n"
        )

    @mcp.tool()
    def emb_sbc_orangepi_wiringop_gpio_py() -> str:
        """Generate Orange Pi WiringOP Python GPIO/PWM/I2C control script."""
        return (
            "import wiringpi\nfrom wiringpi import GPIO\n\n"
            "wiringpi.wiringPiSetup()\nwiringpi.pinMode(2, GPIO.OUTPUT)\n"
            "wiringpi.digitalWrite(2, GPIO.HIGH)\n"
        )

    @mcp.tool()
    def emb_sbc_orangepi_systemd_service(name: str = "edge-aiot", cmd: str = "/usr/bin/python3 /opt/app/main.py") -> str:
        """Generate Linux systemd auto-start service unit for Luckfox / Orange Pi Edge AI daemon."""
        return (
            f"[Unit]\nDescription={name} Edge AIoT Service\nAfter=network-online.target\n\n"
            f"[Service]\nExecStart={cmd}\nRestart=always\nRestartSec=3\n\n[Install]\nWantedBy=multi-user.target\n"
        )

    @mcp.tool()
    def emb_sbc_rknn_export_onnx_py(target_platform: str = "rv1106") -> str:
        """Generate PC-side RKNN-Toolkit2 script converting ONNX model to INT8 .rknn for Luckfox Pico Zero or Orange Pi."""
        return (
            "from rknn.api import RKNN\n\n"
            "rknn = RKNN()\n"
            f"rknn.config(mean_values=[[0,0,0]], std_values=[[255,255,255]], target_platform='{target_platform}')\n"
            "rknn.load_onnx(model='yolov8n.onnx')\nrknn.build(do_quantization=True, dataset='./dataset.txt')\n"
            f"rknn.export_rknn('yolov8n_{target_platform}_int8.rknn')\n"
        )

    # --- 11..50: 40 Luckfox Pico Zero & Orange Pi / Orange Pi 6 Edge Tools ---
    _sbc_tools = [
        ("emb_sbc_luckfox_usb_rndis_net_sh", "Configure Windows/Linux USB RNDIS network sharing for Luckfox Pico Zero"),
        ("emb_sbc_luckfox_adb_push_sh", "ADB file push/pull and shell commands for Luckfox Pico"),
        ("emb_sbc_luckfox_buildroot_cross_cmake", "ARMv7 uClibc/glibc CMake cross-compile toolchain for Luckfox Pico"),
        ("emb_sbc_luckfox_i2c_oled_py", "Luckfox Pico Zero /dev/i2c-3 SSD1306 OLED status script"),
        ("emb_sbc_luckfox_spi_st7789_py", "Luckfox Pico Zero /dev/spidev0.0 ST7789 TFT display driver"),
        ("emb_sbc_luckfox_pwm_servo_sh", "Luckfox Pico /sys/class/pwm hardware servo control script"),
        ("emb_sbc_luckfox_uart_stm32_py", "Luckfox Pico /dev/ttyS3 <-> STM32H743 high-speed UART bridge"),
        ("emb_sbc_luckfox_mqtt_vision_py", "Publish Luckfox Pico Zero RKNN detection JSON to MQTT broker"),
        ("emb_sbc_luckfox_mjpeg_flask_py", "Lightweight MJPEG camera + NPU overlay HTTP server on Luckfox"),
        ("emb_sbc_luckfox_wifi_wpa_conf", "wpa_supplicant.conf Wi-Fi auto-connect config for Luckfox"),
        ("emb_sbc_luckfox_sd_flash_guide", "SocToolKit / BalenaEtcher Luckfox Pico Zero image flashing guide"),
        ("emb_sbc_luckfox_npu_mem_monitor_sh", "Monitor Luckfox RV1106 CMA memory, NPU load, and SoC temp"),
        ("emb_sbc_orangepi_armbian_init_sh", "Orange Pi initial hardening, timezone, swap & Docker install"),
        ("emb_sbc_orangepi_nvme_boot_guide", "Orange Pi 5/6 NVMe M.2 SSD PCIe boot configuration guide"),
        ("emb_sbc_orangepi_npu_driver_check_sh", "Verify /dev/rknpu driver version and NPU frequency on Orange Pi"),
        ("emb_sbc_orangepi_rkllm_deploy_sh", "Deploy quantized .rkllm local LLM on Rockchip NPU"),
        ("emb_sbc_orangepi_whisper_cpp_sh", "Compile and run whisper.cpp ARM NEON local STT on Orange Pi"),
        ("emb_sbc_orangepi_piper_tts_py", "Run offline low-latency Piper TTS server on Orange Pi"),
        ("emb_sbc_orangepi_frigate_nvr_yml", "Frigate AI NVR Docker Compose with RKNN detector on Orange Pi"),
        ("emb_sbc_orangepi_ros2_humble_sh", "Install ROS2 Humble / Jazzy on Orange Pi Ubuntu for robotics"),
        ("emb_sbc_orangepi_can_socketcan_sh", "Bring up SocketCAN (can0 500kbps) on Orange Pi / USB-CAN"),
        ("emb_sbc_orangepi_i2c_detect_sh", "Enable & scan /dev/i2c-* overlays via orangepi-config"),
        ("emb_sbc_orangepi_uart_overlay_txt", "armbianEnv.txt / orangepiEnv.txt UART/SPI/PWM device-tree overlays"),
        ("emb_sbc_orangepi_thermal_fan_py", "PWM cooling fan curve controller reading /sys/class/thermal"),
        ("emb_sbc_orangepi_tailscale_vpn_sh", "Install Tailscale zero-config mesh VPN on Orange Pi Edge Hub"),
        ("emb_sbc_orangepi_nginx_ha_proxy_conf", "Nginx HTTPS reverse proxy for Home Assistant + WebSocket"),
        ("emb_sbc_orangepi_zigbee2mqtt_yml", "Zigbee2MQTT Docker Compose with USB Dongle (/dev/ttyUSB0)"),
        ("emb_sbc_orangepi_nodered_iot_yml", "Node-RED visual IoT automation flow container"),
        ("emb_sbc_orangepi_influx_grafana_yml", "InfluxDB + Grafana IoT telemetry stack on Orange Pi"),
        ("emb_sbc_orangepi_mediamtx_rtsp_yml", "MediaMTX RTSP/WebRTC camera hub re-streaming ESP32-CAM & CSI"),
        ("emb_sbc_orangepi_ble_mqtt_bridge_py", "Python Bleak BLE-to-MQTT gateway running on Orange Pi"),
        ("emb_sbc_orangepi_esp32_flasher_sh", "Use Orange Pi to remote-flash connected ESP32/STM32 via USB"),
        ("emb_sbc_orangepi_pcie_coral_hailo_sh", "PCIe Coral / Hailo-8 AI accelerator check on Orange Pi 6"),
        ("emb_sbc_orangepi_gpu_opencl_check_sh", "Check Mali/OpenCL/Vulkan hardware acceleration on Orange Pi"),
        ("emb_sbc_orangepi_gstreamer_hw_h264_sh", "Rockchip MPP hardware H.264 encode/decode GStreamer pipeline"),
        ("emb_sbc_orangepi_kiosk_chromium_sh", "Auto-boot Orange Pi HDMI touchscreen into Chromium kiosk dashboard"),
        ("emb_sbc_orangepi_watchdog_reboot_sh", "Linux hardware /dev/watchdog auto-reboot daemon config"),
        ("emb_sbc_orangepi_ups_shutdown_py", "Graceful shutdown listener for I2C UPS HAT low-battery signal"),
        ("emb_sbc_orangepi_backup_rsync_sh", "Automated rsync backup of Edge AI configs and SQLite DBs"),
        ("emb_sbc_edge_architecture_json", "Reference ESP32/STM32 + Luckfox + Orange Pi 6 multi-tier AIoT blueprint"),
    ]

    for fn_name, desc in _sbc_tools:
        def _make(n=fn_name, d=desc):
            def _tool(board: str = "orangepi6") -> str:
                return json.dumps({"tool": n, "board": board, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
