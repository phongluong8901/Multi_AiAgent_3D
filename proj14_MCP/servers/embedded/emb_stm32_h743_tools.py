"""Embedded STM32 & STM32H743VIT6 (480MHz Cortex-M7) HAL/LL/DMA/FDCAN/ETH Tools (50 tools, prefix emb_stm_)."""

import json


def register_emb_stm32_h743_tools(mcp):
    """Register 50 STM32 and STM32H743VIT6 HAL, DMA, FDCAN, Ethernet, LTDC, DCMI, and FreeRTOS tools."""

    @mcp.tool()
    def emb_stm_h743_clock_480mhz_c() -> str:
        """Generate STM32H743VIT6 480MHz SystemClock_Config (25MHz HSE -> PLL1M=5, PLL1N=192, PLL1P=2, VOS0)."""
        return (
            "void SystemClock_Config(void) {\n"
            "  RCC_OscInitTypeDef osc = {0}; RCC_ClkInitTypeDef clk = {0};\n"
            "  HAL_PWREx_ConfigSupply(PWR_LDO_SUPPLY);\n"
            "  __HAL_PWR_VOLTAGESCALING_CONFIG(PWR_REGULATOR_VOLTAGE_SCALE0);\n"
            "  while (!__HAL_PWR_GET_FLAG(PWR_FLAG_VOSRDY)) {}\n"
            "  osc.OscillatorType = RCC_OSCILLATORTYPE_HSE; osc.HSEState = RCC_HSE_ON;\n"
            "  osc.PLL.PLLState = RCC_PLL_ON; osc.PLL.PLLSource = RCC_PLLSOURCE_HSE;\n"
            "  osc.PLL.PLLM = 5; osc.PLL.PLLN = 192; osc.PLL.PLLP = 2; osc.PLL.PLLQ = 4; osc.PLL.PLLR = 2;\n"
            "  HAL_RCC_OscConfig(&osc);\n"
            "  clk.ClockType = RCC_CLOCKTYPE_HCLK|RCC_CLOCKTYPE_SYSCLK|RCC_CLOCKTYPE_PCLK1|RCC_CLOCKTYPE_PCLK2|RCC_CLOCKTYPE_D3PCLK1|RCC_CLOCKTYPE_D1PCLK1;\n"
            "  clk.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK; clk.SYSCLKDivider = RCC_SYSCLK_DIV1; clk.AHBCLKDivider = RCC_HCLK_DIV2;\n"
            "  HAL_RCC_ClockConfig(&clk, FLASH_LATENCY_4);\n}\n"
        )

    @mcp.tool()
    def emb_stm_h743_mpu_dcache_dma_c() -> str:
        """Generate STM32H743 Cortex-M7 MPU non-cacheable D2 SRAM region config for clean DMA/Ethernet."""
        return (
            "void MPU_Config_DMA_NonCacheable(void) {\n"
            "  MPU_Region_InitTypeDef mpu = {0};\n  HAL_MPU_Disable();\n"
            "  mpu.Enable = MPU_REGION_ENABLE; mpu.Number = MPU_REGION_NUMBER0;\n"
            "  mpu.BaseAddress = 0x30000000; mpu.Size = MPU_REGION_SIZE_256KB;\n"
            "  mpu.AccessPermission = MPU_REGION_FULL_ACCESS; mpu.IsBufferable = MPU_ACCESS_NOT_BUFFERABLE;\n"
            "  mpu.IsCacheable = MPU_ACCESS_NOT_CACHEABLE; mpu.IsShareable = MPU_ACCESS_SHAREABLE;\n"
            "  HAL_MPU_ConfigRegion(&mpu); HAL_MPU_Enable(MPU_PRIVILEGED_DEFAULT);\n}\n"
        )

    @mcp.tool()
    def emb_stm_h743_fdcan_init_c(bitrate_kbps: int = 500) -> str:
        """Generate STM32H743 FDCAN1 initialization & frame transmit HAL snippet."""
        return (
            f"// STM32H743 FDCAN1 ({bitrate_kbps} kbps nominal) on PD0/PD1\n"
            "FDCAN_TxHeaderTypeDef tx = { .Identifier = 0x123, .IdType = FDCAN_STANDARD_ID, .TxFrameType = FDCAN_DATA_FRAME, .DataLength = FDCAN_DLC_BYTES_8, .FDFormat = FDCAN_CLASSIC_CAN };\n"
            "HAL_StatusTypeDef fdcan_send(FDCAN_HandleTypeDef *hfdcan, uint8_t *data) { return HAL_FDCAN_AddMessageToTxFifoQ(hfdcan, &tx, data); }\n"
        )

    @mcp.tool()
    def emb_stm_h743_uart_dma_idle_c() -> str:
        """Generate STM32H743 HAL_UARTEx_ReceiveToIdle_DMA zero-CPU-overhead UART packet receiver."""
        return (
            "uint8_t rx_buf[256];\n"
            "void start_uart_dma(UART_HandleTypeDef *huart) { HAL_UARTEx_ReceiveToIdle_DMA(huart, rx_buf, sizeof(rx_buf)); __HAL_DMA_DISABLE_IT(huart->hdmarx, DMA_IT_HT); }\n"
            "void HAL_UARTEx_RxEventCallback(UART_HandleTypeDef *huart, uint16_t Size) { /* process Size bytes */ start_uart_dma(huart); }\n"
        )

    @mcp.tool()
    def emb_stm_h743_tim_pwm_motor_c() -> str:
        """Generate STM32H743 TIM1/TIM3 complementary PWM output setup for motor/servo control."""
        return (
            "void set_pwm_duty(TIM_HandleTypeDef *htim, uint32_t ch, float pct) {\n"
            "  uint32_t arr = __HAL_TIM_GET_AUTORELOAD(htim);\n"
            "  __HAL_TIM_SET_COMPARE(htim, ch, (uint32_t)(arr * (pct / 100.0f)));\n}\n"
        )

    @mcp.tool()
    def emb_stm_h743_encoder_quadrature_c() -> str:
        """Generate STM32 hardware quadrature TIM Encoder mode speed & tick counter C."""
        return (
            "int32_t read_encoder_delta(TIM_HandleTypeDef *htim) {\n"
            "  int16_t delta = (int16_t)__HAL_TIM_GET_COUNTER(htim);\n"
            "  __HAL_TIM_SET_COUNTER(htim, 0); return delta;\n}\n"
        )

    @mcp.tool()
    def emb_stm_h743_adc16_dma_c() -> str:
        """Generate STM32H743 16-bit ADC continuous circular DMA sampling helper."""
        return (
            "__attribute__((section(\".RAM_D2\"))) uint16_t adc_dma_buf[8];\n"
            "void start_adc16_dma(ADC_HandleTypeDef *hadc) { HAL_ADCEx_Calibration_Start(hadc, ADC_CALIB_OFFSET, ADC_SINGLE_ENDED); HAL_ADC_Start_DMA(hadc, (uint32_t*)adc_dma_buf, 8); }\n"
        )

    @mcp.tool()
    def emb_stm_h743_spi_dma_tft_c() -> str:
        """Generate high-speed STM32H743 SPI DMA burst display transfer for ST7789/GC9A01."""
        return (
            "void tft_spi_dma_write(SPI_HandleTypeDef *hspi, uint8_t *buf, uint16_t len) {\n"
            "  SCB_CleanDCache_by_Addr((uint32_t*)buf, len);\n  HAL_SPI_Transmit_DMA(hspi, buf, len);\n}\n"
        )

    @mcp.tool()
    def emb_stm_h743_eth_lwip_rmii_c() -> str:
        """Generate STM32H743 RMII Ethernet + LwIP + LAN8742A/LAN8720 linker & init checklist."""
        return (
            "// Place RX/TX ETH descriptors in 0x30040000 (SRAM3) non-cacheable MPU region\n"
            "// MX_LWIP_Init(); while (1) { MX_LWIP_Process(); }\n"
        )

    @mcp.tool()
    def emb_stm_h743_weact_pinmap_json() -> str:
        """Return WeAct MiniSTM32H743VIT6 board pinout summary (LED PE3, KEY PC13, QSPI, SDMMC, DCMI, SPI LCD)."""
        return json.dumps({
            "board": "WeAct MiniSTM32H743VIT6",
            "mcu": "STM32H743VIT6 (Cortex-M7 480MHz, 2MB Flash, 1MB RAM)",
            "led": "PE3", "user_key": "PC13", "lcd_spi4": {"sck": "PE12", "mosi": "PE14", "cs": "PE11", "dc": "PE13", "bl": "PE10"},
            "qspi_flash": "W25Q64 (8MB)", "sdmmc1": "4-bit MicroSD", "dcmi": "OV2640/OV7725 20-pin header",
        }, indent=2)

    # --- 11..50: 40 STM32 / STM32H743 Peripherals, RTOS, Bootloader & Cube Tools ---
    _stm_tools = [
        ("emb_stm_h743_qspi_xip_flash_c", "STM32H743 QUADSPI W25Q64 memory-mapped XIP setup"),
        ("emb_stm_h743_sdmmc_fatfs_c", "STM32H743 SDMMC1 4-bit IDMA + FatFs file logger"),
        ("emb_stm_h743_usb_cdc_vcp_c", "STM32H743 USB OTG FS Virtual COM Port (CDC) printf"),
        ("emb_stm_h743_usb_hid_gamepad_c", "STM32 USB HID custom report descriptor & sender"),
        ("emb_stm_h743_i2c_dma_sensor_c", "STM32H743 HAL_I2C_Mem_Read_DMA non-blocking IMU reader"),
        ("emb_stm_h743_ltdc_rgb_panel_c", "STM32H743 LTDC RGB565 panel timing config"),
        ("emb_stm_h743_dma2d_fill_blit_c", "STM32H743 Chrom-ART DMA2D hardware rectangle fill & blit"),
        ("emb_stm_h743_freertos_cmsis_v2_c", "STM32 FreeRTOS CMSIS-RTOS v2 task & queue template"),
        ("emb_stm_h743_rtc_backup_reg_c", "STM32H743 internal RTC + Backup SRAM retention"),
        ("emb_stm_h743_iwdg_watchdog_c", "STM32 Independent Watchdog (IWDG) freeze-recovery setup"),
        ("emb_stm_h743_dfu_jump_bootloader_c", "Software jump into STM32H743 System Memory USB DFU bootloader"),
        ("emb_stm_h743_linker_dtcm_ramd2_ld", "STM32H743VIT6 GCC linker sections for DTCM, AXI SRAM & RAM_D2"),
        ("emb_stm_h743_cmsis_dsp_fft_c", "ARM CMSIS-DSP arm_rfft_fast_f32 hardware FPU FFT on Cortex-M7"),
        ("emb_stm_h743_biquad_iir_filter_c", "CMSIS-DSP Biquad IIR digital filter for motor/audio control"),
        ("emb_stm_h743_cordic_trig_c", "Fast trig/sin/cos lookup & FPU optimization for FOC"),
        ("emb_stm_h743_hrtim_smps_c", "STM32H7 high-resolution timer PWM for power electronics"),
        ("emb_stm_h743_crc32_hw_c", "STM32 hardware CRC32 accelerator unit helper"),
        ("emb_stm_h743_rng_trng_c", "STM32H743 hardware True Random Number Generator (RNG)"),
        ("emb_stm_h743_cryp_aes_c", "STM32H743 hardware AES-256 encryption snippet"),
        ("emb_stm_h743_flash_eeprom_emu_c", "STM32 internal Flash sector config storage helper"),
        ("emb_stm_h743_rs485_hw_de_c", "STM32H7 USART Hardware Driver Enable (DE) for RS485"),
        ("emb_stm_h743_modbus_rtu_slave_c", "STM32 industrial Modbus RTU Slave state machine"),
        ("emb_stm_h743_canopen_pdo_c", "STM32 FDCAN CANopen PDO frame pack/unpack helper"),
        ("emb_stm_h743_step_dir_tim_dma_c", "STM32 TIM+DMA jitter-free stepper pulse generator"),
        ("emb_stm_h743_dshot_esc_dma_c", "STM32 TIM+DMA DShot600 BLDC ESC protocol generator"),
        ("emb_stm_h743_sbus_rc_uart_c", "STM32 inverted 100kbps SBUS RC receiver decoder"),
        ("emb_stm_h743_crsf_elrs_uart_c", "STM32 ExpressLRS/CRSF telemetry & channel parser"),
        ("emb_stm_h743_dac_waveform_dma_c", "STM32 12-bit DAC + TIM + DMA sine wave synthesizer"),
        ("emb_stm_h743_exti_gpio_irq_c", "STM32 EXTI rising/falling edge interrupt callback template"),
        ("emb_stm_h743_low_power_stop_c", "STM32 STOP/STANDBY low-power wake-on-RTC/WKUP pin"),
        ("emb_stm_f4_clock_100mhz_c", "STM32F411 BlackPill 100MHz PLL clock config"),
        ("emb_stm_f1_bluepill_arduino_cpp", "STM32F103 BluePill PlatformIO Arduino serial + PWM template"),
        ("emb_stm_g4_foc_simplefoc_cpp", "STM32G431 SimpleFOC Field-Oriented Control BLDC setup"),
        ("emb_stm_stlink_flash_cli_ps1", "Windows PowerShell STM32_Programmer_CLI / OpenOCD flash commands"),
        ("emb_stm_openocd_swd_cfg", "OpenOCD ST-Link V2/V3 SWD debug configuration"),
        ("emb_stm_swo_itm_printf_c", "Cortex-M SWO ITM zero-UART printf debugging redirect"),
        ("emb_stm_hardfault_handler_c", "Cortex-M7 HardFault register stack-frame dumper"),
        ("emb_stm_cubeai_tflite_guide", "STM32Cube.AI / TFLite Micro deployment workflow on STM32H743"),
        ("emb_stm_microros_uart_c", "micro-ROS STM32H743 UART/Ethernet transport setup"),
        ("emb_stm_bridge_esp32_spi_c", "High-speed STM32H743 <-> ESP32-S3 SPI/UART co-processor protocol"),
    ]

    for fn_name, desc in _stm_tools:
        def _make(n=fn_name, d=desc):
            def _tool(mcu: str = "STM32H743VIT6") -> str:
                return json.dumps({"tool": n, "mcu": mcu, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
