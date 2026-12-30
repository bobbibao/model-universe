import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ExpenseDraftDto,
  expenseDraftResponseSchema,
  expenseDraftsResponseSchema,
  type ExpenseDto,
  expenseResponseSchema,
  type PayExpenseDraftDto,
  payExpenseDraftSchema,
  removedExpenseDraftResponseSchema,
  removeExpenseDraftSchema,
  type SaveExpenseDraftDto,
  saveExpenseDraftSchema,
} from '../dto/expense.dto.js';
import { ExpenseDraftsService } from '../services/expense-drafts.service.js';

@ApiTags('finance')
@RequirePermission('finance:manage')
@Controller({ path: 'admin/finance/expense-drafts', version: '1' })
export class AdminExpenseDraftsController {
  constructor(private readonly drafts: ExpenseDraftsService) {}

  @Get()
  @ApiOperation({ summary: 'What the shop still has to pay, the first on top; no report counts it' })
  @ApiOkResponse({ standardSchema: expenseDraftsResponseSchema })
  list(): Promise<ExpenseDraftDto[]> {
    return this.drafts.list();
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Note an expense that is not paid yet' })
  @ApiCreatedResponse({ standardSchema: expenseDraftResponseSchema })
  add(
    @Body({ schema: saveExpenseDraftSchema }) draft: SaveExpenseDraftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ExpenseDraftDto> {
    return this.drafts.add(draft, userId);
  }

  @Post(':draftId/pay')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'It was paid: write it into the books on the day the money left' })
  @ApiCreatedResponse({ standardSchema: expenseResponseSchema })
  pay(
    @Param('draftId', { schema: idSchema }) id: number,
    @Body({ schema: payExpenseDraftSchema }) payment: PayExpenseDraftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ExpenseDto> {
    return this.drafts.pay(id, payment, userId);
  }

  @Post(':draftId/remove')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Drop an expense that will not be paid' })
  @ApiOkResponse({ standardSchema: removedExpenseDraftResponseSchema })
  async remove(
    @Param('draftId', { schema: idSchema }) id: number,
    @Body({ schema: removeExpenseDraftSchema }) { expectedVersion }: { readonly expectedVersion: number },
  ): Promise<{ removed: true }> {
    await this.drafts.remove(id, expectedVersion);
    return { removed: true };
  }
}
