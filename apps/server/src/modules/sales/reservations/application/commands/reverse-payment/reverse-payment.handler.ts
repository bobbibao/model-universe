import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { HoldChanger } from '../../services/hold.changer.js';
import type { IPaymentReversal } from './reverse-payment.command.js';
import { ReversePaymentCommand } from './reverse-payment.command.js';

@CommandHandler(ReversePaymentCommand)
export class ReversePaymentHandler implements ICommandHandler<ReversePaymentCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    private readonly changer: HoldChanger,
    private readonly payments: PaymentsFacade,
  ) {}

  execute({ holdId, staffUserId: actorUserId, reversal }: ReversePaymentCommand): Promise<void> {
    const { amountVnd, externalReference, reason } = reversal;
    return this.unitOfWork.run(async (transaction) => {
      // Before the hold, as everywhere where money is recorded.
      await this.payments.lockReference(externalReference, transaction);
      const hold = await this.changer.lock({ holdId }, transaction);
      if (await this.isRepeated(holdId, reversal, transaction)) return;
      await this.changer.giveStockBack(hold, transaction);
      hold.reversePayment(amountVnd);
      const entry = { holdId, kind: 'reversal', amountVnd, externalReference, actorUserId, reason } as const;
      await this.holds.addPayment({ ...entry, metadata: {} }, transaction);
      await this.changer.save(hold, { actorUserId, action: 'reverse_payment', reason }, transaction);
    });
  }

  private async isRepeated(
    holdId: number,
    { amountVnd, externalReference }: IPaymentReversal,
    transaction: ITransaction,
  ): Promise<boolean> {
    const known = await this.holds.findPayment(externalReference, transaction);
    if (known?.holdId === holdId && known.kind === 'reversal' && known.amountVnd === amountVnd) return true;
    if (known || (await this.payments.isRecorded(externalReference, transaction)))
      throw new ConflictError('This bank reference belongs to another transfer.', {
        reason: 'PAYMENT_REFERENCE_REUSED',
      });
    return false;
  }
}
