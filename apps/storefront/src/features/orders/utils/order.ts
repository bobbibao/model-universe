import { MEETING_SLOTS } from '@mu/domain';
import * as z from 'zod/mini';
import type { AnswerOf } from '@/lib/api/api-answer';

export type Order = AnswerOf<'/api/v1/orders/{orderId}'>;
export type Shipment = AnswerOf<'/api/v1/orders/{orderId}/shipments'>[number];
export type OrderPayment = AnswerOf<'/api/v1/orders/{orderId}/payment'>;
type OrderReturn = AnswerOf<'/api/v1/returns/orders/{orderId}'>['returns'][number];

/** What the page of the orders shows of one: the order with its waybills and its returns. */
export interface IOrderView extends Order {
  readonly shipments: readonly Shipment[];
  readonly returns: readonly OrderReturn[];
}

export type OrderState =
  | 'toPay'
  | 'preparing'
  | 'awaitingPickup'
  | 'awaitingHandover'
  | 'cancelRequested'
  | 'shipping'
  | 'delivered'
  | 'cancelled';

/** What the customer calls the order, also as the memo of a transfer. */
export const orderCode = (id: number): string => `MU${String(id)}`;

export const isAwaitingPayment = ({ status, paymentPlan, prepaidVnd, upfrontDueVnd }: Order): boolean =>
  status === 'PROCESSING' && paymentPlan !== null && prepaidVnd < upfrontDueVnd;

/** The waybills that count: a cancelled one gave way to another. */
export const liveShipmentsOf = (shipments: readonly Shipment[]): readonly Shipment[] =>
  shipments.filter(({ status }) => status !== 'CANCELLED');

const MOVING: ReadonlySet<Shipment['status']> = new Set(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY']);
const WAITING: ReadonlySet<Shipment['status']> = new Set(['CREATED', 'AWAITING_PICKUP']);

/** What the carrier estimated, counted from the pickup once the parcel moves; `null` when nothing is on its way. */
export const arrivalOf = (
  { status, delivery }: Pick<Order, 'status' | 'delivery'>,
  shipments: readonly Shipment[],
): { readonly estimate: string; readonly from: string | null } | null => {
  const estimate = delivery?.estimatedDelivery;
  if (!estimate || status === 'DELIVERED' || status === 'CANCELLED') return null;
  const shipment = liveShipmentsOf(shipments).at(-1);
  if (shipment && !MOVING.has(shipment.status) && !WAITING.has(shipment.status)) return null;
  return { estimate, from: shipment?.history.find((event) => MOVING.has(event.status))?.at ?? null };
};

/** Where the order is, in the words of its customer. */
export const stateOf = (order: IOrderView): OrderState => {
  if (order.status === 'CANCELLED') return 'cancelled';
  if (order.status === 'DELIVERED') return 'delivered';
  if (order.status === 'SHIPPED') return 'shipping';
  if (order.cancelRequest?.status === 'PENDING') return 'cancelRequested';
  if (order.paymentPlan !== null && order.prepaidVnd === 0) return 'toPay';
  if (order.fulfillmentMethod === 'DIRECT_MEETING') return 'awaitingHandover';
  return liveShipmentsOf(order.shipments).length > 0 ? 'awaitingPickup' : 'preparing';
};

const HOUR_MS = 3_600_000;

/** Until when this order may ask for help on the web; null before it has arrived. */
export const reportDeadlineOf = ({
  deliveredAt,
  returnWindowHours,
}: Pick<Order, 'deliveredAt' | 'returnWindowHours'>): string | null =>
  deliveredAt === null ? null : new Date(Date.parse(deliveredAt) + returnWindowHours * HOUR_MS).toISOString();

/** While the parcel is on its way, and as long as what it holds may still be reported. Nothing is opened at a visit. */
export const isUnboxingSoon = (order: IOrderView, now = Date.now()): boolean => {
  if (order.fulfillmentMethod === 'DIRECT_MEETING' || order.returns.length > 0) return false;
  const state = stateOf(order);
  if (state === 'shipping') return true;
  const deadline = state === 'delivered' ? reportDeadlineOf(order) : null;
  return deadline !== null && now < Date.parse(deadline);
};

/** How far the newest complaint or return got; `null` without one. */
export const returnStateOf = ({ returns }: Pick<IOrderView, 'returns'>): OrderReturn['stage'] | null =>
  returns.toSorted((a, b) => b.id - a.id)[0]?.stage ?? null;

/** Something of the order arrived, its time still runs, and no complaint is about it yet. */
export const canComplain = (order: IOrderView, now = Date.now()): boolean => {
  const deadline = order.status === 'DELIVERED' ? reportDeadlineOf(order) : null;
  if (deadline === null || now >= Date.parse(deadline)) return false;
  const asked = order.returns.filter(({ stage }) => stage !== 'rejected').flatMap(({ lines }) => lines);
  return order.items.some(
    ({ id, quantity }) =>
      quantity > asked.reduce((sum, line) => (line.orderItemId === id ? sum + line.quantity : sum), 0),
  );
};

const NOT_PICKED_UP: ReadonlySet<Shipment['status']> = new Set(['CREATED', 'AWAITING_PICKUP', 'CANCELLED']);

export const canCancel = ({ status, cancelRequest, shipments }: IOrderView): boolean =>
  status === 'PROCESSING' &&
  cancelRequest?.status !== 'PENDING' &&
  shipments.every((shipment) => NOT_PICKED_UP.has(shipment.status));

/** With money paid or a waybill made, the shop cancels the order; before, the customer does. */
export const needsCancelRequest = ({ prepaidVnd, shipments }: Pick<IOrderView, 'prepaidVnd' | 'shipments'>): boolean =>
  prepaidVnd > 0 || liveShipmentsOf(shipments).length > 0;

type Transfer = Order['transfers'][number];
export type Prepayment = Transfer & { readonly kind: Exclude<Transfer['kind'], 'collection'> };

/** What was paid before the delivery and paid back; the money a courier collects is part of the delivery. */
export const prepaymentsOf = ({ transfers }: Order): readonly Prepayment[] =>
  transfers.flatMap(({ kind, ...transfer }) => (kind === 'collection' ? [] : [{ ...transfer, kind }]));

const wish = z.object({ date: z.string(), slot: z.enum(MEETING_SLOTS) });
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
  changeRequest: z.nullish(wish),
  confirmedAddress: z.nullish(z.string()),
  /** When they meet, not when the shop agreed. */
  confirmedAt: z.nullish(z.string()),
  handoverAt: z.nullish(z.string()),
  history: z._default(z.array(z.object({ at: z.string(), action: z.string() })), []),
});
export type Meeting = z.output<typeof meetingSchema>;

