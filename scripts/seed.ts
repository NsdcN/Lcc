/**
 * 种子数据：执行 db/seed/seed.sql。
 * 已有数据时默认跳过，避免把生产库当开发库用。
 *
 * 用法：npm run db:seed [-- --force]
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from 'pg';
import { loadDotEnv } from './lib/dotenv';

loadDotEnv();
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://lcc:lcc@localhost:5432/lcc';

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const existing = await client.query<{ count: string }>('SELECT count(*)::text FROM cell_model');
    const count = Number(existing.rows[0]?.count ?? '0');

    if (count > 0 && !force) {
      console.log(`[SKIP] cell_model already has ${count} row(s); use --force to seed anyway`);
      return;
    }

    const sql = await readFile(join(process.cwd(), 'db', 'seed', 'seed.sql'), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }

    const after = await client.query<{ cells: string; sources: string }>(`
      SELECT (SELECT count(*) FROM cell_model)::text AS cells,
             (SELECT count(*) FROM data_source)::text AS sources
    `);
    const row = after.rows[0];
    console.log(`[ OK ] seeded: cells=${row?.cells ?? '?'} sources=${row?.sources ?? '?'}`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(`[FAIL] seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
