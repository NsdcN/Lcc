import { loadDotEnv } from './dotenv';

export interface AppEnv {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  logLevel: string;
}

/**
 * 极简环境变量加载：启动即校验，错误早暴露。
 * 刻意不引 @nestjs/config —— W1 阶段少一个依赖就少一处升级负担（见选型分析 §7）。
 */
export function loadEnv(): AppEnv {
  loadDotEnv();

  const databaseUrl = process.env.DATABASE_URL ?? 'postgres://lcc:lcc@localhost:5432/lcc';
  const rawPort = process.env.PORT ?? '8080';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT 非法：${rawPort}`);
  }
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL 必须以 postgres:// 或 postgresql:// 开头');
  }

  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port,
    databaseUrl,
    logLevel: process.env.LOG_LEVEL ?? 'info',
  };
}
