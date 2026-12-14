/**
 * 迁移运行器（零依赖，基于 pg）。
 *
 * 约定：
 *   - db/schema.sql 视为 0001_init，首次执行时登记到 schema_migrations
 *   - db/migrations/*.sql 按文件名排序，未登记的依次执行
 *   - 每个文件在独立事务中执行，失败即回滚并中止
 *
 * 用法：
 *   npm run db:init          # 应用未执行的迁移
 *   npm run db:reset         # 仅开发环境：drop schema 后重放
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from 'pg';
import { loadDotEnv } from './lib/dotenv';

loadDotEnv();
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://lcc:lcc@localhost:5432/lcc';
const ROOT = process.cwd();

interface Step {
  version: string;
  file: string;
}

async function collectSteps(): Promise<Step[]> {
  const steps: Step[] = [{ version: '0001_init', file: 'db/schema.sql' }];
  const dir = join(ROOT, 'db', 'migrations');
  let files: string[] = [];
  try {
    files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  } catch {
    files = [];
  }
  for (const file of files) {
    steps.push({ version: file.replace(/\.sql$/i, ''), file: `db/migrations/${file}` });
  }
  return steps;
}

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const client = new Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
  } catch (error) {
    console.error(`[FAIL] cannot connect to database: ${DATABASE_URL}`);
    console.error(`       ${error instanceof Error ? error.message : String(error)}`);
    console.error('       hint: npm run db:up');
    process.exitCode = 1;
    return;
  }

  try {
    if (reset) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('refuse to --reset in production');
      }
      console.log('[WARN] dropping schema public (dev only)');
      await client.query('DROP SCHEMA IF EXISTS public CASCADE');
      await client.query('CREATE SCHEMA public');
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const appliedRows = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations',
    );
    const applied = new Set(appliedRows.rows.map((row) => row.version));

    const steps = await collectSteps();
    let executed = 0;

    for (const step of steps) {
      if (applied.has(step.version)) {
        console.log(`[SKIP] ${step.version}`);
        continue;
      }

      const sql = await readFile(join(ROOT, step.file), 'utf8');
      const startedAt = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [step.version]);
        await client.query('COMMIT');
        console.log(`[ OK ] ${step.version} (${Date.now() - startedAt}ms) ${step.file}`);
        executed += 1;
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`[FAIL] ${step.version} ${step.file}`);
        console.error(`       ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
        return;
      }
    }

    console.log(executed === 0 ? 'database is up to date' : `applied ${executed} migration(s)`);
  } finally {
    await client.end();
  }
}

void main();
