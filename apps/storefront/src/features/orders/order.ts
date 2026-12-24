import { z } from 'zod';
import { MEETING_SLOTS } from '@mu/domain';
import type { AnswerOf } from '@/lib/api-answer';

export type Order = AnswerOf<'/api/v1/orders/{orderId}'>;
export type Shipment = AnswerOf<'/api/v1/orders/{orderId}/shipments'>[number];
export type OrderPayment = AnswerOf<'/api/v1/orders/{orderId}/payment'>;

export const ORDER_TABS = ['all', 'to_pay', 'to_ship', 'shipping', 'returns'] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

export type OrderState =
  'toPay' | 'preparing' | 'awaitingHandover' | 'cancelRequested' | 'shipping' | 'delivered' | 'cancelled';

/** What the customer calls the order, also as the memo of a transfer. */
export const orderCode = (id: number): string => `MU${String(id)}`;

export const isAwaitingPayment = ({ status, paymentPlan, prepaidVnd, upfrontDueVnd }: Order): boolean =>
  status === 'PROCESSING' && paymentPlan !== null && prepaidVnd < upfrontDueVnd;

/** Where the order is, in the words of its customer. */
export const stateOf = (order: Order): OrderState => {
  if (order.status === 'CANCELLED') return 'cancelled';
  if (order.status === 'DELIVERED') return 'delivered';
  if (order.status === 'SHIPPED') return 'shipping';
  if (order.cancelRequest?.status === 'PENDING') return 'cancelRequested';
  if (isAwaitingPayment(order)) return 'toPay';
  return order.fulfillmentMethod === 'DIRECT_MEETING' ? 'awaitingHandover' : 'preparing';
};

const wish = z.object({ address: z.string(), city: z.string(), date: z.string(), slot: z.enum(MEETING_SLOTS) });
const meetingSchema = z.object({
  status: z.enum([
    'WAITING_FOR_APPOINTMENT',
    'CHANGE_REQUESTED',
    'APPOINTMENT_CONFIRMED',
    'COMPLETED',
    'NOT_HELD',
    'CANCELLED',
  ]),
  requested: wish,
  changeRequest: wish.nullish(),
  confirmedAddress: z.string().nullish(),
  /** When they meet, not when the shop agreed. */
  confirmedAt: z.string().nullish(),
  handoverAt: z.string().nullish(),
  history: z.array(z.object({ at: z.string(), action: z.string() })).default([]),
});
export type Meeting = z.output<typeof meetingSchema>;

/** The visit to the shop; `null` for an order a carrier brings. */
export const meetingOf = ({ meeting }: Order): Meeting | null => meetingSchema.safeParse(meeting).data ?? null;

interface IStep {
  readonly key: 'placed' | 'deposited' | 'paid' | 'shipping' | 'delivered' | 'appointment' | 'handedOver' | 'cancelled';
  readonly isDone: boolean;
  /** `null` while it did not happen, or when nobody wrote down the time. */
  readonly at: string | null;
}

const stepAt = (key: IStep['key'], at: string | null, isDone = at !== null): IStep => ({ key, isDone, at });

const PICKED_UP: ReadonlySet<Shipment['status']> = new Set([
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
]);

const firstOf = (shipments: readonly Shipment[], statuses: ReadonlySet<Shipment['status']>): string | null =>
  shipments
    .flatMap(({ history }) => history)
    .filter(({ status }) => statuses.has(status))
    .map(({ at }) => at)
    .sort()[0] ?? null;

/** The way of the order, from placing it to having the goods. */
export const stepsOf = (order: Order, shipments: readonly Shipment[]): readonly IStep[] => {
  const paidAt = order.transfers.find(({ kind }) => kind === 'receipt')?.createdAt ?? null;
  // An order paid at the door has no payment before the shipping: such a step would read as owed now.
  const hasPayment = order.paymentPlan !== null || order.prepaidVnd > 0 || paidAt !== null;
  const isDeposit = order.paymentPlan === 'deposit' && order.paymentStatus !== 'PAID';
  const meeting = meetingOf(order);
  const isDelivered = order.status === 'DELIVERED';
  const isShipped = isDelivered || order.status === 'SHIPPED';
  const agreedAt = meeting?.history.findLast(({ action }) => action === 'confirmed')?.at ?? null;
  const steps = [
    stepAt('placed', order.createdAt),
    ...(hasPayment ? [stepAt(isDeposit ? 'deposited' : 'paid', paidAt, paidAt !== null || order.prepaidVnd > 0)] : []),
    ...(meeting
      ? [stepAt('appointment', agreedAt), stepAt('handedOver', meeting.handoverAt ?? null)]
      : [
          stepAt('shipping', firstOf(shipments, PICKED_UP), isShipped),
          stepAt('delivered', order.deliveredAt, isDelivered),
        ]),
  ];
  if (order.status !== 'CANCELLED') return steps;
  return [...steps.filter(({ isDone }) => isDone), stepAt('cancelled', order.cancelledAt, true)];
};

/** The newest waybill of each parcel. */
export const parcelsOf = (shipments: readonly Shipment[]): readonly Shipment[] => {
  const live = shipments.filter(({ status }) => status !== 'CANCELLED');
  const byIndex = new Map([...live].sort((a, b) => a.id - b.id).map((shipment) => [shipment.parcelIndex, shipment]));
  return [...byIndex.values()].sort((a, b) => a.parcelIndex - b.parcelIndex);
};
