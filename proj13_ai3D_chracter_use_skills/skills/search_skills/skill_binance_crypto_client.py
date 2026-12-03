import json
from datetime import datetime, timezone
from typing import Dict, List
import httpx


class BinanceCryptoClient:
    """Live cryptocurrency prices, 24h market overview, and hourly/daily klines from Binance public API."""

    def __init__(self) -> None:
        self.headers = {"User-Agent": "AutoEvolveBot/1.0"}

    def get_crypto_price(self, symbol: str) -> float:
        symbol = (symbol or "BTCUSDT").replace("/", "").strip().upper()
        url = f"https://api.binance.com/api/v3/ticker/price?symbol={symbol}"
        response = httpx.get(url, timeout=15.0, follow_redirects=True, headers=self.headers)

        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch price for {symbol}: {response.status_code} - {response.text}")

        data = response.json()
        if "price" not in data:
            raise RuntimeError(f"Unexpected response format for {symbol}: {response.text}")

        return float(data["price"])

    def get_market_overview(
        self,
        symbols: str = "BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT,XRPUSDT",
    ) -> List[Dict]:
        """Fetch live 24h ticker stats (price, % change, high, low, volume) for multiple symbols."""
        if isinstance(symbols, list):
            sym_list = [str(s).replace("/", "").strip().upper() for s in symbols if str(s).strip()]
        else:
            sym_list = [s.replace("/", "").strip().upper() for s in str(symbols or "").split(",") if s.strip()]
        if not sym_list:
            sym_list = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"]

        url = "https://api.binance.com/api/v3/ticker/24hr"
        response = httpx.get(
            url,
            params={"symbols": json.dumps(sym_list, separators=(",", ":"))},
            timeout=15.0,
            follow_redirects=True,
            headers=self.headers,
        )
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch 24h market overview: {response.status_code} - {response.text[:200]}")

        rows = response.json()
        out: List[Dict] = []
        for item in rows:
            out.append({
                "symbol": item.get("symbol", ""),
                "price_usd": float(item.get("lastPrice", 0.0)),
                "change_24h_pct": float(item.get("priceChangePercent", 0.0)),
                "high_24h": float(item.get("highPrice", 0.0)),
                "low_24h": float(item.get("lowPrice", 0.0)),
                "volume_24h": float(item.get("volume", 0.0)),
                "quote_volume_usdt": float(item.get("quoteVolume", 0.0)),
            })
        return out

    def get_klines(
        self,
        symbol: str = "BTCUSDT",
        interval: str = "1h",
        limit: int = 24,
    ) -> List[Dict]:
        """Fetch OHLCV kline candles for charting (intervals: 15m, 1h, 4h, 1d)."""
        sym = (symbol or "BTCUSDT").replace("/", "").strip().upper()
        allowed_intervals = {"5m", "15m", "30m", "1h", "4h", "1d"}
        iv = interval if interval in allowed_intervals else "1h"
        lim = max(5, min(int(limit or 24), 100))

        url = "https://api.binance.com/api/v3/klines"
        response = httpx.get(
            url,
            params={"symbol": sym, "interval": iv, "limit": lim},
            timeout=15.0,
            follow_redirects=True,
            headers=self.headers,
        )
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch klines for {sym}: {response.status_code} - {response.text[:200]}")

        raw = response.json()
        candles: List[Dict] = []
        for c in raw:
            ts_ms = int(c[0])
            dt = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc)
            label = dt.strftime("%m-%d") if iv == "1d" else dt.strftime("%H:%M")
            candles.append({
                "time": dt.strftime("%Y-%m-%d %H:%M UTC"),
                "label": label,
                "open": float(c[1]),
                "high": float(c[2]),
                "low": float(c[3]),
                "close": float(c[4]),
                "volume": float(c[5]),
            })
        return candles
