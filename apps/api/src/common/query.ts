/** 查询参数解析：不引入 class-validator，W1 阶段用显式白名单 + 边界裁剪 */

export function parseStrParam(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseIntParam(value: unknown, fallback: number, min: number, max: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

/** 排序字段白名单：禁止把用户输入拼进 ORDER BY */
const SORTABLE = {
  capacity: 'capacity_typ_mah',
  voltage: 'nominal_voltage_v',
  discharge: 'max_discharge_current_a',
  density: 'energy_density_wh_kg',
  weight: 'weight_g',
  quality: 'quality_score',
  updated: 'published_at',
} as const;

export type SortKey = keyof typeof SORTABLE;

export function parseSort(raw: unknown): { column: string; direction: 'ASC' | 'DESC' } {
  const value = parseStrParam(raw) ?? 'quality:desc';
  const [key, dir] = value.split(':');
  const column = SORTABLE[(key ?? 'quality') as SortKey] ?? SORTABLE.quality;
  const direction = (dir ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return { column, direction };
}
