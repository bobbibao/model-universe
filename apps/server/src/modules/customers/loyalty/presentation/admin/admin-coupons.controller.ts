import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AddCouponCommand } from '../../application/commands/add-coupon/add-coupon.command.js';
import { ChangeCouponCommand } from '../../application/commands/change-coupon/change-coupon.command.js';
import { RemoveCouponCommand } from '../../application/commands/remove-coupon/remove-coupon.command.js';
import { ListCouponsQuery } from '../../application/queries/list-coupons/list-coupons.query.js';
import type { ICouponRecord, ICouponTerms } from '../../domain/coupon-terms.policy.js';
import {
  couponPageResponseSchema,
  couponResponseSchema,
  type CouponTermsDto,
  couponTermsSchema,
  type ListCouponsDto,
  listCouponsSchema,
} from '../dto/coupon.dto.js';

const toTerms = ({ startsAt, expiresAt, ...terms }: CouponTermsDto): ICouponTerms => ({
  ...terms,
  startsAt: new Date(startsAt),
  expiresAt: new Date(expiresAt),
});

@ApiTags('loyalty')
@RequirePermission('loyalty:manage')
@Controller({ path: 'admin/coupons', version: '1' })
export class AdminCouponsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Codes of the shop and of its members' })
  @ApiOkResponse({ standardSchema: couponPageResponseSchema })
  list(@Query({ schema: listCouponsSchema }) search: ListCouponsDto): Promise<IPage<ICouponRecord>> {
    return this.queryBus.execute(new ListCouponsQuery(search));
  }

  @Post()
  @ApiOperation({ summary: 'Add a code' })
  @ApiCreatedResponse({ standardSchema: couponResponseSchema })
  add(
    @Body({ schema: couponTermsSchema }) terms: CouponTermsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICouponRecord> {
    return this.commandBus.execute(new AddCouponCommand(userId, toTerms(terms)));
  }

  @Put(':couponId')
  @ApiOperation({ summary: 'Replace the terms of a code' })
  @ApiOkResponse({ standardSchema: couponResponseSchema })
  change(
    @Param('couponId', { schema: idSchema }) id: number,
    @Body({ schema: couponTermsSchema }) terms: CouponTermsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICouponRecord> {
    return this.commandBus.execute(new ChangeCouponCommand(id, userId, toTerms(terms)));
  }

  @Delete(':couponId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a code nobody used' })
  @ApiNoContentResponse()
  remove(@Param('couponId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.commandBus.execute(new RemoveCouponCommand(id, userId));
  }
}
