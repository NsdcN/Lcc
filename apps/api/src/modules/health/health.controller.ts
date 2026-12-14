import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DbService } from '../../db/db.service';

export const API_VERSION = '0.1.0';

@Controller('health')
export class HealthController {
  private readonly startedAt = Date.now();

  constructor(private readonly db: DbService) {}

  /**
   * G0-1 验收点：curl -s localhost:8080/health
   * 期望 {"status":"ok","db":"up"}；数据库不可用时返回 503 而非 200。
   */
  @Get()
  async check(): Promise<{
    status: string;
    db: string;
    version: string;
    uptimeSec: number;
  }> {
    try {
      await this.db.ping();
    } catch (error) {
      throw new ServiceUnavailableException({
        code: 'DB_UNAVAILABLE',
        message: '数据库不可用',
        details: { reason: error instanceof Error ? error.message : 'unknown' },
      });
    }

    return {
      status: 'ok',
      db: 'up',
      version: API_VERSION,
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }
}
