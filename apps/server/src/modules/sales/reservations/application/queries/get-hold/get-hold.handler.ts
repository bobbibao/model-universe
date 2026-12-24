import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../catalog/media/index.js';
import { RefundsFacade } from '../../../../refunds/index.js';
import type { Hold } from '../../../domain/hold.entity.js';
import { HOLD_REPOSITORY, type IHoldEvent, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { type HoldEventView, toHoldMoney, toHoldView } from '../hold.view.js';
import { GetHoldQuery, type IHoldDetailView } from './get-hold.query.js';

/** Their note was written by whoever looked at the bank account. */
const MONEY_ACTIONS: ReadonlySet<string> = new Set([
  'payment_confirmed',
  'unallocated_payment',
  'reverse_payment',
  'resolve_dispute',
]);

const withoutMoney = ({ id, action, reason, createdAt }: IHoldEvent): HoldEventView[] =>
  action === 'refund_provider_confirmed'
    ? []
    : [{ id, action, reason: MONEY_ACTIONS.has(action) ? null : reason, createdAt }];

@QueryHandler(GetHoldQuery)
export class GetHoldHandler implements IQueryHandler<GetHoldQuery> {
  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly media: MediaFacade,
    private readonly refunds: RefundsFacade,
  ) {}

  async execute({ holdId, canSeeMoney }: GetHoldQuery): Promise<IHoldDetailView> {
    const hold = await this.holds.find(holdId);
    if (!hold) throw new NotFoundError('The requested record was not found.');
    const { customerUserId } = hold.props;
    const [customers, events] = await Promise.all([
      this.records.listCustomers([customerUserId]),
      this.holds.listEvents(holdId),
    ]);
    return {
      ...toHoldView(hold, new Date()),
      customer: customers.get(customerUserId) ?? null,
      events: canSeeMoney ? events : events.flatMap(withoutMoney),
      money: canSeeMoney ? await this.money(hold) : null,
    };
  }

  private async money(hold: Hold): Promise<IHoldDetailView['money']> {
    const { id: recordId, customerUserId: uploaderUserId } = hold.props;
    const [payments, evidence, refunds] = await Promise.all([
      this.holds.listPayments(recordId),
      this.media.listOf({ purpose: 'reservation_payment', recordId }, { uploaderUserId }),
      this.refunds.list('hold_refund', recordId),
    ]);
    return { ...toHoldMoney(hold, payments), payments, evidence, refunds };
  }
}
