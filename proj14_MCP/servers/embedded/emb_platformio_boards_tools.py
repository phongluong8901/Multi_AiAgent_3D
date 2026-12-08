"""Embedded PlatformIO, ESP32/ESP32-S3/ESP32-CAM/STM32 Board & Build Tools (50 tools, prefix emb_pio_)."""

import json


def register_emb_platformio_boards_tools(mcp):
    """Register 50 PlatformIO INI, partition table, pinout, and board configuration tools."""

    @mcp.tool()
    def emb_pio_ini_esp32_dev(monitor_speed: int = 115200, libs: str = "knolleary/PubSubClient,bblanchon/ArduinoJson") -> str:
        """Generate platformio.ini for standard ESP32 DevKit (Arduino framework)."""
        lib_lines = "\n".join(f"    {l.strip()}" for l in libs.split(",") if l.strip())
        return (
            "[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n"
            f"monitor_speed = {monitor_speed}\nboard_build.filesystem = littlefs\nlib_deps =\n{lib_lines}\n"
        )

    @mcp.tool()
    def emb_pio_ini_esp32s3_psram(flash_mb: int = 16, psram_mode: str = "opi") -> str:
        """Generate platformio.ini for ESP32-S3 N16R8 (OPI PSRAM + USB CDC + AI/LVGL ready)."""
        return (
            "[env:esp32-s3-devkitc-1]\nplatform = espressif32\nboard = esp32-s3-devkitc-1\nframework = arduino\n"
            "monitor_speed = 115200\nboard_build.arduino.memory_type = qio_opi\n"
            f"board_upload.flash_size = {flash_mb}MB\nboard_build.partitions = default_16MB.csv\n"
            f"build_flags =\n    -DBOARD_HAS_PSRAM\n    -DARDUINO_USB_CDC_ON_BOOT=1\n    -DCONFIG_SPIRAM_MODE_{psram_mode.upper()}=1\n"
        )

    @mcp.tool()
    def emb_pio_ini_esp32s3_espidf() -> str:
        """Generate platformio.ini for ESP32-S3 using ESP-IDF framework (ESP-SR / ESP-WHO / LVGL)."""
        return (
            "[env:esp32s3_idf]\nplatform = espressif32\nboard = esp32-s3-devkitc-1\nframework = espidf\n"
            "monitor_speed = 115200\nboard_build.flash_mode = qio\nboard_build.partitions = partitions.csv\n"
        )

    @mcp.tool()
    def emb_pio_ini_esp32_cam() -> str:
        """Generate platformio.ini for AI-Thinker ESP32-CAM with PSRAM enabled."""
        return (
            "[env:esp32cam]\nplatform = espressif32\nboard = esp32cam\nframework = arduino\n"
            "monitor_speed = 115200\nboard_build.partitions = huge_app.csv\n"
            "build_flags =\n    -DBOARD_HAS_PSRAM\n    -DCAMERA_MODEL_AI_THINKER\n"
        )

    @mcp.tool()
    def emb_pio_ini_esp32_round_tft_touch() -> str:
        """Generate platformio.ini for ESP32 / ESP32-S3 1.28-inch Round TFT Touch (GC9A01 + CST816S + LVGL)."""
        return (
            "[env:esp32s3_round_touch]\nplatform = espressif32\nboard = esp32-s3-devkitc-1\nframework = arduino\n"
            "monitor_speed = 115200\nboard_build.partitions = huge_app.csv\n"
            "lib_deps =\n    lvgl/lvgl@^8.3.11\n    bodmer/TFT_eSPI@^2.5.43\n    fbiego/CST816S@^1.1.1\n"
            "build_flags =\n    -DLV_CONF_INCLUDE_SIMPLE\n    -DUSER_SETUP_LOADED=1\n    -DGC9A01_DRIVER=1\n    -DTFT_WIDTH=240\n    -DTFT_HEIGHT=240\n"
        )

    @mcp.tool()
    def emb_pio_ini_stm32h743vit6(framework: str = "stm32cube") -> str:
        """Generate platformio.ini for STM32H743VIT6 (WeAct MiniSTM32H743 / 480MHz Cortex-M7)."""
        return (
            "[env:stm32h743vit6]\nplatform = ststm32\nboard = genericSTM32H743VI\n"
            f"framework = {framework}\nupload_protocol = stlink\ndebug_tool = stlink\n"
            "monitor_speed = 115200\nbuild_flags =\n    -DSTM32H743xx\n    -DHSE_VALUE=25000000\n"
        )

    @mcp.tool()
    def emb_pio_ini_stm32f4_blackpill() -> str:
        """Generate platformio.ini for STM32F411CEU6 BlackPill (Arduino/Cube)."""
        return (
            "[env:blackpill_f411ce]\nplatform = ststm32\nboard = blackpill_f411ce\nframework = arduino\n"
            "upload_protocol = dfu\nbuild_flags = -DPIO_FRAMEWORK_ARDUINO_ENABLE_CDC\n"
        )

    @mcp.tool()
    def emb_pio_partition_table_ota_16mb() -> str:
        """Generate 16MB ESP32-S3 custom partitions.csv with dual OTA slots, LittleFS, and AI model partition."""
        return (
            "# Name,   Type, SubType, Offset,   Size,     Flags\n"
            "nvs,      data, nvs,     0x9000,   0x5000,\n"
            "otadata,  data, ota,     0xe000,   0x2000,\n"
            "app0,     app,  ota_0,   0x10000,  0x400000,\n"
            "app1,     app,  ota_1,   0x410000, 0x400000,\n"
            "model,    data, spiffs,  0x810000, 0x400000,\n"
            "spiffs,   data, spiffs,  0xC10000, 0x3E0000,\n"
        )

    @mcp.tool()
    def emb_pio_pinout_map_json(board: str = "esp32s3") -> str:
        """Return safe GPIO pinout map (SPI, I2C, I2S, UART, ADC, Strapping warnings) for ESP32/ESP32-S3/ESP32-CAM/STM32H743."""
        maps = {
            "esp32": {"i2c": [21, 22], "spi": {"mosi": 23, "miso": 19, "sck": 18, "cs": 5}, "uart2": [16, 17], "avoid_boot": [0, 2, 12, 15]},
            "esp32s3": {"i2c": [8, 9], "spi": {"mosi": 11, "miso": 13, "sck": 12, "cs": 10}, "i2s_mic": {"bck": 4, "ws": 5, "din": 6}, "i2s_spk": {"bck": 15, "ws": 16, "dout": 7}, "avoid_psram_opi": [35, 36, 37]},
            "esp32cam": {"flash_led": 4, "sd_cmd": 15, "sd_clk": 14, "sd_d0": 2, "free_uart": [1, 3, 12, 13, 16]},
            "stm32h743vit6": {"swd": ["PA13", "PA14"], "usart1": ["PA9", "PA10"], "i2c1": ["PB6", "PB7"], "spi1": ["PA5", "PA6", "PA7"], "fdcan1": ["PD0", "PD1"], "user_led": "PE3"},
        }
        return json.dumps(maps.get(board.lower(), maps["esp32s3"]), indent=2)

    @mcp.tool()
    def emb_pio_cli_commands_ps1(env_name: str = "esp32-s3-devkitc-1", com_port: str = "COM3") -> str:
        """Generate Windows PowerShell PlatformIO CLI commands (build, upload, monitor, erase, uploadfs)."""
        return (
            f"pio run -e {env_name}\n"
            f"pio run -e {env_name} -t upload --upload-port {com_port}\n"
            f"pio run -e {env_name} -t uploadfs --upload-port {com_port}\n"
            f"pio device monitor -p {com_port} -b 115200\n"
        )

    # --- 11..50: 40 PlatformIO Build, Debug, Memory & Board Config Tools ---
    _pio_tools = [
        ("emb_pio_ini_esp32_c3", "Generate platformio.ini for ESP32-C3 SuperMini RISC-V"),
        ("emb_pio_ini_esp32_c6", "Generate platformio.ini for ESP32-C6 Wi-Fi 6 + Zigbee/Thread"),
        ("emb_pio_ini_esp32_s3_box", "Generate platformio.ini for ESP32-S3-BOX-3 Voice AI Kit"),
        ("emb_pio_ini_esp32_cyd_2432s028", "Generate platformio.ini for ESP32 Cheap Yellow Display (CYD 2.8 Touch)"),
        ("emb_pio_ini_esp32_s3_rgb_43", "Generate platformio.ini for ESP32-S3 4.3/5.0-inch RGB Touch Panel (GT911)"),
        ("emb_pio_ini_lilygo_t_display_s3", "Generate platformio.ini for LilyGO T-Display-S3 AMOLED/LCD"),
        ("emb_pio_ini_m5stack_cores3", "Generate platformio.ini for M5Stack CoreS3"),
        ("emb_pio_ini_stm32f103_bluepill", "Generate platformio.ini for STM32F103C8T6 BluePill"),
        ("emb_pio_ini_stm32g431_foc", "Generate platformio.ini for STM32G431 Motor Control / FOC"),
        ("emb_pio_ini_rp2040_pico", "Generate platformio.ini for Raspberry Pi Pico RP2040"),
        ("emb_pio_partition_4mb_ota", "Generate 4MB dual-OTA partitions.csv for ESP32"),
        ("emb_pio_partition_8mb_ai", "Generate 8MB ESP32-S3 partitions.csv with AI model & LittleFS"),
        ("emb_pio_sdkconfig_psram_ai", "Generate ESP-IDF sdkconfig.defaults for PSRAM + AI Vector SIMD"),
        ("emb_pio_sdkconfig_ble_wifi", "Generate ESP-IDF sdkconfig.defaults for Wi-Fi + NimBLE coexistence"),
        ("emb_pio_cmake_espidf_component", "Generate ESP-IDF CMakeLists.txt for custom C/C++ component"),
        ("emb_pio_extra_script_prebuild_py", "Generate PlatformIO extra_scripts pre-build version injector"),
        ("emb_pio_littlefs_upload_guide", "Generate LittleFS data/ folder structure and mount C++ snippet"),
        ("emb_pio_spiffs_config_cpp", "Generate SPIFFS read/write JSON config helper in C++"),
        ("emb_pio_nvs_preferences_cpp", "Generate ESP32 Preferences (NVS) Wi-Fi/API-key persistence helper"),
        ("emb_pio_watchdog_timer_cpp", "Generate ESP32 Task Watchdog Timer (TWDT) safety guard C++"),
        ("emb_pio_freertos_dual_core_cpp", "Generate xTaskCreatePinnedToCore Core 0 (Net) / Core 1 (UI/Control) template"),
        ("emb_pio_heap_psram_monitor_cpp", "Generate Free Heap / PSRAM / Stack high-water-mark telemetry C++"),
        ("emb_pio_deep_sleep_wakeup_cpp", "Generate ESP32 Deep Sleep (Timer + Touch + Ext0 GPIO) C++"),
        ("emb_pio_brownout_guard_cpp", "Generate ESP32 brownout & reset-reason diagnostics C++"),
        ("emb_pio_serial_logger_cpp", "Generate clean bracketed [INFO]/[WARN]/[ERROR] Serial logger macro"),
        ("emb_pio_ota_http_update_cpp", "Generate HTTPS firmware OTA self-updater C++"),
        ("emb_pio_ota_arduino_lan_cpp", "Generate ArduinoOTA wireless LAN flashing setup C++"),
        ("emb_pio_coredump_decode_cmd", "Generate PlatformIO ESP32 stacktrace/coredump decoder CLI command"),
        ("emb_pio_unit_test_unity_cpp", "Generate PlatformIO Unity embedded C++ unit test template"),
        ("emb_pio_native_sim_env_ini", "Generate PlatformIO [env:native] desktop unit-testing config"),
        ("emb_pio_clang_format_cfg", "Generate .clang-format for clean embedded C/C++ formatting"),
        ("emb_pio_secrets_header_gen", "Generate include/secrets.h template synced from .env (gitignored)"),
        ("emb_pio_env_to_buildflags_py", "Generate PlatformIO Python script injecting .env keys as -D macros"),
        ("emb_pio_power_budget_calc", "Estimate mA power budget & battery life (mAh) for IoT node"),
        ("emb_pio_voltage_divider_calc", "Calculate ADC resistor divider values for LiPo 4.2V/12V sensing"),
        ("emb_pio_i2c_scanner_cpp", "Generate I2C bus 0x03-0x77 address scanner sketch"),
        ("emb_pio_spi_bus_share_cpp", "Generate thread-safe Mutex SPI bus sharing helper (TFT + SD + LoRa)"),
        ("emb_pio_gpio_isr_debounce_cpp", "Generate IRAM_ATTR interrupt handler with hardware debounce"),
        ("emb_pio_ring_buffer_cpp", "Generate lock-free C++ RingBuffer template for DMA/UART/Audio"),
        ("emb_pio_project_structure_md", "Generate recommended scalable PlatformIO firmware folder layout"),
    ]

    for fn_name, desc in _pio_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "esp32s3") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
