/**
 * 锂电池型号命名解析（IEC 61960 及常见厂商自定义命名）。
 *
 * 规则速览：
 *   3 位字母 + 5 位数字：I(锂离子) + 正极材料字母 + 形状字母(R 圆柱/P 方形) + 直径 2 位 + 高度 3 位(十分之一毫米)
 *   例：INR21700 → I 锂离子 / N 镍基正极 / R 圆柱 / Ø21mm / 70.0mm
 *
 * 现实世界的三种变体都要支持：
 *   1) IEC 全写：ICR18650、INR21700-50E
 *   2) 厂商前缀：US18650VTC6、NCR18650B
 *   3) 四位数简写：2170（= Ø21×70）、4680（= Ø46×80）
 *
 * 本模块为纯函数，无 IO、无副作用，供 API / Web / （未来）Dart 端共用同一份行为。
 */

export type ChemistryFamily = 'LCO' | 'NCM' | 'NCA' | 'LMO' | 'LFP' | 'LTO' | 'NA_ION' | 'OTHER';

export type FormFactor = 'cylindrical' | 'prismatic' | 'pouch' | 'coin';

export type TokenKind =
  'vendorPrefix' | 'chemistry' | 'shape' | 'diameter' | 'height' | 'vendorSeries';

export interface ModelToken {
  /** 原文片段，用于前端逐段高亮 */
  text: string;
  kind: TokenKind;
  /** 人类可读解释，如「直径 21mm」 */
  meaning: string;
  /** 数值型含义（mm） */
  valueMm?: number;
}

export interface ModelCodeInference {
  formFactor?: FormFactor;
  chemistry?: ChemistryFamily;
  diameterMm?: number;
  heightMm?: number;
}

export interface ParseResult {
  input: string;
  normalized: string;
  parsed: boolean;
  /** 0~1，越低表示越依赖猜测 */
  confidence: number;
  tokens: ModelToken[];
  inferred: ModelCodeInference;
  vendorPrefix?: string;
  vendorSeries?: string;
  warnings: string[];
}

/** 第 1 位字母：体系 */
const SYSTEM: Record<string, string> = {
  I: '锂离子',
};

/** 第 2 位字母：正极材料 */
const CATHODE: Record<string, { family: ChemistryFamily; label: string }> = {
  C: { family: 'LCO', label: '钴酸锂' },
  N: { family: 'NCM', label: '镍基正极（三元 NCM / NCA）' },
  M: { family: 'LMO', label: '锰酸锂' },
  F: { family: 'LFP', label: '磷酸铁锂' },
  V: { family: 'OTHER', label: '钒系' },
  A: { family: 'NCA', label: '镍钴铝' },
};

/** 第 3 位字母：形状 */
const SHAPE: Record<string, { formFactor: FormFactor; label: string }> = {
  R: { formFactor: 'cylindrical', label: '圆柱形' },
  P: { formFactor: 'prismatic', label: '方形' },
};

