from skill_vn_calendar_utility import VnCalendarUtility


def test_known_tet_lunar_new_year_dates():
    cal = VnCalendarUtility()

    # Tet Giap Thin 2024: 2024-02-10 == 01/01/2024 Lunar
    r2024 = cal.solar_to_lunar("2024-02-10")
    assert r2024["ok"] is True
    assert (r2024["lunar_day"], r2024["lunar_month"], r2024["lunar_year"]) == (1, 1, 2024)
    assert r2024["can_chi_year"] == "Giáp Thìn"
    assert "Tết Nguyên Đán" in r2024["holiday_name"]

    # Tet At Ty 2025: 2025-01-29 == 01/01/2025 Lunar
    r2025 = cal.solar_to_lunar("2025-01-29")
    assert r2025["ok"] is True
    assert (r2025["lunar_day"], r2025["lunar_month"], r2025["lunar_year"]) == (1, 1, 2025)
    assert r2025["can_chi_year"] == "Ất Tỵ"

    # Tet Binh Ngo 2026: 2026-02-17 == 01/01/2026 Lunar
    r2026 = cal.solar_to_lunar("2026-02-17")
    assert r2026["ok"] is True
    assert (r2026["lunar_day"], r2026["lunar_month"], r2026["lunar_year"]) == (1, 1, 2026)
    assert r2026["can_chi_year"] == "Bính Ngọ"


def test_lunar_solar_roundtrip():
    cal = VnCalendarUtility()
    sol = cal.lunar_to_solar(lunar_day=15, lunar_month=8, lunar_year=2025)
    assert sol["ok"] is True
    assert sol["solar_date"] == "2025-10-06"
    assert "Trung Thu" in sol["holiday_name"]

    back = cal.solar_to_lunar(sol["solar_date"])
    assert (back["lunar_day"], back["lunar_month"], back["lunar_year"]) == (15, 8, 2025)


def test_get_vn_holidays_and_month():
    cal = VnCalendarUtility()
    h = cal.get_vn_holidays(2026)
    assert h["ok"] is True
    assert h["count"] >= 15
    dates = [item["solar_date"] for item in h["holidays"]]
    assert dates == sorted(dates)

    m = cal.get_calendar_month(year=2026, month=12)
    assert m["ok"] is True
    assert m["num_days"] == 31
    assert len(m["days"]) == 31
    assert m["days"][24]["solar_date"] == "2026-12-25"
    assert "Giáng sinh" in m["days"][24]["holiday_name"]


def test_invalid_inputs():
    cal = VnCalendarUtility()
    assert cal.solar_to_lunar("2026/12/07")["ok"] is False
    assert cal.lunar_to_solar(1, 13, 2026)["ok"] is False
    assert cal.get_calendar_month(2026, 15)["ok"] is False
