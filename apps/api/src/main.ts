import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    logger: env.nodeEnv === 'production' ? ['error', 'warn', 'log'] : ['error', 'warn', 'log'],
  });

  // 健康检查不挂在 /api/v1 下，便于负载均衡/容器探针直接访问
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.enableCors({ origin: env.nodeEnv === 'production' ? false : true });
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.enableShutdownHooks();

  await app.listen(env.port, '0.0.0.0');
  Logger.log(
    `API 已启动 http://localhost:${env.port}（前缀 /api/v1，健康检查 /health）`,
    'Bootstrap',
  );
}

void bootstrap();
