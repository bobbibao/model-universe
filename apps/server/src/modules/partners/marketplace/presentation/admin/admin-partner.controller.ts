import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NotFoundError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DecideBankChangeCommand } from '../../application/commands/decide-bank-change/decide-bank-change.command.js';
import { DecidePartnerCommand } from '../../application/commands/decide-partner/decide-partner.command.js';
import { GetPartnerQuery } from '../../application/queries/get-partner/get-partner.query.js';
import { type IPartnerQueue, ListPartnersQuery } from '../../application/queries/list-partners/list-partners.query.js';
import type { IPartnerView } from '../../application/queries/partner.view.js';
import type { PartnerStatus } from '../../domain/partner.entity.js';
import {
  offsetSchema,
  type PartnerDecisionDto,
  partnerDecisionSchema,
  partnerForAdminResponseSchema,
  partnerQueueResponseSchema,
  partnerStatusFilterSchema,
  searchSchema,
} from '../dto/partner.dto.js';

const toCommand = (partnerId: number, actorUserId: number, dto: PartnerDecisionDto): Command<void> => {
  const { action, reason, expectedVersion } = dto;
  const change = { partnerId, actorUserId, expectedVersion };
  switch (action) {
    case 'verify_bank_change':
    case 'reject_bank_change':
      return new DecideBankChangeCommand(change, action === 'verify_bank_change', reason);
    case 'verify':
    case 'restrict':
    case 'restore': {
      const { maxListings, maxListingValueVnd } = dto;
      return new DecidePartnerCommand(change, { action, limits: { maxListings, maxListingValueVnd } }, reason);
    }
    default:
      return new DecidePartnerCommand(change, { action }, reason);
  }
};

@ApiTags('marketplace')
@RequirePermission('marketplace:manage')
@Controller({ path: 'admin/partners', version: '1' })
export class AdminPartnerController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Sellers and applications, the newest first, without private data' })
  @ApiOkResponse({ standardSchema: partnerQueueResponseSchema })
  list(
    @Query('offset', { schema: offsetSchema }) offset: number,
    @Query('status', { schema: partnerStatusFilterSchema }) status?: PartnerStatus,
    @Query('q', { schema: searchSchema }) search?: string,
  ): Promise<IPartnerQueue> {
    return this.queryBus.execute(new ListPartnersQuery({ offset, status, search }));
  }

  @Get(':partnerId')
  @ApiOperation({ summary: 'One seller with the private application and its history' })
  @ApiOkResponse({ standardSchema: partnerForAdminResponseSchema })
  async get(@Param('partnerId', { schema: idSchema }) partnerId: number): Promise<IPartnerView> {
    const partner = await this.queryBus.execute(new GetPartnerQuery({ partnerId }));
    if (!partner) throw new NotFoundError('Seller application not found.');
    return partner;
  }

  @Post(':partnerId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Decide about an application, a payout account, or how much a seller may sell' })
  @ApiOkResponse({ standardSchema: partnerForAdminResponseSchema })
  async decide(
    @Param('partnerId', { schema: idSchema }) partnerId: number,
    @Body({ schema: partnerDecisionSchema }) decision: PartnerDecisionDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPartnerView> {
    await this.commandBus.execute(toCommand(partnerId, userId, decision));
    return this.get(partnerId);
  }
}
