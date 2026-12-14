import { Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from '../../db/db.service';
import { num, toListItem } from './catalog.mapper';
import type {
  CellDetailRow,
  CellListItem,
  CellListRow,
  MediaRow,
  SourceRow,
} from './catalog.types';
import { parseSort } from '../../common/query';

const LIST_COLUMNS = `
  id, slug, model_name, form_factor, form_factor_code, chemistry,
  nominal_voltage_v, capacity_typ_mah, capacity_wh, continuous_discharge_c,
  max_discharge_current_a, diameter_mm, height_mm, weight_g, is_protected,
  quality_score, published_at, brand_slug, brand_name_zh, brand_name_en
`;

export interface ListCellsInput {
  q?: string;
  formFactor?: string;
  sort?: string;
  limit: number;
  offset: number;
}

export interface ListCellsResult {
  data: CellListItem[];
  page: { limit: number; offset: number; hasMore: boolean; nextOffset: number | null };
}

@Injectable()
export class CatalogService {
  constructor(private readonly db: DbService) {}

  /**
   * W1 阶段的最小可运行实现：关键词 + 外形筛选 + 排序。
   * 完整的多维筛选与游标分页在 P2-T2 实现（见 docs/06 附录 C）。
   */
  async list(input: ListCellsInput): Promise<ListCellsResult> {
    const like = input.q ? `%${input.q}%` : null;
    const formFactor = input.formFactor ?? null;
    const { column, direction } = parseSort(input.sort);
    const limit = input.limit;
    const offset = input.offset;

    // ORDER BY 的列来自白名单常量，非用户输入；其余均为参数化
    const sql = `
      SELECT ${LIST_COLUMNS}
        FROM v_cell_read
       WHERE ($1::text IS NULL
              OR model_name ILIKE $1
              OR brand_name_en ILIKE $1
              OR brand_name_zh ILIKE $1)
         AND ($2::text IS NULL OR form_factor::text = $2)
       ORDER BY ${column} ${direction} NULLS LAST, slug ASC
       LIMIT $3 OFFSET $4
    `;

    const rows = await this.db.query<CellListRow>(sql, [like, formFactor, limit + 1, offset]);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    return {
      data: pageRows.map(toListItem),
      page: {
        limit,
        offset,
        hasMore,
        nextOffset: hasMore ? offset + limit : null,
      },
    };
  }

  async detail(slug: string): Promise<Record<string, unknown>> {
    const rows = await this.db.query<CellDetailRow>(
      'SELECT * FROM v_cell_read WHERE slug = $1 LIMIT 1',
      [slug],
    );
    const row = rows[0];
    if (!row) {
      throw new NotFoundException({
        code: 'CELL_NOT_FOUND',
        message: '型号不存在或已下架',
        details: { slug },
      });
    }

    const [media, sources] = await Promise.all([
      this.db.query<MediaRow>(
        `SELECT m.id, m.storage_key, m.kind::text AS kind, m.mime, m.width_px, m.height_px,
                m.alt_text, m.license, cm.view_angle::text AS view_angle, cm.sort, cm.is_primary
           FROM cell_media cm
           JOIN media_asset m ON m.id = cm.asset_id
          WHERE cm.cell_id = $1
          ORDER BY cm.sort ASC`,
        [row.id],
      ),
      this.db.query<SourceRow>(
        `SELECT id, grade::text AS grade, title, publisher, url, accessed_at
           FROM data_source
          WHERE cell_id = $1
          ORDER BY grade ASC, accessed_at DESC`,
        [row.id],
      ),
    ]);

    return {
      id: row.id,
      slug: row.slug,
      modelName: row.model_name,
      series: row.series,
      brand: { slug: row.brand_slug, nameZh: row.brand_name_zh, nameEn: row.brand_name_en },
      formFactor: row.form_factor,
      formFactorCode: row.form_factor_code,
      chemistry: row.chemistry,
      chemistryDetail: row.chemistry_detail,
      summary: row.summary,
      applications: row.applications ?? [],
      certifications: row.certifications ?? [],
      electrical: {
        nominalVoltageV: num(row.nominal_voltage_v),
        chargeVoltageV: num(row.charge_voltage_v),
        dischargeCutoffV: num(row.discharge_cutoff_v),
        capacityTypMah: row.capacity_typ_mah,
        capacityMinMah: row.capacity_min_mah,
        capacityWh: num(row.capacity_wh),
        internalResistanceMohm: num(row.internal_resistance_mohm),
        maxChargeCurrentA: num(row.max_charge_current_a),
        maxDischargeCurrentA: num(row.max_discharge_current_a),
        maxPulseDischargeA: num(row.max_pulse_discharge_a),
        continuousDischargeC: num(row.continuous_discharge_c),
      },
      mechanical: {
        diameterMm: num(row.diameter_mm),
        heightMm: num(row.height_mm),
        weightG: num(row.weight_g),
      },
      environment: {
        cycleLife: row.cycle_life,
        cycleLifeDod: num(row.cycle_life_dod),
        cycleLifeSoh: num(row.cycle_life_soh),
        energyDensityWhKg: num(row.energy_density_wh_kg),
        tempChargeMinC: row.temp_charge_min_c,
        tempChargeMaxC: row.temp_charge_max_c,
        tempDischargeMinC: row.temp_discharge_min_c,
        tempDischargeMaxC: row.temp_discharge_max_c,
      },
      extraSpecs: row.specs ?? {},
      qualityScore: row.quality_score,
      version: row.version,
      updatedAt: row.updated_at,
      media: media.map((m) => ({
        assetId: m.id,
        storageKey: m.storage_key,
        kind: m.kind,
        viewAngle: m.view_angle,
        isPrimary: m.is_primary,
        widthPx: m.width_px,
        heightPx: m.height_px,
        altText: m.alt_text,
        license: m.license,
      })),
      sources: sources.map((s) => ({
        id: s.id,
        grade: s.grade,
        title: s.title,
        publisher: s.publisher,
        url: s.url,
        accessedAt: s.accessed_at,
      })),
    };
  }
}
