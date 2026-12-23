import { Injectable, type OnModuleInit } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RefundsFacade } from '../../sales/refunds/index.js';
import { FollowDueDatesCommand } from './application/commands/follow-due-dates/follow-due-dates.command.js';
import { DisposalSurplusRefundSource, PawnCreditRefundSource } from './application/services/pawn-refund.sources.js';

/** What the worker may ask of trade-in. At startup it tells refunds what trade-in may owe customers. */
@Injectable()
export class TradeInFacade implements OnModuleInit {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly refunds: RefundsFacade,
    private readonly credit: PawnCreditRefundSource,
    private readonly surplus: DisposalSurplusRefundSource,
  ) {}

  onModuleInit(): void {
    this.refunds.registerSource(this.credit);
    this.refunds.registerSource(this.surplus);
  }

  /** The minute job of pawn contracts: due dates that passed, and reminders before them. */
  async followDueDates(): Promise<void> {
    await this.commandBus.execute(new FollowDueDatesCommand());
  }
}
