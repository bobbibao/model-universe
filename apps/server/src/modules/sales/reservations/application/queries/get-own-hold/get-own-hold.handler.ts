import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { omit } from '#common/domain/omit.js';
import { MediaFacade } from '../../../../../catalog/media/index.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { RefundsFacade } from '../../../../refunds/index.js';
import { HOLD_OPTIONS, type IHoldOptions } from '../../ports/hold-options.interface.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { toHoldMoney, toHoldEventView, toHoldEvidenceView, toHoldRefundView, toHoldView } from '../hold.view.js';
import { GetOwnHoldQuery, type IOwnHoldView } from './get-own-hold.query.js';

@QueryHandler(GetOwnHoldQuery)
export class GetOwnHoldHandler implements IQueryHandler<GetOwnHoldQuery> {
  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(HOLD_OPTIONS) private readonly options: IHoldOptions,
    private readonly media: MediaFacade,
    private readonly payments: PaymentsFacade,
    private readonly refunds: RefundsFacade,
  ) {}

  async execute({ holdId, customerUserId }: GetOwnHoldQuery): Promise<IOwnHoldView> {
    const hold = await this.holds.find(holdId);
    if (hold?.props.customerUserId !== customerUserId) throw new NotFoundError('The requested record was not found.');
    const subject = { purpose: 'reservation_payment', recordId: holdId } as const;
    const [payments, events, evidence, refunds] = await Promise.all([
      this.holds.listPayments(holdId),
      this.holds.listEvents(holdId),
      this.media.listOf(subject, { uploaderUserId: customerUserId }),
      this.refunds.list('hold_refund', holdId),
    ]);
    return {
      ...toHoldView(hold, new Date()),
      ...toHoldMoney(hold, payments),
      payments: payments.map((payment) => omit(payment, 'holdId', 'metadata', 'actorUserId')),
      events: events.map(toHoldEventView),
      evidence: evidence.map(toHoldEvidenceView),
      refunds: refunds.map(toHoldRefundView),
      isOnlinePayment: this.payments.isOnline,
      transfer: { memo: `GH${holdId}`, account: this.options.receivingAccount },
    };
  }
}
