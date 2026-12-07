"""Vietnamese Lunar-Solar Calendar & Holiday Utility (Ho Ngoc Duc algorithm, UTC+7)."""

from __future__ import annotations

import calendar
import math
from datetime import date as dt_date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple


CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"]
CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"]
ZODIAC_VI = [
    "Chuột", "Trâu", "Hổ", "Mèo", "Rồng", "Rắn",
    "Ngựa", "Dê", "Khỉ", "Gà", "Chó", "Lợn",
]
WEEKDAYS_VI = [
    "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật",
]

VN_SOLAR_HOLIDAYS: Dict[Tuple[int, int], str] = {
    (1, 1): "Tết Dương lịch",
    (14, 2): "Lễ Tình nhân (Valentine)",
    (8, 3): "Quốc tế Phụ nữ",
    (30, 4): "Ngày Giải phóng miền Nam",
    (1, 5): "Quốc tế Lao động",
    (19, 5): "Ngày sinh Chủ tịch Hồ Chí Minh",
    (1, 6): "Quốc tế Thiếu nhi",
    (2, 9): "Quốc khánh Việt Nam",
    (20, 10): "Ngày Phụ nữ Việt Nam",
    (20, 11): "Ngày Nhà giáo Việt Nam",
    (25, 12): "Lễ Giáng sinh",
}

VN_LUNAR_HOLIDAYS: Dict[Tuple[int, int], str] = {
    (1, 1): "Mùng 1 Tết Nguyên Đán",
    (2, 1): "Mùng 2 Tết Nguyên Đán",
    (3, 1): "Mùng 3 Tết Nguyên Đán",
    (15, 1): "Tết Nguyên Tiêu (Rằm tháng Giêng)",
    (10, 3): "Giỗ Tổ Hùng Vương",
    (5, 5): "Tết Đoan Ngọ",
    (15, 7): "Lễ Vu Lan (Rằm tháng 7)",
    (15, 8): "Tết Trung Thu",
    (23, 12): "Ông Công Ông Táo",
}


