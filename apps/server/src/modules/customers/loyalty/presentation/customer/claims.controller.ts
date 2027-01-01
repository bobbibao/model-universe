import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { UpdateClaimCommand } from '../../application/rewards/commands/submit-claim/update-claim.command.js';
import { SubmitClaimCommand } from '../../application/rewards/commands/submit-claim/submit-claim.command.js';
import { type MemberClaimView, toMemberClaim } from '../../application/rewards/queries/claim.view.js';
import { type ClaimEvidence, GetClaimQuery } from '../../application/rewards/queries/get-claim/get-claim.query.js';
import {
  memberClaimDetailResponseSchema,
  memberClaimResponseSchema,
  type UpdateClaimDto,
  updateClaimSchema,
  type SubmitClaimDto,
  submitClaimSchema,
} from '../dto/claim.dto.js';

/** Points for purchases from before the shop recorded them; a claim of somebody else is a 404. */
@ApiTags('loyalty')
@SignedIn()
@Controller({ path: 'loyalty/claims', version: '1' })
export class ClaimsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Ask points for an old purchase' })
  @ApiCreatedResponse({ standardSchema: memberClaimResponseSchema })
  async submit(
    @Body({ schema: submitClaimSchema }) { evidenceIds, transactionDate, ...claim }: SubmitClaimDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<MemberClaimView> {
    const command = new SubmitClaimCommand(
      {
        userId,
        ...claim,
        transactionReference: claim.transactionReference ?? `FILE:${evidenceIds[0]}`,
        transactionDate: new Date(transactionDate),
      },
      evidenceIds,
    );
    return toMemberClaim(await this.commandBus.execute(command));
  }

  @Post(':claimId/update')
  @HttpCode(200)
  @ApiOperation({ summary: 'Supply requested evidence or cancel an open claim' })
  @ApiOkResponse({ standardSchema: memberClaimResponseSchema })
  async update(
    @Param('claimId', { schema: idSchema }) id: number,
    @Body({ schema: updateClaimSchema }) update: UpdateClaimDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<MemberClaimView> {
    return toMemberClaim(await this.commandBus.execute(new UpdateClaimCommand(id, userId, update)));
  }

  @Get(':claimId')
  @ApiOperation({ summary: 'My claim with its photos' })
  @ApiOkResponse({ standardSchema: memberClaimDetailResponseSchema })
  async get(
    @Param('claimId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<MemberClaimView & { readonly evidence: readonly ClaimEvidence[] }> {
    const { evidence, ...claim } = await this.queryBus.execute(new GetClaimQuery(id, { userId }));
    return { ...toMemberClaim(claim), evidence };
  }
}