const DIA_MIN = 3;
const DIA_MAX = 200;
const HEIGHT_MIN = 3;
const HEIGHT_MAX = 300;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeInput(input: string): string {
  return input.normalize('NFKC').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * 由「直径 2 位 + 高度 3 位」推断尺寸。
 *
 * IEC 约定后三位为高度的十分之一毫米：18650 → Ø18 × 65.0mm（650 → 65.0）。
 * 但储能/动力大圆柱普遍用「直径 + 整数高度」写法：32140 → Ø32 × 140mm。
 * 两种读法会冲突（140/10 = 14mm，小于直径 32mm），用一条领域约束消歧：
 * **圆柱电芯的高度不可能小于直径**。若按十分之一读得出 h < d，则按整数毫米读。
 */
function inferFromFiveDigits(digits: string): { diameterMm: number; heightMm: number } {
  const diameterMm = Number(digits.slice(0, 2));
  const tail = Number(digits.slice(2));
  const asTenths = tail / 10;
  const heightMm = asTenths >= diameterMm ? round1(asTenths) : tail;
  return { diameterMm, heightMm };
}

/** 四位数简写：2170 → Ø21.0 × 70.0 */
function inferFromFourDigits(digits: string): { diameterMm: number; heightMm: number } {
  const diameterMm = Number(digits.slice(0, 2));
  const heightMm = Number(digits.slice(2));
  return { diameterMm, heightMm };
}

function pushSizeTokens(
  tokens: ModelToken[],
  raw: string,
  diameterMm: number,
  heightMm: number,
): void {
  tokens.push({
    text: raw.slice(0, 2),
    kind: 'diameter',
    meaning: `直径 ${diameterMm}mm`,
    valueMm: diameterMm,
  });
  tokens.push({
    text: raw.slice(2),
    kind: 'height',
    meaning: `高度 ${heightMm.toFixed(1)}mm`,
    valueMm: heightMm,
  });
}

/** 尺寸合理性检查：返回警告列表，不阻断解析 */
function sizeWarnings(diameterMm: number, heightMm: number): string[] {
  const warnings: string[] = [];
  if (diameterMm < DIA_MIN || diameterMm > DIA_MAX) {
    warnings.push(`直径 ${diameterMm}mm 超出常见范围（${DIA_MIN}~${DIA_MAX}mm）`);
  }
  if (heightMm < HEIGHT_MIN || heightMm > HEIGHT_MAX) {
    warnings.push(`高度 ${heightMm}mm 超出常见范围（${HEIGHT_MIN}~${HEIGHT_MAX}mm）`);
  }
  if (heightMm > 0 && diameterMm > 0 && heightMm < diameterMm) {
    warnings.push('高度小于直径，不符合常见圆柱电芯比例，请确认型号写法');
  }
  return warnings;
}

function baseResult(input: string, normalized: string): ParseResult {
  return {
    input,
    normalized,
    parsed: false,
    confidence: 0,
    tokens: [],
    inferred: {},
    warnings: [],
  };
}

/** 解析三位字母 + 数字（IEC 全写或厂商三段式） */
function parseLettersAndDigits(
  input: string,
  normalized: string,
  letters: string,
  digits: string,
  suffix: string,
  confidence: number,
): ParseResult {
  const result = baseResult(input, normalized);
  const tokens: ModelToken[] = [];
  const first = letters[0] ?? '';
  const second = letters[1] ?? '';
  const third = letters[2] ?? '';

  const cathode = CATHODE[second];
  const shape = SHAPE[third];

  tokens.push({
    text: first,
    kind: 'chemistry',
    meaning: `${SYSTEM[first] ?? '锂'}${cathode ? ` + ${cathode.label}` : ''}`,
  });
  if (cathode) {
    tokens.push({ text: second, kind: 'chemistry', meaning: `正极：${cathode.label}` });
  }
  if (shape) {
    tokens.push({ text: third, kind: 'shape', meaning: shape.label });
  }

  const isCylindrical = shape?.formFactor === 'cylindrical' || (!shape && digits.length === 5);

  if (isCylindrical) {
    const { diameterMm, heightMm } = inferFromFiveDigits(digits);
    pushSizeTokens(tokens, digits, diameterMm, heightMm);
    result.inferred.formFactor = 'cylindrical';
    result.inferred.diameterMm = diameterMm;
    result.inferred.heightMm = heightMm;
    result.warnings.push(...sizeWarnings(diameterMm, heightMm));
  } else {
    // 方形电芯的 5 位数字并非直径+高度，不做尺寸推断
    result.inferred.formFactor = shape?.formFactor;
    result.warnings.push('该型号为方形/非圆柱封装，数字段不代表直径与高度，未推断尺寸');
  }

  if (cathode) result.inferred.chemistry = cathode.family;

  if (letters.length === 3 && first !== 'I') {
    result.warnings.push('首位字母不是 I，可能为厂商自定义命名而非 IEC 标准写法');
  }

  if (suffix) {
    const series = suffix.replace(/^-/, '');
    if (series) {
      tokens.push({ text: series, kind: 'vendorSeries', meaning: `厂内系列号：${series}` });
      result.vendorSeries = series;
    }
  }

  result.tokens = tokens;
  result.parsed = Boolean(result.inferred.formFactor);
  result.confidence = result.parsed ? confidence : 0;
  return result;
}

/** 纯数字代码（五位 IEC / 四位简写） */
function parseDigitsOnly(
  input: string,
  normalized: string,
  digits: string,
  confidence: number,
  note?: string,
): ParseResult {
  const result = baseResult(input, normalized);
  const tokens: ModelToken[] = [];
  const five = digits.length === 5;
  const { diameterMm, heightMm } = five ? inferFromFiveDigits(digits) : inferFromFourDigits(digits);

  pushSizeTokens(tokens, digits, diameterMm, heightMm);
  result.tokens = tokens;
  result.inferred = {
    formFactor: 'cylindrical',
    diameterMm,
    heightMm,
  };
  result.warnings.push(...sizeWarnings(diameterMm, heightMm));
  if (note) result.warnings.push(note);
  result.parsed = true;
  result.confidence = confidence;
  return result;
}

/**
 * 解析任意锂电池型号代码。
 *
 * 解析顺序：IEC 全写 → 厂商前缀 → 纯数字 → 四位简写 → 宽松数字片段 → 失败
 */
export function parseModelCode(input: string): ParseResult {
  const normalized = normalizeInput(input ?? '');
  if (!normalized) {
    const empty = baseResult(input ?? '', normalized);
    empty.warnings.push('输入为空');
    return empty;
  }

  // 1) 三位字母 + 5 位数字（可带厂内后缀）：INR21700-50E、ICR18650
  const iec = /^([A-Z]{3})(\d{5})([-A-Z0-9]*)$/.exec(normalized);
  if (iec) {
    const letters = iec[1] ?? '';
    const digits = iec[2] ?? '';
    const suffix = iec[3] ?? '';
    const first = letters[0] ?? '';
    return parseLettersAndDigits(
      input,
      normalized,
      letters,
      digits,
      suffix,
      first === 'I' ? 1 : 0.8,
    );
  }

  // 1.5) 方形 / 软包常见写法：3 位字母 + 6 位数字（厚×宽×长），如 ICP103450
  const prismatic = /^([A-Z]{3})(\d{6})$/.exec(normalized);
  if (prismatic) {
    const letters = prismatic[1] ?? '';
    const body = prismatic[2] ?? '';
    const cathode = CATHODE[letters[1] ?? ''];
    const shape = SHAPE[letters[2] ?? ''];
    if (shape?.formFactor === 'prismatic') {
      const result = baseResult(input, normalized);
      const tokens: ModelToken[] = [
        { text: letters[0] ?? '', kind: 'chemistry', meaning: SYSTEM[letters[0] ?? ''] ?? '锂' },
      ];
      if (cathode) {
        tokens.push({
          text: letters[1] ?? '',
          kind: 'chemistry',
          meaning: `正极：${cathode.label}`,
        });
      }
      tokens.push({ text: letters[2] ?? '', kind: 'shape', meaning: shape.label });
      tokens.push({
        text: body,
        kind: 'height',
        meaning: `尺寸代码：厚 ${Number(body.slice(0, 2))}mm / 宽 ${Number(body.slice(2, 4))}mm / 长 ${Number(body.slice(4))}mm`,
      });
      result.tokens = tokens;
      result.inferred = { formFactor: 'prismatic', chemistry: cathode?.family };
      result.warnings.push(
        '方形/软包电芯的尺寸代码为「厚×宽×长」，未映射到圆柱字段，请按封装类型展示',
      );
      result.parsed = true;
      result.confidence = 0.7;
      return result;
    }
  }

  // 2) 厂商前缀 1~4 字母 + 5 位数字（可带后缀）：US18650VTC6
  const vendor = /^([A-Z]{1,4})(\d{5})([-A-Z0-9]*)$/.exec(normalized);
  if (vendor) {
    const prefix = vendor[1] ?? '';
    const digits = vendor[2] ?? '';
    const suffix = vendor[3] ?? '';
    const result = parseDigitsOnly(input, normalized, digits, 0.7);
    const series = suffix.replace(/^-/, '');
    const tokens: ModelToken[] = [
      { text: prefix, kind: 'vendorPrefix', meaning: `厂商代码：${prefix}` },
      ...result.tokens,
    ];
    if (series) {
      tokens.push({ text: series, kind: 'vendorSeries', meaning: `厂内系列号：${series}` });
    }
    result.tokens = tokens;
    result.vendorPrefix = prefix;
    if (series) result.vendorSeries = series;
    return result;
  }

  // 3) 纯 5 位数字：18650
  if (/^\d{5}$/.test(normalized)) {
    return parseDigitsOnly(input, normalized, normalized, 0.9);
  }

  // 4) 四位简写 + 可选非数字后缀：2170、4680、1865
  const short = /^(\d{4})([A-Z][-A-Z0-9]*|-\S*)?$/.exec(normalized);
  if (short) {
    const digits = short[1] ?? '';
    const suffix = short[2] ?? '';
    const result = parseDigitsOnly(input, normalized, digits, 0.8);
    const series = suffix.replace(/^-/, '');
    if (series) {
      result.tokens = [
        ...result.tokens,
        { text: series, kind: 'vendorSeries', meaning: `厂内系列号：${series}` },
      ];
      result.vendorSeries = series;
    }
    return result;
  }

  // 5) 宽松兜底：从任意文本中提取第一段 5 位（其次 4 位）数字，如「21700 50E」
  const looseFive = /(\d{5})/.exec(normalized);
  if (looseFive) {
    const digits = looseFive[1] ?? '';
    const result = parseDigitsOnly(
      input,
      normalized,
      digits,
      0.6,
      '仅从数字片段推断，建议核对完整型号',
    );
    return result;
  }
  const looseFour = /(\d{4})/.exec(normalized);
  if (looseFour) {
    const digits = looseFour[1] ?? '';
    const result = parseDigitsOnly(
      input,
      normalized,
      digits,
      0.5,
      '仅从数字片段推断，建议核对完整型号',
    );
    return result;
  }

  const failed = baseResult(input, normalized);
  failed.warnings.push('无法识别型号结构，请改用关键词搜索');
  return failed;
}
