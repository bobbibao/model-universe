import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import {
  type RecommendationReportDto,
  recommendationReportQuerySchema,
  recommendationReportResponseSchema,
} from '../dto/recommendation.dto.js';
import { RecommendationReportService } from '../services/recommendation-report.service.js';
import { type RecommendationSettings, recommendationSettingsSchema } from '../dto/recommendation-settings.dto.js';
import { RecommendationSettingsService } from '../services/recommendation-settings.service.js';

@ApiTags('admin recommendations')
@Controller({ path: 'admin/recommendations', version: '1' })
@RequirePermission('marketing:manage')
export class AdminRecommendationsController {
  constructor(
    private readonly settings: RecommendationSettingsService,
    private readonly report: RecommendationReportService,
  ) {}

  @Get('report')
  @ApiOperation({ summary: 'What customers did with the recommendations in the last days' })
  @ApiOkResponse({ standardSchema: recommendationReportResponseSchema })
  readReport(
    @Query({ schema: recommendationReportQuerySchema }) { days }: { readonly days: number },
  ): Promise<RecommendationReportDto> {
    return this.report.read(days);
  }

  @Get('settings')
  @ApiOperation({ summary: 'How products are chosen' })
  @ApiOkResponse({ standardSchema: recommendationSettingsSchema })
  getSettings(): Promise<RecommendationSettings> {
    return this.settings.get();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Change how products are chosen; it applies at once' })
  @ApiOkResponse({ standardSchema: recommendationSettingsSchema })
  saveSettings(
    @Body({ schema: recommendationSettingsSchema }) settings: RecommendationSettings,
    @CurrentActor() { userId }: IActor,
  ): Promise<RecommendationSettings> {
    return this.settings.save(settings, userId);
  }
}
