/**
 * 展示层格式化（W1 临时实现）。
 *
 * 技术债登记：这些函数与 @lcc/domain 的 units.ts 有重叠，
 * P3 阶段统一切换到 `@lcc/domain`（需先解决 CJS/ESM 双端构建，见 docs/06 P3-T1）。
 * 现在重复实现的成本低于提前处理打包互操作的成本。
 */

export const MISSING = '—';

export function formatCapacity(mah: number | null | undefined): string {
  if (mah === null || mah === undefined) return MISSING;
  return `${Math.round(mah)}mAh`;
}

export function formatVoltage(voltage: number | null | undefined): string {
  if (voltage === null || voltage === undefined) return MISSING;
  return `${voltage.toFixed(2)}V`;
}

export function formatMm(mm: number | null | undefined): string {
  if (mm === null || mm === undefined) return MISSING;
  return `${mm.toFixed(2)}mm`;
}

export function formatSize(input: {
  diameterMm?: number | null;
  heightMm?: number | null;
}): string {
  const { diameterMm, heightMm } = input;
  if (!diameterMm || !heightMm) return MISSING;
  return `Ø${diameterMm.toFixed(2)}×${heightMm.toFixed(2)}mm`;
}

export function formatAmpere(ampere: number | null | undefined): string {
  if (ampere === null || ampere === undefined) return MISSING;
  return `${ampere.toFixed(2)}A`;
}
