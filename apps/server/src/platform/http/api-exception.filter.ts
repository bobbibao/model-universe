import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Optional,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { DomainError, type ErrorCode } from '#common/domain/domain.error.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import type { IActorRequest } from '../auth/actor-request.interface.js';
import { type ApiError, apiErrorSchema } from './api-error.schema.js';

const DOMAIN_STATUS: Record<ErrorCode, HttpStatus> = {
  invalid_request: HttpStatus.BAD_REQUEST,
  unauthorized: HttpStatus.UNAUTHORIZED,
  forbidden: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  conflict: HttpStatus.CONFLICT,
  rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
};
const HTTP_CODES = new Map<number, ApiError['code']>(
  Object.entries(DOMAIN_STATUS).map(([code, status]) => [status, apiErrorSchema.shape.code.parse(code)]),
);
const RETRYABLE_STATUS = new Set<number>([HttpStatus.TOO_MANY_REQUESTS, HttpStatus.SERVICE_UNAVAILABLE]);
const INTERNAL_ERROR: ApiError = { error: 'Something went wrong. Please try again.', code: 'internal' };

/** What the validation pipe and the idempotency interceptor add to the body of their exceptions. */
const exceptionBodySchema = z.object({
  code: z.string().optional().catch(undefined),
  details: apiErrorSchema.shape.details.catch(undefined),
});
/** Errors of the body parser (`http-errors`), such as a body that is too large. */
const clientErrorSchema = z.object({
  statusCode: z.int().min(400).max(499),
  expose: z.literal(true),
  message: z.string(),
});

/** Postgres keeps no NUL character in a text: 22021 for a column, 22P05 inside JSON. */
const unstorableTextSchema = z.object({ original: z.object({ code: z.enum(['22021', '22P05']) }) });

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(@Optional() @Inject(INCIDENT_LOG) private readonly incidents?: IIncidentLog) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const { status, body } = this.describe(exception);
    const reference = this.report(exception, { status, body }, http.getRequest<IActorRequest>());
    if (response.headersSent) {
      response.destroy();
      return;
    }
    if (exception instanceof RateLimitedError) response.setHeader('Retry-After', exception.retryAfterSeconds);
    response.status(status).json({ ...body, ...(reference !== undefined && { reference }) });
  }

  /** Tells the shop about a failure of ours or of a service we need; a refusal of the framework is neither. */
  private report(
    exception: unknown,
    { status, body }: { readonly status: number; readonly body: ApiError },
    { method, originalUrl, actor }: IActorRequest,
  ): string | undefined {
    const isFailure = status >= 500 && !(exception instanceof HttpException && this.isExpected(status));
    if (!isFailure) return undefined;
    return this.incidents?.report({
      source: 'api',
      where: `${method} ${originalUrl.replace(/\?.*$/, '')}`,
      message: exception instanceof Error ? exception.message : String(exception),
      code: body.reason ?? body.code,
      status,
      userId: actor?.userId,
      role: actor?.role,
      detail: exception instanceof Error ? exception.stack : undefined,
    });
  }

  private describe(exception: unknown): { readonly status: number; readonly body: ApiError } {
    if (exception instanceof DomainError) {
      const status = DOMAIN_STATUS[exception.code];
      if (exception.code === 'unavailable') this.logger.warn(exception);
      return {
        status,
        body: {
          error: exception.message,
          code: exception.code,
          ...(exception.reason !== undefined && { reason: exception.reason }),
          ...(exception.details && { details: [...exception.details] }),
          ...(exception.isRetryable && { retryable: true }),
        },
      };
    }
    if (exception instanceof HttpException && this.isExpected(exception.getStatus())) {
      const status = exception.getStatus();
      const { code, details } = exceptionBodySchema.catch({}).parse(exception.getResponse());
      const reason = exception.errorCode ?? code;
      return {
        status,
        body: {
          ...this.httpError(status, exception.message),
          ...(reason !== undefined && { reason }),
          ...(details && { details }),
          ...(reason === 'IDEMPOTENCY_KEY_IN_USE' && { retryable: true }),
        },
      };
    }
    const clientError = clientErrorSchema.safeParse(exception);
    if (clientError.success) {
      const { statusCode, message } = clientError.data;
      return { status: statusCode, body: this.httpError(statusCode, message) };
    }
    if (unstorableTextSchema.safeParse(exception).success)
      return {
        status: HttpStatus.BAD_REQUEST,
        body: this.httpError(HttpStatus.BAD_REQUEST, 'A text has characters that cannot be kept.'),
      };
    this.logger.error(exception);
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: INTERNAL_ERROR };
  }

  /** Any other 5xx is a fault of ours: logged, and answered without its message. */
  private isExpected(status: number): boolean {
    return status < 500 || HTTP_CODES.has(status);
  }

  private httpError(status: number, message: string): ApiError {
    return {
      error: message,
      code: HTTP_CODES.get(status) ?? 'invalid_request',
      ...(RETRYABLE_STATUS.has(status) && { retryable: true }),
    };
  }
}
