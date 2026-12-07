"""Client for Vietnamese financial market data (SJC Gold, Vietcombank FX, VN stocks)."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional

import httpx


class VnFinanceClient:
    """Fetch live Vietnam gold prices (SJC), Vietcombank FX rates, and VN stock quotes."""

    def __init__(self) -> None:
        self.headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            "Accept": "application/xml, application/json, text/xml, */*",
        }

    def _get_text(self, url: str) -> str:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        return resp.text

    def _get_json(self, url: str) -> Dict[str, Any]:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        try:
            data = resp.json()
        except Exception as exc:
            raise RuntimeError(f"Invalid JSON from {url}: {exc}") from exc
        if not isinstance(data, dict):
            raise RuntimeError(f"Unexpected JSON root type from {url}")
        return data

    @staticmethod
    def _parse_number(raw: Optional[str]) -> Optional[float]:
        if raw is None:
            return None
        cleaned = str(raw).strip().replace(",", "").replace(" ", "")
        if not cleaned or cleaned in ("-", "N/A", "null"):
            return None
        try:
            return float(cleaned)
        except ValueError:
            return None

    def get_gold_prices(self, city: str = "") -> Dict[str, Any]:
        """Get live SJC gold prices in VND from sjc.com.vn XML feed."""
        url = "https://sjc.com.vn/xml/tygiavang.xml"
        try:
            xml_text = self._get_text(url)
            root = ET.fromstring(xml_text.strip().lstrip("\ufeff"))
        except Exception as exc:
            return {"ok": False, "source": "SJC", "error": str(exc), "items": []}

        ratelist = root.find(".//ratelist")
        updated_at = ratelist.attrib.get("updated", "") if ratelist is not None else ""
        unit = ratelist.attrib.get("unit", "VND") if ratelist is not None else "VND"
        city_filter = (city or "").strip().lower()

        items: List[Dict[str, Any]] = []
        for city_el in root.findall(".//city"):
            city_name = (city_el.attrib.get("name") or "").strip()
            if city_filter and city_filter not in city_name.lower():
                continue
            for item_el in city_el.findall("./item"):
                gtype = (item_el.attrib.get("type") or "").strip()
                buy = self._parse_number(item_el.attrib.get("buy"))
                sell = self._parse_number(item_el.attrib.get("sell"))
                items.append(
                    {
                        "city": city_name,
                        "type": gtype,
                        "buy": buy,
                        "sell": sell,
                        "spread": round(sell - buy, 3) if (buy is not None and sell is not None) else None,
                    }
                )

        if not items:
            return {
                "ok": False,
                "source": "SJC",
                "error": "No gold price items found in SJC XML response.",
                "items": [],
            }

        return {
            "ok": True,
            "source": "SJC",
            "updated_at": updated_at,
            "unit": unit,
            "count": len(items),
            "items": items,
        }

    def get_vcb_exchange_rates(self, currencies: Optional[List[str]] = None) -> Dict[str, Any]:
        """Get live Vietcombank foreign exchange rates in VND from VCB XML feed."""
        url = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
        try:
            xml_text = self._get_text(url)
            root = ET.fromstring(xml_text.strip().lstrip("\ufeff"))
        except Exception as exc:
            return {"ok": False, "source": "Vietcombank", "error": str(exc), "rates": []}

        dt_el = root.find(".//DateTime")
        updated_at = (dt_el.text or "").strip() if dt_el is not None else ""

        wanted: Optional[set[str]] = None
        if isinstance(currencies, str) and currencies.strip():
            wanted = {c.strip().upper() for c in currencies.split(",") if c.strip()}
        elif isinstance(currencies, list) and currencies:
            wanted = {str(c).strip().upper() for c in currencies if str(c).strip()}

        rates: List[Dict[str, Any]] = []
        for node in root.findall(".//Exrate"):
            code = (node.attrib.get("CurrencyCode") or "").strip().upper()
            if not code:
                continue
            if wanted is not None and code not in wanted:
                continue
            rates.append(
                {
                    "code": code,
                    "name": (node.attrib.get("CurrencyName") or "").strip(),
                    "buy_cash": self._parse_number(node.attrib.get("Buy")),
                    "buy_transfer": self._parse_number(node.attrib.get("Transfer")),
                    "sell": self._parse_number(node.attrib.get("Sell")),
                }
            )

        if not rates:
            return {
                "ok": False,
                "source": "Vietcombank",
                "error": "No matching currency codes in Vietcombank XML.",
                "rates": [],
            }

        return {
            "ok": True,
            "source": "Vietcombank",
            "updated_at": updated_at,
            "base": "VND",
            "count": len(rates),
            "rates": rates,
        }

    def get_vn_stock_quote(self, symbols: str = "VCB,FPT,VNM,HPG,VIC") -> Dict[str, Any]:
        """Get Vietnam stock or index quotes (e.g. VCB, FPT, VNM, ^VNINDEX) via Yahoo Finance."""
        raw_list = (
            [s.strip().upper() for s in symbols.split(",") if s.strip()]
            if isinstance(symbols, str)
            else [str(s).strip().upper() for s in (symbols or []) if str(s).strip()]
        )
        if not raw_list:
            raw_list = ["VCB", "FPT", "VNM", "HPG", "VIC"]
        raw_list = raw_list[:10]

        quotes: List[Dict[str, Any]] = []
        errors: Dict[str, str] = {}
        for sym in raw_list:
            yahoo_sym = sym if (sym.startswith("^") or sym.endswith(".VN")) else f"{sym}.VN"
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{yahoo_sym}?interval=1d&range=5d"
            try:
                payload = self._get_json(url)
                results = ((payload.get("chart") or {}).get("result")) or []
                if not results:
                    err_info = (payload.get("chart") or {}).get("error") or {}
                    errors[sym] = str(err_info.get("description") or "Empty chart result")
                    continue
                first = results[0]
                meta = first.get("meta") or {}
                price = meta.get("regularMarketPrice")
                prev_close = meta.get("chartPreviousClose") or meta.get("previousClose")
                change = None
                change_pct = None
                if isinstance(price, (int, float)) and isinstance(prev_close, (int, float)) and prev_close:
                    change = round(float(price) - float(prev_close), 2)
                    change_pct = round((change / float(prev_close)) * 100.0, 2)
                ind_quote = (((first.get("indicators") or {}).get("quote")) or [{}])[0]
                vols = [v for v in (ind_quote.get("volume") or []) if isinstance(v, (int, float))]
                highs = [h for h in (ind_quote.get("high") or []) if isinstance(h, (int, float))]
                lows = [l for l in (ind_quote.get("low") or []) if isinstance(l, (int, float))]
                quotes.append(
                    {
                        "symbol": sym,
                        "ticker": yahoo_sym,
                        "name": meta.get("shortName") or meta.get("longName") or sym,
                        "currency": meta.get("currency") or "VND",
                        "price": price,
                        "prev_close": prev_close,
                        "change": change,
                        "change_pct": change_pct,
                        "high": highs[-1] if highs else meta.get("regularMarketDayHigh"),
                        "low": lows[-1] if lows else meta.get("regularMarketDayLow"),
                        "volume": vols[-1] if vols else meta.get("regularMarketVolume"),
                    }
                )
            except Exception as exc:
                errors[sym] = str(exc)

        if not quotes:
            return {
                "ok": False,
                "source": "Yahoo Finance VN",
                "error": "; ".join(f"{k}: {v}" for k, v in errors.items()) or "No stock quotes fetched",
                "quotes": [],
            }

        return {
            "ok": True,
            "source": "Yahoo Finance VN",
            "count": len(quotes),
            "quotes": quotes,
            "errors": errors,
        }

    def get_market_overview(self, symbols: str = "VCB,FPT,VNM,HPG") -> Dict[str, Any]:
        """Get combined Vietnam market snapshot: SJC gold, Vietcombank FX, and VN stocks."""
        gold = self.get_gold_prices()
        fx = self.get_vcb_exchange_rates(["USD", "EUR", "JPY", "GBP", "KRW", "CNY", "SGD", "AUD"])
        stocks = self.get_vn_stock_quote(symbols)

        errors: Dict[str, str] = {}
        if not gold.get("ok"):
            errors["gold"] = str(gold.get("error") or "Gold feed unavailable")
        if not fx.get("ok"):
            errors["fx"] = str(fx.get("error") or "VCB FX feed unavailable")
        if not stocks.get("ok"):
            errors["stocks"] = str(stocks.get("error") or "Stock feed unavailable")

        any_ok = bool(gold.get("ok") or fx.get("ok") or stocks.get("ok"))
        return {
            "ok": any_ok,
            "gold": gold.get("items", [])[:8],
            "gold_updated": gold.get("updated_at", ""),
            "fx_rates": fx.get("rates", []),
            "fx_updated": fx.get("updated_at", ""),
            "stocks": stocks.get("quotes", []),
            "errors": errors,
        }
