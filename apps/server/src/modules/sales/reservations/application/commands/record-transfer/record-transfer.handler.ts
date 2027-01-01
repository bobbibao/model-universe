import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { TransferBooker } from '../../services/transfer.booker.js';
import { RecordTransferCommand } from './record-transfer.command.js';

@CommandHandler(RecordTransferCommand)
export class RecordTransferHandler implements ICommandHandler<RecordTransferCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly payments: PaymentsFacade,
    private readonly booker: TransferBooker,
  ) {}

  execute({ holdId, staffUserId, transfer }: RecordTransferCommand): Promise<void> {
    const { bankEvidenceReference, ...money } = transfer;
    const metadata = { verifiedBy: 'finance_bank_review', bankEvidenceReference };
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(money.externalReference, transaction);
      const isBooked = await this.booker.book(
        { ...money, holdId, staffUserId, isUnexpected: false, metadata },
        transaction,
      );
      if (!isBooked)
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });
    });
  }
}
