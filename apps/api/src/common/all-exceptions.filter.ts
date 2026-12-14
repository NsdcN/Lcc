import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithId } from './request-id.interceptor';

interface ErrorBody {
  code: string;
  message: string;
  requestId?: string;
  details?: unknown;
}

/** 统一错误信封：{ error: { code, message, requestId, details } } */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();
    const requestId = request.requestId;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorBody = {
      code: 'INTERNAL_ERROR',
      message: '服务内部错误，请稍后重试',
      requestId,
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        body = { code: mapCode(status), message: payload, requestId };
      } else if (payload && typeof payload === 'object') {
        const obj = payload as Record<string, unknown>;
        body = {
          code: typeof obj.code === 'string' ? obj.code : mapCode(status),
          message: typeof obj.message === 'string' ? obj.message : exception.message,
          requestId,
          details: obj.details,
        };
      }
    } else if (exception instanceof Error) {
      // 未预期异常：日志留全貌，响应只给 requestId，避免泄露堆栈
      this.logger.error(
        JSON.stringify({ requestId, path: request.url, message: exception.message }),
        exception.stack,
      );
    }

    response.status(status).json({ error: body });
  }
}

function mapCode(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION_FAILED';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'SERVICE_UNAVAILABLE';
    default:
      return 'INTERNAL_ERROR';
  }
}
