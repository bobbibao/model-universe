import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { UnavailableError } from '#common/domain/errors.js';
import { PublicOrSignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { OptionalActor } from '#platform/auth/current-actor.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import { visitorKeyOf } from '../../domain/assistant/visitor-key.js';
import {
  AnswerCustomerQuery,
  type AssistantProgress,
  type IAssistantReply,
} from '../../application/assistant/queries/answer-customer/answer-customer.query.js';
import { type AskAssistantDto, askAssistantSchema, assistantEventSchema } from '../dto/assistant.dto.js';
import { AssistantTurns } from './assistant.turns.js';

/** The shopping assistant of the storefront, for guests and signed-in customers. */
@ApiTags('assistant')
@Controller({ path: 'assistant', version: '1' })
export class AssistantController {
  private readonly visitorSecret: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly queryBus: QueryBus,
    private readonly turns: AssistantTurns,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
  ) {
    const secret: string | undefined = config.get('AGENT_ACTOR_SECRET', { infer: true });
    // Without it there is no agent that answers.
    this.visitorSecret = secret ?? '';
  }

  @Post('chat')
  @HttpCode(200)
  @PublicOrSignedIn()
  @ApiOperation({ summary: 'Ask the assistant; each line of the answer is one JSON event, the last one the reply' })
  @ApiProduces('application/x-ndjson')
  @ApiOkResponse({ standardSchema: assistantEventSchema })
  async chat(
    @Body({ schema: askAssistantSchema }) question: AskAssistantDto,
    @OptionalActor() actor: IActor | null,
    @Req() { ip = 'unknown' }: Request,
    @Res() response: Response,
  ): Promise<void> {
    const left = new AbortController();
    response.on('close', () => {
      left.abort();
    });
    await this.turns.take(ip, async () => {
      if (!left.signal.aborted) await this.answer(question, { actor, ip }, response, left.signal);
    });
  }

  private async answer(
    question: AskAssistantDto,
    { actor, ip }: { readonly actor: IActor | null; readonly ip: string },
    response: Response,
    signal: AbortSignal,
  ): Promise<void> {
    const customerUserId = actor?.userId ?? null;
    const visitorKey = visitorKeyOf(customerUserId, ip, this.visitorSecret);
    response.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      // A proxy that collects the answer would hold the lines back.
      'X-Accel-Buffering': 'no',
    });
    const send = (
      event: AssistantProgress | (IAssistantReply & { type: 'reply' }) | ReturnType<typeof this.failure>,
    ) => {
      if (!signal.aborted) response.write(`${JSON.stringify(event)}\n`);
    };
    try {
      const reply = await this.queryBus.execute(
        new AnswerCustomerQuery(question, customerUserId, visitorKey, signal, send),
      );
      send({ type: 'reply', ...reply });
    } catch (error) {
      // Nobody listens any more: that is no failure.
      if (!signal.aborted) send(this.failure(error, actor));
    }
    response.end();
  }

  /** The status is out already, so the failure is a line, and the shop is told here. */
  private failure(error: unknown, actor: IActor | null) {
    const code = error instanceof UnavailableError ? 'unavailable' : 'internal';
    const reason = error instanceof UnavailableError ? error.reason : undefined;
    const reference = this.incidents.report({
      source: 'api',
      where: 'POST /api/v1/assistant/chat',
      message: error instanceof Error ? error.message : String(error),
      code: reason ?? code,
      status: code === 'unavailable' ? 503 : 500,
      userId: actor?.userId,
      role: actor?.role,
      detail: error instanceof Error ? error.stack : undefined,
    });
    return {
      type: 'error' as const,
      error: 'The assistant could not answer. Please try again in a moment.',
      code,
      ...(reason !== undefined && { reason }),
      reference,
      retryable: true,
    };
  }
}
