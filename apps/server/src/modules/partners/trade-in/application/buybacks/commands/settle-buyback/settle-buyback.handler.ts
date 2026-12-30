import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { buybackPaidEvent } from '#events/trade-in.events.js';
import { StockFacade } from '../../../../../../catalog/inventory/index.js';
import { PaymentsFacade } from '../../../../../../sales/payments/index.js';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../../buyback.repository.interface.js';
import { BuybackChanger } from '../../buyback.changer.js';
import { TradeItemFinder } from '../../trade-item.finder.js';
import { SettleBuybackCommand } from './settle-buyback.command.js';

/** Lock order: bank reference, request, product. */
@CommandHandler(SettleBuybackCommand)
export class SettleBuybackHandler implements ICommandHandler<SettleBuybackCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
    private readonly stock: StockFacade,
    private readonly payments: PaymentsFacade,
    private readonly changer: BuybackChanger,
    private readonly tradeItems: TradeItemFinder,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ change, transfer }: SettleBuybackCommand): Promise<void> {
    const { requestId, actorUserId, expectedVersion } = change;
    const { amountVnd, externalReference, reason } = transfer;
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(externalReference, transaction);
      const buyback = await this.changer.lock(change, transaction);
      const known = await this.buybacks.findPayout({ externalReference }, transaction);
      if (known?.buybackRequestId === requestId && known.amountVnd === amountVnd) return;
      if (known || (await this.payments.isRecorded(externalReference, transaction)))
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      buyback.assertVersion(expectedVersion);
      const paidAt = new Date();
      const { direction } = buyback.settle(amountVnd, paidAt);
      const { tradeQuote, finalOffer } = buyback.props;
      // An even trade moves no money, so the ledger has nothing to say about it; the history does.
      if (amountVnd > 0)
        await this.buybacks.addPayout(
          { buybackRequestId: requestId, actorUserId, amountVnd, externalReference, reason, direction },
          transaction,
        );
      if (tradeQuote) {
        await this.tradeItems.lock(tradeQuote.productId, transaction);
        const unit = [{ productId: tradeQuote.productId, quantity: 1 }];
        await this.stock.take(unit, { type: 'buyback_trade', id: requestId }, transaction);
        await this.stock.recordSold(unit, transaction);
      }
      const details = { ...transfer, direction, acceptedOffer: finalOffer, ...(tradeQuote && { tradeQuote }) };
      await this.changer.record(buyback, actorUserId, { action: 'payout', details }, transaction);
      if (amountVnd > 0 && direction === 'shop_pays') {
        const payment = { requestId, amountVnd, externalReference, paidAt: paidAt.toISOString(), actorUserId };
        await this.events.publish([buybackPaidEvent.of(payment)], { transaction });
      }
    });
  }
}
