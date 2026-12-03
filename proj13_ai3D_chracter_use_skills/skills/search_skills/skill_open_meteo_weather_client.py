import unicodedata
import httpx

class OpenMeteoWeatherClient:
    def _strip_accents(self, text: str) -> str:
        s = (text or "").replace("đ", "d").replace("Đ", "D")
        return "".join(
            ch for ch in unicodedata.normalize("NFKD", s)
            if not unicodedata.combining(ch)
        ).strip()

    def _geocode(self, city: str):
        geocoding_url = "https://geocoding-api.open-meteo.com/v1/search"
        headers = {"User-Agent": "AutoEvolveBot/1.0"}
        timeout = 15.0
        clean_city = (city or "Hanoi").strip() or "Hanoi"
        candidates = [clean_city]
        stripped = self._strip_accents(clean_city)
        if stripped and stripped.lower() != clean_city.lower():
            candidates.append(stripped)

        for name in candidates:
            response = httpx.get(
                geocoding_url,
                params={"name": name, "count": 1, "language": "vi", "format": "json"},
                headers=headers,
                timeout=timeout,
            )
            response.raise_for_status()
            data = response.json()
            if data.get("results"):
                return data["results"][0]
        return None

    def get_current_weather(self, city):
        forecast_url = "https://api.open-meteo.com/v1/forecast"
        headers = {"User-Agent": "AutoEvolveBot/1.0"}
        timeout = 15.0

        try:
            geo = self._geocode(city)
            if not geo:
                return {"error": f"City '{city}' not found."}

            forecast_params = {
                "latitude": geo["latitude"],
                "longitude": geo["longitude"],
                "current_weather": "true",
                "format": "json"
            }
            response = httpx.get(forecast_url, params=forecast_params, headers=headers, timeout=timeout)
            response.raise_for_status()
            weather_data = response.json()

            if not weather_data.get("current_weather"):
                return {"error": "Invalid response"}

            return weather_data["current_weather"]

        except httpx.HTTPStatusError as e:
            return {"error": f"HTTP error occurred: {e}"}
        except Exception as e:
            return {"error": str(e)}

    def get_forecast(self, city: str = "Hanoi", days: int = 7) -> dict:
        forecast_url = "https://api.open-meteo.com/v1/forecast"
        headers = {"User-Agent": "AutoEvolveBot/1.0"}
        timeout = 15.0

        try:
            try:
                forecast_days = max(1, min(int(days or 7), 16))
            except (TypeError, ValueError):
                forecast_days = 7

            geo = self._geocode(city or "Hanoi")
            if not geo:
                return {"error": f"City '{city}' not found."}

            params = {
                "latitude": geo["latitude"],
                "longitude": geo["longitude"],
                "timezone": "auto",
                "forecast_days": forecast_days,
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day",
                "hourly": "temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset",
                "format": "json",
            }
            response = httpx.get(forecast_url, params=params, headers=headers, timeout=timeout)
            response.raise_for_status()
            raw = response.json()

            cur_raw = raw.get("current") or {}
            hourly_raw = raw.get("hourly") or {}
            daily_raw = raw.get("daily") or {}

            h_times = hourly_raw.get("time") or []
            h_temps = hourly_raw.get("temperature_2m") or []
            h_hums = hourly_raw.get("relative_humidity_2m") or []
            h_pops = hourly_raw.get("precipitation_probability") or []
            h_codes = hourly_raw.get("weather_code") or []
            h_winds = hourly_raw.get("wind_speed_10m") or []

            cur_time = str(cur_raw.get("time") or "")
            start_idx = 0
            if cur_time:
                prefix = cur_time[:13]
                for idx, ts in enumerate(h_times):
                    if str(ts).startswith(prefix) or str(ts) >= cur_time:
                        start_idx = idx
                        break

            hourly_24h = []
            for idx in range(start_idx, min(start_idx + 24, len(h_times))):
                hourly_24h.append({
                    "time": h_times[idx],
                    "temp_c": h_temps[idx] if idx < len(h_temps) else None,
                    "humidity_pct": h_hums[idx] if idx < len(h_hums) else None,
                    "precip_prob": h_pops[idx] if idx < len(h_pops) else None,
                    "weather_code": h_codes[idx] if idx < len(h_codes) else None,
                    "wind_kmh": h_winds[idx] if idx < len(h_winds) else None,
                })

            d_dates = daily_raw.get("time") or []
            d_codes = daily_raw.get("weather_code") or []
            d_tmax = daily_raw.get("temperature_2m_max") or []
            d_tmin = daily_raw.get("temperature_2m_min") or []
            d_pop = daily_raw.get("precipitation_probability_max") or []
            d_wind = daily_raw.get("wind_speed_10m_max") or []
            d_sunrise = daily_raw.get("sunrise") or []
            d_sunset = daily_raw.get("sunset") or []

            daily = []
            for idx, dt in enumerate(d_dates):
                daily.append({
                    "date": dt,
                    "weather_code": d_codes[idx] if idx < len(d_codes) else None,
                    "temp_max": d_tmax[idx] if idx < len(d_tmax) else None,
                    "temp_min": d_tmin[idx] if idx < len(d_tmin) else None,
                    "precip_prob_max": d_pop[idx] if idx < len(d_pop) else None,
                    "wind_max_kmh": d_wind[idx] if idx < len(d_wind) else None,
                    "sunrise": d_sunrise[idx] if idx < len(d_sunrise) else None,
                    "sunset": d_sunset[idx] if idx < len(d_sunset) else None,
                })

            return {
                "city": geo.get("name") or city,
                "country": geo.get("country") or "",
                "latitude": raw.get("latitude", geo["latitude"]),
                "longitude": raw.get("longitude", geo["longitude"]),
                "timezone": raw.get("timezone") or "auto",
                "current": {
                    "time": cur_time,
                    "temp_c": cur_raw.get("temperature_2m"),
                    "apparent_temp_c": cur_raw.get("apparent_temperature"),
                    "humidity_pct": cur_raw.get("relative_humidity_2m"),
                    "precip_mm": cur_raw.get("precipitation"),
                    "weather_code": cur_raw.get("weather_code"),
                    "wind_kmh": cur_raw.get("wind_speed_10m"),
                    "is_day": bool(cur_raw.get("is_day", 1)),
                },
                "hourly_24h": hourly_24h,
                "daily": daily,
            }
        except httpx.HTTPStatusError as e:
            return {"error": f"HTTP error occurred: {e}"}
        except Exception as e:
            return {"error": str(e)}