/** The visit to the shop; `null` for an order a carrier brings. */
export const meetingOf = ({ meeting }: Order): Meeting | null => meetingSchema.safeParse(meeting).data ?? null;

/** `2026-12-31` as people write it: `31/12/2026`. */
export const visitDay = (date: string): string => date.split('-').toReversed().join('/');

export const placeOf = ({ address, ward, district, city }: Order): string =>
  [address, ward, district, city].filter(Boolean).join(', ');

export interface IOrderStep {
  readonly key: 'placed' | 'deposited' | 'paid' | 'shipping' | 'delivered' | 'appointment' | 'handedOver' | 'cancelled';
  /** `null` while it did not happen, or when nobody wrote down the time. */
  readonly at: string | null;
}

const PICKED_UP: ReadonlySet<Shipment['status']> = new Set([
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
]);
const DELIVERED: ReadonlySet<Shipment['status']> = new Set(['DELIVERED']);

const firstOf = (shipments: readonly Shipment[], statuses: ReadonlySet<Shipment['status']>): string | null =>
  shipments
    .flatMap(({ history }) => history)
    .filter(({ status }) => statuses.has(status))
    .map(({ at }) => at)
    .toSorted()[0] ?? null;

/** The way of the order, from placing it to having the goods. */
export const stepsOf = (order: Order, shipments: readonly Shipment[]): readonly IOrderStep[] => {
  const paidAt = order.transfers.find(({ kind }) => kind === 'receipt')?.createdAt ?? null;
  // An order paid at the door has no payment before the shipping: such a step would read as owed now.
  const hasPayment = order.paymentPlan !== null || order.prepaidVnd > 0 || paidAt !== null;
  const isDeposit = order.paymentPlan === 'deposit' && order.paymentStatus !== 'PAID';
  const meeting = meetingOf(order);
  const steps: readonly IOrderStep[] = [
    { key: 'placed', at: order.createdAt },
    ...(hasPayment ? [{ key: isDeposit ? 'deposited' : 'paid', at: paidAt } as const] : []),
    ...(order.fulfillmentMethod === 'DIRECT_MEETING'
      ? ([
          { key: 'appointment', at: meeting?.history.find(({ action }) => action === 'confirmed')?.at ?? null },
          { key: 'handedOver', at: meeting?.handoverAt ?? null },
        ] as const)
      : ([
          { key: 'shipping', at: firstOf(shipments, PICKED_UP) },
          { key: 'delivered', at: firstOf(shipments, DELIVERED) ?? order.deliveredAt },
        ] as const)),
  ];
  if (order.status !== 'CANCELLED') return steps;
  return [...steps.filter(({ at }) => at !== null), { key: 'cancelled', at: order.cancelledAt ?? order.updatedAt }];
};

/** The newest waybill of each parcel. */
export const parcelsOf = (shipments: readonly Shipment[]): readonly Shipment[] => {
  const byIndex = new Map(
    liveShipmentsOf(shipments)
      .toSorted((a, b) => a.id - b.id)
      .map((shipment) => [shipment.parcelIndex, shipment]),
  );
  return [...byIndex.values()].toSorted((a, b) => a.parcelIndex - b.parcelIndex);
};
