import type { ICancellation, ICancelRequest } from '../../domain/cancellation.policy.js';
import type { IOrder } from '../../domain/order.entity.js';
import type { ICustomerRefund } from '../../../refunds/index.js';
import type { IOrderTransfer } from '../../../payments/index.js';
import type { ICustomerName } from '../../../../customers/identity/index.js';
import type { IOrderDetails, IReadOrder } from '../ports/order.reader.interface.js';

type OrderFacts = Omit<
  IOrder,
  'customerUserId' | 'confirmedByUserId' | 'cancellation' | 'cancelRequest' | 'voucherDiscountVnd' | 'lines'
>;

export interface IOrderView extends OrderFacts, Omit<IOrderDetails, 'createdByUserId' | 'shippingQuote'> {
  readonly userId: number | null;
  readonly items: readonly (Omit<IOrder['lines'][number], 'snapshot'> & {
    readonly modelSnapshot: Readonly<Record<string, unknown>> | null;
  })[];
  readonly cancelReason: ICancellation['reason'] | null;
  readonly cancelNote: string | null;
  readonly cancelledBy: ICancellation['by'] | null;
  readonly cancelledAt: Date | null;
  readonly cancelRequest: Omit<ICancelRequest, 'decidedByUserId'> | null;
}

export interface IAdminOrderView extends IOrderView, Pick<IOrderDetails, 'createdByUserId' | 'shippingQuote'> {
  readonly confirmedByUserId: number | null;
  readonly cancelRequest: ICancelRequest | null;
}

interface ICustomerTransfer {
  readonly id: number;
  readonly kind: IOrderTransfer['kind'];
  readonly amountVnd: number;
  readonly createdAt: Date;
}

interface IOpenMoney {
  /** What the customer still has to pay. */
  readonly outstandingVnd: number;
  /** What can still be asked back of a cancelled order; refunds that are on their way are taken off. */
  readonly refundableVnd: number;
}

/** An order with its money, as its customer sees it. */
export interface IOwnOrderView extends IOrderView, IOpenMoney {
  readonly transfers: readonly ICustomerTransfer[];
  readonly refunds: readonly Omit<ICustomerRefund, 'entityId'>[];
  /** The shop owes this customer money and knows the account that paid, so it asks for none. */
  readonly isRefundedToSource: boolean;
}

export interface IAdminOrderDetailView extends IAdminOrderView, IOpenMoney {
  readonly transfers: readonly Omit<IOrderTransfer, 'orderId'>[];
}

export interface IAdminOrderRowView extends IAdminOrderView, Pick<IOpenMoney, 'outstandingVnd'> {
  /** `null` for a sale to somebody without an account. */
  readonly customer: ICustomerName | null;
}

/** Everything about an order, for staff. */
export const toAdminOrderView = ({ order, details }: IReadOrder): IAdminOrderView => {
  // `voucherDiscountVnd` is part of `benefitSnapshot`.
  const { customerUserId, cancellation, lines, ...facts } = without(order.props, 'voucherDiscountVnd');
  return {
    ...facts,
    ...details,
    userId: customerUserId,
    items: lines.map(({ snapshot, ...line }) => ({ ...line, modelSnapshot: snapshot })),
    cancelReason: cancellation?.reason ?? null,
    cancelNote: cancellation?.note ?? null,
    cancelledBy: cancellation?.by ?? null,
    cancelledAt: cancellation?.at ?? null,
  };
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const MEETING_FACTS = ['status', 'requested', 'changeRequest', 'confirmedAddress', 'confirmedAt', 'handoverAt'];

/** The appointment and when it changed. Who of the staff did it, and their notes, stay in the shop. */
const customerMeeting = (meeting: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => {
  const history: unknown[] = Array.isArray(meeting.history) ? meeting.history : [];
  return {
    ...Object.fromEntries(Object.entries(meeting).filter(([name]) => MEETING_FACTS.includes(name))),
    history: history.filter(isRecord).map(({ at, action }) => ({ at, action })),
  };
};

/** What its customer sees: no staff, and not what a benefit earns the shop. */
export const toCustomerOrderView = (read: IReadOrder): IOrderView => {
  const view = without(toAdminOrderView(read), 'confirmedByUserId', 'createdByUserId', 'shippingQuote');
  const { benefitSnapshot, cancelRequest } = view;
  return {
    ...view,
    benefitSnapshot: benefitSnapshot && without(benefitSnapshot, 'internal', 'profitVnd', 'minimumProfitVnd'),
    meeting: view.meeting && customerMeeting(view.meeting),
    // Nothing is handed over any more.
    handoverCode: view.status === 'CANCELLED' ? null : view.handoverCode,
    cancelRequest: cancelRequest && without(cancelRequest, 'decidedByUserId'),
  };
};

export const without = <T extends object, K extends keyof T>(value: T, ...names: readonly K[]): Omit<T, K> =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !names.some((left) => left === name))) as Omit<T, K>;
