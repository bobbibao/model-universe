import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { Public } from '#platform/auth/access.decorator.js';
import { ACTOR_RESOLVER, type IActorResolver } from '#platform/auth/actor-resolver.interface.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { type ReportClientErrorDto, reportClientErrorSchema } from '../dto/incident.dto.js';

/** Of one visitor's address: a page that fails in a loop does not fill the log. */
const REPORT_LIMIT = { keyPrefix: 'client-errors', points: 20, duration: 10 * 60 };

@ApiTags('audit')
@Controller({ path: 'client-errors', version: '1' })
export class ClientErrorsController {
  private readonly limiter: RateLimiterRedis;

  constructor(
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
    @Inject(ACTOR_RESOLVER) private readonly actors: IActorResolver,
    limiters: RateLimiterFactory,
  ) {
    this.limiter = limiters.create(REPORT_LIMIT);
  }

  /** What is above the limit is dropped without a word: the page can do nothing about it. */
  @Post()
  @HttpCode(204)
  @Public()
  @ApiOperation({ summary: 'A page tells the shop about a failure in the browser of its visitor' })
  @ApiNoContentResponse()
  async report(
    @Body({ schema: reportClientErrorSchema }) { message, page, code, detail, ref }: ReportClientErrorDto,
    @Req() request: Request,
  ): Promise<void> {
    if ((await consumeRateLimit(this.limiter, request.ip ?? 'unknown')) !== null) return;
    const actor = await this.actors.resolve(request);
    this.incidents.report(
      {
        source: 'browser',
        where: page.replace(/[?#].*$/s, '') || 'unknown page',
        message,
        code,
        userId: actor?.userId,
        role: actor?.role,
        detail: [detail, request.get('user-agent')].filter(Boolean).join('\n'),
      },
      ref,
    );
  }
}
