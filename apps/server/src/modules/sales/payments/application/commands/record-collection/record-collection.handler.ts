import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '../../../../../../common/application/unit-of-work.interface.js';
import { isReplay } from '../../../domain/ledger-entry.js';
import { collectionRefusal } from '../../../domain/receipt.policy.js';
import { PayableRegistry } from '../../services/payable.registry.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../../ports/payment-ledger.interface.js';
import { ReceiptRecorder } from '../../services/receipt.recorder.js';
import { RecordCollectionCommand } from './record-collection.command.js';

@CommandHandler(RecordCollectionCommand)
export class RecordCollectionHandler implements ICommandHandler<RecordCollectionCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    private readonly payables: PayableRegistry,
    private readonly recorder: ReceiptRecorder,
  ) {}

  execute({ orderId, actorUserId, money }: RecordCollectionCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      await this.ledger.lockReference(money.externalReference, transaction);
      const payable = { type: 'order', id: orderId } as const;
      const kind = 'collection';
      const snapshot = await this.payables.get(payable, { transaction });
      const recorded = await this.ledger.findByReference(money.externalReference, transaction);
      if (isReplay(recorded, { orderId, kind, amountVnd: money.amountVnd })) return;

      const refusal = collectionRefusal(snapshot, money.amountVnd);
      if (refusal) throw refusal;
      await this.recorder.record({ payable, snapshot, kind, ...money, actorUserId, verifiedBy: 'staff' }, transaction);
    });
  }
}
