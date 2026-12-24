import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { type IPayoutGateway, PAYOUT_GATEWAY } from '../../ports/payout-gateway.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { PayoutRecorder } from '../../services/payout.recorder.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { CheckRefundPayoutCommand } from './check-refund-payout.command.js';

@CommandHandler(CheckRefundPayoutCommand)
export class CheckRefundPayoutHandler implements ICommandHandler<CheckRefundPayoutCommand> {
  constructor(
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(PAYOUT_GATEWAY) private readonly gateway: IPayoutGateway,
    private readonly recorder: PayoutRecorder,
  ) {}

  async execute({ refundId, actorUserId }: CheckRefundPayoutCommand): Promise<IRefundView> {
    const refund = await this.refunds.find(refundId);
    if (!refund) throw new NotFoundError('The requested record was not found.');
    const { status, payout: progress } = refund.props;
    if (status === 'completed') return toRefundView(refund);
    if (status !== 'approved' || !progress)
      throw new ConflictError('payOS was not asked to pay this refund.', { reason: 'PAYOUT_NOT_SENT' });

    const payout = progress.providerId
      ? await this.gateway.get(progress.providerId)
      : await this.gateway.findByReference(progress.referenceId);
    if (!payout)
      throw new ConflictError('payOS does not know this payout. Look in payOS before it is sent again.', {
        reason: 'PAYOUT_NOT_FOUND',
      });
    return toRefundView(await this.recorder.record(refundId, payout, actorUserId));
  }
}
