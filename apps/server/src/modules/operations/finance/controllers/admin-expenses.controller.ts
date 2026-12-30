import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ExpenseDto,
  expensePageResponseSchema,
  expenseResponseSchema,
  type ListedExpenseDto,
  type ListExpensesDto,
  listExpensesSchema,
  type RecordExpenseDto,
  recordExpenseSchema,
  type ReverseExpenseDto,
  reverseExpenseSchema,
} from '../dto/expense.dto.js';
import { ExpensesService } from '../services/expenses.service.js';

@ApiTags('finance')
@RequirePermission('finance:manage')
@Controller({ path: 'admin/finance/expenses', version: '1' })
export class AdminExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @ApiOperation({ summary: 'What the shop spent in a period, the newest first; this month unless told otherwise' })
  @ApiOkResponse({ standardSchema: expensePageResponseSchema })
  list(
    @Query({ schema: listExpensesSchema }) { from, to, page, perPage, ...filter }: ListExpensesDto,
  ): Promise<IPage<ListedExpenseDto>> {
    return this.expenses.list(periodOf({ from, to }), { page, perPage }, filter);
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record an expense with the price and unit of its cost type today' })
  @ApiCreatedResponse({ standardSchema: expenseResponseSchema })
  record(
    @Body({ schema: recordExpenseSchema }) expense: RecordExpenseDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<ExpenseDto> {
    return this.expenses.record(expense, { actorUserId, requestKey });
  }

  @Post(':expenseId/reverse')
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Take an expense back with an opposite entry, on its day or on the day the money came back',
  })
  @ApiCreatedResponse({ standardSchema: expenseResponseSchema })
  reverse(
    @Param('expenseId', { schema: idSchema }) id: number,
    @Body({ schema: reverseExpenseSchema }) reversal: ReverseExpenseDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<ExpenseDto> {
    return this.expenses.reverse(id, reversal, { actorUserId, requestKey });
  }
}
