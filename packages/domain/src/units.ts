/**
 * 单位归一与格式化。
 *
 * 硬规则（来自《数据来源与合规风险》§3.2）：
 *   - 容量统一存 mAh，电压 V（2 位小数），尺寸 mm（2 位小数），内阻 mΩ
 *   - 未知 ≠ 0：格式化函数遇到 null/undefined 必须返回「—」
 */

export type CapacityUnit = 'mAh' | 'Ah';
export type MeasurementUnit = CapacityUnit | 'mm' | 'V' | 'mOhm';

const UNIT_ALIASES: Record<string, MeasurementUnit> = {
  mah: 'mAh',
  ah: 'Ah',
  mm: 'mm',
  v: 'V',
  mω: 'mOhm',
  mohm: 'mOhm',
  mΩ: 'mOhm',
};

/** 缺失值占位符：前端与导出统一使用 */
export const MISSING = '—';

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** 容量归一到 mAh（录入 5.0Ah 自动转 5000） */
export function toMah(value: number, unit: CapacityUnit): number {
  return Math.round(unit === 'Ah' ? value * 1000 : value);
}

/** 额定能量 Wh = 容量(Ah) × 标称电压(V) */
export function mahToWh(mah: number, nominalVoltageV: number): number {
  return round((mah / 1000) * nominalVoltageV, 2);
}

export function formatCapacity(mah: number | null | undefined): string {
  if (mah === null || mah === undefined || Number.isNaN(mah)) return MISSING;
  return `${Math.round(mah)}mAh`;
}

export function formatVoltage(voltage: number | null | undefined): string {
  if (voltage === null || voltage === undefined || Number.isNaN(voltage)) return MISSING;
  return `${voltage.toFixed(2)}V`;
}

export function formatMm(mm: number | null | undefined, digits = 2): string {
  if (mm === null || mm === undefined || Number.isNaN(mm)) return MISSING;
  return `${mm.toFixed(digits)}mm`;
}

/** Ø21.20×70.00mm 形式的尺寸串；圆柱用直径+高度，其余按厚宽长 */
export function formatSize(input: {
  diameterMm?: number | null;
  heightMm?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
  thicknessMm?: number | null;
}): string {
  const { diameterMm, heightMm, lengthMm, widthMm, thicknessMm } = input;
  if (diameterMm && heightMm) {
    return `Ø${diameterMm.toFixed(2)}×${heightMm.toFixed(2)}mm`;
  }
  if (lengthMm && widthMm && thicknessMm) {
    return `${thicknessMm.toFixed(2)}×${widthMm.toFixed(2)}×${lengthMm.toFixed(2)}mm`;
  }
  if (lengthMm && widthMm) {
    return `${widthMm.toFixed(2)}×${lengthMm.toFixed(2)}mm`;
  }
  return MISSING;
}

/**
 * 解析带单位的输入，如 "5000mAh"、"5 Ah"、"21.2mm"、"25mΩ"。
 * 无法识别时返回 null（由调用方决定报错还是忽略）。
 */
export function parseMeasurement(input: string): { value: number; unit: MeasurementUnit } | null {
  const text = input.normalize('NFKC').trim();
  const match = /^([+-]?\d+(?:\.\d+)?)\s*([a-zA-ZωΩ]*)$/.exec(text);
  if (!match) return null;

  const value = Number(match[1]);
  const rawUnit = (match[2] ?? '').trim();
  if (!rawUnit) return null;

  const unit = UNIT_ALIASES[rawUnit] ?? UNIT_ALIASES[rawUnit.toLowerCase()];
  if (!unit || Number.isNaN(value)) return null;

  return { value, unit };
}

/** 录入场景：把容量文本转成 mAh；无法解析返回 null */
export function parseCapacityToMah(input: string): number | null {
  const parsed = parseMeasurement(input);
  if (!parsed) return null;
  if (parsed.unit === 'mAh') return toMah(parsed.value, 'mAh');
  if (parsed.unit === 'Ah') return toMah(parsed.value, 'Ah');
  return null;
}
