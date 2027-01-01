import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AcceptGuaranteeCommand } from '../../application/guarantees/commands/accept-guarantee/accept-guarantee.command.js';
import { CancelGuaranteeCommand } from '../../application/guarantees/commands/cancel-guarantee/cancel-guarantee.command.js';
import { GetGuaranteesQuery } from '../../application/guarantees/queries/get-guarantees/get-guarantees.query.js';
import type { IListingGuaranteesView } from '../../application/guarantees/queries/guarantee.view.js';
import {
  guaranteesResponseSchema,
  type OwnGuaranteeActionDto,
  ownGuaranteeActionSchema,
} from '../dto/guarantee.dto.js';

const toCommand = (listingId: number, sellerUserId: number, dto: OwnGuaranteeActionDto): Command<void> => {
  switch (dto.action) {
    case 'accept': {
      const { expectedVersion: listingVersion, policyVersion, requiredVnd } = dto;
      return new AcceptGuaranteeCommand(listingId, sellerUserId, { listingVersion, policyVersion, requiredVnd });
    }
    case 'cancel':
      return new CancelGuaranteeCommand(listingId, sellerUserId, dto.guaranteeId);
  }
};

/** The guarantee of the seller's own listing; someone else's listing is a 404. */
@ApiTags('marketplace')
@SignedIn()
@Controller({ path: 'partners/listings/:listingId/guarantee', version: '1' })
export class ListingGuaranteeController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What the seller must leave for a listing, and what the shop holds' })
  @ApiOkResponse({ standardSchema: guaranteesResponseSchema })
  get(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IListingGuaranteesView> {
    return this.queryBus.execute(new GetGuaranteesQuery(listingId, userId));
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Accept the exact terms, or withdraw terms that are not paid' })
  @ApiOkResponse({ standardSchema: guaranteesResponseSchema })
  async act(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @Body({ schema: ownGuaranteeActionSchema }) action: OwnGuaranteeActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IListingGuaranteesView> {
    await this.commandBus.execute(toCommand(listingId, actor.userId, action));
    return this.get(listingId, actor);
  }
}
