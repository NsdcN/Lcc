/**
 * 极简 .env 加载器（20 行，零依赖）。
 *
 * 为什么不用 dotenv：单人项目里少一个依赖就少一处升级负担（见选型分析 §7）。
 * 行为约定：
 *   - 只在 process.env 未定义该键时写入（shell 里显式设置的值优先）
 *   - 依次尝试 ./.env 与 ../../.env（脚本从仓库根运行，API 从 apps/api 运行）
 *
 * 注：apps/api/src/config/dotenv.ts 是同一实现的副本，两者运行根目录不同，
 * 为避免 scripts 反向依赖 app 内部结构而有意分开，修改时请同步。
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
