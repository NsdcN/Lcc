import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseModelCode } from '../src/model-code';

interface Vector {
  input: string;
  note?: string;
  expect: {
    parsed: boolean;
    formFactor?: string;
    chemistry?: string;
    diameterMm?: number;
    heightMm?: number;
    vendorPrefix?: string;
    vendorSeries?: string;
    minConfidence?: number;
    maxConfidence?: number;
  };
}

const vectors: Vector[] = JSON.parse(
  readFileSync(join(process.cwd(), 'fixtures', 'model-decoder.json'), 'utf8'),
) as Vector[];

describe('parseModelCode · 黄金用例集', () => {
  it('用例集非空，且覆盖圆柱/方形/非法三类', () => {
    expect(vectors.length).toBeGreaterThanOrEqual(30);
    const parsed = vectors.filter((v) => v.expect.parsed).length;
    expect(parsed).toBeGreaterThan(vectors.length / 2);
  });

  for (const vector of vectors) {
    it(`解析 ${JSON.stringify(vector.input)}${vector.note ? `（${vector.note}）` : ''}`, () => {
      const result = parseModelCode(vector.input);
      const e = vector.expect;

      expect(result.parsed).toBe(e.parsed);

      if (!e.parsed) {
        expect(result.inferred.diameterMm).toBeUndefined();
        return;
      }

      if (e.formFactor) expect(result.inferred.formFactor).toBe(e.formFactor);
      if (e.chemistry) expect(result.inferred.chemistry).toBe(e.chemistry);
      if (e.diameterMm !== undefined) {
        expect(result.inferred.diameterMm).toBeCloseTo(e.diameterMm, 5);
      }
      if (e.heightMm !== undefined) {
        expect(result.inferred.heightMm).toBeCloseTo(e.heightMm, 5);
      }
      if (e.vendorPrefix) expect(result.vendorPrefix).toBe(e.vendorPrefix);
      if (e.vendorSeries) expect(result.vendorSeries).toBe(e.vendorSeries);
      if (e.minConfidence !== undefined) {
        expect(result.confidence).toBeGreaterThanOrEqual(e.minConfidence);
      }
      if (e.maxConfidence !== undefined) {
        expect(result.confidence).toBeLessThanOrEqual(e.maxConfidence);
      }

      expect(result.tokens.length).toBeGreaterThan(0);
    });
  }
});

describe('parseModelCode · 行为约定', () => {
  it('不抛异常：任意垃圾输入都返回结构化结果', () => {
    const weird = ['   ', '###', '？？？', '0', '999999999', 'ΩΩΩ', '１８６５０'];
    for (const input of weird) {
      expect(() => parseModelCode(input)).not.toThrow();
      expect(typeof parseModelCode(input).parsed).toBe('boolean');
    }
  });

  it('全角数字经 NFKC 归一后可解析', () => {
    const result = parseModelCode('１８６５０');
    expect(result.parsed).toBe(true);
    expect(result.inferred.diameterMm).toBe(18);
  });

  it('置信度分层：标准写法 > 纯数字 > 厂商 > 宽松兜底', () => {
    const iec = parseModelCode('INR21700');
    const bare = parseModelCode('21700');
    const vendor = parseModelCode('US18650VTC6');
    const loose = parseModelCode('21700 50E');

    expect(iec.confidence).toBeGreaterThan(bare.confidence);
    expect(bare.confidence).toBeGreaterThan(vendor.confidence);
    expect(vendor.confidence).toBeGreaterThan(loose.confidence);
  });

  it('方形电芯不把六位数字当直径高度', () => {
    const result = parseModelCode('ICP103450');
    expect(result.inferred.formFactor).toBe('prismatic');
    expect(result.inferred.diameterMm).toBeUndefined();
    expect(result.warnings.join()).toContain('方形');
  });

  it('正常比例不产生尺寸警告', () => {
    const result = parseModelCode('18500');
    expect(result.inferred.diameterMm).toBe(18);
    expect(result.inferred.heightMm).toBe(50);
    expect(result.warnings).toHaveLength(0);
  });

  it('高度小于直径时给出警告，但仍返回结果', () => {
    const result = parseModelCode('2115');
    expect(result.parsed).toBe(true);
    expect(result.inferred.heightMm).toBe(15);
    expect(result.warnings.join()).toContain('高度小于直径');
  });

  it('tokens 覆盖每一段，供前端逐段高亮', () => {
    const result = parseModelCode('INR21700-50E');
    const kinds = result.tokens.map((token) => token.kind);
    expect(kinds).toContain('chemistry');
    expect(kinds).toContain('shape');
    expect(kinds).toContain('diameter');
    expect(kinds).toContain('height');
    expect(kinds).toContain('vendorSeries');
  });
});