class VnCalendarUtility:
    """Offline astronomical Vietnamese Solar/Lunar Calendar converter & holiday calculator."""

    TZ_OFFSET_HOURS = 7.0

    @staticmethod
    def _jd_from_date(dd: int, mm: int, yy: int) -> int:
        a = (14 - mm) // 12
        y = yy + 4800 - a
        m = mm + 12 * a - 3
        jd = dd + (153 * m + 2) // 5 + 365 * y + y // 4 - y // 100 + y // 400 - 32045
        if jd < 2299161:
            jd = dd + (153 * m + 2) // 5 + 365 * y + y // 4 - 32083
        return jd

    @staticmethod
    def _jd_to_date(jd: int) -> Tuple[int, int, int]:
        if jd > 2299160:
            a = jd + 32044
            b = (4 * a + 3) // 146097
            c = a - (146097 * b) // 4
        else:
            b = 0
            c = jd + 32082
        d = (4 * c + 3) // 1461
        e = c - (1461 * d) // 4
        m = (5 * e + 2) // 153
        day = e - (153 * m + 2) // 5 + 1
        month = m + 3 - 12 * (m // 10)
        year = b * 100 + d - 4800 + m // 10
        return day, month, year

    @staticmethod
    def _new_moon(k: int) -> float:
        t = k / 1236.85
        t2 = t * t
        t3 = t2 * t
        dr = math.pi / 180.0
        jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
        jd1 += 0.00033 * math.sin((166.56 + 132.87 * t - 0.009173 * t2) * dr)
        m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3
        mpr = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3
        f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3
        c1 = (0.1734 - 0.000393 * t) * math.sin(m * dr) + 0.0021 * math.sin(2 * dr * m)
        c1 = c1 - 0.4068 * math.sin(mpr * dr) + 0.0161 * math.sin(dr * 2 * mpr)
        c1 = c1 - 0.0004 * math.sin(dr * 3 * mpr)
        c1 = c1 + 0.0104 * math.sin(dr * 2 * f) - 0.0051 * math.sin(dr * (m + mpr))
        c1 = c1 - 0.0074 * math.sin(dr * (m - mpr)) + 0.0004 * math.sin(dr * (2 * f + m))
        c1 = c1 - 0.0004 * math.sin(dr * (2 * f - m)) - 0.0006 * math.sin(dr * (2 * f + mpr))
        c1 = c1 + 0.0010 * math.sin(dr * (2 * f - mpr)) + 0.0005 * math.sin(dr * (2 * mpr + m))
        if t < -11:
            deltat = 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
        else:
            deltat = -0.000278 + 0.000265 * t + 0.000262 * t2
        return jd1 + c1 - deltat

    def _get_new_moon_day(self, k: int) -> int:
        return int(math.floor(self._new_moon(k) + 0.5 + self.TZ_OFFSET_HOURS / 24.0))

    @staticmethod
    def _sun_longitude(jdn: float) -> float:
        t = (jdn - 2451545.0) / 36525.0
        t2 = t * t
        dr = math.pi / 180.0
        m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2
        l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2
        dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * math.sin(dr * m)
        dl += (0.019993 - 0.000101 * t) * math.sin(dr * 2 * m) + 0.000290 * math.sin(dr * 3 * m)
        l = (l0 + dl) * dr
        l = l - math.pi * 2 * math.floor(l / (math.pi * 2))
        return l

    def _get_sun_longitude(self, day_number: int) -> int:
        return int(math.floor(self._sun_longitude(day_number - 0.5 - self.TZ_OFFSET_HOURS / 24.0) / math.pi * 6))

    def _get_lunar_month11(self, yy: int) -> int:
        off = self._jd_from_date(31, 12, yy) - 2415021
        k = int(math.floor(off / 29.530588853))
        nm = self._get_new_moon_day(k)
        sun_long = self._get_sun_longitude(nm)
        if sun_long >= 9:
            nm = self._get_new_moon_day(k - 1)
        return nm

    def _get_leap_month_offset(self, a11: int) -> int:
        k = int(math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5))
        last = 0
        i = 1
        arc = self._get_sun_longitude(self._get_new_moon_day(k + i))
        while True:
            last = arc
            i += 1
            arc = self._get_sun_longitude(self._get_new_moon_day(k + i))
            if arc == last or i >= 14:
                break
        return i - 1

    def _convert_solar_to_lunar(self, dd: int, mm: int, yy: int) -> Tuple[int, int, int, bool]:
        day_number = self._jd_from_date(dd, mm, yy)
        k = int(math.floor((day_number - 2415021.076998695) / 29.530588853))
        month_start = self._get_new_moon_day(k + 1)
        if month_start > day_number:
            month_start = self._get_new_moon_day(k)
        a11 = self._get_lunar_month11(yy)
        b11 = a11
        if a11 >= month_start:
            lunar_year = yy
            a11 = self._get_lunar_month11(yy - 1)
        else:
            lunar_year = yy + 1
            b11 = self._get_lunar_month11(yy + 1)
        lunar_day = day_number - month_start + 1
        diff = int(math.floor((month_start - a11) / 29.0))
        lunar_leap = False
        lunar_month = diff + 11
        if b11 - a11 > 365:
            leap_month_diff = self._get_leap_month_offset(a11)
            if diff >= leap_month_diff:
                lunar_month = diff + 10
                if diff == leap_month_diff:
                    lunar_leap = True
        if lunar_month > 12:
            lunar_month -= 12
        if lunar_month >= 11 and diff < 4:
            lunar_year -= 1
        return lunar_day, lunar_month, lunar_year, lunar_leap

    def _convert_lunar_to_solar(
        self, lunar_day: int, lunar_month: int, lunar_year: int, lunar_leap: bool = False
    ) -> Optional[Tuple[int, int, int]]:
        if lunar_month < 11:
            a11 = self._get_lunar_month11(lunar_year - 1)
            b11 = self._get_lunar_month11(lunar_year)
        else:
            a11 = self._get_lunar_month11(lunar_year)
            b11 = self._get_lunar_month11(lunar_year + 1)
        k = int(math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853))
        off = lunar_month - 11
        if off < 0:
            off += 12
        if b11 - a11 > 365:
            leap_off = self._get_leap_month_offset(a11)
            leap_month = leap_off - 2
            if leap_month < 0:
                leap_month += 12
            if lunar_leap and lunar_month != leap_month:
                return None
            if lunar_leap or off >= leap_off:
                off += 1
        month_start = self._get_new_moon_day(k + off)
        return self._jd_to_date(month_start + lunar_day - 1)

    @staticmethod
    def _can_chi_year(lunar_year: int) -> Tuple[str, str]:
        can = CAN[(lunar_year + 6) % 10]
        chi_idx = (lunar_year + 8) % 12
        return f"{can} {CHI[chi_idx]}", ZODIAC_VI[chi_idx]

    @staticmethod
    def _can_chi_month(lunar_month: int, lunar_year: int) -> str:
        can_idx = ((lunar_year * 12 + lunar_month + 3) % 10)
        chi_idx = (lunar_month + 1) % 12
        return f"{CAN[can_idx]} {CHI[chi_idx]}"

    def _can_chi_day(self, jd: int) -> str:
        return f"{CAN[(jd + 9) % 10]} {CHI[(jd + 1) % 12]}"

    @staticmethod
    def _today_vn() -> dt_date:
        return datetime.now(timezone(timedelta(hours=7))).date()

    def _format_day_record(self, d: dt_date) -> Dict[str, Any]:
        ld, lm, ly, is_leap = self._convert_solar_to_lunar(d.day, d.month, d.year)
        jd = self._jd_from_date(d.day, d.month, d.year)
        cc_year, zodiac = self._can_chi_year(ly)
        holiday_parts: List[str] = []
        if (d.day, d.month) in VN_SOLAR_HOLIDAYS:
            holiday_parts.append(VN_SOLAR_HOLIDAYS[(d.day, d.month)])
        if not is_leap and (ld, lm) in VN_LUNAR_HOLIDAYS:
            holiday_parts.append(VN_LUNAR_HOLIDAYS[(ld, lm)])
        return {
            "solar_date": d.isoformat(),
            "solar_day": d.day,
            "solar_month": d.month,
            "solar_year": d.year,
            "weekday_vi": WEEKDAYS_VI[d.weekday()],
            "lunar_day": ld,
            "lunar_month": lm,
            "lunar_year": ly,
            "is_leap_month": is_leap,
            "lunar_label": f"{ld:02d}/{lm:02d}{' (Nhuan)' if is_leap else ''}",
            "can_chi_year": cc_year,
            "can_chi_month": self._can_chi_month(lm, ly),
            "can_chi_day": self._can_chi_day(jd),
            "zodiac_animal": zodiac,
            "holiday_name": " | ".join(holiday_parts) if holiday_parts else "",
        }

    def solar_to_lunar(self, date: Optional[str] = None) -> Dict[str, Any]:
        """Convert solar YYYY-MM-DD date (defaults to today UTC+7) to Vietnamese Lunar info."""
        try:
            if not date or not str(date).strip():
                target = self._today_vn()
            else:
                target = dt_date.fromisoformat(str(date).strip())
        except Exception:
            return {"ok": False, "error": "Invalid solar date format; expected YYYY-MM-DD."}

        rec = self._format_day_record(target)
        return {"ok": True, **rec}

    def lunar_to_solar(
        self,
        lunar_day: int = 1,
        lunar_month: int = 1,
        lunar_year: Optional[int] = None,
        is_leap_month: bool = False,
    ) -> Dict[str, Any]:
        """Convert Vietnamese Lunar date (day, month, year) to Solar YYYY-MM-DD."""
        yr = int(lunar_year) if lunar_year is not None else self._today_vn().year
        try:
            d = int(lunar_day)
            m = int(lunar_month)
        except Exception:
            return {"ok": False, "error": "Invalid lunar day or month."}
        if not (1 <= d <= 30) or not (1 <= m <= 12) or not (1900 <= yr <= 2100):
            return {"ok": False, "error": "Lunar date out of supported range (1900-2100)."}

        conv = self._convert_lunar_to_solar(d, m, yr, bool(is_leap_month))
        if conv is None:
            return {"ok": False, "error": "Requested leap lunar month does not exist in that year."}
        sd, sm, sy = conv
        try:
            solar_obj = dt_date(sy, sm, sd)
        except ValueError as exc:
            return {"ok": False, "error": f"Converted date invalid: {exc}"}
        rec = self._format_day_record(solar_obj)
        if rec["lunar_day"] != d or rec["lunar_month"] != m or rec["lunar_year"] != yr:
            return {"ok": False, "error": "Lunar day exceeds actual days in that lunar month."}
        return {"ok": True, **rec}

    def get_vn_holidays(self, year: Optional[int] = None) -> Dict[str, Any]:
        """Get Vietnamese Solar & Lunar holidays for a given solar year with countdown days."""
        today = self._today_vn()
        yr = int(year) if year is not None else today.year
        items: List[Dict[str, Any]] = []

        for (day_s, mon_s), name in VN_SOLAR_HOLIDAYS.items():
            d = dt_date(yr, mon_s, day_s)
            rec = self._format_day_record(d)
            items.append(
                {
                    "name": name,
                    "type": "solar",
                    "solar_date": d.isoformat(),
                    "weekday_vi": rec["weekday_vi"],
                    "lunar_label": rec["lunar_label"],
                    "days_until": (d - today).days,
                }
            )

        for (ld, lm), name in VN_LUNAR_HOLIDAYS.items():
            for cand_ly in (yr - 1, yr, yr + 1):
                conv = self._convert_lunar_to_solar(ld, lm, cand_ly, False)
                if conv is None:
                    continue
                sd, sm, sy = conv
                if sy == yr:
                    d = dt_date(sy, sm, sd)
                    items.append(
                        {
                            "name": name,
                            "type": "lunar",
                            "solar_date": d.isoformat(),
                            "weekday_vi": WEEKDAYS_VI[d.weekday()],
                            "lunar_label": f"{ld:02d}/{lm:02d} AL",
                            "days_until": (d - today).days,
                        }
                    )

        items.sort(key=lambda x: (x["solar_date"], x["type"]))
        return {
            "ok": True,
            "year": yr,
            "today": today.isoformat(),
            "count": len(items),
            "holidays": items,
        }

    def get_calendar_month(
        self, year: Optional[int] = None, month: Optional[int] = None
    ) -> Dict[str, Any]:
        """Get full solar + lunar calendar grid data and holidays for a target month."""
        today = self._today_vn()
        yr = int(year) if year is not None else today.year
        mon = int(month) if month is not None else today.month
        if not (1 <= mon <= 12) or not (1900 <= yr <= 2100):
            return {"ok": False, "error": "Year or month out of supported range."}

        first_weekday, num_days = calendar.monthrange(yr, mon)
        days: List[Dict[str, Any]] = []
        month_holidays: List[Dict[str, Any]] = []
        for day_num in range(1, num_days + 1):
            d = dt_date(yr, mon, day_num)
            rec = self._format_day_record(d)
            rec["is_today"] = (d == today)
            days.append(rec)
            if rec["holiday_name"]:
                month_holidays.append(
                    {
                        "solar_date": rec["solar_date"],
                        "lunar_label": rec["lunar_label"],
                        "name": rec["holiday_name"],
                    }
                )

        today_info = self._format_day_record(today)
        holidays_all = self.get_vn_holidays(yr).get("holidays", [])
        upcoming = [h for h in holidays_all if h["days_until"] >= 0][:6]

        return {
            "ok": True,
            "year": yr,
            "month": mon,
            "first_weekday_mon0": first_weekday,
            "num_days": num_days,
            "today": today_info,
            "days": days,
            "month_holidays": month_holidays,
            "upcoming_holidays": upcoming,
        }
