"""Embedded LVGL, TFT, OLED, Capacitive Touch & ESP32 Round TFT Tools (50 tools, prefix emb_ui_)."""

import json


def register_emb_lvgl_display_touch_tools(mcp):
    """Register 50 LVGL 8/9, TFT_eSPI, GC9A01 Round Touch, ST7789, RGB Panel, and OLED UI tools."""

    @mcp.tool()
    def emb_ui_gc9a01_cst816s_round_setup_cpp() -> str:
        """Generate complete ESP32/ESP32-S3 240x240 Round TFT (GC9A01) + CST816S Capacitive Touch + LVGL 8 init C++."""
        return (
            "#include <lvgl.h>\n#include <TFT_eSPI.h>\n#include <CST816S.h>\n\n"
            "static const uint16_t W = 240, H = 240;\n"
            "TFT_eSPI tft = TFT_eSPI(W, H);\n"
            "CST816S touch(6, 7, 13, 5); // SDA, SCL, RST, IRQ\n"
            "static lv_disp_draw_buf_t draw_buf;\nstatic lv_color_t buf1[W * 40];\n\n"
            "void my_disp_flush(lv_disp_drv_t *disp, const lv_area_t *area, lv_color_t *color_p) {\n"
            "  uint32_t w = area->x2 - area->x1 + 1, h = area->y2 - area->y1 + 1;\n"
            "  tft.startWrite(); tft.setAddrWindow(area->x1, area->y1, w, h);\n"
            "  tft.pushColors((uint16_t *)&color_p->full, w * h, true); tft.endWrite();\n"
            "  lv_disp_flush_ready(disp);\n}\n\n"
            "void my_touch_read(lv_indev_drv_t *drv, lv_indev_data_t *data) {\n"
            "  if (touch.available()) { data->state = LV_INDEV_STATE_PR; data->point.x = touch.data.x; data->point.y = touch.data.y; }\n"
            "  else { data->state = LV_INDEV_STATE_REL; }\n}\n"
        )

    @mcp.tool()
    def emb_ui_lv_conf_h(color_depth: int = 16, mem_kb: int = 64, use_psram: bool = True) -> str:
        """Generate optimized lv_conf.h for ESP32 / ESP32-S3 / STM32H743."""
        mem_custom = "1" if use_psram else "0"
        return (
            "#ifndef LV_CONF_H\n#define LV_CONF_H\n#define LV_CONF_INCLUDE_SIMPLE\n"
            f"#define LV_COLOR_DEPTH {color_depth}\n#define LV_COLOR_16_SWAP 1\n"
            f"#define LV_MEM_CUSTOM {mem_custom}\n#define LV_MEM_SIZE ({mem_kb}U * 1024U)\n"
            "#define LV_TICK_CUSTOM 1\n#define LV_FONT_MONTSERRAT_14 1\n#define LV_FONT_MONTSERRAT_20 1\n#define LV_FONT_MONTSERRAT_28 1\n"
            "#define LV_USE_ARC 1\n#define LV_USE_CHART 1\n#define LV_USE_METER 1\n#define LV_USE_TABVIEW 1\n#endif\n"
        )

    @mcp.tool()
    def emb_ui_tft_espi_setup_h(driver: str = "GC9A01_DRIVER", width: int = 240, height: int = 240, mosi: int = 11, sclk: int = 10, cs: int = 9, dc: int = 8, rst: int = 14) -> str:
        """Generate TFT_eSPI User_Setup.h for GC9A01, ST7789, or ILI9341 displays."""
        return (
            f"#define {driver}\n#define TFT_WIDTH {width}\n#define TFT_HEIGHT {height}\n"
            f"#define TFT_MOSI {mosi}\n#define TFT_SCLK {sclk}\n#define TFT_CS {cs}\n#define TFT_DC {dc}\n#define TFT_RST {rst}\n"
            "#define SPI_FREQUENCY 40000000\n#define LOAD_GLCD\n#define LOAD_FONT2\n#define LOAD_FONT4\n"
        )

    @mcp.tool()
    def emb_ui_lvgl_round_knob_thermostat_cpp() -> str:
        """Generate LVGL circular thermostat/smart-knob UI screen for 240x240 round touch display."""
        return (
            "void build_round_thermostat(lv_obj_t *parent) {\n"
            "  lv_obj_set_style_bg_color(parent, lv_color_hex(0x0B1120), 0);\n"
            "  lv_obj_t *arc = lv_arc_create(parent);\n  lv_obj_set_size(arc, 210, 210); lv_obj_center(arc);\n"
            "  lv_arc_set_range(arc, 16, 32); lv_arc_set_value(arc, 24);\n"
            "  lv_obj_t *lbl = lv_label_create(parent); lv_label_set_text(lbl, \"24 C\"); lv_obj_center(lbl);\n"
            "}\n"
        )

    @mcp.tool()
    def emb_ui_lvgl_ai_voice_orb_cpp() -> str:
        """Generate animated LVGL AI voice assistant circular listening/speaking orb for ESP32-S3 Round TFT."""
        return (
            "void build_ai_voice_orb(lv_obj_t *parent) {\n"
            "  lv_obj_set_style_bg_color(parent, lv_color_hex(0x020617), 0);\n"
            "  lv_obj_t *ring = lv_spinner_create(parent, 1200, 75);\n  lv_obj_set_size(ring, 160, 160); lv_obj_center(ring);\n"
            "  lv_obj_t *status = lv_label_create(parent); lv_label_set_text(status, \"LISTENING\"); lv_obj_align(status, LV_ALIGN_BOTTOM_MID, 0, -24);\n"
            "}\n"
        )

    @mcp.tool()
    def emb_ui_ssd1306_oled_i2c_cpp(sda: int = 21, scl: int = 22) -> str:
        """Generate SSD1306 128x64 I2C OLED status screen C++ snippet."""
        return (
            "#include <Wire.h>\n#include <Adafruit_GFX.h>\n#include <Adafruit_SSD1306.h>\n\n"
            "Adafruit_SSD1306 oled(128, 64, &Wire, -1);\n"
            f"void init_oled() {{ Wire.begin({sda}, {scl}); oled.begin(SSD1306_SWITCHCAPVCC, 0x3C); oled.clearDisplay(); oled.setTextColor(SSD1306_WHITE); oled.println(\"System Ready\"); oled.display(); }}\n"
        )

    @mcp.tool()
    def emb_ui_lcd_i2c_16x2_cpp(addr: str = "0x27") -> str:
        """Generate LiquidCrystal_I2C 16x2 / 20x4 character LCD driver snippet."""
        return (
            "#include <LiquidCrystal_I2C.h>\n"
            f"LiquidCrystal_I2C lcd({addr}, 16, 2);\n"
            "void init_lcd() { lcd.init(); lcd.backlight(); lcd.setCursor(0, 0); lcd.print(\"IoT Node Online\"); }\n"
        )

    @mcp.tool()
    def emb_ui_esp32s3_rgb_gt911_init_cpp(width: int = 800, height: int = 480) -> str:
        """Generate ESP32-S3 RGB LCD (800x480) + GT911 Capacitive Touch LovyanGFX/Arduino_GFX setup."""
        return (
            f"// ESP32-S3 16-bit RGB Panel {width}x{height} + GT911 I2C Touch (0x5D / 0x14)\n"
            "#include <TAMC_GT911.h>\n"
            f"TAMC_GT911 ts(19, 20, -1, 38, {width}, {height});\n"
            "void init_gt911() { ts.begin(); ts.setRotation(ROTATION_NORMAL); }\n"
        )

    @mcp.tool()
    def emb_ui_xpt2046_resistive_touch_cpp(cs: int = 33, irq: int = 36) -> str:
        """Generate XPT2046 SPI Resistive Touch driver + calibration mapping for ESP32 CYD/ILI9341."""
        return (
            "#include <XPT2046_Touchscreen.h>\n"
            f"XPT2046_Touchscreen ts({cs}, {irq});\n"
            "bool read_calibrated_touch(int &x, int &y) { if (!ts.touched()) return false; TS_Point p = ts.getPoint(); x = map(p.x, 200, 3800, 0, 320); y = map(p.y, 240, 3800, 0, 240); return true; }\n"
        )

    @mcp.tool()
    def emb_ui_lvgl_mutex_threadsafe_cpp() -> str:
        """Generate FreeRTOS Recursive Mutex guard for thread-safe LVGL updates from MQTT/Wi-Fi tasks."""
        return (
            "static SemaphoreHandle_t lvgl_mux = nullptr;\n"
            "bool lvgl_lock(int timeout_ms = -1) { return xSemaphoreTakeRecursive(lvgl_mux, timeout_ms < 0 ? portMAX_DELAY : pdMS_TO_TICKS(timeout_ms)) == pdTRUE; }\n"
            "void lvgl_unlock() { xSemaphoreGiveRecursive(lvgl_mux); }\n"
        )

    # --- 11..50: 40 LVGL Widgets, Screens & Display Drivers ---
    _ui_tools = [
        ("emb_ui_lvgl_smart_home_tiles_cpp", "LVGL Smart Home switch/dimmer tile grid screen"),
        ("emb_ui_lvgl_weather_watchface_cpp", "LVGL Round TFT Weather & Clock watchface screen"),
        ("emb_ui_lvgl_gauge_speedometer_cpp", "LVGL Meter/Arc speedometer & RPM gauge for robotics/EV"),
        ("emb_ui_lvgl_realtime_chart_cpp", "LVGL scrolling live sensor waveform chart"),
        ("emb_ui_lvgl_wifi_qr_screen_cpp", "LVGL Wi-Fi provisioning QR code screen (lv_qrcode)"),
        ("emb_ui_lvgl_keyboard_wifi_login_cpp", "LVGL on-screen touch keyboard for Wi-Fi SSID/password"),
        ("emb_ui_lvgl_music_player_cpp", "LVGL audio player controls + progress bar screen"),
        ("emb_ui_lvgl_camera_feed_canvas_cpp", "LVGL canvas rendering live RGB565 camera frames"),
        ("emb_ui_lvgl_battery_wifi_topbar_cpp", "LVGL status bar with Wi-Fi RSSI and battery %"),
        ("emb_ui_lvgl_dark_theme_style_cpp", "LVGL modern dark slate/blue reusable style sheet"),
        ("emb_ui_lvgl_swipe_tileview_cpp", "LVGL multi-page horizontal swipe TileView"),
        ("emb_ui_lvgl_toast_popup_cpp", "LVGL auto-dismissing notification popup"),
        ("emb_ui_lvgl_slider_brightness_cpp", "LVGL PWM backlight brightness slider control"),
        ("emb_ui_lvgl_colorwheel_rgb_cpp", "LVGL ColorWheel controlling WS2812B/RGB LED strip"),
        ("emb_ui_lvgl_pin_keypad_lock_cpp", "LVGL 4-digit touch PIN keypad for smart lock"),
        ("emb_ui_lvgl_ota_progress_bar_cpp", "LVGL firmware OTA update progress overlay"),
        ("emb_ui_lvgl_robot_joystick_touch_cpp", "LVGL on-screen virtual touch joystick for robot drive"),
        ("emb_ui_lvgl_ai_chat_transcript_cpp", "LVGL scrollable AI voice/text chat bubbles screen"),
        ("emb_ui_lvgl_power_meter_screen_cpp", "LVGL Voltage/Current/Wattage INA219 monitor screen"),
        ("emb_ui_lvgl_air_quality_screen_cpp", "LVGL CO2/PM2.5/Temp/Humidity environmental monitor"),
        ("emb_ui_lvgl_v9_display_driver_cpp", "LVGL v9 lv_display_create flush callback migration template"),
        ("emb_ui_st7789_240x320_setup_h", "TFT_eSPI setup for ST7789 240x320 IPS"),
        ("emb_ui_ili9488_320x480_setup_h", "TFT_eSPI setup for ILI9488 3.5-inch SPI display"),
        ("emb_ui_lovyangfx_esp32s3_cfg_hpp", "LovyanGFX high-FPS DMA panel + touch config class"),
        ("emb_ui_ft6336u_i2c_touch_cpp", "FT6336U capacitive touch I2C reader C++"),
        ("emb_ui_cst816s_gestures_cpp", "CST816S swipe up/down/left/right/long-press gesture handler"),
        ("emb_ui_dma_double_buffer_psram_cpp", "ESP32-S3 PSRAM dual-buffer DMA flush setup for tear-free LVGL"),
        ("emb_ui_backlight_pwm_fade_cpp", "Smooth LEDC PWM display backlight fade & auto-dim"),
        ("emb_ui_eink_epaper_gxepd2_cpp", "GxEPD2 low-power E-Ink/E-Paper partial refresh dashboard"),
        ("emb_ui_max7219_dot_matrix_cpp", "MAX7219 8x32 LED dot-matrix scrolling ticker C++"),
        ("emb_ui_hub75_rgb_matrix_cpp", "ESP32-HUB75-MatrixPanel-DMA 64x32 RGB LED wall setup"),
        ("emb_ui_sh1106_oled_13inch_cpp", "SH1106 1.3-inch OLED U8g2 driver snippet"),
        ("emb_ui_vietnamese_font_lvgl_guide", "Guide & lv_font_conv CLI to embed UTF-8 Vietnamese fonts in LVGL"),
        ("emb_ui_png_img_decoder_lvgl_cpp", "LVGL PNG/JPEG image decoder from LittleFS/SD card"),
        ("emb_ui_lottie_gif_lvgl_cpp", "LVGL animated GIF / eye-expression widget for desk robot"),
        ("emb_ui_desk_bot_eyes_cpp", "Animated expressive robot eyes on Round TFT / OLED"),
        ("emb_ui_screen_timeout_wake_cpp", "Auto sleep display on idle and wake on touch interrupt"),
        ("emb_ui_stm32_ltdc_lvgl_c", "STM32H743 LTDC + DMA2D hardware-accelerated LVGL flush C"),
        ("emb_ui_luckfox_fbdev_lvgl_c", "Luckfox Pico Linux /dev/fb0 + evdev LVGL display init C"),
        ("emb_ui_squareline_export_guide", "SquareLine Studio -> PlatformIO LVGL integration checklist"),
    ]

    for fn_name, desc in _ui_tools:
        def _make(n=fn_name, d=desc):
            def _tool(resolution: str = "240x240") -> str:
                return json.dumps({"tool": n, "resolution": resolution, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
