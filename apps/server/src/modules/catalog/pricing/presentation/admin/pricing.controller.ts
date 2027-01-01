import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ApproveCostsCommand } from '../../application/commands/approve-costs/approve-costs.command.js';
import { ApproveSellingPriceCommand } from '../../application/commands/approve-selling-price/approve-selling-price.command.js';
import { ProposeCostsCommand } from '../../application/commands/propose-costs/propose-costs.command.js';
import { WithdrawCostsCommand } from '../../application/commands/withdraw-costs/withdraw-costs.command.js';
import {
  type IProductPricesPage,
  ListProductPricesQuery,
} from '../../application/queries/list-product-prices/list-product-prices.query.js';
import type { ICostProfileRecord } from '../../domain/unit-cost.js';
import {
  costsResponseSchema,
  type ListProductPricesDto,
  listProductPricesSchema,
  productPricesPageResponseSchema,
  type ProposeCostsDto,
  proposeCostsSchema,
} from '../dto/pricing.dto.js';

@ApiTags('pricing')
@Controller({ path: 'admin/pricing', version: '1' })
@RequirePermission('pricing:manage')
export class PricingController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('products')
  @ApiOperation({ summary: "The shop's own products with their prices, costs and what waits for an approval" })
  @ApiOkResponse({ standardSchema: productPricesPageResponseSchema })
  list(
    @Query({ schema: listProductPricesSchema }) { q, filter, ...page }: ListProductPricesDto,
  ): Promise<IProductPricesPage> {
    return this.queryBus.execute(new ListProductPricesQuery(page, q, filter));
  }

  @Post('products/:productId/selling-price/approval')
  @HttpCode(204)
  @ApiOperation({ summary: 'Approve the selling price S, so the shop offers to buy the model back' })
  @ApiNoContentResponse()
  approveSellingPrice(
    @Param('productId', { schema: idSchema }) productId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new ApproveSellingPriceCommand(productId, userId));
  }

  @Post('products/:productId/costs')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Propose what one unit costs; another admin approves it' })
  @ApiCreatedResponse({ standardSchema: costsResponseSchema })
  proposeCosts(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: proposeCostsSchema }) { reason, ...costs }: ProposeCostsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICostProfileRecord> {
    return this.commandBus.execute(new ProposeCostsCommand({ productId, costs, reason, proposedByUserId: userId }));
  }

  @Post('costs/:costProfileId/approval')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve costs somebody else proposed' })
  @ApiOkResponse({ standardSchema: costsResponseSchema })
  approveCosts(
    @Param('costProfileId', { schema: idSchema }) costProfileId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICostProfileRecord> {
    return this.commandBus.execute(new ApproveCostsCommand(costProfileId, userId));
  }

  @Post('costs/:costProfileId/withdrawal')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a draft back' })
  @ApiOkResponse({ standardSchema: costsResponseSchema })
  withdrawCosts(
    @Param('costProfileId', { schema: idSchema }) costProfileId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICostProfileRecord> {
    return this.commandBus.execute(new WithdrawCostsCommand(costProfileId, userId));
  }
}
