export interface CellListRow {
  id: string;
  slug: string;
  model_name: string;
  form_factor: string;
  form_factor_code: string | null;
  chemistry: string;
  nominal_voltage_v: string | null;
  capacity_typ_mah: number | null;
  capacity_wh: string | null;
  continuous_discharge_c: string | null;
  max_discharge_current_a: string | null;
  diameter_mm: string | null;
  height_mm: string | null;
  weight_g: string | null;
  is_protected: boolean;
  quality_score: number;
  published_at: string | null;
  brand_slug: string;
  brand_name_zh: string | null;
  brand_name_en: string;
}

export interface CellDetailRow extends CellListRow {
  model_name_norm: string;
  series: string | null;
  chemistry_detail: string | null;
  discharge_cutoff_v: string | null;
  charge_voltage_v: string | null;
  capacity_min_mah: number | null;
  internal_resistance_mohm: string | null;
  max_charge_current_a: string | null;
  max_pulse_discharge_a: string | null;
  cycle_life: number | null;
  cycle_life_dod: string | null;
  cycle_life_soh: string | null;
  energy_density_wh_kg: string | null;
  temp_charge_min_c: number | null;
  temp_charge_max_c: number | null;
  temp_discharge_min_c: number | null;
  temp_discharge_max_c: number | null;
  summary: string | null;
  applications: string[] | null;
  certifications: string[];
  specs: Record<string, unknown>;
  version: number;
  updated_at: string;
  source_grade: string | null;
}

export interface MediaRow {
  id: string;
  storage_key: string;
  kind: string;
  mime: string;
  width_px: number | null;
  height_px: number | null;
  alt_text: string | null;
  license: string | null;
  view_angle: string;
  sort: number;
  is_primary: boolean;
}

export interface SourceRow {
  id: string;
  grade: string;
  title: string;
  publisher: string | null;
  url: string | null;
  accessed_at: string;
}

export interface CellListItem {
  id: string;
  slug: string;
  modelName: string;
  brand: { slug: string; nameZh: string | null; nameEn: string };
  formFactor: string;
  formFactorCode: string | null;
  chemistry: string;
  nominalVoltageV: number | null;
  capacityTypMah: number | null;
  capacityWh: number | null;
  continuousDischargeC: number | null;
  maxDischargeCurrentA: number | null;
  diameterMm: number | null;
  heightMm: number | null;
  weightG: number | null;
  isProtected: boolean;
  qualityScore: number;
  publishedAt: string | null;
}
