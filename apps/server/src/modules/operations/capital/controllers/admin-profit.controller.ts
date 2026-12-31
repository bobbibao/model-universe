import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type AllocateProfitDto,
  allocateProfitSchema,
  type AllocationDto,
  allocationResponseSchema,
  type CloseWeekDto,
  closeWeekSchema,
  type ListProfitWeeksDto,
  listProfitWeeksSchema,
  type PayProfitDto,
  payProfitSchema,
  type ProfitWeekDetailDto,
  profitWeekDetailResponseSchema,
  type ProfitWeekDto,
  profitWeekSchema,
  profitWeeksResponseSchema,
  type ReverseDto,
  reverseSchema,
} from '../dto/profit-week.dto.js';
import { ProfitAllocationsService } from '../services/profit-allocations.service.js';
import { ProfitWeeksService } from '../services/profit-weeks.service.js';

const daySchema = z.iso.date();

@ApiTags('capital')
@RequirePermission('capital:manage')
@Controller({ path: 'admin/finance', version: '1' })
export class AdminProfitController {
  constructor(
    private readonly weeks: ProfitWeeksService,
    private readonly allocations: ProfitAllocationsService,
  ) {}

  @Get('profit-weeks')
  @ApiOperation({ summary: 'What the weeks of a period earned and how it was divided, the newest first' })
  @ApiOkResponse({ standardSchema: profitWeeksResponseSchema })
  listWeeks(@Query({ schema: listProfitWeeksSchema }) period: ListProfitWeeksDto): Promise<ProfitWeekDto[]> {
    return this.weeks.list(periodOf(period));
  }

  @Get('profit-weeks/:weekStart')
  @ApiOperation({ summary: 'One week with what the books say of it and its history; it is named by its Monday' })
  @ApiOkResponse({ standardSchema: profitWeekDetailResponseSchema })
  getWeek(@Param('weekStart', { schema: daySchema }) weekStart: string): Promise<ProfitWeekDetailDto> {
    return this.weeks.get(weekStart);
  }

  @Post('profit-weeks/:weekStart/close')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Write down what a finished week earned, as a new version' })
  @ApiCreatedResponse({ standardSchema: profitWeekSchema })
  closeWeek(
    @Param('weekStart', { schema: daySchema }) weekStart: string,
    @Body({ schema: closeWeekSchema }) closing: CloseWeekDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ProfitWeekDto> {
    return this.weeks.close(weekStart, closing, userId);
  }

  @Post('profit-weeks/:weekStart/allocate')
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Divide the profit of a closed week: a part stays in the business, the rest is the owner’s',
  })
  @ApiCreatedResponse({ standardSchema: allocationResponseSchema })
  allocate(
    @Param('weekStart', { schema: daySchema }) weekStart: string,
    @Body({ schema: allocateProfitSchema }) share: AllocateProfitDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<AllocationDto> {
    return this.allocations.allocate(weekStart, share, userId);
  }

  @Get('profit-allocations/:allocationId')
  @ApiOperation({ summary: 'One division of a profit with what was paid of it' })
  @ApiOkResponse({ standardSchema: allocationResponseSchema })
  getAllocation(@Param('allocationId', { schema: idSchema }) id: number): Promise<AllocationDto> {
    return this.allocations.get(id);
  }

  @Post('profit-allocations/:allocationId/reverse')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Take the division of a week back, before anything of it is paid' })
  @ApiCreatedResponse({ standardSchema: allocationResponseSchema })
  reverseAllocation(
    @Param('allocationId', { schema: idSchema }) id: number,
    @Body({ schema: reverseSchema }) { note }: ReverseDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<AllocationDto> {
    return this.allocations.reverse(id, note, userId);
  }

  @Post('profit-allocations/:allocationId/payouts')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record that the owner took money of their part; refused when the shop does not have it' })
  @ApiCreatedResponse({ standardSchema: allocationResponseSchema })
  pay(
    @Param('allocationId', { schema: idSchema }) id: number,
    @Body({ schema: payProfitSchema }) payout: PayProfitDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<AllocationDto> {
    return this.allocations.pay(id, payout, { actorUserId, requestKey });
  }

  @Post('profit-allocations/:allocationId/payouts/:payoutId/reverse')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Take a payment to the owner back: it waits to be paid again' })
  @ApiCreatedResponse({ standardSchema: allocationResponseSchema })
  reversePayout(
    @Param('allocationId', { schema: idSchema }) id: number,
    @Param('payoutId', { schema: idSchema }) payoutId: number,
    @Body({ schema: reverseSchema }) { note }: ReverseDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<AllocationDto> {
    return this.allocations.reversePayout(id, payoutId, note, { actorUserId, requestKey });
  }
}
