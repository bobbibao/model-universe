import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type CapitalEntryDto,
  type CapitalEntryPageDto,
  capitalEntryPageResponseSchema,
  capitalEntryResponseSchema,
  type ListCapitalDto,
  listCapitalSchema,
  type ListedCapitalEntryDto,
  listedCapitalEntryResponseSchema,
  type RecordCapitalDto,
  recordCapitalSchema,
  reverseCapitalSchema,
} from '../dto/capital-entry.dto.js';
import {
  type SummaryDto,
  type SummaryQueryDto,
  summaryQuerySchema,
  summaryResponseSchema,
} from '../dto/summary.dto.js';
import { CapitalService } from '../services/capital.service.js';
import { SummaryService } from '../services/summary.service.js';

@ApiTags('capital')
@RequirePermission('capital:manage')
@Controller({ path: 'admin/finance', version: '1' })
export class AdminCapitalController {
  constructor(
    private readonly capital: CapitalService,
    private readonly summaries: SummaryService,
  ) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Capital, spending and profit of a period, by week or month; this month unless told otherwise',
  })
  @ApiOkResponse({ standardSchema: summaryResponseSchema })
  summary(@Query({ schema: summaryQuerySchema }) { from, to, groupBy }: SummaryQueryDto): Promise<SummaryDto> {
    return this.summaries.of(periodOf({ from, to }), groupBy);
  }

  @Get('capital')
  @ApiOperation({ summary: 'What the owner put into the shop and took back in a period, the newest first' })
  @ApiOkResponse({ standardSchema: capitalEntryPageResponseSchema })
  list(
    @Query({ schema: listCapitalSchema }) { from, to, kind, ...page }: ListCapitalDto,
  ): Promise<CapitalEntryPageDto> {
    return this.capital.list(periodOf({ from, to }), page, kind);
  }

  @Get('capital/:entryId')
  @ApiOperation({ summary: 'One capital entry' })
  @ApiOkResponse({ standardSchema: listedCapitalEntryResponseSchema })
  get(@Param('entryId', { schema: idSchema }) id: number): Promise<ListedCapitalEntryDto> {
    return this.capital.get(id);
  }

  @Post('capital')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record capital: what the shop started with, what is added or taken back' })
  @ApiCreatedResponse({ standardSchema: capitalEntryResponseSchema })
  record(
    @Body({ schema: recordCapitalSchema }) entry: RecordCapitalDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<CapitalEntryDto> {
    return this.capital.record(entry, { actorUserId, requestKey });
  }

  @Post('capital/:entryId/reverse')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Take a capital entry back with an opposite entry on the same day' })
  @ApiCreatedResponse({ standardSchema: capitalEntryResponseSchema })
  reverse(
    @Param('entryId', { schema: idSchema }) id: number,
    @Body({ schema: reverseCapitalSchema }) { note }: { readonly note: string },
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<CapitalEntryDto> {
    return this.capital.reverse(id, note, { actorUserId, requestKey });
  }
}
