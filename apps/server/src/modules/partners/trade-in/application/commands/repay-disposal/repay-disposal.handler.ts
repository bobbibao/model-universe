import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../../sales/payments/index.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { DisposalReader } from '../../services/disposal.reader.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import { RepayDisposalCommand } from './repay-disposal.command.js';

/** Lock order: bank reference, orders of the sales, contract. */
@CommandHandler(RepayDisposalCommand)
export class RepayDisposalHandler implements ICommandHandler<RepayDisposalCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly payments: PaymentsFacade,
    private readonly disposals: DisposalReader,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, transfer }: RepayDisposalCommand): Promise<void> {
    const { requestId, actorUserId, expectedVersion } = change;
    const { amountVnd, externalReference, reason } = transfer;
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(externalReference, transaction);
      const sold = (await this.pawns.listDisposalEntries(requestId, transaction)).map((entry) => entry.orderItemId);
      await this.records.lockSaleOrders(
        sold.filter((id) => id !== null),
        transaction,
      );
      const pawn = await this.changer.lock(change, transaction);
      const known = await this.pawns.findDisposalEntry(externalReference, transaction);
      if (known?.pawnContractId === requestId && known.kind === 'repayment' && known.amountVnd === amountVnd) return;
      if (known || (await this.payments.isRecorded(externalReference, transaction)))
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      pawn.assertDisposed();
      pawn.assertVersion(expectedVersion);
      // Read again: somebody may have settled another sale while this one waited for the locks.
      const entries = await this.pawns.listDisposalEntries(requestId, transaction);
      await this.disposals.assertReconciled(pawn, entries, transaction);
      if (!entries.some(({ kind }) => kind === 'sale') || pawn.props.disposalStatement)
        throw new ConflictError('Finish the signed statement about the sale first.');
      const now = new Date();
      const { remainingVnd } = await this.disposals.amounts(pawn, entries, now, transaction);
      if (remainingVnd < 1 || amountVnd > remainingVnd)
        throw new ConflictError('The payment is more than what is still owed.', {
          reason: 'PAWN_PAYMENT_AMOUNT_INVALID',
        });

      const entry = {
        kind: 'repayment',
        amountVnd,
        costsVnd: 0,
        orderItemId: null,
        externalReference,
        statement: null,
      } as const;
      await this.pawns.addDisposalEntry({ pawnContractId: requestId, actorUserId, ...entry, reason }, transaction);
      const after = await this.disposals.amounts(
        pawn,
        [...entries, { id: 0, ...entry, createdAt: now }],
        now,
        transaction,
      );
      pawn.recordDisposalMoney(after.remainingVnd === 0, now);
      await this.changer.record(
        pawn,
        actorUserId,
        { action: 'disposal_repaid', details: { ...transfer, ...after } },
        transaction,
      );
    });
  }
}
