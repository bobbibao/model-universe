import type { ICancellation, ICancelRequest } from '../../domain/cancellation.policy.js';
import type { IOrder } from '../../domain/order.entity.js';
import type { IOrderDetails, IReadOrder } from '../ports/order.reader.interface.js';

type OrderFacts = Omit<IOrder, 'customerUserId' | 'confirmedByUserId' | 'cancellation' | 'cancelRequest' | 'lines'>;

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

/** Everything about an order, for staff. */
export const toAdminOrderView = ({ order, details }: IReadOrder): IAdminOrderView => {
  const { customerUserId, cancellation, lines, ...facts } = order.props;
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

/** What its customer sees: no staff, and not what a benefit earns the shop. */
export const toCustomerOrderView = (read: IReadOrder): IOrderView => {
  const view = without(toAdminOrderView(read), 'confirmedByUserId', 'createdByUserId', 'shippingQuote');
  const { benefitSnapshot, cancelRequest } = view;
  return {
    ...view,
    benefitSnapshot: benefitSnapshot && without(benefitSnapshot, 'internal', 'profitVnd', 'minimumProfitVnd'),
    // Nothing is handed over any more.
    handoverCode: view.status === 'CANCELLED' ? null : view.handoverCode,
    cancelRequest: cancelRequest && without(cancelRequest, 'decidedByUserId'),
  };
};

const without = <T extends object, K extends keyof T>(value: T, ...names: readonly K[]): Omit<T, K> =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !names.some((left) => left === name))) as Omit<T, K>;
