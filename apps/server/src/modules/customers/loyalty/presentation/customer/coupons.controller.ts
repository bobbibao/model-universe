import { Controller, Get, Param, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import {
  type CouponPreview,
  PreviewCouponQuery,
} from '../../application/coupons/queries/preview-coupon/preview-coupon.query.js';
import { couponPreviewResponseSchema, type PreviewCouponDto, previewCouponSchema } from '../dto/coupons/coupon.dto.js';

@ApiTags('loyalty')
@SignedIn()
@Controller({ path: 'coupons', version: '1' })
export class CouponsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get(':code/validate')
  @ApiOperation({ summary: 'What a code gives, or why I cannot use it now' })
  @ApiOkResponse({ standardSchema: couponPreviewResponseSchema })
  preview(
    @Param('code', { schema: z.string().trim().max(255).toUpperCase() }) code: string,
    @Query({ schema: previewCouponSchema }) { subtotalVnd }: PreviewCouponDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<CouponPreview> {
    return this.queryBus.execute(new PreviewCouponQuery(userId, code, subtotalVnd));
  }
}
