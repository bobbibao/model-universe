import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { RefundsFacade } from '../../sales/refunds/index.js';
import { FollowDueDatesCommand } from './application/pawns/commands/follow-due-dates/follow-due-dates.command.js';
import { type IPawnRepository, PAWN_REPOSITORY } from './application/pawns/ports/pawn.repository.interface.js';
import type { ISaleReturns } from './application/shared/ports/sale-returns.interface.js';
import { SaleReturnsRegistry } from './application/shared/services/sale-returns.registry.js';
import {
  DisposalSurplusRefundSource,
  PawnCreditRefundSource,
} from './application/pawns/services/pawn-refund.sources.js';

/** What other modules and the worker may ask of trade-in. At startup it tells refunds what trade-in may owe customers. */
@Injectable()
export class TradeInFacade implements OnModuleInit {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly refunds: RefundsFacade,
    private readonly credit: PawnCreditRefundSource,
    private readonly surplus: DisposalSurplusRefundSource,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly returns: SaleReturnsRegistry,
  ) {}

  onModuleInit(): void {
    this.refunds.registerSource(this.credit);
    this.refunds.registerSource(this.surplus);
  }

  /** Returns answer what came back of an order. */
  registerReturns(source: ISaleReturns): void {
    this.returns.register(source);
  }

  /**
   * Whether one of these products is a pawned unit the shop sold after its contract ended. What its sale brought in went
   * to the customer of the contract, so a refund of it has to name the line.
   */
  hasDisposedUnit(productIds: readonly number[], transaction: ITransaction): Promise<boolean> {
    return this.pawns.hasDisposedUnit(productIds, transaction);
  }

  /** The minute job of pawn contracts: due dates that passed, and reminders before them. */
  async followDueDates(): Promise<void> {
    await this.commandBus.execute(new FollowDueDatesCommand());
  }
}
