import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { RedeemRewardCommand } from '../../application/rewards/commands/redeem-reward/redeem-reward.command.js';
import { RequestGiftDeliveryCommand } from '../../application/rewards/commands/request-gift-delivery/request-gift-delivery.command.js';
import {
  GetMembershipQuery,
  type IMembershipView,
} from '../../application/points/queries/get-membership/get-membership.query.js';
import { type MemberRewardView, toMemberReward } from '../../application/rewards/queries/member-reward.view.js';
import { membershipResponseSchema } from '../dto/points/membership.dto.js';
import {
  type GiftDeliveryDto,
  giftDeliverySchema,
  memberRewardResponseSchema,
  type RedeemRewardDto,
  redeemRewardSchema,
} from '../dto/rewards/reward.dto.js';

/** The points of the signed-in member; a gift of somebody else is a 404. */
@ApiTags('loyalty')
@SignedIn()
@Controller({ path: 'loyalty', version: '1' })
export class MembershipController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My points, tier, rewards and what I can get for points' })
  @ApiOkResponse({ standardSchema: membershipResponseSchema })
  get(@CurrentActor() { userId }: IActor): Promise<IMembershipView> {
    return this.queryBus.execute(new GetMembershipQuery(userId));
  }

  @Post('redeem')
  @HttpCode(200)
  @LimitRequests({ name: 'loyalty-redeem', max: 30 })
  @ApiOperation({ summary: 'Exchange points for a voucher or a gift' })
  @ApiOkResponse({ standardSchema: memberRewardResponseSchema })
  async redeem(
    @Body({ schema: redeemRewardSchema }) { rewardKey, requestKey }: RedeemRewardDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<MemberRewardView> {
    return toMemberReward(await this.commandBus.execute(new RedeemRewardCommand(userId, rewardKey, requestKey)));
  }

  @Post('gifts/:redemptionId/delivery')
  @HttpCode(200)
  @ApiOperation({ summary: 'Say where my gift should go' })
  @ApiOkResponse({ standardSchema: memberRewardResponseSchema })
  async requestDelivery(
    @Param('redemptionId', { schema: idSchema }) id: number,
    @Body({ schema: giftDeliverySchema }) { shipping }: GiftDeliveryDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<MemberRewardView> {
    return toMemberReward(await this.commandBus.execute(new RequestGiftDeliveryCommand(id, userId, shipping)));
  }
}
