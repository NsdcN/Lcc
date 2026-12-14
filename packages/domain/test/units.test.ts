import { describe, expect, it } from 'vitest';
import {
  MISSING,
  formatCapacity,
  formatMm,
  formatSize,
  formatVoltage,
  mahToWh,
  parseCapacityToMah,
  parseMeasurement,
  round,
  toMah,
} from '../src/units';

describe('容量归一', () => {
  it('Ah 转 mAh', () => {
    expect(toMah(5, 'Ah')).toBe(5000);
    expect(toMah(4.9, 'Ah')).toBe(4900);
  });

  it('mAh 保持原值', () => {
    expect(toMah(5000, 'mAh')).toBe(5000);
  });

  it('额定能量 = Ah × 电压', () => {
    expect(mahToWh(5000, 3.6)).toBe(18);
    expect(mahToWh(3400, 3.6)).toBe(12.24);
    expect(mahToWh(3400, 3.2)).toBe(10.88);
  });

  it('四舍五入保留指定位数', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(18.0000001, 2)).toBe(18);
  });
});

describe('格式化：未知值必须是占位符，不能是 0', () => {
  it('null / undefined 返回 —', () => {
    expect(formatCapacity(null)).toBe(MISSING);
    expect(formatCapacity(undefined)).toBe(MISSING);
    expect(formatVoltage(null)).toBe(MISSING);
    expect(formatMm(null)).toBe(MISSING);
  });

  it('NaN 也返回 —', () => {
    expect(formatCapacity(Number.NaN)).toBe(MISSING);
  });

  it('正常值格式正确', () => {
    expect(formatCapacity(5000)).toBe('5000mAh');
    expect(formatVoltage(3.6)).toBe('3.60V');
    expect(formatMm(21.2)).toBe('21.20mm');
    expect(formatMm(70, 1)).toBe('70.0mm');
  });

  it('尺寸串：圆柱用直径×高度', () => {
    expect(formatSize({ diameterMm: 21.2, heightMm: 70 })).toBe('Ø21.20×70.00mm');
  });

  it('尺寸串：软包用厚×宽×长', () => {
    expect(formatSize({ thicknessMm: 10, widthMm: 34, lengthMm: 50 })).toBe('10.00×34.00×50.00mm');
  });

  it('尺寸串：缺字段返回 —', () => {
    expect(formatSize({ diameterMm: 21.2 })).toBe(MISSING);
  });
});

describe('带单位输入解析', () => {
  it('解析容量', () => {
    expect(parseMeasurement('5000mAh')).toEqual({ value: 5000, unit: 'mAh' });
    expect(parseMeasurement('5 Ah')).toEqual({ value: 5, unit: 'Ah' });
    expect(parseMeasurement(' 4.9ah ')).toEqual({ value: 4.9, unit: 'Ah' });
  });

  it('解析尺寸、电压、内阻', () => {
    expect(parseMeasurement('21.2mm')).toEqual({ value: 21.2, unit: 'mm' });
    expect(parseMeasurement('3.6V')).toEqual({ value: 3.6, unit: 'V' });
    expect(parseMeasurement('25mΩ')).toEqual({ value: 25, unit: 'mOhm' });
    expect(parseMeasurement('25mohm')).toEqual({ value: 25, unit: 'mOhm' });
  });

  it('无法识别返回 null，不抛异常', () => {
    expect(parseMeasurement('abc')).toBeNull();
    expect(parseMeasurement('5000')).toBeNull();
    expect(parseMeasurement('')).toBeNull();
  });

  it('录入容量：任意写法统一转 mAh', () => {
    expect(parseCapacityToMah('5Ah')).toBe(5000);
    expect(parseCapacityToMah('5000mAh')).toBe(5000);
    expect(parseCapacityToMah('3.4 Ah')).toBe(3400);
    expect(parseCapacityToMah('21.2mm')).toBeNull();
    expect(parseCapacityToMah('abc')).toBeNull();
  });
});
