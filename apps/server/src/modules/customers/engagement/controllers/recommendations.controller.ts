import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicOrSignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { OptionalActor } from '#platform/auth/current-actor.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { BehaviorService } from '../services/behavior.service.js';
import {
  type RecommendationsQueryDto,
  recommendationsQuerySchema,
  recommendationsResponseSchema,
  type RecordRecommendationEventDto,
  recordRecommendationEventSchema,
} from '../dto/recommendation.dto.js';
import { RecommendationsService } from '../services/recommendations.service.js';

@ApiTags('recommendations')
@Controller({ path: 'recommendations', version: '1' })
export class RecommendationsController {
  constructor(
    private readonly recommendations: RecommendationsService,
    private readonly behavior: BehaviorService,
  ) {}

  @Get()
  @PublicOrSignedIn()
  @ApiOperation({ summary: 'Products that fit this visitor and this place in the shop' })
  @ApiOkResponse({ standardSchema: recommendationsResponseSchema })
  list(
    @Query({ schema: recommendationsQuerySchema }) query: RecommendationsQueryDto,
    @OptionalActor() actor: IActor | null,
  ): ReturnType<RecommendationsService['list']> {
    return this.recommendations.list(query, actor?.userId ?? null);
  }

  @Post('events')
  @HttpCode(204)
  @PublicOrSignedIn()
  @LimitRequests({ name: 'recommendation-events', max: 3000 })
  @ApiOperation({ summary: 'Tell what a visitor looked at, searched for or did with a recommendation' })
  @ApiNoContentResponse()
  record(
    @Body({ schema: recordRecommendationEventSchema }) event: RecordRecommendationEventDto,
    @OptionalActor() actor: IActor | null,
  ): Promise<void> {
    return this.behavior.record(event, actor?.userId ?? null);
  }
}
