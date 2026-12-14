import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { type Observable, tap } from 'rxjs';

export interface RequestWithId extends Request {
  requestId?: string;
}

/** 全链路 requestId：响应头回传，日志里带，出错时返回给用户便于排查 */
@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithId>();
    const res = http.getResponse<Response>();
    const requestId = randomUUID();
    const startedAt = Date.now();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    return next.handle().pipe(
      tap({
        next: () => this.log(req, res, requestId, startedAt),
        error: () => this.log(req, res, requestId, startedAt),
      }),
    );
  }

  private log(req: RequestWithId, res: Response, requestId: string, startedAt: number): void {
    this.logger.log(
      JSON.stringify({
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - startedAt,
      }),
    );
  }
}
