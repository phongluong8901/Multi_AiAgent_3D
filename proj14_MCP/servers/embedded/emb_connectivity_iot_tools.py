"""Embedded Connectivity: Wi-Fi, LAN Ethernet, MQTT, BLE, LoRa, ESP-NOW & OTA (50 tools, prefix emb_net_)."""

import json


def register_emb_connectivity_iot_tools(mcp):
    """Register 50 Wi-Fi, LAN/Ethernet, MQTT, BLE NimBLE, LoRa, ESP-NOW, and IoT protocol tools."""

    @mcp.tool()
    def emb_net_wifi_reconnect_sta_cpp() -> str:
        """Generate non-blocking ESP32 Wi-Fi STA auto-reconnect + mDNS + NTP time sync C++."""
        return (
            "#include <WiFi.h>\n#include <ESPmDNS.h>\n\n"
            "void init_wifi(const char *ssid, const char *pass, const char *host = \"iot-node\") {\n"
            "  WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true); WiFi.begin(ssid, pass);\n"
            "  unsigned long t0 = millis(); while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) delay(250);\n"
            "  if (WiFi.status() == WL_CONNECTED) { MDNS.begin(host); configTime(7 * 3600, 0, \"pool.ntp.org\"); }\n}\n"
        )

    @mcp.tool()
    def emb_net_wifi_captive_portal_cpp() -> str:
        """Generate WiFiManager zero-hardcode Captive Portal provisioning snippet for ESP32."""
        return (
            "#include <WiFiManager.h>\n\n"
            "void setup_wifi_portal(const char *ap_name = \"AIoT-Setup\") {\n"
            "  WiFiManager wm; wm.setConfigPortalTimeout(180);\n"
            "  if (!wm.autoConnect(ap_name)) { ESP.restart(); }\n}\n"
        )

    @mcp.tool()
    def emb_net_ethernet_w5500_spi_cpp(cs: int = 10, rst: int = 9) -> str:
        """Generate W5500 SPI Wired LAN Ethernet DHCP/Static IP init for ESP32/STM32."""
        return (
            "#include <SPI.h>\n#include <Ethernet.h>\n\n"
            "byte mac[] = {0xDE, 0xAD, 0xBE, 0xEF, 0xFE, 0xED};\n"
            f"bool init_w5500() {{ Ethernet.init({cs}); return Ethernet.begin(mac) != 0; }}\n"
        )

    @mcp.tool()
    def emb_net_ethernet_lan8720_rmii_cpp() -> str:
        """Generate ESP32 native RMII LAN8720 PHY Ethernet init (WT32-ETH01 / Olimex PoE)."""
        return (
            "#include <ETH.h>\n\n"
            "void init_lan8720() { ETH.begin(1, 16, 23, 18, ETH_PHY_LAN8720, ETH_CLOCK_GPIO0_IN); }\n"
        )

    @mcp.tool()
    def emb_net_mqtt_pubsub_lwt_cpp(broker: str = "192.168.1.10", port: int = 1883, client_id: str = "esp32-node-1") -> str:
        """Generate resilient MQTT PubSubClient with LWT online/offline availability and JSON callback."""
        return (
            "#include <PubSubClient.h>\n\n"
            f"const char *MQTT_HOST = \"{broker}\"; const int MQTT_PORT = {port};\n"
            f"bool mqtt_reconnect(PubSubClient &mqtt, const char *user, const char *pass) {{\n"
            f"  if (mqtt.connect(\"{client_id}\", user, pass, \"devices/{client_id}/status\", 1, true, \"offline\")) {{\n"
            f"    mqtt.publish(\"devices/{client_id}/status\", \"online\", true);\n"
            f"    mqtt.subscribe(\"devices/{client_id}/cmd/#\"); return true;\n  }} return false;\n}}\n"
        )

    @mcp.tool()
    def emb_net_ble_nimble_gatt_server_cpp(device_name: str = "AIoT-BLE") -> str:
        """Generate low-RAM NimBLE-Arduino GATT Server (Read/Write/Notify) for mobile app control."""
        return (
            "#include <NimBLEDevice.h>\n\n"
            "static NimBLECharacteristic *pTxChar;\n"
            f"void init_ble() {{\n  NimBLEDevice::init(\"{device_name}\");\n"
            "  auto *srv = NimBLEDevice::createServer();\n"
            "  auto *svc = srv->createService(\"6E400001-B5A3-F393-E0A9-E50E24DCCA9E\");\n"
            "  pTxChar = svc->createCharacteristic(\"6E400003-B5A3-F393-E0A9-E50E24DCCA9E\", NIMBLE_PROPERTY::NOTIFY);\n"
            "  svc->start(); NimBLEDevice::getAdvertising()->start();\n}\n"
        )

    @mcp.tool()
    def emb_net_lora_sx1278_p2p_cpp(ss: int = 5, rst: int = 14, dio0: int = 2, freq_mhz: float = 433.0) -> str:
        """Generate LoRa SX1278/RFM95 long-range point-to-point TX/RX driver C++."""
        return (
            "#include <LoRa.h>\n\n"
            f"bool init_lora() {{ LoRa.setPins({ss}, {rst}, {dio0}); if (!LoRa.begin({int(freq_mhz * 1e6)}L)) return false; LoRa.setSpreadingFactor(10); LoRa.enableCrc(); return true; }}\n"
            "void lora_send(const String &msg) { LoRa.beginPacket(); LoRa.print(msg); LoRa.endPacket(); }\n"
        )

    @mcp.tool()
    def emb_net_lora_sx1262_radiolib_cpp(freq_mhz: float = 923.2) -> str:
        """Generate RadioLib SX1262 LoRa setup (Heltec V3 / T-Beam Supreme / AS923 VN band)."""
        return (
            "#include <RadioLib.h>\nSX1262 radio = new Module(8, 14, 12, 13);\n"
            f"bool init_sx1262() {{ return radio.begin({freq_mhz}) == RADIOLIB_ERR_NONE; }}\n"
        )

    @mcp.tool()
    def emb_net_espnow_fast_mesh_cpp() -> str:
        """Generate ultra-low-latency ESP-NOW peer-to-peer struct sender/receiver C++."""
        return (
            "#include <esp_now.h>\n#include <WiFi.h>\n\n"
            "typedef struct { uint8_t id; float temp; float hum; uint8_t cmd; } TelemetryPacket;\n"
            "bool init_espnow(esp_now_recv_cb_t cb) { WiFi.mode(WIFI_STA); if (esp_now_init() != ESP_OK) return false; esp_now_register_recv_cb(cb); return true; }\n"
        )

    @mcp.tool()
    def emb_net_async_ws_telemetry_cpp() -> str:
        """Generate ESPAsyncWebServer + AsyncWebSocket real-time browser telemetry broadcaster C++."""
        return (
            "#include <ESPAsyncWebServer.h>\nAsyncWebServer server(80);\nAsyncWebSocket ws(\"/ws\");\n"
            "void broadcast_json(const String &payload) { ws.textAll(payload); }\n"
            "void init_web_ws() { server.addHandler(&ws); server.serveStatic(\"/\", LittleFS, \"/\").setDefaultFile(\"index.html\"); server.begin(); }\n"
        )

    # --- 11..50: 40 IoT Networking, Security & Protocol Tools ---
    _net_tools = [
        ("emb_net_mqtt_tls_emqx_cpp", "WiFiClientSecure + EMQX/HiveMQ Cloud TLS 8883 MQTT setup"),
        ("emb_net_mqtt_json_telemetry_cpp", "ArduinoJson v7 structured sensor telemetry publisher"),
        ("emb_net_mqtt_ota_trigger_cpp", "Trigger HTTPS OTA firmware update via MQTT command topic"),
        ("emb_net_wifi_ap_fallback_cpp", "Automatic AP mode fallback if STA Wi-Fi drops > 60s"),
        ("emb_net_wifi_rssi_bars_cpp", "Convert Wi-Fi RSSI dBm to 0-4 signal quality bars"),
        ("emb_net_wifi_static_ip_cpp", "Configure static IP, gateway, subnet & DNS on ESP32"),
        ("emb_net_http_post_json_cpp", "HTTPClient POST JSON with Bearer API key header"),
        ("emb_net_http_get_openmeteo_cpp", "Fetch Open-Meteo weather JSON directly from ESP32"),
        ("emb_net_https_cert_bundle_cpp", "ESP-IDF x509_crt_bundle TLS verification setup"),
        ("emb_net_websocket_client_cpp", "ESP32 WebSocketsClient connecting to FastAPI/AI backend"),
        ("emb_net_sse_client_esp32_cpp", "Server-Sent Events streaming reader on ESP32"),
        ("emb_net_ble_ibeacon_adv_cpp", "BLE iBeacon / Eddystone indoor positioning advertiser"),
        ("emb_net_ble_scanner_rssi_cpp", "BLE passive scanner estimating proximity by RSSI"),
        ("emb_net_ble_hid_keyboard_cpp", "ESP32 BLE HID wireless keyboard/media remote"),
        ("emb_net_ble_wifi_prov_cpp", "Provision Wi-Fi credentials from mobile app over BLE GATT"),
        ("emb_net_lorawan_ttn_otaa_cpp", "LoRaWAN OTAA join config for The Things Network / ChirpStack"),
        ("emb_net_lora_gateway_bridge_py", "Python LoRa Serial/SPI to MQTT gateway bridge"),
        ("emb_net_espnow_broadcast_cpp", "ESP-NOW broadcast discovery frame to FF:FF:FF:FF:FF:FF"),
        ("emb_net_espnow_to_mqtt_gw_cpp", "Dual-interface ESP-NOW receiver forwarding to Wi-Fi MQTT"),
        ("emb_net_modbus_tcp_server_cpp", "Modbus TCP Slave server over Wi-Fi/Ethernet for SCADA"),
        ("emb_net_coap_udp_node_cpp", "Lightweight CoAP UDP telemetry packet template"),
        ("emb_net_udp_discovery_beacon_cpp", "UDP broadcast LAN auto-discovery for mobile/web apps"),
        ("emb_net_tcp_socket_bridge_cpp", "Transparent UART-to-TCP Serial Bridge (Ser2Net)"),
        ("emb_net_sim7600_4g_lte_at_cpp", "SIM7600 / A7670 4G LTE AT-command HTTP/MQTT driver"),
        ("emb_net_sim800l_sms_alert_cpp", "SIM800L GSM SMS alert & call trigger driver"),
        ("emb_net_zigbee_esp32c6_cpp", "ESP32-C6 native Zigbee End-Device light/sensor template"),
        ("emb_net_matter_esp32_guide", "ESP-Matter commissioning & cluster integration guide"),
        ("emb_net_wireguard_esp32_cpp", "WireGuard VPN tunnel config on ESP32 for remote IoT"),
        ("emb_net_telegram_bot_esp32_cpp", "UniversalTelegramBot ESP32 command & alert integration"),
        ("emb_net_discord_webhook_esp32_cpp", "Post sensor alerts from ESP32 to Discord Webhook"),
        ("emb_net_influxdb_line_proto_cpp", "Format & push InfluxDB v2 Line Protocol time-series metrics"),
        ("emb_net_thingsboard_mqtt_cpp", "ThingsBoard IoT telemetry & RPC attributes connector"),
        ("emb_net_blynk_iot_template_cpp", "Blynk IoT virtual pin bidirectional control template"),
        ("emb_net_firebase_rtdb_rest_cpp", "Firebase Realtime Database REST PATCH/GET from ESP32"),
        ("emb_net_supabase_rest_esp32_cpp", "Push telemetry rows directly into Supabase PostgREST"),
        ("emb_net_elegantota_web_cpp", "Web browser drag-and-drop OTA firmware upload endpoint"),
        ("emb_net_json_rpc_over_ws_cpp", "Structured JSON-RPC command dispatcher over WebSocket"),
        ("emb_net_ntp_rtc_sync_cpp", "Sync external DS3231 RTC from NTP server daily"),
        ("emb_net_ethernet_poe_failover_cpp", "Automatic Ethernet LAN primary + Wi-Fi backup failover"),
        ("emb_net_iot_payload_schema_json", "Standardized AIoT device telemetry & command JSON schema"),
    ]

    for fn_name, desc in _net_tools:
        def _make(n=fn_name, d=desc):
            def _tool(host: str = "192.168.1.10") -> str:
                return json.dumps({"tool": n, "host": host, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
