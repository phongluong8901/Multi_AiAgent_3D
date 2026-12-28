/**
 * Exact Vietnamese Astronomical Lunar Calendar Engine (Ho Ngoc Duc algorithm, UTC+7).
 * Computes Solar <-> Lunar dates, Leap Months, Can Chi (Year / Month / Day),
 * 24 Solar Terms (Tiet Khi), Auspicious Hours (Gio Hoang Dao), ISO Week numbers,
 * and Vietnamese Solar & Lunar holidays.
 */

const PI = Math.PI;
const VN_TZ = 7;

export const THIEN_CAN = [
  'Giáp',
  'Ất',
  'Bính',
  'Đinh',
  'Mậu',
  'Kỷ',
  'Canh',
  'Tân',
  'Nhâm',
  'Quý',
] as const;

export const DIA_CHI = [
  'Tý',
  'Sửu',
  'Dần',
  'Mão',
  'Thìn',
  'Tỵ',
  'Ngọ',
  'Mùi',
  'Thân',
  'Dậu',
  'Tuất',
  'Hợi',
] as const;

export const ZODIAC_VI = [
  'Chuột (Tý)',
  'Trâu (Sửu)',
  'Hổ (Dần)',
  'Mèo (Mão)',
  'Rồng (Thìn)',
  'Rắn (Tỵ)',
  'Ngựa (Ngọ)',
  'Dê (Mùi)',
  'Khỉ (Thân)',
  'Gà (Dậu)',
  'Chó (Tuất)',
  'Lợn (Hợi)',
] as const;

export const WEEKDAY_NAMES_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

export const WEEKDAY_SHORT_MON_FIRST = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

const TIET_KHI_VI = [
  'Xuân phân',
  'Thanh minh',
  'Cốc vũ',
  'Lập hạ',
  'Tiểu mãn',
  'Mang chủng',
  'Hạ chí',
  'Tiểu thử',
  'Đại thử',
  'Lập thu',
  'Xử thử',
  'Bạch lộ',
  'Thu phân',
  'Hàn lộ',
  'Sương giáng',
  'Lập đông',
  'Tiểu tuyết',
  'Đại tuyết',
  'Đông chí',
  'Tiểu hàn',
  'Đại hàn',
  'Lập xuân',
  'Vũ thủy',
  'Kinh trập',
] as const;

const GIO_CHI_RANGES = [
  'Tý (23-1h)',
  'Sửu (1-3h)',
  'Dần (3-5h)',
  'Mão (5-7h)',
  'Thìn (7-9h)',
  'Tỵ (9-11h)',
  'Ngọ (11-13h)',
  'Mùi (13-15h)',
  'Thân (15-17h)',
  'Dậu (17-19h)',
  'Tuất (19-21h)',
  'Hợi (21-23h)',
] as const;

// Auspicious hour indices by day Dia Chi group (index % 6)
const HOANG_DAO_BY_CHI_MOD6: ReadonlyArray<readonly number[]> = [
  [0, 1, 3, 6, 8, 9], // Tý, Ngọ
  [2, 3, 5, 8, 10, 11], // Sửu, Mùi
  [0, 1, 4, 5, 7, 10], // Dần, Thân
  [0, 2, 3, 6, 7, 9], // Mão, Dậu
  [2, 4, 5, 8, 9, 11], // Thìn, Tuất
  [1, 4, 6, 7, 10, 11], // Tỵ, Hợi
];

export interface LunarDateInfo {
  solarDay: number;
  solarMonth: number;
  solarYear: number;
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  isLeapMonth: boolean;
  jd: number;
  weekdayIndex: number; // 0 = Sunday .. 6 = Saturday
  weekdayVi: string;
  isoWeek: number;
  canChiYear: string;
  canChiMonth: string;
  canChiDay: string;
  zodiacVi: string;
  tietKhiVi: string;
  hoangDaoHours: string[];
  holidays: string[];
  isLunarSpecial: boolean; // Mùng 1 or Rằm
}

function intPart(d: number): number {
  return Math.floor(d);
}

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = intPart((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    intPart((153 * m + 2) / 5) +
    365 * y +
    intPart(y / 4) -
    intPart(y / 100) +
    intPart(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + intPart((153 * m + 2) / 5) + 365 * y + intPart(y / 4) - 32083;
  }
  return jd;
}

function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  return Jd1 + C1 - deltat;
}

function sunLongitudeRad(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - PI * 2 * intPart(L / (PI * 2));
  return L;
}

