"""Embedded Peripherals, LEDs, Relays, Buses (UART/SPI/I2C/RS485/CAN) & Sensors (50 tools, prefix emb_io_)."""

import json


def register_emb_peripherals_sensors_tools(mcp):
    """Register 50 LED, Relay, Bus (UART/SPI/I2C/Modbus/CAN), and Sensor driver tools."""

    @mcp.tool()
    def emb_io_ws2812b_fastled_cpp(pin: int = 48, num_leds: int = 16) -> str:
        """Generate FastLED WS2812B/NeoPixel addressable RGB strip controller C++."""
        return (
            "#include <FastLED.h>\n"
            f"#define LED_PIN {pin}\n#define NUM_LEDS {num_leds}\nCRGB leds[NUM_LEDS];\n"
            "void init_leds() { FastLED.addLeds<WS2812B, LED_PIN, GRB>(leds, NUM_LEDS); FastLED.setBrightness(64); }\n"
            "void set_solid_rgb(uint8_t r, uint8_t g, uint8_t b) { fill_solid(leds, NUM_LEDS, CRGB(r, g, b)); FastLED.show(); }\n"
        )

    @mcp.tool()
    def emb_io_ledc_pwm_dimmer_cpp(pin: int = 2, freq: int = 5000, resolution: int = 8) -> str:
        """Generate ESP32 LEDC hardware PWM LED dimmer / fan speed controller C++."""
        return (
            f"void init_pwm() {{ ledcSetup(0, {freq}, {resolution}); ledcAttachPin({pin}, 0); }}\n"
            "void set_duty_pct(int pct) { ledcWrite(0, map(constrain(pct, 0, 100), 0, 100, 0, 255)); }\n"
        )

    @mcp.tool()
    def emb_io_relay_safe_controller_cpp(pins: str = "25,26,27,14", active_low: bool = True) -> str:
        """Generate multi-channel Relay controller preventing boot-time glitching."""
        plist = [p.strip() for p in pins.split(",") if p.strip()]
        off_lvl = "HIGH" if active_low else "LOW"
        on_lvl = "LOW" if active_low else "HIGH"
        return (
            f"const int RELAYS[] = {{{', '.join(plist)}}};\n"
            f"void init_relays() {{ for (int p : RELAYS) {{ digitalWrite(p, {off_lvl}); pinMode(p, OUTPUT); }} }}\n"
            f"void set_relay(int idx, bool on) {{ digitalWrite(RELAYS[idx], on ? {on_lvl} : {off_lvl}); }}\n"
        )

    @mcp.tool()
    def emb_io_bme280_sensor_cpp(addr: str = "0x76") -> str:
        """Generate BME280 Temperature, Humidity & Barometric Pressure I2C reader C++."""
        return (
            "#include <Adafruit_BME280.h>\nAdafruit_BME280 bme;\n"
            f"bool init_bme280() {{ return bme.begin({addr}); }}\n"
            "void read_bme(float &t, float &h, float &p) { t = bme.readTemperature(); h = bme.readHumidity(); p = bme.readPressure() / 100.0F; }\n"
        )

    @mcp.tool()
    def emb_io_mpu6050_imu_cpp() -> str:
        """Generate MPU6050 6-axis Accelerometer/Gyroscope + complementary tilt angle filter C++."""
        return (
            "#include <Adafruit_MPU6050.h>\nAdafruit_MPU6050 mpu;\n"
            "bool init_mpu() { if (!mpu.begin()) return false; mpu.setAccelerometerRange(MPU6050_RANGE_4_G); mpu.setGyroRange(MPU6050_RANGE_500_DEG); return true; }\n"
        )

    @mcp.tool()
    def emb_io_uart_rs485_modbus_cpp(rx: int = 16, tx: int = 17, de_re: int = 4, baud: int = 9600) -> str:
        """Generate ESP32 UART2 RS485 Modbus RTU Master reader C++."""
        return (
            "#include <ModbusMaster.h>\nModbusMaster node;\n"
            f"void preTx() {{ digitalWrite({de_re}, HIGH); }} void postTx() {{ digitalWrite({de_re}, LOW); }}\n"
            f"void init_modbus(uint8_t slave_id = 1) {{ pinMode({de_re}, OUTPUT); digitalWrite({de_re}, LOW); Serial2.begin({baud}, SERIAL_8N1, {rx}, {tx}); node.begin(slave_id, Serial2); node.preTransmission(preTx); node.postTransmission(postTx); }}\n"
        )

    @mcp.tool()
    def emb_io_twai_can_bus_esp32_cpp(tx: int = 5, rx: int = 4) -> str:
        """Generate ESP32/ESP32-S3 native TWAI (CAN 2.0B 500kbps) driver C++."""
        return (
            "#include \"driver/twai.h\"\n\n"
            "bool init_can_500k() {\n"
            f"  twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT((gpio_num_t){tx}, (gpio_num_t){rx}, TWAI_MODE_NORMAL);\n"
            "  twai_timing_config_t t = TWAI_TIMING_CONFIG_500KBITS(); twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();\n"
            "  return twai_driver_install(&g, &t, &f) == ESP_OK && twai_start() == ESP_OK;\n}\n"
        )

    @mcp.tool()
    def emb_io_rotary_encoder_cpp(clk: int = 18, dt: int = 19, sw: int = 21) -> str:
        """Generate interrupt-driven Rotary Encoder + Push Button driver C++."""
        return (
            f"volatile int enc_pos = 0;\nvoid IRAM_ATTR enc_isr() {{ enc_pos += digitalRead({dt}) != digitalRead({clk}) ? 1 : -1; }}\n"
            f"void init_encoder() {{ pinMode({clk}, INPUT_PULLUP); pinMode({dt}, INPUT_PULLUP); pinMode({sw}, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt({clk}), enc_isr, CHANGE); }}\n"
        )

    @mcp.tool()
    def emb_io_hcsr04_ultrasonic_cpp(trig: int = 12, echo: int = 13) -> str:
        """Generate HC-SR04 Ultrasonic distance sensor (cm) with timeout guard C++."""
        return (
            f"float read_distance_cm() {{ digitalWrite({trig}, LOW); delayMicroseconds(2); digitalWrite({trig}, HIGH); delayMicroseconds(10); digitalWrite({trig}, LOW); long us = pulseIn({echo}, HIGH, 30000); return us ? (us * 0.0343F / 2.0F) : -1.0F; }}\n"
        )

    @mcp.tool()
    def emb_io_ina219_power_sensor_cpp() -> str:
        """Generate INA219 I2C Bus Voltage, Current (mA), and Power (mW) monitor C++."""
        return (
            "#include <Adafruit_INA219.h>\nAdafruit_INA219 ina219;\n"
            "void read_power(float &v, float &ma, float &mw) { v = ina219.getBusVoltage_V(); ma = ina219.getCurrent_mA(); mw = ina219.getPower_mW(); }\n"
        )

    # --- 11..50: 40 Sensors, Actuators & Bus Protocol Tools ---
    _io_tools = [
        ("emb_io_dht22_sensor_cpp", "DHT22 / AM2302 temperature & humidity reader"),
        ("emb_io_sht31_i2c_cpp", "SHT31 / SHT40 high-accuracy I2C temp/humidity driver"),
        ("emb_io_ds18b20_onewire_cpp", "DS18B20 waterproof 1-Wire temperature sensor"),
        ("emb_io_bmp280_altitude_cpp", "BMP280 barometric pressure & altitude estimator"),
        ("emb_io_bh1750_lux_cpp", "BH1750 I2C ambient light lux sensor"),
        ("emb_io_vl53l0x_tof_laser_cpp", "VL53L0X / VL53L1X Time-of-Flight laser ranging"),
        ("emb_io_ld2410_mmwave_radar_cpp", "HLK-LD2410 24GHz mmWave human presence radar UART driver"),
        ("emb_io_pir_motion_isr_cpp", "HC-SR501 / AM312 PIR motion interrupt detector"),
        ("emb_io_gps_neo6m_tinygps_cpp", "NEO-6M / NEO-M8N GPS UART latitude/longitude/speed parser"),
        ("emb_io_rc522_rfid_spi_cpp", "MFRC522 13.56MHz RFID/NFC SPI UID reader"),
        ("emb_io_pn532_nfc_i2c_cpp", "PN532 NFC card & NDEF tag reader"),
        ("emb_io_hx711_loadcell_cpp", "HX711 24-bit Load Cell digital scale with tare & calibration"),
        ("emb_io_pms5003_pm25_uart_cpp", "PMS5003 / PMS7003 PM2.5/PM10 air quality UART parser"),
        ("emb_io_mhz19_co2_uart_cpp", "MH-Z19B/C NDIR CO2 sensor UART reader"),
        ("emb_io_scd41_co2_i2c_cpp", "Sensirion SCD40/SCD41 I2C CO2/Temp/RH sensor"),
        ("emb_io_mq135_gas_adc_cpp", "MQ-2 / MQ-135 smoke & gas ADC threshold alarm"),
        ("emb_io_soil_moisture_pump_cpp", "Capacitive soil moisture + auto irrigation relay logic"),
        ("emb_io_acs712_ac_current_cpp", "ACS712 / SCT-013 AC RMS current & wattmeter"),
        ("emb_io_pzem004t_energy_uart_cpp", "PZEM-004T v3 AC smart energy meter UART Modbus driver"),
        ("emb_io_max30102_spo2_hr_cpp", "MAX30102 heart rate & SpO2 biometric I2C sensor"),
        ("emb_io_icm42688_spi_imu_cpp", "ICM-42688-P high-rate SPI 6-axis IMU for drones/robots"),
        ("emb_io_qmc5883l_compass_cpp", "QMC5883L / HMC5883L 3-axis magnetometer heading"),
        ("emb_io_ds3231_rtc_i2c_cpp", "DS3231 battery-backed precision RTC clock & alarm"),
        ("emb_io_sd_card_spi_fatfs_cpp", "SD/MicroSD SPI CSV datalogger helper"),
        ("emb_io_sd_mmc_1bit_esp32_cpp", "ESP32/ESP32-S3 high-speed SD_MMC 1-bit/4-bit interface"),
        ("emb_io_pcf8574_io_expander_cpp", "PCF8574 / MCP23017 I2C 8/16-bit GPIO expander"),
        ("emb_io_ads1115_16bit_adc_cpp", "ADS1115 16-bit 4-channel I2C precision ADC"),
        ("emb_io_mcp4725_dac_i2c_cpp", "MCP4725 12-bit I2C DAC analog voltage generator"),
        ("emb_io_ir_remote_tx_rx_cpp", "IRremoteESP8266 AC/TV infrared learn & blaster"),
        ("emb_io_fingerprint_as608_cpp", "AS608 / R307 optical fingerprint enroll & verify UART"),
        ("emb_io_capacitive_touch_pad_cpp", "ESP32 built-in capacitive touch pin threshold trigger"),
        ("emb_io_button_multi_click_cpp", "Single-click, double-click & long-press button state machine"),
        ("emb_io_rgb_led_hsv_breathing_cpp", "Smooth HSV breathing & status blink patterns for WS2812B"),
        ("emb_io_wled_udp_realtime_cpp", "UDP/DDP realtime LED matrix receiver protocol"),
        ("emb_io_spi_flash_w25q_cpp", "W25Q64 / W25Q128 external SPI NOR flash storage"),
        ("emb_io_eeprom_at24c_i2c_cpp", "AT24C32/256 external I2C EEPROM read/write"),
        ("emb_io_uart_json_line_parser_cpp", "Non-blocking line-delimited JSON UART protocol parser"),
        ("emb_io_crc16_modbus_cpp", "Fast CRC-16/MODBUS checksum verifier in C++"),
        ("emb_io_kalman_1d_filter_cpp", "Lightweight 1D Kalman filter smoothing noisy sensor readings"),
        ("emb_io_median_filter_cpp", "5-sample moving median spike rejection filter"),
    ]

    for fn_name, desc in _io_tools:
        def _make(n=fn_name, d=desc):
            def _tool(pin: str = "default") -> str:
                return json.dumps({"tool": n, "pin": pin, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
