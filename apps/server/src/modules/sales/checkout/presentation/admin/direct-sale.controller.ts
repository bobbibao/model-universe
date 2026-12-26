import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import { SellDirectlyCommand } from '../../application/direct-sales/commands/sell-directly/sell-directly.command.js';
import { placedOrderResponseSchema } from '../dto/checkout.dto.js';
import {
  type CustomerMatchesDto,
  customerMatchesResponseSchema,
  type FindCustomersDto,
  findCustomersSchema,
  type SellDirectlyDto,
  sellDirectlySchema,
  toDirectSale,
} from '../dto/direct-sale.dto.js';

/** Sales staff make themselves. They pick the goods from `admin/products` and price them with `cart/quote`. */
@ApiTags('checkout')
@RequirePermission('orders:process')
@Controller({ path: 'admin/direct-sales', version: '1' })
export class DirectSaleController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly identity: IdentityFacade,
  ) {}

  @Get('customers')
  @ApiOperation({ summary: 'Find the account of the customer by email address, phone or name' })
  @ApiOkResponse({ standardSchema: customerMatchesResponseSchema })
  findCustomers(@Query({ schema: findCustomersSchema }) { q }: FindCustomersDto): Promise<CustomerMatchesDto> {
    return this.identity.findCustomers(q);
  }

  @Post()
  @ApiOperation({ summary: 'Sell goods at the counter or for a customer on the phone' })
  @ApiCreatedResponse({ standardSchema: placedOrderResponseSchema })
  async sell(
    @Body({ schema: sellDirectlySchema }) { requestKey, ...sale }: SellDirectlyDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<{ orderId: number }> {
    return {
      orderId: await this.commandBus.execute(new SellDirectlyCommand(userId, requestKey, toDirectSale(sale))),
    };
  }
}
