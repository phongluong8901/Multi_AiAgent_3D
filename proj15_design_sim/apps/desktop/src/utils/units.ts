export type DisplayUnit = "mm" | "cm" | "m" | "in";

export interface UnitSpec {
  id: DisplayUnit;
  label: string;
  mmPerUnit: number;
  decimals: number;
  step: number;
}

export const DISPLAY_UNITS: Record<DisplayUnit, UnitSpec> = {
  mm: { id: "mm", label: "mm", mmPerUnit: 1, decimals: 1, step: 1 },
  cm: { id: "cm", label: "cm", mmPerUnit: 10, decimals: 2, step: 0.1 },
  m: { id: "m", label: "m", mmPerUnit: 1000, decimals: 4, step: 0.005 },
  in: { id: "in", label: "inch", mmPerUnit: 25.4, decimals: 3, step: 0.05 },
};

export function fromMm(valMm: number, unit: DisplayUnit): number {
  const u = DISPLAY_UNITS[unit];
  const factor = Math.pow(10, u.decimals);
  return Math.round((valMm / u.mmPerUnit) * factor) / factor;
}

export function toMm(valDisplay: number, unit: DisplayUnit): number {
  const u = DISPLAY_UNITS[unit];
  return Number((valDisplay * u.mmPerUnit).toFixed(4));
}

export function formatUnit(valMm: number, unit: DisplayUnit): string {
  const u = DISPLAY_UNITS[unit];
  return `${(valMm / u.mmPerUnit).toFixed(u.decimals)} ${u.label}`;
}

export type PaperSheetId = "none" | "A4_L" | "A4_P" | "A3_L" | "A3_P" | "A2_L" | "A1_L";

export interface PaperSheetSpec {
  id: PaperSheetId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PAPER_SHEETS: Record<PaperSheetId, PaperSheetSpec> = {
  none: { id: "none", label: "Không giới hạn (Tự do)", widthMm: 0, heightMm: 0 },
  A4_L: { id: "A4_L", label: "Khổ A4 Ngang (297 x 210 mm)", widthMm: 297, heightMm: 210 },
  A4_P: { id: "A4_P", label: "Khổ A4 Dọc (210 x 297 mm)", widthMm: 210, heightMm: 297 },
  A3_L: { id: "A3_L", label: "Khổ A3 Ngang (420 x 297 mm)", widthMm: 420, heightMm: 297 },
  A3_P: { id: "A3_P", label: "Khổ A3 Dọc (297 x 420 mm)", widthMm: 297, heightMm: 420 },
  A2_L: { id: "A2_L", label: "Khổ A2 Ngang (594 x 420 mm)", widthMm: 594, heightMm: 420 },
  A1_L: { id: "A1_L", label: "Khổ A1 Ngang (841 x 594 mm)", widthMm: 841, heightMm: 594 },
};

export interface TitleBlockMeta {
  drawingCode: string;
  drawingTitle: string;
  author: string;
  scale: string;
  revision: string;
  date: string;
  standardNote: string;
}

export const DEFAULT_TITLE_BLOCK: TitleBlockMeta = {
  drawingCode: "RC-001",
  drawingTitle: "BẢN VẼ CHI TIẾT CƠ KHÍ",
  author: "Kỹ sư thiết kế",
  scale: "1:1",
  revision: "Rev 1.0",
  date: new Date().toISOString().slice(0, 10),
  standardNote: "ISO 2768-mK",
};
