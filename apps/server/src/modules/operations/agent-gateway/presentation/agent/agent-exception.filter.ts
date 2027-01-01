import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Inject, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { AgentRefusedError, type RefusalCode } from '../../domain/actions/agent-refused.error.js';

type AgentErrorCode = RefusalCode | 'internal' | 'invalid_request' | 'platform_error' | 'unauthorized' | 'unavailable';

/** `components.schemas.Error` of the contract. */
interface IAgentError {
  readonly error: string;
  readonly code: AgentErrorCode;
  readonly reason?: string;
  readonly details?: readonly string[];
  readonly retryable?: boolean;
}

const STATUS_OF: Readonly<Record<AgentErrorCode, number>> = {
  invalid_request: 400,
  unauthorized: 401,
  agent_disabled: 403,
  approval_required: 403,
  not_found: 404,
  conflict: 409,
  overlap: 409,
  budget_exceeded: 409,
  limit_exceeded: 422,
  internal: 500,
  platform_error: 502,
  unavailable: 503,
};
const CODE_OF: Readonly<Record<DomainError['code'], AgentErrorCode>> = {
  invalid_request: 'invalid_request',
  unauthorized: 'unauthorized',
  forbidden: 'approval_required',
  not_found: 'not_found',
  conflict: 'conflict',
  rate_limited: 'unavailable',
  unavailable: 'unavailable',
};
/** Facebook or an ad platform, and not the shop itself. */
const PLATFORM_REASONS = new Set(['PLATFORM_ERROR', 'PLATFORM_NOT_CONNECTED', 'POST_UNCONFIRMED']);

const describe = (exception: unknown): IAgentError => {
  if (exception instanceof AgentRefusedError) {
    const { code, message, reason } = exception;
    return { error: message, code, ...(reason !== undefined && { reason }) };
  }
  if (exception instanceof DomainError) {
    const { code, message, reason, details, isRetryable } = exception;
    const isPlatform = reason !== undefined && PLATFORM_REASONS.has(reason);
    return {
      error: message,
      code: isPlatform ? 'platform_error' : CODE_OF[code],
      ...(reason !== undefined && { reason }),
      ...(details && { details: details.map((detail) => `${detail.path}: ${detail.message}`) }),
      ...((isPlatform || isRetryable) && { retryable: isRetryable }),
    };
  }
  // The body parser and the router.
  if (exception instanceof HttpException && exception.getStatus() < 500)
    return { error: exception.message, code: exception.getStatus() === 404 ? 'not_found' : 'invalid_request' };
  return { error: 'Internal error', code: 'internal' };
};

/** The agent reads flat errors with the codes of its contract; the filter of the api writes other ones. */
@Catch()
export class AgentExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(AgentExceptionFilter.name);

  constructor(@Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const body = describe(exception);
    const status = STATUS_OF[body.code];
    if (status >= 500) this.report(exception, body, status, host.switchToHttp().getRequest<Request>());
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }

  private report(exception: unknown, { code }: IAgentError, status: number, { path }: Request): void {
    this.logger.error(exception);
    this.incidents.report({
      source: 'api',
      where: `POST ${path}`,
      message: exception instanceof Error ? exception.message : String(exception),
      code,
      status,
      detail: exception instanceof Error ? exception.stack : undefined,
    });
  }
}
