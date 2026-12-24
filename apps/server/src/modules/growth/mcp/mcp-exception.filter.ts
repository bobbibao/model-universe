import { type ArgumentsHost, Catch, type ExceptionFilter, Inject, Logger } from '@nestjs/common';
import type { CallToolResult } from '@modelcontextprotocol/server';
import type { McpContext } from '@nestjs/mcp';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { DomainError } from '#common/domain/domain.error.js';

/** Answers a failed tool call with words for the model that made it; the filter of the api only answers HTTP. */
@Catch()
export class McpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(McpExceptionFilter.name);

  constructor(@Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog) {}

  catch(exception: unknown, host: ArgumentsHost): CallToolResult {
    if (exception instanceof DomainError && exception.code !== 'unavailable') return this.refusal(exception.message);
    this.logger.error(exception);
    const { name } = host.getArgByIndex<McpContext>(1);
    this.incidents.report({
      source: 'api',
      where: `MCP ${name}`,
      message: exception instanceof Error ? exception.message : String(exception),
      detail: exception instanceof Error ? exception.stack : undefined,
    });
    return this.refusal('Something went wrong. Please try again.');
  }

  private refusal(text: string): CallToolResult {
    return { content: [{ type: 'text', text }], isError: true };
  }
}
