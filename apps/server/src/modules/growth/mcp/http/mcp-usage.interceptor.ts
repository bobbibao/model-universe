import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { type Observable, tap } from 'rxjs';
import { DomainError } from '#common/domain/domain.error.js';
import { type CallOutcome, McpUsageService } from '../services/mcp-usage.service.js';

/** The shop said no, as opposed to: the shop failed. */
export const isRefusal = (error: unknown): error is DomainError =>
  error instanceof DomainError && error.code !== 'unavailable';

/** Counts each call of a tool, without making anybody wait for it. */
@Injectable()
export class McpUsageInterceptor implements NestInterceptor {
  constructor(private readonly usage: McpUsageService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const tool = McpExecutionContext.create(context).getName();
    const count = (outcome: CallOutcome): void => {
      if (tool !== undefined) void this.usage.count(tool, outcome);
    };
    return next.handle().pipe(
      tap({
        next: () => {
          count('answered');
        },
        error: (error: unknown) => {
          count(isRefusal(error) ? 'answered' : 'error');
        },
      }),
    );
  }
}
