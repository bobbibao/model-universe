import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ReviewClaimCommand } from '../../application/claims/commands/review-claim/review-claim.command.js';
import { GetClaimQuery, type IClaimView } from '../../application/claims/queries/get-claim/get-claim.query.js';
import { type ReviewClaimDto, reviewClaimSchema, staffClaimDetailResponseSchema } from '../dto/claims/claim.dto.js';

@ApiTags('loyalty')
@RequirePermission('loyalty:manage')
@Controller({ path: 'admin/loyalty/claims', version: '1' })
export class AdminClaimsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get(':claimId')
  @ApiOperation({ summary: 'A claim for an old purchase, with its photos and the member' })
  @ApiOkResponse({ standardSchema: staffClaimDetailResponseSchema })
  get(@Param('claimId', { schema: idSchema }) id: number): Promise<IClaimView> {
    return this.queryBus.execute(new GetClaimQuery(id, 'staff'));
  }

  @Post(':claimId/review')
  @HttpCode(200)
  @ApiOperation({ summary: 'Give points for an old purchase, or refuse' })
  @ApiOkResponse({ standardSchema: staffClaimDetailResponseSchema })
  async review(
    @Param('claimId', { schema: idSchema }) id: number,
    @Body({ schema: reviewClaimSchema }) { reason, ...outcome }: ReviewClaimDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IClaimView> {
    await this.commandBus.execute(new ReviewClaimCommand(id, { staffUserId: userId, reason }, outcome));
    return this.get(id);
  }
}
