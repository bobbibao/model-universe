import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  bookedOrderDetailResponseSchema,
  bookedOrderPageResponseSchema,
  type OrderReviewDto,
  orderReviewResponseSchema,
  type ReviewOrderDto,
  reviewOrderSchema,
  type SearchOrdersDto,
  searchOrdersSchema,
} from '../dto/order-review.dto.js';
import {
  type IReviewedOrder,
  type IReviewedOrderDetail,
  OrderReviewsService,
} from '../services/order-reviews.service.js';

@ApiTags('finance')
@RequirePermission('finance:manage')
@Controller({ path: 'admin/finance/orders', version: '1' })
export class AdminOrderReviewsController {
  constructor(private readonly reviews: OrderReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Orders placed in a period with what is known of their costs, the newest first' })
  @ApiOkResponse({ standardSchema: bookedOrderPageResponseSchema })
  search(
    @Query({ schema: searchOrdersSchema }) { from, to, q, ...page }: SearchOrdersDto,
  ): Promise<IPage<IReviewedOrder>> {
    return this.reviews.search(periodOf({ from, to }), q, page);
  }

  @Get(':orderId')
  @ApiOperation({ summary: 'One order with its expenses, its waybills and every review of its costs' })
  @ApiOkResponse({ standardSchema: bookedOrderDetailResponseSchema })
  get(@Param('orderId', { schema: idSchema }) id: number): Promise<IReviewedOrderDetail> {
    return this.reviews.get(id);
  }

  @Post(':orderId/reviews')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Write down what the goods of an order cost, as a new version' })
  @ApiCreatedResponse({ standardSchema: orderReviewResponseSchema })
  save(
    @Param('orderId', { schema: idSchema }) id: number,
    @Body({ schema: reviewOrderSchema }) review: ReviewOrderDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<OrderReviewDto> {
    return this.reviews.save(id, review, userId);
  }
}
