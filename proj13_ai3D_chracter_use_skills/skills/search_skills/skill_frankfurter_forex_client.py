import httpx
from typing import Dict, List, Optional


class FrankfurterForexClient:
    """Client for fetching foreign exchange rates (Frankfurter API with Open ER-API fallback for VND & 160+ currencies)."""

    def __init__(self) -> None:
        self.headers = {"User-Agent": "AutoEvolveBot/1.0"}

    def _fetch_open_er_api(self, base_currency: str) -> Dict:
        url = f"https://open.er-api.com/v6/latest/{base_currency}"
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                response = client.get(url, headers=self.headers)
        except Exception as e:
            raise RuntimeError(f"Network error: {e}") from e
        if response.status_code == 422:
            raise RuntimeError(f"Unsupported currency code for base {base_currency}: 422")
        if response.status_code != 200:
            raise RuntimeError(f"Open ER-API error: {response.status_code} - {response.text[:200]}")
        data = response.json()
        if (data.get("result") not in (None, "success")) or not isinstance(data.get("rates"), dict):
            raise RuntimeError("Invalid response from Open ER-API")
        return {
            "base": base_currency,
            "date": data.get("time_last_update_utc", ""),
            "source": "open.er-api.com",
            "rates": data["rates"],
        }

    def get_exchange_rate(self, from_currency: str, to_currency: str) -> float:
        """Get the exchange rate between two currencies (supports VND via automatic Open ER-API fallback)."""
        from_currency = (from_currency or "USD").strip().upper()
        to_currency = (to_currency or "VND").strip().upper()

        if from_currency == to_currency:
            return 1.0

        url = f"https://api.frankfurter.app/latest?from={from_currency}&to={to_currency}"
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                response = client.get(url, headers=self.headers)
            if response.status_code == 200:
                data = response.json()
                rate = (data.get("rates") or {}).get(to_currency)
                if rate is not None:
                    return float(rate)
        except Exception:
            pass

        # Fallback for VND and currencies not listed on ECB/Frankfurter
        er_data = self._fetch_open_er_api(from_currency)
        rate = er_data["rates"].get(to_currency)
        if rate is None:
            raise RuntimeError(f"Exchange rate not found for {from_currency} to {to_currency}")
        return float(rate)

    def get_rates_table(
        self,
        base_currency: str = "USD",
        targets: Optional[List[str]] = None,
    ) -> Dict:
        """Get a multi-currency exchange rate table (default: VND, EUR, JPY, GBP, KRW, CNY, SGD, AUD)."""
        base = (base_currency or "USD").strip().upper()
        default_targets = ["VND", "EUR", "JPY", "GBP", "KRW", "CNY", "SGD", "AUD"]
        if isinstance(targets, str):
            target_list = [x.strip().upper() for x in targets.split(",") if x.strip()]
        elif isinstance(targets, list) and targets:
            target_list = [str(x).strip().upper() for x in targets if str(x).strip()]
        else:
            target_list = default_targets

        er_data = self._fetch_open_er_api(base)
        all_rates = er_data["rates"]
        filtered = {code: float(all_rates[code]) for code in target_list if code in all_rates}
        return {
            "base": base,
            "date": er_data["date"],
            "source": er_data["source"],
            "rates": filtered,
        }
