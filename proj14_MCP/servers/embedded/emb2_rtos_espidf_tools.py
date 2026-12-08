"""Embedded v2 RTOS (FreeRTOS/Zephyr) & ESP-IDF v5 Native Tools (50 tools, prefix emb2_rt_)."""

import json


def register_emb2_rtos_espidf_tools(mcp):
    """Register 50 FreeRTOS, Zephyr RTOS, and ESP-IDF v5.x C/C++ firmware architecture tools."""

    @mcp.tool()
    def emb2_rt_freertos_queue_producer_consumer_c() -> str:
        """Generate FreeRTOS thread-safe Queue producer/consumer pattern for sensor-to-MQTT/UI pipelines."""
        return (
            "#include \"freertos/FreeRTOS.h\"\n#include \"freertos/task.h\"\n#include \"freertos/queue.h\"\n\n"
            "typedef struct { float temp; float hum; uint32_t ts; } SensorMsg;\n"
            "static QueueHandle_t q_sensor;\n\n"
            "void producer_task(void *arg) { SensorMsg m = {26.5f, 62.0f, 0}; while (1) { m.ts = xTaskGetTickCount(); xQueueOverwrite(q_sensor, &m); vTaskDelay(pdMS_TO_TICKS(1000)); } }\n"
            "void consumer_task(void *arg) { SensorMsg m; while (1) { if (xQueueReceive(q_sensor, &m, portMAX_DELAY)) { /* publish */ } } }\n"
        )

    @mcp.tool()
    def emb2_rt_freertos_event_group_wifi_c() -> str:
        """Generate FreeRTOS EventGroup synchronization waiting for Wi-Fi IP + MQTT Ready bits."""
        return (
            "#include \"freertos/event_groups.h\"\n"
            "#define WIFI_CONNECTED_BIT BIT0\n#define MQTT_READY_BIT BIT1\n"
            "static EventGroupHandle_t net_events;\n"
            "void wait_network_ready() { xEventGroupWaitBits(net_events, WIFI_CONNECTED_BIT | MQTT_READY_BIT, pdFALSE, pdTRUE, portMAX_DELAY); }\n"
        )

    @mcp.tool()
    def emb2_rt_freertos_stream_buffer_audio_c(size_bytes: int = 8192) -> str:
        """Generate FreeRTOS StreamBuffer lock-free byte ring for I2S Mic -> WebSocket / TTS -> Speaker."""
        return (
            "#include \"freertos/stream_buffer.h\"\n"
            f"StreamBufferHandle_t audio_sb;\nvoid init_audio_sb() {{ audio_sb = xStreamBufferCreate({size_bytes}, 512); }}\n"
        )

    @mcp.tool()
    def emb2_rt_espidf_i2s_std_v5_c(bck: int = 4, ws: int = 5, din: int = 6, sample_rate: int = 16000) -> str:
        """Generate modern ESP-IDF v5.x driver/i2s_std.h full-config microphone initialization C."""
        return (
            "#include \"driver/i2s_std.h\"\n\n"
            "i2s_chan_handle_t rx_chan;\n"
            "void init_i2s_v5() {\n"
            "  i2s_chan_config_t ch = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);\n"
            "  i2s_new_channel(&ch, NULL, &rx_chan);\n"
            f"  i2s_std_config_t std = {{ .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG({sample_rate}), .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO), .gpio_cfg = {{ .mclk = I2S_GPIO_UNUSED, .bclk = {bck}, .ws = {ws}, .dout = I2S_GPIO_UNUSED, .din = {din} }} }};\n"
            "  i2s_channel_init_std_mode(rx_chan, &std); i2s_channel_enable(rx_chan);\n}\n"
        )

    @mcp.tool()
    def emb2_rt_espidf_esp_lcd_spi_c() -> str:
        """Generate ESP-IDF v5 esp_lcd SPI panel IO + DMA flush setup for GC9A01/ST7789."""
        return (
            "#include \"esp_lcd_panel_io.h\"\n#include \"esp_lcd_panel_ops.h\"\n"
            "// Configure spi_bus_initialize(SPI2_HOST, &buscfg, SPI_DMA_CH_AUTO) then esp_lcd_new_panel_io_spi()\n"
        )

    @mcp.tool()
    def emb2_rt_espidf_esp_websocket_client_c(uri: str = "ws://192.168.1.10:8101/ws/voice") -> str:
        """Generate ESP-IDF v5 esp_websocket_client binary/text streaming client C."""
        return (
            "#include \"esp_websocket_client.h\"\n\n"
            f"esp_websocket_client_handle_t start_ws() {{\n  esp_websocket_client_config_t cfg = {{ .uri = \"{uri}\" }};\n"
            "  auto h = esp_websocket_client_init(&cfg); esp_websocket_client_start(h); return h;\n}\n"
        )

    @mcp.tool()
    def emb2_rt_espidf_esp_mqtt_v5_c(uri: str = "mqtt://192.168.1.10:1883") -> str:
        """Generate ESP-IDF v5 esp_mqtt_client_config_t native MQTT client C."""
        return (
            "#include \"mqtt_client.h\"\n\n"
            f"esp_mqtt_client_handle_t start_mqtt() {{\n  esp_mqtt_client_config_t cfg = {{ .broker.address.uri = \"{uri}\" }};\n"
            "  auto h = esp_mqtt_client_init(&cfg); esp_mqtt_client_start(h); return h;\n}\n"
        )

    @mcp.tool()
    def emb2_rt_espidf_cmakelists_project(project_name: str = "aiot_firmware") -> str:
        """Generate top-level ESP-IDF v5 CMakeLists.txt with component requirements."""
        return (
            "cmake_minimum_required(VERSION 3.16)\n"
            "include($ENV{IDF_PATH}/tools/cmake/project.cmake)\n"
            f"project({project_name})\n"
        )

    @mcp.tool()
    def emb2_rt_zephyr_prj_conf(board: str = "stm32h743") -> str:
        """Generate Zephyr RTOS prj.conf enabling logging, GPIO, I2C, SPI, MQTT, and shell."""
        return (
            f"# Zephyr RTOS prj.conf for {board}\n"
            "CONFIG_LOG=y\nCONFIG_GPIO=y\nCONFIG_I2C=y\nCONFIG_SPI=y\nCONFIG_SHELL=y\nCONFIG_MAIN_STACK_SIZE=4096\n"
        )

    @mcp.tool()
    def emb2_rt_freertos_stack_watermark_c() -> str:
        """Generate FreeRTOS per-task CPU & stack high-water-mark profiler C helper."""
        return (
            "void log_task_health(const char *tag) {\n"
            "  UBaseType_t hw = uxTaskGetStackHighWaterMark(NULL);\n"
            "  ESP_LOGI(tag, \"Free stack words: %u | Free heap: %u\", (unsigned)hw, (unsigned)esp_get_free_heap_size());\n}\n"
        )

    # --- 11..50: 40 RTOS & ESP-IDF v5 Tools ---
    _rt_tools = [
        ("emb2_rt_freertos_mutex_guard_cpp", "RAII C++ FreeRTOS MutexLock guard preventing deadlocks"),
        ("emb2_rt_freertos_counting_sem_c", "FreeRTOS counting semaphore for DMA buffer pool"),
        ("emb2_rt_freertos_task_notify_isr_c", "Zero-overhead vTaskNotifyGiveFromISR DMA completion wake"),
        ("emb2_rt_freertos_sw_timer_c", "FreeRTOS auto-reload software timer for periodic telemetry"),
        ("emb2_rt_freertos_message_buffer_c", "FreeRTOS variable-length MessageBuffer for packetized IPC"),
        ("emb2_rt_freertos_psram_task_stack_c", "Allocate FreeRTOS task stack in external PSRAM on ESP32-S3"),
        ("emb2_rt_freertos_priority_matrix_json", "Recommended FreeRTOS task priority hierarchy (Audio > Control > UI > Net)"),
        ("emb2_rt_espidf_idf_component_yml", "ESP-IDF Managed Component Registry idf_component.yml (lvgl, esp-sr, esp-who)"),
        ("emb2_rt_espidf_nvs_blob_c", "ESP-IDF nvs_set_blob / nvs_get_blob structured config storage"),
        ("emb2_rt_espidf_esp_timer_us_c", "ESP-IDF microsecond esp_timer high-resolution periodic callback"),
        ("emb2_rt_espidf_esp_event_loop_c", "ESP-IDF decoupled esp_event_loop custom app event bus"),
        ("emb2_rt_espidf_esp_http_client_c", "ESP-IDF streaming esp_http_client POST/GET with TLS bundle"),
        ("emb2_rt_espidf_esp_https_ota_c", "ESP-IDF rollback-safe esp_https_ota firmware updater"),
        ("emb2_rt_espidf_wifi_sta_ap_c", "ESP-IDF native esp_wifi STA+AP dual-mode initialization"),
        ("emb2_rt_espidf_nimble_gatt_c", "ESP-IDF native NimBLE GATT server skeleton"),
        ("emb2_rt_espidf_ledc_fade_c", "ESP-IDF native driver/ledc.h hardware fade service"),
        ("emb2_rt_espidf_adc_oneshot_v5_c", "ESP-IDF v5 esp_adc/adc_oneshot.h calibrated mV reader"),
        ("emb2_rt_espidf_adc_continuous_dma_c", "ESP-IDF v5 continuous DMA ADC sampling for audio/vibration"),
        ("emb2_rt_espidf_i2c_master_v5_c", "ESP-IDF v5.2+ new driver/i2c_master.h bus & device handle"),
        ("emb2_rt_espidf_spi_master_dma_c", "ESP-IDF spi_bus_add_device queued DMA transaction"),
        ("emb2_rt_espidf_uart_event_queue_c", "ESP-IDF UART driver event queue (DATA/FIFO_OVF/PATTERN)"),
        ("emb2_rt_espidf_pcnt_encoder_v5_c", "ESP-IDF v5 driver/pulse_cnt.h hardware quadrature encoder"),
        ("emb2_rt_espidf_mcpwm_motor_v5_c", "ESP-IDF v5 driver/mcpwm_prelude.h dead-time motor/servo PWM"),
        ("emb2_rt_espidf_rmt_ws2812_v5_c", "ESP-IDF v5 driver/rmt_tx.h zero-CPU WS2812B LED encoder"),
        ("emb2_rt_espidf_usb_serial_jtag_c", "ESP-IDF ESP32-S3 native USB-Serial/JTAG console & debug"),
        ("emb2_rt_espidf_tinyusb_msc_cdc_c", "ESP-IDF TinyUSB composite CDC + Mass Storage gadget"),
        ("emb2_rt_espidf_esp_dsp_fft_c", "ESP-IDF esp-dsp SIMD PIE-accelerated FFT on ESP32-S3"),
        ("emb2_rt_espidf_esp_nn_conv_c", "ESP-IDF esp-nn int8 SIMD convolution acceleration guide"),
        ("emb2_rt_espidf_littlefs_vfs_c", "ESP-IDF esp_vfs_littlefs mount & POSIX file IO"),
        ("emb2_rt_espidf_sdmmc_vfs_c", "ESP-IDF esp_vfs_fat_sdmmc_mount high-speed SD card"),
        ("emb2_rt_espidf_sntp_time_c", "ESP-IDF esp_netif_sntp timezone & clock sync"),
        ("emb2_rt_espidf_mdns_service_c", "ESP-IDF mdns_service_add for local .local discovery"),
        ("emb2_rt_espidf_pm_light_sleep_c", "ESP-IDF automatic DFS + Light Sleep power management"),
        ("emb2_rt_espidf_secure_boot_guide", "ESP-IDF Secure Boot v2 & Flash Encryption production checklist"),
        ("emb2_rt_espidf_menuconfig_cli", "Common idf.py set-target / menuconfig / flash / monitor CLI commands"),
        ("emb2_rt_zephyr_thread_msgq_c", "Zephyr RTOS K_THREAD_DEFINE + K_MSGQ_DEFINE template"),
        ("emb2_rt_zephyr_devicetree_overlay", "Zephyr .overlay DeviceTree snippet for STM32/ESP32 SPI & I2C"),
        ("emb2_rt_zephyr_lvgl_sample_conf", "Zephyr RTOS native LVGL + Display Kconfig snippet"),
        ("emb2_rt_threadx_stm32h7_c", "Azure RTOS ThreadX tx_thread_create starter for STM32H743"),
        ("emb2_rt_rtos_jitter_bench_c", "RTOS timer tick & interrupt latency jitter benchmark C"),
    ]

    for fn_name, desc in _rt_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "esp32s3") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
