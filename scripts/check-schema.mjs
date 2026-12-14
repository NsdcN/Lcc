/**
 * 快速校验：用 PGlite（WASM 版 PostgreSQL 16）执行 db/schema.sql 与 db/seed/seed.sql。
 *
 * 为什么需要它：本项目 90% 的业务规则在数据库里（视图/触发器/约束/索引），
 * 但 Docker 不是每次都开着。这个脚本 ~2 秒给出「DDL 还能不能跑」的反馈。
 *
 * PGlite 缺 pgcrypto / pg_trgm，因此做两处等效替换：
 *   - 去掉 CREATE EXTENSION（gen_random_uuid 在 PG13+ 内置）
 *   - gin_trgm_ops 索引降级为 btree（保留「列存在、可建索引」的验证价值）
 *
 * ⚠️ 它不能替代真实 PG：trgm 相似度搜索、分区表写入、扩展行为必须在 CI 的
 *    postgres:16 上验证（见 .github/workflows/ci.yml）。
 *
 * 用法：npm run check:schema
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const ROOT = process.cwd();

function degrade(sql) {
  return sql
    .split('\n')
    .filter((line) => !/^\s*CREATE\s+EXTENSION/i.test(line))
    .join('\n')
    .replace(/USING\s+gin\s*\(([\w."]+)\s*gin_trgm_ops\)/gi, 'USING btree ($1)');
}

function msg(error) {
  return String(error?.message ?? error)
    .split('\n')[0]
    .slice(0, 160);
}

const db = await PGlite.create();
const schema = await readFile(join(ROOT, 'db', 'schema.sql'), 'utf8');

try {
  await db.exec(schema);
  console.log('[ OK ] schema.sql executed as-is');
} catch (error) {
  console.log(`[INFO] as-is failed (${msg(error)}); retrying degraded`);
  await db.exec('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  try {
    await db.exec(degrade(schema));
    console.log('[ OK ] schema.sql executed (degraded: no extensions, trgm -> btree)');
  } catch (error2) {
    console.log(`[FAIL] schema.sql: ${msg(error2)}`);
    process.exit(1);
  }
}

const count = async (sql) => {
  const res = await db.query(sql);
  return Object.values(res.rows[0] ?? {})[0];
};

const tables = await db.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1`,
);
const views = await db.query(
  `SELECT table_name FROM information_schema.views WHERE table_schema='public' ORDER BY 1`,
);
const funcs = await db.query(
  `SELECT proname FROM pg_proc WHERE proname IN ('fn_calc_quality_score','trg_cell_touch','trg_cell_change_feed') ORDER BY 1`,
);
const triggers = await db.query(
  `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('cell_model_touch','cell_model_change_feed') ORDER BY 1`,
);
const indexes = await db.query(
  `SELECT count(*)::text AS n FROM pg_indexes WHERE schemaname='public'`,
);

console.log(`[INFO] tables=${tables.rows.length} indexes=${indexes.rows[0]?.n}`);
console.log(`[INFO] views=${views.rows.map((r) => r.table_name).join(',') || 'none'}`);
console.log(`[INFO] functions=${funcs.rows.map((r) => r.proname).join(',') || 'none'}`);
console.log(`[INFO] triggers=${triggers.rows.map((r) => r.tgname).join(',') || 'none'}`);

const seed = await readFile(join(ROOT, 'db', 'seed', 'seed.sql'), 'utf8');
try {
  await db.exec(seed);
  console.log('[ OK ] seed.sql executed');
} catch (error) {
  console.log(`[FAIL] seed.sql: ${msg(error)}`);
  process.exitCode = 1;
}

const check = async (label, sql, expect) => {
  try {
    const value = await count(sql);
    const ok = String(value) === String(expect);
    console.log(`[${ok ? ' OK ' : 'FAIL'}] ${label}: ${value} (expect ${expect})`);
    if (!ok) process.exitCode = 1;
  } catch (error) {
    console.log(`[FAIL] ${label}: ${msg(error)}`);
    process.exitCode = 1;
  }
};

console.log('--- assertions ---');
await check(
  'published cells',
  `SELECT count(*)::text FROM cell_model WHERE status='published'`,
  '6',
);
await check('change_feed rows from trigger', `SELECT count(*)::text FROM change_feed`, '6');
await check('version starts at 1', `SELECT min(version)::text FROM cell_model`, '1');
await check(
  'published_at auto-filled',
  `SELECT count(*)::text FROM cell_model WHERE published_at IS NULL`,
  '0',
);
await check('v_cell_read rows', `SELECT count(*)::text FROM v_cell_read`, '6');
await check(
  'primary image joined',
  `SELECT count(*)::text FROM v_cell_read WHERE primary_asset_id IS NOT NULL`,
  '6',
);
await check('A-grade sources', `SELECT count(*)::text FROM data_source WHERE grade='A'`, '6');
await check(
  'quality score fn',
  `SELECT fn_calc_quality_score(c)::text FROM cell_model c WHERE slug='samsung-sdi-inr21700-50e'`,
  '100',
);

const expectFail = async (label, sql) => {
  try {
    await db.exec(sql);
    console.log(`[FAIL] ${label}: expected rejection, insert succeeded`);
    process.exitCode = 1;
  } catch (error) {
    console.log(`[ OK ] ${label}: rejected`);
    void error;
  }
};

console.log('--- constraints ---');
await expectFail(
  'duplicate (brand, model) rejected',
  `INSERT INTO cell_model (slug, brand_id, model_name, model_name_norm, form_factor, chemistry)
   VALUES ('dup-test','11111111-1111-4111-8111-00000000000a','INR21700-50E','INR21700-50E','cylindrical','NCM')`,
);
await expectFail(
  'second primary image rejected',
  `INSERT INTO cell_media (cell_id, asset_id, view_angle, sort, is_primary)
   VALUES ('22222222-2222-4222-8222-000000000001','33333333-3333-4333-8333-000000000002','front',1,true)`,
);
await expectFail(
  'invalid brand slug rejected',
  `INSERT INTO brand (slug, name_en) VALUES ('Bad Slug', 'Bad')`,
);

console.log('--- query shapes ---');
try {
  const res = await db.query(`
    SELECT slug, capacity_typ_mah
      FROM v_cell_read
     WHERE capacity_typ_mah >= 4000 AND form_factor = 'cylindrical'
     ORDER BY capacity_typ_mah DESC, slug ASC
     LIMIT 5
  `);
  console.log(
    `[ OK ] filter query: ${res.rows.map((r) => `${r.slug}(${r.capacity_typ_mah})`).join(', ')}`,
  );
} catch (error) {
  console.log(`[FAIL] filter query: ${msg(error)}`);
  process.exitCode = 1;
}

try {
  const res = await db.query(`
    SELECT model_name, similarity(model_name_norm, 'INR21700') AS sim
      FROM cell_model LIMIT 1
  `);
  void res;
  console.log('[ OK ] similarity() available');
} catch (error) {
  console.log(`[SKIP] similarity() unavailable in PGlite: ${msg(error)}`);
}

console.log('');
console.log(process.exitCode ? 'SCHEMA VERIFICATION FAILED' : 'SCHEMA VERIFICATION PASSED');
