import { type IOrderView, parcelsOf, type Prepayment, prepaymentsOf, type Shipment } from './order';

type Tone = 'done' | 'warn' | 'bad';

const TONES: Readonly<Partial<Record<Shipment['status'], Tone>>> = {
  DELIVERY_FAILED: 'warn',
  EXCEPTION: 'warn',
  RETURNING: 'warn',
  CANCELLED: 'bad',
};

type Happening =
  | { readonly kind: 'placed' | 'cancelled' }
  | { readonly kind: 'payment'; readonly payment: Prepayment }
  | { readonly kind: 'shipment'; readonly status: Shipment['status']; readonly reason: string | null };

export type TimelineEntry = Happening & { readonly key: string; readonly at: string; readonly tone: Tone };

/** Everything that happened to the order, or to one of its parcels, the newest first. */
export const timelineOf = (order: IOrderView, shown: Shipment | undefined): readonly TimelineEntry[] => {
  const hasParcels = parcelsOf(order.shipments).length > 1;
  const shipments = order.shipments.filter((each) => !hasParcels || each.parcelIndex === shown?.parcelIndex);
  const entries: readonly TimelineEntry[] = [
    { kind: 'placed', key: 'placed', at: order.createdAt, tone: 'done' },
    ...prepaymentsOf(order).map((payment): TimelineEntry => ({
      kind: 'payment',
      key: `payment-${String(payment.id)}`,
      at: payment.createdAt,
      tone: payment.kind === 'refund' ? 'warn' : 'done',
      payment,
    })),
    ...shipments.flatMap(({ id, history }) =>
      history.map(({ at, status, reason }): TimelineEntry => ({
        kind: 'shipment',
        key: `${String(id)}-${status}-${at}`,
        at,
        tone: TONES[status] ?? 'done',
        status,
        reason,
      })),
    ),
    ...(order.status === 'CANCELLED' && order.cancelledAt !== null
      ? [{ kind: 'cancelled', key: 'cancelled', at: order.cancelledAt, tone: 'bad' } as const]
      : []),
  ];
  return entries.toSorted((a, b) => b.at.localeCompare(a.at));
};
