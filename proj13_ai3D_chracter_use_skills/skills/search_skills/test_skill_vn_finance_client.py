from types import SimpleNamespace
import httpx
import pytest

from skill_vn_finance_client import VnFinanceClient


SJC_SAMPLE_XML = """<?xml version="1.0" encoding="utf-8"?>
<root>
  <title>SJC Gold</title>
  <ratelist updated="07/12/2026 09:00:00" unit="trieu dong/luong">
    <city name="Ho Chi Minh">
      <item buy="82.500" sell="85.000" type="Vang SJC 1L, 10L, 1KG" />
      <item buy="82.400" sell="84.200" type="Nhan SJC 99,99 1 chi" />
    </city>
    <city name="Ha Noi">
      <item buy="82.500" sell="85.020" type="Vang SJC 1L - 10L" />
    </city>
  </ratelist>
</root>
"""

VCB_SAMPLE_XML = """<?xml version="1.0" encoding="utf-8"?>
<ExrateList>
  <DateTime>12/7/2026 9:15:00 AM</DateTime>
  <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,150.00" Transfer="25,180.00" Sell="25,480.00" />
  <Exrate CurrencyCode="EUR" CurrencyName="EURO" Buy="26,500.00" Transfer="26,580.00" Sell="27,900.00" />
  <Exrate CurrencyCode="JPY" CurrencyName="YEN" Buy="162.10" Transfer="163.70" Sell="172.40" />
</ExrateList>
"""


def test_get_gold_prices_success(monkeypatch):
    client = VnFinanceClient()
    monkeypatch.setattr(client, "_get_text", lambda url: SJC_SAMPLE_XML)

    res = client.get_gold_prices()
    assert res["ok"] is True
    assert res["source"] == "SJC"
    assert res["updated_at"] == "07/12/2026 09:00:00"
    assert res["count"] == 3
    assert res["items"][0]["city"] == "Ho Chi Minh"
    assert res["items"][0]["buy"] == 82.5
    assert res["items"][0]["sell"] == 85.0
    assert res["items"][0]["spread"] == 2.5

    hn = client.get_gold_prices(city="Ha Noi")
    assert hn["count"] == 1
    assert hn["items"][0]["sell"] == 85.02


def test_get_vcb_exchange_rates_success(monkeypatch):
    client = VnFinanceClient()
    monkeypatch.setattr(client, "_get_text", lambda url: VCB_SAMPLE_XML)

    res = client.get_vcb_exchange_rates(["USD", "JPY"])
    assert res["ok"] is True
    assert res["base"] == "VND"
    assert res["count"] == 2
    assert res["rates"][0]["code"] == "USD"
    assert res["rates"][0]["buy_transfer"] == 25180.0
    assert res["rates"][1]["code"] == "JPY"


def test_get_vn_stock_quote_success(monkeypatch):
    client = VnFinanceClient()

    def fake_json(url: str):
        assert "FPT.VN" in url or "VCB.VN" in url
        return {
            "chart": {
                "result": [
                    {
                        "meta": {
                            "shortName": "FPT Corp",
                            "currency": "VND",
                            "regularMarketPrice": 142500,
                            "chartPreviousClose": 140000,
                        },
                        "indicators": {
                            "quote": [
                                {
                                    "high": [141000, 143000],
                                    "low": [139500, 140500],
                                    "volume": [1200000, 2500000],
                                }
                            ]
                        },
                    }
                ]
            }
        }

    monkeypatch.setattr(client, "_get_json", fake_json)
    res = client.get_vn_stock_quote("FPT")
    assert res["ok"] is True
    assert res["count"] == 1
    q = res["quotes"][0]
    assert q["symbol"] == "FPT"
    assert q["ticker"] == "FPT.VN"
    assert q["price"] == 142500
    assert q["change"] == 2500.0


def test_market_overview_isolates_upstream_errors(monkeypatch):
    client = VnFinanceClient()
    monkeypatch.setattr(client, "_get_text", lambda url: VCB_SAMPLE_XML if "vietcombank" in url else (_ for _ in ()).throw(RuntimeError("SJC timeout")))
    monkeypatch.setattr(client, "_get_json", lambda url: (_ for _ in ()).throw(RuntimeError("Yahoo offline")))

    res = client.get_market_overview("VCB")
    assert res["ok"] is True
    assert len(res["fx_rates"]) == 3
    assert "gold" in res["errors"]
    assert "stocks" in res["errors"]


def test_network_error_handled_cleanly(monkeypatch):
    class BoomClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def get(self, *args, **kwargs):
            raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(httpx, "Client", BoomClient)
    client = VnFinanceClient()
    res = client.get_gold_prices()
    assert res["ok"] is False
    assert "connection refused" in res["error"]
