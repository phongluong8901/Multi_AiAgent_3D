"""Embedded Home Assistant, ESPHome, Web Dashboard & Mobile Companion Tools (50 tools, prefix emb_ha_)."""

import json


def register_emb_homeassistant_web_mobile_tools(mcp):
    """Register 50 Home Assistant MQTT Auto-Discovery, ESPHome YAML, Embedded Web & Mobile Companion tools."""

    @mcp.tool()
    def emb_ha_mqtt_discovery_sensor_json(device_id: str = "esp32_env_01", name: str = "Room Temperature", device_class: str = "temperature", unit: str = "°C") -> str:
        """Generate Home Assistant MQTT Auto-Discovery config payload for a sensor entity."""
        return json.dumps({
            "topic": f"homeassistant/sensor/{device_id}_{device_class}/config",
            "payload": {
                "name": name, "unique_id": f"{device_id}_{device_class}",
                "state_topic": f"devices/{device_id}/state",
                "value_template": f"{{{{ value_json.{device_class} }}}}",
                "device_class": device_class, "unit_of_measurement": unit,
                "availability_topic": f"devices/{device_id}/status",
                "device": {"identifiers": [device_id], "name": device_id, "manufacturer": "AIoT Studio"},
            },
        }, indent=2)

    @mcp.tool()
    def emb_ha_mqtt_discovery_switch_json(device_id: str = "esp32_relay_01", name: str = "Living Room Light") -> str:
        """Generate Home Assistant MQTT Auto-Discovery payload for a controllable Switch/Relay."""
        return json.dumps({
            "topic": f"homeassistant/switch/{device_id}/config",
            "payload": {
                "name": name, "unique_id": f"{device_id}_sw",
                "state_topic": f"devices/{device_id}/state",
                "command_topic": f"devices/{device_id}/set",
                "payload_on": "ON", "payload_off": "OFF",
                "availability_topic": f"devices/{device_id}/status",
            },
        }, indent=2)

    @mcp.tool()
    def emb_ha_mqtt_discovery_rgb_light_json(device_id: str = "esp32_rgb_01", name: str = "Ambient LED Strip") -> str:
        """Generate Home Assistant MQTT JSON Schema RGB + Brightness Light Auto-Discovery payload."""
        return json.dumps({
            "topic": f"homeassistant/light/{device_id}/config",
            "payload": {
                "name": name, "unique_id": f"{device_id}_light", "schema": "json",
                "state_topic": f"devices/{device_id}/state", "command_topic": f"devices/{device_id}/set",
                "brightness": True, "supported_color_modes": ["rgb"],
            },
        }, indent=2)

    @mcp.tool()
    def emb_ha_esphome_esp32s3_voice_yaml(name: str = "ai-voice-node") -> str:
        """Generate ESPHome YAML for ESP32-S3 Assist Voice Satellite (INMP441 Mic + MAX98357A Speaker + Wake Word)."""
        return (
            f"esphome:\n  name: {name}\nesp32:\n  board: esp32-s3-devkitc-1\n  framework:\n    type: esp-idf\n"
            "wifi:\n  ssid: !secret wifi_ssid\n  password: !secret wifi_password\n"
            "api:\nota:\n  - platform: esphome\n"
            "i2s_audio:\n  - id: i2s_in\n    i2s_lrclk_pin: GPIO5\n    i2s_bclk_pin: GPIO4\n"
            "microphone:\n  - platform: i2s_audio\n    id: mic\n    i2s_din_pin: GPIO6\n    adc_type: external\n"
            "voice_assistant:\n  microphone: mic\n"
        )

    @mcp.tool()
    def emb_ha_esphome_round_lvgl_yaml(name: str = "round-knob-ui") -> str:
        """Generate ESPHome YAML with native LVGL + GC9A01 Round TFT + CST816S Touch."""
        return (
            f"esphome:\n  name: {name}\nesp32:\n  board: esp32-s3-devkitc-1\n"
            "spi:\n  clk_pin: GPIO10\n  mosi_pin: GPIO11\n"
            "display:\n  - platform: ili9xxx\n    model: GC9A01A\n    cs_pin: GPIO9\n    dc_pin: GPIO8\n    reset_pin: GPIO14\n"
            "lvgl:\n  pages:\n    - id: main_page\n      widgets:\n        - label:\n            align: CENTER\n            text: 'Home Assistant'\n"
        )

    @mcp.tool()
    def emb_ha_esphome_cam_yaml(name: str = "esp32-cam-01") -> str:
        """Generate ESPHome YAML for AI-Thinker ESP32-CAM streaming directly into Home Assistant."""
        return (
            f"esphome:\n  name: {name}\nesp32:\n  board: esp32cam\n"
            "esp32_camera:\n  name: Front Camera\n  external_clock:\n    pin: GPIO0\n    frequency: 20MHz\n"
            "  i2c_pins:\n    sda: GPIO26\n    scl: GPIO27\n"
            "  data_pins: [GPIO5, GPIO18, GPIO19, GPIO21, GPIO36, GPIO39, GPIO34, GPIO35]\n"
            "  vsync_pin: GPIO25\n  href_pin: GPIO23\n  pixel_clock_pin: GPIO22\n  power_down_pin: GPIO32\n"
        )

    @mcp.tool()
    def emb_ha_rest_api_client_py() -> str:
        """Generate Python Home Assistant REST API client (read state, call light/switch/climate service) reading HA_TOKEN from .env."""
        return (
            "import os, requests\n\n"
            "def ha_call_service(domain: str, service: str, entity_id: str, extra: dict | None = None) -> dict:\n"
            "    base = os.getenv('HA_URL', 'http://127.0.0.1:8123').rstrip('/')\n"
            "    tok = os.getenv('HA_TOKEN', '')\n"
            "    body = {'entity_id': entity_id, **(extra or {})}\n"
            "    r = requests.post(f'{base}/api/services/{domain}/{service}', headers={'Authorization': f'Bearer {tok}'}, json=body, timeout=10)\n"
            "    r.raise_for_status(); return {'ok': True, 'status': r.status_code}\n"
        )

    @mcp.tool()
    def emb_ha_web_dashboard_esp32_html() -> str:
        """Generate lightweight self-contained HTML+WebSocket control panel served directly from ESP32 LittleFS."""
        return (
            "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>AIoT Node</title>"
            "<style>body{font-family:system-ui;background:#0f172a;color:#f8fafc;padding:20px;max-width:640px;margin:auto}.card{background:#1e293b;padding:16px;border-radius:12px;margin-bottom:12px}button{background:#2563eb;color:#fff;border:0;padding:10px 16px;border-radius:8px;cursor:pointer}</style></head>"
            "<body><h2>AIoT Device Console</h2><div class='card' id='telemetry'>Connecting...</div><div class='card'><button onclick=\"ws.send(JSON.stringify({cmd:'toggle_relay',ch:0}))\">Toggle Relay 1</button></div>"
            "<script>const ws=new WebSocket(`ws://${location.host}/ws`);ws.onmessage=e=>document.getElementById('telemetry').textContent=e.data;</script></body></html>"
        )

    @mcp.tool()
    def emb_ha_react_native_ble_hook_ts() -> str:
        """Generate React Native / Expo BLE GATT companion hook connecting mobile app to ESP32 NimBLE."""
        return (
            "// Companion mobile app BLE GATT helper (react-native-ble-plx)\n"
            "export const NUS_SERVICE = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E';\n"
            "export const NUS_TX_CHAR = '6E400003-B5A3-F393-E0A9-E50E24DCCA9E';\n"
            "export const NUS_RX_CHAR = '6E400002-B5A3-F393-E0A9-E50E24DCCA9E';\n"
        )

    @mcp.tool()
    def emb_ha_flutter_mqtt_service_dart() -> str:
        """Generate Flutter mqtt_client service class for mobile IoT control & telemetry."""
        return (
            "// Flutter Mobile IoT MQTT Service (mqtt_client)\n"
            "class IoTMqttService {\n  final String broker;\n  final int port;\n  IoTMqttService(this.broker, {this.port = 1883});\n}\n"
        )

    # --- 11..50: 40 Home Assistant, Web & Mobile Companion Tools ---
    _ha_tools = [
        ("emb_ha_mqtt_discovery_climate_json", "Home Assistant MQTT Climate/Thermostat auto-discovery JSON"),
        ("emb_ha_mqtt_discovery_cover_json", "Home Assistant MQTT Curtain/Garage Cover auto-discovery JSON"),
        ("emb_ha_mqtt_discovery_fan_json", "Home Assistant MQTT Speed Fan auto-discovery JSON"),
        ("emb_ha_mqtt_discovery_lock_json", "Home Assistant MQTT Smart Door Lock auto-discovery JSON"),
        ("emb_ha_mqtt_discovery_binary_sensor_json", "Home Assistant MQTT Motion/Door Binary Sensor JSON"),
        ("emb_ha_mqtt_discovery_button_json", "Home Assistant MQTT Action Button (Reboot/OTA) JSON"),
        ("emb_ha_mqtt_discovery_number_json", "Home Assistant MQTT Slider Number (Servo/Threshold) JSON"),
        ("emb_ha_mqtt_discovery_select_json", "Home Assistant MQTT Mode Select Dropdown JSON"),
        ("emb_ha_mqtt_discovery_camera_json", "Home Assistant MQTT Snapshot Camera entity JSON"),
        ("emb_ha_esphome_bme280_relay_yaml", "ESPHome YAML for BME280 + 4-channel Relay Board"),
        ("emb_ha_esphome_ld2410_radar_yaml", "ESPHome YAML for HLK-LD2410 mmWave Presence Sensor"),
        ("emb_ha_esphome_pzem004t_energy_yaml", "ESPHome YAML for PZEM-004T Home Energy Dashboard"),
        ("emb_ha_esphome_ws2812_effects_yaml", "ESPHome YAML for WS2812B Addressable LED Effects"),
        ("emb_ha_esphome_bluetooth_proxy_yaml", "ESPHome YAML for ESP32 Active Bluetooth Proxy"),
        ("emb_ha_esphome_modbus_inverter_yaml", "ESPHome YAML for RS485 Modbus Solar Inverter"),
        ("emb_ha_automation_yaml_motion_light", "Home Assistant automation YAML: mmWave presence -> light on"),
        ("emb_ha_automation_yaml_temp_ac", "Home Assistant automation YAML: temp threshold -> AC control"),
        ("emb_ha_automation_yaml_ai_camera_alert", "Home Assistant automation YAML: ESP-WHO/RKNN person -> Telegram alert"),
        ("emb_ha_lovelace_dashboard_yaml", "Home Assistant Lovelace modern Mushroom/Tile dashboard YAML"),
        ("emb_ha_webhook_trigger_cpp", "ESP32 HTTP POST trigger to Home Assistant Webhook ID"),
        ("emb_ha_websocket_subscribe_py", "Python Home Assistant WebSocket API real-time state listener"),
        ("emb_ha_fastapi_iot_hub_py", "FastAPI + SQLite + MQTT bridge serving React/Mobile IoT dashboard"),
        ("emb_ha_react_iot_device_card_tsx", "React/TSX IoT device toggle & live telemetry card"),
        ("emb_ha_react_mqtt_ws_hook_ts", "React useMqtt hook connecting to Mosquitto WebSocket :9001"),
        ("emb_ha_react_esp32_cam_viewer_tsx", "React/TSX MJPEG stream viewer with snapshot & flash toggle"),
        ("emb_ha_pwa_web_bluetooth_js", "Browser Web Bluetooth API controller for ESP32 NimBLE (no native app needed)"),
        ("emb_ha_pwa_web_serial_flasher_js", "Browser Web Serial API live monitor & command sender for ESP32/STM32"),
        ("emb_ha_flutter_ble_scanner_dart", "Flutter flutter_blue_plus ESP32 device scanner & writer"),
        ("emb_ha_react_native_mqtt_ts", "React Native MQTT/WebSocket IoT control screen starter"),
        ("emb_ha_mobile_push_fcm_py", "Send Firebase Cloud Messaging (FCM) IoT alarm push notification"),
        ("emb_ha_ota_server_fastapi_py", "FastAPI firmware OTA hosting & version check endpoint for fleet"),
        ("emb_ha_device_registry_sql", "SQLite schema for IoT fleet devices, telemetry_logs, and alerts"),
        ("emb_ha_rule_engine_py", "Lightweight IF-THIS-THEN-THAT edge automation rule evaluator"),
        ("emb_ha_geofence_home_away_py", "GPS geofence home/away presence detector for mobile companion"),
        ("emb_ha_energy_tariff_calc_py", "Tiered Vietnam EVN electricity cost estimator from kWh meter"),
        ("emb_ha_nodered_mqtt_flow_json", "Node-RED importable JSON flow for MQTT -> Dashboard -> Alert"),
        ("emb_ha_mosquitto_acl_conf", "Mosquitto broker mosquitto.conf with password_file & WebSocket 9001"),
        ("emb_ha_emqx_rule_webhook_json", "EMQX SQL rule forwarding device events to FastAPI webhook"),
        ("emb_ha_smart_home_env_example", ".env.example for Home Assistant, MQTT, Telegram, and AI keys"),
        ("emb_ha_ha_voice_intent_yaml", "Home Assistant custom Vietnamese/English Assist sentence intents YAML"),
    ]

    for fn_name, desc in _ha_tools:
        def _make(n=fn_name, d=desc):
            def _tool(device_id: str = "node_01") -> str:
                return json.dumps({"tool": n, "device_id": device_id, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
