import httpx


class OpenStreetMapApiClient:
    def get_coordinates(self, query: str) -> dict:
        base_url = "https://nominatim.openstreetmap.org/search"
        params = {
            "q": query,
            "format": "json",
            "limit": 1,
        }
        headers = {"User-Agent": "DuckAIManager/2.0"}

        response = httpx.get(base_url, params=params, timeout=15.0, follow_redirects=True, headers=headers)

        if response.status_code != 200:
            raise RuntimeError(f"HTTP error {response.status_code}: {response.text}")

        data = response.json()

        if not data:
            raise RuntimeError("No data found for the query.")

        if "lat" not in data[0] or "lon" not in data[0]:
            raise RuntimeError("Latitude or longitude not found in the response.")

        return {
            "latitude": float(data[0]["lat"]),
            "longitude": float(data[0]["lon"]),
        }

    def search_places(self, query: str, limit: int = 6) -> list[dict]:
        """Search places via OpenStreetMap Nominatim and return rich location metadata."""
        base_url = "https://nominatim.openstreetmap.org/search"
        lim = max(1, min(int(limit or 6), 15))
        params = {
            "q": (query or "Hanoi").strip(),
            "format": "json",
            "limit": lim,
        }
        headers = {"User-Agent": "DuckAIManager/2.0"}
        response = httpx.get(base_url, params=params, timeout=15.0, follow_redirects=True, headers=headers)
        if response.status_code != 200:
            raise RuntimeError(f"HTTP error {response.status_code}: {response.text}")
        rows = response.json() or []
        out = []
        for item in rows:
            if "lat" not in item or "lon" not in item:
                continue
            lat = float(item["lat"])
            lon = float(item["lon"])
            out.append({
                "name": item.get("name") or (item.get("display_name", "").split(",")[0].strip()),
                "display_name": item.get("display_name", ""),
                "latitude": lat,
                "longitude": lon,
                "type": item.get("type", ""),
                "category": item.get("class", ""),
                "importance": float(item.get("importance") or 0.0),
                "osm_url": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=14/{lat}/{lon}",
            })
        return out
