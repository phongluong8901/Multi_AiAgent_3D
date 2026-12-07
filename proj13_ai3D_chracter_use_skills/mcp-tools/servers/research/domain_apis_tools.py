from urllib.parse import quote_plus
import requests
from research_tools import UA


def register_domain_apis_tools(mcp):
    @mcp.tool()
    def res_frankfurter_currency_history(start_date: str, end_date: str, base: str = "USD", target: str = "EUR") -> dict:
        """Tra cuu lich su ty gia ngoai te theo khoang ngay (YYYY-MM-DD) qua Frankfurter API."""
        r = requests.get(f"https://api.frankfurter.app/{start_date}..{end_date}", params={"from": base.upper(), "to": target.upper()}, timeout=15)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_frankfurter_currencies_list() -> dict:
        """Liet ke tat ca ma tien te duoc ho tro tren Frankfurter API."""
        r = requests.get("https://api.frankfurter.app/currencies", timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_coingecko_global_market() -> dict:
        """Xem thong so tong quan thi truong Crypto toan cau (von hoa, BTC dominance) qua CoinGecko."""
        r = requests.get("https://api.coingecko.com/api/v3/global", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json().get("data", {})
        return {
            "active_cryptocurrencies": d.get("active_cryptocurrencies"),
            "markets": d.get("markets"),
            "market_cap_change_24h_pct": d.get("market_cap_change_percentage_24h_usd"),
            "market_cap_percentage": d.get("market_cap_percentage", {}),
        }

    @mcp.tool()
    def res_coingecko_exchanges_top(limit: int = 10) -> list[dict]:
        """Xem top san giao dich Crypto theo trust score va khoi luong BTC 24h qua CoinGecko."""
        r = requests.get("https://api.coingecko.com/api/v3/exchanges", params={"per_page": max(1, min(limit, 25))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "country": x.get("country"), "trust_score": x.get("trust_score"), "vol_24h_btc": x.get("trade_volume_24h_btc")} for x in r.json()]

    @mcp.tool()
    def res_coingecko_categories(limit: int = 12) -> list[dict]:
        """Xem cac nhom/he sinh thai Crypto hang dau (AI, DeFi, Layer 1...) qua CoinGecko."""
        r = requests.get("https://api.coingecko.com/api/v3/coins/categories", headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": c.get("name"), "market_cap": c.get("market_cap"), "change_24h": c.get("market_cap_change_24h")} for c in r.json()[: max(1, min(limit, 25))]]

    @mcp.tool()
    def res_binance_ticker_price(symbol: str = "BTCUSDT") -> dict:
        """Xem gia giao dich thoi gian thuc cua mot cap tien tren Binance Public API."""
        r = requests.get("https://api.binance.com/api/v3/ticker/price", params={"symbol": symbol.strip().upper()}, timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_binance_24h_stats(symbol: str = "BTCUSDT") -> dict:
        """Xem thong ke bien dong 24h (gia cao/thap, khoi luong, % thay doi) tren Binance."""
        r = requests.get("https://api.binance.com/api/v3/ticker/24hr", params={"symbol": symbol.strip().upper()}, timeout=12)
        r.raise_for_status()
        d = r.json()
        return {"symbol": d.get("symbol"), "lastPrice": d.get("lastPrice"), "priceChangePercent": d.get("priceChangePercent"), "highPrice": d.get("highPrice"), "lowPrice": d.get("lowPrice"), "volume": d.get("volume")}

    @mcp.tool()
    def res_binance_klines(symbol: str = "BTCUSDT", interval: str = "1d", limit: int = 10) -> list[dict]:
        """Lay du lieu nen gia (OHLCV) gan nhat tu Binance Public API."""
        r = requests.get("https://api.binance.com/api/v3/klines", params={"symbol": symbol.strip().upper(), "interval": interval, "limit": max(1, min(limit, 50))}, timeout=12)
        r.raise_for_status()
        return [{"open_time": k[0], "open": k[1], "high": k[2], "low": k[3], "close": k[4], "volume": k[5]} for k in r.json()]

    @mcp.tool()
    def res_openmeteo_uv_index(latitude: float, longitude: float) -> dict:
        """Xem chi so tia UV (uv_index_max) hom nay theo toa do qua Open-Meteo."""
        r = requests.get("https://api.open-meteo.com/v1/forecast", params={"latitude": latitude, "longitude": longitude, "daily": "uv_index_max,uv_index_clear_sky_max", "forecast_days": 3, "timezone": "auto"}, timeout=15)
        r.raise_for_status()
        return r.json().get("daily", {})

    @mcp.tool()
    def res_openmeteo_wind_forecast(latitude: float, longitude: float) -> dict:
        """Xem du bao toc do gio va gio giat theo toa do trong 3 ngay toi."""
        r = requests.get("https://api.open-meteo.com/v1/forecast", params={"latitude": latitude, "longitude": longitude, "daily": "wind_speed_10m_max,wind_gusts_10m_max", "forecast_days": 3, "timezone": "auto"}, timeout=15)
        r.raise_for_status()
        return r.json().get("daily", {})

    @mcp.tool()
    def res_openmeteo_soil_moisture(latitude: float, longitude: float) -> dict:
        """Xem nhiet do va do am dat (huu ich cho nong nghiep/moi truong) qua Open-Meteo."""
        r = requests.get("https://api.open-meteo.com/v1/forecast", params={"latitude": latitude, "longitude": longitude, "hourly": "soil_temperature_0cm,soil_moisture_0_to_1cm", "forecast_days": 1, "timezone": "auto"}, timeout=15)
        r.raise_for_status()
        return r.json().get("hourly", {})

    @mcp.tool()
    def res_nominatim_geocode(address: str, limit: int = 5) -> list[dict]:
        """Tim toa do tu dia chi / dia danh qua OpenStreetMap Nominatim."""
        r = requests.get("https://nominatim.openstreetmap.org/search", params={"q": address, "format": "json", "limit": max(1, min(limit, 10))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"display_name": x.get("display_name"), "lat": x.get("lat"), "lon": x.get("lon"), "type": x.get("type")} for x in r.json()]

    @mcp.tool()
    def res_nominatim_reverse_geocode(latitude: float, longitude: float) -> dict:
        """Chuyen toa do (lat, lon) thanh dia chi chi tiet qua OpenStreetMap Nominatim."""
        r = requests.get("https://nominatim.openstreetmap.org/reverse", params={"lat": latitude, "lon": longitude, "format": "json"}, headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"display_name": d.get("display_name", ""), "address": d.get("address", {})}

    @mcp.tool()
    def res_sunrisesunset_org_api(latitude: float, longitude: float, date_str: str = "today") -> dict:
        """Tra cuu chinh xac gio binh minh, hoang hon, giua trua mat troi qua Sunrise-Sunset API."""
        r = requests.get("https://api.sunrise-sunset.org/json", params={"lat": latitude, "lng": longitude, "date": date_str, "formatted": 0}, timeout=12)
        r.raise_for_status()
        return r.json().get("results", {})

    @mcp.tool()
    def res_fda_food_recalls(query: str, limit: int = 8) -> list[dict]:
        """Tra cuu thong bao thu hoi thuc pham (food recalls) tu openFDA."""
        r = requests.get("https://api.fda.gov/food/enforcement.json", params={"search": query, "limit": max(1, min(limit, 15))}, timeout=15)
        r.raise_for_status()
        return [{"recall_number": x.get("recall_number"), "product": (x.get("product_description") or "")[:160], "reason": (x.get("reason_for_recall") or "")[:180]} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_fda_device_recalls(query: str, limit: int = 8) -> list[dict]:
        """Tra cuu thong bao thu hoi thiet bi y te tu openFDA."""
        r = requests.get("https://api.fda.gov/device/enforcement.json", params={"search": query, "limit": max(1, min(limit, 15))}, timeout=15)
        r.raise_for_status()
        return [{"recall_number": x.get("recall_number"), "status": x.get("status"), "reason": (x.get("reason_for_recall") or "")[:180]} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_who_gho_indicators_search(keyword: str, limit: int = 10) -> list[dict]:
        """Tim kiem chi so y te toan cau cua WHO (Global Health Observatory)."""
        r = requests.get("https://ghoapi.azureedge.net/api/Indicator", params={"$filter": f"contains(IndicatorName,'{keyword}')", "$top": max(1, min(limit, 25))}, timeout=15)
        r.raise_for_status()
        return [{"code": x.get("IndicatorCode"), "name": x.get("IndicatorName")} for x in r.json().get("value", [])]

    @mcp.tool()
    def res_worldbank_countries_list(limit: int = 30) -> list[dict]:
        """Liet ke ma quoc gia va khu vuc tren World Bank API."""
        r = requests.get("https://api.worldbank.org/v2/country", params={"format": "json", "per_page": max(1, min(limit, 100))}, timeout=15)
        r.raise_for_status()
        arr = r.json()
        rows = arr[1] if isinstance(arr, list) and len(arr) > 1 else []
        return [{"id": c.get("iso2Code"), "name": c.get("name"), "region": c.get("region", {}).get("value")} for c in rows]

    @mcp.tool()
    def res_worldbank_indicators_search(keyword: str, limit: int = 10) -> list[dict]:
        """Tim ma chi so kinh te World Bank theo tu khoa."""
        r = requests.get("https://api.worldbank.org/v2/indicator", params={"format": "json", "per_page": 200}, timeout=15)
        r.raise_for_status()
        arr = r.json()
        rows = arr[1] if isinstance(arr, list) and len(arr) > 1 else []
        kw = keyword.lower()
        return [{"id": x.get("id"), "name": x.get("name")} for x in rows if kw in (x.get("name") or "").lower()][: max(1, min(limit, 25))]

    @mcp.tool()
    def res_restcountries_by_language(language: str = "english") -> list[str]:
        """Tim cac quoc gia su dung mot ngon ngu (VD: english, french, spanish, japanese)."""
        r = requests.get(f"https://restcountries.com/v3.1/lang/{quote_plus(language.strip())}", timeout=15)
        r.raise_for_status()
        return [c.get("name", {}).get("common", "") for c in r.json()][:50]

    @mcp.tool()
    def res_restcountries_top_population(limit: int = 15) -> list[dict]:
        """Xem top quoc gia dong dan nhat the gioi tu REST Countries."""
        r = requests.get("https://restcountries.com/v3.1/all", params={"fields": "name,population,region"}, timeout=15)
        r.raise_for_status()
        rows = sorted(r.json(), key=lambda c: c.get("population", 0), reverse=True)
        return [{"name": c.get("name", {}).get("common"), "population": c.get("population"), "region": c.get("region")} for c in rows[: max(1, min(limit, 30))]]

    @mcp.tool()
    def res_spacex_upcoming_launches(limit: int = 8) -> list[dict]:
        """Xem lich cac vu phong ten lua SpaceX sap toi."""
        r = requests.get("https://api.spacexdata.com/v5/launches/upcoming", timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "date_utc": x.get("date_utc"), "flight_number": x.get("flight_number")} for x in r.json()[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_spacex_rockets_list() -> list[dict]:
        """Xem danh sach cac dong ten lua SpaceX (Falcon 9, Falcon Heavy, Starship...)."""
        r = requests.get("https://api.spacexdata.com/v4/rockets", timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "active": x.get("active"), "cost_per_launch": x.get("cost_per_launch"), "success_rate_pct": x.get("success_rate_pct")} for x in r.json()]

    @mcp.tool()
    def res_launch_library_upcoming(limit: int = 8) -> list[dict]:
        """Xem lich phong tau vu tru toan cau sap toi qua The Space Devs Launch Library."""
        r = requests.get("https://ll.thespacedevs.com/2.2.0/launch/upcoming/", params={"limit": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "net": x.get("net"), "status": x.get("status", {}).get("name")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_open_notify_astronauts() -> dict:
        """Xem danh sach cac phi hanh gia hien dang lam viec ngoai vu tru."""
        r = requests.get("http://api.open-notify.org/astros.json", timeout=12)
        r.raise_for_status()
        return r.json()
