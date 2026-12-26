import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { IssueMemberCodeCommand } from '../../application/coupons/commands/issue-member-code/issue-member-code.command.js';
import {
  CompareVouchersQuery,
  type IVoucherComparison,
} from '../../application/coupons/queries/compare-vouchers/compare-vouchers.query.js';
import { GetWalletQuery, type IWalletView } from '../../application/coupons/queries/get-wallet/get-wallet.query.js';
import {
  type CompareVouchersDto,
  compareVouchersSchema,
  comparisonResponseSchema,
  walletResponseSchema,
} from '../dto/coupons/voucher.dto.js';

@ApiTags('loyalty')
@SignedIn()
@Controller({ path: 'vouchers', version: '1' })
export class VouchersController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The codes I can use' })
  @ApiOkResponse({ standardSchema: walletResponseSchema })
  async wallet(@CurrentActor() actor: IActor): Promise<IWalletView> {
    await this.issueMemberCode(actor);
    return this.queryBus.execute(new GetWalletQuery(actor.userId));
  }

  @Post('evaluate')
  @HttpCode(200)
  @ApiOperation({ summary: 'What each of my codes does for a cart, and the best ones' })
  @ApiOkResponse({ standardSchema: comparisonResponseSchema })
  async compare(
    @Body({ schema: compareVouchersSchema }) cart: CompareVouchersDto,
    @CurrentActor() actor: IActor,
  ): Promise<IVoucherComparison> {
    await this.issueMemberCode(actor);
    return this.queryBus.execute(new CompareVouchersQuery(actor.userId, cart));
  }

  /** The people of the shop look around without a code of their own. */
  private async issueMemberCode({ userId, role }: IActor): Promise<void> {
    if (role === 'USER') await this.commandBus.execute(new IssueMemberCodeCommand(userId));
  }
}
