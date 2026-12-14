/**
 * G1 数据验收脚本（对应 docs/06 G1 与 docs 附录 A.1）。
 *
 * 注意：本脚本在 W1 阶段预期 FAIL —— 数据量门（300 条）要到 P1 结束才应通过。
 * 它的价值是：把「数据质量」变成每批导入后都能一条命令复查的指标。
 *
 * 用法：npm run check:data
 */
import { Client } from 'pg';
import { loadDotEnv } from './lib/dotenv';

loadDotEnv();
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://lcc:lcc@localhost:5432/lcc';

interface Gate {
  id: string;
  label: string;
  sql: string;
  threshold: number;
  mode: 'gte' | 'eq';
  unit?: string;
}

const GATES: Gate[] = [
  {
    id: 'G1-1',
    label: 'published cells',
    sql: `SELECT count(*)::text AS value FROM cell_model WHERE status = 'published' AND deleted_at IS NULL`,
    threshold: 300,
    mode: 'gte',
  },
  {
    id: 'G1-2',
    label: 'avg quality_score',
    sql: `SELECT coalesce(round(avg(quality_score))::text, '0') AS value
            FROM cell_model WHERE status = 'published' AND deleted_at IS NULL`,
    threshold: 80,
    mode: 'gte',
  },
  {
    id: 'G1-3',
    label: 'cells with primary image (%)',
    sql: `SELECT coalesce(round(100.0 * count(DISTINCT cm.cell_id) / nullif(count(c.id), 0), 1)::text, '0') AS value
            FROM cell_model c
            LEFT JOIN cell_media cm ON cm.cell_id = c.id AND cm.is_primary
           WHERE c.status = 'published' AND c.deleted_at IS NULL`,
    threshold: 90,
    mode: 'gte',
  },
  {
    id: 'G1-4',
    label: 'cells with A/B source (%)',
    sql: `SELECT coalesce(round(100.0 * count(DISTINCT ds.cell_id) / nullif(count(c.id), 0), 1)::text, '0') AS value
            FROM cell_model c
            LEFT JOIN data_source ds ON ds.cell_id = c.id AND ds.grade IN ('A','B')
           WHERE c.status = 'published' AND c.deleted_at IS NULL`,
    threshold: 100,
    mode: 'eq',
  },
  {
    id: 'G1-9',
    label: 'assets missing license',
    sql: `SELECT count(*)::text AS value FROM media_asset WHERE license IS NULL OR btrim(license) = ''`,
    threshold: 0,
    mode: 'eq',
  },
];

async function main(): Promise<void> {
  const client = new Client({ connectionString: DATABASE_URL });
  try {
    await client.connect();
  } catch (error) {
    console.error(
      `[FAIL] cannot connect: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error('hint: npm run db:up');
    process.exitCode = 1;
    return;
  }

  console.log('=== LCC data gates (G1) ===');
  let failures = 0;

  try {
    for (const gate of GATES) {
      const result = await client.query<{ value: string }>(gate.sql);
      const value = Number(result.rows[0]?.value ?? '0');
      const ok = gate.mode === 'eq' ? value === gate.threshold : value >= gate.threshold;
      if (!ok) failures += 1;
      const compare = gate.mode === 'eq' ? `= ${gate.threshold}` : `>= ${gate.threshold}`;
      console.log(`[${ok ? ' OK ' : 'FAIL'}] ${gate.id} ${gate.label}: ${value} (need ${compare})`);
    }
  } finally {
    await client.end();
  }

  console.log('');
  if (failures > 0) {
    console.log(`summary: ${failures} gate(s) not met — expected before P1 completes`);
    process.exitCode = 1;
  } else {
    console.log('summary: all data gates passed');
  }
}

void main();
