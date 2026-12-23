import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError, UnavailableError } from '#common/domain/errors.js';
import type { Refund } from '../../../domain/refund.entity.js';
import { type IPayoutGateway, PAYOUT_GATEWAY } from '../../ports/payout-gateway.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { PayoutRecorder } from '../../services/payout.recorder.js';
import { RefundSourceRegistry } from '../../services/refund-source.registry.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { SendRefundPayoutCommand } from './send-refund-payout.command.js';

/** The note that payOS is asked is committed before payOS is asked. Lock order: the record, then the refund. */
@CommandHandler(SendRefundPayoutCommand)
export class SendRefundPayoutHandler implements ICommandHandler<SendRefundPayoutCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(PAYOUT_GATEWAY) private readonly gateway: IPayoutGateway,
    private readonly sources: RefundSourceRegistry,
    private readonly recorder: PayoutRecorder,
  ) {}

  async execute(command: SendRefundPayoutCommand): Promise<IRefundView> {
    if (!this.gateway.isEnabled)
      throw new UnavailableError('Payouts through payOS are not configured.', { reason: 'PAYOUT_NOT_CONFIGURED' });
    const refund = await this.submit(command);
    if (refund.props.status === 'completed') return toRefundView(refund);

    const { payoutRequest, props } = refund;
    const providerId = props.payout?.providerId;
    const payout = providerId
      ? await this.gateway.get(providerId)
      : ((await this.gateway.findByReference(payoutRequest.referenceId)) ?? (await this.gateway.create(payoutRequest)));
    return toRefundView(await this.recorder.record(command.refundId, payout, command.actorUserId));
  }

  private async submit({ refundId, expectedVersion, actorUserId }: SendRefundPayoutCommand): Promise<Refund> {
    const known = await this.refunds.find(refundId);
    if (!known) throw new NotFoundError('The requested record was not found.');
    const { purpose, entityId } = known.props;

    return this.unitOfWork.run(async (transaction) => {
      const { owedVnd, refusal } = await this.sources.source(purpose).lock(entityId, transaction);
      const refund = await this.refunds.lockById(refundId, transaction);
      if (!refund) throw new NotFoundError('The requested record was not found.');
      if (refund.props.status === 'completed') return refund;
      refund.submitPayout(actorUserId, expectedVersion, new Date());
      if (refusal) throw refusal;
      if ((await this.refunds.pendingVnd(purpose, entityId, transaction)) > owedVnd)
        throw new ConflictError('What the shop owes changed. Reconcile it before the money is sent.', {
          reason: 'REFUND_AMOUNT',
        });
      await this.refunds.save(refund, transaction);
      return refund;
    });
  }
}
