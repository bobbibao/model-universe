import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
  UseFilters,
  UseGuards,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import { Public } from '#platform/auth/access.decorator.js';
import { ApplyAgentRequestCommand } from '../../application/actions/commands/apply-agent-request/apply-agent-request.command.js';
import { RevertAgentActionCommand } from '../../application/actions/commands/revert-agent-action/revert-agent-action.command.js';
import { AgentRefusedError } from '../../domain/actions/agent-refused.error.js';
import { type IAgentAnswer, type IAgentRequest, REVERT } from '../../domain/actions/agent-request.js';
import { requestHash } from '../../domain/actions/request-hash.js';
import { AgentExceptionFilter } from './agent-exception.filter.js';
import { parseContext, parseKey, traceIdOf } from './agent-headers.js';
import { orderSchemaOf } from './agent-order.schema.js';
import { AgentTokenGuard } from './agent-token.guard.js';

interface IAgentHeaders {
  readonly 'idempotency-key'?: string;
  readonly 'x-agent-approval'?: string;
  readonly 'x-agent-context'?: string;
  readonly traceparent?: string;
}

const bodySchema = z.looseObject({ dry_run: z.boolean().optional() });

const invalid = ({ issues }: z.ZodError): InvalidRequestError => {
  const details = issues.map(({ path, message }) => ({ path: path.join('.') || 'body', message }));
  return new InvalidRequestError(details.map(({ path, message }) => `${path}: ${message}`).join('; '), { details });
};

const requestOf = (headers: IAgentHeaders, endpoint: string, body: unknown): IAgentRequest => ({
  endpoint,
  idempotencyKey: parseKey(headers['idempotency-key']),
  requestHash: requestHash(endpoint, body),
  context: parseContext(headers['x-agent-context']),
  traceId: traceIdOf(headers.traceparent),
});

/**
 * The writes of the shop agent, `packages/contracts/openapi/web-agent-api.yaml`; that file documents them, not the one
 * of the shop. The agent keeps its addresses, so they have no version of ours.
 */
@Public()
@UseGuards(AgentTokenGuard)
@UseFilters(AgentExceptionFilter)
@ApiExcludeController()
@Controller({ path: 'agent/v1', version: VERSION_NEUTRAL })
export class AgentApiController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('actions/:key/revert')
  @HttpCode(200)
  revert(@Param('key') ofKey: string, @Headers() headers: IAgentHeaders): Promise<IAgentAnswer> {
    return this.commandBus.execute(new RevertAgentActionCommand(requestOf(headers, REVERT, { of_key: ofKey }), ofKey));
  }

  @Post('*path')
  @HttpCode(200)
  apply(
    @Param('path') path: string[],
    @Headers() headers: IAgentHeaders,
    @Body() written: unknown,
  ): Promise<IAgentAnswer> {
    const schema = orderSchemaOf(path);
    if (!schema) throw new AgentRefusedError('not_found', `The Agent API has no ${path.join('/')}`);
    const parsed = bodySchema.safeParse(written ?? {});
    if (!parsed.success) throw invalid(parsed.error);
    const { dry_run: isDryRun = false, ...body } = parsed.data;
    const order = schema.safeParse(body);
    if (!order.success) throw invalid(order.error);
    // A preview uses no key, but a grant for it still names one.
    const request = requestOf(headers, path.join('/'), body);
    return this.commandBus.execute(
      new ApplyAgentRequestCommand(request, order.data, headers['x-agent-approval'] ?? null, isDryRun),
    );
  }
}
