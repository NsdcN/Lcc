import type { CellListItem, CellListRow } from './catalog.types';

/** pg 会把 numeric 返回成 string，必须在边界统一转 number，避免前端拿到 "21.20" */
export function num(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toListItem(row: CellListRow): CellListItem {
  return {
    id: row.id,
    slug: row.slug,
    modelName: row.model_name,
    brand: {
      slug: row.brand_slug,
      nameZh: row.brand_name_zh,
      nameEn: row.brand_name_en,
    },
    formFactor: row.form_factor,
    formFactorCode: row.form_factor_code,
    chemistry: row.chemistry,
    nominalVoltageV: num(row.nominal_voltage_v),
    capacityTypMah: row.capacity_typ_mah,
    capacityWh: num(row.capacity_wh),
    continuousDischargeC: num(row.continuous_discharge_c),
    maxDischargeCurrentA: num(row.max_discharge_current_a),
    diameterMm: num(row.diameter_mm),
    heightMm: num(row.height_mm),
    weightG: num(row.weight_g),
    isProtected: row.is_protected,
    qualityScore: row.quality_score,
    publishedAt: row.published_at,
  };
}
