import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { Refund } from '../../../domain/refund.entity.js';
import { RefundCompleter } from '../../services/refund.completer.js';
import { ConfirmRefundCommand } from './confirm-refund.command.js';

@CommandHandler(ConfirmRefundCommand)
export class ConfirmRefundHandler implements ICommandHandler<ConfirmRefundCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly completer: RefundCompleter,
  ) {}

  async execute({ refundId, payout, verifiedBy }: ConfirmRefundCommand): Promise<boolean> {
    const confirm = (refund: Refund) => refund.confirm(payout, new Date());
    const { isNew } = await this.unitOfWork.run((transaction) =>
      this.completer.complete({ refundId, transfer: payout, verifiedBy, confirm }, transaction),
    );
    return isNew;
  }
}
