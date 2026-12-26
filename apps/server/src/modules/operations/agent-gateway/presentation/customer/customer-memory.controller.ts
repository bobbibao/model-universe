import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ForgetCustomerCommand } from '../../application/assistant/commands/forget-customer/forget-customer.command.js';
import {
  GetCustomerMemoryQuery,
  type ICustomerMemoryView,
} from '../../application/assistant/queries/get-customer-memory/get-customer-memory.query.js';
import { customerMemoryResponseSchema } from '../dto/customer-memory.dto.js';

/** What the assistant remembers about the signed-in customer; a fact of somebody else is a 404. */
@ApiTags('assistant')
@SignedIn()
@Controller({ path: 'assistant/memory', version: '1' })
export class CustomerMemoryController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What the assistant reads of the account, and what the customer told it' })
  @ApiOkResponse({ standardSchema: customerMemoryResponseSchema })
  get(@CurrentActor() { userId }: IActor): Promise<ICustomerMemoryView> {
    return this.queryBus.execute(new GetCustomerMemoryQuery(userId));
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Forget everything the customer told the assistant' })
  @ApiNoContentResponse()
  forgetAll(@CurrentActor() { userId }: IActor): Promise<void> {
    return this.commandBus.execute(new ForgetCustomerCommand(userId, null));
  }

  @Delete(':factId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Forget one thing the customer told the assistant' })
  @ApiNoContentResponse()
  forget(@Param('factId', { schema: idSchema }) factId: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.commandBus.execute(new ForgetCustomerCommand(userId, factId));
  }
}
