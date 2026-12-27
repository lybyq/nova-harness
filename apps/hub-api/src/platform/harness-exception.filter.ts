import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException, HttpStatus } from '@nestjs/common';
import { HarnessError, redact } from '@nova-cbb/harness-shared';
import type { Response } from 'express';
import { ZodError } from 'zod';

/** 将领域错误稳定映射为 HTTP 状态和脱敏 JSON，未知异常统一返回 500。 */
@Catch()
/** 把领域错误稳定映射为 HTTP 状态与脱敏 JSON，未知异常统一返回 500。 */
export class HarnessExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    if (error instanceof ZodError) {
      response.status(HttpStatus.UNPROCESSABLE_ENTITY).json({
        code: 'CONFIG_INVALID',
        message: error.issues
          .slice(0, 5)
          .map((issue) => issue.path.join('.') + ' ' + issue.message)
          .join(' / '),
      });
      return;
    }
    if (error instanceof HarnessError) {
      response.status(statusFor(error)).json({
        code: error.code,
        message: error.message,
        hint: error.hint,
        retryable: error.retryable,
        details: redact(error.details),
      });
      return;
    }
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_ERROR',
      message: '服务暂时无法完成请求，请检查 Hub 服务和数据库状态。',
    });
  }
}

function statusFor(error: HarnessError): number {
  switch (error.code) {
    case 'NOT_FOUND':
      return HttpStatus.NOT_FOUND;
    case 'AUTH_REQUIRED':
    case 'AUTH_INVALID':
      return HttpStatus.UNAUTHORIZED;
    case 'PERMISSION_DENIED':
      return HttpStatus.FORBIDDEN;
    case 'PLAN_STALE':
      return HttpStatus.CONFLICT;
    case 'CONFIG_INVALID':
    case 'PLAN_CONFLICT':
    case 'COMPATIBILITY_ERROR':
      return HttpStatus.UNPROCESSABLE_ENTITY;
    case 'SOURCE_UNAVAILABLE':
      return HttpStatus.BAD_GATEWAY;
    default:
      return HttpStatus.INTERNAL_SERVER_ERROR;
  }
}
