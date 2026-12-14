/**
 * .env 加载器（副本，见 scripts/lib/dotenv.ts 的说明）。
 *
 * API 由 `npm run dev:api` 启动时 cwd 为 apps/api，因此会依次尝试
 * apps/api/.env 与仓库根的 .env。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CANDIDATES = ['.env', '../../.env'];

export function loadDotEnv(): void {
  for (const candidate of CANDIDATES) {
    const path = join(process.cwd(), candidate);
    if (!existsSync(path)) continue;

    const text = readFileSync(path, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      const eq = line.indexOf('=');
      if (eq <= 0) continue;

      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
    return;
  }
}
