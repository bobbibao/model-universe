import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type CompetitorDto,
  competitorResponseSchema,
  competitorsResponseSchema,
  type RemovedDto,
  removedResponseSchema,
  type SaveCompetitorDto,
  saveCompetitorSchema,
} from '../dto/competitor.dto.js';
import { CompetitorsService } from '../services/competitors.service.js';

@ApiTags('market')
@RequirePermission('market:manage')
@Controller({ path: 'admin/market/competitors', version: '1' })
export class AdminCompetitorsController {
  constructor(private readonly competitors: CompetitorsService) {}

  @Get()
  @RequirePermission('market:read')
  @ApiOperation({ summary: 'The shops we compare ourselves with, by name' })
  @ApiOkResponse({ standardSchema: competitorsResponseSchema })
  list(): Promise<CompetitorDto[]> {
    return this.competitors.list();
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add a competitor' })
  @ApiCreatedResponse({ standardSchema: competitorResponseSchema })
  create(@Body({ schema: saveCompetitorSchema }) competitor: SaveCompetitorDto): Promise<CompetitorDto> {
    return this.competitors.create(competitor);
  }

  @Put(':competitorId')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Change a competitor' })
  @ApiOkResponse({ standardSchema: competitorResponseSchema })
  update(
    @Param('competitorId', { schema: idSchema }) id: number,
    @Body({ schema: saveCompetitorSchema }) competitor: SaveCompetitorDto,
  ): Promise<CompetitorDto> {
    return this.competitors.update(id, competitor);
  }

  @Post(':competitorId/remove')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Delete a competitor with the prices and campaigns seen there' })
  @ApiOkResponse({ standardSchema: removedResponseSchema })
  async remove(@Param('competitorId', { schema: idSchema }) id: number): Promise<RemovedDto> {
    await this.competitors.remove(id);
    return { removed: true };
  }
}
