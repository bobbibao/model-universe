import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ForbiddenError } from '#common/domain/errors.js';
import type { IFreeShippingTier } from '@mu/domain';
import { Public, SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CheckInCommand, type ICheckInResult } from '../../application/points/commands/check-in/check-in.command.js';
import {
  ClaimMissionCommand,
  type IMissionResult,
} from '../../application/points/commands/claim-mission/claim-mission.command.js';
import {
  type ISavedVoucher,
  SaveVoucherCommand,
} from '../../application/coupons/commands/save-voucher/save-voucher.command.js';
import {
  type IReferralResult,
  RedeemReferralCommand,
} from '../../application/points/commands/redeem-referral/redeem-referral.command.js';
import {
  CheckReferralCodeQuery,
  type IReferralCodeCheck,
} from '../../application/points/queries/check-referral-code/check-referral-code.query.js';
import { type ISpinResult, SpinWheelCommand } from '../../application/points/commands/spin-wheel/spin-wheel.command.js';
import {
  GetMyPromotionsQuery,
  type IMyPromotionsView,
} from '../../application/coupons/queries/get-my-promotions/get-my-promotions.query.js';
import {
  GetPromotionsQuery,
  type IPromotionsView,
} from '../../application/coupons/queries/get-promotions/get-promotions.query.js';
import { ListFreeShippingQuery } from '../../application/coupons/queries/list-free-shipping/list-free-shipping.query.js';
import {
  GetRecentRewardsQuery,
  type IRecentRewardsView,
} from '../../application/rewards/queries/get-recent-rewards/get-recent-rewards.query.js';
import {
  checkInResponseSchema,
  freeShippingResponseSchema,
  missionResponseSchema,
  recentRewardsResponseSchema,
  referralCheckResponseSchema,
  type ReferralCodeDto,
  referralCodeSchema,
  referralResponseSchema,
  savedVoucherResponseSchema,
  spinResponseSchema,
} from '../dto/coupons/promotions.dto.js';
import { myPromotionsResponseSchema, promotionsResponseSchema } from '../dto/coupons/promotions-page.dto.js';

/** The people of the shop get no perks. */
const customerId = ({ userId, role }: IActor): number => {
  if (role !== 'USER') throw new ForbiddenError('Only customers get these rewards.', { reason: 'CUSTOMERS_ONLY' });
  return userId;
};

/** Small rewards for coming back. They never count for the tier. */
@ApiTags('loyalty')
@SignedIn()
@Controller({ path: 'promotions', version: '1' })
export class PromotionsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('hub')
  @Public()
  @ApiOperation({ summary: 'The promotions everybody sees' })
  @ApiOkResponse({ standardSchema: promotionsResponseSchema })
  promotions(): Promise<IPromotionsView> {
    return this.queryBus.execute(new GetPromotionsQuery());
  }

  @Get('free-shipping')
  @Public()
  @ApiOperation({ summary: 'The free shipping codes everybody can use now, for the cards and the bag' })
  @ApiOkResponse({ standardSchema: freeShippingResponseSchema })
  freeShipping(): Promise<IFreeShippingTier[]> {
    return this.queryBus.execute(new ListFreeShippingQuery());
  }

  @Get('mine')
  @ApiOperation({ summary: 'My points, check-in, spin, missions and saved vouchers' })
  @ApiOkResponse({ standardSchema: myPromotionsResponseSchema })
  myPromotions(@CurrentActor() { userId }: IActor): Promise<IMyPromotionsView> {
    return this.queryBus.execute(new GetMyPromotionsQuery(userId));
  }

  @Get('rewards/recent')
  @ApiOperation({ summary: 'Points I got in the last 14 days while I was away' })
  @ApiOkResponse({ standardSchema: recentRewardsResponseSchema })
  recentRewards(@CurrentActor() { userId }: IActor): Promise<IRecentRewardsView> {
    return this.queryBus.execute(new GetRecentRewardsQuery(userId));
  }

  @Post('checkin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check in for today' })
  @ApiOkResponse({ standardSchema: checkInResponseSchema })
  async checkIn(@CurrentActor() actor: IActor): Promise<ICheckInResult> {
    return this.commandBus.execute(new CheckInCommand(customerId(actor)));
  }

  @Post('wheel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Spin the wheel of today' })
  @ApiOkResponse({ standardSchema: spinResponseSchema })
  async spin(@CurrentActor() actor: IActor): Promise<ISpinResult> {
    return this.commandBus.execute(new SpinWheelCommand(customerId(actor)));
  }

  @Post('missions/:mission')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take the points of a mission I did' })
  @ApiOkResponse({ standardSchema: missionResponseSchema })
  async claimMission(
    @Param('mission', { schema: z.string().max(40) }) mission: string,
    @CurrentActor() actor: IActor,
  ): Promise<IMissionResult> {
    return this.commandBus.execute(new ClaimMissionCommand(customerId(actor), mission));
  }

  @Get('referral')
  @Public()
  @LimitRequests({ name: 'referral-check', max: 60 })
  @ApiOperation({ summary: 'Whether a member has this code to bring friends' })
  @ApiOkResponse({ standardSchema: referralCheckResponseSchema })
  checkReferralCode(@Query({ schema: referralCodeSchema }) { code }: ReferralCodeDto): Promise<IReferralCodeCheck> {
    return this.queryBus.execute(new CheckReferralCodeQuery(code));
  }

  @Post('referral')
  @LimitRequests({ name: 'referral', max: 30 })
  @HttpCode(200)
  @ApiOperation({ summary: 'Enter the code of the member who brought me; both of us get points' })
  @ApiOkResponse({ standardSchema: referralResponseSchema })
  async redeemReferral(
    @Body({ schema: referralCodeSchema }) { code }: ReferralCodeDto,
    @CurrentActor() actor: IActor,
  ): Promise<IReferralResult> {
    return this.commandBus.execute(new RedeemReferralCommand(customerId(actor), code));
  }

  @Post('vouchers/:couponId/claim')
  @HttpCode(200)
  @ApiOperation({ summary: 'Save a voucher to my wallet' })
  @ApiOkResponse({ standardSchema: savedVoucherResponseSchema })
  async saveVoucher(
    @Param('couponId', { schema: idSchema }) couponId: number,
    @CurrentActor() actor: IActor,
  ): Promise<ISavedVoucher> {
    return this.commandBus.execute(new SaveVoucherCommand(customerId(actor), couponId));
  }
}