function getSunLongitudeSector(dayNumber: number, timeZone = VN_TZ): number {
  return intPart((sunLongitudeRad(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
}

function getSunLongitude24(dayNumber: number, timeZone = VN_TZ): number {
  return intPart((sunLongitudeRad(dayNumber - 0.5 - timeZone / 24) / PI) * 12) % 24;
}

function getNewMoonDay(k: number, timeZone = VN_TZ): number {
  return intPart(newMoon(k) + 0.5 + timeZone / 24);
}

function getLunarMonth11(yy: number, timeZone = VN_TZ): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = intPart(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone = VN_TZ): number {
  const k = intPart((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function getIsoWeekNumber(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function getCanChiYear(lunarYear: number): string {
  const can = THIEN_CAN[(lunarYear + 6) % 10];
  const chi = DIA_CHI[(lunarYear + 8) % 12];
  return `${can} ${chi}`;
}

export function getCanChiMonth(lunarYear: number, lunarMonth: number): string {
  const canIdx = (lunarYear * 12 + lunarMonth + 3) % 10;
  const chiIdx = (lunarMonth + 1) % 12;
  return `${THIEN_CAN[canIdx]} ${DIA_CHI[chiIdx]}`;
}

export function getCanChiDay(jd: number): string {
  const can = THIEN_CAN[(jd + 9) % 10];
  const chi = DIA_CHI[(jd + 1) % 12];
  return `${can} ${chi}`;
}

function getVietnameseHolidays(
  dd: number,
  mm: number,
  lunarDay: number,
  lunarMonth: number,
  isLeapMonth: boolean
): string[] {
  const list: string[] = [];

  // Solar holidays
  const solarKey = `${dd}/${mm}`;
  const solarMap: Record<string, string> = {
    '1/1': 'Tết Dương lịch',
    '14/2': 'Lễ Tình nhân (Valentine)',
    '8/3': 'Quốc tế Phụ nữ',
    '30/4': 'Giải phóng miền Nam',
    '1/5': 'Quốc tế Lao động',
    '1/6': 'Quốc tế Thiếu nhi',
    '2/9': 'Quốc khánh Việt Nam',
    '20/10': 'Ngày Phụ nữ Việt Nam',
    '20/11': 'Ngày Nhà giáo Việt Nam',
    '24/12': 'Đêm Giáng sinh',
    '25/12': 'Lễ Giáng sinh',
  };
  if (solarMap[solarKey]) list.push(solarMap[solarKey]);

  // Lunar holidays (non-leap months)
  if (!isLeapMonth) {
    const lunarKey = `${lunarDay}/${lunarMonth}`;
    const lunarMap: Record<string, string> = {
      '1/1': 'Mùng 1 Tết Nguyên Đán',
      '2/1': 'Mùng 2 Tết Nguyên Đán',
      '3/1': 'Mùng 3 Tết Nguyên Đán',
      '15/1': 'Rằm tháng Giêng (Tết Nguyên Tiêu)',
      '3/3': 'Tết Hàn Thực',
      '10/3': 'Giỗ Tổ Hùng Vương',
      '15/4': 'Lễ Phật Đản',
      '5/5': 'Tết Đoan Ngọ',
      '15/7': 'Lễ Vu Lan (Rằm tháng 7)',
      '15/8': 'Tết Trung Thu',
      '23/12': 'Ông Công Ông Táo',
    };
    if (lunarMap[lunarKey]) list.push(lunarMap[lunarKey]);
  }

  return list;
}

const lunarInfoCache = new Map<string, LunarDateInfo>();

export function solarToLunar(dd: number, mm: number, yy: number): LunarDateInfo {
  const cacheKey = `${yy}-${mm}-${dd}`;
  const cached = lunarInfoCache.get(cacheKey);
  if (cached) return cached;

  const dayNumber = jdFromDate(dd, mm, yy);
  const k = intPart((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, VN_TZ);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, VN_TZ);
  }
  let a11 = getLunarMonth11(yy, VN_TZ);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, VN_TZ);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, VN_TZ);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = intPart((monthStart - a11) / 29);
  let isLeapMonth = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, VN_TZ);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        isLeapMonth = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }

  const weekdayIndex = (dayNumber + 1) % 7; // 0 = Sun, 1 = Mon .. 6 = Sat
  const chiDayIdx = (dayNumber + 1) % 12;
  const hoangDaoIndices = HOANG_DAO_BY_CHI_MOD6[chiDayIdx % 6] || HOANG_DAO_BY_CHI_MOD6[0];
  const hoangDaoHours = hoangDaoIndices.map((idx) => GIO_CHI_RANGES[idx]);
  const tietKhiIdx = getSunLongitude24(dayNumber, VN_TZ);
  const holidays = getVietnameseHolidays(dd, mm, lunarDay, lunarMonth, isLeapMonth);

  const info: LunarDateInfo = {
    solarDay: dd,
    solarMonth: mm,
    solarYear: yy,
    lunarDay,
    lunarMonth,
    lunarYear,
    isLeapMonth,
    jd: dayNumber,
    weekdayIndex,
    weekdayVi: WEEKDAY_NAMES_VI[weekdayIndex],
    isoWeek: getIsoWeekNumber(yy, mm, dd),
    canChiYear: getCanChiYear(lunarYear),
    canChiMonth: getCanChiMonth(lunarYear, lunarMonth),
    canChiDay: getCanChiDay(dayNumber),
    zodiacVi: ZODIAC_VI[(lunarYear + 8) % 12],
    tietKhiVi: TIET_KHI_VI[tietKhiIdx] || 'Tiết khí',
    hoangDaoHours,
    holidays,
    isLunarSpecial: lunarDay === 1 || lunarDay === 15,
  };

  if (lunarInfoCache.size > 1200) {
    lunarInfoCache.clear();
  }
  lunarInfoCache.set(cacheKey, info);
  return info;
}

export function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatShortLunarCell(info: LunarDateInfo): string {
  if (info.lunarDay === 1) {
    return `${info.lunarDay}/${info.lunarMonth}${info.isLeapMonth ? 'N' : ''}`;
  }
  return String(info.lunarDay);
}
