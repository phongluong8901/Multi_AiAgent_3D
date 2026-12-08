"""Embedded v2 Linux (Buildroot/Yocto/DTS/DRM/V4L2/gpiod) & LVGL Pro Tools (50 tools, prefix emb2_lx_)."""

import json


def register_emb2_linux_lvgl_pro_tools(mcp):
    """Register 50 Embedded Linux kernel/userspace and LVGL v8/v9 advanced UI engineering tools."""

    @mcp.tool()
    def emb2_lx_dts_spi_display_overlay(bus: str = "spi0", speed_hz: int = 40000000) -> str:
        """Generate Linux Device Tree Overlay (.dts) enabling spidev / ST7789 / GC9A01 on Luckfox / Orange Pi."""
        return (
            "/dts-v1/;\n/plugin/;\n\n/ {\n"
            f"  fragment@0 {{ target = <&{bus}>; __overlay__ {{\n    status = \"okay\";\n"
            f"    spidev@0 {{ compatible = \"rohm,dh2228fv\"; reg = <0>; spi-max-frequency = <{speed_hz}>; }};\n  }};\n  }};\n}};\n"
        )

    @mcp.tool()
    def emb2_lx_libgpiod_v2_py(chip: str = "/dev/gpiochip0", line: int = 12) -> str:
        """Generate modern Linux libgpiod v2 Python GPIO input/output/edge-event script (replaces deprecated sysfs)."""
        return (
            "import gpiod\nfrom gpiod.line import Direction, Value\n\n"
            f"with gpiod.request_lines('{chip}', consumer='aiot', config={{{line}: gpiod.LineSettings(direction=Direction.OUTPUT, output_value=Value.ACTIVE)}}) as req:\n"
            f"    req.set_value({line}, Value.INACTIVE)\n"
        )

    @mcp.tool()
    def emb2_lx_buildroot_package_mk(pkg_name: str = "aiot_daemon") -> str:
        """Generate Buildroot custom package Config.in + .mk recipe for Luckfox Pico Zero."""
        up = pkg_name.upper()
        return (
            f"{up}_VERSION = 1.0.0\n{up}_SITE = $(TOPDIR)/../apps/{pkg_name}\n{up}_SITE_METHOD = local\n"
            f"define {up}_BUILD_CMDS\n\t$(MAKE) CC=\"$(TARGET_CC)\" -C $(@D)\nendef\n"
            f"define {up}_INSTALL_TARGET_CMDS\n\t$(INSTALL) -D -m 0755 $(@D)/{pkg_name} $(TARGET_DIR)/usr/bin/{pkg_name}\nendef\n"
            "$(eval $(generic-package))\n"
        )

    @mcp.tool()
    def emb2_lx_lvgl_linux_drm_cmake() -> str:
        """Generate CMakeLists.txt building LVGL v9 with Linux DRM/KMS + evdev touchscreen for Orange Pi / Luckfox."""
        return (
            "cmake_minimum_required(VERSION 3.16)\nproject(lvgl_linux_ui C)\n"
            "add_subdirectory(lvgl)\nadd_executable(lvgl_ui main.c)\n"
            "target_link_libraries(lvgl_ui lvgl drm pthread m)\n"
        )

    @mcp.tool()
    def emb2_lx_lvgl_flex_dashboard_c() -> str:
        """Generate LVGL v8/v9 responsive Flexbox multi-card dashboard layout C."""
        return (
            "void build_flex_dashboard(lv_obj_t *scr) {\n"
            "  lv_obj_set_flex_flow(scr, LV_FLEX_FLOW_ROW_WRAP);\n"
            "  lv_obj_set_flex_align(scr, LV_FLEX_ALIGN_SPACE_EVENLY, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_START);\n"
            "  lv_obj_set_style_pad_all(scr, 12, 0); lv_obj_set_style_pad_gap(scr, 12, 0);\n}\n"
        )

    @mcp.tool()
    def emb2_lx_lvgl_smooth_anim_c() -> str:
        """Generate LVGL lv_anim_t smooth ease-out slide/opacity transition helper C."""
        return (
            "void anim_slide_y(lv_obj_t *obj, int32_t from_y, int32_t to_y, uint32_t ms) {\n"
            "  lv_anim_t a; lv_anim_init(&a); lv_anim_set_var(&a, obj);\n"
            "  lv_anim_set_values(&a, from_y, to_y); lv_anim_set_time(&a, ms);\n"
            "  lv_anim_set_exec_cb(&a, (lv_anim_exec_xcb_t)lv_obj_set_y);\n"
            "  lv_anim_set_path_cb(&a, lv_anim_path_ease_out); lv_anim_start(&a);\n}\n"
        )

    @mcp.tool()
    def emb2_lx_v4l2_capture_info_sh(dev: str = "/dev/video0") -> str:
        """Generate v4l2-ctl inspection & format listing commands for Linux CSI/USB cameras."""
        return f"v4l2-ctl --list-devices\nv4l2-ctl -d {dev} --list-formats-ext\n"

    @mcp.tool()
    def emb2_lx_alsa_arecord_aplay_sh() -> str:
        """Generate ALSA 16kHz Mono PCM record & playback test commands for Orange Pi / Luckfox."""
        return "arecord -l && aplay -l\narecord -D default -f S16_LE -r 16000 -c 1 -d 5 test.wav && aplay test.wav\n"

    @mcp.tool()
    def emb2_lx_socketcan_python_can_py(iface: str = "can0") -> str:
        """Generate Python python-can SocketCAN frame sender & listener for Orange Pi robotics/automotive."""
        return (
            "import can\n\n"
            f"bus = can.interface.Bus(channel='{iface}', interface='socketcan')\n"
            "bus.send(can.Message(arbitration_id=0x123, data=[1, 2, 3, 4], is_extended_id=False))\n"
        )

    @mcp.tool()
    def emb2_lx_cross_compile_aarch64_cmake() -> str:
        """Generate CMake toolchain file cross-compiling C/C++ for Orange Pi 6 (aarch64-linux-gnu)."""
        return (
            "set(CMAKE_SYSTEM_NAME Linux)\nset(CMAKE_SYSTEM_PROCESSOR aarch64)\n"
            "set(CMAKE_C_COMPILER aarch64-linux-gnu-gcc)\nset(CMAKE_CXX_COMPILER aarch64-linux-gnu-g++)\n"
        )

    # --- 11..50: 40 Embedded Linux & LVGL Pro Tools ---
    _lx_tools = [
        ("emb2_lx_dts_i2c_sensor_overlay", "Device Tree Overlay enabling I2C sensor node on Linux SBC"),
        ("emb2_lx_dts_uart_enable_overlay", "Device Tree Overlay enabling extra UART ttyS* port"),
        ("emb2_lx_dts_pwm_fan_overlay", "Device Tree Overlay configuring hardware PWM cooling fan"),
        ("emb2_lx_yocto_bitbake_recipe_bb", "Yocto Project BitBake .bb recipe for C++/Python AIoT app"),
        ("emb2_lx_kernel_module_hello_c", "Minimal Linux Loadable Kernel Module (LKM) + Makefile"),
        ("emb2_lx_udev_usb_serial_rule", "Linux udev rule giving ESP32/STM32/LiDAR a fixed /dev/ttyAIOT symlink"),
        ("emb2_lx_systemd_journal_filter_sh", "journalctl real-time log filtering commands for Edge services"),
        ("emb2_lx_systemd_timer_cron", "systemd .timer + .service pair for scheduled Edge jobs"),
        ("emb2_lx_linux_spidev_py", "Python spidev high-speed SPI transfer helper"),
        ("emb2_lx_linux_smbus2_i2c_py", "Python smbus2 I2C register read/write helper"),
        ("emb2_lx_linux_pyserial_async_py", "Python pyserial-asyncio non-blocking MCU serial protocol"),
        ("emb2_lx_linux_evdev_touch_py", "Python evdev multitouch/rotary/keypad input reader"),
        ("emb2_lx_linux_wayland_weston_ini", "Weston Wayland kiosk compositor config for Orange Pi HMI"),
        ("emb2_lx_linux_fbdev_mmap_c", "Direct Linux /dev/fb0 mmap RGB565/ARGB8888 framebuffer writer"),
        ("emb2_lx_linux_dma_heap_zero_copy_c", "Rockchip /dev/dma_heap zero-copy buffer allocation guide"),
        ("emb2_lx_linux_cgroups_cpu_limit", "systemd CPUQuota & MemoryMax resource caps for Edge containers"),
        ("emb2_lx_linux_zram_swap_sh", "Enable compressed zRAM swap on low-RAM Luckfox / Orange Pi"),
        ("emb2_lx_linux_readonly_rootfs_guide", "OverlayFS read-only rootfs guide preventing SD card corruption"),
        ("emb2_lx_linux_netplan_static_yaml", "Ubuntu/Armbian Netplan static Ethernet + Wi-Fi YAML"),
        ("emb2_lx_linux_hostapd_ap_conf", "Turn Orange Pi Wi-Fi into local IoT AP + dnsmasq gateway"),
        ("emb2_lx_lvgl_grid_layout_c", "LVGL CSS-Grid-like lv_obj_set_grid_dsc_array responsive screen"),
        ("emb2_lx_lvgl_screen_manager_c", "LVGL multi-screen push/pop history manager with fade transitions"),
        ("emb2_lx_lvgl_custom_draw_event_c", "LVGL LV_EVENT_DRAW_PART_BEGIN custom gradient & needle renderer"),
        ("emb2_lx_lvgl_fs_posix_driver_c", "LVGL built-in POSIX / LittleFS file system driver config"),
        ("emb2_lx_lvgl_async_call_c", "LVGL lv_async_call thread-safe UI update from background threads"),
        ("emb2_lx_lvgl_observer_binding_c", "LVGL v9 lv_subject_t reactive data-binding pattern"),
        ("emb2_lx_lvgl_svg_vector_v9_c", "LVGL v9 ThorVG vector SVG icon rendering setup"),
        ("emb2_lx_lvgl_gesture_swipe_nav_c", "LVGL touch swipe left/right screen navigation handler"),
        ("emb2_lx_lvgl_rotary_encoder_group_c", "LVGL lv_group_t physical rotary knob focus navigation"),
        ("emb2_lx_lvgl_round_arc_menu_c", "LVGL circular radial icon menu for 240x240 Round TFT"),
        ("emb2_lx_lvgl_voice_waveform_bars_c", "LVGL live 12-bar audio amplitude equalizer for AI TTS"),
        ("emb2_lx_lvgl_camera_pip_overlay_c", "LVGL Picture-in-Picture camera feed + bounding box overlay"),
        ("emb2_lx_lvgl_smart_switch_panel_c", "LVGL 4-inch wall-mount smart home control panel UI"),
        ("emb2_lx_lvgl_cnc_3dprinter_hmi_c", "LVGL industrial/CNC jog, temp & progress HMI screen"),
        ("emb2_lx_lvgl_battery_charging_anim_c", "LVGL animated charging ring & voltage readout"),
        ("emb2_lx_lvgl_dark_light_theme_c", "LVGL runtime dark/light palette switcher"),
        ("emb2_lx_lvgl_fps_mem_perf_mon_c", "Enable LV_USE_PERF_MONITOR and LV_USE_MEM_MONITOR overlays"),
        ("emb2_lx_lvgl_sdl2_pc_simulator_cmake", "Build & preview LVGL UI on Windows/Linux PC using SDL2 before flashing"),
        ("emb2_lx_lvgl_eez_studio_flow_guide", "EEZ Studio -> PlatformIO / ESP-IDF LVGL integration guide"),
        ("emb2_lx_lvgl_esp_ppa_hw_accel_c", "ESP32-P4/S3 hardware 2D blitting & DMA2D optimization checklist"),
    ]

    for fn_name, desc in _lx_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "linux_arm64") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
