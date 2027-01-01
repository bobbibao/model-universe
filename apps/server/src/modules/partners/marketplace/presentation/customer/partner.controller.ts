import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ForbiddenError } from '#common/domain/errors.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ApplyAsPartnerCommand } from '../../application/partners/commands/apply-as-partner/apply-as-partner.command.js';
import { CloseOwnAccountCommand } from '../../application/partners/commands/close-own-account/close-own-account.command.js';
import { RequestBankChangeCommand } from '../../application/partners/commands/request-bank-change/request-bank-change.command.js';
import { ReviseApplicationCommand } from '../../application/partners/commands/revise-application/revise-application.command.js';
import { GetPartnerQuery } from '../../application/partners/queries/get-partner/get-partner.query.js';
import type { IPartnerView } from '../../application/partners/queries/partner.view.js';
import {
  type ApplyDto,
  applySchema,
  type OwnPartnerActionDto,
  ownPartnerActionSchema,
  ownPartnerResponseSchema,
} from '../dto/partner.dto.js';

interface IOwnPartner {
  readonly partner: IPartnerView | null;
}

const toCommand = (partnerId: number, actorUserId: number, dto: OwnPartnerActionDto): Command<void> => {
  const change = { partnerId, actorUserId, expectedVersion: dto.expectedVersion };
  switch (dto.action) {
    case 'revise':
      return new ReviseApplicationCommand(change, dto.application, dto.evidenceIds);
    case 'request_bank_change':
      return new RequestBankChangeCommand(change, dto.bank, dto.evidenceIds, dto.reason);
    case 'request_close':
      return new CloseOwnAccountCommand(change, dto.reason);
  }
};

/** The customer's own seller profile; someone else's is a 404. */
@ApiTags('marketplace')
@SignedIn()
@Controller({ path: 'partners/application', version: '1' })
export class PartnerController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The own seller profile, if there is one' })
  @ApiOkResponse({ standardSchema: ownPartnerResponseSchema })
  async own(@CurrentActor() { userId }: IActor): Promise<IOwnPartner> {
    return { partner: await this.queryBus.execute(new GetPartnerQuery({ userId })) };
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Apply to sell in the shop' })
  @ApiCreatedResponse({ standardSchema: ownPartnerResponseSchema })
  async apply(
    @Body({ schema: applySchema }) { application, evidenceIds }: ApplyDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() actor: IActor,
  ): Promise<IOwnPartner> {
    if (actor.role !== 'USER') throw new ForbiddenError('Only customers sell in the shop.');
    const { userId } = actor;
    await this.commandBus.execute(new ApplyAsPartnerCommand({ userId, requestKey, application, evidenceIds }));
    return this.own(actor);
  }

  @Post(':partnerId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Correct the application, ask for another payout account, or stop selling' })
  @ApiOkResponse({ standardSchema: ownPartnerResponseSchema })
  async act(
    @Param('partnerId', { schema: idSchema }) partnerId: number,
    @Body({ schema: ownPartnerActionSchema }) action: OwnPartnerActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IOwnPartner> {
    await this.commandBus.execute(toCommand(partnerId, actor.userId, action));
    return this.own(actor);
  }
}
