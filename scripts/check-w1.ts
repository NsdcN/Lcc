/**
 * G0 验收脚本（对应 docs/06 阶段 P0 的验收门 G0）。
 *
 * 检查项：
 *   G0-1 服务可启动 → GET /health 返回 200 且 db=up
 *   G0-2 数据库可用 → 22 张表 + 读模型视图 + 函数
 *   G0-3 触发器生效 → 发布态插入自动写 change_feed 且 version=1
 *
 * 用法：
 *   npm run db:init && npm run db:seed
 *   npm run dev:api            # 另开终端
 *   npm run check:w1
 *   npm run check:w1 -- --db-only   # 跳过 HTTP 检查
 */
import { Client } from 'pg';
import { loadDotEnv } from './lib/dotenv';

loadDotEnv();
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://lcc:lcc@localhost:5432/lcc';
const API_BASE = process.env.API_BASE ?? `http://localhost:${process.env.PORT ?? '8080'}`;

const REQUIRED_TABLES = [
  'brand',
  'brand_alias',
  'cell_model',
  'spec_definition',
  'cell_spec_value',
  'media_asset',
  'cell_media',
  'dimension_annotation',
  'data_source',
  'cell_relation',
  'battery_pack',
  'app_user',
  'favorite',
  'view_history',
  'comparison_set',
  'search_log',
  'feedback',
  'admin_user',
  'audit_log',
  'import_batch',
  'change_feed',
  'release_package',
];

const REQUIRED_FUNCTIONS = ['fn_calc_quality_score', 'trg_cell_touch', 'trg_cell_change_feed'];
const REQUIRED_TRIGGERS = ['cell_model_touch', 'cell_model_change_feed'];

interface Result {
  id: string;
  label: string;
  ok: boolean;
  skipped?: boolean;
  detail: string;
}

const results: Result[] = [];

function record(id: string, label: string, ok: boolean, detail: string, skipped = false): void {
  results.push({ id, label, ok, detail, skipped });
}

async function checkHttp(): Promise<void> {
  if (process.argv.includes('--db-only')) {
    record('G0-1', 'health endpoint', false, 'skipped (--db-only)', true);
    return;
  }

  const url = `${API_BASE}/health`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const body = (await response.json()) as { status?: string; db?: string };
    const ok = response.status === 200 && body.status === 'ok' && body.db === 'up';
    record(
      'G0-1',
      `GET ${url}`,
      ok,
      ok ? 'HTTP 200, db=up' : `HTTP ${response.status}, body=${JSON.stringify(body)}`,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    record('G0-1', `GET ${url}`, false, `${reason} — 先启动 API：npm run dev:api`);
  }
}

async function checkDatabase(client: Client): Promise<void> {
  // G0-2 表
  const tableRows = await client.query<{ table_name: string }>(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  );
  const tables = new Set(tableRows.rows.map((row) => row.table_name));
  const missingTables = REQUIRED_TABLES.filter((name) => !tables.has(name));
  record(
    'G0-2a',
    'tables',
    missingTables.length === 0,
    missingTables.length === 0
      ? `${REQUIRED_TABLES.length}/${REQUIRED_TABLES.length} present`
      : `missing: ${missingTables.join(', ')}`,
  );

  // 读模型视图
  const viewRows = await client.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.views
      WHERE table_schema = 'public' AND table_name = 'v_cell_read'`,
  );
  record(
    'G0-2b',
    'view v_cell_read',
    viewRows.rowCount === 1,
    viewRows.rowCount === 1 ? 'present' : 'missing',
  );

  // 函数
  const fnRows = await client.query<{ proname: string }>(
    `SELECT proname FROM pg_proc WHERE proname = ANY($1::text[])`,
    [REQUIRED_FUNCTIONS],
  );
  const fns = new Set(fnRows.rows.map((row) => row.proname));
  const missingFns = REQUIRED_FUNCTIONS.filter((name) => !fns.has(name));
  record(
    'G0-2c',
    'functions',
    missingFns.length === 0,
    missingFns.length === 0
      ? `${REQUIRED_FUNCTIONS.length} present`
      : `missing: ${missingFns.join(', ')}`,
  );

  // 触发器
  const trgRows = await client.query<{ tgname: string }>(
    `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgname = ANY($1::text[])`,
    [REQUIRED_TRIGGERS],
  );
  const trgs = new Set(trgRows.rows.map((row) => row.tgname));
  const missingTrgs = REQUIRED_TRIGGERS.filter((name) => !trgs.has(name));
  record(
    'G0-2d',
    'triggers',
    missingTrgs.length === 0,
    missingTrgs.length === 0
      ? `${REQUIRED_TRIGGERS.length} present`
      : `missing: ${missingTrgs.join(', ')}`,
  );

  // G0-3 触发器行为：事务内插入发布态型号，验证 version 与 change_feed，然后回滚
  await client.query('BEGIN');
  try {
    const inserted = await client.query<{ id: string; version: number }>(`
      WITH new_brand AS (
        INSERT INTO brand (slug, name_en) VALUES ('w1-check-brand', 'W1 Check Brand')
        RETURNING id
      )
      INSERT INTO cell_model (slug, brand_id, model_name, model_name_norm, form_factor, chemistry, status)
      SELECT 'w1-check-18650', new_brand.id, 'W1-CHECK-18650', 'W1-CHECK-18650', 'cylindrical', 'NCM', 'published'
        FROM new_brand
      RETURNING id, version
    `);
    const row = inserted.rows[0];
    if (!row) throw new Error('insert returned no row');

    const feed = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM change_feed WHERE entity = 'cell' AND entity_id = $1`,
      [row.id],
    );
    const feedCount = Number(feed.rows[0]?.count ?? '0');

    const ok = row.version === 1 && feedCount === 1;
    record(
      'G0-3',
      'trigger behaviour',
      ok,
      `version=${row.version} (expect 1), change_feed rows=${feedCount} (expect 1)`,
    );
  } catch (error) {
    record(
      'G0-3',
      'trigger behaviour',
      false,
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    await client.query('ROLLBACK');
  }
}

async function main(): Promise<void> {
  console.log('=== LCC W1 acceptance (G0) ===');
  console.log(`database: ${DATABASE_URL.replace(/:\/\/[^@]*@/, '://***@')}`);

  await checkHttp();

  const client = new Client({ connectionString: DATABASE_URL });
  try {
    await client.connect();
  } catch (error) {
    record(
      'G0-2',
      'database connection',
      false,
      error instanceof Error ? error.message : String(error),
    );
    console.error('hint: npm run db:up');
    report();
    return;
  }

  try {
    await checkDatabase(client);
  } finally {
    await client.end();
  }

  report();
}

function report(): void {
  console.log('');
  for (const result of results) {
    const tag = result.skipped ? 'SKIP' : result.ok ? ' OK ' : 'FAIL';
    console.log(`[${tag}] ${result.id} ${result.label} — ${result.detail}`);
  }

  const failed = results.filter((result) => !result.ok && !result.skipped);
  const skipped = results.filter((result) => result.skipped);
  console.log('');
  console.log(
    `summary: ${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped`,
  );

  if (failed.length > 0) {
    process.exitCode = 1;
    console.log('G0 NOT PASSED');
  } else {
    console.log('G0 PASSED');
  }
}

void main();
