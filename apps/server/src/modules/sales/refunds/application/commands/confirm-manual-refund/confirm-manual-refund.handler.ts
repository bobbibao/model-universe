import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import type { Refund } from '../../../domain/refund.entity.js';
import { type IRefundOptions, REFUND_OPTIONS } from '../../ports/refund-options.interface.js';
import { type ITransferPhotoStore, TRANSFER_PHOTO_STORE } from '../../ports/transfer-photo.store.interface.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { RefundCompleter } from '../../services/refund.completer.js';
import { ConfirmManualRefundCommand } from './confirm-manual-refund.command.js';

@CommandHandler(ConfirmManualRefundCommand)
export class ConfirmManualRefundHandler implements ICommandHandler<ConfirmManualRefundCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(TRANSFER_PHOTO_STORE) private readonly photos: ITransferPhotoStore,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(REFUND_OPTIONS) private readonly options: IRefundOptions,
    private readonly completer: RefundCompleter,
  ) {}

  async execute({
    refundId,
    ownerUserId,
    externalReference,
    photoIds,
  }: ConfirmManualRefundCommand): Promise<IRefundView> {
    if (!this.options.isManual)
      throw new ConflictError('Refunds are paid through payOS.', { reason: 'MANUAL_REFUNDS_OFF' });

    const transfer = { externalReference, eventId: `owner:${refundId}` };
    return this.unitOfWork.run(async (transaction) => {
      const confirm = async (refund: Refund) => {
        const isCompleted = refund.props.status === 'completed';
        const photos = isCompleted ? [] : await this.photos.attach(photoIds, ownerUserId, refundId, transaction);
        return refund.confirmByOwner({ ...transfer, ownerUserId, photos }, new Date());
      };
      const completion = { refundId, transfer, verifiedBy: 'owner', confirm } as const;
      const { refund, isNew } = await this.completer.complete(completion, transaction);
      if (isNew) {
        const { purpose, entityId, amountVnd, accountHash, history } = refund.props;
        const details = {
          purpose,
          entityId,
          amountVnd,
          accountHash,
          externalReference,
          photos: history.at(-1)?.photos,
        };
        const entry = { actorUserId: ownerUserId, action: 'refunds.confirmByOwner', entityType: 'refund' };
        await this.auditLog.record({ ...entry, entityId: refundId, details }, transaction);
      }
      return toRefundView(refund);
    });
  }
}
